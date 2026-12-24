import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { test, expect, ready, atPage } from './fixtures.js';
import { buildWith, removeBuild, serveBuild, root } from './endpoint-helpers.js';
import { allDishes, gia, menuProblems, sharedPrices } from '../../src/templates/mon.mjs';

/*
 * The menu: data/thuc-don.json (the shop's 36 dishes) is the only source of the menu page, the counter on the home page
 * and the search data. ISTQB techniques: checklist against the data (every dish, price, star), equivalence partitions of
 * a price (one size, sizes at one price, sizes at two prices, a dish of one size), boundary values (the first and the last
 * group of the bar; prices 1 and 999), error guessing on the data the build must refuse, state transitions of the bar
 * (reading, tapping a group, scrolling on), regression (the nine dishes of the earlier page are gone).
 */

const menu = JSON.parse(await readFile(path.join(root, 'data', 'thuc-don.json'), 'utf8'));
const dishes = allDishes(menu);
const squash = (s) => s.replace(/\s+/g, ' ').trim();

test.describe('unit: the data', () => {
  test('36 dishes in seven groups, as on the shop’s board: 32 drinks and snacks, 4 toppings', () => {
    expect(menu.nhom.map((g) => [g.vi, g.mon.length])).toEqual([['Cafe', 5], ['Cold Brew', 4], ['Trà sữa', 6], ['Trà trái cây', 6], ['Món nhà Xô', 6], ['Đồ ăn kèm', 5], ['Topping', 4]]);
    expect(dishes).toHaveLength(36);
    expect(new Set(dishes.map((d) => d.ma)).size).toBe(36);
    expect(new Set(dishes.map((d) => d.vi)).size).toBe(36);
    expect(menu.khachHayGoi).toHaveLength(10);
    expect(menuProblems(menu)).toEqual([]);
  });

  test('a price is written 50.000đ: thousands with a dot, đ close to the number', () => {
    expect([1, 15, 50, 999].map(gia)).toEqual(['1.000đ', '15.000đ', '50.000đ', '999.000đ']);
    for (const d of dishes) for (const v of Object.values(d.gia)) expect(gia(v)).toMatch(/^\d{2}\.000đ$/);
  });

  test('sizes that cost the same share one price', () => {
    expect(sharedPrices({ H: 50, M: 50, L: 60 })).toEqual([['H, M', 50], ['L', 60]]);
    expect(sharedPrices({ H: 65, L: 65 })).toEqual([['H, L', 65]]);
    expect(sharedPrices({ M: 30 })).toEqual([['M', 30]]);
    expect(sharedPrices({ '': 15 })).toEqual([['', 15]]);
  });

  for (const [label, change, message] of [
    ['a price in dong instead of thousands', (m) => (m.nhom[0].mon[0].gia.M = 30000), 'not a whole number of thousand dong'],
    ['a price of 0', (m) => (m.nhom[0].mon[0].gia.M = 0), 'not a whole number of thousand dong'],
    ['a price that is a text', (m) => (m.nhom[0].mon[0].gia.M = '30'), 'not a whole number of thousand dong'],
    ['a dish without a price', (m) => (m.nhom[0].mon[0].gia = {}), 'no price'],
    ['a size the shop does not have', (m) => (m.nhom[0].mon[0].gia = { XL: 30 }), 'unknown size "XL"'],
    ['the same dish twice', (m) => m.nhom[1].mon.push(m.nhom[0].mon[0]), 'used twice'],
    ['an unknown star', (m) => (m.nhom[0].mon[0].dau = 'hot'), 'unknown mark "hot"'],
    ['a dish without an English name', (m) => delete m.nhom[0].mon[0].en, 'en is missing'],
    ['a favourite that is not on the menu', (m) => m.khachHayGoi.push('ca-phe-muoi'), 'khachHayGoi names "ca-phe-muoi"'],
    ['an address in a dish code', (m) => (m.nhom[0].mon[0].ma = '../x'), 'small letters, digits and hyphens'],
    ['a dish without a drawing', (m) => (m.nhom[0].mon[0].ma = 'mon-chua-ve'), 'is missing (run scripts/make-brand-art.mjs)'],
  ]) {
    test(`the build refuses ${label}`, async () => {
      const b = await buildWith((d) => d, (m) => {
        change(m);
        return m;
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

for (const [file, lang] of [['thuc-don.html', 'vi'], ['en/thuc-don.html', 'en']]) {
  test(`${file}: every dish with its name, second line, prices, star and drawing, nothing else`, async ({ page, problems }) => {
    await page.goto(file);
    await expect(page.locator('.mon-hang')).toHaveCount(36);
    const shown = await page.$$eval('.nhom-mon', (groups) =>
      groups.map((g) => ({
        ma: g.id,
        title: g.querySelector('h2').textContent,
        dishes: [...g.querySelectorAll('.mon-hang')].map((li) => ({
          ma: li.id,
          name: li.querySelector('h3').textContent,
          star: li.querySelector('h3 svg')?.getAttribute('aria-label') ?? li.querySelector('.moi')?.textContent ?? null,
          second: li.querySelector('.nho')?.textContent ?? null,
          prices: [...li.querySelectorAll('.co-gia')].map((p) => p.textContent.replace(/\s+/g, ' ').trim()),
          img: li.querySelector('img').getAttribute('src'),
        })),
      })),
    );
    for (const g of menu.nhom) {
      const s = shown.find((x) => x.ma === g.ma);
      expect(s.title).toBe(g[lang]);
      expect(s.dishes.map((d) => d.ma)).toEqual(g.mon.map((d) => d.ma));
      for (const d of g.mon) {
        const got = s.dishes.find((x) => x.ma === d.ma);
        const isNew = d.dau === 'moi';
        expect(squash(got.name.replace(/(Mới|New)$/, '')), d.ma).toBe(lang === 'vi' ? d.vi : d.en);
        expect(got.star, d.ma).toBe(d.dau ? (isNew ? { vi: 'Mới', en: 'New' }[lang] : menu.dau[d.dau][lang]) : null);
        expect(got.second, d.ma).toBe(lang === 'vi' ? (d.tp ?? null) : d.vi);
        expect(got.prices, d.ma).toEqual(sharedPrices(d.gia).map(([size, v]) => squash(`${size} ${gia(v)}`)));
        expect(got.img, d.ma).toContain(`assets/art/mon/${d.ma}-`);
      }
    }
    // the drawings really load once they are looked at
    await page.evaluate(() => document.querySelectorAll('.mon-hang img').forEach((i) => (i.loading = 'eager')));
    await expect.poll(() => page.$$eval('.mon-hang img', (l) => l.filter((i) => !i.complete || !i.naturalWidth).length)).toBe(0);
    expect(problems).toEqual([]);
  });
}

test('the page says what the stars and sizes mean, that prices include tax, the allergy line and that the pictures are drawings', async ({ page }) => {
  await page.goto('thuc-don.html');
  await expect(page.locator('h1')).toHaveText('“Xô ơi, nay uống gì?”');
  expect((await page.locator('.ky-hieu li').allTextContents()).map(squash)).toEqual(['Ngả khuyên dùng', 'nên thử', 'H ly nóng', 'M ly vừa', 'L ly lớn']);
  await expect(page.locator('.dau-trang .nho')).toHaveText('Giá đã gồm thuế. Quán bán gì, trang này ghi nấy.');
  await expect(page.locator('.loi-nhac p')).toHaveText(['Dị ứng sữa, hạnh nhân hay yến mạch? Bạn nói với em trước khi gọi nha.', 'Hình món là hình vẽ.']);
});

test('regression: the dishes the shop does not sell are gone from the whole site', async ({ page }) => {
  for (const f of ['index.html', 'thuc-don.html', 'goc-doc.html', 'su-kien.html', 'qua-luu-niem.html', 'dat-ban.html', 'tuyen-dung.html']) {
    await page.goto(f);
    expect((await page.locator('body').textContent()).normalize('NFC'), f).not.toMatch(/cà phê muối|trà đào cam sả|trà sen vàng|bánh chuối|matcha sữa|cà phê phin sữa|croissant bơ/i);
  }
});

test.describe('The bar of groups', () => {
  const lit = (page) => page.locator('.loc a[aria-current="true"]');

  test('names every group once, "Tất cả" first; without the script the names are plain links that jump', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.goto('thuc-don.html');
    expect(await page.locator('.loc a').allTextContents()).toEqual(['Tất cả', ...menu.nhom.map((g) => g.vi)]);
    await page.locator('.loc a', { hasText: 'Trà trái cây' }).click();
    await expect(page).toHaveURL(/#tra-trai-cay$/);
    await expect(page.locator('#tra-trai-cay h2')).toBeInViewport();
    await ctx.close();
  });

  for (const width of [320, 390]) {
    test(`@${width}: follows the group that is being read, first to last, and keeps its name in view`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('thuc-don.html');
      await ready(page);
      await expect(lit(page)).toHaveText('Tất cả');
      for (const g of menu.nhom) {
        await page.evaluate((id) => {
          const bar = document.querySelector('.loc');
          const top = parseFloat(getComputedStyle(bar).top) + bar.offsetHeight;
          scrollTo(0, scrollY + document.getElementById(id).getBoundingClientRect().top - top + 30);
        }, g.ma);
        await expect(lit(page)).toHaveText(g.vi);
        const inView = await lit(page).evaluate((a) => a.getBoundingClientRect().left >= 0 && a.getBoundingClientRect().right <= innerWidth);
        expect(inView, g.vi).toBe(true);
        // the bar itself stays under the head of the page
        expect(await page.locator('.loc').evaluate((e) => Math.round(e.getBoundingClientRect().top))).toBe(60);
      }
      await page.evaluate(() => scrollTo(0, 0));
      await expect(lit(page)).toHaveText('Tất cả');
    });
  }

  test('a tap jumps to the group, below the bar, and lights it even where the page cannot scroll that far', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('thuc-don.html');
      await ready(page);
      for (const g of [menu.nhom[2], menu.nhom.at(-1), menu.nhom[0]]) {
        await page.locator('.loc a', { hasText: g.vi }).click();
        await expect(lit(page), `${g.vi} @${width}`).toHaveText(g.vi);
        const h2 = page.locator(`#${g.ma} h2`);
        await expect(h2).toBeInViewport();
        const gap = await h2.evaluate((e) => e.getBoundingClientRect().top - document.querySelector('.loc').getBoundingClientRect().bottom);
        expect(gap, `${g.vi} @${width}`).toBeGreaterThanOrEqual(0);
      }
      // the visitor scrolls on: the bar follows the reading again
      await page.mouse.move(width / 2, 500);
      await page.mouse.wheel(0, -9000);
      await expect(lit(page)).toHaveText('Tất cả');
    }
  });

  // equivalence classes of an address that is opened from outside: a group, a dish of a group, "Tất cả"; on three columns the
  // heading nearest above the reading line is often the neighbouring column's, so the bar must follow the address instead
  for (const width of [390, 1024, 1440]) {
    test(`@${width}: an address into a group or a dish lights that group (the page is opened from outside)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const groupOf = (ma) => menu.nhom.find((g) => g.mon.some((d) => d.ma === ma)).vi;
      const cases = [...menu.nhom.map((g) => [g.ma, g.vi]), ['nhai-ngoc-lan', groupOf('nhai-ngoc-lan')], ['huong-duong', groupOf('huong-duong')], ['tran-chau-caramel', groupOf('tran-chau-caramel')], ['tat-ca', 'Tất cả']];
      for (const [id, name] of cases) {
        await page.goto(`thuc-don.html#${id}`);
        await ready(page);
        await expect(lit(page), `#${id}`).toHaveText(name);
        // and a visitor who then types another address of the same page gets the other group
        await page.evaluate(() => (location.hash = '#cafe'));
        await expect(lit(page), `#${id} then #cafe`).toHaveText('Cafe');
      }
    });
  }

  test('keyboard: Tab reaches the names, Enter jumps', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('thuc-don.html');
    await page.locator('.loc a').first().focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(page.locator('.loc a', { hasText: 'Cold Brew' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#cold-brew$/);
    await expect(lit(page)).toHaveText('Cold Brew');
  });
});

test.describe('The counter on the home page', () => {
  test('the ten favourites in order, with the medium price (else the large one), each a link to its row on the menu', async ({ page }) => {
    for (const [file, lang, all] of [['index.html', 'vi', 'Xem cả 36 món'], ['en/index.html', 'en', 'See all 36 items']]) {
      await page.goto(file);
      const shown = await page.$$eval('.mon-dung a', (l) => l.map((a) => [a.getAttribute('href'), a.querySelector('.ten').textContent, a.querySelector('.co').textContent.replace(/\s+/g, ' ').trim()]));
      expect(shown).toEqual(
        menu.khachHayGoi.map((ma) => {
          const d = dishes.find((x) => x.ma === ma);
          const size = ['M', 'L', ''].find((k) => d.gia[k] !== undefined);
          return [`thuc-don.html#${ma}`, lang === 'vi' ? (d.goi ?? d.vi) : d.en, squash(`${size} ${gia(d.gia[size])}`)];
        }),
      );
      await expect(page.locator('.ke-mon .nut')).toHaveText(all);
    }
    await page.goto('index.html');
    await page.locator('.mon-dung a', { hasText: 'Trà vải' }).click();
    await expect(page).toHaveURL(atPage('thuc-don.html#tra-vai'));
    await expect(page.locator('#tra-vai')).toBeInViewport();
  });

  test('integration: one change in the data reaches the menu, the counter, the count and the search data', async ({ page }) => {
    const b = await buildWith((d) => d, (m) => {
      m.nhom[2].mon[0].gia = { M: 52, L: 61 };
      m.nhom[6].mon.pop();
      return m;
    });
    try {
      expect(b.status, b.stderr).toBe(0);
      await serveBuild(page, b.dir);
      await page.goto('index.html');
      await expect(page.locator('.mon-dung').first().locator('.co')).toHaveText('M 52.000đ');
      await expect(page.locator('.ke-mon .nut')).toHaveText('Xem cả 35 món');
      await page.goto('thuc-don.html');
      await expect(page.locator('.mon-hang')).toHaveCount(35);
      await expect(page.locator('#nhai-ngoc-lan .co-gia')).toHaveText(['M 52.000đ', 'L 61.000đ']);
      const ld = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
      expect(ld.hasMenuSection[2].hasMenuItem[0].offers.map((o) => o.price)).toEqual([52000, 61000]);
      expect(await page.locator('meta[name="description"]').getAttribute('content')).toContain('35 món');
    } finally {
      await removeBuild(b);
    }
  });
});

test('search data (schema.org Menu): 36 items with every price in dong, in both languages', async ({ page }) => {
  for (const [file, lang] of [['thuc-don.html', 'vi'], ['en/thuc-don.html', 'en']]) {
    await page.goto(file);
    const ld = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
    expect(ld).toMatchObject({ '@context': 'https://schema.org', '@type': 'Menu', inLanguage: lang });
    const items = ld.hasMenuSection.flatMap((s) => s.hasMenuItem);
    expect(items).toHaveLength(36);
    expect(items.map((i) => i.name)).toEqual(dishes.map((d) => (lang === 'vi' ? d.vi : d.en)));
    expect(items.map((i) => i.offers.map((o) => o.price))).toEqual(dishes.map((d) => Object.values(d.gia).map((v) => v * 1000)));
    for (const o of items.flatMap((i) => i.offers)) expect(o.priceCurrency).toBe('VND');
  }
});
