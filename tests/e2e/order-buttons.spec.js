import { cp, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test, expect, PAGES, CHAT, ORDERING_SHIPPED, AT_ORDERING } from './fixtures.js';
import { root, serveBuild, buildWith, removeBuild } from './endpoint-helpers.js';
import { refuseOtherOrigins } from '../fonts-route.mjs';
import { ORDERING_URL, ordersOnWeb, webOrder, zaloChat, zaloWords } from '../../src/templates/lib.mjs';

/*
 * The delivery order buttons, and the build that decides them: scripts/build.mjs ships the web ordering page
 * (prebuilt/dat-mon/ -> dat-mon/) first and sets data.orderingPage only when it did. ISTQB techniques:
 * - decision table of three conditions: ordering page shipped or not x zalo.chatUrl set or empty x place (the header
 *   of every page, the home hero, the delivery band, the menu callout, the footer) -> "Đặt giao" to dat-mon/ in the
 *   same tab, with a Zalo chat link beside it in the hero, the band and the callout and one in every footer; the same
 *   web buttons with the Zalo links left out or as plain text while chatUrl is empty; or, without the page, the Zalo
 *   chat buttons of the site before it; and the home and menu descriptions name the web, or keep the Zalo text;
 * - equivalence partitions of the build: the published one (dist/, with prebuilt/dat-mon/), one with no ordering page
 *   (a copy of the sources without prebuilt/, as a clone was before the page was committed) and one that ships the
 *   page from data whose zalo.chatUrl is empty;
 * - boundary values: the descriptions' length (160 characters; 155 and 120 for the home page's ordering sentence) and
 *   the 44 px tap targets of the Zalo lines;
 * - error guessing: data/site.json asking for the web buttons in a build without the page, a template calling
 *   webOrder() without it, a flag that is only truthy, a label with markup, a link with an empty address, a button
 *   in the band that leads back to the band;
 * - security: the web button is a relative same-site link (no new tab, no rel), every Zalo link opens in a new tab with
 *   rel="noopener noreferrer", nothing links to the Mini App, and the link check passes on both builds.
 */

const dist = path.join(root, 'dist');
const DATA = JSON.parse(await readFile(path.join(root, 'data', 'site.json'), 'utf8'));
const htmlOf = async (dir) => (await readdir(dir)).filter((f) => f.endsWith('.html')).sort();
const exists = (p) => stat(p).then(() => true, () => false);
/** The <a> tags of a page that link to the ordering page, and those that open the shop's Zalo chat. */
const orderLinks = (html) => [...html.matchAll(/<a\b[^>]*href="dat-mon\/"[^>]*>/g)].map((m) => m[0]);
const chatLinks = (html) => [...html.matchAll(new RegExp(`<a\\b[^>]*href="${CHAT}"[^>]*>`, 'g'))].map((m) => m[0]);
const navOf = (html) => html.match(/<nav class="nav"[\s\S]*?<\/nav>/)[0];
const footerOf = (html) => html.match(/<footer class="site-footer">[\s\S]*?<\/footer>/)[0];
/** The footer's Zalo line once zalo.chatUrl is set: the shop's chat, in a new tab. */
const FOOTER_ZALO = `<a href="${CHAT}" target="_blank" rel="noopener noreferrer">Zalo: ${DATA.zalo.accountName}</a>`;
/**
 * The Zalo chat buttons of a build without the ordering page, written out here and not taken from zaloChat(): the
 * expected markup must not come from the function under test, or a change inside it would move both sides of the
 * comparison. CHAT is the chat address the tests expect (fixtures.js), not the one the templates read.
 */
const CHAT_ICON = '<svg class="icon" aria-hidden="true" focusable="false"><use href="#i-chat"/></svg>';
const ZALO_BUTTON = {
  header: `<a class="btn btn--primary" href="${CHAT}" target="_blank" rel="noopener noreferrer">${CHAT_ICON}<span>Đặt giao qua Zalo</span></a>`,
  band: `<a class="btn btn--butter" href="${CHAT}" target="_blank" rel="noopener noreferrer"><span>Nhắn Xô đặt giao</span></a>`,
  callout: `<a class="btn btn--primary" href="${CHAT}" target="_blank" rel="noopener noreferrer">${CHAT_ICON}<span>Nhắn Xô đặt giao</span></a>`,
};
/** A page's description as search results and link previews read it: the meta description, og: and twitter:. */
const descsOf = (html) =>
  ['name="description"', 'property="og:description"', 'name="twitter:description"'].map((attr) => html.match(new RegExp(`<meta ${attr} content="([^"]*)">`))?.[1]);
