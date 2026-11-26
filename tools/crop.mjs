// Dev helper: crop a band out of a tall image, scaled down for viewing.
// usage: node tools/crop.mjs <src> <y0> <y1> <out.png> [x0=0] [x1=9999] [outWidth=1400]
import sharp from 'sharp';
const [, , src, y0, y1, out, x0 = '0', x1 = '99999', w = '1400'] = process.argv;
const m = await sharp(src).metadata();
const left = +x0, width = Math.min(+x1, m.width) - left, top = +y0, height = Math.min(+y1, m.height) - top;
await sharp(src).extract({ left, top, width, height }).resize({ width: Math.min(+w, width) }).png().toFile(out);
console.log(`${m.width}x${m.height} -> crop ${width}x${height}`);
