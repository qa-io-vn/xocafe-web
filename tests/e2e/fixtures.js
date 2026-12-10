import { existsSync, readFileSync } from 'node:fs';
import { test as base, expect } from '@playwright/test';
import { routeFonts, refuseOtherOrigins, ALLOWED_HOSTS } from '../fonts-route.mjs';

const SITE = JSON.parse(readFileSync(new URL('../../data/site.json', import.meta.url), 'utf8')).site;
/** The published address ("https://…/") and the sub-path the pages live under ("/" at a domain root), from data/site.json. */
export const BASE_URL = SITE.baseUrl;
export const BASE_PATH = SITE.basePath;
/** The shop's Zalo chat (data/site.json zalo.chatUrl, its public number on Google Maps). */
export const CHAT = 'https://zalo.me/0393062124';
/**
 * True when the build under test shipped the web ordering page (dist/dat-mon/, from prebuilt/dat-mon/): the order
 * buttons then lead there. Without it they stay the Zalo chat buttons (order-buttons.spec.js tests both builds).
 */
export const ORDERING_SHIPPED = existsSync(new URL('../../dist/dat-mon/index.html', import.meta.url));
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A URL that ends at this page of the site, wherever the site is served from. */
export const atPage = (file) => new RegExp(`${escapeRe(BASE_PATH + file)}$`);
/** Any page URL under the site's sub-path. */
export const UNDER_BASE = new RegExp(`^${escapeRe(BASE_PATH)}`);
/** The web ordering page (<site>/dat-mon/), whatever route its own router then shows after the "#". */
export const AT_ORDERING = new RegExp(`${escapeRe(BASE_PATH)}dat-mon/(#.*)?$`);
export { escapeRe };

export const PAGES = [
  { file: 'index.html', name: 'Trang chủ' },
  { file: 'thuc-don.html', name: 'Thực đơn' },
  { file: 'dat-ban.html', name: 'Đặt bàn' },
  { file: 'qua-luu-niem.html', name: 'Quà lưu niệm' },
  { file: 'cau-chuyen.html', name: 'Câu chuyện' },
  { file: 'su-kien.html', name: 'Sự kiện' },
  { file: 'tuyen-dung.html', name: 'Tuyển dụng' },
  { file: 'goc-doc.html', name: 'Góc đọc' },
];

/**
 * Test fixture: fonts are served from tests/fixtures (hermetic), every request to an origin other than the test
 * server's own and the fonts' is refused and listed in "refused" (the ordering system and the Zalo chat are never
 * called from a test, and no test has to remember to say so), and every page collects console errors, page errors,
 * failed requests, HTTP >= 400 responses and requests to hosts we do not expect.
 */
export const test = base.extend({
  refused: async ({}, use) => {
    await use([]);
  },
  context: async ({ context, baseURL, refused }, use) => {
    await routeFonts(context);
    await refuseOtherOrigins(context, baseURL, { refused });
    await use(context);
  },
  problems: async ({ page }, use) => {
    const problems = [];
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') problems.push(`console.${m.type()}: ${m.text()}`);
    });
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    page.on('requestfailed', (r) => problems.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
    page.on('response', (r) => {
      if (r.status() >= 400 && !r.request().isNavigationRequest()) problems.push(`http ${r.status()}: ${r.url()}`);
    });
    page.on('request', (r) => {
      const u = new URL(r.url());
      if (!ALLOWED_HOSTS.includes(u.hostname)) problems.push(`unexpected host: ${r.url()}`);
    });
    await use(problems);
  },
});

export { expect };

/** Waits until the web fonts are loaded so layout is stable. */
export async function ready(page) {
  await page.evaluate(() => document.fonts.ready);
}

/**
 * Scrolls through the page so every lazy image is asked for, then waits for the images themselves: each <img> has
 * finished loading and holds a picture. Not for the network to go quiet: Playwright's 'networkidle' fires once per
 * navigation, so a second wait for it after scrolling returns at once, with a late image still on its way. The scroll
 * is 'instant' because the site sets scroll-behavior: smooth, and a gliding scroll would still be moving when the loop
 * ends: each step checks that the page is where it was sent, so a scroll that glides fails here and cannot pass for one
 * that went through the page. A broken image never passes, so it fails the test that waits here. Leaves the page at
 * the bottom, or at the top with backToTop.
 */
