#!/usr/bin/env node
// spookcli.js — SpookCLI main CLI entry point
// Covers: watch/warn, fix, log --last, mode --set, commands --list, init, shell-setup

'use strict';

const fs    = require('fs');
const path  = require('path');
const os    = require('os');
const yaml  = require('js-yaml');
const chalk = require('chalk');
const { execSync } = require('child_process');

// ─── Paths ────────────────────────────────────────────────────────────────────
const SPOOKCLI_HOME = path.join(os.homedir(), '.spookcli');
const LOG_FILE      = path.join(SPOOKCLI_HOME, 'log.json');
const CONFIG_FILE   = path.join(SPOOKCLI_HOME, 'config.json');
const COMMANDS_FILE = path.join(__dirname, '.kiro', 'specs', 'commands.yaml');

// ─── Helpers ──────────────────────────────────────────────────────────────────
function ensureHome() {
  if (!fs.existsSync(SPOOKCLI_HOME)) fs.mkdirSync(SPOOKCLI_HOME, { recursive: true });
}

function loadConfig() {
  ensureHome();
  if (!fs.existsSync(CONFIG_FILE)) return { mode: 'warn', theme: 'classic' };
  try { return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')); }
  catch { return { mode: 'warn', theme: 'classic' }; }
}

function saveConfig(cfg) {
  ensureHome();
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2));
}

function loadCommands() {
  if (!fs.existsSync(COMMANDS_FILE)) {
    console.error(chalk.red('Could not find .kiro/specs/commands.yaml'));
    process.exit(1);
  }
  const doc = yaml.load(fs.readFileSync(COMMANDS_FILE, 'utf8'));
  return doc.commands || [];
}

function appendLog(entry) {
  ensureHome();
  const log = fs.existsSync(LOG_FILE)
    ? JSON.parse(fs.readFileSync(LOG_FILE, 'utf8'))
    : [];
  log.push(entry);
  fs.writeFileSync(LOG_FILE, JSON.stringify(log, null, 2));
}

// Accent color driven by saved theme
function accent(text) {
  const cfg = loadConfig();
  switch (cfg.theme) {
    case 'minimal':  return chalk.hex('#0077CC').bold(text);
    case 'pumpkin':  return chalk.hex('#CC0000').bold(text);
    case 'midnight': return chalk.hex('#00E5FF').bold(text);
    case 'toxic':    return chalk.hex('#FFE600').bold(text);
    default:         return chalk.hex('#FF6600').bold(text); // classic
  }
}

function header()          { return chalk.yellow.bold('\n👻  [SpookCLI] '); }
function warningLine(msg)  { return header() + chalk.yellow(msg); }
function altLine(cmd)      { return chalk.gray('   Suggested safe alternative: ') + accent(cmd); }
function fixPrompt()       { return chalk.gray('   Run ') + accent('`spookcli fix`') + chalk.gray(' to apply automatically? (y/N)\n'); }
function blockedLine()     { return chalk.red.bold('\n🚫  Strict mode: command blocked.') + chalk.red(' Use the safe alternative.\n'); }
function ghostLine(msg)    { return chalk.yellow.bold('👻  [SpookCLI] ') + chalk.white(msg); }

// ─── Subcommands ──────────────────────────────────────────────────────────────

// spookcli init — emit the shell hook snippet for eval
function cmdInit() {
  process.stdout.write('# SpookCLI loaded\n');
}

