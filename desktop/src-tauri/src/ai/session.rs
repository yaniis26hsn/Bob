use std::sync::Mutex;

use serde::Serialize;

/// Context limits.
///
/// Bob keeps follow-ups useful without letting prompts grow without bound: only
/// a recent window of the conversation is sent, and it is capped by a rough
/// token budget. Older turns stay visible on screen but leave the prompt, which
/// keeps costs predictable and stops an unrelated topic from dragging the whole
/// conversation along.
const MAX_CONTEXT_TURNS: usize = 12;
const MAX_CONTEXT_TOKENS: usize = 6_000;
/// Hard cap on what the app keeps in memory for one temporary session.
const MAX_KEPT_TURNS: usize = 40;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TurnRole {
    User,
    Assistant,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ChatTurn {
    pub role: TurnRole,
    pub content: String,
}

impl ChatTurn {
    pub fn user(content: impl Into<String>) -> Self {
        Self {
            role: TurnRole::User,
            content: content.into(),
        }
    }

    pub fn assistant(content: impl Into<String>) -> Self {
        Self {
            role: TurnRole::Assistant,
            content: content.into(),
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionInfo {
    /// Messages currently held in memory for this temporary session.
    pub turns: usize,
    /// Messages that were actually sent as context in the last request.
    pub context_turns: usize,
}

/// The temporary conversation context.
///
/// Lives only in memory: hiding Bob keeps it, New Chat / closing the session /
/// quitting drops it. Nothing is ever written to disk.
#[derive(Debug, Default)]
pub struct SessionState {
    turns: Mutex<Vec<ChatTurn>>,
}

impl SessionState {
    fn lock(&self) -> std::sync::MutexGuard<'_, Vec<ChatTurn>> {
        self.turns
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    pub fn clear(&self) {
        self.lock().clear();
    }

    pub fn info(&self) -> SessionInfo {
        let turns = self.lock();
        SessionInfo {
            turns: turns.len(),
            context_turns: select_context(&turns).len(),
        }
    }

    /// Records the new prompt (or reuses the existing one on retry) and returns
    /// the bounded context to send to the provider.
    ///
    /// On retry the trailing answer is dropped first, so a failed or stopped
    /// attempt is replaced instead of being stacked into the context.
    pub fn prepare(&self, prompt: &str, retry: bool) -> Vec<ChatTurn> {
        let mut turns = self.lock();

        if retry {
            // Only the prompt being retried is reused. If the session moved on,
            // the prompt is appended instead of corrupting the history.
            let last_user_matches = turns
                .iter()
                .rev()
                .find(|turn| turn.role == TurnRole::User)
                .map(|turn| turn.content == prompt)
                .unwrap_or(false);

            if last_user_matches {
                // Drop the failed or stopped answer that is being replaced.
                while matches!(turns.last(), Some(turn) if turn.role == TurnRole::Assistant) {
                    turns.pop();
                }
            } else {
                turns.push(ChatTurn::user(prompt));
            }
        } else {
            turns.push(ChatTurn::user(prompt));
        }

        trim_kept(&mut turns);
        select_context(&turns)
    }

    /// Stores an assistant answer. Partial answers (stopped generations) are
    /// kept so the next follow-up can still refer to them.
    pub fn record_assistant(&self, text: &str) {
        let text = text.trim();
        if text.is_empty() {
            return;
        }

        let mut turns = self.lock();
        // A retry replaces the previous answer rather than appending to it.
        if matches!(turns.last(), Some(turn) if turn.role == TurnRole::Assistant) {
            turns.pop();
        }
        turns.push(ChatTurn::assistant(text));
        trim_kept(&mut turns);
    }
}

/// Rough token estimate: ~4 characters per token, which is close enough for a
/// safety budget and avoids shipping a tokenizer for every provider.
fn estimate_tokens(text: &str) -> usize {
    (text.chars().count() + 3) / 4
}

fn trim_kept(turns: &mut Vec<ChatTurn>) {
    if turns.len() > MAX_KEPT_TURNS {
        let excess = turns.len() - MAX_KEPT_TURNS;
        turns.drain(..excess);
    }
    // Never start a request with a dangling answer.
    while matches!(turns.first(), Some(turn) if turn.role == TurnRole::Assistant) {
        turns.remove(0);
    }
}

fn select_context(turns: &[ChatTurn]) -> Vec<ChatTurn> {
    let window = &turns[turns.len().saturating_sub(MAX_CONTEXT_TURNS)..];

    // Walk backwards so the newest turn (the prompt) always survives, then
    // stop as soon as the budget is spent.
    let mut selected: Vec<ChatTurn> = Vec::new();
    let mut tokens = 0;
    for turn in window.iter().rev() {
        let cost = estimate_tokens(&turn.content) + 4;
        if !selected.is_empty() && tokens + cost > MAX_CONTEXT_TOKENS {
            break;
        }
        tokens += cost;
        selected.push(turn.clone());
    }
    selected.reverse();
    selected
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_fresh_session_sends_only_the_prompt() {
        let session = SessionState::default();
        let context = session.prepare("hello", false);
        assert_eq!(context, vec![ChatTurn::user("hello")]);
    }

    #[test]
    fn follow_ups_include_previous_turns_in_order() {
        let session = SessionState::default();
        session.prepare("What is Rust?", false);
        session.record_assistant("A systems language.");
        let context = session.prepare("Who makes it?", false);

        assert_eq!(
            context,
            vec![
                ChatTurn::user("What is Rust?"),
                ChatTurn::assistant("A systems language."),
                ChatTurn::user("Who makes it?"),
            ]
        );
    }

    #[test]
    fn retry_does_not_duplicate_the_user_turn() {
        let session = SessionState::default();
        session.prepare("hello", false);

        let context = session.prepare("hello", true);
        assert_eq!(context, vec![ChatTurn::user("hello")]);
        assert_eq!(session.info().turns, 1);
    }

    #[test]
    fn retry_drops_the_previous_answer() {
        let session = SessionState::default();
        session.prepare("hello", false);
        session.record_assistant("partial ans");

        let context = session.prepare("hello", true);
        assert_eq!(context, vec![ChatTurn::user("hello")]);
    }

    #[test]
    fn retry_recovers_when_the_prompt_is_missing() {
        let session = SessionState::default();
        session.prepare("other", false);
        session.record_assistant("answer");

        let context = session.prepare("hello", true);
        assert_eq!(
            context,
            vec![
                ChatTurn::user("other"),
                ChatTurn::assistant("answer"),
                ChatTurn::user("hello"),
            ]
        );
    }

    #[test]
    fn context_is_bounded_by_the_recent_window() {
        let session = SessionState::default();
        for index in 0..20 {
            session.prepare(&format!("question {index}"), false);
            session.record_assistant(&format!("answer {index}"));
        }

        let context = session.prepare("latest", false);
        assert!(context.len() <= MAX_CONTEXT_TURNS);
        assert_eq!(context.last(), Some(&ChatTurn::user("latest")));
    }

    #[test]
    fn context_is_bounded_by_the_token_budget() {
        let session = SessionState::default();
        // Each message is ~4k chars => ~1k tokens.
        let long = "x".repeat(4_000);
        for _ in 0..12 {
            session.prepare(&long, false);
            session.record_assistant(&long);
        }

        let context = session.prepare("latest", false);
        let tokens: usize = context.iter().map(|turn| estimate_tokens(&turn.content) + 4).sum();
        assert!(tokens <= MAX_CONTEXT_TOKENS + estimate_tokens("latest") + 4);
        assert_eq!(context.last(), Some(&ChatTurn::user("latest")));
    }

    #[test]
    fn clear_forgets_everything() {
        let session = SessionState::default();
        session.prepare("hello", false);
        session.record_assistant("hi");
        session.clear();

        assert_eq!(session.info().turns, 0);
        assert_eq!(session.prepare("new topic", false), vec![ChatTurn::user("new topic")]);
    }

    #[test]
    fn empty_answers_are_not_stored() {
        let session = SessionState::default();
        session.prepare("hello", false);
        session.record_assistant("   ");
        assert_eq!(session.info().turns, 1);
    }

    #[test]
    fn answers_replace_a_previous_answer_instead_of_stacking() {
        let session = SessionState::default();
        session.prepare("hello", false);
        session.record_assistant("first");
        session.record_assistant("second");

        assert_eq!(session.info().turns, 2);
        let context = session.prepare("next", false);
        assert_eq!(
            context,
            vec![
                ChatTurn::user("hello"),
                ChatTurn::assistant("second"),
                ChatTurn::user("next"),
            ]
        );
    }
}
