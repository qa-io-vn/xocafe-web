// Builds the static site into dist/. No framework: plain Node, template literals, copied assets.
// usage: node scripts/build.mjs            (output: dist/)
import { readFile, writeFile, mkdir, rm, cp, readdir, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { layout } from '../src/templates/layout.mjs';
import { PAGES, notFound, bookingAreas } from '../src/templates/pages.mjs';
import { FORM_LIMITS, NOTE_SEP, aboutMax } from '../src/templates/lib.mjs';
import { shipDatMon } from './dat-mon.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// SITE_DATA and DIST_DIR are only for tests; normal builds read data/site.json and write dist/.
const dist = path.resolve(process.env.DIST_DIR || path.join(root, 'dist'));
const data = JSON.parse(await readFile(path.resolve(process.env.SITE_DATA || path.join(root, 'data', 'site.json')), 'utf8'));

const realDate = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
};
const chars = (s) => [...String(s)].length;

function validate(d) {
  if (!/^https:\/\/zalo\.me\//.test(d.zalo.miniAppUrl)) throw new Error('zalo.miniAppUrl must start with https://zalo.me/');
  if (!/^https:\/\/.+\/$/.test(d.site.baseUrl)) throw new Error('site.baseUrl must be an https URL ending with /');
  if (!/^\/.*\/$|^\/$/.test(d.site.basePath)) throw new Error('site.basePath must start and end with /');
  for (const k of ['menu', 'shop', 'events', 'careers', 'blog', 'story', 'booking', 'forms']) if (!d[k]) throw new Error(`data/site.json is missing "${k}"`);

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

  // The home page's best sellers: a name and the brand's drawing; a description and a price only once confirmed.
  if (d.bestSellers !== undefined && !Array.isArray(d.bestSellers)) throw new Error('bestSellers must be a list (it may be empty)');
  for (const b of d.bestSellers ?? []) {
    if (typeof b?.name !== 'string' || !b.name.trim()) throw new Error('bestSellers: every dish needs a name');
    if (typeof b.art !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(b.art)) throw new Error(`bestSellers "${b.name}": art must be the drawing's name in small letters, digits and hyphens`);
    if (b.price !== undefined && b.price !== null && typeof b.price !== 'string' && !(Number.isInteger(b.price) && b.price >= 0)) throw new Error(`bestSellers "${b.name}": price must be a whole number of dong, a text or null`);
    if (b.desc !== undefined && b.desc !== null && typeof b.desc !== 'string') throw new Error(`bestSellers "${b.name}": desc must be a text or left out`);
  }

  // Every menu price says where it comes from: the POS catalogue, or a sample the owner chose until the POS sells the dish.
  for (const h of d.menu.houses ?? []) {
    for (const i of h.items ?? []) {
      if (i.priceSource !== undefined && !['pos', 'owner-sample'].includes(i.priceSource)) throw new Error(`menu "${i.name}": priceSource must be "pos" or "owner-sample"`);
      if (Number.isInteger(i.price) && i.priceSource === undefined) throw new Error(`menu "${i.name}": a price needs its priceSource ("pos" or "owner-sample")`);
    }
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
// every best seller needs its two drawing files (scripts/make-brand-art.mjs makes them)
for (const b of data.bestSellers ?? []) {
  for (const f of [`mon-${b.art}.webp`, `mon-${b.art}-2x.webp`]) {
    await access(path.join(root, 'src', 'art', f)).catch(() => {
      throw new Error(`bestSellers "${b.name}": the drawing src/art/${f} is missing (run scripts/make-brand-art.mjs)`);
    });
  }
}

await rm(dist, { recursive: true, force: true });
await mkdir(path.join(dist, 'assets', 'art'), { recursive: true });

// assets
for (const f of await readdir(path.join(root, 'src', 'art'))) await cp(path.join(root, 'src', 'art', f), path.join(dist, 'assets', 'art', f));
await cp(path.join(root, 'src', 'css', 'main.css'), path.join(dist, 'assets', 'main.css'));
await cp(path.join(root, 'src', 'js', 'site.js'), path.join(dist, 'assets', 'site.js'));
for (const f of await readdir(path.join(root, 'src', 'static'))) {
  const dest = f === 'og.png' ? path.join(dist, 'assets', f) : path.join(dist, f);
  await cp(path.join(root, 'src', 'static', f), dest);
}
await writeFile(path.join(dist, '.nojekyll'), '');

// the web ordering page (prebuilt/dat-mon/ -> dat-mon/), checked and copied untouched; never in the sitemap. It ships
// before the pages are written, because the order buttons lead to it only when it is there: the build alone decides
// data.orderingPage (whatever data/site.json says), so a build without the page never links to a missing folder.
const orderingFiles = await shipDatMon(dist);
data.orderingPage = orderingFiles > 0;

// pages
for (const p of PAGES) {
  const html = layout(data, { ...p, bodyClass: p.key === 'home' ? 'page-home' : `page-${p.key}` }, p.render(data));
  await writeFile(path.join(dist, p.file), html);
}
await writeFile(
  path.join(dist, '404.html'),
  layout(
    data,
    { key: 'notfound', file: '404.html', title: 'Không tìm thấy trang', description: 'Trang bạn tìm không có trên website của quán. Em Ngơ tìm mãi cũng chưa thấy.', base: true, noindex: true, bodyClass: 'page-404' },
    notFound(data),
  ),
);

// sitemap + robots (absolute URLs come from site.baseUrl)
const base = data.site.baseUrl;
const urls = PAGES.map((p) => base + (p.file === 'index.html' ? '' : p.file));
await writeFile(
  path.join(dist, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc></url>`).join('\n')}\n</urlset>\n`,
);
await writeFile(path.join(dist, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${base}sitemap.xml\n`);

console.log(`Built ${PAGES.length + 1} pages into ${path.relative(root, dist) || '.'}/${orderingFiles ? ` and the ordering page (${orderingFiles} files) into dat-mon/` : ''}`);
