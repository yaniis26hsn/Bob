import type { AiErrorPayload } from "./ai";

export type AttachmentKind = "image";

export interface Attachment {
  id: string;
  kind: AttachmentKind;
  mimeType: string;
  /** Base64-encoded payload (no `data:` prefix). */
  data: string;
  name?: string;
}

export type Role = "user" | "assistant";

export type MessageStatus = "streaming" | "complete" | "error" | "cancelled";

export interface ChatMessage {
  id: string;
  role: Role;
  content: string;
  attachments: Attachment[];
  createdAt: number;
  status: MessageStatus;
  error?: AiErrorPayload;
}
