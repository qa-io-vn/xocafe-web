import { test, expect, ready, atPage } from './fixtures.js';

/*
 * The home page, the story and the booking opening against the brand book's drawings (S1).
 * ISTQB techniques: checklist-based testing (words, order of the sections, letters, colours), equivalence partitions of
 * the screen (phone, tablet, desktop, very wide) with the boundary widths of the stylesheet (699/700, 899/900,
 * 1199/1200, 1679/1680), and error guessing (a tile that touches the handwriting, words cut at 320 px).
 */

const fontOf = (loc) => loc.evaluate((el) => getComputedStyle(el).fontFamily);

test.describe('Home: the words and the order of the drawing', () => {
  test('call and answer, then dishes, how to order, the evening, the way', async ({ page }) => {
    await page.goto('index.html');
    expect(await page.title()).toBe('Xô Đây · Ai gọi Xô đó, có Xô đây.');
    expect((await page.locator('h1').textContent()).replace(/\s+/g, ' ')).toBe('Ai gọi Xô đó? Có Xô đây!');
    expect(await page.locator('main h2').allTextContents()).toEqual(['Món khách hay gọi', '“Gọi món thế nào Xô ơi?”', 'Sân nhà Xô đây!', 'Tìm là thấy em.']);
    await expect(page.locator('.mo-dau .than')).toHaveText('Cà phê phin, trà sữa, trà trái cây ở 93 Marina, Ecopark. Mở cửa 07:00–23:00 mỗi ngày.');
    await expect(page.locator('.bon-viec li')).toHaveText(['Gọi tại quầy', 'Cầm thẻ số', 'Ra sân ngồi', 'Nghe gọi số']);
    await expect(page.locator('.toi .than')).toHaveText('Sân nhà Xô có ô dù, ghế bạt, đèn vàng. Gọi một ly trà, thêm bát hướng dương, ngồi tới 23:00.');
    await expect(page.locator('.ghe .co-gi li')).toHaveText(['93 Marina, Ecopark, đối diện sân bóng Edison. Bạn tìm bốn ô X O trên cột.', 'Mở cửa 07:00–23:00 mỗi ngày', 'Wi-Fi miễn phí, có ổ cắm']);
    await expect(page.locator('.so-do .bien')).toHaveText('sân bóng Edison');
  });

  test('the two buttons lead to the shop’s Zalo chat and to its place on the map', async ({ page }) => {
    await page.goto('index.html');
    const [order, way] = [page.locator('.mo-dau .nut').nth(0), page.locator('.mo-dau .nut').nth(1)];
    await expect(order).toHaveText('Đặt giao qua Zalo');
    await expect(order).toHaveAttribute('href', 'https://zalo.me/0393062124');
    await expect(way).toHaveText('Chỉ đường');
    await expect(way).toHaveAttribute('href', 'https://maps.app.goo.gl/aqVENQcqgBxXPbZB8');
  });

  test('"Ghé quán" in the bar shows the part "Quán ở đâu nhỉ?", from the home page and from another page', async ({ page }) => {
    for (const from of ['index.html', 'thuc-don.html']) {
      await page.goto(from);
      await page.locator('.nav__main a', { hasText: 'Ghé quán' }).click();
      await expect(page).toHaveURL(atPage('index.html#ghe-quan'));
      await expect(page.locator('.ghe .goi')).toBeInViewport();
    }
  });
});

test.describe('The three voices keep their letters', () => {
  test('a call is handwriting; the round bold letters live only in the answer tiles, the group titles and the table pin', async ({ page }) => {
    for (const f of ['index.html', 'thuc-don.html', 'cau-chuyen.html', 'thong-tin.html', 'dat-ban.html', 'qua-luu-niem.html', 'su-kien.html', 'tuyen-dung.html', 'goc-doc.html']) {
      await page.goto(f);
      await ready(page);
      for (const g of await page.locator('.goi').all()) expect(await fontOf(g), f).toContain('Patrick Hand');
      const loose = await page.evaluate(() => {
        const out = [];
        for (const el of document.querySelectorAll('body *')) {
          if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
          if (getComputedStyle(el).fontFamily.startsWith('"Baloo 2"') && !el.closest('.o-noi, .nhom, .o-ghim')) out.push(el.outerHTML.slice(0, 80));
          // prices, hours and phone numbers are never handwritten
          if (getComputedStyle(el).fontFamily.startsWith('"Patrick Hand"') && /\d{2}:\d{2}|\d\.000đ|0393/.test(el.textContent)) out.push(el.outerHTML.slice(0, 80));
        }
        return out;
      });
      expect(loose, f).toEqual([]);
      // the answer tile is brick red with cream words
      for (const t of await page.locator('.o-noi').all()) {
        expect(await t.evaluate((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e).color]), f).toEqual(['rgb(180, 76, 55)', 'rgb(246, 238, 223)']);
      }
    }
  });

  test('the handwriting never touches the answer tile', async ({ page }) => {
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const f of ['index.html', 'dat-ban.html', 'su-kien.html', 'goc-doc.html']) {
        await page.goto(f);
        await ready(page);
        const gaps = await page.$$eval('.goi-dap', (l) => l.map((p) => p.querySelector('.o-noi').getBoundingClientRect().top - p.querySelector('.goi').getBoundingClientRect().bottom));
        expect(gaps.length, f).toBeGreaterThan(0);
        for (const g of gaps) expect(g, `${f} @${width}`).toBeGreaterThan(4);
      }
    }
  });
});

