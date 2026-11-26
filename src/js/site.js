/* Xô Cafe website: tiny vanilla script. Nav menu, filters + search, forms. No third-party code, no inline handlers. */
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
      toggle.setAttribute('aria-label', open ? 'Đóng menu' : 'Mở menu');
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
    window.matchMedia('(min-width: 961px)').addEventListener('change', function (m) {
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

  /* ---------- Text helpers ---------- */
  function fold(s) {
    return String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/đ/g, 'd')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* ---------- Filter chips + search ---------- */
  document.querySelectorAll('[data-filter-root]').forEach(function (rootEl) {
    var chipEls = Array.prototype.slice.call(rootEl.querySelectorAll('.chip[data-filter]'));
    var search = rootEl.querySelector('input[type="search"]');
    var items = Array.prototype.slice.call(rootEl.querySelectorAll('[data-item]'));
    var groups = Array.prototype.slice.call(rootEl.querySelectorAll('section[data-category]'));
    var list = rootEl.querySelector('[data-list]');
    var empty = rootEl.querySelector('[data-empty]');
    var merch = rootEl.querySelector('[data-merch]');
    var status = rootEl.querySelector('[data-status]');
    var state = { filter: 'all', query: '' };
    var haystack = items.map(function (el) {
      return fold(el.textContent);
    });

    function itemCategory(el) {
      var own = el.getAttribute('data-category');
      if (own) return [own];
      var tags = el.getAttribute('data-tags');
      if (tags) return tags.split(' ');
      var g = el.closest('[data-category]');
      return g ? [g.getAttribute('data-category')] : [];
    }

    function apply() {
      var tokens = fold(state.query).split(' ').filter(Boolean);
      var shown = 0;
      items.forEach(function (el, i) {
        var okFilter = state.filter === 'all' || itemCategory(el).indexOf(state.filter) !== -1;
        var okQuery = tokens.every(function (t) {
          return haystack[i].indexOf(t) !== -1;
        });
        var show = okFilter && okQuery;
        el.hidden = !show;
        if (show) shown++;
      });
      groups.forEach(function (g) {
        g.hidden = !g.querySelector('[data-item]:not([hidden])');
      });
      if (list) list.classList.toggle('is-filtered', state.filter !== 'all');
      var noMerch = !!merch && state.filter === 'luu-niem' && shown === 0;
      if (merch) merch.hidden = !noMerch;
      if (empty) empty.hidden = shown !== 0 || noMerch;
      if (status) status.textContent = shown === 0 ? 'Không có mục nào khớp.' : 'Đang hiện ' + shown + ' mục.';
    }

    chipEls.forEach(function (chip) {
      chip.addEventListener('click', function () {
        state.filter = chip.getAttribute('data-filter');
        chipEls.forEach(function (c) {
          c.setAttribute('aria-pressed', String(c === chip));
        });
        apply();
      });
    });
    if (search) {
      search.addEventListener('input', function () {
        state.query = search.value;
        apply();
      });
      var form = search.closest('form');
      if (form) form.addEventListener('submit', function (e) { e.preventDefault(); });
    }
  });

  /* ---------- Forms ---------- */
  var MAX_DAYS_AHEAD = 90;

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
      v = v.replace(/\s+/g, ' ').trim();
      if (!v) return 'Bạn cho em xin tên nhé.';
      if (v.length < 2) return 'Tên hơi ngắn, bạn điền từ 2 ký tự giúp em nhé.';
      if (v.length > 80) return 'Tên dài quá 80 ký tự, bạn rút gọn giúp em nhé.';
      if (!/\p{L}/u.test(v)) return 'Tên của bạn nên có chữ cái nhé.';
      return '';
    },
    phone: function (v) {
      if (!v.trim()) return 'Bạn cho em xin số điện thoại hoặc Zalo để em xác nhận nhé.';
      if (!/^0[2-9]\d{8}$/.test(normPhone(v))) return 'Số điện thoại chưa đúng. Bạn nhập 10 số, bắt đầu bằng 0 (ví dụ 0912 345 678) nhé.';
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
      var lo = toMinutes(config.open || '07:00');
      var hi = toMinutes(config.close || '23:00');
      if (isNaN(mins) || mins < lo || mins > hi) return 'Quán mở cửa ' + (config.open || '07:00') + '–' + (config.close || '23:00') + ', bạn chọn giờ trong khoảng này nhé.';
      if (all && all.date === isoDate(new Date())) {
        var now = new Date();
        if (mins < now.getHours() * 60 + now.getMinutes()) return 'Giờ này đã qua rồi, bạn chọn giờ muộn hơn nhé.';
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
  };

  var SCHEMAS = {
    booking: {
      title: 'Xô Cafe ơi, mình muốn giữ chỗ:',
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
    },
    workshop: {
      title: 'Xô Cafe ơi, mình muốn đăng ký workshop:',
      done: 'Đăng ký workshop của bạn đã sẵn sàng',
      fields: [
        ['session', 'Buổi', V.required('Bạn chọn một buổi giúp em nhé.')],
        ['name', 'Tên', V.name],
        ['phone', 'Số điện thoại', V.phone],
        ['guests', 'Số người', V.guests(10)],
      ],
    },
    job: {
      title: 'Xô Cafe ơi, mình muốn ứng tuyển:',
      done: 'Hồ sơ của bạn đã sẵn sàng',
      fields: [
        ['name', 'Họ và tên', V.name],
        ['phone', 'Số điện thoại', V.phone],
        ['position', 'Vị trí', V.required('Bạn chọn một vị trí giúp em nhé.')],
        ['shifts', 'Ca có thể làm', V.required('Bạn chọn ít nhất một ca giúp em nhé.')],
        ['about', 'Giới thiệu', V.maxLen(500, 'Phần giới thiệu tối đa 500 ký tự nhé.')],
      ],
    },
  };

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
    if (name === 'name' || name === 'note' || name === 'about') return value.replace(/\s+/g, ' ').trim();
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
    var lastText = '';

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

      // honeypot: bots fill the hidden field; they get the same screen but nothing is processed
      var honey = form.querySelector('[name="website"]');
      var isBot = !!(honey && honey.value);

      var lines = [schema.title];
      var fields = {};
      schema.fields.forEach(function (f) {
        var v = displayValue(form, f[0], all[f[0]]);
        fields[f[0]] = v;
        if (v) lines.push(f[1] + ': ' + v);
      });
      lastText = lines.join('\n');
      showConfirm(isBot ? null : { form: form.getAttribute('data-form'), submittedAt: new Date().toISOString(), fields: fields });
    });

    function showConfirm(payload) {
      confirm.classList.remove('confirm--sent');
      confirm.querySelector('[data-confirm-title]').textContent = schema.done;
      confirm.querySelector('[data-confirm-summary]').textContent = lastText;
      copyStatus.textContent = '';
      var text = confirm.querySelector('[data-confirm-text]');
      text.textContent = 'Em chưa gửi gì đi đâu cả. Bạn bấm “Sao chép nội dung”, rồi mở Zalo và dán cho em là xong nhé.';
      form.hidden = true;
      confirm.hidden = false;
      confirm.focus();

      if (payload && config.endpoint) {
        text.textContent = 'Em đang gửi yêu cầu của bạn…';
        fetch(config.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
        })
          .then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            confirm.classList.add('confirm--sent');
            confirm.querySelector('[data-confirm-title]').textContent = 'Em nhận được rồi!';
            text.textContent = 'Các em sẽ nhắn lại bạn qua Zalo. Nếu cần gấp, bạn mở Zalo nhắn thẳng cho em nhé.';
          })
          .catch(function () {
            text.textContent = 'Em chưa gửi được yêu cầu này. Bạn bấm “Sao chép nội dung” rồi nhắn qua Zalo giúp em nhé.';
          });
      }
    }

    confirm.querySelector('[data-edit]').addEventListener('click', function () {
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
