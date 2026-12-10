# Xô Đây website

Static marketing website for **Xô Đây** (quán cà phê pha chậm, 93 Marina, Ecopark), built to match the owner's design and published on GitHub Pages at `https://xoday.vn/` (the custom domain of this repository's Pages site; `www.xoday.vn` and the old `https://qa-io-vn.github.io/xocafe-web/` redirect there). The café was called Xô Cafe before; the repository and the package keep the name `xocafe-web`.

Eight pages: Trang chủ, Thực đơn, Đặt bàn, Quà lưu niệm, Câu chuyện, Sự kiện & workshop, Tuyển dụng, Góc đọc, plus a 404 page where Em Ngơ looks for the missing page.

- Plain static output: HTML + one CSS file + one small vanilla JS file (about 28 kB, unminified). No framework, no tracker, no third-party script.
- The home page opens with the brand's call and answer, "Bạn gọi, Xô đây.", the hand-drawn shopfront, the best sellers with their drawings and a hand-drawn map.
- Fonts from Google Fonts (Baloo 2, Be Vietnam Pro, Patrick Hand; OFL licence, `display=swap`). Nothing else is loaded from outside.
- Works under a sub-path: every link and asset is relative (the single exception is the `<base>` tag on `404.html`, see below).
- Responsive from 360 px phones to 1440 px desktop, keyboard friendly, WCAG AA colours, respects `prefers-reduced-motion`.

## The name and the logo

- The name is **Xô Đây**, both words with a capital: page titles, descriptions, Open Graph and Twitter tags, the structured data, the footer line. It comes from `site.name` in `data/site.json`.
- **"Xô đây!"** (small đ) is the café answering a call. It is written only as that spoken line, ending with "!" or ".", never as the name.
- Always "đây": đ with its bar, â with its hat, no tone mark. Never "đẩy" or "dây". Only file names and addresses go without diacritics (`xo-day-…`).
- "đây" is not used in error messages, form validation or the legal line; there the café speaks plainly.
- The logo is the brand's SVG lockup (logo A2), never typed text: `src/art/xo-day-logo-ngang-mau.svg` on light grounds (header) and `…-nen-toi.svg` on dark (footer). This is the standard master, for tiles 40 px tall and up; below that the brand has a small master. The favicon and the touch icon are the four tiles alone, from the small master.
- The home page carries a schema.org description of the café (`CafeOrCoffeeShop`: name, address, opening hours, map link, and the phone once `contact.phone` is a real number). It is built from `data/site.json`.

## Where to change content: `data/site.json`

**All content lives in one file, `data/site.json`**: menu, shop items, events, jobs, blog posts, team, contact details, the Zalo link and the form settings. Pages are generated from it at build time, so you never edit HTML.

| What | Where in `data/site.json` |
| --- | --- |
| Address, opening hours, phone, handle, map search text | `contact` |
| Zalo Mini App link, QR image | `zalo` (`miniAppUrl`, `qrImage`) |
| Menu items and prices, the three "houses" | `menu.houses[].items[]` |
| The best sellers on the home page ("Món của bạn đây") | `bestSellers[]` (`name`, `art`, optional `desc` and `price`) |
| The three characters and the house each one runs | `characters[]` (`house` is a `menu.houses[].id`) |
| Parking line in "Tìm là thấy em" (left out while it is removed or a place-holder) | `contact.parking` |
| Souvenir items, the leather notebook band, service cards | `shop` |
| Events and workshops (and the date and start time a workshop sign-up is sent with) | `events.items[]` (`date`, `time`) |
| Open jobs and perks | `careers` |
| Blog posts | `blog.posts[]` |
| Timeline and team | `story` |
| Booking page opening line (`[SỐ]` is replaced by `forms.bookingConfirmMinutes`), the line beside the pin | `booking.lead`, `booking.pinLine` |
| Booking FAQ | `booking.faq[]` |
| The note under the menu heading (empty it once the full menu is in) | `menu.intro` |
| Where the forms send to, and for which store | `forms.endpoint`, `forms.store` |

### Prices

Every price is a number in dong, or `null` for "not set yet". `null` shows no price at all; `35000` shows `35.000đ`.

