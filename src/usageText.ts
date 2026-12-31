// Usage texts and refresh command names shared by the status bar, the toolbar tools and the usage orchestration: durations,
// relative reset times, the texts of failed queries, and whether a Codex observation may still be shown. No runtime
// vscode import.
import type { ClaudeUsageFailure } from './claudeUsage';
import { usageAsOf, type CodexUsage, type UsageFailure } from './codex/codexUsage';
import { USAGE_HISTORY_MAX_AGE_MS } from './codex/codexUsageHistory';
import { getLocale, LOCALE_INFO, t, type MessageKey } from './i18n';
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

/**
 * The Codex observation as far as it may still be shown: undefined when older than 24 hours or dated more than two
 * minutes ahead; windows past their reset dropped (usageAsOf, with a limitReached that ended with them).
 */
export function liveCodexUsage(usage: CodexUsage, now: number = Date.now()): CodexUsage | undefined {
  const age = now - usage.checkedAt;
  if (age >= USAGE_HISTORY_MAX_AGE_MS || age < -FUTURE_TOLERANCE_MS) return undefined;
  return usageAsOf(usage, now);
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
