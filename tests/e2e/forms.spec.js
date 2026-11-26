import { test, expect, isoDay } from './fixtures.js';

/*
 * Forms: booking (dat-ban.html), workshop registration (su-kien.html), job application (tuyen-dung.html).
 * Techniques: equivalence partitions, boundary value analysis (phone 9/10/11 digits, guests 0/1/20/21, dates, opening hours),
 * negative / hostile input (HTML, script, SQL-looking text), state transition (form -> confirmation -> back),
 * and "no network request while forms.endpoint is null".
 */

const submitBooking = (page) => page.getByRole('button', { name: 'Gửi yêu cầu giữ chỗ' }).click();
const errorOf = (page, field) => page.locator(`[data-field="${field}"] .field__error`);

async function fillBooking(page, o = {}) {
  const v = { name: 'Lan', phone: '0912 345 678', date: await isoDay(page, 1), time: '19:30', guests: '4', note: '', ...o };
  await page.locator('#booking-name').fill(v.name);
  await page.locator('#booking-phone').fill(v.phone);
  await page.locator('#booking-date').fill(v.date);
  await page.locator('#booking-time').fill(v.time);
  await page.locator('#booking-guests').fill(v.guests);
  if (v.note) await page.locator('#booking-note').fill(v.note);
  return v;
}

/** Real mouse click in the middle of a radio/checkbox chip (the native input sits invisibly on top of its label). */
async function clickChip(page, text) {
  const label = page.locator('label.chip-input', { hasText: text });
  await label.scrollIntoViewIfNeeded();
  const box = await label.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

/** Records every request made after this call (fonts and CSS are already loaded by then). */
async function recordRequests(page) {
  await page.waitForLoadState('networkidle');
  const reqs = [];
  page.on('request', (r) => reqs.push(`${r.method()} ${r.url()}`));
  return reqs;
}

test.describe('Booking form: happy path and "no data leaves the browser"', () => {
  test('valid submit shows the confirmation, a neat summary, a Zalo button, and sends NO network request', async ({ page, problems }) => {
    await page.goto('dat-ban.html');
    const reqs = await recordRequests(page);
    const v = await fillBooking(page, { note: 'Sinh nhật, cần ổ cắm' });
    await submitBooking(page);

    const confirm = page.locator('[data-confirm]');
    await expect(confirm).toBeVisible();
    await expect(confirm).toBeFocused();
    await expect(page.locator('form[data-form="booking"]')).toBeHidden();
    await expect(confirm.getByRole('heading')).toHaveText('Yêu cầu giữ chỗ của bạn đã sẵn sàng');
    await expect(confirm).toContainText('Em chưa gửi gì đi đâu cả');

    const summary = await confirm.locator('[data-confirm-summary]').textContent();
    const [y, m, d] = v.date.split('-');
    expect(summary.split('\n')).toEqual([
      'Xô Cafe ơi, mình muốn giữ chỗ:',
      'Tên: Lan',
      'Số điện thoại: 0912 345 678',
      `Ngày: ${d}/${m}/${y}`,
      'Giờ: 19:30',
      'Số người: 4',
      'Khu vực: Góc sofa',
      'Ghi chú: Sinh nhật, cần ổ cắm',
    ]);

    const zalo = confirm.getByRole('link', { name: 'Mở trong Zalo' });
    await expect(zalo).toHaveAttribute('href', 'https://zalo.me/s/3066460489921042826/');
    await expect(zalo).toHaveAttribute('target', '_blank');

    await page.waitForTimeout(400);
    expect(reqs).toEqual([]); // nothing sent anywhere
    expect(problems).toEqual([]);
  });

  test('"Sao chép nội dung" copies exactly the summary text', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('dat-ban.html');
    await fillBooking(page, { name: 'Nguyễn Thị Bích' });
    await submitBooking(page);
    const shown = await page.locator('[data-confirm-summary]').textContent();
    await page.getByRole('button', { name: 'Sao chép nội dung' }).click();
    await expect(page.locator('[data-copy-status]')).toContainText('Đã sao chép');
    const clip = (await page.evaluate(() => navigator.clipboard.readText())).split('\r\n').join('\n'); // Windows clipboards use CRLF
    expect(clip).toBe(shown);
    expect(shown).toContain('Tên: Nguyễn Thị Bích');
  });

  test('"Sửa lại" returns to the form with the typed values kept', async ({ page }) => {
    await page.goto('dat-ban.html');
    await fillBooking(page, { name: 'Minh Anh' });
    await submitBooking(page);
    await page.getByRole('button', { name: 'Sửa lại' }).click();
    await expect(page.locator('form[data-form="booking"]')).toBeVisible();
    await expect(page.locator('[data-confirm]')).toBeHidden();
    await expect(page.locator('#booking-name')).toHaveValue('Minh Anh');
    await expect(page.locator('#booking-name')).toBeFocused();
  });

  test('keyboard only: type, Tab through the fields, press Enter to submit', async ({ page }) => {
    await page.goto('dat-ban.html');
    await page.locator('#booking-name').focus();
    await page.keyboard.type('Hạnh');
    await page.keyboard.press('Tab');
    await page.keyboard.type('0987654321');
    await page.locator('#booking-date').fill(await isoDay(page, 2));
    await page.locator('#booking-time').fill('08:15');
    await page.locator('#booking-guests').fill('2');
    await page.locator('#booking-guests').press('Enter'); // implicit submission
    await expect(page.locator('[data-confirm]')).toBeVisible();
    await expect(page.locator('[data-confirm-summary]')).toContainText('Số điện thoại: 0987 654 321');
  });

  test('area choice is carried into the summary', async ({ page }) => {
    await page.goto('dat-ban.html');
    await fillBooking(page);
    await clickChip(page, 'Tầng 2 yên tĩnh'); // a real mouse click on the visible chip
    await submitBooking(page);
    await expect(page.locator('[data-confirm-summary]')).toContainText('Khu vực: Tầng 2 yên tĩnh');
  });
});

