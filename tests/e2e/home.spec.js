import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { test, expect, ready, atPage } from './fixtures.js';
import { buildWith, removeBuild, serveBuild } from './endpoint-helpers.js';

/*
 * Home page, brand v2: "Bạn gọi, Xô đây." ISTQB techniques: checklist-based testing against the design (each
 * section, its texts and links), a decision table for the best sellers' optional description and price, boundary
 * values (an empty list, the phone viewport heights for the order button), equivalence partitions of the layout
 * (desktop two columns, phone one column), and error guessing (a price printed where none is confirmed, a drawing
 * that did not load, art overflowing a 360 px screen).
 */

// Today the shop takes delivery orders by Zalo chat; ordering at the table through Zalo or the website is not open.
// Until data/site.json zalo.chatUrl holds the shop's chat link, the order buttons lead to the home page's delivery band.
const CHAT = 'https://zalo.me/0393062124'; // the shop's Zalo chat (its public number on Google Maps)
// the shop's own place on Google Maps (contact.mapsLink), not a search by address
const MAPS_LINK = 'https://maps.app.goo.gl/aqVENQcqgBxXPbZB8';
const loaded = (img) => img.evaluate((i) => i.complete && i.naturalWidth > 0);
const fontOf = (loc) => loc.evaluate((el) => getComputedStyle(el).fontFamily);

test.describe('Hero: the call and the answer', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('index.html');
    await ready(page);
  });

  test('the h1 reads "Bạn gọi, Xô đây.": the call in the handwriting font, the answer in the display font', async ({ page }) => {
    const h1 = page.locator('h1');
    await expect(h1).toHaveCount(1);
    expect((await h1.textContent()).replace(/\s+/g, ' ').trim()).toBe('Bạn gọi, Xô đây.');
    await expect(h1.locator('.answer__call')).toHaveText('Bạn gọi,');
    await expect(h1.locator('.answer__say')).toHaveText('Xô đây.');
    expect(await fontOf(h1.locator('.answer__call'))).toContain('Patrick Hand');
    expect(await fontOf(h1.locator('.answer__say'))).toContain('Baloo 2');
    // the full stop is Đất Nung đậm; the words are Nâu
    expect(await h1.locator('.accent').evaluate((el) => getComputedStyle(el).color)).toBe('rgb(180, 76, 55)');
    expect(await h1.locator('.answer__say').evaluate((el) => getComputedStyle(el).color)).toBe('rgb(43, 29, 22)');
    await expect(page.locator('.hero .eyebrow')).toHaveText('Quán cà phê pha chậm · 93 Marina, Ecopark');
  });

  test('supporting line, the two buttons and the opening hours line', async ({ page }) => {
    const hero = page.locator('.hero');
    await expect(hero.locator('.hero__lead')).toHaveText('Tìm là thấy em, gọi là có món. Ghé vào, ngồi xuống, có em lo từ ly đầu tiên tới lúc về.');
    const buttons = hero.locator('.hero__actions a');
    await expect(buttons).toHaveText(['Đặt giao qua Zalo', 'Chỉ đường tới Xô']);
    // the delivery button opens the shop's Zalo chat in a new tab
    await expect(buttons.nth(0)).toHaveAttribute('href', CHAT);
    await expect(buttons.nth(0)).toHaveAttribute('target', '_blank');
    await expect(buttons.nth(0)).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(buttons.nth(1)).toHaveAttribute('href', MAPS_LINK);
    await expect(buttons.nth(1)).toHaveAttribute('target', '_blank');
    await expect(buttons.nth(1)).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(hero.locator('.hero__open')).toHaveText('Mở cửa 07:00–23:00 mỗi ngày · Wi-Fi miễn phí');
  });

  test('the shopfront drawing loads at once (not lazy), with a text alternative that says what it shows', async ({ page, problems }) => {
    const art = page.locator('.hero__art img');
    await expect(art).toHaveAttribute('src', 'assets/art/xo-day-mat-tien.webp');
    await expect(art).toHaveAttribute('srcset', 'assets/art/xo-day-mat-tien.webp 1x, assets/art/xo-day-mat-tien-2x.webp 2x');
    expect(await art.getAttribute('loading')).toBeNull();
    await expect.poll(() => loaded(art)).toBe(true);
    expect(await art.getAttribute('alt')).toContain('“Xô đây! Tìm là thấy em.”');
    await expect(page.locator('.scene')).toHaveCount(0); // the sofa scene is gone from the home page
    expect(problems).toEqual([]);
  });
});

