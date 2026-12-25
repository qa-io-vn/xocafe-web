import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { test, expect, PAGES, EVERY, ready, BASE_URL, atPage } from './fixtures.js';
import { businessJsonLd, context, layout } from '../../src/templates/layout.mjs';

/*
 * The café's name is "Xô Đây" (it was "Xô Cafe"), and its logo is the brand book's: four tiles, dark and caramel.
 * ISTQB techniques: checklist-based testing (every place a visitor or a crawler reads the name: titles, meta, Open
 * Graph, Twitter, structured data, header, footer, 404, sitemap, robots, alt texts, the script and the stylesheet),
 * equivalence partitions of the spelling (the name "Xô Đây", the spoken answer "Xô đây!", every other form is wrong),
 * boundary values (the logo is never narrower than 130 px, the phone number that makes a telephone entry),
 * and error guessing (đẩy / dây / no diacritics, the old name left in a handle, an alt text or the share image's text).
 */

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dist = path.join(root, 'dist');
const NAME = 'Xô Đây';
const ALL = [...EVERY, { file: 'khong-co-trang-nay.html', name: '404' }];
const site = async () => JSON.parse(await readFile(path.join(root, 'data', 'site.json'), 'utf8'));

/**
 * How much of a drawing is printed dots: the share of points that are clearly darker, or clearly lighter, than all four
 * neighbours two points away. The print look of the brand book (halftone dots) flickers on a phone; the owner, 2026-12-25:
 * "cái ảnh có chấm đen hơi đau mắt". The site therefore takes the book's smooth set (src/templates/art.mjs, SMOOTH).
 */
async function dotShare(file) {
  const { data, info } = await sharp(file).flatten({ background: '#F6EEDF' }).greyscale().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  let n = 0;
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const c = data[y * w + x], near = [data[y * w + x - 2], data[y * w + x + 2], data[(y - 2) * w + x], data[(y + 2) * w + x]];
    if (near.every((v) => c < v - 30) || near.every((v) => c > v + 30)) n++;
  }
  return n / (w * h);
}

/** Every text file the site publishes, as [relative path, content]. */
async function publishedText() {
  const out = [];
  for (const f of await readdir(dist, { recursive: true })) {
    if (/\.(html|js|css|xml|txt|svg|json)$/.test(f)) out.push([f.split(path.sep).join('/'), (await readFile(path.join(dist, f), 'utf8')).normalize('NFC')]);
  }
  return out;
}

/**
 * What a visitor or a crawler reads on the open page, as it is written (textContent, so an eyebrow that CSS shows in
 * capitals keeps its own spelling): the text, the title, the meta contents, the text alternatives and the data blocks.
 */
const readable = (page) =>
  page.evaluate(() => {
    const parts = [document.title, document.body.textContent];
    for (const m of document.querySelectorAll('meta[content]')) parts.push(m.getAttribute('content'));
    for (const el of document.querySelectorAll('[alt], [aria-label], [title], [placeholder]')) {
      for (const a of ['alt', 'aria-label', 'title', 'placeholder']) if (el.hasAttribute(a)) parts.push(el.getAttribute(a));
    }
    for (const s of document.querySelectorAll('head script[type="application/ld+json"]')) parts.push(s.textContent);
    return parts.join('\n').normalize('NFC');
  });

test.describe('The old name is gone (static checks on dist/)', () => {
  test('no "Xô Cafe", "xocafe" or "Xoem" in any published text file, apart from the address the site is served from', async () => {
    const files = await publishedText();
    expect(files.length).toBeGreaterThan(15);
    for (const [f, text] of files) {
      // the repository keeps its name on purpose: xocafe-web is not the café's name
      const body = text.replaceAll('xocafe-web', '');
      expect(body, `${f}: the old name`).not.toMatch(/x[ôo][\s._-]*caf[eé]/i);
      expect(body, `${f}: an older name`).not.toMatch(/xoem|xô\s+em\s+cafe/i);
    }
  });

  // The owner's strict rule (2026-12-01): the earlier name never appears, not even in the story.
  test('the earlier name "Xofa" appears nowhere in any published text', async () => {
    for (const [f, text] of await publishedText()) {
      expect(text, f).not.toMatch(/xofa/i);
    }
  });

  test('the name is never misspelt: no "đẩy", "dây", "day" after "Xô" in any published text', async () => {
    for (const [f, text] of await publishedText()) {
      // file names and addresses are written without diacritics and with a hyphen or nothing between the words
      expect(text, f).not.toMatch(/x[ôo]\s+(đẩy|đấy|đầy|đậy|đay|dây|dậy|day)(?![\p{L}])/iu);
      // every "xô" + "đây" in running text is either the name or the answer, never all lower case or all capitals
      for (const m of text.matchAll(/x[ôo]\s+đây/giu)) expect(['Xô Đây', 'Xô đây'], `${f}: "${m[0]}"`).toContain(m[0]);
    }
  });
});