The prices filled in on 2026-12-03 come from the shop's own POS catalogue (iPOS, synced into the manager's database), size M unless the text names the sizes: the best sellers (Nhài Ngọc Lan and Trà vải M 50.000đ · L 60.000đ, Phin nâu đá 35.000đ, Trà bưởi hồng L 65.000đ) and the two menu dishes whose POS name matches (Cà phê phin đen = "Phin đen đá" 30.000đ, Bạc xỉu = "Phin bạc xỉu" 40.000đ). The other seven dishes of the menu page have no POS dish of that name. On 2026-12-04 the owner let us choose a sample price for them, equal to the closest comparable POS dish (size M): Cà phê phin sữa 35.000đ (= Phin nâu đá), Cà phê muối 45.000đ (= Phin kem chanh, a phin coffee under a cream top), Trà đào cam sả 45.000đ (= Mọng đào, the peach fruit tea), Trà sen vàng 50.000đ (= Trà sen kem chanh, the lotus tea), Matcha sữa 50.000đ (= Matcha latte), Bánh chuối nướng 40.000đ (= Bánh sừng bò, the one pastry on the POS), Croissant bơ 40.000đ (= Bánh sừng bò).

Every menu price says where it comes from in `priceSource`: `"pos"` (the POS catalogue) or `"owner-sample"` (chosen as above until the POS sells the dish). A POS price always wins: when the POS gains one of these dishes, put its price in and set `"priceSource": "pos"`. The build refuses any other value. The menu note (`menu.intro`) tells guests the prices are indicative ("Giá tham khảo, có thể thay đổi.").

```json
{ "name": "Cà phê phin sữa", "desc": "Sữa đặc vừa đủ ngọt", "price": 35000, "priceSource": "owner-sample", "color": "terra" }
```

A price can also be text (for example `"Miễn phí"` or `"M 50.000đ · L 60.000đ"`), which is shown as is.

### Best sellers on the home page

```json
{ "name": "Trà vải", "art": "tra-vai" }
```

`art` is the brand's name for the dish drawing; `src/art/mon-<art>.webp` and `mon-<art>-2x.webp` must exist (the build says so if they do not, and `scripts/make-brand-art.mjs` makes them for every dish in the list). Add `"desc"` and `"price"` once the owner has confirmed them: until then the card shows the drawing and the name only, with no place-holder. An empty list removes the section. These dishes are the shop's real best sellers; the menu page still lists the design's nine dishes until the full menu is entered.

### Placeholders to fill (hidden until the owner gives the fact)

Texts in square brackets are placeholders from the design: `[GIÁ]`, `[SỐ ĐIỆN THOẠI]`, `[NGÀY]`, `[THỨ]`, `[SỐ]`, `[MÃ QR ZALO]`, `[TÊN]`, `[CÂU YÊU THÍCH]`, `[MỨC LƯƠNG]`, `[PHÍ GIAO]`, `[THÁNG]`, `[THÔNG TIN ĐỖ XE]`, `[THÔNG TIN CHỖ ĐỖ XE]`, `[QUY ĐỊNH THÚ CƯNG]`, `[ƯU ĐÃI]`, `[TÊN CỦA BẠN]`, `[NGÀY X]`. **They are never published.** A value that is `null`, empty or holds such a token counts as "not given yet" (`filled()` in `src/templates/lib.mjs`), and the templates leave out the field, the line or the card. Search `data/site.json` for `[` to find them; replace the token with the real fact and the line comes back with its design look.

What is hidden today, until the owner gives it:

