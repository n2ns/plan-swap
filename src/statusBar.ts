// The PlanSwap status bar item and its HTML tooltip. Imports vscode.
import * as vscode from 'vscode';
import { productVisibility } from './productVisibility';
import { findSameDir, readAccountInfo, samePath } from './paths';
import { currentDir, isExplicitConfigDir } from './claudeSettings';
import type { AccountStore } from './accounts';
import { EXTERNAL_NAME, labelFor, type LabelStore } from './labels';
import { getLocale, LOCALE_INFO, t, type MessageKey } from './i18n';
import type { CodexAccountStore } from './codex/codexStore';
import { codexDefaultDir, readCodexAccountInfo } from './codex/codexPaths';
import { providerLabel, readProviderInfo } from './codex/codexProvider';
import { usesKeychainStore } from './codex/codexMac';
import { claudeProviderLabel, readClaudeProviderInfo } from './claudeProvider';
import { effectiveDir, isEnabled, readSelectedDir } from './codex/codexState';
import { codexRunsInWsl } from './codex/codexSettings';
import type { CodexUsageState } from './codex/codexUsageMonitor';
import { usageAsOf, type CodexUsage, type UsageFailure, type UsageWindow } from './codex/codexUsage';
import { USAGE_HISTORY_MAX_AGE_MS } from './codex/codexUsageHistory';
import { readClaudeUsage, type ClaudeUsage, type ClaudeUsageFailure, type ClaudeUsageWindow } from './claudeUsage';
import type { ClaudeUsageState } from './claudeUsageMonitor';
import type { UsageDisplay } from './protocol';
import { usageColorsChanged, usageThresholds, usageDisplay } from './usageSettings';
import { FUTURE_TOLERANCE_MS } from './usageTime';

// Refresh commands; only the two single-account ones are trusted command links in the tooltip (buildTooltip)
export const REFRESH_USAGE_COMMAND = 'planswap.codex.refreshUsage';
export const CLAUDE_REFRESH_USAGE_COMMAND = 'planswap.claude.refreshUsage';
export const CLAUDE_REFRESH_ALL_USAGE_COMMAND = 'planswap.claude.refreshAllUsage';
export const CODEX_REFRESH_ALL_USAGE_COMMAND = 'planswap.codex.refreshAllUsage';

const CLAUDE_USAGE_FAILURE_MESSAGES: Record<ClaudeUsageFailure, MessageKey> = {
  cliMissing: 'status.claudeUsageCliMissing',
  timeout: 'status.claudeUsageTimeout',
  notRefreshed: 'status.claudeUsageNotRefreshed',
  noUsage: 'status.claudeUsageNone',
  cliOutdated: 'status.claudeUsageCliOutdated',
  failed: 'status.usageFailed',
};
const CODEX_USAGE_FAILURE_MESSAGES: Partial<Record<UsageFailure, MessageKey>> = {
  notLoggedIn: 'status.codexUsageNotLoggedIn',
  authExpired: 'status.codexUsageAuthExpired',
  cliMissing: 'status.codexUsageCliMissing',
  timeout: 'status.codexUsageTimeout',
};

// 300 → 5h, 10080 → 7d; anything that is not a whole hour stays in minutes
export function formatDuration(minutes: number): string {
  if (minutes % 1440 === 0) return t('status.days', { n: minutes / 1440 });
  if (minutes % 60 === 0) return t('status.hours', { n: minutes / 60 });
  return t('status.minutes', { n: minutes });
}

