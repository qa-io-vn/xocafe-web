import { test, expect, PAGES, ready, BASE_PATH, atPage, UNDER_BASE, ORDERING_SHIPPED, AT_ORDERING } from './fixtures.js';
import { refuseOtherOrigins } from '../fonts-route.mjs';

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

  // Delivery is ordered on the web ordering page (dat-mon/); regulars can still message the shop on Zalo. The customer
  // Mini App takes no orders yet, so nothing links to it, and ordering at the table is not open.
  // Equivalence partitions of the page (each of the 8 pages, and the 404 page) with the boundary values of the 404
  // page's folder depth (0, 1 and 2 folders deep, where only its <base> makes the relative link work): on every one the
  // header's order button says "Đặt giao" and opens <site>/dat-mon/ in the same tab, and no page links to the Mini App,
  // offers ordering at the table or promises ordering at any hour. (The decision table of the buttons, ordering page
  // shipped or not x zalo.chatUrl x place, is in order-buttons.spec.js.)
  test('the header order button leads to the web ordering page in this tab, never to the Mini App, on every page', async ({ page }) => {
    test.skip(!ORDERING_SHIPPED, 'no ordering page in this build: order-buttons.spec.js tests the Zalo buttons of such a build');
    for (const file of [...PAGES.map((p) => p.file), 'khong-co.html', 'a/khong-co.html', 'a/b/khong-co']) {
      await page.goto(file);
      await expect(page.locator('a[href*="zalo.me/s/"]'), file).toHaveCount(0);
      const cta = page.locator('.site-header .nav > a.btn');
      await expect(cta, file).toHaveCount(1);
      await expect(cta, file).toHaveText('Đặt giao');
      await expect(cta, file).toHaveAttribute('href', 'dat-mon/');
      expect(new URL(await cta.evaluate((a) => a.href)).pathname, file).toBe(`${BASE_PATH}dat-mon/`);
      expect(await cta.getAttribute('target'), file).toBeNull();
      expect(await cta.getAttribute('rel'), file).toBeNull();
      // the "coming soon" items of the story's timeline are plans, not offers
      const offered = await page.locator('main').evaluate((m) => {
        const copy = m.cloneNode(true);
        copy.querySelectorAll('.tl-item--soon').forEach((li) => li.remove());
        return copy.textContent.replace(/\s+/g, ' ');
      });
      expect(offered, file).not.toMatch(/Mở ứng dụng gọi món|quét (mã )?QR|(gọi|đặt) món (tại|ở|trên) bàn/i);
      expect(offered, file).not.toMatch(/bất cứ lúc nào|24\/7|mọi lúc/i);
    }
    // the home page's delivery band is still reachable by its anchor
    await page.goto('index.html#dat-giao');
    await expect(page.locator('#dat-giao')).toBeInViewport();
  });

  // State transition: a page of the site -> (a click on the header's "Đặt giao") -> the ordering page, in the same tab
  // and with no second tab. The starting state is taken from three partitions: the home page, another page of the site,
  // and the 404 page two folders deep (the deepest the depth check above goes).
  // The ordering system is never called from the site's tests: every request to an origin other than the test server's
  // own and the fonts' (served from fixtures) is refused here, as in dat-mon.spec.js. By origin, not by host name: a
  // local build of the ordering page talks to a back end on another port of this machine, and that is refused too.
  for (const from of ['index.html', 'thuc-don.html', 'a/b/khong-co.html']) {
    test(`clicking "Đặt giao" in the header of ${from} opens the ordering page in this tab`, async ({ page, context, baseURL }) => {
      test.skip(!ORDERING_SHIPPED, 'no ordering page in this build');
      await refuseOtherOrigins(context, baseURL);
      await page.goto(from);
      const pages = context.pages().length;
      await page.locator('.site-header .nav > a.btn').click();
      await expect(page).toHaveURL(AT_ORDERING);
      expect(context.pages()).toHaveLength(pages); // no new tab
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
      await expect(page.locator('#root > *').first()).toBeAttached();
    });
  }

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
          // links that sit inside a sentence are exempt (WCAG 2.5.8 inline exception); the quiet Zalo lines under the
          // order buttons and the footer's phone and Zalo lines are actions of their own, so they are not
          const ownAction = el.closest('.hero__zalo, .callout__zalo, .site-footer');
          if (el.tagName === 'A' && el.closest('p') && !el.classList.contains('btn') && !ownAction) continue;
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