test.describe('Booking form: required fields (each one empty)', () => {
  const cases = [
    ['name', '#booking-name', 'Bạn cho em xin tên nhé.'],
    ['phone', '#booking-phone', 'Bạn cho em xin số điện thoại hoặc Zalo để em xác nhận nhé.'],
    ['date', '#booking-date', 'Bạn chọn ngày giúp em nhé.'],
    ['time', '#booking-time', 'Bạn chọn giờ giúp em nhé.'],
    ['guests', '#booking-guests', 'Bạn cho em biết số người nhé.'],
  ];
  for (const [field, sel, message] of cases) {
    test(`empty ${field} -> "${message}"`, async ({ page }) => {
      await page.goto('dat-ban.html');
      const reqs = await recordRequests(page);
      await fillBooking(page);
      await page.locator(sel).fill('');
      await submitBooking(page);
      await expect(errorOf(page, field)).toHaveText(message);
      await expect(page.locator(sel)).toHaveAttribute('aria-invalid', 'true');
      await expect(page.locator(sel)).toHaveAttribute('aria-describedby', `booking-${field}-error`);
      await expect(page.locator(sel)).toBeFocused();
      await expect(page.locator('.form__summary')).toHaveText('Em thấy 1 chỗ cần sửa, bạn xem giúp em nhé.');
      await expect(page.locator('[data-confirm]')).toBeHidden();
      // the other fields stay clean
      await expect(page.locator('.has-error')).toHaveCount(1);
      // fixing the field clears its error while typing
      await fillBooking(page);
      await expect(errorOf(page, field)).toBeHidden();
      expect(reqs).toEqual([]);
    });
  }

  test('all empty -> five errors, summary counts them, nothing sent', async ({ page }) => {
    await page.goto('dat-ban.html');
    const reqs = await recordRequests(page);
    await submitBooking(page);
    await expect(page.locator('.has-error')).toHaveCount(5);
    await expect(page.locator('.form__summary')).toHaveText('Em thấy 5 chỗ cần sửa, bạn xem giúp em nhé.');
    await expect(page.locator('#booking-name')).toBeFocused();
    expect(reqs).toEqual([]);
  });

  test('whitespace-only name is rejected', async ({ page }) => {
    await page.goto('dat-ban.html');
    await fillBooking(page, { name: '     ' });
    await submitBooking(page);
    await expect(errorOf(page, 'name')).toHaveText('Bạn cho em xin tên nhé.');
  });

  test('name with no letters and 1-character names are rejected; 2 letters pass (boundary)', async ({ page }) => {
    await page.goto('dat-ban.html');
    await fillBooking(page, { name: '12345' });
    await submitBooking(page);
    await expect(errorOf(page, 'name')).toHaveText('Tên của bạn nên có chữ cái nhé.');
    await fillBooking(page, { name: 'A' });
    await submitBooking(page);
    await expect(errorOf(page, 'name')).toContainText('từ 2 ký tự');
    await fillBooking(page, { name: 'An' });
    await submitBooking(page);
    await expect(page.locator('[data-confirm]')).toBeVisible();
  });
});

