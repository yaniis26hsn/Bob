import { create } from "zustand";

import {
  MISSING_API_KEY_ERROR,
  streamChat,
  type AiErrorPayload,
} from "../lib/ai";
import type { ChatMessage, MessageStatus } from "../types/chat";
import { useAiStore } from "./ai";

let sequence = 0;
const nextId = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}_${sequence++}`;

interface CancellationToken {
  id: string;
  cancelled: boolean;
  cancel?: () => void;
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

  const isCurrent = (token: CancellationToken) => activeToken === token;

  const finish = (
    id: string,
    token: CancellationToken,
    status: MessageStatus,
  ) => {
    if (!isCurrent(token)) return;
    activeToken = null;
    set((state) => ({
      isGenerating: false,
      messages: state.messages.map((message) =>
        message.id === id
          ? { ...message, status, error: undefined }
          : message,
      ),
    }));
  };

  const fail = (
    id: string,
    token: CancellationToken,
    error: AiErrorPayload,
  ) => {
    if (!isCurrent(token)) return;
    activeToken = null;
    set((state) => ({
      isGenerating: false,
      messages: state.messages.map((message) =>
        message.id === id ? { ...message, status: "error", error } : message,
      ),
    }));

    // Key problems may mean the stored key changed outside Bob; resync the
    // header so it doesn't keep claiming the provider is connected.
    if (
      error.code === "missing_api_key" ||
      error.code === "invalid_api_key" ||
      error.code === "key_store_error"
    ) {
      void useAiStore.getState().refresh();
    }
  };

  const run = (id: string, prompt: string, token: CancellationToken) => {
    const handle = streamChat(prompt, token.id, {
      onDelta: (text) => {
        if (!isCurrent(token)) return;
        set((state) => ({
          messages: state.messages.map((message) =>
            message.id === id
              ? { ...message, content: message.content + text }
              : message,
          ),
        }));
      },
      onDone: (stopped) => {
        finish(
          id,
          token,
          stopped || token.cancelled ? "cancelled" : "complete",
        );
      },
      onError: (error) => {
        fail(id, token, error);
      },
    });
    token.cancel = handle.cancel;
  };

  const createToken = (): CancellationToken => ({
    id: nextId("g"),
    cancelled: false,
  });

  const missingKey = () => {
    const status = useAiStore.getState().status;
    return Boolean(status && !status.configured);
  };

  return {
    messages: [],
    isGenerating: false,

    send: async (text) => {
      const prompt = text.trim();
      // Guard against duplicate sends from rapid clicks / Enter spam.
      if (!prompt || get().isGenerating) return;

      const user: ChatMessage = {
        id: nextId("m"),
        role: "user",
        content: prompt,
        createdAt: Date.now(),
        status: "complete",
      };

      if (missingKey()) {
        const assistant: ChatMessage = {
          id: nextId("m"),
          role: "assistant",
          content: "",
          createdAt: Date.now(),
          status: "error",
          error: MISSING_API_KEY_ERROR,
        };
        set((state) => ({ messages: [...state.messages, user, assistant] }));
        return;
      }

      const token = createToken();
      activeToken = token;

      const assistant: ChatMessage = {
        id: nextId("m"),
        role: "assistant",
        content: "",
        createdAt: Date.now(),
        status: "streaming",
      };

      set((state) => ({
        messages: [...state.messages, user, assistant],
        isGenerating: true,
      }));

      run(assistant.id, prompt, token);
    },

    cancel: () => {
      const token = activeToken;
      if (token) {
        token.cancelled = true;
        token.cancel?.();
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

      if (missingKey()) {
        set((state) => ({
          messages: state.messages.map((message) =>
            message.id === assistantId
              ? {
                  ...message,
                  status: "error",
                  error: MISSING_API_KEY_ERROR,
                }
              : message,
          ),
        }));
        return;
      }

      const token = createToken();
      activeToken = token;

      set((state) => ({
        isGenerating: true,
        messages: state.messages.map((message) =>
          message.id === assistantId
            ? { ...message, content: "", status: "streaming", error: undefined }
            : message,
        ),
      }));

      run(assistantId, prompt.content, token);
    },

    newChat: () => {
      const token = activeToken;
      if (token) {
        token.cancelled = true;
        token.cancel?.();
        activeToken = null;
      }
      set({ messages: [], isGenerating: false });
    },
  };
});
