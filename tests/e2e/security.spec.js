import { readFile, readdir, mkdtemp, rm } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import { test, expect, PAGES, BASE_URL } from './fixtures.js';
import { refuseOtherOrigins, routeFonts, NO_OUTSIDE_NAMES } from '../fonts-route.mjs';
import { SECRET_PATTERNS } from '../../scripts/dat-mon.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dist = path.join(root, 'dist');

async function htmlFiles() {
  return (await readdir(dist)).filter((f) => f.endsWith('.html'));
}

test.describe('Security of the built site (static checks on dist/)', () => {
  test('every page has a strict Content-Security-Policy meta tag', async () => {
    for (const f of await htmlFiles()) {
      const html = await readFile(path.join(dist, f), 'utf8');
      const m = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
      expect(m, f).not.toBeNull();
      const csp = m[1].replaceAll('&#39;', "'");
      const d = Object.fromEntries(csp.split(';').map((s) => s.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
      expect(d['default-src'], f).toEqual(["'none'"]);
      expect(d['script-src'], f).toEqual(["'self'"]);
      expect(d['style-src'], f).toEqual(["'self'", 'https://fonts.googleapis.com']);
      expect(d['font-src'], f).toEqual(['https://fonts.gstatic.com']);
      expect(d['img-src'], f).toEqual(["'self'"]);
      expect(d['connect-src'], f).toEqual(["'self'"]); // endpoint is null -> nothing else allowed (both states: forms-config.spec.js)
      expect(d['object-src'], f).toEqual(["'none'"]);
      expect(d['base-uri'], f).toEqual(["'self'"]);
      expect(d['form-action'], f).toEqual(["'self'"]);
      expect(csp, f).not.toMatch(/unsafe-inline|unsafe-eval|\*/);
    }
  });

  test('no inline event handlers, no inline scripts with code, no inline styles, no third-party scripts', async () => {
    for (const f of await htmlFiles()) {
      const html = await readFile(path.join(dist, f), 'utf8');
      expect(html, `${f}: inline handler`).not.toMatch(/\son[a-z]+\s*=/i);
      expect(html, `${f}: javascript: URL`).not.toMatch(/javascript:/i);
      expect(html, `${f}: inline style attribute`).not.toMatch(/\sstyle\s*=/i);
      const scripts = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
      for (const [, attrs, body] of scripts) {
        if (/type="application\/(ld\+)?json"/.test(attrs)) {
          // data blocks (the page config, the structured data): JSON only, never run by the browser
          expect(() => JSON.parse(body), `${f}: data block is valid JSON`).not.toThrow();
        } else {
          expect(attrs, `${f}: only same-origin scripts`).toMatch(/src="assets\/site\.js"/);
          expect(body.trim(), `${f}: no inline code`).toBe('');
        }
      }
      expect(html).not.toMatch(/<(iframe|object|embed|form[^>]*action=)/i);
    }
  });

  test('external hosts used by the pages are only Google Fonts, Zalo and Google Maps links', async () => {
    // www.w3.org (the SVG namespace) and schema.org (the structured data's vocabulary) are names, not requests:
    // "no cookies, no storage, no third-party requests on any page" below proves the browser talks to neither
    const allowed = new Set(['fonts.googleapis.com', 'fonts.gstatic.com', 'zalo.me', 'www.google.com', 'maps.app.goo.gl', new URL(BASE_URL).host, 'www.w3.org', 'schema.org']);
    for (const f of await htmlFiles()) {
      const html = await readFile(path.join(dist, f), 'utf8');
      const hosts = new Set([...html.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)].map((m) => m[1].toLowerCase()));
      for (const h of hosts) expect(allowed.has(h), `${f}: unexpected host ${h}`).toBe(true);
    }
  });

  test('external links open with rel="noopener noreferrer"', async () => {
    for (const f of await htmlFiles()) {
      const html = await readFile(path.join(dist, f), 'utf8');
      for (const m of html.matchAll(/<a\b[^>]*href="https?:\/\/[^"]+"[^>]*>/g)) {
        expect(m[0], `${f}`).toMatch(/rel="noopener noreferrer"/);
      }
    }
  });

  // The shapes of a secret are one list, SECRET_PATTERNS in scripts/dat-mon.mjs: the build checks the ordering page
  // against it at every build (the Pages workflow runs no test), and this test checks the site's own files against the
  // same list, so the two cannot drift apart. Each shape has a made-up value that the build refuses in dat-mon.spec.js.
  test('no secrets, keys or tokens in dist/ or in tracked source files', async () => {
    const patterns = SECRET_PATTERNS;
    // the list still holds every shape this scan had of its own, and the database address added with the merge
    for (const shape of ['AKIA', 'AIza', 'sk_(live|test)_', 'ghp_', 'github_pat_', 'xox[baprs]-', 'PRIVATE KEY', 'eyJ', 'passw(or)?d', 'postgres(ql)?']) {
      expect(patterns.filter((p) => p.source.includes(shape)), shape).toHaveLength(1);
    }
    let files = [];
    try {
      files = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
    } catch {
      /* not a git checkout */
    }
    files = files.filter((f) => /\.(m?js|json|html|css|md|yml|yaml|svg|txt|xml)$/.test(f) && !f.startsWith('tests/fixtures/') && f !== 'pnpm-lock.yaml');
    for (const f of await htmlFiles()) files.push(`dist/${f}`);
    expect(files.length).toBeGreaterThan(20);
    for (const f of files) {
      const text = await readFile(path.join(root, f), 'utf8');
      for (const p of patterns) expect(text, `${f} matches ${p}`).not.toMatch(p);
    }
  });

  test('data/site.json contains no personal data other than the public shop address', async () => {
    const text = await readFile(path.join(root, 'data', 'site.json'), 'utf8');
    expect(text).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/); // no e-mail addresses
    const data = JSON.parse(text);
    // no phone number other than the shop's own, which its Google Maps listing publishes (contact.phone, zalo.chatUrl)
    const shop = data.contact.phone.replace(/\D/g, '');
    expect(shop).toMatch(/^0\d{9}$/);
    expect(text.replaceAll(shop, '')).not.toMatch(/\b0\d{9}\b/);
    expect(text.replace(/0\d{2} \d{3} \d{3}/g, (m) => (m.replace(/\D/g, '') === shop ? '' : m))).not.toMatch(/0\d{2} \d{3} \d{3}/);
    expect(data.forms.endpoint).toBeNull(); // the forms stay copy-to-Zalo until both are set on purpose
    expect(data.forms.store).toBeNull();
  });
});

