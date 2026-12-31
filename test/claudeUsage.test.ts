import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { PassThrough } from 'node:stream';
import type { SpawnOptions } from 'node:child_process';
import {
  CLAUDE_USAGE_MAX_AGE_MS, findBundledClaude, oneAtATime, parseUsageCache, queryClaudeUsage, queryEach, readClaudeUsage, readUsageFetchedAt, usageEnv,
  type ClaudeUsageChild, type ClaudeUsageSpawn,
} from '../src/claudeUsage';
import { ClaudeUsageMonitor, ClaudeUsageQueries, type ClaudeUsageState } from '../src/claudeUsageMonitor';
import { StatusBar, claudeUsageParts } from '../src/statusBar';
import { claudeUsageFailureText } from '../src/usageText';
import { htmlText, statusBarItems, tooltipText, setConfig, resetConfig } from './stubs/vscode';
import { claudePanelSource, SHOW_MODEL_LIMITS_SETTING } from '../src/accountsPanel';
import { AccountStore } from '../src/accounts';
import { LabelStore } from '../src/labels';
import { setLocale } from '../src/i18n';
import { OtherAccountChecks } from '../src/usageOthers';
import { makeTempHome, MemoryMemento, POSIX_ONLY, withEnv } from './helpers';

const NOW = Date.parse('2026-10-01T12:00:00Z');
const iso = (ms: number): string => new Date(ms).toISOString();
const HOUR = 3600_000;

function cache(over: Record<string, unknown> = {}, owner = 'acct-1'): Record<string, unknown> {
  return {
    oauthAccount: { emailAddress: 'dummy@example.com', accountUuid: owner, organizationUuid: 'org-1' },
    cachedUsageUtilization: {
      fetchedAtMs: NOW - 60_000,
      accountUuid: 'acct-1',
      utilization: {
        five_hour: { utilization: 10, resets_at: iso(NOW + 2 * HOUR) },
        seven_day: { utilization: 20, resets_at: iso(NOW + 48 * HOUR) },
        limits: [
          { kind: 'session', percent: 42, resets_at: iso(NOW + 2 * HOUR) },
          { kind: 'weekly_all', percent: 7.5, resets_at: iso(NOW + 48 * HOUR) },
          { kind: 'weekly_scoped', percent: 130, resets_at: iso(NOW + 49 * HOUR), scope: { model: { id: null, display_name: 'Fable' } } },
        ],
      },
      ...over,
    },
  };
}

test('parseUsageCache reads the limits list with model scopes, clamps percentages and keeps fetchedAtMs', () => {
  const u = parseUsageCache(cache(), NOW);
  assert.deepEqual(u, {
    checkedAt: NOW - 60_000,
    windows: [
      { usedPercent: 42, windowMinutes: 300, resetsAt: (NOW + 2 * HOUR) / 1000 },
      { usedPercent: 7.5, windowMinutes: 10080, resetsAt: (NOW + 48 * HOUR) / 1000 },
      { usedPercent: 100, windowMinutes: 10080, resetsAt: (NOW + 49 * HOUR) / 1000, scope: 'Fable' },
    ],
  });
  assert.ok(!JSON.stringify(u).includes('acct-1'), 'the account UUID is never returned');
});

test('parseUsageCache never turns a limit scoped to something other than a model into a general window', () => {
  const limits = [
    { kind: 'session', percent: 42, resets_at: iso(NOW + 2 * HOUR), scope: { model: null, surface: null } },
    { kind: 'weekly_scoped', percent: 95, resets_at: iso(NOW + 49 * HOUR), scope: { surface: { display_name: 'Desktop' } } },
  ];
  const u = parseUsageCache(cache({ utilization: { limits } }), NOW);
  assert.deepEqual(u?.windows, [{ usedPercent: 42, windowMinutes: 300, resetsAt: (NOW + 2 * HOUR) / 1000 }]);
});

test('parseUsageCache falls back to five_hour / seven_day without a limits list', () => {
  const data = cache();
  const util = (data.cachedUsageUtilization as { utilization: Record<string, unknown> }).utilization;
  delete util.limits;
  assert.deepEqual(parseUsageCache(data, NOW)?.windows, [
    { usedPercent: 10, windowMinutes: 300, resetsAt: (NOW + 2 * HOUR) / 1000 },
    { usedPercent: 20, windowMinutes: 10080, resetsAt: (NOW + 48 * HOUR) / 1000 },
  ]);
});

test('parseUsageCache rejects a cache of another sign-in, without a sign-in, too old, or without data', () => {
  assert.equal(parseUsageCache(cache({}, 'acct-2'), NOW), undefined, 'another account signed in to this directory');
  assert.equal(parseUsageCache(cache({ accountUuid: undefined }), NOW), undefined);
  const noOauth = cache();
  delete noOauth.oauthAccount;
  assert.equal(parseUsageCache(noOauth, NOW), undefined);
  assert.equal(parseUsageCache(cache({ fetchedAtMs: NOW - CLAUDE_USAGE_MAX_AGE_MS }), NOW), undefined);
  assert.equal(parseUsageCache(cache({ fetchedAtMs: 'x' }), NOW), undefined);
  assert.equal(parseUsageCache(cache({ utilization: { limits: [] } }), NOW), undefined);
  assert.equal(parseUsageCache({}, NOW), undefined);
  assert.equal(parseUsageCache(null, NOW), undefined);
});

test('parseUsageCache drops windows whose reset time has passed', () => {
  const u = parseUsageCache(cache(), NOW + 3 * HOUR);
  assert.deepEqual(u?.windows.map((w) => w.windowMinutes), [10080, 10080]);
  assert.equal(parseUsageCache(cache(), NOW + 50 * HOUR), undefined);
});

test('readClaudeUsage reads ~/.claude.json for the default account and <dir>/.claude.json otherwise', POSIX_ONLY, () => {
  const tmp = makeTempHome('claude-usage-read');
  try {
    const def = path.join(tmp.home, '.claude');
    const named = path.join(tmp.home, '.claude-work');
    fs.mkdirSync(def);
    fs.mkdirSync(named);
    fs.writeFileSync(path.join(tmp.home, '.claude.json'), JSON.stringify(cache()));
    fs.writeFileSync(path.join(named, '.claude.json'), '{"half":');
    assert.equal(readClaudeUsage(def, false, NOW)?.windows.length, 3);
    assert.equal(readClaudeUsage(named, true, NOW), undefined, 'a half-written file is unknown');
    assert.equal(readClaudeUsage(path.join(tmp.home, '.claude-none'), true, NOW), undefined);
  } finally { tmp.restore(); }
});

test('usageEnv points the CLI at the file PlanSwap reads and applies the Claude Code setting variables', POSIX_ONLY, () => {
  const tmp = makeTempHome('claude-usage-env');
  try {
    const home = path.join(tmp.home, '.claude');
    const base = { PATH: '/bin', ANTHROPIC_API_KEY: 'host-key', HTTPS_PROXY: 'http://old' };
    const def = usageEnv(home, false, base, { ANTHROPIC_API_KEY: '', HTTPS_PROXY: 'http://proxy' });
    assert.equal(def.CLAUDE_CONFIG_DIR, undefined, 'the default ~/.claude uses ~/.claude.json');
    assert.equal(def.PATH, '/bin');
    assert.equal(def.ANTHROPIC_API_KEY, '', 'a variable cleared by the setting is not inherited');
    assert.equal(def.HTTPS_PROXY, 'http://proxy');
    assert.equal(base.ANTHROPIC_API_KEY, 'host-key', 'the base environment is not changed');
    assert.equal(usageEnv(home, true, base).CLAUDE_CONFIG_DIR, home);
    assert.equal(usageEnv(path.join(tmp.home, '.claude-work'), true, base).CLAUDE_CONFIG_DIR, path.join(tmp.home, '.claude-work'));
    // The extension host itself runs with CLAUDE_CONFIG_DIR: ~/.claude is then an ordinary folder with its own info file
    withEnv({ CLAUDE_CONFIG_DIR: path.join(tmp.home, 'elsewhere') }, () => {
      assert.equal(usageEnv(home, false, process.env).CLAUDE_CONFIG_DIR, home);
      assert.equal(usageEnv(path.join(tmp.home, 'elsewhere'), false, process.env).CLAUDE_CONFIG_DIR, path.join(tmp.home, 'elsewhere'));
    });
  } finally { tmp.restore(); }
});

