import { Channel, invoke } from "@tauri-apps/api/core";

import type {
  AiErrorPayload,
  AiStatus,
  AiStreamEvent,
  Preferences,
  ProviderInfo,
  SessionInfo,
} from "../types/ai";
import { streamMockResponse } from "./mock";
import { isTauri } from "./tauri";

export type {
  AiErrorPayload,
  AiStatus,
  Preferences,
  ProviderInfo,
  SessionInfo,
} from "../types/ai";

export interface ChatStreamHandlers {
  onStarted?: (model: string) => void;
  onDelta: (text: string) => void;
  onDone: (stopped: boolean) => void;
  onError: (error: AiErrorPayload) => void;
}

export interface ChatStreamHandle {
  cancel: () => void;
}

export interface ChatStreamOptions {
  provider: string;
  prompt: string;
  generationId: string;
  /** Retries reuse the prompt already stored in the session. */
  retry?: boolean;
  /** Attachments sent with this turn only; they are not stored in the session context. */
  attachments?: Array<{
    mimeType: string;
    /** Base64-encoded payload (no `data:` prefix). */
    data: string;
    name?: string;
  }>;
  /** Optional model override for this turn only (mid-session switch without losing context). */
  model?: string;
}

/** Shared copy for the most common recovery path. */
export const MISSING_API_KEY_ERROR: AiErrorPayload = {
  code: "missing_api_key",
  message: "Add your API key in Settings to start chatting.",
  action: "open_settings",
};

const MOCK_PROVIDERS: ProviderInfo[] = [
  {
    id: "mock",
    label: "Mock provider",
    model: "mock-stream",
    keyUrl: "",
    supportsVision: false,
  },
];

const MOCK_STATUS: AiStatus = {
  provider: "mock",
  providerLabel: "Mock provider",
  model: "mock-stream",
  configured: true,
  supportsVision: false,
};

const MOCK_SESSION: SessionInfo = { turns: 0, contextTurns: 0 };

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
        : "Something went wrong while contacting the AI provider. Try again.",
    action: "retry",
  };
}

export async function listProviders(): Promise<ProviderInfo[]> {
  if (!isTauri()) return MOCK_PROVIDERS;
  return invoke<ProviderInfo[]>("ai_list_providers");
}

export async function getAiStatus(provider: string): Promise<AiStatus> {
  if (!isTauri()) return MOCK_STATUS;
  return invoke<AiStatus>("ai_get_status", { provider });
}

export async function setApiKey(
  provider: string,
  key: string,
): Promise<AiStatus> {
  if (!isTauri()) return MOCK_STATUS;
  return invoke<AiStatus>("ai_set_api_key", { provider, key });
}

export async function clearApiKey(provider: string): Promise<AiStatus> {
  if (!isTauri()) return MOCK_STATUS;
  return invoke<AiStatus>("ai_clear_api_key", { provider });
}

export async function testConnection(provider: string): Promise<void> {
  if (!isTauri()) return;
  await invoke("ai_test_connection", { provider });
}

export async function getSessionInfo(): Promise<SessionInfo> {
  if (!isTauri()) return MOCK_SESSION;
  return invoke<SessionInfo>("session_info");
}

export async function clearSession(): Promise<void> {
  if (!isTauri()) return;
  await invoke("session_clear");
}

export async function getHotkey(): Promise<string> {
  if (!isTauri()) return "CommandOrControl+Space";
  return invoke<string>("hotkey_get");
}

export async function setHotkey(shortcut: string): Promise<void> {
  if (!isTauri()) return;
  await invoke("hotkey_set", { shortcut });
}

/**
 * Starts a generation and forwards provider events to the caller.
 *
 * The invoke itself resolves as soon as Rust has accepted the request; tokens
 * arrive over the channel afterwards. Outside Tauri (plain `vite dev`) the
 * mock stream keeps the UI usable.
 */
export function streamChat(
  options: ChatStreamOptions,
  handlers: ChatStreamHandlers,
): ChatStreamHandle {
  const { provider, prompt, generationId, retry = false, attachments = [], model } =
    options;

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

  void invoke("ai_stream", {
    provider,
    request: {
      generationId,
      prompt,
      retry,
      model,
      attachments: attachments.map((a) => ({
        mimeType: a.mimeType,
        data: a.data,
        name: a.name,
      })),
    },
    channel,
  }).catch((error) => handlers.onError(normalizeAiError(error)));

  return {
    cancel: () => {
      void invoke("ai_cancel", { generationId }).catch(() => {
        // The generation may already be finished; nothing to do.
      });
    },
  };
}

export async function getPreferences(): Promise<Preferences> {
  if (!isTauri()) {
    return {
      defaultProvider: "gemini",
      defaultModels: {},
      responseStyle: "balanced",
      codeMode: false,
      customInstructions: "",
      explanationLevel: "beginner",
    };
  }
  return invoke<Preferences>("preferences_get");
}

export async function setPreferences(
  partial: Partial<Preferences>,
): Promise<Preferences> {
  if (!isTauri()) {
    return {
      defaultProvider: "gemini",
      defaultModels: {},
      responseStyle: "balanced",
      codeMode: false,
      customInstructions: "",
      explanationLevel: "beginner",
      ...partial,
    };
  }
  return invoke<Preferences>("preferences_set", partial);
}
