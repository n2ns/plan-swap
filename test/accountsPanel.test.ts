import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type * as vscode from 'vscode';
import { RecommendDismissals } from '../src/recommend';
import { AccountsPanel, applySidebarDisplay, claudePanelSource, recommendationThreshold, sharedFlag, sidebarDisplay, type PanelSource } from '../src/accountsPanel';
import { usageThresholds } from '../src/usageSettings';
import { AccountStore } from '../src/accounts';
import { LabelStore } from '../src/labels';
import { readAccountInfo } from '../src/paths';
import type { AccountView, FromWebview, ToWebview } from '../src/protocol';
import { makeTempHome, MemoryMemento } from './helpers';
import { intlLocale, setLocale, t } from '../src/i18n';
import { commands, env, window, resetConfig, setConfig, setConfigDefault, updates, workspace } from './stubs/vscode';

function harness(claude?: PanelSource, memento = new MemoryMemento(), visible?: (mode: 'claude' | 'codex') => boolean) {
  const messages: ToWebview[] = [];
  let receive!: (msg: FromWebview) => void;
  let visibility!: () => void;
  let dispose!: () => void;
  const view = {
    visible: true,
    webview: {
      html: '', options: {}, cspSource: 'test-resource:',
      asWebviewUri: (uri: vscode.Uri) => uri,
      postMessage: async (msg: ToWebview) => { messages.push(msg); return true; },
      onDidReceiveMessage: (listener: typeof receive) => { receive = listener; },
    },
    onDidChangeVisibility: (listener: typeof visibility) => { visibility = listener; },
    onDidDispose: (listener: typeof dispose) => { dispose = listener; },
  };
  const source: PanelSource = claude ?? { accounts: () => [], enabled: () => true, pendingDir: () => undefined, watchTargets: () => [] };
  const panel = new AccountsPanel({ path: '/extension' } as vscode.Uri, { claude: source, codex: source }, new MemoryMemento(),
    { claude: new RecommendDismissals(memento, 'claude.recommendDismissed'), codex: new RecommendDismissals(memento, 'codex.recommendDismissed') }, visible);
  panel.resolveWebviewView(view as unknown as vscode.WebviewView);
  return { panel, view, messages, receive: (msg: FromWebview) => receive(msg), visible(value: boolean) { view.visible = value; visibility(); }, dispose: () => dispose() };
}

test('the host keeps the last selection while agy is unavailable', () => {
  const h = harness();
  try {
    h.receive({ type: 'setTab', mode: 'agy' });
    h.receive({ type: 'ready' });
    const [msg] = h.messages;
    assert.ok(msg.type === 'state' && msg.state.active === 'agy' && !msg.state.agy);
  } finally { h.panel.dispose(); }
});

test('the add command explains a missing product instead of targeting a hidden form', async (ctx) => {
  const h = harness(undefined, undefined, (mode) => mode === 'codex');
  const info = ctx.mock.method(window, 'showInformationMessage');
  try {
    h.receive({ type: 'ready' });
    const [msg] = h.messages;
    assert.ok(msg.type === 'state' && msg.state.claude.hidden && !msg.state.codex.hidden);
    await h.panel.focusAdd('claude');
    assert.equal(info.mock.callCount(), 1);
    assert.equal(h.messages.length, 1);
  } finally { h.panel.dispose(); }
});

test('welcome actions use host-selected installation guides and the refresh command', async (ctx) => {
  const h = harness();
  const open = ctx.mock.method(env, 'openExternal');
  const command = ctx.mock.method(commands, 'executeCommand');
  try {
    for (const mode of ['claude', 'codex', 'agy'] as const) await h.panel.dispatch({ type: 'install', mode });
    assert.deepEqual(open.mock.calls.map((c) => new URL(c.arguments[0].toString()).hostname),
      ['code.claude.com', 'developers.openai.com', 'antigravity.google']);
    await h.panel.dispatch({ type: 'redetect', mode: 'claude' });
    assert.deepEqual(command.mock.calls[0].arguments, ['planswap.refresh']);
  } finally { h.panel.dispose(); }
});

test('add account waits for the first document and sends state before focus', async () => {
  const h = harness();
  try {
    assert.match(h.view.webview.html, /role="status"/);
    await h.panel.focusAdd('codex');
    assert.equal(h.messages.length, 0);
    h.receive({ type: 'ready' });
    assert.deepEqual(h.messages.map((msg) => msg.type), ['state', 'focusAdd']);
    assert.deepEqual(h.messages[1], { type: 'focusAdd', mode: 'codex' });
  } finally { h.panel.dispose(); }
});

