import { test, expect, PAGES, PAGES_EN, EVERY, TWINS, ready, BASE_URL, atPage } from './fixtures.js';

const ENGLISH = PAGES_EN.map((p) => p.file);

test.describe('Every page loads cleanly (ISTQB: smoke / structure)', () => {
  for (const p of EVERY) {
    test(`${p.file}: loads, has landmarks, one h1, metadata`, async ({ page, problems }) => {
      const res = await page.goto(p.file);
      expect(res.status()).toBe(200);
      await ready(page);
      await page.waitForLoadState('networkidle');

      await expect(page.locator('html')).toHaveAttribute('lang', ENGLISH.includes(p.file) ? 'en' : 'vi');
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('header.dau-web')).toHaveCount(1);
      await expect(page.locator('main#main')).toHaveCount(1);
      await expect(page.locator('footer.chan-web')).toHaveCount(1);
      await expect(page.locator('nav#site-nav[aria-label]')).toHaveCount(1);

      const title = await page.title();
      expect(title.length).toBeGreaterThan(8);
      expect(title).toContain('Xô Đây');
      const desc = await page.locator('meta[name="description"]').getAttribute('content');
      expect(desc.length).toBeGreaterThan(40);
      expect(desc.length).toBeLessThan(200);
      for (const prop of ['og:title', 'og:description', 'og:image', 'og:url', 'og:type', 'og:locale']) {
        await expect(page.locator(`meta[property="${prop}"]`)).toHaveCount(1);
      }
      // the canonical address, the shared address and the file agree
      const url = BASE_URL + p.file.replace(/index\.html$/, '');
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', url);
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', url);
      // the three brand letters are really there, from the site itself
      const fonts = await page.evaluate(async () => {
        await Promise.all([document.fonts.load('800 20px "Baloo 2"', 'Xô đây'), document.fonts.load('400 20px "Patrick Hand"', 'Bạn gọi'), document.fonts.load('600 20px "Be Vietnam Pro"', 'Thực đơn')]);
        return {
          goi: getComputedStyle(document.querySelector('.goi')).fontFamily,
          body: getComputedStyle(document.body).fontFamily,
          bodyBg: getComputedStyle(document.body).backgroundColor,
          have: ['800 20px "Baloo 2"', '400 20px "Patrick Hand"', '600 20px "Be Vietnam Pro"'].map((f) => document.fonts.check(f, 'Xô đây ưỡ')),
        };
      });
      expect(fonts.goi).toContain('Patrick Hand');
      expect(fonts.body).toContain('Be Vietnam Pro');
      expect(fonts.bodyBg).toBe('rgb(246, 238, 223)');
      expect(fonts.have).toEqual([true, true, true]);
      expect(problems).toEqual([]);
    });
  }

  test('unique titles and descriptions across pages', async ({ page }) => {
    const titles = new Set();
    const descs = new Set();
    for (const p of EVERY) {
      await page.goto(p.file);
      titles.add(await page.title());
      descs.add(await page.locator('meta[name="description"]').getAttribute('content'));
    }
    expect(titles.size).toBe(EVERY.length);
    expect(descs.size).toBe(EVERY.length);
  });

  test('the current page is marked in the bar and in the list of other pages (aria-current)', async ({ page }) => {
    const expected = { 'thuc-don.html': 'Thực đơn', 'cau-chuyen.html': 'Chuyện của Xô', 'dat-ban.html': 'Đặt bàn', 'qua-luu-niem.html': 'Quà lưu niệm', 'su-kien.html': 'Sự kiện', 'tuyen-dung.html': 'Tuyển dụng', 'goc-doc.html': 'Góc đọc', 'en/thuc-don.html': 'Menu', 'en/cau-chuyen.html': 'Our story' };
    for (const [file, label] of Object.entries(expected)) {
      await page.goto(file);
      await expect(page.locator('#site-nav a[aria-current="page"]'), file).toHaveText(label);
    }
    for (const file of ['index.html', 'thong-tin.html', 'en/index.html']) {
      await page.goto(file);
      await expect(page.locator('#site-nav a[aria-current="page"]'), file).toHaveCount(0);
    }
  });
});

// Regression: every address that existed before the new design still opens (they may be in bookmarks and on Google)
test('no public address is lost', async ({ request }) => {
  for (const f of ['', 'index.html', 'thuc-don.html', 'dat-ban.html', 'qua-luu-niem.html', 'cau-chuyen.html', 'su-kien.html', 'tuyen-dung.html', 'goc-doc.html', 'dat-mon/', 'assets/og.png']) {
    expect((await request.get(f)).status(), f).toBe(200);
  }
});

// The 404 document itself makes Chromium log one generic console line; a missing asset would still show up as an 'http 404' entry.
const only404Document = (problems) => problems.filter((x) => !x.startsWith('console.error: Failed to load resource: the server responded with a status of 404'));

