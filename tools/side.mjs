// Dev helper: side-by-side (design | mine) at 50% scale for a y-range (in 1440px page coordinates).
// usage: node tools/side.mjs <page> <y0> <y1>   env: OUT, DESIGN. Needs test-results/screens/<page>-1440.png from the screens test.
import sharp from 'sharp';
import path from 'node:path';
const N = { home: 0, menu: 1, booking: 2, shop: 3, story: 4, events: 5, careers: 6, blog: 7 };
const [, , name, a, b] = process.argv;
const y0 = +a, y1 = +b, h = y1 - y0;
const mine = path.resolve('test-results/screens', `${name}-1440.png`);
const design = path.join(process.env.DESIGN, `page-00${N[name]}.jpg`);
const dm = await sharp(design).resize({ width: 1440 }).png().toBuffer();
const dmeta = await sharp(dm).metadata();
const mmeta = await sharp(mine).metadata();
if (!process.env.QUIET) console.log(`${name}: design ${dmeta.height}, mine ${mmeta.height}`);
const crop = async (buf, meta) => sharp(buf).extract({ left: 0, top: Math.min(y0, meta.height - 1), width: 1440, height: Math.max(1, Math.min(h, meta.height - y0)) }).resize({ width: 720 }).png().toBuffer();
const L = await crop(dm, dmeta), R = await crop(mine, mmeta);
const out = path.join(process.env.OUT, `side-${name}-${y0}.png`);
await sharp({ create: { width: 1448, height: Math.ceil(h / 2), channels: 3, background: '#ff00ff' } }).composite([{ input: L, left: 0, top: 0 }, { input: R, left: 728, top: 0 }]).png().toFile(out);
console.log(out);
