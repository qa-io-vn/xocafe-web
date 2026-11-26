# Xô Cafe website

Static marketing website for **Xô Cafe** (quán cà phê pha chậm, 93 Marina, Ecopark), built to match the owner's design pixel for pixel and published on GitHub Pages at `https://qa-io-vn.github.io/xocafe-web/`.

Eight pages: Trang chủ, Thực đơn, Đặt bàn, Quà lưu niệm, Câu chuyện, Sự kiện & workshop, Tuyển dụng, Góc đọc, plus a 404 page where Em Ngơ looks for the missing page.

- Plain static output: HTML + one CSS file + one small vanilla JS file (about 18 kB, unminified). No framework, no tracker, no third-party script.
- Fonts from Google Fonts (Baloo 2, Be Vietnam Pro, Patrick Hand; OFL licence, `display=swap`). Nothing else is loaded from outside.
- Works under a sub-path: every link and asset is relative (the single exception is the `<base>` tag on `404.html`, see below).
- Responsive from 360 px phones to 1440 px desktop, keyboard friendly, WCAG AA colours, respects `prefers-reduced-motion`.

## Where to change content: `data/site.json`

**All content lives in one file, `data/site.json`**: menu, shop items, events, jobs, blog posts, team, contact details, the Zalo link and the form settings. Pages are generated from it at build time, so you never edit HTML.

| What | Where in `data/site.json` |
| --- | --- |
| Address, opening hours, phone, handle, map search text | `contact` |
| Zalo Mini App link, QR image | `zalo` (`miniAppUrl`, `qrImage`) |
| Menu items and prices, the three "houses" | `menu.houses[].items[]` |
| Souvenir items, the leather notebook band, service cards | `shop` |
| Events and workshops | `events.items[]` |
| Open jobs and perks | `careers` |
| Blog posts | `blog.posts[]` |
| Timeline and team | `story` |
| Booking FAQ | `booking.faq[]` |
| Form submit target | `forms.endpoint` |

### Prices

Every price is a number in dong, or `null` for "not set yet". `null` shows the placeholder `[GIÁ]`; `35000` shows `35.000đ`.

```json
{ "name": "Cà phê phin sữa", "desc": "Sữa đặc vừa đủ ngọt", "price": 35000, "color": "terra" }
```

A price can also be text (for example `"Miễn phí"`), which is shown as is.

### Placeholders to fill

Texts in square brackets are placeholders from the design. Search the file for `[` to find them: `[GIÁ]`, `[SỐ ĐIỆN THOẠI]`, `[ẢNH GÓC NGỒI]`, `[NGÀY]`, `[THỨ]`, `[SỐ]`, `[MÃ QR ZALO]`, `[TÊN]`, `[CÂU YÊU THÍCH]`, `[MỨC LƯƠNG]`, `[PHÍ GIAO]`, `[THÁNG]`, `[THÔNG TIN ĐỖ XE]`, `[QUY ĐỊNH THÚ CƯNG]`, `[ƯU ĐÃI]`, `[TÊN CỦA BẠN]`, `[NGÀY X]`. Replace the text; the page keeps its look.

- The phone number becomes a tap-to-call link as soon as it looks like a real number (for example `0912 345 678`).
- Put the Zalo QR image in `src/art/` and set `zalo.qrImage` to `assets/art/<file>` to replace the dashed `[MÃ QR ZALO]` box.
- Photos: set `seats[].photo` (the four seating corners on the home page) and `story.team[].photo` to a file in `src/art/` (`assets/art/<file>`); until then the tinted tile with `[ẢNH GÓC NGỒI]` / `[ẢNH NHÂN VIÊN]` is shown.
- Blog posts: set `url` to a post address when the post exists; until then the title is plain text.

### Colours of the Boss mark on cards

`color` on a menu item, product or post recolours only the body of the Boss mark (outlines and eyes never change): `terra`, `butter`, `moss`, `kraft` (sand/brown) or `coffee`.

## The forms (Đặt bàn, đăng ký workshop, ứng tuyển)

There is no back end yet, so no data is sent anywhere. A valid form shows a confirmation panel with a neat text summary, a **Sao chép nội dung** button (copies the summary) and a button that opens the Zalo Mini App, so the visitor can paste it to the shop.

