import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { test, expect, TWINS } from './fixtures.js';
import { buildWith, removeBuild, serveBuild } from './endpoint-helpers.js';
import { hoursRange, mapsUrl, phoneDigits, sprite, icon } from '../../src/templates/lib.mjs';

/*
 * Truth: a fact the shop has not given is null in data/site.json, and its line, its button and its search entry are not
 * there; nobody sees a hole. ISTQB techniques: a decision table with one rule per fact (given / null) and the rule where
 * everything is missing, equivalence partitions of the links, security (what the build refuses as a link).
 */

const files = async (dir) => [...(await readdir(dir)), ...(await readdir(path.join(dir, 'en'))).map((f) => `en/${f}`)].filter((f) => f.endsWith('.html'));
const all = async (dir) => Promise.all((await files(dir)).map(async (f) => [f, (await readFile(path.join(dir, f), 'utf8')).normalize('NFC')]));

test.describe('unit: a fact or nothing', () => {
  test('hours need both ends', () => {
    expect(hoursRange({ openFrom: '07:00', openTo: '23:00' })).toBe('07:00–23:00');
    expect(hoursRange({ openFrom: '07:00', openTo: null })).toBe('');
    expect(hoursRange({ openFrom: null, openTo: '23:00' })).toBe('');
  });
  test('the map: the owner’s link, else a search by address, else nothing', () => {
    expect(mapsUrl({ mapsLink: 'https://maps.app.goo.gl/x', address: 'A' })).toBe('https://maps.app.goo.gl/x');
    expect(mapsUrl({ mapsLink: null, address: '93 Marina, Ecopark', addressLine2: 'Hưng Yên' })).toBe('https://www.google.com/maps/search/?api=1&query=93%20Marina%2C%20Ecopark%2C%20H%C6%B0ng%20Y%C3%AAn');
    expect(mapsUrl({ mapsLink: null, address: null })).toBe('');
  });
  test('the phone: 8 digits is not a number, 9 to 12 are, a place-holder is not', () => {
    expect(phoneDigits({ phone: '0912 345 6' })).toBeNull();
    expect(phoneDigits({ phone: '0912 345 67' })).toBe('091234567');
    expect(phoneDigits({ phone: '+84 912 345 678' })).toBe('+84912345678');
    expect(phoneDigits({ phone: '0912 345 678 9012' })).toBeNull();
    expect(phoneDigits({ phone: '[SỐ ĐIỆN THOẠI]' })).toBeNull();
    expect(phoneDigits({ phone: null })).toBeNull();
  });
  test('a page carries exactly the icons it uses; an unknown icon is refused', () => {
    const s = sprite(icon('gio') + icon('wifi') + icon('gio'));
    expect([...s.matchAll(/<symbol id="i-([a-z-]+)"/g)].map((m) => m[1])).toEqual(['gio', 'wifi']);
    expect(sprite('<p>x</p>')).toBe('');
    expect(() => icon('khong-co')).toThrow(/no brand icon/);
    expect(() => icon('constructor')).toThrow(/no brand icon/);
  });
});

