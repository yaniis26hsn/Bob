import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

import { readText as clipboardRead } from "../lib/clipboard";
import { screenCapture } from "../lib/screen";
import { useAiStore } from "../stores/ai";
import { useChatStore } from "../stores/chat";
import type { Attachment } from "../types/chat";

export interface ComposerHandle {
  focus: () => void;
  clear: () => void;
}

/** Max base64 chars shown in a chip preview before truncating the name. */
const CHIP_NAME_MAX = 28;

const Composer = forwardRef<ComposerHandle>(function Composer(_props, ref) {
  const [value, setValue] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [clipboardSuggestion, setClipboardSuggestion] = useState<string | null>(
    null,
  );
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const send = useChatStore((state) => state.send);
  const cancel = useChatStore((state) => state.cancel);
  const setQuickAction = useChatStore((state) => state.setQuickAction);
  const quickAction = useChatStore((state) => state.quickAction);
  const isGenerating = useChatStore((state) => state.isGenerating);
  const supportsVision = useAiStore((state) => state.status?.supportsVision ?? false);

  useImperativeHandle(ref, () => ({
    focus: () => textareaRef.current?.focus(),
    clear: () => {
      setValue("");
      setAttachments([]);
      setClipboardSuggestion(null);
    },
  }));

  // Apply a quick action (e.g. "Explain this") from a message to the input.
  useEffect(() => {
    if (!quickAction) return;
    setValue((current) =>
      current ? `${current}\n\n${quickAction}` : quickAction,
    );
    setQuickAction(null);
  }, [quickAction, setQuickAction]);

  // Grow the textarea with its content, up to a limit.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [value]);

  const submit = () => {
    const text = value.trim();
    if ((!text && attachments.length === 0) || isGenerating) return;
    setValue("");
    void send(text, attachments);
    setAttachments([]);
    setClipboardSuggestion(null);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Don't submit while an IME composition is in progress.
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  };

  const removeAttachment = (id: string) => {
    setAttachments((current) => current.filter((a) => a.id !== id));
  };

  const pickImage = () => {
    fileInputRef.current?.click();
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      // Non-image files aren't supported yet; keep the UI honest.
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const data = (reader.result as string).split(",").pop() ?? "";
      const attachment: Attachment = {
        id: `att_${Date.now().toString(36)}`,
        kind: "image",
        mimeType: file.type,
        data,
        name: file.name,
      };
      setAttachments((current) => [...current, attachment]);
      // Reset the input so the same file can be picked again.
      event.target.value = "";
    };
    reader.onerror = () => {
      // Swallow; the chip just won't appear.
    };
    reader.readAsDataURL(file);
  };

  const useClipboard = async () => {
    try {
      const text = await clipboardRead();
      if (!text.trim()) return;
      setClipboardSuggestion(text.trim());
    } catch {
      // Clipboard may be empty or unavailable; nothing to suggest.
    }
  };

  const captureScreen = async () => {
    try {
      const data = await screenCapture();
      const attachment: Attachment = {
        id: `att_${Date.now().toString(36)}`,
        kind: "image",
        mimeType: "image/png",
        data,
        name: "Screenshot",
      };
      setAttachments((current) => [...current, attachment]);
    } catch {
      // Capture may fail on headless or permission-restricted systems.
    }
  };

  const clearClipboardSuggestion = () => {
    setClipboardSuggestion(null);
  };

  const chipName = (name?: string) => {
    if (!name) return "Attachment";
    return name.length > CHIP_NAME_MAX
      ? name.slice(0, CHIP_NAME_MAX) + "…"
      : name;
  };

  return (
    <div className="composer">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={handleFileSelect}
      />
      <button
        type="button"
        className="composer-tool"
        onClick={useClipboard}
        disabled={isGenerating}
        title="Use clipboard (explicit — never automatic)"
      >
        📋
      </button>
      <button
        type="button"
        className="composer-tool"
        onClick={captureScreen}
        disabled={isGenerating || !supportsVision}
        title={
          supportsVision
            ? "Ask about your screen (review before sending)"
            : "Screen capture requires a vision-capable model"
        }
      >
        🖼
      </button>
      <button
        type="button"
        className="composer-tool"
        onClick={pickImage}
        disabled={isGenerating || !supportsVision}
        title={
          supportsVision
            ? "Attach an image (Milestone 5)"
            : "Image attachments require a vision-capable model"
        }
      >
        🖼️
      </button>
      {attachments.length > 0 && (
        <div className="attachment-chips">
          {attachments.map((a) => (
            <span
              key={a.id}
              className="attachment-chip"
              title={a.name ?? a.mimeType}
            >
              {chipName(a.name)}
              <button
                type="button"
                className="chip-remove"
                onClick={() => void removeAttachment(a.id)}
                aria-label={`Remove ${a.name ?? "attachment"}`}
              >
                ✕
              </button>
            </span>
          ))}
        </div>
      )}
      {clipboardSuggestion && (
        <div className="clipboard-suggestion">
          <span className="suggestion-label">From clipboard:</span>
          <span className="suggestion-text">{clipboardSuggestion}</span>
          <button
            type="button"
            className="suggestion-use"
            onClick={() => {
              setValue(clipboardSuggestion);
              setClipboardSuggestion(null);
            }}
          >
            Use
          </button>
          <button
            type="button"
            className="suggestion-dismiss"
            onClick={clearClipboardSuggestion}
            aria-label="Dismiss clipboard suggestion"
          >
            ✕
          </button>
        </div>
      )}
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
          disabled={!value.trim() && attachments.length === 0}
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
