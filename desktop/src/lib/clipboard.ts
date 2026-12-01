import { readText as tauriReadText, writeText as tauriWriteText } from "@tauri-apps/plugin-clipboard-manager";

import { isTauri } from "./tauri";

/**
 * Copy text to the clipboard. Prefers the Tauri clipboard plugin (works in the
 * desktop webview) and falls back to the browser API when available.
 */
export async function copyText(text: string): Promise<void> {
  if (isTauri()) {
    try {
      await tauriWriteText(text);
      return;
    } catch {
      // Fall through to the browser API.
    }
  }

  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Clipboard unavailable; nothing safe left to try.
  }
}

/**
 * Read text from the clipboard exactly once, only when the user explicitly
 * asks. Never monitors continuously.
 */
export async function readText(): Promise<string> {
  if (isTauri()) {
    return tauriReadText();
  }
  return navigator.clipboard.readText();
}
