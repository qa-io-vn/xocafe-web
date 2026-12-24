// Link checker for the built site (dist/): every internal link, asset, #fragment, CSS url(), sitemap entry and
// Open Graph URL must resolve to a real file (and a real id) inside the output folder. External links are only
// checked for shape (https), never fetched. Exit code 1 on any problem.
// usage: node scripts/check-links.mjs [dist folder]
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.resolve(process.argv[2] || path.join(root, 'dist'));
const siteCfg = JSON.parse(await readFile(path.join(root, 'data', 'site.json'), 'utf8')).site;
const site = siteCfg;

const problems = [];
let checked = 0;
const idCache = new Map();

const exists = async (p) => stat(p).then((s) => s.isFile(), () => false);
async function idsOf(file) {
  if (!idCache.has(file)) {
    const html = await readFile(file, 'utf8');
    idCache.set(file, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
  }
  return idCache.get(file);
}

/** Resolve a reference found in `fromFile` (a path inside dist) to a file path inside dist, or null for external. */
function resolveRef(ref, fromFile) {
  if (/^(mailto:|tel:|data:)/.test(ref)) return null;
  if (/^https?:\/\//.test(ref)) {
    if (ref.startsWith(site.baseUrl)) return { file: path.join(dist, ref.slice(site.baseUrl.length).split('#')[0].replace(/(^|\/)$/, '$1index.html')), hash: ref.split('#')[1] };
    return null;
  }
  if (ref.startsWith('//')) {
    problems.push(`${rel(fromFile)}: protocol-relative reference "${ref}"`);
    return null;
  }
  if (ref.startsWith('/')) {
    problems.push(`${rel(fromFile)}: root-absolute reference "${ref}" (breaks under a sub-path)`);
    return null;
  }
  const [pathPart, hash] = ref.split('#');
  const base = pathPart === '' ? fromFile : path.resolve(path.dirname(fromFile), pathPart.split('?')[0]);
  return { file: base, hash };
}
const rel = (f) => path.relative(dist, f).split(path.sep).join('/');
/** The URLs of a srcset attribute ("a.webp 1x, b.webp 2x" -> ["a.webp", "b.webp"]). */
const srcsetUrls = (value) =>
  value
    .split(',')
    .map((part) => part.trim().split(/\s+/)[0])
    .filter(Boolean);

async function check(ref, fromFile, what) {
  const r = resolveRef(ref, fromFile);
  if (!r) {
    if (/^http:\/\//.test(ref)) problems.push(`${rel(fromFile)}: insecure http link "${ref}"`);
    return;
  }
  checked++;
  if (!r.file.startsWith(dist)) return problems.push(`${rel(fromFile)}: ${what} "${ref}" escapes the output folder`);
  if (!(await exists(r.file))) return problems.push(`${rel(fromFile)}: ${what} "${ref}" -> missing file ${rel(r.file)}`);
  if (r.hash && r.file.endsWith('.html')) {
    if (!(await idsOf(r.file)).has(r.hash)) problems.push(`${rel(fromFile)}: ${what} "${ref}" -> no id "${r.hash}" in ${rel(r.file)}`);
  }
}

const files = (await readdir(dist, { recursive: true })).map((f) => f.split(path.sep).join('/'));
const htmlFiles = files.filter((f) => f.endsWith('.html'));
// The web ordering page (dat-mon/, scripts/dat-mon.mjs) is a single-page app built elsewhere: its own index.html is
// checked like a page (every reference resolves), but it is not a page of the site (no sitemap entry), and the files
// its scripts load at run time are referenced from code, not from HTML or CSS, so the orphan rule does not apply there.
const ORDERING = 'dat-mon/';
const sitePages = htmlFiles.filter((f) => !f.startsWith(ORDERING));
if (sitePages.length < 14) problems.push(`expected at least 14 html pages, found ${sitePages.length}`);

for (const f of htmlFiles) {
  const file = path.join(dist, f);
  const rawHtml = await readFile(file, 'utf8');
  // 404.html carries <base href="<site.basePath>"> (the one root-absolute URL, needed so it works from any depth).
  // Check it matches the config and only appears on 404.html, then ignore it.
  const baseTag = rawHtml.match(/<base href="([^"]*)">/);
  if (baseTag && baseTag[1] !== siteCfg.basePath) problems.push(`${f}: <base href> ${baseTag[1]} differs from site.basePath ${siteCfg.basePath}`);
  if (baseTag && f !== '404.html') problems.push(`${f}: <base> is only allowed on 404.html`);
  const html = rawHtml.replace(/<base [^>]*>/, '');
  for (const m of html.matchAll(/\s(href|src)="([^"]*)"/g)) {
    if (m[2] !== '') await check(m[2], file, m[1]);
  }
  for (const m of html.matchAll(/\ssrcset="([^"]*)"/g)) {
    const urls = srcsetUrls(m[1]);
    if (!urls.length) problems.push(`${f}: empty srcset`);
    for (const u of urls) await check(u, file, 'srcset');
  }
  for (const m of html.matchAll(/<meta[^>]+property="og:(?:url|image)"[^>]+content="([^"]+)"/g)) await check(m[1], file, 'og');
  for (const m of html.matchAll(/<meta[^>]+name="twitter:image"[^>]+content="([^"]+)"/g)) await check(m[1], file, 'twitter:image');
  // images need dimensions and alt
  for (const m of html.matchAll(/<img\b[^>]*>/g)) {
    if (!/\salt="/.test(m[0])) problems.push(`${f}: <img> without alt: ${m[0].slice(0, 80)}`);
    if (!/\swidth="\d+"/.test(m[0]) || !/\sheight="\d+"/.test(m[0])) problems.push(`${f}: <img> without width/height: ${m[0].slice(0, 80)}`);
  }
}

