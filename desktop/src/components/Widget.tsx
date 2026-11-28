import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";

import { hideMain } from "../lib/windows";

/**
 * The assistant widget shell. Milestone 1 only provides the frame, focus
 * handling, hide behavior, and tray event wiring. The full chat experience
 * (Markdown, streaming, message actions) lands in Milestone 2.
 */
export default function Widget() {
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    inputRef.current?.focus();

    let active = true;
    const unlisteners: Array<() => void> = [];

    const track = (promise: Promise<() => void>) => {
      promise.then((stop) => {
        if (active) {
          unlisteners.push(stop);
        } else {
          stop();
        }
      });
    };

    track(
      listen("bob://new-chat", () => {
        setDraft("");
        inputRef.current?.focus();
      }),
    );

    track(
      listen("bob://open-settings", () => {
        // Settings UI arrives in a later milestone.
      }),
    );

    return () => {
      active = false;
      unlisteners.forEach((stop) => stop());
    };
  }, []);

  return (
    <div className="widget">
      <header className="widget-header" data-tauri-drag-region>
        <div className="brand" data-tauri-drag-region>
          <img src="/bob-logo.png" alt="" draggable={false} />
          <span>Bob</span>
        </div>
        <button
          type="button"
          className="icon-button"
          title="Hide Bob"
          aria-label="Hide Bob"
          onClick={() => void hideMain()}
        >
          ✕
        </button>
      </header>

      <main className="widget-body">
        <p className="placeholder">
          Bob is ready. The full chat experience arrives in Milestone 2.
        </p>
      </main>

      <footer className="widget-input">
        <textarea
          ref={inputRef}
          value={draft}
          rows={1}
          placeholder="Ask Bob anything…"
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="button" disabled={!draft.trim()}>
          Send
        </button>
      </footer>
    </div>
  );
}