// one rule per fact: what must be gone from the whole site when that fact alone is unknown, and what must stay
const RULES = [
  ['the hours', (d) => (d.contact.openTo = null), /23:00|07:00–|Mở cửa|Open 0|openingHours/, /93 Marina, Ecopark/],
  ['the address', (d) => Object.assign(d.contact, { address: null, addressLine2: null }), /93 Marina|Hưng Yên|đối diện|"address"/, /07:00–23:00/],
  ['the landmark', (d) => { d.contact.landmark = d.contact.landmarkSign = d.contact.en.landmark = d.contact.en.landmarkSign = null; }, /Edison/, /93 Marina, Ecopark/],
  ['the phone', (d) => (d.contact.phone = null), /0393 062 124|tel:|"telephone"|Gọi 0|Call 0/, /zalo\.me\/0393062124/],
  ['Wi-Fi', (d) => (d.contact.wifi = d.contact.en.wifi = null), /Wi-Fi miễn phí|Free Wi-Fi/, /07:00–23:00/],
  ['the map link', (d) => (d.contact.mapsLink = null), /maps\.app\.goo\.gl/, /google\.com\/maps\/search/],
  ['Zalo', (d) => (d.zalo.chatUrl = null), /zalo\.me|Đặt giao qua Zalo|Delivery by Zalo/, /tel:0393062124/],
];
test.describe('integration: each fact alone', () => {
  for (const [what, change, gone, stays] of RULES) {
    test(`without ${what}: no line, no button, no search entry mentions it, and no trace of null`, async () => {
      const b = await buildWith((d) => {
        change(d);
        return d;
      });
      try {
        expect(b.status, b.stderr).toBe(0);
        const pages = await all(b.dir);
        expect(pages).toHaveLength(14);
        for (const [f, html] of pages) {
          const body = html.replace(/<script type="application\/json" id="xo-config">.*?<\/script>/s, '');
          expect(body.match(gone)?.[0], f).toBeUndefined();
          expect(body.match(/>\s*(null|undefined|NaN)\b|\b(null|undefined)–|–(null|undefined)|"(null|undefined)"/)?.[0], f).toBeUndefined();
          // an empty box (the lines a form fills in later are hidden or announced, so they may be empty)
          expect(body.match(/<p(?![^>]*(?:hidden|aria-live|role="status"))[^>]*>\s*<\/p>|<li>\s*<\/li>|<ul[^>]*>\s*<\/ul>|<div class="hai-nut">\s*<\/div>|href=""/)?.[0], f).toBeUndefined();
        }
        const [, homePage] = pages.find(([f]) => f === 'index.html');
        expect(homePage).toMatch(stays);
      } finally {
        await removeBuild(b);
      }
    });
  }

  test('with none of them the pages still stand: no button without a way, no empty list, no broken sentence', async ({ page, problems }) => {
    const b = await buildWith((d) => {
      for (const k of Object.keys(d.contact)) d.contact[k] = k === 'en' ? {} : null;
      d.zalo.chatUrl = null;
      return d;
    });
    try {
      expect(b.status, b.stderr).toBe(0);
      await serveBuild(page, b.dir);
      for (const f of [...TWINS, ...TWINS.map((t) => `en/${t}`), 'dat-ban.html', 'qua-luu-niem.html']) {
        await page.goto(f);
        await expect(page.locator('a[href*="zalo.me"], a[href^="tel:"], a[href*="google"], a[href*="goo.gl"]'), f).toHaveCount(0);
        expect(await page.locator('ul:empty, p:empty:not([hidden], [role="status"], [aria-live]), .hai-nut:empty').count(), f).toBe(0);
        const text = await page.locator('main').innerText();
        expect(text, f).not.toMatch(/null|undefined| \.|,,|\s,|ở \./);
      }
      await page.goto('index.html');
      await expect(page.locator('.mo-dau .than')).toHaveText('Cà phê phin, trà sữa, trà trái cây.');
      await expect(page.locator('.toi .than')).toHaveText('Sân nhà Xô có ô dù, ghế bạt, đèn vàng. Gọi một ly trà, thêm bát hướng dương.');
      await page.goto('thong-tin.html');
      await expect(page.locator('#khieu-nai .than')).toHaveText('Có gì chưa ổn, bạn nói với em tại quầy.');
      expect(problems).toEqual([]);
    } finally {
      await removeBuild(b);
    }
  });

  test('the parking line appears once the owner gives it, in the language it is given in', async ({ page }) => {
    const b = await buildWith((d) => {
      d.contact.parking = 'Để xe máy trước cửa quán';
      return d;
    });
    try {
      await serveBuild(page, b.dir);
      await page.goto('index.html');
      await expect(page.locator('.ghe .co-gi li')).toHaveCount(4);
      await expect(page.locator('.ghe .co-gi li').last()).toHaveText('Để xe máy trước cửa quán');
      await page.goto('en/index.html');
      await expect(page.locator('.ghe .co-gi li')).toHaveCount(3);
    } finally {
      await removeBuild(b);
    }
  });
});

