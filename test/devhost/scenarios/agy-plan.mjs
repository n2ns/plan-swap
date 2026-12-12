// Disposable Linux editor with an isolated session bus and a fake agy CLI.
import * as fs from 'node:fs';
import * as path from 'node:path';
import { seedAccounts } from '../fixtures/accounts.mjs';

export function seed(home) {
  const dirs = seedAccounts(home);
  const file = path.join(home, '.gemini/antigravity-cli/antigravity-oauth-token');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ token: { access_token: 'fake' }, id_token_email: 'test@example.com' }));
  const cli = path.join(home, '.local/bin/agy');
  fs.mkdirSync(path.dirname(cli), { recursive: true });
  fs.writeFileSync(cli, `#!/usr/bin/node
const fs = require('node:fs');
if (process.argv[2] === 'usage') {
  console.log(JSON.stringify({command:{data:{groups:[{name:'Gemini Models',buckets:[{id:'gemini',window:'5h',remaining_fraction:0.5}]}]}}}));
} else if (process.argv[2] === '--settings' && process.stdin.isTTY) {
  const {statusLine} = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
  const emit = data => require('node:child_process').execSync(statusLine.command, { input: JSON.stringify(data) });
  emit({email:'test@example.com'});
  emit({email:'test@example.com', plan_tier:'Google AI Ultra'});
  setTimeout(() => {}, 30000);
}
`, { mode: 0o700 });
  return dirs;
}

export async function run(ctx) {
  await ctx.frame.locator('#tab-agy').click({ timeout: 15000 });
  const pill = ctx.frame.locator('#panel-agy .row .pill.plan');
  await pill.waitFor({timeout: 25000});
  await ctx.step('agy card omits the Google AI prefix', await pill.textContent() === 'Ultra');
  await ctx.step('terminal panel stays hidden', !await ctx.page.locator('.part.panel').isVisible());
}
