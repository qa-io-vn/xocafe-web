# Xô Đây website

The website of **Xô Đây**, a café at 93 Marina, Ecopark, published on GitHub Pages at `https://xoday.vn/` (`www.xoday.vn` and the old `https://qa-io-vn.github.io/xocafe-web/` redirect there). The repository and the package keep the earlier name `xocafe-web`.

It follows the website drawings of the brand book (S1: home, menu, story). Static output: HTML, one stylesheet, one small script. No framework, no tracker, no cookie, nothing loaded from another host.

| Page | Address | English |
| --- | --- | --- |
| Home, with "Ghé quán" (`#ghe-quan`) | `index.html` | `en/index.html` |
| Thực đơn, 36 dishes | `thuc-don.html` | `en/thuc-don.html` |
| Chuyện của Xô | `cau-chuyen.html` | `en/cau-chuyen.html` |
| Bảo mật, khiếu nại, liên hệ | `thong-tin.html` | `en/thong-tin.html` |
| Đặt bàn, Quà lưu niệm, Sự kiện, Tuyển dụng, Góc đọc | `dat-ban`, `qua-luu-niem`, `su-kien`, `tuyen-dung`, `goc-doc` `.html` | none (EN leads to the English home page) |
| Not found | `404.html` | |

The last five are reached from the foot of the page and the open phone menu, not from the bar. An English page has the same file name in `en/`; the four pairs point at each other with `hreflang`.

## Where to change content

| What | Where |
| --- | --- |
| Dishes, prices, sizes, stars, "Mới", ingredients, English names, guests' favourites | `data/thuc-don.json` |
| Address, hours, phone, Zalo, map link, Wi-Fi, parking | `data/site.json`: `contact`, `zalo` |
| Gifts, events, jobs, notes, booking questions | `data/site.json`: `shop`, `events`, `careers`, `blog`, `booking` |
| The sentences of home, menu, story and information, in both languages | `src/templates/loi-van.mjs` |

Then run `pnpm test`, commit, push to `main`.

**Facts only.** A fact that is not known is `null`: its line, its button and its entry for search engines are then not there. Do not type a placeholder such as `[SỐ]`; should one slip in, the page leaves that part out as well, and the tests fail.

**The menu** is copied from the brand book's `he-thong/mon.json` and is the one source for the menu page, the counter on the home page and the schema.org data. `gia` is in thousand dong per size (`{ "H": 50, "M": 50, "L": 60 }`, `{ "": 15 }` for a dish of one size); a size that is not listed is not sold. `dau` is `sao` (Ngả khuyên dùng), `tia` (nên thử) or `moi` (Mới). A new dish needs its drawing in `src/art/mon/`; the build says so.

**No orders are taken here.** "Đặt giao" opens the shop's Zalo chat (`zalo.chatUrl`); without it, it becomes a phone call; without a phone there is no button. Nothing links to `dat-mon/`.

## The look

- Three voices, three letters: the guest calls in handwriting (`.goi`), the shop answers in one brick red tile (`.o-noi`), facts are plain (Be Vietnam Pro). The name is **Xô Đây**; "Xô đây!" or "Xô đây." is only the spoken answer. The home page opens with "Ai gọi Xô đó?" and the answer "Có Xô đây!"; its bar shows the four tiles of the logo alone (`xoday-bon-o.svg`), so that the name is not written three times on one screen. Every other page keeps the full logo.
- `src/css/main.css` is written in the pixels of the drawings; the build turns lengths of 4 px and more into rem (`scripts/css.mjs`). Breakpoints: 700 (two columns), 900 (the bar shows its links), 1200 (as drawn at 1440), 1680 (the whole page grows with the screen, as far as the height of the window allows). A phone held sideways (height up to 480 px) has no fixed bar, and its open menu stands in two columns so that every button is on the screen.
- Mascots are never recoloured. Yellow (Vàng Bơ) is never a word, a ground or a button.
- The fonts are in `src/fonts/` (Latin and Vietnamese sets, SIL Open Font License, licences beside them).

| Script | Does |
| --- | --- |
| `node scripts/make-brand-art.mjs <brand-book folder>` | reads the brand book (read only) and makes `src/art/`, `src/templates/bieu-tuong.mjs` (icons), favicon and touch icon. Heavy drawings become WebP; the list and the widths are in `src/templates/art.mjs`. All drawings come from the book's smooth set (`he-thong/hinh-ve/min`, made there by `node he-thong/hinh-ve/nguon/min.mjs`): the printed dots of the brand book flicker on a phone, so the site shows soft tones instead |
| `node scripts/make-og.mjs` | makes `src/static/og.png`, the 1200 × 630 share image |

