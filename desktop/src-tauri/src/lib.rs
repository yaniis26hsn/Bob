mod ai;
mod commands;
mod security;
mod tray;
mod window;

use ai::{AiState, SessionState};
use tauri::WindowEvent;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Ensure a single running instance: a second launch focuses Bob instead.
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            window::show_main(app);
        }))
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_opener::init())
        .manage(AiState::default())
        .manage(SessionState::default())
        .invoke_handler(tauri::generate_handler![
            commands::ai_list_providers,
            commands::ai_get_status,
            commands::ai_set_api_key,
            commands::ai_clear_api_key,
            commands::ai_test_connection,
            commands::ai_stream,
            commands::ai_cancel,
            commands::session_info,
            commands::session_clear,
        ])
        .setup(|app| {
            tray::create_tray(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing the widget hides it (keeps the session); quitting is
            // done through the tray. This keeps "hide" distinct from "quit".
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Bob");
}
