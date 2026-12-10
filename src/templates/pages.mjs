import { esc, icon, boss, img, zaloChat, zaloWords, webOrder, ordersOnWeb, phoneHtml, mapsUrl, formatPrice, chips, withAll, aboutMax, filled, givenParts } from './lib.mjs';

const A = 'assets/art/';

// ---------- shared pieces ---------------------------------------------------------------------------

const eyebrow = (t) => `<p class="eyebrow">${esc(t)}</p>`;

function scene() {
  return `<div class="scene scene--story" role="img" aria-label="Boss, Em Ngả ngủ trên sofa và Em Ngơ, ba em nhà Xô">
          <img class="scene__boss" src="${A}boss.svg" width="200" height="200" alt="">
          <img class="scene__nga" src="${A}em-nga.svg" width="320" height="240" alt="">
          <img class="scene__ngo" src="${A}em-ngo.svg" width="260" height="300" alt="">
        </div>`;
}

const toneOf = (color) => (color === 'kraft' ? 'sand' : color);

/**
 * The v2 page opening: the customer's call in the handwriting font, the café's answer in the display font, closed
 * by a Đất Nung full stop. Both lines are the page's h1.
 */
const answer = (call, say, cls = '') =>
  `<h1 class="answer${cls ? ' ' + cls : ''}"><span class="answer__call hand">${esc(call)}</span> <span class="answer__say">${esc(say)}<span class="accent">.</span></span></h1>`;

/** The brand's map pin (the logo's heart tile turned 45°) carrying a table number. Decoration only. */
const pin = (label, cls = '') =>
  `<svg class="pin${cls ? ' ' + cls : ''}" viewBox="-53 -53 106 127" aria-hidden="true" focusable="false"><path class="pin__body" transform="rotate(-45) translate(-50 -50)" d="M50 0a50 50 0 0 1 50 50a50 50 0 0 1-50 50H3a3 3 0 0 1-3-3V50A50 50 0 0 1 50 0Z"/><text class="pin__label" x="0" y="20" text-anchor="middle">${esc(label)}</text></svg>`;

/**
 * A price is shown only when the data has one (a number, or a text such as "Miễn phí"); null or a place-holder such
 * as "[GIÁ]" leaves it out.
 */
const hasPrice = filled;
/** Capital first letter, for a sentence left after a place-holder part is dropped. */
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function field({ id, label, type = 'text', name, placeholder = '', required = true, attrs = '', hint = '', tag = 'input', form }) {
  const fid = `${form}-${id}`;
  const control =
    tag === 'textarea'
      ? `<textarea id="${fid}" name="${name}" rows="3" placeholder="${esc(placeholder)}"${required ? ' required' : ''} ${attrs}></textarea>`
      : `<input id="${fid}" name="${name}" type="${type}" placeholder="${esc(placeholder)}"${required ? ' required' : ''} ${attrs}>`;
  return `<div class="field" data-field="${name}">
          <label for="${fid}">${esc(label)}</label>
          ${control}${hint ? `<span class="field__hint" id="${fid}-hint">${esc(hint)}</span>` : ''}
          <p class="field__error" id="${fid}-error" hidden></p>
        </div>`;
}

function radioChips({ form, name, legend, options, checked = 0, type = 'radio', required = true }) {
  return `<fieldset class="field" data-field="${name}" data-group="${type}"${required ? ' data-required' : ''}>
          <legend>${esc(legend)}</legend>
          <div class="chips chips--tight">${options
            .map(
              (o, i) =>
                `<label class="chip-input"><input type="${type}" name="${name}" value="${esc(o)}"${i === checked || (Array.isArray(checked) && checked.includes(i)) ? ' checked' : ''}><span>${esc(o)}</span></label>`,
            )
            .join('')}</div>
          <p class="field__error" id="${form}-${name}-error" hidden></p>
        </fieldset>`;
}

function formShell({ data, form, submit, children, intro = '' }) {
  return `<form class="form" data-form="${form}" novalidate aria-label="${esc(submit)}">
        ${intro}
        <div class="form__summary" role="alert" hidden></div>
        ${children}
        <div class="hp" aria-hidden="true"><label>Để trống ô này <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
        <button class="btn btn--primary" type="submit">${icon('check')}<span>${esc(submit)}</span></button>
      </form>
      <div class="confirm" data-confirm tabindex="-1" hidden>
        <h3 data-confirm-title>Yêu cầu của bạn đã sẵn sàng</h3>
        <p data-confirm-text aria-live="polite"></p>
        <pre class="confirm__summary" data-confirm-summary></pre>
        <div class="confirm__actions">
          ${data.zalo.chatUrl ? `<a class="btn btn--primary" data-confirm-zalo href="${esc(data.zalo.chatUrl)}" target="_blank" rel="noopener noreferrer">${icon('chat')}<span>Gửi qua Zalo</span></a>` : ''}
          <button class="btn btn--outline" type="button" data-copy>Sao chép nội dung</button>
          <button class="btn btn--outline" type="button" data-edit>Sửa lại</button>
        </div>
        <p class="confirm__status" role="status" aria-live="polite" data-copy-status></p>
      </div>`;
}

function pageHero({ key, eyebrowText, title, lead, art = '', extra = '', h1Class = 'h1' }) {
  return `<section class="page-hero ${key}">
  <div class="container">
    <div class="page-hero__row">
      <div>
        ${eyebrow(eyebrowText)}
        <h1 class="${h1Class}">${title}</h1>
        ${lead ? `<p class="lead">${esc(lead)}</p>` : ''}
      </div>
      ${art ? `<div class="page-hero__art">${art}</div>` : ''}
    </div>
    ${extra}
  </div>
</section>`;
}