/**
 * The home and menu descriptions of each build, word for word. The build with the ordering page names the web as well
 * as Zalo; the one without it keeps the earlier Zalo text.
 */
const DESCRIPTIONS = {
  web: {
    'index.html': 'Xô Đây: quán cà phê pha chậm ở 93 Marina, Ecopark. Bạn gọi, Xô đây. Tìm là thấy em, gọi là có món. Đặt giao trên web hoặc nhắn Zalo.',
    'thuc-don.html': 'Thực đơn Xô Đây: cà phê phin của Boss, trà và cây của Em Ngơ, bánh và giờ chiều của Em Ngả. Tìm món, lọc theo nhóm, đặt giao trên web hoặc nhắn Zalo.',
  },
  zalo: {
    'index.html': 'Xô Đây: quán cà phê pha chậm ở 93 Marina, Ecopark. Bạn gọi, Xô đây. Tìm là thấy em, gọi là có món; ghé vào, ngồi xuống, có em lo. Gọi món qua Zalo.',
    'thuc-don.html': 'Thực đơn Xô Đây: cà phê phin của Boss, trà và cây của Em Ngơ, bánh và giờ chiều của Em Ngả. Tìm món, lọc theo nhóm, gọi qua Zalo.',
  },
};
/** A text's length as a reader counts it: characters, not UTF-16 units, in the composed form. */
const chars = (s) => [...s.normalize('NFC')].length;
/**
 * Checks the home and menu descriptions of the build in dir against DESCRIPTIONS[kind]; og: and twitter: must repeat
 * them. Boundary values of the length: a search result shows about 155 to 160 characters on a desktop and about 120 on
 * a phone, so no description is longer than 160; and the home page's ordering sentence, the one thing the web build
 * adds, is not the part that gets cut: the text ends within 155 and "Đặt giao trên web" within 120.
 */
async function expectDescriptions(dir, kind) {
  for (const [f, text] of Object.entries(DESCRIPTIONS[kind])) {
    const descs = descsOf(await readFile(path.join(dir, f), 'utf8'));
    expect(descs[0], `${f}: meta description`).toBe(text);
    expect(chars(descs[0]), `${f}: "${descs[0]}"`).toBeLessThanOrEqual(160);
    expect(descs, `${f}: og: and twitter: repeat the meta description`).toEqual([descs[0], descs[0], descs[0]]);
    if (kind === 'zalo') expect(descs[0], f).not.toContain('trên web');
  }
  if (kind === 'web') {
    const home = descsOf(await readFile(path.join(dir, 'index.html'), 'utf8'))[0];
    expect(chars(home)).toBeLessThanOrEqual(155);
    expect(chars(home.slice(0, home.indexOf('Đặt giao trên web') + 'Đặt giao trên web'.length))).toBeLessThanOrEqual(120);
  }
}

/**
 * Builds the site from a copy of its sources with no prebuilt/ folder, so there is no ordering page to ship.
 * dataPatch, if given, changes data/site.json for this build only.
 */
async function buildWithoutOrderingPage(tmp, name, dataPatch) {
  const src = path.join(tmp, name);
  for (const d of ['scripts', 'src', 'data']) await cp(path.join(root, d), path.join(src, d), { recursive: true });
  if (dataPatch) await writeFile(path.join(src, 'data', 'site.json'), JSON.stringify(dataPatch(structuredClone(DATA))));
  const out = path.join(src, 'dist');
  const env = { ...process.env, DIST_DIR: out };
  for (const k of ['DAT_MON_DIR', 'DAT_MON_ALLOW_LOOPBACK', 'SITE_DATA']) delete env[k];
  const r = spawnSync(process.execPath, [path.join(src, 'scripts', 'build.mjs')], { env, encoding: 'utf8' });
  return { src, out, status: r.status, stdout: r.stdout, stderr: r.stderr };
}

