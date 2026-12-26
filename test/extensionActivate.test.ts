// activate() end to end in a temporary HOME with the vscode stub and a fake claude CLI (childProcess.spawn mocked:
// the real CLI never runs). Every extension subscription is disposed after each test, so no timer keeps running.
import { afterEach, beforeEach, test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { EventEmitter } from 'node:events';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { PassThrough } from 'node:stream';
import type * as vscode from 'vscode';
import { activate } from '../src/extension';
import { setLocale, t } from '../src/i18n';
import { CLAUDE_REFRESH_ALL_USAGE_COMMAND, CLAUDE_REFRESH_USAGE_COMMAND } from '../src/statusBar';
import { commands, extensions, statusBarItems, resetConfig, setConfig, window } from './stubs/vscode';
import { makeTempHome, MemoryMemento, POSIX_ONLY, withEnv, type TempHome } from './helpers';

let tmp: TempHome;
let subscriptions: Array<{ dispose(): unknown }> = [];
// Activation refreshes the public model lists in the background: no test may reach the network
const realFetch = globalThis.fetch;
beforeEach(() => {
  tmp = makeTempHome('activate');
  globalThis.fetch = async () => { throw new Error('tests are offline'); };
});
afterEach(() => {
  globalThis.fetch = realFetch;
  for (const s of subscriptions) s.dispose();
  subscriptions = [];
  resetConfig();
  setLocale('en');
  tmp.restore();
});

async function activateExtension(): Promise<void> {
  const ctx = { globalState: new MemoryMemento(), subscriptions, extensionUri: { path: '/ext' }, extension: { packageJSON: { version: '0.0.0' } } };
  await activate(ctx as unknown as vscode.ExtensionContext);
}

function writeIdentity(file: string, account: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ oauthAccount: { emailAddress: `${account}@example.com`, accountUuid: account, organizationUuid: 'org' } }));
}

class Child extends EventEmitter {
  stdin = new PassThrough();
  stdout = new PassThrough();
  exitCode: number | null = null;
  signalCode: NodeJS.Signals | null = null;
  kill(): boolean { return true; }
}
const usageAnswer = (response: unknown): string => JSON.stringify({ type: 'control_response', response: { subtype: 'success', request_id: 'planswap-usage', response } });
const withoutLimits = usageAnswer({ behaviors: null, rate_limits: null });
const denied = [{ type: 'assistant', error: 'oauth_org_not_allowed' }, { type: 'result', subtype: 'success', is_error: true }];

/** Fake claude: the usage query is answered with usage (default: no limit data), the subscription probe with an access denial. */
function fakeClaude(ctx: TestContext, usage: () => string = () => withoutLimits): Array<{ dir: string | undefined; probe: boolean }> {
  const calls: Array<{ dir: string | undefined; probe: boolean }> = [];
  ctx.mock.method(childProcess, 'spawn', ((command: string, args: string[], options: childProcess.SpawnOptions) => {
    assert.equal(command, 'claude');
    const probe = args.includes('Reply with OK.');
    calls.push({ dir: options.env?.CLAUDE_CONFIG_DIR, probe });
    const child = new Child();
    queueMicrotask(() => {
      child.stdout.end(probe ? JSON.stringify(denied) : usage());
      child.exitCode = probe ? 1 : 0;
      child.emit('exit', child.exitCode, null);
    });
    return child;
  }) as unknown as typeof childProcess.spawn);
  return calls;
}

test('a manual refresh of a current account confirmed unavailable still queries it', POSIX_ONLY, async (ctx) => {
  ctx.mock.timers.enable({ apis: ['Date'], now: 1_700_000_000_000 });
  writeIdentity(path.join(tmp.home, '.claude.json'), 'current');
  const calls = fakeClaude(ctx);
  await activateExtension();
  await commands.registered[CLAUDE_REFRESH_USAGE_COMMAND]();
  assert.deepEqual(calls.map((c) => c.probe), [false, true], 'missing limit data triggers the probe, which confirms the denial');
  ctx.mock.timers.setTime(1_700_000_000_000 + 61_000);
  await commands.registered[CLAUDE_REFRESH_USAGE_COMMAND]();
  assert.deepEqual(calls.map((c) => c.probe), [false, true, false], 'the manual refresh queries usage; no automatic probe follows the denial');
});

test('a CLI too old for the usage query stops automatic checks until a manual refresh gets another answer', POSIX_ONLY, async (ctx) => {
  const start = 1_700_000_000_000;
  ctx.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: start });
  writeIdentity(path.join(tmp.home, '.claude.json'), 'current');
  writeIdentity(path.join(tmp.home, '.claude-work', '.claude.json'), 'work');
  let usage = usageAnswer({ behaviors: {}, rate_limits: { limits: [] } });
  const calls = fakeClaude(ctx, () => usage);
  const settle = async (): Promise<void> => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
  await activateExtension();
  ctx.mock.timers.tick(20_000);
  await settle();
  assert.equal(calls.length, 1, 'the first automatic check finds the CLI outdated; the other account is not queried');
  ctx.mock.timers.tick(60 * 60_000);
  await settle();
  assert.equal(calls.length, 1, 'no automatic check follows');
  usage = withoutLimits;
  await commands.registered[CLAUDE_REFRESH_USAGE_COMMAND]();
  const after = calls.length;
  assert.ok(after > 1, 'a manual refresh still queries');
  ctx.mock.timers.tick(20 * 60_000);
  await settle();
  assert.ok(calls.length > after, 'automatic checks resume');
});