// ---------- Home --------------------------------------------------------------------------------------

/** A drawing made by scripts/make-brand-art.mjs: <name>.webp and a sharper <name>-2x.webp. */
const drawing = (name, w, h, alt, cls = '', lazy = true) =>
  `<img${cls ? ` class="${cls}"` : ''} src="${A}${esc(name)}.webp" srcset="${A}${esc(name)}.webp 1x, ${A}${esc(name)}-2x.webp 2x" width="${w}" height="${h}" alt="${esc(alt)}"${lazy ? ' loading="lazy" decoding="async"' : ''}>`;

export function home(data) {
  const c = data.contact;
  // Delivery is ordered on the web ordering page (dat-mon/) when this build ships it, and regulars can still message
  // the shop on Zalo; a build without the page keeps the Zalo chat button alone.
  const web = ordersOnWeb(data);
  const hero = `<section class="hero">
  <div class="container hero__grid">
    <div>
      ${eyebrow(`Quán cà phê pha chậm · ${c.address}`)}
      ${answer('Bạn gọi,', 'Xô đây', 'answer--xl')}
      <p class="hero__lead">Tìm là thấy em, gọi là có món. Ghé vào, ngồi xuống, có em lo từ ly đầu tiên tới lúc về.</p>
      <div class="hero__actions">
        ${web ? webOrder(data, 'Đặt giao') : zaloChat(data, 'Đặt giao qua Zalo')}
        <a class="btn btn--outline" href="${esc(mapsUrl(c))}" target="_blank" rel="noopener noreferrer">${icon('pin', 'icon--terra')}<span>Chỉ đường tới Xô</span></a>
      </div>${
        // the line says what the chat is for: on a narrow phone the two buttons stack, and it then sits under
        // "Chỉ đường tới Xô", where a bare "Hoặc nhắn Zalo cho Xô" would read as another way to get directions
        web && data.zalo.chatUrl
          ? `
      <p class="hero__zalo">Hoặc ${zaloWords(data, 'nhắn Zalo cho Xô')} để đặt giao</p>`
          : ''
      }
      <p class="hero__open">Mở cửa ${esc(c.hours)} · ${esc(String(c.wifi).split(',')[0])}</p>
    </div>
    <div class="hero__art">${drawing('xo-day-mat-tien', 588, 576, `Mặt tiền ${data.site.name} vẽ tay ở ${c.address}: ghim trái tim trên mái và lời đáp “Xô đây! Tìm là thấy em.”`, '', false)}</div>
  </div>
</section>`;

  const values = `<section class="section" aria-labelledby="values-title">
  <div class="container">
    <div class="section__head">${eyebrow('Ba điều ở Xô')}<h2 class="h2" id="values-title">Chậm, mềm và thân</h2></div>
    <div class="grid grid--3">${data.values
      .map(
        (v) => `<article class="card value">
        <h3>${esc(v.title)}</h3>
        <p>${esc(v.text)}</p>
      </article>`,
      )
      .join('')}</div>
  </div>
</section>`;

  // The dishes guests order most, each with the brand's drawing. A price or a description shows only once it is in
  // the data: nothing is printed for a value the owner has not confirmed.
  const picks = data.bestSellers ?? [];
  const menu = picks.length
    ? `<section class="section section--cream" aria-labelledby="menu-title">
  <div class="container picks">
    <div class="section__head">${eyebrow('Món khách gọi nhiều nhất')}<h2 class="h2" id="menu-title">Món của bạn đây</h2></div>
    <ul class="grid grid--4 keep-2 picks__list">${picks
      .map(
        (i) => `<li class="card dish">
        ${drawing(`mon-${i.art}`, 120, 160, '', 'dish__art')}
        <h3 class="dish__name">${esc(i.name)}</h3>
        ${filled(i.desc) ? `<p class="dish__desc">${esc(i.desc)}</p>` : ''}${hasPrice(i.price) ? `<p class="price">${esc(formatPrice(i.price))}</p>` : ''}
      </li>`,
      )
      .join('')}</ul>
    <a class="link-arrow picks__more" href="thuc-don.html">Xem cả thực đơn →</a>
  </div>
</section>`
    : '';

  const houses = Object.fromEntries(data.menu.houses.map((h) => [h.id, h]));
  const chars = `<section class="section" aria-labelledby="chars-title">
  <div class="container">
    <div class="section__head">${eyebrow('Gặp các em')}<h2 class="h2" id="chars-title">Ba em nhà Xô</h2></div>
    <div class="grid grid--3">${data.characters
      .map((ch) => {
        const h = houses[ch.house];
        const [w, ht] = ch.art === 'em-nga' ? [320, 240] : ch.art === 'em-ngo' ? [260, 300] : [200, 200];
        return `<article class="card char">
        ${img(`${A}${ch.art}.svg`, w, ht, '', 'char__art')}
        <div>
          <h3>${esc(ch.name)}</h3>
          ${h ? `<p class="char__house">${esc(h.title)} · ${esc(h.by)}</p>` : ''}
          <p class="quote hand">“${esc(ch.quote)}”</p>
        </div>
      </article>`;
      })
      .join('')}</div>
  </div>
</section>`;

  // The delivery band (#dat-giao): delivery is ordered on the web ordering page, paid on arrival, within Ecopark, and
  // regulars can still message the shop on Zalo; without the page, by Zalo chat only. At the shop guests order at the
  // counter: ordering at the table (by QR, Zalo or the website) is not open.
  const chatOrName = data.zalo.chatUrl ? null : `<p class="qr-band__chat">Zalo: ${esc(data.zalo.accountName)}</p>`;
  const delivery = web
    ? `<h2 class="h2" id="qr-title">Món của bạn đây.<span class="qr-band__then">Đặt trên web, <span class="qr-band__keep">em mang tới.</span></span></h2>
      <p class="lead">Bạn chọn món và chỗ giao ngay trên web, nhận món rồi mới trả tiền. Các em giao trong Ecopark. Quen nhắn Zalo thì bạn cứ nhắn Xô nhé. Ở quán thì bạn gọi món ở quầy như mọi khi.</p>
      <div class="qr-band__actions">
        ${webOrder(data, 'Đặt giao', 'btn btn--butter')}
        ${chatOrName ?? zaloChat(data, 'Nhắn Zalo cho Xô', 'btn btn--ghost-terra')}
      </div>`
    : `<h2 class="h2" id="qr-title">Món của bạn đây.<br>Nhắn Zalo, <span class="qr-band__keep">em mang tới.</span></h2>
      <p class="lead">Nhắn Zalo cho Xô món bạn muốn và chỗ giao, các em trả lời rồi mang tới. Ở quán thì bạn gọi món ở quầy như mọi khi.</p>
      ${chatOrName ?? zaloChat(data, 'Nhắn Xô đặt giao', 'btn btn--butter', '')}`;
  const qr = `<section class="band qr-band" id="dat-giao" aria-labelledby="qr-title">
  <div class="container qr-band__grid">
    <div>
      ${eyebrow('Ở nhà hay ở chỗ làm?')}
      ${delivery}
    </div>
    <div class="qr-band__art">
      ${
        // the QR box shows only once the owner's Zalo QR image is in; until then Em Ngơ stands in its place
        filled(data.zalo.qrImage)
          ? `<div class="qr-box">${img(data.zalo.qrImage, 150, 150, `Mã QR mở Zalo nhắn tin với ${data.site.name}`)}</div>`
          : img(`${A}em-ngo.svg`, 130, 150, '', 'qr-band__mascot')
      }
    </div>
  </div>
</section>`;

  const visit = `<section class="section section--cream visit" aria-labelledby="visit-title">
  <div class="container visit__grid">
    <div>
      ${eyebrow('Tìm là thấy em')}
      <h2 class="h2" id="visit-title">Xô đây!<br>${esc(c.address)}</h2>
      <p class="visit__where">${esc(c.addressLine2)} · ${esc(c.landmark)}</p>
      <div class="card info-card">
        <p class="info-line">${icon('clock')}<span>Mở cửa ${esc(c.hours)}</span></p>
        ${filled(c.parking) ? `<p class="info-line">${icon('pin', 'icon--terra')}<span>${esc(c.parking)}</span></p>` : ''}
        <p class="info-line">${icon('wifi')}<span>${esc(c.wifi)}</span></p>
      </div>
      <div class="visit__actions">
        <a class="btn btn--primary" href="${esc(mapsUrl(c))}" target="_blank" rel="noopener noreferrer">Chỉ đường Google Maps</a>
        <a class="btn btn--outline" href="dat-ban.html">Đặt bàn</a>
      </div>
    </div>
    <div class="map">${drawing('xo-day-ban-do', 700, 400, `Bản đồ vẽ tay: ghim trái tim và lời đáp “Xô đây!” ở ${c.address}, cạnh đường Marina; đường chấm dẫn từ chỗ bạn tới quán`)}</div>
  </div>
</section>`;

  return hero + values + menu + chars + qr + visit;
}

