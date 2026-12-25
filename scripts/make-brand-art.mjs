// One-off helper: makes the site's artwork from the brand book (read only) and writes it into this repository.
// usage: node scripts/make-brand-art.mjs <path to brand-book>        then: node scripts/make-og.mjs, pnpm test
//
//   src/art/*.svg            the logo, the counter line and the three mascots, small enough to stay drawings
//   src/art/*-<width>.webp   the shopfront, the table, the map, the telephone box, the hand: too heavy as SVG
//                            (all drawings come from the book's smooth set, he-thong/hinh-ve/min: no printed dots on a screen;
//                            make it first with  node he-thong/hinh-ve/nguon/min.mjs  in the brand book)
//   src/art/mon/*.webp       one drawing per dish of data/thuc-don.json (every dish needs its file)
//   src/templates/bieu-tuong.mjs   the brand's icons as symbols; a page carries only those it uses
//   src/static/              favicon and touch icon
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { optimize } from 'svgo';
import { DISH_WIDTHS, SHELF_WIDTHS, DRAWINGS, SMOOTH, shelfDishes } from '../src/templates/art.mjs';

const [, , bookArg] = process.argv;
if (!bookArg) throw new Error('usage: make-brand-art.mjs <path to brand-book>');
const book = path.resolve(bookArg);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const art = path.join(root, 'src', 'art');
const kb = (n) => `${(n / 1024).toFixed(1)} kB`;
const menu = JSON.parse(await readFile(path.join(root, 'data', 'thuc-don.json'), 'utf8'));

const svgo = (raw, precision = 2) =>
  optimize(raw, { multipass: true, floatPrecision: precision, plugins: ['preset-default', 'removeDimensions', 'removeTitle', 'removeDesc', 'removeScripts'] }).data;

// ---- drawings that stay SVG ------------------------------------------------------------------------------
await mkdir(path.join(art, 'mon'), { recursive: true });
for (const [from, to, precision] of [
  ['he-thong/logo/dang-dung/svg/xoday-logo-ngang.svg', 'xoday-logo-ngang.svg', 2],
  ['he-thong/logo/dang-dung/svg/xoday-bon-o.svg', 'xoday-bon-o.svg', 2],
  [`${SMOOTH}/quay-rong.svg`, 'quay-rong.svg', 1],
  ['he-thong/linh-vat/boss.svg', 'boss.svg', 2],
  ['he-thong/linh-vat/em-nga.svg', 'em-nga.svg', 2],
  ['he-thong/linh-vat/em-ngo.svg', 'em-ngo.svg', 2],
]) {
  const raw = await readFile(path.join(book, from), 'utf8');
  const out = svgo(raw, precision);
  await writeFile(path.join(art, to), out);
  console.log(to, kb(raw.length), '->', kb(out.length));
}

// ---- drawings that become WebP ----------------------------------------------------------------------------
/** Flat inks and soft tones: a middle quality keeps the tones free of bands, and the soft edges need few steps of transparency. */
async function webp(file, width, out, { quality, alphaQuality }) {
  const svg = path.join(book, file);
  const box = (await readFile(svg, 'utf8')).match(/viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)"/);
  const density = Math.min(600, Math.max(72, (72 * width * 1.5) / Number(box[1])));
  const buf = await sharp(svg, { density, unlimited: true, limitInputPixels: false }).resize({ width }).webp({ quality, alphaQuality, effort: 6, smartSubsample: true }).toBuffer();
  await writeFile(path.join(art, out), buf);
  return buf.length;
}
for (const [name, d] of Object.entries(DRAWINGS)) {
  const sizes = [];
  for (const w of d.widths) sizes.push(`${w}: ${kb(await webp(`${SMOOTH}/${name}.svg`, w, `${name}-${w}.webp`, { quality: 58, alphaQuality: 30 }))}`);
  console.log(name, sizes.join(' · '));
}
let total = 0;
const shelf = shelfDishes(menu);
for (const dish of menu.nhom.flatMap((g) => g.mon)) {
  for (const w of shelf.includes(dish.ma) ? [...DISH_WIDTHS, ...SHELF_WIDTHS] : DISH_WIDTHS) {
    total += await webp(`${SMOOTH}/${dish.ma}.svg`, w, `mon/${dish.ma}-${w}.webp`, { quality: 60, alphaQuality: 40 });
  }
}
console.log('mon/', kb(total));

// ---- icons ------------------------------------------------------------------------------------------------
const ICONS = [
  'giao-hang', 'goi-mon', 'the-so', 'ghe', 'chuong', 'dia-chi', 'gio', 'wifi', 'ong-nghe', 'kiem', 'lich', 'nguoi', 'ghi-chu',
  'ly-nong', 'mang-di', 'phin', 'hat', 'tich-dau', 'thuc-don', 'tinh-tien', 'nhac', 'den', 'o-du', 'may-in', 'tim-kiem', 'doi', 'de-xe',
];
const symbols = {};
for (const name of ICONS) {
  const raw = svgo(await readFile(path.join(book, 'he-thong', 'bieu-tuong', `${name}.svg`), 'utf8'), 1);
  const inner = raw.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  // one ink: the shape takes the colour of the text beside it
  symbols[name] = inner.replace(/\sfill="(#[0-9a-f]{3,6})"/gi, '');
  if (/fill=|<image|<script|href=/.test(symbols[name])) throw new Error(`${name}: not a one-ink shape`);
}
await writeFile(
  path.join(root, 'src', 'templates', 'bieu-tuong.mjs'),
  `// The brand's icons (he-thong/bieu-tuong of the brand book), written by scripts/make-brand-art.mjs. Do not edit.\n// Every shape lives in the box "20 20 60 60" and takes the colour of the text.\nexport const BIEU_TUONG = ${JSON.stringify(symbols, null, 2)};\n`,
);
console.log('icons', ICONS.length, kb(JSON.stringify(symbols).length));

// ---- favicon and touch icon: the four tiles ------------------------------------------------------------------
const statics = path.join(root, 'src', 'static');
const icon = await readFile(path.join(book, 'he-thong/logo/dang-dung/svg/xoday-icon.svg'), 'utf8');
await writeFile(path.join(statics, 'favicon.svg'), svgo(icon));
for (const [file, size] of [['favicon-32.png', 32], ['apple-touch-icon.png', 180]]) {
  await sharp(Buffer.from(icon), { density: 200 }).resize(size, size).png({ compressionLevel: 9 }).toFile(path.join(statics, file));
}
await rm(path.join(art, '.tmp'), { force: true });