test('the warning action dispatches a subscription check to the Claude handler', () => {
  const h = harness();
  const received: FromWebview[] = [];
  h.panel.setHandler('claude', (msg) => { received.push(msg); });
  const message: FromWebview = { type: 'subscriptionCheck', mode: 'claude', dir: '/h/.claude-work' };
  try {
    h.receive(message);
    assert.deepEqual(received, [message]);
  } finally { h.panel.dispose(); }
});

test('each tab carries the new-folder prefix in the platform spelling', () => {
  const h = harness();
  try {
    h.receive({ type: 'ready' });
    const msg = h.messages[0];
    assert.ok(msg?.type === 'state');
    assert.equal(msg.state.claude.dirPrefix, `~${path.sep}.claude-`);
    assert.equal(msg.state.codex.dirPrefix, `~${path.sep}.codex-`);
  } finally { h.panel.dispose(); }
});

test('add account reaches the page kept while the panel was hidden, which sends no second ready', async () => {
  const h = harness();
  try {
    h.receive({ type: 'ready' });
    h.visible(false);
    h.visible(true);
    h.messages.length = 0;
    await h.panel.focusAdd('codex');
    assert.deepEqual(h.messages, [{ type: 'focusAdd', mode: 'codex' }]);
  } finally { h.panel.dispose(); }
});

test('add account waits for the replacement document after the view was disposed', async () => {
  const h = harness();
  try {
    h.receive({ type: 'ready' });
    h.dispose();
    h.messages.length = 0;
    await h.panel.focusAdd('codex');
    h.panel.resolveWebviewView(h.view as unknown as vscode.WebviewView);
    assert.equal(h.messages.length, 0);
    h.receive({ type: 'ready' });
    assert.deepEqual(h.messages.map((msg) => msg.type), ['state', 'focusAdd']);
    h.messages.length = 0;
    h.receive({ type: 'ready' });
    assert.deepEqual(h.messages.map((msg) => msg.type), ['state'], 'the request is delivered once');
  } finally { h.panel.dispose(); }
});

test('a hidden panel reads no rows and sends no state, still reports changes, and catches up when shown', () => {
  let reads = 0;
  const h = harness({ accounts: () => { reads++; return []; }, enabled: () => true, pendingDir: () => undefined, watchTargets: () => [] });
  let changes = 0;
  h.panel.onDidChange(() => { changes++; });
  try {
    h.receive({ type: 'ready' });
    h.messages.length = 0;
    h.visible(false);
    assert.deepEqual(h.messages, [{ type: 'hidden' }], 'the page is told to drop a shown API key');
    h.messages.length = 0;
    reads = 0;
    changes = 0;
    h.panel.refresh();
    assert.equal(reads, 0);
    assert.equal(h.messages.length, 0);
    assert.equal(changes, 1, 'the status bar still follows');
    h.visible(true);
    assert.ok(reads > 0);
    assert.deepEqual(h.messages.map((msg) => msg.type), ['state']);
  } finally { h.panel.dispose(); }
});

test('a burst of file events becomes one refresh', (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout'] });
  const listeners: Array<() => void> = [];
  const on = (listener: () => void) => { listeners.push(listener); return { dispose() {} }; };
  ctx.mock.method(workspace, 'createFileSystemWatcher', () => ({ onDidCreate: on, onDidChange: on, onDidDelete: on, dispose() {} }));
  const h = harness({ accounts: () => [], enabled: () => true, pendingDir: () => undefined, watchTargets: () => ['/h/.claude.json'] });
  let changes = 0;
  h.panel.onDidChange(() => { changes++; });
  try {
    h.receive({ type: 'ready' });
    h.messages.length = 0;
    changes = 0;
    for (let i = 0; i < 10; i++) for (const fire of listeners) fire();
    assert.equal(changes, 0);
    ctx.mock.timers.tick(500);
    assert.equal(changes, 1);
    assert.deepEqual(h.messages.map((msg) => msg.type), ['state']);
    // A steady stream of events cannot postpone the refresh: the delay counts from the first one
    listeners[0]();
    ctx.mock.timers.tick(300);
    listeners[0]();
    ctx.mock.timers.tick(200);
    assert.equal(changes, 2);
    listeners[0]();
  } finally { h.panel.dispose(); }
  ctx.mock.timers.tick(500);
  assert.equal(changes, 2, 'nothing runs after dispose');
});

