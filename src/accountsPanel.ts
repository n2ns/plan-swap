import * as vscode from 'vscode';
import * as path from 'node:path';
import { randomBytes } from 'node:crypto';
import * as os from 'node:os';
import { DEFAULT_NAME, claudeJsonPath, findSameDir, readAccountInfo, samePath, type Account } from './paths';
import { currentDir, isExplicitConfigDir } from './claudeSettings';
import type { AccountStore } from './accounts';
import { EXTERNAL_NAME, labelFor, type LabelStore } from './labels';
import { TOOL_IDS, type AccountView, type FromWebview, type PanelMode, type PanelState, type RestartInfo, type TabMode, type TabState, type ToWebview, type ApiServiceView } from './protocol';
import { isSharedClaudeAccount } from './claudeShare';

/** The shared flag of a named row: undefined (shown as neither) when the directory cannot be inspected (a regular file
 *  in its place, no permission), so one degraded account does not keep the whole tab from rendering. */
export function sharedFlag(read: () => boolean): boolean | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}
import { CLAUDE_API_SERVICES, CLAUDE_PROVIDER_FILES, CLAUDE_SERVICE_INFO, claudeProviderLabel, hasClaudeProviderMarker, readClaudeProviderInfo } from './claudeProvider';
import type { ProviderErrorCode } from './apiCards';
import type { ClaudeModelCache } from './claudeModelCache';
import { readClaudeUsage } from './claudeUsage';
import { threshold, usageDisplay, usageThresholds } from './usageSettings';
import { recommend, type RecommendDismissals, type RecommendExclusions } from './recommend';
import { getLocale, intlLocale, t } from './i18n';
import { comparablePath, isWindows, tildify } from './platform';

// planswap.sidebar.* display settings; extension.ts refreshes the panel when any of them changes. Model-specific
// (scoped) Claude windows are sent only while showModelLimits is on (off by default)
export const SHOW_MODEL_LIMITS_SETTING = 'sidebar.showModelLimits';
const SHOW_EMAIL_SETTING = 'sidebar.showEmail';
const SHOW_FIVE_HOUR_SETTING = 'sidebar.showFiveHourLimit';
const SHOW_WEEKLY_SETTING = 'sidebar.showWeeklyLimit';
// Off: no recommendation card and no per-row exclude buttons
const SHOW_RECOMMENDATION_SETTING = 'sidebar.showRecommendation';
const RECOMMENDATION_THRESHOLD_SETTING = 'sidebar.recommendationThreshold';

const FIVE_HOURS = 300;
const SEVEN_DAYS = 7 * 1440;

export interface SidebarDisplay { email: boolean; fiveHour: boolean; weekly: boolean }

/** The sidebar display settings (all shown by default); read on every state push. */
export function sidebarDisplay(): SidebarDisplay {
  const config = vscode.workspace.getConfiguration('planswap');
  return {
    email: config.get<boolean>(SHOW_EMAIL_SETTING, true),
    fiveHour: config.get<boolean>(SHOW_FIVE_HOUR_SETTING, true),
    weekly: config.get<boolean>(SHOW_WEEKLY_SETTING, true),
  };
}

/** Independent recommendation trigger, default 10% remaining; color settings do not affect it. */
export function recommendationThreshold(): number {
  const config = vscode.workspace.getConfiguration('planswap');
  return threshold(config.get(RECOMMENDATION_THRESHOLD_SETTING), 10);
}

/**
 * Applies the sidebar display settings to the rows of either page: a hidden email is not sent, and the general 5-hour
 * and 7-day windows are dropped when hidden (model-specific windows follow their own setting). A row left with no
 * window keeps its usage with an empty window list, so the observation time stays available (the recommendation card
 * shows it); the Webview renders no usage block for it. groupScopes: the scope names a model group whose windows are the
 * account's general limits (agy), so the 5-hour and 7-day settings apply to them too.
 */
export function applySidebarDisplay(rows: AccountView[], display: SidebarDisplay, groupScopes = false): AccountView[] {
  const hidden = (w: { windowMinutes?: number; scope?: string }): boolean => (groupScopes || !w.scope) &&
    ((!display.fiveHour && w.windowMinutes === FIVE_HOURS) || (!display.weekly && w.windowMinutes === SEVEN_DAYS));
  return rows.map((row) => {
    const next = display.email ? row : { ...row, email: undefined };
    if (!next.usage) return next;
    const windows = next.usage.windows.filter((w) => !hidden(w));
    if (windows.length === next.usage.windows.length) return next;
    return { ...next, usage: { ...next.usage, windows } };
  });
}

