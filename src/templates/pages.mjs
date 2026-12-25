// The Vietnamese pages beside the main ones: booking, gifts, events, jobs, notes, and the 404 page. Same parts as the
// main pages (chinh.mjs): a call, an answer, tiles, rows with dotted lines, sheets of paper for anything to fill in.
import { esc, icon, zaloChat, phoneHtml, formatPrice, chips, withAll, aboutMax, filled, hoursRange } from './lib.mjs';
import { home, menuPage, story, info, pair, mascot } from './chinh.mjs';
import { LOI } from './loi-van.mjs';
import { allDishes } from './mon.mjs';

// ---------- shared pieces ---------------------------------------------------------------------------

/** One coloured tile with a brand icon, or with a mascot exactly as drawn. */
const tile = (ctx, { tile: tone, icon: name, art }, cls = '') => `<span class="o ${esc(tone)}${cls ? ' ' + cls : ''}">${art ? mascot(ctx.A, art) : icon(name)}</span>`;

/** The opening of a page: the guest's call, the shop's answer, a line, and a drawing beside it. */
const opening = ({ call, answer, lead = '', art = '', extra = '' }) => `<section class="dau-trang phu"><div class="khoang"><div class="dau-trang__hang"><div>${pair(call, answer, { h: 1 })}${lead ? `<p class="than">${esc(lead)}</p>` : ''}${extra}</div>${art}</div></div></section>`;