test.describe('Runtime privacy', () => {
  test('no cookies, no storage, no third-party requests on any page', async ({ page, context }) => {
    const hosts = new Set();
    page.on('request', (r) => hosts.add(new URL(r.url()).hostname));
    for (const p of PAGES) {
      await page.goto(p.file);
      await page.waitForLoadState('networkidle');
    }
    expect([...hosts].sort()).toEqual(['fonts.googleapis.com', 'fonts.gstatic.com', 'localhost']);
    expect(await context.cookies()).toEqual([]);
    const storage = await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length }));
    expect(storage).toEqual({ local: 0, session: 0 });
  });

  test('the build refuses an http endpoint; an https endpoint is allowed into connect-src and the page config', async () => {
    const tmp = await mkdtemp(path.join(tmpdir(), 'xocafe-'));
    const base = JSON.parse(await readFile(path.join(root, 'data', 'site.json'), 'utf8'));
    const run = (endpoint, out) => {
      const dataFile = path.join(tmp, 'site.json');
      writeFileSync(dataFile, JSON.stringify({ ...base, forms: { ...base.forms, endpoint } }));
      return spawnSync(process.execPath, [path.join(root, 'scripts', 'build.mjs')], { env: { ...process.env, SITE_DATA: dataFile, DIST_DIR: out }, encoding: 'utf8' });
    };
    const bad = run('http://insecure.example/api', path.join(tmp, 'bad'));
    expect(bad.status).not.toBe(0);
    expect(bad.stderr).toContain('forms.endpoint must be null or an https URL');
    const good = run('https://api.example.test/forms', path.join(tmp, 'good'));
    expect(good.status, good.stderr).toBe(0);
    const html = await readFile(path.join(tmp, 'good', 'dat-ban.html'), 'utf8');
    expect(html).toContain('connect-src &#39;self&#39; https://api.example.test');
    expect(html).toContain('"endpoint":"https://api.example.test/forms"');
    await rm(tmp, { recursive: true, force: true });
  });
});

