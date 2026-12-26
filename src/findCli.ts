// Locate a runnable CLI without starting a process. Ignore Windows PATH entries in WSL.
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

export function findCli(name: 'claude' | 'codex' | 'agy', env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform, home: string = os.homedir(),
  runnable: (file: string) => boolean = (file) => isRunnable(file, platform)): string | undefined {
  const names = platform === 'win32' ? [name + '.exe', name + '.cmd'] : [name];
  const dirs = (env.PATH ?? env.Path ?? '').split(platform === 'win32' ? ';' : ':').map((d) => d.replace(/^"(.*)"$/, '$1'))
    .filter((d) => d && !(platform === 'linux' && /^\/mnt\/[a-z](\/|$)/i.test(d)));
  return dirs.flatMap((d) => names.map((n) => path.join(d, n))).find(runnable) ?? localCli(name, platform, home, runnable);
}

/** The per-user installation outside PATH. A control character must never reach a terminal command. */
export function localCli(name: 'claude' | 'codex' | 'agy', platform: NodeJS.Platform = process.platform, home: string = os.homedir(),
  runnable: (file: string) => boolean = (file) => isRunnable(file, platform)): string | undefined {
  if (platform === 'win32' || /[\x00-\x1f\x7f]/.test(home)) return undefined;
  const file = path.join(home, '.local', 'bin', name);
  return runnable(file) ? file : undefined;
}

// A regular file that this user may run (Windows: any file)
function isRunnable(file: string, platform: NodeJS.Platform): boolean {
  try {
    if (!fs.statSync(file).isFile()) return false;
    if (platform !== 'win32') fs.accessSync(file, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}