export const VIEW_ID = 'planswap.accounts';

const ACTIVE_TAB_KEY = 'panel.activeTab';
const FILE_EVENT_DELAY_MS = 500;

/** Data source of a panel tab; Claude and Codex each implement it */
export interface PanelSource {
  // Each implementation handles the "external directory" row itself; label is already filled in
  accounts(): AccountView[];
  enabled(): boolean;
  // Returns a display name
  pendingDir(): string | undefined;
  // Absolute paths to watch (Claude account info; Codex auth.json/provider files of each dir + selection state).
  watchTargets(): string[];
  // codex only; copied into TabState.restart on every push
  restart?(): RestartInfo;
  // codex only; copied into TabState.runsInWsl on every push
  runsInWsl?(): boolean;
  // In-memory identity comparison key of a dir (never sent to the Webview): rows signed in to the current row's identity
  // are not recommended
  identityOf?(dir: string): string | undefined;
  // Copied into TabState.apiServices: the services an API card of the tab can use
  apiServices?(): ApiServiceView[];
  // agy only; copied into TabState.notice on every push
  notice?(): string | undefined;
}

/**
 * Claude data source: one row per store.all() account (label via labelFor; email, plan, usageEligible and usage via
 * claudeRowInfo; shared via isSharedClaudeAccount for named rows; recommendExcluded from exclusions), plus an
 * "external directory" row (EXTERNAL_NAME, kind 'external') when the current dir matches no registered account
 * (findSameDir). enabled is always true and pendingDir always undefined. A Claude API card (hasClaudeProviderMarker)
 * shows only its secret-free provider status (claudeProviderRowInfo): no account info is read, no usage, no
 * subscription state and no identity (so it is never recommended nor compared). apiServices: CLAUDE_API_SERVICES with
 * the lists of modelCache (DeepSeek's fixed list). watchTargets adds each dir's provider files.
 */
export function claudePanelSource(store: AccountStore, labels: LabelStore, exclusions?: RecommendExclusions, subscription?: (dir: string) => { unavailable: boolean; checking: boolean }, modelCache?: ClaudeModelCache): PanelSource {
  const accounts = (): AccountView[] => {
    const cur = currentDir();
    const all = store.all();
    const curIdx = findSameDir(all.map((a) => a.dir), cur);
    const rows: AccountView[] = all.map((a, i) => ({
      kind: a.name === DEFAULT_NAME ? 'default' : 'named',
      name: a.name,
      label: labelFor(a.name, labels),
      dir: a.dir,
      dirLabel: tildify(a.dir),
      ...claudeRowInfo(a.dir),
      isCurrent: i === curIdx,
      shared: a.name === DEFAULT_NAME ? undefined : sharedFlag(() => isSharedClaudeAccount(a.dir)),
      recommendExcluded: exclusions?.has(a.name) || undefined,
    }));
    if (!rows.some((r) => r.isCurrent)) {
      rows.push({
        kind: 'external',
        name: EXTERNAL_NAME,
        label: labelFor(EXTERNAL_NAME, labels),
        dir: cur,
        dirLabel: tildify(cur),
        ...claudeRowInfo(cur),
        isCurrent: true,
      });
    }
    return rows.map((row) => {
      const state = row.provider ? undefined : subscription?.(row.dir);
      return state ? { ...row, subscriptionUnavailable: state.unavailable || undefined, subscriptionChecking: state.checking || undefined,
        usage: state.unavailable ? undefined : row.usage } : row;
    });
  };
  return {
    accounts,
    apiServices: (): ApiServiceView[] => CLAUDE_API_SERVICES.map((id) => ({
      id, name: id === 'custom' ? '' : CLAUDE_SERVICE_INFO[id].name, baseUrl: CLAUDE_SERVICE_INFO[id].baseUrl, keyRequired: CLAUDE_SERVICE_INFO[id].keyRequired,
      models: modelCache?.get(id) ?? (CLAUDE_SERVICE_INFO[id].models ? [...CLAUDE_SERVICE_INFO[id].models!] : undefined),
    })),
    enabled: () => true,
    pendingDir: () => undefined,
    identityOf: (dir) => hasClaudeProviderMarker(dir) ? undefined : readAccountInfo(dir, isExplicitConfigDir(dir)).identity,
    // Same directories as accounts() (registered ones plus the external current dir) without reading any .claude.json
    watchTargets: () => {
      const cur = currentDir();
      const dirs = store.all().map((a) => a.dir);
      if (!dirs.some((d) => samePath(d, cur))) dirs.push(cur);
      return dirs.flatMap((d) => [claudeJsonPath(d, isExplicitConfigDir(d)), ...CLAUDE_PROVIDER_FILES.map((file) => path.join(d, file))]);
    },
  };
}

