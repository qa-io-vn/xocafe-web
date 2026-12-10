import { cp, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test, expect, ready, atPage, tapTarget, focusRing, rowsOf, PAGES, CHAT, ORDERING_SHIPPED, AT_ORDERING } from './fixtures.js';
import { root, serveBuild, buildWith, removeBuild } from './endpoint-helpers.js';
import { ORDERING_URL, ordersOnWeb, webOrder, zaloChat, zaloWords } from '../../src/templates/lib.mjs';

/*
 * The delivery order buttons, and the build that decides them: scripts/build.mjs ships the web ordering page
 * (prebuilt/dat-mon/ -> dat-mon/) first and sets data.orderingPage only when it did. ISTQB techniques:
 * - decision table of three conditions: ordering page shipped or not x zalo.chatUrl set or empty x place (the header
 *   of every page, the home hero, the delivery band, the menu callout, the footer) -> "Đặt giao" to dat-mon/ in the
 *   same tab, with a Zalo chat link beside it in the hero, the band and the callout, one under the order button of
 *   every page's phone menu and one in every footer; the same web buttons with the Zalo links left out or as plain
 *   text while chatUrl is empty; or, without the page, the Zalo chat buttons of the site before it; and the home and
 *   menu descriptions name the web, or keep the Zalo text;
 * - state transition: a page -> the ordering page -> Back -> the phone menu -> the Zalo chat (a customer who met the
 *   ordering page's closed counter, which has no link out, finds the chat without scrolling);
 * - equivalence partitions of the build: the published one (dist/, with prebuilt/dat-mon/), one with no ordering page
 *   (a copy of the sources without prebuilt/, as a clone was before the page was committed) and one that ships the
 *   page from data whose zalo.chatUrl is empty;
 * - boundary values: the descriptions' length (160 characters; 155 and 120 for the home page's ordering sentence), the
 *   44 px tap targets of the Zalo lines, and the screen widths at which the phone menu and the footer's 44 px targets
 *   begin (960 and 961 px);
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
/** The Zalo line under the phone menu's order button, in a build that ships the ordering page: the menu's last line. */
const NAV_ZALO = `</a>\n      <p class="nav__zalo">Hoặc <a href="${CHAT}" target="_blank" rel="noopener noreferrer">nhắn Zalo cho Xô</a></p>\n    </nav>`;
/** The middle of a box, left to right. */
const middle = (box) => box.x + box.width / 2;
/** The box of an element's words (not of the room the element leaves around them). */
const wordsBox = (locator) =>
  locator.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const { x, y, width, height } = range.getBoundingClientRect();
    return { x, y, width, height };
  });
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
      // the header's menu ends with the order button and, under it, the one Zalo line (shown in the phone menu): the
      // ordering page's closed counter has no link out, so the chat is one menu tap away on every page, 404.html too
      expect(chatLinks(navOf(html)), `${f}: the menu`).toHaveLength(1);
      expect(navOf(html), f).toContain(NAV_ZALO);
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

  test('the menu callout: "Muốn uống ở nhà? Để Xô mang tới", the counter at the shop; at home the web button and, under it, the Zalo line', async ({ page }) => {
    // the ordering system is never called from the site's tests: the context fixture refuses every other origin
    await page.setViewportSize({ width: 1440, height: 900 });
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
    // a 44 px target of its own, under the button (measured as a finger meets it: it reaches beyond the link's box)
    await ready(page);
    const target = await tapTarget(chat);
    const [button, line, words] = [await order.boundingBox(), await callout.locator('.callout__zalo').boundingBox(), await chat.boundingBox()];
    expect(target.height).toBeGreaterThanOrEqual(44);
    expect(target.top).toBeGreaterThanOrEqual(button.y + button.height - 0.5);
    expect(words.height, 'the link stays on one line, and its box stays around the words').toBeLessThan(32);
    expect(await chat.evaluate((a) => getComputedStyle(a).textDecorationLine)).toBe('underline');
    // checklist-based, against the design: beside the text, the button and the line form one column, the line centred
    // under the button (error guessing: the column's rule lost, so the line hangs to the left of a button it is wider than)
    expect(line.width, 'the line is wider than the button, so its place shows').toBeGreaterThan(button.width + 20);
    expect(Math.abs(middle(line) - middle(button)), 'the line is centred under the button').toBeLessThanOrEqual(1);
    expect(button.x, 'the buttons stand to the right of the text').toBeGreaterThanOrEqual((await callout.locator('.callout__body').boundingBox()).x + 300);
    // error guessing: the focus ring, drawn 6 px beyond the link's box, cuts into the button above (it did while the
    // link's own box was the 44 px target)
    const ring = await focusRing(page, chat);
    expect(ring.bottom - ring.top, 'a ring is drawn around the link').toBeGreaterThan(words.height + 6);
    const buttonNow = await order.boundingBox();
    expect(ring.top).toBeGreaterThanOrEqual(buttonNow.y + buttonNow.height);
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
    const chat = callout.locator('.callout__zalo a');
    const target = await tapTarget(chat); // scrolls the link to the middle of the screen
    const [box, button, line] = await Promise.all([callout, callout.getByRole('link', { name: 'Đặt giao' }), chat].map((l) => l.boundingBox()));
    expect(button.height).toBeGreaterThanOrEqual(44);
    expect(Math.round(button.width)).toBeGreaterThanOrEqual(Math.round(box.width) - 52); // the callout's width less its padding and border
    expect(target.height).toBeGreaterThanOrEqual(44);
    expect(target.top).toBeGreaterThanOrEqual(button.y + button.height - 0.5);
    expect(target.bottom).toBeLessThanOrEqual(box.y + box.height);
    expect(line.x).toBeGreaterThanOrEqual(box.x);
    expect(line.x + line.width).toBeLessThanOrEqual(box.x + box.width);
    const words = await wordsBox(callout.locator('.callout__zalo'));
    expect(Math.abs(middle(words) - middle(button)), 'the line is centred under the button').toBeLessThanOrEqual(1);
    const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    expect(m.sw).toBeLessThanOrEqual(m.cw);
    // the focus ring stays under the button and inside the callout
    const ring = await focusRing(page, chat);
    const [boxNow, buttonNow] = [await callout.boundingBox(), await callout.getByRole('link', { name: 'Đặt giao' }).boundingBox()];
    expect(ring.top).toBeGreaterThanOrEqual(buttonNow.y + buttonNow.height);
    expect(ring.bottom).toBeLessThanOrEqual(boxNow.y + boxNow.height);
  });

  test('the menu page keeps four Zalo chat links: under the phone menu\'s order button, in its empty-search text, under the callout button and in the footer', async () => {
    const html = await readFile(path.join(dist, 'thuc-don.html'), 'utf8');
    expect(chatLinks(html)).toHaveLength(4);
    expect(chatLinks(navOf(html))).toHaveLength(1);
    expect(chatLinks(html.match(/<aside class="callout"[\s\S]*?<\/aside>/)[0])).toHaveLength(1);
    expect(chatLinks(html.match(/<div class="empty" data-empty hidden>[\s\S]*?<\/div>/)[0])).toHaveLength(1);
    expect(chatLinks(footerOf(html))).toHaveLength(1);
  });
});