function field({ id, label, type = 'text', name, placeholder = '', required = true, attrs = '', tag = 'input', form }) {
  const fid = `${form}-${id}`;
  const control =
    tag === 'textarea'
      ? `<textarea id="${fid}" name="${name}" rows="3" placeholder="${esc(placeholder)}"${required ? ' required' : ''} ${attrs}></textarea>`
      : `<input id="${fid}" name="${name}" type="${type}" placeholder="${esc(placeholder)}"${required ? ' required' : ''} ${attrs}>`;
  return `<div class="field" data-field="${name}">
          <label for="${fid}">${esc(label)}</label>
          ${control}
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

function formShell({ data, form, submit, children }) {
  return `<form class="form" data-form="${form}" novalidate aria-label="${esc(submit)}">
        <div class="form__summary" role="alert" hidden></div>
        ${children}
        <div class="hp" aria-hidden="true"><label>Để trống ô này <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
        <button class="nut" type="submit"><span>${esc(submit)}</span></button>
      </form>
      <div class="confirm" data-confirm tabindex="-1" hidden>
        <h3 class="ten" data-confirm-title>Yêu cầu của bạn đã sẵn sàng</h3>
        <p class="than" data-confirm-text aria-live="polite"></p>
        <pre class="confirm__summary" data-confirm-summary></pre>
        <div class="confirm__actions">
          ${data.zalo.chatUrl ? `<a class="nut" data-confirm-zalo href="${esc(data.zalo.chatUrl)}" target="_blank" rel="noopener noreferrer"><span>Gửi qua Zalo</span></a>` : ''}
          <button class="nut phu" type="button" data-copy>Sao chép nội dung</button>
          <button class="nut phu" type="button" data-edit>Sửa lại</button>
        </div>
        <p class="confirm__status" role="status" aria-live="polite" data-copy-status></p>
      </div>`;
}

const PHONE_FIELD = { id: 'phone', name: 'phone', label: 'Số điện thoại / Zalo', type: 'tel', placeholder: '09xx xxx xxx', attrs: 'autocomplete="tel" inputmode="tel" maxlength="20"' };
const priceHtml = (p, suffix = '') => (filled(p) ? `<b class="gia">${esc(formatPrice(p) + suffix)}</b>` : '');

// ---------- booking -----------------------------------------------------------------------------------

/** The seating areas a booking can ask for (the booking note starts with "Khu vực: <area>"). */
export const bookingAreas = (data) => [...data.seats.map((s) => s.name), 'Để các em chọn'];

/** The booking page's opening line: it names a number of minutes only once forms.bookingConfirmMinutes is given. */
export const bookingLead = (data) => {
  const minutes = data.forms.bookingConfirmMinutes;
  return filled(minutes) ? data.booking.lead.replace('xác nhận.', `xác nhận trong ${minutes} phút.`) : data.booking.lead;
};

export function booking(ctx) {
  const { data } = ctx;
  const c = data.contact;
  const b = data.booking;
  const f = (o) => field({ ...o, form: 'booking' });
  const form = formShell({
    data,
    form: 'booking',
    submit: 'Gửi yêu cầu giữ chỗ',
    children: `
        <div class="form__row">
          ${f({ id: 'name', name: 'name', label: 'Tên của bạn', placeholder: 'Ví dụ: Lan', attrs: 'autocomplete="name" maxlength="60"' })}
          ${f(PHONE_FIELD)}
        </div>
        <div class="form__row">
          ${f({ id: 'date', name: 'date', label: 'Ngày', type: 'date' })}
          ${f({ id: 'time', name: 'time', label: 'Giờ', type: 'time', attrs: `${filled(c.openFrom) ? `min="${esc(c.openFrom)}" ` : ''}${filled(c.openTo) ? `max="${esc(c.openTo)}" ` : ''}step="900"` })}
        </div>
        ${f({ id: 'guests', name: 'guests', label: 'Số người', type: 'number', placeholder: '2', attrs: 'min="1" max="20" step="1" inputmode="numeric"' })}
        ${radioChips({ form: 'booking', name: 'area', legend: 'Khu vực muốn ngồi', options: bookingAreas(data) })}
        ${f({ id: 'note', name: 'note', label: 'Ghi chú', tag: 'textarea', required: false, placeholder: 'Sinh nhật, cần ổ cắm…', attrs: 'maxlength="300"' })}`,
  });
  const place = [c.address, c.addressLine2].filter(filled).join(', ');
  const facts = [['dia-chi', esc(place)], ['gio', hoursRange(c) ? `${esc(hoursRange(c))} mỗi ngày` : ''], ['ong-nghe', phoneHtml(c)]].filter(([, t]) => t);
  const faq = b.faq.filter((q) => filled(q.q) && filled(q.a));
  return `<section class="dau-trang phu dat-ban"><div class="khoang">
    <div class="booking__intro">
      ${pair('“Xô ơi, giữ giúp mình một bàn.”', 'Bàn của bạn đây!', { h: 1 })}
      <p class="than booking__lead">${esc(bookingLead(data))}</p>
      ${filled(b.pinLine) ? `<p class="booking__pin"><span class="o-ghim" aria-hidden="true"><b>12</b></span><span class="than">${esc(b.pinLine)}</span></p>` : ''}
    </div>
    <div class="the form-card"><h2 class="ten">Giữ chỗ</h2>${form}</div>
    <div class="walkin">
      <div class="walkin__head">${mascot(ctx.A, 'boss', '', { lazy: false })}<div><h2 class="ten">${esc(b.walkInTitle)}</h2><p class="nho">${esc(b.walkInText)}</p></div></div>
      ${facts.length ? `<ul class="co-gi">${facts.map(([bt, t]) => `<li>${icon(bt)}<span>${t}</span></li>`).join('')}</ul>` : ''}
      ${faq.length ? `<div class="faq"><h2 class="ten">Câu hỏi hay gặp</h2>${faq.map((q) => `<details><summary>${esc(q.q)}</summary><p class="than faq__a">${esc(q.a)}</p></details>`).join('')}</div>` : ''}
    </div>
  </div></section>`;
}

// ---------- gifts --------------------------------------------------------------------------------------

export function shop(ctx) {
  const { data } = ctx;
  const s = data.shop;
  const f = s.feature;
  const services = s.services.filter((v) => filled(v.title) && filled(v.text));
  return `${opening({ call: '“Có gì mang về làm quà không?”', answer: 'Mang em về nhà.', lead: s.intro, art: mascot(ctx.A, 'em-ngo', '', { cls: 'em dau-trang__em', lazy: false }) })}
<section class="mon-qua"><div class="khoang" data-filter-root="shop">
  ${chips(withAll(s.categories), 'Nhóm quà')}
  <p class="visually-hidden" role="status" aria-live="polite" data-status></p>
  <h2 class="visually-hidden">Tất cả quà lưu niệm</h2>
  <ul class="luoi" data-list>${s.items
    .map(
      (i) => `<li class="the product" data-item data-category="${esc(i.category)}">
      <div class="product__top">${tile(ctx, i)}${filled(i.tag) ? `<b class="moi">${esc(i.tag)}</b>` : ''}</div>
      <h3 class="ten product__name">${esc(i.name)}</h3>
      ${filled(i.desc) ? `<p class="nho">${esc(i.desc)}</p>` : ''}${priceHtml(i.price)}
      ${zaloChat(data, i.cta, 'nut phu', '')}
    </li>`,
    )
    .join('')}</ul>
  <div class="empty" data-empty hidden><p class="than">Chưa có món nào ở nhóm này. Bạn xem nhóm khác nhé.</p></div>
</div></section>
<section class="lam-rieng nen-cat" aria-labelledby="lam-rieng"><div class="khoang hai-cot"><div>
    <h2 class="goi" id="lam-rieng">${esc(f.title)}</h2>
    <p class="than">${esc(f.text)}</p>
    <ul class="co-gi">${f.bullets.filter(filled).map((b) => `<li>${icon('kiem')}<span>${esc(b)}</span></li>`).join('')}</ul>
    <div class="hai-nut">${zaloChat(data, 'Đặt in tên qua Zalo', 'nut')}<a class="nut phu" href="su-kien.html#dang-ky">Workshop tự làm sổ</a></div>
  </div>
  <div class="cuon-so" aria-hidden="true">${mascot(ctx.A, 'boss')}${filled(f.coverText) ? `<span class="goi">${esc(f.coverText)}</span>` : ''}</div>
</div></section>
${services.length ? `<section class="tai-quan" aria-label="Lấy quà"><div class="khoang"><ul class="luoi luoi--2">${services.map((v) => `<li class="hang-tin">${tile(ctx, { tile: 'am', icon: v.icon })}<div><h3 class="ten">${esc(v.title)}</h3><p class="nho">${esc(v.text)}</p></div></li>`).join('')}</ul></div></section>` : ''}`;
}

// ---------- events ------------------------------------------------------------------------------------

export function events(ctx) {
  const { data } = ctx;
  const e = data.events;
  const list = e.items
    .map((ev) => {
      // the date, the time line, the price and the seats line show only once each is given
      const meta = [filled(ev.price) && `<b class="gia event__price">${esc(formatPrice(ev.price) + (ev.priceSuffix ?? ''))}</b>`, filled(ev.seats) && `<span class="event__seats">${esc(ev.seats)}</span>`].filter(Boolean).join(' ');
      const cta = ev.action === 'register' ? `<a class="nut phu" href="#dang-ky" data-event="${esc(ev.id)}">${esc(ev.cta)}</a>` : `<a class="nut phu" href="dat-ban.html">${esc(ev.cta)}</a>`;
      return `<li class="hang-tin event" data-item data-tags="${esc(ev.tags.join(' '))}">
        ${tile(ctx, ev)}
        <div class="event__body">
          <h2 class="ten event__title">${esc(ev.title)}${filled(ev.badge) ? ` <b class="moi">${esc(ev.badge)}</b>` : ''}</h2>
          ${filled(ev.when) ? `<p class="event__when">${esc(ev.when)}</p>` : filled(ev.dateLabel) ? `<p class="event__when">${esc(ev.dateLabel)}</p>` : ''}
          <p class="nho">${esc(ev.text)}</p>
          ${meta ? `<p class="event__meta">${meta}</p>` : ''}
        </div>
        ${cta}
      </li>`;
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
          ${f(PHONE_FIELD)}
        </div>
        ${f({ id: 'guests', name: 'guests', label: 'Số người', type: 'number', placeholder: '1', attrs: 'min="1" max="10" step="1" inputmode="numeric"' })}`,
  });
  return `${opening({ call: '“Dạo này Xô có gì vui?”', answer: ['Ngồi lâu hơn ', { lien: 'một chút.' }], lead: e.intro, art: mascot(ctx.A, 'em-nga', '', { cls: 'em dau-trang__em ngu', lazy: false }) })}
<section class="cac-buoi"><div class="khoang" data-filter-root="events">
  ${chips(e.filters.map((c, i) => (i === 0 && !filled(c.label) ? { ...c, label: 'Tất cả' } : c)), 'Lọc sự kiện')}
  <p class="visually-hidden" role="status" aria-live="polite" data-status></p>
  <ul class="danh-sach" data-list>${list}</ul>
  <div class="empty" data-empty hidden><p class="than">Chưa có buổi nào ở nhóm này. Bạn xem nhóm khác nhé.</p></div>
</div></section>
<section class="dang-ky nen-cat" id="dang-ky" aria-labelledby="register-title"><div class="khoang hai-cot tren">
  <div>
    <h2 class="goi" id="register-title">Giữ một chỗ trong workshop</h2>
    <p class="than">${esc(e.refundNote)}</p>
    <div class="hang-tin nhom-dong">${mascot(ctx.A, 'boss')}<div><h3 class="ten">${esc(e.group.title)}</h3><p class="nho">${esc(e.group.text)}</p></div></div>
  </div>
  <div class="the form-card">${form}</div>
</div></section>`;
}

