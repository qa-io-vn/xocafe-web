// Dev helper: measures text widths at 100px with the real fonts, to calibrate font sizes against the design.
import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';
const fonts = new URL('../tests/fixtures/fonts/', import.meta.url);
const samples = JSON.parse(process.argv[2]);
const browser = await chromium.launch();
const page = await browser.newPage();
await page.route('https://fonts.googleapis.com/**', async (r) => r.fulfill({ contentType: 'text/css', body: await readFile(new URL('fonts.css', fonts)) }));
await page.route('https://fonts.gstatic.com/fixture/*', async (r) => r.fulfill({ contentType: 'font/woff2', body: await readFile(new URL(r.request().url().split('/').pop(), fonts)) }));
await page.setContent(`<!doctype html><html lang="vi"><head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=x"></head><body></body></html>`);
for (const [family, weight, text, target, ls] of samples) {
  const w = await page.evaluate(async ([family, weight, text]) => {
    await document.fonts.load(`${weight} 100px "${family}"`, text);
    const s = document.createElement('span');
    s.style.cssText = `font:${weight} 100px "${family}";white-space:nowrap;position:absolute`;
    s.textContent = text; document.body.append(s);
    const r = s.getBoundingClientRect().width; s.remove(); return r;
  }, [family, weight, text]);
  const n = [...text].length;
  // solve size s: w*s/100 + n*ls*s = target
  const size = target / (w / 100 + n * (ls || 0));
  console.log(`${family} ${weight} "${text}" w100=${w.toFixed(1)} target=${target} -> size ≈ ${size.toFixed(1)}px`);
}
await browser.close();