test.describe('The name where people and crawlers read it', () => {
  for (const p of ALL) {
    test(`${p.file}: "Xô Đây" in the title, Open Graph and Twitter tags and the page config`, async ({ page }) => {
      await page.goto(p.file);
      expect(await page.title()).toContain(NAME);
      await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute('content', NAME);
      for (const sel of ['meta[property="og:title"]', 'meta[name="twitter:title"]']) {
        expect(await page.locator(sel).getAttribute('content'), sel).toContain(NAME);
      }
      for (const sel of ['meta[property="og:image:alt"]', 'meta[name="twitter:image:alt"]']) {
        expect(await page.locator(sel).getAttribute('content'), sel).toContain(NAME);
      }
      // the page config that the script reads
      const cfg = JSON.parse(await page.locator('#xo-config').textContent());
      expect(cfg.shopName).toBe(NAME);
    });
  }

  test('the two spellings keep their roles: "Xô Đây" is the name, "Xô đây" is only the spoken answer', async ({ page }) => {
    for (const p of ALL) {
      await page.goto(p.file);
      const text = (await readable(page)).replaceAll('xocafe-web', ''); // the address in og:url is not the name
      expect(text, p.file).toContain(NAME);
      expect(text, p.file).not.toMatch(/x[ôo]\s*caf[eé]/i);
      // the answer is a sentence of its own: it ends with "!" or "." (and the name never does duty for it)
      for (const m of text.matchAll(/Xô đây(.?)/gu)) expect(['!', '.'], `${p.file}: "${m[0]}"`).toContain(m[1]);
      expect(text, p.file).not.toMatch(/xô đây|xô Đây|Xo Day|Xo Đây|Xô Day/u);
    }
  });

  test('every page description names the café and none uses the old name', async ({ page }) => {
    const named = [];
    for (const p of EVERY) {
      await page.goto(p.file);
      const desc = await page.locator('meta[name="description"]').getAttribute('content');
      if (desc.includes(NAME)) named.push(p.file);
      for (const sel of ['meta[property="og:description"]', 'meta[name="twitter:description"]']) {
        expect(await page.locator(sel).getAttribute('content'), `${p.file} ${sel}`).toBe(desc);
      }
    }
    expect(named).toEqual(EVERY.map((p) => p.file));
  });

  test('sitemap.xml and robots.txt keep the published address and carry no café name to rename', async ({ request }) => {
    const sm = await (await request.get('sitemap.xml')).text();
    const rb = await (await request.get('robots.txt')).text();
    for (const text of [sm, rb]) {
      expect(text).toContain(BASE_URL);
      expect(text.replaceAll('xocafe-web', '')).not.toMatch(/cafe|xô|xo-day|dat-mon/i);
    }
  });
});

test.describe('"đây" is the answer, so it stays out of errors and validation', () => {
  test('the script has no "đây" in any message (validation, sending, refusals, statuses)', async () => {
    const js = (await readFile(path.join(root, 'src', 'js', 'site.js'), 'utf8')).normalize('NFC');
    const [firstLine, ...rest] = js.split('\n');
    expect(firstLine).toContain(`${NAME} website`); // the one place the name is written, a comment
    expect(rest.join('\n')).not.toMatch(/đây/iu);
  });

  test('booking form with every field wrong: no error text contains "đây"', async ({ page }) => {
    await page.goto('dat-ban.html');
    await page.locator('#booking-name').fill('1');
    await page.locator('#booking-phone').fill('12345');
    await page.locator('#booking-date').fill('2020-01-01');
    await page.locator('#booking-time').fill('03:00');
    await page.locator('#booking-guests').fill('99');
    await page.locator('form[data-form="booking"] button[type="submit"]').click();
    const errors = await page.locator('form[data-form="booking"] .field__error:not([hidden]), form[data-form="booking"] .form__summary').allTextContents();
    expect(errors.filter((e) => e.trim()).length).toBeGreaterThanOrEqual(6);
    for (const e of errors) expect(e.normalize('NFC')).not.toMatch(/đây/iu);
  });

  test('the 404 page says nothing with "đây" except the name in its title', async ({ page }) => {
    const res = await page.goto('khong-co-trang-nay.html');
    expect(res.status()).toBe(404);
    expect(await page.title()).toBe(`Không tìm thấy trang · ${NAME}`);
    const main = (await page.locator('main').innerText()).normalize('NFC');
    expect(main).not.toMatch(/đây/iu);
    const desc = (await page.locator('meta[name="description"]').getAttribute('content')).normalize('NFC');
    expect(desc).not.toMatch(/đây/iu);
  });
});

