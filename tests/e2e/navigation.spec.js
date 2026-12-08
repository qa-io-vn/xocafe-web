import { test, expect, PAGES, ready, BASE_PATH, atPage, UNDER_BASE } from './fixtures.js';

test.describe(`Links and anchors resolve under the site's path (${BASE_PATH})`, () => {
  test('all internal links on every page resolve (status 200) and their #fragments exist', async ({ page, request }) => {
    const seen = new Map(); // absolute URL (no hash) -> Set of ids on that page
    const idsOf = async (url) => {
      if (!seen.has(url)) {
        const res = await request.get(url);
        expect(res.status(), url).toBe(200);
        const html = await res.text();
        seen.set(url, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
      }
      return seen.get(url);
    };
    let checked = 0;
    for (const p of PAGES) {
      await page.goto(p.file);
      const links = await page.$$eval('a[href]', (as) => as.map((a) => ({ raw: a.getAttribute('href'), abs: a.href, text: a.textContent.trim() })));
      for (const l of links) {
        if (/^(https?:)?\/\//.test(l.raw) || l.raw.startsWith('tel:') || l.raw.startsWith('mailto:')) continue;
        expect(l.raw, `${p.file}: relative links only (got "${l.raw}")`).not.toMatch(/^\//);
        const u = new URL(l.abs);
        expect(u.pathname, `${p.file} -> ${l.raw}`).toMatch(UNDER_BASE);
        const ids = await idsOf(u.origin + u.pathname);
        if (u.hash) expect(ids.has(u.hash.slice(1)), `${p.file}: anchor ${l.raw} exists`).toBe(true);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(80);
  });

  test('assets referenced by each page are relative and load', async ({ page, problems }) => {
    for (const p of PAGES) {
      await page.goto(p.file);
      const refs = await page.$$eval('[src], link[href]', (els) => els.map((e) => e.getAttribute('src') || e.getAttribute('href')));
      for (const r of refs) {
        if (/^https:\/\/fonts\.(googleapis|gstatic)\.com/.test(r)) continue;
        expect(r, `${p.file}: ${r}`).not.toMatch(/^\/(?!\/)/);
      }
      await page.waitForLoadState('networkidle');
    }
    expect(problems).toEqual([]);
  });

  test('clicking each header nav link goes to the matching page', async ({ page }) => {
    await page.goto('index.html');
    for (const [label, file] of [
      ['Thực đơn', 'thuc-don'],
      ['Quà lưu niệm', 'qua-luu-niem'],
      ['Sự kiện', 'su-kien'],
      ['Câu chuyện', 'cau-chuyen'],
      ['Góc đọc', 'goc-doc'],
      ['Đặt bàn', 'dat-ban'],
    ]) {
      await page.locator('header nav').getByRole('link', { name: label, exact: true }).click();
      await expect(page).toHaveURL(atPage(`${file}.html`));
      await expect(page.locator('h1')).toBeVisible();
    }
    await page.locator('header .logo').click();
    await expect(page).toHaveURL(atPage('index.html'));
  });

  test('in-page anchors scroll to the target: workshop button and job button pre-select the form', async ({ page }) => {
    await page.goto('su-kien.html');
    await page.locator('a[data-event="pha-phin"]').click();
    await expect(page).toHaveURL(/#dang-ky$/);
    await expect(page.locator('#workshop-session')).toHaveValue('pha-phin');
    await expect(page.locator('#dang-ky')).toBeInViewport();

    await page.goto('tuyen-dung.html');
    await page.locator('a[data-job="Phục vụ"]').click();
    await expect(page).toHaveURL(/#ung-tuyen$/);
    await expect(page.locator('input[name="position"][value="Phục vụ"]')).toBeChecked();
  });

  test('skip link works with the keyboard', async ({ page }) => {
    await page.goto('index.html');
    await page.keyboard.press('Tab');
    await expect(page.locator('.skip-link')).toBeFocused();
    await expect(page.locator('.skip-link')).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page.locator('#main')).toBeFocused();
  });

  // Today the shop takes delivery orders by Zalo chat; the customer Mini App takes no orders yet, so nothing links to it.
  // Decision table per page: the header's order button says "Đặt giao qua Zalo" and opens the shop's Zalo chat
  // (zalo.chatUrl) in a new tab; no page promises ordering by QR at the table.
  test('order buttons lead to delivery by Zalo chat, never to the Mini App, on every page', async ({ page }) => {
    for (const p of PAGES) {
      await page.goto(p.file);
      await expect(page.locator('a[href*="zalo.me/s/"]'), p.file).toHaveCount(0);
      const cta = page.locator('.site-header .nav > a.btn');
      await expect(cta, p.file).toHaveText('Đặt giao qua Zalo');
      await expect(cta, p.file).toHaveAttribute('href', 'https://zalo.me/0393062124');
      await expect(cta, p.file).toHaveAttribute('target', '_blank');
      await expect(cta, p.file).toHaveAttribute('rel', 'noopener noreferrer');
      await expect(page.locator('main'), p.file).not.toContainText('Mở ứng dụng gọi món');
      await expect(page.locator('main'), p.file).not.toContainText('Quét QR trên bàn');
    }
    // the home page's delivery band is still reachable by its anchor
    await page.goto('index.html#dat-giao');
    await expect(page.locator('#dat-giao')).toBeInViewport();
  });

  test('map block: static illustration plus the link to the shop on Google Maps, no embedded map', async ({ page }) => {
    await page.goto('index.html');
    const a = page.getByRole('link', { name: 'Chỉ đường Google Maps' });
    const u = new URL(await a.getAttribute('href'));
    // the owner's share link of the shop's own place, without the share-tracking parameter
    expect(u.hostname).toBe('maps.app.goo.gl');
    expect(u.pathname).toBe('/aqVENQcqgBxXPbZB8');
    expect(u.search).toBe('');
    await expect(page.locator('iframe')).toHaveCount(0);
    await expect(page.locator('.map')).toBeVisible();
  });
});

test.describe('Layout: no horizontal scroll at 360 / 414 / 768 / 1440', () => {
  for (const width of [360, 414, 768, 1440]) {
    test(`width ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      for (const p of [...PAGES, { file: 'khong-co.html' }]) {
        await page.goto(p.file);
        await ready(page);
        const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, bodySw: document.body.scrollWidth }));
        expect(m.sw, `${p.file} @${width}`).toBeLessThanOrEqual(m.cw);
        expect(m.bodySw, `${p.file} body @${width}`).toBeLessThanOrEqual(m.cw);
      }
    });
  }
});

test.describe('Mobile navigation at 360px', () => {
  test.use({ viewport: { width: 360, height: 780 }, hasTouch: true });

  test('hamburger toggles the menu, closes on Escape and on link click', async ({ page }) => {
    await page.goto('index.html');
    const toggle = page.locator('.nav-toggle');
    const nav = page.locator('#site-nav');
    await expect(toggle).toBeVisible();
    await expect(nav).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await toggle.click();
    await expect(nav).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle).toHaveAttribute('aria-label', 'Đóng menu');
    await expect(nav.getByRole('link')).toHaveCount(7);

    await page.keyboard.press('Escape');
    await expect(nav).toBeHidden();
    await expect(toggle).toBeFocused();

    await toggle.click();
    await nav.getByRole('link', { name: 'Thực đơn', exact: true }).click();
    await expect(page).toHaveURL(/thuc-don\.html$/);
    await expect(nav).toBeHidden();
  });

  test('menu items are keyboard reachable in order', async ({ page }) => {
    await page.goto('index.html');
    await page.locator('.nav-toggle').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await expect(page.locator('#site-nav a').first()).toBeFocused();
  });

  test('touch targets are at least 44px on every page', async ({ page }) => {
    for (const p of PAGES) {
      await page.goto(p.file);
      await page.locator('.nav-toggle').click();
      const small = await page.evaluate(() => {
        const out = [];
        const sel = 'a[href], button, summary, input:not([type=hidden]), select, textarea';
        for (const el of document.querySelectorAll(sel)) {
          if (el.closest('.hp, .visually-hidden, .sprite, [hidden], .skip-link')) continue;
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden') continue;
          // radio/checkbox chips: the visible label box is the target
          const isChoice = el.type === 'radio' || el.type === 'checkbox';
          const box = isChoice ? el.closest('label').getBoundingClientRect() : el.getBoundingClientRect();
          if (box.width === 0 || box.height === 0) continue;
          // links that sit inside a sentence are exempt (WCAG 2.5.8 inline exception)
          if (el.tagName === 'A' && el.closest('p') && !el.classList.contains('btn')) continue;
          if (box.height < 43.5 || box.width < 43.5) {
            out.push(`${el.tagName.toLowerCase()}.${el.className} "${(el.textContent || el.name || '').trim().slice(0, 30)}" ${Math.round(box.width)}x${Math.round(box.height)}`);
          }
        }
        return out;
      });
      expect(small, p.file).toEqual([]);
    }
  });
});
