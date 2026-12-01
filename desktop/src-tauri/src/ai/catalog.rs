use serde::Serialize;

use crate::ai::AiStatus;

/// How a provider is reached. Both variants share the `genai` client, so the
/// transport, streaming, and cancellation code stays in one place.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Backend {
    Gemini,
    /// Any OpenAI-compatible API. The URL must include the trailing slash,
    /// because `genai` appends the endpoint path to it.
    OpenAiCompatible(&'static str),
}

#[derive(Debug, Clone, Copy)]
pub struct ProviderDescriptor {
    pub id: &'static str,
    pub label: &'static str,
    pub default_model: &'static str,
    pub key_url: &'static str,
    /// Whether the default model can interpret images attached to a turn.
    pub supports_vision: bool,
    pub backend: Backend,
}

/// Providers Bob can talk to.
///
/// Milestone 4 adds OpenRouter because a single key reaches many models and it
/// is OpenAI-compatible, which exercises the provider-independent layer with a
/// second backend. Milestone 5 adds image input; both default models support
/// vision. Model selection itself stays in Milestone 6.
pub const DESCRIPTORS: &[ProviderDescriptor] = &[
    ProviderDescriptor {
        id: "gemini",
        label: "Google Gemini",
        // Google's rolling stable alias, so the app keeps working as models rotate.
        default_model: "gemini-flash-latest",
        key_url: "https://aistudio.google.com/app/apikey",
        supports_vision: true,
        backend: Backend::Gemini,
    },
    ProviderDescriptor {
        id: "openrouter",
        label: "OpenRouter",
        default_model: "google/gemini-2.5-flash",
        key_url: "https://openrouter.ai/keys",
        supports_vision: true,
        backend: Backend::OpenAiCompatible("https://openrouter.ai/api/v1/"),
    },
];

pub fn descriptor(id: &str) -> Option<&'static ProviderDescriptor> {
    DESCRIPTORS.iter().find(|provider| provider.id == id)
}

/// The provider used when Bob starts. The frontend persists the user's choice
/// and falls back to this one.
pub fn default_provider() -> &'static ProviderDescriptor {
    &DESCRIPTORS[0]
}

/// Wire format for the Settings UI.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderInfo {
    pub id: &'static str,
    pub label: &'static str,
    pub model: &'static str,
    pub key_url: &'static str,
    /// Whether the default model can interpret images attached to a turn.
    pub supports_vision: bool,
}

impl ProviderInfo {
    pub fn from_descriptor(descriptor: &'static ProviderDescriptor) -> Self {
        Self {
            id: descriptor.id,
            label: descriptor.label,
            model: descriptor.default_model,
            key_url: descriptor.key_url,
            supports_vision: descriptor.supports_vision,
        }
    }

    pub fn status(&self, configured: bool) -> AiStatus {
        AiStatus {
            provider: self.id.to_string(),
            provider_label: self.label.to_string(),
            model: self.model.to_string(),
            configured,
            supports_vision: self.supports_vision,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_provider_id_is_unique_and_resolvable() {
        for (index, provider) in DESCRIPTORS.iter().enumerate() {
            assert_eq!(descriptor(provider.id).map(|found| found.id), Some(provider.id));
            assert!(
                DESCRIPTORS
                    .iter()
                    .skip(index + 1)
                    .all(|other| other.id != provider.id),
                "duplicate provider id {}",
                provider.id
            );
        }
    }

    #[test]
    fn the_default_provider_is_gemini() {
        assert_eq!(default_provider().id, "gemini");
    }

    #[test]
    fn unknown_providers_resolve_to_none() {
        assert!(descriptor("nope").is_none());
    }

    #[test]
    fn compatible_backends_end_with_a_slash() {
        for provider in DESCRIPTORS {
            if let Backend::OpenAiCompatible(base_url) = provider.backend {
                assert!(base_url.ends_with('/'), "{} base URL needs a slash", provider.id);
            }
        }
    }
}
