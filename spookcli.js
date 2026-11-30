#!/usr/bin/env node
// spookcli.js — SpookCLI main CLI entry point
// Covers: watch/warn, fix, log --last, mode --set, commands --list, init

'use strict';

const fs   = require('fs');
const path = require('path');
const os   = require('os');
const yaml = require('js-yaml');
const { execSync } = require('child_process');

// ─── Paths ────────────────────────────────────────────────────────────────────
const SPOOKCLI_HOME  = path.join(os.homedir(), '.spookcli');
const LOG_FILE       = path.join(SPOOKCLI_HOME, 'log.json');
const CONFIG_FILE    = path.join(SPOOKCLI_HOME, 'config.json');
const COMMANDS_FILE  = path.join(__dirname, '.kiro', 'specs', 'commands.yaml');

// ─── Helpers ──────────────────────────────────────────────────────────────────
function ensureHome() {
  if (!fs.existsSync(SPOOKCLI_HOME)) fs.mkdirSync(SPOOKCLI_HOME, { recursive: true });
}

function loadConfig() {
  ensureHome();
  if (!fs.existsSync(CONFIG_FILE)) return { mode: 'warn' };
  try { return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')); }
  catch { return { mode: 'warn' }; }
}

function saveConfig(cfg) {
  ensureHome();
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2));
}

