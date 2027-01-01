/* ВФД · «Мій простір» → журнал ігор: турніри зі сторінки turnir.html додаються самі.
   Видимі лише самому гравцеві; які турніри сюди потрапляють, визначає адміністратор (t_class). */
(function () {
  'use strict';
  var C = { list: [], go: false };
  function MS() { return window.__ms; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function dmy(s) { var p = String(s || '').split('-'); return p.length === 3 ? p[2] + '.' + p[1] + '.' + p[0] : ''; }
  function f1(x) { return x.toFixed(1).replace('.', ','); }
  function load() {
    // необов'язково: якщо функції в базі ще немає, журнал працює як раніше
    Promise.resolve(MS().sb().rpc('t_me')).then(function (r) { var g = !!(r && !r.error && r.data && r.data.create); if (g !== C.go) { C.go = g; if (document.querySelector('#my-space .ms-tabs button.on[data-t="events"]')) MS().render(); } }, function () { });
    return Promise.resolve(MS().sb().rpc('t_my_club')).then(function (r) { C.list = r && !r.error && Array.isArray(r.data) ? r.data : []; }, function () { C.list = []; }).then(merge);
  }
  function sum(L) {
    var o = { m: L.length, w: 0, n: 0, pts: 0, darts: 0, n180: 0, n140: 0, n100: 0, hi: 0, best: 0, dt: 0, dh: 0, f9: 0, f9d: 0 };
    L.forEach(function (x) {
      if (x.w > x.l) o.w++; var s = x.st; if (!s) return; o.n++;
      ['pts', 'darts', 'n180', 'n140', 'n100', 'dt', 'dh', 'f9', 'f9d'].forEach(function (k) { o[k] += s[k]; });
      o.hi = Math.max(o.hi, s.hi); if (s.best) o.best = o.best ? Math.min(o.best, s.best) : s.best;
    });
    o.avg = o.darts ? f1(o.pts / o.darts * 3) : '–'; o.avg9 = o.f9d ? f1(o.f9 / o.f9d * 3) : '–'; o.co = o.dt ? Math.round(o.dh / o.dt * 100) + '%' : '–'; return o;
  }
  function groups() { var by = {}, out = []; C.list.forEach(function (x) { if (!by[x.code]) { by[x.code] = { x: x, l: [] }; out.push(by[x.code]); } by[x.code].l.push(x); }); return out; }
  function stage(x) { return x.grp ? 'група ' + 'ABCDEFGHIJKLMNOP'.charAt(x.grp - 1) : x.key === 'k3' ? 'за 3-тє місце' : { 2: 'фінал', 4: '1/2 фіналу' }[+x.key.slice(1).split('-')[0]] || '1/' + (+x.key.slice(1).split('-')[0]) / 2 + ' фіналу'; }
  // ---------- журнал ігор: турнір = один запис, рахується разом із ручними ----------
  function hk() { return 'ms_thide_' + (MS().uid() || ''); }
  function hid() { try { return JSON.parse(localStorage.getItem(hk()) || '[]'); } catch (e) { return []; } }
  function setHid(a) { try { localStorage.setItem(hk(), JSON.stringify(a)); } catch (e) { } }
  function merge() {
    var D = MS().data(), h = hid(), own = (D.events || []).filter(function (e) { return !e.tour; });
    var add = groups().filter(function (g) { return h.indexOf(g.x.code) < 0; }).map(function (g) {
      var s = sum(g.l), co = [], lw = 0, ll = 0, a = s.darts ? Math.round(s.pts / s.darts * 300) / 100 : null;
      g.l.forEach(function (x) { lw += x.w; ll += x.l; if (x.st && x.st.co) co = co.concat(x.st.co); });
      return { id: 't:' + g.x.code, tour: g, event_date: g.x.day, title: g.x.title, avg_tournament: a, avg_game: a, legs_played: lw + ll, legs_won: lw, c180: s.n180, c140: s.n140, c100: s.n100, checkouts100: co, bull_checkouts: 0, best_legs: s.best ? [s.best] : [], notes: null, m: s.m, mw: s.w };
    });
    D.events = own.concat(add).sort(function (a, b) { return a.event_date < b.event_date ? 1 : a.event_date > b.event_date ? -1 : 0; });
  }
  function item(e) {
    var g = e.tour, q = g.x, s = sum(g.l);
    return '<div class="cs-i"><details><summary><b>🎯 ' + esc(q.title) + '</b> · ' + dmy(q.day) + (q.level === 'reg' ? ' <span class="ms-badge">регіональний</span>' : '') + (q.status !== 'done' ? ' <span class="ms-badge">триває</span>' : '') +
      '<small>' + (q.place ? esc(q.place) + ' · ' : '') + 'сер. ' + s.avg + ' · матчі ' + s.w + '/' + s.m + ' · леги ' + e.legs_won + '/' + e.legs_played + ' · 180: ' + s.n180 + (s.hi ? ' · закриття ' + s.hi : '') + (s.best ? ' · лег ' + s.best : '') + '</small></summary>' +
      g.l.map(function (x) { return '<div class="cs-m"><span><b>' + esc(x.opp) + '</b><small>' + stage(x) + (x.st ? ' · середній ' + f1(x.st.darts ? x.st.pts / x.st.darts * 3 : 0) + (x.st.n180 ? ' · 180: ' + x.st.n180 : '') + (x.st.hi ? ' · закриття ' + x.st.hi : '') : ' · без лічильника') + '</small></span><b class="' + (x.w > x.l ? 'cs-w' : 'cs-l') + '">' + x.w + ':' + x.l + '</b></div>'; }).join('') +
      '<p class="sub" style="margin:10px 0">' + (s.n ? 'Перші 9 дротиків: ' + s.avg9 + ' · подвоєння: ' + s.co : '') + '</p><a class="ms-btn sec sm" style="display:inline-block;text-decoration:none;margin-bottom:8px" href="turnir.html#' + esc(q.code) + '">Відкрити турнір</a></details><button class="ms-x" data-thide="' + esc(q.code) + '" type="button" title="Сховати цей турнір" aria-label="Сховати: ' + esc(q.title) + '">🙈</button></div>';
  }
  function foot() { var go = C.go ? '<p style="margin:12px 0 0"><a class="ms-btn sm" style="display:inline-block;text-decoration:none" href="turnir.html">🎯 Турніри і ліги (бета)</a></p>' : ''; var n = hid().filter(function (c) { return C.list.some(function (x) { return x.code === c; }); }).length; return go + (n ? '<p style="margin:10px 0 0"><button type="button" class="ms-btn sec sm" data-tunhide="1">Показати сховані турніри (' + n + ')</button></p>' : ''); }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-thide],[data-tunhide]'); if (!b || !b.closest('#my-space')) return;
    if (b.hasAttribute('data-tunhide')) { setHid([]); merge(); MS().render(); return; }
    var c = b.getAttribute('data-thide'), h = hid(); if (h.indexOf(c) < 0) h.push(c); setHid(h); merge(); MS().render();
    MS().toast('Сховано з журналу і статистики', function () { setHid(hid().filter(function (x) { return x !== c; })); merge(); MS().render(); });
  });
  window.__tour = { item: item, foot: foot, any: function () { return C.list.length > 0; } };
  var css = document.createElement('style');
  css.textContent = '.cs-i{display:flex;gap:10px;align-items:flex-start;border-bottom:1px solid var(--line);padding:9px 0;font-size:14px}.cs-i details{flex:1;min-width:0}.cs-i summary{cursor:pointer;overflow-wrap:anywhere}.cs-i small{display:block;color:var(--muted);font-size:12px;font-weight:400;margin-top:3px}.cs-m{display:flex;justify-content:space-between;gap:12px;align-items:center;border-top:1px solid var(--line);padding:9px 0}.cs-i summary+.cs-m{margin-top:10px}.cs-m span{min-width:0;overflow-wrap:anywhere}.cs-m>b{font-size:17px}.cs-w{color:#2e9e63}.cs-l{color:var(--muted)}';
  document.head.appendChild(css);
  window.__msExt = window.__msExt || [];
  window.__msExt.push({
    id: 'club', label: 'Турніри', view: function () { return ''; }, load: load, hidden: function () { return true; },   // без окремої вкладки: усе в журналі ігор
    exportSheets: function () {
      return C.list.length ? [{ name: 'Матчі турнірів', rows: [['Дата', 'Турнір', 'Етап', 'Суперник', 'Леги', 'Середній', '180', 'Закриття']].concat(C.list.map(function (x) { return [dmy(x.day), x.title, stage(x), x.opp, x.w + ':' + x.l, x.st && x.st.darts ? Math.round(x.st.pts / x.st.darts * 30) / 10 : '', x.st ? x.st.n180 : '', x.st && x.st.hi || '']; })) }] : [];
    },
    reset: function () { C.list = []; C.go = false; }
  });
})();
