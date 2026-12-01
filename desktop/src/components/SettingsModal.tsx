import { useEffect, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";

import {
  clearApiKey,
  getHotkey,
  normalizeAiError,
  setApiKey,
  setHotkey,
  testConnection,
} from "../lib/ai";
import type { Theme } from "../lib/theme";
import { isTauri } from "../lib/tauri";
import { useAiStore } from "../stores/ai";
import { useChatStore } from "../stores/chat";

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
 * Settings shell. Milestone 3 added secure key management; Milestone 4 adds a
 * provider choice and temporary-session visibility. Response styles, models,
 * and privacy controls arrive in M6.
 */
export default function SettingsModal({
  open,
  theme,
  onToggleTheme,
  onClose,
}: SettingsModalProps) {
  const status = useAiStore((state) => state.status);
  const providers = useAiStore((state) => state.providers);
  const provider = useAiStore((state) => state.provider);
  const selectProvider = useAiStore((state) => state.selectProvider);
  const setStatus = useAiStore((state) => state.setStatus);
  const session = useAiStore((state) => state.session);
  const newChat = useChatStore((state) => state.newChat);

  const [key, setKey] = useState("");
  const [busy, setBusy] = useState<Busy>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [shortcutState, setShortcutState] = useState("");
  const [shortcutInput, setShortcutInput] = useState("");
  const [shortcutBusy, setShortcutBusy] = useState(false);

  // Load the configured global shortcut when the modal opens.
  useEffect(() => {
    if (!open) return;
    void getHotkey().then((s) => {
      setShortcutState(s);
      setShortcutInput(s);
    });
  }, [open]);

  // Never keep a typed key (or stale feedback) around while closed.
  useEffect(() => {
    if (open) return;
    setKey("");
    setFeedback(null);
    setBusy(null);
  }, [open]);

  // Switching providers must not carry a key typed for the previous one.
  useEffect(() => {
    setKey("");
    setFeedback(null);
  }, [provider]);

  if (!open) return null;

  const configured = status?.configured ?? false;
  const current = providers.find((item) => item.id === provider);
  const providerLabel = current?.label ?? status?.providerLabel ?? "Provider";

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!key.trim() || busy) return;

    setBusy("save");
    setFeedback(null);
    try {
      setStatus(await setApiKey(provider, key));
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
    if (!window.confirm(`Remove the saved ${providerLabel} API key?`)) return;

    setBusy("remove");
    setFeedback(null);
    try {
      setStatus(await clearApiKey(provider));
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
      await testConnection(provider);
      setFeedback({ kind: "ok", text: "Connection works." });
    } catch (error) {
      setFeedback({ kind: "error", text: normalizeAiError(error).message });
    } finally {
      setBusy(null);
    }
  };

  const openKeyPage = () => {
    if (!current?.keyUrl) return;
    if (isTauri()) void openUrl(current.keyUrl);
    else window.open(current.keyUrl, "_blank", "noopener,noreferrer");
  };

  const saveShortcut = async () => {
    if (shortcutBusy || !shortcutInput.trim()) return;
    setShortcutBusy(true);
    setFeedback(null);
    try {
      await setHotkey(shortcutInput.trim());
      setShortcutState(shortcutInput.trim());
      setFeedback({ kind: "ok", text: "Global shortcut updated." });
    } catch (error) {
      setFeedback({ kind: "error", text: normalizeAiError(error).message });
    } finally {
      setShortcutBusy(false);
    }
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

            {providers.length > 1 ? (
              <div className="provider-picker">
                {providers.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`provider-option ${
                      item.id === provider ? "selected" : ""
                    }`}
                    onClick={() => void selectProvider(item.id)}
                    disabled={busy !== null}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            ) : null}

            <div className="provider-line">
              <span className="setting-title">{providerLabel}</span>
              <span className="setting-desc">
                {status?.model ?? current?.model ?? "…"}{" "}
                {status?.supportsVision || current?.supportsVision
                  ? "· supports images"
                  : "· text only"}
              </span>
            </div>

            <form className="key-form" onSubmit={save}>
              <label className="field-label" htmlFor="api-key">
                API key
              </label>
              <input
                id="api-key"
                className="text-input"
                type="password"
                autoComplete="off"
                spellCheck={false}
                placeholder={
                  configured
                    ? "Replace the saved key…"
                    : `Paste your ${providerLabel} API key`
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
              {current?.keyUrl && (
                <button
                  type="button"
                  className="link-button"
                  onClick={openKeyPage}
                >
                  Get a {providerLabel} key
                </button>
              )}
            </p>

            {feedback && (
              <p className={`settings-feedback ${feedback.kind}`}>
                {feedback.text}
              </p>
            )}
          </section>

          <section className="settings-section">
            <h3>Global shortcut</h3>
            <div className="setting-row">
              <div>
                <div className="setting-title">
                  Open Bob shortcut
                </div>
                <div className="setting-desc">
                  Press {shortcutState || shortcutInput} from any app to open
                  Bob. Changes take effect immediately.
                </div>
              </div>
              <div className="shortcut-input">
                <input
                  id="global-shortcut"
                  className="text-input"
                  type="text"
                  spellCheck={false}
                  value={shortcutInput}
                  onChange={(event) => setShortcutInput(event.target.value)}
                  placeholder="e.g. CommandOrControl+Space"
                  disabled={shortcutBusy}
                />
                <button
                  type="button"
                  className="pill"
                  onClick={saveShortcut}
                  disabled={shortcutBusy || !shortcutInput.trim()}
                >
                  {shortcutBusy ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          </section>

          <section className="settings-section">
            <h3>Temporary session</h3>
            <div className="setting-row">
              <div>
                <div className="setting-title">
                  {session?.turns ?? 0}{" "}
                  {(session?.turns ?? 0) === 1 ? "message" : "messages"}
                </div>
                <div className="setting-desc">
                  {session && session.contextTurns > 0
                    ? `${session.contextTurns} sent as context · cleared on New Chat or quit`
                    : "Nothing sent yet · cleared on New Chat or quit"}
                </div>
              </div>
              <button
                type="button"
                className="pill"
                onClick={() => {
                  newChat();
                  onClose();
                }}
                disabled={!session || session.turns === 0}
              >
                Clear
              </button>
            </div>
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