test.describe('Sections in the order of the design', () => {
  test('the headings, top to bottom', async ({ page }) => {
    await page.goto('index.html');
    const h2 = (await page.locator('main h2').allTextContents()).map((t) => t.replace(/\s+/g, ' ').trim());
    expect(h2).toEqual(['Chậm, mềm và thân', 'Món của bạn đây', 'Ba em nhà Xô', 'Món của bạn đây.Nhắn Zalo, em mang tới.', 'Xô đây!93 Marina, Ecopark']);
    expect(await page.locator('main .eyebrow').allTextContents()).toEqual(['Quán cà phê pha chậm · 93 Marina, Ecopark', 'Ba điều ở Xô', 'Món khách gọi nhiều nhất', 'Gặp các em', 'Ở nhà hay ở chỗ làm?', 'Tìm là thấy em']);
    await expect(page.locator('#seats-title')).toHaveCount(0);
  });

  test('"Ba điều ở Xô" keeps its three texts from the data', async ({ page }) => {
    await page.goto('index.html');
    const d = JSON.parse(await readFile(path.resolve('data', 'site.json'), 'utf8'));
    await expect(page.locator('.value h3')).toHaveText(['Chậm', 'Mềm', 'Thân']);
    await expect(page.locator('.value p')).toHaveText(d.values.map((v) => v.text));
  });

  test('"Ba em nhà Xô": Boss, Em Ngơ, Em Ngả, each with the house it runs and its line', async ({ page }) => {
    await page.goto('index.html');
    const cards = page.locator('.char');
    await expect(cards.locator('h3')).toHaveText(['Boss', 'Em Ngơ', 'Em Ngả']);
    await expect(cards.locator('.char__house')).toHaveText(['Cà phê phin · Boss pha', 'Trà & cây · nhà Em Ngơ', 'Bánh & giờ chiều · nhà Em Ngả']);
    await expect(cards.locator('.quote')).toHaveText(['“Ngồi đi, vội gì.”', '“Ơ… mình vừa định làm gì nhỉ?”', '“Năm phút nữa thôi…”']);
    for (const img of await cards.locator('img').all()) {
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => loaded(img)).toBe(true);
    }
  });

  test('the delivery band: orders by Zalo chat, ordering at the shop at the counter, no table QR ordering promised', async ({ page }) => {
    await page.goto('index.html');
    const band = page.locator('#dat-giao');
    await expect(band).toHaveClass(/qr-band/);
    await expect(band.locator('h2')).toContainText('Món của bạn đây.');
    await expect(band.locator('h2')).toContainText('Nhắn Zalo, em mang tới.');
    await expect(band.locator('p.lead')).toHaveText('Nhắn Zalo cho Xô món bạn muốn và chỗ giao, các em trả lời rồi mang tới. Ở quán thì bạn gọi món ở quầy như mọi khi.');
    // the shop's chat link is set: one button opens the chat in a new tab; the QR is not set, so no place-holder box
    // (Em Ngơ stands where the QR goes)
    await expect(band.locator('.qr-band__chat')).toHaveCount(0);
    const chat = band.getByRole('link');
    await expect(chat).toHaveCount(1);
    await expect(chat).toHaveText('Nhắn Xô đặt giao');
    await expect(chat).toHaveAttribute('href', CHAT);
    await expect(chat).toHaveAttribute('target', '_blank');
    await expect(chat).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(band.locator('.qr-box')).toHaveCount(0);
    await expect(band.locator('img.qr-band__mascot')).toHaveAttribute('src', 'assets/art/em-ngo.svg');
    expect(await band.innerText()).not.toMatch(/\[/);
    // error guessing: nothing promises ordering at the table through Zalo or the website
    await expect(band).not.toContainText('Quét QR');
    await expect(band).not.toContainText('Bàn của bạn đây');
    await expect(band.locator('svg.pin')).toHaveCount(0);
    // contrast rule: small Kem text sits on Đất Nung đậm #B44C37, never on #C8553D
    expect(await band.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(180, 76, 55)');
  });
});

test.describe('"Món của bạn đây": the best sellers', () => {
  test('four dishes in the order of the data, each with its drawing, and no price or description that is not in the data', async ({ page }) => {
    await page.goto('index.html');
    const d = JSON.parse(await readFile(path.resolve('data', 'site.json'), 'utf8'));
    expect(d.bestSellers.map((b) => b.name)).toEqual(['Nhài Ngọc Lan', 'Phin nâu đá', 'Trà bưởi hồng', 'Trà vải']);
    const list = page.getByRole('list').filter({ has: page.locator('.dish') });
    const items = list.getByRole('listitem');
    await expect(items).toHaveCount(4);
    await expect(items.locator('h3')).toHaveText(d.bestSellers.map((b) => b.name));
    for (const [i, b] of d.bestSellers.entries()) {
      const img = items.nth(i).locator('img');
      await expect(img).toHaveAttribute('src', `assets/art/mon-${b.art}.webp`);
      await expect(img).toHaveAttribute('srcset', `assets/art/mon-${b.art}.webp 1x, assets/art/mon-${b.art}-2x.webp 2x`);
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => loaded(img), { message: b.name }).toBe(true);
    }
    // the prices come from the shop's POS (iPOS catalogue, M and L where it sells both); no ingredients are confirmed,
    // so no description is shown, and never a placeholder
    for (const b of d.bestSellers) expect(Object.keys(b).sort(), b.name).toEqual(['art', 'name', 'price']);
    await expect(items.locator('.price')).toHaveText(['M 50.000đ · L 60.000đ', '35.000đ', 'L 65.000đ', 'M 50.000đ · L 60.000đ']);
    await expect(items.locator('.dish__desc')).toHaveCount(0);
    expect(await list.innerText()).not.toMatch(/\[/);
  });

  test('"Xem cả thực đơn" leads to the menu page', async ({ page }) => {
    await page.goto('index.html');
    await page.getByRole('link', { name: 'Xem cả thực đơn →' }).click();
    await expect(page).toHaveURL(atPage('thuc-don.html'));
  });

  test('the menu data: nine dishes, the POS price where the POS has the dish by name, the owner-sample price otherwise', async () => {
    const d = JSON.parse(await readFile(path.resolve('data', 'site.json'), 'utf8'));
    const items = d.menu.houses.flatMap((h) => h.items);
    expect(items.map((i) => i.name)).toEqual(['Cà phê phin đen', 'Cà phê phin sữa', 'Bạc xỉu', 'Cà phê muối', 'Trà đào cam sả', 'Trà sen vàng', 'Matcha sữa', 'Bánh chuối nướng', 'Croissant bơ']);
    const pos = { 'Cà phê phin đen': 30000, 'Bạc xỉu': 40000 };
    // sample prices = the closest comparable POS dish, size M (README "Prices")
    const sample = { 'Cà phê phin sữa': 35000, 'Cà phê muối': 45000, 'Trà đào cam sả': 45000, 'Trà sen vàng': 50000, 'Matcha sữa': 50000, 'Bánh chuối nướng': 40000, 'Croissant bơ': 40000 };
    for (const i of items) {
      expect(i.price, i.name).toBe(pos[i.name] ?? sample[i.name]);
      expect(i.priceSource, i.name).toBe(i.name in pos ? 'pos' : 'owner-sample');
    }
    expect(d.menu.intro).toContain('Giá tham khảo, có thể thay đổi.');
  });

  // decision table: description set / not set x price a number / a text / null
  test('integration: a description and a price show once the data has them; null shows nothing', async ({ page }) => {
    const b = await buildWith((d) => {
      d.bestSellers = [
        { name: 'Món A', art: 'tra-vai', desc: 'Mô tả A', price: 35000 },
        { name: 'Món B', art: 'tra-vai', price: 'Miễn phí' },
        { name: 'Món <C>', art: 'tra-vai', desc: 'Mô tả C', price: null },
      ];
      return d;
    });
    try {
      expect(b.status, b.stderr).toBe(0);
      await serveBuild(page, b.dir);
      await page.goto('index.html');
      const items = page.locator('.dish');
      await expect(items.locator('h3')).toHaveText(['Món A', 'Món B', 'Món <C>']);
      await expect(items.nth(0).locator('.dish__desc')).toHaveText('Mô tả A');
      await expect(items.nth(0).locator('.price')).toHaveText('35.000đ');
      await expect(items.nth(1).locator('.dish__desc')).toHaveCount(0);
      await expect(items.nth(1).locator('.price')).toHaveText('Miễn phí');
      await expect(items.nth(2).locator('.dish__desc')).toHaveText('Mô tả C');
      await expect(items.nth(2).locator('.price')).toHaveCount(0);
    } finally {
      await removeBuild(b);
    }
  });

  test('integration: an empty list leaves the section out; the page still has its other sections', async ({ page }) => {
    const b = await buildWith((d) => {
      d.bestSellers = [];
      return d;
    });
    try {
      expect(b.status, b.stderr).toBe(0);
      await serveBuild(page, b.dir);
      await page.goto('index.html');
      await expect(page.locator('#menu-title')).toHaveCount(0);
      await expect(page.locator('main h2')).toHaveCount(4);
    } finally {
      await removeBuild(b);
    }
  });

  for (const [label, change, message] of [
    ['a dish without a name', (d) => (d.bestSellers[0].name = ' '), 'every dish needs a name'],
    ['a drawing name with a path in it', (d) => (d.bestSellers[0].art = '../boss'), 'art must be'],
    ['a drawing that was never made', (d) => (d.bestSellers[0].art = 'mon-khong-co'), 'is missing'],
    ['a price written with a dot', (d) => (d.bestSellers[0].price = 35.5), 'price must be'],
    ['a list that is not a list', (d) => (d.bestSellers = 'Trà vải'), 'bestSellers must be a list'],
    ['a menu price source that is neither the POS nor the owner-sample', (d) => (d.menu.houses[0].items[0].priceSource = 'guess'), 'priceSource must be "pos" or "owner-sample"'],
    ['a menu price without its source', (d) => delete d.menu.houses[0].items[0].priceSource, 'a price needs its priceSource'],
  ]) {
    test(`the build refuses ${label}`, async () => {
      const b = await buildWith((d) => {
        change(d);
        return d;
      });
      try {
        expect(b.status).not.toBe(0);
        expect(b.stderr).toContain(message);
      } finally {
        await removeBuild(b);
      }
    });
  }
});

test.describe('Find us: "Xô đây! 93 Marina, Ecopark"', () => {
  test('heading, the drawn map, hours, Wi-Fi (parking hidden while a place-holder) and the two links', async ({ page }) => {
    await page.goto('index.html');
    const s = page.locator('section.visit');
    await expect(s.locator('.eyebrow')).toHaveText('Tìm là thấy em');
    expect(await s.locator('h2').innerText()).toBe('Xô đây!\n93 Marina, Ecopark');
    await expect(s.locator('.visit__where')).toHaveText('Văn Giang, Hưng Yên · đối diện sân bóng Edison');
    await expect(s.locator('.info-line')).toHaveText(['Mở cửa 07:00–23:00 mỗi ngày', 'Wi-Fi miễn phí, ổ cắm điện']);

    const maps = s.getByRole('link', { name: 'Chỉ đường Google Maps' });
    await expect(maps).toHaveAttribute('href', MAPS_LINK);
    await expect(maps).toHaveAttribute('target', '_blank');
    await expect(maps).toHaveAttribute('rel', 'noopener noreferrer');

    const map = s.locator('.map img');
    await map.scrollIntoViewIfNeeded();
    await expect.poll(() => loaded(map)).toBe(true);
    await expect(map).toHaveAttribute('srcset', 'assets/art/xo-day-ban-do.webp 1x, assets/art/xo-day-ban-do-2x.webp 2x');
    await expect(page.locator('iframe')).toHaveCount(0); // a drawing and a link, never an embedded map

    await s.getByRole('link', { name: 'Đặt bàn' }).click();
    await expect(page).toHaveURL(atPage('dat-ban.html'));
  });

  test('integration: without contact.parking the line is left out', async ({ page }) => {
    const b = await buildWith((d) => {
      delete d.contact.parking;
      return d;
    });
    try {
      await serveBuild(page, b.dir);
      await page.goto('index.html');
      await expect(page.locator('section.visit .info-line')).toHaveText(['Mở cửa 07:00–23:00 mỗi ngày', 'Wi-Fi miễn phí, ổ cắm điện']);
    } finally {
      await removeBuild(b);
    }
  });
});

test.describe('Layout: desktop 1280 and phone 360, as the designs', () => {
  test('1280 px: hero in two columns, three and four cards in a row, the map beside the address', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('index.html');
    await ready(page);
    const box = async (sel, n = 0) => page.locator(sel).nth(n).boundingBox();
    const [h1, art] = [await box('h1'), await box('.hero__art')];
    expect(art.x).toBeGreaterThan(h1.x + h1.width);
    expect(Math.round(art.width)).toBe(520);
    expect(Math.round(art.height)).toBe(470);
    for (const sel of ['.value', '.dish', '.char']) expect((await box(sel, 1)).y, sel).toBe((await box(sel, 0)).y);
    expect((await box('.dish', 3)).y).toBe((await box('.dish', 0)).y);
    expect((await box('.map')).x).toBeGreaterThan((await box('section.visit h2')).x + 400);
    expect((await box('header .site-header__bar')).height).toBe(72);
  });

  for (const height of [640, 780]) {
    test(`360 x ${height}: one column, and the order button sits within thumb reach on the first screen`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height });
      await page.goto('index.html');
      await ready(page);
      const box = async (sel, n = 0) => page.locator(sel).nth(n).boundingBox();
      const order = await box('.hero__actions a');
      // on screen without scrolling, below the top third: where a thumb rests
      expect(order.y + order.height).toBeLessThanOrEqual(height);
      expect(order.y).toBeGreaterThanOrEqual(height / 3);
      expect(order.height).toBeGreaterThanOrEqual(44);
      // one column: the drawing follows the buttons, cards stack, the map follows the address
      expect((await box('.hero__art')).y).toBeGreaterThan(order.y + order.height);
      for (const sel of ['.value', '.char']) expect((await box(sel, 1)).y, sel).toBeGreaterThan((await box(sel, 0)).y + 40);
      expect((await box('.map')).y).toBeGreaterThan((await box('.visit__actions')).y);
      // the best sellers stay two by two, as in the 360 px design
      expect((await box('.dish', 1)).y).toBe((await box('.dish', 0)).y);
      expect((await box('.dish', 2)).y).toBeGreaterThan((await box('.dish', 0)).y + 100);
      // nothing wider than the screen: no sideways scroll, every picture inside the 20 px gutters
      const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      expect(m.sw).toBeLessThanOrEqual(m.cw);
      for (const el of await page.locator('main img, main svg.pin, .qr-box').all()) {
        const b = await el.boundingBox();
        expect(b.x, 'left edge').toBeGreaterThanOrEqual(19.5);
        expect(b.x + b.width, 'right edge').toBeLessThanOrEqual(340.5);
      }
      expect((await box('header .site-header__bar')).height).toBe(60);
    });
  }

  test('360 px: the map keeps the pin and the "Xô đây!" bubble in view (the part of the drawing that is shown)', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('index.html');
    const shown = await page.locator('.map img').evaluate((img) => {
      const box = img.getBoundingClientRect();
      const scale = Math.max(box.width / img.naturalWidth, box.height / img.naturalHeight);
      const [px] = getComputedStyle(img).objectPosition.split(' ').map((v) => parseFloat(v) / 100);
      const hidden = img.naturalWidth * scale - box.width;
      const from = (hidden * px) / scale;
      return { from, to: from + box.width / scale, of: img.naturalWidth };
    });
    // in the 700 px wide drawing the pin starts near x = 300 and the bubble ends near x = 655, so 660 leaves it a margin
    expect((shown.from / shown.of) * 700).toBeLessThanOrEqual(300);
    expect((shown.to / shown.of) * 700).toBeGreaterThanOrEqual(660);
  });
});

