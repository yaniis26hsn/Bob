use std::sync::Arc;
use std::time::Duration;

use futures_util::StreamExt;
use genai::adapter::AdapterKind;
use genai::chat::{
    Binary, ChatMessage, ChatOptions, ChatRequest as ProviderChatRequest, ChatRole,
    ChatStreamEvent, ContentPart,
};
use genai::resolver::{AuthData, Endpoint};
use genai::{ModelIden, ServiceTarget};

use crate::ai::catalog::{Backend, ProviderDescriptor};
use crate::ai::error::AiError;
use crate::ai::provider::{AiProvider, ChatRequest};
use crate::ai::session::TurnRole;
use crate::ai::Cancellation;

/// Generous but bounded waits so a dead connection can't hang the widget.
const HEADER_TIMEOUT: Duration = Duration::from_secs(30);
const READ_TIMEOUT: Duration = Duration::from_secs(120);

/// A `genai`-backed provider.
///
/// One implementation serves every OpenAI-compatible endpoint and Gemini, so
/// streaming, cancellation, and error mapping exist once. The API key is
/// captured by the client's auth resolver and never leaves this struct: it is
/// not serialized, logged, or returned to the frontend.
pub struct GenAiProvider {
    client: genai::Client,
    model: String,
    supports_vision: bool,
}

impl GenAiProvider {
    pub fn new(
        descriptor: &'static ProviderDescriptor,
        api_key: String,
    ) -> Result<Self, AiError> {
        let key = Arc::new(api_key);
        let builder = genai::Client::builder().with_auth_resolver_fn(move |_model_iden| {
            Ok(Some(AuthData::from_single(key.as_str())))
        });

        let builder = match descriptor.backend {
            Backend::Gemini => builder.with_adapter_kind(AdapterKind::Gemini),
            Backend::OpenAiCompatible(base_url) => {
                let model = descriptor.default_model;
                builder
                    .with_adapter_kind(AdapterKind::OpenAI)
                    // Point the OpenAI-compatible adapter at this vendor and pin
                    // the model name, so `vendor/model` ids aren't re-parsed as
                    // a provider namespace.
                    .with_service_target_resolver_fn(
                        move |mut target: ServiceTarget| -> genai::resolver::Result<ServiceTarget> {
                            target.endpoint = Endpoint::from_static(base_url);
                            target.model = ModelIden::new(AdapterKind::OpenAI, model);
                            Ok(target)
                        },
                    )
            }
        };

        let client = builder.build().map_err(|_| AiError::setup_failure())?;

        Ok(Self {
            client,
            model: descriptor.default_model.to_string(),
            supports_vision: descriptor.supports_vision,
        })
    }

    fn stream_options() -> ChatOptions {
        ChatOptions::default()
            .with_stream_header_timeout(HEADER_TIMEOUT)
            .with_stream_read_timeout(READ_TIMEOUT)
    }

    fn provider_request(request: ChatRequest) -> ProviderChatRequest {
        let mut messages = request
            .turns
            .into_iter()
            .map(|turn| match turn.role {
                TurnRole::User => ChatMessage::user(turn.content),
                TurnRole::Assistant => ChatMessage::assistant(turn.content),
            })
            .collect::<Vec<_>>();

        // Attachments ride on the latest user turn so the model can see them.
        if let Some(last_user) = messages.iter_mut().rfind(|m| m.role == ChatRole::User) {
            for attachment in request.attachments {
                let b64 = base64::Engine::encode(
                    &base64::engine::general_purpose::STANDARD,
                    &attachment.data,
                );
                let binary = Binary::from_base64(
                    attachment.mime_type,
                    b64,
                    attachment.name,
                );
                last_user.content.push(ContentPart::Binary(binary));
            }
        }

        ProviderChatRequest::new(messages).with_system(request.system)
    }
}

impl AiProvider for GenAiProvider {
    fn model(&self) -> &str {
        &self.model
    }

    fn supports_vision(&self) -> bool {
        self.supports_vision
    }

    async fn stream_chat(
        &self,
        request: ChatRequest,
        model_override: Option<&str>,
        cancellation: Arc<Cancellation>,
        on_token: &mut (dyn FnMut(String) + Send),
    ) -> Result<(), AiError> {
        let chat_request = Self::provider_request(request);

        let options = Self::stream_options();
        let model = model_override.unwrap_or(&self.model);
        // Also race the connection phase, so Stop works before the first token.
        let response = tokio::select! {
            biased;
            _ = cancellation.cancelled() => return Err(AiError::cancelled()),
            response = self.client.exec_chat_stream(
                model,
                chat_request,
                Some(&options),
            ) => response.map_err(|error| AiError::from_genai(&error))?,
        };

        let mut stream = response.stream;

        // Select on cancellation so Stop responds immediately, even while the
        // model is still "thinking" and no token has arrived yet. Dropping the
        // stream cancels the underlying HTTP request.
        loop {
            tokio::select! {
                biased;
                _ = cancellation.cancelled() => return Err(AiError::cancelled()),
                event = stream.next() => {
                    match event {
                        Some(Ok(ChatStreamEvent::Chunk(chunk))) => {
                            if !chunk.content.is_empty() {
                                on_token(chunk.content);
                            }
                        }
                        Some(Ok(ChatStreamEvent::End(_))) | None => return Ok(()),
                        Some(Ok(_)) => {}
                        Some(Err(error)) => {
                            if cancellation.is_cancelled() {
                                return Err(AiError::cancelled());
                            }
                            return Err(AiError::from_genai(&error));
                        }
                    }
                }
            }
        }
    }

    async fn test_connection(&self) -> Result<(), AiError> {
        let options = ChatOptions::default()
            .with_max_tokens(16)
            .with_stream_header_timeout(HEADER_TIMEOUT)
            .with_stream_read_timeout(READ_TIMEOUT);

        self.client
            .exec_chat(
                self.model.as_str(),
                ProviderChatRequest::from_user("Reply with the single word: OK"),
                Some(&options),
            )
            .await
            .map(|_| ())
            .map_err(|error| AiError::from_genai(&error))
    }
}
