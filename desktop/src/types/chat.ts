import type { AiErrorPayload } from "./ai";

export type Role = "user" | "assistant";

export type MessageStatus = "streaming" | "complete" | "error" | "cancelled";

export interface ChatMessage {
  id: string;
  role: Role;
  content: string;
  createdAt: number;
  status: MessageStatus;
  error?: AiErrorPayload;
}