type Handler = (msg: FromWebview) => void | Promise<void>;

// The agy tab's source while none is set (its messages then find no rows)
const EMPTY_SOURCE: PanelSource = { accounts: () => [], enabled: () => false, pendingDir: () => undefined, watchTargets: () => [] };

/**
 * The single sidebar webview provider hosting the welcome page and product tabs; the constructor already syncs the file watchers.
 *
 * Incoming messages are checked with checkMessage first (malformed ones are logged and dropped). 'ready' pushes the
 * state and delivers a queued focusAdd; 'setTab' only writes the memento (no push); dispatch handles installation links and detection
 * locally and routes vendor actions to the corresponding handler. The document is kept while the view is hidden (retainContextWhenHidden, extension.ts)
 * and sends no second 'ready' when shown again: it still shows the last state then, even while the extension host is
 * stalled, and gets the current one pushed. While hidden no state is built or sent, and the page is told to drop shown
 * API keys ('hidden'). A disposed view clears the ready flag, so a replacement document must send 'ready' before queued
 * focus requests are delivered. Every refresh, also a hidden one, fires onDidChange.
 */
export class AccountsPanel implements vscode.WebviewViewProvider, vscode.Disposable {
  private view?: vscode.WebviewView;
  private readonly handlers: Partial<Record<TabMode, Handler>> = {};
  // The agy tab's source while the CLI or saved accounts exist (setAgySource); without it the state carries no agy tab
  private agySource?: PanelSource;
  private switchedTo?: string;
  // Focus request received before the panel page is ready
  private pendingFocusAdd?: TabMode;
  private ready = false;
  private readonly changed = new vscode.EventEmitter<void>();
  // Fires when accounts or watched files change, so the status bar can sync
  readonly onDidChange = this.changed.event;
  // Keyed by the absolute path of the watched file
  private readonly watchers = new Map<string, vscode.Disposable>();
  // Pending refresh of a burst of file events
  private fileTimer?: ReturnType<typeof setTimeout>;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly sources: { claude: PanelSource; codex: PanelSource },
    private readonly memento: vscode.Memento,
    // Closed recommendation cards per page (claude.recommendDismissed / codex.recommendDismissed); tests may leave it out
    private readonly dismissals?: { claude: RecommendDismissals; codex: RecommendDismissals },
    private readonly visibleProduct: (mode: PanelMode) => boolean = () => true,
  ) {
    this.syncWatchers();
  }

  setHandler(mode: TabMode, handler: Handler): void {
    this.handlers[mode] = handler;
  }

  /** Shows (a source) or hides (undefined) the agy tab; pushes the state when it changed. */
  setAgySource(source: PanelSource | undefined): void {
    if (source === this.agySource) return;
    this.agySource = source;
    this.refresh();
  }

  get hasAgy(): boolean {
    return this.agySource !== undefined;
  }

  private source(mode: TabMode): PanelSource {
    if (mode === 'agy') return this.agySource ?? EMPTY_SOURCE;
    return this.sources[mode];
  }

  get visible(): boolean {
    return this.view?.visible ?? false;
  }

  /** The tab last clicked (memento 'panel.activeTab'); the Webview handles a temporarily missing tab. */
  get activeTab(): TabMode {
    const tab = this.memento.get<TabMode>(ACTIVE_TAB_KEY);
    return tab === 'codex' || tab === 'agy' ? tab : 'claude';
  }

  /** Account rows currently displayed */
  accounts(mode: TabMode): AccountView[] {
    return this.source(mode).accounts();
  }

  /**
   * Finds a displayed account by directory (samePath); only accepts directories present in the list, so every `dir`
   * from the webview is checked here before it is acted on.
   */
  resolve(mode: TabMode, dir: string): (Account & { kind: AccountView['kind'] }) | undefined {
    const row = this.accounts(mode).find((r) => samePath(r.dir, dir));
    return row && { name: row.name, dir: row.dir, kind: row.kind };
  }

  /** claude only */
  setSwitchedTo(label: string | undefined): void {
    this.switchedTo = label;
    this.refresh();
  }

  /** Every tab: sync watchers + push the full state (while hidden: only report the change) */
  refresh(): void {
    this.syncWatchers();
    this.pushState();
  }

  /** Silently dropped while no view is resolved. */
  post(msg: ToWebview): void {
    void this.view?.webview.postMessage(msg);
  }

  /** Focuses the view, then asks the page to open and focus its add input; queued until the page sent 'ready'. */
  focusAdd(mode: TabMode): void {
    if (mode !== 'agy' && !this.visibleProduct(mode)) {
      void vscode.window.showInformationMessage(t('panel.installFirst', { product: mode === 'claude' ? 'Claude Code' : 'Codex' }));
      return;
    }
    void vscode.commands.executeCommand(`${VIEW_ID}.focus`).then(() => {
      if (this.ready) this.post({ type: 'focusAdd', mode });
      else this.pendingFocusAdd = mode;
    });
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    this.ready = false;
    const pageStartedAt = performance.now();
    console.info('[planswap] panel document created');
    const media = vscode.Uri.joinPath(this.extensionUri, 'dist', 'media');
    // Set the CSP page before options; the reverse order loads an empty page first and triggers a "missing CSP" warning
    view.webview.html = this.html(view.webview, media);
    view.webview.options = { enableScripts: true, localResourceRoots: [media] };
    view.webview.onDidReceiveMessage((raw: unknown) => {
      // The webview is untrusted input: malformed messages are dropped before any handler runs
      const msg = checkMessage(raw);
      if (!msg) {
        console.warn('[planswap] ignored a malformed panel message');
        return;
      }
      if (msg.type === 'ready') {
        console.info(`[planswap] panel ready: ${(performance.now() - pageStartedAt).toFixed(1)}ms since document creation`);
        this.ready = true;
        this.pushState();
        if (this.pendingFocusAdd) {
          const mode = this.pendingFocusAdd;
          this.pendingFocusAdd = undefined;
          this.post({ type: 'focusAdd', mode });
        }
      } else if (msg.type === 'setTab') {
        void this.memento.update(ACTIVE_TAB_KEY, msg.mode);
      } else void this.dispatch(msg);
    });
    view.onDidChangeVisibility(() => {
      if (view.visible) this.pushState();
      else this.post({ type: 'hidden' });
    });
    view.onDidDispose(() => {
      if (this.view === view) {
        this.view = undefined;
        this.ready = false;
      }
    });
  }

  /** Runs the vendor handler of a checked message; a failure is logged and shown instead of an unhandled rejection. */
  async dispatch(msg: FromWebview): Promise<void> {
    if (!('mode' in msg)) return;
    try {
      if (msg.type === 'install') {
        const urls = {
          claude: 'https://code.claude.com/docs/en/quickstart',
          codex: 'https://developers.openai.com/codex/cli/',
          agy: 'https://antigravity.google/docs/getting-started/?app=antigravity&tab=cli',
        };
        if (!await vscode.env.openExternal(vscode.Uri.parse(urls[msg.mode]))) {
          void vscode.window.showWarningMessage(t('panel.installFailed', { url: urls[msg.mode] }));
        }
      } else if (msg.type === 'redetect') {
        await vscode.commands.executeCommand('planswap.refresh');
        if (!this.hasAgy && !this.visibleProduct('claude') && !this.visibleProduct('codex')) {
          void vscode.window.showInformationMessage(t('panel.noneDetected'));
        }
      } else if (msg.type === 'recommendDismiss') {
        if (msg.mode !== 'agy') await this.dismissRecommendation(msg.mode, msg.dir);
      } else await this.handlers[msg.mode]?.(msg);
    } catch (err) {
      console.error(`[planswap] panel action ${msg.type} failed:`, err);
      void vscode.window.showErrorMessage(t('panel.actionFailed', { error: err instanceof Error ? err.message : String(err) }));
    }
  }

  dispose(): void {
    clearTimeout(this.fileTimer);
    for (const w of this.watchers.values()) w.dispose();
    this.watchers.clear();
    this.changed.dispose();
  }

  // Closes the card only for the recommendation it shows now (a stale click after a change is ignored), then re-renders
  private async dismissRecommendation(mode: PanelMode, dir: string): Promise<void> {
    const shown = this.recommendation(mode);
    if (!shown || shown.recommended !== dir) return;
    await this.dismissals?.[mode].dismiss(shown.current, shown.recommended);
    this.refresh();
  }

  // The recommendation the card would show, before a closed card hides it; undefined while none is made
  private recommendation(mode: PanelMode, rows = this.sources[mode].accounts()): { current: string; recommended: string } | undefined {
    const source = this.sources[mode];
    const showRecommendation = vscode.workspace.getConfiguration('planswap').get<boolean>(SHOW_RECOMMENDATION_SETTING, true);
    const switchedTo = mode === 'claude' ? this.switchedTo : undefined;
    const current = rows.find((r) => r.isCurrent);
    if (!showRecommendation || source.pendingDir() || switchedTo || !current) return undefined;
    const recommended = recommend(rows, recommendationThreshold(), source.identityOf);
    return recommended === undefined ? undefined : { current: current.dir, recommended };
  }

  // The recommendation is computed on the full rows, before the display settings drop any window;
  // switch/restart banners take precedence, since the user already chose the next account. A closed card stays hidden
  // until the recommendation changes, and is released once its current account is above the threshold again.
  private tabState(mode: PanelMode): TabState {
    const source = this.sources[mode];
    const display = sidebarDisplay();
    const rows = source.accounts();
    const showRecommendation = vscode.workspace.getConfiguration('planswap').get<boolean>(SHOW_RECOMMENDATION_SETTING, true);
    const pendingDir = source.pendingDir();
    // The banner names the account that is current now: a later switch in another window, or a rename, updates it
    const switchedTo = mode === 'claude' && this.switchedTo !== undefined ? rows.find((r) => r.isCurrent)?.label ?? this.switchedTo : undefined;
    const dismissals = this.dismissals?.[mode];
    this.releaseRecovered(mode, rows);
    const shown = this.recommendation(mode, rows);
    return {
      hidden: !this.visibleProduct(mode) || undefined,
      enabled: source.enabled(),
      accounts: applySidebarDisplay(rows, display),
      hideEmail: display.email ? undefined : true,
      recommended: shown && !dismissals?.hides(shown.current, shown.recommended) ? shown.recommended : undefined,
      hideRecommendation: showRecommendation ? undefined : true,
      switchedTo,
      pendingDir,
      restart: source.restart?.(),
      runsInWsl: source.runsInWsl?.() || undefined,
      apiServices: source.apiServices?.(),
      // New account folders as the platform writes them: ~/.claude- on Linux, ~\.claude- on Windows
      dirPrefix: tildify(path.join(os.homedir(), mode === 'claude' ? '.claude-' : '.codex-')),
    };
  }

  private releaseRecovered(mode: PanelMode, rows: AccountView[]): void {
    void this.dismissals?.[mode].releaseRecovered(rows, recommendationThreshold()).catch((err: unknown) => console.error('[planswap] releasing a closed recommendation failed:', err));
  }

  // The agy tab: no recommendations, no API cards; email, sidebar display and notice as the source gives them
  private agyTabState(source: PanelSource): TabState {
    const display = sidebarDisplay();
    return {
      enabled: true,
      cliMissing: !source.enabled() || undefined,
      accounts: applySidebarDisplay(source.accounts(), display, true),
      hideEmail: display.email ? undefined : true,
      hideRecommendation: true,
      notice: source.notice?.(),
    };
  }

  private pushState(): void {
    if (this.visible) this.sendState();
    else {
      // A recovery nobody sees still releases a closed card; the rows are read only while one is closed
      for (const mode of ['claude', 'codex'] as const) {
        if (this.dismissals?.[mode].active) this.releaseRecovered(mode, this.sources[mode].accounts());
      }
    }
    this.changed.fire();
  }

  private sendState(): void {
    const startedAt = performance.now();
    const state: PanelState = {
      active: this.activeTab,
      locale: getLocale(),
      claude: this.tabState('claude'),
      codex: this.tabState('codex'),
      agy: this.agySource && this.agyTabState(this.agySource),
      usageDisplay: usageDisplay() === 'used' ? 'used' : undefined,
      usageThresholds: usageThresholds(),
    };
    console.debug(`[planswap] state read: ${(performance.now() - startedAt).toFixed(1)}ms; claude=${state.claude.accounts.length}, codex=${state.codex.accounts.length}`);
    this.post({ type: 'state', state });
  }

  // Security boundary, never relaxed: default-src 'none', nonce-only scripts, styles from the Webview source plus
  // 'unsafe-inline' for the Lit fallback, fonts from the Webview source only, and localResourceRoots limited to dist/media
  // (resolveWebviewView). The codicon stylesheet keeps id="vscode-codicon-stylesheet", which vscode-icon looks up.
  private html(webview: vscode.Webview, media: vscode.Uri): string {
    const nonce = randomBytes(16).toString('base64');
    const uri = (file: string) => webview.asWebviewUri(vscode.Uri.joinPath(media, file)).toString();
    const csp = [
      "default-src 'none'",
      `font-src ${webview.cspSource}`,
      // Lit components fall back to inline <style> when adoptedStyleSheets is unsupported
      `style-src ${webview.cspSource} 'unsafe-inline'`,
      `script-src 'nonce-${nonce}'`,
    ].join('; ');
    return `<!DOCTYPE html>
<html lang="${intlLocale()}">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="stylesheet" href="${uri('codicon.css')}" id="vscode-codicon-stylesheet">
<link rel="stylesheet" href="${uri('panel-style.css')}">
</head>
<body>
<div id="app"><p role="status" aria-live="polite">${t('panel.loading')}</p></div>
<script nonce="${nonce}" src="${uri('panel.js')}"></script>
</body>
</html>`;
  }

  // The CLIs rewrite their info files often and in bursts, and each push reads every account: events within
  // FILE_EVENT_DELAY_MS of the first one share one push
  private fileChanged(): void {
    this.fileTimer ??= setTimeout(() => {
      this.fileTimer = undefined;
      this.pushState();
    }, FILE_EVENT_DELAY_MS);
  }

  // Keep the watcher set equal to the union of both sources' watchTargets(); watcher callbacks only push state (no re-sync) to avoid loops
  private syncWatchers(): void {
    // Keyed by comparablePath: on Windows two spellings of one file (drive letter or folder case) share one watcher
    const files = new Map([...this.sources.claude.watchTargets(), ...this.sources.codex.watchTargets(), ...(this.agySource?.watchTargets() ?? [])].map((f) => [comparablePath(f), f]));
    for (const [key, w] of this.watchers) {
      if (!files.has(key)) {
        w.dispose();
        this.watchers.delete(key);
      }
    }
    for (const [key, file] of files) {
      if (this.watchers.has(key)) continue;
      const watcher = vscode.workspace.createFileSystemWatcher(
        new vscode.RelativePattern(vscode.Uri.file(path.dirname(file)), path.basename(file)),
      );
      const fire = () => this.fileChanged();
      this.watchers.set(
        key,
        vscode.Disposable.from(watcher, watcher.onDidCreate(fire), watcher.onDidChange(fire), watcher.onDidDelete(fire)),
      );
    }
  }
}

