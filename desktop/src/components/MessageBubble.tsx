import { useEffect, useRef, useState } from "react";

import { copyText } from "../lib/clipboard";
import { useAiStore } from "../stores/ai";
import { useChatStore } from "../stores/chat";
import { useUiStore } from "../stores/ui";
import type { ChatMessage } from "../types/chat";
import Markdown from "./Markdown";
import TypingDots from "./TypingDots";

const QUICK_ACTIONS: Array<{ label: string; prefix: string }> = [
  { label: "Explain this", prefix: "Explain this:" },
  { label: "Translate this", prefix: "Translate this:" },
  { label: "Summarize this", prefix: "Summarize this:" },
  { label: "Rewrite this", prefix: "Rewrite this:" },
  { label: "Correct grammar", prefix: "Correct the grammar in this:" },
  { label: "Fix code / error", prefix: "Fix any code or errors in this:" },
  { label: "Ask about this", prefix: "Ask about this:" },
];

interface MessageBubbleProps {
  message: ChatMessage;
  /** Only the newest exchange can be retried, so context stays coherent. */
  isLast: boolean;
}

export default function MessageBubble({ message, isLast }: MessageBubbleProps) {
  const renderAttachments = () => (
    <div className="message-attachments">
      {message.attachments.map((a) => {
        if (a.kind === "image") {
          return (
            <img
              key={a.id}
              className="message-image"
              src={`data:${a.mimeType};base64,${a.data}`}
              alt={a.name ?? "Image"}
              draggable={false}
            />
          );
        }
        return null;
      })}
    </div>
  );

  if (message.role === "user") {
    return (
      <div className="message message-user">
        <div className="bubble user-bubble">{message.content}</div>
        {message.attachments.length > 0 && renderAttachments()}
      </div>
    );
  }

  return (
    <div className="message message-assistant">
      <img
        className="message-avatar"
        src="/bob-logo.png"
        alt=""
        draggable={false}
      />
      <div className="bubble assistant-bubble">
        {message.status === "error" ? (
          <>
            {message.content && <Markdown content={message.content} />}
            {message.attachments.length > 0 && renderAttachments()}
            <ErrorState message={message} isLast={isLast} />
          </>
        ) : (
          <>
            {message.content ? (
              <Markdown content={message.content} />
            ) : (
              <TypingDots />
            )}
            {message.attachments.length > 0 && renderAttachments()}
            {message.status === "cancelled" && (
              <p className="cancelled-note">Generation stopped.</p>
            )}
            {message.status === "complete" && (
              <MessageActions message={message} isLast={isLast} />
            )}
          </>
        )}
      </div>
    </div>
  );
}

function ErrorState({
  message,
  isLast,
}: {
  message: ChatMessage;
  isLast: boolean;
}) {
  const retry = useChatStore((state) => state.retry);
  const openSettings = useUiStore((state) => state.openSettings);
  const configured = useAiStore((state) => state.status?.configured ?? false);
  const action = message.error?.action ?? "retry";

  return (
    <div className="message-error">
      <p>{message.error?.message ?? "Something went wrong."}</p>
      {action === "open_settings" ? (
        <>
          <button type="button" onClick={openSettings}>
            Open Settings
          </button>
          {/* Once a key is configured, the user can retry without retyping. */}
          {configured && isLast && (
            <button type="button" onClick={() => void retry(message.id)}>
              Retry
            </button>
          )}
        </>
      ) : action === "retry" && isLast ? (
        <button type="button" onClick={() => void retry(message.id)}>
          Retry
        </button>
      ) : null}
    </div>
  );
}

function MessageActions({
  message,
  isLast,
}: {
  message: ChatMessage;
  isLast: boolean;
}) {
  const retry = useChatStore((state) => state.retry);
  const setQuickAction = useChatStore((state) => state.setQuickAction);
  const [copied, setCopied] = useState(false);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close the quick action menu when clicking outside.
  useEffect(() => {
    if (!quickMenuOpen) return;
    const handler = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setQuickMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [quickMenuOpen]);

  const copy = async () => {
    await copyText(message.content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  const applyQuickAction = (prefix: string) => {
    setQuickAction(`${prefix}\n\n${message.content}`);
    setQuickMenuOpen(false);
  };

  return (
    <div className="message-actions" ref={menuRef}>
      <button type="button" onClick={copy}>
        {copied ? "Copied" : "Copy"}
      </button>
      {isLast && (
        <button type="button" onClick={() => void retry(message.id)}>
          Retry
        </button>
      )}
      <span className="action-divider" aria-hidden="true" />
      <button
        type="button"
        onClick={() => setQuickMenuOpen((open) => !open)}
        aria-expanded={quickMenuOpen}
        aria-haspopup="menu"
      >
        Quick actions
      </button>
      {quickMenuOpen && (
        <div className="quick-action-menu">
          {QUICK_ACTIONS.map((action) => (
            <button
              key={action.label}
              type="button"
              className="quick-action-item"
              onClick={() => void applyQuickAction(action.prefix)}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
      <span className="action-divider" aria-hidden="true" />
      <button type="button" disabled title="Coming in Milestone 6">
        Shorter
      </button>
      <button type="button" disabled title="Coming in Milestone 6">
        Simpler
      </button>
      <button type="button" disabled title="Coming in Milestone 6">
        More detailed
      </button>
      <button type="button" disabled title="Coming in Milestone 6">
        Example
      </button>
    </div>
  );
}