// spookcli shell-setup — print the correct hook snippet for the current shell
function cmdShellSetup() {
  const isWindows = process.platform === 'win32';

  const bashSnippet = `
# ── SpookCLI shell integration (bash/zsh) ────────────────────────────────────
# Add this to ~/.bashrc or ~/.zshrc, then restart your terminal.

spookcli_preexec() {
  node "${__dirname.replace(/\\/g, '/')}/spookcli.js" watch "$1"
  local exit=$?
  if [ $exit -ne 0 ]; then
    echo ""
    return 1  # abort the command in strict mode
  fi
}

# bash: hook via PROMPT_COMMAND + DEBUG trap
if [ -n "$BASH_VERSION" ]; then
  trap 'spookcli_preexec "$BASH_COMMAND"' DEBUG
fi

# zsh: hook via preexec
if [ -n "$ZSH_VERSION" ]; then
  autoload -Uz add-zsh-hook
  add-zsh-hook preexec spookcli_preexec
fi
# ─────────────────────────────────────────────────────────────────────────────
`;

  const psSnippet = `
# ── SpookCLI shell integration (PowerShell) ──────────────────────────────────
# Add this to your PowerShell profile ($PROFILE), then restart your terminal.
# Profile location: ${process.env.USERPROFILE}\\Documents\\WindowsPowerShell\\Microsoft.PowerShell_profile.ps1

function Invoke-SpookCLIPrompt {
  $lastCmd = (Get-History -Count 1).CommandLine
  if ($lastCmd) {
    $args = $lastCmd -split ' '
    & node "${__dirname}\\spookcli.js" watch @args
    if ($LASTEXITCODE -ne 0) {
      # strict mode — command was already run but we surface the block message
      Write-Host ""
    }
  }
}

# Hook into PSReadLine's pre-execution event
if (Get-Module -Name PSReadLine -ErrorAction SilentlyContinue) {
  Set-PSReadLineOption -ViModeIndicator None
  $existingPrompt = $function:prompt
  function prompt {
    Invoke-SpookCLIPrompt
    & $existingPrompt
  }
}
# ─────────────────────────────────────────────────────────────────────────────
`;

  console.log(chalk.yellow.bold('\n👻  [SpookCLI] Shell integration setup\n'));

  if (isWindows) {
    console.log(chalk.white.bold('── PowerShell ──────────────────────────────────────────────'));
    console.log(chalk.cyan(psSnippet));
    console.log(chalk.white.bold('── Bash / Zsh (WSL or Git Bash) ────────────────────────────'));
    console.log(chalk.cyan(bashSnippet));
  } else {
    console.log(chalk.white.bold('── Bash / Zsh ──────────────────────────────────────────────'));
    console.log(chalk.cyan(bashSnippet));
  }

  console.log(chalk.gray('  Tip: run ') + accent('spookcli shell-setup --apply') + chalk.gray(' to append automatically to your profile.\n'));
}

// spookcli shell-setup --apply — write the hook directly into the shell profile
function cmdShellSetupApply() {
  const isWindows = process.platform === 'win32';

  if (isWindows) {
    const profilePath = path.join(
      os.homedir(),
      'OneDrive', 'Documentos', 'WindowsPowerShell', 'Microsoft.PowerShell_profile.ps1'
    );
    const snippet = `
# ── SpookCLI shell integration ───────────────────────────────────────────────
function Invoke-SpookCLIPrompt {
  $lastCmd = (Get-History -Count 1).CommandLine
  if ($lastCmd) {
    $cmdArgs = $lastCmd -split ' '
    & node "${__dirname}\\spookcli.js" watch @cmdArgs
  }
}
$existingPrompt = $function:prompt
function prompt { Invoke-SpookCLIPrompt; & $existingPrompt }
# ─────────────────────────────────────────────────────────────────────────────
`;
    fs.mkdirSync(path.dirname(profilePath), { recursive: true });
    fs.appendFileSync(profilePath, snippet, 'utf8');
    console.log(ghostLine(`Hook appended to ${profilePath}`));
    console.log(chalk.gray('  Restart your terminal or run: ') + accent(`. $PROFILE`));
  } else {
    const rcFile = process.env.SHELL?.includes('zsh')
      ? path.join(os.homedir(), '.zshrc')
      : path.join(os.homedir(), '.bashrc');

    const snippet = `
# ── SpookCLI shell integration ───────────────────────────────────────────────
spookcli_preexec() { node "${__dirname}/spookcli.js" watch "$1"; }
[ -n "$BASH_VERSION" ] && trap 'spookcli_preexec "$BASH_COMMAND"' DEBUG
[ -n "$ZSH_VERSION"  ] && { autoload -Uz add-zsh-hook; add-zsh-hook preexec spookcli_preexec; }
# ─────────────────────────────────────────────────────────────────────────────
`;
    fs.appendFileSync(rcFile, snippet, 'utf8');
    console.log(ghostLine(`Hook appended to ${rcFile}`));
    console.log(chalk.gray('  Activate now: ') + accent(`source ${rcFile}`));
  }
}

