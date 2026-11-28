import { useEffect, useRef, useState } from "react";

import { useAiStore } from "../stores/ai";
import { useChatStore } from "../stores/chat";
import { useUiStore } from "../stores/ui";
import MessageBubble from "./MessageBubble";

const SUGGESTIONS = [
  "Explain Rust ownership",
  "Write a fibonacci function in Rust",
  "Compare REST and gRPC",
];

export default function MessageList() {
  const messages = useChatStore((state) => state.messages);
  const send = useChatStore((state) => state.send);
  const status = useAiStore((state) => state.status);
  const openSettings = useUiStore((state) => state.openSettings);

  const scrollRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  const [showJump, setShowJump] = useState(false);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickRef.current = distance < 80;
    setShowJump(distance > 200);
  };

  useEffect(() => {
    if (!stickRef.current) return;
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  if (messages.length === 0) {
    const needsKey = Boolean(status && !status.configured);

    return (
      <div className="message-list empty">
        <div className="empty-state">
          <img src="/bob-logo.png" alt="" draggable={false} />
          <h1>Hi, I'm Bob</h1>
          <p>Your always-nearby AI assistant. What can I help with?</p>
          {needsKey ? (
            <button
              type="button"
              className="connect-hint"
              onClick={openSettings}
            >
              Connect your AI provider to start chatting
            </button>
          ) : (
            <div className="suggestions">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => void send(suggestion)}
                >
                  {suggestion}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  const jumpToBottom = () => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    stickRef.current = true;
    setShowJump(false);
  };

  return (
    <div className="message-list-wrap">
      <div className="message-list" ref={scrollRef} onScroll={onScroll}>
        {messages.map((message, index) => (
          <MessageBubble
            key={message.id}
            message={message}
            isLast={index === messages.length - 1}
          />
        ))}
      </div>
      {showJump && (
        <button type="button" className="jump-button" onClick={jumpToBottom}>
          ↓ New messages
        </button>
      )}
    </div>
  );
}
