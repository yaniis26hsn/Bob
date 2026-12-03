use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, State};

use crate::ai::catalog::{self, ProviderDescriptor};
use crate::ai::{
    AiError, AiErrorCode, AiService, AiState, AiStatus, AiStreamEvent, AiStreamRequest,
    GenAiProvider, ProviderInfo, Preferences, PreferencesState, SessionInfo, SessionState,
    SystemPromptOptions,
};
use crate::ai::provider::Attachment;
use crate::security;

const MAX_PROMPT_CHARS: usize = 32_000;

fn descriptor_or_error(provider: &str) -> Result<&'static ProviderDescriptor, AiError> {
    // An empty selection falls back to the default provider, so an older
    // frontend (or a cleared preference) still works.
    let id = if provider.trim().is_empty() {
        catalog::default_provider().id
    } else {
        provider
    };

    catalog::descriptor(id)
        .ok_or_else(|| AiError::invalid_request("That AI provider isn't supported."))
}

/// Builds a service for the selected provider using the stored key. The key is
/// read here and moved straight into the client, so it never crosses the IPC
/// boundary.
fn service_for(
    descriptor: &'static ProviderDescriptor,
) -> Result<AiService<GenAiProvider>, AiError> {
    let api_key =
        security::load_api_key(descriptor.id)?.ok_or_else(AiError::missing_api_key)?;
    let provider = GenAiProvider::new(descriptor, api_key)?;
    Ok(AiService::new(provider))
}

/// Builds the system prompt options from persisted preferences plus any
/// per-request overrides.
fn system_prompt_options(prefs: &Preferences) -> SystemPromptOptions {
    SystemPromptOptions {
        style: prefs.response_style,
        code_mode: prefs.code_mode,
        custom_instructions: prefs.custom_instructions.clone(),
        explanation_level: prefs.explanation_level,
    }
}

#[tauri::command]
pub fn ai_list_providers() -> Vec<ProviderInfo> {
    catalog::DESCRIPTORS
        .iter()
        .map(ProviderInfo::from_descriptor)
        .collect()
}

#[tauri::command]
pub fn ai_get_status(provider: String) -> Result<AiStatus, AiError> {
    let descriptor = descriptor_or_error(&provider)?;
    Ok(ProviderInfo::from_descriptor(descriptor)
        .status(security::is_configured(descriptor.id)))
}

#[tauri::command]
pub async fn ai_set_api_key(provider: String, key: String) -> Result<AiStatus, AiError> {
    let descriptor = descriptor_or_error(&provider)?;
    security::store_api_key(descriptor.id, &key)?;
    Ok(ProviderInfo::from_descriptor(descriptor).status(true))
}

#[tauri::command]
pub async fn ai_clear_api_key(provider: String) -> Result<AiStatus, AiError> {
    let descriptor = descriptor_or_error(&provider)?;
    security::remove_api_key(descriptor.id)?;
    Ok(ProviderInfo::from_descriptor(descriptor).status(false))
}

#[tauri::command]
pub async fn ai_test_connection(provider: String) -> Result<(), AiError> {
    let descriptor = descriptor_or_error(&provider)?;
    service_for(descriptor)?.test_connection().await
}

#[tauri::command]
pub fn session_info(session: State<'_, SessionState>) -> SessionInfo {
    session.info()
}

#[tauri::command]
pub fn session_clear(session: State<'_, SessionState>) {
    session.clear();
}

#[tauri::command]
pub fn preferences_get(prefs: State<'_, PreferencesState>) -> Preferences {
    prefs.get()
}

#[tauri::command]
pub fn preferences_set(prefs: State<'_, PreferencesState>, partial: serde_json::Value) -> Preferences {
    prefs.merge(partial)
}

#[tauri::command]
pub async fn ai_stream(
    app: AppHandle,
    state: State<'_, AiState>,
    session: State<'_, SessionState>,
    prefs: State<'_, PreferencesState>,
    provider: String,
    request: AiStreamRequest,
    channel: Channel<AiStreamEvent>,
) -> Result<(), AiError> {
    let descriptor = descriptor_or_error(&provider)?;

    let prompt = request.prompt.trim().to_string();
    if prompt.is_empty() {
        return Err(AiError::invalid_request("Type a message first."));
    }
    if prompt.chars().count() > MAX_PROMPT_CHARS {
        return Err(AiError::invalid_request(
            "That message is too long. Shorten it and try again.",
        ));
    }

    // Resolve the key before spawning so missing/invalid keyring states reject
    // the invoke immediately and can be shown as a normal error message.
    let service = service_for(descriptor)?;

    // Images only go to models that support vision.
    if !request.attachments.is_empty() && !service.supports_vision() {
        return Err(AiError::invalid_request(
            "This provider doesn't support images.",
        ));
    }

    // Decode attachments (base64 -> bytes). They are sent with this turn only
    // and are not stored in the session context.
    let attachments = request
        .attachments
        .into_iter()
        .map(|a| {
            let data = base64::Engine::decode(
                &base64::engine::general_purpose::STANDARD,
                &a.data,
            )
            .map_err(|e| {
                AiError::invalid_request(format!("Invalid attachment data: {e}"))
            })?;
            Ok(Attachment {
                mime_type: a.mime_type,
                data,
                name: a.name,
            })
        })
        .collect::<Result<Vec<_>, AiError>>()?;

    // Snapshot preferences and context now, so a prompt sent while another
    // generation is finishing still gets a coherent view.
    let prefs_snapshot = prefs.get();
    let options = system_prompt_options(&prefs_snapshot);
    let model_override = request
        .model
        .clone()
        .filter(|m| !m.is_empty());
    let context = session.prepare(&prompt, request.retry);
    let cancellation = state.register(&request.generation_id);
    let generation_id = request.generation_id;

    tauri::async_runtime::spawn(async move {
        let mut collected = String::new();
        let _ = channel.send(AiStreamEvent::Started {
            model: service.model().to_string(),
        });

        let mut on_token = |text: String| {
            collected.push_str(&text);
            let _ = channel.send(AiStreamEvent::Delta { text });
        };

        let result = service
            .stream(
                context,
                attachments,
                model_override.as_deref(),
                options,
                cancellation.clone(),
                &mut on_token,
            )
            .await;

        match result {
            Ok(()) => {
                let stopped = cancellation.is_cancelled();
                // Partial answers (stopped generations) are kept so the next
                // follow-up can still refer to what was already said.
                app.state::<SessionState>().record_assistant(&collected);
                let _ = channel.send(AiStreamEvent::Done { stopped });
            }
            Err(error) if error.code == AiErrorCode::Cancelled => {
                app.state::<SessionState>().record_assistant(&collected);
                let _ = channel.send(AiStreamEvent::Done { stopped: true });
            }
            Err(error) => {
                // Failed answers are not stored: the user turn stays in the
                // context so Retry can resend the same prompt.
                let _ = channel.send(AiStreamEvent::Error { error });
            }
        }

        app.state::<AiState>().finish(&generation_id);
    });

    Ok(())
}

#[tauri::command]
pub fn ai_cancel(state: State<'_, AiState>, generation_id: String) {
    state.cancel(&generation_id);
}
