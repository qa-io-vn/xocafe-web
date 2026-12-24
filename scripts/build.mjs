// Builds the static site into dist/. No framework: plain Node, template literals, copied assets.
// usage: node scripts/build.mjs            (output: dist/)
import { readFile, writeFile, mkdir, rm, cp, readdir, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { context, layout } from '../src/templates/layout.mjs';
import { PAGES, PAGES_EN, notFound, bookingAreas } from '../src/templates/pages.mjs';
import { FORM_LIMITS, NOTE_SEP, aboutMax, icon } from '../src/templates/lib.mjs';
import { DISH_WIDTHS, SHELF_WIDTHS, shelfDishes } from '../src/templates/art.mjs';
import { allDishes, menuJsonLd, menuProblems } from '../src/templates/mon.mjs';
import { businessJsonLd } from '../src/templates/layout.mjs';
import { pxToRem, strip } from './css.mjs';
import { shipDatMon } from './dat-mon.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// SITE_DATA, MENU_DATA and DIST_DIR are only for tests; normal builds read data/ and write dist/.
const dist = path.resolve(process.env.DIST_DIR || path.join(root, 'dist'));
const read = async (env, file) => JSON.parse(await readFile(path.resolve(process.env[env] || path.join(root, 'data', file)), 'utf8'));
const data = await read('SITE_DATA', 'site.json');
const menu = await read('MENU_DATA', 'thuc-don.json');

const realDate = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
};
const chars = (s) => [...String(s)].length;

