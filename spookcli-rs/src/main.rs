use clap::{Parser, Subcommand};
use colored::Colorize;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::process::Command;

// ─── CLI definition ───────────────────────────────────────────────────────────

#[derive(Parser)]
#[command(
    name = "spookcli",
    about = "👻  SpookCLI — Haunted Command-Line Assistant",
    version = "1.0.0"
)]
struct Cli {
    #[command(subcommand)]
    command: Option<Cmd>,
}

#[derive(Subcommand)]
enum Cmd {
    /// Emit shell hook (used by shell shim)
    Init,

    /// Print or apply shell integration hook
    ShellSetup {
        /// Write the hook directly to your shell profile
        #[arg(long)]
        apply: bool,
    },

    /// Check a command against watched patterns
    Watch {
        /// The command and its arguments
        #[arg(trailing_var_arg = true, allow_hyphen_values = true)]
        args: Vec<String>,
    },

    /// Re-run the safe alternative for the last warning
    Fix,

    /// Print run log
    Log {
        /// Show only the most recent entry
        #[arg(long)]
        last: bool,
    },

    /// Get or set warning mode
    Mode {
        #[arg(long, value_name = "warn|strict")]
        set: Option<String>,
    },

    /// List all watched command patterns
    Commands,

    /// Get or set terminal theme
    Theme {
        #[arg(long, value_name = "classic|minimal|pumpkin|midnight|toxic")]
        set: Option<String>,
    },
}

// ─── Data types ───────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize)]
struct SpookCommand {
    #[allow(dead_code)]
    name: String,
    pattern: String,
    warning: String,
    #[serde(default)]
    fix: String,
}