test.describe('Logo in the header and the footer', () => {
  for (const width of [1440, 320]) {
    test(`every page @${width}px: two home links named "Xô Đây, về trang chủ", each showing the brand SVG`, async ({ page, problems }) => {
      await page.setViewportSize({ width, height: 900 });
      for (const p of EVERY) {
        await page.goto(p.file);
        await ready(page);
        const links = page.getByRole('link', { name: `${NAME}, ${p.file.startsWith('en/') ? 'home page' : 'về trang chủ'}`, exact: true });
        await expect(links, p.file).toHaveCount(2);
        const header = page.locator('header .logo img');
        const footer = page.locator('footer .logo img');
        // the home page's bar shows the four tiles alone: the answer right under it already says the name
        const home = /^(en\/)?index\.html$/.test(p.file);
        await expect(header, p.file).toHaveAttribute('src', home ? /^(\.\.\/)?assets\/art\/xoday-bon-o\.svg$/ : /^(\.\.\/)?assets\/art\/xoday-logo-ngang\.svg$/);
        await expect(footer, p.file).toHaveAttribute('src', /^(\.\.\/)?assets\/art\/xoday-logo-ngang\.svg$/);
        await footer.scrollIntoViewIfNeeded();
        for (const [name, img] of [['header', header], ['footer', footer]]) {
          // the name comes from the link; the picture itself is silent, so it is not read twice
          await expect(img, `${p.file} ${name}`).toHaveAttribute('alt', '');
          await expect.poll(() => img.evaluate((i) => i.complete && i.naturalWidth > 0), { message: `${p.file} ${name} logo loads` }).toBe(true);
          const box = await img.boundingBox();
          if (home && name === 'header') {
            // the tiles are square, as high as the lockup's tiles were, and a finger finds the link (44 px)
            expect(box.width / box.height, `${p.file} tiles are square`).toBeCloseTo(1, 2);
            expect(box.width, `${p.file} tiles`).toBeCloseTo(width >= 900 ? 56 : 46, 0);
            const link = await page.locator('header .logo').boundingBox();
            expect(Math.min(link.width, link.height), `${p.file} home link`).toBeGreaterThanOrEqual(44);
            continue;
          }
          // boundary: under 130 px the brand has another drawing, so this one is never narrower
          expect(box.width, `${p.file} ${name} width`).toBeGreaterThanOrEqual(130);
          expect(box.width / box.height, `${p.file} ${name} keeps the lockup's proportions`).toBeCloseTo(681 / 212, 1);
        }
        if (!home) expect((await header.boundingBox()).width, `${p.file} header`).toBeCloseTo(width >= 900 ? 178 : 138, 0);
      }
      expect(problems).toEqual([]);
    });
  }

  test('the old logo text and the Boss logo mark are not in the header or the footer any more', async ({ page }) => {
    await page.goto('index.html');
    await expect(page.locator('.logo__text')).toHaveCount(0);
    await expect(page.locator('header img[src*="boss"], footer img[src*="boss"]')).toHaveCount(0);
    // the file is the brand's: two caramel tiles, two dark ones, the word as outlines, no <text>; no brick red of the old set
    const svg = (await readFile(path.join(dist, 'assets', 'art', 'xoday-logo-ngang.svg'), 'utf8')).toLowerCase();
    expect(svg).toContain('viewbox="0 0 681 212"');
    expect(svg.match(/#bd894d/g)).toHaveLength(2);
    expect(svg).not.toMatch(/#c8553d|<text|<image|<script|href=/);
    // the tiles alone, for the home page's bar: the same four tiles, and nothing a drawing should not carry
    const tiles = (await readFile(path.join(dist, 'assets', 'art', 'xoday-bon-o.svg'), 'utf8')).toLowerCase();
    expect(tiles).toContain('viewbox="0 0 212 212"');
    expect(tiles.match(/#bd894d/g)).toHaveLength(2);
    expect(tiles).not.toMatch(/#c8553d|<text|<image|<script|<foreignobject|href=|\son[a-z]+=/);
  });

  for (const [file, call] of [['index.html', 'Ai gọi Xô đó?'], ['en/index.html', 'Who’s calling Xô?']]) {
    test(`${file}: the first screen writes "Xô đây" once, in the answer; the bar has no word beside the tiles`, async ({ page }) => {
      // owner, 2026-12-25: the wordmark, the answer and the sign looked alike; the sign belongs to the drawing and stays
      await page.setViewportSize({ width: 393, height: 667 });
      await page.goto(file);
      const said = (await page.locator('.dau-web, .mo-dau').allInnerTexts()).join(' ').normalize('NFC');
      expect(said.match(/xô đây/giu)).toEqual(['Xô đây']);
      await expect(page.locator('.mo-dau .goi')).toHaveText(call);
      const answer = page.locator('.mo-dau .o-noi');
      await expect(answer).toHaveText('Có Xô đây!');
      // Vietnamese words on the English page say which language they are, for a screen reader
      if (file.startsWith('en/')) await expect(answer.locator('[lang="vi"]')).toHaveText('Có Xô đây!');
      await expect(page.locator('header .logo')).toHaveAccessibleName(file.startsWith('en/') ? `${NAME}, home page` : `${NAME}, về trang chủ`);
      await expect(page.locator('header .logo')).toHaveText('');
    });
  }

  test('the logo link goes home from any page, with the mouse and with the keyboard', async ({ page }) => {
    await page.goto('thuc-don.html');
    await page.locator('header .logo').click();
    await expect(page).toHaveURL(atPage('index.html'));
    await page.goto('en/thuc-don.html');
    await page.locator('header .logo').click();
    await expect(page).toHaveURL(atPage('en/index.html'));
    await page.goto('dat-ban.html');
    await page.keyboard.press('Tab'); // skip link
    await page.keyboard.press('Tab'); // logo
    await expect(page.locator('header .logo')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(atPage('index.html'));
  });
});

test.describe('Icons from the four tiles', () => {
  /** Width and height of a PNG, read from its IHDR chunk. */
  const pngSize = (buf) => ({ signature: buf.subarray(1, 4).toString('latin1'), width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) });

  test('favicon.svg is the tiles on Kem Sữa; the PNG icons have the sizes the pages promise', async ({ request, page }) => {
    const svg = await (await request.get('favicon.svg')).text();
    expect(svg).toContain('viewBox="0 0 512 512"');
    expect(svg.toLowerCase()).toContain('#f6eedf'); // the ground, so the dark tiles read on a dark tab bar too
    expect(svg.match(/#bd894d/gi)).toHaveLength(2); // the O tile and the heart tile
    expect(svg).not.toMatch(/<text|<image|<script/i);
    for (const [file, size] of [['favicon-32.png', 32], ['apple-touch-icon.png', 180]]) {
      const res = await request.get(file);
      expect(res.headers()['content-type'], file).toBe('image/png');
      expect(pngSize(await res.body()), file).toEqual({ signature: 'PNG', width: size, height: size });
    }
    await page.goto('index.html');
    await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveAttribute('href', 'favicon.svg');
    await expect(page.locator('link[rel="icon"][sizes="32x32"]')).toHaveAttribute('href', 'favicon-32.png');
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', 'apple-touch-icon.png');
  });

  test('the share image is a 1200 x 630 PNG, as its Open Graph tags say', async ({ request, page }) => {
    const res = await request.get('assets/og.png');
    expect(pngSize(await res.body())).toEqual({ signature: 'PNG', width: 1200, height: 630 });
    await page.goto('index.html');
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', `${BASE_URL}assets/og.png`);
    await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute('content', '1200');
    await expect(page.locator('meta[property="og:image:height"]')).toHaveAttribute('content', '630');
  });
});

test.describe('Structured data (schema.org) for crawlers', () => {
  test('the home page describes the café as "Xô Đây" with what data/site.json says, and no other page repeats it (the menu page has the menu instead)', async ({ page }) => {
    await page.goto('index.html');
    const blocks = page.locator('script[type="application/ld+json"]');
    await expect(blocks).toHaveCount(1);
    const ld = JSON.parse(await blocks.textContent());
    const d = await site();
    expect(ld).toEqual({
      '@context': 'https://schema.org',
      '@type': 'CafeOrCoffeeShop',
      name: NAME,
      slogan: 'Ai gọi Xô đó, có Xô đây.',
      url: BASE_URL,
      image: `${BASE_URL}assets/og.png`,
      address: { '@type': 'PostalAddress', streetAddress: '93 Marina, Ecopark', addressLocality: 'Văn Giang, Hưng Yên', addressCountry: 'VN' },
      openingHours: 'Mo-Su 07:00-23:00',
      telephone: '0393062124',
      hasMap: d.contact.mapsLink,
      hasMenu: `${BASE_URL}thuc-don.html`,
    });
    for (const p of ALL.filter((x) => x.file !== 'index.html')) {
      await page.goto(p.file);
      const kinds = await page.$$eval('script[type="application/ld+json"]', (l) => l.map((s) => JSON.parse(s.textContent)['@type']));
      expect(kinds, p.file).toEqual(/thuc-don/.test(p.file) ? ['Menu'] : []);
    }
  });

  // boundary values of contact.phone: the placeholder, one digit short, a real number, a number with a country code
  for (const [phone, telephone] of [
    ['[SỐ ĐIỆN THOẠI]', undefined],
    ['0912 345', undefined],
    ['0912 345 678', '0912345678'],
    ['+84 912 345 678', '+84912345678'],
  ]) {
    test(`unit: contact.phone "${phone}" -> telephone ${telephone ?? 'left out'}`, async () => {
      const d = await site();
      d.contact.phone = phone;
      expect(businessJsonLd(d).telephone).toBe(telephone);
    });
  }

  test('unit: the block follows the data (name, hours, address) and cannot break out of its script element', async () => {
    const d = await site();
    d.site.name = 'Quán </script><script>alert(1)</script> & Bạn';
    d.contact.openFrom = '06:30';
    d.contact.openTo = '22:00';
    const ld = businessJsonLd(d);
    expect(ld.name).toBe(d.site.name);
    expect(ld.openingHours).toBe('Mo-Su 06:30-22:00');
    const html = layout(context(d, {}), { key: 'home', file: 'index.html', title: 'Trang chủ', description: 'x', jsonLd: [ld] }, '');
    expect(html).not.toContain('</script><script>alert(1)');
    const block = html.match(/<script type="application\/ld\+json">([^<]*)<\/script>/)[1];
    expect(JSON.parse(block).name).toBe(d.site.name);
  });
});

test.describe('Drawings for a screen: smooth tones, no printed dots', () => {
  // measured 2026-12-25: with dots 0.017 to 0.063, smooth 0.002 to 0.010
  for (const name of ['mat-tien-1160', 'mat-tien-ngay-660', 'ban-toi-920', 'san-toi-1280']) {
    test(`${name}: no field of dots`, async () => {
      expect(await dotShare(path.join(root, 'src', 'art', `${name}.webp`))).toBeLessThan(0.013);
    });
  }
  test('the measure itself tells dots from tones (a drawn field of dots, the same field as one tone)', async () => {
    const dots = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="#F6EEDF"/>${[...Array(2500)].map((_, i) => `<circle cx="${(i % 50) * 6 + 3.5}" cy="${Math.floor(i / 50) * 6 + 3.5}" r="1.5" fill="#2B1D16"/>`).join('')}</svg>`;
    const tone = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="#F6EEDF"/><rect width="300" height="300" fill="#2B1D16" fill-opacity=".2"/></svg>';
    expect(await dotShare(Buffer.from(dots))).toBeGreaterThan(0.013);
    expect(await dotShare(Buffer.from(tone))).toBe(0);
  });
  test('the counter under the dishes is a drawing without dots and without anything loaded from outside', async () => {
    const svg = await readFile(path.join(dist, 'assets', 'art', 'quay-rong.svg'), 'utf8');
    expect(svg).toContain('linearGradient');
    expect(svg).not.toMatch(/<image|<script|href=|<circle/i);
    expect((svg.match(/a[\d.]+,[\d.]+ 0 1 1/g) || []).length).toBe(0); // the arcs of which every dot was made
  });
});