// The ordering page takes orders only while the counter is open, and its closed screen (the ordering page's own, in
// another repository) has no link out: a customer who comes Back from it landed on a page whose nearest Zalo link was
// the footer's, 2,000 px and more below the first screen on eight of the nine pages. So the phone menu, one tap away at
// the top of every page, has the chat under its order button.
// - Equivalence partitions of the page (each of the 8 pages, and the 404 page two folders deep) on a 360 x 640 phone.
// - Boundary values of the screen's width: the phone menu ends at 960 px, so the line shows at 960 and is gone at 961
//   and 1440 px, where the bar has no room for it and the footer keeps the chat.
// - State transition: a page -> the phone menu's "Đặt giao" -> the ordering page -> Back -> the page, at its top ->
//   the menu -> "nhắn Zalo cho Xô" -> the chat in a new tab, the page where it was.
// - Security: the chat is never opened from a test (the context fixture refuses the request and lists it), and the
//   ordering page's closed screen is not faked here: what the ordering page shows is its own repository's to test.
test.describe('The phone menu keeps the Zalo chat under its order button (a build that ships the ordering page)', () => {
  test.beforeEach(() => {
    test.skip(!ORDERING_SHIPPED, 'no ordering page in this build: the header button is the Zalo chat itself');
  });
  const PHONE = { width: 360, height: 640 };
  const openMenu = async (page) => {
    await page.locator('.nav-toggle').click();
    await expect(page.locator('#site-nav')).toBeVisible();
  };

  test('every page at 360 x 640: "Hoặc nhắn Zalo cho Xô" under the order button, in view with it, a 44 px target that opens the chat in a new tab', async ({ page }) => {
    await page.setViewportSize(PHONE);
    for (const file of [...PAGES.map((p) => p.file), 'a/b/khong-co.html']) {
      await page.goto(file);
      await ready(page);
      const line = page.locator('#site-nav .nav__zalo');
      await expect(line, `${file}: hidden while the menu is closed`).toBeHidden();
      await openMenu(page);
      await expect(line, file).toHaveText('Hoặc nhắn Zalo cho Xô');
      const chat = line.getByRole('link');
      await expect(chat, file).toHaveText('nhắn Zalo cho Xô');
      await expect(chat, file).toHaveAttribute('href', CHAT);
      await expect(chat, file).toHaveAttribute('target', '_blank');
      await expect(chat, file).toHaveAttribute('rel', 'noopener noreferrer');
      // the menu's last two things, both whole on the first screen with nothing to scroll
      const order = page.locator('.site-header .nav > a.btn');
      await expect(order, file).toBeInViewport({ ratio: 1 });
      await expect(chat, file).toBeInViewport({ ratio: 1 });
      expect(await page.locator('#site-nav').evaluate((n) => n.scrollHeight - n.clientHeight), `${file}: the menu does not scroll`).toBe(0);
      expect(await page.evaluate(() => [window.scrollY, document.documentElement.scrollWidth - document.documentElement.clientWidth]), `${file}: the page did not move, and is no wider than the screen`).toEqual([0, 0]);
      const target = await tapTarget(chat);
      const [button, words] = [await order.boundingBox(), await wordsBox(line)];
      expect(target.height, file).toBeGreaterThanOrEqual(44);
      expect(target.top, `${file}: under the order button`).toBeGreaterThanOrEqual(button.y + button.height);
      expect(target.bottom, `${file}: on the screen`).toBeLessThanOrEqual(PHONE.height);
      expect(Math.abs(middle(words) - middle(button)), `${file}: centred under the button`).toBeLessThanOrEqual(1);
      expect(await chat.evaluate((a) => getComputedStyle(a).textDecorationLine), file).toBe('underline');
    }
  });

  test('boundary values of the width: the line shows in the phone menu at 960 px, and not in the bar at 961 and 1440 px', async ({ page }) => {
    for (const [width, phoneMenu] of [[960, true], [961, false], [1440, false]]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('cau-chuyen.html');
      await ready(page);
      const line = page.locator('#site-nav .nav__zalo');
      await expect(page.locator('.nav-toggle'), `${width} px`).toBeVisible({ visible: phoneMenu });
      if (phoneMenu) {
        await openMenu(page);
        await expect(line, `${width} px`).toBeVisible();
        expect((await tapTarget(line.getByRole('link'))).height, `${width} px`).toBeGreaterThanOrEqual(44);
      } else {
        // the bar: the order button alone; the line takes no room and no keyboard stop
        await expect(page.locator('.site-header .nav > a.btn'), `${width} px`).toBeVisible();
        await expect(line, `${width} px`).toBeHidden();
        expect(await line.evaluate((p) => getComputedStyle(p).display), `${width} px`).toBe('none');
        // the footer keeps the chat there
        await expect(page.locator('.site-footer').getByRole('link', { name: `Zalo: ${DATA.zalo.accountName}`, exact: true }), `${width} px`).toHaveCount(1);
      }
    }
  });

  for (const from of ['cau-chuyen.html', 'a/b/khong-co.html']) {
    test(`state transition from ${from}: "Đặt giao" -> the ordering page -> Back -> the menu -> the Zalo chat, without scrolling`, async ({ page, context, refused }) => {
      await page.setViewportSize(PHONE);
      await page.goto(from);
      await ready(page);
      const here = page.url();
      await openMenu(page);
      await page.locator('.site-header .nav > a.btn').click();
      await expect(page).toHaveURL(AT_ORDERING);
      await expect(page.locator('#root > *').first()).toBeAttached();
      await page.goBack();
      await expect(page).toHaveURL(here);
      await ready(page);
      // back at the top of the page, the menu closed: one tap opens it, and the chat is there on the first screen
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      const chat = page.locator('#site-nav .nav__zalo').getByRole('link');
      await expect(chat).toBeHidden();
      await openMenu(page);
      await expect(chat).toBeInViewport({ ratio: 1 });
      const [tab] = await Promise.all([context.waitForEvent('page'), chat.click()]);
      expect(page.url(), 'the page stays where it was').toBe(here);
      // the chat's request was refused and listed; only then is its tab closed (a tab closed while it loads can let a
      // held request go)
      await expect.poll(() => refused.filter((url) => url === CHAT)).toEqual([CHAT]);
      expect(refused.filter((url) => new URL(url).hostname.endsWith('zalo.me'))).toEqual([CHAT]);
      await tab.close();
    });
  }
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
      // no chat to link, so the phone menu ends with its order button: no line that would say "Zalo" and lead nowhere
      expect(html, f).not.toContain('nav__zalo');
      expect(navOf(html), f).toMatch(/<span>Đặt giao<\/span><\/a>\n {4}<\/nav>$/);
    }
    const home = await readFile(path.join(b.dir, 'index.html'), 'utf8');
    expect(home).not.toContain('hero__zalo');
    expect(orderLinks(home)).toHaveLength(3);
    const menu = await readFile(path.join(b.dir, 'thuc-don.html'), 'utf8');
    expect(menu).not.toContain('callout__zalo');
    expect(menu).toContain('<p data-empty-text>Chưa thấy món nào khớp. Bạn thử gõ ngắn hơn, hoặc nhắn Zalo hỏi các em nhé.</p>');
  });

  test('in the browser: no Zalo line in the hero; the band has "Đặt giao" beside the plain "Zalo: <number>"; the callout has the web button alone', async ({ page }) => {
    await serveBuild(page, b.dir);
    await page.goto('index.html');
    await expect(page.locator('.site-header .nav > a.btn')).toHaveText('Đặt giao');
    await expect(page.locator('.hero__actions a')).toHaveText(['Đặt giao', 'Chỉ đường tới Xô']);
    await expect(page.locator('.hero__zalo')).toHaveCount(0);
    await expect(page.locator('.nav__zalo')).toHaveCount(0);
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
  test('"…hoặc nhắn Zalo hỏi các em nhé": "nhắn Zalo" opens the shop\'s chat in a new tab', async ({ page }) => {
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
      // the menu's button is the Zalo chat itself here, so there is no second Zalo line under it
      expect(html, f).not.toContain('nav__zalo');
      expect(chatLinks(navOf(html)), `${f}: the menu`).toHaveLength(1);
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

  // Boundary values and a decision table: the screen's width x how wide a machine sets the text. The heading's second
  // line, "Nhắn Zalo, em mang tới.", needs about 341 px on one row, which a screen 389 px wide has. From 334 to 388 px
  // it left "tới." alone on a third row; now its last three words do not wrap, so a narrower screen breaks it after the
  // comma. The number of rows is asserted only well clear of the boundary (320, 360 and 375 px: 14 px short or more;
  // 414 and 480 px: 25 px to spare or more); at 334, 388 and 390 px, and at every width with the text set 0.3 and 1 px
  // a letter tighter and looser (which stands in for another machine's fonts), only the rule itself is asserted.
  test('the band heading breaks after the comma on a narrow phone and keeps "em mang tới." together, however wide the text is set', async ({ page }) => {
    expect(b.status, b.stderr).toBe(0);
    await serveBuild(page, b.out);
    const ROWS = { 320: 2, 360: 2, 375: 2, 414: 1, 480: 1 };
    const RULE = [['Nhắn Zalo,', 'em mang tới.'], ['Nhắn Zalo, em mang tới.']];
    for (const width of [320, 334, 360, 375, 388, 390, 414, 480]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('index.html');
      await ready(page);
      const h2 = page.locator('#dat-giao h2');
      await h2.scrollIntoViewIfNeeded();
      expect(await h2.locator('.qr-band__keep').evaluate((s) => getComputedStyle(s).whiteSpace), `${width} px`).toBe('nowrap');
      for (const spacing of [0, -0.3, 0.3, -1, 1]) {
        const where = `${width} px${spacing ? `, letters ${spacing} px apart` : ''}`;
        await h2.evaluate((h, letterSpacing) => {
          h.style.letterSpacing = letterSpacing ? `${letterSpacing}px` : ''; // through the CSSOM, which the page's CSP allows
        }, spacing);
        // the first row is the line before the <br>, which a phone may wrap too: the rule is about what follows it
        const rows = await rowsOf(h2);
        const then = rows.slice(rows.findIndex((row) => row.startsWith('Nhắn')));
        expect(rows.join(' '), where).toBe('Món của bạn đây. Nhắn Zalo, em mang tới.');
        expect(RULE, `${where}: ${rows.join(' / ')}`).toContainEqual(then);
        if (spacing === 0 && ROWS[width]) expect(then, where).toHaveLength(ROWS[width]);
        const wider = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(wider, `${where}: no sideways scroll`).toBeLessThanOrEqual(0);
      }
      // the words themselves are unchanged
      expect(await h2.innerText(), `${width} px`).toBe('Món của bạn đây.\nNhắn Zalo, em mang tới.');
    }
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
// leaves the site's page where it was. Security: the chat itself is never opened from a test (the context fixture
// refuses its request and lists it in "refused"; the new tab is closed only once that refusal is in the list, because a
// tab closed while it still loads can let a held request go).
test.describe('The footer keeps the Zalo chat one tap away on every page', () => {
  for (const [label, viewport, minHeight] of [
    ['a 360 px phone', { width: 360, height: 780 }, 44],
    ['a desktop', { width: 1440, height: 900 }, 24],
  ]) {
    test(`${label}: "Zalo: <number>" opens the shop's chat in a new tab, also from the 404 page two folders deep`, async ({ page, context, refused }) => {
      await page.setViewportSize(viewport);
      for (const [taps, file] of ['cau-chuyen.html', 'a/b/khong-co.html'].entries()) {
        await page.goto(file);
        const here = page.url();
        const footer = page.locator('.site-footer');
        const zalo = footer.getByRole('link', { name: `Zalo: ${DATA.zalo.accountName}`, exact: true });
        await expect(zalo, file).toHaveCount(1);
        await expect(zalo, file).toHaveAttribute('href', CHAT);
        await expect(zalo, file).toHaveAttribute('target', '_blank');
        await expect(zalo, file).toHaveAttribute('rel', 'noopener noreferrer');
        await expect(footer.locator(`a[href="${CHAT}"]`), file).toHaveCount(1);
        // a target of its own, under the phone number's: a tap on one never lands on the other (measured as a finger
        // meets them: on a phone the targets reach beyond the links' own boxes)
        const chat = await tapTarget(zalo);
        const call = await tapTarget(footer.locator('a[href^="tel:"]'), { scroll: false });
        expect(chat.height, file).toBeGreaterThanOrEqual(minHeight);
        expect(call.height, file).toBeGreaterThanOrEqual(minHeight);
        expect(chat.top, file).toBeGreaterThanOrEqual(call.bottom - 0.5);
        const [tab] = await Promise.all([context.waitForEvent('page'), zalo.click()]);
        expect(page.url(), file).toBe(here);
        // one more request for the chat, refused; only then is its tab closed
        await expect.poll(() => refused, file).toEqual(Array(taps + 1).fill(CHAT));
        await tab.close();
      }
      expect(refused).toEqual([CHAT, CHAT]);
    });
  }

  const footerLinks = (page) => {
    const footer = page.locator('.site-footer');
    return {
      footer,
      call: footer.locator('.footer__col p a[href^="tel:"]'),
      zalo: footer.getByRole('link', { name: `Zalo: ${DATA.zalo.accountName}`, exact: true }),
      explore: footer.locator('.footer__col li a'),
    };
  };

  // Boundary values of the screen's width, over the equivalence partitions "the phone menu shows" (up to 960 px wide:
  // a phone upright, or held sideways, where it is wider than 720 px and only 360 to 500 px tall) and "the desktop
  // bar" (from 961 px). Wherever the phone menu shows, the visitor uses a finger: the footer's phone and Zalo lines
  // and its "Khám phá" links are 44 px targets. The rule ended at 720 px, so a phone held sideways (740 x 360,
  // 863 x 360, 932 x 430) got 27.8 px links. Beyond 960 px they are text lines of at least 24 px (WCAG 2.5.8).
  test('boundary values of the width: the footer links are 44 px targets up to 960 px, a phone held sideways included, and 24 px lines from 961 px', async ({ page }) => {
    for (const [width, height, min] of [
      [360, 780, 44],
      [720, 800, 44],
      [721, 800, 44],
      [740, 360, 44],
      [863, 360, 44],
      [932, 430, 44],
      [960, 500, 44],
      [961, 800, 24],
      [1440, 900, 24],
    ]) {
      const where = `${width} x ${height}`;
      await page.setViewportSize({ width, height });
      await page.goto('cau-chuyen.html');
      await ready(page);
      const { call, zalo, explore } = footerLinks(page);
      const chat = await tapTarget(zalo);
      const phone = await tapTarget(call, { scroll: false });
      expect(chat.height, `${where}: the Zalo line`).toBeGreaterThanOrEqual(min);
      expect(phone.height, `${where}: the phone number`).toBeGreaterThanOrEqual(min);
      expect(chat.top, `${where}: one target under the other`).toBeGreaterThanOrEqual(phone.bottom - 0.5);
      await expect(explore, where).toHaveCount(4);
      const heights = [];
      for (const link of await explore.all()) heights.push((await tapTarget(link)).height);
      expect(Math.min(...heights), `${where}: "Khám phá" links ${heights.join(', ')}`).toBeGreaterThanOrEqual(min);
      // on a desktop they stay lines of text: the 44 px rule is the phone menu's, not a taller footer everywhere
      if (min < 44) expect(Math.max(chat.height, phone.height, ...heights), where).toBeLessThan(44);
    }
  });

  // Checklist-based testing of the two actions' look (WCAG 1.4.1: a link among plain lines of the same colour is told
  // apart by more than colour, at rest, because a phone has no hover) with boundary values of the width: the Zalo line
  // broke inside the number below 342 px, so 320, 341 and 342 px, and a desktop.
  test('the footer\'s phone number and Zalo line are underlined at rest, unlike the plain lines beside them, and never break inside the number', async ({ page }) => {
    for (const width of [320, 341, 342, 360, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('cau-chuyen.html');
      await ready(page);
      const { footer, call, zalo } = footerLinks(page);
      await zalo.scrollIntoViewIfNeeded();
      for (const [name, link] of [['the phone number', call], ['the Zalo line', zalo]]) {
        const look = await link.evaluate((a) => {
          const [mine, line] = [getComputedStyle(a), getComputedStyle(a.closest('p'))];
          return { underline: mine.textDecorationLine, sameColourAsTheLine: mine.color === line.color, lineUnderlined: line.textDecorationLine };
        });
        expect(look, `${width} px: ${name}`).toEqual({ underline: 'underline', sameColourAsTheLine: true, lineUnderlined: 'none' });
        expect(await rowsOf(link), `${width} px: ${name} on one row`).toHaveLength(1);
      }
      expect(await rowsOf(zalo), `${width} px`).toEqual([`Zalo: ${DATA.zalo.accountName}`]);
      // error guessing: the line that no longer wraps runs off the screen, or into the column beside it
      const wider = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(wider, `${width} px: no sideways scroll`).toBeLessThanOrEqual(0);
      const [line, beside] = [await zalo.boundingBox(), await footer.locator('.footer__col', { hasText: 'Khám phá' }).boundingBox()];
      const sameRow = beside.y < line.y + line.height && beside.y + beside.height > line.y && beside.x > line.x;
      expect(sameRow, `${width} px: "Khám phá" stands beside "Gọi Xô"`).toBe(true);
      expect(beside.x - (line.x + line.width), `${width} px: room between the Zalo line and the column beside it`).toBeGreaterThanOrEqual(12);
      await expect(footer.locator('.footer__col p a'), `${width} px`).toHaveCount(2);
    }
    // with a mouse, the underline thickens under the pointer
    const { zalo } = footerLinks(page);
    await zalo.hover();
    expect(await zalo.evaluate((a) => getComputedStyle(a).textDecorationThickness)).toBe('2px');
  });

  // Error guessing: the focus ring, drawn 6 px beyond a link's box, runs through its neighbours. It did while each
  // link's own box was the 44 px target: the Zalo line's ring cut 6 px into the phone number above and 5 px into the
  // handle below. Now the target is a pseudo-element and the box stays around the words.
  for (const width of [320, 360, 932]) {
    test(`${width} px: the focus rings of the footer's phone number and Zalo line stay clear of each other and of the lines around them`, async ({ page }) => {
      await page.setViewportSize({ width, height: width > 720 ? 430 : 780 });
      await page.goto('cau-chuyen.html');
      await ready(page);
      const { call, zalo } = footerLinks(page);
      await zalo.scrollIntoViewIfNeeded();
      const around = () =>
        zalo.evaluate((a) => {
          const p = a.closest('p');
          const range = document.createRange();
          range.selectNodeContents(p.lastChild); // the handle, the plain line after the Zalo line
          const box = (el) => el.getBoundingClientRect();
          return {
            headingBottom: box(p.previousElementSibling).bottom,
            phone: { top: box(p.querySelector('a[href^="tel:"]')).top, bottom: box(p.querySelector('a[href^="tel:"]')).bottom },
            chat: { top: box(a).top, bottom: box(a).bottom },
            handle: p.lastChild.textContent.trim(),
            handleTop: range.getBoundingClientRect().top,
          };
        });
      const chatRing = await focusRing(page, zalo);
      let now = await around();
      expect(now.handle).toBe(DATA.contact.handle);
      expect({ style: chatRing.style, width: chatRing.width }).toEqual({ style: 'solid', width: '3px' });
      expect(chatRing.bottom - chatRing.top, 'a ring is drawn around the Zalo line').toBeGreaterThan(now.chat.bottom - now.chat.top + 6);
      expect(chatRing.top, 'the Zalo ring begins under the phone number').toBeGreaterThanOrEqual(now.phone.bottom);
      expect(chatRing.bottom, 'the Zalo ring ends above the handle').toBeLessThanOrEqual(now.handleTop);
      const callRing = await focusRing(page, call);
      now = await around();
      expect(callRing.top, 'the phone ring begins under the heading').toBeGreaterThanOrEqual(now.headingBottom);
      expect(callRing.bottom, 'the phone ring ends above the Zalo line').toBeLessThanOrEqual(now.chat.top);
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
