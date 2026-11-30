import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as yaml from 'js-yaml';

// ─── Paths ─────────────────────────────────────────────────────────────────────
const SPOOKCLI_HOME  = path.join(os.homedir(), '.spookcli');
const LOG_FILE       = path.join(SPOOKCLI_HOME, 'log.json');
const CONFIG_FILE    = path.join(SPOOKCLI_HOME, 'config.json');

function getCommandsFile(workspaceRoot: string): string {
  return path.join(workspaceRoot, '.kiro', 'specs', 'commands.yaml');
}

// ─── Types ─────────────────────────────────────────────────────────────────────
interface SpookCommand {
  name: string;
  pattern: string;
  warning: string;
  fix?: string;
}

interface LogEntry {
  timestamp: string;
  command: string;
  matched: string | null;
  mode: string;
}

interface SpookConfig {
  mode: string;
  theme: string;
}

// ─── Helpers ───────────────────────────────────────────────────────────────────
function loadConfig(): SpookConfig {
  if (!fs.existsSync(CONFIG_FILE)) return { mode: 'warn', theme: 'classic' };
  try { return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')); }
  catch { return { mode: 'warn', theme: 'classic' }; }
}

function saveConfig(cfg: SpookConfig) {
  if (!fs.existsSync(SPOOKCLI_HOME)) fs.mkdirSync(SPOOKCLI_HOME, { recursive: true });
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2));
}

function loadLog(): LogEntry[] {
  if (!fs.existsSync(LOG_FILE)) return [];
  try { return JSON.parse(fs.readFileSync(LOG_FILE, 'utf8')); }
  catch { return []; }
}

function loadCommands(workspaceRoot: string): SpookCommand[] {
  const file = getCommandsFile(workspaceRoot);
  if (!fs.existsSync(file)) return [];
  try {
    const doc = yaml.load(fs.readFileSync(file, 'utf8')) as { commands: SpookCommand[] };
    return doc.commands || [];
  } catch { return []; }
}

// ─── Tree item ─────────────────────────────────────────────────────────────────
class SpookItem extends vscode.TreeItem {
  constructor(
    label: string,
    collapsible: vscode.TreeItemCollapsibleState,
    opts?: {
      description?: string;
      tooltip?: string;
      icon?: vscode.ThemeIcon | { light: vscode.Uri; dark: vscode.Uri };
      command?: vscode.Command;
      contextValue?: string;
    }
  ) {
    super(label, collapsible);
    if (opts?.description)   this.description   = opts.description;
    if (opts?.tooltip)       this.tooltip       = opts.tooltip;
    if (opts?.icon)          this.iconPath      = opts.icon;
    if (opts?.command)       this.command       = opts.command;
    if (opts?.contextValue)  this.contextValue  = opts.contextValue;
  }
}

// ─── Watched Commands tree ─────────────────────────────────────────────────────
const CATEGORIES: Record<string, string> = {
  'git':       '$(git-branch)  Git',
  'docker':    '$(server)  Docker',
  'npm':       '$(package)  npm / Node',
  'shell':     '$(terminal)  Shell / Filesystem',
  'database':  '$(database)  Databases',
  'cloud':     '$(cloud)  Cloud / Infrastructure',
  'secret':    '$(key)  Secrets & Credentials',
  'general':   '$(shield)  General',
};

function categorise(cmd: SpookCommand): string {
  const p = cmd.pattern.toLowerCase();
  const n = (cmd.name || '').toLowerCase();
  if (p.startsWith('git') || n.includes('git'))                                     return 'git';
  if (p.startsWith('docker') || n.includes('docker'))                               return 'docker';
  if (p.startsWith('npm') || p.startsWith('npx') || n.includes('npm'))             return 'npm';
  if (['rm ', 'chmod', 'chown', 'curl ', 'wget ', '> /'].some(x => p.startsWith(x))) return 'shell';
  if (['drop ', 'truncate', 'delete from', 'mongorestore'].some(x => p.toLowerCase().startsWith(x))) return 'database';
  if (['terraform', 'aws ', 'kubectl', 'az ', 'gcloud'].some(x => p.startsWith(x))) return 'cloud';
  if (['printenv', 'cat .env', 'git add .env', 'export '].some(x => p.startsWith(x))) return 'secret';
  return 'general';
}

export class WatchedCommandsProvider implements vscode.TreeDataProvider<SpookItem> {
  private _onDidChangeTreeData = new vscode.EventEmitter<SpookItem | undefined | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  constructor(private workspaceRoot: string) {}

  refresh() { this._onDidChangeTreeData.fire(); }

  getTreeItem(element: SpookItem): vscode.TreeItem { return element; }

