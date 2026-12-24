import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { test, expect, EVERY } from './fixtures.js';
import { buildWith, removeBuild, serveBuild, root } from './endpoint-helpers.js';
import { filled, givenParts, formatPrice, PLACEHOLDER } from '../../src/templates/lib.mjs';

/*
 * No design place-holder on a published page. A fact the owner has not given is null in the data; should a token of the
 * drawings such as [TÊN HỘ KINH DOANH], [GIÁ] or [NGÀY X] ever be typed there, the templates leave that field, line or
 * card out too, so the visitor never sees a square-bracket token. ISTQB techniques: equivalence partitions of a value (not set, a place-holder, a
 * place-holder inside a sentence, a real value), a decision table per field (place-holder -> hidden, real -> shown),
 * error guessing (every token the README lists, in every built file, in the rendered text and in the form summaries).
 */

// every token the brand book and the earlier data used
const TOKENS = [
  '[GIÁ]', '[SỐ ĐIỆN THOẠI]', '[NGÀY]', '[THỨ]', '[SỐ]', '[MÃ QR ZALO]', '[ZALO CỦA QUÁN]', '[TÊN]', '[CÂU YÊU THÍCH]',
  '[MỨC LƯƠNG]', '[PHÍ GIAO]', '[THÁNG]', '[THÔNG TIN ĐỖ XE]', '[THÔNG TIN CHỖ ĐỖ XE]', '[QUY ĐỊNH THÚ CƯNG]',
  '[ƯU ĐÃI]', '[TÊN CỦA BẠN]', '[NGÀY X]', '[ẢNH NHÂN VIÊN]', '[TÊN HỘ KINH DOANH]', '[MÃ SỐ THUẾ]',
];
/** Any capitalised word or words in square brackets, as the design writes its place-holders. */
const ANY_TOKEN = /\[[\p{Lu}\d][\p{Lu}\d\s.…]*\]/gu;

async function builtFiles(dir) {
  const out = [];
  for (const f of await readdir(dir)) if (/\.(html|xml|txt)$/.test(f)) out.push(f);
  for (const f of await readdir(path.join(dir, 'en'))) out.push(`en/${f}`);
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
  test('every token is caught by the template rule', () => {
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
    expect(files.length).toBeGreaterThanOrEqual(EVERY.length + 3);
    for (const f of files) {
      const text = await readFile(path.join(dist, f), 'utf8');
      expect(text.match(ANY_TOKEN), f).toBeNull();
      for (const t of TOKENS) expect(text.includes(t), `${f} ${t}`).toBe(false);
    }
  });

  test('the data holds no token either: what is not known is null', async () => {
    for (const f of ['site.json', 'thuc-don.json']) {
      const text = await readFile(path.join(root, 'data', f), 'utf8');
      expect(text.match(ANY_TOKEN), f).toBeNull();
    }
  });

  for (const p of [...EVERY, { file: 'khong-co-trang-nay.html', name: '404' }]) {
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
      for (const k of ['address', 'addressLine2', 'landmark', 'landmarkSign', 'lookFor', 'wifi', 'parking', 'phone']) d.contact[k] = '[CHƯA BIẾT]';
      for (const k of ['landmark', 'landmarkSign', 'lookFor', 'wifi', 'parking']) d.contact.en[k] = '[CHƯA BIẾT]';
      d.forms.bookingConfirmMinutes = '[SỐ]';
      for (const i of d.shop.items) Object.assign(i, { price: '[GIÁ]', desc: '[MÔ TẢ]', tag: '[NHÃN]' });
      d.shop.feature.bullets.push('In tối đa [SỐ] ký tự');
      d.shop.feature.coverText = '[TÊN CỦA BẠN]';
      d.shop.services.push({ icon: 'giao-hang', title: 'Giao trong Ecopark', text: '[PHÍ GIAO] · nhận trong ngày.' });
      for (const e of d.events.items) Object.assign(e, { when: '[THỨ], [NGÀY] · 15:00', dateLabel: '[NGÀY]', price: '[GIÁ]', seats: 'Còn [SỐ] chỗ', badge: '[NHÃN]' });
      d.events.filters[0].label = 'Tháng [THÁNG]';
      d.careers.perks[0].text = 'Trong ca và [SỐ] ly mỗi tuần ngoài ca.';
      for (const j of d.careers.jobs) j.pay = '[MỨC LƯƠNG]';
      d.careers.callbackDays = '[SỐ]';
      d.booking.faq[0].a = 'Bạn nhắn Zalo nhé. [THÔNG TIN ĐỖ XE]';
      d.booking.pinLine = '[CÂU]';
      d.blog.posts[0].title = 'Lịch tháng [THÁNG]';
      Object.assign(d.blog.posts[1], { date: '[NGÀY]', minutes: '[SỐ]' });
      return d;
    });
    try {
      expect(b.status, b.stderr).toBe(0);
      for (const f of await builtFiles(b.dir)) expect((await readFile(path.join(b.dir, f), 'utf8')).match(ANY_TOKEN), f).toBeNull();
      // a service whose text waits for a fee is left out whole: no promise without its condition
      expect(await readFile(path.join(b.dir, 'qua-luu-niem.html'), 'utf8')).not.toContain('Giao trong Ecopark');
    } finally {
      await removeBuild(b);
    }
  });
});

