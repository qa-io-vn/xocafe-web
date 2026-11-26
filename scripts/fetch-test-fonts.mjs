// Dev helper: downloads the Google Fonts CSS + woff2 files once, so tests and screenshots can run offline.
// The CSS is rewritten to point at https://fonts.gstatic.com/fixture/<file>, which the Playwright route serves from disk.
import { writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { FONTS_URL } from './fonts-url.mjs';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36';
const dir = new URL('../tests/fixtures/fonts/', import.meta.url);
await mkdir(dir, { recursive: true });
let css = await (await fetch(FONTS_URL, { headers: { 'User-Agent': UA } })).text();
const urls = [...new Set([...css.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)].map((m) => m[1]))];
for (const u of urls) {
  const name = createHash('sha1').update(u).digest('hex').slice(0, 12) + '.woff2';
  const buf = Buffer.from(await (await fetch(u)).arrayBuffer());
  await writeFile(new URL(name, dir), buf);
  css = css.split(u).join('https://fonts.gstatic.com/fixture/' + name);
  console.log(name, buf.length);
}
await writeFile(new URL('fonts.css', dir), css);
console.log('files:', urls.length);
