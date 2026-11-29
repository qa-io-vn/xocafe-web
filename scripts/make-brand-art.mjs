// One-off helper: makes the site's Xô Đây brand files from the brand's "xo-day/v2" folder (read only).
// usage: node scripts/make-brand-art.mjs <path to the brand folder xo-day/v2>
//
//   logo   src/art/xo-day-logo-ngang-mau.svg, src/art/xo-day-logo-ngang-nen-toi.svg
//          (logo A2 "Ô đây", the standard master: for tiles 40 px tall and up, as in the header and the footer)
//   icons  src/static/favicon.svg, favicon-32.png, apple-touch-icon.png
//          (the four tiles alone, the small master with the heavier steam, on a Kem Sữa ground)
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { optimize } from 'svgo';

const [, , v2Arg] = process.argv;
if (!v2Arg) throw new Error('usage: make-brand-art.mjs <path to the brand folder xo-day/v2>');
const v2 = path.resolve(v2Arg);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const art = path.join(root, 'src', 'art');
const statics = path.join(root, 'src', 'static');
await mkdir(art, { recursive: true });

const CREAM = '#F6EEDF';
const svgoConfig = {
  multipass: true,
  floatPrecision: 2,
  plugins: ['preset-default', 'removeDimensions', 'removeTitle', 'removeDesc', 'removeMetadata', 'removeComments', 'removeScripts'],
};
const kb = (n) => `${(n / 1024).toFixed(1)} kB`;

// ---- logo: the horizontal lockup for light and for dark grounds ------------------------------------------
for (const name of ['xo-day-logo-ngang-mau.svg', 'xo-day-logo-ngang-nen-toi.svg']) {
  const raw = await readFile(path.join(v2, 'logo', 'svg', name), 'utf8');
  const { data } = optimize(raw, svgoConfig);
  await writeFile(path.join(art, name), data);
  console.log(name, kb(raw.length), '->', kb(data.length));
}

// ---- icons: the tiles on a Kem Sữa square ----------------------------------------------------------------
// `share` is how much of the square the four tiles take. A browser tab shows the whole square; a phone's home
// screen rounds the corners, so the touch icon keeps a wider margin.
const tilesRaw = await readFile(path.join(v2, 'logo', 'svg', 'xo-day-bieu-tuong-nho-mau.svg'), 'utf8');
const tilesBox = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(tilesRaw);
if (!tilesBox || tilesBox[1] !== tilesBox[2]) throw new Error('the tiles file must have a square viewBox starting at 0 0');
const side = Number(tilesBox[1]);
const tilesInner = tilesRaw.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
const icon = (share) => {
  const offset = (side * (1 - share)) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}"><rect width="${side}" height="${side}" fill="${CREAM}"/><g transform="translate(${offset} ${offset}) scale(${share})">${tilesInner}</g></svg>`;
};
const favicon = optimize(icon(0.8), svgoConfig).data;
await writeFile(path.join(statics, 'favicon.svg'), favicon);
console.log('favicon.svg', kb(favicon.length));
for (const [file, size, share] of [
  ['favicon-32.png', 32, 0.8],
  ['apple-touch-icon.png', 180, 0.64],
]) {
  const png = await sharp(Buffer.from(icon(share)), { density: 300 }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();
  await writeFile(path.join(statics, file), png);
  console.log(file, kb(png.length));
}
