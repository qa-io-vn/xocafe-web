import { test, expect } from './fixtures.js';

const visibleItems = (page) => page.locator('[data-item]:not([hidden])');
const names = (page) =>
  page
    .locator('[data-item]:not([hidden]) .product__name, [data-item]:not([hidden]) .event__title, [data-item]:not([hidden]) h3')
    .allTextContents();

test.describe('Shop, events and blog filters', () => {
  test('shop chips filter the products', async ({ page }) => {
    await page.goto('qua-luu-niem.html');
    await expect(visibleItems(page)).toHaveCount(8);
    await page.getByRole('button', { name: 'Ly & túi', exact: true }).click();
    expect(await names(page)).toEqual(['Ly sứ Xô Đây', 'Túi vải Có em lo']);
    await page.getByRole('button', { name: 'Hộp quà', exact: true }).click();
    await expect(visibleItems(page)).toHaveCount(1);
    await page.getByRole('button', { name: 'Cà phê gói', exact: true }).click();
    await expect(visibleItems(page)).toHaveCount(1);
    await page.getByRole('button', { name: 'Tất cả' }).click();
    await expect(visibleItems(page)).toHaveCount(8);
  });

  test('keyboard: chips activate with Enter and Space, and the count is announced', async ({ page }) => {
    await page.goto('qua-luu-niem.html');
    await page.getByRole('button', { name: 'Ly & túi', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(visibleItems(page)).toHaveCount(2);
    await expect(page.locator('[data-status]')).toHaveText('Đang hiện 2 mục.');
    await page.getByRole('button', { name: 'Tất cả' }).focus();
    await page.keyboard.press('Space');
    await expect(visibleItems(page)).toHaveCount(8);
  });

  test('events filters: Workshop (2), Miễn phí (2), Cuối tuần (2), first chip resets', async ({ page }) => {
    await page.goto('su-kien.html');
    await expect(visibleItems(page)).toHaveCount(4);
    await page.getByRole('button', { name: 'Workshop', exact: true }).click();
    await expect(visibleItems(page)).toHaveCount(2);
    await page.getByRole('button', { name: 'Miễn phí', exact: true }).click();
    await expect(visibleItems(page)).toHaveCount(2);
    await expect(visibleItems(page)).toContainText(['Tối đọc sách im lặng', 'Đêm nhạc mộc trên sân']);
    await page.getByRole('button', { name: 'Cuối tuần', exact: true }).click();
    await expect(visibleItems(page)).toHaveCount(2);
    await page.locator('.chip[data-filter="all"]').click();
    await expect(visibleItems(page)).toHaveCount(4);
  });

  test('blog topic chips filter the posts (featured post is part of the filter)', async ({ page }) => {
    await page.goto('goc-doc.html');
    await expect(visibleItems(page)).toHaveCount(6);
    await page.getByRole('button', { name: 'Cà phê', exact: true }).click();
    await expect(visibleItems(page)).toHaveCount(2);
    await page.getByRole('button', { name: 'Ecopark', exact: true }).click();
    await expect(visibleItems(page)).toHaveCount(1);
    await page.getByRole('button', { name: 'Sự kiện', exact: true }).click();
    await expect(visibleItems(page)).toHaveCount(1);
    await page.getByRole('button', { name: 'Tất cả' }).click();
    await expect(visibleItems(page)).toHaveCount(6);
  });
});

test.describe('FAQ on the booking page', () => {
  test('each question toggles open and closed with mouse and keyboard', async ({ page }) => {
    await page.goto('dat-ban.html');
    const items = page.locator('.faq details');
    // two answers wait for the owner's facts (parking, pets) and are left out until then
    await expect(items).toHaveCount(2);
    for (let i = 0; i < 2; i++) await expect(items.nth(i)).not.toHaveAttribute('open', '');
    const first = items.first();
    await first.locator('summary').click();
    await expect(first).toHaveAttribute('open', '');
    await expect(first.locator('.faq__a')).toBeVisible();
    await first.locator('summary').click();
    await expect(first).not.toHaveAttribute('open', '');
    await expect(first.locator('.faq__a')).toBeHidden();

    const second = items.nth(1).locator('summary');
    await second.focus();
    await page.keyboard.press('Enter');
    await expect(items.nth(1)).toHaveAttribute('open', '');
    await page.keyboard.press('Space');
    await expect(items.nth(1)).not.toHaveAttribute('open', '');
  });
});

test.describe('Reduced motion and focus', () => {
  test('prefers-reduced-motion switches off smooth scrolling and transitions', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('index.html');
    const s = await page.evaluate(() => ({
      scroll: getComputedStyle(document.documentElement).scrollBehavior,
      btn: getComputedStyle(document.querySelector('.nut')).transitionDuration,
    }));
    expect(s.scroll).toBe('auto');
    expect(s.btn).toBe('0s');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.reload();
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe('smooth');
  });

  test('keyboard focus is visible on links, buttons and fields', async ({ page }) => {
    await page.goto('dat-ban.html');
    for (const sel of ['header nav a', '#booking-name', '.chip-input input', 'form button[type=submit]', '.faq summary', 'footer .muc a']) {
      await page.locator(sel).first().focus();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      const o = await page.locator(sel).first().evaluate((el) => {
        const target = el.type === 'radio' ? el.nextElementSibling : el;
        const cs = getComputedStyle(target);
        return { w: parseFloat(cs.outlineWidth), style: cs.outlineStyle };
      });
      expect(o.style, sel).not.toBe('none');
      expect(o.w, sel).toBeGreaterThanOrEqual(2);
    }
  });
});
