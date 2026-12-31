const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
(async () => {
  const dir = process.argv[2];
  if (!dir) throw Error('Pass a screenshot directory');
  const origin = new URL(process.env.LAIFOS_TEST_ORIGIN).origin;
  if (!['localhost', '127.0.0.1'].includes(new URL(origin).hostname)) throw Error('Use a local demo');
  fs.mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({
      viewport: { width: 360, height: 700 },
      hasTouch: true,
      reducedMotion: 'reduce',
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 140)));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 120));
    });
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );

    await page.goto(origin + '/dev/ui');
    await page.waitForSelector('.mobile-workspace-header');
    const names = await page.evaluate(async () => {
      const fixture = await import('/tests/visual/dialogFixtures.mjs');
      return fixture.names;
    });
    const rows = [];
    const widths = (process.env.QA_WIDTHS || '320,390,1100').split(',').map(Number);
    for (const [i, id] of names.entries()) {
      if (process.env.QA_FILTER && !new RegExp(process.env.QA_FILTER).test(id)) continue;
      for (const width of widths) {
        errors.length = 0;
        const height = width === 320 ? 568 : width === 390 ? 844 : 760;
        await page.setViewportSize({ width, height });
        await page.evaluate((w) => document.documentElement.classList.toggle('dark', w !== 390), width);
        const row = { id, i, width };
        rows.push(row);
        try {
          await page.evaluate(
            async (index) => (await import('/tests/visual/dialogFixtures.mjs')).renderCase(index),
            i,
          );
          await page.waitForTimeout(270);
          const result = await page.evaluate(() => {
            const d = [...document.querySelectorAll('[role=dialog]')]
              .filter((e) => e.getClientRects().length)
              .at(-1);
            if (!d) return null;
            const box = d.getBoundingClientRect();
            const clipped = [...d.querySelectorAll('button,input,summary,textarea,select,[role=slider]')]
              .filter((e) => {
                if (!e.getClientRects().length || e.closest('[hidden],[inert]')) return false;
                let parent = e.parentElement;
                while (parent && parent !== d) {
                  if (
                    ['scroll', 'auto'].includes(getComputedStyle(parent).overflowX) &&
                    parent.scrollWidth > parent.clientWidth + 1
                  )
                    return false;
                  parent = parent.parentElement;
                }
                const b = e.getBoundingClientRect();
                return b.right > box.right + 2 || b.left < box.left - 2;
              })
              .map((el) => (el.ariaLabel || el.textContent || el.tagName).slice(0, 40));
            return {
              title: d.ariaLabel,
              clipped,
              out: box.top < -1 || box.left < -1 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1,
              scroll: d.querySelector('.app-sheet-body')?.scrollHeight,
              focused: d.contains(document.activeElement),
            };
          });
          if (!result) throw Error('No visible dialog');
          Object.assign(row, result);
          if (!process.env.QA_METRICS) {
            const dest = path.join(dir, width + '-' + i + '.png');
            await page.screenshot({ path: dest, animations: 'disabled' });
          }
        } catch (e) {
          row.error = String(e.message).slice(0, 120);
        }
        if (errors.length) row.errors = [...errors];
        if (row.error || row.errors || row.clipped?.length || row.out || !row.focused) {
          console.log(JSON.stringify(row));
          process.exitCode = 1;
        }
        fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify(rows, null, 2));
      }
    }
    console.log('TOTAL', rows.length, rows.filter((x) => !x.error).length);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
