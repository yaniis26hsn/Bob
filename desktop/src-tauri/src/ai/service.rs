use std::sync::Arc;

use crate::ai::error::AiError;
use crate::ai::provider::{AiProvider, Attachment, ChatRequest};
use crate::ai::session::ChatTurn;
use crate::ai::{
    build_system_prompt, Cancellation, SystemPromptOptions,
};

/// Provider-independent entry point for chat requests.///
/// The UI layer only ever sees this type (through Tauri commands); it never
/// knows which SDK or vendor is behind the provider. Request assembly — the
/// system prompt and the bounded conversation context — lives here so providers
/// stay thin adapters.
pub struct AiService<P: AiProvider> {
    provider: P,
}

impl<P: AiProvider> AiService<P> {
    pub fn new(provider: P) -> Self {
        Self { provider }
    }

    pub fn model(&self) -> &str {
        self.provider.model()
    }

    pub fn supports_vision(&self) -> bool {
        self.provider.supports_vision()
    }

    /// Streams a reply for the given turns. Cancellation is checked by the
    /// provider while it waits on the network, so Stop feels immediate.
    /// `model_override` switches the model for this turn only (mid-session
    /// switch without losing context). Attachments are sent with the latest
    /// user turn only.
    pub async fn stream(
        &self,
        turns: Vec<ChatTurn>,
        attachments: Vec<Attachment>,
        model_override: Option<&str>,
        options: SystemPromptOptions,
        cancellation: Arc<Cancellation>,
        on_token: &mut (dyn FnMut(String) + Send),
    ) -> Result<(), AiError> {
        let request = ChatRequest {
            turns,
            attachments,
            system: build_system_prompt(&options),
        };

        self.provider
            .stream_chat(request, model_override, cancellation, on_token)
            .await
    }

    pub async fn test_connection(&self) -> Result<(), AiError> {
        self.provider.test_connection().await
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct EchoProvider;

    impl AiProvider for EchoProvider {
        fn model(&self) -> &str {
            "echo-1"
        }

        async fn stream_chat(
            &self,
            request: ChatRequest,
            _model_override: Option<&str>,
            _cancellation: Arc<Cancellation>,
            on_token: &mut (dyn FnMut(String) + Send),
        ) -> Result<(), AiError> {
            assert!(request.system.contains("You are Bob"));
            assert_eq!(request.turns, vec![ChatTurn::user("hello")]);
            assert!(request.attachments.is_empty());
            on_token("hi".to_string());
            Ok(())
        }

        async fn test_connection(&self) -> Result<(), AiError> {
            Ok(())
        }
    }

    #[test]
    fn service_exposes_the_provider_model() {
        let service = AiService::new(EchoProvider);
        assert_eq!(service.model(), "echo-1");
    }

    #[test]
    fn service_exposes_vision_support() {
        let service = AiService::new(EchoProvider);
        assert!(!service.supports_vision());
    }

    #[tokio::test]
    async fn service_builds_the_system_prompt_before_streaming() {
        let service = AiService::new(EchoProvider);
        let mut tokens = Vec::new();
        let options = SystemPromptOptions {
            style: crate::ai::ResponseStyle::Balanced,
            code_mode: false,
            custom_instructions: "".to_string(),
            explanation_level: crate::ai::ExplanationLevel::default(),
        };
        service
            .stream(
                vec![ChatTurn::user("hello")],
                vec![],
                None,
                options,
                Arc::new(Cancellation::default()),
                &mut |text| tokens.push(text),
            )
            .await
            .unwrap();
        assert_eq!(tokens, vec!["hi".to_string()]);
    }
}