test.describe('Booking form: boundary values', () => {
  const phoneCases = [
    ['9 digits (just below)', '091234567', false],
    ['10 digits (valid)', '0912345678', true],
    ['11 digits (just above)', '09123456789', false],
    ['with spaces', '0912 345 678', true],
    ['with dashes', '0912-345-678', true],
    ['+84 prefix', '+84912345678', true],
    ['84 prefix', '84912345678', true],
    ['does not start with 0', '1912345678', false],
    ['letters inside', '09123abc78', false],
    ['only letters', 'abcdefghij', false],
  ];
  for (const [label, phone, ok] of phoneCases) {
    test(`phone ${label}: ${phone} -> ${ok ? 'accepted' : 'rejected'}`, async ({ page }) => {
      await page.goto('dat-ban.html');
      await fillBooking(page, { phone });
      await submitBooking(page);
      if (ok) {
        await expect(page.locator('[data-confirm]')).toBeVisible();
      } else {
        await expect(errorOf(page, 'phone')).toContainText('Số điện thoại chưa đúng');
        await expect(page.locator('[data-confirm]')).toBeHidden();
      }
    });
  }

  const guestCases = [
    ['0 (below minimum)', '0', 'Số người ít nhất là 1.'],
    ['1 (minimum)', '1', null],
    ['20 (maximum)', '20', null],
    ['21 (above maximum)', '21', 'tối đa 20 người'],
    ['negative', '-3', 'Số người ít nhất là 1.'],
    ['decimal', '2.5', 'Số người cần là số nguyên.'],
    ['huge', '999999', 'tối đa 20 người'],
  ];
  for (const [label, guests, error] of guestCases) {
    test(`guests ${label}`, async ({ page }) => {
      await page.goto('dat-ban.html');
      await fillBooking(page, { guests });
      await submitBooking(page);
      if (error) await expect(errorOf(page, 'guests')).toContainText(error);
      else await expect(page.locator('[data-confirm]')).toBeVisible();
    });
  }

  test('date: yesterday rejected, today and +90 days accepted, +91 days rejected', async ({ page }) => {
    await page.goto('dat-ban.html');
    await fillBooking(page, { date: await isoDay(page, -1) });
    await submitBooking(page);
    await expect(errorOf(page, 'date')).toContainText('đã qua');

    await fillBooking(page, { date: await isoDay(page, 91) });
    await submitBooking(page);
    await expect(errorOf(page, 'date')).toContainText('90 ngày');

    await fillBooking(page, { date: await isoDay(page, 90) });
    await submitBooking(page);
    await expect(page.locator('[data-confirm]')).toBeVisible();
  });

  test('date: today is accepted with a later time and rejected with a time that already passed', async ({ page }) => {
    // Freeze the browser clock at 10:00 (Vietnam time) so the test is deterministic.
    await page.clock.setFixedTime(new Date('2026-12-01T03:00:00Z'));
    await page.goto('dat-ban.html');
    expect(await isoDay(page, 0)).toBe('2026-12-01');
    await fillBooking(page, { date: '2026-12-01', time: '09:59' });
    await submitBooking(page);
    await expect(errorOf(page, 'time')).toContainText('đã qua');
    await fillBooking(page, { date: '2026-12-01', time: '10:00' }); // exactly now: accepted (boundary)
    await submitBooking(page);
    await expect(page.locator('[data-confirm]')).toBeVisible();
  });

  const timeCases = [
    ['06:59 (one minute before opening)', '06:59', false],
    ['07:00 (opening)', '07:00', true],
    ['23:00 (closing)', '23:00', true],
    ['23:01 (one minute after closing)', '23:01', false],
    ['00:00 (midnight)', '00:00', false],
    ['12:00 (noon)', '12:00', true],
  ];
  for (const [label, time, ok] of timeCases) {
    test(`time ${label}`, async ({ page }) => {
      await page.goto('dat-ban.html');
      await fillBooking(page, { time });
      await submitBooking(page);
      if (ok) await expect(page.locator('[data-confirm]')).toBeVisible();
      else await expect(errorOf(page, 'time')).toContainText('07:00–23:00');
    });
  }

  test('note longer than 300 characters is rejected or cut, never accepted as is', async ({ page }) => {
    await page.goto('dat-ban.html');
    await fillBooking(page, { note: 'x'.repeat(301) });
    await submitBooking(page);
    const confirmVisible = await page.locator('[data-confirm]').isVisible();
    if (confirmVisible) {
      const text = await page.locator('[data-confirm-summary]').textContent();
      expect(text.split('Ghi chú: ')[1].length).toBeLessThanOrEqual(300);
    } else {
      await expect(errorOf(page, 'note')).toContainText('300');
    }
  });
});

