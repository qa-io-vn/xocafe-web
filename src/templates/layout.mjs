import { esc, safeJson, sprite, icon, phoneHtml, phoneDigits, zaloChat, zaloWords, webOrder, ordersOnWeb, mapsUrl } from './lib.mjs';
import { FONTS_URL } from '../../scripts/fonts-url.mjs';

export const NAV = [
  { key: 'menu', file: 'thuc-don.html', label: 'Thực đơn' },
  { key: 'shop', file: 'qua-luu-niem.html', label: 'Quà lưu niệm' },
  { key: 'events', file: 'su-kien.html', label: 'Sự kiện' },
  { key: 'story', file: 'cau-chuyen.html', label: 'Câu chuyện' },
  { key: 'blog', file: 'goc-doc.html', label: 'Góc đọc' },
  { key: 'booking', file: 'dat-ban.html', label: 'Đặt bàn' },
];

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
  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' https://fonts.googleapis.com",
    'font-src https://fonts.gstatic.com',
    "img-src 'self'",
    `connect-src ${connect}`,
    "form-action 'self'",
    "base-uri 'self'",
    "object-src 'none'",
  ].join('; ');
}

/**
 * The logo (A2 "Ô đây") as a link home. The lockup is the brand's SVG; the link carries the name for assistive
 * technology. The standard master is for tiles 40 px tall and up, so the logo is never set smaller than that here.
 */
const LOGO_RATIO = 681 / 212;
function logo(data, file, height, lazy = false) {
  return `<a class="logo" href="index.html" aria-label="${esc(data.site.name)}, về trang chủ"><img src="assets/art/${file}" width="${Math.round(height * LOGO_RATIO)}" height="${height}" alt=""${lazy ? ' loading="lazy"' : ''}></a>`;
}

/** schema.org description of the café for crawlers: only what data/site.json already says. */
export function businessJsonLd(data) {
  const c = data.contact;
  const baseUrl = data.site.baseUrl.replace(/\/?$/, '/');
  const phone = phoneDigits(c);
  return {
    '@context': 'https://schema.org',
    '@type': 'CafeOrCoffeeShop',
    name: data.site.name,
    slogan: data.site.tagline,
    url: baseUrl,
    image: baseUrl + data.site.ogImage,
    address: { '@type': 'PostalAddress', streetAddress: c.address, addressLocality: c.addressLine2, addressCountry: 'VN' },
    // the same hours every day, as the booking form already takes them
    openingHours: `Mo-Su ${c.openFrom}-${c.openTo}`,
    hasMap: mapsUrl(c),
    ...(phone ? { telephone: phone } : {}),
  };
}

function header(data, activeKey) {
  const links = NAV.map(
    (n) =>
      `<li><a class="nav__link" href="${n.file}"${n.key === activeKey ? ' aria-current="page"' : ''}>${esc(n.label)}</a></li>`,
  ).join('');
  return `<header class="site-header">
  <div class="container site-header__bar">
    ${logo(data, 'xo-day-logo-ngang-mau.svg', 42)}
    <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="site-nav" aria-label="Mở menu">${icon('menu', 'icon-open')}${icon('close', 'icon-close')}</button>
    <nav class="nav" id="site-nav" aria-label="Chính">
      <ul class="nav__list">${links}</ul>
      ${ordersOnWeb(data) ? webOrder(data, 'Đặt giao') : zaloChat(data, 'Đặt giao qua Zalo')}${
        // In the phone menu the web order button has the Zalo chat under it (the line is hidden in the desktop bar,
        // which has no room for it). The ordering page takes orders only while the counter is open, and its closed
        // screen has no link out: a customer who comes Back from it finds the chat one menu tap away, on every page.
        // Without the ordering page the button above is the chat itself; without zalo.chatUrl there is no chat to link.
        ordersOnWeb(data) && data.zalo.chatUrl ? `\n      <p class="nav__zalo">Hoặc ${zaloWords(data, 'nhắn Zalo cho Xô')}</p>` : ''
      }
    </nav>
  </div>
</header>`;
}