// ---------- Menu --------------------------------------------------------------------------------------

export function menu(data) {
  const m = data.menu;
  const search = `<div class="search">${icon('search')}<label class="visually-hidden" for="menu-search">Tìm món</label><input id="menu-search" type="search" placeholder="Tìm món" autocomplete="off" enterkeyhint="search"></div>`;
  const houses = m.houses
    .map(
      (h) => `<section class="house" data-category="${esc(h.id)}" aria-labelledby="house-${esc(h.id)}">
      <div class="house__head">
        <h2 class="house__title" id="house-${esc(h.id)}">${esc(h.title)} · ${esc(h.by)}</h2>
        <span class="house__quote hand house__quote--${esc(h.tone)}">“${esc(h.quote)}”</span>
        ${filled(h.note) ? `<span class="pill">${esc(h.note)}</span>` : ''}
      </div>
      <ul class="menu-list menu-list--${Math.min(h.items.length, 3)}">${h.items
        .map(
          (i) => `<li class="card item" data-item>
          <div class="item__tile">${boss(i.color)}</div>
          <div class="item__body"><h3 class="item__name">${esc(i.name)}</h3>${filled(i.desc) ? `<p class="item__desc">${esc(i.desc)}</p>` : ''}</div>
          ${hasPrice(i.price) ? `<span class="price">${esc(formatPrice(i.price))}</span>` : ''}
        </li>`,
        )
        .join('')}</ul>
    </section>`,
    )
    .join('');
  return `<section class="page-hero menu-page" data-filter-root="menu">
  <div class="container">
    <div class="menu-hero__row">
      <div>
        ${eyebrow('Thực đơn')}
        ${answer('“Xô ơi, hôm nay uống gì?”', 'Món của bạn đây')}
        ${m.intro ? `<p class="lead lead--sm">${esc(m.intro)}</p>` : ''}
      </div>
      ${search}
    </div>
    ${chips(withAll(m.categories), 'Nhóm món')}
    <p class="visually-hidden" role="status" aria-live="polite" data-status></p>
    ${houses}
    <div class="empty" data-empty hidden>
      <p data-empty-text>Chưa thấy món nào khớp. Bạn thử gõ ngắn hơn, hoặc ${zaloWords(data, 'nhắn Zalo')} hỏi các em nhé.</p>
    </div>
    <div class="empty" data-merch hidden>
      <p>${esc(m.emptyMerch).replace('Quà lưu niệm', '<a href="qua-luu-niem.html">Quà lưu niệm</a>')}</p>
    </div>
    <aside class="callout" aria-labelledby="callout-title">
      ${img(`${A}em-ngo.svg`, 84, 98, '', 'callout__art')}
      ${
        // at home: the web ordering page when this build ships it, else the Zalo chat; at the shop: the counter. The
        // text offers "đặt trên web hoặc nhắn Zalo", so under the web button the hero's quiet line gives the Zalo
        // chat its link too (left out while zalo.chatUrl is empty)
        ordersOnWeb(data)
          ? `<div class="callout__body"><h2 id="callout-title">Muốn uống ở nhà? Để Xô mang tới</h2><p>Ở quán thì gọi món ở quầy; ở nhà, bạn đặt trên web hoặc nhắn Zalo là các em mang tới.</p></div>
      <div class="callout__actions">
        ${webOrder(data, 'Đặt giao')}${
          data.zalo.chatUrl
            ? `
        <p class="callout__zalo">Hoặc ${zaloWords(data, 'nhắn Zalo cho Xô')}</p>`
            : ''
        }
      </div>`
          : `<div class="callout__body"><h2 id="callout-title">Muốn uống ở nhà? Nhắn Zalo cho Xô</h2><p>Ở quán thì gọi món ở quầy; ở nhà, nhắn Zalo là các em mang tới.</p></div>
      ${zaloChat(data, 'Nhắn Xô đặt giao')}`
      }
    </aside>
  </div>
</section>
<div class="page-end"></div>`;
}