// spookcli watch <full command string>
// Called by the shell pre-exec hook with the about-to-run command.
function cmdWatch(args) {
  const command = args.join(' ');
  const commands = loadCommands();
  const cfg = loadConfig();

  const match = commands.find(c => command.includes(c.pattern));

  appendLog({
    timestamp: new Date().toISOString(),
    command,
    matched: match ? match.pattern : null,
    mode: cfg.mode,
  });

  if (!match) process.exit(0);

  console.log(warningLine(match.warning));
  if (match.fix) console.log(altLine(match.fix));
  console.log(fixPrompt());

  if (cfg.mode === 'strict') {
    console.log(blockedLine());
    process.exit(1);
  }

  ensureHome();
  fs.writeFileSync(
    path.join(SPOOKCLI_HOME, 'last.json'),
    JSON.stringify({ command, fix: match.fix || null }, null, 2)
  );

  process.exit(0);
}

// spookcli fix — re-run the safe alternative for the last matched command
function cmdFix() {
  const lastFile = path.join(SPOOKCLI_HOME, 'last.json');
  if (!fs.existsSync(lastFile)) {
    console.log(ghostLine('No recent command to fix.'));
    process.exit(0);
  }
  const last = JSON.parse(fs.readFileSync(lastFile, 'utf8'));
  if (!last.fix) {
    console.log(ghostLine('No automatic fix available for the last command.'));
    process.exit(0);
  }
  console.log(ghostLine(`Running safe alternative: `) + accent(last.fix) + '\n');
  try {
    execSync(last.fix, { stdio: 'inherit' });
    fs.unlinkSync(lastFile);
  } catch (e) {
    process.exit(e.status || 1);
  }
}

// spookcli log [--last]
function cmdLog(args) {
  if (!fs.existsSync(LOG_FILE)) {
    console.log(ghostLine('No log yet.'));
    process.exit(0);
  }
  const log = JSON.parse(fs.readFileSync(LOG_FILE, 'utf8'));
  if (!log.length) {
    console.log(ghostLine('Log is empty.'));
    process.exit(0);
  }
  if (args.includes('--last')) {
    const last = log[log.length - 1];
    console.log(chalk.yellow.bold('\n👻  [SpookCLI] Last run'));
    console.log(chalk.gray('   Time:    ') + chalk.white(last.timestamp));
    console.log(chalk.gray('   Command: ') + chalk.white(last.command));
    console.log(chalk.gray('   Matched: ') + (last.matched ? chalk.red(last.matched) : chalk.green('none')));
    console.log(chalk.gray('   Mode:    ') + accent(last.mode) + '\n');
  } else {
    console.log(chalk.yellow.bold('\n👻  [SpookCLI] Run log\n'));
    log.forEach((e, i) => {
      const matched = e.matched ? chalk.red(e.matched) : chalk.green('clean');
      console.log(
        chalk.gray(`[${String(i + 1).padStart(3)}] `) +
        chalk.gray(e.timestamp) + '  ' +
        chalk.white(e.command) +
        chalk.gray('  → ') + matched
      );
    });
    console.log('');
  }
}

// spookcli mode [--set warn|strict]
function cmdMode(args) {
  const setIdx = args.indexOf('--set');
  if (setIdx === -1 || !args[setIdx + 1]) {
    const cfg = loadConfig();
    console.log(ghostLine(`Current mode: `) + accent(cfg.mode));
    process.exit(0);
  }
  const newMode = args[setIdx + 1];
  if (!['warn', 'strict'].includes(newMode)) {
    console.error(chalk.red('Mode must be "warn" or "strict".'));
    process.exit(1);
  }
  const cfg = loadConfig();
  cfg.mode = newMode;
  saveConfig(cfg);
  console.log(ghostLine(`Mode set to `) + accent(newMode));
  if (newMode === 'strict') {
    console.log(chalk.gray('   Dangerous commands will now be blocked outright.'));
  }
}