// ---------- jobs ------------------------------------------------------------------------------------

export function careers(ctx) {
  const { data } = ctx;
  const cr = data.careers;
  const f = (o) => field({ ...o, form: 'job' });
  const form = formShell({
    data,
    form: 'job',
    submit: 'Gửi hồ sơ',
    children: `
        <div class="form__row">
          ${f({ id: 'name', name: 'name', label: 'Họ và tên', attrs: 'autocomplete="name" maxlength="60"' })}
          ${f(PHONE_FIELD)}
        </div>
        ${radioChips({ form: 'job', name: 'position', legend: 'Vị trí', options: cr.jobs.map((j) => j.title) })}
        ${radioChips({ form: 'job', name: 'shifts', legend: 'Ca có thể làm', options: cr.shifts, type: 'checkbox', checked: [0] })}
        ${f({ id: 'about', name: 'about', label: 'Kể ngắn về bạn', tag: 'textarea', required: false, attrs: `maxlength="${aboutMax(cr.shifts)}"` })}`,
  });
  return `${opening({ call: '“Quán có tuyển không ạ?”', answer: 'Có đây!', lead: cr.intro, art: mascot(ctx.A, 'boss', '', { cls: 'em dau-trang__em', lazy: false }) })}
<section class="quyen-loi"><div class="khoang"><h2 class="visually-hidden">Vì sao làm ở Xô</h2>
  <ul class="luoi luoi--4">${cr.perks.map((p, i) => `<li class="o ${['dam', 'am'][i % 2]} perk">${icon(p.icon)}<div><h3 class="ten">${esc(p.title)}</h3>${filled(p.text) ? `<p>${esc(p.text)}</p>` : ''}</div></li>`).join('')}</ul>
</div></section>
<section class="viec" aria-labelledby="jobs-title"><div class="khoang">
  <h2 class="goi" id="jobs-title">Vị trí đang tuyển</h2>
  <ul class="danh-sach">${cr.jobs
    .map(
      (j) => `<li class="hang-tin job"><div><h3 class="ten job__title">${esc(j.title)}</h3><p class="event__when">${esc(j.terms)}</p><p class="nho">${esc(j.text)}</p>${filled(j.pay) ? `<p class="job__pay">Thu nhập: ${esc(j.pay)}</p>` : ''}</div>
      <a class="nut phu" href="#ung-tuyen" data-job="${esc(j.title)}">Ứng tuyển</a></li>`,
    )
    .join('')}</ul>
</div></section>
<section class="apply nen-cat" id="ung-tuyen" aria-labelledby="apply-title"><div class="khoang hai-cot tren">
  <div>
    <h2 class="goi" id="apply-title">Để lại vài dòng cho các em</h2>
    <p class="than">${filled(cr.callbackDays) ? `Quản lý gọi lại trong ${esc(cr.callbackDays)} ngày làm việc.` : 'Quản lý sẽ gọi lại cho bạn.'} Không cần kinh nghiệm cho vị trí phục vụ.</p>
  </div>
  <div class="the form-card">${form}</div>
</div></section>`;
}

