// agy only emits plan_tier in an interactive session. Use a hidden PTY with session-only
// settings, no prompt, and a private directory for the statusLine helper's filtered result.
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import * as vscode from 'vscode';
import type { StateMemento } from '../fileState';
import { isWindows, pidAlive } from '../platform';
import { shQuote } from '../terminalShell';

export interface PlanResult {
  plan?: string;
  // Like a stuck usage query, this must block a switch until the CLI has actually exited.
  exited?: Promise<void>;
}

// The live sign-in is shared by all editor windows. Claim the same slot for a hidden
// terminal and a switch, without holding the state-file lock while agy runs.
export async function claimAgySession(state: StateMemento, waitMs: number): Promise<(() => Promise<void>) | undefined> {
  const key = 'agy.sessionOwner';
  const deadline = Date.now() + waitMs;
  for (;;) {
    let acquired = false;
    await state.updateWith<number>(key, (owner) => {
      if (owner && Number.isSafeInteger(owner) && owner > 0 && pidAlive(owner)) return owner;
      acquired = true;
      return process.pid;
    });
    if (acquired) return async () => {
      await state.updateWith<number>(key, (owner) => owner === process.pid ? undefined : owner);
    };
    if (Date.now() >= deadline) return undefined;
    await delay(Math.min(100, deadline - Date.now()));
  }
}

function terminalOptions(cli: string, dir: string): vscode.TerminalOptions {
  const args = [process.execPath, path.join(__dirname, 'agyPlanStatus.js'), dir];
  const settings = path.join(dir, 'settings.json');
  const windows = isWindows();
  if (windows && [...args, cli].some((s) => /[%!"\r\n]/.test(s))) throw new Error('Unsupported command path');
  const command = args.map((s) => windows ? `"${s}"` : shQuote(s)).join(' ');
  fs.writeFileSync(settings, JSON.stringify({ statusLine: { type: 'command', command } }), { mode: 0o600 });
  const shim = windows && cli.toLowerCase().endsWith('.cmd');
  return {
    name: 'Antigravity (PlanSwap)', hideFromUser: true, isTransient: true, cwd: os.homedir(),
    shellPath: shim ? 'cmd.exe' : cli,
    shellArgs: shim ? `/d /v:off /s /c ""${cli}" --settings "${settings}""` : ['--settings', settings],
    env: { ELECTRON_RUN_AS_NODE: '1' },
  };
}

async function waitForExit(terminal: vscode.Terminal, closed: Promise<void>): Promise<void> {
  await closed;
  const pid = await terminal.processId;
  while (pid && pidAlive(pid)) await delay(200);
}

/** Never show the terminal or type into it. A failed lookup leaves any previously observed plan intact. */
export async function readAgyPlan(cli: string, name: string, signal: AbortSignal): Promise<PlanResult> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'planswap-agy-'));
  try {
    let terminal: vscode.Terminal;
    let close!: () => void;
    const closed = new Promise<void>((resolve) => { close = resolve; });
    const listener = vscode.window.onDidCloseTerminal((t) => {
      if (t === terminal) { listener.dispose(); close(); }
    });
    try {
      terminal = vscode.window.createTerminal(terminalOptions(cli, dir));
    } catch (error) {
      listener.dispose();
      throw error;
    }
    const exited = waitForExit(terminal, closed);
    const deadline = Date.now() + 12_000;
    let plan: string | undefined;
    try {
      const result = path.join(dir, 'result');
      while (!signal.aborted && !terminal.exitStatus && Date.now() < deadline) {
        if (fs.existsSync(result)) {
          const data = JSON.parse(fs.readFileSync(result, 'utf8'));
          if (data.account === name && typeof data.plan === 'string' && /^[^\x00-\x1f\x7f]{1,100}$/.test(data.plan)) {
            plan = data.plan;
          }
          break;
        }
        await delay(150);
      }
    } catch {
      // A missing or incomplete result is not a usage failure.
    } finally {
      try { terminal.dispose(); } catch { /* still wait for confirmed exit */ }
    }
    const gone = await Promise.race([exited.then(() => true), delay(5000, false, { ref: false })]);
    return gone ? { plan } : { exited };
  } finally {
    // A busy temporary file must never discard the exit barrier.
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 2 }); } catch { /* best effort */ }
  }
}