// ---------- Booking -----------------------------------------------------------------------------------

/** The seating areas a booking can ask for (the booking note starts with "Khu vực: <area>"). */
export const bookingAreas = (data) => [...data.seats.map((s) => s.name), 'Để các em chọn'];

/**
 * The booking page's opening line. "[SỐ]" in booking.lead is replaced by forms.bookingConfirmMinutes; while that is not
 * given, the promise "trong [SỐ] phút" is left out of the sentence.
 */
export const bookingLead = (data) => {
  const minutes = data.forms.bookingConfirmMinutes;
  return filled(minutes) ? data.booking.lead.replace('[SỐ]', minutes) : data.booking.lead.replace(/ trong \[SỐ\] phút/, '');
};

export function booking(data) {
  const c = data.contact;
  const b = data.booking;
  const areas = bookingAreas(data);
  const f = (o) => field({ ...o, form: 'booking' });
  const form = formShell({
    data,
    form: 'booking',
    submit: 'Gửi yêu cầu giữ chỗ',
    children: `
        <div class="form__row">
          ${f({ id: 'name', name: 'name', label: 'Tên của bạn', placeholder: 'Ví dụ: Lan', attrs: 'autocomplete="name" maxlength="60"' })}
          ${f({ id: 'phone', name: 'phone', label: 'Số điện thoại / Zalo', type: 'tel', placeholder: '09xx xxx xxx', attrs: 'autocomplete="tel" inputmode="tel" maxlength="20"' })}
        </div>
        <div class="form__row">
          ${f({ id: 'date', name: 'date', label: 'Ngày', type: 'date' })}
          ${f({ id: 'time', name: 'time', label: 'Giờ', type: 'time', attrs: `min="${esc(c.openFrom)}" max="${esc(c.openTo)}" step="900"` })}
        </div>
        ${f({ id: 'guests', name: 'guests', label: 'Số người', type: 'number', placeholder: '2', attrs: 'min="1" max="20" step="1" inputmode="numeric"' })}
        ${radioChips({ form: 'booking', name: 'area', legend: 'Khu vực muốn ngồi', options: areas })}
        ${f({ id: 'note', name: 'note', label: 'Ghi chú', tag: 'textarea', required: false, placeholder: 'Sinh nhật, cần ổ cắm, đi cùng thú cưng…', attrs: 'maxlength="300"' })}`,
    intro: '',
  });
  return `<section class="page-hero booking-page">
  <div class="container">
    <div class="booking__grid">
      <div class="booking__intro">
        ${eyebrow('Đặt bàn')}
        ${answer('“Xô ơi, giữ giúp mình một bàn.”', 'Bàn của bạn đây')}
        <p class="booking__lead">${esc(bookingLead(data))}</p>
        <p class="booking__pin">${pin('12')}<span class="hand">${esc(b.pinLine)}</span></p>
      </div>
      <div class="card form-card">
        <h2 class="h3">Giữ chỗ</h2>
        ${form}
      </div>
      <div class="side-stack">
        <div class="card walkin">
          <div class="walkin__head">${img(`${A}boss.svg`, 82, 82, '', '', false)}<div><h2>${esc(b.walkInTitle)}</h2><p>${esc(b.walkInText)}</p></div></div>
          <div class="info-card">
            <p class="info-line">${icon('pin')}<span>${esc(c.address)}, ${esc(c.addressLine2)}</span></p>
            <p class="info-line">${icon('clock')}<span>${esc(c.hours)}</span></p>
            ${phoneHtml(c) ? `<p class="info-line">${icon('phone')}<span>${phoneHtml(c)}</span></p>` : ''}
            <p class="info-line">${icon('qr')}<span>Zalo: ${esc(data.zalo.accountName)}</span></p>
          </div>
        </div>
        <div class="card faq">
          <h2>Câu hỏi hay gặp</h2>
          ${b.faq.filter((q) => filled(q.q) && filled(q.a)).map((q) => `<details><summary>${esc(q.q)}</summary><p class="faq__a">${esc(q.a)}</p></details>`).join('')}
        </div>
      </div>
    </div>
  </div>
</section>
<div class="page-end"></div>`;
}

