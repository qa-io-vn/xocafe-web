// One-off helper: makes favicon-32.png and apple-touch-icon.png from the brand's app icon (read only).
// usage: node scripts/make-icons.mjs <path to xoem-icon-512.png>
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
const [, , src] = process.argv;
if (!src) throw new Error('usage: make-icons.mjs <xoem-icon-512.png>');
const out = (f) => fileURLToPath(new URL(`../src/static/${f}`, import.meta.url));
await sharp(src).resize(32, 32).png({ compressionLevel: 9 }).toFile(out('favicon-32.png'));
await sharp(src).resize(180, 180).png({ compressionLevel: 9 }).toFile(out('apple-touch-icon.png'));
console.log('icons written');
