import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { test, expect, PAGES, ready, tapTarget, BASE_PATH, atPage, UNDER_BASE, ORDERING_SHIPPED, AT_ORDERING } from './fixtures.js';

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
  // The ordering system is never called from the site's tests: the context fixture (fixtures.js) refuses every request
  // to an origin other than the test server's own and the fonts' (served from fixtures), by origin, so a local build
  // of the ordering page, which talks to a back end on another port of this machine, is refused too.
  for (const from of ['index.html', 'thuc-don.html', 'a/b/khong-co.html']) {
    test(`clicking "Đặt giao" in the header of ${from} opens the ordering page in this tab`, async ({ page, context }) => {
      test.skip(!ORDERING_SHIPPED, 'no ordering page in this build');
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
    // six pages and the order button; with the web ordering page, the Zalo line under the button too
    await expect(nav.getByRole('link')).toHaveCount(ORDERING_SHIPPED ? 8 : 7);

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
          // order buttons (the hero's, the callout's, the phone menu's) and the footer's phone and Zalo lines are
          // actions of their own, so they are not
          const ownAction = el.closest('.hero__zalo, .callout__zalo, .nav__zalo, .site-footer');
          if (el.tagName === 'A' && el.closest('p') && !el.classList.contains('btn') && !ownAction) continue;
          // those lines' targets reach beyond the link's own box: an ::after placed around the link, so the box and its
          // focus ring stay around the words (home.spec.js and order-buttons.spec.js prove each by taps at its edges)
          const after = getComputedStyle(el, '::after');
          const grown = after.content !== 'none' && after.position === 'absolute';
          const height = box.height + (grown ? Math.max(0, -parseFloat(after.top)) + Math.max(0, -parseFloat(after.bottom)) : 0);
          if (height < 43.5 || box.width < 43.5) {
            out.push(`${el.tagName.toLowerCase()}.${el.className} "${(el.textContent || el.name || '').trim().slice(0, 30)}" ${Math.round(box.width)}x${Math.round(height)}`);
          }
        }
        return out;
      });
      expect(small, p.file).toEqual([]);
    }
  });
});

