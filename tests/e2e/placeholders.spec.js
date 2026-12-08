import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { test, expect, PAGES } from './fixtures.js';
import { buildWith, removeBuild, serveBuild, root } from './endpoint-helpers.js';
import { filled, givenParts, formatPrice, PLACEHOLDER } from '../../src/templates/lib.mjs';

/*
 * No design place-holder on a published page. The data still holds tokens such as [GIÁ], [SỐ ĐIỆN THOẠI] or [NGÀY X]
 * where the owner has not given a fact yet; the templates leave those fields, lines or cards out, so the visitor never
 * sees a square-bracket token. ISTQB techniques: equivalence partitions of a value (not set, a place-holder, a
 * place-holder inside a sentence, a real value), a decision table per field (place-holder -> hidden, real -> shown),
 * error guessing (every token the README lists, in every built file, in the rendered text and in the form summaries).
 */

// every token the README lists, plus the ones only the templates used to print
const TOKENS = [
  '[GIÁ]', '[SỐ ĐIỆN THOẠI]', '[NGÀY]', '[THỨ]', '[SỐ]', '[MÃ QR ZALO]', '[ZALO CỦA QUÁN]', '[TÊN]', '[CÂU YÊU THÍCH]',
  '[MỨC LƯƠNG]', '[PHÍ GIAO]', '[THÁNG]', '[THÔNG TIN ĐỖ XE]', '[THÔNG TIN CHỖ ĐỖ XE]', '[QUY ĐỊNH THÚ CƯNG]',
  '[ƯU ĐÃI]', '[TÊN CỦA BẠN]', '[NGÀY X]', '[ẢNH NHÂN VIÊN]',
];
/** Any capitalised word or words in square brackets, as the design writes its place-holders. */
const ANY_TOKEN = /\[[\p{Lu}\d][\p{Lu}\d\s.…]*\]/gu;

async function builtFiles(dir) {
  const out = [];
  for (const f of await readdir(dir)) if (/\.(html|xml|txt)$/.test(f)) out.push(f);
  return out;
}

test.describe('unit: what counts as "not given yet"', () => {
  for (const [value, given] of [
    [null, false],
    [undefined, false],
    ['', false],
    ['   ', false],
    ...TOKENS.map((t) => [t, false]),
    ['Còn [SỐ] chỗ', false],
    ['[MỨC LƯƠNG] + thưởng theo kết quả', false],
    [0, true],
    [35000, true],
    ['Miễn phí', true],
    ['0912 345 678', true],
    ['M 50.000đ · L 60.000đ', true],
  ]) {
    test(`${JSON.stringify(value)} -> ${given ? 'given' : 'not given'}`, () => {
      expect(filled(value)).toBe(given);
    });
  }
  test('every README token is caught by the template rule', () => {
    for (const t of TOKENS) expect(PLACEHOLDER.test(t), t).toBe(true);
  });
  test('a price is empty while not given, formatted once it is', () => {
    expect(formatPrice(null)).toBe('');
    expect(formatPrice('[GIÁ]')).toBe('');
    expect(formatPrice(35000)).toBe('35.000đ');
    expect(formatPrice('Miễn phí')).toBe('Miễn phí');
  });
  test('a line keeps only its given parts', () => {
    expect(givenParts('Giờ ngả lưng 14:00–17:00 · ly thứ hai [ƯU ĐÃI]')).toBe('Giờ ngả lưng 14:00–17:00');
    expect(givenParts('[PHÍ GIAO] · nhận trong ngày.')).toBe('nhận trong ngày.');
    expect(givenParts('[PHÍ GIAO]')).toBe('');
  });
});

test.describe('The published build has no place-holder', () => {
  test('no square-bracket token in any built page, the sitemap or robots.txt', async () => {
    const dist = path.join(root, 'dist');
    const files = await builtFiles(dist);
    expect(files.length).toBeGreaterThanOrEqual(PAGES.length + 1);
    for (const f of files) {
      const text = await readFile(path.join(dist, f), 'utf8');
      expect(text.match(ANY_TOKEN), f).toBeNull();
      for (const t of TOKENS) expect(text.includes(t), `${f} ${t}`).toBe(false);
    }
  });

  for (const p of [...PAGES, { file: 'khong-co-trang-nay.html', name: '404' }]) {
    test(`${p.name}: the rendered text has no place-holder`, async ({ page }) => {
      await page.goto(p.file);
      const text = await page.locator('body').innerText();
      expect(text.match(ANY_TOKEN)).toBeNull();
    });
  }

  test('the workshop sign-up summary names the session without a date place-holder', async ({ page }) => {
    await page.goto('su-kien.html');
    await page.locator('#workshop-session').selectOption('pha-phin');
    await page.locator('#workshop-name').fill('Trần Văn Bình');
    await page.locator('#workshop-phone').fill('0931 222 333');
    await page.locator('#workshop-guests').fill('2');
    await page.getByRole('button', { name: 'Gửi đăng ký' }).click();
    const summary = await page.locator('[data-confirm-summary]').textContent();
    expect(summary).toContain('Buổi: Pha phin tại nhà cho người mới');
    expect(summary.match(ANY_TOKEN)).toBeNull();
  });

  test('a build whose data is all place-holders still prints none of them', async () => {
    const b = await buildWith((d) => {
      d.menu.houses[0].items[0].price = '[GIÁ]';
      d.bestSellers[0].price = '[GIÁ]';
      d.bestSellers[0].desc = '[MÔ TẢ]';
      d.zalo.qrImage = null;
      d.contact.parking = '[THÔNG TIN CHỖ ĐỖ XE]';
      d.blog.posts[0].title = 'Lịch tháng [THÁNG]';
      return d;
    });
    try {
      expect(b.status, b.stderr).toBe(0);
      for (const f of await builtFiles(b.dir)) expect((await readFile(path.join(b.dir, f), 'utf8')).match(ANY_TOKEN), f).toBeNull();
    } finally {
      await removeBuild(b);
    }
  });
});

