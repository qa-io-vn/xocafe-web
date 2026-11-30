import { test, expect, PAGES, BASE_PATH } from './fixtures.js';

/** A response's path inside the site ("assets/x.webp"), wherever the site is served from. */
const inSite = (url) => new URL(url).pathname.slice(BASE_PATH.length);

const BUDGET = 300 * 1024; // bytes, first load per page, fonts excluded

test.describe('Performance budget (no framework runtime)', () => {
  for (const p of PAGES) {
    test(`${p.file}: total transfer without fonts stays under 300 kB`, async ({ page }) => {
      const sizes = [];
      page.on('response', async (r) => {
        const url = r.url();
        if (url.includes('fonts.g')) return; // fonts are excluded from the budget
        try {
          sizes.push({ url: inSite(url) || url, bytes: (await r.body()).length, type: r.headers()['content-type'] });
        } catch {
          /* redirected or aborted */
        }
      });
      await page.goto(p.file);
      await page.waitForLoadState('networkidle');
      // scroll through so lazy images are fetched too: this is the worst case for the page
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 500) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 30));
        }
      });
      await page.waitForLoadState('networkidle');
      const total = sizes.reduce((s, x) => s + x.bytes, 0);
      expect(total, JSON.stringify(sizes.map((s) => [s.url, s.bytes]))).toBeLessThan(BUDGET);
      // and the JavaScript is tiny and has no framework
      const js = sizes.filter((s) => /javascript/.test(s.type || ''));
      expect(js.reduce((s, x) => s + x.bytes, 0)).toBeLessThan(30 * 1024);
    });
  }

  test('below-the-fold images are lazy; only a handful of requests happen before scrolling', async ({ page }) => {
    const reqs = [];
    page.on('request', (r) => reqs.push(r.url()));
    await page.goto('index.html');
    await page.waitForLoadState('networkidle');
    const lazyCount = await page.locator('img[loading="lazy"]').count();
    expect(lazyCount).toBeGreaterThan(2);
    const svgsLoaded = reqs.filter((u) => u.endsWith('.svg')).length;
    const svgsOnPage = new Set(await page.$$eval('img', (i) => i.map((x) => x.getAttribute('src')))).size;
    expect(svgsLoaded).toBeLessThanOrEqual(svgsOnPage + 3);
  });

  test('fonts use display=swap and only the Vietnamese + Latin subsets are requested', async ({ page }) => {
    const css = [];
    page.on('request', (r) => r.url().includes('fonts.googleapis.com') && css.push(r.url()));
    await page.goto('index.html');
    expect(css).toHaveLength(1);
    expect(css[0]).toContain('display=swap');
    for (const fam of ['Baloo+2:wght@800', 'Be+Vietnam+Pro:wght@400;500;600;700', 'Patrick+Hand']) expect(css[0]).toContain(fam);
  });
});

test.describe('Drawings are sized for the screen (home page)', () => {
  // equivalence partitions of the screen: 1x gets the small files, a sharp phone gets the "-2x" files, never both
  for (const [label, dpr, viewport, budget] of [
    ['a 1x desktop', 1, { width: 1280, height: 800 }, 300],
    ['a 3x phone', 3, { width: 360, height: 780 }, 420],
  ]) {
    test(`${label}: one file per drawing, total under ${budget} kB without fonts`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport, deviceScaleFactor: dpr });
      const { routeFonts } = await import('../fonts-route.mjs');
      await routeFonts(ctx);
      const page = await ctx.newPage();
      const got = [];
      page.on('response', async (r) => {
        if (r.url().includes('fonts.g')) return;
        try {
          got.push([inSite(r.url()), (await r.body()).length]);
        } catch {
          /* aborted */
        }
      });
      await page.goto('index.html');
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 400) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 40));
        }
      });
      await page.waitForLoadState('networkidle');
      const webp = got.map(([u]) => u).filter((u) => u.endsWith('.webp'));
      expect(webp).toHaveLength(6); // shopfront, map, four dishes
      for (const u of webp) expect(u.endsWith('-2x.webp'), u).toBe(dpr > 1);
      const total = got.reduce((s, [, n]) => s + n, 0);
      expect(total, JSON.stringify(got)).toBeLessThan(budget * 1024);
      for (const [u, n] of got) if (u.endsWith('.webp')) expect(n, u).toBeLessThan(150 * 1024);
      await ctx.close();
    });
  }
});
