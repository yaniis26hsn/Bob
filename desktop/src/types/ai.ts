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
}

/** Events streamed from Rust over a Tauri channel. */
export type AiStreamEvent =
  | { type: "started"; model: string }
  | { type: "delta"; text: string }
  | { type: "done"; stopped: boolean }
  | { type: "error"; error: AiErrorPayload };
