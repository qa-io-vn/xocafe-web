// One-off helper: reads the brand's mascot SVG files (read only), strips metadata and writes optimised copies into
// src/art. The logo, the icons and the drawings come from scripts/make-brand-art.mjs.
// usage: node scripts/optimise-art.mjs <path to 02-bo-file-thuong-hieu>
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { optimize } from 'svgo';

const [, , brandDir] = process.argv;
if (!brandDir) throw new Error('usage: optimise-art.mjs <brand folder>');
const out = new URL('../src/art/', import.meta.url);
await mkdir(out, { recursive: true });

const jobs = [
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
