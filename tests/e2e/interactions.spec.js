import { test, expect } from './fixtures.js';

const visibleItems = (page) => page.locator('[data-item]:not([hidden])');
const names = (page) =>
  page
    .locator('[data-item]:not([hidden]) .item__name, [data-item]:not([hidden]) .product__name, [data-item]:not([hidden]) .event__title, [data-item]:not([hidden]) .post h3')
    .allTextContents();

test.describe('Menu: chips and search (equivalence partitions)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('thuc-don.html');
  });

  test('initial state shows all houses and items; "Tất cả" is pressed', async ({ page }) => {
    await expect(page.locator('.house')).toHaveCount(3);
    await expect(visibleItems(page)).toHaveCount(9);
    await expect(page.getByRole('button', { name: 'Tất cả' })).toHaveAttribute('aria-pressed', 'true');
  });

  for (const [chip, house, count] of [
    ['Cà phê', 'ca-phe', 4],
    ['Trà & cây', 'tra', 3],
    ['Bánh', 'banh', 2],
  ]) {
    test(`chip "${chip}" shows only that house (${count} items)`, async ({ page }) => {
      await page.getByRole('button', { name: chip, exact: true }).click();
      await expect(visibleItems(page)).toHaveCount(count);
      await expect(page.locator(`.house[data-category="${house}"]`)).toBeVisible();
      await expect(page.locator('.house:visible')).toHaveCount(1);
      await expect(page.getByRole('button', { name: chip, exact: true })).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByRole('button', { name: 'Tất cả' })).toHaveAttribute('aria-pressed', 'false');
      await page.getByRole('button', { name: 'Tất cả' }).click();
      await expect(visibleItems(page)).toHaveCount(9);
    });
  }

  test('chip with no items ("Đồ lưu niệm") points to the shop page', async ({ page }) => {
    await page.getByRole('button', { name: 'Đồ lưu niệm' }).click();
    await expect(visibleItems(page)).toHaveCount(0);
    const merch = page.locator('[data-merch]');
    await expect(merch).toBeVisible();
    await merch.getByRole('link', { name: 'Quà lưu niệm' }).click();
    await expect(page).toHaveURL(/qua-luu-niem\.html$/);
  });

  test('search: exact match with diacritics ("Cà phê") finds the coffee items', async ({ page }) => {
    await page.getByLabel('Tìm món').fill('Cà phê');
    expect(await names(page)).toContain('Cà phê phin sữa');
    await expect(page.locator('.house:visible')).toHaveCount(1);
  });

  test('search: without diacritics ("ca phe") finds "Cà phê" (equivalence of folded text)', async ({ page }) => {
    await page.getByLabel('Tìm món').fill('ca phe');
    expect(await names(page)).toEqual(expect.arrayContaining(['Cà phê phin đen', 'Cà phê phin sữa', 'Cà phê muối']));
  });

  test('search: mixed case, extra spaces and đ/d ("  DAO  cam ") find "Trà đào cam sả"', async ({ page }) => {
    await page.getByLabel('Tìm món').fill('  DAO  cam ');
    await expect(visibleItems(page)).toHaveCount(1);
    await expect(visibleItems(page)).toContainText('Trà đào cam sả');
  });

  test('search: description text is searchable ("sua dac")', async ({ page }) => {
    await page.getByLabel('Tìm món').fill('sua dac');
    await expect(visibleItems(page)).toContainText(['Cà phê phin sữa']);
  });

  test('search: no match shows the empty message, clearing restores everything', async ({ page }) => {
    const box = page.getByLabel('Tìm món');
    await box.fill('xyzzy');
    await expect(visibleItems(page)).toHaveCount(0);
    await expect(page.locator('[data-empty]')).toBeVisible();
    await expect(page.locator('.house:visible')).toHaveCount(0);
    await box.fill('');
    await expect(visibleItems(page)).toHaveCount(9);
    await expect(page.locator('[data-empty]')).toBeHidden();
  });

  test('search: special characters and markup are treated as plain text, nothing breaks', async ({ page, problems }) => {
    for (const q of ['<b>x</b>', '"; drop table', '(*', '\\', '%%', '😀']) {
      await page.getByLabel('Tìm món').fill(q);
      await expect(visibleItems(page)).toHaveCount(0);
    }
    await expect(page.locator('main b')).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  test('chip and search combine (boundary: filter narrows what search can find)', async ({ page }) => {
    await page.getByRole('button', { name: 'Trà & cây', exact: true }).click();
    await page.getByLabel('Tìm món').fill('ca phe');
    await expect(visibleItems(page)).toHaveCount(0);
    await page.getByLabel('Tìm món').fill('matcha');
    await expect(visibleItems(page)).toHaveCount(1);
    await page.getByRole('button', { name: 'Tất cả' }).click();
    await expect(visibleItems(page)).toHaveCount(1);
  });

  test('status line is announced for screen readers', async ({ page }) => {
    await page.getByLabel('Tìm món').fill('bac xiu');
    await expect(page.locator('[data-status]')).toHaveText('Đang hiện 1 mục.');
    await page.getByLabel('Tìm món').fill('zzz');
    await expect(page.locator('[data-status]')).toHaveText('Không có mục nào khớp.');
  });

  test('keyboard: chips are focusable and activate with Enter and Space', async ({ page }) => {
    const chip = page.getByRole('button', { name: 'Bánh', exact: true });
    await chip.focus();
    await page.keyboard.press('Enter');
    await expect(visibleItems(page)).toHaveCount(2);
    await page.getByRole('button', { name: 'Tất cả' }).focus();
    await page.keyboard.press('Space');
    await expect(visibleItems(page)).toHaveCount(9);
  });
});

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
      btn: getComputedStyle(document.querySelector('.btn')).transitionDuration,
    }));
    expect(s.scroll).toBe('auto');
    expect(s.btn).toBe('0s');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.reload();
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe('smooth');
  });

  test('keyboard focus is visible on links, buttons and fields', async ({ page }) => {
    await page.goto('dat-ban.html');
    for (const sel of ['header nav a', '#booking-name', '.chip-input input', 'form button[type=submit]', '.faq summary']) {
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
