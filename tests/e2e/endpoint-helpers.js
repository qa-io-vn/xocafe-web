// Helpers for the forms <-> web-requests endpoint tests. Nothing here talks to a real backend: the endpoint host is
// a reserved test name (api.example.test) and every request to it is answered by Playwright route interception.
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, isoDay, BASE_PATH, escapeRe } from './fixtures.js';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const ORIGIN = 'https://api.example.test';
export const ENDPOINT = `${ORIGIN}/functions/v1/web-requests`;
export const STORE = 'xo-ecopark_01';
export const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
/** A workshop with a real date and start time in the configured builds (the committed data has none yet). */
export const DATED_EVENT = { id: 'so-da', title: 'Workshop tự đóng sổ da', date: '2027-01-16', time: '09:00' };

/** What the page says (the copy the café uses; asserted word for word). */
export const SAY = {
  notSent: 'Em chưa gửi gì đi đâu cả. Bạn bấm “Sao chép nội dung”, rồi mở Zalo và dán cho em là xong nhé.',
  sending: 'Em đang gửi yêu cầu của bạn…',
  sent: 'Các em sẽ nhắn lại bạn qua Zalo. Nếu cần gấp, bạn mở Zalo nhắn thẳng cho em nhé.',
  offline: 'Em chưa gửi được yêu cầu này. Bạn bấm “Sao chép nội dung” rồi nhắn qua Zalo giúp em nhé.',
  refused: 'Em chưa nhận được yêu cầu này qua web. Bạn bấm “Sao chép nội dung” rồi nhắn qua Zalo giúp em nhé.',
  hours: 'Giờ bạn chọn nằm ngoài giờ mở cửa của quán, nên em chưa nhận được qua web. Bạn bấm “Sửa lại” để chọn giờ khác, hoặc sao chép nội dung rồi nhắn Zalo cho em nhé.',
  open: 'Bạn đang có vài yêu cầu chờ các em xác nhận rồi, nên em chưa nhận thêm qua web. Các em sẽ nhắn bạn qua Zalo sớm; cần gấp, bạn sao chép nội dung rồi nhắn Zalo cho em nhé.',
  busy: 'Lúc này em nhận hơi nhiều yêu cầu nên chưa kịp nhận của bạn. Bạn đợi một lát rồi gửi lại, hoặc sao chép nội dung rồi nhắn Zalo cho em nhé.',
};

/**
 * Builds the site from data/site.json with patch(data) applied, into a fresh temp folder (the real build script, so
 * the CSP and the page config are exactly what a deploy would produce). Returns { dir, tmp, status, stdout, stderr }.
 */
export async function buildWith(patch, patchMenu = null) {
  const tmp = await mkdtemp(path.join(tmpdir(), 'xocafe-forms-'));
  const base = JSON.parse(await readFile(path.join(root, 'data', 'site.json'), 'utf8'));
  const data = patch(structuredClone(base)) ?? base;
  const dataFile = path.join(tmp, 'site.json');
  writeFileSync(dataFile, JSON.stringify(data));
  const env = {};
  if (patchMenu) {
    const menu = JSON.parse(await readFile(path.join(root, 'data', 'thuc-don.json'), 'utf8'));
    env.MENU_DATA = path.join(tmp, 'thuc-don.json');
    writeFileSync(env.MENU_DATA, JSON.stringify(patchMenu(menu) ?? menu));
  }
  const dir = path.join(tmp, 'dist');
  const r = spawnSync(process.execPath, [path.join(root, 'scripts', 'build.mjs')], {
    env: { ...process.env, ...env, SITE_DATA: dataFile, DIST_DIR: dir },
    encoding: 'utf8',
  });
  return { dir, tmp, status: r.status, stdout: r.stdout, stderr: r.stderr };
}

export const removeBuild = (b) => b && rm(b.tmp, { recursive: true, force: true });

/** forms.endpoint and forms.store (either may be null) and a dated workshop, as the café would configure it. */
export const configure = ({ endpoint = ENDPOINT, store = STORE } = {}) => (d) => {
  d.forms.endpoint = endpoint;
  d.forms.store = store;
  const ev = d.events.items.find((e) => e.id === DATED_EVENT.id);
  ev.date = DATED_EVENT.date;
  ev.time = DATED_EVENT.time;
  return d;
};

/** Serves the HTML pages of another build instead of dist/ (CSS, JS and art are the same files). */
export async function serveBuild(page, dir) {
  await page.route(new RegExp(`${escapeRe(BASE_PATH)}(?:en/)?[^/?#]+\\.html(?:[?#].*)?$`), async (route) => {
    const file = decodeURIComponent(new URL(route.request().url()).pathname.slice(BASE_PATH.length));
    return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: await readFile(path.join(dir, file)) });
  });
}

/** The CSP of a built page, as { directive: [values] }. */
export function cspOf(html) {
  const m = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
  if (!m) return null;
  return Object.fromEntries(
    m[1]
      .replaceAll('&#39;', "'")
      .split(';')
      .map((s) => s.trim().split(/\s+/))
      .map(([k, ...v]) => [k, v]),
  );
}

const CORS = {
  'access-control-allow-origin': 'http://localhost:4173',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'content-type',
  vary: 'Origin',
};

