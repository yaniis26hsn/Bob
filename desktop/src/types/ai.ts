export type AiErrorCode =
  | "missing_api_key"
  | "invalid_api_key"
  | "unauthorized"
  | "rate_limited"
  | "quota_exceeded"
  | "network_error"
  | "timeout"
  | "model_unavailable"
  | "provider_outage"
  | "invalid_request"
  | "unsupported_capability"
  | "key_store_error"
  | "cancelled"
  | "unknown";

export type AiErrorAction = "open_settings" | "retry";

export interface AiErrorPayload {
  code: AiErrorCode;
  message: string;
  action?: AiErrorAction | null;
}

export interface AiStatus {
  provider: string;
  providerLabel: string;
  model: string;
  configured: boolean;
  /** Whether the current model can interpret images attached to a turn. */
  supportsVision: boolean;
}

/** A provider the app can talk to, as described by the Rust catalog. */
export interface ProviderInfo {
  id: string;
  label: string;
  model: string;
  keyUrl: string;
  /** Whether the default model can interpret images attached to a turn. */
  supportsVision: boolean;
}

/** Size of the temporary conversation context, in messages. */
export interface SessionInfo {
  turns: number;
  contextTurns: number;
}

/** Events streamed from Rust over a Tauri channel. */
export type AiStreamEvent =
  | { type: "started"; model: string }
  | { type: "delta"; text: string }
  | { type: "done"; stopped: boolean }
  | { type: "error"; error: AiErrorPayload };
