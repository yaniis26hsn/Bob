# bob

A lightweight, Windows-first desktop AI assistant. No permanent history, no vector database, no backend server, no agent framework. Just a small floating button that opens a compact chat widget — fast, contextual, and private.

Bob keeps follow-ups useful with a bounded in-memory conversation context (last ~12 messages, ~6k token budget), wipes the session on New Chat or quit, and never writes chat data to disk. API keys live in Windows Credential Manager, never in logs or source.

## what it does right now

- **Floating button + compact widget** — opens instantly, focuses the input
- **System tray** — Open Bob, New Chat, Settings, Quit
- **Streaming responses** with stop/cancel and retry
- **Markdown + syntax-highlighted code blocks** with copy buttons
- **Providers**: Gemini and OpenRouter (one key reaches many models)
- **Per-provider keys** stored in Windows Credential Manager
- **Test connection** per provider before you chat
- **Global shortcut** (`Ctrl+Space` by default) to summon Bob from any app
- **Clipboard, screen capture, selected text** — explicit actions only, never continuous or silent
- **Quick actions**: Explain, Translate, Summarize, Rewrite, Correct grammar, Fix code/error, Ask about this
- **Image attachments** — send screenshots or images to vision-capable models
- **Response settings**: style (Concise/Balanced/Detailed), explanation level (Beginner/Intermediate/Technical/Expert), Code Mode, custom instructions, default model per provider
- **Hide ≠ quit** — closing the widget keeps the session alive; New Chat clears it

## what bob is not

- Not a permanent chat-history archive
- Not an autonomous agent platform
- Not always-listening or always-screen-watching
- Not a backend service with RAG, vector memory, or an agent framework
- Not another full chatbot website

## privacy

- Temporary sessions live only in memory. Nothing is written to disk.
- New Chat, closing the session, or quitting drops the context entirely.
- Hiding the widget preserves the session; only explicit Clear / New Chat resets it.
- Clipboard and screen access happen once, when you click — never monitored continuously.
- API keys are stored per-provider in Windows Credential Manager and are never logged or returned to the frontend.

## providers

| Provider | Default model | Key |
|---|---|---|
| Gemini | `gemini-flash-latest` | [Google AI Studio](https://aistudio.google.com/app/apikey) |
| OpenRouter | `google/gemini-2.5-flash` | [OpenRouter keys](https://openrouter.ai/keys) |

Pick a provider in Settings, paste your key, and hit **Test connection**.

## stack

Tauri v2 · React · TypeScript · Vite · Zustand · Rust · genai · keyring (Windows Credential Manager)

## development

The app lives in [`desktop/`](desktop/).

```bash
cd desktop
npm install          # install frontend dependencies
npm run tauri dev    # run the desktop app in development
npm run tauri build  # produce a Windows release build
```

### prerequisites

- Rust (stable)
- Node.js 18+ and npm
- [Tauri prerequisites for Windows](https://tauri.app/start/prerequisites/) — WebView2 and MSVC build tools

## roadmap

Bob is built one milestone at a time:

| # | Milestone | Status |
|---|---|---|
| 1 | Foundation & desktop access — Tauri/React shell, floating button, tray, lifecycle | done |
| 2 | Widget & UI — chat UI, Markdown/code, copy actions (mock responses) | done |
| 3 | AI integration — provider-independent layer, streaming, secure keys | done |
| 4 | Temporary context & sessions — follow-ups, context limits, session lifecycle | done |
| 5 | Global & computer context — shortcut, clipboard, quick actions, screen capture | done |
| 6 | Advanced features & settings — response styles, custom instructions, model defaults | done |
| 7 | Testing, optimization & release — Windows packaging | in progress |

See [`plan/bob-desktop-build-plan.txt`](plan/bob-desktop-build-plan.txt) for the detailed task list and acceptance criteria per milestone.

Runtime verification with a live API key is the remaining step before release. The build plan is the source of truth for what's planned next.

---

*Small, dependable assistant. Always within reach.*