// String fields each message type must carry (besides type and mode); a type missing here is not accepted
const MESSAGE_FIELDS: Record<FromWebview['type'], readonly string[]> = {
  ready: [],
  install: [],
  redetect: [],
  setTab: [],
  switch: ['dir'],
  terminal: ['dir'],
  subscriptionCheck: ['dir'],
  remove: ['dir'],
  add: ['name'],
  providerModels: ['service', 'key'],
  saveProvider: ['dir', 'model', 'key'],
  revealProviderKey: ['dir'],
  share: ['dir'],
  unshare: ['dir'],
  rename: ['dir', 'label'],
  recommendExclude: ['dir'],
  recommendDismiss: ['dir'],
  reorder: [],
  reload: [],
  dismissBanner: [],
  enable: [],
  tool: ['tool'],
};
// Fields that must be arrays of strings
const LIST_FIELDS: Partial<Record<FromWebview['type'], readonly string[]>> = { reorder: ['dirs'] };

/**
 * Checks a message from the webview (untrusted input) against the protocol: a known type, a known mode (every type but
 * 'ready'), string values for its string fields, arrays of strings for its list fields and a known tool id for 'tool'.
 * Returns the message, or undefined when it is malformed.
 */
export function checkMessage(raw: unknown): FromWebview | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const msg = raw as Record<string, unknown>;
  if (typeof msg.type !== 'string' || !Object.hasOwn(MESSAGE_FIELDS, msg.type)) return undefined;
  const type = msg.type as FromWebview['type'];
  if (type !== 'ready' && msg.mode !== 'claude' && msg.mode !== 'codex' && msg.mode !== 'agy') return undefined;
  if (!MESSAGE_FIELDS[type].every((f) => typeof msg[f] === 'string')) return undefined;
  const isStringList = (v: unknown): boolean => Array.isArray(v) && v.every((s) => typeof s === 'string');
  if (!(LIST_FIELDS[type] ?? []).every((f) => isStringList(msg[f]))) return undefined;
  const optionalString = (v: unknown): boolean => v === undefined || typeof v === 'string';
  if (type === 'providerModels' && (typeof msg.request !== 'number' || !optionalString(msg.baseUrl) || !optionalString(msg.dir))) return undefined;
  if (type === 'saveProvider' && (!optionalString(msg.baseUrl) || !optionalString(msg.service))) return undefined;
  if (type === 'tool' && !(TOOL_IDS as readonly string[]).includes(msg.tool as string)) return undefined;
  if (type === 'add' && msg.provider !== undefined) {
    const p = msg.provider as Record<string, unknown> | null;
    if (typeof p !== 'object' || p === null || typeof p.service !== 'string' || typeof p.key !== 'string'
      || typeof p.model !== 'string' || !optionalString(p.baseUrl)) return undefined;
  }
  return raw as FromWebview;
}