// HTML text for content that is not ours (account labels, emails, plans, model names): line breaks become a space, and
// HTML, markdown and theme-icon metacharacters become numeric character references, so the text can never become a
// tag, link, icon or formatting (the tooltip is an HTML table, inside which markdown is not parsed anyway).
export function escapeHtml(text: string): string {
  return text.replace(/[\r\n]+/g, ' ').replace(/[&<>"'$\\`*_{}[\]()#+!|~]/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** A codicon in the HTML tooltip; the sanitizer keeps only `codicon codicon-<name>` classes. */
const icon = (name: string): string => `<span class="codicon codicon-${name}"></span>`;

/** Remaining percentage of a window, rounded down and clamped to 0..100. */
export function remainingOf(w: { usedPercent: number }): number {
  return Math.floor(unroundedRemainingOf(w));
}

// Color and window selection compare the observation before display rounding.
const unroundedRemainingOf = (w: { usedPercent: number }): number => Math.max(0, Math.min(100, 100 - w.usedPercent));

/** The percentage a window shows: remainingOf, or what is used (100 minus it, so both add up to 100). */
function shownPercent(w: { usedPercent: number }, display: UsageDisplay): number {
  const remaining = remainingOf(w);
  return display === 'used' ? 100 - remaining : remaining;
}

const BAR_CELLS = 10;

/**
 * Fixed-width progress bar of the shown share (shownPercent): always 10 cells of █/░ (one Unicode block, so both glyphs share a
 * width); a non-empty window always shows at least one filled cell.
 */
export function usageBar(percent: number): string {
  const clamped = Math.max(0, Math.min(100, percent));
  const filled = clamped <= 0 ? 0 : Math.max(1, Math.round(clamped / 100 * BAR_CELLS));
  return '█'.repeat(filled) + '░'.repeat(BAR_CELLS - filled);
}

type GeneralWindow = { usedPercent: number; windowMinutes?: number; scope?: string };

/**
 * Among the general (not model-specific) windows the one with the shortest duration (normally the 5-hour window);
 * without durations, the first general window. Its duration is implied in the status bar text.
 */
export function shortWindow<W extends GeneralWindow>(windows: readonly W[]): W | undefined {
  const general = windows.filter((w) => !w.scope);
  let best: W | undefined;
  for (const w of general) {
    if (w.windowMinutes !== undefined && (best === undefined || w.windowMinutes < best.windowMinutes!)) best = w;
  }
  return best ?? general[0];
}

/**
 * The general window with the least left, the one that stops the user first and the one the background color follows;
 * on a tie the shorter one.
 */
export function lowestWindow<W extends GeneralWindow>(windows: readonly W[]): W | undefined {
  let best: W | undefined;
  for (const w of windows) {
    if (w.scope) continue;
    if (best === undefined || unroundedRemainingOf(w) < unroundedRemainingOf(best) ||
      (unroundedRemainingOf(w) === unroundedRemainingOf(best) && (w.windowMinutes ?? Infinity) < (best.windowMinutes ?? Infinity))) best = w;
  }
  return best;
}

/**
 * A product's status bar part: the shown percentage (shownPercent) of its short window, or of a longer window once
 * that one has the least left and is low enough to color the item (at or below the higher of the two thresholds, since
 * neither is required to be above the other): the number then agrees with the color and carries the window's
 * duration, "2% (7d)", since it recovers days later. No percentage without windows.
 */
export function productPart(product: string, windows: readonly GeneralWindow[] | undefined, display: UsageDisplay, thresholds: Pick<StatusBarSettings, 'warningThreshold' | 'errorThreshold'>): Product {
  const short = windows ? shortWindow(windows) : undefined;
  if (!short) return { product };
  const lowest = lowestWindow(windows!)!;
  const colored = unroundedRemainingOf(lowest) <= Math.max(thresholds.warningThreshold, thresholds.errorThreshold);
  const w = lowest !== short && lowest.windowMinutes !== undefined && colored ? lowest : short;
  return { product, percent: shownPercent(w, display), window: w === short ? undefined : formatDuration(w.windowMinutes!) };
}

export interface StatusBarSettings {
  enabled: boolean;
  claude: boolean;
  codex: boolean;
  warningThreshold: number;
  errorThreshold: number;
  alignment: 'left' | 'right';
}

/** Status bar display and shared usage color settings, read on every update; unknown enum values take the defaults. */
export function statusBarSettings(): StatusBarSettings {
  const config = vscode.workspace.getConfiguration('planswap');
  const colors = usageThresholds();
  const products = config.get<string>('statusBar.products', 'both');
  return {
    enabled: config.get<boolean>('statusBar.enabled', true) !== false,
    claude: products !== 'codex',
    codex: products !== 'claude',
    warningThreshold: colors.warning,
    errorThreshold: colors.error,
    alignment: config.get<string>('statusBar.alignment', 'right') === 'left' ? 'left' : 'right',
  };
}

/**
 * The only two background colors a status bar item may use; thresholds are on the lowest remaining percentage:
 * <= errorThreshold error (it wins over warning), <= warningThreshold warning, otherwise (or undefined) none.
 */
export function backgroundIdFor(
  lowest: number | undefined,
  thresholds: Pick<StatusBarSettings, 'warningThreshold' | 'errorThreshold'> = { warningThreshold: 30, errorThreshold: 10 },
): 'statusBarItem.errorBackground' | 'statusBarItem.warningBackground' | undefined {
  if (lowest === undefined) return undefined;
  return lowest <= thresholds.errorThreshold ? 'statusBarItem.errorBackground'
    : lowest <= thresholds.warningThreshold ? 'statusBarItem.warningBackground' : undefined;
}

type DurationFormatConstructor = new (locale: string, options: { style: string }) => { format(duration: Record<string, number>): string };

/**
 * Time until a reset (unix seconds) as a short duration in the UI language with the two largest units, a zero unit
 * left out: "2d 5h" / "2天5小时", "5h 20m", "45m"; rounded up to the minute, never below one minute. Uses
 * Intl.DurationFormat with the locale's LOCALE_INFO durationStyle when available, else Intl.NumberFormat units. The
 * sidebar's src/webview/main.ts keeps a copy (the Webview cannot import host code); keep both in step.
 */
export function relativeReset(epochSeconds: number, now: number = Date.now()): string {
  const total = Math.max(1, Math.ceil((epochSeconds * 1000 - now) / 60000));
  const days = Math.floor(total / 1440), hours = Math.floor((total % 1440) / 60), minutes = total % 60;
  const parts = Object.entries(days ? { days, hours } : hours ? { hours, minutes } : { minutes }).filter(([, n]) => n > 0);
  const { intl: locale, durationStyle, durationUnitSeparator } = LOCALE_INFO[getLocale()];
  const DurationFormat = (Intl as unknown as { DurationFormat?: DurationFormatConstructor }).DurationFormat;
  if (DurationFormat) return new DurationFormat(locale, { style: durationStyle }).format(Object.fromEntries(parts));
  // Without DurationFormat (Node 22): unit numbers in the same widths, joined as DurationFormat writes them
  const unit = { days: 'day', hours: 'hour', minutes: 'minute' } as Record<string, string>;
  return parts.map(([k, n]) => new Intl.NumberFormat(locale, { style: 'unit', unit: unit[k], unitDisplay: durationStyle }).format(n))
    .join(durationUnitSeparator);
}

/** Status bar text ("Claude 97% · Codex 82%", "Claude 2% (7d)" when a longer window is the low one): the products' parts (productPart). */
export function statusText(parts: ReadonlyArray<Product>): string {
  return parts.map((p) => p.percent === undefined ? p.product
    : p.window === undefined ? t('status.textUsage', { product: p.product, percent: p.percent })
      : t('status.textUsageWindow', { product: p.product, percent: p.percent, window: p.window })).join(' · ');
}

/** Screen reader label of the status bar item ("PlanSwap: Claude 97% left, Codex", "Claude 7d 2% left", or "3% used" when showing what is used). */
export function statusAccessibilityLabel(parts: ReadonlyArray<Product>, display: UsageDisplay = 'remaining'): string {
  const key = display === 'used' ? 'status.usedShort' : 'status.remainingShort';
  const items = parts.map((p) => p.percent === undefined ? p.product : `${p.product} ${p.window === undefined ? '' : `${p.window} `}${t(key, { percent: p.percent })}`);
  return `PlanSwap: ${items.join(', ')}`;
}

/**
 * One usage window as an HTML table row: name, bar, shown percentage (shownPercent; with a warning mark when used up), relative reset
 * time. The name is the duration ("5h"), `#n` without one, or "{window} · {scope}" for a model-specific window; the
 * reset cell is empty without a reset time.
 */
export function windowRow(w: UsageWindow | ClaudeUsageWindow, index: number, now: number = Date.now(), display: UsageDisplay = 'remaining'): string {
  const duration = w.windowMinutes ? formatDuration(w.windowMinutes) : `#${index + 1}`;
  const scope = 'scope' in w ? w.scope : undefined;
  const name = scope ? t('status.scopedWindow', { window: duration, scope }) : duration;
  const shown = shownPercent(w, display);
  const exhausted = Number((100 - w.usedPercent).toFixed(2)) <= 0;
  const percent = exhausted ? `${shown}% ${icon('warning')} ${escapeHtml(t('status.exhausted'))}` : `${shown}%`;
  const reset = w.resetsAt !== undefined ? `${icon('clock')} ${escapeHtml(relativeReset(w.resetsAt, now))}` : '';
  return `<tr><td>${escapeHtml(name)}</td><td>${usageBar(shown)}</td><td align="right">${percent}</td><td align="right">${reset}</td></tr>`;
}

/** A refresh icon link running one of PlanSwap's own refresh commands; the hover title is our own localized text. */
export function refreshLink(command: string): string {
  return `<a href="command:${command}" title="${escapeHtml(t('status.refreshUsage'))}">${icon('refresh')}</a>`;
}

/**
 * All products as one HTML table (MarkdownString.supportHtml), so the bars, percentages and reset times of every product
 * share the same columns. Each product is a section between full-width rule rows (an <hr> in a cell: the only line the
 * hover sanitizer lets through, since border attributes, fieldset and style on cells are removed): a bold product-name
 * row, then a header row whose email spans the name, bar and percentage columns (colspan, which markdown tables lack),
 * so it cannot widen the name column, with the plan and the refresh link in the right-aligned last column. Then one row
 * per usage window and one full-width row per status line. Kept on one line: a blank line would end the HTML block.
 * Text from outside is escaped here or before.
 */
export interface TableBlock { product: string; identity: string; plan?: string; refresh?: string; rows: readonly string[]; notes: readonly string[] }
export function usageTable(blocks: readonly TableBlock[]): string {
  if (!blocks.length) return '';
  const rule = '<tr><td colspan="4"><hr></td></tr>';
  const rows = blocks.flatMap((block) => {
    const tail = [block.plan ? escapeHtml(block.plan) : '', block.refresh ?? ''].filter(Boolean).join(' ');
    return [
      rule,
      `<tr><td colspan="4"><strong>${escapeHtml(block.product)}</strong></td></tr>`,
      `<tr><td colspan="3">${escapeHtml(block.identity)}</td><td align="right">${tail}</td></tr>`,
      ...block.rows,
      ...block.notes.map((note) => `<tr><td colspan="4">${note}</td></tr>`),
    ];
  });
  return `<table>${rows.join('')}${rule}</table>`;
}

const italic = (text: string): string => `<em>${escapeHtml(text)}</em>`;

/** Shortest windows first; windows without a duration keep their order after the others. */
function byDuration<W extends { windowMinutes?: number }>(windows: readonly W[]): W[] {
  return windows.map((w, i) => ({ w, i })).sort((x, y) => (x.w.windowMinutes ?? Infinity) - (y.w.windowMinutes ?? Infinity) || x.i - y.i).map(({ w }) => w);
}

/** What a product block shows below its first line: window table rows and short italic status lines (already markdown). */
export interface UsageParts { rows: string[]; notes: string[] }

/**
 * The Codex observation as far as it may still be shown: undefined when older than 24 hours or dated more than two
 * minutes ahead; windows past their reset dropped (usageAsOf, with a limitReached that ended with them).
 */
export function liveCodexUsage(usage: CodexUsage, now: number = Date.now()): CodexUsage | undefined {
  const age = now - usage.checkedAt;
  if (age >= USAGE_HISTORY_MAX_AGE_MS || age < -FUTURE_TOLERANCE_MS) return undefined;
  return usageAsOf(usage, now);
}

/** Windows of the effective Codex account that may be shown, or undefined (no state, a failure, a stale observation). */
function codexWindows(state: CodexUsageState | undefined, now: number): UsageWindow[] | undefined {
  const r = state?.result;
  return r?.ok ? liveCodexUsage(r.usage, now)?.windows : undefined;
}

/**
 * Table rows and status lines for the effective Codex account's usage limits; empty when there is nothing to say (signed
 * out). Rows: the live windows sorted by duration. Notes (italic): limit reached, a failure other than notLoggedIn,
 * then "checking" while a query runs.
 */
export function codexUsageParts(state: CodexUsageState | undefined, now: number = Date.now(), display: UsageDisplay = 'remaining'): UsageParts {
  const parts: UsageParts = { rows: [], notes: [] };
  if (!state) return parts;
  const r = state.result;
  if (r?.ok) {
    const usage = liveCodexUsage(r.usage, now);
    if (usage) {
      parts.rows.push(...byDuration(usage.windows).map((w, i) => windowRow(w, i, now, display)));
      if (usage.limitReached) parts.notes.push(`<em>${icon('warning')} ${escapeHtml(t('status.usageReached'))}</em>`);
    }
  } else if (r && r.reason !== 'notLoggedIn') {
    parts.notes.push(italic(t('status.usageFailedShort')));
  }
  if (state.checking) parts.notes.push(italic(t('status.usageChecking')));
  return parts;
}

/**
 * Table rows and status lines for the current Claude account: the general windows sorted by duration (model-specific
 * ones are never shown here), then the refresh state of that directory: "checking", else a failure recorded for `dir`
 * (a failure of another directory is not shown; a CLI too old for the query is named, other failures are not).
 */
export function claudeUsageParts(
  usage: ClaudeUsage | undefined, state: ClaudeUsageState | undefined, dir: string, now: number = Date.now(),
  display: UsageDisplay = 'remaining',
): UsageParts {
  const parts: UsageParts = { rows: [], notes: [] };
  if (usage) {
    parts.rows.push(...byDuration(usage.windows.filter((w) => !w.scope)).map((w, i) => windowRow(w, i, now, display)));
  }
  if (state?.checking) parts.notes.push(italic(t('status.usageChecking')));
  else if (state?.failure && samePath(state.failure.dir, dir)) {
    // Only this failure needs an action from the user, and it stops the automatic checks
    parts.notes.push(italic(t(state.failure.reason === 'cliOutdated' ? 'status.claudeUsageCliOutdated' : 'status.usageFailedShort')));
  }
  return parts;
}

/**
 * The localized plain text of a failed Claude usage query, used by the refresh-all warning; hasUsage: whether older
 * values are still shown. `failed` without detail gives the unknown-error text.
 */
export function claudeUsageFailureText(failure: { reason: ClaudeUsageFailure; detail?: string }, hasUsage: boolean): string {
  // Without values to show (too old, or all reset), "could not be refreshed" must not point at shown values
  return failure.reason === 'failed' && !failure.detail ? t('status.usageUnknownError', { detail: '' })
    : failure.reason === 'notRefreshed' && !hasUsage ? t('status.claudeUsageRefreshFailed')
      : t(CLAUDE_USAGE_FAILURE_MESSAGES[failure.reason], { detail: failure.detail ?? '' });
}

/**
 * Localized plain text of one failed Codex query, used by the refresh-all warning: notLoggedIn / authExpired / cliMissing /
 * timeout have their own text; other reasons give the generic failure with the detail (or the reason), and `failed`
 * without detail the unknown-error text.
 */
export function codexUsageFailureText(failure: { reason: UsageFailure; detail?: string }): string {
  const key = CODEX_USAGE_FAILURE_MESSAGES[failure.reason];
  if (key) return t(key);
  // A response discarded because the sign-in changed while the query ran
  if (failure.reason === 'failed' && failure.detail === 'discarded') return t('status.codexUsageDiscarded');
  return failure.detail || failure.reason !== 'failed' ? t('status.usageFailed', { detail: failure.detail ?? failure.reason })
    : t('status.usageUnknownError', { detail: '' });
}

interface Block {
  // Heading line: the product name (Claude / Codex, not localized, as in the status bar text)
  product: string;
  // Next line: the email, or its fallback
  identity: string;
  // Shown at the right end of the first line; absent for no plan (and for the Codex API key mode, where identity says it)
  plan?: string;
  // Refresh command linked after the plan; absent when the product shows no usage
  refresh?: string;
  usage: UsageParts;
}

/** One product of the status bar text: name, the shown percentage and, when it is not the short window's, that window's duration. */
export interface Product { product: string; percent?: number; window?: string }
// The lowest remaining percentage among the general windows (model-specific ones never count)
function candidatesOf(windows: ReadonlyArray<UsageWindow | ClaudeUsageWindow>): number[] {
  return windows.flatMap((w) => ('scope' in w && w.scope) ? [] : [unroundedRemainingOf(w)]);
}

/**
 * The PlanSwap status bar item; a click opens the PlanSwap view. Display and shared color settings (statusBarSettings)
 * apply on every update, and a change of any of them updates at once: enabled off hides the item, products leaves a vendor out of the text, tooltip and background,
 * usageWarningThreshold / usageErrorThreshold pick the background, and an alignment change replaces the item (a status bar item's side is fixed).
 * planswap.usageDisplay (usageDisplay) picks whether the text, bars and percentages show what is left or what is used;
 * the background always follows what is left.
 *
 * A selected vendor follows the sidebar visibility rule; no network access or sign-in is needed, and with neither vendor the item is
 * hidden. Without a Codex store (initialization failed) only Claude is shown. Registered rows are matched with
 * findSameDir, so another spelling of a folder keeps its registered label. Codex identity comes from effectiveDir(),
 * never from the pending selection.
 *
 * Text: `$(dashboard)` + statusText; a product's part (productPart) comes from the Claude cache (subscription
 * sign-in only; readClaudeUsage yields nothing for a cache attributed to another sign-in) or from the live Codex result
 * (signed in, not API key, not codexRunsInWsl()). The background follows the lowest remaining percentage over the
 * general windows of both products (never model-specific ones).
 *
 * Tooltip: one usageTable with one block per vendor, each headed by its product name between rules. Identity is the email
 * unless planswap.sidebar.showEmail is off; a current Claude API card shows "<label> (<service label>)", no plan and no usage;
 * with email hidden or absent, a Codex API key account shows
 * "API key" (and no plan), another signed-in account its label, a signed-out one "Not logged in". Codex notes in order:
 * the pending selection (only while switching is enabled and the selected and effective directories differ; an
 * unreadable switching configuration shows none), the run-in-WSL note (instead of usage), then codexUsageParts. A
 * vendor's refresh link appears only when it shows usage and its usage state is set.
 */
export class StatusBar implements vscode.Disposable {
  private alignment = statusBarSettings().alignment;
  private item = createItem(this.alignment);
  private readonly settingsListener = vscode.workspace.onDidChangeConfiguration((e) => {
    if (e.affectsConfiguration('planswap.statusBar') || usageColorsChanged(e) || e.affectsConfiguration('planswap.usageDisplay')
      || e.affectsConfiguration('planswap.sidebar.showEmail')) this.update();
  });
  private codexUsage: CodexUsageState | undefined;
  private claudeUsage: ClaudeUsageState | undefined;
  private claudeSubscriptionUnavailable: (dir: string) => boolean = () => false;

  setClaudeSubscriptionUnavailable(read: (dir: string) => boolean): void {
    this.claudeSubscriptionUnavailable = read;
  }

  constructor(
    private readonly store: AccountStore,
    private readonly labels: LabelStore,
    private readonly codex?: { store: CodexAccountStore; labels: LabelStore },
    private readonly visible = productVisibility(store, codex?.store).visible,
  ) {
    this.update();
  }

  /** Usage limits of the effective Codex account, kept by CodexUsageMonitor; undefined hides the section. */
  setCodexUsage(state: CodexUsageState | undefined): void {
    this.codexUsage = state;
    this.update();
  }

  /** Refresh state of the current Claude account's usage, kept by ClaudeUsageMonitor; undefined hides its status lines. */
  setClaudeUsage(state: ClaudeUsageState | undefined): void {
    this.claudeUsage = state;
    this.update();
  }

  update(): void {
    const settings = statusBarSettings();
    const display = usageDisplay();
    const showEmail = vscode.workspace.getConfiguration('planswap').get<boolean>('sidebar.showEmail', true);
    if (settings.alignment !== this.alignment) {
      this.item.dispose();
      this.alignment = settings.alignment;
      this.item = createItem(this.alignment);
    }
    if (!settings.enabled) {
      this.item.hide();
      return;
    }
    const now = Date.now();
    const products: Product[] = [];
    const blocks: Block[] = [];
    const candidates: number[] = [];
    const dir = currentDir();
    const explicit = isExplicitConfigDir(dir);
    if (settings.claude && this.visible('claude')) {
      const account = sameDirAccount(this.store.all(), dir);
      const label = labelFor(account ? account.name : EXTERNAL_NAME, this.labels);
      // An API card shows its label and service instead of a sign-in, and no usage (its info file is not read)
      const card = readClaudeProviderInfo(dir);
      const info = card ? { loggedIn: false } as ReturnType<typeof readAccountInfo> : readAccountInfo(dir, explicit);
      // Usage limits exist only for a subscription sign-in (oauthAccount); signed-out accounts show none
      const showUsage = info.identity !== undefined;
      const usage = showUsage && !this.claudeSubscriptionUnavailable(dir) ? readClaudeUsage(dir, explicit) : undefined;
      products.push(productPart('Claude', usage?.windows, display, settings));
      if (usage) candidates.push(...candidatesOf(usage.windows));
      blocks.push({
        product: 'Claude',
        identity: card ? `${label} (${claudeProviderLabel(card.provider, t('claude.provider.customLabel'))})`
          : (showEmail ? info.email : undefined) ?? (info.loggedIn ? label : t('common.notLoggedIn')),
        plan: info.plan,
        refresh: showUsage && this.claudeUsage !== undefined ? CLAUDE_REFRESH_USAGE_COMMAND : undefined,
        usage: showUsage ? claudeUsageParts(usage, this.claudeUsage, dir, now, display) : { rows: [], notes: [] },
      });
    }
    const codexDir = effectiveDir();
    if (this.codex && settings.codex && this.visible('codex')) {
      const all = this.codex.store.all();
      const account = sameDirAccount(all, codexDir);
      const label = labelFor(account ? account.name : EXTERNAL_NAME, this.codex.labels);
      const provider = readProviderInfo(codexDir);
      // macOS: a sign-in kept in the Keychain is unknown to auth.json; as on the panel, the note stands in for it
      const keychain = !provider && usesKeychainStore(codexDir);
      const info = provider ? { loggedIn: provider.configured, plan: providerLabel(provider.provider), email: undefined }
        : keychain ? { loggedIn: true, plan: undefined, email: undefined } : readCodexAccountInfo(codexDir);
      const apiKey = provider !== undefined || info.plan === 'API key';
      const usage: UsageParts = { rows: [], notes: [] };
      const selected = readSelectedDir() ?? codexDefaultDir();
      // A selection is only pending while PlanSwap manages CODEX_HOME (as on the panel, an unreadable rc file counts as
      // not enabled)
      if (codexSwitchingEnabled() && findSameDir([selected], codexDir) !== 0) {
        const pendingAccount = sameDirAccount(all, selected);
        const pending = pendingAccount ? labelFor(pendingAccount.name, this.codex.labels) : selected;
        usage.notes.push(italic(t('status.codexPending', { label: pending })));
      }
      // Codex run inside WSL by a Windows editor uses another home: its limits are not this account's
      const inWsl = codexRunsInWsl();
      const showUsage = !inWsl && !apiKey && !keychain && info.loggedIn;
      if (inWsl) usage.notes.push(italic(t('status.codexRunsInWsl')));
      if (keychain) usage.notes.push(italic(t('codex.mac.keychainStore')));
      let part: Product = { product: 'Codex' };
      if (showUsage) {
        const shown = codexUsageParts(this.codexUsage, now, display);
        usage.rows.push(...shown.rows);
        usage.notes.push(...shown.notes);
        const windows = codexWindows(this.codexUsage, now);
        part = productPart('Codex', windows, display, settings);
        if (windows) candidates.push(...candidatesOf(windows));
      }
      products.push(part);
      blocks.push({
        product: 'Codex',
        identity: provider ? `${label} (${providerLabel(provider.provider)})` : apiKey ? 'API key' : (showEmail ? info.email : undefined) ?? (info.loggedIn ? label : t('common.notLoggedIn')),
        plan: apiKey ? undefined : info.plan,
        refresh: showUsage && this.codexUsage !== undefined ? REFRESH_USAGE_COMMAND : undefined,
        usage,
      });
    }
    // The color follows the window that runs out first over both products; a product's text states that window once it is low
    const background = backgroundIdFor(candidates.length ? Math.min(...candidates) : undefined, settings);
    this.item.text = products.length ? `$(dashboard) ${statusText(products)}` : '';
    this.item.accessibilityInformation = products.length ? { label: statusAccessibilityLabel(products, display), role: 'button' } : undefined;
    this.item.backgroundColor = background ? new vscode.ThemeColor(background) : undefined;
    this.item.tooltip = buildTooltip(blocks);
    if (products.length) this.item.show();
    else this.item.hide();
  }

  dispose(): void {
    this.settingsListener.dispose();
    this.item.dispose();
  }
}

// A new PlanSwap item on the given side; a click opens the PlanSwap view
function createItem(alignment: StatusBarSettings['alignment']): vscode.StatusBarItem {
  const item = vscode.window.createStatusBarItem(alignment === 'left' ? vscode.StatusBarAlignment.Left : vscode.StatusBarAlignment.Right);
  item.command = 'workbench.view.extension.planswap';
  item.name = 'PlanSwap';
  return item;
}

// The registered account of dir, matched like the panel rows (another spelling of the folder counts as the same)
function sameDirAccount<T extends { dir: string }>(accounts: T[], dir: string): T | undefined {
  return accounts[findSameDir(accounts.map((a) => a.dir), dir)];
}

function codexSwitchingEnabled(): boolean {
  try {
    return isEnabled();
  } catch {
    return false;
  }
}

// Everything from outside (labels, emails, plans, model names) is escaped by escapeHtml when the block is assembled, so
// only our own markup (the table, emphasis, bars, codicons, the refresh links) can act as HTML. Only the two
// single-account refresh commands are trusted (isTrusted.enabledCommands).
function buildTooltip(blocks: Block[]): vscode.MarkdownString {
  const md = new vscode.MarkdownString();
  md.supportHtml = true;
  md.isTrusted = { enabledCommands: [CLAUDE_REFRESH_USAGE_COMMAND, REFRESH_USAGE_COMMAND] };
  md.appendMarkdown(usageTable(blocks.map((block) => ({
    product: block.product, identity: block.identity, plan: block.plan, refresh: block.refresh && refreshLink(block.refresh), rows: block.usage.rows, notes: block.usage.notes,
  }))));
  return md;
}