When a back end exists, set `forms.endpoint` in `data/site.json` to its **https** address. The forms then also `POST` this JSON to it (and the Content-Security-Policy `connect-src` is widened to that one origin automatically):

```json
{ "form": "booking", "submittedAt": "2026-12-01T03:00:00.000Z", "fields": { "name": "Lan", "phone": "0912 345 678", "date": "05/12/2026", "time": "19:30", "guests": "4", "area": "Góc sofa", "note": "" } }
```

`form` is `booking`, `workshop` or `job`. While `endpoint` is `null` the page never makes a network request on submit. A hidden honeypot field makes bots look successful without being processed. Validation is in `src/js/site.js` (Vietnamese messages: the shop says "em", the visitor is "bạn").

## Develop and preview locally

Needs Node 20+ and pnpm 9.

```sh
pnpm install
pnpm build      # writes the site to dist/
pnpm preview    # builds, then serves dist/ at http://localhost:4173/xocafe-web/
```

The preview serves under `/xocafe-web/`, exactly like GitHub Pages, so broken relative links show up straight away.

Project layout:

```
data/site.json          all content (edit this)
src/templates/          page templates (layout.mjs, pages.mjs, lib.mjs)
src/css/main.css        the one stylesheet
src/js/site.js          nav, filters + search, forms
src/art/                optimised brand SVGs (Boss, Em Ngả, Em Ngơ, logo marks)
src/static/             favicon, apple-touch-icon, og.png
scripts/build.mjs       build: data + templates -> dist/
scripts/check-links.mjs link and asset checker for dist/
tests/e2e/              Playwright tests
```

`404.html` has `<base href="/xocafe-web/">` so its styles and links work from any depth (GitHub Pages serves it for every unknown URL). If the site ever moves to a domain root, change `site.basePath` and `site.baseUrl` in `data/site.json`.

Brand art comes from the brand file set; `scripts/optimise-art.mjs` re-creates `src/art/` from it (it only reads the brand folder).

## Tests

```sh
pnpm exec playwright install chromium   # once
pnpm test                               # build + link check + all Playwright tests
```

What is covered (designed with ISTQB techniques):

- **Smoke and structure**: every page loads with no console errors and no failed requests; landmarks, one `h1`, titles, descriptions, Open Graph tags, 404 behaviour from any depth, sitemap and robots.
- **Navigation**: all internal links and `#anchors` resolve under `/xocafe-web/`; relative URLs only; Zalo and Google Maps links.
- **Chips and search**: equivalence partitions (match, no match, Vietnamese with and without diacritics such as "ca phe" finds "Cà phê", markup in the search box), chip plus search, keyboard use.
- **Forms**: valid submit sends nothing while the endpoint is null; every required field empty; boundary values (phone 9/10/11 digits, guests 0/1/20/21, date yesterday/today/+90/+91, opening hours 06:59/07:00/23:00/23:01); hostile input shown as text and never run; the endpoint, error and honeypot paths.
- **Layout**: no horizontal scroll at 360/414/768/1440; mobile menu at 360 px; 44 px touch targets.
- **Accessibility**: axe-core on every page at 1440 and 360 px and in the open states (menu, FAQ, errors, confirmation, empty results): zero violations; contrast pairs from the brand handbook.
- **Security**: strict Content-Security-Policy on every page (and proven to block an injected inline script), no inline handlers, no third-party scripts, safe external links, secret scan, no cookies or storage.
- **Performance**: under 300 kB per page without fonts, JavaScript under 30 kB, lazy images.
- **Screenshots**: full pages at 1440 and 390 px are written to `test-results/screens/` (git-ignored) to compare with the design.

The tests serve Google Fonts from `tests/fixtures/fonts/` (downloaded once with `pnpm fonts:fixtures`), so they run offline and always use the real brand fonts.

## How it is published

`.github/workflows/pages.yml` runs on every push to `main`: it installs, runs `pnpm build` and `pnpm check:links`, then publishes the `dist/` folder with the official actions (`actions/configure-pages`, `actions/upload-pages-artifact`, `actions/deploy-pages`). One-time setting in the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

`.github/workflows/test.yml` runs the full Playwright suite on pull requests.
