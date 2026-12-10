import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { test, expect, ready, atPage, tapTarget, focusRing, rowsOf, BASE_PATH, CHAT, ORDERING_SHIPPED } from './fixtures.js';
import { buildWith, removeBuild, serveBuild } from './endpoint-helpers.js';

/*
 * Home page, brand v2: "Bạn gọi, Xô đây." ISTQB techniques: checklist-based testing against the design (each
 * section, its texts and links), a decision table for the best sellers' optional description and price, boundary
 * values (an empty list, the phone viewport heights for the order button), equivalence partitions of the layout
 * (desktop two columns, phone one column), and error guessing (a price printed where none is confirmed, a drawing
 * that did not load, art overflowing a 360 px screen).
 */

// Delivery is ordered on the web ordering page (dat-mon/, shipped from prebuilt/dat-mon/) and regulars can still
// message the shop on Zalo; ordering at the table (by QR, Zalo or the website) is not open. A build without the ordering
// page keeps the Zalo chat buttons alone (order-buttons.spec.js); the tests of the order buttons here are for the build
// that ships it, the published one.
const NO_ORDERING = 'no ordering page in this build: order-buttons.spec.js tests the Zalo buttons of such a build';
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

  test('supporting line, the two buttons, the Zalo line and the opening hours line', async ({ page }) => {
    test.skip(!ORDERING_SHIPPED, NO_ORDERING);
    const hero = page.locator('.hero');
    await expect(hero.locator('.hero__lead')).toHaveText('Tìm là thấy em, gọi là có món. Ghé vào, ngồi xuống, có em lo từ ly đầu tiên tới lúc về.');
    const buttons = hero.locator('.hero__actions a');
    await expect(buttons).toHaveText(['Đặt giao', 'Chỉ đường tới Xô']);
    // the delivery button opens the web ordering page in this tab: part of the site, so no new tab and no rel
    await expect(buttons.nth(0)).toHaveAttribute('href', 'dat-mon/');
    expect(new URL(await buttons.nth(0).evaluate((a) => a.href)).pathname).toBe(`${BASE_PATH}dat-mon/`);
    expect(await buttons.nth(0).getAttribute('target')).toBeNull();
    expect(await buttons.nth(0).getAttribute('rel')).toBeNull();
    await expect(buttons.nth(1)).toHaveAttribute('href', MAPS_LINK);
    await expect(buttons.nth(1)).toHaveAttribute('target', '_blank');
    await expect(buttons.nth(1)).toHaveAttribute('rel', 'noopener noreferrer');
    // below the buttons a quiet line keeps the Zalo chat for regulars: one link, in a new tab
    const zalo = hero.locator('.hero__zalo');
    await expect(zalo).toHaveText('Hoặc nhắn Zalo cho Xô để đặt giao');
    const chat = zalo.getByRole('link');
    await expect(chat).toHaveCount(1);
    await expect(chat).toHaveText('nhắn Zalo cho Xô');
    await expect(chat).toHaveAttribute('href', CHAT);
    await expect(chat).toHaveAttribute('target', '_blank');
    await expect(chat).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(hero.locator(`a[href="${CHAT}"]`)).toHaveCount(1);
    await expect(hero.locator('.hero__open')).toHaveText('Mở cửa 07:00–23:00 mỗi ngày · Wi-Fi miễn phí');
  });

  // Checklist-based testing of the line's look against the design, and the boundary value of its tap target: the link
  // is an action of its own (the hero's only way to Zalo), so its target is at least 44 px tall, like the buttons. The
  // target is measured as a finger meets it (tapTarget), because it reaches beyond the link's own box.
  test('the Zalo line: an underlined link in Đất Nung đậm, a tap target at least 44 px tall, with a visible focus ring', async ({ page }) => {
    test.skip(!ORDERING_SHIPPED, NO_ORDERING);
    const chat = page.locator('.hero__zalo a');
    const look = await chat.evaluate((a) => {
      const cs = getComputedStyle(a);
      return { color: cs.color, line: cs.textDecorationLine, weight: cs.fontWeight };
    });
    expect(look).toEqual({ color: 'rgb(180, 76, 55)', line: 'underline', weight: '700' });
    expect((await tapTarget(chat)).height).toBeGreaterThanOrEqual(44);
    const ring = await focusRing(page, chat); // focus by keyboard, so :focus-visible applies
    expect({ style: ring.style, width: ring.width }).toEqual({ style: 'solid', width: '3px' });
    expect(await chat.evaluate((a) => getComputedStyle(a).outlineColor)).toBe('rgb(43, 29, 22)');
  });

  // Boundary values of the tap target over the equivalence partitions of the screen (a desktop, and phones 390, 360
  // and 320 px wide), and checklist-based testing of the line's place against the design: the target begins 4 px under
  // the buttons and the hours line begins where it ends. Error guessing: the target overlaps a button above it or the
  // hours line below it, so a tap meant for one lands on the other; the focus ring, drawn 6 px beyond the link's box,
  // cuts into the buttons or runs through the hours line (it did while the link's own box was the 44 px target).
  for (const [width, height] of [[1440, 900], [390, 844], [360, 640], [320, 568]]) {
    test(`the Zalo link at ${width} px: a 44 px target of its own, and a focus ring, both clear of the buttons above and the hours line below`, async ({ page }) => {
      test.skip(!ORDERING_SHIPPED, NO_ORDERING);
      await page.setViewportSize({ width, height });
      await ready(page);
      const chat = page.locator('.hero__zalo a');
      const target = await tapTarget(chat);
      expect(target.height).toBeGreaterThanOrEqual(44);
      const box = await chat.boundingBox();
      expect(box.height, 'the link stays on one line, and its box stays around the words').toBeLessThan(32);
      const buttons = await Promise.all((await page.locator('.hero__actions a').all()).map((a) => a.boundingBox()));
      const buttonsEnd = Math.max(...buttons.map((b) => b.y + b.height));
      const hoursStart = (await page.locator('.hero__open').boundingBox()).y;
      expect(target.top).toBeGreaterThanOrEqual(buttonsEnd);
      expect(hoursStart).toBeGreaterThanOrEqual(target.bottom - 0.5);
      // its place: 4 px under the buttons, and the hours line follows at once
      expect(target.top - buttonsEnd, 'from the buttons to the target').toBeCloseTo(4, 1);
      expect(hoursStart - target.bottom, 'from the target to the hours line').toBeCloseTo(0, 1);
      // a tap just inside its top edge and just inside its bottom edge lands on the link
      for (const y of [target.top + 2, target.bottom - 2]) {
        const hit = await page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.closest('a')?.getAttribute('href') ?? null, [box.x + box.width / 2, y]);
        expect(hit, `a tap at y=${Math.round(y)}`).toBe(CHAT);
      }
      // the focus ring stays in the room between the buttons and the hours line
      const ring = await focusRing(page, chat);
      expect(ring.bottom - ring.top, 'a ring is drawn around the link').toBeGreaterThan(box.height + 6);
      const [buttonsNow, hoursNow] = [await Promise.all((await page.locator('.hero__actions a').all()).map((a) => a.boundingBox())), await page.locator('.hero__open').boundingBox()];
      expect(ring.top).toBeGreaterThanOrEqual(Math.max(...buttonsNow.map((b) => b.y + b.height)));
      expect(ring.bottom).toBeLessThanOrEqual(hoursNow.y);
    });
  }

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
    const band = ORDERING_SHIPPED ? 'Món của bạn đây.Đặt trên web, em mang tới.' : 'Món của bạn đây.Nhắn Zalo, em mang tới.';
    expect(h2).toEqual(['Chậm, mềm và thân', 'Món của bạn đây', 'Ba em nhà Xô', band, 'Xô đây!93 Marina, Ecopark']);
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

  test('the delivery band: orders on the web, paid on arrival, Zalo for regulars, the counter at the shop, no table QR ordering', async ({ page }) => {
    test.skip(!ORDERING_SHIPPED, NO_ORDERING);
    await page.goto('index.html');
    const band = page.locator('#dat-giao');
    await expect(band).toHaveClass(/qr-band/);
    expect(await band.locator('h2').innerText()).toBe('Món của bạn đây.\nĐặt trên web, em mang tới.');
    await expect(band.locator('p.lead')).toHaveText(
      'Bạn chọn món và chỗ giao ngay trên web, nhận món rồi mới trả tiền. Các em giao trong Ecopark. Quen nhắn Zalo thì bạn cứ nhắn Xô nhé. Ở quán thì bạn gọi món ở quầy như mọi khi.',
    );
    // two links: "Đặt giao" opens the ordering page in this tab (Vàng Bơ, the main action), "Nhắn Zalo cho Xô" opens
    // the shop's chat in a new tab; the QR is not set, so no place-holder box (Em Ngơ stands where the QR goes)
    await expect(band.locator('.qr-band__chat')).toHaveCount(0);
    const links = band.getByRole('link');
    await expect(links).toHaveText(['Đặt giao', 'Nhắn Zalo cho Xô']);
    const order = links.nth(0);
    await expect(order).toHaveClass(/btn--butter/);
    await expect(order).toHaveAttribute('href', 'dat-mon/');
    expect(await order.getAttribute('target')).toBeNull();
    expect(await order.getAttribute('rel')).toBeNull();
    const chat = links.nth(1);
    await expect(chat).toHaveAttribute('href', CHAT);
    await expect(chat).toHaveAttribute('target', '_blank');
    await expect(chat).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(band.locator(`a[href="${CHAT}"]`)).toHaveCount(1);
    // both are real buttons: 44 px or more, side by side on a desktop
    for (const a of [order, chat]) expect((await a.boundingBox()).height).toBeGreaterThanOrEqual(44);
    expect((await chat.boundingBox()).y).toBe((await order.boundingBox()).y);
    // error guessing: no promise of ordering at any hour, of a delivery time or fee, or of paying online
    await expect(band).not.toContainText(/bất cứ lúc nào|24\/7|mọi lúc|phút|phí giao|chuyển khoản|thanh toán online/i);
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

  // Boundary values and a decision table: the screen's width x how wide a machine sets the text. On a phone the line
  // breaks after the comma, "Đặt trên web," / "em mang tới.", and never leaves "tới." alone on a row.
  // The line needs about 391 px on one row, which a screen 432 px wide has. The number of rows is asserted only at
  // widths well clear of that boundary: 320, 360, 390 and 420 px (two rows, at least 11 px short) and 480 px (one
  // row, 48 px to spare). At 430 px the line is 1.3 px short on this machine, and another machine's fonts may set it a
  // pixel narrower, so there only the rule itself is asserted; and at every width the rule must also hold with the
  // text set 0.3 and 1 px a letter tighter and looser (8 and 25 px on the line), which stands in for such a machine.
  // Error guessing: the line is wrapped plainly. With text-wrap: balance a text 0.3 px a letter tighter broke after
  // "trên" at every width from 320 to 420 px, which is what this test found.
  test('the band heading breaks after the comma on a phone and keeps "em mang tới." together, however wide the text is set', async ({ page }) => {
    test.skip(!ORDERING_SHIPPED, NO_ORDERING);
    const ROWS = { 320: 2, 360: 2, 390: 2, 420: 2, 480: 1 };
    const RULE = [['Đặt trên web,', 'em mang tới.'], ['Đặt trên web, em mang tới.']];
    for (const width of [320, 360, 390, 420, 430, 480]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('index.html');
      await ready(page);
      const h2 = page.locator('#dat-giao h2');
      await h2.scrollIntoViewIfNeeded();
      for (const spacing of [0, -0.3, 0.3, -1, 1]) {
        const where = `${width} px${spacing ? `, letters ${spacing} px apart` : ''}`;
        const wrap = await h2.evaluate((h, letterSpacing) => {
          const then = h.querySelector('.qr-band__then');
          then.style.letterSpacing = letterSpacing ? `${letterSpacing}px` : ''; // through the CSSOM, which the page's CSP allows
          return [getComputedStyle(then).textWrapStyle, getComputedStyle(then.querySelector('.qr-band__keep')).whiteSpace];
        }, spacing);
        expect(wrap, where).toEqual(['auto', 'nowrap']);
        const rows = await rowsOf(h2.locator('.qr-band__then'));
        expect(RULE, `${where}: ${rows.join(' / ')}`).toContainEqual(rows);
        if (spacing === 0 && ROWS[width]) expect(rows, where).toHaveLength(ROWS[width]);
        const wider = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(wider, `${where}: no sideways scroll`).toBeLessThanOrEqual(0);
      }
      // the words themselves are unchanged
      expect(await h2.innerText(), `${width} px`).toBe('Món của bạn đây.\nĐặt trên web, em mang tới.');
    }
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

  // Boundary values of the phone's width for the two pairs of buttons:
  //   320 px: the hero's pair stacks (no room for both); the band's pair is two full-width buttons
  //   360 px: the hero's pair shares one row (it was 3 px short); the band's pair is two full-width buttons
  //   390 px: both pairs share one row, and the band's pair fills it
  // Error guessing: a button cut by the screen's edge, a label broken over two lines, a sideways scroll.
  for (const [width, heroRow, bandRow] of [
    [320, false, false],
    [360, true, false],
    [390, true, true],
  ]) {
    test(`${width} px: the hero's two buttons ${heroRow ? 'share a row' : 'stack'}; the band's two ${bandRow ? 'share a row and fill it' : 'are full width, one under the other'}`, async ({ page }) => {
      test.skip(!ORDERING_SHIPPED, NO_ORDERING);
      await page.setViewportSize({ width, height: 780 });
      await page.goto('index.html');
      await ready(page);
      const content = width - 40; // between the 20 px gutters
      const boxes = async (sel) => Promise.all((await page.locator(sel).all()).map((a) => a.boundingBox()));
      const hero = await boxes('.hero__actions a');
      expect(hero).toHaveLength(2);
      if (heroRow) expect(hero[1].y).toBe(hero[0].y);
      else expect(hero[1].y).toBeGreaterThanOrEqual(hero[0].y + hero[0].height);
      const band = await boxes('.qr-band__actions a');
      expect(band).toHaveLength(2);
      if (bandRow) {
        expect(band[1].y).toBe(band[0].y);
        expect(Math.round(band[0].width + 12 + band[1].width)).toBe(content);
      } else {
        for (const b of band) expect(Math.round(b.width)).toBe(content);
        expect(band[1].y).toBeGreaterThanOrEqual(band[0].y + band[0].height);
      }
      for (const b of [...hero, ...band]) {
        expect(Math.round(b.height), 'one line of text in a full tap target').toBe(48);
        expect(b.x, 'left edge').toBeGreaterThanOrEqual(19.5);
        expect(b.x + b.width, 'right edge').toBeLessThanOrEqual(width - 19.5);
      }
      const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      expect(m.sw).toBeLessThanOrEqual(m.cw);
    });
  }

  test('360 px: the map keeps the pin and the "Xô đây!" bubble in view (the part of the drawing that is shown)', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('index.html');
    // the map is lazy-loaded below the fold: bring it into view and let it finish loading before measuring
    const map = page.locator('.map img');
    await map.scrollIntoViewIfNeeded();
    await expect.poll(() => map.evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);
    const shown = await map.evaluate((img) => {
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
