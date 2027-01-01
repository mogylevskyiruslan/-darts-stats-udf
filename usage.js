/* ВФД · анонімна аналітика використання (лічильники розділів) + дашборд для адміністратора у «Моєму просторі».
   Нічого особистого не збирається: лише назва розділу, дата та випадковий ідентифікатор пристрою (без cookies, без IP). */
(function () {
  'use strict';
  var URL = 'https://zlqggxwjqqiyhqfujaza.supabase.co', KEY = 'sb_publishable_5oQwriCZ0BkXnuQC4MsqaA_yWwjXkeb';
  var PAGES = ['calendar-2026', 'tournaments', 'registration', 'current-rating', 'ratings', 'champions', 'leaderboard', 'champions-race', 'masters', 'records', 'growth', 'participants-chart', 'my-space', 'history', 'documents'];
  var PAGE_NAMES = { home: 'Головна', documents: 'Документи', 'calendar-2026': 'Календар 2026', tournaments: 'Усі турніри', registration: 'Реєстрація на турніри', 'current-rating': 'Поточний рейтинг', ratings: 'Рейтинги сезонів', champions: 'Чемпіони ЧУ', leaderboard: 'Призери КУ', 'champions-race': 'Гонка лідерів ЧУ', masters: 'Майстри спорту', records: 'Рекорди', growth: 'Динаміка участі', 'participants-chart': 'Учасники та ТОП-10', 'my-space': 'Мій простір (вхід у кабінет)', history: 'Історія' };
  var MS_NAMES = { overview: 'Статистика', training: 'Тренування', drills2: 'Вправи', growth: 'Розвиток', online: 'Онлайн', checkouts: 'Закриття', events: 'Ігри', club: 'Клубні турніри', skills: 'Щоденник', feedback: 'Відгук', learn: 'Навчання', usage: 'Аналітика' };
  var ACT_NAMES = { doc_view: 'Перегляд документа', doc_get: 'Скачування документа', profile: 'Відкрито профіль гравця', search: 'Пошук гравця', pillars_ans: 'Відповідь у тренажері стовпів', learn_open: 'Відкрито матеріал навчання', checkout_calc: 'Калькулятор закриттів' };

  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }
  var dev = null;
  function device() {
    if (dev) return dev;
    dev = ls('vfd_dev');
    if (!dev || !/^[a-z0-9]{8,32}$/.test(dev)) {
      dev = '';
      try { var a = new Uint8Array(8); crypto.getRandomValues(a); for (var i = 0; i < a.length; i++) dev += ('0' + a[i].toString(16)).slice(-2); }
      catch (e) { dev = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); dev = dev.replace(/[^a-z0-9]/g, '').slice(0, 20); }
      ls('vfd_dev', dev);
    }
    return dev;
  }
  var bot = /bot|crawl|spider|headless|lighthouse|preview/i.test(navigator.userAgent || '') || navigator.webdriver === true;
  var local = /^(localhost|127\.|0\.0\.0\.0)/.test(location.hostname);
  var q = [], timer = null, seen = {};
  function flush() {
    timer = null;
    if (!q.length) return;
    var batch = q.splice(0, 10);
    try {
      fetch(URL + '/rest/v1/rpc/track_use', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: 'Bearer ' + KEY }, body: JSON.stringify({ p_device: device(), p_features: batch }) }).catch(function () {});
    } catch (e) {}
    if (q.length) timer = setTimeout(flush, 500);
  }
  function track(f) {
    if ((bot || local) && !window.__TRACK_FORCE) return;
    if (ls('vfd_notrack') === '1') return;
    f = String(f || '').toLowerCase().replace(/[^a-z0-9:_.-]/g, '').slice(0, 40);
    if (!f) return;
    var now = Date.now(); if (seen[f] && now - seen[f] < 30000) return;
    seen[f] = now; q.push(f);
    if (!timer) timer = setTimeout(flush, 1500);
  }
  window.__track = track;
  window.addEventListener('pagehide', function () { if (timer) { clearTimeout(timer); flush(); } });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden' && timer) { clearTimeout(timer); flush(); } });

  // ---- перегляди розділів сайту
  function pageKey(h) { h = String(h || '').replace(/^#/, ''); if (!h) return 'home'; return PAGES.indexOf(h) >= 0 ? h : null; }
  function trackPage(h) { var k = pageKey(h); if (k) track('page:' + k); }
  var rs = history.replaceState;
  history.replaceState = function (st, t, url) {
    var r = rs.apply(this, arguments);
    try { if (typeof url === 'string') { var i = url.indexOf('#'); trackPage(i >= 0 ? url.slice(i) : ''); } } catch (e) {}
    return r;
  };
  window.addEventListener('hashchange', function () { trackPage(location.hash); });
  function start() { trackPage(location.hash); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(start, 600); }); else setTimeout(start, 600);

  // ---- дії: відкриття профілю гравця, пошук
  window.addEventListener('load', function () {
    var o = window.openPlayerProfile;
    if (typeof o === 'function') window.openPlayerProfile = function () { track('act:profile'); return o.apply(this, arguments); };
    document.addEventListener('input', function (e) { if (e.target && e.target.id === 'global-player-search') track('act:search'); });
  });

  // ================== дашборд адміністратора ==================
  var D = { admin: false, days: 30, rep: [], series: [], ms: [], busy: false, err: '' };
  var E;
  function MS() { return window.__ms; }
  function esc(s) { return MS().esc(s); }
  function load() {
    var sb = MS().sb(); if (!sb) return Promise.resolve();
    return sb.rpc('is_feedback_admin').then(function (a) {
      D.admin = !!(a && !a.error && a.data);
      if (!D.admin) return;
      return fetchAll();
    }, function () {});
  }
  function fetchAll() {
    var sb = MS().sb(); D.busy = true; D.err = '';
    return Promise.all([sb.rpc('usage_report', { p_days: D.days }), sb.rpc('usage_series', { p_days: D.days }), sb.rpc('ms_usage_report')]).then(function (a) {
      D.busy = false;
      if (a[0].error || a[1].error) { D.err = 'Потрібне оновлення бази (schema9.sql) або немає доступу.'; D.rep = []; D.series = []; }
      else { D.rep = a[0].data || []; D.series = a[1].data || []; }
      D.ms = (a[2] && !a[2].error && a[2].data) || [];
    }, function () { D.busy = false; D.err = 'Не вдалося завантажити дані.'; });
  }
  function totalRow() { for (var i = 0; i < D.rep.length; i++) if (D.rep[i].feature === '*') return D.rep[i]; return { devices: 0, hits: 0, devices_prev: 0, days_active: 0 }; }
  function trend(cur, prev) {
    if (!prev && !cur) return '<span class="sub" style="margin:0">—</span>';
    if (!prev) return '<span style="color:#6fdc9a;font-size:12px">нове</span>';
    var p = Math.round((cur - prev) * 100 / prev);
    if (p === 0) return '<span class="sub" style="margin:0;font-size:12px">=</span>';
    return '<span style="color:' + (p > 0 ? '#6fdc9a' : '#ff8a8a') + ';font-size:12px">' + (p > 0 ? '▲' : '▼') + Math.abs(p) + '%</span>';
  }
  function barRows(prefix, names, order, tot) {
    var rows = {}; D.rep.forEach(function (r) { if (r.feature.indexOf(prefix) === 0) rows[r.feature.slice(prefix.length)] = r; });
    var keys = order.slice(); Object.keys(rows).forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); });
    var list = keys.map(function (k) { var r = rows[k] || { devices: 0, hits: 0, devices_prev: 0 }; return { k: k, r: r }; });
    list.sort(function (a, b) { return b.r.devices - a.r.devices || b.r.hits - a.r.hits; });
    var max = Math.max.apply(null, [1].concat(list.map(function (x) { return x.r.devices; })));
    return list.map(function (x) {
      var w = Math.round(x.r.devices * 100 / max), pc = tot ? Math.round(x.r.devices * 100 / tot) : 0, low = tot && x.r.devices * 100 / tot < 5;
      return '<div style="display:grid;grid-template-columns:minmax(0,1fr) 48px 52px 54px;gap:8px;align-items:center;padding:7px 0;border-top:1px solid var(--line);font-size:13px">' +
        '<div style="min-width:0"><div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(names[x.k] || x.k) + (low ? ' <span title="менше 5% відвідувачів" style="font-size:11px;color:#f5a35a">· мало</span>' : '') + '</div>' +
        '<div style="height:6px;border-radius:3px;background:var(--bg);margin-top:4px"><div style="height:6px;border-radius:3px;width:' + w + '%;background:' + (low ? '#f5a35a' : 'var(--gold)') + '"></div></div></div>' +
        '<b style="text-align:right">' + x.r.devices + '</b><span class="sub" style="margin:0;text-align:right">' + x.r.hits + '</span><span style="text-align:right">' + trend(x.r.devices, x.r.devices_prev) + '</span></div>';
    }).join('');
  }
  function head(title, sub) {
    return '<div style="display:grid;grid-template-columns:minmax(0,1fr) 48px 52px 54px;gap:8px;font-size:11px;color:var(--muted);font-weight:700;margin-top:8px"><span>' + title + '</span><span style="text-align:right">пристр.</span><span style="text-align:right">перегл.</span><span style="text-align:right">до ' + D.days + ' дн.</span></div>';
  }
  function chart() {
    var s = D.series; if (!s.length) return '';
    var max = Math.max.apply(null, [1].concat(s.map(function (x) { return Number(x.devices); }))), n = s.length, w = 100 / n;
    var bars = s.map(function (x, i) { var h = Math.round(Number(x.devices) * 100 / max); return '<div title="' + esc(x.day) + ': ' + x.devices + ' пристр., ' + x.hits + ' перегл." style="flex:1;display:flex;align-items:flex-end;height:100%"><div style="width:100%;height:' + Math.max(h, x.devices > 0 ? 3 : 0) + '%;background:var(--gold);border-radius:2px 2px 0 0;opacity:.9"></div></div>'; }).join('');
    return '<div style="display:flex;gap:' + (n > 45 ? 0 : 2) + 'px;height:90px;margin:10px 0 4px;align-items:flex-end">' + bars + '</div><div class="sub" style="display:flex;justify-content:space-between;margin:0;font-size:11px"><span>' + esc(s[0].day) + '</span><span>унікальні пристрої на день (макс. ' + max + ')</span><span>' + esc(s[n - 1].day) + '</span></div>';
  }
  var MS_ROWS = [
    ['profiles', '👤 Створили профіль у кабінеті', null], ['legs', '🎯 Записали хоч один лег (лічильник)', 'legs'], ['legs_ghost', '👻 …з них гра з тінню', 'legs'], ['drills', '🏋️ Робили вправи', 'drills'],
    ['goals', '🎯 Поставили ціль', 'goals'], ['plans', '📅 Склали план', 'plans'], ['reflects', '📓 Рефлексія після тренування', 'reflects'], ['duels', '🥊 Надсилали виклик на дуель', 'duels'],
    ['checkouts', '🔢 Тренували закриття', null], ['local_events', '🏆 Додали локальні ігри', null], ['skills', '📓 Записи в щоденнику', null], ['feedback', '💬 Надсилали відгуки', 'feedback']
  ];
  function viewMsUse() {
    var m = {}; D.ms.forEach(function (r) { m[r.metric] = r; });
    var acc = (m.accounts || {}).users || 0, prof = (m.profiles || {}).users || 0, base = prof || acc || 1;
    var h = '<div class="ms-card"><b>🧩 Реальне використання кабінету</b><p class="sub" style="margin:4px 0 6px">Із записів у базі (не залежить від лічильників). Відсоток від гравців із профілем (' + prof + ').</p>' +
      '<div class="sub" style="margin:0 0 6px">Акаунтів: <b>' + acc + '</b> · заходили за 30 днів: <b>' + ((m.accounts || {}).users30 || 0) + '</b></div>' +
      '<div style="display:grid;grid-template-columns:minmax(0,1fr) 50px 54px 54px;gap:8px;font-size:11px;color:var(--muted);font-weight:700"><span>Функція</span><span style="text-align:right">гравців</span><span style="text-align:right">записів</span><span style="text-align:right">за 30 дн.</span></div>';
    MS_ROWS.forEach(function (x) {
      var r = m[x[0]] || { users: 0, rows_cnt: 0, users30: null }, pc = Math.round(Number(r.users) * 100 / base), low = pc < 10 && x[0] !== 'profiles';
      h += '<div style="padding:7px 0;border-top:1px solid var(--line);font-size:13px"><div style="display:grid;grid-template-columns:minmax(0,1fr) 50px 54px 54px;gap:8px;align-items:center"><span style="min-width:0">' + x[1] + '</span><b style="text-align:right">' + r.users + '</b><span class="sub" style="margin:0;text-align:right">' + r.rows_cnt + '</span><span style="text-align:right">' + (r.users30 == null ? '—' : r.users30) + '</span></div>' +
        '<div style="height:5px;border-radius:3px;background:var(--bg);margin-top:5px"><div style="height:5px;border-radius:3px;width:' + Math.min(100, pc) + '%;background:' + (low ? '#f5a35a' : '#6fdc9a') + '"></div></div></div>';
    });
    return h + '</div>';
  }
  function view() {
    if (!D.admin) return '<div class="ms-warn">Розділ доступний лише адміністратору.</div>';
    var t = totalRow(), first = D.series.filter(function (x) { return Number(x.hits) > 0; })[0];
    var h = '<div class="ms-card" style="border-color:var(--gold)"><div class="ms-row" style="justify-content:space-between;align-items:center"><b>📊 Аналітика</b><span class="ms-row" style="gap:6px">' +
      [7, 30, 90].map(function (d) { return '<button type="button" class="ms-btn sm ' + (D.days === d ? '' : 'sec') + '" data-us="days" data-d="' + d + '">' + d + ' дн.</button>'; }).join('') + '</span></div>' +
      (D.err ? '<div class="ms-warn" style="margin-top:8px">' + esc(D.err) + '</div>' : '') +
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px"><div class="ms-item" style="display:block;text-align:center"><div style="font-size:22px;font-weight:800;color:var(--gold)">' + t.devices + '</div><div class="sub" style="margin:0;font-size:11px">унікальних пристроїв ' + trend(Number(t.devices), Number(t.devices_prev)) + '</div></div>' +
      '<div class="ms-item" style="display:block;text-align:center"><div style="font-size:22px;font-weight:800;color:var(--gold)">' + t.hits + '</div><div class="sub" style="margin:0;font-size:11px">переглядів розділів</div></div>' +
      '<div class="ms-item" style="display:block;text-align:center"><div style="font-size:22px;font-weight:800;color:var(--gold)">' + t.days_active + '</div><div class="sub" style="margin:0;font-size:11px">днів з активністю</div></div></div>' + chart() +
      '<p class="sub" style="margin:8px 0 0;font-size:11px">' + (first ? 'Дані збираються від ' + esc(first.day) + '. ' : 'Даних ще немає. ') + 'Один пристрій ≈ один відвідувач (той самий телефон чи браузер). «▲/▼» порівнює з попередніми ' + D.days + ' днями. Позначка «мало» означає менше 5% відвідувачів.</p></div>';
    h += '<div class="ms-card"><b>🌐 Розділи сайту</b>' + head('Розділ') + barRows('page:', PAGE_NAMES, ['home'].concat(PAGES), t.devices) + '</div>';
    h += '<div class="ms-card"><b>👤 Вкладки «Мого простору»</b>' + head('Вкладка') + barRows('ms:', MS_NAMES, Object.keys(MS_NAMES).filter(function (k) { return k !== 'usage'; }), t.devices) + '</div>';
    h += '<div class="ms-card"><b>🖱 Дії</b>' + head('Дія') + barRows('act:', ACT_NAMES, Object.keys(ACT_NAMES), t.devices) + '</div>';
    h += viewMsUse();
    h += '<div class="ms-card"><label style="display:flex;gap:8px;align-items:center;font-size:13px"><input type="checkbox" data-us="notrack"' + (ls('vfd_notrack') === '1' ? ' checked' : '') + '> Не рахувати мої візити з цього пристрою</label><p class="sub" style="margin:6px 0 0;font-size:11px">Вмикайте на своїх пристроях, щоб власні перевірки не впливали на статистику.</p></div>';
    return h;
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-us="days"]'); if (!b || !b.closest('#my-space')) return;
    D.days = Number(b.getAttribute('data-d')); fetchAll().then(function () { MS().render(); }); MS().render();
  });
  document.addEventListener('change', function (e) {
    if (e.target && e.target.getAttribute && e.target.getAttribute('data-us') === 'notrack') { ls('vfd_notrack', e.target.checked ? '1' : null); }
  });

  window.__msExt = window.__msExt || [];
  E = { id: 'usage', label: '📊 Аналітика', view: view, load: load, hidden: function () { return !D.admin; }, reset: function () { D.admin = false; D.rep = []; D.series = []; D.ms = []; } };
  window.__msExt.push(E);
})();
