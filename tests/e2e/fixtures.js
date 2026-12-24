import { readFileSync } from 'node:fs';
import { test as base, expect } from '@playwright/test';

/** Hosts a page may talk to: only the site itself (its fonts and drawings are its own). */
export const ALLOWED_HOSTS = ['localhost', '127.0.0.1'];

const SITE = JSON.parse(readFileSync(new URL('../../data/site.json', import.meta.url), 'utf8')).site;
/** The published address ("https://…/") and the sub-path the pages live under ("/" at a domain root), from data/site.json. */
export const BASE_URL = SITE.baseUrl;
export const BASE_PATH = SITE.basePath;
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A URL that ends at this page of the site, wherever the site is served from. */
export const atPage = (file) => new RegExp(`${escapeRe(BASE_PATH + file)}$`);
/** Any page URL under the site's sub-path. */
export const UNDER_BASE = new RegExp(`^${escapeRe(BASE_PATH)}`);
export { escapeRe };

/** The Vietnamese pages. The first four have an English twin under the same name in en/. */
export const PAGES = [
  { file: 'index.html', name: 'Trang chủ' },
  { file: 'thuc-don.html', name: 'Thực đơn' },
  { file: 'cau-chuyen.html', name: 'Chuyện của Xô' },
  { file: 'thong-tin.html', name: 'Thông tin' },
  { file: 'dat-ban.html', name: 'Đặt bàn' },
  { file: 'qua-luu-niem.html', name: 'Quà lưu niệm' },
  { file: 'su-kien.html', name: 'Sự kiện' },
  { file: 'tuyen-dung.html', name: 'Tuyển dụng' },
  { file: 'goc-doc.html', name: 'Góc đọc' },
];
export const TWINS = ['index.html', 'thuc-don.html', 'cau-chuyen.html', 'thong-tin.html'];
export const PAGES_EN = TWINS.map((f) => ({ file: `en/${f}`, name: `EN ${f}` }));
export const EVERY = [...PAGES, ...PAGES_EN];

/**
 * Test fixture: every page collects
 * console errors, page errors, failed requests, HTTP >= 400 responses and requests to hosts we do not expect.
 */
export const test = base.extend({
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

/** yyyy-mm-dd in the browser's local time (the page's timezone), n days from today. */
export async function isoDay(page, n = 0) {
  return page.evaluate((n) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    const p = (x) => String(x).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }, n);
}