// ---------- Shop --------------------------------------------------------------------------------------

export function shop(data) {
  const s = data.shop;
  const products = s.items
    .map(
      (i) => `<article class="card product" data-item data-category="${esc(i.category)}">
        <div class="product__tile">${i.tag ? `<span class="tag">${esc(i.tag)}</span>` : ''}${boss(i.color)}</div>
        <div class="product__body">
          <div class="product__row"><h3 class="product__name">${esc(i.name)}</h3>${hasPrice(i.price) ? `<span class="price">${esc(formatPrice(i.price))}</span>` : ''}</div>
          ${filled(i.desc) ? `<p class="product__desc">${esc(i.desc)}</p>` : ''}
        </div>
        ${zaloChat(data, i.cta, `btn ${i.ctaStyle === 'dark' ? 'btn--dark' : 'btn--outline'}`, '')}
      </article>`,
    )
    .join('');
  const f = s.feature;
  const filterBlock = `<div data-filter-root="shop" class="shop-filter">
      ${chips(withAll(s.categories), 'Nhóm quà')}
      <p class="visually-hidden" role="status" aria-live="polite" data-status></p>
      <h2 class="visually-hidden">Tất cả quà lưu niệm</h2>
      <div class="grid grid--4 keep-2 shop-grid" data-list>${products}</div>
      <div class="empty" data-empty hidden><p>Chưa có món nào ở nhóm này. Bạn xem nhóm khác nhé.</p></div>
    </div>`;
  return `${pageHero({
    key: 'shop-hero',
    eyebrowText: 'Quà lưu niệm',
    title: 'Mang em về nhà',
    lead: s.intro,
    art: img(`${A}em-ngo.svg`, 148, 171, '', '', false),
    extra: filterBlock,
  })}
<section class="feature" aria-labelledby="feature-title">
  <div class="container feature__grid">
    <div>
      ${eyebrow(f.eyebrow)}
      <h2 class="h2" id="feature-title">${esc(givenParts(f.title, ', '))}</h2>
      <p class="lead">${esc(f.text)}</p>
      <ul class="feature__list">${f.bullets.filter(filled).map((b) => `<li>${icon('check')}<span>${esc(b)}</span></li>`).join('')}</ul>
      <div class="feature__actions">
        ${zaloChat(data, 'Đặt in tên qua Zalo', 'btn btn--butter', 'pencil')}
        <a class="btn btn--ghost-terra" href="su-kien.html#dang-ky">Đăng ký workshop tự làm sổ</a>
      </div>
    </div>
    <div class="notebook-wrap"><div class="notebook" role="img" aria-label="Sổ da màu đất nung in logo Boss và tên của bạn">${boss('butter')}${filled(f.coverText) ? `<span class="notebook__text hand">${esc(f.coverText)}</span>` : ''}</div></div>
  </div>
</section>
<section class="section section--tight" aria-label="Dịch vụ">
  <div class="container"><div class="grid grid--3">${s.services
    .map((v) => `<article class="card service">${icon(v.icon)}<h3>${esc(v.title)}</h3>${givenParts(v.text) ? `<p>${esc(cap(givenParts(v.text)))}</p>` : ''}</article>`)
    .join('')}</div></div>
</section>`;
}

// ---------- Story -------------------------------------------------------------------------------------

