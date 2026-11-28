import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

import { useChatStore } from "../stores/chat";

export interface ComposerHandle {
  focus: () => void;
  clear: () => void;
}

const Composer = forwardRef<ComposerHandle>(function Composer(_props, ref) {
  const [value, setValue] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const send = useChatStore((state) => state.send);
  const cancel = useChatStore((state) => state.cancel);
  const isGenerating = useChatStore((state) => state.isGenerating);

  useImperativeHandle(ref, () => ({
    focus: () => textareaRef.current?.focus(),
    clear: () => setValue(""),
  }));

  // Grow the textarea with its content, up to a limit.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [value]);

  const submit = () => {
    const text = value.trim();
    if (!text || isGenerating) return;
    setValue("");
    void send(text);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Don't submit while an IME composition is in progress.
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <div className="composer">
      <button
        type="button"
        className="composer-tool"
        disabled
        title="Use clipboard (Milestone 5)"
      >
        📋
      </button>
      <button
        type="button"
        className="composer-tool"
        disabled
        title="Ask about screen (Milestone 5)"
      >
        🖼
      </button>
      <button
        type="button"
        className="composer-tool"
        disabled
        title="Voice input (Milestone 6)"
      >
        🎙
      </button>
      <textarea
        ref={textareaRef}
        rows={1}
        value={value}
        placeholder="Ask Bob anything…"
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={onKeyDown}
      />
      {isGenerating ? (
        <button
          type="button"
          className="send-button stop"
          onClick={cancel}
          title="Stop generating"
          aria-label="Stop generating"
        >
          ■
        </button>
      ) : (
        <button
          type="button"
          className="send-button"
          onClick={submit}
          disabled={!value.trim()}
          title="Send"
          aria-label="Send"
        >
          ↑
        </button>
      )}
    </div>
  );
});

export default Composer;
