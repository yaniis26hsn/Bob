import { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";

import Composer, { type ComposerHandle } from "./Composer";
import Header from "./Header";
import MessageList from "./MessageList";
import SettingsModal from "./SettingsModal";
import { applyTheme, getInitialTheme, type Theme } from "../lib/theme";
import { isTauri } from "../lib/tauri";
import { useChatStore } from "../stores/chat";

export default function Widget() {
  const composerRef = useRef<ComposerHandle>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [theme, setTheme] = useState<Theme>(() => getInitialTheme());
  const newChat = useChatStore((state) => state.newChat);

  // Mirror modal state for the focus handler without re-subscribing.
  const settingsOpenRef = useRef(settingsOpen);
  settingsOpenRef.current = settingsOpen;

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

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
        if (payload && !settingsOpenRef.current) composerRef.current?.focus();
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
        setSettingsOpen(true);
      }),
    );

    return () => {
      active = false;
      cleanups.forEach((stop) => stop());
    };
  }, [handleNewChat]);

  const toggleTheme = () => {
    setTheme((current) => (current === "dark" ? "light" : "dark"));
  };

  return (
    <div className="widget">
      <Header
        theme={theme}
        onToggleTheme={toggleTheme}
        onNewChat={handleNewChat}
        onOpenSettings={() => setSettingsOpen(true)}
      />
      <MessageList />
      <Composer ref={composerRef} />
      <SettingsModal
        open={settingsOpen}
        theme={theme}
        onToggleTheme={toggleTheme}
        onClose={() => {
          setSettingsOpen(false);
          composerRef.current?.focus();
        }}
      />
    </div>
  );
}
