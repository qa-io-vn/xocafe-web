// Small helpers shared by all page templates. Everything that comes from data/ goes through esc().
import { BIEU_TUONG } from './bieu-tuong.mjs';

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

// ---- icons -------------------------------------------------------------------------------------------------
/** A brand icon in the colour of the text beside it. The page carries the shapes it uses once (see sprite()). */
export function icon(name, cls = '') {
  if (!Object.hasOwn(BIEU_TUONG, name)) throw new Error(`no brand icon "${name}" (src/templates/bieu-tuong.mjs)`);
  return `<svg class="bt${cls ? ' ' + cls : ''}" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;
}

/** The shapes of exactly the icons a page uses. */
export function sprite(html) {
  const used = [...new Set([...html.matchAll(/<use href="#i-([a-z-]+)"/g)].map((m) => m[1]))].sort();
  if (!used.length) return '';
  return `<svg class="sprite" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">${used.map((k) => `<symbol id="i-${k}" viewBox="20 20 60 60">${BIEU_TUONG[k]}</symbol>`).join('')}</svg>`;
}

// ---- the shop's facts: each one may be missing, and then its line is not there --------------------------------
/** The opening hours once both ends are given: "07:00–23:00"; '' otherwise. */
export const hoursRange = (c) => (filled(c.openFrom) && filled(c.openTo) ? `${c.openFrom}–${c.openTo}` : '');

/** The shop's phone as digits once contact.phone looks like a real number; null while it is not given. */
export const phoneDigits = (c) => {
  if (!filled(c.phone)) return null;
  const digits = String(c.phone).replace(/[^\d+]/g, '');
  return /^\+?\d{9,12}$/.test(digits) ? digits : null;
};

/** The phone as a tap-to-call link; '' while contact.phone is not a real number (the line is then left out). */
export const phoneHtml = (c, cls = '') => {
  const digits = phoneDigits(c);
  return digits ? `<a${cls ? ` class="${cls}"` : ''} href="tel:${esc(digits)}">${esc(c.phone)}</a>` : '';
};

/** The shop's place on Google Maps (contact.mapsLink, the owner's share link), a search by address without it, '' without either. */
export const mapsUrl = (c) =>
  filled(c.mapsLink) ? c.mapsLink : filled(c.address) ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([c.address, c.addressLine2].filter(filled).join(', ')) : '';

const OUT = ' target="_blank" rel="noopener noreferrer"';
export const outLink = (href, label, cls, iconName = '') => `<a class="${cls}" href="${esc(href)}"${OUT}>${iconName ? icon(iconName) : ''}<span>${esc(label)}</span></a>`;

/**
 * The button that starts a delivery order or a request: the shop's Zalo chat. Without a Zalo link it becomes a phone
 * call, and without a phone there is no button: a button that leads nowhere is worse than none.
 */
export function zaloChat(data, label, cls = 'nut', iconName = '', callLabel = 'Gọi cho quán') {
  if (filled(data.zalo.chatUrl)) return outLink(data.zalo.chatUrl, label, cls, iconName);
  const digits = phoneDigits(data.contact);
  return digits ? `<a class="${cls}" href="tel:${esc(digits)}">${iconName ? icon('ong-nghe') : ''}<span>${esc(callLabel)}</span></a>` : '';
}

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
/** True while the forms only prepare a text for the visitor to send on Zalo (the committed state). */
export const formsStayHere = (data) => !data.forms.endpoint || !data.forms.store;
