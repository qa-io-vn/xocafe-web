import { cp, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test, expect, PAGES, CHAT, ORDERING_SHIPPED, AT_ORDERING } from './fixtures.js';
import { root, serveBuild } from './endpoint-helpers.js';
import { ALLOWED_HOSTS } from '../fonts-route.mjs';
import { ORDERING_URL, ordersOnWeb, webOrder, zaloChat } from '../../src/templates/lib.mjs';

/*
 * The delivery order buttons, and the build that decides them: scripts/build.mjs ships the web ordering page
 * (prebuilt/dat-mon/ -> dat-mon/) first and sets data.orderingPage only when it did. ISTQB techniques:
 * - decision table: ordering page shipped or not x place (the header of every page, the home hero, the delivery band,
 *   the menu callout) -> "Đặt giao" to dat-mon/ in the same tab (with the Zalo chat beside it on the home page), or
 *   today's Zalo chat buttons, byte for byte; and the home and menu descriptions name the web, or keep today's Zalo text;
 * - equivalence partitions of the build: the published one (dist/, with prebuilt/dat-mon/) and one with no ordering page
 *   (a copy of the sources without prebuilt/, as a clone was before the page was committed);
 * - error guessing: data/site.json asking for the web buttons in a build without the page, a template calling
 *   webOrder() without it, a flag that is only truthy, a label with markup;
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
/** A page's description as search results and link previews read it: the meta description, og: and twitter:. */
const descsOf = (html) =>
  ['name="description"', 'property="og:description"', 'name="twitter:description"'].map((attr) => html.match(new RegExp(`<meta ${attr} content="([^"]*)">`))?.[1]);
/** How the home and menu descriptions end in each build. */
const DESC_END = {
  web: { 'index.html': ' Đặt giao trên web hoặc nhắn Zalo.', 'thuc-don.html': ' đặt giao trên web hoặc nhắn Zalo.' },
  zalo: { 'index.html': ' Gọi món qua Zalo.', 'thuc-don.html': ' gọi qua Zalo.' },
};
/** Checks the home and menu descriptions of the build in dir against DESC_END[kind]; og: and twitter: must repeat them. */
async function expectDescriptions(dir, kind) {
  for (const [f, end] of Object.entries(DESC_END[kind])) {
    const descs = descsOf(await readFile(path.join(dir, f), 'utf8'));
    expect(descs[0], `${f}: meta description`).toBeTruthy();
    expect(descs[0].endsWith(end), `${f}: "${descs[0]}" ends with "${end}"`).toBe(true);
    expect(descs[0].length, f).toBeLessThan(260);
    expect(descs, `${f}: og: and twitter: repeat the meta description`).toEqual([descs[0], descs[0], descs[0]]);
    if (kind === 'zalo') expect(descs[0], f).not.toContain('trên web');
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
    }
    // the home page keeps one Zalo chat link in the hero's line and one in the band
    const home = await readFile(path.join(dist, 'index.html'), 'utf8');
    expect(chatLinks(home.match(/<section class="hero">[\s\S]*?<\/section>/)[0])).toHaveLength(1);
    expect(chatLinks(home.match(/<section class="band qr-band"[\s\S]*?<\/section>/)[0])).toHaveLength(1);
  });

  test('the home and menu descriptions (meta, og:, twitter:) name ordering on the web as well as Zalo', async () => {
    await expectDescriptions(dist, 'web');
  });

  test('the menu callout: "Muốn uống ở nhà? Để Xô mang tới", the counter at the shop, the web or Zalo at home', async ({ page, context }) => {
    // the ordering system is never called from the site's tests: requests to other hosts are refused
    await context.route((url) => !ALLOWED_HOSTS.includes(url.hostname), (route) => route.abort());
    await page.goto('thuc-don.html');
    const callout = page.locator('aside.callout');
    await expect(callout.locator('h2')).toHaveText('Muốn uống ở nhà? Để Xô mang tới');
    await expect(callout.locator('p')).toHaveText('Ở quán thì gọi món ở quầy; ở nhà, bạn đặt trên web hoặc nhắn Zalo là các em mang tới.');
    const order = callout.getByRole('link');
    await expect(order).toHaveText('Đặt giao');
    await expect(order).toHaveAttribute('href', 'dat-mon/');
    expect(await order.getAttribute('target')).toBeNull();
    expect((await order.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await order.click();
    await expect(page).toHaveURL(AT_ORDERING);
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
      expect(navOf(html), f).toContain(zaloChat(DATA, 'Đặt giao qua Zalo'));
      for (const a of chatLinks(html)) expect(a, f).toMatch(/target="_blank" rel="noopener noreferrer"/);
    }
    // the hero, the band and the callout keep their Zalo buttons, byte for byte
    const home = await readFile(path.join(b.out, 'index.html'), 'utf8');
    expect(home).toContain(`<div class="hero__actions">\n        ${zaloChat(DATA, 'Đặt giao qua Zalo')}\n`);
    expect(home).toContain(zaloChat(DATA, 'Nhắn Xô đặt giao', 'btn btn--butter', ''));
    expect(await readFile(path.join(b.out, 'thuc-don.html'), 'utf8')).toContain(zaloChat(DATA, 'Nhắn Xô đặt giao'));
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
      expect(navOf(html), f).toContain(zaloChat(DATA, 'Đặt giao qua Zalo'));
    }
  });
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
