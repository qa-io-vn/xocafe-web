// One-off helper: renders the social share image (1200x630) from the site's own art and fonts into src/static/og.png.
// It shows the home page's opening: the logo, "Bạn gọi, Xô đây." and the café in the evening.
// usage: node scripts/make-og.mjs   (after scripts/make-brand-art.mjs; needs Playwright's Chromium)
import { chromium } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const data = JSON.parse(await readFile(new URL('../data/site.json', import.meta.url), 'utf8'));
const inline = async (f, type) => `data:${type};base64,` + (await readFile(new URL(`../src/${f}`, import.meta.url))).toString('base64');
const face = async (family, weight, file) => {
  const part = async (set, range) => `@font-face{font-family:"${family}";font-weight:${weight};src:url(${await inline(`fonts/${file}-${set}.woff2`, 'font/woff2')});${range}}`;
  return (await part('latin', '')) + (await part('vietnamese', 'unicode-range:U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9'));
};
const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8">
<style>
  ${await face('Baloo 2', 800, 'baloo-2-800')}${await face('Patrick Hand', 400, 'patrick-hand-400')}${await face('Be Vietnam Pro', 600, 'be-vietnam-pro-600')}
  *{box-sizing:border-box;margin:0}
  body{width:1200px;height:630px;background:#F6EEDF;color:#2B1D16;position:relative;overflow:hidden}
  img{display:block;position:absolute}
  .logo{left:64px;top:52px;width:232px}
  .goi{position:absolute;left:64px;top:182px;font:400 78px/1.13 "Patrick Hand"}
  .o-noi{position:absolute;left:64px;top:290px;font:800 104px/1.06 "Baloo 2";letter-spacing:-.012em;color:#F6EEDF;background:#B44C37;padding:.36em .44em .27em;border-radius:.37em .37em .055em .37em;white-space:nowrap}
  p.nho{position:absolute;left:64px;top:510px;font:600 27px/1.3 "Be Vietnam Pro"}
  .nha{width:792px;left:478px;top:12px}
</style></head><body>
<img class="nha" src="${await inline('art/mat-tien-2000.webp', 'image/webp')}" alt="">
<img class="logo" src="${await inline('art/xoday-logo-ngang.svg', 'image/svg+xml')}" alt="">
<div class="goi">Bạn gọi,</div><div class="o-noi">Xô đây.</div>
<p class="nho">${data.contact.address ?? ''}</p>
</body></html>`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);
// the halftone dots make a plain PNG heavy; 96 colours keep the drawing
const png = await sharp(await page.screenshot({ type: 'png' })).png({ palette: true, colours: 96, compressionLevel: 9, effort: 10 }).toBuffer();
await writeFile(fileURLToPath(new URL('../src/static/og.png', import.meta.url)), png);
await browser.close();
console.log(`og.png written, ${(png.length / 1024).toFixed(0)} kB`);