export function story(data) {
  const st = data.story;
  const team = st.team.filter((m) => filled(m.name));
  return `<section class="page-hero story-hero">
  <div class="container story-hero__grid">
    <div>
      ${eyebrow('Câu chuyện')}
      <h1 class="h1">Bắt đầu từ một<br>chiếc ghế</h1>
      <p class="lead">${esc(st.intro)}</p>
    </div>
    ${scene()}
  </div>
</section>
<section class="section why" aria-labelledby="why-title">
  <div class="container why__grid">
    <div>
      ${eyebrow(`Vì sao là ${data.site.name}`)}
      <h2 class="h2" id="why-title">${esc(st.whyTitle).replace('. ', '.<br>')}</h2>
      <p class="copy">${esc(st.whyText)}</p>
    </div>
    <div class="why__cards">${data.values
      .map((v) => `<article class="card"><h3>${esc(v.title)}</h3><p>${esc(v.short)}</p></article>`)
      .join('')}</div>
  </div>
</section>
<section class="section section--cream" aria-labelledby="tl-title">
  <div class="container">
    <div class="section__head">${eyebrow('Hành trình')}<h2 class="h2" id="tl-title">Từ ngày mở cửa tới giờ</h2></div>
    <ol class="timeline">${st.timeline
      .map(
        (t) => `<li class="tl-item tl-item--${esc(t.state)}"><span class="tl-item__when">${esc(t.when)}</span><div class="tl-item__body"><h3>${esc(t.title)}</h3><p>${esc(t.text)}</p></div></li>`,
      )
      .join('')}</ol>
  </div>
</section>
${team.length ? `<section class="section" aria-labelledby="team-title">` : `<section class="section" aria-label="Tuyển dụng">`}
  <div class="container">
    ${
      // a team member is shown once the owner has given the name; the photo and the quote only once they are given too
      team.length
        ? `<div class="section__head section__head--center">${eyebrow('Những người pha cho bạn')}<h2 class="h2" id="team-title">Đội ngũ ${esc(data.site.name)}</h2></div>
    <div class="grid grid--3">${team
      .map(
        (m) => `<article class="card team-card">
        <div class="team-card__photo tone-${toneOf(m.color)}">${filled(m.photo) ? img(m.photo, 326, 214, `Ảnh ${m.role}`) : boss(m.color)}</div>
        <h3>${esc(m.name)}</h3>
        <p class="role">${esc(m.role)}</p>
        ${filled(m.quote) ? `<p class="quote hand">“${esc(m.quote)}”</p>` : ''}
      </article>`,
      )
      .join('')}</div>`
        : ''
    }
    <div class="center-cta"><a class="btn btn--dark" href="tuyen-dung.html">${icon('users')}<span>Muốn làm cùng các em? Xem vị trí đang tuyển</span></a></div>
  </div>
</section>`;
}

// ---------- Events ------------------------------------------------------------------------------------

export function events(data) {
  const e = data.events;
  const list = e.items
    .map((ev) => {
      // the date, the time line, the price and the seats line show only once each is given
      const priceText = hasPrice(ev.price) ? formatPrice(ev.price) + (ev.priceSuffix ?? '') : '';
      const meta = [priceText && `<span class="event__price">${esc(priceText)}</span>`, filled(ev.seats) && `<span class="event__seats">${esc(ev.seats)}</span>`].filter(Boolean).join('');
      const cta =
        ev.action === 'register'
          ? `<a class="btn ${ev.ctaStyle === 'primary' ? 'btn--primary' : 'btn--outline'}" href="#dang-ky" data-event="${esc(ev.id)}">${esc(ev.cta)}</a>`
          : `<a class="btn ${ev.ctaStyle === 'primary' ? 'btn--primary' : 'btn--outline'}" href="dat-ban.html">${esc(ev.cta)}</a>`;
      return `<article class="card event" data-item data-tags="${esc(ev.tags.join(' '))}">
        <div class="event__date tone-${toneOf(ev.color)}">${icon('calendar')}${filled(ev.dateLabel) ? `<span>${esc(ev.dateLabel)}</span>` : ''}</div>
        <div class="event__body">
          ${ev.badge ? `<span class="event__badge">${esc(ev.badge)}</span>` : ''}
          <h2 class="event__title">${esc(ev.title)}</h2>
          ${filled(ev.when) ? `<p class="event__when">${esc(ev.when)}</p>` : ''}
          <p class="event__text">${esc(ev.text)}</p>
          ${meta ? `<p class="event__meta">${meta}</p>` : ''}
        </div>
        <div class="event__cta">${cta}</div>
      </article>`;
    })
    .join('');
  const regOptions = e.items
    .filter((ev) => ev.action === 'register')
    .map((ev) => `<option value="${esc(ev.id)}" data-title="${esc(ev.title)}"${ev.date && ev.time ? ` data-date="${esc(ev.date)}" data-time="${esc(ev.time)}"` : ''}>${esc(ev.title)}${filled(ev.dateLabel) ? ` · ${esc(ev.dateLabel)}` : ''}</option>`)
    .join('');
  const f = (o) => field({ ...o, form: 'workshop' });
  const form = formShell({
    data,
    form: 'workshop',
    submit: 'Gửi đăng ký',
    children: `
        <div class="field" data-field="session">
          <label for="workshop-session">Chọn buổi</label>
          <select id="workshop-session" name="session" required>${regOptions}</select>
          <p class="field__error" id="workshop-session-error" hidden></p>
        </div>
        <div class="form__row">
          ${f({ id: 'name', name: 'name', label: 'Tên của bạn', placeholder: 'Ví dụ: Lan', attrs: 'autocomplete="name" maxlength="60"' })}
          ${f({ id: 'phone', name: 'phone', label: 'Số điện thoại / Zalo', type: 'tel', placeholder: '09xx xxx xxx', attrs: 'autocomplete="tel" inputmode="tel" maxlength="20"' })}
        </div>
        ${f({ id: 'guests', name: 'guests', label: 'Số người', type: 'number', placeholder: '1', attrs: 'min="1" max="10" step="1" inputmode="numeric"' })}`,
  });
  return `<section class="page-hero events-hero">
  <div class="container">
    <div class="page-hero__row">
      <div>
        ${eyebrow('Sự kiện & workshop')}
        <h1 class="h1">Ngồi lâu hơn một chút</h1>
        <p class="lead">${esc(e.intro)}</p>
      </div>
      <div class="page-hero__art">${img(`${A}em-nga.svg`, 203, 152, '', '', false)}</div>
    </div>
    <div data-filter-root="events" class="events-filter">
      ${chips(e.filters.map((c, i) => (i === 0 && !filled(c.label) ? { ...c, label: 'Tất cả' } : c)), 'Lọc sự kiện')}
      <p class="visually-hidden" role="status" aria-live="polite" data-status></p>
      <div class="event-list" data-list>${list}</div>
      <div class="empty" data-empty hidden><p>Chưa có buổi nào ở nhóm này. Bạn xem nhóm khác nhé.</p></div>
    </div>
  </div>
</section>
<section class="section register" id="dang-ky" aria-labelledby="register-title">
  <div class="container register__grid">
    <div>
      ${eyebrow('Đăng ký')}
      <h2 class="h2" id="register-title">Giữ một chỗ trong<br>workshop</h2>
      <p class="lead">${esc(e.refundNote)}</p>
      <div class="group-card">${img(`${A}boss.svg`, 72, 72, '', '')}<div><h3>${esc(e.group.title)}</h3><p>${esc(e.group.text)}</p></div></div>
    </div>
    <div class="card form-card">${form}</div>
  </div>
</section>`;
}

