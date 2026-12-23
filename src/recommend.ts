// Account recommendation: which registered account of a page to suggest when the current one runs low, the
// per-account "excluded from recommendations" marks and the closed recommendation card. Pure ranking over the rows the panel already shows (no new data,
// no vscode import); the Webview only renders the result.
import type { StateMemento } from './fileState';
import type { AccountView } from './protocol';

type UsageWindow = NonNullable<AccountView['usage']>['windows'][number];

/**
 * Lowest unrounded remaining percentage of the general (non model-specific) windows of a usage observation;
 * undefined without a general window. Model-specific windows never count: PlanSwap does
 * not know which model the user will use next.
 */
export function lowestRemaining(usage: AccountView['usage']): number | undefined {
  const general = (usage?.windows ?? []).filter((w: UsageWindow) => !w.scope);
  if (general.length === 0) return undefined;
  return Math.min(...general.map((w) => 100 - w.usedPercent));
}

/**
 * The directory of the account to recommend, or undefined. A recommendation is made only while the current row's
 * lowest general window is at or below recommendationThreshold; without a current observation
 * nothing is low, so nothing is recommended. Candidates are the registered rows (never the external directory) that
 * are not excluded, not already selected (Codex, pending restart) and have a general window observation with nothing
 * used up (lowest remaining > 0, no limitReached). The candidate with the highest lowest-remaining wins, a fresher
 * observation (checkedAt) breaking ties, and only when it is strictly better than the current account; so the current
 * account is never recommended. identityOf (in-memory comparison key, as for the duplicate sign-in warning): a row signed
 * in to the current row's identity is never recommended, since switching to it gives no separate limits.
 */
export function recommend(rows: readonly AccountView[], recommendationThreshold: number, identityOf?: (dir: string) => string | undefined): string | undefined {
  const current = rows.find((r) => r.isCurrent);
  if (current?.provider) return undefined;
  const currentLowest = lowestRemaining(current?.usage);
  if (currentLowest === undefined || currentLowest > recommendationThreshold) return undefined;
  let best: { dir: string; lowest: number; checkedAt: number } | undefined;
  let currentIdentity: string | undefined | null = null;
  for (const row of rows) {
    if (row.provider || row.kind === 'external' || row.isCurrent || row.isSelected || row.recommendExcluded || row.subscriptionUnavailable || row.usage?.limitReached) continue;
    const lowest = lowestRemaining(row.usage);
    if (lowest === undefined || lowest <= 0 || lowest <= currentLowest) continue;
    if (identityOf) {
      if (currentIdentity === null) currentIdentity = identityOf(current!.dir);
      if (currentIdentity !== undefined && identityOf(row.dir) === currentIdentity) continue;
    }
    const checkedAt = row.usage!.checkedAt;
    if (!best || lowest > best.lowest || (lowest === best.lowest && checkedAt > best.checkedAt)) best = { dir: row.dir, lowest, checkedAt };
  }
  return best?.dir;
}

// Stored under state[key]: the names of the accounts excluded from recommendations
export class RecommendExclusions {
  constructor(
    private readonly state: StateMemento,
    private readonly key: 'claude.recommendExcluded' | 'codex.recommendExcluded',
  ) {}

  has(name: string): boolean {
    return this.read().includes(name);
  }

  /** Adds or removes the name; nothing is written when the mark is already as asked, and the entry is dropped from
   *  the state when the list becomes empty */
  async set(name: string, excluded: boolean): Promise<void> {
    if (this.read().includes(name) === excluded) return;
    // Under the lock, so another window's change meanwhile is kept
    await this.state.updateWith<unknown>(this.key, (value) => {
      const current = this.read();
      if (current.includes(name) === excluded) return value;
      const names = current.filter((n) => n !== name);
      if (excluded) names.push(name);
      return names.length ? names : undefined;
    });
  }

  /** Called when an account is deleted */
  async remove(name: string): Promise<void> {
    await this.set(name, false);
  }

  private read(): string[] {
    const value = this.state.get<unknown>(this.key);
    return Array.isArray(value) ? value.filter((n): n is string => typeof n === 'string') : [];
  }
}

interface Dismissal { current: string; recommended: string }

// Stored under state[key]: the recommendation card the user closed, as the current and the recommended account's
// directories. The card stays hidden while that same pair comes up again (in any window), and the entry is dropped once
// that current account is observed above the threshold, so a later drop shows the card again. A different current or
// recommended account is a new situation and shows the card; only the last closed card is remembered.
export class RecommendDismissals {
  constructor(
    private readonly state: StateMemento,
    private readonly key: 'claude.recommendDismissed' | 'codex.recommendDismissed',
  ) {}

  /** Whether a closed card is remembered */
  get active(): boolean {
    return this.read() !== undefined;
  }

  hides(current: string, recommended: string): boolean {
    const d = this.read();
    return d !== undefined && d.current === current && d.recommended === recommended;
  }

  async dismiss(current: string, recommended: string): Promise<void> {
    if (this.hides(current, recommended)) return;
    await this.state.update(this.key, { current, recommended } satisfies Dismissal);
  }

  /** Drops the entry once its current account's lowest general window is observed above recommendationThreshold;
   *  nothing is written otherwise */
  async releaseRecovered(rows: readonly AccountView[], recommendationThreshold: number): Promise<void> {
    const d = this.read();
    if (!d) return;
    const lowest = lowestRemaining(rows.find((r) => r.dir === d.current)?.usage);
    if (lowest === undefined || lowest <= recommendationThreshold) return;
    await this.state.updateWith<unknown>(this.key, (value) => (JSON.stringify(value) === JSON.stringify(d) ? undefined : value));
  }

  private read(): Dismissal | undefined {
    const value = this.state.get<unknown>(this.key);
    if (typeof value !== 'object' || value === null) return undefined;
    const { current, recommended } = value as Record<string, unknown>;
    return typeof current === 'string' && typeof recommended === 'string' ? { current, recommended } : undefined;
  }
}