function loadCommands() {
  if (!fs.existsSync(COMMANDS_FILE)) {
    console.error('Could not find .kiro/specs/commands.yaml');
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

function ghost(msg)       { return `\n👻  [SpookCLI] ${msg}`; }
function alt(cmd)         { return `   Suggested safe alternative: ${cmd}`; }
function prompt()         { return `   Run \`spookcli fix\` to apply automatically? (y/N)\n`; }

// ─── Subcommands ──────────────────────────────────────────────────────────────

// spookcli init — emit the shell hook (eval'd by the shim)
function cmdInit() {
  // The shim just needs spookcli to be callable; nothing more to emit for now.
  process.stdout.write('# SpookCLI loaded\n');
}

// spookcli watch <full command string>
// Called by the shell pre-exec hook with the about-to-run command.
function cmdWatch(args) {
  const command = args.join(' ');
  const commands = loadCommands();
  const cfg = loadConfig();

  const match = commands.find(c => command.includes(c.pattern));

  const entry = {
    timestamp: new Date().toISOString(),
    command,
    matched: match ? match.pattern : null,
    mode: cfg.mode,
  };
  appendLog(entry);

  if (!match) process.exit(0);

  console.log(ghost(match.warning));
  if (match.fix) console.log(alt(match.fix));
  console.log(prompt());

  if (cfg.mode === 'strict') {
    console.log('🚫  Strict mode: command blocked. Use the safe alternative.\n');
    process.exit(1);  // non-zero blocks the command in the shell hook
  }

  // warn mode — save last match so `spookcli fix` knows what to apply
  const state = { command, fix: match.fix || null };
  ensureHome();
  fs.writeFileSync(path.join(SPOOKCLI_HOME, 'last.json'), JSON.stringify(state, null, 2));

  process.exit(0);
}

// spookcli fix — re-run the safe alternative for the last matched command
function cmdFix() {
  const lastFile = path.join(SPOOKCLI_HOME, 'last.json');
  if (!fs.existsSync(lastFile)) {
    console.log('👻  [SpookCLI] No recent command to fix.');
    process.exit(0);
  }
  const last = JSON.parse(fs.readFileSync(lastFile, 'utf8'));
  if (!last.fix) {
    console.log('👻  [SpookCLI] No automatic fix available for the last command.');
    process.exit(0);
  }
  console.log(`👻  [SpookCLI] Running safe alternative: ${last.fix}\n`);
  try {
    execSync(last.fix, { stdio: 'inherit' });
    fs.unlinkSync(lastFile);
  } catch (e) {
    process.exit(e.status || 1);
  }
}

// spookcli log --last
function cmdLog(args) {
  if (!fs.existsSync(LOG_FILE)) {
    console.log('👻  [SpookCLI] No log yet.');
    process.exit(0);
  }
  const log = JSON.parse(fs.readFileSync(LOG_FILE, 'utf8'));
  if (!log.length) {
    console.log('👻  [SpookCLI] Log is empty.');
    process.exit(0);
  }
  if (args.includes('--last')) {
    const last = log[log.length - 1];
    console.log(`\n👻  [SpookCLI] Last run`);
    console.log(`   Time:    ${last.timestamp}`);
    console.log(`   Command: ${last.command}`);
    console.log(`   Matched: ${last.matched || 'none'}`);
    console.log(`   Mode:    ${last.mode}\n`);
  } else {
    // Print all entries
    log.forEach((e, i) => {
      console.log(`[${i + 1}] ${e.timestamp}  ${e.command}  (matched: ${e.matched || 'none'})`);
    });
  }
}

// spookcli mode --set <warn|strict>
function cmdMode(args) {
  const setIdx = args.indexOf('--set');
  if (setIdx === -1 || !args[setIdx + 1]) {
    const cfg = loadConfig();
    console.log(`👻  [SpookCLI] Current mode: ${cfg.mode}`);
    process.exit(0);
  }
  const newMode = args[setIdx + 1];
  if (!['warn', 'strict'].includes(newMode)) {
    console.error('Mode must be "warn" or "strict".');
    process.exit(1);
  }
  const cfg = loadConfig();
  cfg.mode = newMode;
  saveConfig(cfg);
  console.log(`👻  [SpookCLI] Mode set to "${newMode}".`);
  if (newMode === 'strict') {
    console.log('   Dangerous commands will now be blocked outright.');
  }
}

// spookcli commands --list
function cmdCommands(args) {
  const commands = loadCommands();
  console.log('\n👻  [SpookCLI] Watched commands:\n');
  commands.forEach(c => {
    console.log(`  Pattern : ${c.pattern}`);
    console.log(`  Warning : ${c.warning}`);
    console.log(`  Fix     : ${c.fix || '(none)'}`);
    console.log('');
  });
}

// spookcli theme --set <classic|minimal>
function cmdTheme(args) {
  const setIdx = args.indexOf('--set');
  if (setIdx === -1 || !args[setIdx + 1]) {
    const cfg = loadConfig();
    console.log(`👻  [SpookCLI] Current theme: ${cfg.theme || 'classic'}`);
    process.exit(0);
  }
  const newTheme = args[setIdx + 1];
  const themeFile = path.join(__dirname, '.kiro', 'specs', 'themes', `${newTheme}.yaml`);
  if (!fs.existsSync(themeFile)) {
    console.error(`Theme "${newTheme}" not found. Available: classic, minimal`);
    process.exit(1);
  }
  const cfg = loadConfig();
  cfg.theme = newTheme;
  saveConfig(cfg);
  console.log(`👻  [SpookCLI] Theme set to "${newTheme}".`);
}

// ─── Help ─────────────────────────────────────────────────────────────────────
function printHelp() {
  console.log(`
👻  SpookCLI — Haunted Command-Line Assistant

Usage:
  spookcli init                    Emit shell hook (used by shell shim)
  spookcli watch <command...>      Check a command against watched patterns
  spookcli fix                     Re-run the safe alternative for the last warning
  spookcli log [--last]            Print run log (--last for most recent entry)
  spookcli mode [--set warn|strict] Get or set warning mode
  spookcli commands --list         List all watched command patterns
  spookcli theme [--set classic|minimal] Get or set terminal theme
  spookcli help                    Show this help
`);
}

// ─── Router ───────────────────────────────────────────────────────────────────
const [,, subcmd, ...rest] = process.argv;

switch (subcmd) {
  case 'init':          cmdInit();           break;
  case 'watch':         cmdWatch(rest);      break;
  case 'fix':           cmdFix();            break;
  case 'log':           cmdLog(rest);        break;
  case 'mode':          cmdMode(rest);       break;
  case 'commands':      cmdCommands(rest);   break;
  case 'theme':         cmdTheme(rest);      break;
  case 'help':
  case '--help':
  case undefined:       printHelp();         break;
  default:
    console.error(`Unknown subcommand: ${subcmd}. Run \`spookcli help\` for usage.`);
    process.exit(1);
}
