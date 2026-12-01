use std::sync::Mutex;
use tauri::{AppHandle, State};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use crate::window;

pub const DEFAULT_SHORTCUT: &str = "CommandOrControl+Space";

/// Persisted user preference for the global shortcut that opens/focuses Bob.
pub struct HotkeyState {
    current: Mutex<String>,
}

impl HotkeyState {
    pub fn new() -> Self {
        Self {
            current: Mutex::new(DEFAULT_SHORTCUT.to_string()),
        }
    }

    pub fn get(&self) -> String {
        self.current.lock().unwrap().clone()
    }

    /// Validates and stores a new shortcut string. Returns an error if the
    /// string isn't a valid accelerator.
    pub fn set(&self, shortcut: String) -> Result<(), String> {
        shortcut
            .parse::<tauri_plugin_global_shortcut::Shortcut>()
            .map_err(|e| format!("Invalid shortcut: {e}"))?;
        let mut current = self.current.lock().unwrap();
        if *current == shortcut {
            return Ok(());
        }
        *current = shortcut;
        Ok(())
    }
}

impl Default for HotkeyState {
    fn default() -> Self {
        Self::new()
    }
}

/// Reads the currently configured global shortcut.
#[tauri::command]
pub fn hotkey_get(state: State<'_, HotkeyState>) -> String {
    state.get()
}

/// Stores a new global shortcut and re-registers it so it takes effect
/// immediately.
#[tauri::command]
pub fn hotkey_set(
    app: AppHandle,
    state: State<'_, HotkeyState>,
    shortcut: String,
) -> Result<(), String> {
    state.set(shortcut.clone())?;

    let global_shortcut = app.global_shortcut();
    global_shortcut
        .unregister_all()
        .map_err(|e: tauri_plugin_global_shortcut::Error| e.to_string())?;
    global_shortcut
        .on_shortcut(shortcut.as_str(), move |app_handle, _, event| {
            if event.state == ShortcutState::Pressed {
                window::show_main(app_handle);
            }
        })
        .map_err(|e| format!("Couldn't register shortcut: {e}"))?;

    Ok(())
}

/// Registers the default shortcut once at startup.
pub fn register_default(app: &AppHandle, state: &HotkeyState) -> tauri::Result<()> {
    let shortcut = state.get();
    app.global_shortcut().on_shortcut(shortcut.as_str(), move |app_handle, _, event| {
        if event.state == ShortcutState::Pressed {
            window::show_main(app_handle);
        }
    }).map_err(|e| {
        tauri::Error::from(std::io::Error::new(std::io::ErrorKind::Other, e.to_string()))
    })?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_shortcut_is_valid() {
        let state = HotkeyState::new();
        state.set(DEFAULT_SHORTCUT.to_string()).unwrap();
        assert_eq!(state.get(), DEFAULT_SHORTCUT);
    }

    #[test]
    fn invalid_shortcut_is_rejected() {
        let state = HotkeyState::new();
        assert!(state.set("not-a-shortcut".to_string()).is_err());
        assert!(state.set("".to_string()).is_err());
    }

    #[test]
    fn changing_shortcut_stores_the_new_value() {
        let state = HotkeyState::new();
        state.set("CommandOrControl+Shift+B".to_string()).unwrap();
        assert_eq!(state.get(), "CommandOrControl+Shift+B");
    }
}