test('a closed recommendation is released when its account recovers while the panel is hidden', async () => {
  resetConfig();
  let used = 95;
  const memento = new MemoryMemento();
  const rows = (): AccountView[] => [
    { kind: 'default', name: 'default', label: 'default', dir: '/h/.claude', dirLabel: '~/.claude', loggedIn: true, isCurrent: true, usage: { windows: [{ usedPercent: used, windowMinutes: 300 }], checkedAt: 1 } },
    { kind: 'named', name: 'work', label: 'work', dir: '/h/.claude-work', dirLabel: '~/.claude-work', loggedIn: true, isCurrent: false, usage: { windows: [{ usedPercent: 10, windowMinutes: 300 }], checkedAt: 1 } },
  ];
  const h = harness({ accounts: rows, enabled: () => true, pendingDir: () => undefined, watchTargets: () => [] }, memento);
  const recommended = () => { const msg = h.messages.at(-1); assert.ok(msg?.type === 'state'); return msg.state.claude.recommended; };
  try {
    h.receive({ type: 'ready' });
    assert.equal(recommended(), '/h/.claude-work');
    await h.panel.dispatch({ type: 'recommendDismiss', mode: 'claude', dir: '/h/.claude-work' });
    assert.equal(recommended(), undefined);
    h.visible(false);
    used = 5;
    h.panel.refresh();
    await new Promise((resolve) => setImmediate(resolve));
    used = 95;
    h.visible(true);
    assert.equal(recommended(), '/h/.claude-work');
  } finally { h.panel.dispose(); resetConfig(); }
});

for (const locale of ['zh-tw', 'es', 'ja', 'ko'] as const) {
  test(`${locale}: initial document uses the selected language before frontend startup`, () => {
    setLocale(locale);
    const h = harness();
    try {
      assert.ok(h.view.webview.html.includes(`<html lang="${intlLocale(locale)}">`));
      assert.ok(h.view.webview.html.includes(t('panel.loading')));
    } finally { h.panel.dispose(); setLocale('en'); }
  });
}

test('Claude panel rows show the email but never carry the identity comparison key', async () => {
  const tmp = makeTempHome('panel-identity');
  try {
    const dir = path.join(tmp.home, '.claude-work');
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, '.claude.json'), JSON.stringify({
      oauthAccount: { emailAddress: 'dummy@example.com', accountUuid: 'dummy-account', organizationUuid: 'dummy-org' },
    }));
    const memento = new MemoryMemento();
    const store = new AccountStore(memento);
    await memento.update('accounts', [{ name: 'work', dir }]);
    assert.ok(readAccountInfo(dir).identity, 'the account info has an identity');

    const rows = claudePanelSource(store, new LabelStore(memento, 'claude.labels')).accounts();
    const row = rows.find((r) => r.dir === dir);
    assert.equal(row?.email, 'dummy@example.com');
    assert.equal(row?.loggedIn, true);
    for (const r of rows) assert.ok(!('identity' in r), `row ${r.name} has no identity`);
  } finally { tmp.restore(); }
});

test('Claude subscription state hides historical usage while retaining account identity and plan, then restores it', async () => {
  const tmp = makeTempHome('panel-subscription');
  try {
    const dir = path.join(tmp.home, '.claude-work');
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, '.claude.json'), JSON.stringify({
      oauthAccount: {
        emailAddress: 'dummy@example.com', accountUuid: 'dummy-account', organizationUuid: 'dummy-org',
        organizationType: 'claude_max', organizationRateLimitTier: 'default_claude_max_5x',
      },
      cachedUsageUtilization: {
        accountUuid: 'dummy-account', fetchedAtMs: Date.now(),
        utilization: { five_hour: { utilization: 12 } },
      },
    }));
    const memento = new MemoryMemento();
    const store = new AccountStore(memento);
    await memento.update('accounts', [{ name: 'work', dir }]);
    let unavailable = false;
    let checking = false;
    const source = claudePanelSource(store, new LabelStore(memento, 'claude.labels'), undefined,
      (accountDir) => ({ unavailable: accountDir === dir && unavailable, checking: accountDir === dir && checking }));
    const row = () => source.accounts().find((r) => r.dir === dir)!;
    assert.equal(row().usage?.windows[0].usedPercent, 12);
    unavailable = true;
    assert.equal(row().subscriptionUnavailable, true);
    assert.equal(row().usage, undefined, 'a previously valid cache no longer appears usable');
    assert.equal(row().plan, 'Max');
    assert.equal(row().loggedIn, true);
    assert.equal(row().email, 'dummy@example.com');
    checking = true;
    assert.equal(row().subscriptionChecking, true);
    assert.equal(row().subscriptionUnavailable, true, 'rechecking keeps the warning until recovery');
    unavailable = false;
    checking = false;
    assert.ok(!row().subscriptionUnavailable);
    assert.ok(!row().subscriptionChecking);
    assert.equal(row().usage?.windows[0].usedPercent, 12);
  } finally { tmp.restore(); }
});

