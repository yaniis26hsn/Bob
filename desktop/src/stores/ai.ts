import { create } from "zustand";

import { getAiStatus, type AiStatus } from "../lib/ai";

interface AiStore {
  status: AiStatus | null;
  refresh: () => Promise<void>;
  setStatus: (status: AiStatus) => void;
}

export const useAiStore = create<AiStore>((set) => ({
  status: null,

  refresh: async () => {
    try {
      set({ status: await getAiStatus() });
    } catch {
      // Leave status as-is; the header falls back to a neutral label.
    }
  },

  setStatus: (status) => set({ status }),
}));
