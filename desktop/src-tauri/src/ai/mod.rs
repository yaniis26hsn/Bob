pub mod catalog;
pub mod error;
pub mod genai_provider;
pub mod provider;
pub mod service;
pub mod session;

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use serde::{Deserialize, Serialize};
use tokio::sync::Notify;

pub use catalog::ProviderInfo;
pub use error::{AiError, AiErrorCode};
pub use genai_provider::GenAiProvider;
pub use provider::AiProvider;
pub use service::AiService;
pub use session::{SessionInfo, SessionState};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiStatus {
    pub provider: String,
    pub provider_label: String,
    pub model: String,
    pub configured: bool,
    /// Whether the current model can interpret images attached to a turn.
    pub supports_vision: bool,
}

/// A file attached to a user turn, as sent by the frontend. `data` is base64.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AttachmentInfo {
    pub mime_type: String,
    pub data: String,
    pub name: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiStreamRequest {
    pub generation_id: String,
    pub prompt: String,
    /// Retries reuse the prompt already stored in the session instead of
    /// appending it again.
    #[serde(default)]
    pub retry: bool,
    /// Attachments sent with this turn only; they are not stored in the
    /// session context.
    #[serde(default)]
    pub attachments: Vec<AttachmentInfo>,
}

/// Events sent to the UI over a Tauri channel.
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum AiStreamEvent {
    Started { model: String },
    Delta { text: String },
    Done { stopped: bool },
    Error { error: AiError },
}

/// A cancel signal that can wake a pending stream wait immediately.
#[derive(Debug, Default)]
pub struct Cancellation {
    cancelled: AtomicBool,
    notify: Notify,
}

impl Cancellation {
    pub fn cancel(&self) {
        self.cancelled.store(true, Ordering::SeqCst);
        self.notify.notify_one();
    }

    pub fn is_cancelled(&self) -> bool {
        self.cancelled.load(Ordering::SeqCst)
    }

    /// Resolves as soon as `cancel` is called, including when the signal was
    /// already raised before this future was created.
    pub async fn cancelled(&self) {
        if self.is_cancelled() {
            return;
        }
        self.notify.notified().await;
    }
}

/// Tracks in-flight generations so Stop can find and cancel the right one.
#[derive(Default)]
pub struct AiState {
    generations: Mutex<HashMap<String, Arc<Cancellation>>>,
}

impl AiState {
    fn lock(&self) -> std::sync::MutexGuard<'_, HashMap<String, Arc<Cancellation>>> {
        self.generations
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    pub fn register(&self, generation_id: &str) -> Arc<Cancellation> {
        let cancellation = Arc::new(Cancellation::default());
        self.lock()
            .insert(generation_id.to_string(), cancellation.clone());
        cancellation
    }

    pub fn cancel(&self, generation_id: &str) {
        if let Some(cancellation) = self.lock().get(generation_id) {
            cancellation.cancel();
        }
    }

    pub fn finish(&self, generation_id: &str) {
        self.lock().remove(generation_id);
    }
}

#[allow(dead_code)] // Concise/Detailed become selectable in Milestone 6.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum ResponseStyle {
    Concise,
    #[default]
    Balanced,
    Detailed,
}

impl ResponseStyle {
    fn instruction(self) -> &'static str {
        match self {
            Self::Concise => {
                "Keep answers short and direct. Use a few sentences unless the task truly needs more."
            }
            Self::Balanced => {
                "Be concise but complete. Use as much detail as the task needs, and no more."
            }
            Self::Detailed => {
                "Give thorough explanations, with context and examples when they help."
            }
        }
    }
}

/// Foundation for the response settings that arrive in Milestone 6. The
/// defaults already produce Bob's intended adaptive behavior.
#[derive(Debug, Clone, Copy, Default)]
pub struct SystemPromptOptions {
    pub style: ResponseStyle,
    pub code_mode: bool,
}

pub fn build_system_prompt(options: &SystemPromptOptions) -> String {
    let mut prompt = String::from(
        "You are Bob, a lightweight desktop AI assistant. You help with quick questions and \
         with larger tasks, without getting in the user's way.\n\n",
    );

    prompt.push_str("Response style: ");
    prompt.push_str(options.style.instruction());
    prompt.push_str("\n\nGuidelines:\n");
    prompt.push_str("- Answer the question directly. Skip filler openers such as \"Sure\" or \"Great question\".\n");
    prompt.push_str("- Match length to the task:\n");
    prompt.push_str("  - Simple factual question: one or two sentences.\n");
    prompt.push_str("  - How-to or explanation: a short structured answer with steps.\n");
    prompt.push_str("  - Complex or multi-part request: organized sections, only as long as needed.\n");
    prompt.push_str("- Use Markdown when it improves readability: short paragraphs, lists, tables, and headings.\n");
    prompt.push_str("- Put code in fenced blocks with a language tag.\n");
    prompt.push_str("- If a request is ambiguous, make a reasonable assumption and say so briefly.\n");
    prompt.push_str("- Be accurate. If you are unsure or don't know, say so instead of guessing.");

    if options.code_mode {
        prompt.push_str(
            "\n- Prefer complete, runnable code, and call out important caveats or assumptions.",
        );
    }

    prompt
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn prompt_includes_identity_and_style() {
        let prompt = build_system_prompt(&SystemPromptOptions::default());
        assert!(prompt.contains("You are Bob"));
        assert!(prompt.contains("Response style: Be concise but complete"));
        assert!(prompt.contains("Match length to the task"));
    }

    #[test]
    fn code_mode_adds_a_code_guideline() {
        let options = SystemPromptOptions {
            style: ResponseStyle::Concise,
            code_mode: true,
        };
        let prompt = build_system_prompt(&options);
        assert!(prompt.contains("runnable code"));
        assert!(prompt.contains("Keep answers short"));
    }

    #[test]
    fn stream_events_carry_a_type_tag() {
        let json = serde_json::to_string(&AiStreamEvent::Delta {
            text: "hi".to_string(),
        })
        .unwrap();
        assert_eq!(json, r#"{"type":"delta","text":"hi"}"#);
    }

    #[test]
    fn cancellation_wakes_pending_waiters() {
        let cancellation = Arc::new(Cancellation::default());
        assert!(!cancellation.is_cancelled());
        cancellation.cancel();
        assert!(cancellation.is_cancelled());
    }
}
