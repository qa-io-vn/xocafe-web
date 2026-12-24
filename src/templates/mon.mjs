// The one reader of data/thuc-don.json: the menu page, the counter on the home page and the search data all come from here.
import { esc } from './lib.mjs';

/** 50 (thousand dong) -> "50.000đ". */
export const gia = (n) => `${(n * 1000).toLocaleString('de-DE')}đ`;

export const allDishes = (menu) => menu.nhom.flatMap((g) => g.mon);
export const findDish = (menu, ma) => allDishes(menu).find((d) => d.ma === ma);

/** Sizes that cost the same share one price: { H: 50, M: 50, L: 60 } -> [['H, M', 50], ['L', 60]]. */
export function sharedPrices(prices) {
  const out = [];
  for (const [size, value] of Object.entries(prices)) {
    const last = out.at(-1);
    if (last && last[1] === value) last[0] += `, ${size}`;
    else out.push([size, value]);
  }
  return out;
}

const priceHtml = ([size, value]) => `<span class="co-gia">${size ? `<i class="co-chu">${esc(size)}</i> ` : ''}<b class="gia">${gia(value)}</b></span>`;

/** Every size with its price, for the menu page. */
export const pricesHtml = (d) => sharedPrices(d.gia).map(priceHtml).join(' ');
/** One price for the counter: the medium glass, else the large one, else the only one. */
export const shelfPriceHtml = (d) => {
  const size = ['M', 'L', 'H', ''].find((k) => d.gia[k] !== undefined);
  return priceHtml([size, d.gia[size]]);
};

const STAR = 'M10.83 1.77a1.3 1.3 0 0 1 2.34 0l2.6 5.27a1.3 1.3 0 0 0 .98.71l5.82.85a1.3 1.3 0 0 1 .72 2.22l-4.21 4.1a1.3 1.3 0 0 0-.37 1.15l.99 5.8a1.3 1.3 0 0 1-1.89 1.37l-5.2-2.74a1.3 1.3 0 0 0-1.22 0l-5.2 2.74a1.3 1.3 0 0 1-1.89-1.37l.99-5.8a1.3 1.3 0 0 0-.37-1.15l-4.21-4.1a1.3 1.3 0 0 1 .72-2.22l5.82-.85a1.3 1.3 0 0 0 .98-.71z';
const SPARK = 'M12 .8C12.9 7.6 16.4 11.1 23.2 12 16.4 12.9 12.9 16.4 12 23.2 11.1 16.4 7.6 12.9.8 12 7.6 11.1 11.1 7.6 12 .8Z';
/** The star, the spark, the word "Mới". Beside a dish the shape says its meaning to a screen reader; in the legend the word stands next to it. */
export function mark(menu, key, lang, named = true) {
  if (!key) return '';
  const word = menu.dau[key][lang];
  if (key === 'moi') return `<b class="moi">${esc(word[0].toUpperCase() + word.slice(1))}</b>`;
  return `<svg class="${key}" viewBox="0 0 24 24" ${named ? `role="img" aria-label="${esc(word)}"` : 'aria-hidden="true"'}><path fill="currentColor" d="${key === 'sao' ? STAR : SPARK}"/></svg>`;
}

/** What is wrong with the menu data (an empty list: it may be published). */
export function menuProblems(menu) {
  const out = [];
  const sizes = menu.co.map((c) => c.ma);
  const seen = new Set();
  for (const g of menu.nhom) {
    for (const k of ['ma', 'vi', 'en']) if (typeof g[k] !== 'string' || !g[k].trim()) out.push(`group "${g.ma ?? '?'}": ${k} is missing`);
    if (!Array.isArray(g.mon) || !g.mon.length) out.push(`group "${g.ma}": no dishes`);
    for (const d of g.mon ?? []) {
      const at = `dish "${d.vi ?? d.ma ?? '?'}"`;
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(d.ma ?? '')) out.push(`${at}: ma must be small letters, digits and hyphens`);
      if (seen.has(d.ma)) out.push(`${at}: the ma "${d.ma}" is used twice`);
      seen.add(d.ma);
      for (const k of ['vi', 'en']) if (typeof d[k] !== 'string' || !d[k].trim()) out.push(`${at}: ${k} is missing`);
      const prices = Object.entries(d.gia ?? {});
      if (!prices.length) out.push(`${at}: no price`);
      for (const [size, value] of prices) {
        if (size !== '' && !sizes.includes(size)) out.push(`${at}: unknown size "${size}"`);
        if (size === '' && prices.length > 1) out.push(`${at}: a dish of one size has no other size`);
        if (!Number.isInteger(value) || value < 1 || value > 999) out.push(`${at}: the price ${JSON.stringify(value)} is not a whole number of thousand dong`);
      }
      if (d.dau !== undefined && !Object.hasOwn(menu.dau, d.dau)) out.push(`${at}: unknown mark "${d.dau}"`);
    }
  }
  for (const ma of menu.khachHayGoi) if (!seen.has(ma)) out.push(`khachHayGoi names "${ma}", which the menu does not have`);
  return out;
}

/** schema.org: the menu, for the menu page. */
export function menuJsonLd(menu, lang, url, name) {
  const size = Object.fromEntries(menu.co.map((c) => [c.ma, c[lang]]));
  return {
    '@context': 'https://schema.org',
    '@type': 'Menu',
    name,
    url,
    inLanguage: lang,
    hasMenuSection: menu.nhom.map((g) => ({
      '@type': 'MenuSection',
      name: g[lang],
      hasMenuItem: g.mon.map((d) => ({
        '@type': 'MenuItem',
        name: lang === 'vi' ? d.vi : d.en,
        ...(lang === 'vi' ? (d.tp ? { description: d.tp } : {}) : { alternateName: d.vi }),
        offers: Object.entries(d.gia).map(([k, v]) => ({ '@type': 'Offer', ...(k ? { name: `${k}, ${size[k]}` } : {}), price: v * 1000, priceCurrency: 'VND' })),
      })),
    })),
  };
}
