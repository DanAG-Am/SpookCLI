# SpookCLI 👻

A spooky, AI-powered terminal guardian that watches your commands and warns you before you do something you'll regret. Built for the **Kiroween 2026 Hackathon**.

---

## What is SpookCLI?

SpookCLI sits between you and your terminal. When you run a dangerous command — a force push, a `DROP DATABASE`, a `terraform destroy`, an accidental `rm -rf` — it intercepts it, produces a friendly ghost-style warning, and offers a safe alternative or an automatic fix.

```
👻  [SpookCLI] Hard reset will VANISH your uncommitted changes forever. No spell can bring them back. 🧟
   Suggested safe alternative: git stash
   Run `spookcli fix` to apply automatically? (y/N)
```

The warnings are AI-driven: the tone, format, and suggestion are generated from a steering spec (`.kiro/steering/warning.md`), so they stay consistent and on-brand across every command. SpookCLI covers 35 patterns across git, Docker, npm, shell, databases, cloud infrastructure, and secrets management.

---

## Features

- **35 watched commands** across git, Docker, npm, shell, databases, cloud, and secrets — all defined in a single YAML file anyone can extend.
- **Auto-fix** — for supported commands, `spookcli fix` replaces the dangerous invocation automatically.
- **Strict mode** — `spookcli mode --set strict` blocks dangerous commands outright instead of just warning.
- **Persistent run log** — every intercepted command is saved to `~/.spookcli/log.json`; `spookcli log --last` shows the most recent entry.
- **Pre-commit secret scan** — a hook scans staged files for high-entropy strings (tokens, keys, passwords) before every commit, and aborts if any are found.
- **Docker guard MCP plug-in** — warns whenever a container is started with `--privileged` and returns a structured warning to the host.
- **Automatic shell interception** — a `preexec` / PSReadLine hook calls `spookcli watch` before every command, invisibly. No manual invocation needed.
- **VS Code sidebar dashboard** — a custom extension adds a ghost icon to the activity bar with three live panels: watched commands by category, run log, and a status/stats view.
- **Rust binary** — ships as a single 1 MB native executable with zero runtime dependencies. No Node, no Python required to run it.
- **Themes** — classic (dark) and minimal (light) terminal themes, both configurable via YAML.

---

## How we used Kiro

SpookCLI is built entirely around Kiro's spec-driven workflow:

| Kiro feature | File | What it does |
|---|---|---|
| **Specs** | `.kiro/specs/commands.yaml` | Defines watched command patterns, warning messages, and fix commands. |
| **Specs** | `.kiro/specs/shim.yaml` | The shell shim snippet applied by the Kiro extension on init. |
| **Specs** | `.kiro/specs/themes/` | Classic and minimal terminal color themes. |
| **Hooks** | `.kiro/hooks/pre-commit.yaml` | Runs the secret scanner before every commit; aborts on findings. |
| **Hooks** | `.kiro/hooks/post-run.yaml` | Logs the most recent command run via `spookcli log --last`. |
| **MCP plug-ins** | `.kiro/mcp/spook-plugins/docker-guard.ts` | Intercepts `docker run --privileged` and returns a structured warning. |
| **MCP plug-ins** | `.kiro/mcp/spook-plugins/git-secret-checker.py` | Scans staged file content (via `git show`) for secret-like patterns. |
| **Steering** | `.kiro/steering/warning.md` | Supplies the spooky tone and output format for all AI-generated warnings. |

The Kiro VS Code extension discovers all of these files automatically, validates the YAML specs, and lets you run hooks or MCP plug-ins from the command palette.

---

## Project structure

```
SpookCLI/
├── .kiro/
│   ├── hooks/
│   │   ├── pre-commit.yaml            # Secret scan on every commit
│   │   └── post-run.yaml              # Log last run
│   ├── mcp/
│   │   └── spook-plugins/
│   │       ├── docker-guard.ts        # MCP plug-in: --privileged warning
│   │       └── git-secret-checker.py  # MCP plug-in: staged secret scan
│   ├── specs/
│   │   ├── commands.yaml              # 35 watched commands and fix rules
│   │   ├── shim.yaml                  # Shell shim init snippet
│   │   └── themes/
│   │       ├── classic.yaml           # Dark theme (#000 / #FF6600)
│   │       └── minimal.yaml           # Light theme (#FFF / #0077CC)
│   └── steering/
│       └── warning.md                 # AI warning tone and format spec
├── vscode-extension/
│   ├── src/
│   │   └── extension.ts               # Sidebar dashboard extension source
│   ├── media/
│   │   └── ghost.svg                  # Activity bar icon
│   └── package.json                   # Extension manifest
├── spookcli-rs/                       # Rust binary (recommended)
│   ├── src/
│   │   └── main.rs                    # Full CLI in Rust, zero runtime deps
│   └── Cargo.toml
├── spookcli.js                        # Node CLI (reference implementation)
├── package.json
├── LICENSE
└── README.md
```