test('each tab carries the recommendation computed on the full rows; the setting turns it off', () => {
  resetConfig();
  const usage = (used: number) => ({ windows: [{ usedPercent: used, windowMinutes: 300 }], checkedAt: 1 });
  const rows = (): AccountView[] => [
    { kind: 'default', name: 'default', label: 'default', dir: '/h/.claude', dirLabel: '~/.claude', loggedIn: true, isCurrent: true, usage: usage(95) },
    { kind: 'named', name: 'work', label: 'work', dir: '/h/.claude-work', dirLabel: '~/.claude-work', loggedIn: true, isCurrent: false, usage: usage(10) },
  ];
  const h = harness({ accounts: rows, enabled: () => true, pendingDir: () => undefined, watchTargets: () => [] });
  const state = (): ToWebview => { h.messages.length = 0; h.receive({ type: 'ready' }); return h.messages[0]; };
  try {
    let msg = state();
    assert.ok(msg.type === 'state');
    assert.equal(msg.state.claude.recommended, '/h/.claude-work');
    assert.equal(msg.state.claude.hideRecommendation, undefined);
    h.panel.setSwitchedTo('default');
    msg = state();
    assert.ok(msg.type === 'state');
    assert.equal(msg.state.claude.switchedTo, 'default');
    assert.equal(msg.state.claude.recommended, undefined);
    assert.equal(msg.state.codex.recommended, '/h/.claude-work');
    h.panel.setSwitchedTo(undefined);
    msg = state();
    assert.ok(msg.type === 'state');
    assert.equal(msg.state.claude.recommended, '/h/.claude-work');
    // The 5-hour window hidden for display still counts for the recommendation
    setConfig('planswap', 'sidebar.showFiveHourLimit', false);
    msg = state();
    assert.ok(msg.type === 'state');
    assert.deepEqual(msg.state.claude.accounts[0].usage, { windows: [], checkedAt: 1 });
    assert.equal(msg.state.claude.recommended, '/h/.claude-work');
    setConfig('planswap', 'sidebar.showRecommendation', false);
    msg = state();
    assert.ok(msg.type === 'state');
    assert.equal(msg.state.claude.recommended, undefined);
    assert.equal(msg.state.claude.hideRecommendation, true);
  } finally { h.panel.dispose(); resetConfig(); }
});

test('no recommendation while a Codex selection waits for the restart', () => {
  resetConfig();
  const usage = (used: number) => ({ windows: [{ usedPercent: used, windowMinutes: 300 }], checkedAt: 1 });
  let pending: string | undefined = 'Jim5';
  const h = harness({
    accounts: (): AccountView[] => [
      { kind: 'named', name: 'cur', label: 'cur', dir: '/h/.codex-cur', dirLabel: '~/.codex-cur', loggedIn: true, isCurrent: true, usage: usage(100) },
      { kind: 'default', name: 'default', label: 'default', dir: '/h/.codex', dirLabel: '~/.codex', loggedIn: true, isCurrent: false, usage: usage(4) },
      { kind: 'named', name: 'Jim5', label: 'Jim5', dir: '/h/.codex-jim5', dirLabel: '~/.codex-jim5', loggedIn: true, isCurrent: false, isSelected: true, usage: usage(0) },
    ],
    enabled: () => true,
    pendingDir: () => pending,
    watchTargets: () => [],
  });
  const state = (): ToWebview => { h.messages.length = 0; h.receive({ type: 'ready' }); return h.messages[0]; };
  try {
    let msg = state();
    assert.ok(msg.type === 'state');
    assert.equal(msg.state.codex.pendingDir, 'Jim5');
    assert.equal(msg.state.codex.recommended, undefined);
    pending = undefined;
    msg = state();
    assert.ok(msg.type === 'state');
    assert.equal(msg.state.codex.recommended, '/h/.codex');
  } finally { h.panel.dispose(); resetConfig(); }
});