test.describe('404 page (Em Ngơ)', () => {
  test('unknown URL shows the brand 404 with working assets and links', async ({ page, problems }) => {
    const res = await page.goto('khong-co-trang-nay.html');
    expect(res.status()).toBe(404);
    await expect(page.locator('h1')).toHaveText('“Ơ… mình vừa định đi đâu nhỉ?”');
    await expect(page.locator('main img[src*="em-ngo"]')).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
    await expect(page.locator('link[rel="canonical"], link[rel="alternate"]')).toHaveCount(0);
    await ready(page);
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(246, 238, 223)');
    expect(only404Document(problems)).toEqual([]);
    await page.getByRole('link', { name: 'Xem thực đơn' }).click();
    await expect(page).toHaveURL(atPage('thuc-don.html'));
  });

  test('deep unknown path still gets its styles, fonts and images (base tag)', async ({ page, problems }) => {
    const res = await page.goto('mot/duong/dan/sau');
    expect(res.status()).toBe(404);
    await ready(page);
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(246, 238, 223)');
    expect(await page.locator('main img').first().evaluate((i) => i.complete && i.naturalWidth > 0)).toBe(true);
    expect(await page.evaluate(() => document.fonts.check('400 20px "Patrick Hand"'))).toBe(true);
    // links go to the right place from any depth
    expect(await page.locator('nav a', { hasText: 'Thực đơn' }).evaluate((a) => a.href)).toMatch(atPage('thuc-don.html'));
    expect(await page.locator('nav .en').evaluate((a) => a.href)).toMatch(atPage('en/index.html'));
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

test.describe('Two languages', () => {
  test('hreflang points both ways between the twins, and to nothing else', async ({ page }) => {
    for (const p of EVERY) {
      await page.goto(p.file);
      const links = await page.$$eval('link[rel="alternate"]', (l) => l.map((x) => [x.hreflang, x.href]));
      const name = p.file.replace(/^en\//, '');
      if (!TWINS.includes(name)) {
        expect(links, p.file).toEqual([]);
        continue;
      }
      const at = (folder) => BASE_URL + folder + (name === 'index.html' ? '' : name);
      expect(links, p.file).toEqual([['vi', at('')], ['en', at('en/')], ['x-default', at('')]]);
    }
  });

  test('the EN link opens the same page in English, VI brings the visitor back; a page without a twin leads to the English home', async ({ page }) => {
    for (const f of TWINS) {
      await page.goto(f);
      await page.locator('nav .en').click();
      await expect(page).toHaveURL(atPage(`en/${f}`));
      await expect(page.locator('nav .en')).toHaveText('VI');
      await page.locator('nav .en').click();
      await expect(page).toHaveURL(atPage(f));
    }
    await page.goto('dat-ban.html');
    await page.locator('nav .en').click();
    await expect(page).toHaveURL(atPage('en/index.html'));
  });

  test('English pages are in English: no Vietnamese sentence outside a lang="vi" part, the shop’s own names aside', async ({ page }) => {
    for (const p of PAGES_EN) {
      await page.goto(p.file);
      const text = await page.evaluate(() => {
        const copy = document.body.cloneNode(true);
        copy.querySelectorAll('[lang="vi"], script').forEach((e) => e.remove());
        return copy.textContent.normalize('NFC');
      });
      // letters that only Vietnamese uses; allowed in names: Xô Đây, đ of the price, the address, the mascots
      const rest = text.replace(/Xô|“?Đây”?|\d+\.000đ|Văn Giang, Hưng Yên|Em Ngả|Em Ngơ/g, '');
      expect(rest.match(/[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]+/giu), p.file).toBeNull();
    }
  });
});

test.describe('Regression: no promise of a service the shop does not run', () => {
  test('no page offers a newsletter, a monthly message or a follow list: the Zalo button is only a chat with the shop', async ({ page }) => {
    for (const f of PAGES.map((x) => x.file)) {
      await page.goto(f);
      const text = (await page.locator('body').textContent()).normalize('NFC');
      expect(text, f).not.toMatch(/nhận bài mới|mỗi tháng một tin|theo dõi zalo|đăng ký nhận tin|bản tin/i);
    }
  });
});

test.describe('Static files', () => {
  test('sitemap.xml, robots.txt, favicon, og image, fonts and their licences resolve under the sub-path', async ({ request }) => {
    const text = await (await request.get('sitemap.xml')).text();
    const locs = [...text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs.sort()).toEqual(EVERY.map((p) => BASE_URL + p.file.replace(/index\.html$/, '')).sort());
    expect(await (await request.get('robots.txt')).text()).toContain(`Sitemap: ${BASE_URL}sitemap.xml`);
    for (const f of ['favicon.svg', 'favicon-32.png', 'apple-touch-icon.png', 'assets/og.png', 'assets/main.css', 'assets/site.js', 'assets/fonts/OFL-Baloo2.txt', 'assets/fonts/OFL-BeVietnamPro.txt', 'assets/fonts/OFL-PatrickHand.txt']) {
      expect((await request.get(f)).status(), f).toBe(200);
    }
  });
  test('the list of pages in the tests is the list of pages that is published', async () => {
    const { PAGES: vi, PAGES_EN: en } = await import('../../src/templates/pages.mjs');
    expect(vi.map((p) => p.file).sort()).toEqual(PAGES.map((p) => p.file).sort());
    expect(en.map((p) => `en/${p.file}`).sort()).toEqual([...ENGLISH].sort());
  });
});
