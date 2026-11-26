// One-off helper: reads the brand's SVG files (read only), strips metadata and writes optimised copies into src/art.
// usage: node scripts/optimise-art.mjs <path to 02-bo-file-thuong-hieu> <path to app-icon folder>
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { optimize } from 'svgo';

const [, , brandDir, iconDir] = process.argv;
if (!brandDir || !iconDir) throw new Error('usage: optimise-art.mjs <brand folder> <app-icon folder>');
const out = new URL('../src/art/', import.meta.url);
await mkdir(out, { recursive: true });

const jobs = [
  ['1-Logo/SVG/Xoem-bieu-tuong-mau.svg', 'boss-mark.svg'],
  ['1-Logo/SVG/Xoem-bieu-tuong-nen-toi.svg', 'boss-mark-nen-toi.svg'],
  ['1-Logo/SVG/Xoem-bieu-tuong-trang.svg', 'boss-mark-trang.svg'],
  ['1-Logo/SVG/Xoem-bieu-tuong-den.svg', 'boss-mark-den.svg'],
  ['3-Linh-vat/Boss.svg', 'boss.svg'],
  ['3-Linh-vat/Em-Nga.svg', 'em-nga.svg'],
  ['3-Linh-vat/Em-Ngo.svg', 'em-ngo.svg'],
];
const cfg = {
  multipass: true,
  floatPrecision: 2,
  plugins: [
    'preset-default',
    'removeDimensions',
    'removeTitle',
    'removeDesc',
    'removeMetadata',
    'removeComments',
    'removeScripts',
  ],
};
for (const [src, dst] of jobs) {
  const raw = await readFile(`${brandDir}/${src}`, 'utf8');
  const res = optimize(raw, cfg);
  await writeFile(new URL(dst, out), res.data);
  console.log(dst, raw.length, '->', res.data.length);
}
// Hero background: the brand's terracotta pattern, cropped to the hero panel (552 x 421) at 0.5 scale.
// Only the Boss marks, squiggles and z's are kept; the sparkles are redrawn larger, as in the design.
{
  const raw = await readFile(`${brandDir}/4-Hoa-tiet/Hoa-tiet-Dat-Nung.svg`, 'utf8');
  const body = raw.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  const items = [];
  for (let i = 0; i < body.length; ) {
    if (body.startsWith('<g ', i)) {
      const j = body.indexOf('</g>', i) + 4;
      items.push(body.slice(i, j));
      i = j;
    } else {
      const m = /^<(path|rect|ellipse|circle)[^>]*>(<\/\1>)?/.exec(body.slice(i));
      items.push(m[0]);
      i += m[0].length;
    }
  }
  const OFFSET = { x: -20, y: 5 }; // css px
  const SCALE = 0.5; // css px per pattern unit
  const kept = items.filter((it) => {
    if (it.startsWith('<rect')) return false;
    if (it.startsWith('<path') && /fill="#F6EEDF"/.test(it) && /Z"/.test(it)) return false; // sparkle
    const m = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(it) || /d="M([-\d.]+),([-\d.]+)/.exec(it);
    const x = parseFloat(m[1]) * SCALE + OFFSET.x;
    const y = parseFloat(m[2]) * SCALE + OFFSET.y;
    return x > -110 && x < 560 && y > -110 && y < 430;
  });
  const star = (cx, cy, r) =>
    `<path fill="#F6EEDF" d="M${cx} ${cy - r}Q${cx + r * 0.13} ${cy - r * 0.13} ${cx + r} ${cy}Q${cx + r * 0.13} ${cy + r * 0.13} ${cx} ${cy + r}Q${cx - r * 0.13} ${cy + r * 0.13} ${cx - r} ${cy}Q${cx - r * 0.13} ${cy - r * 0.13} ${cx} ${cy - r}Z"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 552 421"><g transform="translate(${OFFSET.x} ${OFFSET.y}) scale(${SCALE})">${kept.join('')}</g>${star(11, 29, 14)}${star(460, 29, 14)}${star(235, 179, 14)}</svg>`;
  const res = optimize(svg, cfg);
  await writeFile(new URL('hero-bg.svg', out), res.data);
  console.log('hero-bg.svg', kept.length, 'items,', res.data.length, 'bytes');
}
const icon = await readFile(`${iconDir}/icon.svg`, 'utf8');
const ires = optimize(icon, cfg);
await writeFile(new URL('../static/favicon.svg', out), ires.data);
console.log('favicon.svg', icon.length, '->', ires.data.length);