## The forms (Đặt bàn, đăng ký workshop, ứng tuyển)

A valid form shows a text summary with a **Sao chép nội dung** button and a button that opens the shop's Zalo chat, so the visitor sends it. Validation is in `src/js/site.js`.

### Off (today): nothing leaves the browser

While `forms.endpoint` or `forms.store` is `null` (the committed state), the page never makes a network request on submit and the panel says "Em chưa gửi gì đi đâu cả…". The Content-Security-Policy keeps `connect-src 'self'`.

### On: the forms post to the shop's `web-requests` endpoint

Set **both** in `data/site.json`, then build and deploy:

```json
"forms": {
  "endpoint": "https://<project>.supabase.co/functions/v1/web-requests",
  "store": "<the store's customer code>",
  "bookingConfirmMinutes": null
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

- `pnpm build` checks the folder and copies it into `dist/dat-mon/` byte for byte (`scripts/dat-mon.mjs`). No folder, no page: the site builds as before.
- The checks stop the build (so the Pages workflow publishes nothing) when the page has no `index.html`, no strict Content-Security-Policy of its own (`default-src 'none'`, `script-src 'self'`, `connect-src` naming https origins only), no `robots noindex`, anything that looks secret (secret keys, private keys, JWTs, tokens), the earlier name, or a file type a built page does not hold. The page's publishable key is public by design.
- The page keeps its own CSP, so the site's CSP rules (`security.spec.js`) apply to the site's pages only; the link check (`check-links.mjs`) leaves `dat-mon/` out of the page count, the sitemap comparison and the orphan check. The page is not in the sitemap.
- To replace it: build in the brand repository with `node system/build.mjs dat-mon --to-website` (it writes `prebuilt/dat-mon/` here), then `pnpm test` and commit. A push to `main` publishes it.
- Local test builds talk to a local stack over http and are refused here unless `DAT_MON_ALLOW_LOOPBACK=1`; `DAT_MON_DIR` points the build at another folder. Both are for tests only.
- `.gitattributes` keeps `prebuilt/**` byte for byte (no line-ending changes).

## Develop

Needs Node 20+ and pnpm 9.

```sh
pnpm install
pnpm preview                              # builds, then serves dist/ at http://localhost:4173/
pnpm exec playwright install chromium     # once
pnpm test                                 # build + link check + all Playwright tests (two browsers at a time)
```

```
data/                   content: site.json, thuc-don.json
src/templates/          layout.mjs (head, bar, foot), chinh.mjs (main pages), pages.mjs (the others, the page list),
                        mon.mjs (menu data), loi-van.mjs (words), art.mjs (drawings), bieu-tuong.mjs (icons), lib.mjs
src/css, src/js         one stylesheet, one script
src/art, src/fonts, src/static
scripts/build.mjs       data + templates -> dist/; refuses wrong data (links, times, prices, missing drawings)
scripts/check-links.mjs every link, picture and address in dist/ resolves, nothing lies there unused
tests/e2e/              Playwright tests, unit tests among them
```

`404.html` has `<base href="/">` (`site.basePath`) so it works from any depth. To move the site, change `site.basePath` and `site.baseUrl` in `data/site.json`.

## Tests

| File | Covers |
| --- | --- |
| `pages`, `navigation`, `interactions` | every page loads clean, old addresses still open, both languages, links, menu, filters, FAQ, no sideways scroll from 320 to 3840 px and on a phone held sideways |
| `home`, `menu`, `brand` | words, order and measures of the drawings; the 36 dishes against the data; the bar of groups; name, logo, icons, search data |
| `facts`, `placeholders` | each fact known and unknown; no placeholder anywhere |
| `forms`, `forms-config`, `forms-endpoint` | validation, boundaries, the switched-off and switched-on endpoint (faked) |
| `security`, `performance`, `a11y`, `css` | CSP, no outside request, no secret, no bank data; weight per page; axe at three widths; the px-to-rem step |
| `dat-mon` | the guard of the prebuilt ordering page |
| `screens` | full-page pictures in `test-results/screens/` |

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
