import { cp, readFile, mkdtemp, mkdir, rm, writeFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { DAT_MON_SOURCE, cspOf, datMonProblems, filesOf, root, shipDatMon } from '../../scripts/dat-mon.mjs';
import { refuseOtherOrigins } from '../fonts-route.mjs';

/*
 * The web delivery ordering page at <site>/dat-mon/ (scripts/dat-mon.mjs): a single-page app built elsewhere and
 * committed prebuilt in prebuilt/dat-mon/, which the site's build checks and copies into dist/dat-mon/ untouched.
 * ISTQB techniques:
 * - equivalence partitions of a prebuilt folder (a clean build; a local test build; one with a secret, the earlier
 *   name, no CSP, a loose CSP, no noindex, a file type a build does not hold, a chunk its scripts name but the folder
 *   lacks; no folder at all) and of the switches (DAT_MON_DIR, DAT_MON_ALLOW_LOOPBACK);
 * - a decision table of the build: folder absent or empty, holding files but no index.html, or a whole page x checks
 *   pass or not -> left out (the take-down), stopped, shipped or refused;
 * - security tests: nothing secret and only https origins in a page the Pages workflow could publish, the page is
 *   copied byte for byte (no template touches it), it is not indexed and not in the sitemap, and in the browser it
 *   talks to the site and the ordering system only.
 * The page's own behaviour (ordering, refusals, the counter) is tested where it is built, against a local stack.
 */

const dist = path.join(root, 'dist');
/** The folder the build shipped (the same rule as shipDatMon): DAT_MON_DIR for a local run, else prebuilt/dat-mon/. */
const SOURCE = path.resolve(process.env.DAT_MON_DIR || DAT_MON_SOURCE);
const exists = (p) => stat(p).then(() => true, () => false);

const CLEAN_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src https://abcdefghij.supabase.co";
const page = ({ csp = CLEAN_CSP, robots = true, body = '' } = {}) =>
  `<!doctype html><html lang="vi"><head><meta charset="utf-8">` +
  (csp === null ? '' : `<meta http-equiv="Content-Security-Policy" content="${csp.replaceAll("'", '&#39;')}">`) +
  (robots ? '<meta name="robots" content="noindex">' : '') +
  `<script type="module" src="./assets/app.js"></script></head><body><div id="root"></div>${body}</body></html>`;

/** A prebuilt folder in a temporary place: index.html, a script, and any extra files. */
async function folder(tmp, name, { html = page(), script = 'console.log("đặt món")', extra = {} } = {}) {
  const dir = path.join(tmp, name);
  await mkdir(path.join(dir, 'assets'), { recursive: true });
  if (html !== null) await writeFile(path.join(dir, 'index.html'), html);
  await writeFile(path.join(dir, 'assets', 'app.js'), script);
  for (const [f, text] of Object.entries(extra)) {
    await mkdir(path.dirname(path.join(dir, f)), { recursive: true });
    await writeFile(path.join(dir, f), text);
  }
  return dir;
}

test.describe('The ordering page guard (scripts/dat-mon.mjs)', () => {
  let tmp;
  test.beforeAll(async () => {
    tmp = await mkdtemp(path.join(tmpdir(), 'xoday-dat-mon-'));
  });
  test.afterAll(async () => {
    await rm(tmp, { recursive: true, force: true });
  });

  test('a clean build is shipped byte for byte into dat-mon/', async () => {
    const dir = await folder(tmp, 'clean', { extra: { 'assets/app.css': 'body{margin:0}', 'icon.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>' } });
    expect(await datMonProblems(dir)).toEqual([]);
    const out = path.join(tmp, 'clean-dist');
    expect(await shipDatMon(out, { DAT_MON_DIR: dir })).toBe(4);
    for (const f of await filesOf(dir)) expect((await readFile(path.join(out, 'dat-mon', f))).equals(await readFile(path.join(dir, f))), f).toBe(true);
  });

  test('a local test build (CSP to 127.0.0.1 or localhost) is refused, and let through only with DAT_MON_ALLOW_LOOPBACK=1', async () => {
    for (const [index, host] of ['http://127.0.0.1:54321', 'http://localhost:56621'].entries()) {
      const dir = await folder(tmp, `local-${index}`, { html: page({ csp: `default-src 'none'; script-src 'self'; connect-src ${host}` }) });
      const problems = await datMonProblems(dir);
      expect(problems.join('\n')).toContain(`connect-src ${host} is not an https origin (a local test build)`);
      expect(await datMonProblems(dir, { allowLoopback: true })).toEqual([]);
      await expect(shipDatMon(path.join(tmp, 'local-dist'), { DAT_MON_DIR: dir })).rejects.toThrow(/cannot be shipped/);
      expect(await shipDatMon(path.join(tmp, 'local-dist'), { DAT_MON_DIR: dir, DAT_MON_ALLOW_LOOPBACK: '1' })).toBe(2);
    }
  });

  test('connect-src: http, another loopback address, an empty list and a wildcard are refused', async () => {
    const cases = [
      ['http://abcdefghij.supabase.co', /not an https origin/],
      ['http://10.0.0.5:54321', /not an https origin/],
      ['https://*.supabase.co', /not an https origin/],
    ];
    for (const [index, [origin, why]] of cases.entries()) {
      const dir = await folder(tmp, `connect-${index}`, { html: page({ csp: `default-src 'none'; script-src 'self'; connect-src ${origin}` }) });
      expect((await datMonProblems(dir, { allowLoopback: true })).join('\n'), origin).toMatch(why);
    }
    const none = await folder(tmp, 'connect-none', { html: page({ csp: "default-src 'none'; script-src 'self'" }) });
    expect((await datMonProblems(none)).join('\n')).toContain('connect-src names no ordering system');
  });

  test('a missing or loose CSP is refused: none at all, default-src not none, inline or eval scripts, any host', async () => {
    const cases = [
      [null, 'no Content-Security-Policy meta'],
      ["default-src 'self'; script-src 'self'; connect-src https://a.supabase.co", "default-src is not 'none'"],
      ["default-src 'none'; script-src 'self' 'unsafe-inline'; connect-src https://a.supabase.co", "script-src is not 'self'"],
      ["default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src https://a.supabase.co", 'allows inline code or any host'],
      ["default-src 'none'; script-src 'self'; img-src *; connect-src https://a.supabase.co", 'allows inline code or any host'],
    ];
    for (const [index, [csp, why]] of cases.entries()) {
      const dir = await folder(tmp, `csp-${index}`, { html: page({ csp }) });
      expect((await datMonProblems(dir)).join('\n'), String(csp)).toContain(why);
    }
  });

  test('a page that may be indexed is refused (robots noindex is required)', async () => {
    const dir = await folder(tmp, 'indexed', { html: page({ robots: false }) });
    expect(await datMonProblems(dir)).toEqual(['index.html: no robots noindex meta']);
  });

  test('anything that looks secret is refused, in the page or in any script', async () => {
    const secrets = [
      'sb_secret_' + 'x'.repeat(30),
      'const r="service_role"',
      'SUPABASE_SECRET_KEYS',
      ['-----BEGIN', 'PRIVATE KEY-----'].join(' '),
      ['eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9', 'eyJyb2xlIjoiYW5vbiIsImlzcyI6InRlc3QifQ', 'c2lnbmF0dXJlLXRlc3Q'].join('.'),
      'AKIA' + 'A'.repeat(16),
      'ghp_' + 'a'.repeat(36),
      'github_pat_' + 'a'.repeat(40),
    ];
    for (const [index, secret] of secrets.entries()) {
      const dir = await folder(tmp, `secret-${index}`, { script: `const k=${JSON.stringify(secret)};` });
      expect((await datMonProblems(dir)).join('\n'), `secret class ${index}`).toMatch(/assets\/app\.js: looks secret/);
    }
    // a publishable key is public by design: the page needs it to talk to the ordering system
    const publishable = await folder(tmp, 'publishable', { script: `const k="sb_publishable_${'a'.repeat(30)}";` });
    expect(await datMonProblems(publishable)).toEqual([]);
  });

  test('the earlier name is refused in any spelling of its case, in the page or a script', async () => {
    // the name is put together here, so a search of the sources for it finds the guard and the site test only
    const earlier = ['Xo', 'fa'].join('');
    for (const [index, text] of [earlier, earlier.toUpperCase(), `${earlier.toLowerCase()}-web`].entries()) {
      const dir = await folder(tmp, `name-${index}`, { script: `document.title=${JSON.stringify(text)};` });
      expect(await datMonProblems(dir)).toEqual(['assets/app.js: holds the earlier name']);
    }
  });

  test('only the file types a built page holds: a shell script, a map file or a dotfile is refused', async () => {
    for (const [index, f] of ['deploy.sh', 'assets/app.js.map', '.env'].entries()) {
      const dir = await folder(tmp, `type-${index}`, { extra: { [f]: 'x' } });
      expect(await datMonProblems(dir), f).toEqual([`${f}: a file type a built page does not hold`]);
    }
  });

  // Equivalence partitions of what the page's own files name. The entry script loads a screen's chunk only when that
  // screen is opened, so no page load and no link check shows a missing one: the guard must.
  test('every script and style sheet the files name must be in the folder: a missing chunk is refused, wherever it is named', async () => {
    const entry = 'const deps=["./parts-x_Y9.js"];const cart=()=>import(`./cart-screen-AbC123.js`);import(\'./menu-screen-Zz9.js\');';
    const chunks = { 'assets/parts-x_Y9.js': 'export{}', 'assets/cart-screen-AbC123.js': 'import"./parts-x_Y9.js";', 'assets/menu-screen-Zz9.js': 'export{}' };
    const without = (f) => Object.fromEntries(Object.entries(chunks).filter(([k]) => k !== f));

    // every chunk present, named in double quotes, single quotes and a template string: shipped
    const whole = await folder(tmp, 'chunks-whole', { script: entry, extra: chunks });
    expect(await datMonProblems(whole)).toEqual([]);
    expect(await shipDatMon(path.join(tmp, 'chunks-whole-dist'), { DAT_MON_DIR: whole })).toBe(5);

    // a chunk the entry script names is missing, for each way a build writes the name
    for (const [index, f] of Object.keys(chunks).entries()) {
      if (f === 'assets/parts-x_Y9.js') continue; // named by two files: its own case below
      const dir = await folder(tmp, `chunks-lost-${index}`, { script: entry, extra: without(f) });
      expect(await datMonProblems(dir), f).toEqual([`assets/app.js: loads ./${path.basename(f)}, which is not in the folder`]);
      await expect(shipDatMon(path.join(tmp, 'chunks-lost-dist'), { DAT_MON_DIR: dir }), f).rejects.toThrow(/cannot be shipped[\s\S]*which is not in the folder/);
    }
    // a chunk named by the entry script and by another chunk: each file that names it is reported, once
    const shared = await folder(tmp, 'chunks-lost-shared', { script: entry, extra: without('assets/parts-x_Y9.js') });
    expect(await datMonProblems(shared)).toEqual([
      'assets/app.js: loads ./parts-x_Y9.js, which is not in the folder',
      'assets/cart-screen-AbC123.js: loads ./parts-x_Y9.js, which is not in the folder',
    ]);
    // the document's own script (page() names ./assets/app.js) and a style sheet named by a style sheet
    const noEntry = await folder(tmp, 'chunks-no-entry', { html: page().replace('./assets/app.js', './assets/gone.js') });
    expect(await datMonProblems(noEntry)).toEqual(['index.html: loads ./assets/gone.js, which is not in the folder']);
    const css = await folder(tmp, 'chunks-css', { extra: { 'assets/app.css': '@import "./tokens.css";body{margin:0}' } });
    expect(await datMonProblems(css)).toEqual(['assets/app.css: loads ./tokens.css, which is not in the folder']);
    // error guessing: a path that leaves the folder is never in it, even when such a file lies beside the folder
    await writeFile(path.join(tmp, 'outside.js'), 'export{}');
    const outside = await folder(tmp, 'chunks-outside', { script: 'import("../../outside.js")' });
    expect(await datMonProblems(outside)).toEqual(['assets/app.js: loads ../../outside.js, which is not in the folder']);
    // not a file the page loads: an address of another site, a word that only ends like a script
    const plain = await folder(tmp, 'chunks-plain', { script: 'const a="https://example.test/x.js",b="node.js",c="./readme.txt";' });
    expect(await datMonProblems(plain)).toEqual([]);
  });

  test('the committed page with one screen chunk taken out is refused (the damage no page load shows)', async () => {
    test.skip(!(await exists(path.join(SOURCE, 'index.html'))), 'no prebuilt ordering page in this checkout');
    const copy = path.join(tmp, 'real-without-a-chunk');
    await cp(SOURCE, copy, { recursive: true });
    expect(await datMonProblems(copy, { allowLoopback: process.env.DAT_MON_ALLOW_LOOPBACK === '1' })).toEqual([]);
    // a chunk the document does not name itself: the entry script asks for it later
    const html = await readFile(path.join(copy, 'index.html'), 'utf8');
    const lazy = (await filesOf(copy)).find((f) => f.endsWith('.js') && !html.includes(path.basename(f)));
    expect(lazy, 'the page has a chunk its document does not name').toBeTruthy();
    await rm(path.join(copy, lazy));
    const problems = await datMonProblems(copy, { allowLoopback: process.env.DAT_MON_ALLOW_LOOPBACK === '1' });
    expect(problems.length).toBeGreaterThan(0);
    for (const p of problems) expect(p).toContain(`loads ./${path.basename(lazy)}, which is not in the folder`);
  });

  test('no index.html: the folder is not a page; DAT_MON_DIR naming such a folder is an error', async () => {
    const dir = await folder(tmp, 'no-index', { html: null });
    expect(await datMonProblems(dir)).toEqual(['the ordering page has no index.html']);
    await expect(shipDatMon(path.join(tmp, 'no-index-dist'), { DAT_MON_DIR: dir })).rejects.toThrow(/holds no index\.html/);
    expect(await datMonProblems(path.join(tmp, 'nowhere'))).toEqual([`${path.join(tmp, 'nowhere')} cannot be read`]);
  });

  test('the site build: a bad page stops it with the reasons; a clean one is shipped and left out of the sitemap', async () => {
    const build = (env, out) =>
      spawnSync(process.execPath, [path.join(root, 'scripts', 'build.mjs')], { env: { ...process.env, DAT_MON_ALLOW_LOOPBACK: '', ...env, DIST_DIR: out }, encoding: 'utf8' });
    const bad = await folder(tmp, 'build-bad', { script: `const n="${['Xo', 'fa'].join('')}";` });
    const refused = build({ DAT_MON_DIR: bad }, path.join(tmp, 'build-bad-dist'));
    expect(refused.status).not.toBe(0);
    expect(refused.stderr).toContain('cannot be shipped');
    expect(refused.stderr).toContain('holds the earlier name');

    // a page that lost a screen's chunk: the build stops, so the order buttons never lead to a page with a blank screen
    const lost = await folder(tmp, 'build-lost-chunk', { script: 'const cart=()=>import("./cart-screen-AbC123.js");' });
    const stopped = build({ DAT_MON_DIR: lost }, path.join(tmp, 'build-lost-chunk-dist'));
    expect(stopped.status).not.toBe(0);
    expect(stopped.stderr).toContain('cannot be shipped');
    expect(stopped.stderr).toContain('assets/app.js: loads ./cart-screen-AbC123.js, which is not in the folder');
    expect(await exists(path.join(tmp, 'build-lost-chunk-dist', 'index.html'))).toBe(false); // no page of the site was written

    const good = await folder(tmp, 'build-good');
    const out = path.join(tmp, 'build-good-dist');
    const shipped = build({ DAT_MON_DIR: good }, out);
    expect(shipped.status, shipped.stderr).toBe(0);
    expect(shipped.stdout).toContain('the ordering page (2 files) into dat-mon/');
    expect(await readFile(path.join(out, 'dat-mon', 'index.html'), 'utf8')).toBe(page());
    expect(await readFile(path.join(out, 'sitemap.xml'), 'utf8')).not.toContain('dat-mon');
  });
});

/*
 * What the default folder holds decides the build (a decision table; each row is an equivalence class of
 * prebuilt/dat-mon/, with the boundary "one file left"):
 *   no folder                         -> the site alone, with its Zalo buttons (the documented take-down)
 *   an empty folder (or empty folders)-> the same
 *   files but no index.html           -> the build stops: a damaged page must not pass for one taken down
 *   a whole page                      -> shipped
 * Each build runs on a copy of the sources, so the repository's own prebuilt/ is never touched.
 */
test.describe('The site build by what prebuilt/dat-mon/ holds (a copy of the sources)', () => {
  let tmp;
  test.beforeAll(async () => {
    tmp = await mkdtemp(path.join(tmpdir(), 'xoday-dat-mon-folder-'));
  });
  test.afterAll(async () => {
    await rm(tmp, { recursive: true, force: true });
  });

  /** Builds a copy of the sources whose prebuilt/dat-mon/ holds the given files (null: no prebuilt/ at all). */
  async function buildCopy(name, files) {
    const src = path.join(tmp, name);
    for (const d of ['scripts', 'src', 'data']) await cp(path.join(root, d), path.join(src, d), { recursive: true });
    if (files !== null) await mkdir(path.join(src, 'prebuilt', 'dat-mon', 'assets'), { recursive: true });
    for (const [f, text] of Object.entries(files ?? {})) {
      await mkdir(path.dirname(path.join(src, 'prebuilt', 'dat-mon', f)), { recursive: true });
      await writeFile(path.join(src, 'prebuilt', 'dat-mon', f), text);
    }
    const out = path.join(src, 'dist');
    const env = { ...process.env, DIST_DIR: out };
    for (const k of ['DAT_MON_DIR', 'DAT_MON_ALLOW_LOOPBACK', 'SITE_DATA']) delete env[k];
    const r = spawnSync(process.execPath, [path.join(src, 'scripts', 'build.mjs')], { env, encoding: 'utf8' });
    return { src, out, status: r.status, stdout: r.stdout, stderr: r.stderr };
  }

  for (const [label, files] of [
    ['no prebuilt/ folder', null],
    ['an empty prebuilt/dat-mon/ (only an empty assets/ inside)', {}],
  ]) {
    test(`${label}: the take-down, the site builds alone with its Zalo buttons and passes the link check`, async () => {
      const b = await buildCopy(files === null ? 'absent' : 'empty', files);
      expect(b.status, b.stderr).toBe(0);
      expect(b.stdout).toContain('Built 9 pages');
      expect(b.stdout).not.toContain('ordering page');
      expect(await exists(path.join(b.out, 'dat-mon'))).toBe(false);
      const home = await readFile(path.join(b.out, 'index.html'), 'utf8');
      expect(home).not.toContain('dat-mon');
      expect(home).toContain('<span>Đặt giao qua Zalo</span>');
      const check = spawnSync(process.execPath, [path.join(b.src, 'scripts', 'check-links.mjs'), b.out], { encoding: 'utf8' });
      expect(check.status, check.stderr).toBe(0);
    });
  }

  test('files but no index.html (boundary: one file left, and a whole page less its document): the build stops and says what to do', async () => {
    for (const [name, files, count] of [
      ['one-file', { 'icon.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>' }, '1 file'],
      ['no-document', { 'icon.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>', 'assets/app.js': 'console.log("đặt món")', 'assets/app.css': 'body{margin:0}' }, '3 files'],
    ]) {
      const b = await buildCopy(name, files);
      expect(b.status, name).not.toBe(0);
      expect(b.stderr, name).toContain(`prebuilt/dat-mon/ holds ${count} but no index.html`);
      expect(b.stderr, name).toContain('restore the whole folder');
      expect(b.stderr, name).toContain('delete the folder to take the ordering page down');
      // nothing a workflow could publish: no page of the site was written, and no half ordering page
      expect(await exists(path.join(b.out, 'index.html')), name).toBe(false);
      expect(await exists(path.join(b.out, 'dat-mon')), name).toBe(false);
    }
  });

  test('a whole page in the default folder is shipped, and the order buttons lead to it', async () => {
    const b = await buildCopy('whole', { 'index.html': page(), 'assets/app.js': 'console.log("đặt món")' });
    expect(b.status, b.stderr).toBe(0);
    expect(b.stdout).toContain('the ordering page (2 files) into dat-mon/');
    expect(await readFile(path.join(b.out, 'dat-mon', 'index.html'), 'utf8')).toBe(page());
    expect(await readFile(path.join(b.out, 'index.html'), 'utf8')).toContain('href="dat-mon/"');
  });

  test('error guessing: an index.html that is a folder is no document; and the committed folder is a whole page or no file at all', async () => {
    // "index.html/page.html": the name is there, the document is not
    const b = await buildCopy('document-is-a-folder', { 'index.html/page.html': page() });
    expect(b.status).not.toBe(0);
    expect(b.stderr).toContain('prebuilt/dat-mon/ holds 1 file but no index.html');
    expect(await exists(path.join(b.out, 'index.html'))).toBe(false);
    // the repository itself is never in the state the build refuses
    const committed = await filesOf(DAT_MON_SOURCE).catch(() => []);
    if (committed.length) expect(committed).toContain('index.html');
  });
});

test.describe('The ordering page as the site ships it (dist/dat-mon/)', () => {
  test('no prebuilt page: nothing at dat-mon/; a prebuilt page: copied byte for byte', async () => {
    const shipped = await exists(path.join(dist, 'dat-mon'));
    const present = await exists(path.join(SOURCE, 'index.html'));
    expect(shipped).toBe(present);
    if (!present) return;
    const files = await filesOf(SOURCE);
    expect(await filesOf(path.join(dist, 'dat-mon'))).toEqual(files);
    for (const f of files) expect((await readFile(path.join(dist, 'dat-mon', f))).equals(await readFile(path.join(SOURCE, f))), f).toBe(true);
  });

  test('the shipped page: https origins only, not indexed, not in the sitemap, nothing secret', async () => {
    test.skip(!(await exists(path.join(dist, 'dat-mon', 'index.html'))), 'no ordering page in this build');
    const html = await readFile(path.join(dist, 'dat-mon', 'index.html'), 'utf8');
    const csp = cspOf(html);
    expect(csp['default-src']).toEqual(["'none'"]);
    expect(csp['script-src']).toEqual(["'self'"]);
    const loopback = process.env.DAT_MON_ALLOW_LOOPBACK === '1';
    for (const origin of csp['connect-src']) expect(origin).toMatch(loopback ? /^(https:\/\/|http:\/\/(127\.0\.0\.1|localhost):)/ : /^https:\/\//);
    expect(html).toContain('<meta name="robots" content="noindex"');
    expect(await readFile(path.join(dist, 'sitemap.xml'), 'utf8')).not.toContain('dat-mon');
    expect(await datMonProblems(path.join(dist, 'dat-mon'), { allowLoopback: loopback })).toEqual([]);
  });

  test('in the browser the page runs its own scripts and reaches the ordering system only', async ({ page: tab, context, baseURL }) => {
    test.skip(!(await exists(path.join(dist, 'dat-mon', 'index.html'))), 'no ordering page in this build');
    const csp = cspOf(await readFile(path.join(dist, 'dat-mon', 'index.html'), 'utf8'));
    const ordering = new Set(csp['connect-src'].map((o) => new URL(o).origin));
    // the ordering system is never called from the site's tests: every request to an origin other than the test
    // server's own is listed and refused here. By origin, not host name: a local test build talks to a back end on
    // another port of this machine (http://localhost:<port> or http://127.0.0.1:<port>), and that is refused as well
    const refused = await refuseOtherOrigins(context, baseURL, { fonts: false });
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    const response = await tab.goto('dat-mon/');
    expect(response.status()).toBe(200);
    await expect(tab.locator('#root > *').first()).toBeAttached();
    await tab.waitForLoadState('networkidle');
    expect(errors).toEqual([]);
    for (const url of refused) expect(ordering.has(new URL(url).origin), url).toBe(true);
  });
});
