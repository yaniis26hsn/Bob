use serde::Serialize;

/// Stable, UI-facing error codes. The frontend maps these to copy and actions,
/// so they must not change casually.
#[allow(dead_code)] // Some variants are reserved for later milestones (vision, etc.).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum AiErrorCode {
    MissingApiKey,
    InvalidApiKey,
    Unauthorized,
    RateLimited,
    QuotaExceeded,
    NetworkError,
    Timeout,
    ModelUnavailable,
    ProviderOutage,
    InvalidRequest,
    UnsupportedCapability,
    KeyStoreError,
    Cancelled,
    Unknown,
}

/// What the UI can offer as a recovery action.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum AiErrorAction {
    OpenSettings,
    Retry,
}

/// A friendly, serializable error. Messages never contain the API key, the
/// request prompt, or raw provider bodies.
#[derive(Debug, Clone, Serialize)]
pub struct AiError {
    pub code: AiErrorCode,
    pub message: String,
    pub action: Option<AiErrorAction>,
}

impl AiError {
    pub fn new(
        code: AiErrorCode,
        message: impl Into<String>,
        action: Option<AiErrorAction>,
    ) -> Self {
        Self {
            code,
            message: message.into(),
            action,
        }
    }

    pub fn missing_api_key() -> Self {
        Self::new(
            AiErrorCode::MissingApiKey,
            "Add your API key in Settings to start chatting.",
            Some(AiErrorAction::OpenSettings),
        )
    }

    pub fn invalid_api_key() -> Self {
        Self::new(
            AiErrorCode::InvalidApiKey,
            "The provider rejected this API key. Check it in Settings.",
            Some(AiErrorAction::OpenSettings),
        )
    }

    pub fn unauthorized() -> Self {
        Self::new(
            AiErrorCode::Unauthorized,
            "This API key can't use the selected model. Check your key and your plan.",
            Some(AiErrorAction::OpenSettings),
        )
    }

    pub fn rate_limited() -> Self {
        Self::new(
            AiErrorCode::RateLimited,
            "Too many requests right now. Wait a moment and try again.",
            Some(AiErrorAction::Retry),
        )
    }

    pub fn quota_exceeded() -> Self {
        Self::new(
            AiErrorCode::QuotaExceeded,
            "Your quota is used up. Check your plan and billing.",
            Some(AiErrorAction::OpenSettings),
        )
    }

    pub fn network_error() -> Self {
        Self::new(
            AiErrorCode::NetworkError,
            "Couldn't reach the AI provider. Check your internet connection and try again.",
            Some(AiErrorAction::Retry),
        )
    }

    pub fn timeout() -> Self {
        Self::new(
            AiErrorCode::Timeout,
            "The AI provider took too long to respond. Try again.",
            Some(AiErrorAction::Retry),
        )
    }

    pub fn model_unavailable() -> Self {
        Self::new(
            AiErrorCode::ModelUnavailable,
            "That model isn't available for this API key.",
            Some(AiErrorAction::OpenSettings),
        )
    }

    pub fn provider_outage() -> Self {
        Self::new(
            AiErrorCode::ProviderOutage,
            "The AI provider is temporarily unavailable. Try again in a moment.",
            Some(AiErrorAction::Retry),
        )
    }

    pub fn invalid_request(message: impl Into<String>) -> Self {
        Self::new(AiErrorCode::InvalidRequest, message, None)
    }

    pub fn key_store_failure() -> Self {
        Self::new(
            AiErrorCode::KeyStoreError,
            "Bob couldn't access Windows Credential Manager. Your key was not saved.",
            None,
        )
    }

    pub fn cancelled() -> Self {
        Self::new(AiErrorCode::Cancelled, "Generation stopped.", None)
    }

    pub fn unknown() -> Self {
        Self::new(
            AiErrorCode::Unknown,
            "Something went wrong while contacting the AI provider. Try again.",
            Some(AiErrorAction::Retry),
        )
    }

    pub fn setup_failure() -> Self {
        Self::new(
            AiErrorCode::Unknown,
            "Bob couldn't set up the AI client. Restart Bob and try again.",
            None,
        )
    }

    /// Maps provider failures to friendly messages and recovery actions.
    /// Raw provider bodies are intentionally not forwarded to the UI.
    pub fn from_genai(error: &genai::Error) -> Self {
        if let Some(status) = error.status() {
            return match status.as_u16() {
                400 | 422 => Self::invalid_request("The provider couldn't process that request. Try rephrasing it."),
                401 => Self::invalid_api_key(),
                403 => {
                    if error.to_string().to_lowercase().contains("quota") {
                        Self::quota_exceeded()
                    } else {
                        Self::unauthorized()
                    }
                }
                404 => Self::model_unavailable(),
                408 | 504 => Self::timeout(),
                429 => Self::rate_limited(),
                500..=599 => Self::provider_outage(),
                _ => Self::unknown(),
            };
        }

        match error {
            genai::Error::RequiresApiKey { .. }
            | genai::Error::NoAuthData { .. }
            | genai::Error::NoAuthResolver { .. } => Self::missing_api_key(),
            _ => {
                let text = error.to_string().to_lowercase();
                if text.contains("timed out") || text.contains("timeout") {
                    Self::timeout()
                } else {
                    Self::network_error()
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn auth_errors_point_to_settings() {
        assert_eq!(AiError::missing_api_key().action, Some(AiErrorAction::OpenSettings));
        assert_eq!(AiError::invalid_api_key().action, Some(AiErrorAction::OpenSettings));
    }

    #[test]
    fn transient_errors_offer_retry() {
        assert_eq!(AiError::network_error().action, Some(AiErrorAction::Retry));
        assert_eq!(AiError::rate_limited().action, Some(AiErrorAction::Retry));
        assert_eq!(AiError::provider_outage().action, Some(AiErrorAction::Retry));
    }

    #[test]
    fn errors_serialize_with_stable_codes() {
        let json = serde_json::to_string(&AiError::missing_api_key()).unwrap();
        assert!(json.contains("\"code\":\"missing_api_key\""));
        assert!(json.contains("\"action\":\"open_settings\""));
    }
}
