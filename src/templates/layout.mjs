import { esc, safeJson, sprite, phoneHtml, phoneDigits, zaloChat, mapsUrl, hoursRange, filled } from './lib.mjs';
import { dish, SHELF_WIDTHS } from './art.mjs';
import { LOI } from './loi-van.mjs';

/** The pages that exist in both languages: the same file name in the root (Vietnamese) and in en/. */
export const BILINGUAL = ['index.html', 'thuc-don.html', 'cau-chuyen.html', 'thong-tin.html'];
/** The other Vietnamese pages: reached from the foot of the page and the open phone menu, not from the bar. */
export const MORE = [
  { key: 'booking', file: 'dat-ban.html', label: 'Đặt bàn' },
  { key: 'shop', file: 'qua-luu-niem.html', label: 'Quà lưu niệm' },
  { key: 'events', file: 'su-kien.html', label: 'Sự kiện' },
  { key: 'careers', file: 'tuyen-dung.html', label: 'Tuyển dụng' },
  { key: 'blog', file: 'goc-doc.html', label: 'Góc đọc' },
];

/** What a template needs to know about where it stands: the data, the language, the way up to the site's root. */
export function context(data, menu, lang = 'vi') {
  const up = lang === 'en' ? '../' : '';
  return { data, menu, lang, up, A: `${up}assets/art/`, W: LOI[lang] };
}

/** The page's Content-Security-Policy. connect-src is 'self' only, plus the origin (never the path) of forms.endpoint once it is set. */
export function csp(data) {
  let connect = "'self'";
  if (data.forms.endpoint) {
    try {
      connect += ' ' + new URL(data.forms.endpoint).origin;
    } catch {
      throw new Error('forms.endpoint must be a full https URL or null');
    }
  }
  return ["default-src 'none'", "script-src 'self'", "style-src 'self'", "font-src 'self'", "img-src 'self'", `connect-src ${connect}`, "form-action 'self'", "base-uri 'self'", "object-src 'none'"].join('; ');
}

/**
 * The logo is the brand's drawing; the link carries the name.
 * On the home page the bar shows the four tiles alone (`mark`): the answer tile right under it already says the name,
 * and the sign in the drawing says it again (owner, 2026-12-25: too many look-alike "xô đây" on one screen).
 */
const LOGO = [681, 212];
const MARK = [212, 212];
const logo = (ctx, lazy = false, mark = false) =>
  `<a class="logo${mark ? ' logo--o' : ''}" href="index.html" aria-label="${esc(ctx.data.site.name)}, ${esc(ctx.W.nav.home)}"><img src="${ctx.A}${mark ? 'xoday-bon-o.svg' : 'xoday-logo-ngang.svg'}" width="${(mark ? MARK : LOGO)[0]}" height="${(mark ? MARK : LOGO)[1]}" alt=""${lazy ? ' loading="lazy"' : ''}></a>`;

/** schema.org description of the café for crawlers: only what data/site.json already says; a missing fact has no entry. */
export function businessJsonLd(data) {
  const c = data.contact;
  const baseUrl = data.site.baseUrl.replace(/\/?$/, '/');
  const phone = phoneDigits(c);
  const map = mapsUrl(c);
  return {
    '@context': 'https://schema.org',
    '@type': 'CafeOrCoffeeShop',
    name: data.site.name,
    slogan: data.site.tagline,
    url: baseUrl,
    image: baseUrl + data.site.ogImage,
    ...(filled(c.address) ? { address: { '@type': 'PostalAddress', streetAddress: c.address, ...(filled(c.addressLine2) ? { addressLocality: c.addressLine2 } : {}), addressCountry: 'VN' } } : {}),
    ...(hoursRange(c) ? { openingHours: `Mo-Su ${c.openFrom}-${c.openTo}` } : {}),
    ...(map ? { hasMap: map } : {}),
    hasMenu: `${baseUrl}thuc-don.html`,
    ...(phone ? { telephone: phone } : {}),
  };
}

/** The address of this page in the other language; a page without a twin leads to the other language's home page. */
const twin = (ctx, page) => (BILINGUAL.includes(page.file) ? page.file : 'index.html');

function header(ctx, page) {
  const n = ctx.W.nav;
  const current = (key) => (page.key === key ? ' aria-current="page"' : '');
  const other = ctx.lang === 'vi' ? 'en' : 'vi';
  const en = `<a class="en" href="${ctx.lang === 'vi' ? `en/${twin(ctx, page)}` : `../${twin(ctx, page)}`}" hreflang="${other}" lang="${other}" aria-label="${esc(`${n.other}, ${n.otherName}`)}">${esc(n.other)}</a>`;
  const more = ctx.lang === 'vi' ? `<ul class="nav__more" aria-label="${esc(n.more)}">${MORE.map((m) => `<li><a href="${m.file}"${current(m.key)}>${esc(m.label)}</a></li>`).join('')}</ul>` : '';
  return `<header class="dau-web">
  <div class="khoang">
    ${logo(ctx, false, page.key === 'home')}
    <div class="dau-web__phone">${en}<button class="nav-toggle" type="button" aria-expanded="false" aria-controls="site-nav" aria-label="${esc(n.open)}" data-open="${esc(n.open)}" data-close="${esc(n.close)}"><i></i><i></i><i></i></button></div>
    <nav class="nav" id="site-nav" aria-label="${esc(n.main)}">
      <ul class="nav__main"><li><a href="thuc-don.html"${current('menu')}>${esc(n.menu)}</a></li><li><a href="index.html#ghe-quan">${esc(n.visit)}</a></li><li><a href="cau-chuyen.html"${current('story')}>${esc(n.story)}</a></li><li class="nav__en">${en}</li></ul>
      ${more}
      ${zaloChat(ctx.data, n.order, 'nut nav__order', '', ctx.W.call)}
    </nav>
  </div>
</header>`;
}

