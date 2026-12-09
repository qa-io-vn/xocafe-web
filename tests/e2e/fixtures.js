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
 * ends. A broken image never passes, so it fails the test that waits here. Leaves the page at the bottom, or at the
 * top with backToTop.
 */
export async function loadLazyImages(page, { step = 500, pause = 30, backToTop = false } = {}) {
  await page.evaluate(
    async ({ step, pause }) => {
      for (let y = 0; y < document.body.scrollHeight; y += step) {
        window.scrollTo({ top: y, behavior: 'instant' });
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
  if (backToTop) await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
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