function footer(data) {
  const c = data.contact;
  return `<footer class="site-footer">
  <div class="container">
    <div class="footer__grid">
      <div class="footer__brand">
        ${logo(data, 'xo-day-logo-ngang-nen-toi.svg', 46, true)}
        <p class="footer__tag">${esc(data.site.tagline)}</p>
      </div>
      <div class="footer__col">
        <h2>Ghé quán</h2>
        <p>${esc(c.address)}<br>${esc(c.addressLine2)}<br>${esc(c.hours)}</p>
      </div>
      <div class="footer__col">
        <h2>Gọi Xô</h2>
        <p>${phoneHtml(c) ? `${phoneHtml(c)}<br>` : ''}${
          // the Zalo line opens the shop's chat once zalo.chatUrl is set: every page, 404.html included, keeps a
          // one-tap way to Zalo even where the order button leads to the web ordering page
          zaloWords(data, `Zalo: ${data.zalo.accountName}`)
        }<br>${esc(c.handle)}</p>
      </div>
      <div class="footer__col">
        <h2>Khám phá</h2>
        <ul>
          <li><a href="qua-luu-niem.html">Quà lưu niệm</a></li>
          <li><a href="su-kien.html">Sự kiện &amp; workshop</a></li>
          <li><a href="cau-chuyen.html">Câu chuyện</a></li>
          <li><a href="tuyen-dung.html">Tuyển dụng</a></li>
        </ul>
      </div>
    </div>
    <p class="footer__copy">© ${esc(data.site.name)} · Ecopark</p>
  </div>
</footer>`;
}

/** What the share image (src/static/og.png, made by scripts/make-og.mjs) shows. */
const OG_IMAGE_ALT = (data) => `Logo ${data.site.name}, lời chào “Bạn gọi, Xô đây.” và mặt tiền quán vẽ tay ở ${data.contact.address}`;

/**
 * Wraps page content in the full document.
 * page: { file, title, description (a string, or a function of data for text that follows what the build ships), key
 *   (active nav), base (true for 404.html), clientConfig }
 */
export function layout(data, page, content) {
  const baseUrl = data.site.baseUrl.replace(/\/?$/, '/');
  const pageUrl = baseUrl + (page.file === 'index.html' ? '' : page.file);
  const ogImage = baseUrl + data.site.ogImage;
  const description = typeof page.description === 'function' ? page.description(data) : page.description;
  const title = page.key === 'home' ? `${data.site.name} · ${data.site.tagline}` : `${page.title} · ${data.site.name}`;
  const clientConfig = {
    zaloUrl: data.zalo.chatUrl,
    endpoint: data.forms.endpoint,
    store: data.forms.store ?? null,
    open: data.contact.openFrom,
    close: data.contact.openTo,
    shopName: data.site.name,
    ...(page.clientConfig || {}),
  };
  // structured data sits on the home page only: one description of the café is enough for crawlers
  const jsonLd = page.key === 'home' ? `
<script type="application/ld+json">${safeJson(businessJsonLd(data))}</script>` : '';
  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta http-equiv="Content-Security-Policy" content="${esc(csp(data))}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta name="theme-color" content="${esc(data.site.themeColor)}">
${page.base ? `<base href="${esc(data.site.basePath)}">\n` : ''}${page.noindex ? '<meta name="robots" content="noindex">\n' : ''}<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(data.site.name)}">
<meta property="og:locale" content="vi_VN">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(pageUrl)}">
<meta property="og:image" content="${esc(ogImage)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(OG_IMAGE_ALT(data))}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(ogImage)}">
<meta name="twitter:image:alt" content="${esc(OG_IMAGE_ALT(data))}">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="icon" href="favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS_URL}">
<link rel="stylesheet" href="assets/main.css">
<script src="assets/site.js" defer></script>${jsonLd}
</head>
<body${page.bodyClass ? ` class="${esc(page.bodyClass)}"` : ''}>
${sprite()}
<a class="skip-link" href="#main">Bỏ qua, tới nội dung chính</a>
${header(data, page.key)}
<main id="main">
${content}
</main>
${footer(data)}
<script type="application/json" id="xo-config">${safeJson(clientConfig)}</script>
</body>
</html>
`;
}
