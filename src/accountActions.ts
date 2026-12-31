// The account operations the Claude and the Codex command modules carry out the same way: rename, the API card model
// list and edit, linking to the default account and back, and removal. The order of the guards, prompts and writes is
// here once; what differs per vendor (which accounts count as in use, the texts, the conversions, the deletion) comes in
// as AccountActionDeps. src/commands.ts and src/codex/codexCommands.ts create one set each and pass it on to
// panelMessages.handleAccountMessage and their Command Palette entries.
import * as vscode from 'vscode';
import { sharedFlag, type AccountsPanel } from './accountsPanel';
import { checkBaseUrl, ProviderConfigError, type ProviderErrorCode } from './apiCards';
import { joinSentences, t } from './i18n';
import { labelFor, type LabelStore } from './labels';
import { askCopyFallback } from './linkPolicy';
import type { AccountRef } from './panelMessages';
import { samePath } from './paths';
import { errText } from './platform';
import type { PanelMode } from './protocol';
import { ModelListError } from './providerModels';
import type { RecommendExclusions } from './recommend';
import type { LinkOptions, MigrateReport } from './shareLinks';
import { describeShareReport } from './shareReport';

export interface CardFields { service?: string; model: string; key: string; baseUrl?: string }

/** The vendor's API cards; S is its service id */
export interface CardOps<S extends string> {
  /** Whether the directory is an API card (hasClaudeProviderMarker / preserveProviderConfig) */
  isCard(dir: string): boolean;
  isService(value: string): value is S;
  /** The preset endpoint, and the fixed model list of a service that has one */
  info(service: S): { baseUrl?: string; fixedModels?: readonly string[] };
  fetchModels(service: S, baseUrl: string, key: string): Promise<string[]>;
  cacheModels?(service: S, models: string[]): Promise<void>;
  errorText(code: ProviderErrorCode): string;
  /** The card's saved key; throws ProviderConfigError */
  readKey(dir: string): string;
  readEditState(dir: string): { service: S; hasKey: boolean; revision: string };
  /** Writes the trimmed form fields; key '' keeps the saved key. Throws ProviderConfigError */
  edit(dir: string, fields: CardFields & { service: S | undefined }, before: { service: S; revision: string }): void;
}

export interface AccountActionDeps<A extends AccountRef, S extends string> {
  mode: PanelMode;
  vendor: 'Claude' | 'Codex';
  defaultName: string;
  panel: AccountsPanel;
  store: { all(): A[]; find(name: string): A | undefined; remove(name: string): Promise<void>; unignore(dir: string): Promise<void> };
  labels: LabelStore;
  exclusions?: RecommendExclusions;
  /** Re-renders what shows the accounts */
  refresh(): void;
  cards: CardOps<S>;
  /** Whether a card's configuration can be used; shows why not. Accounts that are no card are always ready */
  ready(account: A): boolean;
  isShared(dir: string): boolean;
  /** Whether the account is the one in use (or selected), also under another spelling of its directory */
  inUse(account: A): boolean;
  busy(account: A): boolean;
  busyText(account: A, label: string): string;
  /** Passed to the linking step, which ORs it with its own process check */
  linkBusy(account: A): () => boolean;
  /** The modal text of a conversion */
  confirmText(action: 'share' | 'unshare', account: A, params: { label: string; dir: string }): string;
  share(account: A, label: string, options: LinkOptions): MigrateReport;
  unshare(account: A): { removed: string[]; copied: string[]; skipped?: Array<{ file: string; reason: string }> };
  removal: {
    /** Why an account in use cannot be removed; undefined when it is not in use */
    inUseText(account: A, label: string): string | undefined;
    confirmText(label: string): string;
    /** The detail of the delete-directory modal */
    detail(shared: boolean): string;
    /** Runs right before the deletion; false keeps the directory */
    beforeDelete?(account: A, label: string): Promise<boolean>;
    deleteDir(dir: string): Promise<void>;
  };
}

export interface AccountActions<A extends AccountRef> {
  rename(dir: string, label: string): Promise<string | undefined>;
  listProviderModels(msg: { service: string; baseUrl?: string; key: string; dir?: string }): Promise<{ models?: string[]; error?: string }>;
  saveProvider(account: A, msg: CardFields): Promise<string | undefined>;
  shareAccount(account: A): Promise<void>;
  unshareAccount(account: A): Promise<void>;
  removeAccount(account: A, confirmed: boolean): Promise<void>;
}