// ---------- notes --------------------------------------------------------------------------------------

export function blog(ctx) {
  const { data } = ctx;
  const b = data.blog;
  const cat = Object.fromEntries(b.categories.map((c) => [c.id, c]));
  // the date and the reading time show once given; a post whose title still holds a place-holder is left out
  const meta = (p) => [filled(p.date) && p.date, filled(p.minutes) && `${p.minutes} phút đọc`].filter(Boolean).join(' · ');
  const posts = b.posts.filter((p) => filled(p.title) && cat[p.category]);
  return `${opening({ call: '“Xô hay kể chuyện gì?”', answer: ['Chuyện cà phê, ', { lien: 'chuyện quán.' }], lead: b.intro, extra: posts.some((p) => !filled(p.url)) ? '<p class="nho">Tên bài nào chưa bấm được là bài đó em chưa đăng.</p>' : '' })}
<section class="bai-viet"><div class="khoang" data-filter-root="blog">
  ${chips(withAll(b.categories), 'Chủ đề bài viết')}
  <p class="visually-hidden" role="status" aria-live="polite" data-status></p>
  <h2 class="visually-hidden">Bài viết</h2>
  <ul class="danh-sach hai" data-list>${posts
    .map(
      (p) => `<li class="hang-tin post" data-item data-category="${esc(p.category)}">${tile(ctx, cat[p.category])}<div>
      <h3 class="ten">${filled(p.url) ? `<a href="${esc(p.url)}">${esc(p.title)}</a>` : esc(p.title)}</h3>
      <p class="nho">${esc(p.text)}</p>
      ${meta(p) ? `<p class="post__meta">${esc(meta(p))}</p>` : ''}</div></li>`,
    )
    .join('')}</ul>
  <div class="empty" data-empty hidden><p class="than">Chưa có bài nào ở chủ đề này.</p></div>
</div></section>
<section class="follow nen-cat" aria-labelledby="follow-title"><div class="khoang follow__row">
  ${mascot(ctx.A, 'em-ngo')}
  <div><h2 class="goi" id="follow-title">${esc(b.followBand.title)}</h2><p class="than">${esc(b.followBand.text)}</p></div>
  ${zaloChat(data, b.followBand.cta, 'nut')}
</div></section>`;
}