test.describe('Hostile input is shown as text and never executed', () => {
  const payloads = [
    '<img src=x onerror="window.__pwned=1">Lan',
    '<script>window.__pwned=2</script>Lan',
    '"><svg onload=window.__pwned=3>Lan',
    "'; DROP TABLE users; --",
    '{{constructor.constructor("window.__pwned=4")()}} Lan',
    'javascript:window.__pwned=5 Lan',
  ];
  for (const payload of payloads) {
    test(`booking name/note: ${payload.slice(0, 40)}`, async ({ page }) => {
      await page.goto('dat-ban.html');
      const scriptsBefore = await page.locator('script').count();
      await fillBooking(page, { name: payload, note: payload });
      await submitBooking(page);
      const summary = page.locator('[data-confirm-summary]');
      await expect(summary).toBeVisible();
      await expect(summary).toContainText(payload.replace(/\s+/g, ' ').trim());
      expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
      await expect(page.locator('[data-confirm] img, [data-confirm] svg[onload], [data-confirm] script')).toHaveCount(0);
      await expect(page.locator('main img[src="x"]')).toHaveCount(0);
      expect(await page.locator('script').count()).toBe(scriptsBefore);
    });
  }

  test('job application "about" and workshop name are inert too', async ({ page }) => {
    await page.goto('tuyen-dung.html');
    await page.locator('#job-name').fill('<b onmouseover=window.__pwned=9>Tâm</b>');
    await page.locator('#job-phone').fill('0912345678');
    await page.locator('#job-about').fill('<iframe src="javascript:window.__pwned=8"></iframe>');
    await page.getByRole('button', { name: 'Gửi hồ sơ' }).click();
    await expect(page.locator('[data-confirm-summary]')).toContainText('<b onmouseover=window.__pwned=9>Tâm</b>');
    await expect(page.locator('main iframe, main b')).toHaveCount(0);
    expect(await page.evaluate(() => window.__pwned)).toBeUndefined();

    await page.goto('su-kien.html');
    await page.locator('#workshop-name').fill('<img src=x onerror=window.__pwned=7>');
    await page.locator('#workshop-phone').fill('0912345678');
    await page.locator('#workshop-guests').fill('1');
    await page.getByRole('button', { name: 'Gửi đăng ký' }).click();
    await expect(page.locator('main img[src="x"]')).toHaveCount(0);
    expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
  });

  test('the Content-Security-Policy really blocks an injected inline script', async ({ page }) => {
    await page.goto('index.html');
    const result = await page.evaluate(
      () =>
        new Promise((resolve) => {
          document.addEventListener('securitypolicyviolation', (e) => resolve(`blocked: ${e.violatedDirective}`));
          const s = document.createElement('script');
          s.textContent = 'window.__csp_bypass = true';
          document.head.append(s);
          setTimeout(() => resolve(window.__csp_bypass ? 'EXECUTED' : 'not executed'), 500);
        }),
    );
    expect(result).toMatch(/blocked: script-src/);
    expect(await page.evaluate(() => window.__csp_bypass)).toBeUndefined();
  });
});