/**
 * - rename: named rows only; a label equal to the name clears the alias. Returns the localized refusal.
 * - listProviderModels: a fixed list, otherwise the list of the form's endpoint with the key typed in the form, or the
 *   saved key of the card being edited (dir) when none was typed. Errors name only the status or the cause.
 * - saveProvider: the edit form's values, written with a fresh revision; errors carry no configuration text.
 * - shareAccount / unshareAccount: never the default account; an account in use is refused before the modal, and in-use
 *   and busy state are checked again after it. Share then asks askCopyFallback, which can show another modal, and checks
 *   registration, in-use and busy state once more.
 * - removeAccount: an account in use or busy is refused before the first confirmation and after every modal. The alias
 *   and the recommendation mark go with the account; the directory is deleted only after its own confirmation, and is
 *   then no longer ignored. confirmed: the panel already asked inline; Command Palette entries get a modal.
 */
export function createAccountActions<A extends AccountRef, S extends string>(deps: AccountActionDeps<A, S>): AccountActions<A> {
  const { mode, panel, store, labels, cards, removal } = deps;
  const labelOf = (a: A): string => labelFor(a.name, labels);
  const warn = (text: string): void => void vscode.window.showWarningMessage(text);
  const codeOf = (err: unknown, fallback: ProviderErrorCode): ProviderErrorCode => (err instanceof ProviderConfigError ? err.code : fallback);
  const registered = (a: A): boolean => {
    const found = store.find(a.name);
    return !!found && samePath(found.dir, a.dir);
  };

  // Refuses a conversion of an account in use or, once the user confirmed, of a busy one
  const refused = (action: 'share' | 'unshare', account: A, checkBusy: boolean): boolean => {
    if (deps.inUse(account)) {
      warn(t(`${action}.current`, { label: labelOf(account) }));
      return true;
    }
    if (checkBusy && deps.busy(account)) {
      warn(deps.busyText(account, labelOf(account)));
      return true;
    }
    return false;
  };
  const confirmed = async (action: 'share' | 'unshare', account: A): Promise<boolean> => {
    const ok = t(`${action}.confirmButton`);
    return await vscode.window.showWarningMessage(deps.confirmText(action, account, { label: labelOf(account), dir: account.dir }), { modal: true }, ok) === ok;
  };

  return {
    async rename(dir, label) {
      const account = panel.resolve(mode, dir);
      if (!account || account.kind !== 'named') return undefined;
      const existing = store.all().map((a) => ({ name: a.name, label: labelOf(a) }));
      const error = labels.validate(label, account.name, existing);
      if (error) return error;
      const value = label.trim();
      await labels.set(account.name, value === account.name ? undefined : value);
      deps.refresh();
      return undefined;
    },

    async listProviderModels(msg) {
      const { service } = msg;
      if (!cards.isService(service)) return { error: cards.errorText('format') };
      const info = cards.info(service);
      if (info.fixedModels) return { models: [...info.fixedModels] };
      let baseUrl: string;
      let key = msg.key.trim();
      try {
        baseUrl = checkBaseUrl(msg.baseUrl?.trim() || info.baseUrl);
        if (!key && msg.dir) {
          // A saved key goes only to its own card's service; another service is asked with the typed key alone. A
          // changed endpoint is the user's choice: it gets the saved key, and the edit form says so
          const card = panel.resolve(mode, msg.dir);
          if (card?.kind === 'named' && cards.isCard(card.dir)) {
            const saved = cards.readEditState(card.dir);
            if (saved.hasKey && saved.service === service) key = cards.readKey(card.dir);
          }
        }
      } catch (err) {
        return { error: cards.errorText(codeOf(err, 'file')) };
      }
      if (/\s|[\x00-\x1f\x7f]/u.test(key)) return { error: cards.errorText('key') };
      try {
        const models = await cards.fetchModels(service, baseUrl, key);
        // A preset's list at its own endpoint is the service's list: keep it for the next form
        if (service !== 'custom' && baseUrl === info.baseUrl) {
          void cards.cacheModels?.(service, models).then(() => panel.refresh()).catch(() => undefined);
        }
        return { models };
      } catch (err) {
        const e = err instanceof ModelListError ? err : new ModelListError('network');
        return { error: e.code === 'http' ? t('codex.provider.modelsHttp', { status: e.status ?? 0 }) : t(e.code === 'format' ? 'codex.provider.modelsFormat' : 'codex.provider.modelsNetwork') };
      }
    },

    async saveProvider(account, msg) {
      try {
        const { service } = msg;
        if (service !== undefined && !cards.isService(service)) return cards.errorText('format');
        const before = cards.readEditState(account.dir);
        if (!registered(account)) return cards.errorText('changed');
        cards.edit(account.dir, { service, model: msg.model.trim(), key: msg.key.trim(), baseUrl: msg.baseUrl?.trim() }, before);
        return undefined;
      } catch (err) {
        return joinSentences(t('codex.provider.editFailed'), cards.errorText(codeOf(err, 'write')));
      } finally {
        deps.refresh();
      }
    },

    async shareAccount(account) {
      if (account.name === deps.defaultName || deps.isShared(account.dir)) return;
      if (!deps.ready(account) || refused('share', account, false)) return;
      // Re-checked after the modal: another window may have switched to the account meanwhile
      if (!await confirmed('share', account) || refused('share', account, true)) return;
      const linkOptions = await askCopyFallback(account.dir, deps.vendor);
      // The Windows fallback can show another modal; every account guard must hold after it too
      if (!registered(account)) {
        deps.refresh();
        return;
      }
      if (refused('share', account, true)) return;
      try {
        if (!deps.ready(account)) return;
        const report = deps.share(account, labelOf(account), { ...linkOptions, busy: deps.linkBusy(account) });
        void vscode.window.showInformationMessage(t(deps.isShared(account.dir) ? 'share.done' : 'share.incomplete', { label: labelOf(account), summary: describeShareReport(report) || t('share.nothingElse') }));
      } catch (err) {
        void vscode.window.showErrorMessage(t('share.failed', { label: labelOf(account), error: errText(err) }));
      }
      deps.refresh();
    },

    async unshareAccount(account) {
      if (account.name === deps.defaultName || !deps.isShared(account.dir)) return;
      if (!deps.ready(account) || refused('unshare', account, false)) return;
      if (!await confirmed('unshare', account) || refused('unshare', account, true)) return;
      try {
        if (!deps.ready(account)) return;
        const r = deps.unshare(account);
        const done = t('unshare.done', { label: labelOf(account), removed: r.removed.length, copied: r.copied.join(', ') || t('unshare.nothingCopied') });
        const skipped = r.skipped?.length ? [t('unshare.skipped', { list: r.skipped.map((s) => `${s.file} (${s.reason})`).join(', ') })] : [];
        void vscode.window.showInformationMessage(joinSentences(done, ...skipped));
      } catch (err) {
        void vscode.window.showErrorMessage(t('unshare.failed', { label: labelOf(account), error: errText(err) }));
      }
      deps.refresh();
    },

    async removeAccount(account, alreadyConfirmed) {
      if (account.name === deps.defaultName || !store.find(account.name)) return;
      // Capture the display name before its alias is cleared, so the prompts below still show it
      const label = labelOf(account);
      // Re-checked after every modal: another window may have switched to the account, or a process or terminal of it
      // started meanwhile, which would keep writing into the directory offered for deletion
      const blocked = (): boolean => {
        const reason = removal.inUseText(account, label) ?? (deps.busy(account) ? deps.busyText(account, label) : undefined);
        if (reason !== undefined) warn(reason);
        return reason !== undefined;
      };
      if (blocked()) return;
      if (!alreadyConfirmed) {
        const deleteLabel = t('common.delete');
        const ok = await vscode.window.showWarningMessage(removal.confirmText(label), { modal: true }, deleteLabel);
        if (ok !== deleteLabel || blocked()) return;
      }

      const shared = sharedFlag(() => deps.isShared(account.dir)) === true;
      await store.remove(account.name);
      await labels.remove(account.name);
      await deps.exclusions?.remove(account.name);
      deps.refresh();

      const deleteDirLabel = t('common.deleteDir');
      const delDir = await vscode.window.showWarningMessage(
        t('account.removeDirPrompt', { label, dir: account.dir }),
        { modal: true, detail: removal.detail(shared) },
        deleteDirLabel,
      );
      if (delDir !== deleteDirLabel || blocked()) return;
      if (removal.beforeDelete && (!await removal.beforeDelete(account, label) || blocked())) return;
      try {
        await removal.deleteDir(account.dir);
        // The directory is gone; stop ignoring it so a recreated directory is auto-discovered again
        await store.unignore(account.dir);
      } catch (err) {
        void vscode.window.showErrorMessage(t('account.deleteDirFailed', { error: errText(err) }));
      }
    },
  };
}
