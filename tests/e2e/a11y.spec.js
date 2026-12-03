import AxeBuilder from '@axe-core/playwright';
import { test, expect, PAGES, ready, isoDay } from './fixtures.js';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

async function scan(page) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  const report = (list) => list.map((v) => `${v.id} [${v.impact}]: ${v.help}\n   ${v.nodes.slice(0, 4).map((n) => n.target.join(' ') + '  ' + (n.any[0]?.message || n.failureSummary || '')).join('\n   ')}`).join('\n');
  return { bad, all: results.violations, report };
}

test.describe('axe-core: no serious or critical violations', () => {
  for (const width of [1440, 360]) {
    for (const p of [...PAGES, { file: 'khong-co-trang.html', name: '404' }]) {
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

  test('states: open mobile menu, open FAQ, empty filter result, form errors, form confirmation', async ({ page }) => {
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

    await page.goto('thuc-don.html');
    await page.getByLabel('Tìm món').fill('khong co mon nay');
    await expect(page.locator('[data-empty]')).toBeVisible();
    r = await scan(page);
    expect(r.all, r.report(r.all)).toEqual([]);
  });
});

test.describe('Semantics checked by hand-written assertions', () => {
  test('every image has an alt attribute; informative art has text, decorative art is empty', async ({ page }) => {
    for (const p of PAGES) {
      await page.goto(p.file);
      const imgs = await page.$$eval('img', (list) => list.map((i) => ({ src: i.getAttribute('src'), alt: i.getAttribute('alt') })));
      for (const i of imgs) expect(i.alt, `${p.file}: ${i.src}`).not.toBeNull();
    }
    await page.goto('index.html');
    // the drawings that carry words (the shopfront, the map) say them; the dish and mascot drawings sit beside their names
    await expect(page.locator('.hero__art img')).toHaveAttribute('alt', /Mặt tiền Xô Đây.*“Xô đây! Tìm là thấy em\.”/);
    await expect(page.locator('.map img')).toHaveAttribute('alt', /Bản đồ vẽ tay.*“Xô đây!”.*93 Marina, Ecopark/);
    for (const sel of ['.dish__art', '.char__art']) for (const alt of await page.locator(sel).evaluateAll((l) => l.map((i) => i.alt))) expect(alt, sel).toBe('');
    await page.goto('cau-chuyen.html');
    // the story's scene is one image to assistive tech: role=img with a label, inner art hidden
    await expect(page.locator('.scene')).toHaveAttribute('role', 'img');
    await expect(page.locator('.scene')).toHaveAttribute('aria-label', /Boss, Em Ngả/);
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
      ['f6eedf', '2b1d16', 'Kem on Nâu (footer)'],
      ['2b1d16', 'f2c14e', 'Nâu on Vàng Bơ'],
      ['ffffff', 'b44c37', 'white on Đất Nung đậm (buttons)'],
      ['b44c37', 'f6eedf', 'Đất Nung đậm on Kem (accent text)'],
      ['b44c37', 'ffffff', 'Đất Nung đậm on white (prices)'],
      ['f6eedf', 'b44c37', 'Kem on Đất Nung đậm (band)'],
      ['f6eedf', '597446', 'Kem on Rêu đậm (tile labels)'],
      ['87601a', 'f6eedf', 'Bơ đậm on Kem'],
      ['6b5a4e', 'f6eedf', 'muted text on Kem'],
      ['6b5a4e', 'ffffff', 'muted text on white'],
    ];
    for (const [fg, bg, label] of pairs) expect(ratio(fg, bg), label).toBeGreaterThanOrEqual(4.5);
    // Vàng Bơ is never text on a light background (handbook rule): no element has butter-coloured text on cream/white
    const offenders = await page.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll('main *, header *')) {
        if (!el.childNodes.length || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
        const c = getComputedStyle(el).color;
        if (c === 'rgb(242, 193, 78)') out.push(el.className || el.tagName);
      }
      return out;
    });
    // butter text is allowed only on dark/terracotta bands, which are marked .band or .feature
    expect(offenders.filter((n) => !/band|feature|eyebrow/.test(String(n)))).toEqual([]);
  });
});