test.describe('Workshop registration form', () => {
  test('valid submit -> confirmation with the chosen session; no request sent', async ({ page, problems }) => {
    await page.goto('su-kien.html');
    const reqs = await recordRequests(page);
    await page.locator('#workshop-session').selectOption('pha-phin');
    await page.locator('#workshop-name').fill('Trần Văn Bình');
    await page.locator('#workshop-phone').fill('0931 222 333');
    await page.locator('#workshop-guests').fill('2');
    await page.getByRole('button', { name: 'Gửi đăng ký' }).click();
    await expect(page.locator('[data-confirm]')).toBeVisible();
    const lines = (await page.locator('[data-confirm-summary]').textContent()).split('\n');
    expect(lines[0]).toBe('Xô Cafe ơi, mình muốn đăng ký workshop:');
    expect(lines).toContain('Buổi: Pha phin tại nhà cho người mới · [NGÀY]');
    expect(lines).toContain('Tên: Trần Văn Bình');
    expect(lines).toContain('Số người: 2');
    await page.waitForTimeout(300);
    expect(reqs).toEqual([]);
    expect(problems).toEqual([]);
  });

  for (const [label, name, phone, guests, field, message] of [
    ['empty name', '', '0912345678', '1', 'name', 'Bạn cho em xin tên nhé.'],
    ['bad phone (9 digits)', 'Bình', '091234567', '1', 'phone', 'Số điện thoại chưa đúng'],
    ['guests 0', 'Bình', '0912345678', '0', 'guests', 'ít nhất là 1'],
    ['guests 11 (max is 10)', 'Bình', '0912345678', '11', 'guests', 'tối đa 10 người'],
    ['guests empty', 'Bình', '0912345678', '', 'guests', 'Bạn cho em biết số người nhé.'],
  ]) {
    test(`rejects ${label}`, async ({ page }) => {
      await page.goto('su-kien.html');
      await page.locator('#workshop-name').fill(name);
      await page.locator('#workshop-phone').fill(phone);
      await page.locator('#workshop-guests').fill(guests);
      await page.getByRole('button', { name: 'Gửi đăng ký' }).click();
      await expect(errorOf(page, field)).toContainText(message);
      await expect(page.locator('[data-confirm]')).toBeHidden();
    });
  }

  test('guests 10 is accepted (upper boundary)', async ({ page }) => {
    await page.goto('su-kien.html');
    await page.locator('#workshop-name').fill('Bình');
    await page.locator('#workshop-phone').fill('0912345678');
    await page.locator('#workshop-guests').fill('10');
    await page.getByRole('button', { name: 'Gửi đăng ký' }).click();
    await expect(page.locator('[data-confirm]')).toBeVisible();
  });
});

test.describe('Job application form', () => {
  test('valid submit -> confirmation lists position and shifts', async ({ page }) => {
    await page.goto('tuyen-dung.html');
    const reqs = await recordRequests(page);
    await page.locator('#job-name').fill('Phạm Hoài Nam');
    await page.locator('#job-phone').fill('0977123456');
    await clickChip(page, 'Phục vụ');
    await clickChip(page, 'Chiều');
    await page.locator('#job-about').fill('Làm cà phê 2 năm.');
    await page.getByRole('button', { name: 'Gửi hồ sơ' }).click();
    await expect(page.locator('[data-confirm]')).toBeVisible();
    const lines = (await page.locator('[data-confirm-summary]').textContent()).split('\n');
    expect(lines).toEqual([
      'Xô Cafe ơi, mình muốn ứng tuyển:',
      'Họ và tên: Phạm Hoài Nam',
      'Số điện thoại: 0977 123 456',
      'Vị trí: Phục vụ',
      'Ca có thể làm: Sáng, Chiều',
      'Giới thiệu: Làm cà phê 2 năm.',
    ]);
    await page.waitForTimeout(300);
    expect(reqs).toEqual([]);
  });

  test('no shift chosen -> error; empty name -> error', async ({ page }) => {
    await page.goto('tuyen-dung.html');
    await page.locator('#job-name').fill('');
    await page.locator('#job-phone').fill('0977123456');
    await page.locator('input[name="shifts"]:checked').uncheck({ force: true });
    await page.getByRole('button', { name: 'Gửi hồ sơ' }).click();
    await expect(errorOf(page, 'name')).toHaveText('Bạn cho em xin tên nhé.');
    await expect(errorOf(page, 'shifts')).toHaveText('Bạn chọn ít nhất một ca giúp em nhé.');
    await expect(page.locator('.form__summary')).toHaveText('Em thấy 2 chỗ cần sửa, bạn xem giúp em nhé.');
  });

  test('about longer than 500 characters is rejected or cut', async ({ page }) => {
    await page.goto('tuyen-dung.html');
    await page.locator('#job-name').fill('Nam');
    await page.locator('#job-phone').fill('0977123456');
    await page.locator('#job-about').fill('y'.repeat(501));
    await page.getByRole('button', { name: 'Gửi hồ sơ' }).click();
    if (await page.locator('[data-confirm]').isVisible()) {
      const text = await page.locator('[data-confirm-summary]').textContent();
      expect(text.split('Giới thiệu: ')[1].length).toBeLessThanOrEqual(500);
    } else {
      await expect(errorOf(page, 'about')).toContainText('500');
    }
  });
});

