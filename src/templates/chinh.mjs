// The main pages, in Vietnamese and in English: home, menu, story, and the information page. They follow the brand
// book's website drawings (S1): every part of a page is a guest's call and the shop's answer.
import { esc, icon, filled, zaloChat, outLink, mapsUrl, phoneDigits, formsStayHere } from './lib.mjs';
import { drawing, dish, DISH_WIDTHS, SHELF_WIDTHS } from './art.mjs';
import { allDishes, findDish, pricesHtml, shelfPriceHtml, mark } from './mon.mjs';

/** Text with parts that stay on one line: a string, or a list of strings and { lien: '…' }. */
export const rich = (parts) => (Array.isArray(parts) ? parts : [parts]).map((p) => (typeof p === 'string' ? esc(p) : `<span class="lien">${esc(p.lien)}</span>`)).join('');
/** The shop's answer. A Vietnamese phrase on an English page says so to a screen reader. */
const spoken = (a) => (a && !Array.isArray(a) && typeof a === 'object' ? `<span lang="vi">${esc(a.vi)}</span>` : rich(a));

/** The pair: the guest calls, the shop answers in one brick red tile. `h` is the level of the heading. */
export const pair = (call, answer, { h = 2, first = 'p', cls = '' } = {}) =>
  `<div class="goi-dap"><${first} class="goi">${esc(call)}</${first}><${first === 'p' ? `h${h}` : 'p'} class="o-noi${cls ? ' ' + cls : ''}">${spoken(answer)}</${first === 'p' ? `h${h}` : 'p'}></div>`;

const directions = (ctx, cls) => {
  const url = mapsUrl(ctx.data.contact);
  return url ? outLink(url, ctx.W.way, cls) : '';
};

// ---------- home --------------------------------------------------------------------------------------
const HERO_SIZES = '(min-width: 1680px) 60vw, (min-width: 1440px) 1000px, 70vw';
const SHELF_SIZES = '(min-width: 1680px) 16.7vw, (min-width: 1245px) 280px, (min-width: 900px) 22.5vw, 196px';

export function home(ctx) {
  const { data, menu, A, lang } = ctx;
  const c = data.contact;
  const w = ctx.W.home;
  const open = w.open(c);
  const row = (list) => `<div class="hang-mon"><ul class="day">${list
    .map((ma) => findDish(menu, ma))
    .map((d) => `<li class="mon-dung"><a href="thuc-don.html#${d.ma}"><span class="o-hinh">${dish(A, d.ma, SHELF_WIDTHS, SHELF_SIZES)}</span><span class="ten">${esc(lang === 'vi' ? d.goi ?? d.vi : d.en)}</span><span class="co">${shelfPriceHtml(d)}</span></a></li>`)
    .join('')}</ul></div>`;
  const favourites = menu.khachHayGoi;
  const steps = [['dam', 'goi-mon'], ['am', 'the-so'], ['am', 'ghe'], ['dam', 'chuong']];
  const facts = [['dia-chi', w.at(c)], ['gio', w.hours(c)], ['wifi', w.wifi(c)], ['de-xe', w.parking(c)]].filter(([, t]) => filled(t));
  const sign = w.sign(c);
  const buttons = zaloChat(data, ctx.W.order, 'nut', 'giao-hang', ctx.W.call) + directions(ctx, 'nut phu');
  return `<section class="mo-dau" aria-labelledby="mo-dau">
  <div class="mo-dau__chu">
    <h1 class="goi-dap" id="mo-dau"><span class="goi">${esc(w.call)}</span> <span class="o-noi xuong-phai">${spoken(w.answer)}</span></h1>
    <div class="duoi">
      <p class="than">${rich(w.lead(c))}${open ? ` <span class="lien">${esc(open)}</span>` : ''}</p>
      ${buttons ? `<div class="hai-nut">${buttons}</div>` : ''}
    </div>
  </div>
  ${drawing(A, 'san-toi', { cls: 'san', sizes: '(min-width: 1680px) 76vw, 1263px' })}
  ${drawing(A, 'mat-tien', { cls: 'nha', alt: w.art, sizes: HERO_SIZES, lazy: false, first: true })}
</section>
<section class="ke-mon" aria-labelledby="hay-goi">
  <div class="khoang"><h2 class="goi" id="hay-goi">${esc(w.shelf)}</h2></div>
  <div class="quay-mon">${row(favourites.slice(0, 5))}${row(favourites.slice(5))}</div>
  <div class="khoang"><a class="nut phu" href="thuc-don.html">${esc(w.all(allDishes(menu).length))}</a></div>
</section>
<section class="goi-the-nao" aria-labelledby="goi-the-nao">
  <div class="khoang hai-cot"><div><h2 class="goi" id="goi-the-nao">${esc(w.how)}</h2>
    <ol class="bon-o bon-viec">${steps.map(([tone, bt], i) => `<li class="o ${tone}">${icon(bt)}<b>${esc(w.steps[i])}</b></li>`).join('')}</ol></div>
    ${drawing(A, 'the-so-day', { cls: 'hinh-ben', sizes: '(min-width: 1680px) 33vw, 560px' })}</div>
</section>
<section class="toi nen-cat">
  <div class="khoang hai-cot"><div>${pair(w.night, w.nightAnswer)}<p class="than">${esc(w.nightText(c))}</p></div>
    ${drawing(A, 'ban-toi', { cls: 'hinh-ban', alt: w.nightArt, sizes: '(min-width: 1680px) 45vw, (min-width: 1440px) 760px, 53vw' })}</div>
</section>
<section class="ghe" id="ghe-quan">
  <div class="khoang hai-cot"><div>${pair(w.where, w.whereAnswer)}
    ${facts.length ? `<ul class="co-gi">${facts.map(([bt, t]) => `<li>${icon(bt)}<span>${esc(t)}</span></li>`).join('')}</ul>` : ''}${directions(ctx, 'nut')}</div>
    <div class="so-do">${drawing(A, 'so-do', { cls: 'nen-sd' })}${drawing(A, 'mat-tien-ngay', { cls: 'nha', alt: `${w.map}${w.mapAcross(c)}`, sizes: '(min-width: 1680px) 34vw, (min-width: 1440px) 560px, 40vw' })}${filled(sign) ? `<span class="bien" aria-hidden="true">${esc(sign)}</span>` : ''}</div></div>
</section>`;
}