type ClaudeRowInfo = Pick<AccountView, 'email' | 'plan' | 'loggedIn' | 'usage' | 'usageEligible' | 'provider' | 'providerService' | 'providerModel'
  | 'providerBaseUrl' | 'providerHost' | 'providerHasKey' | 'providerConfigured' | 'providerError'>;

/** The localized text of a Claude API card error code: the Claude wording where it differs (any model ID, a Claude
 *  account rather than a Codex DeepSeek configuration), otherwise the generic API card text. */
export function claudeProviderErrorText(code: ProviderErrorCode): string {
  if (code === 'model') return t('claude.provider.error.model');
  if (code === 'unmanaged') return t('claude.provider.error.unmanaged');
  return t(`codex.provider.error.${code}`);
}

/** The service label of a Claude API card ("DeepSeek API", or the localized custom label). */
export function claudeCardLabel(service: Parameters<typeof claudeProviderLabel>[0]): string {
  return claudeProviderLabel(service, t('claude.provider.customLabel'));
}

// A Claude API card's row: only safe provider status, never its key and no account info (.credentials.json /
// .claude.json); not signed in, no usage
function claudeProviderRowInfo(dir: string): ClaudeRowInfo | undefined {
  const provider = readClaudeProviderInfo(dir);
  if (!provider) return undefined;
  const label = claudeCardLabel(provider.provider);
  return {
    loggedIn: false,
    usageEligible: false,
    plan: label,
    provider: label,
    providerService: provider.provider,
    providerModel: provider.model,
    providerBaseUrl: provider.baseUrl,
    providerHost: provider.host,
    providerHasKey: provider.hasKey,
    providerConfigured: provider.configured,
    providerError: provider.error ? claudeProviderErrorText(provider.error) : undefined,
  };
}

