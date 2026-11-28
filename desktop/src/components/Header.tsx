import type { Theme } from "../lib/theme";
import { hideMain } from "../lib/windows";
import { useAiStore } from "../stores/ai";
import { useUiStore } from "../stores/ui";

interface HeaderProps {
  theme: Theme;
  onToggleTheme: () => void;
  onNewChat: () => void;
}

export default function Header({
  theme,
  onToggleTheme,
  onNewChat,
}: HeaderProps) {
  const status = useAiStore((state) => state.status);
  const openSettings = useUiStore((state) => state.openSettings);

  const configured = status?.configured ?? false;
  const stateClass = status ? (configured ? "is-on" : "is-off") : "is-pending";
  const model = status?.model ?? "Gemini";
  const title = status
    ? `${status.providerLabel} · ${status.model} · ${
        configured ? "API key saved" : "No API key"
      } — click to manage`
    : "AI provider status — click to manage";

  return (
    <header className="widget-header" data-tauri-drag-region>
      <div className="brand" data-tauri-drag-region>
        <img src="/bob-logo.png" alt="" draggable={false} />
        <span>Bob</span>
        <button
          type="button"
          className={`model-chip ${stateClass}`}
          title={title}
          onClick={openSettings}
        >
          <span className="status-dot" aria-hidden="true" />
          {model}
        </button>
      </div>
      <div className="header-actions">
        <button
          type="button"
          className="icon-button"
          title="Toggle theme"
          onClick={onToggleTheme}
        >
          {theme === "dark" ? "☀" : "☾"}
        </button>
        <button
          type="button"
          className="icon-button"
          title="New chat"
          onClick={onNewChat}
        >
          ＋
        </button>
        <button
          type="button"
          className="icon-button"
          title="Settings"
          onClick={openSettings}
        >
          ⚙
        </button>
        <button
          type="button"
          className="icon-button"
          title="Hide Bob"
          aria-label="Hide Bob"
          onClick={() => void hideMain()}
        >
          ✕
        </button>
      </div>
    </header>
  );
}