test.describe('Layout from a small phone to a very wide screen', () => {
  // measures of the drawing at its two sizes (px): what the page may not drift away from
  test('@390 the first screen is the drawing: heading, house, both buttons on one line above the fold', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('index.html');
    await ready(page);
    const box = (s) => page.locator(s).first().boundingBox();
    expect((await box('.dau-web')).height).toBe(60);
    expect(Math.abs((await box('.mo-dau .o-noi')).y - 129)).toBeLessThan(4);
    const house = await box('.mo-dau .nha');
    expect([Math.round(house.width), Math.round(house.x)]).toEqual([580, -96]);
    expect(Math.abs(house.y - 178)).toBeLessThan(4);
    const [a, b] = [await box('.mo-dau .nut'), await page.locator('.mo-dau .nut').nth(1).boundingBox()];
    expect(a.y).toBe(b.y);
    expect(a.y + a.height).toBeLessThan(844);
    // ten dishes on one counter that can be pushed sideways
    const shelf = await page.locator('.quay-mon').evaluate((e) => [e.scrollWidth, e.clientWidth]);
    expect(shelf[0]).toBe(1620);
    expect(shelf[1]).toBe(390);
  });

  test('@1440 the house stands right of the words, the dishes on two counters of five', async ({ page }) => {
    await page.goto('index.html');
    await ready(page);
    const box = (s) => page.locator(s).first().boundingBox();
    expect((await box('.dau-web')).height).toBe(80);
    const house = await box('.mo-dau .nha');
    expect([Math.round(house.width), Math.round(house.x), Math.round(house.y)]).toEqual([1000, 604, 114]);
    expect(Math.round((await box('.mo-dau')).height)).toBe(820);
    const rows = await page.$$eval('.mon-dung', (l) => l.map((x) => Math.round(x.getBoundingClientRect().top)));
    expect(new Set(rows).size).toBe(2);
    expect(rows.filter((y) => y === rows[0])).toHaveLength(5);
  });

  // boundaries: 320 (smallest phone), 393/394 (from there the tile has its full 62 px letters), 699/700, 899/900, 1679/1680
  for (const width of [320, 360, 393, 394, 699, 700, 899, 900, 1440, 1679, 1680, 2560]) {
    for (const file of ['index.html', 'en/index.html']) {
      test(`@${width} ${file}: call and answer are one line each, inside the page and clear of the tree`, async ({ page }) => {
        await page.setViewportSize({ width, height: width > 2000 ? 1440 : 900 });
        await page.goto(file);
        await ready(page);
        const r = await page.evaluate(() => {
          const q = (s) => document.querySelector(s);
          const b = (s) => q(s).getBoundingClientRect();
          const [call, tile, house] = [b('.mo-dau .goi'), b('.mo-dau .o-noi'), b('.mo-dau .nha')];
          const size = (s) => parseFloat(getComputedStyle(q(s)).fontSize);
          const side = parseFloat(getComputedStyle(q('.mo-dau .goi-dap')).paddingLeft) || call.left;
          return {
            lines: [call.height / size('.mo-dau .goi'), tile.height / size('.mo-dau .o-noi')],
            left: Math.min(call.left, tile.left), right: Math.max(call.right, tile.right), side,
            // the drawing leaves its first twentieth empty: the tree starts after it
            tree: house.left + house.width * 0.05, wide: innerWidth >= 700, inner: innerWidth,
            scroll: document.documentElement.scrollWidth - innerWidth,
            ratio: size('.mo-dau .o-noi') / size('.mo-dau .goi'),
          };
        });
        // one line of handwriting is 1.13 letter sizes high, one tile 1.69; two lines would be 2.26 and 2.75
        expect(r.lines[0]).toBeLessThan(1.5);
        expect(r.lines[1]).toBeLessThan(2);
        expect(r.left).toBeGreaterThanOrEqual(r.side - 0.5);
        expect(r.right).toBeLessThanOrEqual(r.wide ? r.tree : r.inner - r.side + 0.5);
        expect(r.scroll).toBe(0);
        // the answer is always the bigger voice
        expect(r.ratio).toBeGreaterThan(1.1);
      });
    }
  }

  for (const width of [320, 360, 699, 700, 844, 899, 900, 1023, 1199, 1200, 1679, 1680, 2560, 3840]) {
    test(`@${width} words, buttons and the house do not lie on each other`, async ({ page }) => {
      await page.setViewportSize({ width, height: width > 2000 ? 1440 : 900 });
      await page.goto('index.html');
      await ready(page);
      const r = await page.evaluate(() => {
        const b = (s) => document.querySelector(s).getBoundingClientRect();
        const [bar, tile, words, buttons, house, section] = [b('.dau-web'), b('.mo-dau .o-noi'), b('.mo-dau .than'), b('.mo-dau .hai-nut'), b('.mo-dau .nha'), b('.mo-dau')];
        // the drawing leaves its first twentieth empty, so that much overlap is air
        const right = house.left + house.width * 0.05;
        return {
          order: bar.bottom <= tile.top && tile.bottom <= words.top && words.bottom <= buttons.top && buttons.bottom <= section.bottom,
          free: innerWidth < 700 ? house.bottom <= words.top + 1 : Math.max(words.right, buttons.right) <= right,
          root: parseFloat(getComputedStyle(document.documentElement).fontSize),
        };
      });
      expect(r.order).toBe(true);
      expect(r.free).toBe(true);
      // boundary 1679/1680: from there the whole page grows with the screen
      if (width <= 1680) expect(r.root).toBe(16);
      else expect(r.root).toBeCloseTo(Math.min(width / 105, 1440 * 0.0175), 1);
    });
  }

  test('no word is cut: every line of text fits its box on every page at 320 px and at 700 px', async ({ page }) => {
    for (const width of [320, 700]) {
      await page.setViewportSize({ width, height: 800 });
      for (const f of ['index.html', 'thuc-don.html', 'cau-chuyen.html', 'thong-tin.html', 'dat-ban.html', 'qua-luu-niem.html', 'su-kien.html', 'tuyen-dung.html', 'goc-doc.html', 'en/index.html', 'en/thuc-don.html', 'en/cau-chuyen.html', 'en/thong-tin.html']) {
        await page.goto(f);
        await ready(page);
        const cut = await page.evaluate(() => {
          const out = [];
          for (const el of document.querySelectorAll('main p, main h1, main h2, main h3, main li, main b, main span, main a, main button, main label, footer a, footer p')) {
            if (el.closest('.quay-mon, .loc, .hp, .visually-hidden, .o-ghim, [hidden]') || !el.textContent.trim() || !el.getClientRects().length) continue;
            const r = el.getBoundingClientRect();
            if (r.right > innerWidth + 1 || r.left < -1 || (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline')) out.push(`${el.tagName}.${el.className} "${el.textContent.trim().slice(0, 40)}" ${Math.round(r.left)}..${Math.round(r.right)} ${el.scrollWidth}/${el.clientWidth}`);
          }
          return out;
        });
        expect(cut, `${f} @${width}`).toEqual([]);
      }
    }
  });
});

test.describe('The story page', () => {
  test('the words of the drawing: the name, the telephone box, number 27, the three characters as they are drawn', async ({ page }) => {
    await page.goto('cau-chuyen.html');
    await expect(page.locator('h1')).toHaveText('“Sao lại là Xô Đây?”');
    await expect(page.locator('.vi-sao .than')).toHaveText(['“Xô” là tên khách gọi thân. “Đây” là tiếng quán đáp: em ở ngay đây.', 'Trong quán có một buồng điện thoại đỏ. Bạn thử nhấc máy xem.']);
    await expect(page.locator('.so-27 h2')).toHaveText('“Số 27 ơi!”');
    await expect(page.locator('.ba-em li')).toHaveText(['Boss là chiếc ghế biết pha cà phê.“Ngồi đi, vội gì.”', 'Em Ngả ngủ là chính.“Năm phút nữa thôi…”', 'Em Ngơ lo trà, hay quên.“Ơ… mình vừa định làm gì nhỉ?”']);
    expect(await page.$$eval('.ba-em img', (l) => l.map((i) => i.alt))).toEqual(['Boss', 'Em Ngả', 'Em Ngơ']);
  });
});

test.describe('The booking page keeps its form', () => {
  test('call, answer, and the same fields as before', async ({ page }) => {
    await page.goto('dat-ban.html');
    await expect(page.locator('.booking__intro .goi')).toHaveText('“Xô ơi, giữ giúp mình một bàn.”');
    await expect(page.locator('h1')).toHaveText('Bàn của bạn đây!');
    const fields = await page.$$eval('form[data-form="booking"] [name]', (l) => [...new Set(l.map((e) => e.name))]);
    expect(fields).toEqual(['name', 'phone', 'date', 'time', 'guests', 'area', 'note', 'website']);
    await expect(page.locator('input[name="area"]')).toHaveCount(5);
  });
});
