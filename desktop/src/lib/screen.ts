import { invoke } from "@tauri-apps/api/core";

import { isTauri } from "./tauri";

/** Captures the primary monitor once and returns it as a base64-encoded PNG. */
export async function screenCapture(): Promise<string> {
  if (!isTauri()) return "";
  return invoke<string>("screen_capture");
}