test('usageEnv keeps an inherited CLAUDE_CONFIG_DIR spelling that names the same folder (macOS Keychain item names)', () => {
  const tmp = makeTempHome('claude-usage-env-raw');
  try {
    const dir = path.join(tmp.home, 'cfg');
    fs.mkdirSync(dir);
    const raw = dir + path.sep;
    // The host's own spelling (the default account when the editor runs with it) and a hand-written setting value
    assert.equal(usageEnv(dir, true, { CLAUDE_CONFIG_DIR: raw }).CLAUDE_CONFIG_DIR, raw);
    assert.equal(usageEnv(dir, true, {}, { CLAUDE_CONFIG_DIR: raw }).CLAUDE_CONFIG_DIR, raw);
    // Another folder's value is replaced by the resolved path
    assert.equal(usageEnv(dir, true, { CLAUDE_CONFIG_DIR: path.join(tmp.home, 'other') }).CLAUDE_CONFIG_DIR, dir);
  } finally { tmp.restore(); }
});

interface FakeRun { command: string; args: string[]; options: SpawnOptions; child: FakeChild }
class FakeChild extends EventEmitter implements ClaudeUsageChild {
  stdin = new PassThrough();
  stdout = new PassThrough();
  exitCode: number | null = null;
  signalCode: NodeJS.Signals | null = null;
  killed = false;
  pid?: number;
  kill(): boolean {
    this.killed = true;
    this.signalCode = 'SIGTERM';
    return true;
  }
}

// behave: what the fake claude does once started (write the cache, print, exit)
function fakeSpawn(behave: (child: FakeChild) => void): { spawn: ClaudeUsageSpawn; runs: FakeRun[] } {
  const runs: FakeRun[] = [];
  const spawn: ClaudeUsageSpawn = (command, args, options) => {
    const child = new FakeChild();
    runs.push({ command, args, options, child });
    setImmediate(() => behave(child));
    return child;
  };
  return { spawn, runs };
}

// stream-json: one message per line
const lines = (messages: unknown[]): string => messages.map((m) => JSON.stringify(m) + '\n').join('');
function answer(child: FakeChild, output: string | unknown[], code = 0): void {
  child.stdout.end(typeof output === 'string' ? output : lines(output));
  child.exitCode = code;
  child.emit('exit', code, null);
}

const ARGS = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--setting-sources', 'user'];
const LIMITS = [{ kind: 'session', percent: 42, resets_at: iso(NOW + 2 * HOUR) }];
const response = (over: Record<string, unknown>): unknown => ({ type: 'control_response', response: { subtype: 'success', request_id: 'planswap-usage', ...over } });
const reportOutput = (report: unknown): unknown[] => [{ type: 'system', subtype: 'hook_started' }, response({ response: report })];
const usageOutput = (limits: unknown = LIMITS): unknown[] => reportOutput({ behaviors: null, rate_limits: { limits } });

test('structured refresh accepts an official recent cache hit without advancing its timestamp', async () => {
  const tmp = makeTempHome('claude-report-cache-hit');
  try {
    fs.writeFileSync(path.join(tmp.home, '.claude.json'), JSON.stringify(cache()));
    const f = fakeSpawn((child) => answer(child, usageOutput()));
    assert.deepEqual(await queryClaudeUsage(tmp.home, true, { spawn: f.spawn, now: () => NOW }), { ok: true });
    assert.equal(readClaudeUsage(tmp.home, true, NOW)?.checkedAt, NOW - 60_000);
    assert.equal(f.runs.length, 1);
  } finally { tmp.restore(); }
});

test('structured refresh rejects unavailable rows even when the owned cache is only 80 seconds old', async () => {
  const tmp = makeTempHome('claude-report-unavailable');
  try {
    fs.writeFileSync(path.join(tmp.home, '.claude.json'), JSON.stringify(cache({ fetchedAtMs: NOW - 80_000 })));
    const f = fakeSpawn((child) => answer(child, usageOutput(null)));
    assert.deepEqual(await queryClaudeUsage(tmp.home, true, { spawn: f.spawn, now: () => NOW }), { ok: false, reason: 'noUsage' });
    assert.equal(readClaudeUsage(tmp.home, true, NOW)?.checkedAt, NOW - 80_000);
  } finally { tmp.restore(); }
});

test('a CLI that does not know the request or ignores skip_behaviors is outdated and never retried', async () => {
  const tmp = makeTempHome('claude-report-outdated');
  try {
    fs.writeFileSync(path.join(tmp.home, '.claude.json'), JSON.stringify(cache()));
    const unsupported = response({ subtype: 'error', error: 'Unsupported control request subtype: get_usage' });
    for (const output of [[unsupported], reportOutput({ behaviors: { week: {} }, rate_limits: { limits: LIMITS } })]) {
      const f = fakeSpawn((child) => answer(child, output));
      assert.deepEqual(await queryClaudeUsage(tmp.home, true, { spawn: f.spawn, now: () => NOW,
        fallback: () => assert.fail('an outdated CLI must not retry another executable') }), { ok: false, reason: 'cliOutdated' });
      assert.equal(f.runs.length, 1);
    }
  } finally { tmp.restore(); }
});

test('structured refresh accepts an empty cache without reviving old quota fields', async () => {
  const tmp = makeTempHome('claude-report-empty');
  try {
    const data = cache();
    (data.cachedUsageUtilization as { utilization: Record<string, unknown> }).utilization.limits = [];
    fs.writeFileSync(path.join(tmp.home, '.claude.json'), JSON.stringify(data));
    assert.equal(readClaudeUsage(tmp.home, true, NOW), undefined);
    const f = fakeSpawn((child) => answer(child, usageOutput([])));
    assert.deepEqual(await queryClaudeUsage(tmp.home, true, { spawn: f.spawn, now: () => NOW }), { ok: true });
    assert.equal(readClaudeUsage(tmp.home, true, NOW), undefined);
  } finally { tmp.restore(); }
});

test('explicit empty, null and malformed cache limits never revive older quota fields', () => {
  for (const limits of [[], null, {}, 'invalid']) {
    const data = cache();
    (data.cachedUsageUtilization as { utilization: Record<string, unknown> }).utilization.limits = limits;
    assert.equal(parseUsageCache(data, NOW), undefined);
  }
});

test('structured refresh distinguishes missing and null data from malformed reports', async () => {
  const tmp = makeTempHome('claude-report-shapes');
  try {
    fs.writeFileSync(path.join(tmp.home, '.claude.json'), JSON.stringify(cache()));
    const cases: [unknown, string][] = [
      [{}, 'noUsage'], [{ rate_limits: null }, 'noUsage'],
      [{ rate_limits: {} }, 'noUsage'], [{ rate_limits: { limits: null } }, 'noUsage'],
      [null, 'failed'], [[], 'failed'], [{ rate_limits: [] }, 'failed'],
      [{ rate_limits: { limits: {} } }, 'failed'],
    ];
    for (const [report, reason] of cases) {
      const f = fakeSpawn((child) => answer(child, reportOutput(report)));
      assert.deepEqual(await queryClaudeUsage(tmp.home, true, { spawn: f.spawn, now: () => NOW }), { ok: false, reason });
    }
  } finally { tmp.restore(); }
});