// The open menu is 385 px tall and hangs under the header bar (60 px; 72 px on a screen wider than 720 px). It does not
// move with the page, so on a screen shorter than both together the order button at its end was out of reach.
// Equivalence partitions of the screen's height: shorter than the open menu (a phone held sideways: 640 x 360,
// 844 x 390), where the menu scrolls inside itself, and taller (a phone held upright: 360 x 640), where nothing needs
// to scroll. Boundary values of the height at 640 px wide: 444 px (the menu is one pixel short) and 445 px (it fits).
test.describe('Mobile navigation on a short screen: the order button at the end of the open menu can be reached', () => {
  const open = async (page, viewport) => {
    await page.setViewportSize(viewport);
    await page.goto('dat-ban.html');
    await ready(page);
    await page.locator('.nav-toggle').click();
    const nav = page.locator('#site-nav');
    await expect(nav).toBeVisible();
    return { nav, cta: page.locator('.site-header .nav > a.btn') };
  };
  const scrollRoom = (nav) => nav.evaluate((n) => n.scrollHeight - n.clientHeight);
  /** True when the element is whole on the screen and a tap in its middle lands on it. */
  const tappable = (loc) =>
    loc.evaluate((el) => {
      const b = el.getBoundingClientRect();
      const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      return b.top >= 0 && b.bottom <= window.innerHeight && (hit === el || el.contains(hit));
    });

  for (const viewport of [
    { width: 640, height: 360 },
    { width: 844, height: 390 },
  ]) {
    test(`${viewport.width} x ${viewport.height}: the menu ends at the screen's edge and scrolls to the order button`, async ({ page }) => {
      const { nav, cta } = await open(page, viewport);
      // the menu is no taller than the screen below the header, and has more to show
      const box = await nav.boundingBox();
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
      expect(await scrollRoom(nav)).toBeGreaterThan(0);
      expect(await tappable(cta), 'before scrolling the button is below the edge').toBe(false);
      // scrolling the menu (not the page) brings the button into view, whole, and a tap lands on it
      await nav.evaluate((n) => n.scrollTo({ top: n.scrollHeight, behavior: 'instant' }));
      await expect(cta).toBeInViewport({ ratio: 1 });
      expect(await tappable(cta)).toBe(true);
      expect((await cta.boundingBox()).height).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => window.scrollY), 'the page behind did not move').toBe(0);
      // the first link is back in reach when the menu is scrolled back
      await nav.evaluate((n) => n.scrollTo({ top: 0, behavior: 'instant' }));
      expect(await tappable(nav.getByRole('link', { name: 'Thực đơn', exact: true }))).toBe(true);
    });
  }

  test('boundary values of the height at 640 px wide: at 444 px the menu is one pixel short and scrolls, at 445 px it fits', async ({ page }) => {
    for (const [height, fits] of [
      [444, false],
      [445, true],
    ]) {
      const { nav, cta } = await open(page, { width: 640, height });
      const box = await nav.boundingBox();
      expect(box.y + box.height, String(height)).toBeLessThanOrEqual(height);
      if (fits) expect(await scrollRoom(nav), String(height)).toBe(0);
      else expect(await scrollRoom(nav), String(height)).toBeGreaterThan(0);
      expect(await tappable(cta), String(height)).toBe(true);
    }
  });

  test('360 x 640, a phone held upright: the whole menu fits, nothing scrolls and the order button is in view at once', async ({ page }) => {
    const { nav, cta } = await open(page, { width: 360, height: 640 });
    expect(await scrollRoom(nav)).toBe(0);
    await expect(cta).toBeInViewport({ ratio: 1 });
    expect(await tappable(cta)).toBe(true);
  });

  test('keyboard: Tab to the order button on a 640 x 360 screen scrolls the menu to it', async ({ page }) => {
    const { nav, cta } = await open(page, { width: 640, height: 360 });
    await nav.getByRole('link', { name: 'Đặt bàn', exact: true }).focus();
    await page.keyboard.press('Tab');
    await expect(cta).toBeFocused();
    await expect(cta).toBeInViewport({ ratio: 1 });
  });
});
