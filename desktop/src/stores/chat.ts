import { create } from "zustand";

import { streamMockResponse } from "../lib/mock";
import type { ChatMessage } from "../types/chat";

let sequence = 0;
const nextId = () => `m_${Date.now().toString(36)}_${sequence++}`;

interface CancellationToken {
  cancelled: boolean;
}

interface ChatState {
  messages: ChatMessage[];
  isGenerating: boolean;
  send: (text: string) => Promise<void>;
  cancel: () => void;
  retry: (assistantId: string) => Promise<void>;
  newChat: () => void;
}

export const useChatStore = create<ChatState>((set, get) => {
  // One generation at a time. Each run owns a token so a cancelled run can
  // never interfere with a newer one.
  let activeToken: CancellationToken | null = null;

  const finish = (
    id: string,
    token: CancellationToken,
    status: ChatMessage["status"],
    error?: string,
  ) => {
    const isCurrent = activeToken === token;
    if (isCurrent) activeToken = null;
    set((state) => ({
      isGenerating: isCurrent ? false : state.isGenerating,
      messages: state.messages.map((message) =>
        message.id === id ? { ...message, status, error } : message,
      ),
    }));
  };

  const run = async (
    id: string,
    prompt: string,
    token: CancellationToken,
  ) => {
    try {
      await streamMockResponse(prompt, {
        isCancelled: () => token.cancelled,
        onToken: (chunk) => {
          set((state) => ({
            messages: state.messages.map((message) =>
              message.id === id
                ? { ...message, content: message.content + chunk }
                : message,
            ),
          }));
        },
      });
      finish(id, token, token.cancelled ? "cancelled" : "complete");
    } catch (error) {
      finish(
        id,
        token,
        "error",
        error instanceof Error ? error.message : String(error),
      );
    }
  };

  return {
    messages: [],
    isGenerating: false,

    send: async (text) => {
      const prompt = text.trim();
      // Guard against duplicate sends from rapid clicks / Enter spam.
      if (!prompt || get().isGenerating) return;

      const token: CancellationToken = { cancelled: false };
      activeToken = token;

      const user: ChatMessage = {
        id: nextId(),
        role: "user",
        content: prompt,
        createdAt: Date.now(),
        status: "complete",
      };
      const assistant: ChatMessage = {
        id: nextId(),
        role: "assistant",
        content: "",
        createdAt: Date.now(),
        status: "streaming",
      };

      set((state) => ({
        messages: [...state.messages, user, assistant],
        isGenerating: true,
      }));

      await run(assistant.id, prompt, token);
    },

    cancel: () => {
      if (activeToken) {
        activeToken.cancelled = true;
        activeToken = null;
      }
      set((state) => ({
        isGenerating: false,
        messages: state.messages.map((message) =>
          message.status === "streaming"
            ? { ...message, status: "cancelled" }
            : message,
        ),
      }));
    },

    retry: async (assistantId) => {
      if (get().isGenerating) return;

      const { messages } = get();
      const index = messages.findIndex((message) => message.id === assistantId);
      if (index < 1) return;

      const prompt = messages[index - 1];
      if (prompt.role !== "user") return;

      const token: CancellationToken = { cancelled: false };
      activeToken = token;

      set((state) => ({
        isGenerating: true,
        messages: state.messages.map((message) =>
          message.id === assistantId
            ? { ...message, content: "", status: "streaming", error: undefined }
            : message,
        ),
      }));

      await run(assistantId, prompt.content, token);
    },

    newChat: () => {
      if (activeToken) {
        activeToken.cancelled = true;
        activeToken = null;
      }
      set({ messages: [], isGenerating: false });
    },
  };
});
