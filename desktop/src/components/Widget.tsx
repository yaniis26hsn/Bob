import { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";

import Composer, { type ComposerHandle } from "./Composer";
import Header from "./Header";
import MessageList from "./MessageList";
import SettingsModal from "./SettingsModal";
import { applyTheme, getInitialTheme, type Theme } from "../lib/theme";
import { isTauri } from "../lib/tauri";
import { useAiStore } from "../stores/ai";
import { useChatStore } from "../stores/chat";
import { useUiStore } from "../stores/ui";

export default function Widget() {
  const composerRef = useRef<ComposerHandle>(null);
  const [theme, setTheme] = useState<Theme>(() => getInitialTheme());
  const newChat = useChatStore((state) => state.newChat);
  const settingsOpen = useUiStore((state) => state.settingsOpen);
  const openSettings = useUiStore((state) => state.openSettings);
  const closeSettings = useUiStore((state) => state.closeSettings);
  const refreshAiStatus = useAiStore((state) => state.init);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  // Load the provider list, key status, and session size once so the header,
  // empty state, and settings are accurate.
  useEffect(() => {
    void refreshAiStatus();
  }, [refreshAiStatus]);

  const handleNewChat = useCallback(() => {
    newChat();
    composerRef.current?.clear();
    composerRef.current?.focus();
  }, [newChat]);

  useEffect(() => {
    composerRef.current?.focus();

    if (!isTauri()) return;

    let active = true;
    const cleanups: Array<() => void> = [];

    const track = (promise: Promise<() => void>) => {
      promise.then((stop) => {
        if (active) cleanups.push(stop);
        else stop();
      });
    };

    // Refocus the input whenever the widget window gains focus.
    getCurrentWindow()
      .onFocusChanged(({ payload }) => {
        if (payload && !useUiStore.getState().settingsOpen) {
          composerRef.current?.focus();
        }
      })
      .then((stop) => {
        if (active) cleanups.push(stop);
        else stop();
      });

    track(
      listen("bob://new-chat", () => {
        handleNewChat();
      }),
    );

    track(
      listen("bob://open-settings", () => {
        openSettings();
      }),
    );

    return () => {
      active = false;
      cleanups.forEach((stop) => stop());
    };
  }, [handleNewChat, openSettings]);

  const toggleTheme = () => {
    setTheme((current) => (current === "dark" ? "light" : "dark"));
  };

  return (
    <div className="widget">
      <Header
        theme={theme}
        onToggleTheme={toggleTheme}
        onNewChat={handleNewChat}
      />
      <MessageList />
      <Composer ref={composerRef} />
      <SettingsModal
        open={settingsOpen}
        theme={theme}
        onToggleTheme={toggleTheme}
        onClose={() => {
          closeSettings();
          composerRef.current?.focus();
        }}
      />
    </div>
  );
}