test('structured refresh validates used row fields while accepting unknown kinds and unrelated metadata', async () => {
  const tmp = makeTempHome('claude-report-rows');
  try {
    fs.writeFileSync(path.join(tmp.home, '.claude.json'), JSON.stringify(cache()));
    for (const row of [null, {}, { ...LIMITS[0], percent: '42' }, { ...LIMITS[0], percent: Infinity },
      { ...LIMITS[0], kind: null }, { ...LIMITS[0], resets_at: 'not a timestamp' }, { ...LIMITS[0], resets_at: 0 }]) {
      const f = fakeSpawn((child) => answer(child, usageOutput([row])));
      assert.deepEqual(await queryClaudeUsage(tmp.home, true, { spawn: f.spawn, now: () => NOW }), { ok: false, reason: 'failed' });
    }
    const f = fakeSpawn((child) => answer(child, [
      { type: 'system', future_field: 'ignored' },
      ...reportOutput({ session: 'unused', rate_limits: { limits: [
        { kind: 'future_meter', percent: 42, resets_at: null, scope: 'unused', severity: {}, extra: true },
      ] } }),
    ]));
    assert.deepEqual(await queryClaudeUsage(tmp.home, true, { spawn: f.spawn, now: () => NOW }), { ok: true });
    assert.equal(readClaudeUsage(tmp.home, true, NOW)?.windows[0].windowMinutes, 300, 'report metadata never replaces cache display data');
  } finally { tmp.restore(); }
});

test('structured refresh requires exactly one successful answer to its own request', async () => {
  const tmp = makeTempHome('claude-report-protocol');
  try {
    fs.writeFileSync(path.join(tmp.home, '.claude.json'), JSON.stringify(cache()));
    const report = { rate_limits: { limits: LIMITS } };
    const good = response({ response: report });
    for (const output of [[], [good, good], [response({ request_id: 'other', response: report })],
      [response({ subtype: 'error', error: 'timed out' })], [response({ subtype: 'error' })],
      [{ type: 'control_response', response: null }], [{ type: 'assistant', response: report }],
      'private raw output', '{"type":', '{}']) {
      const f = fakeSpawn((child) => answer(child, output));
      assert.deepEqual(await queryClaudeUsage(tmp.home, true, { spawn: f.spawn, now: () => NOW }), { ok: false, reason: 'failed' });
    }
  } finally { tmp.restore(); }
});

test('structured refresh rejects abnormal exit even with a valid report and result', async () => {
  const tmp = makeTempHome('claude-report-exit');
  try {
    fs.writeFileSync(path.join(tmp.home, '.claude.json'), JSON.stringify(cache()));
    for (const signal of [null, 'SIGTERM'] as const) {
      const f = fakeSpawn((child) => {
        if (!signal) answer(child, usageOutput(), 1);
        else {
          child.stdout.end(lines(usageOutput()));
          child.signalCode = signal;
          child.emit('exit', null, signal);
        }
      });
      assert.deepEqual(await queryClaudeUsage(tmp.home, true, { spawn: f.spawn, now: () => NOW }),
        { ok: false, reason: 'failed', detail: signal ?? '1' });
    }
  } finally { tmp.restore(); }
});

test('structured refresh waits for late stdout, decodes split UTF-8 and enforces a byte limit', async () => {
  const tmp = makeTempHome('claude-report-stream');
  try {
    fs.writeFileSync(path.join(tmp.home, '.claude.json'), JSON.stringify(cache()));
    const output = usageOutput([{ ...LIMITS[0], kind: 'future_限额' }]);
    const bytes = Buffer.from(lines(output));
    const split = bytes.indexOf(Buffer.from('限')) + 1;
    const late = fakeSpawn((child) => {
      child.stdout.write(bytes.subarray(0, split));
      child.exitCode = 0;
      child.emit('exit', 0, null);
      setImmediate(() => child.stdout.end(bytes.subarray(split)));
    });
    assert.deepEqual(await queryClaudeUsage(tmp.home, true, { spawn: late.spawn, now: () => NOW }), { ok: true });
    const large = fakeSpawn((child) => child.stdout.write(lines([
      { type: 'system', text: '限'.repeat(350_000) }, ...usageOutput(),
    ])));
    assert.deepEqual(await queryClaudeUsage(tmp.home, true, { spawn: large.spawn, now: () => NOW }),
      { ok: false, reason: 'failed', detail: 'output too long' });
    assert.equal(large.runs[0].child.killed, true);
  } finally { tmp.restore(); }
});

test('structured refresh rejects changed or missing account and organization identity', async () => {
  const tmp = makeTempHome('claude-report-identity');
  try {
    const file = path.join(tmp.home, '.claude.json');
    for (const scenario of ['account', 'organization', 'signed-out', 'initially-missing'] as const) {
      fs.writeFileSync(file, JSON.stringify(scenario === 'initially-missing' ? {} : cache()));
      const f = fakeSpawn((child) => {
        const next = cache();
        if (scenario === 'account') {
          (next.oauthAccount as Record<string, unknown>).accountUuid = 'acct-2';
          (next.cachedUsageUtilization as Record<string, unknown>).accountUuid = 'acct-2';
        } else if (scenario === 'organization') (next.oauthAccount as Record<string, unknown>).organizationUuid = 'org-2';
        else if (scenario === 'signed-out') delete next.oauthAccount;
        fs.writeFileSync(file, JSON.stringify(next));
        answer(child, usageOutput());
      });
      assert.deepEqual(await queryClaudeUsage(tmp.home, true, { spawn: f.spawn, now: () => NOW }), { ok: false, reason: 'noUsage' });
    }
  } finally { tmp.restore(); }
});

test('structured refresh requires owned displayable cache data and consistent empty results', async () => {
  const tmp = makeTempHome('claude-report-cache');
  try {
    const file = path.join(tmp.home, '.claude.json');
    const cases: [Record<string, unknown>, unknown, string][] = [
      [cache({ accountUuid: 'acct-2' }), LIMITS, 'noUsage'],
      [cache({ fetchedAtMs: NOW + 120_001 }), LIMITS, 'notRefreshed'],
      [cache({ fetchedAtMs: NOW - 120_001 }), LIMITS, 'notRefreshed'],
      [cache({ utilization: undefined }), LIMITS, 'noUsage'],
      [cache({ utilization: { limits: null } }), LIMITS, 'noUsage'],
      [cache({ utilization: { limits: [] } }), LIMITS, 'noUsage'],
      [cache({ utilization: { limits: [{ ...LIMITS[0], resets_at: iso(NOW - 1) }] } }), LIMITS, 'noUsage'],
      [cache(), [], 'noUsage'],
      [cache({ utilization: {} }), [], 'noUsage'],
    ];
    for (const [data, limits, reason] of cases) {
      fs.writeFileSync(file, JSON.stringify(data));
      const f = fakeSpawn((child) => answer(child, usageOutput(limits)));
      assert.deepEqual(await queryClaudeUsage(tmp.home, true, { spawn: f.spawn, now: () => NOW }), { ok: false, reason });
    }
  } finally { tmp.restore(); }
});

test('queryClaudeUsage asks for the limits without the transcript breakdown and accepts a cache fetched during the run', async () => {
  const tmp = makeTempHome('claude-usage-query');
  try {
    const dir = path.join(tmp.home, '.claude-work');
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, '.claude.json'), JSON.stringify(cache()));
    const f = fakeSpawn((child) => {
      fs.writeFileSync(path.join(dir, '.claude.json'), JSON.stringify(cache({ fetchedAtMs: NOW })));
      answer(child, usageOutput());
    });
    assert.deepEqual(await queryClaudeUsage(dir, true, { spawn: f.spawn, now: () => NOW }), { ok: true });
    assert.equal(f.runs.length, 1);
    assert.equal(f.runs[0].command, 'claude');
    assert.deepEqual(f.runs[0].args, ARGS);
    assert.equal(f.runs[0].options.env?.CLAUDE_CONFIG_DIR, dir);
    assert.deepEqual(f.runs[0].options.stdio, ['pipe', 'pipe', 'ignore']);
    assert.equal(f.runs[0].child.stdin.writableEnded, true, 'stdin is closed, so the CLI ends after answering');
    assert.deepEqual(JSON.parse(String(f.runs[0].child.stdin.read())),
      { type: 'control_request', request_id: 'planswap-usage', request: { subtype: 'get_usage', skip_behaviors: true } });
    assert.equal(f.runs[0].child.killed, false);
  } finally { tmp.restore(); }
});