  getChildren(element?: SpookItem): SpookItem[] {
    const commands = loadCommands(this.workspaceRoot);
    if (!commands.length) {
      return [new SpookItem('No commands.yaml found', vscode.TreeItemCollapsibleState.None, {
        icon: new vscode.ThemeIcon('warning'),
      })];
    }

    // Top level: category groups
    if (!element) {
      const seen = new Set<string>();
      commands.forEach(c => seen.add(categorise(c)));
      return Array.from(seen).map(cat => {
        const label = CATEGORIES[cat] || cat;
        const count = commands.filter(c => categorise(c) === cat).length;
        return new SpookItem(label, vscode.TreeItemCollapsibleState.Expanded, {
          description: `${count} pattern${count !== 1 ? 's' : ''}`,
          icon: new vscode.ThemeIcon('folder'),
          contextValue: 'category',
        });
      });
    }

    // Children: individual commands under their category
    const catKey = Object.entries(CATEGORIES).find(([, v]) => v === element.label)?.[0]
      ?? element.label?.toString().toLowerCase();
    return commands
      .filter(c => categorise(c) === catKey)
      .map(c => {
        const item = new SpookItem(c.pattern, vscode.TreeItemCollapsibleState.None, {
          description: c.fix ? `→ ${c.fix}` : undefined,
          tooltip: `⚠️ ${c.warning}${c.fix ? `\n\n✅ Fix: ${c.fix}` : ''}`,
          icon: new vscode.ThemeIcon('warning', new vscode.ThemeColor('list.warningForeground')),
          contextValue: 'command',
        });
        return item;
      });
  }
}

// ─── Run Log tree ───────────────────────────────────────────────────────────────
export class RunLogProvider implements vscode.TreeDataProvider<SpookItem> {
  private _onDidChangeTreeData = new vscode.EventEmitter<SpookItem | undefined | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  refresh() { this._onDidChangeTreeData.fire(); }

  getTreeItem(element: SpookItem): vscode.TreeItem { return element; }

  getChildren(): SpookItem[] {
    const log = loadLog();
    if (!log.length) {
      return [new SpookItem('No runs recorded yet', vscode.TreeItemCollapsibleState.None, {
        icon: new vscode.ThemeIcon('info'),
      })];
    }

    // Show last 20 entries, newest first
    return [...log].reverse().slice(0, 20).map(entry => {
      const time  = new Date(entry.timestamp).toLocaleTimeString();
      const date  = new Date(entry.timestamp).toLocaleDateString();
      const fired = !!entry.matched;
      return new SpookItem(
        entry.command,
        vscode.TreeItemCollapsibleState.None,
        {
          description: `${date} ${time}`,
          tooltip: [
            `Command:  ${entry.command}`,
            `Time:     ${entry.timestamp}`,
            `Matched:  ${entry.matched ?? 'none'}`,
            `Mode:     ${entry.mode}`,
          ].join('\n'),
          icon: fired
            ? new vscode.ThemeIcon('warning', new vscode.ThemeColor('list.warningForeground'))
            : new vscode.ThemeIcon('pass',    new vscode.ThemeColor('terminal.ansiGreen')),
          contextValue: fired ? 'logEntryWarned' : 'logEntryClean',
        }
      );
    });
  }
}

// ─── Status tree ────────────────────────────────────────────────────────────────
export class StatusProvider implements vscode.TreeDataProvider<SpookItem> {
  private _onDidChangeTreeData = new vscode.EventEmitter<SpookItem | undefined | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  constructor(private workspaceRoot: string) {}

  refresh() { this._onDidChangeTreeData.fire(); }

  getTreeItem(element: SpookItem): vscode.TreeItem { return element; }

