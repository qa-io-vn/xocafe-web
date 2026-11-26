// Dev helper: full-page screenshot at a phone/tablet width, tiled into a contact sheet (columns side by side).
// usage: node tools/sheet.mjs <file.html> <width> <outPng> [chunkHeight=1000] [maxColumns=5]
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { startServer } from '../scripts/serve.mjs';
import { routeFonts } from '../tests/fonts-route.mjs';

const [, , file, width, out, chunk = '1000', maxCols = '5'] = process.argv;
const W = Number(width), H = Number(chunk);
const server = await startServer(4181);
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: W, height: 800 }, deviceScaleFactor: 1, locale: 'vi-VN', hasTouch: W < 800 });
await routeFonts(ctx);
const page = await ctx.newPage();
await page.goto(`http://localhost:4181/xocafe-web/${file}`);
await page.evaluate(() => document.fonts.ready);
await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } window.scrollTo(0, 0); });
await page.waitForTimeout(200);
const buf = await page.screenshot({ fullPage: true });
const sw = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
const meta = await sharp(buf).metadata();
const n = Math.min(Math.ceil(meta.height / H), Number(maxCols));
const tiles = [];
for (let i = 0; i < n; i++) {
  const h = Math.min(H, meta.height - i * H);
  tiles.push({ input: await sharp(buf).extract({ left: 0, top: i * H, width: meta.width, height: h }).toBuffer(), left: i * (W + 8), top: 0 });
}
await sharp({ create: { width: n * (W + 8), height: H, channels: 3, background: '#ff00ff' } }).composite(tiles).png().toFile(out);
console.log(`${file} @${W}: page ${meta.width}x${meta.height}, scrollWidth ${sw[0]} vs client ${sw[1]}, columns ${n}`);
await browser.close(); server.close();
