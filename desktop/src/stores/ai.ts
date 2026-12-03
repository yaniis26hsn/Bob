import { create } from "zustand";

import {
  getAiStatus,
  getPreferences,
  getSessionInfo,
  listProviders,
  setPreferences,
  type AiStatus,
  type Preferences,
  type ProviderInfo,
  type SessionInfo,
} from "../lib/ai";

const PROVIDER_KEY = "bob.provider";

function readSavedProvider(): string {
  try {
    return localStorage.getItem(PROVIDER_KEY) ?? "";
  } catch {
    return "";
  }
}

function saveProvider(provider: string) {
  try {
    localStorage.setItem(PROVIDER_KEY, provider);
  } catch {
    // A blocked localStorage only costs the preference, not functionality.
  }
}

interface AiStore {
  provider: string;
  providers: ProviderInfo[];
  status: AiStatus | null;
  session: SessionInfo | null;
  preferences: Preferences | null;
  init: () => Promise<void>;
  selectProvider: (provider: string) => Promise<void>;
  refresh: () => Promise<void>;
  refreshSession: () => Promise<void>;
  refreshPreferences: () => Promise<void>;
  setStatus: (status: AiStatus) => void;
  setPreferences: (partial: Partial<Preferences>) => Promise<void>;
}

export const useAiStore = create<AiStore>((set, get) => ({
  provider: readSavedProvider(),
  providers: [],
  status: null,
  session: null,
  preferences: null,

  init: async () => {
    let providers: ProviderInfo[] = [];
    try {
      providers = await listProviders();
    } catch {
      // Keep the app usable; the header shows a neutral label.
    }

    // Fall back to the first provider if the saved choice disappeared.
    let provider = get().provider;
    if (providers.length > 0 && !providers.some((item) => item.id === provider)) {
      provider = providers[0].id;
      saveProvider(provider);
    }

    set({ providers, provider });
    await Promise.all([
      get().refresh(),
      get().refreshSession(),
      get().refreshPreferences(),
    ]);
  },

  selectProvider: async (provider) => {
    saveProvider(provider);
    // Clear the stale status so the header never shows another provider's key
    // state while the new one is being checked.
    set({ provider, status: null });
    await get().refresh();
  },

  refresh: async () => {
    try {
      set({ status: await getAiStatus(get().provider) });
    } catch {
      // Leave status as-is; the header falls back to a neutral label.
    }
  },

  refreshSession: async () => {
    try {
      set({ session: await getSessionInfo() });
    } catch {
      // Session info is informational only.
    }
  },

  refreshPreferences: async () => {
    try {
      set({ preferences: await getPreferences() });
    } catch {
      // Preferences are informational; defaults apply if unavailable.
    }
  },

  setStatus: (status) => set({ status }),

  setPreferences: async (partial) => {
    try {
      const updated = await setPreferences(partial);
      set({ preferences: updated });
    } catch {
      // Preferences write failed; keep current state.
    }
  },
}));