test.describe('The order buttons in a build that ships the ordering page (dist/)', () => {
  test.beforeEach(() => {
    test.skip(!ORDERING_SHIPPED, 'no ordering page in this build: the describe below tests its Zalo buttons');
  });

  test('only the order buttons link to dat-mon/: the header of every page, the home hero and band, the menu callout', async () => {
    const files = await htmlOf(dist);
    expect(files).toEqual([...PAGES.map((p) => p.file), '404.html'].sort());
    const count = { 'index.html': 3, 'thuc-don.html': 2 };
    for (const f of files) {
      const html = await readFile(path.join(dist, f), 'utf8');
      const links = orderLinks(html);
      expect(links, f).toHaveLength(count[f] ?? 1);
      expect(orderLinks(navOf(html)), `${f}: the header`).toHaveLength(1);
      // a page of the site: the same tab, so no target and no rel
      for (const a of links) expect(a, f).not.toMatch(/\starget=|\srel=/);
      // the Zalo chat still opens in a new tab, and nothing links to the Mini App
      for (const a of chatLinks(html)) expect(a, f).toMatch(/target="_blank" rel="noopener noreferrer"/);
      expect(html, f).not.toContain('zalo.me/s/');
      expect(html, f).not.toContain('Đặt giao qua Zalo');
      // the header leads to the web page, so the footer keeps the chat one tap away on every page, 404.html included
      expect(chatLinks(footerOf(html)), `${f}: the footer`).toHaveLength(1);
      expect(footerOf(html), f).toContain(FOOTER_ZALO);
    }
    // the home page keeps one Zalo chat link in the hero's line and one in the band
    const home = await readFile(path.join(dist, 'index.html'), 'utf8');
    expect(chatLinks(home.match(/<section class="hero">[\s\S]*?<\/section>/)[0])).toHaveLength(1);
    expect(chatLinks(home.match(/<section class="band qr-band"[\s\S]*?<\/section>/)[0])).toHaveLength(1);
  });

  test('the home and menu descriptions (meta, og:, twitter:) name ordering on the web as well as Zalo', async () => {
    await expectDescriptions(dist, 'web');
  });

  test('the menu callout: "Muốn uống ở nhà? Để Xô mang tới", the counter at the shop; at home the web button and, under it, the Zalo line', async ({ page, context, baseURL }) => {
    // the ordering system is never called from the site's tests: requests to any other origin (another port of this
    // machine included) are refused
    await refuseOtherOrigins(context, baseURL);
    await page.goto('thuc-don.html');
    const callout = page.locator('aside.callout');
    await expect(callout.locator('h2')).toHaveText('Muốn uống ở nhà? Để Xô mang tới');
    await expect(callout.locator('.callout__body p')).toHaveText('Ở quán thì gọi món ở quầy; ở nhà, bạn đặt trên web hoặc nhắn Zalo là các em mang tới.');
    // the text offers the web or Zalo, and the callout has a link for each: the button, and the hero's quiet line under it
    await expect(callout.getByRole('link')).toHaveText(['Đặt giao', 'nhắn Zalo cho Xô']);
    const order = callout.getByRole('link', { name: 'Đặt giao' });
    await expect(order).toHaveAttribute('href', 'dat-mon/');
    expect(await order.getAttribute('target')).toBeNull();
    expect((await order.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await expect(callout.locator('.callout__zalo')).toHaveText('Hoặc nhắn Zalo cho Xô');
    const chat = callout.locator('.callout__zalo').getByRole('link');
    await expect(chat).toHaveAttribute('href', CHAT);
    await expect(chat).toHaveAttribute('target', '_blank');
    await expect(chat).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(callout.locator(`a[href="${CHAT}"]`)).toHaveCount(1);
    // a 44 px target of its own, under the button
    const [button, line] = [await order.boundingBox(), await chat.boundingBox()];
    expect(line.height).toBeGreaterThanOrEqual(44);
    expect(line.y).toBeGreaterThanOrEqual(button.y + button.height - 0.5);
    expect(await chat.evaluate((a) => getComputedStyle(a).textDecorationLine)).toBe('underline');
    await order.click();
    await expect(page).toHaveURL(AT_ORDERING);
  });

  // Boundary value of the tap target on a 360 px phone, where the callout is one column: the button fills it and the
  // Zalo line sits centred under it. Error guessing: the added line makes the page wider than the screen.
  test('the menu callout on a 360 px phone: a full-width button, the Zalo link a 44 px target under it, no sideways scroll', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('thuc-don.html');
    await page.evaluate(() => document.fonts.ready);
    const callout = page.locator('aside.callout');
    await callout.scrollIntoViewIfNeeded();
    const [box, button, line] = await Promise.all([callout, callout.getByRole('link', { name: 'Đặt giao' }), callout.locator('.callout__zalo a')].map((l) => l.boundingBox()));
    expect(button.height).toBeGreaterThanOrEqual(44);
    expect(Math.round(button.width)).toBeGreaterThanOrEqual(Math.round(box.width) - 52); // the callout's width less its padding and border
    expect(line.height).toBeGreaterThanOrEqual(44);
    expect(line.y).toBeGreaterThanOrEqual(button.y + button.height - 0.5);
    expect(line.y + line.height).toBeLessThanOrEqual(box.y + box.height);
    expect(line.x).toBeGreaterThanOrEqual(box.x);
    expect(line.x + line.width).toBeLessThanOrEqual(box.x + box.width);
    const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    expect(m.sw).toBeLessThanOrEqual(m.cw);
  });

  test('the menu page keeps three Zalo chat links: in its empty-search text, under the callout button and in the footer', async () => {
    const html = await readFile(path.join(dist, 'thuc-don.html'), 'utf8');
    expect(chatLinks(html)).toHaveLength(3);
    expect(chatLinks(html.match(/<aside class="callout"[\s\S]*?<\/aside>/)[0])).toHaveLength(1);
    expect(chatLinks(html.match(/<div class="empty" data-empty hidden>[\s\S]*?<\/div>/)[0])).toHaveLength(1);
  });
});

// The decision table's third condition, in a build that ships the ordering page: zalo.chatUrl set (the describe above)
// or empty (here; the README keeps it as a supported state). Empty -> the web buttons stay, and every Zalo link is
// left out or becomes plain text. Error guessing: a link with an empty address (the hero's line printed anyway), a
// "Nhắn Zalo cho Xô" button in the band that leads back to the band it sits in; the link check passes on both.
test.describe('The order buttons in a build that ships the ordering page while zalo.chatUrl is empty', () => {
  let b;
  test.beforeAll(async () => {
    b = await buildWith((d) => {
      d.zalo.chatUrl = '';
      return d;
    });
  });
  test.afterAll(() => removeBuild(b));
  test.beforeEach(async () => {
    expect(b.status, b.stderr).toBe(0);
    test.skip(!(await exists(path.join(b.dir, 'dat-mon', 'index.html'))), 'no ordering page to ship: the describe below tests the Zalo buttons of such a build');
  });

  test('every page: the header still leads to dat-mon/, no link has an empty address, nothing links to Zalo, and the link check passes', async () => {
    const check = spawnSync(process.execPath, [path.join(root, 'scripts', 'check-links.mjs'), b.dir], { encoding: 'utf8' });
    expect(check.status, check.stderr).toBe(0);
    const files = await htmlOf(b.dir);
    expect(files).toEqual([...PAGES.map((p) => p.file), '404.html'].sort());
    for (const f of files) {
      const html = await readFile(path.join(b.dir, f), 'utf8');
      expect(orderLinks(navOf(html)), `${f}: the header`).toHaveLength(1);
      expect(html, f).not.toMatch(/\shref=""/);
      expect(html, f).not.toMatch(/<a\b[^>]*href="[^"]*zalo\.me/);
      // the footer names the Zalo account as plain text
      expect(footerOf(html), f).toContain(`<br>Zalo: ${DATA.zalo.accountName}<br>`);
      expect(footerOf(html), f).not.toMatch(/<a\b[^>]*>Zalo:/);
    }
    const home = await readFile(path.join(b.dir, 'index.html'), 'utf8');
    expect(home).not.toContain('hero__zalo');
    expect(orderLinks(home)).toHaveLength(3);
    const menu = await readFile(path.join(b.dir, 'thuc-don.html'), 'utf8');
    expect(menu).not.toContain('callout__zalo');
    expect(menu).toContain('<p data-empty-text>Chưa thấy món nào khớp. Bạn thử gõ ngắn hơn, hoặc nhắn Zalo hỏi các em nhé.</p>');
  });

  test('in the browser: no Zalo line in the hero; the band has "Đặt giao" beside the plain "Zalo: <number>"; the callout has the web button alone', async ({ page, context, baseURL }) => {
    await refuseOtherOrigins(context, baseURL);
    await serveBuild(page, b.dir);
    await page.goto('index.html');
    await expect(page.locator('.site-header .nav > a.btn')).toHaveText('Đặt giao');
    await expect(page.locator('.hero__actions a')).toHaveText(['Đặt giao', 'Chỉ đường tới Xô']);
    await expect(page.locator('.hero__zalo')).toHaveCount(0);
    const band = page.locator('#dat-giao');
    // one link, the web button; beside it, on the same row, the account's name as text
    await expect(band.getByRole('link')).toHaveText(['Đặt giao']);
    await expect(band.getByRole('link')).toHaveAttribute('href', 'dat-mon/');
    const name = band.locator('.qr-band__actions .qr-band__chat');
    await expect(name).toHaveText(`Zalo: ${DATA.zalo.accountName}`);
    await expect(name.locator('a')).toHaveCount(0);
    const [button, text] = [await band.getByRole('link').boundingBox(), await name.boundingBox()];
    expect(text.x).toBeGreaterThanOrEqual(button.x + button.width);
    expect(text.y).toBeGreaterThanOrEqual(button.y);
    expect(text.y + text.height).toBeLessThanOrEqual(button.y + button.height);
    // no button that leads back to the band it sits in, no empty address, no Zalo link anywhere on the page
    await expect(band.locator('a[href*="#dat-giao"]')).toHaveCount(0);
    await expect(page.locator('a[href=""]')).toHaveCount(0);
    await expect(page.locator('a[href*="zalo.me"]')).toHaveCount(0);
    await expect(page.locator('.site-footer')).toContainText(`Zalo: ${DATA.zalo.accountName}`);
    await expect(page.locator('.site-footer .footer__col p a')).toHaveCount(1); // the phone number alone

    await page.goto('thuc-don.html');
    const callout = page.locator('aside.callout');
    await expect(callout.getByRole('link')).toHaveText(['Đặt giao']);
    await expect(callout.locator('.callout__zalo')).toHaveCount(0);
    await page.getByLabel('Tìm món').fill('khong co mon nay');
    await expect(page.locator('[data-empty]')).toBeVisible();
    await expect(page.locator('[data-empty] p')).toHaveText('Chưa thấy món nào khớp. Bạn thử gõ ngắn hơn, hoặc nhắn Zalo hỏi các em nhé.');
    await expect(page.locator('[data-empty] a')).toHaveCount(0);
    await expect(page.locator('a[href=""]')).toHaveCount(0);
    await expect(page.locator('a[href*="zalo.me"]')).toHaveCount(0);
  });
});

