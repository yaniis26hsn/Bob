/**
 * Mock streaming service used until the real AI integration lands in
 * Milestone 3. It emits a canned Markdown reply token by token so the chat UI
 * can be developed and tested end to end.
 */

export interface MockStream {
  isCancelled: () => boolean;
  onToken: (token: string) => void;
}

const CODE_TEMPLATE = `## Example code

Here is a small **Rust** example:

\`\`\`rust
fn fibonacci(n: u64) -> u64 {
    match n {
        0 => 0,
        1 => 1,
        _ => fibonacci(n - 1) + fibonacci(n - 2),
    }
}

fn main() {
    for i in 0..10 {
        println!("{i}: {}", fibonacci(i));
    }
}
\`\`\`

Run it with \`cargo run\`. See the [Rust book](https://doc.rust-lang.org/book/) for more.`;

const TABLE_TEMPLATE = `## Comparison

| Option | Strength | Trade-off |
| --- | --- | --- |
| REST | Simple and ubiquitous | Chatty for complex data |
| gRPC | Fast and typed | Harder to debug |
| GraphQL | Flexible queries | Can grow complex |

**In short:** pick the option that matches your team and constraints.

- Start simple
- Measure before optimizing
- Prefer boring technology`;

const DEFAULT_TEMPLATE = `## Hi, I'm Bob

This is a **mock** response, so you can see the chat UI in action:

- Markdown, **bold**, _italic_, and \`inline code\`
- Lists, tables, and links like [Tauri](https://tauri.app)
- Syntax-highlighted code blocks with copy buttons

> Real AI responses arrive in **Milestone 3**.

Ask me something else to see the mock stream again.`;

function buildReply(prompt: string): string {
  const text = prompt.toLowerCase();
  if (/(code|rust|function|program|fibonacci)/.test(text)) {
    return CODE_TEMPLATE;
  }
  if (/(table|compare|comparison|rest|grpc|graphql)/.test(text)) {
    return TABLE_TEMPLATE;
  }
  return DEFAULT_TEMPLATE;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function streamMockResponse(
  prompt: string,
  stream: MockStream,
): Promise<void> {
  // A deterministic way to exercise the error state from the UI.
  if (/(trigger|simulate)\s+error/i.test(prompt)) {
    await delay(350);
    throw new Error("Simulated failure. Try again — this one was on purpose.");
  }

  const reply = buildReply(prompt);
  const parts = reply.split(/(\s+)/);

  for (const part of parts) {
    if (!part) continue;
    if (stream.isCancelled()) return;
    await delay(14 + Math.random() * 22);
    if (stream.isCancelled()) return;
    stream.onToken(part);
  }
}