// decision table: each fact hidden while it is a place-holder (the committed data) and shown once the owner gives it
test.describe('integration: what the owner fills in shows up', () => {
  let b;
  test.beforeAll(async () => {
    b = await buildWith((d) => {
      d.contact.phone = '0912 345 678';
      d.contact.parking = 'Đỗ xe máy trước cửa quán';
      d.forms.bookingConfirmMinutes = '15';
      d.menu.houses[0].items[1] = { ...d.menu.houses[0].items[1], price: 39000, priceSource: 'pos' }; // a later POS match replaces the sample
      d.menu.houses[2].note = 'Giờ ngả lưng 14:00–17:00 · ly thứ hai giảm 20%';
      d.story.team[0] = { ...d.story.team[0], name: 'Lan', quote: 'Ngồi xuống đã.' };
      d.careers.jobs[0].pay = '6–8 triệu';
      d.careers.callbackDays = '3';
      d.events.items[0] = { ...d.events.items[0], when: 'Thứ Bảy, 16/01 · 09:00–11:30', dateLabel: '16/01', price: 250000, seats: 'Còn 6 chỗ' };
      d.booking.faq[0].a = 'Có, ngay trước cửa.';
      return d;
    });
    expect(b.status, b.stderr).toBe(0);
  });
  test.afterAll(async () => removeBuild(b));

  test('home: the parking line; the footer: the phone as a link', async ({ page }) => {
    await serveBuild(page, b.dir);
    await page.goto('index.html');
    await expect(page.locator('section.visit .info-line')).toContainText(['Đỗ xe máy trước cửa quán']);
    await expect(page.locator('footer a[href="tel:0912345678"]')).toHaveText('0912 345 678');
  });

  test('booking: the minutes in the opening line, the phone line and the answered FAQ', async ({ page }) => {
    await serveBuild(page, b.dir);
    await page.goto('dat-ban.html');
    await expect(page.locator('.booking__lead')).toContainText('xác nhận trong 15 phút');
    await expect(page.locator('.walkin a[href="tel:0912345678"]')).toHaveCount(1);
    await expect(page.locator('.faq summary')).toContainText(['Có chỗ đỗ xe không?']);
  });

  test('menu: the price and the house note', async ({ page }) => {
    await serveBuild(page, b.dir);
    await page.goto('thuc-don.html');
    await expect(page.locator('[data-item]').filter({ hasText: 'Cà phê phin sữa' }).locator('.price')).toHaveText('39.000đ');
    await expect(page.locator('.house .pill')).toHaveText('Giờ ngả lưng 14:00–17:00 · ly thứ hai giảm 20%');
  });

  test('story, careers and events: the team member, the pay, the callback days, the date, price and seats', async ({ page }) => {
    await serveBuild(page, b.dir);
    await page.goto('cau-chuyen.html');
    await expect(page.locator('.team-card')).toHaveCount(1);
    await expect(page.locator('.team-card h3')).toHaveText('Lan');
    await page.goto('tuyen-dung.html');
    await expect(page.locator('.job__pay')).toHaveText(['Thu nhập: 6–8 triệu']);
    await expect(page.locator('.apply .lead')).toContainText('trong 3 ngày làm việc');
    await page.goto('su-kien.html');
    const ev = page.locator('.event').first();
    await expect(ev.locator('.event__date')).toHaveText('16/01');
    await expect(ev.locator('.event__when')).toHaveText('Thứ Bảy, 16/01 · 09:00–11:30');
    await expect(ev.locator('.event__price')).toHaveText('250.000đ/người');
    await expect(ev.locator('.event__seats')).toHaveText('Còn 6 chỗ');
  });
});

test.describe('Committed data: hidden until the owner gives it', () => {
  test('the shop\'s public phone and Zalo; no parking line, no team cards, no pay lines, no house note with the offer', async ({ page }) => {
    await page.goto('index.html');
    // the number on the shop's Google Maps listing: one tap-to-call link in the footer, and the Zalo line names it
    await expect(page.locator('a[href^="tel:"]')).toHaveCount(1);
    await expect(page.locator('.site-footer a[href="tel:0393062124"]')).toHaveText('0393 062 124');
    await expect(page.locator('.site-footer')).toContainText('Zalo: 0393 062 124');
    await expect(page.locator('section.visit .info-line')).toHaveText(['Mở cửa 07:00–23:00 mỗi ngày', 'Wi-Fi miễn phí, ổ cắm điện']);
    await page.goto('thuc-don.html');
    await expect(page.locator('.house .pill')).toHaveCount(0);
    await page.goto('cau-chuyen.html');
    await expect(page.locator('.team-card')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Xem vị trí đang tuyển/ })).toHaveCount(1);
    await page.goto('tuyen-dung.html');
    await expect(page.locator('.job__pay')).toHaveCount(0);
    await page.goto('dat-ban.html');
    await expect(page.locator('.faq details')).toHaveCount(2);
    expect(await page.locator('.faq summary').allTextContents()).not.toContain('Có chỗ đỗ xe không?');
  });
});