// Equivalence partition "a search that finds no dish": the text tells the customer to message Zalo, so "nhắn Zalo" is
// the link to the chat (the same in both builds, as the footer's line).
test.describe("The menu's empty search", () => {
  test('"…hoặc nhắn Zalo hỏi các em nhé": "nhắn Zalo" opens the shop\'s chat in a new tab', async ({ page, context, baseURL }) => {
    await refuseOtherOrigins(context, baseURL);
    await page.goto('thuc-don.html');
    const empty = page.locator('[data-empty]');
    await expect(empty).toBeHidden();
    await page.getByLabel('Tìm món').fill('khong co mon nay');
    await expect(empty).toBeVisible();
    await expect(empty.locator('p')).toHaveText('Chưa thấy món nào khớp. Bạn thử gõ ngắn hơn, hoặc nhắn Zalo hỏi các em nhé.');
    const chat = empty.getByRole('link');
    await expect(chat).toHaveText('nhắn Zalo');
    await expect(chat).toHaveAttribute('href', CHAT);
    await expect(chat).toHaveAttribute('target', '_blank');
    await expect(chat).toHaveAttribute('rel', 'noopener noreferrer');
    // a link inside a sentence: told apart from the text by its underline, not by colour alone
    expect(await chat.evaluate((a) => getComputedStyle(a).textDecorationLine)).toBe('underline');
  });
});