// The open menu hangs under the header bar (60 px; 72 px on a screen wider than 720 px) and does not move with the
// page. As one column (six links, the order button and, with the web ordering page, its Zalo line) it is 437.5 px
// tall, so on a phone held sideways it ended exactly at the screen's edge, after "Đặt bàn", with nothing to show that
// the order button lay below. On a screen 509 px tall or shorter the links go two by two and the order button shares
// a row with its Zalo line: the menu is 237 px tall and shows whole. ISTQB techniques:
// - equivalence partitions of the screen: a phone held sideways (480 x 320 to 932 x 430) -> two columns, the whole menu
//   in view, nothing scrolls; a phone held upright (360 x 640, 390 x 844) -> one column, the whole menu in view; a
//   short and narrow screen (320 x 460) -> the links two by two, the button and the line each on a row of its own; a
//   screen shorter than the two-column menu (640 x 240, 844 x 260: a phone sideways with the browser's bars showing)
//   -> the menu scrolls inside itself and the page behind stays;
// - boundary values: the height at which the columns change, at 800 px wide (509 px: two; 510 px: one, and it fits),
//   and the height the two-column menu needs at 640 px wide (297 px: it fits; 296 px: one pixel short, it scrolls);
// - error guessing: the keyboard's order no longer follows the eye; the page behind scrolls once the menu is at its
//   end; a browser without dvh units loses the menu's height limit altogether.
test.describe('Mobile navigation on a short screen: the whole menu, order button included, shows at once', () => {
  const open = async (page, viewport, file = 'dat-ban.html') => {
    await page.setViewportSize(viewport);
    await page.goto(file);
    await ready(page);
    await page.locator('.nav-toggle').click();
    const nav = page.locator('#site-nav');
    await expect(nav).toBeVisible();
    return { nav, cta: page.locator('.site-header .nav > a.btn'), chat: nav.locator('.nav__zalo a') };
  };
  const scrollRoom = (nav) => nav.evaluate((n) => n.scrollHeight - n.clientHeight);
  /** True when the element is whole on the screen and a tap in its middle lands on it. */
  const tappable = (loc) =>
    loc.evaluate((el) => {
      const b = el.getBoundingClientRect();
      const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      return b.top >= 0 && b.bottom <= window.innerHeight && (hit === el || el.contains(hit));
    });
  /** The menu's page links as the eye reads them (rows top to bottom, each left to right), and in the keyboard's order. */
  const linksOf = (nav) =>
    nav.evaluate((n) => {
      const links = [...n.querySelectorAll('.nav__list a')].map((a) => ({ text: a.textContent.trim(), box: a.getBoundingClientRect() }));
      const rows = new Map();
      for (const l of links) rows.set(Math.round(l.box.top), [...(rows.get(Math.round(l.box.top)) ?? []), l]);
      return {
        rows: [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([, row]) => row.sort((a, b) => a.box.left - b.box.left).map((l) => l.text)),
        inOrder: links.map((l) => l.text),
        heights: links.map((l) => l.box.height),
      };
    });
  /**
   * The whole menu is on the screen with nothing to scroll: every link, the order button and (with the web ordering
   * page) the Zalo line under it can be tapped where they stand, and the page behind is where it was.
   */
  const expectWholeMenu = async (page, { nav, cta, chat }, viewport, where) => {
    const box = await nav.boundingBox();
    expect(box.y + box.height, `${where}: the menu ends on the screen`).toBeLessThanOrEqual(viewport.height);
    expect(await scrollRoom(nav), `${where}: nothing to scroll`).toBe(0);
    for (const link of await nav.locator('.nav__list a').all()) expect(await tappable(link), `${where}: ${await link.textContent()}`).toBe(true);
    await expect(cta, where).toBeInViewport({ ratio: 1 });
    expect(await tappable(cta), `${where}: the order button`).toBe(true);
    expect((await cta.boundingBox()).height, where).toBeGreaterThanOrEqual(44);
    await expect(chat, where).toHaveCount(ORDERING_SHIPPED ? 1 : 0);
    if (ORDERING_SHIPPED) {
      expect(await tappable(chat), `${where}: the Zalo line`).toBe(true);
      const target = await tapTarget(chat, { scroll: false });
      expect(target.height, `${where}: the Zalo line's target`).toBeGreaterThanOrEqual(44);
      expect(target.bottom, `${where}: the Zalo line's target`).toBeLessThanOrEqual(viewport.height);
    }
    expect(await page.evaluate(() => [window.scrollY, document.documentElement.scrollWidth - document.documentElement.clientWidth]), `${where}: the page did not move, and is no wider than the screen`).toEqual([0, 0]);
  };

  for (const viewport of [
    { width: 480, height: 320 },
    { width: 568, height: 320 },
    { width: 640, height: 360 },
    { width: 667, height: 375 },
    { width: 740, height: 360 },
    { width: 844, height: 390 },
    { width: 932, height: 430 },
  ]) {
    test(`${viewport.width} x ${viewport.height}, a phone held sideways: the links two by two and the order button under them, all in view at once`, async ({ page }) => {
      const where = `${viewport.width} x ${viewport.height}`;
      const menu = await open(page, viewport);
      await expectWholeMenu(page, menu, viewport, where);
      // two columns, read row by row in the keyboard's order; every link still a 44 px target
      const links = await linksOf(menu.nav);
      expect(links.inOrder).toHaveLength(6);
      expect(links.rows.map((row) => row.length), where).toEqual([2, 2, 2]);
      expect(links.rows.flat(), `${where}: the eye's order is the keyboard's`).toEqual(links.inOrder);
      expect(Math.min(...links.heights), where).toBeGreaterThanOrEqual(44);
      const [box, button] = [await menu.nav.boundingBox(), await menu.cta.boundingBox()];
      if (ORDERING_SHIPPED) {
        // one row for the two: the button in the left half, the Zalo line's words in the right half, within its height
        const [words, target] = [await menu.chat.boundingBox(), await tapTarget(menu.chat, { scroll: false })];
        expect(button.x + button.width, where).toBeLessThanOrEqual(box.x + box.width / 2);
        expect(words.x, where).toBeGreaterThanOrEqual(box.x + box.width / 2);
        expect(target.top, where).toBeGreaterThanOrEqual(button.y);
        expect(target.bottom, where).toBeLessThanOrEqual(button.y + button.height);
      } else {
        // the order button alone fills the row
        expect(button.width, where).toBeGreaterThanOrEqual(box.width - 60);
      }
    });
  }

  test('boundary values of the height at 800 px wide: two columns at 509 px, one column at 510 px, and the whole menu in view at both', async ({ page }) => {
    for (const [height, columns] of [
      [509, 2],
      [510, 1],
    ]) {
      const viewport = { width: 800, height };
      const menu = await open(page, viewport);
      await expectWholeMenu(page, menu, viewport, `800 x ${height}`);
      const links = await linksOf(menu.nav);
      expect(links.rows.map((row) => row.length), `800 x ${height}`).toEqual(columns === 2 ? [2, 2, 2] : [1, 1, 1, 1, 1, 1]);
      expect(links.rows.flat(), `800 x ${height}`).toEqual(links.inOrder);
    }
  });

  for (const viewport of [
    { width: 360, height: 640 },
    { width: 390, height: 844 },
  ]) {
    test(`${viewport.width} x ${viewport.height}, a phone held upright: one column, the whole menu in view and nothing scrolls`, async ({ page }) => {
      const menu = await open(page, viewport);
      await expectWholeMenu(page, menu, viewport, `${viewport.width} x ${viewport.height}`);
      const links = await linksOf(menu.nav);
      expect(links.rows.map((row) => row.length)).toEqual([1, 1, 1, 1, 1, 1]);
      if (ORDERING_SHIPPED) {
        const [button, target] = [await menu.cta.boundingBox(), await tapTarget(menu.chat, { scroll: false })];
        expect(target.top, 'the Zalo line under the order button').toBeGreaterThanOrEqual(button.y + button.height);
      }
    });
  }

  test('320 x 460, short and narrow: the links two by two, the order button on a row of its own, the whole menu in view', async ({ page }) => {
    const viewport = { width: 320, height: 460 };
    const menu = await open(page, viewport);
    await expectWholeMenu(page, menu, viewport, '320 x 460');
    const links = await linksOf(menu.nav);
    expect(links.rows.map((row) => row.length)).toEqual([2, 2, 2]);
    expect(links.rows.flat()).toEqual(links.inOrder);
    // no link's words are cut or wrapped in the narrow columns
    expect(Math.max(...links.heights)).toBeLessThan(60);
    const [box, button] = [await menu.nav.boundingBox(), await menu.cta.boundingBox()];
    expect(button.width, 'the order button fills its row').toBeGreaterThanOrEqual(box.width - 60);
    if (ORDERING_SHIPPED) {
      const target = await tapTarget(menu.chat, { scroll: false });
      expect(target.top, 'the Zalo line has the next row').toBeGreaterThanOrEqual(button.y + button.height);
    }
  });

  test('boundary values of the height at 640 px wide: at 297 px the two-column menu fits, at 296 px it is one pixel short and scrolls', async ({ page }) => {
    for (const [height, fits] of [
      [296, false],
      [297, true],
    ]) {
      const { nav, cta } = await open(page, { width: 640, height });
      const box = await nav.boundingBox();
      expect(box.y + box.height, String(height)).toBeLessThanOrEqual(height);
      if (fits) expect(await scrollRoom(nav), String(height)).toBe(0);
      else expect(await scrollRoom(nav), String(height)).toBeGreaterThan(0);
      expect(await tappable(cta), String(height)).toBe(true);
    }
  });

  for (const viewport of [
    { width: 640, height: 240 },
    { width: 844, height: 260 },
  ]) {
    test(`${viewport.width} x ${viewport.height}, shorter than the menu: it ends at the screen's edge and scrolls inside itself to the order button`, async ({ page }) => {
      const { nav, cta, chat } = await open(page, viewport);
      // the menu is no taller than the screen below the header, and has more to show
      const box = await nav.boundingBox();
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
      expect(await scrollRoom(nav)).toBeGreaterThan(0);
      expect(await tappable(cta), 'before scrolling the button is not whole on the screen').toBe(false);
      // scrolling the menu (not the page) brings the button into view, whole, and a tap lands on it
      await nav.evaluate((n) => n.scrollTo({ top: n.scrollHeight, behavior: 'instant' }));
      await expect(cta).toBeInViewport({ ratio: 1 });
      expect(await tappable(cta)).toBe(true);
      expect((await cta.boundingBox()).height).toBeGreaterThanOrEqual(44);
      if (ORDERING_SHIPPED) expect(await tappable(chat), 'the Zalo line beside it').toBe(true);
      expect(await page.evaluate(() => window.scrollY), 'the page behind did not move').toBe(0);
      // the first link is back in reach when the menu is scrolled back
      await nav.evaluate((n) => n.scrollTo({ top: 0, behavior: 'instant' }));
      expect(await tappable(nav.getByRole('link', { name: 'Thực đơn', exact: true }))).toBe(true);
    });
  }

  // State transition of the scroll: the menu at its top -> (wheel) -> at its end -> (wheel again) -> still at its end,
  // and the page behind where it was (overscroll-behavior: contain; without it the page scrolled 300 px a turn).
  // The control at the end proves the wheel does reach the page in this browser once the menu is closed.
  test('640 x 240: the scroll wheel at the end of the menu does not scroll the page behind it', async ({ page }) => {
    const { nav } = await open(page, { width: 640, height: 240 }, 'cau-chuyen.html');
    const room = await scrollRoom(nav);
    expect(room).toBeGreaterThan(0);
    expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight), 'the page behind has far to scroll').toBeGreaterThan(1000);
    await page.mouse.move(320, 150);
    await page.mouse.wheel(0, 300);
    await expect.poll(() => nav.evaluate((n) => n.scrollTop)).toBe(room);
    for (let turn = 0; turn < 3; turn++) {
      await page.mouse.wheel(0, 300);
      await page.waitForTimeout(150);
    }
    expect(await nav.evaluate((n) => n.scrollTop)).toBe(room);
    expect(await page.evaluate(() => window.scrollY), 'the page behind did not move').toBe(0);
    // control: with the menu closed the same turn of the wheel scrolls the page
    await page.keyboard.press('Escape');
    await expect(nav).toBeHidden();
    await page.mouse.wheel(0, 300);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  });

  test('keyboard on a 640 x 360 screen: Tab goes through the links row by row, then to the order button, all in view', async ({ page }) => {
    const { nav, cta, chat } = await open(page, { width: 640, height: 360 });
    const links = nav.locator('.nav__list a');
    await links.first().focus();
    for (let i = 0; i < 6; i++) {
      await expect(links.nth(i)).toBeFocused();
      await expect(links.nth(i)).toBeInViewport({ ratio: 1 });
      await page.keyboard.press('Tab');
    }
    await expect(cta).toBeFocused();
    await expect(cta).toBeInViewport({ ratio: 1 });
    if (ORDERING_SHIPPED) {
      await page.keyboard.press('Tab');
      await expect(chat).toBeFocused();
      await expect(chat).toBeInViewport({ ratio: 1 });
    }
    expect(await scrollRoom(nav)).toBe(0);
  });

  test('keyboard on a 640 x 240 screen: Tab to the order button scrolls the menu to it', async ({ page }) => {
    const { nav, cta } = await open(page, { width: 640, height: 240 });
    await nav.getByRole('link', { name: 'Đặt bàn', exact: true }).focus();
    await page.keyboard.press('Tab');
    await expect(cta).toBeFocused();
    await expect(cta).toBeInViewport({ ratio: 1 });
  });

  // Error guessing: a browser without dvh units (Safari before 15.4, Chrome before 108). The menu's limit is written
  // twice, in vh for every browser and in dvh inside @supports (height: 100dvh). Such a browser is stood in for by
  // serving it the style sheet with that condition made one no browser meets: it must still get the vh limit. It did
  // not while the dvh line was a second max-height in the same rule: a declaration with var() in it is found invalid
  // only once computed, so the vh line never came back and the menu had no limit at all (it ran off a short screen
  // and could not be scrolled).
  test('a browser without dvh units keeps the menu inside a 640 x 240 screen, by the vh limit', async ({ page }) => {
    const css = await readFile(path.resolve('dist', 'assets', 'main.css'), 'utf8');
    const DVH = '@supports (height: 100dvh)';
    expect(css.split(DVH), 'the dvh limit stands in one @supports rule').toHaveLength(2);
    expect(css.split('100dvh'), 'and nowhere else, where it could undo the vh limit').toHaveLength(3);
    for (const dvh of [true, false]) {
      const where = dvh ? 'a browser with dvh' : 'a browser without dvh';
      await page.unroute('**/assets/main.css');
      if (!dvh) await page.route('**/assets/main.css', (route) => route.fulfill({ contentType: 'text/css; charset=utf-8', body: css.replace(DVH, '@supports (height: 100nosuchunit)') }));
      const { nav, cta } = await open(page, { width: 640, height: 240 });
      expect(await nav.evaluate((n) => getComputedStyle(n).maxHeight), where).toBe('180px'); // the screen less the 60 px bar
      const box = await nav.boundingBox();
      expect(box.y + box.height, where).toBeLessThanOrEqual(240);
      expect(await scrollRoom(nav), where).toBeGreaterThan(0);
      await nav.evaluate((n) => n.scrollTo({ top: n.scrollHeight, behavior: 'instant' }));
      expect(await tappable(cta), where).toBe(true);
    }
  });
});
