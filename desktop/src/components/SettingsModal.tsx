import { useEffect, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";

import {
  clearApiKey,
  normalizeAiError,
  setApiKey,
  testConnection,
} from "../lib/ai";
import type { Theme } from "../lib/theme";
import { isTauri } from "../lib/tauri";
import { useAiStore } from "../stores/ai";

const KEY_PAGE = "https://aistudio.google.com/app/apikey";

interface SettingsModalProps {
  open: boolean;
  theme: Theme;
  onToggleTheme: () => void;
  onClose: () => void;
}

type Busy = "save" | "remove" | "test" | null;

interface Feedback {
  kind: "ok" | "error";
  text: string;
}

/**
 * Settings shell. Milestone 3 adds provider connection + secure key
 * management; response styles, models, and privacy controls arrive in M6.
 */
export default function SettingsModal({
  open,
  theme,
  onToggleTheme,
  onClose,
}: SettingsModalProps) {
  const status = useAiStore((state) => state.status);
  const setStatus = useAiStore((state) => state.setStatus);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState<Busy>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  // Never keep a typed key (or stale feedback) around while closed.
  useEffect(() => {
    if (open) return;
    setKey("");
    setFeedback(null);
    setBusy(null);
  }, [open]);

  if (!open) return null;

  const configured = status?.configured ?? false;

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!key.trim() || busy) return;

    setBusy("save");
    setFeedback(null);
    try {
      setStatus(await setApiKey(key));
      setKey("");
      setFeedback({ kind: "ok", text: "API key saved securely." });
    } catch (error) {
      setFeedback({ kind: "error", text: normalizeAiError(error).message });
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (busy) return;
    if (!window.confirm("Remove the saved Gemini API key?")) return;

    setBusy("remove");
    setFeedback(null);
    try {
      setStatus(await clearApiKey());
      setKey("");
      setFeedback({ kind: "ok", text: "API key removed." });
    } catch (error) {
      setFeedback({ kind: "error", text: normalizeAiError(error).message });
    } finally {
      setBusy(null);
    }
  };

  const test = async () => {
    if (busy) return;

    setBusy("test");
    setFeedback(null);
    try {
      await testConnection();
      setFeedback({ kind: "ok", text: "Connection works." });
    } catch (error) {
      setFeedback({ kind: "error", text: normalizeAiError(error).message });
    } finally {
      setBusy(null);
    }
  };

  const openKeyPage = () => {
    if (isTauri()) void openUrl(KEY_PAGE);
    else window.open(KEY_PAGE, "_blank", "noopener,noreferrer");
  };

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
          <section className="settings-section">
            <div className="section-head">
              <h3>AI provider</h3>
              <span
                className={`status-pill ${
                  status ? (configured ? "ok" : "off") : "pending"
                }`}
              >
                {status
                  ? configured
                    ? "Key saved"
                    : "No key"
                  : "Checking…"}
              </span>
            </div>

            <div className="provider-line">
              <span className="setting-title">
                {status?.providerLabel ?? "Google Gemini"}
              </span>
              <span className="setting-desc">{status?.model ?? "…"}</span>
            </div>

            <form className="key-form" onSubmit={save}>
              <label className="field-label" htmlFor="gemini-api-key">
                API key
              </label>
              <input
                id="gemini-api-key"
                className="text-input"
                type="password"
                autoComplete="off"
                spellCheck={false}
                placeholder={
                  configured
                    ? "Replace the saved key…"
                    : "Paste your Gemini API key"
                }
                value={key}
                onChange={(event) => setKey(event.target.value)}
                disabled={busy !== null}
              />
              <div className="settings-actions">
                <button
                  type="submit"
                  className="pill primary"
                  disabled={!key.trim() || busy !== null}
                >
                  {busy === "save" ? "Saving…" : "Save key"}
                </button>
                {configured && (
                  <button
                    type="button"
                    className="pill"
                    onClick={remove}
                    disabled={busy !== null}
                  >
                    {busy === "remove" ? "Removing…" : "Remove"}
                  </button>
                )}
                <button
                  type="button"
                  className="pill"
                  onClick={test}
                  disabled={!configured || busy !== null}
                >
                  {busy === "test" ? "Testing…" : "Test connection"}
                </button>
              </div>
            </form>

            <p className="hint">
              Stored in Windows Credential Manager. Bob never displays or logs
              your key.{" "}
              <button type="button" className="link-button" onClick={openKeyPage}>
                Get a Gemini key
              </button>
            </p>

            {feedback && (
              <p className={`settings-feedback ${feedback.kind}`}>
                {feedback.text}
              </p>
            )}
          </section>

          <section className="settings-section">
            <h3>Appearance</h3>
            <div className="setting-row">
              <div>
                <div className="setting-title">Theme</div>
                <div className="setting-desc">
                  Switch between dark and light.
                </div>
              </div>
              <button type="button" className="pill" onClick={onToggleTheme}>
                {theme === "dark" ? "Dark" : "Light"}
              </button>
            </div>
          </section>

          <p className="placeholder">
            Models, response styles, custom instructions, and privacy controls
            arrive in Milestone 6.
          </p>
        </div>
      </div>
    </div>
  );
}