// ---------- 404 ---------------------------------------------------------------------------------------

export function notFound(ctx) {
  const n = ctx.data.notFound;
  return `<section class="nf"><div class="khoang">
  <img class="em" src="${ctx.A}em-ngo.svg" width="284" height="314" alt="Em Ngơ đang gãi đầu, không biết trang đi đâu">
  <h1 class="goi lon">${esc(n.call)}</h1>
  <p class="than">${esc(n.text)}</p>
  <div class="hai-nut"><a class="nut" href="index.html">Về trang chủ</a><a class="nut phu" href="thuc-don.html">Xem thực đơn</a></div>
</div></section>`;
}

// ---------- the list of pages -----------------------------------------------------------------------------
const V = LOI.vi;
const E = LOI.en;
export const PAGES = [
  { key: 'home', file: 'index.html', render: home, title: V.home.title, description: ({ data: { contact: c, zalo } }) => `Xô Đây: cà phê phin, trà sữa, trà trái cây${filled(c.address) ? ` ở ${c.address}` : ''}.${hoursRange(c) ? ` Mở cửa ${hoursRange(c)} mỗi ngày${filled(zalo.chatUrl) ? ', đặt giao qua Zalo' : ''}.` : ''} Ai gọi Xô đó, có Xô đây.` },
  { key: 'menu', file: 'thuc-don.html', render: menuPage, title: V.menu.title, description: ({ menu }) => `Thực đơn Xô Đây: ${allDishes(menu).length} món có giá theo cỡ ly. Cà phê phin, cold brew, trà sữa, trà trái cây, món nhà Xô, đồ ăn kèm và topping.` },
  { key: 'story', file: 'cau-chuyen.html', render: story, title: V.story.title, description: 'Sao lại là Xô Đây? “Xô” là tên khách gọi thân, “Đây” là tiếng quán đáp. Chuyện buồng điện thoại đỏ và ba em nhà Xô.' },
  { key: 'info', file: 'thong-tin.html', render: info, title: V.info.title, description: 'Trang web Xô Đây không theo dõi bạn và không tự lưu thông tin của khách. Cách khiếu nại, cách nhờ quán xóa số điện thoại, cách liên hệ.' },
  { key: 'booking', file: 'dat-ban.html', render: booking, title: 'Đặt bàn', description: ({ data: { contact: c } }) => `Đặt bàn ở Xô Đây${filled(c.address) ? `, ${c.address}` : ''}. Chọn ngày, giờ, số người và góc ngồi, các em xác nhận qua Zalo.` },
  { key: 'shop', file: 'qua-luu-niem.html', render: shop, title: 'Quà lưu niệm', description: 'Quà lưu niệm Xô Đây: sổ da in tên, bút, ly sứ, túi vải, cà phê gói và hộp quà. Mua tại quầy hoặc nhắn Zalo để các em giữ hàng.' },
  { key: 'events', file: 'su-kien.html', render: events, title: 'Sự kiện & workshop', description: 'Workshop tự đóng sổ da, pha phin cho người mới, tối đọc sách im lặng và đêm nhạc mộc ở Xô Đây.' },
  { key: 'careers', file: 'tuyen-dung.html', render: careers, title: 'Tuyển dụng', description: 'Làm “em” ở Xô Đây: pha chế, phục vụ, quản lý cửa hàng. Ca linh hoạt, được dạy nghề, lương rõ ràng.' },
  { key: 'blog', file: 'goc-doc.html', render: blog, title: 'Góc đọc', description: 'Góc đọc của Xô Đây: chuyện cà phê, chuyện quán, sự kiện và những góc dạo bộ ở Ecopark.' },
];
/** The English twins, in en/ under the same file names. */
export const PAGES_EN = [
  { key: 'home', file: 'index.html', render: home, title: E.home.title, description: ({ data: { contact: c, zalo } }) => `Xô Đây is a café${filled(c.address) ? ` at ${c.address}` : ''}: Vietnamese phin coffee, milk tea and fruit tea.${hoursRange(c) ? ` Open ${hoursRange(c)} every day${filled(zalo.chatUrl) ? ', delivery by Zalo' : ''}.` : ''}` },
  { key: 'menu', file: 'thuc-don.html', render: menuPage, title: E.menu.title, description: ({ menu }) => `The Xô Đây menu: ${allDishes(menu).length} items with prices for each size. Phin coffee, cold brew, milk tea, fruit tea, house drinks, snacks and add-ons.` },
  { key: 'story', file: 'cau-chuyen.html', render: story, title: E.story.title, description: 'Why Xô Đây? Guests call, and someone answers. The story of the name, the red telephone box and the three characters of the café.' },
  { key: 'info', file: 'thong-tin.html', render: info, title: E.info.title, description: 'The Xô Đây website does not track you and keeps no guest data itself. How to complain, how to have your number deleted, how to reach us.' },
];