// The two things behind "no test reaches anything but the test server and the font fixtures" (tests/fonts-route.mjs),
// each tested on its own with a dummy back end on another port of this machine, where a local build of the ordering
// page would call:
// - refuseOtherOrigins(), the guard by origin. Equivalence partitions of a request's origin: the test server's own
//   (reached), the fonts' (answered from the fixtures, or refused with fonts: false), another port of this machine
//   under either loopback name, the test server's port under the other loopback name, and an outside host: all
//   refused. A guard by host name let the loopback ones through; the control shows the back end is reachable while no
//   guard is set. The context fixture sets the guard for every test, so no test has a line to forget.
// - NO_OUTSIDE_NAMES, the belt: the browser resolves no name but localhost and 127.0.0.1, so even a context with no
//   guard, or a request a route let go, reaches no outside host.
test.describe('The tests reach no origin but their own server and the fonts', () => {
  const startBackEnd = async () => {
    const hits = [];
    const server = http.createServer((req, res) => {
      hits.push(`${req.method} ${req.headers.host}${req.url}`);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<!doctype html><title>a back end</title>');
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const close = async () => {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    };
    return { hits, port: server.address().port, close };
  };
  /**
   * Asks for a URL as a browser tab does: "reached" when an answer came back, "refused" when the request was aborted
   * on its way (what the guard does), "no such name" when the browser could not resolve the host (what the belt does),
   * and any other failure by its own message, so it is never taken for one of these. Each request gets a tab of its
   * own (after a refused navigation a tab moves on to the browser's error page, and that move can interrupt the next
   * navigation of the same tab), and no tab is closed here: a tab closed while it still loads can let a held request
   * go on its way, so the tabs go when their context does.
   */
  const ask = async (context, url) => {
    const tab = await context.newPage();
    try {
      const r = await tab.goto(url);
      return r.ok() ? 'reached' : `status ${r.status()}`;
    } catch (e) {
      if (/net::ERR_FAILED/.test(e.message)) return 'refused';
      if (/net::ERR_NAME_NOT_RESOLVED/.test(e.message)) return 'no such name';
      return `failed otherwise: ${e.message.split('\n')[0]}`;
    }
  };
  const SESSION = '/functions/v1/web-order-session';
  const FONT_SHEET = 'https://fonts.googleapis.com/css2?family=Baloo+2:wght@800&display=swap';

  test('refuseOtherOrigins: a back end on another port of this machine is refused under localhost and under 127.0.0.1', async ({ browser, baseURL }) => {
    const backEnd = await startBackEnd();
    // contexts of this test's own, with nothing set by the fixtures: one left bare (the control), two guarded here
    const options = { baseURL, locale: 'vi-VN' };
    const [bare, guarded, strict] = [await browser.newContext(options), await browser.newContext(options), await browser.newContext(options)];
    try {
      // control: with no guard the back end is reached
      expect(await ask(bare, `http://127.0.0.1:${backEnd.port}${SESSION}`)).toBe('reached');
      expect(backEnd.hits).toEqual([`GET 127.0.0.1:${backEnd.port}${SESSION}`]);

      await routeFonts(guarded);
      const refused = await refuseOtherOrigins(guarded, baseURL);
      const own = new URL(baseURL);
      const otherName = new URL(baseURL);
      otherName.hostname = own.hostname === 'localhost' ? '127.0.0.1' : 'localhost';
      const others = [`http://127.0.0.1:${backEnd.port}`, `http://localhost:${backEnd.port}`, otherName.origin, 'https://api.example.test'];
      for (const origin of others) expect(await ask(guarded, `${origin}${SESSION}`), origin).toBe('refused');
      expect(backEnd.hits, 'nothing more reached the back end').toHaveLength(1);
      expect(refused).toEqual(others.map((origin) => `${origin}${SESSION}`));

      // the site itself and its fonts still load: the guard leaves the test server's origin and the font fixtures alone
      expect(await ask(guarded, 'index.html')).toBe('reached');
      expect(await ask(guarded, FONT_SHEET)).toBe('reached');
      const page = await guarded.newPage();
      expect((await page.goto('index.html')).ok()).toBe(true);
      expect(new URL(page.url()).origin).toBe(own.origin);
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => [...document.fonts].filter((font) => font.status === 'loaded').length)).toBeGreaterThan(0);
      expect(refused).toHaveLength(others.length);

      // fonts: false (a page that has no business with the fonts, as the ordering page): the two font hosts are
      // refused like any other origin, even with the font fixtures set
      await routeFonts(strict);
      const refusedStrict = await refuseOtherOrigins(strict, baseURL, { fonts: false });
      const fonts = [FONT_SHEET, 'https://fonts.gstatic.com/fixture/any.woff2'];
      for (const url of fonts) expect(await ask(strict, url), url).toBe('refused');
      expect(await ask(strict, 'index.html')).toBe('reached');
      expect(refusedStrict.filter((url) => fonts.includes(url))).toEqual(fonts);
      // the list a caller hands in is the one that is filled
      const mine = [];
      expect(await refuseOtherOrigins(bare, baseURL, { refused: mine })).toBe(mine);
      expect(await ask(bare, `http://127.0.0.1:${backEnd.port}${SESSION}`)).toBe('refused');
      expect(mine).toEqual([`http://127.0.0.1:${backEnd.port}${SESSION}`]);
      expect(backEnd.hits).toHaveLength(1);
    } finally {
      for (const context of [bare, guarded, strict]) await context.close();
      await backEnd.close();
    }
  });

  // Error guessing: a test that opens the ordering page, or clicks a Zalo link, and says nothing about a guard. The
  // fixtures of every test refuse and list such a request, so there is no line a test could leave out.
  test('every test is guarded by its fixtures: with no line of its own, a back end on another port is refused and listed', async ({ context, refused }) => {
    const backEnd = await startBackEnd();
    try {
      const asked = [`http://127.0.0.1:${backEnd.port}${SESSION}`, `http://localhost:${backEnd.port}${SESSION}`, `https://api.example.test${SESSION}`];
      for (const url of asked) expect(await ask(context, url), url).toBe('refused');
      expect(backEnd.hits).toEqual([]);
      expect(refused).toEqual(asked);
      // the site and the font fixtures are left alone
      expect(await ask(context, 'index.html')).toBe('reached');
      expect(await ask(context, FONT_SHEET)).toBe('reached');
      // and a route a test sets afterwards still answers first: that is how the forms' endpoint is faked
      await context.route('https://api.example.test/**', (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><title>faked</title>' }));
      expect(await ask(context, `https://api.example.test${SESSION}`)).toBe('reached');
      expect(refused).toEqual(asked);
    } finally {
      await backEnd.close();
    }
  });

  // Error guessing: a context that a test makes for itself and forgets to guard, or a request that got past a route
  // (a tab closed while its page was loading). The belt is tested with a name that needs no outside host: without the
  // rule the browser itself resolves "<anything>.localhost" to this machine and reaches the back end here; with the
  // rule ("MAP *": every name) it resolves nothing but localhost and 127.0.0.1.
  test('the belt: with no guard at all, no name but localhost and 127.0.0.1 resolves in the browser', async ({ browser }, testInfo) => {
    expect(NO_OUTSIDE_NAMES).toBe('--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1');
    expect(testInfo.project.use.launchOptions?.args ?? [], 'playwright.config.js starts every browser with the rule').toContain(NO_OUTSIDE_NAMES);
    const backEnd = await startBackEnd();
    const bare = await browser.newContext();
    try {
      expect(await ask(bare, `http://belt-check.localhost:${backEnd.port}${SESSION}`)).toBe('no such name');
      expect(await ask(bare, `http://127.0.0.1:${backEnd.port}${SESSION}`)).toBe('reached');
      expect(await ask(bare, `http://localhost:${backEnd.port}${SESSION}`)).toBe('reached');
      expect(backEnd.hits).toEqual([`GET 127.0.0.1:${backEnd.port}${SESSION}`, `GET localhost:${backEnd.port}${SESSION}`]);
    } finally {
      await bare.close();
      await backEnd.close();
    }
  });
});