// ---------- menu --------------------------------------------------------------------------------------
/** The three columns of a wide screen; a phone shows the groups in the order of the board (see .cot-mon in main.css). */
const COLUMNS = [['cafe', 'cold-brew', 'topping'], ['tra-sua', 'tra-trai-cay'], ['mon-nha-xo', 'do-an-kem']];
const TONE = { cafe: 'dam', 'cold-brew': 'dam', 'tra-sua': 'reu', 'tra-trai-cay': 'reu' };
/** Drawings of low things (bowls, croissants, cups of topping): their row is not as tall as a glass. */
const low = (ma) => /^(huong|banh|tran|hat|kem)-/.test(ma);

/** A dish's name with its star: the star never stands alone on the next line. */
const named = (name, star) => {
  if (!star) return esc(name);
  const cut = name.lastIndexOf(' ') + 1;
  return `${esc(name.slice(0, cut))}<span class="lien">${esc(name.slice(cut))} ${star}</span>`;
};

export function menuPage(ctx) {
  const { menu, A, lang } = ctx;
  const w = ctx.W.menu;
  const groups = Object.fromEntries(menu.nhom.map((g, i) => [g.ma, { ...g, order: i }]));
  const placed = COLUMNS.map((col) => col.filter((ma) => groups[ma]));
  // a group the drawing did not know stands under the last column instead of vanishing
  placed[2].push(...menu.nhom.map((g) => g.ma).filter((ma) => !COLUMNS.flat().includes(ma)));
  const item = (d) => `<li class="mon-hang" id="${d.ma}"><span class="o-hinh${low(d.ma) ? ' thap' : ''}">${dish(A, d.ma, DISH_WIDTHS, '(min-width: 1680px) 6.2vw, 104px')}</span><div><h3 class="ten">${named(lang === 'vi' ? d.vi : d.en, mark(menu, d.dau, lang))}</h3>${lang === 'vi' ? (d.tp ? `<p class="nho">${esc(d.tp)}</p>` : '') : `<p class="nho" lang="vi">${esc(d.vi)}</p>`}<p class="cac-gia">${pricesHtml(d)}</p></div></li>`;
  const group = (ma) => {
    const g = groups[ma];
    const note = lang === 'vi' ? g.phu : g.phuEn;
    return `<section class="nhom-mon thu-${g.order + 1}" id="${g.ma}" data-nhom aria-labelledby="nhom-${g.ma}"><h2 class="nhom ${TONE[g.ma] ?? 'am'}" id="nhom-${g.ma}"><b>${esc(g[lang])}</b></h2>${note ? `<p class="nho">${esc(note)}</p>` : ''}<ul>${g.mon.map(item).join('')}</ul>${g.nhan ? `<p class="tay">${esc(g.nhan[lang])}</p>` : ''}</section>`;
  };
  const legend = [...['sao', 'tia'].map((k) => `<li>${mark(menu, k, lang, false)} ${esc(menu.dau[k][lang])}</li>`), ...menu.co.map((s) => `<li><b>${esc(s.ma)}</b> ${esc(s[lang])}</li>`)];
  return `<section class="dau-trang"><div class="khoang"><h1 class="goi lon">${esc(w.call)}</h1><p class="nho">${rich(w.note)}</p><ul class="ky-hieu">${legend.join('')}</ul></div></section>
<nav class="loc" aria-label="${esc(w.groups)}" data-loc><ul class="day"><li><a href="#tat-ca" aria-current="true">${esc(w.all)}</a></li>${menu.nhom.map((g) => `<li><a href="#${g.ma}">${esc(g[lang])}</a></li>`).join('')}</ul></nav>
<div class="thuc-don" id="tat-ca"><div class="khoang"><div class="cot-mon">${placed.map((col) => `<div class="cot">${col.map(group).join('')}</div>`).join('')}</div>
  <div class="loi-nhac"><p class="nho">${rich(w.allergy)}</p><p class="nho">${esc(w.drawn)}</p></div></div></div>`;
}

