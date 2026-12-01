use std::thread;
use std::time::Duration;
use tauri::AppHandle;
use tauri_plugin_clipboard_manager::ClipboardExt as _;
use windows::Win32::UI::Input::KeyboardAndMouse::{
    keybd_event, KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP,
};

const VK_CONTROL: u8 = 0x11;
const VK_C: u8 = 0x43;

/// Captures the user's current selection by simulating Ctrl+C in the focused
/// app, then reading the clipboard. This overwrites the clipboard, so it's
/// opt-in and clearly communicated in the UI. Used only as a fallback when
/// the focused app doesn't expose its selection directly.
#[tauri::command]
pub fn selection_capture(app: AppHandle) -> Result<String, String> {
    unsafe {
        keybd_event(VK_CONTROL, 0, KEYBD_EVENT_FLAGS(0), 0);
        keybd_event(VK_C, 0, KEYBD_EVENT_FLAGS(0), 0);
        keybd_event(VK_C, 0, KEYEVENTF_KEYUP, 0);
        keybd_event(VK_CONTROL, 0, KEYEVENTF_KEYUP, 0);
    }

    // Give the focused app time to put the selection on the clipboard.
    thread::sleep(Duration::from_millis(150));

    app.clipboard()
        .read_text()
        .map_err(|e| format!("Couldn't read the captured selection: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn selection_capture_command_exists() {
        // Proves the module compiles; real capture needs a focused app and a
        // display, so it isn't unit-tested here.
        let _: fn(tauri::AppHandle) -> Result<String, String> = selection_capture;
    }
}
