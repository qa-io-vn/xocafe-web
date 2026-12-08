import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { test, expect, isoDay, BASE_PATH } from './fixtures.js';
import {
  root,
  ORIGIN,
  ENDPOINT,
  STORE,
  UUID_V4,
  DATED_EVENT,
  SAY,
  buildWith,
  removeBuild,
  configure,
  serveBuild,
  fakeEndpoint,
  spyFetch,
  fillBooking,
  fillWorkshop,
  fillJob,
  FORMS,
  submit,
  open,
  minFill,
  panel,
  settled,
} from './endpoint-helpers.js';

/*
 * The three forms posting to the shop's web-requests endpoint (forms.endpoint + forms.store), end to end in the
 * browser against a faked endpoint (route interception; no real network). Each block names its ISTQB technique:
 *   decision table      - endpoint set/null x store set/null x honeypot -> send or not
 *   equivalence classes - one form per kind; the answer classes 200 / 200 replayed / 400 / 403 / 4xx / 422 x refusal /
 *                         429 / 5xx / network error / timeout / unexpected 200 body
 *   boundary values     - name 60/61, guests 0/1/20/21 (booking) and 1/10/11 (workshop), application note 500/501,
 *                         body size at the longest input, elapsed_ms 3 s minimum and 24 h cap
 *   state transition    - request_id across retry, edit, success-and-resend, reload
 *   error guessing      - tampered option data, missing crypto.randomUUID, a late answer after "Sửa lại"
 * Security checks (no request while unconfigured, honeypot, credentials, referrer, URL, CSP, no server text as HTML)
 * are in the last blocks. Pure build/template checks are in forms-config.spec.js.
 */

const BOOKING_KEYS = ['kind', 'store', 'request_id', 'name', 'phone', 'date', 'time', 'guests', 'note', 'website', 'elapsed_ms'];
const WORKSHOP_KEYS = ['kind', 'store', 'request_id', 'name', 'phone', 'date', 'time', 'subject', 'note', 'website', 'elapsed_ms'];
const APPLICATION_KEYS = ['kind', 'store', 'request_id', 'name', 'phone', 'subject', 'note', 'website', 'elapsed_ms'];

let full; // endpoint + store set (the switched-on site)
let endpointOnly; // endpoint set, store null
let storeOnly; // store set, endpoint null
test.beforeAll(async () => {
  [full, endpointOnly, storeOnly] = await Promise.all([
    buildWith(configure()),
    buildWith(configure({ store: null })),
    buildWith(configure({ endpoint: null })),
  ]);
  for (const b of [full, endpointOnly, storeOnly]) expect(b.status, b.stderr).toBe(0);
});
test.afterAll(async () => {
  await Promise.all([full, endpointOnly, storeOnly].map(removeBuild));
});

// ---------------------------------------------------------------------------------------------------------------
test.describe('Decision table: the forms send only when forms.endpoint AND forms.store are set', () => {
  const rules = [
    ['endpoint null, store null (the committed site)', () => null, false],
    ['endpoint set, store null', () => endpointOnly.dir, false],
    ['endpoint null, store set', () => storeOnly.dir, false],
    ['endpoint set, store set', () => full.dir, true],
  ];
  for (const [label, dir, sends] of rules) {
    for (const f of Object.values(FORMS)) {
      test(`${label}: ${f.file} ${sends ? 'posts once' : 'makes no request at all'}`, async ({ page }) => {
        const ep = await fakeEndpoint(page);
        if (dir()) await open(page, dir(), f.file);
        else {
          await page.clock.install();
          await page.goto(f.file);
        }
        await f.fill(page);
        await minFill(page);
        await submit(page, f);
        await settled(page);
        if (sends) {
          await expect(panel(page).title).toHaveText('Em nhận được rồi!');
          expect(ep.calls).toHaveLength(1);
        } else {
          await expect(panel(page).title).toHaveText(f.done);
          await expect(panel(page).text).toHaveText(SAY.notSent);
          await page.clock.fastForward(20000);
          await page.waitForTimeout(200);
          expect(ep.hits).toEqual([]);
        }
      });
    }
  }
});