// ---------- Careers -----------------------------------------------------------------------------------

export function careers(data) {
  const cr = data.careers;
  const f = (o) => field({ ...o, form: 'job' });
  const form = formShell({
    data,
    form: 'job',
    submit: 'Gửi hồ sơ',
    children: `
        <div class="form__row">
          ${f({ id: 'name', name: 'name', label: 'Họ và tên', attrs: 'autocomplete="name" maxlength="60"' })}
          ${f({ id: 'phone', name: 'phone', label: 'Số điện thoại / Zalo', type: 'tel', placeholder: '09xx xxx xxx', attrs: 'autocomplete="tel" inputmode="tel" maxlength="20"' })}
        </div>
        ${radioChips({ form: 'job', name: 'position', legend: 'Vị trí', options: cr.jobs.map((j) => j.title) })}
        ${radioChips({ form: 'job', name: 'shifts', legend: 'Ca có thể làm', options: cr.shifts, type: 'checkbox', checked: [0] })}
        ${f({ id: 'about', name: 'about', label: 'Kể ngắn về bạn', tag: 'textarea', required: false, attrs: `maxlength="${aboutMax(cr.shifts)}"` })}`,
  });
  return `<section class="page-hero careers-hero">
  <div class="container">
    <div class="page-hero__row">
      <div>
        ${eyebrow('Tuyển dụng')}
        <h1 class="h1">Làm “em” ở Xô</h1>
        <p class="lead">${esc(cr.intro)}</p>
      </div>
      <div class="page-hero__art">${img(`${A}boss.svg`, 150, 150, '', '', false)}</div>
    </div>
    <h2 class="visually-hidden">Vì sao làm ở Xô</h2>
    <div class="grid grid--4 perks">${cr.perks
      .map((p) => `<article class="card perk"><div class="perk__icon">${icon(p.icon)}</div><h3>${esc(p.title)}</h3>${filled(p.text) ? `<p>${esc(p.text)}</p>` : ''}</article>`)
      .join('')}</div>
  </div>
</section>
<section class="section" aria-labelledby="jobs-title">
  <div class="container">
    <div class="section__head">${eyebrow('Vị trí đang tuyển')}<h2 class="h2" id="jobs-title">Ba chỗ còn trống</h2></div>
    ${cr.jobs
      .map(
        (j) => `<article class="card job">
      <div><h3 class="job__title">${esc(j.title)}</h3><p class="job__terms">${esc(j.terms)}</p><p class="job__text">${esc(j.text)}</p>${filled(j.pay) ? `<p class="job__pay">Thu nhập: ${esc(j.pay)}</p>` : ''}</div>
      <a class="btn btn--dark" href="#ung-tuyen" data-job="${esc(j.title)}">Ứng tuyển</a>
    </article>`,
      )
      .join('')}
  </div>
</section>
<section class="section section--cream apply" id="ung-tuyen" aria-labelledby="apply-title">
  <div class="container apply__grid">
    <div>
      ${eyebrow('Ứng tuyển')}
      <h2 class="h2" id="apply-title">Để lại vài dòng cho các em</h2>
      <p class="lead">${filled(cr.callbackDays) ? `Quản lý gọi lại trong ${esc(cr.callbackDays)} ngày làm việc.` : 'Quản lý sẽ gọi lại cho bạn.'} Không cần kinh nghiệm cho vị trí phục vụ.</p>
    </div>
    <div class="card form-card">${form}</div>
  </div>
</section>`;
}

// ---------- Blog --------------------------------------------------------------------------------------

