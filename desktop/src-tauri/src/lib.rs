mod ai;
mod clipboard;
mod commands;
mod hotkey;
mod screen;
mod selection;
mod security;
mod tray;
mod window;

use ai::{AiState, PreferencesState, SessionState};
use hotkey::{register_default, HotkeyState};
use tauri::{Manager, WindowEvent};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Ensure a single running instance: a second launch focuses Bob instead.
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            window::show_main(app);
        }))
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_opener::init())
        // Global shortcut that opens/focuses Bob from another app.
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .manage(AiState::default())
        .manage(SessionState::default())
        .manage(PreferencesState::default())
        .manage(HotkeyState::new())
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
            commands::preferences_get,
            commands::preferences_set,
            crate::clipboard::clipboard_read,
            crate::screen::screen_capture,
            crate::selection::selection_capture,
            crate::hotkey::hotkey_get,
            crate::hotkey::hotkey_set,
        ])
        .setup(|app| {
            tray::create_tray(app)?;
            // Register the default global shortcut once at startup.
            let state = app.state::<HotkeyState>();
            register_default(app.app_handle(), &state)?;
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
