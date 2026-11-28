use std::sync::Arc;

use crate::ai::error::AiError;
use crate::ai::Cancellation;

/// A provider-independent chat request. Context/history assembly belongs to
/// the service layer, so providers only see the final system + user prompt.
pub struct ChatRequest {
    pub prompt: String,
    pub system: String,
}

/// Provider adapter contract. The UI never talks to a provider directly and
/// never learns which SDK sits behind it.
///
/// `id`, `supports_vision`, and `supports_streaming` are part of the contract
/// but only become load-bearing once more providers and image input arrive.
#[allow(async_fn_in_trait, dead_code)]
pub trait AiProvider: Send + Sync {
    fn id(&self) -> &'static str;
    fn model(&self) -> &str;
    fn supports_vision(&self) -> bool {
        false
    }
    fn supports_streaming(&self) -> bool {
        true
    }

    /// Streams text tokens through `on_token`. Returns `Err(AiError::cancelled())`
    /// when the caller cancels, so the caller can tell cancel apart from a
    /// provider failure.
    async fn stream_chat(
        &self,
        request: ChatRequest,
        cancellation: Arc<Cancellation>,
        on_token: &mut (dyn FnMut(String) + Send),
    ) -> Result<(), AiError>;

    /// Sends a tiny request to verify the key, model, and network path.
    async fn test_connection(&self) -> Result<(), AiError>;
}
