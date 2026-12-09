// Small helpers shared by all page templates. Everything that comes from data/site.json goes through esc().

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** JSON that is safe to place inside a <script type="application/json"> block. */
export const safeJson = (o) =>
  JSON.stringify(o).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028|\u2029/g, '');

/**
 * A design place-holder such as [GIÁ], [SỐ ĐIỆN THOẠI] or [NGÀY X]: capitals, digits and spaces in square brackets.
 * Such a value is "not given yet": the templates leave out the field (or its sentence, or its card) until the owner
 * replaces it in data/site.json, so no square-bracket token ever reaches a published page.
 */
export const PLACEHOLDER = /\[[\p{Lu}\d][\p{Lu}\d\s.…]*\]/u;

/** True when a value is set and holds no place-holder: null, undefined, '' and "[SỐ]" are all "not given". */
export const filled = (v) => v !== null && v !== undefined && String(v).trim() !== '' && !PLACEHOLDER.test(String(v));

/** The given parts of an "a · b" line: "Giờ X · [ƯU ĐÃI]" -> "Giờ X"; '' when no part is given. */
export const givenParts = (s, sep = ' · ') => String(s ?? '').split(sep).filter(filled).join(sep);

/** 35000 -> "35.000đ"; a string is shown as is; '' when no price is given (the templates then leave the price out). */
export function formatPrice(p) {
  if (!filled(p)) return '';
  if (typeof p === 'number') return p.toLocaleString('de-DE') + 'đ';
  return String(p);
}

// ---- icons (24x24, stroke based, lucide-style outlines) -------------------------------------------
export const ICONS = {
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  home: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
  wifi: '<path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><path d="M12 20h.01"/>',
  calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  qr: '<rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3M21 21v.01M12 7v3a2 2 0 0 1-2 2H7M3 12h.01M12 3h.01M12 16v.01M16 12h1M21 12v.01M12 21v-1"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  pencil: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',
  star: '<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  cup: '<path d="M10 2v2M14 2v2M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1M6 2v4"/>',
  bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
};

