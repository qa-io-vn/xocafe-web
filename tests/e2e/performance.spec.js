import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { test, expect, EVERY, BASE_PATH, BASE_URL } from './fixtures.js';
import { root } from './endpoint-helpers.js';

/*
 * Weight of the pages. Bytes are counted as the files lie on disk (GitHub Pages sends HTML, CSS, JS and SVG compressed,
 * so a visitor gets less). ISTQB: equivalence partitions of the screen (1x, 2x, 3x) and of the page (with and without the
 * large drawings), limits as boundary values.
 */

/** A response's path inside the site ("assets/x.webp"), wherever the site is served from. */
const inSite = (url) => new URL(url).pathname.slice(BASE_PATH.length);

/** Opens a page with a first visitor's empty cache, scrolls to its foot, and answers every file it fetched with its size. */
async function weigh(browser, file, { width, height = 844, dpr = 1 }) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr });
  const page = await ctx.newPage();
  const got = [];
  page.on('response', async (r) => {
    try {
      got.push([inSite(r.url()), (await r.body()).length]);
    } catch {
      /* aborted */
    }
  });
  await page.goto(file);
  await page.evaluate(async () => {
    document.documentElement.style.scrollBehavior = 'auto';
    for (let y = 0; y < document.body.scrollHeight; y += 400) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 40));
    }
  });
  await page.waitForLoadState('networkidle');
  await ctx.close();
  const sum = (re) => got.filter(([u]) => re.test(u)).reduce((s, [, n]) => s + n, 0);
  return { got, total: sum(/./), js: sum(/\.js$/), css: sum(/\.css$/), fonts: sum(/\.woff2$/) };
}

test.describe('First visit on a phone, whole page', () => {
  for (const p of EVERY) {
    const limit = /index\.html$/.test(p.file) ? 900 : /thuc-don/.test(p.file) ? 750 : 450;
    test(`${p.file} @390, 3x: under ${limit} kB in all, fonts included`, async ({ browser }) => {
      const w = await weigh(browser, p.file, { width: 390, dpr: 3 });
      expect(w.total, JSON.stringify(w.got)).toBeLessThan(limit * 1000);
      expect(w.js, 'JavaScript').toBeLessThan(30 * 1000);
      expect(w.css, 'CSS').toBeLessThan(40 * 1000);
      expect(w.fonts, 'fonts').toBeLessThan(220 * 1000);
    });
  }
});

test.describe('Drawings are sized for the screen (home page)', () => {
  test('a phone never fetches the large files, nor the two drawings only a wide page shows', async ({ browser }) => {
    for (const dpr of [2, 3]) {
      const { got } = await weigh(browser, 'index.html', { width: 390, dpr });
      const webp = got.map(([u]) => u).filter((u) => u.endsWith('.webp'));
      expect(webp).toHaveLength(14); // the evening house, ten dishes (two of them again at the foot), the table, the map, the house by day
      for (const u of webp) expect(u).toMatch(/-(400|660|920|1160|1280)\.webp$/);
      expect(webp.join()).not.toMatch(/san-toi|the-so-day/);
    }
  });
  test('a 1x desktop gets one file per drawing and stays under 1 MB; a 2x desktop gets the sharp ones', async ({ browser }) => {
    const one = await weigh(browser, 'index.html', { width: 1440, height: 900 });
    expect(one.total, JSON.stringify(one.got)).toBeLessThan(1000 * 1000);
    const two = await weigh(browser, 'index.html', { width: 1440, height: 900, dpr: 2 });
    expect(two.got.map(([u]) => u)).toContain('assets/art/mat-tien-2000.webp');
    expect(two.total).toBeLessThan(1650 * 1000);
    for (const w of [one, two]) expect(new Set(w.got.map(([u]) => u.replace(/-\d+\.webp$/, ''))).size).toBe(w.got.length);
  });
});

test('only the first drawing is fetched at once: everything below it is lazy and has its size', async ({ page }) => {
  for (const p of EVERY) {
    await page.goto(p.file);
    const imgs = await page.$$eval('main img, footer img', (l) => l.map((i) => ({ src: i.getAttribute('src'), lazy: i.loading === 'lazy', w: i.getAttribute('width'), h: i.getAttribute('height'), top: i.closest('footer') || !i.getClientRects().length ? Infinity : i.getBoundingClientRect().top + scrollY })));
    for (const i of imgs) {
      expect(i.w && i.h, `${p.file} ${i.src} has width and height`).toBeTruthy();
      if (i.top > 1600) expect(i.lazy, `${p.file} ${i.src}`).toBe(true);
    }
    expect(imgs.filter((i) => !i.lazy).length, p.file).toBeLessThanOrEqual(1);
  }
});

test('fonts come from the site: woff2 with their licences, two sets per letter, nothing from Google', async () => {
  const files = (await readdir(path.join(root, 'dist', 'assets', 'fonts'))).sort();
  expect(files.filter((f) => f.endsWith('.txt'))).toHaveLength(3);
  expect(files.filter((f) => f.endsWith('.woff2'))).toHaveLength(12);
  const html = await readFile(path.join(root, 'dist', 'index.html'), 'utf8');
  expect(html).not.toMatch(/googleapis|gstatic/);
  expect(html.match(/<link rel="preload"[^>]*as="font"/g)).toHaveLength(3);
});

test('a drawing the share link names exists, and the share image is small enough for chat apps', async ({ request }) => {
  const html = await (await request.get('index.html')).text();
  const og = html.match(/property="og:image" content="([^"]+)"/)[1];
  const body = await (await request.get(og.replace(BASE_URL, ''))).body();
  expect(body.length).toBeLessThan(600 * 1000);
});
