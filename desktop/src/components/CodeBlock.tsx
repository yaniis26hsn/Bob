import { useRef, useState } from "react";

import { copyText } from "../lib/clipboard";

type Props = React.HTMLAttributes<HTMLPreElement> & { node?: unknown };

/**
 * Custom Markdown `pre` renderer: wraps highlighted code in a small frame with
 * a copy button. Reads the rendered text so syntax-highlight spans are kept.
 */
export default function CodeBlock({ node, children, ...rest }: Props) {
  void node;
  const preRef = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    const text = preRef.current?.innerText ?? "";
    if (!text) return;
    await copyText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="code-block">
      <div className="code-block-bar">
        <span className="code-block-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <button type="button" className="code-copy" onClick={copy}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre ref={preRef} {...rest}>
        {children}
      </pre>
    </div>
  );
}
