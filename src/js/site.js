/* Xô Đây website: tiny vanilla script. Nav menu, the menu page's group bar, filters, forms. No third-party code, no inline handlers. */
(function () {
  'use strict';

  var root = document.documentElement;
  root.classList.add('js');

  var config = {};
  try {
    config = JSON.parse(document.getElementById('xo-config').textContent) || {};
  } catch (e) {
    config = {};
  }

  /* ---------- Mobile navigation ---------- */
  (function nav() {
    var toggle = document.querySelector('.nav-toggle');
    var menu = document.getElementById('site-nav');
    if (!toggle || !menu) return;
    function set(open) {
      menu.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', toggle.getAttribute(open ? 'data-close' : 'data-open'));
    }
    toggle.addEventListener('click', function () {
      set(toggle.getAttribute('aria-expanded') !== 'true');
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        set(false);
        toggle.focus();
      }
    });
    menu.addEventListener('click', function (e) {
      if (e.target.closest('a')) set(false);
    });
    window.matchMedia('(min-width: 900px)').addEventListener('change', function (m) {
      if (m.matches) set(false);
    });
  })();

  /* ---------- Skip link (works on the 404 page too, where a <base> tag changes how #main resolves) ---------- */
  (function skip() {
    var link = document.querySelector('.skip-link');
    var main = document.getElementById('main');
    if (!link || !main) return;
    link.addEventListener('click', function (e) {
      e.preventDefault();
      main.setAttribute('tabindex', '-1');
      main.focus();
      main.scrollIntoView();
    });
  })();

  /* ---------- Menu page: the bar of groups follows the group that is being read ---------- */
  (function groups() {
    var bar = document.querySelector('[data-loc]');
    if (!bar) return;
    var row = bar.querySelector('ul');
    var links = Array.prototype.slice.call(bar.querySelectorAll('a'));
    var sections = links.slice(1).map(function (a) {
      return document.getElementById(a.getAttribute('href').slice(1));
    });
    var chosen = -1; // the group the visitor tapped, until they scroll on by themselves
    var lit = 0;
    var waiting = false;

    function light(i) {
      if (i === lit) return;
      links[lit].removeAttribute('aria-current');
      links[i].setAttribute('aria-current', 'true');
      lit = i;
      // only the bar moves, never the page: bring the lit name into view
      var to = links[i].offsetLeft - parseFloat(getComputedStyle(row).paddingLeft);
      if (row.scrollTo) row.scrollTo({ left: Math.max(0, to), behavior: 'auto' });
    }
    function reading() {
      waiting = false;
      if (chosen !== -1) return light(chosen);
      // where the bar ends once it stands still under the head of the page, and a little below
      var line = parseFloat(getComputedStyle(bar).top) + bar.offsetHeight + 48;
      var best = 0;
      var top = -Infinity;
      sections.forEach(function (s, i) {
        var t = s.getBoundingClientRect().top;
        if (t <= line && t > top + 1) {
          top = t;
          best = i + 1;
        }
      });
      light(best);
    }
    function soon() {
      if (!waiting) {
        waiting = true;
        requestAnimationFrame(reading);
      }
    }
    function free() {
      chosen = -1;
    }
    // a link into a group or a dish (#do-an-kem, #phin-nau-da) lights that group, also when it is opened from outside:
    // on three columns "the nearest heading above the line" would otherwise name the neighbouring column's group
    function fromHash() {
      var id = decodeURIComponent(location.hash.slice(1));
      var target = id && document.getElementById(id);
      if (!target) return;
      var group = target.closest('section[id]');
      var i = group ? sections.indexOf(group) : id === 'tat-ca' ? -1 : -2;
      if (i === -2) return;
      chosen = i + 1;
      soon();
    }
    links.forEach(function (a, i) {
      a.addEventListener('click', function () {
        chosen = i;
        soon();
      });
    });
    addEventListener('hashchange', fromHash);
    addEventListener('scroll', soon, { passive: true });
    addEventListener('resize', soon);
    addEventListener('wheel', free, { passive: true });
    addEventListener('touchmove', free, { passive: true });
    addEventListener('keydown', function (e) {
      if (/^(Arrow|Page|Home|End| )/.test(e.key)) free();
    });
    fromHash();
    reading();
  })();

  /* ---------- Filter chips (gifts, events, notes) ---------- */
  document.querySelectorAll('[data-filter-root]').forEach(function (rootEl) {
    var chipEls = Array.prototype.slice.call(rootEl.querySelectorAll('.chip[data-filter]'));
    var items = Array.prototype.slice.call(rootEl.querySelectorAll('[data-item]'));
    var empty = rootEl.querySelector('[data-empty]');
    var status = rootEl.querySelector('[data-status]');

    function apply(filter) {
      var shown = 0;
      items.forEach(function (el) {
        var tags = (el.getAttribute('data-category') || el.getAttribute('data-tags') || '').split(' ');
        el.hidden = filter !== 'all' && tags.indexOf(filter) === -1;
        if (!el.hidden) shown++;
      });
      if (empty) empty.hidden = shown !== 0;
      if (status) status.textContent = shown === 0 ? 'Không có mục nào khớp.' : 'Đang hiện ' + shown + ' mục.';
    }

    chipEls.forEach(function (chip) {
      chip.addEventListener('click', function () {
        chipEls.forEach(function (c) {
          c.setAttribute('aria-pressed', String(c === chip));
        });
        apply(chip.getAttribute('data-filter'));
      });
    });
  });

  /* ---------- Forms ---------- */
  var MAX_DAYS_AHEAD = 60; // the endpoint takes bookings up to 60 days ahead
  var MIN_LEAD_MINUTES = 30; // and at least 30 minutes ahead
  // Limits of the shop's web-requests endpoint (its contract; see README "The forms").
  var NAME_MAX = 60;
  var SUBJECT_MAX = 100;
  var NOTE_MAX = 500;
  var BODY_MAX = 4096;
  var MIN_FILL_MS = 3000; // the endpoint quietly drops a form sent faster than this, so the page waits until then
  var MAX_FILL_MS = 86400000;
  var SEND_TIMEOUT_MS = 15000;
  var NOTE_SEP = ' · '; // the endpoint takes the note on one line only
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  var TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

  var SAY = {
    notSent: 'Em chưa gửi gì đi đâu cả. Bạn bấm “Sao chép nội dung”, rồi mở Zalo và dán cho em là xong nhé.',
    sending: 'Em đang gửi yêu cầu của bạn…',
    sent: 'Các em sẽ nhắn lại bạn qua Zalo. Nếu cần gấp, bạn mở Zalo nhắn thẳng cho em nhé.',
    offline: 'Em chưa gửi được yêu cầu này. Bạn bấm “Sao chép nội dung” rồi nhắn qua Zalo giúp em nhé.',
    refused: 'Em chưa nhận được yêu cầu này qua web. Bạn bấm “Sao chép nội dung” rồi nhắn qua Zalo giúp em nhé.',
    hours: 'Giờ bạn chọn nằm ngoài giờ mở cửa của quán, nên em chưa nhận được qua web. Bạn bấm “Sửa lại” để chọn giờ khác, hoặc sao chép nội dung rồi nhắn Zalo cho em nhé.',
    open: 'Bạn đang có vài yêu cầu chờ các em xác nhận rồi, nên em chưa nhận thêm qua web. Các em sẽ nhắn bạn qua Zalo sớm; cần gấp, bạn sao chép nội dung rồi nhắn Zalo cho em nhé.',
    busy: 'Lúc này em nhận hơi nhiều yêu cầu nên chưa kịp nhận của bạn. Bạn đợi một lát rồi gửi lại, hoặc sao chép nội dung rồi nhắn Zalo cho em nhé.',
  };

  /** Free text as the summary shows it and the endpoint takes it: one line, no control characters, NFC. */
  function clean(v) {
    var s = String(v || '');
    if (s.normalize) s = s.normalize('NFC');
    // C0/C1 control characters become spaces; \s also covers the line and paragraph separators
    return s.replace(/[\x00-\x1f\x7f-\x9f]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function joinNote(head, rest) {
    return rest ? head + NOTE_SEP + rest : head;
  }
  /** Characters left for the job application's "about" once "Ca: <every shift> · " is in front of it. */
  function aboutMax(form) {
    var shifts = Array.prototype.map.call(form.querySelectorAll('[name="shifts"]'), function (c) {
      return c.value;
    });
    return NOTE_MAX - ('Ca: ' + shifts.join(', ') + NOTE_SEP).length;
  }
  function uuid() {
    var c = window.crypto;
    try {
      if (c && typeof c.randomUUID === 'function') return c.randomUUID();
    } catch (e) {
      /* not a secure context: fall through */
    }
    var b = new Uint8Array(16);
    if (c && c.getRandomValues) c.getRandomValues(b);
    else for (var i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    var h = Array.prototype.map
      .call(b, function (x) {
        return (x + 256).toString(16).slice(1);
      })
      .join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }
  function now() {
    return window.performance && performance.now ? performance.now() : Date.now();
  }
  /** Sends only when both forms.endpoint and forms.store are set; otherwise the forms work exactly as copy-to-Zalo. */
  function canSend() {
    return typeof fetch === 'function' && typeof config.endpoint === 'string' && /^https:\/\//.test(config.endpoint) && typeof config.store === 'string' && config.store !== '';
  }
  /** The line shown for an answer that is not a success. Server text is never shown, only mapped to our own words. */
  function answerLine(status, data) {
    if (status === 429) return SAY.busy;
    var refusal = status === 422 && data && typeof data === 'object' ? data.refusal : '';
    if (refusal === 'time_outside_hours') return SAY.hours;
    if (refusal === 'too_many_open_requests') return SAY.open;
    return SAY.refused;
  }

  function pad(n) {
    return (n < 10 ? '0' : '') + n;
  }
  function isoDate(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function normPhone(raw) {
    var s = String(raw || '').replace(/[\s.\-()]/g, '');
    if (/^\+84/.test(s)) s = '0' + s.slice(3);
    else if (/^84\d{9}$/.test(s)) s = '0' + s.slice(2);
    return s;
  }
  function prettyPhone(p) {
    return /^\d{10}$/.test(p) ? p.slice(0, 4) + ' ' + p.slice(4, 7) + ' ' + p.slice(7) : p;
  }
  function dmy(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    return m ? m[3] + '/' + m[2] + '/' + m[1] : iso;
  }
  function toMinutes(hhmm) {
    var m = /^(\d{2}):(\d{2})$/.exec(hhmm || '');
    return m ? +m[1] * 60 + +m[2] : NaN;
  }

  var V = {
    name: function (v) {
      v = clean(v);
      if (!v) return 'Bạn cho em xin tên nhé.';
      if (v.length < 2) return 'Tên hơi ngắn, bạn điền từ 2 ký tự giúp em nhé.';
      if (v.length > NAME_MAX) return 'Tên dài quá ' + NAME_MAX + ' ký tự, bạn rút gọn giúp em nhé.';
      if (!/\p{L}/u.test(v)) return 'Tên của bạn nên có chữ cái nhé.';
      return '';
    },
    phone: function (v) {
      if (!v.trim()) return 'Bạn cho em xin số điện thoại hoặc Zalo để em xác nhận nhé.';
      // second digit 2, 3, 5, 7, 8 or 9: the Vietnamese numbers in use (and what the endpoint takes)
      if (!/^0[235789]\d{8}$/.test(normPhone(v))) return 'Số điện thoại chưa đúng. Bạn nhập 10 số, bắt đầu bằng 0 (ví dụ 0912 345 678) nhé.';
      return '';
    },
    date: function (v) {
      if (!v) return 'Bạn chọn ngày giúp em nhé.';
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
      if (!m) return 'Ngày chưa đúng, bạn chọn lại giúp em nhé.';
      var d = new Date(+m[1], +m[2] - 1, +m[3]);
      if (d.getFullYear() !== +m[1] || d.getMonth() !== +m[2] - 1 || d.getDate() !== +m[3]) return 'Ngày chưa đúng, bạn chọn lại giúp em nhé.';
      var today = new Date();
      today.setHours(0, 0, 0, 0);
      if (d < today) return 'Ngày này đã qua rồi, bạn chọn từ hôm nay trở đi nhé.';
      var limit = new Date(today);
      limit.setDate(limit.getDate() + MAX_DAYS_AHEAD);
      if (d > limit) return 'Em nhận giữ chỗ trong ' + MAX_DAYS_AHEAD + ' ngày tới thôi, bạn chọn ngày gần hơn nhé.';
      return '';
    },
    time: function (v, all) {
      if (!v) return 'Bạn chọn giờ giúp em nhé.';
      var mins = toMinutes(v);
      if (isNaN(mins)) return 'Giờ chưa đúng, bạn chọn lại giúp em nhé.';
      if (config.open && config.close && (mins < toMinutes(config.open) || mins > toMinutes(config.close))) return 'Quán mở cửa ' + config.open + '–' + config.close + ', bạn chọn giờ trong khoảng này nhé.';
      if (all && all.date === isoDate(new Date())) {
        var now = new Date();
        var nowMins = now.getHours() * 60 + now.getMinutes();
        if (mins < nowMins) return 'Giờ này đã qua rồi, bạn chọn giờ muộn hơn nhé.';
        if (mins < nowMins + MIN_LEAD_MINUTES) return 'Em cần ít nhất ' + MIN_LEAD_MINUTES + ' phút để chuẩn bị chỗ, bạn chọn giờ muộn hơn nhé.';
      }
      return '';
    },
    guests: function (max) {
      return function (v, all, el) {
        if (el && el.validity && el.validity.badInput) return 'Số người cần là số nguyên.';
        if (!String(v).trim()) return 'Bạn cho em biết số người nhé.';
        if (!/^-?\d+$/.test(String(v).trim())) return 'Số người cần là số nguyên.';
        var n = +v;
        if (n < 1) return 'Số người ít nhất là 1.';
        if (n > max) return 'Em giữ chỗ được tối đa ' + max + ' người. Đoàn đông hơn, bạn nhắn Zalo để em sắp xếp nhé.';
        return '';
      };
    },
    required: function (msg) {
      return function (v) {
        return String(v || '').trim() ? '' : msg;
      };
    },
    maxLen: function (n, msg) {
      return function (v) {
        return String(v || '').length > n ? msg : '';
      };
    },
    // "Ca: <shifts> · <about>" must fit the endpoint's 500-character note whichever shifts are ticked
    about: function (v, all, el) {
      var max = aboutMax(el.form);
      return clean(v).length > max ? 'Phần giới thiệu tối đa ' + max + ' ký tự nhé.' : '';
    },
  };

  /*
   * Each schema: the summary (title + labelled lines, copied to Zalo) and body(), the fields this form sends to the
   * endpoint besides store, request_id, website and elapsed_ms. body() returns null when the form cannot be sent.
   */
  var SCHEMAS = {
    booking: {
      title: 'Xô ơi, mình muốn giữ chỗ:',
      done: 'Yêu cầu giữ chỗ của bạn đã sẵn sàng',
      fields: [
        ['name', 'Tên', V.name],
        ['phone', 'Số điện thoại', V.phone],
        ['date', 'Ngày', V.date],
        ['time', 'Giờ', V.time],
        ['guests', 'Số người', V.guests(20)],
        ['area', 'Khu vực', V.required('Bạn chọn một khu vực giúp em nhé.')],
        ['note', 'Ghi chú', V.maxLen(300, 'Ghi chú tối đa 300 ký tự nhé.')],
      ],
      body: function (all) {
        return {
          kind: 'booking',
          name: clean(all.name),
          phone: normPhone(all.phone),
          date: all.date,
          time: all.time,
          guests: parseInt(all.guests, 10),
          note: joinNote('Khu vực: ' + clean(all.area), clean(all.note)),
        };
      },
    },
    workshop: {
      title: 'Xô ơi, mình muốn đăng ký workshop:',
      done: 'Đăng ký workshop của bạn đã sẵn sàng',
      fields: [
        ['session', 'Buổi', V.required('Bạn chọn một buổi giúp em nhé.')],
        ['name', 'Tên', V.name],
        ['phone', 'Số điện thoại', V.phone],
        ['guests', 'Số người', V.guests(10)],
      ],
      body: function (all, form) {
        var sel = form.querySelector('[name="session"]');
        var opt = sel && sel.selectedOptions[0];
        var date = opt ? opt.getAttribute('data-date') : '';
        var time = opt ? opt.getAttribute('data-time') : '';
        // an event without a real date and start time yet cannot be booked through the endpoint
        if (!DATE_RE.test(date || '') || !TIME_RE.test(time || '')) return null;
        return {
          kind: 'workshop',
          name: clean(all.name),
          phone: normPhone(all.phone),
          date: date,
          time: time,
          subject: clean(opt.getAttribute('data-title')),
          note: 'Số người: ' + parseInt(all.guests, 10),
        };
      },
    },
    job: {
      title: 'Xô ơi, mình muốn ứng tuyển:',
      done: 'Hồ sơ của bạn đã sẵn sàng',
      fields: [
        ['name', 'Họ và tên', V.name],
        ['phone', 'Số điện thoại', V.phone],
        ['position', 'Vị trí', V.required('Bạn chọn một vị trí giúp em nhé.')],
        ['shifts', 'Ca có thể làm', V.required('Bạn chọn ít nhất một ca giúp em nhé.')],
        ['about', 'Giới thiệu', V.about],
      ],
      body: function (all) {
        return {
          kind: 'application',
          name: clean(all.name),
          phone: normPhone(all.phone),
          subject: clean(all.position),
          note: joinNote('Ca: ' + clean(all.shifts), clean(all.about)),
        };
      },
    },
  };

  /** The request body in the endpoint's contract: exactly these fields, in this order, nothing else. */
  function contractBody(part, id, website, elapsed) {
    var b = { kind: part.kind, store: config.store, request_id: id, name: part.name, phone: part.phone };
    if (part.date !== undefined) {
      b.date = part.date;
      b.time = part.time;
    }
    if (part.guests !== undefined) b.guests = part.guests;
    if (part.subject !== undefined) b.subject = part.subject;
    if (part.note) b.note = part.note;
    b.website = website;
    b.elapsed_ms = elapsed;
    return b;
  }
  /** A last check before anything leaves the page: the endpoint's lengths and its 4 KiB limit. */
  function fits(b) {
    if (!b.name || b.name.length > NAME_MAX) return false;
    if (b.subject !== undefined && (!b.subject || b.subject.length > SUBJECT_MAX)) return false;
    if (b.note && b.note.length > NOTE_MAX) return false;
    if (b.guests !== undefined && !(b.guests >= 1 && b.guests <= 20)) return false;
    return new Blob([JSON.stringify(b)]).size <= BODY_MAX;
  }

  function readValue(form, name) {
    var els = form.querySelectorAll('[name="' + name + '"]');
    if (!els.length) return '';
    var first = els[0];
    if (first.type === 'radio') {
      var r = form.querySelector('[name="' + name + '"]:checked');
      return r ? r.value : '';
    }
    if (first.type === 'checkbox') {
      return Array.prototype.filter
        .call(els, function (c) {
          return c.checked;
        })
        .map(function (c) {
          return c.value;
        })
        .join(', ');
    }
    return first.value;
  }

  function displayValue(form, name, value) {
    if (name === 'phone') return prettyPhone(normPhone(value));
    if (name === 'date') return dmy(value);
    if (name === 'name' || name === 'note' || name === 'about') return clean(value);
    if (name === 'session') {
      var sel = form.querySelector('[name="session"]');
      return sel && sel.selectedOptions[0] ? sel.selectedOptions[0].textContent : value;
    }
    return value;
  }

  function fieldBox(form, name) {
    return form.querySelector('[data-field="' + name + '"]');
  }
  function setError(form, name, msg) {
    var box = fieldBox(form, name);
    if (!box) return;
    var err = box.querySelector('.field__error');
    var controls = box.querySelectorAll('input, select, textarea');
    box.classList.toggle('has-error', !!msg);
    if (err) {
      err.textContent = msg || '';
      err.hidden = !msg;
    }
    Array.prototype.forEach.call(controls, function (c) {
      if (msg) {
        c.setAttribute('aria-invalid', 'true');
        if (err) c.setAttribute('aria-describedby', err.id);
      } else {
        c.removeAttribute('aria-invalid');
        c.removeAttribute('aria-describedby');
      }
    });
  }

  function initForm(form) {
    var schema = SCHEMAS[form.getAttribute('data-form')];
    if (!schema) return;
    var card = form.parentElement;
    var summaryBox = form.querySelector('.form__summary');
    var confirm = card.querySelector('[data-confirm]');
    var copyStatus = confirm.querySelector('[data-copy-status]');
    var titleEl = confirm.querySelector('[data-confirm-title]');
    var textEl = confirm.querySelector('[data-confirm-text]');
    var lastText = '';
    // One request_id per submission: made when the form is shown, kept while the same content is sent again (a
    // retry is a harmless replay), replaced once the content changes. elapsed_ms counts from when the form was shown.
    var shownAt = now();
    var requestId = uuid();
    var sentKey = null;
    var seq = 0; // bumps on every submit and "Sửa lại", so a late answer or a pending send of an older try is dropped

    // sensible date limits for the date picker
    var dateEl = form.querySelector('input[type="date"]');
    if (dateEl) {
      var t = new Date();
      var lim = new Date();
      lim.setDate(lim.getDate() + MAX_DAYS_AHEAD);
      dateEl.min = isoDate(t);
      dateEl.max = isoDate(lim);
    }

    function values() {
      var all = {};
      schema.fields.forEach(function (f) {
        all[f[0]] = readValue(form, f[0]);
      });
      return all;
    }
    function validate(name, all) {
      var f = schema.fields.filter(function (x) {
        return x[0] === name;
      })[0];
      if (!f) return '';
      var el = form.querySelector('[name="' + name + '"]');
      return f[2](all[name], all, el);
    }

    // re-check a field while the person fixes it
    form.addEventListener('input', function (e) {
      var name = e.target && e.target.name;
      if (!name || name === 'website') return;
      var box = fieldBox(form, name);
      if (box && box.classList.contains('has-error')) setError(form, name, validate(name, values()));
    });
    form.addEventListener('change', function (e) {
      var name = e.target && e.target.name;
      if (!name || name === 'website') return;
      var box = fieldBox(form, name);
      if (box && box.classList.contains('has-error')) setError(form, name, validate(name, values()));
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var all = values();
      var bad = [];
      schema.fields.forEach(function (f) {
        var msg = validate(f[0], all);
        setError(form, f[0], msg);
        if (msg) bad.push(f[0]);
      });
      if (bad.length) {
        summaryBox.textContent = bad.length === 1 ? 'Em thấy 1 chỗ cần sửa, bạn xem giúp em nhé.' : 'Em thấy ' + bad.length + ' chỗ cần sửa, bạn xem giúp em nhé.';
        summaryBox.hidden = false;
        var firstBox = fieldBox(form, bad[0]);
        var ctl = firstBox && firstBox.querySelector('input, select, textarea');
        if (ctl) ctl.focus();
        return;
      }
      summaryBox.hidden = true;

      // honeypot: bots fill the hidden field; they get the same screen but nothing is processed or sent
      var honey = form.querySelector('[name="website"]');
      var isBot = !!(honey && honey.value);

      var lines = [schema.title];
      schema.fields.forEach(function (f) {
        var v = displayValue(form, f[0], all[f[0]]);
        if (v) lines.push(f[1] + ': ' + v);
      });
      lastText = lines.join('\n');
      showConfirm(!isBot && canSend() ? schema.body(all, form) : null);
    });

    function showConfirm(part) {
      var my = ++seq;
      confirm.classList.remove('confirm--sent');
      titleEl.textContent = schema.done;
      confirm.querySelector('[data-confirm-summary]').textContent = lastText;
      copyStatus.textContent = '';
      textEl.textContent = SAY.notSent;
      form.hidden = true;
      confirm.hidden = false;
      confirm.focus();
      if (!part) return;

      // the same content as the last try keeps its request_id (a replay); new content gets a new one
      var key = config.store + '\n' + JSON.stringify(part);
      if (sentKey !== null && key !== sentKey) requestId = uuid();
      var id = requestId;
      if (!fits(contractBody(part, id, '', 0))) return;
      sentKey = key;
      textEl.textContent = SAY.sending;
      setTimeout(
        function () {
          if (my === seq) post(my, part, id);
        },
        Math.max(0, MIN_FILL_MS - (now() - shownAt)),
      );
    }

    function post(my, part, id) {
      var elapsed = Math.min(MAX_FILL_MS, Math.max(0, Math.round(now() - shownAt)));
      var ctl = typeof AbortController === 'function' ? new AbortController() : null;
      var timer = ctl
        ? setTimeout(function () {
            ctl.abort();
          }, SEND_TIMEOUT_MS)
        : 0;
      fetch(config.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(contractBody(part, id, '', elapsed)),
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
        redirect: 'error',
        signal: ctl ? ctl.signal : undefined,
      })
        .then(function (r) {
          return r.json().then(
            function (data) {
              return [r.status, data];
            },
            function () {
              return [r.status, null];
            },
          );
        })
        .then(function (res) {
          clearTimeout(timer);
          if (my !== seq) return;
          if (res[0] === 200 && res[1] && res[1].state === 'submitted') {
            confirm.classList.add('confirm--sent');
            titleEl.textContent = 'Em nhận được rồi!';
            textEl.textContent = SAY.sent;
          } else {
            textEl.textContent = answerLine(res[0], res[1]);
          }
        })
        .catch(function () {
          clearTimeout(timer);
          if (my === seq) textEl.textContent = SAY.offline;
        });
    }

    confirm.querySelector('[data-edit]').addEventListener('click', function () {
      seq++; // a send still waiting for its 3 seconds is dropped; the person is changing the form
      confirm.hidden = true;
      form.hidden = false;
      var first = form.querySelector('input:not([type="hidden"]), select, textarea');
      if (first) first.focus();
    });

    confirm.querySelector('[data-copy]').addEventListener('click', function () {
      copyText(lastText).then(
        function () {
          copyStatus.textContent = 'Đã sao chép. Bạn dán vào khung chat Zalo nhé.';
        },
        function () {
          copyStatus.textContent = 'Không sao chép tự động được. Bạn bôi đen nội dung ở trên rồi chép tay nhé.';
        },
      );
    });
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.className = 'visually-hidden';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try {
        ok = document.execCommand('copy');
      } catch (e) {
        ok = false;
      }
      document.body.removeChild(ta);
      ok ? resolve() : reject(new Error('copy failed'));
    });
  }

  document.querySelectorAll('form[data-form]').forEach(initForm);

  /* ---------- Pre-select from "Đăng ký" / "Ứng tuyển" buttons ---------- */
  document.addEventListener('click', function (e) {
    var ev = e.target.closest && e.target.closest('[data-event]');
    if (ev) {
      var sel = document.getElementById('workshop-session');
      if (sel) sel.value = ev.getAttribute('data-event');
    }
    var job = e.target.closest && e.target.closest('[data-job]');
    if (job) {
      var radio = document.querySelector('input[name="position"][value="' + job.getAttribute('data-job').replace(/"/g, '\\"') + '"]');
      if (radio) radio.checked = true;
    }
  });
})();