// spookcli commands --list
function cmdCommands() {
  const commands = loadCommands();

  // Group by category (derived from YAML comments — use name prefix as fallback)
  const categories = {};
  commands.forEach(c => {
    const cat = c.category || 'General';
    if (!categories[cat]) categories[cat] = [];
    categories[cat].push(c);
  });

  console.log(chalk.yellow.bold('\n👻  [SpookCLI] Watched commands\n'));
  commands.forEach(c => {
    console.log(
      chalk.gray('  ') + chalk.red('⚠') + '  ' +
      accent(c.pattern) +
      chalk.gray('  →  ') +
      chalk.white(c.warning)
    );
    if (c.fix) console.log(chalk.gray(`       fix: `) + chalk.cyan(c.fix));
  });
  console.log('');
}

// spookcli theme [--set classic|minimal]
function cmdTheme(args) {
  const setIdx = args.indexOf('--set');
  if (setIdx === -1 || !args[setIdx + 1]) {
    const cfg = loadConfig();
    console.log(ghostLine(`Current theme: `) + accent(cfg.theme || 'classic'));
    process.exit(0);
  }
  const newTheme = args[setIdx + 1];
  const valid = ['classic', 'minimal', 'pumpkin', 'midnight', 'toxic'];
  if (!valid.includes(newTheme)) {
    console.error(chalk.red(`Theme must be one of: ${valid.join(', ')}.`));
    process.exit(1);
  }
  const cfg = loadConfig();
  cfg.theme = newTheme;
  saveConfig(cfg);
  console.log(ghostLine(`Theme set to `) + accent(newTheme));
}

// ─── Help ─────────────────────────────────────────────────────────────────────
function printHelp() {
  console.log(chalk.yellow.bold(`
👻  SpookCLI — Haunted Command-Line Assistant
`) + chalk.white(`
Usage:
`) + [
    ['init',                              'Emit shell hook (used by shell shim)'],
    ['shell-setup',                       'Print shell integration snippet for your terminal'],
    ['shell-setup --apply',               'Append the hook directly to your shell profile'],
    ['watch <command...>',                'Check a command against watched patterns'],
    ['fix',                               'Re-run the safe alternative for the last warning'],
    ['log [--last]',                      'Print run log (--last for most recent entry)'],
    ['mode [--set warn|strict]',          'Get or set warning mode'],
    ['commands --list',                   'List all watched command patterns'],
    ['theme [--set classic|minimal]',     'Get or set terminal theme'],
    ['help',                              'Show this help'],
  ].map(([cmd, desc]) =>
    chalk.cyan(`  spookcli ${cmd.padEnd(34)}`) + chalk.gray(desc)
  ).join('\n') + '\n');
}

// ─── Router ───────────────────────────────────────────────────────────────────
const [,, subcmd, ...rest] = process.argv;

switch (subcmd) {
  case 'init':          cmdInit();                                          break;
  case 'shell-setup':   rest.includes('--apply')
                          ? cmdShellSetupApply()
                          : cmdShellSetup();                                break;
  case 'watch':         cmdWatch(rest);                                     break;
  case 'fix':           cmdFix();                                           break;
  case 'log':           cmdLog(rest);                                       break;
  case 'mode':          cmdMode(rest);                                      break;
  case 'commands':      cmdCommands(rest);                                  break;
  case 'theme':         cmdTheme(rest);                                     break;
  case 'help':
  case '--help':
  case undefined:       printHelp();                                        break;
  default:
    console.error(chalk.red(`Unknown subcommand: ${subcmd}.`) + chalk.gray(' Run `spookcli help` for usage.'));
    process.exit(1);
}
