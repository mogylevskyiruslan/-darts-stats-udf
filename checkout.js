/* ВФД · «Навчання» · калькулятор закриттів: вводиш рахунок, бачиш маршрут на 1–3 дротики і запасні варіанти.
   Можна відмічати кидки («Кинув»), і рахунок оновлюється. */
(function () {
  'use strict';
  var C = { val: '', hist: [], msg: '' };
  function MS() { return window.__ms; }
  function esc(s) { return MS() ? MS().esc(s) : String(s); }

  var TH = (function () {
    var t = [], n;
    function sc(n) { return n === 20 ? .5 : n === 19 ? .55 : n === 18 ? .6 : n === 17 ? .7 : n === 16 ? .75 : n === 15 ? .8 : .9; }
    function tc(n) { return n === 20 ? 1 : n === 19 ? 1.1 : n === 18 ? 1.3 : n === 17 ? 1.4 : n === 16 ? 1.7 : n === 15 ? 1.8 : 2.3; }
    function dc(n) { return { 20: .5, 16: .6, 10: .75, 8: .8, 18: .85, 12: .9, 4: 1.05, 6: 1.3, 14: 1.3, 2: 1.6, 1: 2 }[n] || (n % 2 ? 1.8 : 1.5); }
    for (n = 1; n <= 20; n++) {
      t.push({ v: n, lab: 'S' + n, c: sc(n), d: false });
      t.push({ v: 3 * n, lab: 'T' + n, c: tc(n), d: false });
      t.push({ v: 2 * n, lab: 'D' + n, c: 3, d: true, cl: dc(n) });
    }
    t.push({ v: 25, lab: 'O/B', c: 1.6, d: false });
    t.push({ v: 50, lab: 'Бул', c: 3.2, d: true, cl: 2.5 });
    return t;
  })();
  var DB = TH.filter(function (x) { return x.d; });
  // Основні маршрути для 41–170 (класична таблиця закриттів); для решти рахунків маршрути рахуються.
  var CHART = (function () {
    var raw = '170 T20 T20 Бул|167 T20 T19 Бул|164 T20 T18 Бул|161 T20 T17 Бул|160 T20 T20 D20|158 T20 T20 D19|157 T20 T19 D20|156 T20 T20 D18|155 T20 T19 D19|154 T20 T18 D20|153 T20 T19 D18|152 T20 T20 D16|151 T20 T17 D20|' +
      '150 T20 T20 D15|149 T20 T19 D16|148 T20 T20 D14|147 T20 T17 D18|146 T20 T18 D16|145 T20 T19 D14|144 T20 T20 D12|143 T20 T17 D16|142 T20 Бул D16|141 T20 T19 D12|140 T20 T20 D10|139 T20 T19 D11|138 T20 T18 D12|137 T20 T15 D16|136 T20 T20 D8|135 O/B T20 Бул|134 T20 T14 D16|133 T19 T20 D8|132 O/B T19 Бул|131 T20 T13 D16', m = {};
    raw.split('|').forEach(function (r) { var a = r.split(' '); m[a[0]] = a.slice(1); });
    // 41–130: у таблиці прості числа означають сингл, 25 = зовнішній бул, 50 = бул
    '130 T20 20 50|129 T19 T20 D6|128 T18 T18 D10|127 T20 T17 D8|126 T19 T19 D6|125 50 25 50|124 T20 14 50|123 T19 16 50|122 T18 18 50|121 T17 T18 D8|120 T20 20 D20|119 T19 T12 D13|118 T20 18 D20|117 T20 17 D20|116 T20 20 D18|115 T19 18 D20|114 T20 14 D20|113 T19 16 D20|112 T20 20 D16|111 T19 14 D20|110 T18 16 D20|109 T20 17 D16|108 T20 16 D16|107 T20 15 D16|106 T20 14 D16|105 T19 16 D16|104 T20 12 D16|103 T20 11 D16|102 T20 10 D16|101 T19 12 D16|100 T20 D20|99 T19 10 D16|98 T18 12 D16|97 T19 D20|96 T20 D18|95 T20 3 D16|94 T18 D20|93 T19 D18|92 T20 D16|91 T17 D20|90 T20 D15|89 T19 D16|88 T20 D14|87 T17 D18|86 T18 D16|85 T19 D14|84 T20 D12|83 T17 D16|82 50 D16|81 T15 D18|80 T16 D16|79 T19 D11|78 T18 D12|77 T15 D16|76 T20 D8|75 T17 D12|74 T14 D16|73 T19 D8|72 T20 D6|71 T13 D16|70 T18 D8|69 T11 D18|68 T20 D4|67 T17 D8|66 50 D8|65 25 D20|64 T16 D8|63 T17 D6|62 T10 D16|61 T15 D8|60 20 D20|59 19 D20|58 18 D20|57 17 D20|56 16 D20|55 15 D20|54 14 D20|53 13 D20|52 20 D16|51 19 D16|50 18 D16|49 17 D16|48 16 D16|47 15 D16|46 14 D16|45 13 D16|44 12 D16|43 11 D16|42 10 D16|41 9 D16'.split('|').forEach(function (r) {
      var a = r.split(' ');
      m[a[0]] = a.slice(1).map(function (x) { return /^\d+$/.test(x) ? (x === '50' ? 'Бул' : x === '25' ? 'O/B' : 'S' + x) : x; });
    });
    return m;
  })();
  function routes(s, n, max) {
    var res = {}, a, b, c;
    function add(arr) {
      var sum = 0, cost = 0, i;
      for (i = 0; i < arr.length; i++) { sum += arr[i].v; cost += i === arr.length - 1 ? arr[i].cl : arr[i].c; }
      if (sum !== s) return;
      var head = arr.slice(0, -1).sort(function (x, y) { return y.v - x.v || (x.lab < y.lab ? -1 : 1); }), all = head.concat([arr[arr.length - 1]]);
      var key = all.map(function (x) { return x.lab; }).join('>');
      if (!res[key] || res[key].cost > cost) res[key] = { cost: cost, route: all.map(function (x) { return x.lab; }) };
    }
    if (n === 1) for (a = 0; a < DB.length; a++) add([DB[a]]);
    else if (n === 2) for (a = 0; a < TH.length; a++) for (b = 0; b < DB.length; b++) { if (TH[a].v + DB[b].v === s) add([TH[a], DB[b]]); }
    else for (a = 0; a < TH.length; a++) for (b = a; b < TH.length; b++) for (c = 0; c < DB.length; c++) { if (TH[a].v + TH[b].v + DB[c].v === s) add([TH[a], TH[b], DB[c]]); }
    return Object.keys(res).map(function (k) { return res[k]; }).sort(function (x, y) { return x.cost - y.cost; }).slice(0, max);
  }
  function minN(s) { for (var n = 1; n <= 3; n++) if (routes(s, n, 1).length) return n; return 0; }
  function darts(n) { return n === 1 ? '1 дротик' : n + ' дротики'; }
  function chip(l) {
    var c = l[0] === 'T' ? 'ck-t' : l[0] === 'D' ? 'ck-d' : l === 'Бул' ? 'ck-b' : l === 'O/B' ? 'ck-o' : 'ck-s';
    return '<span class="ck-chip ' + c + '">' + esc(l) + '</span>';
  }
  function routeHtml(r) { return r.route.map(chip).join('<span class="ck-ar">→</span>'); }
  function setup(s) { // найкраща підготовка, коли закриття немає
    var best = null;
    TH.forEach(function (t) {
      var a = s - t.v; if (a < 2) return;
      var n = a <= 170 ? minN(a) : 0, key = [n ? n : 9, n ? routes(a, n, 1)[0].cost + t.c * 0.5 : 99, -t.v];
      if (!best || key[0] < best.k[0] || (key[0] === best.k[0] && (key[1] < best.k[1] || (key[1] === best.k[1] && key[2] < best.k[2])))) best = { t: t, a: a, n: n, k: key };
    });
    return best;
  }

  function result() {
    var s = Number(C.val);
    if (!C.val) return '<div class="ck-hint">Введи, скільки лишилось, і я покажу, як закривати.</div>';
    if (s > 999) return '<div class="ck-hint">Максимум 999.</div>';
    if (s === 1) return '<div class="pl-vd" style="border-color:#ff8a8a">1 закрити неможливо: треба закінчувати дублем.</div>';
    if (s === 0) return '';
    var n = s <= 170 ? minN(s) : 0, h = '';
    if (n) {
      var rs = routes(s, n, 6), main = null, short = null;
      if (CHART[s]) {
        var ck = CHART[s].join('>'); main = { route: CHART[s] };
        if (CHART[s].length > n) short = rs[0];
        rs = rs.filter(function (r) { return r.route.join('>') !== ck; });
        rs = [main].concat(rs).slice(0, 5);
      }
      var mlen = rs[0].route.length;
      h += '<div class="ck-main"><div class="ck-lab">Закриття на ' + darts(mlen) + '</div><div class="ck-route">' + routeHtml(rs[0]) + '</div></div>';
      if (short) h += '<div class="ck-alt"><div class="ck-lab">Коротший шлях: ' + darts(n) + '</div><div class="ck-route sm">' + routeHtml(short) + '</div></div>';
      rs = rs.filter(function (r) { return !short || r.route.join('>') !== short.route.join('>'); });
      if (rs.length > 1) h += '<div class="ck-alt"><div class="ck-lab">Інші варіанти</div>' + rs.slice(1).map(function (r) { return '<div class="ck-route sm">' + routeHtml(r) + '</div>'; }).join('') + '</div>';
      if (mlen < 3) {
        var r3 = routes(s, 3, 2).filter(function (r) { return r.route.length === 3; });
        if (r3.length) h += '<div class="ck-alt"><div class="ck-lab">Якщо лишилось 3 дротики (запасний шлях)</div>' + r3.map(function (r) { return '<div class="ck-route sm">' + routeHtml(r) + '</div>'; }).join('') + '</div>';
      }
      var dbl = rs[0].route[rs[0].route.length - 1];
      h += '<p class="sub" style="margin:10px 0 0;font-size:12px">Закриваєш на ' + esc(dbl) + (mlen === 3 ? '. Маршрут розрахований так, щоб після двох дротиків лишився зручний дабл.' : '.') + '</p>';
    } else {
      var su = setup(s);
      h += '<div class="pl-vd" style="border-color:#f5a35a"><b>' + (s > 170 ? 'Понад 170: за один підхід не закривається.' : s + ': за три дротики не закривається.') + '</b>';
      if (su) h += '<div style="margin-top:6px">Підготовка: ' + chip(su.t.lab) + ' → лишиться <b>' + su.a + '</b>' + (su.n ? ' (' + darts(su.n) + ' на закриття)' : '') + '.</div>';
      h += '</div>';
    }
    if (n && n <= 3) h += hits(s);
    return h;
  }
  function hits(s) {
    var L = ['T20', 'T19', 'T18', 'S20', 'S19', 'S18', 'O/B', 'Бул'];
    return '<div class="ck-alt"><div class="ck-lab">Кинув? Відміть влучання, рахунок оновиться</div><div class="ck-hits">' +
      L.map(function (l) { return '<button type="button" class="ck-hit" data-ck="hit" data-l="' + esc(l) + '">' + esc(l) + '</button>'; }).join('') +
      (C.hist.length ? '<button type="button" class="ck-hit" data-ck="undo">↩ назад</button>' : '') + '</div></div>';
  }
  function val(l) { return l === 'Бул' ? 50 : l === 'O/B' ? 25 : (l[0] === 'T' ? 3 : l[0] === 'D' ? 2 : 1) * Number(l.slice(1)); }
  function body() {
    var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'];
    return '<div class="ms-card"><div class="ck-disp"><span class="ck-dl">Лишилось</span><span class="ck-dv" id="ck-dv">' + (C.val || '—') + '</span></div>' +
      (C.msg ? '<div class="ck-msg">' + esc(C.msg) + '</div>' : '') +
      '<div class="ck-pad">' + keys.map(function (k) { return '<button type="button" data-ck="key" data-k="' + k + '">' + k + '</button>'; }).join('') + '</div></div>' +
      '<div class="ms-card" id="ck-res">' + result() + '</div>' +
      '<p class="sub" style="font-size:11px;margin:4px 2px">Маршрути підібрані за звичними схемами: спершу високі тріпли, закриття на улюблені дабли (D20, D16, D10, D8). Це поради, а не єдино можливі шляхи.</p>';
  }
  function view() { return '<div id="ck-root">' + body() + '</div>'; }
  function redraw() { var r = document.getElementById('ck-root'); if (r) r.innerHTML = body(); }
  function key(k) {
    C.msg = '';
    if (k === 'C') { C.val = ''; C.hist = []; }
    else if (k === '⌫') C.val = C.val.slice(0, -1);
    else if (C.val.length < 3) C.val = (C.val === '0' ? '' : C.val) + k;
    if (window.__track && C.val.length === 1 && k !== '⌫') window.__track('act:checkout_calc');
    redraw();
  }
  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('[data-ck]'); if (!el || !el.closest('#ck-root')) return;
    var a = el.getAttribute('data-ck');
    if (a === 'key') key(el.getAttribute('data-k'));
    else if (a === 'undo') { var p = C.hist.pop(); if (p != null) C.val = String(p); C.msg = ''; redraw(); }
    else if (a === 'hit') {
      var l = el.getAttribute('data-l'), s = Number(C.val), v = val(l), after = s - v;
      if (after < 0 || after === 1) C.msg = 'Перебір: ' + s + ' − ' + v + '. Рахунок лишається ' + s + '.';
      else if (after === 0) { if (l[0] === 'D' || l === 'Бул') { C.msg = 'Закрито! 🎉'; C.val = ''; C.hist = []; } else C.msg = 'Закривати треба дублем. Рахунок лишається ' + s + '.'; }
      else { C.hist.push(s); C.val = String(after); C.msg = ''; }
      redraw();
    }
  });
  document.addEventListener('keydown', function (e) {
    if (!document.getElementById('ck-root') || e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target && e.target.tagName; if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return;
    if (/^[0-9]$/.test(e.key)) { e.preventDefault(); key(e.key); } else if (e.key === 'Backspace') { e.preventDefault(); key('⌫'); } else if (e.key === 'Escape') key('C');
  });
  var st = document.createElement('style');
  st.textContent = [
    '.ck-disp{display:flex;align-items:baseline;justify-content:space-between;background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:10px 16px}',
    '.ck-dl{color:var(--muted);font-size:13px}.ck-dv{font:800 44px Montserrat,Inter,sans-serif;color:var(--gold);letter-spacing:1px}',
    '.ck-msg{margin-top:8px;font-size:13px;color:#f5a35a}',
    '.ck-pad{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px;max-width:360px;margin-left:auto;margin-right:auto}',
    '.ck-pad button{padding:15px 0;border-radius:12px;border:1px solid var(--line);background:var(--panel-2);color:var(--cream);font:700 20px Inter,sans-serif;cursor:pointer;touch-action:manipulation}',
    '.ck-pad button:active{background:var(--royal)}',
    '.ck-hint{color:var(--muted);font-size:14px;text-align:center;padding:8px 0}',
    '.ck-lab{font-size:12px;color:var(--muted);font-weight:700;margin-bottom:6px}',
    '.ck-main{padding-bottom:4px}.ck-route{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:4px 0}.ck-route.sm{margin:6px 0}',
    '.ck-chip{display:inline-block;min-width:46px;text-align:center;padding:9px 12px;border-radius:10px;font:800 18px Inter,sans-serif;background:var(--panel-2);border:1px solid var(--line)}',
    '.ck-route.sm .ck-chip{font-size:14px;padding:6px 9px;min-width:38px}',
    '.ck-t{background:#c0392b;color:#fff;border-color:#c0392b}.ck-d{background:#2e8b57;color:#fff;border-color:#2e8b57}.ck-b{background:#f5c518;color:#101535;border-color:#f5c518}.ck-o{background:#7bc89a;color:#101535;border-color:#7bc89a}.ck-s{background:#e9dfbf;color:#101535;border-color:#e9dfbf}',
    '.ck-ar{color:var(--muted)}.ck-alt{margin-top:14px;padding-top:10px;border-top:1px solid var(--line)}',
    '.ck-hits{display:flex;flex-wrap:wrap;gap:8px}.ck-hit{padding:10px 14px;border-radius:10px;border:1px solid var(--line);background:var(--panel-2);color:var(--cream);font:700 14px Inter,sans-serif;cursor:pointer}'
  ].join('\n');
  document.head.appendChild(st);
  window.__checkout = { routes: routes, minN: minN, chart: CHART };
  if (window.__learn) window.__learn.register({ id: 'checkout', icon: '🧮', title: 'Калькулятор закриттів', desc: 'Введи рахунок і отримай маршрут закриття на 1–3 дротики та запасні варіанти. Можна відмічати кидки.', meta: 'інструмент', view: view, onOpen: function () { C.msg = ''; } });
})();
