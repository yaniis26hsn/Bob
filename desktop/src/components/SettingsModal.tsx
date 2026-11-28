import type { Theme } from "../lib/theme";

interface SettingsModalProps {
  open: boolean;
  theme: Theme;
  onToggleTheme: () => void;
  onClose: () => void;
}

/**
 * Minimal settings shell for Milestone 2. The full settings surface (providers,
 * keys, models, styles, privacy) arrives in Milestone 6.
 */
export default function SettingsModal({
  open,
  theme,
  onToggleTheme,
  onClose,
}: SettingsModalProps) {
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-head">
          <h2>Settings</h2>
          <button
            type="button"
            className="icon-button"
            title="Close"
            onClick={onClose}
          >
            ✕
          </button>
        </div>
        <div className="modal-body">
          <div className="setting-row">
            <div>
              <div className="setting-title">Theme</div>
              <div className="setting-desc">Switch between dark and light.</div>
            </div>
            <button type="button" className="pill" onClick={onToggleTheme}>
              {theme === "dark" ? "Dark" : "Light"}
            </button>
          </div>
          <p className="placeholder">
            Providers, models, response styles, custom instructions, and privacy
            controls arrive in Milestone 6.
          </p>
        </div>
      </div>
    </div>
  );
}
