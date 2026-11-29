// One-off helper: renders the social share image (1200x630) from the site's own art + fonts into src/static/og.png.
// It shows the home page's opening: the logo, "Bạn gọi, Xô đây." and the drawn shopfront.
import { chromium } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { routeFonts } from '../tests/fonts-route.mjs';
import { FONTS_URL } from './fonts-url.mjs';

const data = JSON.parse(await readFile(new URL('../data/site.json', import.meta.url), 'utf8'));
const art = async (f, type) => `data:${type};base64,` + (await readFile(new URL(`../src/art/${f}`, import.meta.url))).toString('base64');
const logo = await art('xo-day-logo-ngang-mau.svg', 'image/svg+xml');
const shop = await art('xo-day-mat-tien-2x.webp', 'image/webp');
const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><link rel="stylesheet" href="${FONTS_URL}">
<style>
  *{box-sizing:border-box;margin:0}
  body{width:1200px;height:630px;background:#F6EEDF;font-family:"Be Vietnam Pro",sans-serif;color:#2B1D16;position:relative;overflow:hidden}
  img{display:block}
  .logo{position:absolute;left:72px;top:60px;width:244px;height:76px}
  .call{position:absolute;left:72px;top:196px;font:400 54px/1 "Patrick Hand"}
  h1{position:absolute;left:72px;top:246px;font:800 150px/0.95 "Baloo 2";white-space:nowrap}
  h1 span{color:#B44C37}
  .hand{position:absolute;left:72px;top:412px;font:400 38px/1.1 "Patrick Hand";color:#B44C37}
  p{position:absolute;left:72px;top:522px;font:500 24px/1.3 "Be Vietnam Pro";color:#6B5A4E}
  .art{position:absolute;right:56px;top:56px;width:480px;height:518px;border-radius:40px;overflow:hidden;border:3px solid #2B1D16}
  .art img{width:100%;height:100%;object-fit:cover;object-position:50% 0}
</style></head><body>
<img class="logo" src="${logo}" alt="">
<div class="call">Bạn gọi,</div>
<h1>Xô đây<span>.</span></h1>
<div class="hand">${data.site.tagline}</div>
<p>Quán cà phê pha chậm · ${data.contact.address}</p>
<div class="art"><img src="${shop}" alt=""></div>
</body></html>`;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 } });
await routeFonts(ctx);
const page = await ctx.newPage();
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);
// the halftone dots make a plain PNG heavy; 128 colours keep the drawing and cut the file to a third
const png = await sharp(await page.screenshot({ type: 'png' })).png({ palette: true, colours: 128, compressionLevel: 9, effort: 10 }).toBuffer();
await writeFile(fileURLToPath(new URL('../src/static/og.png', import.meta.url)), png);
await browser.close();
console.log('og.png written');