test.describe('The order buttons in a build without the ordering page (a copy of the sources, no prebuilt/)', () => {
  let tmp;
  let b;
  test.beforeAll(async () => {
    tmp = await mkdtemp(path.join(tmpdir(), 'xoday-order-buttons-'));
    b = await buildWithoutOrderingPage(tmp, 'plain');
  });
  test.afterAll(async () => {
    await rm(tmp, { recursive: true, force: true });
  });

  test('the build ships no ordering page, and its link check passes (nothing points at a missing dat-mon/)', async () => {
    expect(b.status, b.stderr).toBe(0);
    expect(b.stdout).not.toContain('ordering page');
    expect(await exists(path.join(b.out, 'dat-mon'))).toBe(false);
    const check = spawnSync(process.execPath, [path.join(b.src, 'scripts', 'check-links.mjs'), b.out], { encoding: 'utf8' });
    expect(check.status, check.stderr).toBe(0);
    expect(check.stdout).not.toContain('ordering page');
  });

  test("every page: no link to dat-mon/, and the header's button is today's Zalo chat button, exactly", async () => {
    const files = await htmlOf(b.out);
    expect(files).toEqual([...PAGES.map((p) => p.file), '404.html'].sort());
    for (const f of files) {
      const html = await readFile(path.join(b.out, f), 'utf8');
      expect(html, f).not.toContain('dat-mon');
      expect(html, f).not.toContain('class="hero__zalo"');
      expect(navOf(html), f).toContain(ZALO_BUTTON.header);
      for (const a of chatLinks(html)) expect(a, f).toMatch(/target="_blank" rel="noopener noreferrer"/);
      // the footer's Zalo line is the same link in both builds
      expect(chatLinks(footerOf(html)), `${f}: the footer`).toHaveLength(1);
      expect(footerOf(html), f).toContain(FOOTER_ZALO);
    }
    // the hero, the band and the callout keep their Zalo buttons, each compared with its markup written out above
    const home = await readFile(path.join(b.out, 'index.html'), 'utf8');
    expect(home).toContain(`<div class="hero__actions">\n        ${ZALO_BUTTON.header}\n`);
    expect(home).toContain(ZALO_BUTTON.band);
    const menu = await readFile(path.join(b.out, 'thuc-don.html'), 'utf8');
    expect(menu).toContain(ZALO_BUTTON.callout);
    // the callout's button is the Zalo chat itself here, so no second Zalo line under it; with the header's button, the
    // empty-search text and the footer the menu page has four chat links
    expect(menu).not.toContain('callout__zalo');
    expect(menu).not.toContain('callout__actions');
    expect(chatLinks(menu)).toHaveLength(4);
  });

  test("the home and menu descriptions keep today's Zalo wording and say nothing of the web", async () => {
    expect(b.status, b.stderr).toBe(0);
    await expectDescriptions(b.out, 'zalo');
  });

  test('in the browser: the home hero and band and the menu callout say Zalo, and open the chat in a new tab', async ({ page }) => {
    await serveBuild(page, b.out);
    await page.goto('index.html');
    await expect(page.locator('.site-header .nav > a.btn')).toHaveText('Đặt giao qua Zalo');
    const hero = page.locator('.hero__actions a');
    await expect(hero).toHaveText(['Đặt giao qua Zalo', 'Chỉ đường tới Xô']);
    await expect(page.locator('.hero__zalo')).toHaveCount(0);
    const band = page.locator('#dat-giao');
    expect(await band.locator('h2').innerText()).toBe('Món của bạn đây.\nNhắn Zalo, em mang tới.');
    await expect(band.locator('p.lead')).toHaveText('Nhắn Zalo cho Xô món bạn muốn và chỗ giao, các em trả lời rồi mang tới. Ở quán thì bạn gọi món ở quầy như mọi khi.');
    await expect(band.getByRole('link')).toHaveText(['Nhắn Xô đặt giao']);
    const opensChat = async (a) => {
      await expect(a).toHaveAttribute('href', CHAT);
      await expect(a).toHaveAttribute('target', '_blank');
      await expect(a).toHaveAttribute('rel', 'noopener noreferrer');
    };
    for (const a of [page.locator('.site-header .nav > a.btn'), hero.first(), band.getByRole('link')]) await opensChat(a);
    await expect(page.locator('a[href*="dat-mon"]')).toHaveCount(0);

    await page.goto('thuc-don.html');
    const callout = page.locator('aside.callout');
    await expect(callout.locator('h2')).toHaveText('Muốn uống ở nhà? Nhắn Zalo cho Xô');
    await expect(callout.locator('p')).toHaveText('Ở quán thì gọi món ở quầy; ở nhà, nhắn Zalo là các em mang tới.');
    await expect(callout.getByRole('link')).toHaveText('Nhắn Xô đặt giao');
    await opensChat(callout.getByRole('link'));
    await expect(page.locator('a[href*="dat-mon"]')).toHaveCount(0);
  });

  test('error guessing: data/site.json cannot switch the web buttons on when the build has no page to ship', async () => {
    const forced = await buildWithoutOrderingPage(tmp, 'forced', (d) => ({ ...d, orderingPage: true }));
    expect(forced.status, forced.stderr).toBe(0);
    for (const f of await htmlOf(forced.out)) {
      const html = await readFile(path.join(forced.out, f), 'utf8');
      expect(html, f).not.toContain('dat-mon');
      expect(navOf(html), f).toContain(ZALO_BUTTON.header);
    }
  });
});