// ---------------------------------------------------------------------------------------------------------------
test.describe('The body has exactly the contract fields for each kind (equivalence classes: one per form)', () => {
  test('booking: kind, store, request_id, name, phone, date, time, guests (number), note "Khu vực: … · <note>", website, elapsed_ms', async ({ page }) => {
    const ep = await fakeEndpoint(page);
    await open(page, full.dir, 'dat-ban.html');
    const v = await fillBooking(page, { name: '  Nguyễn   Thị Lan ', phone: '+84 912.345-678', note: '  Sinh nhật,\n cần ổ cắm  ' });
    await minFill(page);
    await submit(page, FORMS.booking);
    await expect(panel(page).title).toHaveText('Em nhận được rồi!');
    expect(ep.calls).toHaveLength(1);
    const b = ep.calls[0].body;
    expect(Object.keys(b)).toEqual(BOOKING_KEYS);
    expect(b).toMatchObject({
      kind: 'booking',
      store: STORE,
      name: 'Nguyễn Thị Lan',
      phone: '0912345678',
      date: v.date,
      time: '19:30',
      guests: 4,
      note: 'Khu vực: Góc sofa · Sinh nhật, cần ổ cắm',
      website: '',
    });
    expect(b.request_id).toMatch(UUID_V4);
    expect(Number.isInteger(b.elapsed_ms)).toBe(true);
    expect(b.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(b.time).toMatch(/^([01]\d|2[0-3]):[0-5]\d$/);
    for (const gone of ['form', 'fields', 'submittedAt', 'subject', 'area']) expect(b).not.toHaveProperty(gone);
  });

  test('booking without a note: the note is the area alone, on one line', async ({ page }) => {
    const ep = await fakeEndpoint(page);
    await open(page, full.dir, 'dat-ban.html');
    await fillBooking(page);
    await page.locator('label.chip-input', { hasText: 'Tầng 2 yên tĩnh' }).click();
    await minFill(page);
    await submit(page, FORMS.booking);
    await settled(page);
    expect(ep.calls[0].body.note).toBe('Khu vực: Tầng 2 yên tĩnh');
  });

  test('workshop with a date: subject = the event title, date/time from the event, note "Số người: N", no guests', async ({ page }) => {
    const ep = await fakeEndpoint(page);
    await open(page, full.dir, 'su-kien.html');
    await fillWorkshop(page, { guests: '3' });
    await minFill(page);
    await submit(page, FORMS.workshop);
    await expect(panel(page).title).toHaveText('Em nhận được rồi!');
    const b = ep.calls[0].body;
    expect(Object.keys(b)).toEqual(WORKSHOP_KEYS);
    expect(b).toMatchObject({
      kind: 'workshop',
      store: STORE,
      name: 'Trần Văn Bình',
      phone: '0931222333',
      date: DATED_EVENT.date,
      time: DATED_EVENT.time,
      subject: DATED_EVENT.title,
      note: 'Số người: 3',
      website: '',
    });
    expect(b).not.toHaveProperty('guests');
  });

  test('workshop whose event has no date yet: nothing is sent, the copy-to-Zalo screen is shown', async ({ page }) => {
    const ep = await fakeEndpoint(page);
    await open(page, full.dir, 'su-kien.html');
    expect(await page.locator('#workshop-session option[value="pha-phin"]').getAttribute('data-date')).toBeNull();
    await fillWorkshop(page, { session: 'pha-phin' });
    await minFill(page);
    await submit(page, FORMS.workshop);
    await expect(panel(page).text).toHaveText(SAY.notSent);
    await expect(panel(page).summary).toContainText('Buổi: Pha phin tại nhà cho người mới');
    await page.clock.fastForward(5000);
    await page.waitForTimeout(200);
    expect(ep.hits).toEqual([]);
  });

  test('application: kind application, subject = the position, note "Ca: … · <intro>", no date, time or guests', async ({ page }) => {
    const ep = await fakeEndpoint(page);
    await open(page, full.dir, 'tuyen-dung.html');
    await fillJob(page, { position: 'Phục vụ', shifts: ['Chiều'], about: 'Làm cà phê\n2 năm.' });
    await minFill(page);
    await submit(page, FORMS.application);
    await expect(panel(page).title).toHaveText('Em nhận được rồi!');
    const b = ep.calls[0].body;
    expect(Object.keys(b)).toEqual(APPLICATION_KEYS);
    expect(b).toMatchObject({ kind: 'application', store: STORE, name: 'Phạm Hoài Nam', phone: '0977123456', subject: 'Phục vụ', note: 'Ca: Sáng, Chiều · Làm cà phê 2 năm.', website: '' });
    for (const gone of ['date', 'time', 'guests']) expect(b).not.toHaveProperty(gone);
  });

  test('application without an intro: the note is the shifts alone', async ({ page }) => {
    const ep = await fakeEndpoint(page);
    await open(page, full.dir, 'tuyen-dung.html');
    await fillJob(page);
    await minFill(page);
    await submit(page, FORMS.application);
    await settled(page);
    expect(ep.calls[0].body).toMatchObject({ subject: 'Pha chế', note: 'Ca: Sáng' });
  });

  test('the summary to copy is unchanged while the endpoint is on', async ({ page }) => {
    await fakeEndpoint(page);
    await open(page, full.dir, 'dat-ban.html');
    const v = await fillBooking(page, { note: 'Sinh nhật' });
    await minFill(page);
    await submit(page, FORMS.booking);
    await settled(page);
    const [y, m, d] = v.date.split('-');
    expect((await panel(page).summary.textContent()).split('\n')).toEqual([
      'Xô ơi, mình muốn giữ chỗ:',
      'Tên: Lan',
      'Số điện thoại: 0912 345 678',
      `Ngày: ${d}/${m}/${y}`,
      'Giờ: 19:30',
      'Số người: 4',
      'Khu vực: Góc sofa',
      'Ghi chú: Sinh nhật',
    ]);
  });

  test('invalid input never reaches the endpoint', async ({ page }) => {
    const ep = await fakeEndpoint(page);
    await open(page, full.dir, 'dat-ban.html');
    await fillBooking(page, { phone: '123' });
    await minFill(page);
    await submit(page, FORMS.booking);
    await expect(page.locator('[data-field="phone"] .field__error')).toBeVisible();
    await page.clock.fastForward(5000);
    await page.waitForTimeout(200);
    expect(ep.hits).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------
test.describe('Boundary values against the endpoint limits', () => {
  test('name: 60 characters is sent whole, 61 is refused on the page (maxlength 60 on all three forms)', async ({ page }) => {
    for (const f of Object.values(FORMS)) {
      await page.goto(f.file);
      await expect(page.locator(`#${f.form}-name`)).toHaveAttribute('maxlength', '60');
    }
    const ep = await fakeEndpoint(page);
    await open(page, full.dir, 'dat-ban.html');
    const sixty = 'Lan' + 'a'.repeat(57);
    await fillBooking(page);
    await page.locator('#booking-name').evaluate((el, v) => (el.value = v), sixty + 'b'); // past maxlength, as a script could
    await submit(page, FORMS.booking);
    await expect(page.locator('[data-field="name"] .field__error')).toHaveText('Tên dài quá 60 ký tự, bạn rút gọn giúp em nhé.');
    await page.locator('#booking-name').fill(sixty);
    await minFill(page);
    await submit(page, FORMS.booking);
    await settled(page);
    expect(ep.calls).toHaveLength(1);
    expect(ep.calls[0].body.name).toBe(sixty);
    expect([...ep.calls[0].body.name]).toHaveLength(60);
  });

  const guestCases = [
    ['0', false],
    ['1', true],
    ['20', true],
    ['21', false],
  ];
  for (const [guests, ok] of guestCases) {
    test(`booking guests ${guests} -> ${ok ? `sent as the number ${guests}` : 'refused on the page, nothing sent'}`, async ({ page }) => {
      const ep = await fakeEndpoint(page);
      await open(page, full.dir, 'dat-ban.html');
      await fillBooking(page, { guests });
      await minFill(page);
      await submit(page, FORMS.booking);
      if (ok) {
        await settled(page);
        expect(ep.calls[0].body.guests).toBe(Number(guests));
      } else {
        await expect(page.locator('[data-field="guests"] .field__error')).toBeVisible();
        await page.clock.fastForward(5000);
        await page.waitForTimeout(200);
        expect(ep.hits).toEqual([]);
      }
    });
  }

  for (const [guests, ok] of [
    ['1', true],
    ['10', true],
    ['11', false],
  ]) {
    test(`workshop guests ${guests} -> ${ok ? `only in the note "Số người: ${guests}"` : 'refused, nothing sent'}`, async ({ page }) => {
      const ep = await fakeEndpoint(page);
      await open(page, full.dir, 'su-kien.html');
      await fillWorkshop(page, { guests });
      await minFill(page);
      await submit(page, FORMS.workshop);
      if (ok) {
        await settled(page);
        expect(ep.calls[0].body.note).toBe(`Số người: ${guests}`);
        expect(ep.calls[0].body).not.toHaveProperty('guests');
      } else {
        await expect(page.locator('[data-field="guests"] .field__error')).toContainText('tối đa 10 người');
        await page.waitForTimeout(200);
        expect(ep.hits).toEqual([]);
      }
    });
  }

  test('application note: every shift + the longest intro is exactly 500 characters and is sent; one more is refused', async ({ page }) => {
    const ep = await fakeEndpoint(page);
    await open(page, full.dir, 'tuyen-dung.html');
    const prefix = 'Ca: Sáng, Chiều, Tối, Cuối tuần · ';
    const max = 500 - prefix.length; // 466 with today's four shifts
    await expect(page.locator('#job-about')).toHaveAttribute('maxlength', String(max));
    await fillJob(page, { shifts: ['Chiều', 'Tối', 'Cuối tuần'] });
    await page.locator('#job-about').evaluate((el, v) => (el.value = v), 'x'.repeat(max + 1));
    await submit(page, FORMS.application);
    await expect(page.locator('[data-field="about"] .field__error')).toHaveText(`Phần giới thiệu tối đa ${max} ký tự nhé.`);
    await page.waitForTimeout(200);
    expect(ep.hits).toEqual([]);

    await page.locator('#job-about').fill('x'.repeat(max));
    await minFill(page);
    await submit(page, FORMS.application);
    await settled(page);
    expect(ep.calls).toHaveLength(1);
    expect(ep.calls[0].body.note).toBe(prefix + 'x'.repeat(max));
    expect(ep.calls[0].body.note).toHaveLength(500);
  });

  test('booking at its longest (60-letter name, 300-letter Vietnamese note) stays one line, <= 500 and under 4 KiB', async ({ page }) => {
    const ep = await fakeEndpoint(page);
    await open(page, full.dir, 'dat-ban.html');
    await fillBooking(page, { name: 'Ữ'.repeat(60), note: 'ữ'.repeat(300) });
    await page.locator('label.chip-input', { hasText: 'Bàn dài làm việc' }).click();
    await minFill(page);
    await submit(page, FORMS.booking);
    await settled(page);
    const { body, raw } = ep.calls[0];
    expect(body.note).toBe('Khu vực: Bàn dài làm việc · ' + 'ữ'.repeat(300));
    expect(body.note.length).toBeLessThanOrEqual(500);
    expect(body.note).not.toMatch(/[\x00-\x1f\x7f-\x9f]/); // one line: no control characters
    expect(body.note).not.toMatch(/\s\s/);
    expect(Buffer.byteLength(raw, 'utf8')).toBeLessThanOrEqual(4096);
  });

  test('phone prefixes: the page refuses what the endpoint refuses (04x, 06x), accepts 02x/03x and sends digits only', async ({ page }) => {
    const ep = await fakeEndpoint(page);
    await open(page, full.dir, 'dat-ban.html');
    for (const bad of ['0412345678', '0612345678', '0112345678']) {
      await fillBooking(page, { phone: bad });
      await submit(page, FORMS.booking);
      await expect(page.locator('[data-field="phone"] .field__error')).toContainText('Số điện thoại chưa đúng');
    }
    expect(ep.hits).toEqual([]);
    await fillBooking(page, { phone: '024.3826-123' }); // a landline with dots and a dash
    await minFill(page);
    await submit(page, FORMS.booking);
    await settled(page);
    await page.getByRole('button', { name: 'Sửa lại' }).click();
    await page.locator('#booking-phone').fill('0398 765 432'); // a 03x mobile
    await submit(page, FORMS.booking);
    await settled(page);
    expect(ep.calls.map((c) => c.body.phone)).toEqual(['0243826123', '0398765432']);
  });
});

// ---------------------------------------------------------------------------------------------------------------
test.describe('request_id (state transition: form -> sent -> "Sửa lại" -> sent again)', () => {
  test('a retry of the same content keeps the request_id; an edit gets a new one', async ({ page }) => {
    const ep = await fakeEndpoint(page, (b, n) => (n === 1 ? { status: 500, json: { error: 'internal' } } : { status: 200, json: { state: 'submitted', replayed: false } }));
    await open(page, full.dir, 'dat-ban.html');
    await fillBooking(page);
    await minFill(page);
    await submit(page, FORMS.booking);
    await expect(panel(page).text).toHaveText(SAY.refused);

    await page.getByRole('button', { name: 'Sửa lại' }).click(); // retry with nothing changed
    await submit(page, FORMS.booking);
    await expect(panel(page).title).toHaveText('Em nhận được rồi!');

    await page.getByRole('button', { name: 'Sửa lại' }).click(); // now change something
    await page.locator('#booking-guests').fill('5');
    await submit(page, FORMS.booking);
    await settled(page);

    expect(ep.calls).toHaveLength(3);
    const [a, b, c] = ep.calls.map((x) => x.body.request_id);
    expect(a).toMatch(UUID_V4);
    expect(b).toBe(a);
    expect(c).toMatch(UUID_V4);
    expect(c).not.toBe(a);
    expect(ep.calls[2].body.guests).toBe(5);
  });

  test('sent, then sent again unchanged: same id, the endpoint replays, the page shows the success again', async ({ page }) => {
    const ep = await fakeEndpoint(page, (b, n) => ({ status: 200, json: { state: 'submitted', replayed: n > 1 } }));
    await open(page, full.dir, 'tuyen-dung.html');
    await fillJob(page);
    await minFill(page);
    await submit(page, FORMS.application);
    await expect(panel(page).title).toHaveText('Em nhận được rồi!');
    await page.getByRole('button', { name: 'Sửa lại' }).click();
    await submit(page, FORMS.application);
    await expect(panel(page).title).toHaveText('Em nhận được rồi!');
    await expect(panel(page).root).toHaveClass(/confirm--sent/);
    expect(ep.calls.map((c) => c.body.request_id)).toEqual([ep.calls[0].body.request_id, ep.calls[0].body.request_id]);
  });

  test('editing and then undoing the edit is the same content again: same id (no duplicate request)', async ({ page }) => {
    const ep = await fakeEndpoint(page, () => ({ status: 503, json: { error: 'backend_unavailable' } }));
    await open(page, full.dir, 'su-kien.html');
    await fillWorkshop(page);
    await minFill(page);
    await submit(page, FORMS.workshop);
    await settled(page);
    await page.getByRole('button', { name: 'Sửa lại' }).click();
    await page.locator('#workshop-guests').fill('7');
    await page.locator('#workshop-guests').fill('2');
    await submit(page, FORMS.workshop);
    await settled(page);
    expect(ep.calls).toHaveLength(2);
    expect(ep.calls[1].body.request_id).toBe(ep.calls[0].body.request_id);
  });

  test('a new page load is a new form: a different id', async ({ page }) => {
    const ep = await fakeEndpoint(page);
    await open(page, full.dir, 'dat-ban.html');
    for (let i = 0; i < 2; i++) {
      if (i) await page.reload();
      await fillBooking(page);
      await minFill(page);
      await submit(page, FORMS.booking);
      await settled(page);
    }
    expect(ep.calls).toHaveLength(2);
    expect(ep.calls[1].body.request_id).not.toBe(ep.calls[0].body.request_id);
  });

  test('without crypto.randomUUID the fallback still makes a version-4 UUID', async ({ page }) => {
    await page.addInitScript(() => {
      delete Crypto.prototype.randomUUID;
    });
    const ep = await fakeEndpoint(page);
    await open(page, full.dir, 'dat-ban.html');
    expect(await page.evaluate(() => typeof crypto.randomUUID)).toBe('undefined');
    await fillBooking(page);
    await minFill(page);
    await submit(page, FORMS.booking);
    await settled(page);
    expect(ep.calls[0].body.request_id).toMatch(UUID_V4);
  });
});

// ---------------------------------------------------------------------------------------------------------------
test.describe('elapsed_ms (boundary values: the 3-second minimum and the 24-hour cap)', () => {
  test('counts from when the form was shown', async ({ page }) => {
    const ep = await fakeEndpoint(page);
    await open(page, full.dir, 'dat-ban.html');
    await page.clock.fastForward(10000);
    await fillBooking(page);
    await submit(page, FORMS.booking);
    await settled(page);
    const ms = ep.calls[0].body.elapsed_ms;
    expect(Number.isInteger(ms)).toBe(true);
    expect(ms).toBeGreaterThanOrEqual(10000);
    expect(ms).toBeLessThan(25000);
  });

  test('sent in under 3 s: the page shows "sending" and waits until 3 s have passed, so the shop never drops a real person', async ({ page }) => {
    const ep = await fakeEndpoint(page);
    await serveBuildAndPause(page, 'dat-ban.html');
    await fillBooking(page, { date: '2026-12-02' });
    await submit(page, FORMS.booking);
    await expect(panel(page).text).toHaveText(SAY.sending);
    await page.waitForTimeout(300);
    expect(ep.hits).toEqual([]);
    await page.clock.runFor(1000);
    await page.waitForTimeout(200);
    expect(ep.hits).toEqual([]); // still under 3 s
    await page.clock.runFor(2500);
    await expect(panel(page).title).toHaveText('Em nhận được rồi!');
    expect(ep.calls).toHaveLength(1);
    expect(ep.calls[0].body.elapsed_ms).toBeGreaterThanOrEqual(3000);
    expect(ep.calls[0].body.elapsed_ms).toBeLessThan(3600);
  });

  test('"Sửa lại" while waiting for the 3 s: nothing is sent', async ({ page }) => {
    const ep = await fakeEndpoint(page);
    await serveBuildAndPause(page, 'dat-ban.html');
    await fillBooking(page, { date: '2026-12-02' });
    await submit(page, FORMS.booking);
    await page.getByRole('button', { name: 'Sửa lại' }).click();
    await page.clock.runFor(5000);
    await page.waitForTimeout(300);
    expect(ep.hits).toEqual([]);
  });

  test('a page left open for more than a day sends the endpoint maximum, 86,400,000', async ({ page }) => {
    const ep = await fakeEndpoint(page);
    await open(page, full.dir, 'dat-ban.html');
    await page.clock.fastForward('25:00:00');
    await fillBooking(page, { date: await isoDay(page, 1) });
    await submit(page, FORMS.booking);
    await settled(page);
    expect(ep.calls[0].body.elapsed_ms).toBe(86400000);
  });

  /** Opens the page with the clock paused at 08:00 Vietnam time on 1 Dec 2026 (time only moves when the test says). */
  async function serveBuildAndPause(page, file) {
    await serveBuild(page, full.dir);
    await page.clock.install({ time: new Date('2026-12-01T00:59:59Z') });
    await page.clock.pauseAt(new Date('2026-12-01T01:00:00Z'));
    await page.goto(file);
  }
});

// ---------------------------------------------------------------------------------------------------------------
test.describe('Answers (equivalence classes): each one shows the right screen, never a raw code', () => {
  const refused = (refusal) => ({ status: 422, json: { state: 'refused', refusal } });
  const cases = [
    ['200 submitted', { status: 200, json: { state: 'submitted', replayed: false } }, 'sent'],
    ['200 submitted, replayed', { status: 200, json: { state: 'submitted', replayed: true } }, 'sent'],
    ['200 with an unexpected body', { status: 200, raw: '<html>ok</html>', contentType: 'text/html' }, SAY.refused],
    ['200 with another JSON shape', { status: 200, json: { ok: true } }, SAY.refused],
    ['400 invalid_field', { status: 400, json: { error: 'invalid_field', field: 'phone' } }, SAY.refused],
    ['400 invalid_request', { status: 400, json: { error: 'invalid_request' } }, SAY.refused],
    ['400 invalid_json', { status: 400, json: { error: 'invalid_json' } }, SAY.refused],
    // The real endpoint sends this 403 without CORS headers, so a browser reports it to the page as a network failure
    // (the abort cases below). A fulfilled route skips the CORS check, so here the page sees the status itself.
    ['403 origin_not_allowed', { status: 403, json: { error: 'origin_not_allowed' }, cors: false }, SAY.refused],
    ['405 method_not_allowed', { status: 405, json: { error: 'method_not_allowed' } }, SAY.refused],
    ['413 body_too_large', { status: 413, json: { error: 'body_too_large' } }, SAY.refused],
    ['415 unsupported_media_type', { status: 415, json: { error: 'unsupported_media_type' } }, SAY.refused],
    ['422 time_outside_hours', refused('time_outside_hours'), SAY.hours],
    ['422 too_many_open_requests', refused('too_many_open_requests'), SAY.open],
    ...['store_unknown', 'kind_not_offered', 'name_invalid', 'phone_invalid', 'party_size_invalid', 'time_invalid', 'subject_invalid', 'note_invalid', 'request_conflict'].map((r) => [
      `422 ${r}`,
      refused(r),
      SAY.refused,
    ]),
    ['422 with an unknown refusal', refused('something_new'), SAY.refused],
    ['429 rate_limited with Retry-After', { status: 429, json: { state: 'refused', refusal: 'rate_limited' }, headers: { 'retry-after': '1800' } }, SAY.busy],
    ['500 not_configured', { status: 500, json: { error: 'not_configured' } }, SAY.refused],
    ['502 unexpected_answer', { status: 502, json: { error: 'unexpected_answer' } }, SAY.refused],
    ['503 backend_unavailable', { status: 503, raw: 'Service Unavailable', contentType: 'text/plain' }, SAY.refused],
    ['network failure', { abort: 'internetdisconnected' }, SAY.offline],
    ['connection refused', { abort: 'connectionrefused' }, SAY.offline],
  ];
  for (const [label, answer, expected] of cases) {
    test(label, async ({ page }) => {
      const ep = await fakeEndpoint(page, () => answer);
      await open(page, full.dir, 'dat-ban.html');
      await fillBooking(page);
      await minFill(page);
      await submit(page, FORMS.booking);
      await settled(page);
      const p = panel(page);
      if (expected === 'sent') {
        await expect(p.title).toHaveText('Em nhận được rồi!');
        await expect(p.text).toHaveText(SAY.sent);
        await expect(p.root).toHaveClass(/confirm--sent/);
      } else {
        await expect(p.title).toHaveText(FORMS.booking.done);
        await expect(p.text).toHaveText(expected);
        await expect(p.root).not.toHaveClass(/confirm--sent/);
        // the copy-to-Zalo way out is still there
        await expect(p.summary).toContainText('Tên: Lan');
        await expect(p.root.locator('a[href="https://zalo.me/0393062124"]')).toHaveCount(1);
        await expect(p.root.getByRole('button', { name: 'Sao chép nội dung' })).toBeVisible();
      }
      const said = `${await p.title.innerText()}\n${await p.text.innerText()}`;
      expect(said).not.toMatch(/\d|_|error|refus|state|invalid|limit/i); // no status codes, no snake_case codes, no JSON words
      expect(ep.calls).toHaveLength(1);
    });
  }

  test('no answer within 15 s counts as a network failure', async ({ page }) => {
    const ep = await fakeEndpoint(page, () => ({ hang: true }));
    await open(page, full.dir, 'dat-ban.html');
    await fillBooking(page);
    await minFill(page);
    await submit(page, FORMS.booking);
    await expect.poll(() => ep.calls.length).toBe(1);
    await expect(panel(page).text).toHaveText(SAY.sending);
    await page.clock.fastForward(16000);
    await expect(panel(page).text).toHaveText(SAY.offline);
    for (const r of ep.hanging) await r.abort().catch(() => {});
  });

  test('a late answer for an older try never overwrites the newer screen', async ({ page }) => {
    const ep = await fakeEndpoint(page, (b, n) => (n === 1 ? { hang: true } : { status: 422, json: { state: 'refused', refusal: 'time_outside_hours' } }));
    await open(page, full.dir, 'dat-ban.html');
    await fillBooking(page);
    await minFill(page);
    await submit(page, FORMS.booking);
    await expect.poll(() => ep.calls.length).toBe(1);
    await page.getByRole('button', { name: 'Sửa lại' }).click();
    await page.locator('#booking-time').fill('20:00');
    await submit(page, FORMS.booking);
    await expect(panel(page).text).toHaveText(SAY.hours);
    // the first request now answers "submitted": the screen must stay on the second try's answer
    await ep.hanging[0].fulfill({ status: 200, headers: { 'access-control-allow-origin': 'http://localhost:4173' }, contentType: 'application/json', body: '{"state":"submitted","replayed":false}' });
    await page.waitForTimeout(300);
    await expect(panel(page).text).toHaveText(SAY.hours);
    await expect(panel(page).title).toHaveText(FORMS.booking.done);
  });

  test('the result is announced: the status line is a polite live region', async ({ page }) => {
    await page.goto('dat-ban.html');
    await expect(page.locator('[data-confirm-text]')).toHaveAttribute('aria-live', 'polite');
  });
});

// ---------------------------------------------------------------------------------------------------------------
test.describe('Security', () => {
  for (const f of Object.values(FORMS)) {
    test(`honeypot filled (bot) on ${f.file}: the same screen as an unsent form and no request at all`, async ({ page }) => {
      const ep = await fakeEndpoint(page);
      await open(page, full.dir, f.file);
      await f.fill(page);
      await page.locator(`form[data-form="${f.form}"] input[name="website"]`).evaluate((i) => (i.value = 'http://spam.example'));
      await minFill(page);
      await submit(page, f);
      await expect(panel(page).root).toBeVisible();
      await expect(panel(page).title).toHaveText(f.done);
      await expect(panel(page).text).toHaveText(SAY.notSent);
      await page.clock.fastForward(20000);
      await page.waitForTimeout(200);
      expect(ep.hits).toEqual([]);
    });
  }

  test('the request: POST to exactly the endpoint URL, JSON, credentials omitted, no referrer, no keys, no personal data in the URL', async ({ page, context }) => {
    await context.addCookies([{ name: 'sid', value: 'should-not-be-sent', domain: 'api.example.test', path: '/', secure: true, sameSite: 'None' }]);
    await spyFetch(page);
    const ep = await fakeEndpoint(page);
    await open(page, full.dir, 'dat-ban.html');
    await fillBooking(page, { name: 'Lan Anh', phone: '0912 345 678' });
    await minFill(page);
    await submit(page, FORMS.booking);
    await settled(page);

    const [init] = await page.evaluate(() => window.__fetchCalls);
    expect(init).toMatchObject({ url: ENDPOINT, method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', redirect: 'error', hasSignal: true });
    expect(Object.keys(init.headers)).toEqual(['Content-Type']); // no apikey, no Authorization

    const call = ep.calls[0];
    expect(call.method).toBe('POST');
    expect(call.url).toBe(ENDPOINT);
    expect(new URL(call.url).search).toBe('');
    for (const pii of ['Lan', '0912', 'Anh']) expect(decodeURIComponent(call.url)).not.toContain(pii);
    expect(call.headers['content-type']).toBe('application/json');
    for (const h of ['cookie', 'referer', 'authorization', 'apikey', 'x-client-info']) expect(call.headers, h).not.toHaveProperty(h);
    expect(call.headers.origin).toBe('http://localhost:4173');
  });

  test('the configured build allows exactly the endpoint origin, and the real call is not blocked (no CSP errors)', async ({ page }) => {
    const errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await fakeEndpoint(page);
    await open(page, full.dir, 'dat-ban.html');
    const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
    expect(csp).toContain(`connect-src 'self' ${ORIGIN};`);
    await fillBooking(page);
    await minFill(page);
    await submit(page, FORMS.booking);
    await expect(panel(page).title).toHaveText('Em nhận được rồi!');
    expect(errors).toEqual([]);
  });

  test('a tampered config on the committed site (CSP connect-src \'self\') cannot send anywhere: the CSP blocks it', async ({ page }) => {
    const ep = await fakeEndpoint(page);
    await page.addInitScript(() => {
      window.__violations = [];
      document.addEventListener('securitypolicyviolation', (e) => window.__violations.push(e.violatedDirective + ' ' + e.blockedURI));
    });
    await page.route(`**${BASE_PATH}dat-ban.html`, async (route) => {
      const res = await route.fetch();
      const body = (await res.text()).replace('"endpoint":null,"store":null', `"endpoint":"${ENDPOINT}","store":"${STORE}"`);
      expect(body).toContain(`"endpoint":"${ENDPOINT}"`);
      return route.fulfill({ response: res, body });
    });
    await page.clock.install();
    await page.goto('dat-ban.html');
    await fillBooking(page);
    await minFill(page);
    await submit(page, FORMS.booking);
    await expect(panel(page).text).toHaveText(SAY.offline);
    expect(await page.evaluate(() => window.__violations)).toEqual([`connect-src ${ENDPOINT}`]);
    expect(ep.hits).toEqual([]);
  });

  const hostile = [
    ['422 with markup as the refusal', { status: 422, json: { state: 'refused', refusal: '<img src=x onerror="window.__pwned=1">' } }],
    ['400 with a script as the field', { status: 400, json: { error: 'invalid_field', field: '<script>window.__pwned=2</script>' } }],
    ['200 with an HTML body', { status: 200, raw: '<img src=x onerror="window.__pwned=3">', contentType: 'text/html' }],
    ['200 with markup in the state', { status: 200, json: { state: '<b>submitted</b>' } }],
  ];
  for (const [label, answer] of hostile) {
    test(`server text is never put in the page (${label})`, async ({ page }) => {
      await fakeEndpoint(page, () => answer);
      await open(page, full.dir, 'dat-ban.html');
      await fillBooking(page);
      await minFill(page);
      await submit(page, FORMS.booking);
      await settled(page);
      await expect(panel(page).text).toHaveText(SAY.refused);
      await expect(page.locator('main img[src="x"], [data-confirm] script, [data-confirm] b')).toHaveCount(0);
      expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
    });
  }

  test('site.js has no HTML sinks or dynamic code (innerHTML, insertAdjacentHTML, document.write, eval, new Function)', async () => {
    const js = await readFile(path.join(root, 'src', 'js', 'site.js'), 'utf8');
    expect(js).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\s*\(|new Function|setTimeout\(\s*['"]/);
  });

  test('nothing is kept in the browser after a send: no cookies set by the page, no storage', async ({ page, context }) => {
    await fakeEndpoint(page);
    await open(page, full.dir, 'dat-ban.html');
    await fillBooking(page);
    await minFill(page);
    await submit(page, FORMS.booking);
    await settled(page);
    expect(await context.cookies()).toEqual([]);
    expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
  });
});
