use std::fs;
use std::path::PathBuf;

use anyhow::{anyhow, Context, Result};
use clap::{Parser, Subcommand, ValueEnum};
use colored::Colorize;
use genai::chat::{ChatMessage, ChatRequest};
use genai::Client;

#[derive(ValueEnum, Clone, Debug)]
enum Tone {
    Professional,
    Concise,
    Friendly,
    Pirate,
}

impl Tone {
    fn instruction(&self) -> &'static str {
        match self {
            Tone::Professional => "Respond in a highly professional and formal tone.",
            Tone::Concise => "Be extremely brief. Answer in 1-2 bullet points max.",
            Tone::Friendly => "Be upbeat, encouraging, and friendly.",
            Tone::Pirate => "Respond like a 17th-century pirate. Ahoy!",
        }
    }
}

#[derive(ValueEnum, Clone, Debug)]
enum Provider {
    Gemini,
    Groq,
    Openai,
    Anthropic,
    Deepseek,
}

impl Provider {
    fn env_var(&self) -> &'static str {
        match self {
            Provider::Gemini => "GEMINI_API_KEY",
            Provider::Groq => "GROQ_API_KEY",
            Provider::Openai => "OPENAI_API_KEY",
            Provider::Anthropic => "ANTHROPIC_API_KEY",
            Provider::Deepseek => "DEEPSEEK_API_KEY",
        }
    }
}

#[derive(Subcommand, Debug)]
enum Commands {
    /// Save an API key for a provider to ~/.config/bob/Keys.env
    SetApi {
        /// Provider: gemini, groq, openai, anthropic, deepseek
        #[arg(value_enum)]
        provider: Provider,
        /// The API key value
        key: String,
    },
}

#[derive(Parser, Debug)]
#[command(name = "bob", author, version, about = "Bob · your AI CLI companion")]
struct Args {
    /// The input prompt text
    prompt: Option<String>,

    #[command(subcommand)]
    command: Option<Commands>,

    /// Set system persona/tone
    #[arg(short, long, value_enum)]
    tone: Option<Tone>,

    /// Wrap prompt in markdown codeblock context
    #[arg(short, long)]
    code: bool,

    /// Specify model (defaults to gemini-3.6-flash)
    #[arg(short, long, default_value = "gemini-3.6-flash")]
    model: String,
}

fn keys_env_path() -> Result<PathBuf> {
    let dir = dirs::config_dir()
        .ok_or_else(|| anyhow!("Could not resolve the config directory for this user."))?
        .join("bob");
    Ok(dir.join("Keys.env"))
}

fn load_keys() -> Result<()> {
    let keys_path = keys_env_path()?;
    if keys_path.exists() {
        dotenvy::from_path(&keys_path).with_context(|| {
            format!("Failed to read keys from {}", keys_path.display())
        })?;
    }
    dotenvy::dotenv().ok();
    Ok(())
}

fn update_env(provider: Provider, key: &str) -> Result<()> {
    let keys_path = keys_env_path()?;
    let var = provider.env_var();

    let mut lines: Vec<String> = match fs::read_to_string(&keys_path) {
        Ok(contents) => contents.lines().map(str::to_string).collect(),
        Err(_) => Vec::new(),
    };

    if let Some(line) = lines.iter_mut().find(|l| l.trim_start().starts_with(var)) {
        *line = format!("{var}={key}");
    } else {
        lines.push(format!("{var}={key}"));
    }

    if let Some(parent) = keys_path.parent() {
        fs::create_dir_all(parent).context("Could not create the bob config directory.")?;
    }
    fs::write(&keys_path, lines.join("\n")).with_context(|| {
        format!("Could not write to {}", keys_path.display())
    })?;

    println!(
        " {} {}",
        "✔".green().bold(),
        format!("Saved {var} → {}", keys_path.display()).green()
    );
    Ok(())
}

fn print_banner(model: &str) {
    println!();
    println!("  {} ", "BOB · your AI CLI companion".bright_cyan().bold());
    println!(
        "  {} {model}",
        "model:".dimmed(),
    );
    println!("  {}", "─".repeat(46).bright_cyan());
}

fn print_tone(tone: &Tone) {
    let label = match tone {
        Tone::Professional => "professional",
        Tone::Concise => "concise",
        Tone::Friendly => "friendly",
        Tone::Pirate => "pirate",
    };
    println!("  {} {}", "tone".dimmed(), format!("[{label}]").magenta().bold());
}

#[tokio::main]
async fn main() {
    if let Err(err) = run().await {
        eprintln!("  {} {}", "error:".red().bold(), err.to_string().red());
        std::process::exit(1);
    }
}

async fn run() -> Result<()> {
    load_keys()?;

    let args = Args::parse();

    if let Some(Commands::SetApi { provider, key }) = args.command {
        return update_env(provider, &key);
    }

    let prompt = args
        .prompt
        .ok_or_else(|| anyhow!("A prompt text is required. Run `bob --help` for usage."))?;

    print_banner(&args.model);
    if let Some(tone) = &args.tone {
        print_tone(tone);
    }
    println!();

    // 1. Build the system instruction depending on flags
    let mut system_instructions: Vec<&'static str> = Vec::new();

    if let Some(tone) = &args.tone {
        system_instructions.push(tone.instruction());
    }

    if args.code {
        system_instructions.push("Format the output strictly as runnable source code.");
    }

    // 2. Format final user text based on options
    let user_content = if args.code {
        format!("Write code for: {prompt}")
    } else {
        prompt
    };

    // 3. Assemble chat request
    let mut chat_req = ChatRequest::default();

    if !system_instructions.is_empty() {
        chat_req = chat_req.with_system(system_instructions.join(" "));
    }
    chat_req = chat_req.append_message(ChatMessage::user(user_content.as_str()));

    // 4. Send request via genai unified client
    let client = Client::default();
    println!(
        "  {} {} ...",
        "→".yellow().bold(),
        format!("Sending “{user_content:?}” to “{}”", args.model).yellow()
    );
    println!();

    let res = match client.exec_chat(&args.model, chat_req, None).await{
        Ok(res) => res,
        Err(error) => {
            if let genai::Error::Resolver {resolver_error,.. } = &error {
                if let genai::resolver::Error::ApiKeyEnvNotFound { env_name } = resolver_error{
                    eprintln!("hint: you forgot the API key for {env_name}");
                    eprintln!("      → run: bob set-api <provider> <key>");
                }
            }
            return Err(error.into()); 
        }
    };


    // 5. Output response to terminal
    if let Some(content) = res.first_text() {
        println!("  {}", "── Response ──".green().bold());
        println!();
        println!("{}", content.trim().bright_white().dimmed());
        println!();
        println!("  {}", "──────────────".green().bold());
    } else {
        println!("  {}", "no response returned.".red().bold());
    }

    Ok(())
}