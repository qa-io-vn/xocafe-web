import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { test, expect } from './fixtures.js';
import { context, csp, layout } from '../../src/templates/layout.mjs';
import { events, careers } from '../../src/templates/pages.mjs';
import { aboutMax, FORM_LIMITS, NOTE_SEP } from '../../src/templates/lib.mjs';
import { root, ENDPOINT, ORIGIN, STORE, buildWith, removeBuild, configure, cspOf } from './endpoint-helpers.js';

/*
 * forms.endpoint / forms.store: unit tests of the template functions (no browser) and integration tests of the real
 * build script (data file in, dist/ out). ISTQB techniques: equivalence partitions and boundary values on the
 * configuration (store code 40/41 characters, titles 100/101, dates and times valid/invalid), a decision table for
 * the CSP (endpoint null/set x store null/set), and error guessing (query strings, credentials in the URL).
 */

const site = async () => JSON.parse(await readFile(path.join(root, 'data', 'site.json'), 'utf8'));
const menu = JSON.parse(await readFile(path.join(root, 'data', 'thuc-don.json'), 'utf8'));
/** What a template is given: the data, the menu, the language. */
const at = (d) => context(d, menu);
const directives = (policy) => Object.fromEntries(policy.split(';').map((s) => s.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));

test.describe('Unit: csp()', () => {
  test("endpoint null -> connect-src is exactly 'self'", () => {
    expect(directives(csp({ forms: { endpoint: null, store: null } }))['connect-src']).toEqual(["'self'"]);
    expect(directives(csp({ forms: { endpoint: null, store: STORE } }))['connect-src']).toEqual(["'self'"]);
  });

  for (const [endpoint, origin] of [
    ['https://abcdefghijklmnop.supabase.co/functions/v1/web-requests', 'https://abcdefghijklmnop.supabase.co'],
    ['https://api.example.test:8443/functions/v1/web-requests', 'https://api.example.test:8443'],
    ['https://API.Example.test/x/', 'https://api.example.test'],
  ]) {
    test(`endpoint ${endpoint} -> connect-src 'self' plus the origin only (${origin})`, () => {
      const d = directives(csp({ forms: { endpoint, store: null } }));
      expect(d['connect-src']).toEqual(["'self'", origin]);
      // every other directive is the same as with no endpoint
      const base = directives(csp({ forms: { endpoint: null } }));
      for (const k of Object.keys(base)) if (k !== 'connect-src') expect(d[k], k).toEqual(base[k]);
    });
  }

  test('an endpoint that is not a URL is refused', () => {
    expect(() => csp({ forms: { endpoint: 'not a url' } })).toThrow(/forms.endpoint/);
  });
});

test.describe('Unit: templates', () => {
  test('aboutMax leaves room for "Ca: <every shift> · " in the 500-character note', () => {
    expect(FORM_LIMITS.note).toBe(500);
    expect(NOTE_SEP).toBe(' · ');
    expect(aboutMax(['Sáng', 'Chiều', 'Tối', 'Cuối tuần'])).toBe(500 - 'Ca: Sáng, Chiều, Tối, Cuối tuần · '.length);
    expect(aboutMax(['Sáng', 'Chiều', 'Tối', 'Cuối tuần'])).toBe(466);
    expect(aboutMax(['Sáng'])).toBe(489);
  });

  test('workshop options carry the title, and the date and start time only when both are set', async () => {
    const d = await site();
    d.events.items[0] = { ...d.events.items[0], title: 'Sổ "da" <A6> & mực', date: '2027-01-16', time: '09:00' };
    d.events.items[1] = { ...d.events.items[1], date: '2027-01-20', time: null }; // half set: not sendable
    const html = events(at(d));
    const options = [...html.matchAll(/<option [^>]*>/g)].map((m) => m[0]);
    expect(options).toHaveLength(d.events.items.filter((e) => e.action === 'register').length);
    expect(options[0]).toBe('<option value="so-da" data-title="Sổ &quot;da&quot; &lt;A6&gt; &amp; mực" data-date="2027-01-16" data-time="09:00">');
    expect(options[1]).toBe('<option value="pha-phin" data-title="Pha phin tại nhà cho người mới">');
  });

  test('the application textarea maxlength is aboutMax of the shifts; names are limited to 60', async () => {
    const d = await site();
    const html = careers(at(d));
    expect(html).toContain(`<textarea id="job-about" name="about" rows="3" placeholder="" maxlength="${aboutMax(d.careers.shifts)}"></textarea>`);
    expect(html).toContain('autocomplete="name" maxlength="60"');
  });

  test('the page config carries endpoint and store (null when unset), safely escaped', async () => {
    const d = await site();
    const page = { key: 'booking', file: 'dat-ban.html', title: 'Đặt bàn', description: 'x' };
    const cfg = (html) => JSON.parse(html.match(/<script type="application\/json" id="xo-config">([^<]*)<\/script>/)[1]);
    expect(cfg(layout(at(d), page, ''))).toMatchObject({ endpoint: null, store: null });
    const on = { ...d, forms: { ...d.forms, endpoint: ENDPOINT, store: STORE } };
    expect(cfg(layout(at(on), page, ''))).toMatchObject({ endpoint: ENDPOINT, store: STORE });
    const sneaky = { ...d, forms: { ...d.forms, store: '</script><script>alert(1)</script>' } };
    expect(layout(at(sneaky), page, '')).not.toContain('</script><script>alert(1)');
  });
});

