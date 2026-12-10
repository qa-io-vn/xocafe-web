import { stat } from 'node:fs/promises';
import path from 'node:path';
import { test, expect, PAGES, BASE_PATH, loadLazyImages } from './fixtures.js';
import { root } from './endpoint-helpers.js';

/** A response's path inside the site ("assets/x.webp"), wherever the site is served from. */
const inSite = (url) => new URL(url).pathname.slice(BASE_PATH.length);

const BUDGET = 300 * 1024; // bytes, first load per page, fonts excluded

/**
 * Loads a page and scrolls through it, so its lazy images are fetched too (the worst case for the page), and returns
 * every response but the fonts': [{ url, bytes, type }]. It waits for the images themselves and for every response's
 * body to be read: a second wait for 'networkidle' would return at once (see loadLazyImages in fixtures.js) and leave
 * a late image out of the sum, which could only make a budget pass wrongly. The sizes are what the reads answer with,
 * so there is no list a forgotten wait could hand back half filled.
 */
async function transferOf(page, file, scroll) {
  const reads = [];
  page.on('response', (r) => {
    const url = r.url();
    if (url.includes('fonts.g')) return; // fonts are excluded from the budget
    reads.push(
      r.body().then(
        (body) => ({ url: inSite(url) || url, bytes: body.length, type: r.headers()['content-type'] }),
        () => null, // redirected or aborted
      ),
    );
  });
  await page.goto(file);
  await page.waitForLoadState('networkidle');
  await loadLazyImages(page, scroll);
  return (await Promise.all(reads)).filter(Boolean);
}

test.describe('Performance budget (no framework runtime)', () => {
  for (const p of PAGES) {
    test(`${p.file}: total transfer without fonts stays under 300 kB`, async ({ page }) => {
      const sizes = await transferOf(page, p.file);
      const total = sizes.reduce((s, x) => s + x.bytes, 0);
      expect(total, JSON.stringify(sizes.map((s) => [s.url, s.bytes]))).toBeLessThan(BUDGET);
      // and the JavaScript is tiny and has no framework
      const js = sizes.filter((s) => /javascript/.test(s.type || ''));
      expect(js.reduce((s, x) => s + x.bytes, 0)).toBeLessThan(30 * 1024);
    });
  }

  // Error guessing: a lazy image that answers late. On a small phone the map drawing is far below the fold, so it is
  // asked for only during the scroll, and here it answers 700 ms after that. Its bytes must still be in the sum (with
  // the earlier second wait for 'networkidle' they were not: the wait returned while the drawing was on its way).
  test('a lazy image that answers late is still counted (360 x 640, the map drawing 700 ms late)', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    const asked = [];
    await page.route(/\/xo-day-ban-do[^/]*\.webp$/, async (route) => {
      asked.push({ url: inSite(route.request().url()), y: await page.evaluate(() => window.scrollY) });
      await new Promise((r) => setTimeout(r, 700));
      await route.continue();
    });
    const sizes = await transferOf(page, 'index.html');
    // asked for once, and only after the page was scrolled: the image really is lazy on this screen
    expect(asked).toHaveLength(1);
    expect(asked[0].y).toBeGreaterThan(0);
    const map = sizes.filter((s) => s.url === asked[0].url);
    expect(map, JSON.stringify(sizes.map((s) => s.url))).toHaveLength(1);
    expect(map[0].bytes).toBe((await stat(path.join(root, 'dist', map[0].url))).size);
    // and every image of the page is in the sum, each once
    const images = await page.evaluate(() => [...document.images].map((i) => new URL(i.currentSrc).pathname));
    for (const src of new Set(images)) expect(sizes.filter((s) => s.url === inSite(`http://x${src}`)), src).toHaveLength(1);
  });

  // Error guessing about the helper itself: a scroll that glides. The site sets scroll-behavior: smooth, so the helper
  // scrolls with behavior: 'instant'. In the test browser that cannot be told from a plain scrollTo (headless Chromium
  // lands a smooth scroll at once), so each step of the helper checks that the page is where it was sent; here the
  // scroll is made to arrive a frame late, as a gliding one does, and the helper must refuse it.
  test('loadLazyImages refuses a scroll that has not arrived: a gliding scroll cannot pass for a walk through the page', async ({ page }) => {
    await page.goto('index.html');
    await page.evaluate(() => {
      const scrollNow = window.scrollTo.bind(window);
      window.scrollTo = (options) => void requestAnimationFrame(() => scrollNow(options));
    });
    await expect(loadLazyImages(page)).rejects.toThrow(/the scroll is not instant/);
  });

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
      const got = (await transferOf(page, 'index.html', { step: 400, pause: 40 })).map((s) => [s.url, s.bytes]);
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