/**
 * Fakes the endpoint. reply(body, n) returns { status, json | raw, headers, cors = true } or { abort: 'failed' } or
 * { hang: true } (never answers). Returns { calls, hits }: calls are the POSTs (method, url, headers, raw, body);
 * hits are every request the browser made to the endpoint's host (preflight included).
 */
export async function fakeEndpoint(page, reply = () => ({ status: 200, json: { state: 'submitted', replayed: false } })) {
  const calls = [];
  const hits = [];
  const hanging = [];
  page.on('request', (r) => {
    if (r.url().startsWith(ORIGIN)) hits.push(`${r.method()} ${r.url()}`);
  });
  await page.route(`${ORIGIN}/**`, async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    let body = null;
    try {
      body = req.postDataJSON();
    } catch {
      body = null;
    }
    calls.push({ method: req.method(), url: req.url(), headers: await req.allHeaders(), raw: req.postData(), body });
    const r = reply(body, calls.length);
    if (r.abort) return route.abort(r.abort);
    if (r.hang) {
      hanging.push(route);
      return undefined;
    }
    const headers = { ...(r.cors === false ? {} : CORS), ...(r.headers || {}) };
    return route.fulfill({ status: r.status, headers, contentType: r.contentType || 'application/json', body: r.raw ?? JSON.stringify(r.json ?? {}) });
  });
  return { calls, hits, hanging };
}

/** Records the options the page passes to fetch() (installed before the page's own script runs). */
export async function spyFetch(page) {
  await page.addInitScript(() => {
    const original = window.fetch;
    window.__fetchCalls = [];
    window.fetch = function (url, init) {
      const i = init || {};
      window.__fetchCalls.push({ url: String(url), method: i.method, headers: i.headers, credentials: i.credentials, referrerPolicy: i.referrerPolicy, cache: i.cache, redirect: i.redirect, hasSignal: !!i.signal, mode: i.mode });
      return original.apply(this, arguments);
    };
  });
}

// ---- the three forms ----------------------------------------------------------------------------------

export async function fillBooking(page, o = {}) {
  const v = { name: 'Lan', phone: '0912 345 678', date: await isoDay(page, 1), time: '19:30', guests: '4', note: '', ...o };
  await page.locator('#booking-name').fill(v.name);
  await page.locator('#booking-phone').fill(v.phone);
  await page.locator('#booking-date').fill(v.date);
  await page.locator('#booking-time').fill(v.time);
  await page.locator('#booking-guests').fill(v.guests);
  await page.locator('#booking-note').fill(v.note);
  return v;
}

export async function fillWorkshop(page, o = {}) {
  const v = { session: DATED_EVENT.id, name: 'Trần Văn Bình', phone: '0931 222 333', guests: '2', ...o };
  await page.locator('#workshop-session').selectOption(v.session);
  await page.locator('#workshop-name').fill(v.name);
  await page.locator('#workshop-phone').fill(v.phone);
  await page.locator('#workshop-guests').fill(v.guests);
  return v;
}

/** Real mouse click on a radio/checkbox chip (the native input sits invisibly on top of its label). */
export async function clickChip(page, text) {
  const label = page.locator('label.chip-input', { hasText: text });
  await label.scrollIntoViewIfNeeded();
  const box = await label.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

export async function fillJob(page, o = {}) {
  const v = { name: 'Phạm Hoài Nam', phone: '0977123456', position: null, shifts: [], about: '', ...o };
  await page.locator('#job-name').fill(v.name);
  await page.locator('#job-phone').fill(v.phone);
  if (v.position) await clickChip(page, v.position);
  for (const s of v.shifts) await clickChip(page, s);
  await page.locator('#job-about').fill(v.about);
  return v;
}

export const FORMS = {
  booking: { file: 'dat-ban.html', form: 'booking', submit: 'Gửi yêu cầu giữ chỗ', done: 'Yêu cầu giữ chỗ của bạn đã sẵn sàng', fill: fillBooking },
  workshop: { file: 'su-kien.html', form: 'workshop', submit: 'Gửi đăng ký', done: 'Đăng ký workshop của bạn đã sẵn sàng', fill: fillWorkshop },
  application: { file: 'tuyen-dung.html', form: 'job', submit: 'Gửi hồ sơ', done: 'Hồ sơ của bạn đã sẵn sàng', fill: fillJob },
};

export const submit = (page, f) => page.getByRole('button', { name: f.submit }).click();

/**
 * Opens a page of the given build with a controllable clock. Time still flows; minFill() jumps past the endpoint's
 * 3-second minimum so the page sends straight away instead of waiting.
 */
export async function open(page, dir, file) {
  await serveBuild(page, dir);
  await page.clock.install();
  await page.goto(file);
}
export const minFill = (page) => page.clock.fastForward(4000);

/** The confirmation panel's parts. */
export const panel = (page) => ({
  root: page.locator('[data-confirm]'),
  title: page.locator('[data-confirm-title]'),
  text: page.locator('[data-confirm-text]'),
  summary: page.locator('[data-confirm-summary]'),
});

/** Waits until the page has finished talking to the endpoint (the "sending" line is gone). */
export async function settled(page) {
  await expect(page.locator('[data-confirm-text]')).not.toHaveText(SAY.sending);
}