test.describe('security: the build refuses a link that is not the shop’s own service', () => {
  for (const [label, change, message] of [
    ['a Zalo link to another site', (d) => (d.zalo.chatUrl = 'https://zalo.me.example.test/0393062124'), 'zalo.chatUrl must be null'],
    ['a javascript: Zalo link', (d) => (d.zalo.chatUrl = 'javascript:alert(1)'), 'zalo.chatUrl must be null'],
    ['a Zalo link with a quote in it', (d) => (d.zalo.chatUrl = 'https://zalo.me/1" onclick="x'), 'zalo.chatUrl must be null'],
    ['a map link to another site', (d) => (d.contact.mapsLink = 'https://example.test/maps'), 'contact.mapsLink must be null'],
    ['a map link over http', (d) => (d.contact.mapsLink = 'http://maps.app.goo.gl/x'), 'contact.mapsLink must be null'],
    ['an opening time 25:00', (d) => (d.contact.openTo = '25:00'), 'must be null or HH:MM'],
    ['a tile with an unknown icon', (d) => (d.shop.items[0].icon = 'gift'), 'no brand icon "gift"'],
  ]) {
    test(label, async () => {
      const b = await buildWith((d) => {
        change(d);
        return d;
      });
      try {
        expect(b.status).not.toBe(0);
        expect(b.stderr).toContain(message);
      } finally {
        await removeBuild(b);
      }
    });
  }
});

test.describe('The information page (footer: Bảo mật · Khiếu nại · Liên hệ)', () => {
  test('three anchors in both languages, reached from the foot of every page', async ({ page }) => {
    for (const [file, labels] of [['index.html', ['Bảo mật', 'Khiếu nại', 'Liên hệ']], ['en/index.html', ['Privacy', 'Complaints', 'Contact']]]) {
      for (const [i, id] of ['bao-mat', 'khieu-nai', 'lien-he'].entries()) {
        await page.goto(file);
        await page.locator('footer a', { hasText: labels[i] }).click();
        await expect(page).toHaveURL(new RegExp(`thong-tin\\.html#${id}$`));
        await expect(page.locator(`#${id} h2`)).toHaveText(labels[i]);
        await expect(page.locator(`#${id} h2`)).toBeInViewport();
      }
    }
  });

  test('what it says is true today: no cookie, forms that only prepare a text, orders by Zalo or phone; no storage period', async ({ page }) => {
    await page.goto('thong-tin.html');
    const text = (await page.locator('main').innerText()).normalize('NFC');
    expect(text).toContain('Trang web này không theo dõi bạn, không đặt cookie và không tự lưu thông tin của khách.');
    expect(text).toContain('Mẫu giữ chỗ, đăng ký và ứng tuyển chỉ soạn sẵn nội dung để bạn tự gửi.');
    expect(text).toContain('Đơn giao do người ở quán nhận, qua tin nhắn Zalo hoặc điện thoại.');
    expect(text).not.toMatch(/\d+\s*(ngày|tháng|năm)/); // the owner has not said how long anything is kept
    await expect(page.locator('#lien-he a[href="https://zalo.me/0393062124"]')).toHaveCount(1);
    await expect(page.locator('#lien-he a[href="tel:0393062124"]')).toHaveCount(1);
  });

  test('once the forms are switched on to send by themselves, the sentence about them is gone', async ({ page }) => {
    const b = await buildWith((d) => {
      d.forms.endpoint = 'https://api.example.test/functions/v1/web-requests';
      d.forms.store = 'xo';
      return d;
    });
    try {
      await serveBuild(page, b.dir);
      await page.goto('thong-tin.html');
      await expect(page.locator('#bao-mat')).not.toContainText('Mẫu giữ chỗ');
    } finally {
      await removeBuild(b);
    }
  });
});
