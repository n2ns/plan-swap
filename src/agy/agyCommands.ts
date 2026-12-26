// The agy (Antigravity CLI) tab: its panel source, panel messages, Command Palette commands and usage limits.
//
// Saved accounts keep the tab visible even without the agy CLI (findAgy, checked on activation and whenever the window regains
// focus). Rows are PlanSwap's saved copies of agy sign-ins (agyAccounts); the current row is the one agy is signed in to
// now. The live sign-in is read asynchronously (a Keychain or Credential Manager read starts a process) and cached:
// on activation, on focus, after every action, when the session file that selects agy's unified sign-in appears or goes
// and, on Linux / WSL, when agy's token files change. Switching is the user's own action: no confirmation, no check of running agy sessions and no automatic switching; the message after
// a switch says that only agy sessions started afterwards use the new account.
//
// Usage limits come from the official CLI for the signed-in account only (agyUsage), and are kept for an account only
// when agy was signed in to that same account before and after the query; other rows show their own last observation.
import * as path from 'node:path';
import * as vscode from 'vscode';
import type { AccountsPanel, PanelSource } from '../accountsPanel';
import type { StateMemento } from '../fileState';
import { t } from '../i18n';
import type { LabelStore } from '../labels';
import { errText, isWindows, tildify } from '../platform';
import type { AccountView, FromWebview, ToolId } from '../protocol';
import { accountTerminalShell, hasControlChars, shQuote } from '../terminalShell';
import { AgyAccounts, type AgyAccount, type LiveState } from './agyAccounts';
import { AgyError, agySessionFile, agyTokenFile, liveStore, type AgyErrorCode, type LiveStore } from './agyLogin';
import { claimAgySession, readAgyPlan } from './agyPlan';
import { openAgyRules, openAgySettings, updateAgy } from './agyTools';
import { findAgy, readAgyUsage, type AgyUsage, type AgyUsageResult } from './agyUsage';

const MODE = 'agy';
const ORDER_KEY = 'agy.order';
const USAGE_KEY = 'agy.usage';
type Observation = AgyUsage & { plan?: string };

function savedPlan(a: AgyAccount): string | undefined {
  const tier = a.login.doc.tier_display_name;
  return typeof tier === 'string' && tier.trim() ? tier.trim() : undefined;
}
// The signed-in account's limits are queried again on focus once its last observation is this old
const USAGE_STALE_MS = 15 * 60_000;
// Footer tools that do not depend on the tab; the page's own tools are in agyTools
const GENERIC_TOOLS: readonly ToolId[] = ['openHelp', 'openStar', 'reloadWindow', 'restartExtHost', 'cliVersions'];

export interface AgyDeps {
  panel: AccountsPanel;
  state: StateMemento;
  labels: LabelStore;
  // Runs a footer tool that does not depend on the tab
  runGenericTool: (tool: ToolId) => Promise<void>;
  // Tests inject these
  store?: LiveStore;
  accounts?: AgyAccounts;
  findCli?: () => string | undefined;
  readPlan?: typeof readAgyPlan;
  readUsage?: (cli: string | undefined) => Promise<AgyUsageResult>;
  // How long a switch waits for a stopped usage query process to exit before it is refused (default 5 s)
  exitWaitMs?: number;
  // Receives this module's refresh callback so planswap.refresh also re-checks the CLI and live sign-in
  provideRefresh?: (refresh: () => Promise<void>) => void;
}

/** The localized text of an agy error code. */
export function agyErrorText(code: AgyErrorCode): string {
  return t(`agy.error.${code}`);
}

const errorMessage = (err: unknown): string => (err instanceof AgyError ? agyErrorText(err.code) : errText(err));

/** The local part of an email: the default label, so a hidden email (planswap.sidebar.showEmail) is not shown in full. */
function defaultLabel(email: string): string {
  return email.split('@')[0] || email;
}

