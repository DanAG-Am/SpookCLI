# SpookCLI 👻

A spooky, AI-powered terminal guardian that watches your commands and warns you before you do something you'll regret. Built for the **Kiroween 2026 Hackathon**.

---

## What is SpookCLI?

SpookCLI sits between you and your terminal. When you run a dangerous command — a force push, a privileged Docker container, an accidental `npm publish` — it intercepts it, produces a friendly ghost-style warning, and offers a safe alternative or an automatic fix.

```
👻  [SpookCLI] Force-push can rewrite history. Use --force-with-lease instead.
   Suggested safe alternative: git push --force-with-lease
   Run `spookcli fix` to apply automatically? (y/N)
```

The warnings are AI-driven: the tone, format, and suggestion are generated from a steering spec (`/.kiro/steering/warning.md`), so they stay consistent and on-brand across every command.

---

## Features

- **Watched commands** — a YAML spec defines which command patterns trigger warnings and what the safe alternative is.
- **Auto-fix** — for supported commands, `spookcli fix` replaces the dangerous invocation automatically.
- **Pre-commit secret scan** — a hook scans staged files for high-entropy strings (tokens, keys, passwords) before every commit, and aborts if any are found.
- **Docker guard** — an MCP plug-in warns whenever a container is started with `--privileged`.
- **Themes** — classic (dark) and minimal (light) terminal themes, both configurable via YAML.
- **Shell shim** — a one-line addition to your shell profile activates SpookCLI in every new terminal automatically.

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
│   │   ├── pre-commit.yaml       # Secret scan on every commit
│   │   └── post-run.yaml         # Log last run
│   ├── mcp/
│   │   └── spook-plugins/
│   │       ├── docker-guard.ts   # MCP plug-in: --privileged warning
│   │       └── git-secret-checker.py  # MCP plug-in: staged secret scan
│   ├── specs/
│   │   ├── commands.yaml         # Watched commands and fix rules
│   │   ├── shim.yaml             # Shell shim init snippet
│   │   └── themes/
│   │       ├── classic.yaml      # Dark theme (#000 / #FF6600)
│   │       └── minimal.yaml      # Light theme (#FFF / #0077CC)
│   └── steering/
│       └── warning.md            # AI warning tone and format spec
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
npm install
npm install -g .   # makes `spookcli` available system-wide
```

### Add the shell shim

**Bash / Zsh:**
```bash
echo 'eval "$(spookcli init)"' >> ~/.bashrc && source ~/.bashrc
```

**PowerShell:**
```powershell
Add-Content -Path $PROFILE -Value "`nif (Get-Command spookcli -ErrorAction SilentlyContinue) { Invoke-Expression (spookcli init) }"
```

Once added, every new terminal session will automatically load SpookCLI.

### Validate specs (VS Code)

1. Open the project folder in VS Code.
2. Install the Kiro extension if you haven't already.
3. `Ctrl+Shift+P` → **Kiro: Validate All Specs** — the output panel will list any YAML errors.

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
spookcli log --last                    # show last intercepted command
spookcli mode --set strict             # block dangerous commands outright
spookcli mode --set warn               # back to warning-only (default)
spookcli commands --list               # show all watched patterns
spookcli theme --set classic           # switch terminal theme
spookcli help                          # full usage
```

---

## Watched commands

| Command pattern | Warning | Auto-fix |
|---|---|---|
| `--force` (git push) | Force-push rewrites history | `git push --force-with-lease` |
| `--privileged` (docker run) | Breaks host container isolation | — |
| `npm publish` | Risk of publishing a private package | — |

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

- [ ] Compile the `spookcli` binary (Rust or Go)
- [x] `spookcli fix` — apply the suggested safe command automatically
- [x] `spookcli log --last` — persistent run log
- [x] `spookcli mode --set strict` — block dangerous commands outright instead of warning
- [x] Extend watched commands via community-contributed YAML specs
- [ ] VS Code sidebar dashboard (Kiro project view integration)

---

## License

[MIT](LICENSE)