test('queryClaudeUsage reports stale or missing caches and CLI errors without exposing raw output', async () => {
  const tmp = makeTempHome('claude-usage-fail');
  try {
    const dir = path.join(tmp.home, '.claude-work');
    fs.mkdirSync(dir);
    const file = path.join(dir, '.claude.json');
    // A valid report does not make a stale display cache usable.
    fs.writeFileSync(file, JSON.stringify(cache({ fetchedAtMs: NOW - 10 * 60_000 })));
    const stale = fakeSpawn((child) => answer(child, usageOutput()));
    assert.deepEqual(await queryClaudeUsage(dir, true, { spawn: stale.spawn, now: () => NOW }), { ok: false, reason: 'notRefreshed' });

    // Offline with a cache too old to show: still reported as not refreshed
    fs.writeFileSync(file, JSON.stringify(cache({ fetchedAtMs: NOW - 2 * CLAUDE_USAGE_MAX_AGE_MS })));
    const old = fakeSpawn((child) => answer(child, usageOutput()));
    assert.deepEqual(await queryClaudeUsage(dir, true, { spawn: old.spawn, now: () => NOW }), { ok: false, reason: 'notRefreshed' });

    fs.writeFileSync(file, JSON.stringify({ oauthAccount: { accountUuid: 'acct-1' } }));
    const none = fakeSpawn((child) => answer(child, usageOutput()));
    assert.deepEqual(await queryClaudeUsage(dir, true, { spawn: none.spawn, now: () => NOW }), { ok: false, reason: 'noUsage' });

    const err = fakeSpawn((child) => answer(child, usageOutput(), 1));
    assert.deepEqual(await queryClaudeUsage(dir, true, { spawn: err.spawn, now: () => NOW }), { ok: false, reason: 'failed', detail: '1' });

    const garbage = fakeSpawn((child) => answer(child, 'x'.repeat(500)));
    const g = await queryClaudeUsage(dir, true, { spawn: garbage.spawn, now: () => NOW });
    assert.equal(g.ok, false);
    assert.deepEqual(g, { ok: false, reason: 'failed' }, 'raw output is never returned');

    const silent = fakeSpawn((child) => answer(child, '', 3));
    assert.deepEqual(await queryClaudeUsage(dir, true, { spawn: silent.spawn, now: () => NOW }), { ok: false, reason: 'failed', detail: '3' });
  } finally { tmp.restore(); }
});

test('queryClaudeUsage reports a missing CLI and ends a hanging one after the timeout', POSIX_ONLY, async () => {
  const tmp = makeTempHome('claude-usage-timeout');
  try {
    const dir = path.join(tmp.home, '.claude-work');
    fs.mkdirSync(dir);
    const missing: ClaudeUsageSpawn = () => {
      const child = new FakeChild();
      setImmediate(() => child.emit('error', Object.assign(new Error('spawn claude ENOENT'), { code: 'ENOENT' })));
      return child;
    };
    assert.deepEqual(await queryClaudeUsage(dir, true, { spawn: missing }), { ok: false, reason: 'cliMissing' });

    const hang = fakeSpawn(() => undefined);
    assert.deepEqual(await queryClaudeUsage(dir, true, { spawn: hang.spawn, timeoutMs: 20 }), { ok: false, reason: 'timeout' });
    assert.equal(hang.runs[0].child.killed, true, 'only the started child is ended');
  } finally { tmp.restore(); }
});

test('queryClaudeUsage falls back to claude.cmd through the shell on Windows and ends that tree on timeout', async () => {
  const tmp = makeTempHome('claude-usage-win');
  try {
    const bin = path.join(tmp.home, 'bin');
    fs.mkdirSync(bin);
    fs.writeFileSync(path.join(bin, 'claude.cmd'), '');
    const runs: FakeRun[] = [];
    const spawn: ClaudeUsageSpawn = (command, args, options) => {
      const child = new FakeChild();
      child.pid = 4242;
      runs.push({ command, args, options, child });
      if (!options.shell) setImmediate(() => child.emit('error', Object.assign(new Error('ENOENT'), { code: 'ENOENT' })));
      return child;
    };
    const killed: number[] = [];
    const r = await withEnv({ PATH: bin }, () => queryClaudeUsage(path.join(tmp.home, '.claude-work'), true,
      // The deadline leaves a slow CI runner time to report ENOENT for claude and start claude.cmd before it expires
      { spawn, platform: 'win32', timeoutMs: 300, graceMs: 20, killTree: (pid) => killed.push(pid),
        fallback: () => assert.fail('a running shim must not fall back on timeout') }));
    assert.deepEqual(r, { ok: false, reason: 'timeout' });
    assert.equal(runs.length, 2);
    assert.equal(runs[1].command, 'claude.cmd ' + ARGS.join(' '));
    assert.deepEqual(runs[1].args, []);
    assert.equal(runs[1].options.shell, true);
    assert.deepEqual(killed, [4242], 'the tree of the started cmd.exe is ended');
    assert.equal(runs[1].child.killed, false);
  } finally { tmp.restore(); }
});

test('queryClaudeUsage uses a bundled executable without a shell and preserves each account environment', async () => {
  const tmp = makeTempHome('claude-usage-bundled');
  try {
    const bundled = path.join(tmp.home, 'Claude Extension', 'claude.exe');
    for (const explicit of [false, true]) {
      const dir = path.join(tmp.home, explicit ? '.claude-work' : '.claude');
      fs.mkdirSync(dir);
      const info = path.join(explicit ? dir : tmp.home, '.claude.json');
      fs.writeFileSync(info, JSON.stringify(cache()));
      let discovered = 0;
      const f = fakeSpawn((child) => {
        if (f.runs.length === 1) child.emit('error', Object.assign(new Error('missing'), { code: 'ENOENT' }));
        else {
          fs.writeFileSync(info, JSON.stringify(cache({ fetchedAtMs: NOW })));
          answer(child, usageOutput());
        }
      });
      const result = await withEnv({ PATH: tmp.home }, () => queryClaudeUsage(dir, explicit, {
        spawn: f.spawn, platform: 'win32', now: () => NOW,
        env: { ANTHROPIC_API_KEY: '', HTTPS_PROXY: 'http://proxy' },
        fallback: () => { discovered++; assert.equal(f.runs.length, 1); return bundled; },
      }));
      assert.deepEqual(result, { ok: true });
      assert.equal(discovered, 1);
      assert.deepEqual(f.runs.map((r) => r.command), ['claude', bundled]);
      const run = f.runs[1];
      assert.equal(Boolean(run.options.shell), false, 'a path with spaces is passed directly to spawn');
      assert.deepEqual(run.args, ARGS);
      assert.deepEqual(run.options.env, f.runs[0].options.env);
      assert.equal(run.options.env?.CLAUDE_CONFIG_DIR, explicit ? dir : undefined);
      assert.equal(run.options.env?.ANTHROPIC_API_KEY, '');
      assert.equal(run.options.env?.HTTPS_PROXY, 'http://proxy');
      assert.equal(run.options.cwd, tmp.home);
      assert.equal(run.options.windowsHide, true);
      assert.deepEqual(run.options.stdio, ['pipe', 'pipe', 'ignore']);
    }
  } finally { tmp.restore(); }
});