---

## Setup

### Prerequisites

- [Git](https://git-scm.com/)
- [Rust](https://rustup.rs/) — for the native binary (recommended)
- [Node.js](https://nodejs.org/) v18+ — only needed for the Node CLI or VS Code extension build
- [Python](https://www.python.org/) 3.9+ — only needed to run the secret-scanner MCP plug-in directly
- [Kiro VS Code extension](https://marketplace.visualstudio.com/items?itemName=kiro.kiro) — for spec validation and hook/MCP runner

### Install

```bash
git clone https://github.com/DanAG-Am/SpookCLI.git
cd SpookCLI
```

**Option A — Rust binary (recommended, no runtime dependencies):**
```bash
cd spookcli-rs
cargo build --release

# Linux / macOS — copy to PATH
cp target/release/spookcli ~/.local/bin/

# Windows — add the directory to PATH, or copy the exe
copy target\release\spookcli.exe C:\Windows\System32\spookcli.exe
```

**Option B — Node CLI:**
```bash
npm install
npm install -g .
```

### Add shell interception

One command writes the hook to your shell profile and activates automatic interception:

```bash
spookcli shell-setup --apply
```

Then restart your terminal (`source ~/.bashrc` on Bash/Zsh, `. $PROFILE` on PowerShell). Every command you type will silently pass through SpookCLI. Dangerous ones get the ghost warning automatically.

Preview the snippet before applying:
```bash
spookcli shell-setup
```

### Install the VS Code sidebar extension

```bash
cd vscode-extension
npm install
npx tsc -p ./
npx @vscode/vsce package --no-dependencies --allow-missing-repository
code --install-extension spookcli-vscode-1.0.0.vsix
```

Reload VS Code — the ghost icon appears in the activity bar.

### Validate specs (Kiro)

1. Open the project folder in VS Code with the Kiro extension installed.
2. `Ctrl+Shift+P` → **Kiro: Validate All Specs** — the output panel lists any YAML errors.

---

## CLI usage

```bash
spookcli watch git push --force    # check a command against watched patterns
spookcli fix                       # re-run the safe alternative for the last warning
spookcli log                       # full run log
spookcli log --last                # most recent entry only
spookcli mode --set strict         # block dangerous commands outright
spookcli mode --set warn           # warning-only mode (default)
spookcli commands                  # list all 35 watched patterns
spookcli theme --set classic       # switch terminal theme
spookcli shell-setup               # print shell integration snippet
spookcli shell-setup --apply       # write hook to shell profile automatically
spookcli help                      # full usage
```

---

## VS Code sidebar dashboard

The `vscode-extension/` folder contains a full VS Code extension with a ghost icon in the activity bar and three live panels:

| Panel | Contents |
|---|---|
| 👁 Watched Commands | All 35 patterns grouped by category — hover any entry to see the full warning and fix |
| 📜 Run Log | Last 20 runs, newest first — warning icon for matched commands, green checkmark for clean ones |
| ⚙️ Status | Mode, theme, pattern count, total runs, warnings fired, most-triggered pattern |

**Command palette actions:**
- `SpookCLI: Set Mode → Strict / Warn` — toggles mode live
- `SpookCLI: Run Last Fix` — opens a terminal and runs the safe alternative
- `SpookCLI: Refresh Log` — manual refresh
- `SpookCLI: Edit Watched Commands` — opens `commands.yaml` in the editor

The log panel auto-refreshes every 5 seconds. Editing `commands.yaml` reflects in the tree immediately.

---

## Watched commands

SpookCLI watches 35 command patterns out of the box. Add your own by editing `.kiro/specs/commands.yaml`.

### Git
| Pattern | Warning | Fix |
|---|---|---|
| `git push --force` | Force-push rewrites history | `git push --force-with-lease` |
| `git reset --hard` | Uncommitted changes gone forever | `git stash` |
| `git clean -fd` | Deletes all untracked files | `git clean --dry-run` |
| `git rebase` | Rewrites commit history | — |
| `git push origin main` | Skips code review | `git push origin HEAD` |
| `git stash drop` | Permanent stash deletion | `git stash list` |

### Docker
| Pattern | Warning | Fix |
|---|---|---|
| `docker run --privileged` | Breaks host isolation | — |
| `docker rm -f` | No graceful shutdown | `docker stop` |
| `docker system prune -a` | Nukes all images, volumes, networks | `docker system prune` |
| `--net=host` | Bypasses network isolation | — |

### npm / Node
| Pattern | Warning | Fix |
|---|---|---|
| `npm publish` | Publishing is permanent | `npm publish --dry-run` |
| `--unsafe-perm` | Runs install scripts as root | — |
| `npx` | Downloads and runs internet code | — |
| `--legacy-peer-deps` | Skips peer dependency checks | — |

### Shell / filesystem
| Pattern | Warning | Fix |
|---|---|---|
| `rm -rf` | No undo | `trash` |
| `rm -rf /` | 🚨 Deletes entire filesystem | — |
| `chmod 777` | Grants full access to everyone | `chmod 755` |
| `chown -R root` | Can lock you out of your system | — |
| `curl ` | Runs arbitrary internet code | — |
| `wget ` | Same as curl \| bash | — |
| `> /` | May overwrite a system file | — |

### Databases
| Pattern | Warning | Fix |
|---|---|---|
| `DROP DATABASE` | Instant, irreversible | — |
| `DROP TABLE` | Destroys all table data | — |
| `TRUNCATE` | Deletes every row, no rollback | — |
| `DELETE FROM` | Wipes entire table without WHERE | — |
| `mongorestore --drop` | Deletes collections before import | `mongorestore` |

### Cloud / infrastructure
| Pattern | Warning | Fix |
|---|---|---|
| `terraform destroy` | Tears down all infrastructure | `terraform plan` |
| `aws s3 rm --recursive` | Permanent S3 deletion | — |
| `kubectl delete namespace` | Destroys all resources in namespace | `kubectl get namespace` |
| `kubectl delete --all` | Takes down all running services | — |
| `az group delete` | Removes entire Azure resource group | `az group show` |
| `gcloud projects delete` | Schedules project for destruction | — |

### Secrets & credentials
| Pattern | Warning | Fix |
|---|---|---|
| `printenv` | May expose secrets in terminal log | — |
| `cat .env` | Prints secrets to terminal | — |
| `git add .env` | Stages secrets for version control | `echo '.env' >> .gitignore` |
| `export ` | Saves secrets to shell history | — |

---

## Themes

| Theme | Background | Foreground | Accent | Vibe |
|---|---|---|---|---|
| `classic` | `#000000` | `#FFFFFF` | `#FF6600` | Default dark terminal |
| `minimal` | `#FFFFFF` | `#000000` | `#0077CC` | Clean light mode |
| `pumpkin` | `#0D0D0D` | `#FF6600` | `#CC0000` | Peak Halloween 🎃 |
| `midnight` | `#0A0A1A` | `#C9B8E8` | `#00E5FF` | Witching-hour 🌕 |
| `toxic` | `#0A0A0A` | `#39FF14` | `#FFE600` | Terminal hacker ☢️ |

```bash
spookcli theme --set classic
spookcli theme --set minimal
spookcli theme --set pumpkin
spookcli theme --set midnight
spookcli theme --set toxic
```

---

## Roadmap

- [x] Rust binary — single 1 MB executable, zero runtime dependencies
- [x] `spookcli fix` — apply the suggested safe command automatically
- [x] `spookcli log --last` — persistent run log
- [x] `spookcli mode --set strict` — block dangerous commands outright
- [x] 35 watched commands across 7 categories — YAML-extensible
- [x] VS Code sidebar dashboard with live log and status panels
- [x] Automatic shell interception via `preexec` / PSReadLine hook

---

## License

[MIT](LICENSE)
