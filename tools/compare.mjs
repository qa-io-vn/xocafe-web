// Dev helper: screenshots a built page at 1440px and stacks it under the matching design image, for chosen y-ranges.
// usage: node tools/compare.mjs <page> <y0-y1> [<y0-y1> ...]    page: home|menu|booking|shop|story|events|careers|blog
// env: OUT (output folder), DESIGN (folder with page-00N.jpg), WIDTH (default 1440)
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { startServer } from '../scripts/serve.mjs';
import { routeFonts } from '../tests/fonts-route.mjs';

const MAP = { home: ['index.html', 0], menu: ['thuc-don.html', 1], booking: ['dat-ban.html', 2], shop: ['qua-luu-niem.html', 3], story: ['cau-chuyen.html', 4], events: ['su-kien.html', 5], careers: ['tuyen-dung.html', 6], blog: ['goc-doc.html', 7] };
const [, , name, ...ranges] = process.argv;
const [file, n] = MAP[name];
const OUT = process.env.OUT, DESIGN = process.env.DESIGN, W = Number(process.env.WIDTH || 1440);
await mkdir(OUT, { recursive: true });
const server = await startServer(4180);
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: W, height: 900 }, deviceScaleFactor: 1, locale: 'vi-VN' });
await routeFonts(ctx);
const page = await ctx.newPage();
await page.goto(`http://localhost:4180/xocafe-web/${file}`);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);
// lazy images: scroll through once
await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 30)); } window.scrollTo(0, 0); });
const mine = path.join(OUT, `${name}-mine.png`);
await page.screenshot({ path: mine, fullPage: true });
const meta = await sharp(mine).metadata();
const designMeta = await sharp(path.join(DESIGN, `page-00${n}.jpg`)).metadata();
const designScaled = await sharp(path.join(DESIGN, `page-00${n}.jpg`)).resize({ width: W }).png().toBuffer();
const dm = await sharp(designScaled).metadata();
console.log(`${name}: mine ${meta.width}x${meta.height}  design(at ${W}) ${dm.width}x${dm.height}`);
for (const r of ranges) {
  const [y0, y1] = r.split('-').map(Number);
  const h = y1 - y0;
  const a = await sharp(designScaled).extract({ left: 0, top: Math.min(y0, dm.height - 1), width: W, height: Math.min(h, dm.height - y0) }).png().toBuffer();
  const b = await sharp(mine).extract({ left: 0, top: Math.min(y0, meta.height - 1), width: W, height: Math.min(h, meta.height - y0) }).png().toBuffer();
  const out = path.join(OUT, `cmp-${name}-${y0}-${y1}.png`);
  await sharp({ create: { width: W, height: h * 2 + 6, channels: 3, background: '#ff00ff' } })
    .composite([{ input: a, top: 0, left: 0 }, { input: b, top: h + 6, left: 0 }]).png().toFile(out);
  console.log(out);
}
await browser.close(); server.close();