| Fact | Where in `data/site.json` | Hidden today |
| --- | --- | --- |
| The shop's phone | `contact.phone` | the phone line in the footer and on the booking page, and `telephone` in the structured data; it becomes a tap-to-call link once it looks like a real number (for example `0912 345 678`) |
| The shop's Zalo chat link | `zalo.chatUrl` (`https://zalo.me/<OA id>`) | the Zalo chat buttons and links ("Nhắn Zalo cho Xô", "Gửi qua Zalo", the hero's "Hoặc nhắn Zalo cho Xô để đặt giao", the menu callout's "Hoặc nhắn Zalo cho Xô", "nhắn Zalo" in the menu's empty-search text; "Nhắn Xô đặt giao" in a build without the ordering page) and the link on the footer's "Zalo: …" line, which keeps the chat one tap away on every page, `404.html` included (the hero's and the callout's lines are left out until then, the footer's line and the empty-search text stay plain text); Zalo order buttons lead to the home page's delivery band, which names the Zalo account |
| The Zalo QR image | `zalo.qrImage` (`assets/art/<file>`, the image in `src/art/`) | the QR box in the delivery band (Em Ngơ stands there) |
| Parking | `contact.parking`, `booking.faq[0].a` | the parking line in "Tìm là thấy em" and the parking question of the booking FAQ |
| Pets | `booking.faq[1].a` | the pet question of the booking FAQ |
| Minutes to confirm a booking | `forms.bookingConfirmMinutes` | "trong [SỐ] phút" in the booking page's opening line |
| The afternoon offer | `menu.houses[2].note` | the "Giờ ngả lưng 14:00–17:00 · ly thứ hai [ƯU ĐÃI]" pill |
| Souvenir prices, delivery fee, notebook days and letters | `shop.items[].price`, `shop.services[1].text`, `shop.feature` | the prices, the fee (the card keeps "Nhận trong ngày."), ", nhận trong [SỐ] ngày" and the "In tối đa [SỐ] ký tự" bullet |
| Team names, quotes, photos | `story.team[]` (`name`, `quote`, `photo`) | the team cards (a member shows once the name is given; until a photo is set the tile shows the Boss mark); the link to the jobs stays |
| Event dates, prices, seats, the month | `events.items[]` (`when`, `dateLabel`, `price`, `seats`), `events.filters[0].label` | the date on the tile, the "[THỨ], [NGÀY]" line, the price and seats line; the first chip says "Tất cả" |
| Pay, free drinks, call-back days | `careers.jobs[].pay`, `careers.perks[0].text`, `careers.callbackDays` | the "Thu nhập" lines, the drinks perk's line, and the days in "Quản lý gọi lại…" (it says "Quản lý sẽ gọi lại cho bạn.") |
| Blog dates and reading times | `blog.posts[]` (`date`, `minutes`) | the date and "phút đọc" line (a post whose title holds a token is left out) |

- `tests/e2e/placeholders.spec.js` fails if any built page, the sitemap or robots.txt, the rendered text of a page or a form summary contains a square-bracket token; it also checks, with a build where the owner has filled the facts, that each one shows up.
- Photos: set `story.team[].photo` to a file in `src/art/` (`assets/art/<file>`). (`seats[]` now only names the areas a booking can ask for; the home page no longer shows the seating corners.)
- Blog posts: set `url` to a post address when the post exists; until then the title is plain text.

### Colours of the Boss mark on cards

`color` on a menu item, product or post recolours only the body of the Boss mark (outlines and eyes never change): `terra`, `butter`, `moss`, `kraft` (sand/brown) or `coffee`.

## The forms (Đặt bàn, đăng ký workshop, ứng tuyển)

A valid form always shows a confirmation panel with a neat text summary, a **Sao chép nội dung** button (copies the summary) and a button that opens the Zalo Mini App, so the visitor can paste it to the shop. Validation is in `src/js/site.js` (Vietnamese messages: the shop says "em", the visitor is "bạn").

### Off (today): nothing leaves the browser

While `forms.endpoint` or `forms.store` is `null` (the committed state), the page never makes a network request on submit and the panel says "Em chưa gửi gì đi đâu cả…". The Content-Security-Policy keeps `connect-src 'self'`.

### On: the forms post to the shop's `web-requests` endpoint

Set **both** in `data/site.json`, then build and deploy:

```json
"forms": {
  "endpoint": "https://<project>.supabase.co/functions/v1/web-requests",
  "store": "<the store's customer code>",
  "bookingConfirmMinutes": "[SỐ]"
}
```

- `store` is the store's customer code (the one in the customer app's links): 1–40 of `A-Z a-z 0-9 _ -`.
- On the back end, `WEB_REQUEST_ORIGINS` must list the site's origin with its brand: `https://xoday.vn=<brand uuid>` (the origin only, no path). The endpoint answers any other origin with 403, and the browser then shows the copy-to-Zalo fallback.
- The store must have the request kinds switched on (`booking`, `workshop`, `application`), or the endpoint refuses them (`kind_not_offered`) and the visitor gets the fallback.
- The build widens the CSP to `connect-src 'self' <endpoint origin>` (the origin only, never the path) on every page. Nothing else changes; no key or token is needed or allowed (the endpoint takes no `apikey` or `Authorization` header, and the build refuses an endpoint URL with a query, a user or a `#`).
- A workshop is sent only once its event has `date` (`YYYY-MM-DD`) and `time` (`HH:MM`, the start) set in `events.items[]`; until then a sign-up for it shows the copy-to-Zalo panel and sends nothing.
- If only one of the two settings is set, the build prints a note and the forms stay off.

