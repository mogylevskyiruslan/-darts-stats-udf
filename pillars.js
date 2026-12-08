/* ВФД · «Мій простір» · «Стовпи фінішу»: інтерактивний розділ з 7 стовпових чисел (61, 81, 91, 101, 121, 131, 161).
   Три режими: огляд, уроки (картка + інтерактивна мішень), тренажер.
   За ідеями Jim Chatterton, «Darts Finishing Mastery: The 7 Pillars of Darts» (2022). Усі тексти й схеми написані заново.
   Підключається до розділу «Навчання» (learn.js) як один з матеріалів. */
(function () {
  'use strict';
  var ST_KEY = 'vfd_pillars_stats';
  var P = { admin: false, mode: 'overview', pi: 0, R: null, hit: null, q: null, ans: null, st: { right: 0, total: 0, streak: 0, best: 0 }, touch: null };
  var E;
  function MS() { return window.__ms; }
  function esc(s) { return MS() ? MS().esc(s) : String(s); }
  try { var _s = JSON.parse(localStorage.getItem(ST_KEY) || 'null'); if (_s && typeof _s.total === 'number') P.st = _s; } catch (e) {}
  function saveSt() { try { localStorage.setItem(ST_KEY, JSON.stringify(P.st)); } catch (e) {} }

  // ---------- дані уроків ----------
  var PIL = [
    { p: 61, why: 'Нижче 61 після зовнішнього була лишається 56–60: це два дротики (тріпл + дабл), а не «чекай на щасливий тріпл».',
      tip: 'Не женись за тріплом заради тріпла. З 83 сингл 17 лишає 66: знову вище стовпа, і наступного разу все починається з тріпла.', ex: 83 },
    { p: 81, why: 'Нижче 81 навіть при промаху тріпла в наступному підході лишиться дротик у дабл. Вище 81 без влучання в тріпл дабла не буде.',
      tip: 'Рахунок 79 і три дротики: починай з 19, а не з T13. Сингл 19 лишає 60 (нижче 61), а сингл 13 лишає 66 і ти знову «за стовпом».', ex: 104 },
    { p: 91, why: 'Від 111 до 115 звичайний T20/T19 при промаху лишає 91 і вище: закриття, де тріпл потрібен першим дротиком.',
      tip: 'Суперник на завершенні? Тоді «готувати позицію» небезпечно: наступного підходу може не бути. Краще кидати на закриття і промахнутись, ніж не кинути. З 86 це T18 і шанс на D7.', ex: 111 },
    { p: 101, why: 'Із трьома дротиками все, що понад 100, це закриття на три дротики. 101, 104, 107 і 110 стають «двома» лише коли в руці вже два дротики.',
      tip: 'Бул не для підходу, де лишилось більше одного дротика. Його місце: останній дротик підготовки, або останній дротик, коли суперник уже на завершенні.', ex: 121,
      exc: [124], excWhy: '124: зовнішній бул лишає 99, а це все одно три дротики. Бул нічого не дає, лишайся на 20-х і цілься в T20.' },
    { p: 121, why: 'Кидок в бул з 141–145 лишає 116–120. Це закриття на три дротики, але з одним тріплом, а не з двома.',
      tip: 'Тут зовнішній бул (120) навіть зручніший за бул (95): 120 це два шанси на T20 і дабл, лізти в бул не треба. З 142 бул лишає 92 або 117, обидва нижче 121.', ex: 145 },
    { p: 131, why: 'Вище 131 зазвичай потрібні два тріпли й дабл. Кидок у бул з 151–155 опускає тебе до 126–130, і потрібен лише один тріпл.',
      tip: 'З 153 сингл 20 дає 133 (T20, T19, D8: майже нереально). Зовнішній бул дає 128: T18, ще раз T18, і лишається D10.', ex: 153 },
    { p: 161, why: 'Від 181 до 185 сингл 20 лишає 161–165: це елітні закриття, які майже ніколи не заходять. Бул опускає до 156–160, що вже реальніше.',
      tip: 'З 181 і сингла 20 лишається 161 (T20, T17, Бул). З зовнішнього була лишається 156 (T20, T20, D18): складно, але значно реальніше.', ex: 181,
      exc: [184], excWhy: '184: зовнішній бул лишає 159, а це число взагалі не закривається. Бул шкодить, лишайся на 20-х і набирай максимум.' }
  ];
  PIL.forEach(function (x) { x.lo = x.p + 20; x.hi = x.p + 24; });
  function pilFor(R) { for (var i = 0; i < PIL.length; i++) if (R >= PIL[i].lo && R <= PIL[i].hi) return PIL[i]; return null; }
  function isExc(R) { var p = pilFor(R); return !!(p && p.exc && p.exc.indexOf(R) >= 0); }

  // ---------- кидки і пошук закриття ----------
  var THROWS = (function () {
    var t = [], n;
    function sc(n) { return n === 20 ? .5 : n === 19 ? .55 : n === 18 ? .6 : n === 17 ? .7 : n === 16 ? .75 : n === 15 ? .8 : .9; }
    function tc(n) { return n === 20 ? 1 : n === 19 ? 1.1 : n === 18 ? 1.3 : n === 17 ? 1.4 : n === 16 ? 1.7 : n === 15 ? 1.8 : 2.3; }
    function dc(n) { return { 20: .5, 16: .6, 10: .75, 8: .8, 18: .85, 12: .9, 4: 1.05, 6: 1.3, 14: 1.3, 2: 1.6, 1: 2 }[n] || (n % 2 ? 1.8 : 1.5); }
    for (n = 1; n <= 20; n++) {
      t.push({ v: n, lab: 'S' + n, c: sc(n), d: false });
      t.push({ v: 3 * n, lab: 'T' + n, c: tc(n), d: false });
      t.push({ v: 2 * n, lab: 'D' + n, c: 2.5, d: true, cl: dc(n) });
    }
    t.push({ v: 25, lab: 'O/B', c: 1.6, d: false });
    t.push({ v: 50, lab: 'Бул', c: 2.5, d: true, cl: 2.5 });
    return t;
  })();
  var _fc = {};
  function finish(s) {
    if (s in _fc) return _fc[s];
    var best = null, a, b, c;
    function consider(arr) { // arr: кидки у порядку виконання, останній має бути дабл
      var sum = 0, cost = 0, i;
      for (i = 0; i < arr.length; i++) { sum += arr[i].v; cost += i === arr.length - 1 ? arr[i].cl : arr[i].c; }
      if (sum !== s) return;
      if (!best || arr.length < best.n || (arr.length === best.n && cost < best.cost)) best = { n: arr.length, cost: cost, route: arr.map(function (x) { return x.lab; }) };
    }
    var D = THROWS.filter(function (x) { return x.d; });
    if (s >= 2 && s <= 170) {
      for (a = 0; a < D.length; a++) consider([D[a]]);
      for (a = 0; a < THROWS.length; a++) for (b = 0; b < D.length; b++) if (THROWS[a].v + D[b].v === s) consider([THROWS[a], D[b]]);
      if (!best) {
        for (a = 0; a < THROWS.length; a++) for (b = 0; b < THROWS.length; b++) {
          if (THROWS[b].v > THROWS[a].v) continue;
          for (c = 0; c < D.length; c++) if (THROWS[a].v + THROWS[b].v + D[c].v === s) consider([THROWS[a], THROWS[b], D[c]]);
        }
      } else if (best.n === 2) { /* найкоротший уже знайдено */ }
    }
    _fc[s] = best; return best;
  }
  function darts(n) { return n === 1 ? '1 дротик' : n + ' дротики'; }
  function finTxt(s) {
    if (s === 0) return '';
    var f = finish(s);
    if (!f) return s > 170 ? 'понад 170: не закривається за підхід' : 'не закривається';
    return darts(f.n) + ': ' + f.route.join(' → ');
  }

  // ---------- мішень ----------
  var ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  var CX = 192, CY = 192, RB = 12, ROB = 26, RT1 = 90, RT2 = 106, RD1 = 154, RD2 = 170;
  function pt(r, a) { var t = a * Math.PI / 180; return (CX + r * Math.sin(t)).toFixed(1) + ',' + (CY - r * Math.cos(t)).toFixed(1); }
  function wedge(r1, r2, a1, a2) { return 'M' + pt(r2, a1) + 'A' + r2 + ',' + r2 + ' 0 0 1 ' + pt(r2, a2) + 'L' + pt(r1, a2) + 'A' + r1 + ',' + r1 + ' 0 0 0 ' + pt(r1, a1) + 'Z'; }
  function hv(h) { return h.k === 's' ? h.n : h.k === 't' ? 3 * h.n : h.k === 'd' ? 2 * h.n : h.k === 'ob' ? 25 : 50; }
  function hlab(h) { return h.k === 's' ? 'S' + h.n : h.k === 't' ? 'T' + h.n : h.k === 'd' ? 'D' + h.n : h.k === 'ob' ? 'O/B (25)' : 'Бул (50)'; }
  function isSel(k, n) { return P.hit && P.hit.k === k && (k === 'ob' || k === 'b' || P.hit.n === n); }
  function board(R) {
    var s = '<svg viewBox="0 0 384 384" class="pl-board" role="img" aria-label="Мішень: торкніться сектору">', i;
    s += '<circle cx="' + CX + '" cy="' + CY + '" r="' + (RD2 + 4) + '" fill="#111428"/>';
    function z(k, n, d, fill) { return '<path class="pl-z' + (isSel(k, n) ? ' sel' : '') + '" data-pl="hit" data-k="' + k + '" data-n="' + n + '" d="' + d + '" fill="' + fill + '"/>'; }
    for (i = 0; i < 20; i++) {
      var n = ORDER[i], a1 = i * 18 - 9, a2 = i * 18 + 9, dark = i % 2 === 0;
      var sf = dark ? '#262a48' : '#e9dfbf', cf = dark ? '#c0392b' : '#2e8b57';
      s += z('s', n, wedge(ROB, RT1, a1, a2), sf) + z('t', n, wedge(RT1, RT2, a1, a2), cf) + z('s', n, wedge(RT2, RD1, a1, a2), sf) + z('d', n, wedge(RD1, RD2, a1, a2), cf);
      var tp = pt(RD2 + 14, i * 18).split(',');
      s += '<text x="' + tp[0] + '" y="' + (Number(tp[1]) + 4) + '" text-anchor="middle" font-size="13" font-weight="700" fill="#cfd3ec" pointer-events="none">' + n + '</text>';
    }
    s += '<circle class="pl-z' + (isSel('ob', 0) ? ' sel' : '') + '" data-pl="hit" data-k="ob" data-n="0" cx="' + CX + '" cy="' + CY + '" r="' + ROB + '" fill="#2e8b57"/>';
    s += '<circle class="pl-z' + (isSel('b', 0) ? ' sel' : '') + '" data-pl="hit" data-k="b" data-n="0" cx="' + CX + '" cy="' + CY + '" r="' + RB + '" fill="#c0392b"/>';
    if (R) { // рекомендована ціль
      if (isExc(R)) s += '<path d="' + wedge(RT1, RT2, -9, 9) + '" fill="none" stroke="#f5c518" stroke-width="3" stroke-dasharray="4 3" pointer-events="none" class="pl-rec"/>';
      else s += '<circle cx="' + CX + '" cy="' + CY + '" r="' + (ROB + 5) + '" fill="none" stroke="#f5c518" stroke-width="3" stroke-dasharray="4 3" pointer-events="none" class="pl-rec"/>';
    }
    return s + '</svg>';
  }

  // ---------- вердикт ----------
  function verdict(R, h) {
    var v = hv(h), after = R - v, pl = pilFor(R), dbl = h.k === 'd' || h.k === 'b';
    var box = function (c, t) { return '<div class="pl-vd" style="border-color:' + c + '">' + t + '</div>'; };
    var head = '<b>' + esc(hlab(h)) + '</b> (' + v + ') → ';
    if (after < 0 || after === 1) return box('#ff8a8a', head + '<b>перебір</b>: ' + R + ' − ' + v + ' = ' + after + '. Підхід втрачено.');
    if (after === 0) return dbl ? box('#6fdc9a', head + '<b>закрито! 🎉</b>') : box('#ff8a8a', head + 'на 0 лишається, але закривати треба дублем: це перебір.');
    var below = pl && after < pl.p;
    var t = head + 'лишається <b>' + after + '</b>. ';
    if (pl) t += below ? '<span style="color:#6fdc9a">✓ нижче стовпа ' + pl.p + '</span>' : '<span style="color:#ff8a8a">✗ не нижче стовпа ' + pl.p + '</span>';
    return box(below ? '#6fdc9a' : pl ? '#f5a35a' : 'var(--line)', t + '<div class="sub" style="margin:6px 0 0">Закриття: ' + esc(finTxt(after)) + '</div>');
  }

  // ---------- екрани ----------
  function seg() {
    var m = [['overview', '🧭 Огляд'], ['learn', '📖 Уроки'], ['train', '🎯 Тренажер']];
    return '<div class="ms-tabs pl-seg">' + m.map(function (x) { return '<button type="button" data-pl="mode" data-m="' + x[0] + '" class="' + (P.mode === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>';
  }
  function viewOverview() {
    var h = '<div class="ms-card"><b style="font-size:17px">Що таке стовпові числа</b>' +
      '<p style="margin:8px 0 0;font-size:14px;line-height:1.55">Закрити лег найважче через дабл. Але до нього ще треба «підвести» рахунок. Стовпові числа це сім зручних порогів: <b>61, 81, 91, 101, 121, 131 і 161</b>.</p>' +
      '<p style="margin:10px 0 0;font-size:14px;line-height:1.55">Ідея проста. Коли в тебе лишився останній дротик підходу, не гонись за максимумом очок. Краще залишити собі рахунок <b>нижче найближчого порогу</b>. Тоді на наступному підході закрити буде набагато легше.</p></div>';
    h += '<div class="ms-card"><b>Приклад</b>' +
      '<p style="margin:8px 0 0;font-size:14px;line-height:1.55">Лишилось 104, один дротик. Звична думка: кинути в 20. Але якщо влучиш у сингл, лишиться 84. Це знову вище 81, і наступного разу спершу доведеться влучати в тріпл.</p>' +
      '<p style="margin:10px 0 0;font-size:14px;line-height:1.55">Кинь у бул. Навіть якщо влучиш лише в зовнішній (25), лишиться 79. Це вже нижче 81, і закрити його значно простіше.</p></div>';
    h += '<div class="ms-card"><b>Навіщо це потрібно</b><ul class="pl-ul"><li>Менше тріплів на шляху до дабла, а отже більше шансів закрити лег.</li><li>Особливо допомагає, коли суперник уже на завершенні і права на «як вийде» немає.</li><li>Не треба нічого вчити з нуля: це лише інший вибір цілі для останнього дротика.</li></ul>' +
      '<p class="sub" style="margin:8px 0 0">Працює, коли лишився один дротик, а до порогу не більше 24 очок. Це не залізне правило, є винятки (124 і 184), їх розбираємо в уроках. Бул не кидаємо, коли в підході ще кілька дротиків.</p></div>';
    h += '<div class="ms-card"><b>Шпаргалка</b><p class="sub" style="margin:4px 0 6px">Торкніться рядка, щоб відкрити урок.</p>' +
      '<div class="pl-row pl-hd"><span>Поріг</span><span>Лишилось (1 дротик)</span><span>Після O/B</span></div>' +
      PIL.map(function (x, i) { return '<button type="button" class="pl-row pl-link" data-pl="open" data-i="' + i + '"><b>' + x.p + '</b><span>' + x.lo + '–' + x.hi + '</span><span>' + (x.lo - 25) + '–' + (x.hi - 25) + '</span></button>'; }).join('') + '</div>';
    h += '<div class="ms-row">' + btn('learn', '📖 До уроків') + btn('train', '🎯 До тренажера', true) + '</div>';
    return h + credit();
  }
  function btn(m, t, sec) { return '<button type="button" class="ms-btn sm' + (sec ? ' sec' : '') + '" style="margin-top:10px" data-pl="mode" data-m="' + m + '">' + t + '</button>'; }
  function credit() {
    return '<p class="sub" style="font-size:11px;margin:10px 2px 0">Ідея системи: Jim Chatterton, «Darts Finishing Mastery: The 7 Pillars of Darts» (2022), <span style="white-space:nowrap">www.DartsFinishing.com</span>. Тексти, приклади і схеми на цій сторінці написані заново. Для повного викладу й усіх закриттів 2–170 читайте оригінальні книги серії.</p>';
  }
  function viewLearn() {
    var x = PIL[P.pi]; if (P.R == null || P.R < x.lo || P.R > x.hi) P.R = x.ex;
    var R = P.R;
    var chips = '<div class="ms-tabs pl-chips" id="pl-chips">' + PIL.map(function (y, i) { return '<button type="button" data-pl="pil" data-i="' + i + '" class="' + (i === P.pi ? 'on' : '') + '">' + y.p + '</button>'; }).join('') + '</div>';
    var h = chips + '<div class="ms-card"><div class="ms-row" style="justify-content:space-between;align-items:baseline"><b style="font-size:20px">Стовп ' + x.p + '</b><span class="sub" style="margin:0">' + (P.pi + 1) + ' / ' + PIL.length + '</span></div>' +
      '<p class="sub" style="margin:6px 0 4px">Коли: лишилось <b>' + x.lo + '–' + x.hi + '</b> і один дротик. Мета: лишитись <b>нижче ' + x.p + '</b>.</p><p style="margin:0;font-size:14px">' + esc(x.why) + '</p></div>';
    h += '<div class="ms-card"><b>Порівняння для рахунку</b><div class="ms-tabs pl-chips" style="margin:8px 0 8px">' +
      (function () { var s = ''; for (var r = x.lo; r <= x.hi; r++) s += '<button type="button" data-pl="R" data-r="' + r + '" class="' + (r === R ? 'on' : '') + '">' + r + '</button>'; return s; })() + '</div>';
    var rows = [['Сингл 20 (максимум)', 20], ['Зовнішній бул (25)', 25], ['Бул (50)', 50]];
    h += '<div class="pl-row pl-hd" style="grid-template-columns:minmax(0,1.5fr) 52px 1fr"><span>Влучив</span><span>Лишилось</span><span>Стовп ' + x.p + '</span></div>' +
      rows.map(function (r) {
        var a = R - r[1], ok = a < x.p, f = finish(a);
        return '<div class="pl-row" style="grid-template-columns:minmax(0,1.5fr) 52px 1fr"><span>' + r[0] + '</span><b>' + a + '</b><span style="color:' + (ok ? '#6fdc9a' : '#ff8a8a') + '">' + (ok ? '✓ нижче' : '✗ не нижче') + (f ? ' · ' + darts(f.n) : '') + '</span></div>';
      }).join('');
    if (x.exc && x.exc.indexOf(R) >= 0) h += '<div class="pl-vd" style="border-color:#f5c518;margin-top:10px"><b>⚠ Виняток.</b> ' + esc(x.excWhy) + '</div>';
    else h += '<p class="sub" style="margin:10px 0 0;font-size:12px">Ціль: бул. Реалістично влучити в зовнішній бул: це «нормальний» результат, бул 50 це бонус.</p>';
    h += '</div>';
    h += '<div class="ms-card"><b>🎯 Торкніться сектору</b><p class="sub" style="margin:4px 0 6px">Рахунок <b>' + R + '</b>, один дротик. Що лишиться, якщо влучити сюди? Золота пунктирна лінія: рекомендована ціль.</p>' +
      '<div style="max-width:420px;margin:0 auto">' + board(R) + '</div>' +
      '<div class="ms-tabs pl-chips" style="margin:8px 0 0;justify-content:center;flex-wrap:wrap;overflow:visible">' + [['s', 20, 'S20'], ['t', 20, 'T20'], ['ob', 0, 'O/B'], ['b', 0, 'Бул']].map(function (q) { return '<button type="button" data-pl="hit" data-k="' + q[0] + '" data-n="' + q[1] + '">' + q[2] + '</button>'; }).join('') + '</div>' +
      '<div id="pl-res" style="margin-top:10px">' + (P.hit ? verdict(R, P.hit) : '<div class="sub" style="text-align:center;margin:0">Результат з\'явиться тут</div>') + '</div></div>';
    h += '<div class="ms-card" style="border-color:var(--gold)"><b>💡 Приклад</b><p style="margin:6px 0 0;font-size:14px">' + esc(x.tip) + '</p></div>';
    h += '<div class="ms-row" style="gap:8px;justify-content:space-between">' +
      '<button type="button" class="ms-btn sec sm" data-pl="step" data-d="-1"' + (P.pi === 0 ? ' disabled' : '') + '>← ' + (P.pi ? PIL[P.pi - 1].p : '') + '</button>' +
      '<button type="button" class="ms-btn sm" data-pl="mode" data-m="train">🎯 Потренуватись</button>' +
      '<button type="button" class="ms-btn sec sm" data-pl="step" data-d="1"' + (P.pi === PIL.length - 1 ? ' disabled' : '') + '>' + (P.pi < PIL.length - 1 ? PIL[P.pi + 1].p : '') + ' →</button></div>';
    return h + credit();
  }

  // ---------- тренажер ----------
  function rnd(n) { return Math.floor(Math.random() * n); }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function newQ() {
    var pl = PIL[rnd(PIL.length)], R = pl.lo + rnd(5), r = Math.random();
    if (pl.exc && Math.random() < .35) R = pl.exc[rnd(pl.exc.length)];
    var q = { R: R, pl: pl }, o;
    if (r < .5) {
      q.t = 'target';
      o = [{ k: 'T20', t: 'T20: максимум очок' }, { k: 'B', t: 'Бул' }, { k: 'T19', t: 'T19' }];
      q.opts = shuffle(o); q.right = isExc(R) ? 'T20' : 'B';
    } else if (r < .8) {
      q.t = 'math'; var a = R - 25, set = [a, R - 20, R - 50, R - 30];
      q.opts = shuffle(set.map(function (v) { return { k: String(v), t: String(v) }; })); q.right = String(a);
    } else {
      q.t = 'pillar'; var ps = shuffle(PIL.filter(function (y) { return y !== pl; })).slice(0, 3).concat([pl]);
      q.opts = shuffle(ps.map(function (y) { return { k: String(y.p), t: 'нижче ' + y.p }; })); q.right = String(pl.p);
    }
    return q;
  }
  function qText(q) {
    if (q.t === 'target') return 'Лишилось <b>' + q.R + '</b>, один дротик у руці. Куди кидаєш, щоб підготувати наступний підхід?';
    if (q.t === 'math') return 'Лишилось <b>' + q.R + '</b>. Цілиш у бул, влучаєш у <b>зовнішній (25)</b>. Що лишилось?';
    return 'Лишилось <b>' + q.R + '</b>, один дротик. Нижче якого стовпа треба опинитись?';
  }
  function qWhy(q) {
    var pl = q.pl, a = q.R - 25;
    if (q.t === 'target') {
      if (isExc(q.R)) return pl.excWhy;
      return 'Бул. Зовнішній бул лишає ' + a + ' (нижче ' + pl.p + '), а сингл 20 лишив би ' + (q.R - 20) + ' (не нижче стовпа).';
    }
    if (q.t === 'math') return q.R + ' − 25 = ' + a + '. Це ' + (a < pl.p ? 'нижче стовпа ' + pl.p + ' ✓' : 'не нижче стовпа ' + pl.p) + '. Закриття: ' + finTxt(a) + '.';
    return 'Зона ' + pl.lo + '–' + pl.hi + ' належить стовпу ' + pl.p + '. Зовнішній бул лишив би ' + a + '.';
  }
  function viewTrain() {
    if (!P.q) P.q = newQ();
    var q = P.q, s = P.st, h = '<div class="ms-card"><div class="ms-row" style="justify-content:space-between"><b>🎯 Тренажер</b><span class="sub" style="margin:0">' + (s.total ? s.right + '/' + s.total + ' (' + Math.round(s.right * 100 / s.total) + '%)' : 'ще немає відповідей') + ' · серія ' + s.streak + ' · рекорд ' + s.best + '</span></div>' +
      '<p style="margin:12px 0" class="pl-q">' + qText(q) + '</p>';
    h += '<div class="pl-opts">' + q.opts.map(function (o, i) {
      var cls = ''; if (P.ans != null) cls = o.k === q.right ? ' ok' : (o.k === P.ans ? ' bad' : '');
      return '<button type="button" class="pl-opt' + cls + '" data-pl="ans" data-k="' + esc(o.k) + '"' + (P.ans != null ? ' disabled' : '') + '><span class="pl-n">' + (i + 1) + '</span> ' + esc(o.t) + '</button>';
    }).join('') + '</div>';
    if (P.ans != null) {
      var good = P.ans === q.right;
      h += '<div class="pl-vd" style="border-color:' + (good ? '#6fdc9a' : '#ff8a8a') + ';margin-top:10px"><b>' + (good ? 'Вірно!' : 'Не зовсім.') + '</b> ' + esc(qWhy(q)) + '</div>' +
        '<button type="button" class="ms-btn" style="margin-top:10px" data-pl="next">Далі →</button>' +
        '<button type="button" class="ms-btn sec sm" style="margin:10px 0 0 8px" data-pl="open" data-i="' + PIL.indexOf(q.pl) + '">📖 Урок ' + q.pl.p + '</button>';
    } else h += '<p class="sub" style="margin:10px 0 0;font-size:12px">На ПК можна відповідати клавішами 1–' + q.opts.length + '.</p>';
    h += '</div>';
    h += '<div class="ms-card"><button type="button" class="ms-btn sec sm" data-pl="reset">Скинути статистику</button></div>';
    return h;
  }

  // ---------- головний вигляд ----------
  function body() { return P.mode === 'learn' ? viewLearn() : P.mode === 'train' ? viewTrain() : viewOverview(); }
  function view() {
    return '<div class="ms-card" style="padding:10px 12px 2px">' + seg() + '</div><div id="pl-root">' + body() + '</div>';
  }
  function redraw() {
    var root = document.getElementById('pl-root'), s = document.querySelector('#my-space .pl-seg');
    if (!root) return MS().render();
    root.innerHTML = body();
    if (s) [].forEach.call(s.querySelectorAll('button'), function (b) { b.className = b.getAttribute('data-m') === P.mode ? 'on' : ''; });
    var on = document.querySelector('#pl-chips button.on'), c = document.getElementById('pl-chips');
    if (on && c) { try { c.scrollTo({ left: Math.max(0, on.offsetLeft - (c.clientWidth - on.offsetWidth) / 2), behavior: 'smooth' }); } catch (e) {} }
  }
  function setMode(m, keepTop) { P.mode = m; if (m === 'train' && P.ans != null) { P.q = null; P.ans = null; } redraw(); if (!keepTop) { var s = document.getElementById('pl-root'); if (s && s.getBoundingClientRect().top < 0) s.scrollIntoView({ block: 'start' }); } }
  function answer(k) {
    if (P.ans != null || !P.q) return;
    P.ans = k; var s = P.st, ok = k === P.q.right;
    s.total++; if (ok) { s.right++; s.streak++; if (s.streak > s.best) s.best = s.streak; } else s.streak = 0;
    saveSt(); if (window.__track) window.__track('act:pillars_ans');
    redraw();
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('[data-pl]'); if (!el || !el.closest('#my-space')) return;
    var a = el.getAttribute('data-pl');
    if (a === 'mode') { P.hit = null; setMode(el.getAttribute('data-m'), true); }
    else if (a === 'open') { P.pi = Number(el.getAttribute('data-i')); P.R = null; P.hit = null; setMode('learn'); }
    else if (a === 'pil') { P.pi = Number(el.getAttribute('data-i')); P.R = null; P.hit = null; redraw(); }
    else if (a === 'step') { var n = P.pi + Number(el.getAttribute('data-d')); if (n >= 0 && n < PIL.length) { P.pi = n; P.R = null; P.hit = null; redraw(); } }
    else if (a === 'R') { P.R = Number(el.getAttribute('data-r')); P.hit = null; redraw(); }
    else if (a === 'hit') { P.hit = { k: el.getAttribute('data-k'), n: Number(el.getAttribute('data-n')) }; redraw(); }
    else if (a === 'ans') answer(el.getAttribute('data-k'));
    else if (a === 'next') { P.q = null; P.ans = null; redraw(); }
    else if (a === 'reset') { P.st = { right: 0, total: 0, streak: 0, best: 0 }; saveSt(); redraw(); }
  });
  document.addEventListener('keydown', function (e) {
    if (P.mode !== 'train' || !document.getElementById('pl-root') || e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target && e.target.tagName; if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return;
    if (P.ans == null && /^[1-4]$/.test(e.key) && P.q && P.q.opts[Number(e.key) - 1]) { e.preventDefault(); answer(P.q.opts[Number(e.key) - 1].k); }
    else if (P.ans != null && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); P.q = null; P.ans = null; redraw(); }
  });
  // свайп між стовпами в уроках
  document.addEventListener('touchstart', function (e) { var r = e.target.closest && e.target.closest('#pl-root'); P.touch = r && P.mode === 'learn' && !e.target.closest('.ms-tabs') && !e.target.closest('svg') && e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  document.addEventListener('touchend', function (e) {
    if (!P.touch) return; var t = e.changedTouches[0], dx = t.clientX - P.touch[0], dy = t.clientY - P.touch[1]; P.touch = null;
    if (Math.abs(dx) > 70 && Math.abs(dy) < 45) { var n = P.pi + (dx < 0 ? 1 : -1); if (n >= 0 && n < PIL.length) { P.pi = n; P.R = null; P.hit = null; redraw(); } }
  }, { passive: true });

  // ---------- стилі ----------
  var st = document.createElement('style');
  st.textContent = [
    '.pl-ul{margin:6px 0 0;padding-left:20px;font-size:14px;line-height:1.5}.pl-ul li{margin:3px 0}',
    '.pl-row{display:grid;grid-template-columns:52px 1fr 1fr;gap:8px;align-items:center;padding:8px 2px;border:0;border-top:1px solid var(--line);background:none;color:inherit;font:inherit;font-size:14px;text-align:left;width:100%}',
    '.pl-hd{font-size:11px;color:var(--muted);font-weight:700;border-top:0;padding-top:0}',
    '.pl-link{cursor:pointer}.pl-link:hover{background:var(--panel-2)}',
    '.pl-board{width:100%;height:auto;display:block;touch-action:manipulation}',
    '.pl-z{cursor:pointer;stroke:#0d1020;stroke-width:1}.pl-z:hover{filter:brightness(1.25)}.pl-z.sel{stroke:#f5c518;stroke-width:3}',
    '.pl-vd{border:1px solid var(--line);border-left-width:4px;border-radius:10px;padding:10px 12px;background:var(--bg);font-size:14px;line-height:1.45}',
    '.pl-chips{margin-bottom:10px}.pl-chips button{min-width:48px;text-align:center}',
    '.pl-opts{display:grid;gap:8px}',
    '.pl-opt{display:flex;gap:10px;align-items:center;text-align:left;border:1px solid var(--line);background:var(--panel-2);color:var(--cream);border-radius:12px;padding:13px 14px;font:600 15px Inter,sans-serif;cursor:pointer}',
    '.pl-opt:hover:not([disabled]){border-color:var(--gold)}.pl-opt.ok{border-color:#6fdc9a;background:rgba(111,220,154,.15)}.pl-opt.bad{border-color:#ff8a8a;background:rgba(255,138,138,.15)}',
    '.pl-n{flex:none;width:22px;height:22px;border-radius:50%;background:var(--panel);display:inline-flex;align-items:center;justify-content:center;font-size:12px;color:var(--muted)}',
    '.pl-q{font-size:16px;line-height:1.45}',
    '@media(hover:none){.pl-n{display:none}}'
  ].join('\n');
  document.head.appendChild(st);

  // ---------- реєстрація в розділі «Навчання» ----------
  window.__pillars = { solve: finish, pillars: PIL, verdict: verdict };
  (window.__learn ? Promise.resolve() : Promise.resolve()).then(function () {
    if (!window.__learn) return;
    window.__learn.register({ id: 'pillars', icon: '🏛', title: 'Стовпові числа', desc: 'Як залишати зручний рахунок для закриття: 7 порогів, уроки з мішенню й тренажер.', meta: '7 уроків · тренажер', view: view, onOpen: function () { P.mode = 'overview'; } });
  });
})();
