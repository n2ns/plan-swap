// The agy tab wiring: tab visibility, rows, usage attribution and panel messages, with a fake panel, an in-memory
// sign-in store, fake usage queries and a temporary HOME
import { after, afterEach, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import * as vscode from 'vscode';
import { AgyAccounts, accountName, agyAccountsRoot } from '../src/agy/agyAccounts';
import { registerAgy, type AgyDeps } from '../src/agy/agyCommands';
import type { AgyErrorCode, LiveStore } from '../src/agy/agyLogin';
import type { AgyUsageResult } from '../src/agy/agyUsage';
import type { AccountsPanel, PanelSource } from '../src/accountsPanel';
import { applySidebarDisplay, checkMessage } from '../src/accountsPanel';
import { LabelStore } from '../src/labels';
import type { AccountView, FromWebview, ToWebview } from '../src/protocol';
import { MemoryMemento, makeTempHome, type TempHome } from './helpers';
import { commands as stubCommands, window, type StubTerminal } from './stubs/vscode';

const doc = (email: string, refresh: string) => ({ token: { access_token: `access-${refresh}`, refresh_token: refresh }, auth_method: 'consumer', id_token_email: email });

class MemoryStore implements LiveStore {
  readonly kind = 'keychain' as const;
  constructor(public value?: string) {}
  async read(): Promise<string | undefined> { return this.value; }
  async write(d: Record<string, unknown>): Promise<void> { this.value = JSON.stringify(d); }
  async blocked(): Promise<AgyErrorCode | undefined> { return undefined; }
}

class FakePanel {
  source?: PanelSource;
  handler?: (msg: FromWebview) => void | Promise<void>;
  posted: ToWebview[] = [];
  refreshes = 0;
  setAgySource(s: PanelSource | undefined): void { this.source = s; }
  setHandler(_mode: string, h: (msg: FromWebview) => void | Promise<void>): void { this.handler = h; }
  refresh(): void { this.refreshes++; }
  post(msg: ToWebview): void { this.posted.push(msg); }
  resolve(_mode: string, dir: string): { name: string; dir: string } | undefined {
    const row = this.source?.accounts().find((r) => r.dir === dir);
    return row && { name: row.name, dir: row.dir };
  }
  rows(): AccountView[] { return this.source?.accounts() ?? []; }
}

let tmp: TempHome;
let store: MemoryStore;
let panel: FakePanel;
let state: MemoryMemento;
let disposables: vscode.Disposable[] = [];
let readPlan: NonNullable<AgyDeps['readPlan']>;
let usage: (cli: string | undefined) => Promise<AgyUsageResult>;
const settle = () => new Promise((r) => setImmediate(r));

beforeEach(() => {
  tmp?.restore();
  tmp = makeTempHome('agy-commands');
  store = new MemoryStore();
  panel = new FakePanel();
  state = new MemoryMemento();
  readPlan = async () => ({});
  usage = async () => ({ ok: false, reason: 'timeout' });
});
afterEach(() => { for (const d of disposables) d.dispose(); disposables = []; });
after(() => tmp.restore());

function start(options: { cli?: string; exitWaitMs?: number; provideRefresh?: (refresh: () => Promise<void>) => void } = { cli: '/opt/agy' }): AgyAccounts {
  const accounts = new AgyAccounts(store, agyAccountsRoot(tmp.home));
  disposables = registerAgy({
    panel: panel as unknown as AccountsPanel, state, labels: new LabelStore(state, 'agy.labels'), runGenericTool: async () => undefined,
    store, accounts, readPlan: (...args) => readPlan(...args), findCli: () => options.cli, readUsage: (c) => usage(c), exitWaitMs: options.exitWaitMs, provideRefresh: options.provideRefresh,
  });
  return accounts;
}

const fullUsage = (usedPercent: number): AgyUsageResult => ({ ok: true, usage: { windows: [{ usedPercent, windowMinutes: 300, scope: 'Gemini Models' }], checkedAt: 1 } });

describe('agy tab', () => {
  test('no agy CLI: no tab', () => {
    start({});
    assert.equal(panel.source, undefined);
  });

  test('without the CLI, identify the current copy without importing a new sign-in', async () => {
    store.value = JSON.stringify(doc('work@example.com', 'r'));
    const saved = new AgyAccounts(store, agyAccountsRoot(tmp.home));
    await saved.sync();
    let refresh!: () => Promise<void>;
    start({ provideRefresh: (fn) => { refresh = fn; } });
    assert.equal(panel.rows()[0].removeBlocked, true);
    await settle();
    const [row] = panel.rows();
    assert.equal(row.isCurrent, true);
    assert.equal(row.usageEligible, false);
    store.value = JSON.stringify(doc('other@example.com', 'r2'));
    await refresh();
    assert.equal(panel.rows()[0].isCurrent, false);
    assert.equal(saved.list().length, 1);
    store.value = JSON.stringify(doc('work@example.com', 'r'));
    await panel.handler!({ type: 'remove', mode: 'agy', dir: row.dir });
    assert.equal(saved.list().length, 1, 'recheck the live account even for a stale click');
    store.value = JSON.stringify(doc('other@example.com', 'r2'));
    await refresh();
    await panel.handler!({ type: 'remove', mode: 'agy', dir: row.dir });
    assert.equal(saved.list().length, 0);
  });

  test('an earlier store check cannot replace the current saved copy after a newer refresh', async () => {
    const saved = new AgyAccounts(store, agyAccountsRoot(tmp.home));
    for (const name of ['a', 'b']) {
      store.value = JSON.stringify(doc(name + '@example.com', name));
      await saved.sync();
    }
    let release!: () => void;
    const pending = new Promise<void>((resolve) => { release = resolve; });
    let first = true;
    store.blocked = async () => {
      if (first) { first = false; await pending; }
      return undefined;
    };
    let refresh!: () => Promise<void>;
    start({ provideRefresh: (fn) => { refresh = fn; } });
    await settle();
    store.value = JSON.stringify(doc('a@example.com', 'a'));
    await refresh();
    release();
    await settle();
    assert.equal(panel.rows().find((row) => row.isCurrent)?.label, 'a');
  });

  test('a pending usage query cannot import a new sign-in after the CLI disappears', async () => {
    let refresh!: () => Promise<void>;
    const options = { cli: '/opt/agy' as string | undefined, provideRefresh: (fn: () => Promise<void>) => { refresh = fn; } };
    const saved = start(options);
    await settle();
    store.value = JSON.stringify(doc('a@example.com', 'a'));
    let release!: () => void;
    usage = () => new Promise((resolve) => { release = () => resolve(fullUsage(5)); });
    const pending = panel.handler!({ type: 'tool', mode: 'agy', tool: 'refreshUsage' });
    await settle();
    options.cli = undefined;
    await refresh();
    store.value = JSON.stringify(doc('b@example.com', 'b'));
    release();
    await pending;
    assert.equal(saved.list().length, 1);
  });

  async function twoAccounts() {
    const saved = new AgyAccounts(store, agyAccountsRoot(tmp.home));
    for (const name of ['b', 'a']) {
      store.value = JSON.stringify(doc(name + '@example.com', name));
      await saved.sync();
    }
    let refresh!: () => Promise<void>;
    const options = { cli: '/opt/agy' as string | undefined, provideRefresh: (fn: () => Promise<void>) => { refresh = fn; } };
    start(options);
    await settle();
    await settle();
    return { saved, options, refresh, target: panel.rows().find((row) => row.label === 'b')! };
  }

  test('a switch picker cannot outlive the detected CLI', async (ctx) => {
    const { options, refresh } = await twoAccounts();
    const write = ctx.mock.method(store, 'write');
    ctx.mock.method(vscode.window, 'showQuickPick', async (items: unknown[]) => {
      options.cli = undefined;
      await refresh();
      return items[0];
    });
    await stubCommands.registered['planswap.agy.switchAccount']();
    assert.equal(write.mock.callCount(), 0);
  });

  test('a usage read cannot supersede a pending keyring check', async () => {
    const { refresh } = await twoAccounts();
    let finishUsage!: () => void;
    usage = () => new Promise((resolve) => { finishUsage = () => resolve({ ok: false, reason: 'timeout' }); });
    const query = panel.handler!({ type: 'tool', mode: 'agy', tool: 'refreshUsage' });
    await settle();
    let finishCheck!: () => void;
    store.blocked = () => new Promise((resolve) => { finishCheck = () => resolve('linuxKeyring'); });
    const pending = refresh();
    await settle();
    finishUsage();
    await query;
    finishCheck();
    await pending;
    assert.ok(panel.rows().every((row) => !row.isCurrent && row.removeBlocked));
    assert.ok(panel.source?.notice?.());
  });

  test('a switch rechecks the CLI after reading the destination store', async (ctx) => {
    const { options, target } = await twoAccounts();
    const write = ctx.mock.method(store, 'write');
    store.read = async (destination?: unknown) => {
      if (destination) options.cli = undefined;
      return store.value;
    };
    await panel.handler!({ type: 'switch', mode: 'agy', dir: target.dir });
    assert.equal(write.mock.callCount(), 0);
  });

  test('removal cannot import a sign-in or delete a copy after CLI loss during the read', async () => {
    const { saved, options, refresh, target } = await twoAccounts();
    let release!: () => void;
    const pending = new Promise<void>((resolve) => { release = resolve; });
    store.read = async () => { await pending; return JSON.stringify(doc('c@example.com', 'c')); };
    const removal = panel.handler!({ type: 'remove', mode: 'agy', dir: target.dir });
    await settle();
    options.cli = undefined;
    store.blocked = async () => 'linuxKeyring';
    const sync = refresh();
    release();
    await Promise.all([removal, sync]);
    assert.deepEqual(saved.list().map((a) => a.email).sort(), ['a@example.com', 'b@example.com']);
  });

  test('a failed sign-in read clears the current row and rejects stale terminal clicks until recovery', async (ctx) => {
    const { refresh } = await twoAccounts();
    const current = panel.rows().find((row) => row.isCurrent)!;
    const terminal = ctx.mock.method(window, 'createTerminal');
    const read = store.read;
    store.read = async () => { throw new Error('read failed'); };
    await refresh();
    await panel.handler!({ type: 'terminal', mode: 'agy', dir: current.dir });
    assert.equal(terminal.mock.callCount(), 0);
    assert.ok(panel.rows().every((row) => !row.isCurrent && !row.usageEligible && row.removeBlocked));
    store.read = read;
    await refresh();
    assert.equal(panel.rows().find((row) => row.isCurrent)?.dir, current.dir);
    store.read = async () => { throw new Error('usage read failed'); };
    await panel.handler!({ type: 'tool', mode: 'agy', tool: 'refreshUsage' });
    assert.ok(panel.rows().every((row) => !row.isCurrent && !row.usageEligible && row.removeBlocked));
  });

  test('saved accounts remain manageable without a CLI until the last copy is removed', async () => {
    store.value = JSON.stringify(doc('work@example.com', 'r'));
    await new AgyAccounts(store, agyAccountsRoot(tmp.home)).sync();
    store.value = undefined;
    start({});
    assert.equal(panel.source?.enabled(), false);
    const [{ dir }] = panel.rows();
    await panel.handler!({ type: 'switch', mode: 'agy', dir });
    assert.equal(store.value, undefined);
    await panel.handler!({ type: 'remove', mode: 'agy', dir });
    assert.equal(panel.source, undefined);
  });

  test('rows: saved accounts, the signed-in one current, labelled by the local part of the email', async () => {
    const accounts = start();
    store.value = JSON.stringify(doc('b.user@example.com', 'rb'));
    await accounts.sync();
    store.value = JSON.stringify(doc('a.user@example.com', 'ra'));
    usage = async () => fullUsage(40);
    await panel.handler!({ type: 'tool', mode: 'agy', tool: 'refreshUsage' });
    const rows = panel.rows();
    assert.deepEqual(rows.map((r) => [r.label, r.email, r.isCurrent, r.usageEligible]), [
      ['a.user', 'a.user@example.com', true, true],
      ['b.user', 'b.user@example.com', false, false],
    ]);
    assert.deepEqual(rows[0].usage?.windows, [{ usedPercent: 40, windowMinutes: 300, scope: 'Gemini Models' }]);
    assert.equal(rows[1].usage, undefined, 'another account never gets the signed-in account\'s limits');
  });

  test('a usage answer is dropped when agy\'s sign-in changed during the query', async () => {
    const accounts = start();
    store.value = JSON.stringify(doc('b@example.com', 'rb'));
    await accounts.sync();
    store.value = JSON.stringify(doc('a@example.com', 'ra'));
    usage = async () => {
      store.value = JSON.stringify(doc('b@example.com', 'rb'));
      return fullUsage(10);
    };
    await panel.handler!({ type: 'tool', mode: 'agy', tool: 'refreshUsage' });
    // A later query that ran while b was signed in before and after may record b; a never gets the answer
    assert.equal((state.get<Record<string, unknown>>('agy.usage') ?? {})[accountName('a@example.com')], undefined);
  });

  test('switch, rename, reorder and terminal messages', async () => {
    const accounts = start();
    store.value = JSON.stringify(doc('b@example.com', 'rb'));
    await accounts.sync();
    store.value = JSON.stringify(doc('a@example.com', 'ra'));
    await panel.handler!({ type: 'tool', mode: 'agy', tool: 'refreshUsage' });
    const b = panel.rows().find((r) => r.email === 'b@example.com')!;

    await panel.handler!({ type: 'switch', mode: 'agy', dir: b.dir });
    assert.deepEqual(JSON.parse(store.value!), doc('b@example.com', 'rb'));
    assert.equal(panel.rows().find((r) => r.isCurrent)?.email, 'b@example.com');

    await panel.handler!({ type: 'rename', mode: 'agy', dir: b.dir, label: 'Work' });
    assert.deepEqual(panel.posted.at(-1), { type: 'renameResult', mode: 'agy', dir: b.dir, error: undefined });
    assert.equal(panel.rows().find((r) => r.dir === b.dir)?.label, 'Work');

    const a = panel.rows().find((r) => r.email === 'a@example.com')!;
    await panel.handler!({ type: 'reorder', mode: 'agy', dirs: [a.dir, b.dir] });
    assert.deepEqual(state.get('agy.order'), [accountName('a@example.com'), accountName('b@example.com')]);

    await panel.handler!({ type: 'remove', mode: 'agy', dir: b.dir });
    assert.ok(panel.rows().some((r) => r.dir === b.dir), 'the signed-in account is not removed');
    await panel.handler!({ type: 'remove', mode: 'agy', dir: a.dir });
    assert.deepEqual(panel.rows().map((r) => r.email), ['b@example.com']);
  });

  test('a directory that is not a row is ignored', async () => {
    start();
    await settle();
    await panel.handler!({ type: 'switch', mode: 'agy', dir: '/elsewhere' });
    assert.equal(store.value, undefined);
  });
});

test('the Update CLI tool runs agy update with the found CLI', async (ctx) => {
  const created = ctx.mock.method(window, 'createTerminal', window.createTerminal);
  start();
  await panel.handler!({ type: 'tool', mode: 'agy', tool: 'updateCli' });
  // Windows runs agy by name (it is found on PATH there); elsewhere the found file by its quoted path
  assert.deepEqual((created.mock.calls[0].result as StubTerminal).sent, [process.platform === 'win32' ? 'agy update' : "'/opt/agy' update"]);
});

test('checkMessage accepts the agy tab and its sign-in tool', () => {
  assert.ok(checkMessage({ type: 'switch', mode: 'agy', dir: '/x' }));
  assert.ok(checkMessage({ type: 'tool', mode: 'agy', tool: 'agySignIn' }));
  assert.equal(checkMessage({ type: 'switch', mode: 'gemini', dir: '/x' }), undefined);
});

test('agy model-group windows follow the 5-hour and 7-day display settings; other scoped windows do not', () => {
  const row: AccountView = { kind: 'named', name: 'g1', label: 'a', dir: '/d', dirLabel: '/d', loggedIn: true, isCurrent: true,
    usage: { checkedAt: 1, windows: [{ usedPercent: 1, windowMinutes: 300, scope: 'Gemini Models' }, { usedPercent: 2, windowMinutes: 10080, scope: 'Gemini Models' }] } };
  const display = { email: true, fiveHour: false, weekly: true };
  assert.deepEqual(applySidebarDisplay([row], display, true)[0].usage?.windows.map((w) => w.windowMinutes), [10080]);
  assert.deepEqual(applySidebarDisplay([row], display)[0].usage?.windows.map((w) => w.windowMinutes), [300, 10080]);
});

describe('review fixes', () => {
  test('while agy reads the Linux keyring, no card is current and no usage is recorded', async () => {
    const blockedStore = Object.assign(new MemoryStore(JSON.stringify(doc('f@example.com', 'rf'))), { blocked: async () => 'linuxKeyring' as AgyErrorCode });
    store = blockedStore;
    const accounts = start();
    await accounts.sync();
    let queried = 0;
    usage = async () => { queried++; return fullUsage(5); };
    await panel.handler!({ type: 'tool', mode: 'agy', tool: 'refreshUsage' });
    assert.equal(queried, 0);
    assert.deepEqual(state.get('agy.usage') ?? {}, {});
    assert.ok(panel.rows().every((r) => !r.isCurrent && !r.usageEligible));
  });

  test('a switch during a running usage query waits for it and then queries the new account', async () => {
    const accounts = start();
    await settle(); // Finish activation on an empty store so only the explicit query competes with the switch.
    store.value = JSON.stringify(doc('b@example.com', 'rb'));
    await accounts.sync();
    store.value = JSON.stringify(doc('a@example.com', 'ra'));
    await accounts.sync();
    let release!: () => void;
    const queriedFor: string[] = [];
    usage = async () => {
      queriedFor.push(JSON.parse(store.value!).id_token_email);
      if (queriedFor.length === 1) await new Promise<void>((r) => { release = r; });
      return fullUsage(20);
    };
    const first = panel.handler!({ type: 'tool', mode: 'agy', tool: 'refreshUsage' });
    await settle();
    const b = panel.rows().find((r) => r.email === 'b@example.com')!;
    const switching = panel.handler!({ type: 'switch', mode: 'agy', dir: b.dir });
    await settle();
    assert.equal(JSON.parse(store.value!).id_token_email, 'a@example.com', 'the switch waits for the running query');
    release();
    await first;
    await switching;
    for (let i = 0; i < 5; i++) await settle();
    assert.deepEqual(queriedFor, ['a@example.com', 'b@example.com']);
    assert.ok((state.get<Record<string, unknown>>('agy.usage') ?? {})[accountName('b@example.com')]);
  });
});

test('a switch is refused while PlanSwap\'s own usage query process has not ended', async () => {
  const accounts = start({ cli: '/opt/agy', exitWaitMs: 20 });
  store.value = JSON.stringify(doc('b@example.com', 'rb'));
  await accounts.sync();
  store.value = JSON.stringify(doc('a@example.com', 'ra'));
  usage = async () => ({ ok: false, reason: 'stuck', exited: new Promise<void>(() => undefined) });
  await panel.handler!({ type: 'tool', mode: 'agy', tool: 'refreshUsage' });
  const b = panel.rows().find((r) => r.email === 'b@example.com')!;
  await panel.handler!({ type: 'switch', mode: 'agy', dir: b.dir });
  assert.equal(JSON.parse(store.value!).id_token_email, 'a@example.com');
});

test('a switch from the palette is refused while PlanSwap\'s own usage query process has not ended', async (ctx) => {
  const accounts = start({ cli: '/opt/agy', exitWaitMs: 20 });
  store.value = JSON.stringify(doc('b@example.com', 'rb'));
  await accounts.sync();
  store.value = JSON.stringify(doc('a@example.com', 'ra'));
  usage = async () => ({ ok: false, reason: 'stuck', exited: new Promise<void>(() => undefined) });
  await panel.handler!({ type: 'tool', mode: 'agy', tool: 'refreshUsage' });
  ctx.mock.method(vscode.window, 'showQuickPick', async (items: Array<{ description?: string }>) => items.find((i) => i.description === 'b@example.com'));
  const errors = ctx.mock.method(vscode.window, 'showErrorMessage', async () => undefined);
  await stubCommands.registered['planswap.agy.switchAccount']();
  assert.equal(JSON.parse(store.value!).id_token_email, 'a@example.com');
  assert.equal(errors.mock.callCount(), 1, 'the switch reaches the refusal');
});

test('a refresh while a stopped query has not exited leaves no finished run behind that blocks later queries', async (ctx) => {
  let focus: ((e: { focused: boolean }) => void) | undefined;
  ctx.mock.method(vscode.window, 'onDidChangeWindowState', (listener: (e: { focused: boolean }) => void) => {
    focus = listener;
    return { dispose() {} };
  });
  const accounts = start({ cli: '/opt/agy', exitWaitMs: 20 });
  store.value = JSON.stringify(doc('a@example.com', 'ra'));
  await accounts.sync();
  let exit!: () => void;
  const exited = new Promise<void>((r) => { exit = r; });
  let queries = 0;
  usage = async () => (++queries === 1 ? { ok: false, reason: 'stuck', exited } : fullUsage(20));
  await panel.handler!({ type: 'tool', mode: 'agy', tool: 'refreshUsage' });
  await panel.handler!({ type: 'tool', mode: 'agy', tool: 'refreshUsage' });
  assert.equal(queries, 1, 'no second agy beside the stopped one');
  exit();
  for (let i = 0; i < 3; i++) await settle();
  focus!({ focused: true });
  for (let i = 0; i < 10; i++) await settle();
  assert.equal(queries, 2, 'an automatic refresh queries again once the stopped process exited');
});

test('provideRefresh syncs a new sign-in and queries stale usage', async () => {
  let refresh!: () => Promise<void>;
  start({ cli: '/opt/agy', provideRefresh: (fn) => { refresh = fn; } });
  await settle();
  store.value = JSON.stringify(doc('fresh@example.com', 'rf'));
  usage = async () => fullUsage(30);
  await refresh();
  for (let i = 0; i < 5; i++) await settle();
  assert.deepEqual(panel.rows().map((r) => [r.email, r.isCurrent]), [['fresh@example.com', true]]);
  assert.deepEqual(panel.rows()[0].usage?.windows, [{ usedPercent: 30, windowMinutes: 300, scope: 'Gemini Models' }]);
});

test('closing an agy terminal syncs the live sign-in and queries stale usage', async (ctx) => {
  let closed: ((t: vscode.Terminal) => void) | undefined;
  ctx.mock.method(vscode.window, 'onDidCloseTerminal', (listener: (t: vscode.Terminal) => void) => {
    closed = listener;
    return { dispose() {} };
  });
  const created = ctx.mock.method(window, 'createTerminal', window.createTerminal);
  start();
  await settle();
  await panel.handler!({ type: 'tool', mode: 'agy', tool: 'agySignIn' });
  const term = created.mock.calls[0].result as unknown as vscode.Terminal;
  store.value = JSON.stringify(doc('signed@example.com', 'rs'));
  usage = async () => fullUsage(15);
  closed!({} as vscode.Terminal);
  await settle();
  assert.equal(panel.rows().length, 0, 'unrelated terminal close does not sync');
  closed!(term);
  for (let i = 0; i < 8; i++) await settle();
  assert.deepEqual(panel.rows().map((r) => [r.email, r.isCurrent]), [['signed@example.com', true]]);
  assert.deepEqual(panel.rows()[0].usage?.windows, [{ usedPercent: 15, windowMinutes: 300, scope: 'Gemini Models' }]);
});

test('syncLive refreshes the panel when the same account\'s tier_display_name changes', async () => {
  let refresh!: () => Promise<void>;
  start({ cli: '/opt/agy', provideRefresh: (fn) => { refresh = fn; } });
  store.value = JSON.stringify({ ...doc('a@example.com', 'ra'), tier_display_name: 'Free' });
  await refresh();
  const refreshesBefore = panel.refreshes;
  store.value = JSON.stringify({ ...doc('a@example.com', 'ra'), tier_display_name: 'Google AI Pro' });
  await refresh();
  assert.ok(panel.refreshes > refreshesBefore);
  assert.equal(panel.rows()[0].plan, 'Pro');
  for (const [tier, label] of [['Google AI Plus', 'Plus'], ['Free', 'Free'], ['Enterprise', 'Enterprise']]) {
    store.value = JSON.stringify({ ...doc('a@example.com', 'ra'), tier_display_name: tier });
    await refresh();
    assert.equal(panel.rows()[0].plan, label);
  }
});

test('a refresh during a switch waiting for a stopped query waits until the switch finishes, and queued switches query only the final account', async () => {
  const accounts = start({ cli: '/opt/agy', exitWaitMs: 500 });
  store.value = JSON.stringify(doc('c@example.com', 'rc'));
  await accounts.sync();
  store.value = JSON.stringify(doc('b@example.com', 'rb'));
  await accounts.sync();
  store.value = JSON.stringify(doc('a@example.com', 'ra'));
  await accounts.sync();

  let releaseStuck!: () => void;
  const stuckExited = new Promise<void>((r) => { releaseStuck = r; });
  const queriedFor: string[] = [];
  let call = 0;
  usage = async () => {
    if (++call === 1) return { ok: false, reason: 'stuck', exited: stuckExited };
    queriedFor.push(JSON.parse(store.value!).id_token_email);
    return fullUsage(25);
  };
  await panel.handler!({ type: 'tool', mode: 'agy', tool: 'refreshUsage' });

  const b = panel.rows().find((r) => r.email === 'b@example.com')!;
  const c = panel.rows().find((r) => r.email === 'c@example.com')!;
  const switchB = panel.handler!({ type: 'switch', mode: 'agy', dir: b.dir });
  await settle();
  const manualRefresh = panel.handler!({ type: 'tool', mode: 'agy', tool: 'refreshUsage' });
  const switchC = panel.handler!({ type: 'switch', mode: 'agy', dir: c.dir });
  releaseStuck();
  await Promise.all([switchB, switchC, manualRefresh]);
  for (let i = 0; i < 8; i++) await settle();

  assert.equal(JSON.parse(store.value!).id_token_email, 'c@example.com');
  assert.ok(!queriedFor.includes('a@example.com'), 'no query ran before switchB completed');
  assert.ok(!queriedFor.includes('b@example.com'), 'intermediate queued account b was not queried');
  assert.ok(queriedFor.includes('c@example.com'));
});

test('agy keeps the last verified plan with its account when a later lookup fails', async () => {
  store.value = JSON.stringify(doc('a@example.com', 'ra'));
  usage = async () => fullUsage(30);
  await state.update('agy.usage', { [accountName('a@example.com')]: { windows: [], checkedAt: Date.now() } });
  readPlan = async () => ({ plan: 'Google AI Ultra' });
  start();
  await settle();
  assert.equal(panel.rows()[0].plan, 'Ultra');
  readPlan = async () => ({});
  await stubCommands.registered['planswap.agy.refreshUsage']();
  assert.equal(panel.rows()[0].plan, 'Ultra');
  assert.equal(state.get<Record<string, { plan?: string }>>('agy.usage')?.[accountName('a@example.com')].plan, 'Google AI Ultra');
  assert.equal(Object.hasOwn(panel.rows()[0].usage!, 'plan'), false);
  store.value = JSON.stringify(doc('b@example.com', 'rb'));
  await stubCommands.registered['planswap.agy.refreshUsage']();
  const previous = panel.rows().find((row) => !row.isCurrent)!;
  assert.equal(panel.rows().find((row) => row.isCurrent)?.plan, undefined);
  assert.equal(previous.plan, 'Ultra');
  await panel.handler!({ type: 'remove', mode: 'agy', dir: previous.dir });
  assert.ok(!JSON.stringify(state.get('agy.usage')).includes('Ultra'));
});

test('agy drops a plan if the live account changes during the hidden query', async () => {
  store.value = JSON.stringify(doc('a@example.com', 'ra'));
  usage = async () => fullUsage(30);
  readPlan = async () => {
    store.value = JSON.stringify(doc('b@example.com', 'rb'));
    return { plan: 'Google AI Pro' };
  };
  start();
  await settle();
  assert.deepEqual(panel.rows().map((row) => row.plan), [undefined, undefined]);
});

test('agy refuses to switch until the hidden terminal has exited', async () => {
  const accounts = start({ cli: '/opt/agy', exitWaitMs: 10 });
  await settle();
  store.value = JSON.stringify(doc('b@example.com', 'rb'));
  await accounts.sync();
  store.value = JSON.stringify(doc('a@example.com', 'ra'));
  usage = async () => fullUsage(30);
  let exit!: () => void;
  const exited = new Promise<void>((resolve) => { exit = resolve; });
  readPlan = async () => ({ exited });
  await stubCommands.registered['planswap.agy.refreshUsage']();
  const dir = panel.rows().find((row) => !row.isCurrent)!.dir;
  await panel.handler!({ type: 'switch', mode: 'agy', dir });
  assert.equal(panel.rows().find((row) => row.isCurrent)?.email, 'a@example.com');
  exit();
  await settle();
  readPlan = async () => ({});
  await panel.handler!({ type: 'switch', mode: 'agy', dir });
  await settle();
  assert.equal(panel.rows().find((row) => row.isCurrent)?.email, 'b@example.com');
});

test('a second window cannot switch while another window is reading a plan', async () => {
  const accounts = start();
  await settle();
  store.value = JSON.stringify(doc('b@example.com', 'rb'));
  await accounts.sync();
  store.value = JSON.stringify(doc('a@example.com', 'ra'));
  usage = async () => fullUsage(30);
  let finish!: () => void;
  readPlan = () => new Promise((resolve) => { finish = () => resolve({}); });
  const query = stubCommands.registered['planswap.agy.refreshUsage']();
  await settle();
  const other = new FakePanel();
  disposables.push(...registerAgy({
    panel: other as unknown as AccountsPanel, state, labels: new LabelStore(state, 'agy.labels'), store,
    accounts: new AgyAccounts(store, agyAccountsRoot(tmp.home)), findCli: () => '/opt/agy',
    readUsage: async () => ({ ok: false, reason: 'timeout' }), exitWaitMs: 10, runGenericTool: async () => undefined,
  }));
  await settle();
  const dir = other.rows().find((row) => row.email === 'b@example.com')!.dir;
  await other.handler!({ type: 'switch', mode: 'agy', dir });
  assert.equal((await accounts.sync()).current, accountName('a@example.com'));
  finish();
  await query;
  await other.handler!({ type: 'switch', mode: 'agy', dir });
  await settle();
  assert.equal((await accounts.sync()).current, accountName('b@example.com'));
});