What is sent (`POST`, `Content-Type: application/json`, `credentials: 'omit'`, no referrer; at most 4 KiB, exactly these fields):

| Form | Body |
| --- | --- |
| Đặt bàn | `kind: "booking"`, `store`, `request_id`, `name`, `phone`, `date`, `time`, `guests` (number 1–20), `note` = `"Khu vực: <area> · <the visitor's note>"`, `website`, `elapsed_ms` |
| Đăng ký workshop | `kind: "workshop"`, `store`, `request_id`, `name`, `phone`, `date`, `time` (from the event), `subject` = the event title, `note` = `"Số người: N"`, `website`, `elapsed_ms` |
| Ứng tuyển | `kind: "application"`, `store`, `request_id`, `name`, `phone`, `subject` = the position, `note` = `"Ca: <shifts> · <the introduction>"`, `website`, `elapsed_ms` |

```json
{ "kind": "booking", "store": "<code>", "request_id": "6f1c…", "name": "Lan", "phone": "0912345678", "date": "2026-12-05", "time": "19:30", "guests": 4, "note": "Khu vực: Góc sofa · Sinh nhật", "website": "", "elapsed_ms": 48210 }
```

- The endpoint takes the note on **one line**, so its parts are joined with ` · ` and the visitor's line breaks become spaces. Names are at most 60 characters; the introduction is limited so that the whole application note fits 500 characters with every shift ticked.
- `phone` is sent as digits (`0912345678`); the page accepts only numbers the endpoint accepts (`0` then 2, 3, 5, 7, 8 or 9).
- `request_id` is a UUID made when the form is shown. Sending the same content again (after "Sửa lại", or after an error) reuses it, which the endpoint treats as a harmless replay; changed content gets a new one.
- `elapsed_ms` counts from when the form was shown. The endpoint quietly drops forms sent in under 3 seconds, so the page waits until 3 seconds have passed before sending ("Em đang gửi yêu cầu của bạn…"). It is capped at 24 hours, the endpoint's maximum.
- The hidden honeypot field (`website`): if it is filled, the panel looks the same as an unsent form and nothing is sent.
- The booking window matches the shop's database: from 30 minutes to 60 days ahead. The page checks it with the visitor's clock; the database checks it again in Vietnam time and answers `time_invalid` (copy-to-Zalo fallback) if they disagree.

What the visitor sees (never a raw code; the summary and the Zalo buttons stay in every case):

| Answer | Panel |
| --- | --- |
| 200 `submitted` (also a replay) | "Em nhận được rồi!" |
| 422 `time_outside_hours` | outside opening hours: choose another time or send it on Zalo |
| 422 `too_many_open_requests` | already a few requests waiting; the shop will reply on Zalo |
| 429 `rate_limited` | too many requests right now; try again a little later or send it on Zalo |
| any other 4xx/5xx, or an unexpected answer | "Em chưa nhận được yêu cầu này qua web…" + copy to Zalo |
| network error, a blocked request, or no answer within 15 s | "Em chưa gửi được yêu cầu này…" + copy to Zalo |

## The ordering page (`dat-mon/`)

`https://xoday.vn/dat-mon/` is the shop's web delivery ordering page: a single-page app built elsewhere (the shared ordering code with the brand's private settings, by `system/build.mjs` in the brand repository) and committed here **prebuilt** in `prebuilt/dat-mon/`. This repository never builds it and never edits it.