// The footer's Zalo line is the chat link every page keeps, whatever the header's button leads to. Equivalence
// partitions of the page (a page of the site, the 404 page two folders deep) x the screen (a phone, a desktop), with
// the boundary value of the tap target (44 px on a phone); state transition: a tap opens the chat in a new tab and
// leaves the site's page where it was. Security: the chat itself is never opened from a test (its request is refused).
test.describe('The footer keeps the Zalo chat one tap away on every page', () => {
  for (const [label, viewport, minHeight] of [
    ['a 360 px phone', { width: 360, height: 780 }, 44],
    ['a desktop', { width: 1440, height: 900 }, 24],
  ]) {
    test(`${label}: "Zalo: <number>" opens the shop's chat in a new tab, also from the 404 page two folders deep`, async ({ page, context, baseURL }) => {
      const refused = await refuseOtherOrigins(context, baseURL);
      await page.setViewportSize(viewport);
      for (const file of ['cau-chuyen.html', 'a/b/khong-co.html']) {
        await page.goto(file);
        const here = page.url();
        const footer = page.locator('.site-footer');
        const zalo = footer.getByRole('link', { name: `Zalo: ${DATA.zalo.accountName}`, exact: true });
        await expect(zalo, file).toHaveCount(1);
        await expect(zalo, file).toHaveAttribute('href', CHAT);
        await expect(zalo, file).toHaveAttribute('target', '_blank');
        await expect(zalo, file).toHaveAttribute('rel', 'noopener noreferrer');
        await expect(footer.locator(`a[href="${CHAT}"]`), file).toHaveCount(1);
        await zalo.scrollIntoViewIfNeeded();
        // a target of its own, under the phone number's: a tap on one never lands on the other
        const [call, chat] = [await footer.locator('a[href^="tel:"]').boundingBox(), await zalo.boundingBox()];
        expect(chat.height, file).toBeGreaterThanOrEqual(minHeight);
        expect(call.height, file).toBeGreaterThanOrEqual(minHeight);
        expect(chat.y, file).toBeGreaterThanOrEqual(call.y + call.height - 0.5);
        const [tab] = await Promise.all([context.waitForEvent('page'), zalo.click()]);
        expect(page.url(), file).toBe(here);
        await tab.close();
      }
      await expect.poll(() => refused).toContain(CHAT);
      expect(refused.filter((u) => u !== CHAT)).toEqual([]);
    });
  }
});