test('the shared color thresholds default to 30 / 10 and are clamped to 0..100', () => {
  resetConfig();
  try {
    assert.deepEqual(usageThresholds(), { warning: 30, error: 10 });
    setConfig('planswap', 'usageWarningThreshold', 60);
    setConfig('planswap', 'usageErrorThreshold', -5);
    assert.deepEqual(usageThresholds(), { warning: 60, error: 0 });
    setConfig('planswap', 'usageWarningThreshold', 'x');
    setConfig('planswap', 'usageErrorThreshold', 150);
    assert.deepEqual(usageThresholds(), { warning: 30, error: 100 });
  } finally { resetConfig(); }
});

test('recommendation threshold defaults to 10, ignores legacy and shared colors, and never rewrites settings', () => {
  resetConfig();
  try {
    setConfigDefault('planswap', 'sidebar.recommendationThreshold', 10);
    assert.equal(recommendationThreshold(), 10);
    for (const key of ['sidebar.warningThreshold', 'statusBar.warningThreshold', 'usageWarningThreshold', 'usageErrorThreshold']) {
      setConfig('planswap', key, 60);
    }
    assert.equal(recommendationThreshold(), 10, 'old values and shared colors never affect the trigger');
    setConfig('planswap', 'sidebar.recommendationThreshold', 25);
    assert.equal(recommendationThreshold(), 25);
    setConfig('planswap', 'sidebar.recommendationThreshold', 0);
    assert.equal(recommendationThreshold(), 0);
    setConfig('planswap', 'sidebar.recommendationThreshold', 150);
    assert.equal(recommendationThreshold(), 100);
    setConfig('planswap', 'sidebar.recommendationThreshold', -5);
    assert.equal(recommendationThreshold(), 0);
    for (const invalid of ['x', NaN, Infinity, null]) {
      setConfig('planswap', 'sidebar.recommendationThreshold', invalid);
      assert.equal(recommendationThreshold(), 10);
    }
    setConfig('planswap', 'sidebar.recommendationThreshold', undefined);
    assert.equal(recommendationThreshold(), 10);
    assert.deepEqual(updates, []);
  } finally { resetConfig(); }
});

test('both pages refresh recommendations using the independent inclusive threshold', () => {
  resetConfig();
  let usedPercent = 90;
  const h = harness({
    accounts: (): AccountView[] => [
      { kind: 'default', name: 'default', label: 'default', dir: '/h/.claude', dirLabel: '~/.claude', loggedIn: true, isCurrent: true, usage: { windows: [{ usedPercent, windowMinutes: 300 }], checkedAt: 1 } },
      { kind: 'named', name: 'work', label: 'work', dir: '/h/.claude-work', dirLabel: '~/.claude-work', loggedIn: true, isCurrent: false, usage: { windows: [{ usedPercent: 10, windowMinutes: 300 }], checkedAt: 1 } },
    ], enabled: () => true, pendingDir: () => undefined, watchTargets: () => [],
  });
  const recommendations = () => {
    h.messages.length = 0;
    h.receive({ type: 'ready' });
    const msg = h.messages[0];
    assert.ok(msg.type === 'state');
    return [msg.state.claude.recommended, msg.state.codex.recommended];
  };
  try {
    assert.deepEqual(recommendations(), ['/h/.claude-work', '/h/.claude-work'], 'at 10%');
    usedPercent = 89.996;
    assert.deepEqual(recommendations(), [undefined, undefined], '10.004% is above the trigger');
    setConfig('planswap', 'sidebar.recommendationThreshold', 11);
    h.messages.length = 0;
    h.panel.refresh();
    const refreshed = h.messages[0];
    assert.ok(refreshed.type === 'state');
    assert.equal(refreshed.state.claude.recommended, '/h/.claude-work', 'refresh pushes the updated recommendation without another ready message');
    assert.equal(refreshed.state.codex.recommended, '/h/.claude-work');
    assert.deepEqual(recommendations(), ['/h/.claude-work', '/h/.claude-work']);
    setConfig('planswap', 'usageWarningThreshold', 1);
    h.messages.length = 0;
    h.panel.refresh();
    const recolored = h.messages[0];
    assert.ok(recolored.type === 'state');
    assert.deepEqual(recolored.state.usageThresholds, { warning: 1, error: 10 }, 'the panel sends the shared colors on refresh');
    assert.deepEqual(recommendations(), ['/h/.claude-work', '/h/.claude-work'], 'explicit recommendation setting decouples colors');
    setConfig('planswap', 'sidebar.showRecommendation', false);
    assert.deepEqual(recommendations(), [undefined, undefined]);
  } finally { h.panel.dispose(); resetConfig(); }
});