#[derive(Debug, Deserialize)]
struct CommandsFile {
    commands: Vec<SpookCommand>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
struct Config {
    #[serde(default = "default_mode")]
    mode: String,
    #[serde(default = "default_theme")]
    theme: String,
}

fn default_mode()  -> String { "warn".to_string() }
fn default_theme() -> String { "classic".to_string() }

impl Default for Config {
    fn default() -> Self {
        Config { mode: default_mode(), theme: default_theme() }
    }
}

#[derive(Debug, Serialize, Deserialize)]
struct LogEntry {
    timestamp: String,
    command: String,
    matched: Option<String>,
    mode: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct LastFix {
    command: String,
    fix: Option<String>,
}

// ─── Paths ────────────────────────────────────────────────────────────────────

fn spookcli_home() -> PathBuf {
    dirs::home_dir()
        .expect("Could not determine home directory")
        .join(".spookcli")
}

fn ensure_home() {
    let home = spookcli_home();
    if !home.exists() {
        fs::create_dir_all(&home).expect("Could not create ~/.spookcli");
    }
}

fn commands_file() -> PathBuf {
    // Look next to the binary first, then fall back to the current directory
    let exe = std::env::current_exe().unwrap_or_default();
    let repo_root = exe
        .parent() // bin/
        .and_then(|p| p.parent()) // spookcli-rs/
        .and_then(|p| p.parent()) // repo root
        .unwrap_or_else(|| std::path::Path::new("."));

    let candidate = repo_root.join(".kiro").join("specs").join("commands.yaml");
    if candidate.exists() {
        return candidate;
    }
    // Try current working directory
    std::env::current_dir()
        .unwrap_or_default()
        .join(".kiro")
        .join("specs")
        .join("commands.yaml")
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

fn load_config() -> Config {
    ensure_home();
    let path = spookcli_home().join("config.json");
    if !path.exists() {
        return Config::default();
    }
    fs::read_to_string(&path)
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn save_config(cfg: &Config) {
    ensure_home();
    let path = spookcli_home().join("config.json");
    let json = serde_json::to_string_pretty(cfg).expect("Failed to serialize config");
    fs::write(path, json).expect("Failed to write config");
}

fn load_commands() -> Vec<SpookCommand> {
    let path = commands_file();
    if !path.exists() {
        eprintln!("{}", "Could not find .kiro/specs/commands.yaml".red());
        std::process::exit(1);
    }
    let content = fs::read_to_string(&path).expect("Failed to read commands.yaml");
    let doc: CommandsFile = serde_yaml::from_str(&content).expect("Failed to parse commands.yaml");
    doc.commands
}

fn load_log() -> Vec<LogEntry> {
    let path = spookcli_home().join("log.json");
    if !path.exists() {
        return vec![];
    }
    fs::read_to_string(&path)
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn append_log(entry: LogEntry) {
    ensure_home();
    let mut log = load_log();
    log.push(entry);
    let json = serde_json::to_string_pretty(&log).expect("Failed to serialize log");
    fs::write(spookcli_home().join("log.json"), json).expect("Failed to write log");
}

fn accent(text: &str, theme: &str) -> colored::ColoredString {
    match theme {
        "minimal"  => text.truecolor(0,   119, 204).bold(), // blue
        "pumpkin"  => text.truecolor(204,   0,   0).bold(), // blood red
        "midnight" => text.truecolor(0,   229, 255).bold(), // cyan
        "toxic"    => text.truecolor(255, 230,   0).bold(), // yellow
        _          => text.truecolor(255, 102,   0).bold(), // classic orange
    }
}

fn now_iso() -> String {
    chrono::Utc::now().to_rfc3339()
}

// ─── Subcommands ──────────────────────────────────────────────────────────────

fn cmd_init() {
    println!("# SpookCLI loaded");
}

fn cmd_shell_setup(apply: bool) {
    let exe = std::env::current_exe()
        .unwrap_or_else(|_| PathBuf::from("spookcli"))
        .display()
        .to_string();

    let bash_snippet = format!(
r#"
# ── SpookCLI shell integration (bash/zsh) ────────────────────────────────────
spookcli_preexec() {{
  "{exe}" watch "$1"
  local exit=$?
  if [ $exit -ne 0 ]; then return 1; fi
}}
[ -n "$BASH_VERSION" ] && trap 'spookcli_preexec "$BASH_COMMAND"' DEBUG
[ -n "$ZSH_VERSION"  ] && {{ autoload -Uz add-zsh-hook; add-zsh-hook preexec spookcli_preexec; }}
# ─────────────────────────────────────────────────────────────────────────────
"#);

    let ps_snippet = format!(
r#"
# ── SpookCLI shell integration (PowerShell) ──────────────────────────────────
function Invoke-SpookCLIPrompt {{
  $lastCmd = (Get-History -Count 1).CommandLine
  if ($lastCmd) {{
    $cmdArgs = $lastCmd -split ' '
    & "{exe}" watch @cmdArgs
  }}
}}
$existingPrompt = $function:prompt
function prompt {{ Invoke-SpookCLIPrompt; & $existingPrompt }}
# ─────────────────────────────────────────────────────────────────────────────
"#);

    if apply {
        // Write to PowerShell profile on Windows, .bashrc elsewhere
        if cfg!(target_os = "windows") {
            let profile = dirs::home_dir()
                .unwrap()
                .join("OneDrive")
                .join("Documentos")
                .join("WindowsPowerShell")
                .join("Microsoft.PowerShell_profile.ps1");
            fs::create_dir_all(profile.parent().unwrap()).ok();
            fs::OpenOptions::new()
                .append(true)
                .create(true)
                .open(&profile)
                .and_then(|mut f| { use std::io::Write; f.write_all(ps_snippet.as_bytes()) })
                .expect("Failed to write PowerShell profile");
            println!("{} {}", "👻  [SpookCLI]".yellow().bold(), "Hook appended to PowerShell profile.".white());
            println!("  Restart your terminal or run: {}", ". $PROFILE".truecolor(255,102,0).bold());
        } else {
            let rc = dirs::home_dir().unwrap().join(".bashrc");
            fs::OpenOptions::new()
                .append(true)
                .create(true)
                .open(&rc)
                .and_then(|mut f| { use std::io::Write; f.write_all(bash_snippet.as_bytes()) })
                .expect("Failed to write .bashrc");
            println!("{} {}", "👻  [SpookCLI]".yellow().bold(), format!("Hook appended to {}.", rc.display()).white());
            println!("  Activate now: {}", format!("source {}", rc.display()).truecolor(255,102,0).bold());
        }
    } else {
        println!("{}", "\n👻  [SpookCLI] Shell integration setup\n".yellow().bold());
        if cfg!(target_os = "windows") {
            println!("{}", "── PowerShell ──────────────────────────────────────────────".white().bold());
            println!("{}", ps_snippet.cyan());
            println!("{}", "── Bash / Zsh (WSL or Git Bash) ────────────────────────────".white().bold());
            println!("{}", bash_snippet.cyan());
        } else {
            println!("{}", "── Bash / Zsh ──────────────────────────────────────────────".white().bold());
            println!("{}", bash_snippet.cyan());
        }
        println!("  Tip: run {} to append automatically.\n", "spookcli shell-setup --apply".truecolor(255,102,0).bold());
    }
}

fn cmd_watch(args: Vec<String>) {
    let command = args.join(" ");
    let commands = load_commands();
    let cfg = load_config();

    let matched = commands.iter().find(|c| command.contains(&c.pattern));

    append_log(LogEntry {
        timestamp: now_iso(),
        command: command.clone(),
        matched: matched.map(|m| m.pattern.clone()),
        mode: cfg.mode.clone(),
    });

    let m = match matched {
        Some(m) => m,
        None => std::process::exit(0),
    };

    // Warning line
    println!("\n{}{}", "👻  [SpookCLI] ".yellow().bold(), m.warning.yellow());

    // Safe alternative
    if !m.fix.is_empty() {
        println!("   {}{}",
            "Suggested safe alternative: ".dimmed(),
            accent(&m.fix, &cfg.theme)
        );
    }

    // Fix prompt
    println!("   {} {} {}",
        "Run".dimmed(),
        accent("`spookcli fix`", &cfg.theme),
        "to apply automatically? (y/N)\n".dimmed()
    );

    // Strict mode — block
    if cfg.mode == "strict" {
        println!("{}", "\n🚫  Strict mode: command blocked. Use the safe alternative.\n".red().bold());
        std::process::exit(1);
    }

    // Save last match for `fix`
    ensure_home();
    let last = LastFix { command, fix: if m.fix.is_empty() { None } else { Some(m.fix.clone()) } };
    let json = serde_json::to_string_pretty(&last).expect("Failed to serialize last fix");
    fs::write(spookcli_home().join("last.json"), json).expect("Failed to write last.json");

    std::process::exit(0);
}

fn cmd_fix() {
    let last_path = spookcli_home().join("last.json");
    if !last_path.exists() {
        println!("{} {}", "👻  [SpookCLI]".yellow().bold(), "No recent command to fix.".white());
        return;
    }
    let last: LastFix = serde_json::from_str(
        &fs::read_to_string(&last_path).expect("Failed to read last.json")
    ).expect("Failed to parse last.json");

    match last.fix {
        None => {
            println!("{} {}", "👻  [SpookCLI]".yellow().bold(), "No automatic fix available for the last command.".white());
        }
        Some(fix) => {
            println!("{} {}{}",
                "👻  [SpookCLI]".yellow().bold(),
                "Running safe alternative: ".white(),
                fix.truecolor(255, 102, 0).bold()
            );
            println!();

            // Split fix command into program + args and run it
            let parts: Vec<&str> = fix.split_whitespace().collect();
            if let Some((prog, rest)) = parts.split_first() {
                let status = Command::new(prog)
                    .args(rest)
                    .status()
                    .unwrap_or_else(|e| { eprintln!("Failed to run fix: {e}"); std::process::exit(1); });
                fs::remove_file(&last_path).ok();
                std::process::exit(status.code().unwrap_or(0));
            }
        }
    }
}

fn cmd_log(last_only: bool) {
    let log = load_log();
    if log.is_empty() {
        println!("{} {}", "👻  [SpookCLI]".yellow().bold(), "No log yet.".white());
        return;
    }

    if last_only {
        let entry = log.last().unwrap();
        println!("{}", "\n👻  [SpookCLI] Last run".yellow().bold());
        println!("   {} {}", "Time:   ".dimmed(), entry.timestamp.white());
        println!("   {} {}", "Command:".dimmed(), entry.command.white());
        println!("   {} {}",
            "Matched:".dimmed(),
            match &entry.matched {
                Some(p) => p.red().to_string(),
                None    => "none".green().to_string(),
            }
        );
        println!("   {} {}\n", "Mode:   ".dimmed(), entry.mode.truecolor(255,102,0).bold());
    } else {
        println!("{}", "\n👻  [SpookCLI] Run log\n".yellow().bold());
        for (i, entry) in log.iter().rev().enumerate().take(50) {
            let matched_str = match &entry.matched {
                Some(p) => p.red().to_string(),
                None    => "clean".green().to_string(),
            };
            println!("[{:>3}] {}  {}  → {}",
                (log.len() - i).to_string().dimmed(),
                entry.timestamp.dimmed(),
                entry.command.white(),
                matched_str,
            );
        }
        println!();
    }
}

fn cmd_mode(set: Option<String>) {
    let mut cfg = load_config();
    match set {
        None => {
            println!("{} {}{}",
                "👻  [SpookCLI]".yellow().bold(),
                "Current mode: ".white(),
                cfg.mode.truecolor(255,102,0).bold()
            );
        }
        Some(new_mode) => {
            if new_mode != "warn" && new_mode != "strict" {
                eprintln!("{}", "Mode must be \"warn\" or \"strict\".".red());
                std::process::exit(1);
            }
            cfg.mode = new_mode.clone();
            save_config(&cfg);
            println!("{} {}{}",
                "👻  [SpookCLI]".yellow().bold(),
                "Mode set to ".white(),
                new_mode.truecolor(255,102,0).bold()
            );
            if new_mode == "strict" {
                println!("   {}", "Dangerous commands will now be blocked outright.".dimmed());
            }
        }
    }
}

fn cmd_commands() {
    let commands = load_commands();
    println!("{}", "\n👻  [SpookCLI] Watched commands\n".yellow().bold());
    for c in &commands {
        println!("  {} {}  {}  {}",
            "⚠".red(),
            c.pattern.truecolor(255,102,0).bold(),
            "→".dimmed(),
            c.warning.white()
        );
        if !c.fix.is_empty() {
            println!("       {} {}", "fix:".dimmed(), c.fix.cyan());
        }
    }
    println!();
}

fn cmd_theme(set: Option<String>) {
    let mut cfg = load_config();
    match set {
        None => {
            println!("{} {}{}",
                "👻  [SpookCLI]".yellow().bold(),
                "Current theme: ".white(),
                cfg.theme.truecolor(255,102,0).bold()
            );
        }
        Some(new_theme) => {
            let valid = ["classic", "minimal", "pumpkin", "midnight", "toxic"];
            if !valid.contains(&new_theme.as_str()) {
                eprintln!("{}", format!("Theme must be one of: {}.", valid.join(", ")).red());
                std::process::exit(1);
            }
            cfg.theme = new_theme.clone();
            save_config(&cfg);
            println!("{} {}{}",
                "👻  [SpookCLI]".yellow().bold(),
                "Theme set to ".white(),
                new_theme.truecolor(255,102,0).bold()
            );
        }
    }
}

// ─── Main ─────────────────────────────────────────────────────────────────────

fn main() {
    let cli = Cli::parse();

    match cli.command {
        None                              => { Cli::parse_from(["spookcli", "--help"]); }
        Some(Cmd::Init)                   => cmd_init(),
        Some(Cmd::ShellSetup { apply })   => cmd_shell_setup(apply),
        Some(Cmd::Watch { args })         => cmd_watch(args),
        Some(Cmd::Fix)                    => cmd_fix(),
        Some(Cmd::Log { last })           => cmd_log(last),
        Some(Cmd::Mode { set })           => cmd_mode(set),
        Some(Cmd::Commands)               => cmd_commands(),
        Some(Cmd::Theme { set })          => cmd_theme(set),
    }
}