test.describe('Integration: the committed data and the build', () => {
  test('data/site.json is committed with forms.endpoint and forms.store null, and events have date/time fields', async () => {
    const d = await site();
    expect(d.forms.endpoint).toBeNull();
    expect(d.forms.store).toBeNull();
    for (const ev of d.events.items) {
      expect(ev, ev.id).toHaveProperty('date');
      expect(ev, ev.id).toHaveProperty('time');
    }
  });

  // decision table: endpoint x store -> connect-src on every page (404 included)
  const rules = [
    ['endpoint null, store null', { endpoint: null, store: null }, ["'self'"]],
    ['endpoint null, store set', { endpoint: null, store: STORE }, ["'self'"]],
    ['endpoint set, store null', { endpoint: ENDPOINT, store: null }, ["'self'", ORIGIN]],
    ['endpoint set, store set', { endpoint: ENDPOINT, store: STORE }, ["'self'", ORIGIN]],
  ];
  for (const [label, forms, connect] of rules) {
    test(`CSP decision table: ${label} -> connect-src ${connect.join(' ')} on every page`, async () => {
      const b = await buildWith(configure(forms));
      try {
        expect(b.status, b.stderr).toBe(0);
        const files = [...(await readdir(b.dir)), ...(await readdir(path.join(b.dir, 'en'))).map((f) => `en/${f}`)].filter((f) => f.endsWith('.html'));
        expect(files).toHaveLength(14);
        for (const f of files) {
          const html = await readFile(path.join(b.dir, f), 'utf8');
          expect(cspOf(html)['connect-src'], f).toEqual(connect);
          expect(html.match(/Content-Security-Policy" content="([^"]+)"/)[1], f).not.toContain('/functions'); // never the path
          const cfg = JSON.parse(html.match(/id="xo-config">([^<]*)</)[1]);
          expect({ endpoint: cfg.endpoint, store: cfg.store }, f).toEqual(forms);
        }
        if ((forms.endpoint === null) !== (forms.store === null)) expect(b.stderr).toContain('must both be set');
        else expect(b.stderr).toBe('');
      } finally {
        await removeBuild(b);
      }
    });
  }

  const refused = [
    ['an http endpoint', (d) => (d.forms.endpoint = 'http://api.example.test/functions/v1/web-requests'), 'forms.endpoint must be null or an https URL'],
    ['an endpoint with a query string', (d) => (d.forms.endpoint = `${ENDPOINT}?apikey=abc`), 'plain https URL'],
    ['an endpoint with a user and password', (d) => (d.forms.endpoint = 'https://user:pass@api.example.test/x'), 'plain https URL'],
    ['an endpoint with a #fragment', (d) => (d.forms.endpoint = `${ENDPOINT}#x`), 'plain https URL'],
    ['a store with a space', (d) => (d.forms.store = 'xo ecopark'), 'forms.store must be null'],
    ['a store of 41 characters', (d) => (d.forms.store = 'a'.repeat(41)), 'forms.store must be null'],
    ['an empty store', (d) => (d.forms.store = ''), 'forms.store must be null'],
    ['a store that is a number', (d) => (d.forms.store = 42), 'forms.store must be null'],
    ['an impossible event date (30 Feb)', (d) => (d.events.items[0].date = '2027-02-30'), 'date must be null or a real YYYY-MM-DD'],
    ['an event date written d/m/y', (d) => (d.events.items[0].date = '16/01/2027'), 'date must be null or a real YYYY-MM-DD'],
    ['an event time 24:00', (d) => (d.events.items[0].time = '24:00'), 'time must be null or HH:MM'],
    ['an event time without a leading zero', (d) => (d.events.items[0].time = '9:00'), 'time must be null or HH:MM'],
    ['a workshop title of 101 characters', (d) => (d.events.items[0].title = 'x'.repeat(101)), 'title must be at most 100 characters'],
    ['a job title of 101 characters', (d) => (d.careers.jobs[0].title = 'x'.repeat(101)), 'title must be at most 100 characters'],
  ];
  for (const [label, change, message] of refused) {
    test(`the build refuses ${label}`, async () => {
      const b = await buildWith((d) => {
        change(d);
        return d;
      });
      try {
        expect(b.status).not.toBe(0);
        expect(b.stderr).toContain(message);
      } finally {
        await removeBuild(b);
      }
    });
  }

  test('the build accepts the limits themselves: a 40-character store with _ and -, titles of 100, a full event date and time', async () => {
    const store = 'Ab_-'.repeat(10);
    const b = await buildWith((d) => {
      d.forms.endpoint = ENDPOINT;
      d.forms.store = store;
      d.events.items[0].title = 'x'.repeat(100);
      d.events.items[0].date = '2028-02-29';
      d.events.items[0].time = '23:59';
      d.careers.jobs[0].title = 'y'.repeat(100);
      return d;
    });
    try {
      expect(b.status, b.stderr).toBe(0);
      const html = await readFile(path.join(b.dir, 'su-kien.html'), 'utf8');
      expect(html).toContain(`data-title="${'x'.repeat(100)}" data-date="2028-02-29" data-time="23:59"`);
      expect(await readFile(path.join(b.dir, 'tuyen-dung.html'), 'utf8')).toContain(`"store":"${store}"`);
    } finally {
      await removeBuild(b);
    }
  });
});