test.describe('Pluggable endpoint (forms.endpoint) - simulated by rewriting the page config', () => {
  const API = 'https://api.example.test/forms';

  async function withEndpoint(page, status = 200) {
    const posts = [];
    await page.route('**/dat-ban.html', async (route) => {
      const res = await route.fetch();
      let body = await res.text();
      body = body.replace('"endpoint":null', `"endpoint":"${API}"`).replace('connect-src &#39;self&#39;', 'connect-src &#39;self&#39; https://api.example.test');
      await route.fulfill({ response: res, body });
    });
    await page.route(`${API}**`, async (route) => {
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST, OPTIONS' };
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      posts.push({ method: route.request().method(), type: route.request().headers()['content-type'], body: route.request().postDataJSON() });
      return route.fulfill({ status, headers, contentType: 'application/json', body: '{"ok":true}' });
    });
    return posts;
  }

  test('when set, a valid submit POSTs JSON once and shows "Em nhận được rồi!"', async ({ page }) => {
    const posts = await withEndpoint(page);
    await page.goto('dat-ban.html');
    await fillBooking(page, { name: 'Lan' });
    await submitBooking(page);
    await expect(page.locator('[data-confirm] h3')).toHaveText('Em nhận được rồi!');
    expect(posts).toHaveLength(1);
    expect(posts[0].method).toBe('POST');
    expect(posts[0].type).toContain('application/json');
    expect(posts[0].body.form).toBe('booking');
    expect(posts[0].body.fields.name).toBe('Lan');
    expect(posts[0].body.fields.guests).toBe('4');
    expect(posts[0].body.submittedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  test('invalid input never reaches the endpoint', async ({ page }) => {
    const posts = await withEndpoint(page);
    await page.goto('dat-ban.html');
    await fillBooking(page, { phone: '123' });
    await submitBooking(page);
    await expect(errorOf(page, 'phone')).toBeVisible();
    await page.waitForTimeout(300);
    expect(posts).toHaveLength(0);
  });

  test('server error -> friendly fallback to copy and Zalo, summary still available', async ({ page }) => {
    await withEndpoint(page, 500);
    await page.goto('dat-ban.html');
    await fillBooking(page);
    await submitBooking(page);
    await expect(page.locator('[data-confirm-text]')).toContainText('Em chưa gửi được yêu cầu này');
    await expect(page.locator('[data-confirm-summary]')).toContainText('Tên: Lan');
  });

  test('honeypot filled (bot) -> same screen, but nothing is posted', async ({ page }) => {
    const posts = await withEndpoint(page);
    await page.goto('dat-ban.html');
    await fillBooking(page);
    await page.locator('input[name="website"]').evaluate((i) => (i.value = 'http://spam.example'));
    await submitBooking(page);
    await expect(page.locator('[data-confirm]')).toBeVisible();
    await page.waitForTimeout(300);
    expect(posts).toHaveLength(0);
  });
});

test.describe('Forms on a phone (360px)', () => {
  test.use({ viewport: { width: 360, height: 780 }, hasTouch: true });

  test('booking form works, errors are visible, no horizontal scroll', async ({ page }) => {
    await page.goto('dat-ban.html');
    await submitBooking(page);
    await expect(page.locator('.has-error')).toHaveCount(5);
    await expect(errorOf(page, 'name')).toBeInViewport();
    await fillBooking(page);
    await submitBooking(page);
    await expect(page.locator('[data-confirm]')).toBeVisible();
    const m = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(m[0]).toBeLessThanOrEqual(m[1]);
    for (const b of await page.locator('[data-confirm] .btn').all()) {
      expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(44);
    }
  });
});