// Account info plus the usage Claude Code cached in the same file; only subscription sign-ins (oauthAccount) have usage
// (and usageEligible). Scoped windows are dropped unless SHOW_MODEL_LIMITS_SETTING is on. API cards: claudeProviderRowInfo
function claudeRowInfo(dir: string): ClaudeRowInfo {
  const card = claudeProviderRowInfo(dir);
  if (card) return card;
  const explicit = isExplicitConfigDir(dir);
  const info = readAccountInfo(dir, explicit);
  const usage = info.identity !== undefined ? readClaudeUsage(dir, explicit) : undefined;
  const view = info.identity !== undefined ? { ...viewInfo(info), usageEligible: true } : viewInfo(info);
  if (!usage) return view;
  const showModelLimits = vscode.workspace.getConfiguration('planswap').get<boolean>(SHOW_MODEL_LIMITS_SETTING, false);
  return { ...view, usage: { ...usage, windows: usage.windows.filter((w) => showModelLimits || !w.scope) } };
}

/**
 * The account-info fields a row shows. Picked explicitly rather than spread, so fields meant to stay in the host
 * (the identity comparison key) never reach the Webview; both vendors' row builders go through it.
 */
export function viewInfo(info: { email?: string; plan?: string; loggedIn: boolean }): Pick<AccountView, 'email' | 'plan' | 'loggedIn'> {
  return { email: info.email, plan: info.plan, loggedIn: info.loggedIn };
}