// CSS: url() relative to the css file
for (const f of files.filter((x) => x.endsWith('.css'))) {
  const file = path.join(dist, f);
  const css = await readFile(file, 'utf8');
  for (const m of css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) await check(m[1], file, 'css url()');
}

// sitemap
const sm = await readFile(path.join(dist, 'sitemap.xml'), 'utf8');
const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
for (const l of locs) await check(l, path.join(dist, 'sitemap.xml'), 'sitemap loc');
const pages = sitePages.filter((f) => f !== '404.html');
if (locs.length !== pages.length) problems.push(`sitemap lists ${locs.length} urls but there are ${pages.length} indexable pages`);

// robots
const robots = await readFile(path.join(dist, 'robots.txt'), 'utf8');
if (!robots.includes(`Sitemap: ${site.baseUrl}sitemap.xml`)) problems.push('robots.txt does not point at the sitemap');

// every file in dist is referenced by something (no orphans), except well-known files
const referenced = new Set();
for (const f of htmlFiles) {
  const html = await readFile(path.join(dist, f), 'utf8');
  const from = path.posix.dirname(f);
  const add = (ref) => referenced.add(ref.startsWith(site.baseUrl) ? ref.slice(site.baseUrl.length) : path.posix.normalize(path.posix.join(from, ref)));
  for (const m of html.matchAll(/\s(?:href|src|content)="([^"#]+)/g)) add(m[1]);
  for (const m of html.matchAll(/\ssrcset="([^"]*)"/g)) for (const u of srcsetUrls(m[1])) add(u);
}
for (const f of files.filter((x) => x.endsWith('.css'))) {
  const css = await readFile(path.join(dist, f), 'utf8');
  for (const m of css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) referenced.add(path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1])));
}
// (the fonts' licences lie beside the fonts, as the licence asks; nothing links to them)
const ignore = new Set(['sitemap.xml', 'robots.txt', '.nojekyll', '404.html', 'assets/fonts/OFL-Baloo2.txt', 'assets/fonts/OFL-BeVietnamPro.txt', 'assets/fonts/OFL-PatrickHand.txt']);
for (const f of files) {
  if (ignore.has(f) || f.endsWith('/') || !path.extname(f) || f.startsWith(ORDERING)) continue;
  if (!referenced.has(f) && !htmlFiles.includes(f)) problems.push(`orphan file never referenced: ${f}`);
}

if (problems.length) {
  console.error(`Link check FAILED (${problems.length} problems, ${checked} references checked):`);
  for (const p of problems) console.error(' - ' + p);
  process.exit(1);
}
console.log(`Link check OK: ${sitePages.length} pages${htmlFiles.length > sitePages.length ? ' and the ordering page' : ''}, ${checked} references resolved, no orphans.`);
