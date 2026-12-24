import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { test, expect, EVERY, ready } from './fixtures.js';

/*
 * Visual evidence: full-page screenshots at 1440px (desktop design width) and 390px (phone) are written to
 * test-results/screens/ (git-ignored) so they can be compared with the brand book's S1 pictures side by side.
 * The assertions only guard the basics (page is tall enough, nothing overflows); the comparison itself is by eye.
 */
const out = path.resolve('test-results', 'screens');
const names = {
  'index.html': 'home',
  'thuc-don.html': 'menu',
  'thong-tin.html': 'info',
  'en/index.html': 'en-home',
  'en/thuc-don.html': 'en-menu',
  'en/cau-chuyen.html': 'en-story',
  'en/thong-tin.html': 'en-info',
  'dat-ban.html': 'booking',
  'qua-luu-niem.html': 'shop',
  'cau-chuyen.html': 'story',
  'su-kien.html': 'events',
  'tuyen-dung.html': 'careers',
  'goc-doc.html': 'blog',
};

test.describe('Screenshots', () => {
  test.beforeAll(async () => {
    await mkdir(out, { recursive: true });
  });

  for (const width of [1440, 390]) {
    for (const p of EVERY) {
      test(`${names[p.file]} @${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(p.file);
        await ready(page);
        await page.evaluate(async () => {
          for (let y = 0; y < document.body.scrollHeight; y += 600) {
            window.scrollTo(0, y);
            await new Promise((r) => setTimeout(r, 30));
          }
          window.scrollTo(0, 0);
        });
        await page.waitForTimeout(150);
        const file = path.join(out, `${names[p.file]}-${width}.png`);
        await page.screenshot({ path: file, fullPage: true });
        const h = await page.evaluate(() => document.documentElement.scrollHeight);
        expect(h).toBeGreaterThan(900);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow).toBeLessThanOrEqual(0);
      });
    }
  }

  test('404 page', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('khong-co-trang.html');
    await ready(page);
    await page.screenshot({ path: path.join(out, '404-1440.png'), fullPage: true });
  });

  test('booking confirmation state and mobile menu', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('dat-ban.html');
    await page.locator('#booking-name').fill('Lan');
    await page.locator('#booking-phone').fill('0912345678');
    // tomorrow in the browser's own calendar: the form refuses a past day, and today may be too close to closing time
    const tomorrow = await page.evaluate(() => {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
    });
    await page.locator('#booking-date').fill(tomorrow);
    await page.locator('#booking-time').fill('19:30');
    await page.locator('#booking-guests').fill('4');
    await page.getByRole('button', { name: 'Gửi yêu cầu giữ chỗ' }).click();
    await expect(page.locator('[data-confirm]')).toBeVisible();
    await page.screenshot({ path: path.join(out, 'booking-confirmation-1440.png'), fullPage: true });
    await page.goto('dat-ban.html');
    await page.getByRole('button', { name: 'Gửi yêu cầu giữ chỗ' }).click();
    await page.screenshot({ path: path.join(out, 'booking-errors-1440.png'), fullPage: true });
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('index.html');
    await page.locator('.nav-toggle').click();
    await page.screenshot({ path: path.join(out, 'home-mobile-menu-360.png') });
  });
});
