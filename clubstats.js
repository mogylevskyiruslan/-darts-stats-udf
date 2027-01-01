/* ВФД · «Мій простір» → «Клубні турніри»: статистика з турнірів, створених на сторінці turnir.html.
   Видима лише самому гравцеві; на рейтинг ВФД та офіційні рекорди не впливає. */
(function () {
  'use strict';
  var C = { list: [] };
  function MS() { return window.__ms; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function dmy(s) { var p = String(s || '').split('-'); return p.length === 3 ? p[2] + '.' + p[1] + '.' + p[0] : ''; }
  function f1(x) { return x.toFixed(1).replace('.', ','); }
  function load() {
    // розділ необов'язковий: якщо функції в базі ще немає, вкладка просто не з'являється
    return Promise.resolve(MS().sb().rpc('t_my_club')).then(function (r) { C.list = r && !r.error && Array.isArray(r.data) ? r.data : []; }, function () { C.list = []; });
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
  function st(v, l) { return '<div class="ms-stat"><b>' + v + '</b><span>' + l + '</span></div>'; }
  function stage(x) { return x.grp ? 'група ' + 'ABCDEFGHIJKLMNOP'.charAt(x.grp - 1) : x.key === 'k3' ? 'за 3-тє місце' : { 2: 'фінал', 4: '1/2 фіналу' }[+x.key.slice(1).split('-')[0]] || '1/' + (+x.key.slice(1).split('-')[0]) / 2 + ' фіналу'; }
  function view() {
    var t = sum(C.list), g = groups();
    return '<div class="ms-card"><h3 style="margin-top:0">Клубні турніри</h3><p style="color:var(--muted);font-size:13px;margin:0 0 12px">Цей розділ бачите лише ви. Він не впливає на рейтинг ВФД та офіційні рекорди.</p><div class="ms-stats">' +
      st(g.length, 'турнірів') + st(t.w + ' / ' + t.m, 'перемог / матчів') + st(t.avg, 'середній набір') + st(t.avg9, 'перші 9 дротиків') + st(t.n180, '180') + st(t.n140, '140+') + st(t.hi || '–', 'найвище закриття') + st(t.best || '–', 'найкоротший лег') + st(t.co, 'подвоєння') + '</div>' +
      (t.n < t.m ? '<p style="color:var(--muted);font-size:13px;margin:12px 0 0">Матчів без лічильника: ' + (t.m - t.n) + '. Вони враховані лише в перемогах.</p>' : '') + '</div>' +
      g.map(function (q) {
        var s = sum(q.l);
        return '<details class="ms-card cs-t"><summary><b>' + esc(q.x.title) + '</b><small>' + dmy(q.x.day) + (q.x.place ? ' · ' + esc(q.x.place) : '') + ' · перемог ' + s.w + ' з ' + s.m + ' · середній ' + s.avg + '</small></summary>' +
          q.l.map(function (x) { return '<div class="cs-m"><span><b>' + esc(x.opp) + '</b><small>' + stage(x) + (x.st ? ' · середній ' + f1(x.st.darts ? x.st.pts / x.st.darts * 3 : 0) + (x.st.n180 ? ' · 180: ' + x.st.n180 : '') + (x.st.hi ? ' · закриття ' + x.st.hi : '') : '') + '</small></span><b class="' + (x.w > x.l ? 'cs-w' : 'cs-l') + '">' + x.w + ':' + x.l + '</b></div>'; }).join('') +
          '<a class="ms-btn sec sm" style="display:inline-block;margin-top:12px;text-decoration:none" href="turnir.html#' + esc(q.x.code) + '">Відкрити турнір</a></details>';
      }).join('');
  }
  var css = document.createElement('style');
  css.textContent = '.cs-t summary{cursor:pointer;overflow-wrap:anywhere}.cs-t small{display:block;color:var(--muted);font-size:12px;font-weight:400;margin-top:3px}.cs-m{display:flex;justify-content:space-between;gap:12px;align-items:center;border-top:1px solid var(--line);padding:9px 0;font-size:14px}.cs-t summary+.cs-m{margin-top:10px}.cs-m span{min-width:0;overflow-wrap:anywhere}.cs-m>b{font-size:17px}.cs-w{color:#2e9e63}.cs-l{color:var(--muted)}';
  document.head.appendChild(css);
  window.__msExt = window.__msExt || [];
  window.__msExt.push({
    id: 'club', label: '🏠 Клубні турніри', view: view, load: load, hidden: function () { return !C.list.length; },
    exportSheets: function () {
      return C.list.length ? [{ name: 'Клубні турніри', rows: [['Дата', 'Турнір', 'Етап', 'Суперник', 'Леги', 'Середній', '180', 'Закриття']].concat(C.list.map(function (x) { return [dmy(x.day), x.title, stage(x), x.opp, x.w + ':' + x.l, x.st && x.st.darts ? Math.round(x.st.pts / x.st.darts * 30) / 10 : '', x.st ? x.st.n180 : '', x.st && x.st.hi || '']; })) }] : [];
    },
    reset: function () { C.list = []; }
  });
})();