test.describe('Colour rules of the brand on the home page', () => {
  test('Kem text on Đất Nung #C8553D only when bold and 24 px or larger; text on light grounds uses the dark inks', async ({ page }) => {
    await page.goto('index.html');
    await ready(page);
    const found = await page.evaluate(() => {
      const bgOf = (el) => {
        for (let e = el; e; e = e.parentElement) {
          const c = getComputedStyle(e).backgroundColor;
          if (c !== 'rgba(0, 0, 0, 0)') return c;
        }
        return 'rgb(255, 255, 255)';
      };
      const bad = [];
      const inks = new Set();
      for (const el of document.querySelectorAll('main *')) {
        if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
        const cs = getComputedStyle(el);
        const bg = bgOf(el);
        if (bg === 'rgb(200, 85, 61)' && !(parseFloat(cs.fontSize) >= 24 && +cs.fontWeight >= 700)) bad.push(`${el.className}: small text on #C8553D`);
        if (['rgb(246, 238, 223)', 'rgb(255, 255, 255)', 'rgb(255, 253, 248)'].includes(bg)) inks.add(cs.color);
      }
      return { bad, inks: [...inks].sort() };
    });
    expect(found.bad).toEqual([]);
    // Nâu, Đất Nung đậm, and the muted brown for secondary lines; never Vàng Bơ, never the lighter Đất Nung
    const allowed = ['rgb(43, 29, 22)', 'rgb(180, 76, 55)', 'rgb(89, 116, 70)', 'rgb(135, 96, 26)', 'rgb(107, 90, 78)', 'rgb(255, 255, 255)'];
    for (const ink of found.inks) expect(allowed, ink).toContain(ink);
  });
});