test('queryClaudeUsage tries the Windows shim before its bundled fallback and stops when all are missing', async () => {
  const tmp = makeTempHome('claude-usage-fallback-order');
  try {
    fs.writeFileSync(path.join(tmp.home, 'claude.cmd'), '');
    const bundled = path.join(tmp.home, 'extension', 'claude.exe');
    for (const target of [bundled, undefined]) {
      let discovered = 0;
      const f = fakeSpawn((child) => child.emit('error', Object.assign(new Error('missing'), { code: 'ENOENT' })));
      const result = await withEnv({ PATH: tmp.home }, () => queryClaudeUsage(tmp.home, true, {
        spawn: f.spawn, platform: 'win32',
        fallback: () => { discovered++; assert.equal(f.runs.length, 2); return target; },
      }));
      assert.deepEqual(result, { ok: false, reason: 'cliMissing' });
      assert.equal(discovered, 1);
      assert.equal(f.runs[0].command, 'claude');
      assert.match(f.runs[1].command, /^claude\.cmd -p --input-format stream-json /);
      assert.equal(f.runs[1].options.shell, true);
      assert.equal(f.runs.length, target ? 3 : 2);
      if (target) {
        assert.equal(f.runs[2].command, target);
        assert.equal(Boolean(f.runs[2].options.shell), false);
      }
    }
  } finally { tmp.restore(); }
});

test('queryClaudeUsage never discovers a fallback after success, CLI errors, cache failures or timeout', async () => {
  const tmp = makeTempHome('claude-usage-no-fallback');
  try {
    const dir = path.join(tmp.home, '.claude-work');
    fs.mkdirSync(dir);
    const file = path.join(dir, '.claude.json');
    for (const scenario of ['success', 'authentication', 'spawn-error', 'stale', 'wrong-account', 'timeout'] as const) {
      fs.writeFileSync(file, JSON.stringify(cache({ fetchedAtMs: scenario === 'stale' ? NOW - HOUR : NOW }, scenario === 'wrong-account' ? 'acct-2' : 'acct-1')));
      const f = fakeSpawn((child) => {
        if (scenario === 'timeout') return;
        if (scenario === 'spawn-error') child.emit('error', Object.assign(new Error('denied'), { code: 'EACCES' }));
        else answer(child, scenario === 'authentication' ? [response({ subtype: 'error', error: 'Not logged in' })] : usageOutput());
      });
      const result = await queryClaudeUsage(dir, true, {
        spawn: f.spawn, platform: 'win32', now: () => NOW, timeoutMs: scenario === 'timeout' ? 20 : 1000,
        fallback: () => assert.fail(`must not discover fallback after ${scenario}`),
      });
      const reason = scenario === 'authentication' || scenario === 'spawn-error' ? 'failed'
        : scenario === 'stale' ? 'notRefreshed' : scenario === 'wrong-account' ? 'noUsage' : scenario;
      assert.equal(result.ok ? 'success' : result.reason, reason);
      assert.equal(f.runs.length, 1);
    }
  } finally { tmp.restore(); }
});

test('queryClaudeUsage does not start a fallback after cancellation or an exhausted total deadline', async () => {
  const tmp = makeTempHome('claude-usage-fallback-boundary');
  try {
    for (const scenario of ['cancelled', 'timeout'] as const) {
      const abort = new AbortController();
      let now = NOW;
      const f = fakeSpawn((child) => {
        child.emit('error', Object.assign(new Error('missing'), { code: 'ENOENT' }));
        if (scenario === 'cancelled') abort.abort();
        else now += 1000;
      });
      const result = await queryClaudeUsage(tmp.home, true, {
        spawn: f.spawn, platform: 'linux', signal: abort.signal, now: () => now, timeoutMs: 1000,
        fallback: () => path.join(tmp.home, 'claude'),
      });
      assert.deepEqual(result, scenario === 'cancelled' ? { ok: false, reason: 'failed', detail: 'cancelled' } : { ok: false, reason: 'timeout' });
      assert.equal(f.runs.length, 1);
    }
  } finally { tmp.restore(); }
});

test('queryClaudeUsage gives the bundled process only the time remaining in the whole query', async (t) => {
  const tmp = makeTempHome('claude-usage-fallback-deadline');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  try {
    let now = NOW;
    const f = fakeSpawn((child) => {
      if (f.runs.length === 1) {
        now += 900;
        child.emit('error', Object.assign(new Error('missing'), { code: 'ENOENT' }));
      }
    });
    const pending = queryClaudeUsage(tmp.home, true, {
      spawn: f.spawn, platform: 'linux', now: () => now, timeoutMs: 1000,
      fallback: () => path.join(tmp.home, 'claude'),
    });
    await new Promise((r) => setImmediate(r));
    assert.equal(f.runs.length, 2);
    t.mock.timers.tick(99);
    assert.equal(f.runs[1].child.killed, false);
    t.mock.timers.tick(1);
    assert.equal(f.runs[1].child.killed, true);
    assert.deepEqual(await pending, { ok: false, reason: 'timeout' });
  } finally { t.mock.timers.reset(); tmp.restore(); }
});

test('queryClaudeUsage cancels the running bundled child without starting another process', async () => {
  const tmp = makeTempHome('claude-usage-bundled-abort');
  try {
    const abort = new AbortController();
    const f = fakeSpawn((child) => {
      if (f.runs.length === 1) child.emit('error', Object.assign(new Error('missing'), { code: 'ENOENT' }));
      else abort.abort();
    });
    const result = await queryClaudeUsage(tmp.home, true, {
      spawn: f.spawn, platform: 'linux', signal: abort.signal,
      fallback: () => path.join(tmp.home, 'claude'),
    });
    assert.deepEqual(result, { ok: false, reason: 'failed', detail: 'cancelled' });
    assert.equal(f.runs.length, 2);
    assert.equal(f.runs[1].child.killed, true);
  } finally { tmp.restore(); }
});

test('findBundledClaude finds only files in supported layouts, preferring the current architecture', () => {
  const tmp = makeTempHome('claude-bundled-layouts');
  try {
    for (const platform of ['linux', 'win32', 'darwin'] as const) {
      const extension = path.join(tmp.home, platform);
      const name = platform === 'win32' ? 'claude.exe' : 'claude';
      const legacy = path.join(extension, 'resources', 'native-binary', name);
      const x64 = path.join(extension, 'resources', 'native-binaries', `${platform}-x64`, name);
      const arm64 = path.join(extension, 'resources', 'native-binaries', `${platform}-arm64`, name);
      assert.equal(findBundledClaude(extension, platform, 'x64'), undefined);
      fs.mkdirSync(path.dirname(legacy), { recursive: true });
      fs.writeFileSync(legacy, '');
      assert.equal(findBundledClaude(extension, platform, 'arm64'), legacy);
      fs.mkdirSync(path.dirname(x64), { recursive: true });
      fs.writeFileSync(x64, '');
      assert.equal(findBundledClaude(extension, platform, 'x64'), x64);
      assert.equal(findBundledClaude(extension, platform, 'arm64'), platform === 'win32' ? x64 : legacy);
      fs.mkdirSync(arm64, { recursive: true });
      assert.equal(findBundledClaude(extension, platform, 'arm64'), platform === 'win32' ? x64 : legacy, 'a directory is not an executable');
      fs.rmdirSync(arm64);
      fs.writeFileSync(arm64, '');
      assert.equal(findBundledClaude(extension, platform, 'arm64'), arm64);
      assert.equal(findBundledClaude(extension, 'freebsd', 'arm64'), undefined);
    }
  } finally { tmp.restore(); }
});

