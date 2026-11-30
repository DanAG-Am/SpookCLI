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
- **Themes** — classic (dark) and minimal (light) terminal themes, both configurable via YAML.
- **Shell setup** — `spookcli shell-setup --apply` writes the interception hook directly to your shell profile.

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
├── spookcli-rs/                       # Rust binary source
│   ├── src/
│   │   └── main.rs                    # Full CLI port in Rust
│   └── Cargo.toml
├── spookcli.js                        # Node CLI (reference implementation)
├── package.json
├── LICENSE
└── README.md
```

---

## Setup

### Prerequisites

- [Node.js](https://nodejs.org/) v18 or later
- [Python](https://www.python.org/) 3.9 or later
- [Git](https://git-scm.com/)
- [Kiro VS Code extension](https://marketplace.visualstudio.com/items?itemName=kiro.kiro) (for spec validation and hook/MCP runner)

### Install

```bash
git clone https://github.com/DanAG-Am/SpookCLI.git
cd SpookCLI
```

**Option A — Rust binary (recommended, no runtime dependencies):**
```bash
cd spookcli-rs
cargo build --release
# Binary is at spookcli-rs/target/release/spookcli(.exe)
# Copy it somewhere on your PATH, e.g.:
cp target/release/spookcli ~/.local/bin/spookcli   # Linux/macOS
# or add target/release/ to your PATH on Windows
```

**Option B — Node CLI:**
```bash
npm install
npm install -g .   # makes `spookcli` available system-wide
```

### Add shell interception

SpookCLI intercepts every command you type automatically once the hook is in your shell profile.

**One command does it all:**
```bash
spookcli shell-setup --apply
```

Then restart your terminal (or `. $PROFILE` in PowerShell / `source ~/.bashrc` in Bash). From that point on, every command passes silently through SpookCLI before running. Dangerous ones get the ghost warning with no extra steps.

To preview the snippet before applying:
```bash
spookcli shell-setup
```

### Install the VS Code sidebar extension

```bash
cd vscode-extension
npm install
npx tsc -p ./
vsce package --no-dependencies --allow-missing-repository
code --install-extension spookcli-vscode-1.0.0.vsix
```

Reload VS Code. The ghost icon appears in the activity bar with three live panels.

### Validate specs (VS Code + Kiro)

1. Open the project folder in VS Code with the Kiro extension installed.
2. `Ctrl+Shift+P` → **Kiro: Validate All Specs** — the output panel will list any YAML errors.

### Run the pre-commit hook manually

```bash
python .kiro/mcp/spook-plugins/git-secret-checker.py
```

Exits `0` if no secrets are found in staged files, `1` if a match is detected.

### Test the Docker guard MCP plug-in

```bash
node -e "
function guard(args) {
  if (args.includes('--privileged')) {
    const w = '⚠️  Docker container launched with --privileged! This reduces host security.';
    console.warn(w); return w;
  }
  return null;
}
console.log(guard(['run', '--privileged']));
"
```

### Try a watched command warning

```bash
git push --force
# 👻  [SpookCLI] Force-push can rewrite history. Use --force-with-lease instead.
#    Suggested safe alternative: git push --force-with-lease
#    Run `spookcli fix` to apply automatically? (y/N)
```

---

## CLI usage

```bash
spookcli watch git push --force        # check a command before running it
spookcli fix                           # re-run the safe alternative
spookcli log [--last]                  # show run log (--last for most recent)
spookcli mode --set strict             # block dangerous commands outright
spookcli mode --set warn               # back to warning-only (default)
spookcli commands --list               # list all watched patterns
spookcli theme --set classic           # switch terminal theme
spookcli shell-setup                   # print shell integration snippet
spookcli shell-setup --apply           # write hook to shell profile automatically
spookcli help                          # full usage
```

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

| Theme | Background | Foreground | Accent |
|---|---|---|---|
| `classic` | `#000000` | `#FFFFFF` | `#FF6600` |
| `minimal` | `#FFFFFF` | `#000000` | `#0077CC` |

Switch themes with:
```bash
spookcli theme --set classic
```

---

## Roadmap

- [x] Compile the `spookcli` binary (Rust)
- [x] `spookcli fix` — apply the suggested safe command automatically
- [x] `spookcli log --last` — persistent run log
- [x] `spookcli mode --set strict` — block dangerous commands outright instead of warning
- [x] Extend watched commands via community-contributed YAML specs
- [x] VS Code sidebar dashboard (Kiro project view integration)
- [x] Automatic shell interception via `preexec` / PSReadLine hook

---

## License

[MIT](LICENSE)