test('the email setting hides and restores both pages without altering labels or missing-email rows', () => {
  resetConfig();
  const rows: AccountView[] = [
    { name: 'claude-work', dir: '/fixture/.claude-work', dirLabel: '~/.claude-work', label: 'Claude work', kind: 'named', isCurrent: true, loggedIn: true, email: 'claude@example.com' },
    { name: 'codex-work', dir: '/fixture/.codex-work', dirLabel: '~/.codex-work', label: 'Codex work', kind: 'named', isCurrent: true, loggedIn: true, email: 'codex@example.com' },
    { name: 'no-email', dir: '/fixture/.claude-no-email', dirLabel: '~/.claude-no-email', label: 'label@example.com', kind: 'named', isCurrent: false, loggedIn: true },
  ];
  try {
    assert.deepEqual(applySidebarDisplay(rows, sidebarDisplay()), rows);
    setConfig('planswap', 'sidebar.showEmail', false);
    const hidden = applySidebarDisplay(rows, sidebarDisplay());
    assert.ok(hidden.every((row) => row.email === undefined));
    assert.deepEqual(hidden.map((row) => row.label), rows.map((row) => row.label), 'user labels are not redacted');
    setConfig('planswap', 'sidebar.showEmail', true);
    assert.deepEqual(applySidebarDisplay(rows, sidebarDisplay()), rows);
  } finally { resetConfig(); }
});

test('the sidebar display settings hide the email and the general 5-hour / 7-day windows of every row', () => {
  const now = Date.now();
  const rows = [{
    name: 'work', dir: '/w', label: 'work', kind: 'named', isCurrent: true, loggedIn: true, email: 'a@example.com', plan: 'Max',
    usage: { checkedAt: now, windows: [{ usedPercent: 10, windowMinutes: 300 }, { usedPercent: 20, windowMinutes: 10080 }, { usedPercent: 30, windowMinutes: 10080, scope: 'Fable' }] },
  }] as Parameters<typeof applySidebarDisplay>[0];
  const all = { email: true, fiveHour: true, weekly: true };
  assert.deepEqual(applySidebarDisplay(rows, all), rows, 'everything shown by default');
  const noEmail = applySidebarDisplay(rows, { ...all, email: false })[0];
  assert.equal(noEmail.email, undefined);
  assert.equal(noEmail.plan, 'Max');
  const noFive = applySidebarDisplay(rows, { ...all, fiveHour: false })[0];
  assert.deepEqual(noFive.usage?.windows.map((w) => w.windowMinutes), [10080, 10080]);
  const noWeekly = applySidebarDisplay(rows, { ...all, weekly: false })[0];
  assert.deepEqual(noWeekly.usage?.windows.map((w) => [w.windowMinutes, w.scope]), [[300, undefined], [10080, 'Fable']], 'model-specific windows follow their own setting');
  const generalOnly = [{ ...rows[0], usage: { checkedAt: now, windows: rows[0].usage!.windows.slice(0, 2) } }];
  assert.deepEqual(applySidebarDisplay(generalOnly, { email: true, fiveHour: false, weekly: false })[0].usage, { checkedAt: now, windows: [] }, 'no window left: the observation time stays');
  assert.equal(rows[0].email, 'a@example.com', 'the input rows are not changed');
});

