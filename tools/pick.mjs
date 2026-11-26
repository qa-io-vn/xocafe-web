// Dev helper: print hex colour at points. usage: node tools/pick.mjs <img> x,y x,y ...
import sharp from 'sharp';
const [, , src, ...pts] = process.argv;
const { data, info } = await sharp(src).raw().toBuffer({ resolveWithObject: true });
for (const p of pts) {
  const [x, y] = p.split(',').map(Number);
  const i = (y * info.width + x) * info.channels;
  console.log(p, '#' + [data[i], data[i + 1], data[i + 2]].map(v => v.toString(16).padStart(2, '0')).join(''));
}
