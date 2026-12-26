// Installation probes run on activation, focus, extension changes and refresh. Saved accounts are checked
// on each render so signing in or removing the last account also updates a hidden sidebar's status bar.
import * as fs from 'node:fs';
import type { AccountStore } from './accounts';
import { currentDir, isExplicitConfigDir } from './claudeSettings';
import { defaultDir, readAccountInfo } from './paths';
import { codexDefaultDir, codexLoggedIn } from './codex/codexPaths';
import { effectiveDir } from './codex/codexState';
import type { CodexAccountStore } from './codex/codexStore';
import type { PanelMode } from './protocol';

export function productVisibility(claude: AccountStore, codex?: CodexAccountStore) {
  const installed = { claude: false, codex: false };
  return {
    detect(probe: (mode: PanelMode) => boolean): boolean {
      const next = { claude: probe('claude'), codex: probe('codex') };
      const changed = next.claude !== installed.claude || next.codex !== installed.codex;
      Object.assign(installed, next);
      return changed;
    },
    visible(mode: PanelMode): boolean {
      if (installed[mode]) return true;
      if ((mode === 'claude' ? claude : codex)?.named().some((a) => fs.existsSync(a.dir))) return true;
      if (mode === 'claude') {
        return [...new Set([defaultDir(), currentDir()])].some((dir) => readAccountInfo(dir, isExplicitConfigDir(dir)).loggedIn);
      }
      return [...new Set([codexDefaultDir(), effectiveDir()])].some(codexLoggedIn);
    },
  };
}
