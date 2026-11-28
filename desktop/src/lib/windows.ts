import { WebviewWindow } from "@tauri-apps/api/webviewWindow";

/** Bring the assistant widget forward and focus it. */
export async function showMain(): Promise<void> {
  const main = await WebviewWindow.getByLabel("main");
  if (!main) return;
  await main.show();
  await main.unminimize();
  await main.setFocus();
}

/** Hide the assistant widget without ending the session. */
export async function hideMain(): Promise<void> {
  const main = await WebviewWindow.getByLabel("main");
  await main?.hide();
}