- `pnpm build` checks the folder and copies it into `dist/dat-mon/` byte for byte, file by file from the list it checked (`scripts/dat-mon.mjs`). No folder (or an empty one), no page: the site builds alone with its Zalo buttons, which is how the page is taken down.
- The site's order buttons lead to it, in the same tab: "Đặt giao" in the header of every page, in the home hero and in the delivery band (`#dat-giao`, beside "Nhắn Zalo cho Xô" for regulars), and in the menu page's callout; under the hero's buttons a small line keeps "Hoặc nhắn Zalo cho Xô để đặt giao" (the link is on "nhắn Zalo cho Xô"; the line says what the chat is for, because on a narrow phone it sits under "Chỉ đường tới Xô"), and under the menu callout's button the same line, "Hoặc nhắn Zalo cho Xô", because the callout's text offers "đặt trên web hoặc nhắn Zalo". The build ships the page first and only then sets `orderingPage` on the data the templates get (`ordersOnWeb()`, `webOrder()` in `src/templates/lib.mjs`); a build without the page keeps the Zalo chat buttons exactly as before ("Đặt giao qua Zalo", "Nhắn Xô đặt giao"), so it never links to a missing folder, and `data/site.json` cannot switch the web buttons on. The page itself takes orders only while the counter is open, so the site never promises ordering at any hour.
- The Zalo chat stays close at hand on every page of that build. The ordering page's closed-counter screen has no link out (that screen is the ordering page's own, to be changed in its repository, not here), so a customer who comes Back from it must not have to scroll for the chat: the phone menu (up to 960 px wide) has "Hoặc nhắn Zalo cho Xô" under its order button, on all nine pages. The desktop bar has no room for the line and hides it; there, as everywhere, the footer's "Zalo: …" line is the chat link. The quiet Zalo lines (hero, callout, phone menu) are 44 px tap targets, and so are the footer's phone, Zalo and "Khám phá" links wherever the phone menu shows, a phone held sideways included; the target of a line is a pseudo-element around its link, so the link's box and its focus ring stay around the words and clear of the buttons and lines beside them. The footer's phone and Zalo links are underlined at rest (they stand among plain lines of the same colour) and never break inside the number. Without `zalo.chatUrl` the quiet lines are not printed and the footer's Zalo line is plain text.
- On a screen 509 px tall or shorter (a phone held sideways) the phone menu shows its six links two by two and the order button beside its Zalo line, so the whole menu is in view at once; as one column it ended exactly at the screen's edge, with the order button out of sight. On a screen shorter still the menu scrolls inside itself (`max-height` in `vh`, and in `dvh` inside `@supports`: as a second line in the same rule the `dvh` value would not fall back in a browser without `dvh`, because a declaration with `var()` in it is found invalid only once computed) and the page behind stays where it is (`overscroll-behavior: contain`).
- The delivery band's heading keeps "em mang tới." together in both builds (`.qr-band__keep`), so a phone breaks the line after the comma and never leaves "tới." alone. The line is wrapped plainly, without `text-wrap: balance`: with it, a machine that sets the text a third of a pixel a letter narrower broke the line after "trên".
- The checks stop the build (so the Pages workflow publishes nothing) when `prebuilt/dat-mon/` holds files but no `index.html` (a damaged page is not a take-down: restore the whole folder, or delete it), or when the page has no strict Content-Security-Policy of its own (`default-src 'none'`, `script-src 'self'`, `connect-src` naming https origins only), no `robots noindex`, anything that looks secret, the earlier name, a file type a built page does not hold, a link (the checks read regular files only, and the Pages upload would publish what a link points to), or a script or style sheet that one of its own files names but the folder lacks: the page loads a screen's script only when that screen is opened, so no page load and no link check would show the gap. A name is read in each way a build writes one: `"./cart-screen-….js"`, a preload list's `"assets/cart-screen-….js"`, with a `?query` or `#part` behind it, by `new URL("…", import.meta.url)`, and never from the site's root (`"/assets/…"`). The build also stops for an empty script or style sheet, and for one that no other file of the page names: either a stray file, or a build that names its files in a way the check cannot read, where a missing one would pass unseen. The page's publishable key is public by design.
- What looks secret is one list, `SECRET_PATTERNS` in `scripts/dat-mon.mjs`: private keys, JWTs, AWS, Google, Stripe, GitHub and Slack keys, a database address with its password, and a key, secret, password or token written out as a value. The build checks the ordering page against it (and against the names of the ordering system's secret keys), and the tests' secret scan of the site's own files reads the same list, so the build, which is all the Pages workflow runs, is never the shorter of the two.
- The page keeps its own CSP, so the site's CSP rules (`security.spec.js`) apply to the site's pages only; the link check (`check-links.mjs`) leaves `dat-mon/` out of the page count, the sitemap comparison and the orphan check. The page is not in the sitemap.
- To replace it: build in the brand repository with `node system/build.mjs dat-mon --to-website` (it writes `prebuilt/dat-mon/` here), then `pnpm test` and commit. A push to `main` publishes it.
- Local test builds talk to a local stack over http and are refused here unless `DAT_MON_ALLOW_LOOPBACK=1`; `DAT_MON_DIR` points the build at another folder. Both are for tests only.
- `.gitattributes` keeps `prebuilt/**` byte for byte (no line-ending changes).

## Develop and preview locally

Needs Node 20+ and pnpm 9.

```sh
pnpm install
pnpm build      # writes the site to dist/
pnpm preview    # builds, then serves dist/ at http://localhost:4173/ (site.basePath)
```

The preview serves under `site.basePath` (`/` since the move to xoday.vn), exactly like GitHub Pages; the tests read the same value from `data/site.json`.

Project layout:

```
data/site.json          all content (edit this)
src/templates/          page templates (layout.mjs, pages.mjs, lib.mjs)
src/css/main.css        the one stylesheet
src/js/site.js          nav, filters + search, forms
src/art/                brand art: SVGs (Boss, Em Ngả, Em Ngơ, the Xô Đây logo) and WebP drawings (shopfront, map, dishes)
src/static/             favicon, apple-touch-icon, og.png (the share image)
scripts/build.mjs       build: data + templates -> dist/
scripts/check-links.mjs link and asset checker for dist/
tests/e2e/              Playwright tests
```

`404.html` has `<base href="/">` (`site.basePath`) so its styles and links work from any depth (GitHub Pages serves it for every unknown URL). To move the site, change `site.basePath` and `site.baseUrl` in `data/site.json`; the preview server, the link check and the tests follow.

Brand art comes from the brand file sets; these one-off helpers re-create it and only read the brand folders:

| Script | Reads | Writes |
| --- | --- | --- |
| `node scripts/make-brand-art.mjs <brand folder xo-day/v2>` | the logo masters in `logo/svg/`, the drawing generator in `_src/` (it needs the brand kits beside it) and `bestSellers` in `data/site.json` | the two logo files, the shopfront (`xo-day-mat-tien`), the map (`xo-day-ban-do`) and one `mon-<art>` per best seller in `src/art/`, each drawing as `.webp` and `-2x.webp`; `src/static/favicon.svg`, `favicon-32.png`, `apple-touch-icon.png` |
| `node scripts/optimise-art.mjs <brand folder 02-bo-file-thuong-hieu>` | the mascots | `boss.svg`, `em-nga.svg`, `em-ngo.svg` in `src/art/` |
| `node scripts/make-og.mjs` | `src/art/` and the test fonts | `src/static/og.png`, the 1200 × 630 share image |

## Tests

```sh
pnpm exec playwright install chromium   # once
pnpm test                               # build + link check + all Playwright tests
```

What is covered (designed with ISTQB techniques):

- **Smoke and structure**: every page loads with no console errors and no failed requests; landmarks, one `h1`, titles, descriptions, Open Graph tags, 404 behaviour from any depth, sitemap and robots.
- **Name and logo** (`brand.spec.js`): no "Xô Cafe" left in anything published; the two spellings in their roles ("Xô Đây" the name, "Xô đây!" the answer) and no misspelling; no "đây" in errors, validation or the legal line; the logo's accessible name, files and 40 px limit on every page at 1440 and 360 px; icon and share image sizes; the structured data and its phone boundary values.
- **Navigation**: all internal links and `#anchors` resolve under `site.basePath` (a folder link such as `dat-mon/` resolves to its `index.html`); relative URLs only; Zalo and Google Maps links; the header's "Đặt giao" on every page and on the 404 page one and two folders deep opens `<site>/dat-mon/` in the same tab (and a click on it does, from the home page, the menu page and the 404 page two folders deep); no link to the Mini App, no table ordering and no "any hour" promise.
- **Order buttons** (`order-buttons.spec.js`): a decision table of the build (ordering page shipped or not, `zalo.chatUrl` set or empty) against each place (header, hero, band, menu callout, footer): `dat-mon/` links only where they belong, never in a new tab; the Zalo links keep `target="_blank" rel="noopener noreferrer"`; a build from a copy of the sources without `prebuilt/` renders today's Zalo buttons, compared with their markup written out in the test, and passes the link check, even when `data/site.json` asks for the web buttons; a build that ships the page while `zalo.chatUrl` is empty keeps the web buttons, has no Zalo line in the hero or the callout, shows "Zalo: …" as plain text in the band and the footer, holds no link with an empty address and passes the link check; the home and menu descriptions word for word in both builds, none longer than 160 characters, and with the ordering page the home description short enough (132) for a search result to show its ordering sentence; `webOrder()` refuses a build without the page and escapes its label; `zaloChat()` and `zaloWords()` give a new-tab link with `rel="noopener noreferrer"` when `zalo.chatUrl` is set, never an empty `href` when it is not, and escape their label and address; the menu callout holds the web button and, centred under it, the Zalo line (a 44 px target with a focus ring clear of the button, also on a 360 px phone), and the menu's empty-search text links "nhắn Zalo"; the phone menu of all nine pages has "Hoặc nhắn Zalo cho Xô" under its order button (in view with it at 360 x 640, a 44 px target, shown at 960 px and gone at 961 px, absent without `zalo.chatUrl` and in the build without the ordering page), and a state transition goes from a page to the ordering page, Back, and through the menu to the chat without scrolling; the footer's "Zalo: …" line is one chat link on every page of both builds, opening a new tab also from the 404 page two folders deep; the footer's phone, Zalo and "Khám phá" links are 44 px targets up to 960 px wide (720, 721, 740 x 360, 863 x 360, 932 x 430, 960) and text lines from 961 px, the phone and Zalo links underlined at rest and on one row at 320, 341 and 342 px, with focus rings clear of each other and of the lines around them; the Zalo-only build's band heading breaks after the comma from 320 to 388 px. The tap targets are measured as a finger meets them (`tapTarget()` in `fixtures.js`: the link's box grown by its `::after`, proven by taps at both edges), and the heading rows also with the text set a little tighter and looser, which stands in for another machine's fonts. Not tested here: the ordering page's closed-counter screen itself (another repository), and WebKit or a real phone (the suite runs Chromium only).
- **Chips and search**: equivalence partitions (match, no match, Vietnamese with and without diacritics such as "ca phe" finds "Cà phê", markup in the search box), chip plus search, keyboard use.
- **Forms**: valid submit sends nothing while the endpoint is null (the recording starts once the page's lazy images are in, so a late drawing is not taken for a request of the form); every required field empty; boundary values (phone 9/10/11 digits and the 04x/06x prefixes, guests 0/1/20/21, date yesterday/today/+90/+91, opening hours 06:59/07:00/23:00/23:01); hostile input shown as text and never run.
- **Forms and the endpoint** (`forms-endpoint.spec.js`, `forms-config.spec.js`; the endpoint is faked with route interception, nothing reaches a real back end): a decision table of endpoint/store set or null for all three forms; the exact body per kind; boundaries (name 60/61, guests 0/1/20/21, application note 500/501, body under 4 KiB, the 3-second minimum and the 24-hour cap of `elapsed_ms`); `request_id` across retry, edit and reload; every answer class (200, replayed, 400, 403, 405/413/415, each 422 refusal, 429, 5xx, network error, timeout); security (no request while off, honeypot, `credentials: omit`, no referrer, no keys, nothing personal in the URL, CSP `connect-src` in both states and proven to block a tampered config, server text never put in the page); the build's checks of the settings.
- **Layout**: no horizontal scroll at 360/414/768/1440; mobile menu at 360 px; on a phone held sideways (480 x 320 to 932 x 430) the open menu shows its links two by two with the order button under them, all in view at once and in the keyboard's order, with the boundary of the height where the columns change (509 and 510 px) and a short, narrow screen (320 x 460); on a screen shorter than that menu (640 x 240, 844 x 260) it scrolls inside itself to the order button, with the boundary where it just fits (297 and 296 px), the scroll wheel at its end leaves the page behind where it is, and a browser without `dvh` units (stood in for by serving the style sheet with the `@supports` condition made false) still gets the height limit; 44 px touch targets, the quiet Zalo lines and the footer's phone and Zalo links included.
- **Accessibility**: axe-core on every page at 1440 and 360 px and in the open states (menu, FAQ, errors, confirmation, empty results): zero violations; contrast pairs from the brand handbook.
- **Security**: strict Content-Security-Policy on every page (and proven to block an injected inline script), no inline handlers, no third-party scripts, safe external links, secret scan, no cookies or storage. The tests themselves reach no origin but the test server's and the font fixtures', by two means in `tests/fonts-route.mjs`, each with a test of its own. The guard, `refuseOtherOrigins`, is set for every test by the context fixture in `fixtures.js` (no test has a line to forget; `dat-mon.spec.js`, which uses no fixture, sets it itself with the font hosts refused too): it refuses and lists every request by origin, so the ordering system, the Zalo chat and a back end on another port of this machine (under `localhost` and under `127.0.0.1`) are never called. The belt, `NO_OUTSIDE_NAMES`, is a launch argument in `playwright.config.js`: the browser resolves no name but `localhost` and `127.0.0.1`, so a context without the guard, or a request a route let go, still reaches no outside host. A route holds a request only while its tab lives, so a test never closes a tab that may still be loading: it closes the context, or waits for the refusal it expects.
- **Home page** (`home.spec.js`): the hero's call and answer with their fonts, buttons, Zalo line (colour, underline, focus ring, a 44 px tap target clear of its neighbours at 1440, 390, 360 and 320 px) and hours line; the delivery band's texts and its two buttons, and its heading breaking after the comma on a phone ("Đặt trên web," / "em mang tới."), with the number of rows asserted only at widths well clear of the one where the line just fits (432 px) and the rule itself also with the text set 0.3 and 1 px a letter tighter and looser; the sections in the design's order; the best sellers (a decision table for description and price, an empty list, what the build refuses); the find-us section and its links; 1280 and 360 px layouts with the order button within thumb reach; the two pairs of buttons at 320, 360 and 390 px (at 360 px the hero's pair shares a row and the band's pair is full width); the brand's colour rules.
- **Menu and booking openings** (`heroes.spec.js`): the customer's call and the answer with their fonts at 1280 and 360 px; the menu's three houses, nine dishes, chips and search as before; the booking form's fields, limits and submit button as before; the two-column and one-column layouts.
- **Performance**: under 300 kB per page without fonts on a 1x screen (the home page under 420 kB on a sharp phone, which gets the `-2x` drawings), JavaScript under 30 kB, lazy images. The sum is taken after a scroll through the page and after every image has itself finished loading (`loadLazyImages()` in `fixtures.js`), so a lazy image that answers late is still counted; one test delays the map drawing on a small phone screen to prove it. Each step of that scroll checks that the page is where it was sent (the site scrolls smoothly, and a gliding scroll would not have gone through the page), and the sizes are what the awaited reads answer with.
- **The ordering page** (`dat-mon.spec.js`): the guard's equivalence classes (a clean build shipped byte for byte; a local build refused without the switch; http, other loopback and wildcard origins, a missing or loose CSP, no noindex, a made-up secret of every shape of the one list, the earlier name, a script, map or dot file, a link to a folder or a file with nothing behind it read or copied, no `index.html`, a chunk or style sheet named by the page's files but missing from the folder in each way a build names one (a decision table: `./name`, a preload list, a query, `new URL()`, the site's root x present or missing), a script or style sheet that no file names, an empty one, and the committed page with each of its scripts and its style sheet taken out or emptied in turn; a publishable key and a database address without a password allowed), the build stopping with the reasons and leaving the page out of the sitemap; a decision table of what `prebuilt/dat-mon/` holds, each row built from a copy of the sources (no folder or an empty one: the Zalo site, link check green; files but no `index.html`, down to one file left: the build stops and says to restore or delete the folder; a whole page: shipped); when a page is shipped: byte-identical to `prebuilt/dat-mon/`, https origins only, and in the browser it runs and reaches only the hosts its CSP names.
- **Screenshots**: full pages at 1440 and 390 px are written to `test-results/screens/` (git-ignored) to compare with the design.

The tests serve Google Fonts from `tests/fixtures/fonts/` (downloaded once with `pnpm fonts:fixtures`), so they run offline and always use the real brand fonts. They cannot run online: the browser they start resolves no outside host name (see Security above).

## How it is published

`.github/workflows/pages.yml` runs on every push to `main`: it installs, runs `pnpm build` and `pnpm check:links`, then publishes the `dist/` folder with the official actions (`actions/configure-pages`, `actions/upload-pages-artifact`, `actions/deploy-pages`). One-time setting in the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

`.github/workflows/test.yml` runs the full Playwright suite on pull requests.

### The domain xoday.vn

The domain is registered at Mắt Bão and uses its name servers (`ns1.matbao.vn`, `ns2.matbao.vn`). Its DNS records (Mắt Bão → Quản lý tên miền → xoday.vn → Bản ghi DNS), set on 2026-11-30:

| Host | Type | Value | Why |
|---|---|---|---|
| `@` | A | `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153` | GitHub Pages |
| `@` | AAAA | `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153` | GitHub Pages over IPv6 |
| `www` | CNAME | `qa-io-vn.github.io` | GitHub redirects www to the bare domain |
| `_github-pages-challenge-qa-io-vn` | TXT | the code GitHub gave | proves the organisation owns the domain (org Settings → Pages → Verified domains); keep it, or anyone could claim the domain for their own Pages site |

The repository's **Settings → Pages → Custom domain** is `xoday.vn` with **Enforce HTTPS** on. GitHub issues the certificate itself once the DNS check passes. With the Actions deployment no `CNAME` file is needed.
