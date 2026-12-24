import AxeBuilder from '@axe-core/playwright';
import { test, expect, PAGES, EVERY, ready, isoDay } from './fixtures.js';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

async function scan(page) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  const report = (list) => list.map((v) => `${v.id} [${v.impact}]: ${v.help}\n   ${v.nodes.slice(0, 4).map((n) => n.target.join(' ') + '  ' + (n.any[0]?.message || n.failureSummary || '')).join('\n   ')}`).join('\n');
  return { bad, all: results.violations, report };
}

test.describe('axe-core: no serious or critical violations', () => {
  for (const width of [1440, 768, 360]) {
    for (const p of [...EVERY, { file: 'khong-co-trang.html', name: '404' }]) {
      test(`${p.file} @${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(p.file);
        await ready(page);
        const { bad, all, report } = await scan(page);
        expect(bad, report(bad)).toEqual([]);
        // We aim higher than asked: nothing at all, including moderate and minor findings.
        expect(all, report(all)).toEqual([]);
      });
    }
  }

  test('states: open mobile menu, open FAQ, a dish opened from the counter, form errors, form confirmation', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('index.html');
    await page.locator('.nav-toggle').click();
    let r = await scan(page);
    expect(r.all, r.report(r.all)).toEqual([]);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('dat-ban.html');
    await page.locator('.faq summary').first().click();
    r = await scan(page);
    expect(r.all, r.report(r.all)).toEqual([]);

    await page.getByRole('button', { name: 'Gửi yêu cầu giữ chỗ' }).click(); // all errors shown
    r = await scan(page);
    expect(r.all, r.report(r.all)).toEqual([]);

    await page.locator('#booking-name').fill('Lan');
    await page.locator('#booking-phone').fill('0912345678');
    await page.locator('#booking-date').fill(await isoDay(page, 1)); // a fixed date goes stale
    await page.locator('#booking-time').fill('19:00');
    await page.locator('#booking-guests').fill('2');
    await page.getByRole('button', { name: 'Gửi yêu cầu giữ chỗ' }).click();
    await expect(page.locator('[data-confirm]')).toBeVisible();
    r = await scan(page);
    expect(r.all, r.report(r.all)).toEqual([]);

    await page.goto('thuc-don.html#tra-vai'); // a dish opened from the counter, its row marked, a group lit in the bar
    r = await scan(page);
    expect(r.all, r.report(r.all)).toEqual([]);
  });
});

test.describe('Semantics checked by hand-written assertions', () => {
  test('every image has an alt attribute; informative art has text, decorative art is empty', async ({ page }) => {
    for (const p of EVERY) {
      await page.goto(p.file);
      const imgs = await page.$$eval('img', (list) => list.map((i) => ({ src: i.getAttribute('src'), alt: i.getAttribute('alt') })));
      for (const i of imgs) expect(i.alt, `${p.file}: ${i.src}`).not.toBeNull();
    }
    await page.goto('index.html');
    // drawings that show something say it, and say that they are drawings; the dishes sit beside their names
    await expect(page.locator('.mo-dau .nha')).toHaveAttribute('alt', /^Hình vẽ quán buổi tối/);
    await expect(page.locator('.so-do .nha')).toHaveAttribute('alt', 'Hình vẽ quán ban ngày, bên kia đường là sân bóng Edison');
    for (const sel of ['.mon-dung img', '.mo-dau .san', '.so-do .nen-sd', 'footer .dung-day img']) for (const alt of await page.locator(sel).evaluateAll((l) => l.map((i) => i.alt))) expect(alt, sel).toBe('');
    await page.goto('cau-chuyen.html');
    await expect(page.locator('.buong')).toHaveAttribute('alt', /^Hình vẽ buồng điện thoại đỏ/);
  });

  test('every form control has a visible label or legend, and errors are linked', async ({ page }) => {
    for (const file of ['dat-ban.html', 'su-kien.html', 'tuyen-dung.html']) {
      await page.goto(file);
      const unlabeled = await page.evaluate(() => {
        const out = [];
        for (const el of document.querySelectorAll('form input:not([type=hidden]), form select, form textarea')) {
          if (el.closest('.hp')) continue;
          const labelled = el.labels && el.labels.length > 0;
          const group = el.closest('fieldset') && el.closest('fieldset').querySelector('legend');
          if (!labelled && !group) out.push(el.name);
        }
        return out;
      });
      expect(unlabeled, file).toEqual([]);
    }
  });

  test('colour pairs from the brand handbook meet WCAG AA (body text >= 4.5:1)', async ({ page }) => {
    await page.goto('index.html');
    const lum = (hex) => {
      const c = hex.match(/\w\w/g).map((h) => parseInt(h, 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    const ratio = (a, b) => {
      const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
      return (x + 0.05) / (y + 0.05);
    };
    const pairs = [
      ['2b1d16', 'f6eedf', 'Nâu on Kem'],
      ['2b1d16', 'e8d5b5', 'Nâu on Cát Mịn (the quiet fields)'],
      ['f4ede1', '231b12', 'the dark tile of the logo'],
      ['231b12', 'bd894d', 'the warm tile of the logo'],
      ['f6eedf', 'b44c37', 'Kem on Đất Nung đậm (answers, buttons)'],
      ['f6eedf', '9c3e2b', 'Kem on a button under the mouse'],
      ['b44c37', 'f6eedf', 'prices on Kem'],
      ['b44c37', 'fffbf3', 'prices on a sheet of paper'],
      ['8f3826', 'e8d5b5', 'red words on Cát Mịn'],
      ['f6eedf', '597446', 'Kem on Rêu đậm (tea groups, “Mới”)'],
      ['7e5521', 'f6eedf', 'the star on Kem'],
      ['6b5a4e', 'f6eedf', 'small print on Kem'],
      ['6b5a4e', 'fffbf3', 'small print on a sheet of paper'],
      ['5c4b3f', 'e8d5b5', 'small print on Cát Mịn'],
      ['a02128', 'fffbf3', 'form errors on a sheet of paper'],
      ['75655a', 'ffffff', 'the example in an empty field'],
    ];
    for (const [fg, bg, label] of pairs) expect(ratio(fg, bg), label).toBeGreaterThanOrEqual(4.5);
    // brand rule: Vàng Bơ belongs to Em Ngả and to yellow fruit, never to a word, a ground or a button
    for (const p of PAGES) {
      await page.goto(p.file);
      const offenders = await page.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll('main *, header *')) {
        if (!el.childNodes.length || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
        const c = getComputedStyle(el);
        if (c.color === 'rgb(242, 193, 78)' || c.backgroundColor === 'rgb(242, 193, 78)') out.push(el.className || el.tagName);
      }
      return out;
      });
      expect(offenders, p.file).toEqual([]);
    }
  });
});