/** Wires the agy tab; returns its disposables (commands, watcher, focus listener). */
export function registerAgy(deps: AgyDeps): vscode.Disposable[] {
  const { panel, state, labels } = deps;
  const store = deps.store ?? liveStore();
  const accounts = deps.accounts ?? new AgyAccounts(store);
  const findCli = deps.findCli ?? (() => findAgy());
  const readUsage = deps.readUsage ?? ((cli) => readAgyUsage(cli));
  const readPlan = deps.readPlan ?? readAgyPlan;
  const lifetime = new AbortController();
  let cli: string | undefined;
  // A prior keyring probe may finish after a later refresh. An old CLI query must not save
  // a new sign-in once the CLI has disappeared, even when a store read was already queued.
  let refreshId = 0;
  let keyringId = 0;
  let cliRevision = 0;
  // Capture before a picker or queue wait. Recheck the executable at each mutation boundary,
  // including when no focus event has reported an uninstall yet.
  const cliGuard = () => {
    const revision = cliRevision;
    return () => {
      if (lifetime.signal.aborted || revision !== cliRevision || findCli() !== cli) throw new Error(t('agy.cliChanged'));
    };
  };
  const syncAccount = () => {
    const revision = cliRevision;
    return accounts.sync(() => !!cli && revision === cliRevision && !lifetime.signal.aborted);
  };
  let live: LiveState | undefined;
  let blocked: AgyErrorCode | undefined;
  let readError: string | undefined;
  let usageRun: Promise<void> | undefined;
  // A stopped usage query whose process was not confirmed gone; cleared once it is
  let queryExit: Promise<void> | undefined;
  // Active and queued switch operations; while > 0 no new usage query starts so readUsage never overlaps switchTo
  let switching = 0;
  let switchChain: Promise<void> = Promise.resolve();
  // Terminals opened by this tab, so closing one after signing in refreshes the live sign-in on macOS / Windows too
  const terminals = new Set<vscode.Terminal>();

  const labelOf = (a: AgyAccount): string => labels.get(a.name) ?? defaultLabel(a.email);
  const usageCache = (): Record<string, Observation> => state.get<Record<string, Observation>>(USAGE_KEY) ?? {};

  // Saved accounts in the stored order (new ones last, by folder name)
  const ordered = (): AgyAccount[] => {
    const order = state.get<string[]>(ORDER_KEY) ?? [];
    const rank = (name: string): number => {
      const i = order.indexOf(name);
      return i < 0 ? order.length : i;
    };
    return accounts.list().sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
  };

  // The account agy is signed in to; none while agy reads a store PlanSwap does not (the Linux keyring), since the file
  // PlanSwap reads may then hold another account
  const currentName = (): string | undefined => (blocked || readError ? undefined : live?.current);

  const rows = (): AccountView[] => {
    const cache = usageCache();
    const current = currentName();
    return ordered().map((a) => {
      const isCurrent = current === a.name;
      const observation = cache[a.name];
      return {
        kind: 'named',
        name: a.name,
        label: labelOf(a),
        dir: a.dir,
        dirLabel: tildify(a.dir),
        email: a.email,
        plan: (savedPlan(a) ?? observation?.plan)?.replace(/^Google AI\s+/i, ''),
        loggedIn: true,
        usageEligible: !!cli && isCurrent,
        removeBlocked: !live || live.unrecognized || !!blocked || !!readError || undefined,
        isCurrent,
        usage: observation && { windows: observation.windows, checkedAt: observation.checkedAt },
      };
    });
  };

  const source: PanelSource = {
    accounts: rows,
    enabled: () => !!cli,
    pendingDir: () => undefined,
    // agy's token file is watched by this module itself (syncLive), so a change also saves the new sign-in
    watchTargets: () => [],
    notice: () => {
      if (readError) return t('agy.notice.readFailed', { error: readError });
      if (blocked) return agyErrorText(blocked);
      if (live?.unrecognized) return t('agy.notice.unrecognized');
      return undefined;
    },
  };

  // A distinct source makes the panel refresh when the CLI changes but saved accounts keep the tab visible.
  const savedSource = { ...source };
  const syncCli = (): void => {
    const previous = cli;
    cli = findCli();
    void vscode.commands.executeCommand('setContext', 'planswap.agyAvailable', cli !== undefined);
    if (previous !== cli) {
      cliRevision++;
      refreshId++;
      keyringId++;
      live = undefined;
    }
    panel.setAgySource(cli ? source : accounts.list().length ? savedSource : undefined);
  };

  // A query may read the login again without probing the keyring. Only a newer
  // keyring check can supersede an earlier one.
  const checkKeyring = async () => {
    const id = ++keyringId;
    let result: AgyErrorCode | undefined;
    try { result = await store.blocked(); } catch { result = 'keyringUnknown'; }
    if (id === keyringId) blocked = result;
    return id === keyringId ? result : 'keyringUnknown' as const;
  };

  // Include plan changes even when the signed-in account stays the same.
  const syncSnapshot = (): string => JSON.stringify([live, blocked, readError, accounts.list().map((a) => [a.name, a.login.doc.tier_display_name ?? null])]);
  // Every account read can invalidate the cached identity. Queries check the keyring
  // separately before starting. Only the newest read may publish its result.
  const syncLive = async (reason: 'refresh' | 'query' = 'refresh'): Promise<LiveState | undefined> => {
    const id = ++refreshId;
    if (!cli && !accounts.list().length) return;
    const before = reason === 'refresh' ? syncSnapshot() : undefined;
    try {
      const [result] = await Promise.all([syncAccount(), reason === 'refresh' ? checkKeyring() : undefined]);
      if (id === refreshId) {
        live = result;
        readError = undefined;
      }
      return result;
    } catch (err) {
      if (id === refreshId) {
        live = undefined;
        readError = errorMessage(err);
      }
      if (reason === 'query') throw err;
    } finally {
      if (before !== undefined && syncSnapshot() !== before) panel.refresh();
    }
  };

  // Usage of the signed-in account, kept only when agy was signed in to it before and after the query. An automatic
  // request joins a running query (and yields to an in-flight switch); a manual one, and the one after a switch
  // (fresh), wait for any running query or switch and run their own
  const refreshUsage = async (manual: boolean, fresh = false): Promise<void> => {
    if (!manual && !fresh) {
      if (switching > 0) return;
      if (usageRun) return usageRun;
    }
    while (usageRun || switching > 0) {
      if (usageRun) await usageRun;
      else await switchChain;
      if (!manual && !fresh && switching > 0) return;
    }
    // Cleared only while it is still this run: a run that returns before its first await settles before it is stored
    const run = runUsage(manual);
    usageRun = run;
    void run.finally(() => { if (usageRun === run) usageRun = undefined; });
    return run;
  };

  const waitForQueryExit = (exited: Promise<void>): void => {
    queryExit = exited;
    void exited.then(() => { if (queryExit === exited) queryExit = undefined; });
  };

  const queryPlan = async (binary: string, name: string): Promise<string | undefined> => {
    const release = await claimAgySession(state, 0);
    if (!release) return;
    let pending: Promise<void> | undefined;
    try {
      if (await checkKeyring() || cli !== binary) return;
      const before = await syncLive('query');
      if (before?.current !== name || cli !== binary || lifetime.signal.aborted) return;
      const probe = await readPlan(binary, name, lifetime.signal);
      if (probe.exited) {
        pending = probe.exited;
        waitForQueryExit(pending.then(release).catch(() => undefined));
        return;
      }
      if (!probe.plan || lifetime.signal.aborted || await checkKeyring() || cli !== binary) return;
      const after = await syncLive('query');
      if (cli !== binary) return;
      if (after?.current === name) return probe.plan;
    } finally {
      if (!pending) await release();
    }
  };

  const runUsage = async (manual: boolean): Promise<void> => {
    const binary = cli;
    if (!binary) return;
    try {
      // A stopped query that has not exited yet: no second agy beside it
      if (queryExit) {
        if (manual) void vscode.window.showWarningMessage(t('agy.usage.stuck'));
        return;
      }
      const keyring = await checkKeyring();
      if (cli !== binary) return;
      if (keyring) {
        if (manual) void vscode.window.showWarningMessage(agyErrorText(keyring));
        return;
      }
      const before = await syncLive('query');
      if (cli !== binary) return;
      if (!before?.current) {
        if (manual) void vscode.window.showWarningMessage(t('agy.usage.noAccount'));
        return;
      }
      const result = await readUsage(binary);
      if (!result.ok && result.reason === 'stuck') {
        waitForQueryExit(result.exited);
        if (manual) void vscode.window.showWarningMessage(t('agy.usage.stuck'));
        return;
      }
      if (cli !== binary) return;
      const after = await syncLive('query');
      if (cli !== binary) return;
      if (!result.ok) {
        if (manual) {
          void vscode.window.showWarningMessage(result.reason === 'failed'
            ? t('agy.usage.failed', { error: result.detail ?? '' }) : t(`agy.usage.${result.reason}`));
        }
        return;
      }
      if (after?.current !== before.current) {
        if (manual) void vscode.window.showWarningMessage(t('agy.usage.changed'));
        return;
      }
      const name = before.current;
      const account = accounts.find(name);
      if (!account) return;
      const tier = savedPlan(account);
      await state.updateWith<Record<string, Observation>>(USAGE_KEY, (cache) => {
        const plan = tier ?? cache?.[name]?.plan;
        return { ...cache, [name]: plan ? { ...result.usage, plan } : result.usage };
      });
      if (tier || cli !== binary || switching || lifetime.signal.aborted) return;
      panel.refresh();
      // The optional interactive lookup stays inside usageRun, so a switch cannot overlap it.
      const plan = await queryPlan(binary, name).catch(() => undefined);
      if (!plan) return;
      await state.updateWith<Record<string, Observation>>(USAGE_KEY, (cache) => {
        const current = cache?.[name];
        if (!current || (current.checkedAt !== result.usage.checkedAt && current.plan)) return cache ?? {};
        return { ...cache, [name]: { ...current, plan } };
      });
    } catch (err) {
      if (manual) void vscode.window.showWarningMessage(t('agy.usage.failed', { error: errorMessage(err) }));
    } finally {
      panel.refresh();
    }
  };

  const refreshIfStale = (activation = false): void => {
    const current = currentName();
    if (!cli || !current) return;
    const last = usageCache()[current];
    // Also fill cards upgraded from a version that cached only usage.
    if (!last || Date.now() - last.checkedAt > USAGE_STALE_MS || (activation && !last.plan)) void refreshUsage(false);
  };

  const runSwitch = async (a: AgyAccount, checkCli: () => void): Promise<boolean> => {
    let switched = false;
    try {
      // A running usage query's agy must not renew and write back the previous sign-in after the switch: wait for it,
      // and refuse while a stopped query's process is not confirmed gone. switching > 0 keeps new queries from starting
      while (usageRun) await usageRun;
      if (queryExit) {
        const pending = queryExit;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const gone = await Promise.race([pending.then(() => true), new Promise<boolean>((r) => { timer = setTimeout(() => r(false), deps.exitWaitMs ?? 5_000); })]);
        clearTimeout(timer);
        if (!gone) throw new AgyError('queryRunning');
      }
      const release = await claimAgySession(state, deps.exitWaitMs ?? 5_000);
      if (!release) throw new AgyError('queryRunning');
      const result = await accounts.switchTo(a.name, checkCli).finally(release);
      if (result === 'switched') {
        switched = true;
        void vscode.window.showInformationMessage(t('agy.switched', { label: labelOf(a) }));
        live = { current: a.name, signedIn: true, unrecognized: false };
      }
    } catch (err) {
      void vscode.window.showErrorMessage(t('agy.switchFailed', { error: errorMessage(err) }));
    } finally {
      syncCli();
      await syncLive();
      panel.refresh();
    }
    return switched;
  };

  const switchTo = async (a: AgyAccount, checkCli = cliGuard()): Promise<void> => {
    switching++;
    let switched = false;
    const run = switchChain.then(async () => { switched = await runSwitch(a, checkCli); });
    switchChain = run.catch(() => undefined);
    try {
      await run;
    } finally {
      switching--;
    }
    // Skip querying the intermediate account when another switch is already queued behind this one
    if (switched && switching === 0) void refreshUsage(false, true);
  };

  const openTerminal = (a: AgyAccount | undefined): void => {
    if (!cli) return;
    // Windows finds agy only on PATH, so it runs by name there (whatever the shell); elsewhere the found file runs by
    // its quoted path, which also covers the installer's ~/.local/bin when that is not on PATH. A control character
    // (a newline) must never be typed into a terminal
    if (!isWindows() && hasControlChars(cli)) return;
    const terminal = vscode.window.createTerminal({ name: a ? `Antigravity (${labelOf(a)})` : 'Antigravity', shellPath: accountTerminalShell() });
    terminals.add(terminal);
    terminal.sendText(isWindows() ? 'agy' : shQuote(cli));
    terminal.show();
  };

  const signIn = (): void => {
    openTerminal(undefined);
    void vscode.window.showInformationMessage(t('agy.signInTip'));
  };

  const remove = async (a: AgyAccount): Promise<void> => {
    try {
      await accounts.remove(a.name, cliGuard());
      await labels.remove(a.name);
      await state.updateWith<Record<string, Observation>>(USAGE_KEY, (cache) => {
        const next = { ...(cache ?? {}) };
        delete next[a.name];
        return next;
      });
      await state.updateWith<string[]>(ORDER_KEY, (order) => (order ?? []).filter((n) => n !== a.name));
    } catch (err) {
      void vscode.window.showErrorMessage(t('agy.removeFailed', { error: errorMessage(err) }));
    } finally {
      syncCli();
      await syncLive();
      panel.refresh();
    }
  };

  const rename = async (a: AgyAccount, label: string): Promise<string | undefined> => {
    const others = ordered().map((x) => ({ name: x.name, label: labelOf(x) }));
    const error = labels.validate(label, a.name, others);
    if (error) return error;
    const value = label.trim();
    // Typing the default label back clears the alias
    await labels.set(a.name, value === defaultLabel(a.email) ? undefined : value);
    panel.refresh();
    return undefined;
  };

  const find = (dir: string): AgyAccount | undefined => {
    const row = panel.resolve(MODE, dir);
    return row && accounts.find(row.name);
  };

  panel.setHandler(MODE, async (msg: FromWebview) => {
    if (!cli && (msg.type === 'switch' || msg.type === 'terminal' || (msg.type === 'tool' && !GENERIC_TOOLS.includes(msg.tool)))) return;
    switch (msg.type) {
      case 'switch': {
        const a = find(msg.dir);
        if (a && currentName() !== a.name) await switchTo(a);
        return;
      }
      case 'terminal': {
        // Only the signed-in account runs as itself: agy has one global sign-in
        const a = find(msg.dir);
        if (a && currentName() === a.name) openTerminal(a);
        return;
      }
      case 'remove': {
        const a = find(msg.dir);
        if (a) await remove(a);
        return;
      }
      case 'rename': {
        const a = find(msg.dir);
        if (!a) return;
        let error: string | undefined;
        try {
          error = await rename(a, msg.label);
        } catch (err) {
          error = errText(err);
        }
        panel.post({ type: 'renameResult', mode: MODE, dir: msg.dir, error });
        return;
      }
      case 'reorder': {
        const names = msg.dirs.map((d) => panel.resolve(MODE, d)?.name).filter((n): n is string => !!n);
        await state.updateWith<string[]>(ORDER_KEY, () => names);
        panel.refresh();
        return;
      }
      case 'tool':
        if (msg.tool === 'agySignIn') signIn();
        else if (msg.tool === 'refreshUsage' || msg.tool === 'refreshAllUsage') await refreshUsage(true);
        else if (msg.tool === 'openGlobalMd') await openAgyRules();
        else if (msg.tool === 'openSettings') await openAgySettings();
        else if (msg.tool === 'updateCli') { if (cli) updateAgy(cli); }
        else if (GENERIC_TOOLS.includes(msg.tool)) await deps.runGenericTool(msg.tool);
        return;
      default:
        return;
    }
  });

  deps.provideRefresh?.(async () => {
    syncCli();
    await syncLive();
    refreshIfStale();
  });

  syncCli();
  void syncLive().then(() => refreshIfStale(true));

  const disposables: vscode.Disposable[] = [
    { dispose: () => lifetime.abort() },
    vscode.window.onDidChangeWindowState((e) => {
      if (!e.focused) return;
      syncCli();
      void syncLive().then(() => refreshIfStale());
    }),
    vscode.window.onDidCloseTerminal((terminal) => {
      if (!terminals.delete(terminal)) return;
      syncCli();
      void syncLive().then(() => refreshIfStale());
    }),
    vscode.commands.registerCommand('planswap.agy.switchAccount', async () => {
      if (!cli) return;
      const checkCli = cliGuard();
      await syncLive();
      const items = ordered().filter((a) => a.name !== currentName()).map((a) => ({ label: labelOf(a), description: a.email, account: a }));
      if (!items.length) {
        void vscode.window.showInformationMessage(t('agy.noOtherAccount'));
        return;
      }
      const picked = await vscode.window.showQuickPick(items, { placeHolder: t('agy.switchPlaceholder') });
      if (picked) await switchTo(picked.account, checkCli);
    }),
    vscode.commands.registerCommand('planswap.agy.refreshUsage', () => (cli ? refreshUsage(true) : undefined)),
    vscode.commands.registerCommand('planswap.agy.signIn', () => (cli ? signIn() : undefined)),
  ];
  // A sign-in, sign-out or token renewal is saved and shown at once where it shows in a file: on Linux / WSL agy's
  // sign-in files and the session file beside them, everywhere the session file that selects the unified sign-in
  const changed = (): void => void syncLive().then(() => refreshIfStale());
  const watched: Array<[file: string, pattern: string]> = [[agySessionFile(), path.basename(agySessionFile())]];
  if (store.kind === 'file') watched.push([agyTokenFile(), `${path.basename(agyTokenFile())}*`]);
  for (const [file, pattern] of watched) {
    const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(path.dirname(file)), pattern));
    disposables.push(watcher, watcher.onDidCreate(changed), watcher.onDidChange(changed), watcher.onDidDelete(changed));
  }
  return disposables;
}