// decision table: each fact hidden while it is null (the committed data) and shown once the owner gives it
test.describe('integration: what the owner fills in shows up', () => {
  let b;
  test.beforeAll(async () => {
    b = await buildWith((d) => {
      d.contact.phone = '0912 345 678';
      d.forms.bookingConfirmMinutes = '15';
      d.shop.items[0].price = 250000;
      d.blog.posts[0] = { ...d.blog.posts[0], date: '16/01/2027', minutes: '3', url: 'cau-chuyen.html' };
      d.careers.jobs[0].pay = '6–8 triệu';
      d.careers.callbackDays = '3';
      d.events.items[0] = { ...d.events.items[0], when: 'Thứ Bảy, 16/01 · 09:00–11:30', price: 250000, seats: 'Còn 6 chỗ' };
      d.booking.faq[0].a = 'Có, ngay trước cửa.';
      return d;
    });
    expect(b.status, b.stderr).toBe(0);
  });
  test.afterAll(async () => removeBuild(b));

  test('the footer: the phone as a link', async ({ page }) => {
    await serveBuild(page, b.dir);
    await page.goto('index.html');
    await expect(page.locator('footer a[href="tel:0912345678"]')).toHaveText('0912 345 678');
  });

  test('booking: the minutes in the opening line, the phone line and the answered FAQ', async ({ page }) => {
    await serveBuild(page, b.dir);
    await page.goto('dat-ban.html');
    await expect(page.locator('.booking__lead')).toContainText('xác nhận trong 15 phút');
    await expect(page.locator('.walkin a[href="tel:0912345678"]')).toHaveCount(1);
    await expect(page.locator('.faq summary')).toContainText(['Có chỗ đỗ xe không?']);
  });

  test('gifts: the price; notes: the link, the date and the reading time', async ({ page }) => {
    await serveBuild(page, b.dir);
    await page.goto('qua-luu-niem.html');
    await expect(page.locator('.product').first().locator('.gia')).toHaveText('250.000đ');
    await page.goto('goc-doc.html');
    await expect(page.locator('.post').first().locator('a')).toHaveAttribute('href', 'cau-chuyen.html');
    await expect(page.locator('.post__meta')).toHaveText(['16/01/2027 · 3 phút đọc']);
  });

  test('careers and events: the pay, the callback days, the date, price and seats', async ({ page }) => {
    await serveBuild(page, b.dir);
    await page.goto('tuyen-dung.html');
    await expect(page.locator('.job__pay')).toHaveText(['Thu nhập: 6–8 triệu']);
    await expect(page.locator('.apply .than').first()).toContainText('trong 3 ngày làm việc');
    await page.goto('su-kien.html');
    const ev = page.locator('.event').first();
    await expect(ev.locator('.event__when')).toHaveText('Thứ Bảy, 16/01 · 09:00–11:30');
    await expect(ev.locator('.event__price')).toHaveText('250.000đ/người');
    await expect(ev.locator('.event__seats')).toHaveText('Còn 6 chỗ');
  });
});

test.describe('Committed data: hidden until the owner gives it', () => {
  test('the shop\'s public phone; no parking line, no pay lines, no prices for gifts, no delivery promise', async ({ page }) => {
    await page.goto('index.html');
    // the number on the shop's Google Maps listing: one tap-to-call link in the footer
    await expect(page.locator('a[href^="tel:"]')).toHaveCount(1);
    await expect(page.locator('.chan-web a[href="tel:0393062124"]')).toHaveText('0393 062 124');
    await expect(page.locator('.ghe .co-gi li')).toHaveCount(3);
    await page.goto('qua-luu-niem.html');
    await expect(page.locator('main .gia')).toHaveCount(0);
    expect(await page.locator('main').innerText()).not.toMatch(/nhận trong ngày|phí giao|miễn phí giao|giao trong/i);
    await page.goto('tuyen-dung.html');
    await expect(page.locator('.job__pay')).toHaveCount(0);
    await page.goto('dat-ban.html');
    await expect(page.locator('.faq details')).toHaveCount(2);
    expect(await page.locator('.faq summary').allTextContents()).not.toContain('Có chỗ đỗ xe không?');
  });
});
