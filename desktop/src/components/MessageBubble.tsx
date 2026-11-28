import { useState } from "react";

import { copyText } from "../lib/clipboard";
import { useAiStore } from "../stores/ai";
import { useChatStore } from "../stores/chat";
import { useUiStore } from "../stores/ui";
import type { ChatMessage } from "../types/chat";
import Markdown from "./Markdown";
import TypingDots from "./TypingDots";

export default function MessageBubble({ message }: { message: ChatMessage }) {
  if (message.role === "user") {
    return (
      <div className="message message-user">
        <div className="bubble user-bubble">{message.content}</div>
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
            <ErrorState message={message} />
          </>
        ) : (
          <>
            {message.content ? (
              <Markdown content={message.content} />
            ) : (
              <TypingDots />
            )}
            {message.status === "cancelled" && (
              <p className="cancelled-note">Generation stopped.</p>
            )}
            {message.status === "complete" && (
              <MessageActions message={message} />
            )}
          </>
        )}
      </div>
    </div>
  );
}

function ErrorState({ message }: { message: ChatMessage }) {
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
          {configured && (
            <button type="button" onClick={() => void retry(message.id)}>
              Retry
            </button>
          )}
        </>
      ) : action === "retry" ? (
        <button type="button" onClick={() => void retry(message.id)}>
          Retry
        </button>
      ) : null}
    </div>
  );
}

function MessageActions({ message }: { message: ChatMessage }) {
  const retry = useChatStore((state) => state.retry);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await copyText(message.content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="message-actions">
      <button type="button" onClick={copy}>
        {copied ? "Copied" : "Copy"}
      </button>
      <button type="button" onClick={() => void retry(message.id)}>
        Retry
      </button>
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
