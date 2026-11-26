import { test, expect, PAGES, ready } from './fixtures.js';

test.describe('Every page loads cleanly (ISTQB: smoke / structure)', () => {
  for (const p of PAGES) {
    test(`${p.file}: loads, has landmarks, one h1, metadata`, async ({ page, problems }) => {
      const res = await page.goto(p.file);
      expect(res.status()).toBe(200);
      await ready(page);
      await page.waitForLoadState('networkidle');

      await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('header.site-header')).toHaveCount(1);
      await expect(page.locator('main#main')).toHaveCount(1);
      await expect(page.locator('footer.site-footer')).toHaveCount(1);
      await expect(page.locator('nav[aria-label]')).toHaveCount(1);

      const title = await page.title();
      expect(title.length).toBeGreaterThan(8);
      expect(title).toContain('Xô Cafe');
      const desc = await page.locator('meta[name="description"]').getAttribute('content');
      expect(desc.length).toBeGreaterThan(40);
      expect(desc.length).toBeLessThan(260);
      for (const prop of ['og:title', 'og:description', 'og:image', 'og:url', 'og:type']) {
        await expect(page.locator(`meta[property="${prop}"]`)).toHaveCount(1);
      }
      // brand fonts really applied (not the fallback)
      const fonts = await page.evaluate(() => ({
        h1: getComputedStyle(document.querySelector('h1')).fontFamily,
        body: getComputedStyle(document.body).fontFamily,
        bodyBg: getComputedStyle(document.body).backgroundColor,
      }));
      expect(fonts.h1).toContain('Baloo 2');
      expect(fonts.body).toContain('Be Vietnam Pro');
      expect(fonts.bodyBg).toBe('rgb(246, 238, 223)');
      expect(await page.evaluate(() => document.fonts.check('800 20px "Baloo 2"'))).toBe(true);
      expect(problems).toEqual([]);
    });
  }

  test('unique titles and descriptions across pages', async ({ page }) => {
    const titles = new Set();
    const descs = new Set();
    for (const p of PAGES) {
      await page.goto(p.file);
      titles.add(await page.title());
      descs.add(await page.locator('meta[name="description"]').getAttribute('content'));
    }
    expect(titles.size).toBe(PAGES.length);
    expect(descs.size).toBe(PAGES.length);
  });

  test('active nav item matches the page (aria-current)', async ({ page }) => {
    const expected = { 'thuc-don.html': 'Thực đơn', 'dat-ban.html': 'Đặt bàn', 'qua-luu-niem.html': 'Quà lưu niệm', 'cau-chuyen.html': 'Câu chuyện', 'su-kien.html': 'Sự kiện', 'goc-doc.html': 'Góc đọc' };
    for (const [file, label] of Object.entries(expected)) {
      await page.goto(file);
      await expect(page.locator('nav a[aria-current="page"]')).toHaveText(label);
    }
    await page.goto('index.html');
    await expect(page.locator('nav a[aria-current="page"]')).toHaveCount(0);
  });
});

// The 404 document itself makes Chromium log one generic console line; a missing asset would still show up as an 'http 404' entry.
const only404Document = (problems) => problems.filter((x) => !x.startsWith('console.error: Failed to load resource: the server responded with a status of 404'));

test.describe('404 page (Em Ngơ)', () => {
  test('unknown URL shows the brand 404 with working assets and links', async ({ page, problems }) => {
    const res = await page.goto('khong-co-trang-nay.html');
    expect(res.status()).toBe(404);
    await expect(page.locator('h1')).toContainText('trang này đâu rồi');
    await expect(page.locator('main img[src*="em-ngo"]')).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
    await ready(page);
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(246, 238, 223)');
    expect(only404Document(problems)).toEqual([]);
    await page.getByRole('link', { name: 'Xem thực đơn' }).click();
    await expect(page).toHaveURL(/\/xocafe-web\/thuc-don\.html$/);
  });

  test('deep unknown path still gets its styles and images (base tag)', async ({ page, problems }) => {
    const res = await page.goto('mot/duong/dan/sau');
    expect(res.status()).toBe(404);
    await ready(page);
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(246, 238, 223)');
    expect(await page.locator('main img').first().evaluate((i) => i.complete && i.naturalWidth > 0)).toBe(true);
    // nav links go to the right place from any depth
    const href = await page.locator('nav a', { hasText: 'Thực đơn' }).evaluate((a) => a.href);
    expect(href).toMatch(/\/xocafe-web\/thuc-don\.html$/);
    // header icon sprite still resolves with the base tag
    expect(await page.locator('.nav .btn svg use').first().evaluate((u) => u.getBBox().width)).toBeGreaterThan(0);
    expect(only404Document(problems)).toEqual([]);
  });

  test('skip link focuses main on the 404 page', async ({ page }) => {
    await page.goto('mot/duong/dan/sau');
    await page.keyboard.press('Tab');
    await expect(page.locator('.skip-link')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#main')).toBeFocused();
    await expect(page).toHaveURL(/\/mot\/duong\/dan\/sau$/);
  });
});

test.describe('Static files', () => {
  test('sitemap.xml, robots.txt, favicon, og image resolve under the sub-path', async ({ request }) => {
    const sm = await request.get('sitemap.xml');
    expect(sm.status()).toBe(200);
    const text = await sm.text();
    expect(text).toContain('https://qa-io-vn.github.io/xocafe-web/thuc-don.html');
    expect((text.match(/<loc>/g) || []).length).toBe(PAGES.length);
    const rb = await request.get('robots.txt');
    expect(await rb.text()).toContain('Sitemap: https://qa-io-vn.github.io/xocafe-web/sitemap.xml');
    for (const f of ['favicon.svg', 'favicon-32.png', 'apple-touch-icon.png', 'assets/og.png', 'assets/main.css', 'assets/site.js']) {
      const r = await request.get(f);
      expect(r.status(), f).toBe(200);
    }
  });
});
