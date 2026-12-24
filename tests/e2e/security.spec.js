import { readFile, readdir, mkdtemp, rm } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, EVERY, BASE_URL } from './fixtures.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dist = path.join(root, 'dist');

async function htmlFiles() {
  return [...(await readdir(dist)), ...(await readdir(path.join(dist, 'en'))).map((f) => `en/${f}`)].filter((f) => f.endsWith('.html'));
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
      expect(d['style-src'], f).toEqual(["'self'"]);
      expect(d['font-src'], f).toEqual(["'self'"]);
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
          expect(attrs, `${f}: only same-origin scripts`).toMatch(/^ src="(\.\.\/)?assets\/site\.js" defer$/);
          expect(body.trim(), `${f}: no inline code`).toBe('');
        }
      }
      expect(html).not.toMatch(/<(iframe|object|embed|form[^>]*action=)/i);
    }
  });

  test('the only outside addresses are the shop’s Zalo chat and its place on Google Maps', async () => {
    // www.w3.org (the SVG namespace) and schema.org (the structured data's vocabulary) are names, not requests:
    // "no cookies, no storage, no third-party requests on any page" below proves the browser talks to neither
    const allowed = new Set(['zalo.me', 'maps.app.goo.gl', new URL(BASE_URL).host, 'www.w3.org', 'schema.org']);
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

  test('no secrets, keys or tokens in dist/ or in tracked source files', async () => {
    const patterns = [
      /AKIA[0-9A-Z]{16}/,
      /AIza[0-9A-Za-z_-]{35}/,
      /sk_(live|test)_[0-9a-zA-Z]{16,}/,
      /ghp_[0-9A-Za-z]{30,}/,
      /github_pat_[0-9A-Za-z_]{30,}/,
      /xox[baprs]-[0-9A-Za-z-]{10,}/,
      /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
      /eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/, // JWT
      /(api[_-]?key|secret|passw(or)?d|token)\s*[:=]\s*["'][^"']{12,}["']/i,
    ];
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

  test('no bank account, no payment code and nothing internal in what is published or in the data', async () => {
    const texts = [];
    for (const f of ['data/site.json', 'data/thuc-don.json', 'src/templates/loi-van.mjs', 'src/templates/pages.mjs', 'src/templates/chinh.mjs']) texts.push([f, await readFile(path.join(root, f), 'utf8')]);
    for (const f of await htmlFiles()) texts.push([f, await readFile(path.join(dist, f), 'utf8')]);
    for (const [f, text] of texts) {
      expect(text.normalize('NFC').match(/số tài khoản|VietQR|napas|ngân hàng|vietcombank|techcombank|\bSTK\b|\bMST\b|mã số thuế|hộ kinh doanh|kiem-ke|brand-book\/|D:[\\/]/i)?.[0], f).toBeUndefined();
      expect(text.match(/\b\d{12,}\b/)?.[0], `${f}: a long number like an account or a tax code`).toBeUndefined();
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
    for (const p of EVERY) {
      await page.goto(p.file);
      await page.waitForLoadState('networkidle');
      const storage = await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length, cookie: document.cookie }));
      expect(storage, p.file).toEqual({ local: 0, session: 0, cookie: '' });
    }
    expect([...hosts]).toEqual(['localhost']); // what thong-tin.html promises: no tracking, no outside request
    expect(await context.cookies()).toEqual([]);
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
