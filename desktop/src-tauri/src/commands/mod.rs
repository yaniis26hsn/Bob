use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, State};

use crate::ai::{
    AiError, AiErrorCode, AiService, AiState, AiStatus, AiStreamEvent, AiStreamRequest,
    GeminiProvider, DEFAULT_MODEL, PROVIDER_ID,
};
use crate::security;

const MAX_PROMPT_CHARS: usize = 32_000;

fn service_from_stored_key() -> Result<AiService<GeminiProvider>, AiError> {
    let api_key = security::load_api_key(PROVIDER_ID)?.ok_or_else(AiError::missing_api_key)?;
    let provider = GeminiProvider::new(api_key, DEFAULT_MODEL)?;
    Ok(AiService::new(provider))
}

#[tauri::command]
pub fn ai_get_status() -> AiStatus {
    AiStatus::current(security::is_configured(PROVIDER_ID))
}

#[tauri::command]
pub async fn ai_set_api_key(key: String) -> Result<AiStatus, AiError> {
    security::store_api_key(PROVIDER_ID, &key)?;
    Ok(AiStatus::current(true))
}

#[tauri::command]
pub async fn ai_clear_api_key() -> Result<AiStatus, AiError> {
    security::remove_api_key(PROVIDER_ID)?;
    Ok(AiStatus::current(false))
}

#[tauri::command]
pub async fn ai_test_connection() -> Result<(), AiError> {
    service_from_stored_key()?.test_connection().await
}

#[tauri::command]
pub async fn ai_stream(
    app: AppHandle,
    state: State<'_, AiState>,
    request: AiStreamRequest,
    channel: Channel<AiStreamEvent>,
) -> Result<(), AiError> {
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
    let service = service_from_stored_key()?;
    let cancellation = state.register(&request.generation_id);
    let generation_id = request.generation_id;

    tauri::async_runtime::spawn(async move {
        let _ = channel.send(AiStreamEvent::Started {
            model: service.model().to_string(),
        });

        let mut on_token = |text: String| {
            let _ = channel.send(AiStreamEvent::Delta { text });
        };

        let result = service
            .stream(prompt, cancellation.clone(), &mut on_token)
            .await;

        match result {
            Ok(()) => {
                let _ = channel.send(AiStreamEvent::Done {
                    stopped: cancellation.is_cancelled(),
                });
            }
            Err(error) if error.code == AiErrorCode::Cancelled => {
                let _ = channel.send(AiStreamEvent::Done { stopped: true });
            }
            Err(error) => {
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
