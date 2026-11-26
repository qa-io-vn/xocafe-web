// One-off helper: renders the social share image (1200x630) from the site's own art + fonts into src/static/og.png.
import { chromium } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { routeFonts } from '../tests/fonts-route.mjs';
import { FONTS_URL } from './fonts-url.mjs';

const art = async (f) => 'data:image/svg+xml;base64,' + (await readFile(new URL(`../src/art/${f}`, import.meta.url))).toString('base64');
const [boss, nga, ngo, mark, bg] = await Promise.all(['boss.svg', 'em-nga.svg', 'em-ngo.svg', 'boss-mark.svg', 'hero-bg.svg'].map(art));
const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><link rel="stylesheet" href="${FONTS_URL}">
<style>
  *{box-sizing:border-box;margin:0}
  body{width:1200px;height:630px;background:#F6EEDF;font-family:"Be Vietnam Pro",sans-serif;color:#2B1D16;position:relative;overflow:hidden}
  .logo{position:absolute;left:72px;top:60px;display:flex;align-items:center;gap:6px;font:800 54px/1 "Baloo 2"}
  .logo img{width:84px;height:84px}
  h1{position:absolute;left:72px;top:190px;font:800 92px/0.98 "Baloo 2"}
  h1 span{color:#B44C37}
  p{position:absolute;left:72px;top:520px;font:500 26px/1.3 "Be Vietnam Pro";color:#6B5A4E}
  .panel{position:absolute;right:56px;top:101px;width:560px;height:427px;border-radius:44px;background:#BC4F3A;overflow:hidden}
  .panel::before{content:"";position:absolute;inset:0;background:url(${bg}) center/100% 100% no-repeat;opacity:.45}
  .panel img{position:absolute}
</style></head><body>
<div class="logo"><img src="${mark}" alt=""><span>xô cafe</span></div>
<h1>Ghé vào.<br>Ngồi xuống.<br><span>Có em lo.</span></h1>
<p>Quán cà phê pha chậm · Ecopark</p>
<div class="panel">
  <img src="${boss}" style="left:-12px;top:262px;width:139px">
  <img src="${nga}" style="left:130px;top:168px;width:304px">
  <img src="${ngo}" style="left:435px;top:246px;width:133px">
</div></body></html>`;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 } });
await routeFonts(ctx);
const page = await ctx.newPage();
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);
await writeFile(fileURLToPath(new URL('../src/static/og.png', import.meta.url)), await page.screenshot({ type: 'png' }));
await browser.close();
console.log('og.png written');
