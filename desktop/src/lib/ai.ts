import { Channel, invoke } from "@tauri-apps/api/core";

import type { AiErrorPayload, AiStatus, AiStreamEvent } from "../types/ai";
import { streamMockResponse } from "./mock";
import { isTauri } from "./tauri";

export type { AiErrorPayload, AiStatus } from "../types/ai";

export interface ChatStreamHandlers {
  onStarted?: (model: string) => void;
  onDelta: (text: string) => void;
  onDone: (stopped: boolean) => void;
  onError: (error: AiErrorPayload) => void;
}

export interface ChatStreamHandle {
  cancel: () => void;
}

/** Shared copy for the most common recovery path. */
export const MISSING_API_KEY_ERROR: AiErrorPayload = {
  code: "missing_api_key",
  message: "Add your Gemini API key in Settings to start chatting.",
  action: "open_settings",
};

const MOCK_STATUS: AiStatus = {
  provider: "mock",
  providerLabel: "Mock provider",
  model: "mock-stream",
  configured: true,
};

/** Normalizes anything an invoke/channel throws into a displayable error. */
export function normalizeAiError(value: unknown): AiErrorPayload {
  if (value && typeof value === "object") {
    const payload = value as Partial<AiErrorPayload>;
    if (typeof payload.message === "string" && payload.message) {
      return {
        code: payload.code ?? "unknown",
        message: payload.message,
        action: payload.action ?? null,
      };
    }
  }

  return {
    code: "unknown",
    message:
      typeof value === "string" && value
        ? value
        : "Something went wrong while talking to Gemini. Try again.",
    action: "retry",
  };
}

export async function getAiStatus(): Promise<AiStatus> {
  if (!isTauri()) return MOCK_STATUS;
  return invoke<AiStatus>("ai_get_status");
}

export async function setApiKey(key: string): Promise<AiStatus> {
  if (!isTauri()) return MOCK_STATUS;
  return invoke<AiStatus>("ai_set_api_key", { key });
}

export async function clearApiKey(): Promise<AiStatus> {
  if (!isTauri()) return MOCK_STATUS;
  return invoke<AiStatus>("ai_clear_api_key");
}

export async function testConnection(): Promise<void> {
  if (!isTauri()) return;
  await invoke("ai_test_connection");
}

/**
 * Starts a generation and forwards provider events to the caller.
 *
 * The invoke itself resolves as soon as Rust has accepted the request; tokens
 * arrive over the channel afterwards. Outside Tauri (plain `vite dev`) the
 * mock stream keeps the UI usable.
 */
export function streamChat(
  prompt: string,
  generationId: string,
  handlers: ChatStreamHandlers,
): ChatStreamHandle {
  if (!isTauri()) {
    let cancelled = false;
    void streamMockResponse(prompt, {
      isCancelled: () => cancelled,
      onToken: handlers.onDelta,
    })
      .then(() => handlers.onDone(cancelled))
      .catch((error) => handlers.onError(normalizeAiError(error)));

    return {
      cancel: () => {
        cancelled = true;
      },
    };
  }

  const channel = new Channel<AiStreamEvent>();
  channel.onmessage = (event) => {
    switch (event.type) {
      case "started":
        handlers.onStarted?.(event.model);
        break;
      case "delta":
        handlers.onDelta(event.text);
        break;
      case "done":
        handlers.onDone(event.stopped);
        break;
      case "error":
        handlers.onError(event.error);
        break;
    }
  };

  void invoke("ai_stream", { request: { generationId, prompt }, channel }).catch(
    (error) => handlers.onError(normalizeAiError(error)),
  );

  return {
    cancel: () => {
      void invoke("ai_cancel", { generationId }).catch(() => {
        // The generation may already be finished; nothing to do.
      });
    },
  };
}