export function blog(data) {
  const b = data.blog;
  const catLabel = Object.fromEntries(b.categories.map((c) => [c.id, c.label]));
  const card = (p, cls = '') => {
    const title = p.url ? `<a href="${esc(p.url)}">${esc(p.title)}</a>` : esc(p.title);
    return `<article class="card post ${cls}" data-item data-category="${esc(p.category)}">
        <div class="post__tile"><span class="tag">${esc(catLabel[p.category] || p.category)}</span>${boss(p.color)}</div>
        <h3>${title}</h3>
        <p>${esc(p.text)}</p>
        ${meta(p) ? `<p class="post__meta">${esc(meta(p))}</p>` : ''}
      </article>`;
  };
  // the date and the reading time show once given; a post whose title still holds a place-holder is left out
  const meta = (p) => [filled(p.date) && p.date, filled(p.minutes) && `${p.minutes} phút đọc`].filter(Boolean).join(' · ');
  const posts = b.posts.filter((p) => filled(p.title));
  const feat = posts.find((p) => p.featured);
  const side = posts.find((p) => p.side);
  const rest = posts.filter((p) => p !== feat && p !== side);
  return `<section class="page-hero blog-hero">
  <div class="container">
    ${eyebrow('Góc đọc')}
    <h1 class="h1">Chuyện cà phê và chuyện quán</h1>
    <p class="lead">${esc(b.intro)}</p>
    <div data-filter-root="blog" class="blog-filter">
      ${chips(withAll(b.categories), 'Chủ đề bài viết')}
      <p class="visually-hidden" role="status" aria-live="polite" data-status></p>
      <h2 class="visually-hidden">Bài viết</h2>
      <div class="posts" data-list>
        <div class="blog-grid">${feat ? card(feat, 'post--feature') : ''}${side ? card(side, 'post--side') : ''}</div>
        <div class="post-grid">${rest.map((p) => card(p)).join('')}</div>
      </div>
      <div class="empty" data-empty hidden><p>Chưa có bài nào ở chủ đề này.</p></div>
    </div>
  </div>
</section>
<section class="band follow" aria-labelledby="follow-title">
  <div class="container follow__row">
    <div class="follow__art">${img(`${A}em-ngo.svg`, 108, 125, '', '')}<div><h2 id="follow-title">${esc(b.followBand.title)}</h2><p>${esc(b.followBand.text)}</p></div></div>
    ${zaloChat(data, b.followBand.cta, 'btn btn--butter')}
  </div>
</section>`;
}

// ---------- 404 ---------------------------------------------------------------------------------------

export function notFound(data) {
  const n = data.notFound;
  return `<section class="nf">
  <div class="container">
    <div class="nf__art">${img(`${A}em-ngo.svg`, 242, 280, 'Em Ngơ đang gãi đầu, không biết trang đi đâu', '', false)}</div>
    <h1 class="h1">${esc(n.title)}</h1>
    <p>${esc(n.text)}</p>
    <p class="quote hand">“${esc(n.quote)}”</p>
    <div class="hero__actions">
      <a class="btn btn--primary" href="index.html">Về trang chủ</a>
      <a class="btn btn--outline" href="thuc-don.html">Xem thực đơn</a>
    </div>
  </div>
</section>`;
}

/**
 * The home page's description. A search result shows about 155 characters on a desktop and about 120 on a phone, so
 * with the ordering page the text is the shorter one (132 characters): "Đặt giao trên web" ends inside what a phone
 * shows, and the whole sentence inside what a desktop shows. Without the page it is the earlier text, unchanged.
 */
const homeDescription = (data) =>
  ordersOnWeb(data)
    ? 'Xô Đây: quán cà phê pha chậm ở 93 Marina, Ecopark. Bạn gọi, Xô đây. Tìm là thấy em, gọi là có món. Đặt giao trên web hoặc nhắn Zalo.'
    : 'Xô Đây: quán cà phê pha chậm ở 93 Marina, Ecopark. Bạn gọi, Xô đây. Tìm là thấy em, gọi là có món; ghé vào, ngồi xuống, có em lo. Gọi món qua Zalo.';

export const PAGES = [
  { key: 'home', file: 'index.html', render: home, title: 'Trang chủ', description: homeDescription },
  { key: 'menu', file: 'thuc-don.html', render: menu, title: 'Thực đơn', description: (data) => `Thực đơn Xô Đây: cà phê phin của Boss, trà và cây của Em Ngơ, bánh và giờ chiều của Em Ngả. Tìm món, lọc theo nhóm, ${ordersOnWeb(data) ? 'đặt giao trên web hoặc nhắn Zalo.' : 'gọi qua Zalo.'}` },
  { key: 'booking', file: 'dat-ban.html', render: booking, title: 'Đặt bàn', description: 'Đặt bàn ở Xô Đây, 93 Marina, Ecopark. Chọn ngày, giờ, số người và góc ngồi, các em xác nhận qua Zalo.' },
  { key: 'shop', file: 'qua-luu-niem.html', render: shop, title: 'Quà lưu niệm', description: 'Quà lưu niệm Xô Đây: sổ da in tên, bút, ly sứ, túi vải, cà phê gói và hộp quà. Mua tại quầy hoặc nhắn Zalo để các em giữ hàng.' },
  { key: 'story', file: 'cau-chuyen.html', render: story, title: 'Câu chuyện', description: 'Vì sao quán tên Xô Đây và quán xưng “em”? Câu chuyện, hành trình và đội ngũ của Xô Đây ở Ecopark.' },
  { key: 'events', file: 'su-kien.html', render: events, title: 'Sự kiện & workshop', description: 'Workshop tự đóng sổ da, pha phin cho người mới, tối đọc sách im lặng và đêm nhạc mộc ở Xô Đây. Đăng ký giữ chỗ trực tuyến.' },
  { key: 'careers', file: 'tuyen-dung.html', render: careers, title: 'Tuyển dụng', description: 'Làm “em” ở Xô Đây: pha chế, phục vụ, quản lý cửa hàng. Ca linh hoạt, được dạy nghề, lương rõ ràng.' },
  { key: 'blog', file: 'goc-doc.html', render: blog, title: 'Góc đọc', description: 'Góc đọc của Xô Đây: chuyện cà phê, chuyện quán, sự kiện và những góc dạo bộ ở Ecopark.' },
];
