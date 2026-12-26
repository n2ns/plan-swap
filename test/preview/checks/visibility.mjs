// Exercise disappearing tabs, the empty sidebar and saved agy cards against synthetic state.
export async function run({ page, locale, width, apply, step, shot }) {
  await page.mouse.move(1000, 500);
  await apply(() => {}, 'codex');
  const layout = await page.evaluate(() => {
    const tabs = [...document.querySelectorAll('.tab:not([hidden])')];
    const version = document.querySelector('.extension-version');
    const tools = document.querySelector('.tools').getBoundingClientRect();
    const box = version.getBoundingClientRect();
    return {
      named: tabs.length === 3 && tabs.every((tab) => tab.title && tab.title === tab.getAttribute('aria-label')),
      labels: tabs.filter((tab) => tab.querySelector('.tab-label').clientWidth > 0).length,
      footer: box.left >= tools.right && box.top < tools.bottom && box.bottom > tools.top
        && box.right <= document.body.getBoundingClientRect().right && version.scrollWidth <= version.clientWidth,
      percentages: [...document.querySelectorAll('#panel-codex .usage-pct')].every((el) => parseFloat(getComputedStyle(el).fontSize) >= 12),
    };
  });
  await step('named tabs fit the available width', layout.named && layout.labels === (width < 280 ? 0 : 3), layout);
  await step('footer fits on one line and usage numbers stay legible', layout.footer && layout.percentages);
  const work = page.locator('#panel-codex .row[data-dir="/fixture/.codex-work"]');
  const remove = work.locator('[data-action="remove"]');
  const opacity = (button) => button.evaluate((el) => Number(getComputedStyle(el).opacity));
  await step('only secondary actions recede', await opacity(remove) === 0 && await opacity(work.locator('[data-action="terminal"]')) > 0);
  await shot(`cards-${locale}-${width}.png`);
  await work.focus();
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
  await step('keyboard focus reveals secondary actions', await opacity(remove) === 1);
  await page.locator('#tab-codex').focus();
  await work.hover();
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
  await step('hover reveals secondary actions', await opacity(remove) === 1);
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