test('the monitor joins concurrent refreshes, re-checks only when stale or for another account, and keeps failures per directory', async () => {
  let dir = '/a';
  let now = 0;
  const calls: string[] = [];
  let release: (() => void) | undefined;
  let next: { ok: true } | { ok: false; reason: 'timeout' } = { ok: false, reason: 'timeout' };
  let signedIn = true;
  const states: ClaudeUsageState[] = [];
  const m = new ClaudeUsageMonitor(() => dir, (s) => states.push(s), {
    now: () => now,
    staleMs: 1000,
    eligible: () => signedIn,
    query: (d) => {
      calls.push(d);
      return new Promise((resolve) => { release = () => resolve(next); });
    },
  });
  const first = m.refresh();
  const joined = m.refreshIfStale();
  assert.equal(calls.length, 1, 'a running query is joined');
  assert.equal(m.current().checking, true);
  release!();
  await Promise.all([first, joined]);
  assert.deepEqual(m.current(), { checking: false, failure: { dir: '/a', reason: 'timeout', detail: undefined } });

  await m.refreshIfStale();
  assert.equal(calls.length, 1, 'a recent attempt, failed ones included, is not repeated');
  dir = '/b';
  signedIn = false;
  const count = states.length;
  await m.refreshIfStale();
  await m.refresh();
  assert.deepEqual(calls, ['/a'], 'a signed-out account is never queried');
  assert.deepEqual(m.current(), { checking: false }, 'the failure of /a is dropped once /b is current');
  assert.equal(states.length, count + 1, 'a skipped account does not keep notifying');
  await m.refreshIfStale();
  assert.equal(states.length, count + 1);
  signedIn = true;
  next = { ok: true };
  const other = m.refreshIfStale();
  release!();
  await other;
  assert.deepEqual(calls, ['/a', '/b'], 'a sign-in is checked at once');
  assert.deepEqual(m.current(), { checking: false, failure: undefined });
  now = 1000;
  const stale = m.refreshIfStale();
  release!();
  await stale;
  assert.equal(calls.length, 3);
  assert.ok(states.some((s) => s.checking));
});

test('the monitor skips a scheduled query while the account cache is fresh, but not a manual refresh', async () => {
  let now = 10_000;
  let cached: number | undefined = now - 500;
  let calls = 0;
  const m = new ClaudeUsageMonitor(() => '/a', () => undefined, {
    now: () => now, staleMs: 1000, cachedAt: () => cached,
    query: async () => { calls++; return { ok: true }; },
  });
  await m.refreshIfStale();
  assert.equal(calls, 0, 'refreshed elsewhere less than staleMs ago');
  now += 600;
  await m.refreshIfStale();
  assert.equal(calls, 1, 'the cache is older than staleMs');
  cached = undefined;
  await m.refreshIfStale();
  assert.equal(calls, 1, 'this window just tried: no retry before staleMs');
  await m.refresh();
  assert.equal(calls, 2, 'a manual refresh always queries');
  now += 1000;
  cached = now - 10;
  await m.refreshIfStale();
  assert.equal(calls, 2);
  now += 1000;
  cached = now + 10 * 60_000;
  await m.refreshIfStale();
  assert.equal(calls, 3, 'a cache time far in the future (clock moved back) is not fresh');
});

test('a staleMs function is read on every check, so a changed interval applies at once', async () => {
  let now = 0;
  let staleMs = 1000;
  let calls = 0;
  const m = new ClaudeUsageMonitor(() => '/a', () => undefined, {
    now: () => now, staleMs: () => staleMs,
    query: async () => { calls++; return { ok: true }; },
  });
  await m.refreshIfStale();
  assert.equal(calls, 1);
  now = 600;
  await m.refreshIfStale();
  assert.equal(calls, 1, 'within the interval');
  staleMs = 500;
  await m.refreshIfStale();
  assert.equal(calls, 2, 'the shorter interval has passed');
});

test('a cache refreshed elsewhere after a failed attempt clears that failure without querying', async () => {
  let now = 0;
  let cached: number | undefined;
  let calls = 0;
  const m = new ClaudeUsageMonitor(() => '/a', () => undefined, {
    now: () => now, staleMs: 1000, cachedAt: () => cached,
    query: async () => { calls++; return { ok: false, reason: 'timeout' }; },
  });
  await m.refresh();
  assert.equal(m.current().failure?.reason, 'timeout');
  now = 500;
  cached = 400;
  await m.refreshIfStale();
  assert.equal(calls, 1);
  assert.equal(m.current().failure, undefined);
});

test('readUsageFetchedAt returns the attributable cache time of any age', POSIX_ONLY, () => {
  const tmp = makeTempHome('claude-usage-fetched');
  try {
    const dir = path.join(tmp.home, '.claude-work');
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, '.claude.json'), JSON.stringify(cache({ fetchedAtMs: 5 })));
    assert.equal(readUsageFetchedAt(dir, true), 5);
    fs.writeFileSync(path.join(dir, '.claude.json'), JSON.stringify(cache({}, 'acct-2')));
    assert.equal(readUsageFetchedAt(dir, true), undefined);
  } finally { tmp.restore(); }
});

test('the monitor follows up once when the current account changes during a query', async () => {
  let dir = '/a';
  const calls: string[] = [];
  const m = new ClaudeUsageMonitor(() => dir, () => undefined, {
    query: async (d) => {
      calls.push(d);
      if (d === '/a') dir = '/b';
      return { ok: true };
    },
  });
  await m.refresh();
  assert.deepEqual(calls, ['/a', '/b']);
});

test('claudeUsageParts lists the general windows, without model scopes, and only this directory\'s failure', () => {
  setLocale('en');
  const usage = { checkedAt: NOW, windows: [
    { usedPercent: 3, windowMinutes: 10080, scope: 'Fable' },
    { usedPercent: 42, windowMinutes: 300 },
  ] };
  const hidden = claudeUsageParts(usage, { checking: false }, '/a', NOW);
  assert.deepEqual({ rows: hidden.rows.map(htmlText), notes: hidden.notes }, { rows: ['| 5h | ██████░░░░ | 58% |  |'], notes: [] }, 'the model-specific window is left out');
  const failed = claudeUsageParts(usage, { checking: false, failure: { dir: '/a', reason: 'notRefreshed' } }, '/a', NOW);
  assert.deepEqual(failed.notes.map(htmlText), ['_Usage check failed_']);
  assert.deepEqual(claudeUsageParts(undefined, { checking: false, failure: { dir: '/b', reason: 'timeout' } }, '/a'), { rows: [], notes: [] });
  assert.deepEqual(claudeUsageParts(undefined, { checking: true }, '/a').notes.map(htmlText), ['_Checking usage limits…_']);
  assert.deepEqual(claudeUsageParts(usage, { checking: true, failure: { dir: '/a', reason: 'timeout' } }, '/a', NOW).notes.map(htmlText), ['_Checking usage limits…_'], 'checking wins over an old failure');
});

test('claudeUsageFailureText gives the long text used by the refresh-all warning', () => {
  setLocale('en');
  assert.equal(claudeUsageFailureText({ reason: 'cliMissing' }, false), 'Usage limits unavailable: the claude command was not found.');
  assert.equal(claudeUsageFailureText({ reason: 'failed' }, false), 'Usage limits unavailable: unknown error');
  assert.equal(claudeUsageFailureText({ reason: 'notRefreshed' }, true), 'Usage limits could not be refreshed; the values shown are from the last successful check.');
  assert.equal(claudeUsageFailureText({ reason: 'notRefreshed' }, false), 'Usage limits unavailable: Claude Code could not refresh them.', 'no shown values to point at');
});