  getChildren(): SpookItem[] {
    const cfg      = loadConfig();
    const log      = loadLog();
    const commands = loadCommands(this.workspaceRoot);

    const warned = log.filter(e => e.matched).length;
    const total  = log.length;
    const topPattern = (() => {
      const counts: Record<string, number> = {};
      log.filter(e => e.matched).forEach(e => {
        counts[e.matched!] = (counts[e.matched!] || 0) + 1;
      });
      const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
      return top ? `${top[0]} (${top[1]}×)` : 'none';
    })();

    return [
      new SpookItem('Mode', vscode.TreeItemCollapsibleState.None, {
        description: cfg.mode,
        icon: new vscode.ThemeIcon(cfg.mode === 'strict' ? 'lock' : 'unlock'),
        tooltip: cfg.mode === 'strict'
          ? 'Strict: dangerous commands are blocked outright'
          : 'Warn: dangerous commands show a warning but still run',
        command: {
          command: cfg.mode === 'strict' ? 'spookcli.setModeWarn' : 'spookcli.setModeStrict',
          title: cfg.mode === 'strict' ? 'Switch to warn mode' : 'Switch to strict mode',
        },
      }),
      new SpookItem('Theme', vscode.TreeItemCollapsibleState.None, {
        description: cfg.theme || 'classic',
        icon: new vscode.ThemeIcon('symbol-color'),
      }),
      new SpookItem('Watched patterns', vscode.TreeItemCollapsibleState.None, {
        description: String(commands.length),
        icon: new vscode.ThemeIcon('list-unordered'),
      }),
      new SpookItem('Total runs logged', vscode.TreeItemCollapsibleState.None, {
        description: String(total),
        icon: new vscode.ThemeIcon('history'),
      }),
      new SpookItem('Warnings fired', vscode.TreeItemCollapsibleState.None, {
        description: `${warned} of ${total}`,
        icon: new vscode.ThemeIcon('warning', new vscode.ThemeColor('list.warningForeground')),
      }),
      new SpookItem('Most triggered pattern', vscode.TreeItemCollapsibleState.None, {
        description: topPattern,
        icon: new vscode.ThemeIcon('flame'),
      }),
      new SpookItem('Edit commands.yaml', vscode.TreeItemCollapsibleState.None, {
        icon: new vscode.ThemeIcon('edit'),
        command: { command: 'spookcli.openCommandsYaml', title: 'Edit Watched Commands' },
      }),
    ];
  }
}

// ─── Activate ───────────────────────────────────────────────────────────────────
export function activate(context: vscode.ExtensionContext) {
  const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '';

  const watchedProvider = new WatchedCommandsProvider(root);
  const logProvider     = new RunLogProvider();
  const statusProvider  = new StatusProvider(root);

  vscode.window.registerTreeDataProvider('spookcli.watchedCommands', watchedProvider);
  vscode.window.registerTreeDataProvider('spookcli.runLog',          logProvider);
  vscode.window.registerTreeDataProvider('spookcli.status',          statusProvider);

  // Auto-refresh log every 5 seconds while the sidebar is open
  const logRefreshTimer = setInterval(() => {
    logProvider.refresh();
    statusProvider.refresh();
  }, 5000);
  context.subscriptions.push({ dispose: () => clearInterval(logRefreshTimer) });

  // Watch commands.yaml for changes and refresh immediately
  const commandsFile = getCommandsFile(root);
  if (fs.existsSync(commandsFile)) {
    const watcher = fs.watch(commandsFile, () => {
      watchedProvider.refresh();
      statusProvider.refresh();
    });
    context.subscriptions.push({ dispose: () => watcher.close() });
  }

  // ── Commands ──────────────────────────────────────────────────────────────
  context.subscriptions.push(
    vscode.commands.registerCommand('spookcli.refreshLog', () => {
      logProvider.refresh();
      statusProvider.refresh();
    }),

    vscode.commands.registerCommand('spookcli.setModeWarn', () => {
      const cfg = loadConfig();
      cfg.mode = 'warn';
      saveConfig(cfg);
      statusProvider.refresh();
      vscode.window.showInformationMessage('👻 SpookCLI: Mode set to warn.');
    }),

    vscode.commands.registerCommand('spookcli.setModeStrict', () => {
      const cfg = loadConfig();
      cfg.mode = 'strict';
      saveConfig(cfg);
      statusProvider.refresh();
      vscode.window.showWarningMessage('🚫 SpookCLI: Mode set to strict — dangerous commands will be blocked.');
    }),

    vscode.commands.registerCommand('spookcli.runFix', async () => {
      const lastFile = path.join(SPOOKCLI_HOME, 'last.json');
      if (!fs.existsSync(lastFile)) {
        vscode.window.showInformationMessage('👻 SpookCLI: No recent command to fix.');
        return;
      }
      const last = JSON.parse(fs.readFileSync(lastFile, 'utf8'));
      if (!last.fix) {
        vscode.window.showInformationMessage('👻 SpookCLI: No automatic fix available for the last command.');
        return;
      }
      const terminal = vscode.window.createTerminal('SpookCLI Fix');
      terminal.show();
      terminal.sendText(last.fix);
      fs.unlinkSync(lastFile);
      logProvider.refresh();
    }),

    vscode.commands.registerCommand('spookcli.openCommandsYaml', () => {
      const file = vscode.Uri.file(getCommandsFile(root));
      vscode.window.showTextDocument(file);
    }),
  );

  vscode.window.showInformationMessage('👻 SpookCLI sidebar loaded. Happy haunting!');
}

export function deactivate() {}