// ---------- the story ----------------------------------------------------------------------------------
const MASCOT = { boss: [200, 200], 'em-nga': [320, 240], 'em-ngo': [284, 314] };
export const mascot = (A, name, alt = '', { cls = 'em', lazy = true } = {}) =>
  `<img class="${cls}" src="${A}${name}.svg" width="${MASCOT[name][0]}" height="${MASCOT[name][1]}" alt="${esc(alt)}"${lazy ? ' loading="lazy" decoding="async"' : ''}>`;

export function story(ctx) {
  const w = ctx.W.story;
  const { A } = ctx;
  return `<section class="vi-sao"><div class="khoang hai-cot"><div><h1 class="goi lon">${esc(w.call)}</h1><p class="than">${rich(w.p1)}</p><p class="than">${rich(w.p2)}</p></div>${drawing(A, 'buong-dien-thoai-mo', { cls: 'buong', alt: w.booth, sizes: '(min-width: 1680px) 28vw, 470px', lazy: false })}</div></section>
<section class="so-27 nen-cat"><div class="khoang hai-cot"><div><h2 class="goi">${esc(w.number)}</h2><p class="than">${rich(w.p3)}</p></div>${drawing(A, 'the-so-day', { cls: 'hinh-tay', sizes: '(min-width: 1680px) 28vw, 470px' })}</div></section>
<section class="ba-em-nha"><div class="khoang"><h2 class="goi">${esc(w.three)}</h2>
  <ul class="ba-em">${w.who.map((m) => `<li>${mascot(A, m.art, m.name)}<div><p class="than">${esc(m.text)}</p><p class="goi">${esc(m.says)}</p></div></li>`).join('')}</ul></div></section>`;
}

// ---------- privacy, complaints, contact ----------------------------------------------------------------
export function info(ctx) {
  const { data } = ctx;
  const c = data.contact;
  const w = ctx.W.info;
  const zalo = filled(data.zalo.chatUrl);
  const phone = phoneDigits(c);
  const reach = zalo || phone;
  const place = [c.address, c.addressLine2].filter(filled).join(', ');
  const facts = [['dia-chi', place], ['gio', w.open(c)]].filter(([, t]) => filled(t));
  const buttons = `${zalo ? outLink(data.zalo.chatUrl, w.zalo, 'nut') : ''}${phone ? `<a class="nut phu" href="tel:${esc(phone)}"><span>${esc(w.phone(c.phone))}</span></a>` : ''}`;
  const card = (id, title, body) => `<section class="the" id="${id}" aria-labelledby="${id}-ten"><h2 class="ten" id="${id}-ten">${esc(title)}</h2>${body}</section>`;
  const p = (t) => (t ? `<p class="than">${esc(t)}</p>` : '');
  return `<section class="dau-trang thong-tin"><div class="khoang">
  <h1 class="goi lon">${esc(w.call)}</h1>
  <div class="cac-the">
    ${card('bao-mat', w.privacy, p(w.privacyText) + (formsStayHere(data) ? p(w.forms) : '') + p(w.orders(zalo, phone)) + (reach ? p(w.remove(zalo, phone)) : ''))}
    ${card('khieu-nai', w.complaints, p(w.complaintsText(zalo, phone)))}
    ${card('lien-he', w.contact, `${facts.length ? `<ul class="co-gi">${facts.map(([bt, t]) => `<li>${icon(bt)}<span>${esc(t)}</span></li>`).join('')}</ul>` : ''}${buttons ? `<div class="hai-nut">${buttons}</div>` : ''}`)}
  </div></div></section>`;
}
