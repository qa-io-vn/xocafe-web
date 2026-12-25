// Which drawings the site carries, and in which widths. scripts/make-brand-art.mjs makes the files from this list,
// the templates write the <img> tags from it, so the two cannot drift apart.
import { esc } from './lib.mjs';

/** A dish on the menu page is 104 px wide: 2x and 3x screens. */
export const DISH_WIDTHS = [208, 312];
/** A dish on the counter (home page, foot of the page) is up to 280 px wide. */
export const SHELF_WIDTHS = [400, 560];

/** The brand book's drawings for screens: smooth tones in place of the printed dots, which flicker on a phone (he-thong/hinh-ve/nguon/min.mjs). */
export const SMOOTH = 'he-thong/hinh-ve/min';
/** The heavy drawings: their name in that folder, the size of the drawing, and the widths made of it. */
export const DRAWINGS = {
  'mat-tien': { size: [1900, 1480], widths: [1160, 2000] },
  'mat-tien-ngay': { size: [1900, 1480], widths: [660, 1120] },
  'ban-toi': { size: [1820, 1820], widths: [920, 1520] },
  'the-so-day': { size: [1000, 1200], widths: [560, 1120] },
  'buong-dien-thoai-mo': { size: [860, 1400], widths: [660, 940] },
  'san-toi': { size: [2400, 560], widths: [1280, 2400] },
  'so-do': { size: [1600, 1000], widths: [1280] },
};

/** The dishes that stand on a counter: guests' favourites, and the two at the foot of every page. */
export const FOOT_DISHES = ['huong-duong', 'tra-buoi-hong'];
export const shelfDishes = (menu) => [...new Set([...menu.khachHayGoi, ...FOOT_DISHES])];

const LAZY = ' loading="lazy" decoding="async"';

/**
 * A heavy drawing. `sizes` is its width on the page; `phone` caps what a phone (under 700 px) downloads, however sharp
 * its screen: these drawings are flat inks and soft tones, and 2x is as good as 3x to the eye.
 */
export function drawing(A, name, { alt = '', cls = '', sizes, lazy = true, first = false } = {}) {
  const { size, widths } = DRAWINGS[name];
  const [w] = widths;
  const h = Math.round((w * size[1]) / size[0]);
  const file = (x) => `${A}${name}-${x}.webp`;
  const img = `<img${cls ? ` class="${cls}"` : ''} src="${file(w)}"${widths.length > 1 ? ` srcset="${widths.map((x) => `${file(x)} ${x}w`).join(', ')}" sizes="${esc(sizes)}"` : ''} width="${w}" height="${h}" alt="${esc(alt)}"${lazy ? LAZY : ''}${first ? ' fetchpriority="high"' : ''}>`;
  return widths.length > 1 ? `<picture><source media="(max-width: 699px)" srcset="${file(w)}">${img}</picture>` : img;
}

/** A dish. Decoration beside its own name, so the text alternative is empty. On a counter a phone gets the 2x file only. */
export function dish(A, ma, widths, sizes, cls = '') {
  const file = (x) => `${A}mon/${ma}-${x}.webp`;
  const img = `<img${cls ? ` class="${cls}"` : ''} src="${file(widths[0])}" srcset="${widths.map((x) => `${file(x)} ${x}w`).join(', ')}" sizes="${esc(sizes)}" width="${widths[0]}" height="${widths[0]}" alt=""${LAZY}>`;
  return widths === SHELF_WIDTHS ? `<picture><source media="(max-width: 699px)" srcset="${file(widths[0])}">${img}</picture>` : img;
}
