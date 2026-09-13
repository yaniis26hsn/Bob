<div align="center">

<img src="assets/bob-logo.png" alt="Bob logo — a sponge flashing an OK sign" width="320">

# 🧿 Bob

**Your AI CLI companion — one prompt, any provider.**

Ask questions, generate code, or get pirate-flavored answers straight from your terminal. Powered by the unified [genai](https://crates.io/crates/genai) client.

[Build](#-installation) · [Quick start](#-quick-start) · [Usage](#-usage) · [Configuration](#-configuration)

</div>

---

## ✨ Features

- **One binary, many models** — switch between Gemini, OpenAI, Groq, Anthropic & DeepSeek via `--model`.
- **Personas on tap** — four built-in tones: `professional`, `concise`, `friendly`, `pirate`. Ahoy!
- **Code mode** — `--code` tells the model to hand you runnable source instead of prose.
- **Zero `.env` hassle** — keys live in `~/.config/bob/Keys.env`, managed by a `set-api` subcommand.
- **Cross-platform releases** — GitHub Actions builds Linux, macOS & Windows binaries on tag push.
- **A little bit of style** — colored banner, progress line, and a clean boxed response.

---

## 📦 Installation

### From source

```bash
git clone https://github.com/AourfiIdir/Bob.git
cd Bob
cargo install --path .
```

This installs `bob` into `~/.cargo/bin` — run it from anywhere.

### From GitHub Releases

Grab the zip for your platform from the [Releases](https://github.com/AourfiIdir/Bob/releases) page, unzip, and put it on your `PATH`.

---

## 🚀 Quick start

```bash
bob "What is the capital of Japan?"

bob "Explain dependency injection" --tone concise

bob "Write a fibonacci function in Rust" --code

bob "Tell me a joke" --tone pirate
```

![example output]

---

## 🛠 Usage

```
Usage: bob [OPTIONS] [PROMPT] [COMMAND]
```

| Argument | Description |
|---|---|
| `PROMPT` | The question to ask the AI. |

| Option | Description |
|---|---|
| `-t, --tone <TONE>` | Persona: `professional`, `concise`, `friendly`, `pirate` |
| `-c, --code` | Request runnable source code as output |
| `-m, --model <MODEL>` | Model to use (default: `gemini-3.6-flash`) |
| `-h, --help` | Show help |
| `-V, --version` | Show version |

---

## 🔑 Configuration

Before your first request, store an API key for the provider you want to use:

```bash
bob set-api gemini AIza...YourKeyHere
bob set-api openai sk-...
bob set-api groq gsk_...
bob set-api anthropic sk-ant-...
bob set-api deepseek sk-...
```

Keys are stored in:

```
~/.config/bob/Keys.env
```

> 🛡️ **Security:** keys stay on your machine, in your user config — never committed to the repo, never sent anywhere except the provider you chose.

Want to switch provider at runtime? Use `--model` with any model that provider serves, e.g. `bob --model gpt-4o-mini "hello"`.

---

## 📝 Examples

```bash
# Ask a question
bob "What's the difference between Serde and serde_json?"

# Get a short, punchy answer
bob "Explain REST vs gRPC" --tone concise

# Generate code
bob "A rust function that reads a CSV file" --code

# Have a bit of fun
bob "Describe your day today" --tone pirate

# Pick a different provider/model
bob -m gpt-4o-mini "Write a limerick about Rust"
```

---

## 🧱 How it works

1. `bob` parses your prompt + flags.
2. Assembled system instructions (from tone & code mode) and your prompt into a `ChatRequest`.
3. `genai` resolves the model to a provider, pulls the API key from `~/.config/bob/Keys.env`, and streams the request.
4. The response is printed, boxed, and colored.

```
  BOB · your AI CLI companion
  model: gemini-3.6-flash
  ──────────────────────────────────────────────
  tone [pirate]

  → Sending "..." to "gemini-3.6-flash" ...

  ── Response ──

  Ahoy! Ye be askin' for a joke... 🏴‍☠️
```

---

## 🔨 Development

```bash
cargo run -- "hello"                 # run locally
cargo build --release                # production binary → target/release/bob
cargo test                           # run the test suite
```

### Releasing a new version

The project includes a GitHub Actions workflow (`.github/workflows/release.yml`) that builds a release binary for Linux, macOS, and Windows whenever a `v*` tag is pushed:

```bash
git tag v1.0.0
git push origin v1.0.0
```

A draft of this release — with binaries attached — lands in the **Releases** section. Release notes are generated automatically.

---

## ❤️ Built with

- [Rust](https://www.rust-lang.org/) · [clap](https://crates.io/crates/clap) · [tokio](https://crates.io/crates/tokio) · [genai](https://crates.io/crates/genai) · [anyhow](https://crates.io/crates/anyhow) · [colored](https://crates.io/crates/colored)