test('queryEach runs the targets one after another, keeps going after a failure and stops when cancelled', async () => {
  const order: string[] = [];
  let active = 0;
  let maxActive = 0;
  const targets = [{ dir: '/a', label: 'A' }, { dir: '/b', label: 'B' }, { dir: '/c', label: 'C' }];
  const results = await queryEach(targets, async (dir) => {
    active++;
    maxActive = Math.max(maxActive, active);
    await new Promise((r) => setImmediate(r));
    active--;
    order.push(dir);
    if (dir === '/b') throw new Error('boom');
    return { ok: true };
  });
  assert.equal(maxActive, 1, 'never two queries at once');
  assert.deepEqual(order, ['/a', '/b', '/c']);
  assert.deepEqual(results.map((r) => r.result), [{ ok: true }, { ok: false, reason: 'failed', detail: 'boom' }, { ok: true }]);
  const steps: number[] = [];
  const partial = await queryEach(targets, async () => ({ ok: true }), (_t, i) => steps.push(i), () => steps.length >= 2);
  assert.equal(partial.length, 2);
  assert.deepEqual(steps, [0, 1]);
});

test('oneAtATime runs tasks in call order without overlap, also after a failure', async () => {
  const queue = oneAtATime();
  const log: string[] = [];
  let active = 0;
  const task = (name: string, fail = false) => async (): Promise<string> => {
    assert.equal(active, 0, 'never two tasks at once');
    active++;
    log.push(`start ${name}`);
    await new Promise((r) => setImmediate(r));
    active--;
    if (fail) throw new Error(name);
    return name;
  };
  const results = await Promise.allSettled([queue(task('a')), queue(task('b', true)), queue(task('c'))]);
  assert.deepEqual(log, ['start a', 'start b', 'start c']);
  assert.deepEqual(results.map((r) => r.status), ['fulfilled', 'rejected', 'fulfilled']);
});

test('queryClaudeUsage settles a timed-out child only once it exited, escalating to SIGKILL after the grace period', POSIX_ONLY, async () => {
  const tmp = makeTempHome('claude-usage-escalate');
  try {
    const dir = path.join(tmp.home, '.claude-work');
    // A child whose kill() reports nothing: SIGTERM is ignored, SIGKILL ends it a little later
    const signals: Array<NodeJS.Signals | undefined> = [];
    const runs: FakeChild[] = [];
    const spawn: ClaudeUsageSpawn = () => {
      const child = new FakeChild();
      child.kill = (signal?: NodeJS.Signals) => {
        signals.push(signal);
        if (signal === 'SIGKILL') setTimeout(() => { child.signalCode = 'SIGKILL'; child.emit('exit', null, 'SIGKILL'); }, 5);
        return true;
      };
      runs.push(child);
      return child;
    };
    const order: string[] = [];
    const queue = oneAtATime();
    const first = queue(() => queryClaudeUsage(dir, true, { spawn, timeoutMs: 20, graceMs: 30 }).then((r) => { order.push('first'); return r; }));
    const second = queue(async () => { order.push('second'); return runs.length; });
    assert.deepEqual(await first, { ok: false, reason: 'timeout' });
    assert.deepEqual(signals, [undefined, 'SIGKILL'], 'SIGTERM first, SIGKILL after the grace period');
    assert.equal(runs[0].signalCode, 'SIGKILL', 'the attempt settled after the exit');
    assert.equal(await second, 1, 'the queue waited for the exit before the next task');
    assert.deepEqual(order, ['first', 'second']);
  } finally { tmp.restore(); }
});

test('queryClaudeUsage gives up on a child that never exits after SIGKILL and the grace period', POSIX_ONLY, async () => {
  const tmp = makeTempHome('claude-usage-stuck');
  try {
    const signals: Array<NodeJS.Signals | undefined> = [];
    const spawn: ClaudeUsageSpawn = () => {
      const child = new FakeChild();
      child.kill = (signal?: NodeJS.Signals) => { signals.push(signal); return true; };
      return child;
    };
    assert.deepEqual(await queryClaudeUsage(path.join(tmp.home, '.claude-work'), true, { spawn, timeoutMs: 20, graceMs: 10 }), { ok: false, reason: 'timeout' });
    assert.deepEqual(signals, [undefined, 'SIGKILL']);
  } finally { tmp.restore(); }
});

test('queryClaudeUsage ends the running child when the signal aborts', POSIX_ONLY, async () => {
  const tmp = makeTempHome('claude-usage-abort');
  try {
    const hang = fakeSpawn(() => undefined);
    const abort = new AbortController();
    const pending = queryClaudeUsage(path.join(tmp.home, '.claude-work'), true, { spawn: hang.spawn, signal: abort.signal, timeoutMs: 5000 });
    await new Promise((r) => setImmediate(r));
    abort.abort();
    assert.deepEqual(await pending, { ok: false, reason: 'failed', detail: 'cancelled' });
    assert.equal(hang.runs[0].child.killed, true);
  } finally { tmp.restore(); }
});

test('the monitor takes a result recorded for the current directory only', () => {
  const m = new ClaudeUsageMonitor(() => '/a', () => undefined, { query: async () => ({ ok: true }) });
  m.record('/b', { ok: false, reason: 'timeout' });
  assert.equal(m.current().failure, undefined, 'another directory is ignored');
  m.record('/a', { ok: false, reason: 'timeout' });
  assert.deepEqual(m.current().failure, { dir: '/a', reason: 'timeout', detail: undefined });
  m.record('/a', { ok: true });
  assert.equal(m.current().failure, undefined);
});

test('the status bar text shows Claude with what is left of its short window; the tooltip lists its windows with a refresh link after the plan', POSIX_ONLY, () => {
  setLocale('en');
  const tmp = makeTempHome('status-claude-usage');
  try {
    fs.mkdirSync(path.join(tmp.home, '.claude'));
    const fresh = cache({ fetchedAtMs: Date.now() - 60_000 });
    (fresh.cachedUsageUtilization as { utilization: Record<string, unknown> }).utilization = {
      limits: [{ kind: 'session', percent: 42, resets_at: iso(Date.now() + HOUR) }, { kind: 'weekly_all', percent: 7, resets_at: iso(Date.now() + 48 * HOUR) }],
    };
    fs.writeFileSync(path.join(tmp.home, '.claude.json'), JSON.stringify(fresh));
    const memento = new MemoryMemento();
    const bar = new StatusBar(new AccountStore(memento), new LabelStore(memento, 'claude.labels'), undefined, () => true);
    try {
      bar.setClaudeUsage({ checking: false });
      const item = statusBarItems.at(-1)!;
      assert.equal(item.text, '$(dashboard) Claude 58%');
      const tip = tooltipText(item.tooltip);
      assert.match(tip, /^\| 5h \|/m);
      assert.equal(tip.match(/\(command:[^ )]+/g)?.join(), '(command:planswap.claude.refreshUsage', 'only the refresh link');
      // Signed in (identity present) but nothing displayable cached
      fs.writeFileSync(path.join(tmp.home, '.claude.json'), JSON.stringify({ oauthAccount: { accountUuid: 'acct-1', organizationUuid: 'org-1' } }));
      bar.update();
      assert.equal(item.text, '$(dashboard) Claude', 'no usage, no percentage');
    } finally { bar.dispose(); }
  } finally { tmp.restore(); }
});

