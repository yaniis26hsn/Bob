import { MODEL_LABEL } from "../lib/config";
import type { Theme } from "../lib/theme";
import { hideMain } from "../lib/windows";

interface HeaderProps {
  theme: Theme;
  onToggleTheme: () => void;
  onNewChat: () => void;
  onOpenSettings: () => void;
}

export default function Header({
  theme,
  onToggleTheme,
  onNewChat,
  onOpenSettings,
}: HeaderProps) {
  return (
    <header className="widget-header" data-tauri-drag-region>
      <div className="brand" data-tauri-drag-region>
        <img src="/bob-logo.png" alt="" draggable={false} />
        <span>Bob</span>
        <span className="model-chip" title="Active model">
          {MODEL_LABEL}
        </span>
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
          onClick={onOpenSettings}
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
