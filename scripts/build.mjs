// Builds the static site into dist/. No framework: plain Node, template literals, copied assets.
// usage: node scripts/build.mjs            (output: dist/)
import { readFile, writeFile, mkdir, rm, cp, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { layout } from '../src/templates/layout.mjs';
import { PAGES, notFound } from '../src/templates/pages.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// SITE_DATA and DIST_DIR are only for tests; normal builds read data/site.json and write dist/.
const dist = path.resolve(process.env.DIST_DIR || path.join(root, 'dist'));
const data = JSON.parse(await readFile(path.resolve(process.env.SITE_DATA || path.join(root, 'data', 'site.json')), 'utf8'));

function validate(d) {
  if (!/^https:\/\/zalo\.me\//.test(d.zalo.miniAppUrl)) throw new Error('zalo.miniAppUrl must start with https://zalo.me/');
  if (d.forms.endpoint !== null && !/^https:\/\//.test(d.forms.endpoint)) throw new Error('forms.endpoint must be null or an https URL');
  if (!/^https:\/\/.+\/$/.test(d.site.baseUrl)) throw new Error('site.baseUrl must be an https URL ending with /');
  if (!/^\/.*\/$|^\/$/.test(d.site.basePath)) throw new Error('site.basePath must start and end with /');
  for (const k of ['menu', 'shop', 'events', 'careers', 'blog', 'story', 'booking']) if (!d[k]) throw new Error(`data/site.json is missing "${k}"`);
}
validate(data);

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

// pages
for (const p of PAGES) {
  const html = layout(data, { ...p, bodyClass: p.key === 'home' ? 'page-home' : `page-${p.key}` }, p.render(data));
  await writeFile(path.join(dist, p.file), html);
}
await writeFile(
  path.join(dist, '404.html'),
  layout(
    data,
    { key: 'notfound', file: '404.html', title: 'Không tìm thấy trang', description: 'Trang bạn tìm không có ở đây. Em Ngơ tìm mãi cũng chưa thấy.', base: true, noindex: true, bodyClass: 'page-404' },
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

console.log(`Built ${PAGES.length + 1} pages into ${path.relative(root, dist) || '.'}/`);