test('Claude panel rows carry the cached usage of a subscription sign-in only', POSIX_ONLY, async () => {
  const tmp = makeTempHome('panel-claude-usage');
  try {
    const work = path.join(tmp.home, '.claude-work');
    const other = path.join(tmp.home, '.claude-other');
    fs.mkdirSync(work);
    fs.mkdirSync(other);
    const fresh = cache({ fetchedAtMs: Date.now() - 60_000 });
    (fresh.cachedUsageUtilization as { utilization: Record<string, unknown> }).utilization = {
      limits: [{ kind: 'session', percent: 42, resets_at: iso(Date.now() + HOUR) },
        { kind: 'weekly_scoped', percent: 25, resets_at: iso(Date.now() + 48 * HOUR), scope: { model: { display_name: 'Fable' } } }],
    };
    fs.writeFileSync(path.join(work, '.claude.json'), JSON.stringify(fresh));
    // Re-signed in to another account: the old cache is not shown
    fs.writeFileSync(path.join(other, '.claude.json'), JSON.stringify({ ...fresh, oauthAccount: { emailAddress: 'b@example.com', accountUuid: 'acct-2', organizationUuid: 'org' } }));
    const memento = new MemoryMemento();
    await memento.update('accounts', [{ name: 'work', dir: work }, { name: 'other', dir: other }]);
    const rows = claudePanelSource(new AccountStore(memento), new LabelStore(memento, 'claude.labels')).accounts();
    const row = rows.find((r) => r.dir === work);
    assert.equal(row?.usage?.windows[0].usedPercent, 42);
    assert.equal(row?.usage?.windows.length, 1);
    setConfig('planswap', SHOW_MODEL_LIMITS_SETTING, true);
    const shown = claudePanelSource(new AccountStore(memento), new LabelStore(memento, 'claude.labels')).accounts().find((r) => r.dir === work);
    assert.equal(shown?.usage?.windows.length, 2);
    assert.equal(shown?.usage?.windows[1].scope, 'Fable');
    assert.equal(row?.usageEligible, true);
    assert.equal(row?.usage?.windows[0].windowMinutes, 300);
    assert.equal(rows.find((r) => r.dir === other)?.usage, undefined);
    assert.ok(!JSON.stringify(rows).includes('acct-1'), 'no identity key reaches the Webview');
  } finally { resetConfig(); tmp.restore(); }
});


test('current Claude follow-up joins the fresh background observation after an A to B switch', async () => {
  for (const result of [{ ok: true } as const, { ok: false, reason: 'timeout' } as const]) {
    let dir = '/a';
    let release!: () => void;
    const calls: string[] = [];
    const queries = new ClaudeUsageQueries(async (d) => {
      calls.push(d);
      if (d === '/a') await new Promise<void>((resolve) => { release = resolve; });
      return d === '/b' ? result : { ok: true };
    }, { cachedAt: () => undefined, staleMs: () => 900_000 });
    const monitor = new ClaudeUsageMonitor(() => dir, () => undefined, {
      query: (d) => queries.query(d), queryIfStale: (d) => queries.queryIfStale(d),
    });
    const others = new OtherAccountChecks({
      allowed: () => true, staleMs: () => 900_000, checkedAt: () => undefined,
      query: async (d) => {
        const observed = await queries.queryIfStale(d);
        if (!observed) return 'skipped';
        monitor.record(d, observed);
        return true;
      },
    });
    const current = monitor.refreshIfStale();
    await new Promise<void>((resolve) => setImmediate(resolve));
    const background = others.run(['/b']);
    dir = '/b';
    release();
    await Promise.all([current, background]);
    assert.deepEqual(calls, ['/a', '/b'], 'the shared production queue suppresses a second B read');
    assert.equal(monitor.current().checking, false);
    assert.equal(monitor.current().failure?.reason, result.ok ? undefined : 'timeout', 'a skipped follow-up keeps the actual background outcome');
    await monitor.refresh();
    assert.deepEqual(calls, ['/a', '/b', '/b'], 'a manual initial refresh remains forced even with a fresh attempt');
  }
});

test('queued automatic Claude reads recheck external freshness and permission when their turn arrives', async () => {
  let now = 1_700_000_000_000;
  let cached: number | undefined;
  let allowed = true;
  let release!: () => void;
  const calls: string[] = [];
  const queries = new ClaudeUsageQueries(async (dir) => {
    calls.push(dir);
    if (dir === '/a') await new Promise<void>((resolve) => { release = resolve; });
    return { ok: true };
  }, { cachedAt: (dir) => dir === '/b' ? cached : undefined, staleMs: () => 900_000, now: () => now });
  const first = queries.query('/a');
  await new Promise<void>((resolve) => setImmediate(resolve));
  const fresh = queries.queryIfStale('/b');
  const denied = queries.queryIfStale('/c', () => allowed);
  cached = now;
  allowed = false;
  release();
  await first;
  assert.equal(await fresh, undefined, 'a cache refreshed during the wait starts no query and fabricates no success');
  assert.equal(await denied, undefined);
  assert.deepEqual(calls, ['/a']);
  allowed = true;
  await queries.queryIfStale('/c', () => allowed);
  assert.deepEqual(calls, ['/a', '/c'], 'a skipped read counted no attempt');
  now += 900_000;
  await queries.queryIfStale('/b');
  assert.deepEqual(calls, ['/a', '/c', '/b'], 'an expired external cache is queried');
});


test('an automatic Claude read checks eligibility again after waiting in the product queue', async () => {
  let eligible = true;
  let release!: () => void;
  const calls: string[] = [];
  const queries = new ClaudeUsageQueries(async (dir) => {
    calls.push(dir);
    if (dir === '/blocker') await new Promise<void>((resolve) => { release = resolve; });
    return { ok: false, reason: 'timeout' };
  }, { cachedAt: () => undefined, staleMs: () => 900_000 });
  const monitor = new ClaudeUsageMonitor(() => '/current', () => undefined, {
    eligible: () => eligible, query: (dir) => queries.query(dir),
    queryIfStale: (dir) => queries.queryIfStale(dir, () => eligible),
  });
  const blocker = queries.query('/blocker');
  await new Promise<void>((resolve) => setImmediate(resolve));
  const scheduled = monitor.refreshIfStale();
  eligible = false;
  release();
  await Promise.all([blocker, scheduled]);
  assert.deepEqual(calls, ['/blocker'], 'sign-out during the wait starts no account CLI');
  assert.equal(monitor.current().failure, undefined);
  eligible = true;
  await monitor.refreshIfStale();
  assert.deepEqual(calls, ['/blocker', '/current'], 'the skipped monitor query did not count an attempt');
});

test('a queued check skipped for a cache refreshed elsewhere while waiting clears the failure it supersedes', async () => {
  let now = 1000;
  let cached: number | undefined;
  let release!: () => void;
  const calls: string[] = [];
  const queries = new ClaudeUsageQueries(async (dir) => {
    calls.push(dir);
    if (dir === '/blocker') await new Promise<void>((resolve) => { release = resolve; });
    return { ok: false, reason: 'timeout' };
  }, { cachedAt: (dir) => dir === '/a' ? cached : undefined, staleMs: () => 1000, now: () => now });
  const monitor = new ClaudeUsageMonitor(() => '/a', () => undefined, {
    query: (dir) => queries.query(dir), queryIfStale: (dir) => queries.queryIfStale(dir),
    cachedAt: () => cached, staleMs: 1000, now: () => now,
  });
  await monitor.refreshIfStale();
  assert.equal(monitor.current().failure?.reason, 'timeout');
  now = 2100;
  const blocker = queries.query('/blocker');
  await new Promise<void>((resolve) => setImmediate(resolve));
  const scheduled = monitor.refreshIfStale();
  // Claude Code in a terminal refreshes the cache while the check waits in the queue
  cached = 2050;
  release();
  await Promise.all([blocker, scheduled]);
  assert.deepEqual(calls, ['/a', '/blocker'], 'the fresh cache starts no query');
  assert.equal(monitor.current().checking, false);
  assert.equal(monitor.current().failure, undefined, 'the failure no longer describes the shown values');
});

test('the tooltip asks to update a Claude Code too old for the usage query', () => {
  const parts = claudeUsageParts(undefined, { checking: false, failure: { dir: '/a', reason: 'cliOutdated' } }, '/a', NOW);
  assert.equal(parts.notes.length, 1);
  assert.match(htmlText(parts.notes[0]), /this Claude Code version is too old\. Update it/);
  assert.match(claudeUsageFailureText({ reason: 'cliOutdated' }, true), /too old/);
});
