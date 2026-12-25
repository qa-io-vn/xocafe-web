import { test, expect, PAGES, EVERY, ready, BASE_PATH, atPage, UNDER_BASE } from './fixtures.js';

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
    for (const p of EVERY) {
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
    for (const p of EVERY) {
      await page.goto(p.file);
      const refs = await page.$$eval('[src], link[href]:not([rel="canonical"], [rel="alternate"])', (els) => els.map((e) => e.getAttribute('src') || e.getAttribute('href')));
      for (const r of refs) {
        // everything a page loads is its own and relative; only the canonical and alternate addresses are absolute
        expect(r, `${p.file}: ${r}`).not.toMatch(/^\/|^[a-z]+:/i);
      }
      await page.waitForLoadState('networkidle');
    }
    expect(problems).toEqual([]);
  });

  test('the bar has three links, EN and the order button; the other pages are in the foot', async ({ page }) => {
    await page.goto('index.html');
    await expect(page.locator('header nav a:visible')).toHaveText(['Thực đơn', 'Ghé quán', 'Chuyện của Xô', 'EN', 'Đặt giao']);
    for (const [where, label, file] of [
      ['header nav', 'Thực đơn', 'thuc-don'],
      ['header nav', 'Chuyện của Xô', 'cau-chuyen'],
      ['footer', 'Đặt bàn', 'dat-ban'],
      ['footer', 'Quà lưu niệm', 'qua-luu-niem'],
      ['footer', 'Sự kiện', 'su-kien'],
      ['footer', 'Tuyển dụng', 'tuyen-dung'],
      ['footer', 'Góc đọc', 'goc-doc'],
    ]) {
      await page.locator(where).getByRole('link', { name: label, exact: true }).click();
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

  // The shop takes delivery orders by Zalo chat. No page takes an order itself: no cart, no checkout, no link to the
  // Mini App or to the ordering page dat-mon/ (it stays published for whoever has its address).
  test('order buttons lead to delivery by Zalo chat, never to the Mini App or the ordering page, on every page', async ({ page }) => {
    for (const p of EVERY) {
      await page.goto(p.file);
      await expect(page.locator('a[href*="zalo.me/s/"], a[href*="dat-mon"]'), p.file).toHaveCount(0);
      const cta = page.locator('.dau-web .nav__order');
      await expect(cta, p.file).toHaveText(p.file.startsWith('en/') ? 'Delivery' : 'Đặt giao');
      await expect(cta, p.file).toHaveAttribute('href', 'https://zalo.me/0393062124');
      await expect(cta, p.file).toHaveAttribute('target', '_blank');
      await expect(cta, p.file).toHaveAttribute('rel', 'noopener noreferrer');
      expect(await page.locator('body').innerText(), p.file).not.toMatch(/giỏ hàng|thanh toán|quét QR|chuyển tới giỏ|checkout|\bcart\b/i);
    }
  });

  test('the way: a drawing plus the link to the shop on Google Maps, no embedded map', async ({ page }) => {
    await page.goto('index.html');
    const a = page.locator('#ghe-quan').getByRole('link', { name: 'Chỉ đường' });
    const u = new URL(await a.getAttribute('href'));
    // the owner's share link of the shop's own place, without the share-tracking parameter
    expect(u.hostname).toBe('maps.app.goo.gl');
    expect(u.pathname).toBe('/aqVENQcqgBxXPbZB8');
    expect(u.search).toBe('');
    await expect(page.locator('iframe')).toHaveCount(0);
    await expect(page.locator('.so-do .nha')).toBeVisible();
  });
});

// boundary widths of the stylesheet, the usual screens, and a phone held sideways (667 x 375, 844 x 390)
test.describe('Layout: no sideways scroll from 320 to 3840 px', () => {
  for (const [width, height] of [[320, 640], [360, 800], [390, 844], [414, 896], [559, 800], [560, 800], [639, 800], [640, 800], [667, 375], [699, 900], [700, 900], [768, 1024], [844, 390], [899, 900], [900, 900], [1024, 768], [1200, 900], [1440, 900], [1920, 1080], [2560, 1440], [3840, 2160]]) {
    test(`${width} x ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      for (const p of [...EVERY, { file: 'khong-co.html' }]) {
        await page.goto(p.file);
        await ready(page);
        // clip hides what sticks out, so the content itself is measured too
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
    // the three bars are drawn by empty elements: they must have a width of their own. Older Safari gives a button
    // "align-items: flex-start", the bars then had no width and the button was invisible on the owner's iPhone (2026-12-25)
    const bars = () => toggle.locator('i').evaluateAll((l) => l.map((i) => Math.round(i.getBoundingClientRect().width)));
    expect(await toggle.evaluate((b) => getComputedStyle(b).alignItems)).toBe('stretch');
    expect(await bars()).toEqual([26, 26, 26]);
    await toggle.evaluate((b) => { b.style.alignItems = 'flex-start'; }); // a browser that does not stretch them
    expect(await bars()).toEqual([26, 26, 26]);
    await toggle.evaluate((b) => { b.style.alignItems = ''; });
    for (const bar of await toggle.locator('i').all()) await expect(bar).toBeVisible();

    await toggle.click();
    await expect(nav).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle).toHaveAttribute('aria-label', 'Đóng menu');
    // the three main pages, the five others and the order button; EN stands beside the button
    await expect(nav.getByRole('link')).toHaveText(['Thực đơn', 'Ghé quán', 'Chuyện của Xô', 'Đặt bàn', 'Quà lưu niệm', 'Sự kiện', 'Tuyển dụng', 'Góc đọc', 'Đặt giao']);
    await expect(page.locator('.dau-web__phone .en')).toBeVisible();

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
    for (const p of EVERY) {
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

test.describe('The open menu on small and sideways screens', () => {
  for (const [width, height] of [[320, 568], [667, 375], [844, 390], [899, 700]]) {
    test(`${width} x ${height}: every link of the menu can be reached, and an English page has its own words`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('index.html');
      await page.locator('.nav-toggle').click();
      const last = page.locator('.nav__order');
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeInViewport({ ratio: 1 });
      await page.goto('en/index.html');
      const toggle = page.locator('.nav-toggle');
      await expect(toggle).toHaveAttribute('aria-label', 'Open menu');
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-label', 'Close menu');
      await expect(page.locator('#site-nav').getByRole('link')).toHaveText(['Menu', 'Visit us', 'Our story', 'Delivery']);
    });
  }

  // boundary: the shortest screens of a phone held sideways. Reaching the button by scrolling the page is not enough: the
  // menu is the way to the order button, so it must show whole, with its last button, in the first look at the screen
  for (const [width, height] of [[568, 320], [667, 375], [844, 390], [896, 414]]) {
    for (const file of ['index.html', 'en/thuc-don.html']) {
      test(`${width} x ${height} ${file}: the open menu, its last button included, fits in the screen without scrolling`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.goto(file);
        await page.locator('.nav-toggle').click();
        const box = await page.locator('.nav__order').boundingBox();
        expect(box.y + box.height).toBeLessThanOrEqual(height);
        expect(await page.locator('#site-nav').evaluate((e) => e.getBoundingClientRect().bottom)).toBeLessThanOrEqual(height);
        expect(await page.evaluate(() => scrollY)).toBe(0);
      });
    }
  }

  test('without the script the links simply stand under the logo', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 360, height: 780 } });
    const page = await ctx.newPage();
    await page.goto('index.html');
    await expect(page.locator('.nav-toggle')).toBeHidden();
    await expect(page.locator('#site-nav').getByRole('link', { name: 'Thực đơn' })).toBeVisible();
    await expect(page.locator('#site-nav').getByRole('link', { name: 'Góc đọc' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    await ctx.close();
  });
});
