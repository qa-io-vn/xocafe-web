// Dev helper: dominant colours in a rect (original image px). usage: node tools/region.mjs <img> x0 y0 x1 y1 [n=5]
import sharp from 'sharp';
const [, , src, x0, y0, x1, y1, n = '5'] = process.argv;
const { data, info } = await sharp(src).extract({ left: +x0, top: +y0, width: +x1 - +x0, height: +y1 - +y0 }).raw().toBuffer({ resolveWithObject: true });
const m = new Map();
for (let i = 0; i < data.length; i += info.channels) {
  const k = [data[i] & 0xf8, data[i + 1] & 0xf8, data[i + 2] & 0xf8].map(v => v.toString(16).padStart(2, '0')).join('');
  m.set(k, (m.get(k) || 0) + 1);
}
console.log([...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, +n).map(([k, c]) => '#' + k + ' ' + c).join('\n'));
