import { esc, safeJson, sprite, icon, phoneHtml, zaloLink } from './lib.mjs';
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

function header(data, activeKey) {
  const links = NAV.map(
    (n) =>
      `<li><a class="nav__link" href="${n.file}"${n.key === activeKey ? ' aria-current="page"' : ''}>${esc(n.label)}</a></li>`,
  ).join('');
  return `<header class="site-header">
  <div class="container site-header__bar">
    <a class="logo" href="index.html" aria-label="Xô Cafe, về trang chủ"><img src="assets/art/boss-mark.svg" width="40" height="40" alt=""><span class="logo__text">xô cafe</span></a>
    <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="site-nav" aria-label="Mở menu">${icon('menu', 'icon-open')}${icon('close', 'icon-close')}</button>
    <nav class="nav" id="site-nav" aria-label="Chính">
      <ul class="nav__list">${links}</ul>
      ${zaloLink(data, 'Gọi món qua Zalo')}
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
        <a class="logo" href="index.html" aria-label="Xô Cafe, về trang chủ"><img src="assets/art/boss-mark-nen-toi.svg" width="44" height="44" alt="" loading="lazy"><span class="logo__text">xô cafe</span></a>
        <p class="footer__tag">${esc(data.site.tagline)}</p>
      </div>
      <div class="footer__col">
        <h2>Ghé quán</h2>
        <p>${esc(c.address)}<br>${esc(c.addressLine2)}<br>${esc(c.hours)}</p>
      </div>
      <div class="footer__col">
        <h2>Liên hệ</h2>
        <p>${phoneHtml(c)}<br>Zalo: ${esc(data.zalo.accountName)}<br>${esc(c.handle)}</p>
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

/**
 * Wraps page content in the full document.
 * page: { file, title, description, key (active nav), base (true for 404.html), clientConfig }
 */
export function layout(data, page, content) {
  const baseUrl = data.site.baseUrl.replace(/\/?$/, '/');
  const pageUrl = baseUrl + (page.file === 'index.html' ? '' : page.file);
  const ogImage = baseUrl + data.site.ogImage;
  const title = page.key === 'home' ? `${data.site.name} · ${data.site.tagline}` : `${page.title} · ${data.site.name}`;
  const clientConfig = {
    zaloUrl: data.zalo.miniAppUrl,
    endpoint: data.forms.endpoint,
    store: data.forms.store ?? null,
    open: data.contact.openFrom,
    close: data.contact.openTo,
    shopName: data.site.name,
    ...(page.clientConfig || {}),
  };
  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(page.description)}">
<meta http-equiv="Content-Security-Policy" content="${esc(csp(data))}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta name="theme-color" content="${esc(data.site.themeColor)}">
${page.base ? `<base href="${esc(data.site.basePath)}">\n` : ''}${page.noindex ? '<meta name="robots" content="noindex">\n' : ''}<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(data.site.name)}">
<meta property="og:locale" content="vi_VN">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(page.description)}">
<meta property="og:url" content="${esc(pageUrl)}">
<meta property="og:image" content="${esc(ogImage)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Boss, Em Ngả và Em Ngơ, ba em nhà Xô Cafe">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(page.description)}">
<meta name="twitter:image" content="${esc(ogImage)}">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="icon" href="favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS_URL}">
<link rel="stylesheet" href="assets/main.css">
<script src="assets/site.js" defer></script>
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