test('closing the recommendation card hides it until the recommendation changes, per page', async () => {
  resetConfig();
  let currentUsed = 95;
  const workUsed = 10;
  let extra: AccountView[] = [];
  const usage = (used: number) => ({ windows: [{ usedPercent: used, windowMinutes: 300 }], checkedAt: 1 });
  const rows = (): AccountView[] => [
    { kind: 'default', name: 'default', label: 'default', dir: '/h/.claude', dirLabel: '~/.claude', loggedIn: true, isCurrent: true, usage: usage(currentUsed) },
    { kind: 'named', name: 'work', label: 'work', dir: '/h/.claude-work', dirLabel: '~/.claude-work', loggedIn: true, isCurrent: false, usage: usage(workUsed) },
    ...extra,
  ];
  const memento = new MemoryMemento();
  const h = harness({ accounts: rows, enabled: () => true, pendingDir: () => undefined, watchTargets: () => [] }, memento);
  const recommended = () => {
    h.messages.length = 0;
    h.receive({ type: 'ready' });
    const msg = h.messages[0];
    assert.ok(msg.type === 'state');
    return [msg.state.claude.recommended, msg.state.codex.recommended];
  };
  const dismiss = async (mode: 'claude' | 'codex', dir: string) => { await h.panel.dispatch({ type: 'recommendDismiss', mode, dir }); };
  try {
    assert.deepEqual(recommended(), ['/h/.claude-work', '/h/.claude-work']);
    await dismiss('claude', '/h/.claude-other');
    assert.equal(memento.data.has('claude.recommendDismissed'), false, 'a card not shown now is not closed');
    await dismiss('claude', '/h/.claude-work');
    assert.deepEqual(recommended(), [undefined, '/h/.claude-work'], 'only the closed page hides its card');
    // A better account becomes the recommendation: a new situation shows the card
    extra = [{ kind: 'named', name: 'other', label: 'other', dir: '/h/.claude-other', dirLabel: '~/.claude-other', loggedIn: true, isCurrent: false, usage: usage(0) }];
    assert.deepEqual(recommended(), ['/h/.claude-other', '/h/.claude-other']);
    extra = [];
    assert.deepEqual(recommended(), [undefined, '/h/.claude-work'], 'the closed pair stays hidden while it comes up again');
    // The current account recovers: the closed card is released, so the next drop shows it again
    currentUsed = 50;
    assert.deepEqual(recommended(), [undefined, undefined]);
    await new Promise((r) => setImmediate(r));
    assert.equal(memento.data.has('claude.recommendDismissed'), false);
    currentUsed = 95;
    assert.deepEqual(recommended(), ['/h/.claude-work', '/h/.claude-work']);
  } finally { h.panel.dispose(); resetConfig(); }
});

test('a registered account whose directory became a regular file still renders as a row (shared unknown)', async () => {
  const tmp = makeTempHome('panel-degraded');
  try {
    const dir = path.join(tmp.home, '.claude-file');
    fs.writeFileSync(dir, 'not a directory');
    const memento = new MemoryMemento();
    const store = new AccountStore(memento);
    await memento.update('accounts', [{ name: 'file', dir }]);
    const rows = claudePanelSource(store, new LabelStore(memento, 'claude.labels')).accounts();
    const row = rows.find((r) => r.dir === dir);
    assert.ok(row, 'the row is rendered');
    // lstat below a regular file: ENOTDIR on POSIX (the check throws, the flag is unknown), ENOENT on Windows (not shared)
    assert.equal(row.shared, process.platform === 'win32' ? false : undefined);
    assert.equal(sharedFlag(() => { throw new Error('ENOTDIR'); }), undefined);
    assert.equal(sharedFlag(() => true), true);
  } finally { tmp.restore(); }
});

test('the reload banner names the account that is current now: another window\'s switch or a rename updates it', () => {
  resetConfig();
  let current = '/h/.claude-work';
  let workLabel = 'work';
  const rows = (): AccountView[] => [
    { kind: 'default', name: 'default', label: 'default', dir: '/h/.claude', dirLabel: '~/.claude', loggedIn: true, isCurrent: current === '/h/.claude' },
    { kind: 'named', name: 'work', label: workLabel, dir: '/h/.claude-work', dirLabel: '~/.claude-work', loggedIn: true, isCurrent: current === '/h/.claude-work' },
  ];
  const h = harness({ accounts: rows, enabled: () => true, pendingDir: () => undefined, watchTargets: () => [] });
  const banner = (): string | undefined => {
    h.messages.length = 0;
    h.receive({ type: 'ready' });
    const msg = h.messages[0];
    return msg.type === 'state' ? msg.state.claude.switchedTo : undefined;
  };
  try {
    h.panel.setSwitchedTo('work');
    assert.equal(banner(), 'work');
    workLabel = 'Office';
    assert.equal(banner(), 'Office');
    current = '/h/.claude';
    assert.equal(banner(), 'default');
  } finally { h.dispose(); }
});