test.describe('webOrder() and ordersOnWeb() (src/templates/lib.mjs)', () => {
  test('webOrder: a same-tab link to dat-mon/ with the bag icon by default; the label is escaped', () => {
    const on = { ...DATA, orderingPage: true };
    expect(ORDERING_URL).toBe('dat-mon/');
    expect(webOrder(on, 'Đặt giao')).toBe(
      '<a class="btn btn--primary" href="dat-mon/"><svg class="icon" aria-hidden="true" focusable="false"><use href="#i-bag"/></svg><span>Đặt giao</span></a>',
    );
    expect(webOrder(on, 'Đặt giao', 'btn btn--butter', '')).toBe('<a class="btn btn--butter" href="dat-mon/"><span>Đặt giao</span></a>');
    expect(webOrder(on, '<b>"Đặt"</b>', 'btn', '')).toContain('<span>&lt;b&gt;&quot;Đặt&quot;&lt;/b&gt;</span>');
  });

  test('without the ordering page webOrder() stops the build; only orderingPage === true counts as shipped', () => {
    for (const value of [undefined, false, 'true', 1, null]) {
      const d = { ...DATA, orderingPage: value };
      expect(ordersOnWeb(d), String(value)).toBe(false);
      expect(() => webOrder(d, 'Đặt giao'), String(value)).toThrow(/ships no ordering page/);
    }
    expect(ordersOnWeb({ ...DATA, orderingPage: true })).toBe(true);
  });
});

