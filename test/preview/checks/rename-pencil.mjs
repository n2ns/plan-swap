// The rename pencil shown after a name never covers what follows the name on its line (the terminal and other icon
// buttons, the plan tag), whatever the name's length, and stays inside the card.
// What does not fit beside the name wraps to the right end of the next line, and the avatar stays at the left.
export async function run(ctx) {
  const { page, locale, width, step, shot } = ctx;
  const source = 'zupermariostore-and-more';
  for (const [mode, selector] of [['agy', '#panel-agy .row.is-current'], ['claude', '#panel-claude .row[data-dir="/fixture/.claude-work"]']]) {
    const bad = [];
    for (let length = 1; length <= source.length; length++) {
      // apply serializes mutate without closures, so the label is passed through the page
      await page.evaluate((l) => { window.__label = l; }, source.slice(0, length));
      await ctx.apply((state) => {
        Object.assign(state.agy.accounts[0], { label: window.__label, plan: 'Antigravity Starter Quota' });
        Object.assign(state.claude.accounts.find((a) => a.name === 'work'), { label: window.__label, plan: 'Max' });
      }, mode);
      const covered = await page.locator(selector).evaluate((row) => {
        const pencil = row.querySelector('.rename-btn').getBoundingClientRect();
        const hits = [...row.querySelectorAll('.row-head .icon-btn, .row-head .pill')].filter((el) => {
          const r = el.getBoundingClientRect();
          return r.left < pencil.right - 0.5 && r.right > pencil.left + 0.5 && r.top < pencil.bottom - 0.5 && r.bottom > pencil.top + 0.5;
        }).map((el) => el.dataset.action ?? 'plan tag');
        if (pencil.right > row.getBoundingClientRect().right) hits.push('card edge');
        const head = row.querySelector('.row-head').getBoundingClientRect();
        const items = [...row.querySelectorAll('.row-head > .row-actions, .row-head > .row-tags')].map((el) => el.getBoundingClientRect());
        for (const r of items) {
          const lineRight = Math.max(...items.filter((o) => o.top < r.bottom && o.bottom > r.top).map((o) => o.right));
          if (Math.abs(lineRight - head.right) > 1) hits.push('not at the right end');
        }
        if (Math.abs(row.querySelector('.avatar').getBoundingClientRect().left - head.left) > 1) hits.push('avatar moved');
        return hits;
      });
      if (covered.length) bad.push({ length, covered });
      if (mode === 'agy' && length === 'zupermariostore'.length) {
        await page.locator(selector).hover();
        await shot(`${locale}-${width}.png`);
      }
    }
    await step(`${mode}: pencil covers nothing and wrapped items stay right at any name length`, bad.length === 0, bad);
  }
}