export async function loadLazyImages(page, { step = 500, pause = 30, backToTop = false } = {}) {
  await page.evaluate(
    async ({ step, pause }) => {
      for (let y = 0; y < document.body.scrollHeight; y += step) {
        const reach = Math.min(y, Math.max(0, document.documentElement.scrollHeight - window.innerHeight));
        window.scrollTo({ top: y, behavior: 'instant' });
        if (Math.abs(window.scrollY - reach) > 1) throw new Error(`loadLazyImages: the page is at ${window.scrollY} px, not at the ${reach} px it was sent to (the scroll is not instant)`);
        await new Promise((r) => setTimeout(r, pause));
      }
    },
    { step, pause },
  );
  await expect
    .poll(() => page.evaluate(() => [...document.images].filter((i) => !(i.complete && i.naturalWidth > 0)).map((i) => i.currentSrc || i.getAttribute('src'))), {
      message: 'images still loading, or broken, after scrolling through the page',
    })
    .toEqual([]);
  if (backToTop) {
    const y = await page.evaluate(() => {
      window.scrollTo({ top: 0, behavior: 'instant' });
      return window.scrollY;
    });
    expect(y, 'loadLazyImages: back at the top at once').toBe(0);
  }
}

/**
 * The tap target of a link: its own box, grown by its ::after where the link has one placed around it (the quiet Zalo
 * lines and the footer's phone and Zalo links get a taller target that way, so the link's box and its focus ring stay
 * around the words). The box alone would not tell, so the target is proven as a finger meets it: a tap 2 px inside its
 * top edge, in its middle and 2 px inside its bottom edge must each land on the link, or the height is given as 0.
 * Scrolls the link to the middle of the screen first (not with scroll: false, for a second link that is measured
 * where the first one left the page). Answers { top, bottom, height } in px of the screen.
 */
export async function tapTarget(locator, { scroll = true } = {}) {
  return locator.evaluate((el, scroll) => {
    if (scroll) el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const box = el.getBoundingClientRect();
    const after = getComputedStyle(el, '::after');
    const grown = after.content !== 'none' && after.position === 'absolute';
    const top = box.top + (grown ? Math.min(0, parseFloat(after.top)) : 0);
    const bottom = box.bottom - (grown ? Math.min(0, parseFloat(after.bottom)) : 0);
    const x = box.left + box.width / 2;
    const lands = (y) => {
      const hit = document.elementFromPoint(x, y);
      return hit !== null && (hit === el || el.contains(hit));
    };
    const proven = [top + 2, (top + bottom) / 2, bottom - 2].every(lands);
    return { top, bottom, height: proven ? bottom - top : 0 };
  }, scroll);
}

/**
 * Where the focus ring of a link is drawn, top and bottom, once the link has the focus from the keyboard (so
 * :focus-visible applies): its box grown by the outline's offset and width. Answers { top, bottom } in px of the
 * screen, with the outline's style.
 */
export async function focusRing(page, locator) {
  await locator.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(locator).toBeFocused();
  return locator.evaluate((el) => {
    const cs = getComputedStyle(el);
    const grow = parseFloat(cs.outlineWidth) + parseFloat(cs.outlineOffset);
    const box = el.getBoundingClientRect();
    return { top: box.top - grow, bottom: box.bottom + grow, style: cs.outlineStyle, width: cs.outlineWidth };
  });
}

/** The words of an element as the screen shows them: its rows, top to bottom, each by the words on it. */
export async function rowsOf(locator) {
  return locator.evaluate((el) => {
    const rows = new Map();
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      for (const word of node.textContent.matchAll(/\S+/g)) {
        const range = document.createRange();
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        const top = Math.round(range.getBoundingClientRect().top);
        rows.set(top, [...(rows.get(top) ?? []), word[0]]);
      }
    }
    return [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([, words]) => words.join(' '));
  });
}

/** yyyy-mm-dd in the browser's local time (the page's timezone), n days from today. */
export async function isoDay(page, n = 0) {
  return page.evaluate((n) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    const p = (x) => String(x).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }, n);
}