// Decision table of the two Zalo helpers: zalo.chatUrl set or empty x a button (zaloChat) or words in a line
// (zaloWords). Every expected value is written out, so a change inside either helper fails here. Security: with an
// address the link always opens in a new tab with rel="noopener noreferrer"; without one there is never an empty href;
// and neither the label nor the address can carry markup into the page.
test.describe('zaloChat() and zaloWords() (src/templates/lib.mjs)', () => {
  const withChat = (chatUrl) => ({ ...DATA, zalo: { ...DATA.zalo, chatUrl } });

  test('with zalo.chatUrl: a button, or plain words, that opens the chat in a new tab', () => {
    const d = withChat(CHAT);
    expect(zaloChat(d, 'Đặt giao qua Zalo')).toBe(ZALO_BUTTON.header);
    expect(zaloChat(d, 'Nhắn Xô đặt giao', 'btn btn--butter', '')).toBe(ZALO_BUTTON.band);
    expect(zaloChat(d, 'Nhắn Xô đặt giao')).toBe(ZALO_BUTTON.callout);
    expect(zaloWords(d, 'nhắn Zalo cho Xô')).toBe(`<a href="${CHAT}" target="_blank" rel="noopener noreferrer">nhắn Zalo cho Xô</a>`);
    expect(zaloWords(d, `Zalo: ${DATA.zalo.accountName}`)).toBe(FOOTER_ZALO);
  });

  test('without zalo.chatUrl: the button leads to the delivery band in this tab and the words stay plain text', () => {
    const d = withChat('');
    expect(zaloChat(d, 'Đặt giao qua Zalo')).toBe(`<a class="btn btn--primary" href="index.html#dat-giao">${CHAT_ICON}<span>Đặt giao qua Zalo</span></a>`);
    expect(zaloChat(d, 'Nhắn Xô đặt giao', 'btn btn--butter', '')).toBe('<a class="btn btn--butter" href="index.html#dat-giao"><span>Nhắn Xô đặt giao</span></a>');
    expect(zaloWords(d, 'nhắn Zalo cho Xô')).toBe('nhắn Zalo cho Xô');
    for (const out of [zaloChat(d, 'x'), zaloWords(d, 'x')]) {
      expect(out).not.toContain('href=""');
      expect(out).not.toContain('target=');
    }
  });

  test('error guessing: markup in the label or in the address is escaped, with and without an address', () => {
    const label = '<b>"Zalo" & Xô</b>';
    const escaped = '&lt;b&gt;&quot;Zalo&quot; &amp; Xô&lt;/b&gt;';
    expect(zaloWords(withChat(''), label)).toBe(escaped);
    expect(zaloWords(withChat(CHAT), label)).toBe(`<a href="${CHAT}" target="_blank" rel="noopener noreferrer">${escaped}</a>`);
    expect(zaloChat(withChat(CHAT), label, 'btn', '')).toBe(`<a class="btn" href="${CHAT}" target="_blank" rel="noopener noreferrer"><span>${escaped}</span></a>`);
    const hostile = 'https://zalo.me/x"><script>alert(1)</script>';
    for (const out of [zaloChat(withChat(hostile), 'x'), zaloWords(withChat(hostile), 'x')]) {
      expect(out).toContain('href="https://zalo.me/x&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;"');
      expect(out).not.toContain('<script');
    }
  });
});
