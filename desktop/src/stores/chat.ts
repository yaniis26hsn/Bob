import { create } from "zustand";

import {
  clearSession,
  MISSING_API_KEY_ERROR,
  streamChat,
  type AiErrorPayload,
} from "../lib/ai";
import type { Attachment, ChatMessage, MessageStatus } from "../types/chat";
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
  quickAction: string | null;
  send: (text: string, attachments?: Attachment[]) => Promise<void>;
  cancel: () => void;
  retry: (assistantId: string) => Promise<void>;
  newChat: () => void;
  setQuickAction: (action: string | null) => void;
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
    // The context now includes this exchange; keep Settings' count honest.
    void useAiStore.getState().refreshSession();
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
    void useAiStore.getState().refreshSession();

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

  const run = (
    id: string,
    prompt: string,
    token: CancellationToken,
    retry: boolean,
    attachments: Attachment[] = [],
    model?: string,
  ) => {
    const handle = streamChat(
      {
        provider: useAiStore.getState().provider,
        prompt,
        generationId: token.id,
        retry,
        model,
        attachments: attachments.map((a) => ({
          mimeType: a.mimeType,
          data: a.data,
          name: a.name,
        })),
      },
      {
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
      },
    );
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

  const resetSession = () => {
    void clearSession()
      .catch(() => {
        // The Rust side may already be gone; the UI still resets.
      })
      .finally(() => {
        void useAiStore.getState().refreshSession();
      });
  };

  return {
    messages: [],
    isGenerating: false,
    quickAction: null,

    send: async (text, attachments: Attachment[] = []) => {
      const prompt = text.trim();
      // Guard against duplicate sends from rapid clicks / Enter spam.
      // Attachments alone are enough to send a turn.
      if ((!prompt && attachments.length === 0) || get().isGenerating) return;

      const preferences = useAiStore.getState().preferences;
      // Per-provider default model takes precedence over the provider's pinned default.
      const model = preferences?.defaultModels[useAiStore.getState().provider];

      const user: ChatMessage = {
        id: nextId("m"),
        role: "user",
        content: prompt,
        attachments,
        createdAt: Date.now(),
        status: "complete",
      };

      if (missingKey()) {
        const assistant: ChatMessage = {
          id: nextId("m"),
          role: "assistant",
          content: "",
          attachments: [],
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
        attachments: [],
        createdAt: Date.now(),
        status: "streaming",
      };

      set((state) => ({
        messages: [...state.messages, user, assistant],
        isGenerating: true,
      }));

      run(assistant.id, prompt, token, false, attachments, model);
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
      // A stopped answer is still stored as partial context.
      void useAiStore.getState().refreshSession();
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

      // Rust already holds the prompt for this turn; re-sending it would
      // duplicate it in the context. Keep the original attachments so the
      // image/screen is re-sent with the retry.
      const preferences = useAiStore.getState().preferences;
      const model = preferences?.defaultModels[useAiStore.getState().provider];
      run(assistantId, prompt.content, token, true, prompt.attachments, model);
    },

    newChat: () => {
      const token = activeToken;
      if (token) {
        token.cancelled = true;
        token.cancel?.();
        activeToken = null;
      }
      set({ messages: [], isGenerating: false });
      resetSession();
    },

    setQuickAction: (action) => set({ quickAction: action }),
  };
});
