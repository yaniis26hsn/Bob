use image::ImageEncoder;

/// Captures the primary monitor once and returns it as a base64-encoded PNG.
/// Only runs when the user explicitly triggers it — never continuous, never
/// silent. The frontend shows a preview and lets the user cancel before the
/// image is ever sent to the AI.
#[tauri::command]
pub fn screen_capture() -> Result<String, String> {
    let monitors = xcap::Monitor::all().map_err(|e| format!("Screen capture failed: {e}"))?;

    let primary = monitors
        .iter()
        .find(|monitor| monitor.is_primary().unwrap_or(false))
        .or_else(|| monitors.first())
        .ok_or_else(|| "No monitor found".to_string())?;

    let image = primary
        .capture_image()
        .map_err(|e| format!("Couldn't capture the screen: {e}"))?;

    let mut buf = Vec::new();
    image::codecs::png::PngEncoder::new(&mut buf)
        .write_image(
            image.as_raw(),
            image.width(),
            image.height(),
            image::ExtendedColorType::Rgba8.into(),
        )
        .map_err(|e| format!("Couldn't encode the screenshot: {e}"))?;

    Ok(base64::Engine::encode(
        &base64::engine::general_purpose::STANDARD,
        &buf,
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn screen_capture_command_exists() {
        // Proves the module compiles; real capture is exercised at runtime
        // and requires a display, so it isn't unit-tested here.
        let _: fn() -> Result<String, String> = screen_capture;
    }
}
