// Dev helper: darkest-pixel colour (text colour) in several rects. usage: node tools/darkest.mjs <img> x0,y0,x1,y1 ...
import sharp from 'sharp';
const [, , src, ...rects] = process.argv;
for (const r of rects) {
  const [x0, y0, x1, y1] = r.split(',').map(Number);
  const { data, info } = await sharp(src).extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 }).raw().toBuffer({ resolveWithObject: true });
  const px = [];
  for (let i = 0; i < data.length; i += info.channels) px.push([data[i], data[i + 1], data[i + 2], data[i] + data[i + 1] + data[i + 2]]);
  px.sort((a, b) => a[3] - b[3]);
  const p = px[Math.floor(px.length * 0.004)]; // 0.4th percentile darkest
  console.log(r, '#' + p.slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join(''));
}
