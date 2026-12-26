// Exercise disappearing tabs, the empty sidebar and saved agy cards against synthetic state.
export async function run({ page, locale, width, apply, step, shot }) {
  await apply((s) => { s.claude.hidden = s.codex.hidden = true; delete s.agy; }, 'claude');
  const welcome = await page.evaluate(() => {
    const root = document.querySelector('.welcome');
    const sidebar = document.querySelector('#sidebar').getBoundingClientRect();
    const controls = [...root.querySelectorAll('button, vscode-button')];
    window.preview.clearMessages();
    for (const control of controls) control.click();
    return {
      fits: controls.length === 4 && controls.every((b) => {
        const box = b.getBoundingClientRect();
        return box.width > 0 && box.left >= sidebar.left && box.right <= sidebar.right && b.scrollWidth <= b.clientWidth + 1;
      }),
      messages: window.preview.messages.map((m) => m.type === 'install' ? m.mode : m.type).join(),
    };
  });
  await step('welcome controls fit', welcome.fits);
  await step('install and redetect requests', welcome.messages === 'claude,codex,agy,redetect', welcome.messages);
  await step('no tabs or pages', await page.locator('.tabs:visible, .page:visible').count() === 0);
  await shot(`${locale}-${width}.png`);
  await apply((s) => { s.claude.hidden = true; delete s.agy; }, 'claude');
  await step('fallback to Codex', await page.locator('#panel-codex').isVisible() && await page.locator('.tab:visible').count() === 1);
  await apply((s) => {
    s.claude.hidden = s.codex.hidden = true;
    s.agy.cliMissing = true;
    for (const a of s.agy.accounts) a.isCurrent = a.usageEligible = false;
  }, 'codex');
  await step('saved agy accounts', await page.locator('#panel-agy .install').isVisible()
    && await page.locator('#panel-agy :is(.page-tools,.add-toggle,[data-action="switch"]):visible').count() === 0);
  const keyboard = await page.evaluate(() => {
    window.preview.clearMessages();
    const row = document.querySelector('#panel-agy .row');
    row.focus();
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true }));
    return window.preview.messages.map((m) => m.type).join();
  });
  await step('keyboard reorders saved accounts without switching', keyboard === 'reorder', keyboard);
  await apply((s) => {
    s.agy.cliMissing = true;
    for (const a of s.agy.accounts) a.usageEligible = false;
  }, 'agy');
  await step('the current saved copy is protected without offering CLI actions',
    await page.locator('#panel-agy .row.is-current').count() === 1
    && await page.locator('#panel-agy .row.is-current [data-action="remove"], #panel-agy [data-action="terminal"], #panel-agy [data-action="refreshUsage"]:visible').count() === 0
    && await page.locator('#panel-agy [data-action="remove"]').count() === 1);
  await shot(`saved-${locale}-${width}.png`);
  await apply((s) => {
    s.agy.cliMissing = true;
    for (const a of s.agy.accounts) { a.isCurrent = a.usageEligible = false; a.removeBlocked = true; }
  }, 'agy');
  await step('no deletion while sign-in is unknown', await page.locator('#panel-agy [data-action="remove"]').count() === 0);
}