function validate(d) {
  if (!/^https:\/\/.+\/$/.test(d.site.baseUrl)) throw new Error('site.baseUrl must be an https URL ending with /');
  if (!/^\/.*\/$|^\/$/.test(d.site.basePath)) throw new Error('site.basePath must start and end with /');
  for (const k of ['contact', 'zalo', 'shop', 'events', 'careers', 'blog', 'booking', 'forms', 'seats', 'notFound']) if (!d[k]) throw new Error(`data/site.json is missing "${k}"`);

  // the links guests tap: only the two services meant, or null for "not known"
  const { chatUrl = null } = d.zalo;
  if (chatUrl !== null && !/^https:\/\/zalo\.me\/[\w./-]+$/.test(chatUrl)) throw new Error('zalo.chatUrl must be null or an address that starts with https://zalo.me/');
  const { mapsLink = null, openFrom = null, openTo = null } = d.contact;
  if (mapsLink !== null && !/^https:\/\/(maps\.app\.goo\.gl|www\.google\.com\/maps)\//.test(mapsLink)) throw new Error('contact.mapsLink must be null or a Google Maps address');
  for (const t of [openFrom, openTo]) if (t !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) throw new Error('contact.openFrom and contact.openTo must be null or HH:MM');

  // The forms post to the shop's web-requests endpoint only when forms.endpoint AND forms.store are both set.
  const { endpoint, store = null } = d.forms;
  if (endpoint !== null && (typeof endpoint !== 'string' || !/^https:\/\//.test(endpoint))) throw new Error('forms.endpoint must be null or an https URL');
  if (endpoint !== null) {
    const u = new URL(endpoint);
    if (u.username || u.password || u.search || u.hash) throw new Error('forms.endpoint must be a plain https URL (no user, password, query or #fragment)');
  }
  if (store !== null && (typeof store !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(store))) {
    throw new Error("forms.store must be null or the store's customer code (1-40 of A-Z a-z 0-9 _ -)");
  }
  if ((endpoint === null) !== (store === null)) console.warn('Note: forms.endpoint and forms.store must both be set before the forms send anything; until then they only copy to Zalo.');

  // every tile names an icon of the brand (or a mascot)
  for (const [where, list] of [['shop.items', d.shop.items], ['shop.services', d.shop.services], ['events.items', d.events.items], ['careers.perks', d.careers.perks], ['blog.categories', d.blog.categories]]) {
    for (const i of list) if (!i.art) try { icon(i.icon); } catch (e) { throw new Error(`${where} "${i.name ?? i.title ?? i.label}": ${e.message}`); }
  }

  // What the forms send must fit the endpoint's limits whatever the visitor types.
  for (const ev of d.events.items) {
    if ((ev.date ?? null) !== null && !realDate(ev.date)) throw new Error(`events.items "${ev.id}": date must be null or a real YYYY-MM-DD`);
    if ((ev.time ?? null) !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(ev.time)) throw new Error(`events.items "${ev.id}": time must be null or HH:MM (the start)`);
    if (ev.action === 'register' && chars(ev.title) > FORM_LIMITS.subject) throw new Error(`events.items "${ev.id}": title must be at most ${FORM_LIMITS.subject} characters`);
  }
  for (const j of d.careers.jobs) if (chars(j.title) > FORM_LIMITS.subject) throw new Error(`careers.jobs "${j.id}": title must be at most ${FORM_LIMITS.subject} characters`);
  if (aboutMax(d.careers.shifts) < 200) throw new Error('careers.shifts are too long: the application note would leave under 200 characters for the introduction');
  const longestArea = Math.max(...bookingAreas(d).map(chars));
  if ('Khu vực: '.length + longestArea + NOTE_SEP.length + FORM_LIMITS.bookingNote > FORM_LIMITS.note) throw new Error('seats[].name is too long for the booking note');
}
validate(data);
const wrong = menuProblems(menu);
if (wrong.length) throw new Error(`data/thuc-don.json:\n - ${wrong.join('\n - ')}`);
// every dish has its drawing (scripts/make-brand-art.mjs makes them); a dish on the counter also has the large ones
const shelf = shelfDishes(menu);
for (const d of allDishes(menu)) {
  for (const w of shelf.includes(d.ma) ? [...DISH_WIDTHS, ...SHELF_WIDTHS] : DISH_WIDTHS) {
    await access(path.join(root, 'src', 'art', 'mon', `${d.ma}-${w}.webp`)).catch(() => {
      throw new Error(`"${d.vi}": the drawing src/art/mon/${d.ma}-${w}.webp is missing (run scripts/make-brand-art.mjs)`);
    });
  }
}

await rm(dist, { recursive: true, force: true });
await mkdir(path.join(dist, 'assets'), { recursive: true });
await mkdir(path.join(dist, 'en'), { recursive: true });

// assets (a drawing of a dish that is not on the menu any more is not published)
const wanted = new Set(allDishes(menu).flatMap((d) => (shelf.includes(d.ma) ? [...DISH_WIDTHS, ...SHELF_WIDTHS] : DISH_WIDTHS).map((w) => `${d.ma}-${w}.webp`)));
await cp(path.join(root, 'src', 'art'), path.join(dist, 'assets', 'art'), { recursive: true, filter: (src) => path.basename(path.dirname(src)) !== 'mon' || wanted.has(path.basename(src)) });
await cp(path.join(root, 'src', 'fonts'), path.join(dist, 'assets', 'fonts'), { recursive: true });
await writeFile(path.join(dist, 'assets', 'main.css'), strip(pxToRem(await readFile(path.join(root, 'src', 'css', 'main.css'), 'utf8'))));
await cp(path.join(root, 'src', 'js', 'site.js'), path.join(dist, 'assets', 'site.js'));
for (const f of await readdir(path.join(root, 'src', 'static'))) {
  const dest = f === 'og.png' ? path.join(dist, 'assets', f) : path.join(dist, f);
  await cp(path.join(root, 'src', 'static', f), dest);
}
await writeFile(path.join(dist, '.nojekyll'), '');

// pages
const base = data.site.baseUrl;
const urls = [];
for (const [lang, folder, pages] of [['vi', '', PAGES], ['en', 'en/', PAGES_EN]]) {
  const ctx = context(data, menu, lang);
  for (const p of pages) {
    const url = base + folder + (p.file === 'index.html' ? '' : p.file);
    const jsonLd = p.key === 'home' && lang === 'vi' ? [businessJsonLd(data)] : p.key === 'menu' ? [menuJsonLd(menu, lang, url, `${data.site.name} · ${p.title}`)] : [];
    const page = { ...p, description: typeof p.description === 'function' ? p.description(ctx) : p.description, bodyClass: `page-${p.key}`, jsonLd };
    await writeFile(path.join(dist, folder, p.file), layout(ctx, page, p.render(ctx)));
    urls.push(url);
  }
}
const ctx = context(data, menu);
await writeFile(
  path.join(dist, '404.html'),
  layout(ctx, { key: 'notfound', file: '404.html', title: 'Không tìm thấy trang', description: 'Trang bạn tìm không có trên website của quán. Em Ngơ tìm mãi cũng chưa thấy.', base: true, noindex: true, bodyClass: 'page-404' }, notFound(ctx)),
);

// the web ordering page (prebuilt/dat-mon/ -> dat-mon/), checked and copied untouched; never in the sitemap
const orderingFiles = await shipDatMon(dist);

// sitemap + robots (absolute URLs come from site.baseUrl)
await writeFile(
  path.join(dist, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc></url>`).join('\n')}\n</urlset>\n`,
);
await writeFile(path.join(dist, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${base}sitemap.xml\n`);

console.log(`Built ${urls.length + 1} pages into ${path.relative(root, dist) || '.'}/${orderingFiles ? ` and the ordering page (${orderingFiles} files) into dat-mon/` : ''}`);