export const icon = (name, cls = '') =>
  `<svg class="icon${cls ? ' ' + cls : ''}" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;

/** Boss mark that can be recoloured by CSS (--boss-body); outlines and eyes never change. */
export const BOSS_SYMBOL =
  '<symbol id="boss" viewBox="0 0 200 200"><path fill="none" stroke="#2b1d16" stroke-linecap="round" stroke-width="7" d="M88 46q-9-8 0-16t0-16m24 32q-9-8 0-16t0-16"/><path class="bf" stroke="#2b1d16" stroke-linejoin="round" stroke-width="7" d="M26 100q0-16 16-16h8v-8q0-18 20-18h60q20 0 20 18v8h8q16 0 16 16v18q0 10-10 12l-10 38q-3 12-16 12H62q-13 0-16-12l-10-38q-10-2-10-12Z"/><path fill="none" stroke="#2b1d16" stroke-linecap="round" stroke-width="5" d="M50 92v38m100-38v38m-100 0q50 12 100 0"/><circle cx="82" cy="98" r="14" fill="#f6eedf" stroke="#2b1d16" stroke-width="4.5"/><circle cx="88" cy="101" r="6.5" fill="#2b1d16"/><circle cx="120" cy="102" r="8.5" fill="#f6eedf" stroke="#2b1d16" stroke-width="4"/><circle cx="116" cy="103" r="3.8" fill="#2b1d16"/><path fill="none" stroke="#2b1d16" stroke-linecap="round" stroke-width="4.5" d="M94 118q8 6 16-1"/><path fill="none" stroke="#2b1d16" stroke-linecap="round" stroke-width="7" d="M36 194h128"/></symbol>';

export const sprite = () =>
  `<svg class="sprite" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">${BOSS_SYMBOL}${Object.entries(ICONS)
    .map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 24 24">${v}</symbol>`)
    .join('')}</svg>`;

export const boss = (color = 'terra', cls = '') =>
  `<svg class="boss boss--${esc(color)}${cls ? ' ' + cls : ''}" viewBox="0 0 200 200" aria-hidden="true" focusable="false"><use href="#boss"/></svg>`;

export const link = (href, label, cls = 'btn btn--primary', extra = '') =>
  `<a class="${cls}" href="${esc(href)}"${extra}>${label}</a>`;

/**
 * Link that opens the Zalo Mini App in a new tab. Not used while the Mini App takes no orders (delivery is ordered on
 * the web ordering page, webOrder(), or by Zalo chat, zaloChat()).
 */
export const zaloLink = (data, label, cls = 'btn btn--primary', iconName = 'qr') =>
  `<a class="${cls}" href="${esc(data.zalo.miniAppUrl)}" target="_blank" rel="noopener noreferrer">${iconName ? icon(iconName) : ''}<span>${esc(label)}</span></a>`;

/**
 * Where the web delivery ordering page is served (scripts/dat-mon.mjs copies it into dat-mon/). Every page of the site
 * sits at its root (404.html too, through its <base>), so this one relative link works from all of them.
 */
export const ORDERING_URL = 'dat-mon/';

/**
 * True when this build ships the web ordering page. scripts/build.mjs sets data.orderingPage once shipDatMon() has
 * copied the page, and only then; without prebuilt/dat-mon/ every order button stays the Zalo chat button.
 */
export const ordersOnWeb = (data) => data.orderingPage === true;

/**
 * The delivery order button: opens the web ordering page in the same tab (it is part of the site, so no new tab and no
 * rel). Only for a build that ships the page; the templates fall back to zaloChat() otherwise, and a call without the
 * page stops the build rather than link to a missing folder.
 */
export const webOrder = (data, label, cls = 'btn btn--primary', iconName = 'bag') => {
  if (!ordersOnWeb(data)) throw new Error('webOrder(): this build ships no ordering page (prebuilt/dat-mon/), so the order buttons must stay zaloChat()');
  return `<a class="${cls}" href="${ORDERING_URL}">${iconName ? icon(iconName) : ''}<span>${esc(label)}</span></a>`;
};

/**
 * Link that opens a Zalo chat with the shop, where regulars order delivery and requests are taken (and every delivery
 * order while the build ships no web ordering page). While zalo.chatUrl is still empty it leads, in the same tab, to
 * the home page's delivery band.
 */
export const zaloChat = (data, label, cls = 'btn btn--primary', iconName = 'chat') =>
  data.zalo.chatUrl
    ? `<a class="${cls}" href="${esc(data.zalo.chatUrl)}" target="_blank" rel="noopener noreferrer">${iconName ? icon(iconName) : ''}<span>${esc(label)}</span></a>`
    : `<a class="${cls}" href="index.html#dat-giao">${iconName ? icon(iconName) : ''}<span>${esc(label)}</span></a>`;

/**
 * Words inside a line of text that open the shop's Zalo chat in a new tab ("nhắn Zalo cho Xô", the footer's Zalo
 * line): a plain link, not a button. While zalo.chatUrl is still empty the words stay plain text, so no link ever has
 * an empty address.
 */
export const zaloWords = (data, words) =>
  data.zalo.chatUrl ? `<a href="${esc(data.zalo.chatUrl)}" target="_blank" rel="noopener noreferrer">${esc(words)}</a>` : esc(words);

/** The shop's phone as digits once contact.phone looks like a real number; null while it is still the placeholder. */
export const phoneDigits = (c) => {
  const digits = String(c.phone || '').replace(/[^\d+]/g, '');
  return /^\+?\d{9,12}$/.test(digits) ? digits : null;
};

/** The phone as a tap-to-call link; '' while contact.phone is not a real number (the line is then left out). */
export const phoneHtml = (c) => {
  const digits = phoneDigits(c);
  return digits ? `<a href="tel:${esc(digits)}">${esc(c.phone)}</a>` : '';
};

/** The shop's place on Google Maps (contact.mapsLink, the owner's share link); a search by address when it is not set. */
export const mapsUrl = (c) => c.mapsLink || 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(c.mapsQuery);

export const img = (src, w, h, alt = '', cls = '', lazy = true) =>
  `<img${cls ? ` class="${cls}"` : ''} src="${esc(src)}" width="${w}" height="${h}" alt="${esc(alt)}"${lazy ? ' loading="lazy" decoding="async"' : ''}>`;

/** Filter chips (toggle buttons). The first item must be the "all" chip: { id: 'all', label }. */
export const chips = (items, label) =>
  `<div class="chips" role="group" aria-label="${esc(label)}">${items
    .map((c, i) => `<button type="button" class="chip" data-filter="${esc(c.id)}" aria-pressed="${i === 0}">${esc(c.label)}</button>`)
    .join('')}</div>`;
export const withAll = (items, label = 'Tất cả') => [{ id: 'all', label }, ...items];

// ---- the shop's web-requests endpoint: the limits that shape the forms (src/js/site.js uses the same numbers) ----
export const FORM_LIMITS = { name: 60, subject: 100, note: 500, bookingNote: 300 };
/** The endpoint takes the note on one line, so the parts of a note are joined with this. */
export const NOTE_SEP = ' · ';
/** Characters left for the job application's "about" once "Ca: <every shift> · " is in front of it. */
export const aboutMax = (shifts) => FORM_LIMITS.note - `Ca: ${shifts.join(', ')}${NOTE_SEP}`.length;
