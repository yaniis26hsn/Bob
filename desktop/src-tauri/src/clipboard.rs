use tauri::AppHandle;
use tauri_plugin_clipboard_manager::ClipboardExt as _;

/// Reads the clipboard exactly once, only when the user explicitly asks.
/// Nothing is monitored continuously, and nothing is written back.
#[tauri::command]
pub fn clipboard_read(app: AppHandle) -> Result<String, String> {
    app.clipboard()
        .read_text()
        .map_err(|e| format!("Couldn't read the clipboard: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clipboard_command_exists() {
        // Proves the module compiles; real behavior is exercised through the
        // Tauri plugin at runtime.
        let _: fn(tauri::AppHandle) -> Result<String, String> = clipboard_read;
    }
}