test('usage can run both local-bin CLIs when PATH and official extensions are empty', POSIX_ONLY, async (ctx) => {
  const bin = path.join(tmp.home, '.local', 'bin');
  fs.mkdirSync(bin, { recursive: true });
  for (const name of ['claude', 'codex']) fs.writeFileSync(path.join(bin, name), '', { mode: 0o755 });
  writeIdentity(path.join(tmp.home, '.claude.json'), 'current');
  fs.mkdirSync(path.join(tmp.home, '.codex'));
  fs.writeFileSync(path.join(tmp.home, '.codex', 'auth.json'), '{}');
  const attempts: string[] = [];
  ctx.mock.method(childProcess, 'spawn', (command: string) => {
    attempts.push(command);
    throw Object.assign(new Error('fake spawn'), { code: path.isAbsolute(command) ? 'EACCES' : 'ENOENT' });
  });
  await withEnv({ PATH: tmp.home }, async () => {
    await activateExtension();
    await commands.registered[CLAUDE_REFRESH_USAGE_COMMAND]();
    await commands.registered['planswap.codex.refreshUsage']();
  });
  for (const name of ['claude', 'codex']) {
    assert.deepEqual(attempts.filter((c) => path.basename(c) === name), [name, path.join(bin, name)]);
  }
});

test('activation, extension changes, focus and Refresh detect tools without running them', POSIX_ONLY, async (ctx) => {
  const originalPath = process.env.PATH;
  process.env.PATH = tmp.home;
  try {
    const changed = ctx.mock.method(extensions, 'onDidChange');
    const focus = ctx.mock.method(window, 'onDidChangeWindowState');
    let installed = '';
    ctx.mock.method(extensions, 'getExtension', (id: string) => id === installed ? { extensionPath: tmp.home } : undefined);
    await activateExtension();
    const item = statusBarItems.at(-1)!;
    assert.equal(item.visible, false);
    installed = 'openai.chatgpt';
    (changed.mock.calls[0].arguments[0] as () => void)();
    assert.equal(item.text, '$(dashboard) Codex');
    installed = '';
    const cli = path.join(tmp.home, 'claude');
    fs.writeFileSync(cli, '', { mode: 0o755 });
    for (const call of focus.mock.calls) (call.arguments[0] as (event: { focused: boolean }) => void)({ focused: true });
    assert.equal(item.text, '$(dashboard) Claude');
    fs.unlinkSync(cli);
    await commands.registered['planswap.refresh']();
    assert.equal(item.visible, false);
    fs.mkdirSync(path.join(tmp.home, '.codex-work'));
    await commands.registered['planswap.refresh']();
    assert.equal(item.text, '$(dashboard) Codex');
  } finally {
    if (originalPath === undefined) delete process.env.PATH;
    else process.env.PATH = originalPath;
  }
});

test('the sidebar page is kept while it is hidden, so showing it again waits for nothing', POSIX_ONLY, async (ctx) => {
  const registered = ctx.mock.method(window, 'registerWebviewViewProvider', () => ({ dispose() {} }));
  await activateExtension();
  assert.deepEqual(registered.mock.calls.map((c) => (c.arguments as unknown[])[2]), [{ webviewOptions: { retainContextWhenHidden: true } }]);
});

test('refresh-all joins its skipped-accounts sentence with the locale separator', POSIX_ONLY, async (ctx) => {
  setConfig('planswap', 'language', 'zh-cn');
  writeIdentity(path.join(tmp.home, '.claude.json'), 'current');
  writeIdentity(path.join(tmp.home, '.claude-work', '.claude.json'), 'work');
  fakeClaude(ctx);
  const messages: string[] = [];
  ctx.mock.method(window, 'showInformationMessage', async (message: string) => { messages.push(message); return undefined; });
  ctx.mock.method(window, 'showWarningMessage', async (message: string) => { messages.push(message); return undefined; });
  await activateExtension();
  // The current account is now in the manual cooldown, so refresh-all skips it
  await commands.registered[CLAUDE_REFRESH_USAGE_COMMAND]();
  messages.length = 0;
  await commands.registered[CLAUDE_REFRESH_ALL_USAGE_COMMAND]();
  const skipped = t('usage.allSkipped', { n: 1 });
  const summary = messages.find((m) => m.includes(skipped));
  assert.ok(summary, JSON.stringify(messages));
  assert.ok(!summary.includes(` ${skipped}`), summary);
});

test('a state folder that cannot be created only warns: activation still registers the commands', POSIX_ONLY, async (ctx) => {
  const errors: string[] = [];
  ctx.mock.method(window, 'showErrorMessage', async (message: string) => { errors.push(message); return undefined; });
  // A file where ~/.config/planswap should be
  fs.mkdirSync(path.join(tmp.home, '.config'), { recursive: true });
  fs.writeFileSync(path.join(tmp.home, '.config', 'planswap'), '');
  await activateExtension();
  assert.ok(commands.registered[CLAUDE_REFRESH_USAGE_COMMAND]);
  assert.ok(errors.length >= 1, 'the state file problem is reported');
});

test('an unwritable state folder without a state file only warns and names the file', { skip: (POSIX_ONLY.skip || process.getuid?.() === 0) && 'Linux, not root' }, async (ctx) => {
  const errors: string[] = [];
  ctx.mock.method(window, 'showErrorMessage', async (message: string) => { errors.push(message); return undefined; });
  const stateDir = path.join(tmp.home, '.config', 'planswap');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.chmodSync(stateDir, 0o500);
  try {
    await activateExtension();
  } finally { fs.chmodSync(stateDir, 0o700); }
  assert.ok(commands.registered[CLAUDE_REFRESH_USAGE_COMMAND]);
  assert.ok(errors.some((m) => m.includes(path.join(stateDir, 'state.json')) && m.includes('EACCES')), JSON.stringify(errors));
});
