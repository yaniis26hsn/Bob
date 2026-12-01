<div align="center">

<img src="assets/bob-logo.png" alt="Bob logo — a sponge flashing an OK sign" width="300">

# 🧿 Bob

**Your always-nearby desktop AI assistant.**

Ask Bob whenever you need help. Continue your work. Hide Bob when you're done.

[![Status](https://img.shields.io/badge/status-pre--alpha-orange)](#-project-status)
[![Platform](https://img.shields.io/badge/platform-Windows-blue)](#-technology)
[![Stack](https://img.shields.io/badge/stack-Tauri%20·%20React%20·%20Rust-1f6feb)](#-technology)

[Features](#-features) · [Tech](#-technology) · [Docs](#-documentation) · [Roadmap](#-roadmap) · [Development](#-development)

</div>

---

## 📌 Project status

> **🚧 Pre-alpha — Milestone 4 (temporary context) implemented.**
> The original command-line prototype has been removed. The desktop application
> is being built from scratch, milestone by milestone. The Tauri + React shell
> (floating button, widget, system tray, lifecycle) and the full chat UI are in
> place under [`desktop/`](desktop/), backed by real streamed responses through
> a provider-independent Rust layer (Gemini and OpenRouter). API keys are stored
> in Windows Credential Manager, and follow-up questions use a bounded,
> in-memory conversation context that is never written to disk. Runtime
> verification with a live key is the remaining step before Milestone 5.

Bob is being rebuilt as a **lightweight, always-accessible Windows desktop AI
assistant**: a small floating button opens a compact chat widget so you can get
fast, contextual AI help without opening a browser or switching applications.

---

## ✨ Features

Bob is designed to be small, fast, and unobtrusive — not another full chatbot
website. Planned capabilities:

### Fast desktop access
- **Floating assistant button** — small, draggable, always within reach.
- **Compact widget** — opens instantly and focuses the input.
- **System tray** — Open, New Chat, Settings, Quit.
- **Optional global shortcut** (default `Ctrl+Space`) to summon Bob from any app.
- **Optional "Start with Windows"**, launched minimized/hidden.
- **Hide ≠ quit** — hide the widget but keep the active session alive.

### A real assistant, not a toy
- **Streaming responses** with stop/cancel and retry.
- **Markdown** rendering, **syntax-highlighted code blocks**, and copy buttons.
- **Temporary sessions** with natural follow-ups (bounded context, memory only).
- **Adaptive answer length** — concise for quick questions, complete for real tasks.

### Multiple providers and models
- Configurable providers: **Gemini** and **OpenRouter** today; **OpenAI,
  Anthropic, Groq, DeepSeek**, and other compatible APIs over time.
- Select a **default model**, and switch provider/model when a task needs it.
- **Provider-independent architecture** so the UI never depends on one vendor.

### Response control
- **Response styles**: Concise, Professional, Friendly, Detailed, Custom.
- **Custom Instructions** ("what should Bob know about me / how should it respond").
- **Explanation level**: Beginner, Intermediate, Technical, Expert.
- **Code Mode** and **task modes** (Ask, Explain, Translate, Summarize, Rewrite,
  Code, Solve).
- **Adaptive answer controls**: Shorter, Simpler, More detailed, Give an example.
- Optional **follow-up suggestions**.

### Computer context — explicit and transparent
- **Clipboard** ("Use clipboard") with no silent monitoring.
- **Selected text / "Ask Bob Anywhere"** from other applications.
- **Screen understanding** ("Ask Bob about my screen") with review-before-send.
- **Vision** support when the selected model supports image input.

### Optional voice
- Explicit microphone activation, visible recording indicator, speech-to-text,
  and review/edit before sending. No always-listening behavior.

### Content you control
- **Temporary pinning** of answers within a session.
- **Saved Answers** — explicitly save, browse, search, copy, and delete.
- **Persistent settings** kept separate from temporary conversation context.

---

## 🔐 Privacy by design

Privacy is a core product requirement, not an afterthought:

- **No permanent conversation history by default.**
- Temporary sessions are cleared on **New Chat / close / quit**.
- **Hiding** preserves only the active temporary context.
- Only **Saved Answers** and **Custom Instructions** persist — and only when you choose.
- **Clipboard is never monitored** continuously or transmitted automatically.
- **Screen capture and microphone** are user-triggered and clearly indicated.
- **API keys** live in secure OS storage (Windows Credential Manager), never in logs,
  the UI, or source code.
- No unnecessary telemetry.

---

## 🧱 What Bob is not

- ❌ A full ChatGPT clone
- ❌ A permanent chat-history archive
- ❌ An autonomous agent platform
- ❌ An always-listening or always-screen-watching assistant
- ❌ A backend service with RAG, vector memory, or an agent framework

Bob's strength is **accessibility, speed, context, useful computer-aware actions,
flexibility, and simplicity.**

---

## 🛠 Technology

| Layer | Choice |
|---|---|
| Desktop shell | **Tauri v2** (Windows-first, small binaries) |
| Frontend | **React + TypeScript + Vite** |
| State | **Zustand** |
| Markdown | **react-markdown** + **remark-gfm**, **highlight.js** |
| Native / backend | **Rust** |
| AI client | **genai** (unified multi-provider client) |
| Secure keys | **keyring** (Windows Credential Manager) |

**Architecture** keeps a clean separation between the desktop shell/lifecycle, the
UI, session/context logic, the provider-independent AI service, provider adapters,
secure storage, and contextual computer features.

---

## 📚 Documentation

All design and planning lives in the repo:

| Document | Purpose |
|---|---|
| [`Fe/v3=theWholeCoctall=.txt`](Fe/v3=theWholeCoctall=.txt) | **Master product specification** — the source of truth |
| [`plan/bob-desktop-build-plan.txt`](plan/bob-desktop-build-plan.txt) | Engineering build plan — milestones, tasks, acceptance criteria |
| [`Fe/`](Fe/) | Earlier conception drafts (historical) |

---

## 🗺 Roadmap

Bob is built incrementally. Each milestone is scoped, implemented, tested, and
reviewed before the next begins. Milestones 1-5 are implemented in code; runtime
verification of the desktop shell and live provider requests is in progress.

| # | Milestone | Goal |
|---|---|---|
| 1 | **Foundation & desktop access** | Tauri/React shell, floating button, tray, lifecycle |
| 2 | **Widget & UI** | Chat UI, Markdown/code, copy actions (mock responses) |
| 3 | **AI integration** | Provider-independent layer, first provider, streaming, secure keys |
| 4 | **Temporary context & sessions** | Follow-ups, context limits, session lifecycle |
| 5 | **Global & computer context** | Shortcut, clipboard, quick actions, selected text, screen capture |
| 6 | **Advanced features & settings** | Multi-provider, styles, custom instructions, saved answers, voice |
| 7 | **Testing, optimization & release** | Full test matrix, performance, Windows packaging |

See the [build plan](plan/bob-desktop-build-plan.txt) for detailed tasks and
acceptance criteria per milestone.

---

## 💻 Development

> The desktop app lives in [`desktop/`](desktop/). Set a Gemini API key in
> Settings to chat with the real model. When the frontend runs in a plain
> browser (`vite dev` without Tauri), it falls back to a mock stream.

### Prerequisites
- [Rust](https://www.rust-lang.org/tools/install) (stable)
- [Node.js](https://nodejs.org/) 18+ and npm
- [Tauri prerequisites for Windows](https://tauri.app/start/prerequisites/) (WebView2, MSVC build tools)

### Layout
```
Bob/
  assets/     brand assets
  Fe/         product specifications
  plan/       engineering build plan
  desktop/    Tauri + React desktop application
```

### Workflow
```bash
cd desktop
npm install          # install frontend dependencies
npm run tauri dev    # run the desktop app in development
npm run tauri build  # produce a Windows release build
```

### Connecting a provider
1. Pick **Gemini** or **OpenRouter** in Settings.
2. Create a key: [Google AI Studio](https://aistudio.google.com/app/apikey) or
   [OpenRouter](https://openrouter.ai/keys).
3. Paste it, choose **Save key**, then use **Test connection** to verify the key,
   model, and network path.

Keys are written to Windows Credential Manager (one entry per provider) and are
never shown again, logged, or sent to the frontend.

---

## ❤️ Built with

[Tauri](https://tauri.app/) · [React](https://react.dev/) · [TypeScript](https://www.typescriptlang.org/) · [Vite](https://vitejs.dev/) · [Rust](https://www.rust-lang.org/) · [genai](https://crates.io/crates/genai)

---

<div align="center">

**Bob is not another app you have to remember to open.**
It's a small, dependable assistant that is always within reach.

</div>
