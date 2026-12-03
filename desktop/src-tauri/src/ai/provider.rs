use std::sync::Arc;

use crate::ai::error::AiError;
use crate::ai::session::ChatTurn;
use crate::ai::Cancellation;

/// A file attached to a user turn (image, PDF, ...). Raw bytes; providers
/// encode them for the wire format themselves.
pub struct Attachment {
    pub mime_type: String,
    pub data: Vec<u8>,
    pub name: Option<String>,
}

/// A provider-independent chat request. Context assembly belongs to the
/// service/session layer, so providers only see the final system prompt and the
/// ordered turns to send. Attachments are attached to the latest user turn.
pub struct ChatRequest {
    pub turns: Vec<ChatTurn>,
    pub attachments: Vec<Attachment>,
    pub system: String,
}

/// Provider adapter contract. The UI never talks to a provider directly and
/// never learns which SDK sits behind it. Identity (id, label, key URL) lives
/// in the catalog; adapters only describe behavior.
///
/// `supports_vision` and `supports_streaming` are part of the contract but only
/// become load-bearing once image input arrives.
#[allow(async_fn_in_trait, dead_code)]
pub trait AiProvider: Send + Sync {
    fn model(&self) -> &str;
    fn supports_vision(&self) -> bool {
        false
    }
    fn supports_streaming(&self) -> bool {
        true
    }

    /// Streams text tokens through `on_token`. `model_override` lets the
    /// caller use a different model than the provider's default for this turn
    /// only (mid-session model switch without losing context). Returns
    /// `Err(AiError::cancelled())` when the caller cancels.
    async fn stream_chat(
        &self,
        request: ChatRequest,
        model_override: Option<&str>,
        cancellation: Arc<Cancellation>,
        on_token: &mut (dyn FnMut(String) + Send),
    ) -> Result<(), AiError>;

    /// Sends a tiny request to verify the key, model, and network path.
    async fn test_connection(&self) -> Result<(), AiError>;
}
