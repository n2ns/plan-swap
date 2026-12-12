// Runs as agy's session-only statusLine command. Never echo or persist the payload.
// Early events can lack the account or tier. Publish only a complete observation.
import { accountName } from './agyAccounts';
import * as fs from 'node:fs';
import * as path from 'node:path';

try {
  const { email, plan_tier: tier } = JSON.parse(fs.readFileSync(0, 'utf8'));
  if (typeof email === 'string' && email.trim() && typeof tier === 'string' && tier.trim()) {
    const account = accountName(email.trim());
    const dir = process.argv[2];
    const tmp = path.join(dir, String(process.pid));
    fs.writeFileSync(tmp, JSON.stringify({ account, plan: tier.trim() }), { flag: 'wx', mode: 0o600 });
    fs.renameSync(tmp, path.join(dir, 'result'));
  }
} catch {
  // Missing metadata or a probe that has already closed.
}
