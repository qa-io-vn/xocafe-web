import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { test, expect, ready } from './fixtures.js';
import { buildWith, removeBuild, serveBuild } from './endpoint-helpers.js';

/*
 * Menu and booking pages, brand v2: each opens with the customer's call and the café's answer.
 * ISTQB techniques: checklist-based testing against the design, equivalence partitions (desktop / phone), a
 * regression check that the booking form's fields and the menu's three houses are exactly what they were, and
 * boundary values of the data behind the texts (the confirmation minutes set or still a place-holder, an empty note).
 */

const fontOf = (loc) => loc.evaluate((el) => getComputedStyle(el).fontFamily);

for (const [file, eyebrow, call, say] of [
  ['thuc-don.html', 'Thực đơn', '“Xô ơi, hôm nay uống gì?”', 'Món của bạn đây.'],
  ['dat-ban.html', 'Đặt bàn', '“Xô ơi, giữ giúp mình một bàn.”', 'Bàn của bạn đây.'],
]) {
  test.describe(`${file}: the call and the answer`, () => {
    for (const width of [1280, 360]) {
      test(`@${width}px: "${call}" in handwriting, "${say}" in the display font, one h1`, async ({ page, problems }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(file);
        await ready(page);
        const h1 = page.locator('h1');
        await expect(h1).toHaveCount(1);
        expect((await h1.textContent()).replace(/\s+/g, ' ').trim()).toBe(`${call} ${say}`);
        const [c, s] = [h1.locator('.answer__call'), h1.locator('.answer__say')];
        await expect(c).toHaveText(call);
        await expect(s).toHaveText(say);
        expect(await fontOf(c)).toContain('Patrick Hand');
        expect(await fontOf(s)).toContain('Baloo 2');
        expect(await h1.locator('.accent').evaluate((el) => getComputedStyle(el).color)).toBe('rgb(180, 76, 55)');
        // the call stands above the answer, and the answer is the larger line
        const [cb, sb] = [await c.boundingBox(), await s.boundingBox()];
        expect(cb.y + cb.height).toBeLessThanOrEqual(sb.y + 1);
        expect(await s.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBe(width === 1280 ? 84 : 50);
        await expect(page.locator('main .eyebrow').first()).toHaveText(eyebrow);
        const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
        expect(m.sw).toBeLessThanOrEqual(m.cw);
        expect(problems).toEqual([]);
      });
    }
  });
}

test.describe('Menu page keeps what it had', () => {
  test('three houses with their quotes, nine dishes each with its price (POS or the owner-sample), no place-holder, chips and search', async ({ page }) => {
    await page.goto('thuc-don.html');
    await expect(page.locator('.house__title')).toHaveText(['Cà phê phin · Boss pha', 'Trà & cây · nhà Em Ngơ', 'Bánh & giờ chiều · nhà Em Ngả']);
    await expect(page.locator('.house__quote')).toHaveText(['“Ngồi đi, vội gì.”', '“Ơ… mình vừa định làm gì nhỉ?”', '“Năm phút nữa thôi…”']);
    await expect(page.locator('[data-item]')).toHaveCount(9);
    // prices from the shop's POS (size M) for the dishes that match by name; the owner's sample price for the others
    await expect(page.locator('[data-item]').filter({ hasText: 'Cà phê phin đen' }).locator('.price')).toHaveText('30.000đ');
    await expect(page.locator('[data-item]').filter({ hasText: 'Bạc xỉu' }).locator('.price')).toHaveText('40.000đ');
    await expect(page.locator('[data-item]').filter({ hasText: 'Cà phê phin sữa' }).locator('.price')).toHaveText('35.000đ');
    await expect(page.locator('[data-item]').filter({ hasText: 'Matcha sữa' }).locator('.price')).toHaveText('50.000đ');
    await expect(page.locator('[data-item]').filter({ hasText: 'Croissant bơ' }).locator('.price')).toHaveText('40.000đ');
    await expect(page.locator('[data-item] .price')).toHaveCount(9);
    expect(await page.locator('main').innerHTML()).not.toContain('owner-sample'); // the source marker stays in the data
    await expect(page.locator('.house .pill')).toHaveCount(0); // the house note waits for its offer
    await expect(page.locator('.chip[data-filter]')).toHaveText(['Tất cả', 'Cà phê', 'Trà & cây', 'Bánh', 'Đồ lưu niệm']);
    await expect(page.getByLabel('Tìm món')).toBeVisible();
    await expect(page.locator('.menu-page .lead')).toHaveText('Các em đang cập nhật thực đơn mới. Giá tham khảo, có thể thay đổi.');
  });

  test('integration: with menu.intro emptied the note is left out', async ({ page }) => {
    const b = await buildWith((d) => {
      d.menu.intro = '';
      return d;
    });
    try {
      await serveBuild(page, b.dir);
      await page.goto('thuc-don.html');
      await expect(page.locator('.menu-page .lead')).toHaveCount(0);
      await expect(page.locator('h1 .answer__say')).toHaveText('Món của bạn đây.');
    } finally {
      await removeBuild(b);
    }
  });
});

test.describe('Booking page keeps its form', () => {
  test('the same fields, in the same order, with the same names, limits and submit button', async ({ page }) => {
    await page.goto('dat-ban.html');
    const fields = await page.locator('form[data-form="booking"]').evaluate((form) =>
      [...form.querySelectorAll('input, textarea, select')].map((el) => [el.name, el.type, el.required, el.getAttribute('maxlength'), el.getAttribute('min'), el.getAttribute('max')].join('|')),
    );
    const area = (v) => `area|radio|false|||`;
    expect(fields.map((f) => f.replace(/^date\|date\|true\|\|[\d-]+\|[\d-]+$/, 'date|date|true||<today>|<+60>'))).toEqual([
      'name|text|true|60||',
      'phone|tel|true|20||',
      'date|date|true||<today>|<+60>',
      'time|time|true||07:00|23:00',
      'guests|number|true||1|20',
      area(),
      area(),
      area(),
      area(),
      area(),
      'note|textarea|false|300||',
      'website|text|false|||',
    ]);
    await expect(page.locator('input[name="area"]')).toHaveCount(5);
    expect(await page.locator('input[name="area"]').evaluateAll((l) => l.map((i) => i.value))).toEqual(['Góc sofa', 'Bàn dài làm việc', 'Tầng 2 yên tĩnh', 'Sân ngoài trời', 'Để các em chọn']);
    await expect(page.getByRole('button', { name: 'Gửi yêu cầu giữ chỗ' })).toBeVisible();
    await expect(page.locator('.form-card h2')).toHaveText('Giữ chỗ');
    await expect(page.locator('.walkin')).toBeVisible();
    // the parking and pet answers wait for the owner's facts ([THÔNG TIN ĐỖ XE], [QUY ĐỊNH THÚ CƯNG])
    await expect(page.locator('.faq details')).toHaveCount(2);
  });

  test('the opening line uses the confirmation minutes from the data, and the pin is decoration', async ({ page }) => {
    await page.goto('dat-ban.html');
    const d = JSON.parse(await readFile(path.resolve('data', 'site.json'), 'utf8'));
    expect(d.forms.bookingConfirmMinutes).toBe('[SỐ]');
    // while the minutes are not given, the promise "trong [SỐ] phút" is left out of the line
    await expect(page.locator('.booking__lead')).toHaveText('Chọn ngày giờ, em giữ chỗ và nhắn Zalo xác nhận. Tới nơi cứ nói tên, em dẫn ra bàn.');
    await expect(page.locator('.booking__pin .hand')).toHaveText('Bàn giữ cho bạn có một cái ghim mang tên bạn.');
    await expect(page.locator('.booking__pin svg.pin')).toHaveAttribute('aria-hidden', 'true');
    // contrast rule: Kem on Đất Nung #C8553D only for bold lettering of 24 px and more (the number on the pin)
    const label = await page.locator('.booking__pin .pin__label').evaluate((el) => {
      const cs = getComputedStyle(el);
      return { px: el.getBoundingClientRect().height, weight: +cs.fontWeight, fill: cs.fill, body: getComputedStyle(el.previousElementSibling).fill };
    });
    expect(label.body).toBe('rgb(200, 85, 61)');
    expect(label.fill).toBe('rgb(246, 238, 223)');
    expect(label.weight).toBeGreaterThanOrEqual(700);
    expect(label.px).toBeGreaterThanOrEqual(24);
  });

  test('integration: once forms.bookingConfirmMinutes is a number the line says it', async ({ page }) => {
    const b = await buildWith((d) => {
      d.forms.bookingConfirmMinutes = '15';
      return d;
    });
    try {
      await serveBuild(page, b.dir);
      await page.goto('dat-ban.html');
      await expect(page.locator('.booking__lead')).toContainText('xác nhận trong 15 phút.');
    } finally {
      await removeBuild(b);
    }
  });

  test('1280 px: the form stands beside the opening; 360 px: opening, then the form, then contact and questions', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('dat-ban.html');
    await ready(page);
    const y = async (sel) => (await page.locator(sel).first().boundingBox());
    let [intro, form, side] = [await y('.booking__intro'), await y('.form-card'), await y('.side-stack')];
    expect(form.x).toBeGreaterThan(intro.x + intro.width);
    expect(Math.round(form.width)).toBe(440);
    expect(Math.abs(form.y - intro.y)).toBeLessThan(12);
    expect(side.y).toBeGreaterThan(intro.y + intro.height);
    expect(side.x).toBe(intro.x);

    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('dat-ban.html');
    await ready(page);
    [intro, form, side] = [await y('.booking__intro'), await y('.form-card'), await y('.side-stack')];
    expect(form.y).toBeGreaterThan(intro.y + intro.height);
    expect(side.y).toBeGreaterThan(form.y + form.height);
    for (const b of [intro, form, side]) expect(Math.round(b.width)).toBe(320);
  });
});