const FOOT_SIZES = '(min-width: 1680px) 15vw, (min-width: 900px) 252px, 160px';
function footer(ctx) {
  const c = ctx.data.contact;
  const f = ctx.W.foot;
  const lines = [filled(c.address) && esc(c.address), hoursRange(c) && esc(hoursRange(c)), phoneHtml(c)].filter(Boolean);
  const info = [['bao-mat', f.privacy], ['khieu-nai', f.complaints], ['lien-he', f.contact]];
  return `<footer class="chan-web">
  <div class="quay-chan" aria-hidden="true"><div class="dung-day">${dish(ctx.A, 'tra-buoi-hong', SHELF_WIDTHS, FOOT_SIZES, 'trai')}${dish(ctx.A, 'huong-duong', SHELF_WIDTHS, FOOT_SIZES, 'phai')}</div></div>
  <div class="khoang">
    ${logo(ctx, true)}
    <div class="cot">
      ${lines.map((l) => `<p>${l}</p>`).join('')}
      <ul class="muc">${info.map(([id, label]) => `<li><a href="thong-tin.html#${id}">${esc(label)}</a></li>`).join('')}</ul>
    </div>
    ${ctx.lang === 'vi' ? `<ul class="muc phu">${MORE.map((m) => `<li><a href="${m.file}">${esc(m.label)}</a></li>`).join('')}</ul>` : ''}
  </div>
</footer>`;
}

/** What the share image (src/static/og.png, made by scripts/make-og.mjs) shows. */
const OG_IMAGE_ALT = {
  vi: (data) => `Bốn ô logo ${data.site.name}, lời chào “Ai gọi Xô đó? Có Xô đây!” và hình vẽ quán buổi tối`,
  en: (data) => `The four tiles of the ${data.site.name} logo, the greeting “Ai gọi Xô đó? Có Xô đây!” and a drawing of the café in the evening`,
};

const FONTS = ['patrick-hand-400-latin', 'baloo-2-800-latin', 'be-vietnam-pro-400-latin'];

/**
 * Wraps page content in the full document.
 * page: { file, title, description, key (active nav), base (true for 404.html), jsonLd (list of objects), noindex, bodyClass }
 */
export function layout(ctx, page, content) {
  const { data, lang, up } = ctx;
  const baseUrl = data.site.baseUrl.replace(/\/?$/, '/');
  const urlOf = (l, file) => baseUrl + (l === 'en' ? 'en/' : '') + (file === 'index.html' ? '' : file);
  const pageUrl = urlOf(lang, page.file);
  const ogImage = baseUrl + data.site.ogImage;
  const title = page.key === 'home' ? `${data.site.name} · ${page.title}` : `${page.title} · ${data.site.name}`;
  const alternates = BILINGUAL.includes(page.file)
    ? [['vi', urlOf('vi', page.file)], ['en', urlOf('en', page.file)], ['x-default', urlOf('vi', page.file)]].map(([l, u]) => `<link rel="alternate" hreflang="${l}" href="${esc(u)}">`).join('\n') + '\n'
    : '';
  const clientConfig = {
    zaloUrl: data.zalo.chatUrl,
    endpoint: data.forms.endpoint,
    store: data.forms.store ?? null,
    open: data.contact.openFrom,
    close: data.contact.openTo,
    shopName: data.site.name,
  };
  const body = `<a class="skip-link" href="#main">${esc(ctx.W.nav.skip)}</a>
${header(ctx, page)}
<main id="main">
${content}
</main>
${footer(ctx)}`;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(page.description)}">
<meta http-equiv="Content-Security-Policy" content="${esc(csp(data))}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta name="theme-color" content="${esc(data.site.themeColor)}">
${page.base ? `<base href="${esc(data.site.basePath)}">\n` : ''}${page.noindex ? '<meta name="robots" content="noindex">\n' : `<link rel="canonical" href="${esc(pageUrl)}">\n${alternates}`}<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(data.site.name)}">
<meta property="og:locale" content="${lang === 'en' ? 'en_US' : 'vi_VN'}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(page.description)}">
<meta property="og:url" content="${esc(pageUrl)}">
<meta property="og:image" content="${esc(ogImage)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(OG_IMAGE_ALT[lang](data))}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(page.description)}">
<meta name="twitter:image" content="${esc(ogImage)}">
<meta name="twitter:image:alt" content="${esc(OG_IMAGE_ALT[lang](data))}">
<link rel="icon" href="${up}favicon.svg" type="image/svg+xml">
<link rel="icon" href="${up}favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="${up}apple-touch-icon.png">
${FONTS.map((f) => `<link rel="preload" href="${up}assets/fonts/${f}.woff2" as="font" type="font/woff2" crossorigin>`).join('\n')}
<link rel="stylesheet" href="${up}assets/main.css">
<script src="${up}assets/site.js" defer></script>${(page.jsonLd ?? []).map((o) => `\n<script type="application/ld+json">${safeJson(o)}</script>`).join('')}
</head>
<body${page.bodyClass ? ` class="${esc(page.bodyClass)}"` : ''}>
${sprite(body)}
${body}
<script type="application/json" id="xo-config">${safeJson(clientConfig)}</script>
</body>
</html>
`;
}
