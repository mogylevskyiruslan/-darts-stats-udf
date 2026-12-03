/* ВФД · «Мій простір» · етап 2 · тренування 501DO (лічильник, «тінь», статистика) */
(function () {
  'use strict';
  var SKIP = [159, 162, 163, 165, 166, 168, 169];
  var BADSCORE = [163, 166, 169, 172, 173, 175, 176, 178, 179];
  var QUICK = [26, 41, 45, 60, 85, 100, 140, 180];
  var T = { legs: [], drills: [], period: 'all', game: '501', ghostPick: false, detail: null, members: [], duels: [] }, trainExt = null;
  var ml = null, sl = null;
  var live = null, wake = null, back = null;

  function MS() { return window.__ms; }
  function esc(s) { return MS().esc(s); }
  function uuid() { try { return crypto.randomUUID(); } catch (e) { return 'x' + Date.now() + Math.random().toString(16).slice(2); } }
  function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
  function f2(n) { return (Math.round(n * 100) / 100).toFixed(2); }
  function lget(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function lset(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  // ---------- CSS ----------
  var css = document.createElement('style');
  css.textContent = [
    'body.ms-live .bbar,body.ms-live .bt,body.ms-live .chipbar,body.ms-live footer{display:none !important}body.ms-live{padding-bottom:0}body.ms-live #my-space{padding-top:10px}',
    '.tr-live{user-select:none;-webkit-user-select:none;touch-action:manipulation}',
    '.tr-top{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--muted);margin-bottom:6px;gap:8px}',
    '.tr-rem{text-align:center;font:800 76px/1 Montserrat,Inter,sans-serif;color:var(--gold);margin:6px 0 2px}',
    '.tr-rem small{display:block;font:600 12px Inter,sans-serif;color:var(--muted);margin-top:4px}',
    '.tr-ghost{background:#1d2250;border:1px solid var(--royal-light);border-radius:12px;padding:8px 12px;display:flex;justify-content:space-between;align-items:center;font-size:13px;margin:6px 0}',
    '.tr-ghost b{font:800 22px Montserrat,Inter,sans-serif}.tr-ghost.lose{border-color:#c0392b}.tr-ghost.win{border-color:#2e8b57}',
    '.tr-prog{margin:12px 0 2px;text-align:center}.tr-prog .seg{display:flex;gap:4px;margin-bottom:6px}.tr-prog .seg i{flex:1;height:8px;border-radius:5px;background:var(--panel-2);border:1px solid var(--line)}.tr-prog .seg i.d{background:#2e8b57;border-color:#2e8b57}.tr-prog .seg i.c{background:var(--gold);border-color:var(--gold);animation:trp 1.2s infinite}.tr-prog b{font-size:14px;color:var(--cream)}.tr-prog span{font-size:12px;color:var(--muted)}@keyframes trp{50%{opacity:.45}}',
    '@keyframes trflash{0%{box-shadow:0 0 0 0 rgba(252,194,2,.9)}100%{box-shadow:0 0 0 14px rgba(252,194,2,0)}}.flash{animation:trflash .9s ease-out 2;border-color:var(--gold)!important}',
    '.tr-live.tr-fs{position:fixed;inset:0;z-index:9990;background:var(--bg);display:flex;flex-direction:column;padding:calc(8px + env(safe-area-inset-top)) 10px calc(8px + env(safe-area-inset-bottom));height:100vh;height:100dvh;max-width:560px;margin:0 auto;overflow:hidden;box-sizing:border-box}',
    '.tr-fs>*{flex:none}.tr-fs .tr-top{margin:0 0 6px}.tr-fs .bd-t{flex:1 1 0;min-height:44px;max-height:none}.tr-fs .tr-mode{margin:6px 0 0}.tr-fs .tr-mode button{padding:0;height:clamp(34px,5dvh,44px)}',
    '.tr-fs .tr-q{margin:6px 0 0;gap:5px}.tr-fs .tr-q button{height:clamp(30px,4.6dvh,40px);padding:0}.tr-fs .tr-kp{margin-top:6px;gap:6px}.tr-fs .tr-kp button{height:clamp(38px,6.4dvh,60px);font-size:clamp(20px,3.4dvh,26px)}',
    '.tr-fs .bd-p{padding:4px 4px 3px}.tr-fs .bd-p .v{font-size:clamp(34px,7.4dvh,54px)}.tr-fs .bd-h{padding:clamp(6px,1.2dvh,10px) 12px}.tr-fs .tr-d{margin-top:8px}.tr-fs .tr-d button{height:clamp(56px,10dvh,80px)}',
    '.tr-fs .kbhint{display:none !important}',
    '.tr-fs>p{margin:6px 0 0 !important}.ms-toast{z-index:10000 !important}',
    '.tr-stmodal{position:fixed;inset:0;z-index:10001;background:var(--bg);overflow-y:auto;padding:0 12px 24px;max-width:560px;margin:0 auto;-webkit-overflow-scrolling:touch}.tr-stbar{position:sticky;top:0;z-index:2;display:flex;justify-content:space-between;align-items:center;padding:12px 0;background:var(--bg)}',
    '.tr-mode{display:grid;grid-template-columns:1fr 1fr 1.25fr;gap:6px;margin:10px 0 0}.tr-mode button{padding:10px 4px;border-radius:10px;border:1px solid var(--line);background:var(--panel-2);color:var(--cream);font:700 14px Inter,sans-serif;cursor:pointer}',
    '.tr-mode button.on{background:var(--royal);color:#fff;border-color:var(--royal-light)}.tr-mode button.fin{border-color:var(--gold);color:var(--gold)}.tr-mode button:disabled{opacity:.3;cursor:default}',
    '.bd-r>span.tap{cursor:pointer;box-shadow:inset 0 -2px 0 var(--gold)}.bd-r>span.pv{color:var(--muted);font-style:italic}.bd-p.tap{cursor:pointer}.bd-p .t b{color:inherit;text-decoration:underline dotted}',
    '.du-sg{border:1px solid var(--line);border-radius:12px;background:var(--panel);margin-top:6px;overflow:hidden;box-shadow:0 8px 24px rgba(0,0,0,.25)}.du-sg:empty{display:none}',
    '.du-sg button{display:flex;width:100%;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px;background:none;border:0;border-bottom:1px solid var(--line);color:var(--cream);font:600 15px Inter,sans-serif;text-align:left;cursor:pointer}.du-sg button:last-child{border-bottom:0}.du-sg button:active{background:var(--panel-2)}',
    '.du-sg i{font:700 10px Inter,sans-serif;font-style:normal;background:var(--gold);color:#161c46;border-radius:999px;padding:3px 8px;letter-spacing:.04em;text-transform:uppercase;flex:none}',
    '.bd-h{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;background:var(--royal);color:#fff;border-radius:12px 12px 0 0;padding:10px 12px;font-weight:700;font-size:14px}',
    '.bd-h .n{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.8}.bd-h .n.on{opacity:1;color:var(--gold)}.bd-h .n:last-child{text-align:right}.bd-h b{font:800 24px Montserrat,Inter,sans-serif;text-align:center}',
    '.bd-t{max-height:210px;overflow-y:auto;border:1px solid var(--line);border-top:0;border-radius:0 0 12px 12px;background:var(--panel)}',
    '.bd-r{display:grid;align-items:stretch;text-align:center}.bd-r.two{grid-template-columns:1fr 1fr 40px 1fr 1fr}.bd-r.one{grid-template-columns:1fr 1fr 40px}',
    '.bd-r>span{padding:8px 2px;border-right:1px solid var(--line);border-bottom:1px solid var(--line);font:600 20px/1.2 Inter,sans-serif;min-height:38px;color:var(--cream)}',
    '.bd-r>span.s{background:var(--panel-2)}.bd-r>span.m{background:var(--panel-2);color:var(--muted);font-size:14px;line-height:2}.bd-r>span.y{background:#fff56e;color:#161c46;font-weight:800}',
    '.bd-r>span.g{font-weight:800}.bd-r.hd{position:sticky;top:0;z-index:1}.bd-r.hd>span{font:700 11px/1.6 Inter,sans-serif;color:var(--muted);background:var(--panel-2);min-height:0;padding:5px 2px}',
    '.bd-r.st>span.g{font-size:26px;font-weight:800}',
    '.bd-big{display:flex;gap:0;overflow:hidden;border:1px solid var(--line);border-top:0}',
    '.bd-p{flex:1;min-width:0;text-align:center;padding:8px 4px 6px;background:var(--panel);color:var(--cream)}.bd-p.on{background:var(--gold);color:#161c46}',
    '.bd-p .v{font:800 52px/1.05 Montserrat,Inter,sans-serif}.bd-p .t{font-size:11px;opacity:.8;font-weight:600}',
    '.tr-flash{position:fixed;z-index:99999;pointer-events:none;background:rgba(255,255,255,.55);box-shadow:0 0 0 4px #fff,0 0 22px 6px rgba(252,194,2,.95);animation:trfl .5s ease-out forwards}@keyframes trfl{0%{opacity:1;transform:scale(1.04)}100%{opacity:0;transform:scale(1)}}',
    '.tr-live:not(.tr-fs) .tr-top{font-size:17px;font-weight:800;color:var(--text);margin-bottom:10px}.tr-live:not(.tr-fs) .tr-top>span:last-child{font:800 20px Montserrat,Inter,sans-serif;color:var(--gold);white-space:nowrap}',
    '.tr-live:not(.tr-fs) .tr-prog{margin:14px 0 6px}.tr-live:not(.tr-fs) .tr-prog .seg{gap:5px;margin-bottom:10px}.tr-live:not(.tr-fs) .tr-prog .seg i{height:16px;border-radius:8px}.tr-live:not(.tr-fs) .tr-prog b{font:800 24px Montserrat,Inter,sans-serif}.tr-live:not(.tr-fs) .tr-prog span{font-size:15px}',
    '.tr-live:not(.tr-fs) .tr-last{gap:8px;min-height:40px;margin:10px 0}.tr-live:not(.tr-fs) .tr-last span{font:800 20px Inter,sans-serif;padding:7px 15px;border-radius:12px}',
    '.tr-last{display:flex;gap:6px;justify-content:center;flex-wrap:wrap;min-height:26px;margin:4px 0}',
    '.tr-last span{background:var(--panel-2);border:1px solid var(--line);border-radius:8px;padding:3px 9px;font:700 13px Inter,sans-serif}',
    '.tr-ent{background:var(--bg);border:1px solid var(--line);border-radius:12px;text-align:center;font:800 40px/1.4 Montserrat,Inter,sans-serif;min-height:46px;margin:8px 0 6px;font-size:30px}',
    '.shake{animation:trsh .25s}.tr-ent.shake{animation:trsh .25s}@keyframes trsh{25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}',
    '.tr-q{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:6px 0}',
    '.tr-q button{background:var(--panel-2);border:1px solid var(--line);color:var(--cream);border-radius:10px;padding:11px 0;font:700 16px Inter,sans-serif;cursor:pointer}',
    '.tr-kp{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}',
    '.tr-kp button{background:var(--panel);border:1px solid var(--line);color:var(--cream);border-radius:14px;height:58px;font:700 26px Inter,sans-serif;cursor:pointer}',
    '.tr-kp button:active,.tr-q button:active{background:var(--royal)}',
    '.tr-kp .ok{background:var(--gold);color:#101535;border-color:var(--gold)}',
    '.tr-d{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px}.tr-d button{height:70px;font:800 28px Inter,sans-serif;background:var(--panel);border:1px solid var(--gold);color:var(--gold);border-radius:14px;cursor:pointer}',
    '.tr-bars{display:flex;align-items:flex-end;gap:4px;height:112px;margin-top:8px;overflow-x:auto}.tr-bars div{flex:1 0 24px;text-align:center;font-size:10px;color:var(--muted)}.tr-bars i{display:block;background:var(--royal-light);border-radius:4px 4px 0 0;min-height:2px;margin-bottom:3px}.tr-bars b{display:block;font-size:11px;color:var(--cream)}',
    '.tr-sec{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:14px}.tr-sec.four{grid-template-columns:1fr 1fr}.tr-sec.three{grid-template-columns:1fr 1fr 1fr}.tr-sec.three button{height:110px;font-size:18px}.tr-sec button{height:96px;border-radius:16px;border:1px solid var(--line);background:var(--panel);color:var(--cream);font:800 22px Inter,sans-serif;cursor:pointer}.tr-sec button small{font:700 14px Inter,sans-serif;color:var(--muted)}.tr-sec .yes{background:#1c3b2a;border-color:#2e8b57;color:#8fe3b0}.tr-sec .no{background:#3b1c1c;border-color:#a33;color:#ff9d9d}.tr-sec button:active{filter:brightness(1.4)}',
    '.tr-sg{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}.tr-sg button{background:var(--bg);border:1px solid var(--line);color:var(--cream);border-radius:10px;padding:12px 0;font:700 16px Inter,sans-serif;cursor:pointer}',
    '.kbhint{display:none}@media(hover:hover) and (pointer:fine){.kbhint{display:block}}',
    '.tr-leg{display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--line);padding:9px 0;font-size:13px}.tr-leg:first-child{border-top:0}'
  ].join('\n');
  document.head.appendChild(css);

  // ---------- дані ----------
  var LSEL_BASE = 'id,client_id,played_at,mode,scores,darts,last_darts,finished,ghost_result';
  var LSEL_EXT = LSEL_BASE + ',match_id,best_of,ghost_scores,ghost_darts,opp_name,owner_first';
  var EXTRA = ['match_id', 'best_of', 'ghost_scores', 'ghost_darts', 'opp_name', 'owner_first'];
  function fetchLegs() {
    var sb = MS().sb();
    function q(cols) { return sb.from('legs').select(cols).eq('finished', true).order('played_at', { ascending: false }).limit(3000); }
    return q(LSEL_EXT).then(function (r) { return r.error ? q(LSEL_BASE + ',match_id,best_of,ghost_scores,ghost_darts').then(function (r2) { return r2.error ? q(LSEL_BASE) : r2; }) : r; });
  }
  // мінімальна кількість дротиків для закриття залишку r
  var SC1 = (function () { var a = [0], i; for (i = 1; i <= 20; i++) { a.push(i, i * 2, i * 3); } a.push(25, 50); return a; })();
  var DBL = (function () { var a = [50], i; for (i = 1; i <= 20; i++) a.push(i * 2); return a; })();
  function minDarts(r) {
    if (DBL.indexOf(r) >= 0) return 1;
    var i, j;
    for (i = 0; i < SC1.length; i++) if (DBL.indexOf(r - SC1[i]) >= 0) return 2;
    return 3;
  }
  function dartBtns(r) {
    var mn = minDarts(r);
    return '<div class="tr-d">' + [1, 2, 3].map(function (d) { return '<button type="button" data-tr="d" data-d="' + d + '"' + (d < mn ? ' disabled style="opacity:.2"' : '') + '>' + d + '</button>'; }).join('') + '</div>';
  }
  function nDarts(scores, finished, last) { return finished ? 3 * (scores.length - 1) + last : 3 * scores.length; }
  function load() {
    var sb = MS().sb(); if (!sb) return Promise.resolve();
    return fetchLegs().then(function (r) { if (r.error) throw r.error; T.legs = merge(r.data || []); return flush(); }).then(loadDrills).then(loadDuels);
  }
  function merge(rows) {
    var have = {}; rows.forEach(function (r) { have[r.client_id] = 1; });
    var extra = queue().filter(function (q) { return !have[q.client_id]; }).map(function (q) { return Object.assign({ id: 'local-' + q.client_id }, q); });
    return extra.concat(rows).sort(function (a, b) { return a.played_at < b.played_at ? 1 : -1; });
  }
  var DSEL = 'id,client_id,played_at,game,param,target,success,darts,scores,detail';
  function dqueue() { return lget('ms_dq') || []; }
  function dmerge(rows) {
    var have = {}; rows.forEach(function (r) { have[r.client_id] = 1; });
    var extra = dqueue().filter(function (q) { return !have[q.client_id]; }).map(function (q) { return Object.assign({ id: 'local-' + q.client_id }, q); });
    return extra.concat(rows).sort(function (a, b) { return a.played_at < b.played_at ? 1 : -1; });
  }
  function loadDrills() {
    var sb = MS().sb(); if (!sb) return Promise.resolve();
    return sb.from('drills').select(DSEL).order('played_at', { ascending: false }).limit(3000).then(function (r) {
      if (r.error) { console.warn('drills', r.error.message); T.drills = dmerge([]); return; }
      T.drills = dmerge(r.data || []); return flushD();
    });
  }
  var dflushing = false;
  function flushD() {
    var sb = MS().sb(), q = dqueue(); if (!sb || !q.length || !MS().canWrite() || dflushing) return Promise.resolve();
    dflushing = true;
    return sb.from('drills').upsert(q, { onConflict: 'user_id,client_id', ignoreDuplicates: true }).then(function (r) {
      dflushing = false;
      if (r.error) { console.warn('drills sync later', r.error.message); return; }
      lset('ms_dq', dqueue().filter(function (x) { return !q.some(function (y) { return y.client_id === x.client_id; }); }));
      return sb.from('drills').select(DSEL).order('played_at', { ascending: false }).limit(3000).then(function (r2) { if (!r2.error) T.drills = dmerge(r2.data || []); if (dqueue().length) return flushD(); });
    }, function () { dflushing = false; });
  }
  function saveDrill(row) {
    T.drills.unshift(Object.assign({ id: 'local-' + row.client_id }, row));
    var q = dqueue(); q.push(row); lset('ms_dq', q); flushD();
  }
  window.addEventListener('online', function () { flushD(); });
  function queue() { return lget('ms_q') || []; }
  var flushing = false;
  function flush() {
    var sb = MS().sb(), q = queue(); if (!sb || !q.length || !MS().canWrite() || flushing) return Promise.resolve();
    flushing = true;
    function up(rows) { return sb.from('legs').upsert(rows, { onConflict: 'user_id,client_id', ignoreDuplicates: true }); }
    function strip(rows) { return rows.map(function (r) { var c = Object.assign({}, r); EXTRA.forEach(function (k) { delete c[k]; }); return c; }); }
    return up(q).then(function (r) { return r.error && /column|schema cache/i.test(r.error.message || '') ? up(strip(q)) : r; }).then(function (r) {
      flushing = false;
      if (r.error) { console.warn('sync later', r.error.message); return; }
      lset('ms_q', queue().filter(function (x) { return !q.some(function (y) { return y.client_id === x.client_id; }); }));
      return fetchLegs().then(function (r2) { if (!r2.error) T.legs = merge(r2.data || []); if (queue().length) return flush(); });
    }, function () { flushing = false; });
  }
  window.addEventListener('online', function () { flush(); });
  function saveLeg(row) {
    T.legs.unshift(Object.assign({ id: 'local-' + row.client_id }, row));
    var q = queue(); q.push(row); lset('ms_q', q); flush();
  }
  window.__trSaveLeg = saveLeg;   // для онлайн-гри (online.js)

  // ---------- логіка лега ----------
  function rem() { return (live.start || 501) - sum(live.scores); }
  function darts() { return nDarts(live.scores, live.finished, live.lastDarts); }
  function ghostStatus() {
    if (!live.ghost) return null;
    var n = live.scores.length, g = live.ghost.scores.length;
    var gf = !!live.gFirst;   // тінь кидає першою в цьому леті
    if (live.finished) { return (gf ? n < g : n <= g) ? 'win' : 'loss'; }   // хто кидає першим, той при однаковій кількості візитів закриває раніше
    return (gf ? n >= g - 1 : n >= g) ? 'loss' : null;
  }
  function ghostRem() { if (!live.ghost) return null; var n = Math.min(live.scores.length + (live.gFirst ? 1 : 0), live.ghost.scores.length); return 501 - sum(live.ghost.scores.slice(0, n)); }
  function persist() { lset('ms_live', live && !live.done ? live : null); }
  function wakeOn() { try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (w) { wake = w; }, function () {}); } catch (e) {} }
  function wakeOff() { try { wake && wake.release(); } catch (e) {} wake = null; }
  function setLive(l) { live = l; document.body.classList.toggle('ms-live', !!l); if (l && !l.done) wakeOn(); else wakeOff(); persist(); window.scrollTo(0, 0); MS().render(); }

  function pickGhost(excl) {
    var pool = T.legs.filter(function (l) { return l.finished !== false && l.scores && l.scores.length && sum(l.scores) === 501; }).slice(0, 50);
    if (!pool.length) return null;
    var fresh = pool.filter(function (l) { return !excl || excl.indexOf(l.client_id) < 0; });
    if (fresh.length) pool = fresh;
    var g = pool[Math.floor(Math.random() * pool.length)];
    return { id: typeof g.id === 'number' ? g.id : null, key: g.client_id, scores: g.scores, darts: g.darts };
  }
  function startMatch(bo) { nextMatchLeg({ id: uuid(), bestOf: bo, need: (bo + 1) / 2, w: 0, l: 0, used: [], gf: !!T.ghostFirst }); }
  function nextMatchLeg(match) {
    var g = pickGhost(match.used); if (!g) return;
    match.used.push(g.key);
    var gfl = ((match.w + match.l) % 2 === 0) ? !!match.gf : !match.gf;   // право першого кидка чергується між легами
    setLive({ id: uuid(), mode: 'ghost', match: match, gFirst: gfl, scores: [], entry: '', ghost: g, finished: false, lastDarts: 3, pending: null, startedAt: new Date().toISOString() });
  }
  function start(mode) {
    var g = null;
    if (mode === 'ghost') { g = pickGhost(); if (!g) return; }
    setLive({ id: uuid(), mode: mode, scores: [], entry: '', ghost: g, finished: false, lastDarts: 3, pending: null, startedAt: new Date().toISOString() });
  }
  function bad(msg) { var e = document.querySelector('.tr-ent,.bd-r .y'); if (e) { e.classList.remove('shake'); void e.offsetWidth; e.classList.add('shake'); } MS().toast(msg); }
  function submit(score) {
    if (!live || live.finished || live.pending != null) return;
    if (!isFinite(score) || score < 0 || score > 180 || BADSCORE.indexOf(score) >= 0) { live.entry = ''; MS().render(); return bad('Такий рахунок за три дротики неможливий'); }
    var r = rem(), nr = r - score;
    live.entry = '';
    if (nr === 0 && r <= 170 && SKIP.indexOf(r) < 0) { live.pending = score; if (minDarts(r) >= 3) return chooseDarts(3); persist(); return MS().render(); }
    if (nr <= 1) { live.scores.push(0); MS().toast('Перебір: рахунок 0'); }
    else live.scores.push(score);
    if (live.kind === 'p171' && live.scores.length >= live.maxV) return endP171(false);
    persist(); MS().render();
  }
  function chooseDarts(d) {
    if (live.kind === 'p171') { live.scores.push(live.pending); live.pending = null; live.lastDarts = d; return endP171(true); }
    live.scores.push(live.pending); live.pending = null; live.finished = true; live.lastDarts = d;
    statsOpen = false;
    var mSnap = live.match ? JSON.parse(JSON.stringify(live.match)) : null;
    var row = { client_id: live.id, played_at: new Date().toISOString(), mode: live.mode, start_score: 501, scores: live.scores.slice(), darts: darts(), last_darts: d, finished: true,
      ghost_leg_id: live.ghost ? live.ghost.id : null, ghost_result: ghostStatus() };
    if (live.ghost) { row.ghost_scores = live.ghost.scores; row.ghost_darts = live.ghost.darts; row.owner_first = !live.gFirst; }
    if (live.match) { row.match_id = live.match.id; row.best_of = live.match.bestOf; if (row.ghost_result === 'win') live.match.w++; else live.match.l++;
      var gk = Math.min(live.scores.length + (live.gFirst ? 1 : 0), live.ghost.scores.length), M = live.match;
      M.sc = (M.sc || 0) + sum(row.scores); M.dt = (M.dt || 0) + row.darts;
      M.gsc = (M.gsc || 0) + sum(live.ghost.scores.slice(0, gk)); M.gdt = (M.gdt || 0) + (gk >= live.ghost.scores.length ? live.ghost.darts : 3 * gk); }
    saveLeg(row);
    back = { cid: live.id, mode: live.mode, scores: live.scores.slice(), ghost: live.ghost, match: mSnap, gFirst: live.gFirst, startedAt: live.startedAt }; lset('ms_back', back);
    if (live.match && live.match.w < live.match.need && live.match.l < live.match.need) {
      var M2 = live.match; MS().toast('Лег ' + (row.ghost_result === 'win' ? 'ваш' : 'тіні') + '. Рахунок ' + M2.w + ':' + M2.l);
      return nextMatchLeg(M2);
    }
    live.done = true; lset('ms_live', null); wakeOff(); MS().render();
  }
  function undo() {
    if (!live || live.finished) return;
    if (live.pending != null) { live.pending = null; } else if (live.scores.length) { live.scores.pop(); }
    live.entry = ''; persist(); MS().render();
  }
  function liveBack() {
    if (!back || !live) return;
    if (!confirm('Повернутись до попереднього лега? Поточний лег буде скинуто, а збережений лег повернеться в гру (останній візит можна ввести заново).')) return;
    var b = back, cid = b.cid;
    lset('ms_q', queue().filter(function (x) { return x.client_id !== cid; })); T.legs = T.legs.filter(function (l) { return l.client_id !== cid; });
    try { MS().sb().from('legs').delete().eq('client_id', cid).then(function () {}, function () {}); } catch (e) {}
    var sc = b.scores.slice(); sc.pop();
    back = null; lset('ms_back', null); statsOpen = false;
    setLive({ id: cid, mode: b.mode, match: b.match, gFirst: b.gFirst, scores: sc, entry: '', ghost: b.ghost, finished: false, lastDarts: 3, pending: null, startedAt: b.startedAt });
  }
  function quit(force) {
    if (!force && live && !live.done && !confirm(live.match ? 'Вийти з матчу? Завершені леги залишаться в статистиці, поточний лег буде втрачено.' : 'Вийти з лега? Прогрес буде втрачено.')) return;
    statsOpen = false; live = null; back = null; lset('ms_back', null); document.body.classList.remove('ms-live'); wakeOff(); lset('ms_live', null); MS().render();
  }

  // ---------- 170+1 ----------
  function p171State(V) {
    var rows = T.drills.filter(function (r) { return r.game === 'p171' && r.param === V; }).sort(function (a, b) { return a.played_at < b.played_at ? -1 : 1; });
    var t = 170, comp = 0, ok = 0;
    rows.forEach(function (r) { if (r.success) { ok++; if (r.target >= 180) comp++; } });
    if (rows.length) { var lr = rows[rows.length - 1]; t = lr.success ? lr.target + 1 : lr.target; if (t > 180 || t < 170) t = 170; }
    return { target: t, comp: comp, tries: rows.length, ok: ok };
  }
  // повний прохід 170→180: від першої спроби на 170 до закриття 180 (у межах одного режиму V)
  function p171Passes(rows) {
    var by = {};
    rows.slice().sort(function (a, b) { return a.played_at < b.played_at ? -1 : 1; }).forEach(function (r) {
      var o = by[r.param] = by[r.param] || { cur: { att: 0, darts: 0 }, passes: [], far: 170 };
      o.cur.att++; o.cur.darts += r.darts || 0;
      if (r.success && r.target > o.far) o.far = r.target;
      if (r.success && r.target >= 180) { o.passes.push({ att: o.cur.att, darts: o.cur.darts, at: r.played_at }); o.cur = { att: 0, darts: 0 }; }
    });
    var all = []; Object.keys(by).forEach(function (k) { by[k].passes.forEach(function (p) { all.push(p); }); });
    return { by: by, count: all.length, bestAtt: all.length ? Math.min.apply(null, all.map(function (p) { return p.att; })) : null, bestDarts: all.length ? Math.min.apply(null, all.map(function (p) { return p.darts; })) : null };
  }
  function startP171(V) {
    var st = p171State(V);
    setLive({ id: uuid(), kind: 'p171', start: st.target, maxV: V, sess: [], scores: [], entry: '', ghost: null, finished: false, lastDarts: 3, pending: null, startedAt: new Date().toISOString() });
  }
  function endP171(ok) {
    var dd = nDarts(live.scores, ok, live.lastDarts);
    saveDrill({ client_id: live.id, played_at: new Date().toISOString(), game: 'p171', param: live.maxV, target: live.start, success: ok,
      darts: dd, scores: live.scores.slice(), detail: { left: live.start - sum(live.scores) } });
    live.sess = live.sess || [];
    live.sess.push({ target: live.start, ok: ok, darts: dd, scores: live.scores.slice() });
    live.pending = null;
    if (ok && live.start >= 180) { live.done = true; live.completed = true; lset('ms_live', null); wakeOff(); return MS().render(); }
    var next = ok ? live.start + 1 : live.start;
    MS().toast(ok ? 'Закрито ' + live.start + '! Далі ' + next : 'Не закрито. Ще раз ' + next);
    live.start = next; live.scores = []; live.entry = ''; live.finished = false; live.failed = false; live.lastDarts = 3; live.id = uuid();
    persist(); MS().render();
  }
  function endP171Session() {
    if (!live.sess || !live.sess.length) return quit(true);
    if (live.scores.length && !confirm('Поточна спроба не буде врахована. Завершити тренування?')) return;
    live.done = true; live.completed = false; lset('ms_live', null); wakeOff(); MS().render();
  }
  function delMatch(id) {
    var m = matches().filter(function (x) { return x.id === id; })[0]; if (!m || !confirm('Видалити цей матч зі статистики?')) return;
    var ids = m.legs.filter(function (l) { return typeof l.id === 'number'; }).map(function (l) { return l.id; }), cids = m.legs.map(function (l) { return l.client_id; });
    function done() { T.legs = T.legs.filter(function (l) { return cids.indexOf(l.client_id) < 0; }); lset('ms_q', queue().filter(function (x) { return cids.indexOf(x.client_id) < 0; })); T.detail = null; MS().render(); }
    if (!ids.length) return done();
    MS().sb().from('legs').delete().in('id', ids).then(function (r) { if (r.error) return MS().fail(r.error); done(); });
  }
  function again() {
    var k = live.kind, V = live.maxV, mt = live.match; live = null;
    if (k === 'p171') startP171(V);
    else if (mt) { if (mt.w >= mt.need || mt.l >= mt.need) startMatch(mt.bestOf); else nextMatchLeg(mt); }
    else start('solo');
  }
  function padHtml(n) {
    return '<div class="tr-ent" id="tr-ent">' + (live.entry || '<span style="color:var(--muted)">0</span>') + '</div>' +
      '<div class="tr-q">' + QUICK.map(function (q) { return '<button type="button" data-tr="q" data-n="' + q + '">' + q + '</button>'; }).join('') + '</div>' +
      '<div class="tr-kp">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (d) { return '<button type="button" data-tr="k" data-n="' + d + '">' + d + '</button>'; }).join('') +
      '<button type="button" data-tr="bs">⌫</button><button type="button" data-tr="k" data-n="0">0</button><button type="button" class="ok" data-tr="ok">OK</button></div>' +
      '<p style="text-align:center;margin:12px 0 0"><button type="button" class="ms-btn sec sm" data-tr="undo"' + (n ? '' : ' disabled') + '>↶ Скасувати візит</button></p><p class="sub kbhint" style="text-align:center;margin:8px 0 0">З клавіатури: цифри · Enter · Backspace · Delete</p>';
  }
  function viewP171() {
    var V = live.maxV, n = live.scores.length;
    if (live.done) {
      var ss = live.sess || [], okc = 0, best = 0, dts = 0, c100 = 0, s100 = 0;
      ss.forEach(function (x) { dts += x.darts; if (x.ok) { okc++; if (x.target > best) best = x.target; if (x.scores[x.scores.length - 1] >= 100) c100++; } x.scores.forEach(function (v) { if (v >= 100) s100++; }); });
      var nxt = p171State(V).target;
      return '<div class="tr-live"><h2>' + (live.completed ? 'Цикл 170–180 пройдено 🏆' : 'Тренування завершено') + '</h2>' +
        '<div class="ms-stats" style="margin:10px 0">' + stt(ss.length, 'спроб') + stt(okc, 'закрито') + stt(best || '—', 'найвища закрита ціль') + stt(dts, 'витрачено дротиків') + stt(c100, 'закриттів 100+') + stt(s100, 'підходів 100+') + '</div>' +
        '<div class="ms-row" style="margin-top:12px"><button type="button" class="ms-btn" data-tr="again">Продовжити · ціль ' + nxt + '</button><button type="button" class="ms-btn sec" data-tr="done">Готово</button></div></div>';
    }
    var r = rem(), body;
    if (live.pending != null) body = '<p class="sub" style="text-align:center;margin:12px 0 0">Закриття ' + r + '. Яким дротиком закрили?</p>' + dartBtns(r) + '<p style="text-align:center"><button type="button" class="ms-btn sec sm" data-tr="undo">↶ Скасувати введення</button></p>';
    else body = padHtml(n);
    return '<div class="tr-live"><div class="tr-top"><button type="button" class="ms-btn sec sm" data-tr="p-end">⏹ Завершити</button><span>170+1 · ціль ' + live.start + (live.sess && live.sess.length ? ' · закрито ' + live.sess.filter(function (x) { return x.ok; }).length : '') + '</span><span>підхід ' + (n + 1) + '/' + V + '</span></div>' +
      prog(n, V, 'Підхід') + '<div class="tr-rem">' + r + '<small>залишилось · підходів лишилось ' + (V - n) + '</small></div><div class="tr-last">' + live.scores.map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div>' + body + '</div>';
  }
  function viewP171Home() {
    var w = MS().canWrite(), h = '<div class="ms-card"><b>170+1</b><p class="sub" style="margin:4px 0 10px">Почніть із закриття 170, далі 171, 172… до 180: цілі понад 170 закриваються за кілька підходів. Обираєте кількість підходів на ціль. Закрили: одразу наступна ціль із тією ж кількістю підходів. Не закрили: та сама ціль ще раз. Тренування триває, поки не закриєте 180 або не натиснете «Завершити». Прогрес зберігається.</p><div class="ms-row">';
    [2, 3, 4, 5].forEach(function (V) { var st = p171State(V); h += '<button type="button" class="ms-btn sec" data-tr="p-start" data-vv="' + V + '" ' + (w ? '' : 'disabled') + '>' + V + ' підходи · ціль ' + st.target + '</button>'; });
    h += '</div></div>';
    var all = T.drills.filter(function (r) { return r.game === 'p171'; });
    if (!all.length) return h;
    var c100 = 0, s100 = 0, pp = p171Passes(all);
    all.forEach(function (r) { if (r.success) { var last = r.scores[r.scores.length - 1]; if (last >= 100) c100++; } r.scores.forEach(function (x) { if (x >= 100) s100++; }); });
    h += '<div class="ms-card"><b>🏅 Найкращий результат</b><p class="sub" style="margin:2px 0 8px">Повний прохід 170 → 180: скільки спроб і дротиків знадобилось.</p>' +
      (pp.count ? '<div class="ms-stats">' + stt(pp.bestAtt, 'найменше спроб') + stt(pp.bestDarts, 'найменше дротиків') + stt(pp.count, 'повних проходів') + stt(c100, 'закриттів 100+') + '</div>' +
        [2, 3, 4, 5].map(function (V) { var o = pp.by[V]; if (!o || !o.passes.length) return ''; var ba = Math.min.apply(null, o.passes.map(function (p) { return p.att; })), bd = Math.min.apply(null, o.passes.map(function (p) { return p.darts; })); return '<div class="sub" style="margin:8px 0 0">' + V + ' підходи: найкраще <b>' + ba + '</b> спроб · <b>' + bd + '</b> дротиків · проходів ' + o.passes.length + '</div>'; }).join('')
      : '<p class="sub" style="margin:0">Повного проходу ще немає. Найдалі: ціль <b>' + Math.max.apply(null, [170].concat(Object.keys(pp.by).map(function (k) { return pp.by[k].far; }))) + '</b>.</p>') + '</div>';
    h += '<div class="ms-card"><b>Прогрес за режимами</b>' + [2, 3, 4, 5].map(function (V) {
      var st = p171State(V); if (!st.tries) return '';
      return '<div style="margin-top:10px;font-size:13px">' + V + ' підходи · ціль <b>' + st.target + '</b> · успішно ' + st.ok + '/' + st.tries + (st.comp ? ' · циклів 🏅' + st.comp : '') + '<div class="ms-bar"><div style="width:' + ((st.target - 170) * 10) + '%"></div></div></div>';
    }).join('') + '</div>';
    h += '<div class="ms-card"><b>Останні спроби</b><p class="sub" style="margin:2px 0 4px">🗑 видаляє лише цей запис.</p>' + all.slice(0, 10).map(function (r) { return '<div class="tr-leg"><div>' + new Date(r.played_at).toLocaleDateString('uk-UA') + ' · ціль ' + r.target + ' · ' + r.param + ' підх. · ' + (r.success ? '<b style="color:#8fe3b0">закрито</b>' : '<b style="color:#ff9d9d">не закрито</b>') + '</div>' + (typeof r.id === 'number' && MS().canWrite() ? '<button class="ms-x" type="button" data-tr="dr-del" data-id="' + r.id + '" title="Видалити цей запис">🗑</button>' : '') + '</div>'; }).join('') + '</div>';
    return h;
  }

  // ---------- 60+10-1 ----------
  function validTarget(t, dir) { t = Math.max(41, Math.min(170, t)); while (SKIP.indexOf(t) >= 0) t += dir; return t; }
  function mStart() { ml = { id: uuid(), t: 60, att: [] }; document.body.classList.add('ms-live'); wakeOn(); MS().render(); }
  function mAnswer(ok) {
    ml.att.push({ t: ml.t, ok: ok });
    if (ok && ml.t >= 170) return mEnd(true);
    ml.t = ok ? validTarget(ml.t + 10, -1) : validTarget(ml.t - 1, -1);
    MS().render();
  }
  function mEnd(top) {
    var att = ml.att;
    if (att.length) {
      var best = 0, hits = 0; att.forEach(function (a) { if (a.ok) { hits++; if (a.t > best) best = a.t; } });
      saveDrill({ client_id: ml.id, played_at: new Date().toISOString(), game: 'm60', param: null, target: best || null, success: !!top, darts: att.length * 3, scores: att.map(function (a) { return a.t; }), detail: { oks: att.map(function (a) { return a.ok ? 1 : 0; }) } });
    }
    var summary = { n: att.length, hits: att.filter(function (a) { return a.ok; }).length, best: att.reduce(function (m, a) { return a.ok && a.t > m ? a.t : m; }, 0), top: !!top };
    ml = { summary: summary }; wakeOff(); MS().render();
  }
  function viewM60() {
    if (!ml) return null;
    if (ml.summary) { var s = ml.summary; return '<div class="tr-live"><h2>' + (s.top ? 'Дійшли до 170 🏆' : 'Тренування завершено') + '</h2><div class="ms-stats" style="margin:10px 0">' + stt(s.n, 'підходів') + stt(s.hits, 'закрито') + stt(s.best || '—', 'найвище закриття') + stt(s.n ? Math.round(s.hits / s.n * 100) + '%' : '—', 'влучність') + '</div><div class="ms-row"><button type="button" class="ms-btn" data-tr="m-start">Ще раз</button><button type="button" class="ms-btn sec" data-tr="m-close">Готово</button></div></div>'; }
    var n = ml.att.length, hits = ml.att.filter(function (a) { return a.ok; }).length;
    return '<div class="tr-live"><div class="tr-top"><button type="button" class="ms-btn sec sm" data-tr="m-quit">✕ Вийти</button><span>60+10−1</span><span>підходів ' + n + ' · закрито ' + hits + '</span></div>' +
      '<div class="tr-rem">' + ml.t + '<small>закрийте за один підхід (3 дротики)</small></div>' +
      '<div class="tr-last">' + ml.att.slice(-8).map(function (a) { return '<span style="color:' + (a.ok ? '#8fe3b0' : '#ff8d8d') + '">' + a.t + (a.ok ? ' ✓' : ' ✗') + '</span>'; }).join('') + '</div>' +
      '<div class="tr-sec"><button type="button" class="yes" data-tr="m-ok">✓ Закрито<br><small>+10 → ' + validTarget(ml.t + 10, -1) + '</small></button><button type="button" class="no" data-tr="m-no">✗ Не закрито<br><small>−1 → ' + validTarget(ml.t - 1, -1) + '</small></button></div>' +
      '<p style="text-align:center;margin:14px 0 0"><button type="button" class="ms-btn sec sm" data-tr="m-undo"' + (n ? '' : ' disabled') + '>↶ Скасувати</button> <button type="button" class="ms-btn sm" data-tr="m-end"' + (n ? '' : ' disabled') + '>Завершити і зберегти</button></p></div>';
  }
  function viewM60Home() {
    var w = MS().canWrite(), rows = T.drills.filter(function (r) { return r.game === 'm60'; });
    var h = '<div class="ms-card"><b>60+10−1</b><p class="sub" style="margin:4px 0 10px">Початок із 60. Закрили за підхід: ціль +10. Не закрили: ціль −1. Недосяжні значення (159, 162…) пропускаються. Гра завершується, коли ви зупиняєтесь або закриваєте 170.</p><button type="button" class="ms-btn" data-tr="m-start" ' + (w ? '' : 'disabled') + '>▶ Почати</button></div>';
    if (!rows.length) return h;
    var att = 0, hits = 0, best = 0; rows.forEach(function (r) { att += r.scores.length; hits += (r.detail && r.detail.oks ? r.detail.oks.reduce(function (a, b) { return a + b; }, 0) : 0); if (r.target > best) best = r.target; });
    h += '<div class="ms-card"><b>Статистика · ' + rows.length + ' тренувань</b><div class="ms-stats" style="margin-top:10px">' + stt(best || '—', 'найвище закриття') + stt(Math.round(hits / att * 100) + '%', 'влучність') + stt(att, 'усього підходів') + stt(Math.round(att / rows.length), 'підходів за тренування') + '</div></div>';
    h += '<div class="ms-card"><b>Останні тренування</b><p class="sub" style="margin:2px 0 4px">🗑 видаляє лише це тренування.</p>' + rows.slice(0, 8).map(function (r) { var o = r.detail && r.detail.oks ? r.detail.oks.reduce(function (a, b) { return a + b; }, 0) : 0; return '<div class="tr-leg"><div>' + new Date(r.played_at).toLocaleDateString('uk-UA') + ' · ' + r.scores.length + ' підх. · закрито ' + o + ' · макс. ' + (r.target || '—') + '</div>' + (typeof r.id === 'number' && w ? '<button class="ms-x" type="button" data-tr="dr-del" data-id="' + r.id + '" title="Видалити цей запис">🗑</button>' : '') + '</div>'; }).join('') + '</div>';
    return h;
  }

  // ---------- сектор ----------
  var SECTORS = [15, 16, 17, 18, 19, 20, 25];
  function secName(k) { return k === 25 ? 'Bull' : String(k); }
  function sStart(sec) { sl = { id: uuid(), sector: sec, darts: [] }; document.body.classList.add('ms-live'); wakeOn(); MS().render(); }
  function sDart(v) {
    sl.darts.push(v);
    if (sl.darts.length >= 30) {
      var pts = sum(sl.darts);
      saveDrill({ client_id: sl.id, played_at: new Date().toISOString(), game: 'sector', param: null, target: sl.sector, success: true, darts: 30, scores: sl.darts.slice(), detail: { points: pts } });
      sl = { summary: { sector: sl.sector, darts: sl.darts.slice(), pts: pts } }; wakeOff();
    }
    MS().render();
  }
  function viewSector() {
    if (!sl) return null;
    if (sl.summary) { var d = sl.summary.darts, c = [0, 0, 0, 0]; d.forEach(function (x) { c[x]++; });
      return '<div class="tr-live"><h2>' + (sl.summary.sector === 25 ? 'Bull' : 'Сектор ' + sl.summary.sector) + ': ' + sl.summary.pts + ' очок</h2><div class="ms-stats" style="margin:10px 0">' + (sl.summary.sector === 25 ? stt(c[2], 'у Bull (50)') + stt(c[1], 'зовнішнє кільце (25)') + stt(c[0], 'мимо') + stt(30 - c[0], 'влучань') : stt(c[3], 'тріплів') + stt(c[2], 'дáблів') + stt(c[1], 'сінглів') + stt(c[0], 'мимо')) + '</div><p class="sub">Влучань у сектор: ' + (30 - c[0]) + ' з 30 · максимум ' + (sl.summary.sector === 25 ? 60 : 90) + '.</p><div class="ms-row"><button type="button" class="ms-btn" data-tr="s-start" data-s="' + sl.summary.sector + '">Ще раз цей сектор</button><button type="button" class="ms-btn sec" data-tr="s-close">Готово</button></div></div>'; }
    var n = sl.darts.length, visit = Math.floor(n / 3) + 1, dn = n % 3 + 1, pts = sum(sl.darts);
    var lastV = []; for (var i = 0; i + 2 < n + 1 && i < n; i += 3) lastV.push(sl.darts.slice(i, i + 3));
    var nm = sl.sector === 25 ? ['мимо', '25', '50'] : ['мимо', '1', '2', '3'];
    return '<div class="tr-live"><div class="tr-top"><button type="button" class="ms-btn sec sm" data-tr="s-quit">✕ Вийти</button><span>' + (sl.sector === 25 ? 'Bull' : 'Сектор ' + sl.sector) + ' · підхід ' + visit + '/10</span><span>очок ' + pts + '</span></div>' +
      prog(visit - 1, 10, 'Підхід') + '<div class="tr-rem">' + secName(sl.sector) + '<small>дротик ' + dn + ' з 3 · підхід ' + visit + ' з 10</small></div>' +
      '<div class="tr-last">' + lastV.slice(-5).map(function (v) { return '<span>' + v.map(function (x) { return nm[x]; }).join(' · ') + ' = ' + sum(v) + '</span>'; }).join('') + '</div>' +
      (sl.sector === 25
        ? '<div class="tr-sec three"><button type="button" class="no" data-tr="s-d" data-n="0">Мимо<br><small>0</small></button><button type="button" data-tr="s-d" data-n="1">Зовнішнє<br><small>25 · +1</small></button><button type="button" class="yes" data-tr="s-d" data-n="2">Bull<br><small>50 · +2</small></button></div>'
        : '<div class="tr-sec four"><button type="button" class="no" data-tr="s-d" data-n="0">Мимо<br><small>0</small></button><button type="button" data-tr="s-d" data-n="1">Сінгл<br><small>+1</small></button><button type="button" data-tr="s-d" data-n="2">Дабл<br><small>+2</small></button><button type="button" class="yes" data-tr="s-d" data-n="3">Тріпл<br><small>+3</small></button></div>') +
      '<p style="text-align:center;margin:14px 0 0"><button type="button" class="ms-btn sec sm" data-tr="s-undo"' + (n ? '' : ' disabled') + '>↶ Скасувати дротик</button></p></div>';
  }
  function viewSectorHome() {
    var w = MS().canWrite(), rows = T.drills.filter(function (r) { return r.game === 'sector'; });
    var h = '<div class="ms-card"><b>Тренування сектора</b><p class="sub" style="margin:4px 0 10px">10 підходів по 3 дротики (30 дротиків) в обраний сектор: 15–20 або Bull. Сінгл +1, дабл +2, тріпл +3, мимо 0 (максимум 90). У Bull: зовнішнє кільце +1, Bull +2 (максимум 60).</p><div class="tr-sg">' +
      SECTORS.map(function (i) { return '<button type="button" data-tr="s-start" data-s="' + i + '" ' + (w ? '' : 'disabled') + '>' + secName(i) + '</button>'; }).join('') + '</div>' +
      '<p style="margin:10px 0 0"><button type="button" class="ms-btn sec sm" data-tr="s-start" data-s="rnd" ' + (w ? '' : 'disabled') + '>🎲 Випадковий сектор</button></p></div>';
    if (!rows.length) return h;
    var pts = rows.map(function (r) { return r.detail && r.detail.points != null ? r.detail.points : sum(r.scores); }), tot = 0, hit = 0, tr = 0, db = 0, bySec = {};
    rows.forEach(function (r, i) { r.scores.forEach(function (x) { tot++; if (x) hit++; if (x === 3) tr++; if (x === 2) db++; }); var k = r.target; bySec[k] = bySec[k] || []; bySec[k].push(pts[i]); });
    h += '<div class="ms-card"><b>Статистика · ' + rows.length + ' тренувань</b><div class="ms-stats" style="margin-top:10px">' + stt(f2(sum(pts) / rows.length), 'середнє очок за тренування') + stt(Math.max.apply(null, pts), 'найкращий результат') + stt(Math.round(hit / tot * 100) + '%', 'влучань у сектор') + stt(tr + ' / ' + db, 'тріплів / дáблів') + '</div></div>';
    var ks = Object.keys(bySec).map(Number).sort(function (a, b) { return a - b; });
    h += '<div class="ms-card"><b>Середнє по секторах</b>' + ks.map(function (k) { var a = sum(bySec[k]) / bySec[k].length; return '<div style="display:flex;align-items:center;gap:8px;margin-top:8px;font-size:13px"><span style="width:40px;text-align:right;font-weight:700">' + secName(k) + '</span><div class="ms-bar" style="flex:1;margin:0"><div style="width:' + Math.round(a / (k === 25 ? 60 : 90) * 100) + '%"></div></div><span style="width:70px">' + f2(a) + ' (' + bySec[k].length + ')</span></div>'; }).join('') + '</div>';
    h += '<div class="ms-card"><b>Останні тренування</b><p class="sub" style="margin:2px 0 4px">🗑 видаляє лише це тренування.</p>' + rows.slice(0, 8).map(function (r, i) { return '<div class="tr-leg"><div>' + new Date(r.played_at).toLocaleDateString('uk-UA') + ' · ' + (r.target === 25 ? 'Bull' : 'сектор ' + r.target) + ' · <b>' + pts[i] + '</b> очок</div>' + (typeof r.id === 'number' && w ? '<button class="ms-x" type="button" data-tr="dr-del" data-id="' + r.id + '" title="Видалити цей запис">🗑</button>' : '') + '</div>'; }).join('') + '</div>';
    return h;
  }

  // ---------- статистика ----------
  function pad2(n) { return ('0' + n).slice(-2); }
  function isoD(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function mondayKey(x) { var d = new Date(x); d = new Date(d.getFullYear(), d.getMonth(), d.getDate()); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return isoD(d); }
  function inPeriod(x, p) {
    if (p === 'all') return true;
    var d = new Date(x);
    if (p.indexOf('w:') === 0) return mondayKey(d) === p.slice(2);
    if (p.indexOf('m:') === 0) return d.getFullYear() + '-' + pad2(d.getMonth() + 1) === p.slice(2);
    var y = p.indexOf('y:') === 0 ? p.slice(2) : p;
    return d.getFullYear() === Number(y);
  }
  var MON = ['січень', 'лютий', 'березень', 'квітень', 'травень', 'червень', 'липень', 'серпень', 'вересень', 'жовтень', 'листопад', 'грудень'];
  function periodSelect() {
    var wk = {}, mo = {}, yr = {};
    T.legs.forEach(function (l) { if (l.finished === false) return; var d = new Date(l.played_at); wk[mondayKey(d)] = 1; mo[d.getFullYear() + '-' + pad2(d.getMonth() + 1)] = 1; yr[d.getFullYear()] = 1; });
    var cur = String(T.period || 'all'); if (/^\d{4}$/.test(cur)) cur = 'y:' + cur;
    function o(v, t) { return '<option value="' + v + '"' + (cur === v ? ' selected' : '') + '>' + t + '</option>'; }
    var h = '<select class="ms-in" data-trp style="width:auto;max-width:100%">' + o('all', 'Увесь час');
    h += '<optgroup label="Тиждень">' + Object.keys(wk).sort().reverse().slice(0, 26).map(function (k) { var a = new Date(k + 'T12:00:00'), b = new Date(a); b.setDate(a.getDate() + 6); return o('w:' + k, pad2(a.getDate()) + '.' + pad2(a.getMonth() + 1) + ' – ' + pad2(b.getDate()) + '.' + pad2(b.getMonth() + 1)); }).join('') + '</optgroup>';
    h += '<optgroup label="Місяць">' + Object.keys(mo).sort().reverse().map(function (k) { var p = k.split('-'); return o('m:' + k, MON[Number(p[1]) - 1] + ' ' + p[0]); }).join('') + '</optgroup>';
    h += '<optgroup label="Рік">' + Object.keys(yr).sort().reverse().map(function (k) { return o('y:' + k, k); }).join('') + '</optgroup></select>';
    return h;
  }
  function legsFor() {
    var p = String(T.period || 'all');
    return T.legs.filter(function (l) { return l.finished !== false && inPeriod(l.played_at, p); });
  }
  function legStats(l) { return { avg: sum(l.scores) / l.darts * 3, f9: sum(l.scores.slice(0, 3)) / Math.min(9, l.darts) * 3 }; }
  function agg(legs) {
    var sc = 0, dt = 0, f9s = 0, f9d = 0, cat = [0, 0, 0, 0, 0], chk = 0, att = 0, best = null, buckets = {}, months = {};
    legs.forEach(function (l) {
      var full = sum(l.scores) === 501;
      sc += sum(l.scores); dt += l.darts; f9s += sum(l.scores.slice(0, 3)); f9d += Math.min(9, l.darts);
      if (full && (best == null || l.darts < best)) best = l.darts;
      var r = 501;
      l.scores.forEach(function (s, i) {
        if (s >= 180) cat[4]++; else if (s >= 140) cat[3]++; else if (s >= 100) cat[2]++; else if (s >= 60) cat[1]++; else cat[0]++;
        if (r <= 170 && SKIP.indexOf(r) < 0) { att++; if (full && i === l.scores.length - 1) chk++; }
        r -= s;
      });
      if (full) { var b = Math.min(45, l.darts); buckets[b] = (buckets[b] || 0) + 1; }
      var m = l.played_at.slice(0, 7); months[m] = months[m] || [0, 0]; months[m][0] += sum(l.scores); months[m][1] += l.darts;
    });
    return { n: legs.length, avg: dt ? sc / dt * 3 : 0, f9: f9d ? f9s / f9d * 3 : 0, cat: cat, chk: att ? chk / att * 100 : 0, att: att, best: best, buckets: buckets, months: months };
  }
  function donut(cat) {
    var names = ['до 60', '60–99', '100–139', '140–179', '180'], cols = ['#5b6491', '#3a4fc4', '#2e8b57', '#fcc202', '#e8590c'], tot = sum(cat);
    if (!tot) return '<p class="sub">Поки немає даних.</p>';
    var C = 2 * Math.PI * 40, off = 0, arcs = '';
    cat.forEach(function (c, i) { if (!c) return; var len = c / tot * C; arcs += '<circle r="40" cx="60" cy="60" fill="none" stroke="' + cols[i] + '" stroke-width="22" stroke-dasharray="' + len + ' ' + (C - len) + '" stroke-dashoffset="' + (-off) + '" transform="rotate(-90 60 60)"/>'; off += len; });
    return '<div class="ms-row" style="flex-wrap:nowrap;gap:14px"><svg viewBox="0 0 120 120" width="120" height="120" style="flex:none">' + arcs + '<text x="60" y="58" text-anchor="middle" style="fill:var(--cream)" font-size="18" font-weight="800">' + tot + '</text><text x="60" y="73" text-anchor="middle" style="fill:var(--muted)" font-size="9">усіх підходів</text></svg><div style="font-size:13px;line-height:1.9">' +
      names.map(function (n, i) { return '<div><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:' + cols[i] + ';margin-right:7px"></span>' + n + ': <b>' + (Math.round(cat[i] / tot * 1000) / 10).toString().replace('.', ',') + '%</b></div>'; }).join('') + '</div></div>';
  }
  function bars(b) {
    var ks = Object.keys(b).map(Number); if (!ks.length) return '<p class="sub">Поки немає даних.</p>';
    var lo = Math.min(15, Math.min.apply(null, ks)), hi = Math.max(24, Math.max.apply(null, ks)), keys = [];
    for (var k = lo; k <= hi; k++) keys.push(k);
    var mx = Math.max.apply(null, keys.map(function (k) { return b[k] || 0; })) || 1;
    return '<div class="tr-bars">' + keys.map(function (k) { var v = b[k] || 0; return '<div><b>' + (v || '') + '</b><i style="height:' + Math.round(v / mx * 80) + 'px"></i>' + (k === 45 ? '45+' : k) + '</div>'; }).join('') + '</div><p class="sub" style="margin:6px 0 0">Леги за точною кількістю дротиків' + (keys.length > 13 ? ' (гортайте вбік)' : '') + '</p>';
  }
  function line(months) {
    var ks = Object.keys(months).sort(); if (!ks.length) return '<p class="sub">Поки немає даних.</p>';
    var vals = ks.map(function (k) { return months[k][0] / months[k][1] * 3; });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), pad = (hi - lo) < 4 ? 2 : (hi - lo) * .2; lo -= pad; hi += pad;
    var W = 340, H = 140, L = 14, R = 14, Tp = 18, B = 26;
    function x(i) { return ks.length === 1 ? W / 2 : L + i * (W - L - R) / (ks.length - 1); }
    function y(v) { return Tp + (hi - v) / (hi - lo) * (H - Tp - B); }
    var pts = vals.map(function (v, i) { return x(i) + ',' + y(v); }).join(' ');
    var step = Math.ceil(ks.length / 6), lab = '';
    ks.forEach(function (k, i) { var show = ks.length <= 6 || i % step === 0 || i === ks.length - 1; if (show) lab += '<text x="' + x(i) + '" y="' + (y(vals[i]) - 8) + '" text-anchor="middle" fill="#eef1fb" font-size="11" font-weight="700">' + vals[i].toFixed(1) + '</text><text x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle" fill="#8d96c4" font-size="10">' + k.slice(5) + '.' + k.slice(2, 4) + '</text>'; });
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%"><polyline fill="none" stroke="#fcc202" stroke-width="2.5" points="' + pts + '"/>' + vals.map(function (v, i) { return '<circle cx="' + x(i) + '" cy="' + y(v) + '" r="3.5" fill="#fcc202"/>'; }).join('') + lab + '</svg>';
  }
  function prog(done, total, unit) {
    var seg = ''; for (var i = 0; i < total; i++) seg += '<i class="' + (i < done ? 'd' : i === done ? 'c' : '') + '"></i>';
    var left = Math.max(0, total - done - 1);
    return '<div class="tr-prog"><div class="seg">' + seg + '</div><b>' + unit + ' ' + Math.min(done + 1, total) + ' з ' + total + '</b> <span>· ' + (left ? 'після цього ще ' + left : 'останній') + '</span></div>';
  }
  window.__trProg = prog;
  function stt(v, l) { return '<div class="ms-stat"><b>' + esc(v) + '</b><span>' + esc(l) + '</span></div>'; }

  // ---------- екрани ----------
  function matches() {
    var map = {}, order = [];
    T.legs.forEach(function (l) {
      if (l.mode !== 'ghost' && l.mode !== 'duel') return;
      var k = l.match_id || l.client_id;
      if (!map[k]) { map[k] = { id: k, bestOf: l.best_of || 1, legs: [], date: l.played_at, duel: l.mode === 'duel', opp: l.opp_name || null }; order.push(k); }
      map[k].legs.push(l); if (l.played_at > map[k].date) map[k].date = l.played_at;
    });
    return order.map(function (k) {
      var m = map[k]; m.legs.sort(function (a, b) { return a.played_at < b.played_at ? -1 : 1; });
      m.w = m.legs.filter(function (l) { return l.ghost_result === 'win'; }).length; m.l = m.legs.length - m.w;
      m.need = (m.bestOf + 1) / 2; m.over = m.w >= m.need || m.l >= m.need; m.won = m.w >= m.need; return m;
    }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  }

  // ---------- матчі між кабінетами (підтвердження суперником) ----------
  function loadDuels() {
    var sb = MS().sb(); if (!sb) return Promise.resolve();
    return Promise.all([
      sb.rpc('duel_members').then(function (r) { T.members = r.error ? [] : (r.data || []).map(function (x) { return x.player_name; }); }, function () { T.members = []; }),
      sb.from('duels').select('id,from_user,from_name,to_name,to_email,match_id,payload,status,created_at').order('created_at', { ascending: false }).limit(100).then(function (r) { T.duels = r.error ? [] : (r.data || []); }, function () { T.duels = []; })
    ]).then(function () { if (trainExt) trainExt.label = '🎯 Тренування' + (inbox().length ? ' · ' + inbox().length : ''); });
  }
  function inbox() { var me = MS().uid(); return T.duels.filter(function (d) { return d.from_user !== me && d.status === 'pending' && !(d.payload && d.payload.online); }); }
  function sentFor(mid) { var me = MS().uid(); return T.duels.filter(function (d) { return d.from_user === me && d.match_id === mid; })[0]; }
  function isMember(n) { return !!n && T.members.indexOf(n) >= 0; }
  function sendDuel(mid) {
    var m = matches().filter(function (x) { return x.id === mid; })[0]; if (!m || !m.opp) return;
    var legs = m.legs.map(function (l) { return { a: l.scores, ad: l.darts, b: l.ghost_scores || [], bd: l.ghost_darts || 0, first: l.owner_first, t: l.played_at, win: l.ghost_result === 'win' }; });
    MS().sb().rpc('send_duel', { p_match: mid, p_name: m.opp, p_payload: { bestOf: m.bestOf, legs: legs } }).then(function (r) {
      if (r.error) return MS().fail(r.error);
      MS().toast('Надіслано суперникові на підтвердження'); return loadDuels().then(function () { MS().render(); });
    });
  }
  function answerDuel(id, ok) {
    var d = T.duels.filter(function (x) { return x.id === id; })[0]; if (!d) return;
    MS().sb().rpc('answer_duel', { p_id: id, p_accept: ok }).then(function (r) {
      if (r.error) return MS().fail(r.error);
      if (ok) d.payload.legs.forEach(function (l, i) {
        var b = l.b && l.b.length ? l.b : [0], full = sum(b) === 501;
        saveLeg({ client_id: 'duel-' + d.id + '-' + i, played_at: l.t, mode: 'duel', start_score: 501, scores: b, darts: l.bd || 3, last_darts: full ? Math.max(1, Math.min(3, l.bd - 3 * (b.length - 1))) : 3, finished: true,
          ghost_result: l.win ? 'loss' : 'win', ghost_scores: l.a && l.a.length ? l.a : [0], ghost_darts: l.ad || 3, match_id: 'dl-' + d.id, best_of: d.payload.bestOf, opp_name: d.from_name, owner_first: l.first == null ? null : !l.first });
      });
      MS().toast(ok ? 'Матч додано до вашої статистики' : 'Матч відхилено');
      loadDuels().then(function () { MS().render(); });
    });
  }
  function inboxHtml() {
    var ib = inbox(); if (!ib.length) return '';
    var w = MS().canWrite();
    return '<div class="ms-card" style="border-left:5px solid var(--gold)"><b>📨 Матчі на підтвердження</b><p class="sub" style="margin:4px 0 0">Суперник вніс матч, зіграний з вами. Перевірте його: після підтвердження матч потрапить у вашу статистику.</p>' + ib.map(function (d) {
      var p = d.payload, mine = 0, theirs = 0; p.legs.forEach(function (x) { if (x.win) theirs++; else mine++; });
      return '<div style="border-top:1px solid var(--line);padding:10px 0;margin-top:10px"><div><b>' + esc(d.from_name) + '</b> · BO' + p.bestOf + ' · ваш рахунок <b>' + mine + ':' + theirs + '</b> · ' + new Date(d.created_at).toLocaleDateString('uk-UA') + '</div>' +
        '<details style="margin:6px 0"><summary class="sub" style="cursor:pointer;margin:0">Переглянути леги</summary>' + p.legs.map(function (x, i) { return '<div style="margin-top:8px"><b>Лег ' + (i + 1) + '</b> · ' + (x.win ? '✗ лег суперника' : '✓ лег ваш') + visitsTable(x.b || [], x.a || [], d.from_name) + '</div>'; }).join('') + '</details>' +
        '<div class="ms-row"><button type="button" class="ms-btn sm" data-tr="du-acc" data-id="' + d.id + '"' + (w ? '' : ' disabled') + '>✓ Підтвердити</button><button type="button" class="ms-btn sec sm" data-tr="du-dec" data-id="' + d.id + '">Відхилити</button></div></div>';
    }).join('') + '</div>';
  }
  function shareBlock(m) {
    if (!m.duel || !m.over) return '';
    if (m.id.indexOf('dl-') === 0) return '<div class="ms-card"><span class="sub" style="margin:0">📨 Цей матч надіслав(ла) ' + esc(m.opp || 'суперник') + ', і ви його підтвердили.</span></div>';
    if (!isMember(m.opp)) return '';
    var s = sentFor(m.id), w = MS().canWrite(), btn = '<button type="button" class="ms-btn sm" data-tr="du-send" data-mid="' + esc(m.id) + '"' + (w ? '' : ' disabled') + '>📨 ' + (s ? 'Надіслати знову' : 'Надіслати суперникові на підтвердження') + '</button>';
    if (!s) return '<div class="ms-card"><span class="sub" style="display:block;margin:0 0 8px">У ' + esc(m.opp) + ' є кабінет: після підтвердження матч потрапить і в його статистику.</span>' + btn + '</div>';
    if (s.status === 'pending') return '<div class="ms-card"><b>⏳ Очікує підтвердження від ' + esc(m.opp) + '</b></div>';
    if (s.status === 'accepted') return '<div class="ms-card"><b style="color:#8fe3b0">✓ ' + esc(m.opp) + ' підтвердив(ла) матч</b></div>';
    return '<div class="ms-card"><b style="color:#ff9d9d">✗ ' + esc(m.opp) + ' відхилив(ла) матч</b><p style="margin:8px 0 0">' + btn + '</p></div>';
  }
  function focusSetup() {
    setTimeout(function () {
      var e = document.getElementById('tr-setup'); if (!e) return;
      try { e.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (x) { window.scrollTo(0, e.offsetTop); }
      e.classList.remove('flash'); void e.offsetWidth; e.classList.add('flash');
    }, 40);
  }
  function sideStats(items) {
    var sc = 0, dt = 0, f9s = 0, f9d = 0, c180 = 0, c140 = 0, c100 = 0, hi = 0, best = null, att = 0, chk = 0;
    items.forEach(function (x) {
      var full = sum(x.scores) === 501, r = 501;
      sc += sum(x.scores); dt += x.darts; f9s += sum(x.scores.slice(0, 3)); f9d += Math.min(9, x.darts);
      if (full) { if (best == null || x.darts < best) best = x.darts; var lastS = x.scores[x.scores.length - 1]; if (lastS > hi) hi = lastS; }
      x.scores.forEach(function (s, i) {
        if (s >= 180) c180++; else if (s >= 140) c140++; else if (s >= 100) c100++;
        if (r <= 170 && SKIP.indexOf(r) < 0) { att++; if (full && i === x.scores.length - 1) chk++; }
        r -= s;
      });
    });
    return { avg: dt ? sc / dt * 3 : null, f9: f9d ? f9s / f9d * 3 : null, c180: c180, c140: c140, c100: c100, hi: hi, best: best, pct: att ? Math.round(chk / att * 100) : null, att: att };
  }
  function visitsTable(a, b, nameB) {
    var n = Math.max(a.length, b.length), ra = 501, rb = 501, rows = '';
    for (var i = 0; i < n; i++) {
      var sa = a[i], sb2 = b[i];
      if (sa != null) ra -= sa; if (sb2 != null) rb -= sb2;
      rows += '<div style="display:grid;grid-template-columns:28px 1fr 1fr;gap:6px;padding:4px 0;border-top:1px solid var(--line);font-size:13px"><span style="color:var(--muted)">' + (i + 1) + '</span>' +
        '<span>' + (sa != null ? '<b>' + sa + '</b> <small style="color:var(--muted)">→ ' + ra + '</small>' : '') + '</span><span>' + (sb2 != null ? '<b>' + sb2 + '</b> <small style="color:var(--muted)">→ ' + rb + '</small>' : '') + '</span></div>';
    }
    if (nameB === null) rows = rows.replace(/grid-template-columns:28px 1fr 1fr/g, 'grid-template-columns:28px 1fr');
    return '<div style="display:grid;grid-template-columns:28px 1fr' + (nameB === null ? '' : ' 1fr') + ';gap:6px;font-size:11px;color:var(--muted);font-weight:700;margin-top:8px"><span>№</span><span>Ви</span>' + (nameB === null ? '' : '<span>' + esc(nameB) + '</span>') + '</div>' + rows;
  }
  function matchCards(m, nameB, forLive) {
    var A = sideStats(m.legs.map(function (l) { return { scores: l.scores, darts: l.darts }; }));
    var B = sideStats(m.legs.filter(function (l) { return l.ghost_scores && l.ghost_darts; }).map(function (l) { return { scores: l.ghost_scores, darts: l.ghost_darts }; }));
    var res = m.live ? 'Матч триває' : m.over ? (m.won ? '🏆 Перемога' : 'Поразка') : 'Матч перервано';
    function row(label, va, vb) { return '<div style="display:grid;grid-template-columns:1fr 1.4fr 1fr;gap:6px;padding:8px 0;border-top:1px solid var(--line);align-items:center;text-align:center"><b style="font-size:16px;color:var(--gold)">' + va + '</b><span style="font-size:12px;color:var(--muted)">' + label + '</span><b style="font-size:16px">' + vb + '</b></div>'; }
    function n2(x) { return x == null ? '—' : f2(x); }
    var h = '<div class="ms-card"><b>' + (m.live && !m.bestOf ? 'Поточний лег' : (m.duel ? '🤝 Матч із людиною' : '👻 Матч із тінню') + ' · best of ' + m.bestOf) + '</b><p class="sub" style="margin:2px 0 10px">' + new Date(m.date).toLocaleDateString('uk-UA') + ' · ' + res + '</p>' +
      '<div style="display:grid;grid-template-columns:1fr 1.4fr 1fr;gap:6px;text-align:center"><b>Ви</b><span></span><b>' + esc(nameB) + '</b></div>' +
      row('леги', m.w, m.l) + row('середній за 3 дротики', n2(A.avg), n2(B.avg)) + row('середній за перші 9', n2(A.f9), n2(B.f9)) + row('180', A.c180, B.c180) + row('140+', A.c140, B.c140) + row('100+', A.c100, B.c100) +
      row('найвище закриття', A.hi || '—', B.hi || '—') + row('найкращий лег (дрот.)', A.best != null ? A.best : '—', B.best != null ? B.best : '—') + row('закриття, %', A.pct == null ? '—' : A.pct + '%', B.pct == null ? '—' : B.pct + '%') + '</div>' + (forLive ? '' : shareBlock(m));
    h += '<div class="ms-card"><b>Історія легів</b><p class="sub" style="margin:2px 0 0">Для кожного лега: хто що набирав і який залишок після підходу.</p>' + m.legs.map(function (l, i) {
      var win = l.ghost_result === 'win', first = l.owner_first == null ? '' : (l.owner_first ? 'Ви' : nameB);
      var sa = sideStats([{ scores: l.scores, darts: l.darts }]), sbb = l.ghost_scores ? sideStats([{ scores: l.ghost_scores, darts: l.ghost_darts }]) : null;
      return '<div style="border-top:2px solid var(--line);margin-top:12px;padding-top:10px"><div class="ms-row" style="justify-content:space-between"><b>Лег ' + (i + 1) + '</b>' + (l.live ? '<span style="font-weight:800;color:var(--gold)">триває</span>' : '<span style="font-weight:800;color:' + (win ? '#2ecc71' : '#ff8d8d') + '">' + (win ? '✓ лег ваш' : '✗ лег: ' + esc(nameB)) + '</span>') + '</div>' +
        '<div class="sub" style="margin:4px 0 0">' + (first ? 'Перший кидок: ' + esc(first) + ' · ' : '') + 'ви: ' + l.darts + ' дрот. · сер. ' + n2(sa.avg) + (sbb ? ' · ' + esc(nameB) + ': ' + l.ghost_darts + ' дрот. · сер. ' + n2(sbb.avg) : '') + '</div>' +
        visitsTable(l.scores, l.ghost_scores || [], nameB) + '</div>';
    }).join('') + '</div>';
    return h;
  }
  function viewMatch(id) {
    var m = matches().filter(function (x) { return x.id === id; })[0];
    if (!m) { T.detail = null; return view501(); }
    var w = MS().canWrite(), nameB = m.duel ? (m.opp || 'Суперник') : '👻 Тінь';
    var h = '<p><button type="button" class="ms-btn sec sm" data-tr="mback">‹ Назад до тренувань</button></p>' + matchCards(m, nameB, false);
    if (w) h += '<p><button type="button" class="ms-btn sec sm" data-tr="mdel" data-mid="' + esc(m.id) + '">🗑 Видалити цей матч зі статистики</button></p>';
    return h;
  }
  var statsOpen = false;
  function liveMatchObj() {
    var base, nameB, cur;
    if (dl && !dl.over) {
      base = matches().filter(function (x) { return x.id === dl.id; })[0] || { id: dl.id, legs: [], date: new Date().toISOString() };
      base = { id: base.id, legs: base.legs.slice(), date: base.date, duel: true, opp: dl.name, bestOf: dl.bestOf, w: dl.w[0], l: dl.w[1], live: true };
      var L = dl.leg; cur = { scores: L.sc[0].length ? L.sc[0] : [], ghost_scores: L.sc[1], darts: 3 * L.sc[0].length, ghost_darts: 3 * L.sc[1].length, live: true, owner_first: L.starter === 0 };
      nameB = dl.name;
    } else if (live) {
      var mt = live.match, n = live.scores.length;
      base = { id: mt ? mt.id : live.id, legs: mt ? (matches().filter(function (x) { return x.id === mt.id; })[0] || { legs: [] }).legs.slice() : [], date: new Date().toISOString(), duel: false, bestOf: mt ? mt.bestOf : 0, w: mt ? mt.w : 0, l: mt ? mt.l : 0, live: true };
      cur = { scores: live.scores, darts: 3 * n, ghost_scores: live.ghost ? live.ghost.scores.slice(0, n + (live.gFirst ? 1 : 0)) : null, ghost_darts: 3 * n, live: true };
      nameB = '👻 Тінь';
    } else return '';
    if (cur.scores.length || cur.ghost_scores && cur.ghost_scores.length) base.legs.push(cur);
    if (!base.legs.length) return '<p class="sub">Поки немає даних: зробіть перший підхід.</p>';
    if (!cur.ghost_scores || !live && !dl) nameB = nameB;
    return matchCards(base, nameB, true);
  }
  function statsModalHtml() {
    if (!statsOpen) return '';
    var solo = live && !live.match && !live.ghost && !dl, inner;
    if (solo) {
      var n = live.scores.length, sc = sum(live.scores), dt = 3 * n;
      inner = '<div class="ms-card"><b>Поточний лег</b><div class="ms-stats" style="margin:10px 0">' + stt(n ? f2(sc / dt * 3) : '—', 'середній за 3 дротики') + stt(n ? f2(sum(live.scores.slice(0, 3)) / Math.min(9, dt) * 3) : '—', 'перші 9 дротиків') + stt(dt, 'дротиків') + stt(501 - sc, 'залишок') + '</div>' +
        '<div class="tr-last">' + live.scores.map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div></div>';
    } else inner = liveMatchObj();
    return '<div class="tr-stmodal"><div class="tr-stbar"><b>📊 Статистика</b><button type="button" class="ms-btn sm" data-tr="stats-x">Закрити</button></div>' + inner + '</div>';
  }
  function view501() {
    var legs = legsFor(), a = agg(legs), allN = T.legs.filter(function (l) { return l.finished !== false; }).length, w = MS().canWrite();
    var pend = queue().length, h = '', setupMode = !!(DU.setup || (T.ghostPick && allN >= 10));
    if (setupMode) h += '<p style="margin:0 0 10px"><button type="button" class="ms-btn sec sm" data-tr="' + (DU.setup ? 'du-cancel' : 'gcancel') + '">‹ Назад до тренувань</button></p>';
    if (!setupMode && pend) h += '<div class="ms-warn">⏳ Чекають на синхронізацію: ' + pend + '. Відправиться, коли з\'явиться інтернет.</div>';
    if (!setupMode) h += '<div class="ms-card"><b>501DO · лічильник</b><p class="sub" style="margin:4px 0 10px">Рахуйте свої леги. Статистика накопичується автоматично.</p><div class="ms-row">' +
      '<button type="button" class="ms-btn" data-tr="start" ' + (w ? '' : 'disabled') + '>▶ Новий лег</button>' +
      '<button type="button" class="ms-btn sec" data-tr="ghost" ' + (w && allN >= 10 ? '' : 'disabled') + '>👻 Гра з тінню' + (allN >= 10 ? '' : ' · ' + allN + '/10') + '</button><button type="button" class="ms-btn sec" data-tr="du-open" ' + (w ? '' : 'disabled') + '>🤝 Матч із людиною</button><button type="button" class="ms-btn sec" data-t="online">🎥 Онлайн-гра</button></div>' +
      (allN >= 10 ? '' : '<p class="sub" style="margin:8px 0 0">«Тінь» відкриється після 10 завершених легів: вона відтворює один із ваших останніх 50 легів.</p>') + '</div>';
    if (!setupMode) h += inboxHtml();
    if (DU.setup) h += duSetupView();
    if (T.ghostPick && allN >= 10) {
      h += '<div class="ms-card" id="tr-setup" data-flash="1"><b>👻 Гра з тінню · налаштування</b><p class="sub" style="margin:4px 0 10px">Оберіть формат матчу. Best of N: перемагає той, хто першим виграє більшість легів. Для кожного лега тінню стає випадковий із ваших останніх 50 легів.</p><label class="sub" style="display:block;margin:6px 0 4px">Хто починає перший лег</label><div class="ms-row" style="margin-bottom:10px"><button type="button" class="ms-btn ' + (T.ghostFirst ? 'sec' : '') + '" data-tr="gfirst-set" data-f="0">Ви</button><button type="button" class="ms-btn ' + (T.ghostFirst ? '' : 'sec') + '" data-tr="gfirst-set" data-f="1">👻 Тінь</button></div><p class="sub" style="margin:0 0 8px">Далі право першого кидка чергується між легами. Змінити початок поточного лега можна кнопкою «⇄ Хто починає», поки не введено жодного підходу.</p><div class="tr-sg" style="grid-template-columns:repeat(3,1fr)">' +
        [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21].map(function (n) { return '<button type="button" data-tr="gbo" data-bo="' + n + '">Best of ' + n + '</button>'; }).join('') + '</div><p style="margin:10px 0 0"><button type="button" class="ms-btn sec sm" data-tr="gcancel">Скасувати</button></p></div>';
    }
    if (setupMode) return h;
    var ms = matches();
    if (ms.length) {
      h += '<div class="ms-card"><b>Історія матчів</b><p class="sub" style="margin:4px 0 6px">Натисніть на матч, щоб побачити деталі.</p>' + ms.slice(0, 15).map(function (m) {
        var st = m.over ? (m.won ? '<span style="color:#2ecc71;font-weight:800">перемога</span>' : '<span style="color:#ff8d8d;font-weight:800">поразка</span>') : '<span class="sub" style="margin:0">перервано</span>';
        return '<button type="button" class="tr-leg" style="width:100%;background:none;border:0;border-top:1px solid var(--line);color:var(--cream);text-align:left;cursor:pointer;font:13px Inter,sans-serif" data-tr="mdetail" data-mid="' + esc(m.id) + '"><span>' + new Date(m.date).toLocaleDateString('uk-UA') + ' · ' + (m.duel ? '🤝 ' + esc(m.opp || 'Суперник') : '👻 тінь') + ' · BO' + m.bestOf + ' · <b>' + m.w + ':' + m.l + '</b></span><span>' + st + ' ›</span></button>';
      }).join('') + '</div>';
    }
    var ysel = periodSelect();
    if (!a.n) return h + '<div class="ms-card"><div class="ms-row" style="justify-content:space-between"><b>Статистика</b>' + ysel + '</div><p class="sub">Зіграйте перший лег, і тут з\'явиться статистика.</p></div>';
    h += '<div class="ms-card"><div class="ms-row" style="justify-content:space-between"><b>Статистика · ' + a.n + ' легів</b>' + ysel + '</div><div class="ms-stats" style="margin-top:10px">' +
      stt(f2(a.avg), 'середній за 3 дротики') + stt(f2(a.f9), 'середній за перші 9') + stt(Math.round(a.chk) + '%', 'закриття (' + a.att + ' підходів)') + stt((a.best != null ? a.best + ' дрот.' : '—'), 'найкращий лег') + '</div></div>';
    h += '<div class="ms-card"><b>Усі підходи за величиною</b><div style="margin-top:10px">' + donut(a.cat) + '</div></div>';
    h += '<div class="ms-card"><b>Закриття легів по дротиках</b>' + bars(a.buckets) + '</div>';
    h += '<div class="ms-card"><b>Середній по місяцях</b><div style="margin-top:6px">' + line(a.months) + '</div></div>';
    h += '<div class="ms-card"><b>Останні леги</b><p class="sub" style="margin:2px 0 4px">🗑 видаляє лише цей лег.</p>' + legs.slice(0, 10).map(function (l) {
      var s = legStats(l);
      return '<div class="tr-leg"><div>' + new Date(l.played_at).toLocaleDateString('uk-UA') + ' · ' + l.darts + ' дрот. · сер. ' + f2(s.avg) + (l.mode === 'ghost' ? ' · 👻 ' + (l.ghost_result === 'win' ? 'перемога' : 'поразка') : l.mode === 'duel' ? ' · 🤝 ' + esc(l.opp_name || 'суперник') + ' ' + (l.ghost_result === 'win' ? 'перемога' : 'поразка') : '') + '</div>' + (typeof l.id === 'number' && w ? '<button class="ms-x" type="button" data-tr="del" data-id="' + l.id + '" title="Видалити цей лег">🗑</button>' : '') + '</div>';
    }).join('') + '</div>';
    return h;
  }

  function viewTrain() {
    var saved = lget('ms_live'), pend = queue().length + dqueue().length, h = '';
    if (saved && saved.scores) h += '<div class="ms-warn">Є незавершена гра (' + saved.scores.length + ' візитів). <button type="button" class="ms-btn sm" data-tr="resume">Продовжити</button> <button type="button" class="ms-btn sec sm" data-tr="drop">Скасувати</button></div>';
    var sd = lget('ms_duel');
    if (sd && !dl) h += '<div class="ms-warn">Є незавершений матч із ' + esc(sd.name) + ' (' + sd.w[0] + ':' + sd.w[1] + '). <button type="button" class="ms-btn sm" data-tr="du-resume">Продовжити</button> <button type="button" class="ms-btn sec sm" data-tr="du-drop">Скасувати</button></div>';
    if (T.detail) return viewMatch(T.detail);
    var g = T.game, games = [['501', '501DO'], ['p171', '170+1'], ['m60', '60+10−1'], ['sector', 'Сектор']];
    h += '<div class="ms-tabs">' + games.map(function (x) { return '<button type="button" data-tr="game" data-g="' + x[0] + '" class="' + (g === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>';
    if (pend && g !== '501') h += '<div class="ms-warn">⏳ Чекають на синхронізацію: ' + pend + '. Відправиться, коли з\'явиться інтернет.</div>';
    return h + (g === 'p171' ? viewP171Home() : g === 'm60' ? viewM60Home() : g === 'sector' ? viewSectorHome() : view501());
  }
  function board(o) {
    var two = !!o.b, act = o.active, n = Math.max(o.a.length, two ? o.b.length : 0), rm = !!o.rm && o.pending == null, ent = o.entry === undefined || o.entry === null ? '' : String(o.entry);
    var cur = act === 0 ? o.a.length : act === 1 ? o.b.length : -1, rows = Math.max(n, cur + 1), ra = 501, rb = 501, cls = 'bd-r ' + (two ? 'two' : 'one');
    var ta = o.rmAct ? ' data-tr="' + o.rmAct + '"' : '';
    var h = '<div class="bd-h">' + (two ? '<span class="n' + (act === 0 ? ' on' : '') + '">' + (act === 0 ? '● ' : '') + esc(o.nameA) + (o.starter === 0 ? ' 🎯' : '') + '</span><b>' + (o.wA == null ? 'VS' : o.wA + ' – ' + o.wB) + '</b><span class="n' + (act === 1 ? ' on' : '') + '">' + (act === 1 ? '● ' : '') + esc(o.nameB) + (o.starter === 1 ? ' 🎯' : '') + '</span>' : '<span class="n on" style="grid-column:1/-1;text-align:center">' + esc(o.title || 'Соло · 501') + '</span>') + '</div>';
    h += '<div class="bd-big"><div class="bd-p' + (act === 0 || !two ? ' on tap' : '') + '"' + (act === 0 || !two ? ta : '') + '><div class="v">' + o.remA + '</div><div class="t">' + o.statA + '</div></div>' + (two ? '<div class="bd-p' + (act === 1 ? ' on tap' : '') + '"' + (act === 1 ? ta : '') + '><div class="v">' + o.remB + '</div><div class="t">' + o.statB + '</div></div>' : '') + '</div>';
    h += '<div class="bd-t" id="bd-t"><div class="' + cls + ' hd"><span>Набрано</span><span>Залишок</span><span>🎯</span>' + (two ? '<span>Набрано</span><span>Залишок</span>' : '') + '</div>';
    h += '<div class="' + cls + ' st"><span class="s"></span><span class="g">501</span><span class="m"></span>' + (two ? '<span class="s"></span><span class="g">501</span>' : '') + '</div>';
    function pair(i, sc, pre, post, isCur) {
      var sCls = 's', sTxt = '', gCls = 'g', gTxt = '', gAttr = '';
      if (sc != null) { sTxt = sc; gTxt = post; }
      else if (isCur) {
        gAttr = ta; gCls = 'g tap';
        if (rm) { gCls = 'g y tap'; gTxt = ent; var v = ent === '' ? null : pre - Number(ent); if (v != null && v >= 0 && v <= 180) { sCls = 's pv'; sTxt = v; } }
        else { sCls = 's y'; sTxt = ent; if (!ent) gTxt = ''; }
      }
      return '<span class="' + sCls + '">' + sTxt + '</span><span class="' + gCls + '"' + gAttr + '>' + gTxt + '</span>';
    }
    for (var i = 0; i < rows; i++) {
      var sa = o.a[i], sb = two ? o.b[i] : null, pa = ra, pb = rb;
      if (sa != null) ra -= sa; if (sb != null) rb -= sb;
      h += '<div class="' + cls + '">' + pair(i, sa, pa, ra, i === cur && act === 0) + '<span class="m">' + (3 * (i + 1)) + '</span>' + (two ? pair(i, sb, pb, rb, i === cur && act === 1) : '') + '</div>';
    }
    h += '</div>';
    setTimeout(function () { var t = document.getElementById('bd-t'); if (t) t.scrollTop = t.scrollHeight; }, 0);
    return h;
  }
  function modeBar(pre, rm, closable) {
    return '<div class="tr-mode" style="grid-template-columns:1fr 1.3fr 1fr"><button type="button" data-tr="' + pre + 'quit">✕ Вийти</button><button type="button" class="fin" data-tr="' + pre + 'fin"' + (closable ? '' : ' disabled') + '>🏁 Фініш</button><button type="button" data-tr="stats">📊 Статистика</button></div>';
  }
  function canFin(r) { return r <= 170 && SKIP.indexOf(r) < 0; }
  function entrySubmit() {
    if (!live || live.entry === '') return; var v = Number(live.entry);
    if (live.rm) { var r = rem(); live.rm = false; if (v > r) { live.entry = ''; MS().render(); return bad('Залишок не може бути більшим за ' + r); } v = r - v; }
    submit(v);
  }
  function duEntrySubmit() {
    var L = dl.leg; if (L.entry === '') return; var v = Number(L.entry);
    if (L.rm) { var r = duRem(L.turn); L.rm = false; if (v > r) { L.entry = ''; MS().render(); return bad('Залишок не може бути більшим за ' + r); } v = r - v; }
    duSubmit(v);
  }
  function viewLive() {
    if (!live) return null;
    if (live.kind === 'p171') return viewP171();
    if (live.done) {
      var s = { avg: 501 / darts() * 3, f9: sum(live.scores.slice(0, 3)) / Math.min(9, darts()) * 3 };
      var gs = ghostStatus();
      var mt = live.match, over = mt && (mt.w >= mt.need || mt.l >= mt.need), mwon = mt && mt.w >= mt.need;
      var btns = mt ? (over ? '<button type="button" class="ms-btn" data-tr="mdetail" data-mid="' + mt.id + '">Деталі матчу</button><button type="button" class="ms-btn sec" data-tr="again">Ще матч · best of ' + mt.bestOf + '</button><button type="button" class="ms-btn sec" data-tr="done">Готово</button>' : '<button type="button" class="ms-btn" data-tr="again">Наступний лег</button><button type="button" class="ms-btn sec" data-tr="done">Завершити матч</button>') : '<button type="button" class="ms-btn" data-tr="again">Ще лег</button><button type="button" class="ms-btn sec" data-tr="done">Готово</button>';
      var mhead = mt ? '<div class="tr-ghost ' + (over ? (mwon ? 'win' : 'lose') : '') + '"><span>' + (over ? (mwon ? '🏆 Матч виграно' : 'Матч програно') : 'Рахунок матчу') + ' · best of ' + mt.bestOf + '</span><b>' + mt.w + ':' + mt.l + '</b></div>' : '';
      return '<div class="tr-live"><h2>' + (over ? 'Матч завершено' : 'Лег закрито 🎯') + '</h2>' + mhead + (live.ghost ? '<div class="tr-ghost ' + (gs === 'win' ? 'win' : 'lose') + '"><span>' + (gs === 'win' ? '👻 Ви обіграли свою тінь!' : '👻 Тінь виявилась швидшою') + '</span></div>' : '') +
        '<div class="ms-stats" style="margin:10px 0">' + stt(darts(), 'дротиків') + stt(f2(s.avg), 'середній за лег') + stt(f2(s.f9), 'перші 9 дротиків') + stt(live.scores.length, 'візитів') + '</div>' +
        '<div class="tr-last">' + live.scores.map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div>' +
        '<div class="ms-row" style="margin-top:12px">' + btns + '</div>' + (back && back.cid === live.id ? '<p style="margin:12px 0 0"><button type="button" class="ms-btn sec sm" data-tr="lback">↩ Повернутись до цього лега (скасувати закриття)</button></p>' : '') + '</div>';
    }
    var r = rem(), gs2 = ghostStatus(), gh = '';
    if (live.ghost) {
      var gr = ghostRem();
      gh = '<div class="tr-ghost ' + (gs2 === 'loss' ? 'lose' : '') + '"><span>👻 Тінь</span><b>' + (gs2 === 'loss' ? 'закрила' : gr) + '</b><span>' + (gs2 === 'loss' ? 'за ' + live.ghost.darts + ' дрот.' : 'візит ' + Math.min(live.scores.length, live.ghost.scores.length) + '/' + live.ghost.scores.length) + '</span></div>';
    }
    var n = live.scores.length, sc = sum(live.scores), avg = n ? sc / (3 * n) * 3 : 0, M0 = live.match || null;
    var mAvg = (M0 || n) ? ((M0 ? (M0.sc || 0) : 0) + sc) / (((M0 ? (M0.dt || 0) : 0) + 3 * n) || 1) * 3 : 0, gAvg = null;
    if (live.ghost) { var nn0 = n + (live.gFirst ? 1 : 0), gv0 = live.ghost.scores.slice(0, nn0), gdt0 = nn0 >= live.ghost.scores.length ? live.ghost.darts : 3 * nn0; gAvg = ((M0 ? (M0.gsc || 0) : 0) + sum(gv0)) / (((M0 ? (M0.gdt || 0) : 0) + gdt0) || 1) * 3; }
    var body;
    if (live.pending != null) {
      body = '<p class="sub" style="text-align:center;margin:12px 0 0">Закриття ' + r + '. Яким дротиком закрили?</p>' + dartBtns(r) + '<p style="text-align:center"><button type="button" class="ms-btn sec sm" data-tr="undo">↶ Скасувати введення</button></p>';
    } else {
      body = modeBar('', live.rm, canFin(r)) + '<div class="tr-q" style="margin-top:10px">' + QUICK.map(function (q) { return '<button type="button" data-tr="q" data-n="' + q + '">' + q + '</button>'; }).join('') + '</div>' +
        '<div class="tr-kp">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (d) { return '<button type="button" data-tr="k" data-n="' + d + '">' + d + '</button>'; }).join('') +
        '<button type="button" data-tr="bs">⌫</button><button type="button" data-tr="k" data-n="0">0</button><button type="button" class="ok" data-tr="ok">OK</button></div>' +
        '<p style="text-align:center;margin:12px 0 0"><button type="button" class="ms-btn sec sm" data-tr="undo"' + (n ? '' : ' disabled') + '>↶ Скасувати візит</button></p><p class="sub kbhint" style="text-align:center;margin:8px 0 0">З клавіатури: цифри · Enter — ввести · Backspace — стерти · Delete — скасувати візит</p>';
    }
    var gClosed = live.ghost && gs2 === 'loss', gst = !live.ghost ? '' : gClosed ? 'закрила за ' + live.ghost.darts + ' дрот.' : 'сер. ' + (n || (M0 && M0.gdt) ? f2(gAvg) : '—') + (live.match ? ' (гра)' : '');
    var bd = board({ rm: live.rm, rmAct: 'rm', pending: live.pending, nameA: 'Ви', nameB: '👻 Тінь', title: 'Соло · 501', starter: live.ghost ? (live.gFirst ? 1 : 0) : undefined, a: live.scores, b: live.ghost ? live.ghost.scores.slice(0, n + (live.gFirst ? 1 : 0)) : null, active: 0, entry: live.pending != null ? live.pending : live.entry,
      wA: live.match ? live.match.w : null, wB: live.match ? live.match.l : null, remA: r, remB: gClosed ? '✓' : (live.ghost ? ghostRem() : ''),
      statA: 'сер. ' + (n || (M0 && M0.dt) ? f2(live.match ? mAvg : avg) : '—') + (live.match ? ' (гра)' : ''), statB: gst });
    return '<div class="tr-live tr-fs"><div class="tr-top"><span>' + (live.match ? 'Тінь · BO' + live.match.bestOf : live.ghost ? 'Гра з тінню' : 'Соло') + '</span><span style="display:flex;gap:6px;align-items:center">' + (live.ghost && !live.scores.length && live.pending == null ? '<button type="button" class="ms-btn sec sm" data-tr="gfirst">⇄ Хто починає</button>' : '') + (back && back.cid !== live.id ? '<button type="button" class="ms-btn sec sm" data-tr="lback">↩ Попередній лег</button>' : '') + '<span>візит ' + (n + 1) + '</span></span></div>' + bd + body + statsModalHtml() + '</div>';
  }

  // ---------- матч із людиною (офлайн, один пристрій) ----------
  var DU = { setup: null }, dl = null;
  function duSave() { lset('ms_duel', dl && !dl.over ? dl : null); }
  function duLeg(starter) { return { sc: [[], []], seq: [], turn: starter, starter: starter, entry: '', pending: null }; }
  function duRem(i) { return 501 - sum(dl.leg.sc[i]); }
  function duName(i) { return i === 0 ? 'Ви' : dl.name; }
  function duLive(on) { document.body.classList.toggle('ms-live', !!on); on ? wakeOn() : wakeOff(); }
  function duStart(name, bo, first) {
    dl = { id: uuid(), bestOf: bo, need: (bo + 1) / 2, name: name || 'Суперник', w: [0, 0], n: 1, tot: [{ sc: 0, dt: 0 }, { sc: 0, dt: 0 }], hist: [], leg: duLeg(first), over: false, started: new Date().toISOString() };
    DU.setup = null; duSave(); duLive(true); window.scrollTo(0, 0); MS().render();
  }
  function duSubmit(score) {
    var L = dl.leg; if (L.pending != null) return;
    if (!isFinite(score) || score < 0 || score > 180 || BADSCORE.indexOf(score) >= 0) { L.entry = ''; MS().render(); return bad('Такий рахунок за три дротики неможливий'); }
    var p = L.turn, r = duRem(p), nr = r - score; L.entry = '';
    if (nr === 0 && r <= 170 && SKIP.indexOf(r) < 0) { L.pending = score; if (minDarts(r) >= 3) return duFinish(3); duSave(); return MS().render(); }
    if (nr <= 1) { L.sc[p].push(0); MS().toast('Перебір: ' + duName(p) + ' 0'); } else L.sc[p].push(score);
    L.seq.push(p); L.turn = 1 - p; duSave(); MS().render();
  }
  function duFinish(last) {
    var L = dl.leg, p = L.turn; L.sc[p].push(L.pending); L.pending = null; L.seq.push(p);
    function dts(i) { var n = L.sc[i].length; return i === p ? 3 * (n - 1) + last : 3 * n; }
    statsOpen = false;
    var win = p === 0, d0 = dts(0), d1 = dts(1);
    var row = { client_id: uuid(), played_at: new Date().toISOString(), mode: 'duel', start_score: 501, scores: L.sc[0].slice(), darts: d0, last_darts: p === 0 ? last : 3, finished: true,
      ghost_result: win ? 'win' : 'loss', ghost_scores: L.sc[1].slice(), ghost_darts: d1, match_id: dl.id, best_of: dl.bestOf, opp_name: dl.name, owner_first: L.starter === 0 };
    if (!row.scores.length) { row.scores = [0]; row.darts = 3; }
    if (!row.ghost_scores.length) { row.ghost_scores = [0]; row.ghost_darts = 3; }
    saveLeg(row); dl.w[p]++;
    dl.tot = dl.tot || [{ sc: 0, dt: 0 }, { sc: 0, dt: 0 }]; dl.hist = dl.hist || [];
    dl.tot[0].sc += sum(L.sc[0]); dl.tot[0].dt += d0; dl.tot[1].sc += sum(L.sc[1]); dl.tot[1].dt += d1;
    dl.hist.push({ a: L.sc[0].slice(), b: L.sc[1].slice(), win: win, first: L.starter, cid: row.client_id, d0: d0, d1: d1 });
    if (dl.w[p] >= dl.need) { dl.over = true; dl.winner = p; lset('ms_duel', null); duLive(false); return MS().render(); }
    MS().toast('Лег: ' + duName(p) + '. Рахунок ' + dl.w[0] + ':' + dl.w[1]);
    dl.n++; dl.leg = duLeg(1 - L.starter); duSave(); MS().render();
  }
  function duUndo() {
    var L = dl.leg; if (L.pending != null) { L.pending = null; } else if (L.seq.length) { var p = L.seq.pop(); L.sc[p].pop(); L.turn = p; }
    L.entry = ''; duSave(); MS().render();
  }
  function duBack() {
    var h = dl && dl.hist && dl.hist[dl.hist.length - 1]; if (!h) return;
    if (!confirm('Повернутись до попереднього лега? Поточний лег буде скинуто, а збережений лег повернеться в гру.')) return;
    dl.hist.pop(); var p = h.win ? 0 : 1;
    dl.w[p]--; dl.n--; dl.over = false; delete dl.winner;
    dl.tot[0].sc -= sum(h.a); dl.tot[0].dt -= h.d0; dl.tot[1].sc -= sum(h.b); dl.tot[1].dt -= h.d1;
    var sc = [h.a.slice(), h.b.slice()]; sc[p].pop();
    var seq = [], i0 = 0, i1 = 0, t = h.first;
    for (var k = 0; k < 400; k++) { if (t === 0 && i0 < sc[0].length) { seq.push(0); i0++; } else if (t === 1 && i1 < sc[1].length) { seq.push(1); i1++; } else break; t = 1 - t; }
    dl.leg = { sc: sc, seq: seq, turn: p, starter: h.first, entry: '', pending: null };
    statsOpen = false;
    var cid = h.cid; lset('ms_q', queue().filter(function (x) { return x.client_id !== cid; })); T.legs = T.legs.filter(function (l) { return l.client_id !== cid; });
    try { MS().sb().from('legs').delete().eq('client_id', cid).then(function () {}, function () {}); } catch (e) {}
    duLive(true); duSave(); MS().render();
  }
  function duQuit() {
    if (dl && !dl.over && !confirm('Вийти з матчу? Завершені леги залишаться в статистиці, поточний лег буде втрачено.')) return;
    statsOpen = false; dl = null; lset('ms_duel', null); duLive(false); MS().render();
  }
  function duPad() {
    var L = dl.leg;
    return modeBar('du-', L.rm, canFin(duRem(L.turn))) + '<div class="tr-q" style="margin-top:10px">' + QUICK.map(function (q) { return '<button type="button" data-tr="du-q" data-n="' + q + '">' + q + '</button>'; }).join('') + '</div>' +
      '<div class="tr-kp">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (d) { return '<button type="button" data-tr="du-k" data-n="' + d + '">' + d + '</button>'; }).join('') +
      '<button type="button" data-tr="du-bs">⌫</button><button type="button" data-tr="du-k" data-n="0">0</button><button type="button" class="ok" data-tr="du-ok">OK</button></div>';
  }
  function duAvg(i) {
    var s = dl.leg.sc[i], t = (dl.tot && dl.tot[i]) || { sc: 0, dt: 0 }, dt = t.dt + 3 * s.length;
    return dt ? (t.sc + sum(s)) / dt * 3 : null;
  }
  function viewDuel() {
    if (!dl) return null;
    if (dl.over) {
      var mm = matches().filter(function (m) { return m.id === dl.id; })[0], won = dl.winner === 0;
      return '<div class="tr-live"><h2>' + (won ? '🏆 Матч виграно' : 'Матч програно') + '</h2><div class="tr-ghost ' + (won ? 'win' : 'lose') + '"><span>' + esc(dl.name) + ' · best of ' + dl.bestOf + '</span><b>' + dl.w[0] + ':' + dl.w[1] + '</b></div>' +
        (isMember(dl.name) && MS().canWrite() ? '<p class="sub" style="margin:12px 0 0">У ' + esc(dl.name) + ' є кабінет. Надішліть матч на підтвердження, і він потрапить у його статистику.</p><p style="margin:8px 0 0"><button type="button" class="ms-btn" data-tr="du-send" data-mid="' + dl.id + '">📨 Надіслати суперникові</button></p>' : '') + '<div class="ms-row" style="margin-top:14px"><button type="button" class="ms-btn" data-tr="du-detail">Деталі матчу</button><button type="button" class="ms-btn sec" data-tr="du-again">Реванш</button><button type="button" class="ms-btn sec" data-tr="du-back">↩ Назад до останнього лега</button><button type="button" class="ms-btn sec" data-tr="du-close">Готово</button></div></div>';
    }
    var L = dl.leg, t = L.turn;
    function st(i) { var a = duAvg(i); return 'сер. гри ' + (a ? f2(a) : '—'); }
    var body = L.pending != null ? '<p class="sub" style="text-align:center;margin:12px 0 0">' + esc(duName(t)) + ': закриття ' + duRem(t) + '. Яким дротиком закрили?</p><div class="tr-d">' + [1, 2, 3].map(function (d) { return '<button type="button" data-tr="du-d" data-d="' + d + '"' + (d < minDarts(duRem(t)) ? ' disabled style="opacity:.2"' : '') + '>' + d + '</button>'; }).join('') + '</div>' : duPad();
    return '<div class="tr-live tr-fs"><div class="tr-top"><span>🤝 BO' + dl.bestOf + ' · лег ' + dl.n + '</span>' +
      '<span style="display:flex;gap:6px">' + (dl.hist && dl.hist.length ? '<button type="button" class="ms-btn sec sm" data-tr="du-back">↩ Попередній лег</button>' : '') + (L.seq.length ? '' : '<button type="button" class="ms-btn sec sm" data-tr="du-first">⇄ Хто починає</button>') + '</span>' + '</div>' +
      board({ rm: L.rm, rmAct: 'du-rm', pending: L.pending, nameA: 'Ви', nameB: dl.name, a: L.sc[0], b: L.sc[1], active: t, starter: L.starter, wA: dl.w[0], wB: dl.w[1], entry: L.pending != null ? L.pending : L.entry, remA: duRem(0), remB: duRem(1), statA: st(0), statB: st(1) }) + body +
      '<p style="text-align:center;margin:12px 0 0"><button type="button" class="ms-btn sec sm" data-tr="du-undo"' + (L.seq.length || L.pending != null ? '' : ' disabled') + '>↶ Скасувати візит</button></p>' +
      statsModalHtml() + '</div>';
  }
  function duSetupView() {
    var S = DU.setup, names = {};
    try { (nakkaPlayerStats || []).forEach(function (r) { names[r.name] = 1; }); } catch (e) {}
    try { (curatedPlayerNames || []).forEach(function (n) { names[n] = 1; }); } catch (e) {}
    var me = MS().siteName(); delete names[me]; var mem = T.members.filter(function (n) { return n !== me; }); mem.forEach(function (n) { delete names[n]; });
    var nm = S.name || 'Суперник';
    DU.pool = mem.map(function (n) { return { n: n, c: 1 }; }).concat(Object.keys(names).sort().map(function (n) { return { n: n, c: 0 }; }));
    return '<div class="ms-card" id="tr-setup" data-flash="1"><b>🤝 Матч із людиною · налаштування</b><p class="sub" style="margin:4px 0 10px">Грайте з другом на одному пристрої: 501, закриття через дабл. Ваша статистика запишеться в тренування.</p>' +
      '<label class="sub" style="display:block;margin:6px 0 4px">Ім\'я суперника (можна вибрати гравця з сайту або ввести своє)</label><input class="ms-in" id="du-name" maxlength="60" autocomplete="off" value="' + esc(S.name || '') + '" placeholder="Почніть вводити прізвище"><div class="du-sg" id="du-sg"></div>' +
      '<p class="sub" id="du-hint" style="margin:6px 0 0">' + duHint(S.name) + '</p>' +
      '<label class="sub" style="display:block;margin:12px 0 4px">Формат: best of</label><div class="tr-sg" style="grid-template-columns:repeat(4,1fr)">' + [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21].map(function (n) { return '<button type="button" data-tr="du-bo" data-bo="' + n + '"' + (S.bo === n ? ' style="background:var(--royal);color:#fff;border-color:var(--royal-light)"' : '') + '>' + n + '</button>'; }).join('') + '</div>' +
      '<label class="sub" style="display:block;margin:12px 0 4px">Хто починає перший лег</label><div class="ms-row"><button type="button" class="ms-btn ' + (S.first === 0 ? '' : 'sec') + '" data-tr="du-fs" data-f="0">Ви</button><button type="button" class="ms-btn ' + (S.first === 1 ? '' : 'sec') + '" data-tr="du-fs" data-f="1" id="du-f1">' + esc(nm) + '</button></div>' +
      '<p class="sub" style="margin:8px 0 0">Далі право першого кидка чергується між легами. Перемкнути можна на початку кожного лега.</p>' +
      '<div class="ms-row" style="margin-top:14px"><button type="button" class="ms-btn" data-tr="du-go">▶ Почати матч</button><button type="button" class="ms-btn sec" data-tr="du-cancel">Скасувати</button></div></div>';
  }
  function duSuggest() {
    var el = document.getElementById('du-sg'), inp = document.getElementById('du-name'); if (!el || !inp || !DU.pool) return;
    var q = inp.value.trim().toLowerCase(), res;
    if (!q) res = DU.pool.filter(function (x) { return x.c; }).slice(0, 6);
    else {
      var st = [], inn = [];
      DU.pool.forEach(function (x) { var l = x.n.toLowerCase(); if (l === q) return; if (l.indexOf(q) === 0) st.push(x); else if (l.indexOf(q) > 0 || l.split(' ').some(function (w) { return w.indexOf(q) === 0; })) inn.push(x); });
      res = st.concat(inn).sort(function (a, b) { return b.c - a.c; }).slice(0, 7);
    }
    el.innerHTML = res.map(function (x) { return '<button type="button" data-tr="du-pick" data-n="' + esc(x.n) + '"><span>' + esc(x.n) + '</span>' + (x.c ? '<i>кабінет</i>' : '') + '</button>'; }).join('');
  }
  function duHint(n) { n = (n || '').trim(); if (!n) return 'Підказка: гравці з позначкою «кабінет» отримають матч на підтвердження.'; return isMember(n) ? '✓ У цього гравця є кабінет: після матчу його можна буде надіслати на підтвердження.' : 'Суперник без кабінету: матч збережеться лише у вас.'; }
  // коротка яскрава підсвітка натиснутої кнопки (для людей зі слабким зором); окремий шар, тож не зникає при перемальовуванні екрана
  document.addEventListener('pointerdown', function (e) {
    var b = e.target.closest && e.target.closest('.tr-live button, .tr-live [data-tr], .tr-live [data-dx]');
    if (!b || b.disabled) return;
    var r = b.getBoundingClientRect(); if (!r.width) return;
    var f = document.createElement('div'); f.className = 'tr-flash';
    f.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;border-radius:' + (getComputedStyle(b).borderRadius || '12px');
    document.body.appendChild(f); setTimeout(function () { f.remove(); }, 520);
  }, true);
  document.addEventListener('focusin', function (e) { if (e.target.id === 'du-name' && DU.setup) duSuggest(); });
  document.addEventListener('click', function (e) { if (!e.target.closest('#du-sg') && e.target.id !== 'du-name') { var sg = document.getElementById('du-sg'); if (sg) sg.innerHTML = ''; } });
  document.addEventListener('input', function (e) { if (e.target.id === 'du-name' && DU.setup) { duSuggest(); DU.setup.name = e.target.value; var b = document.getElementById('du-f1'); if (b) b.textContent = e.target.value.trim() || 'Суперник'; var hh = document.getElementById('du-hint'); if (hh) hh.textContent = duHint(e.target.value); } });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-tr]'); if (!b || !b.closest('#my-space')) return;
    var a = b.getAttribute('data-tr'); if (a.indexOf('du-') !== 0) return;
    if (a === 'du-open') { if (!MS().canWrite()) return; DU.setup = { name: '', bo: 3, first: 0 }; MS().render(); focusSetup(); }
    else if (a === 'du-cancel') { DU.setup = null; MS().render(); }
    else if (a === 'du-pick') { var pn = b.getAttribute('data-n'), ie = document.getElementById('du-name'); if (ie) ie.value = pn; DU.setup.name = pn; var f1 = document.getElementById('du-f1'); if (f1) f1.textContent = pn; var hh2 = document.getElementById('du-hint'); if (hh2) hh2.textContent = duHint(pn); var sg2 = document.getElementById('du-sg'); if (sg2) sg2.innerHTML = ''; }
    else if (a === 'du-bo') { DU.setup.bo = Number(b.getAttribute('data-bo')); MS().render(); }
    else if (a === 'du-fs') { DU.setup.first = Number(b.getAttribute('data-f')); MS().render(); }
    else if (a === 'du-go') { var nmE = document.getElementById('du-name'); duStart(((nmE && nmE.value) || DU.setup.name || '').trim(), DU.setup.bo, DU.setup.first); }
    else if (a === 'du-send') sendDuel(b.getAttribute('data-mid'));
    else if (a === 'du-acc') answerDuel(Number(b.getAttribute('data-id')), true);
    else if (a === 'du-dec') { if (confirm('Відхилити цей матч? Він не потрапить у вашу статистику.')) answerDuel(Number(b.getAttribute('data-id')), false); }
    else if (!dl && a === 'du-resume') { var sv = lget('ms_duel'); if (sv) { dl = sv; duLive(true); MS().render(); } }
    else if (a === 'du-drop') { if (confirm('Скасувати незавершений матч?')) { lset('ms_duel', null); MS().render(); } }
    else if (!dl) return;
    else if (a === 'du-k') { if (dl.leg.entry.length < 3) { dl.leg.entry += b.getAttribute('data-n'); if (dl.leg.entry === '00') dl.leg.entry = '0'; } MS().render(); }
    else if (a === 'du-bs') { dl.leg.entry = dl.leg.entry.slice(0, -1); MS().render(); }
    else if (a === 'du-ok') duEntrySubmit();
    else if (a === 'du-q') { dl.leg.rm = false; duSubmit(Number(b.getAttribute('data-n'))); }
    else if (a === 'du-mode') { dl.leg.rm = b.getAttribute('data-m') === 'r'; dl.leg.entry = ''; duSave(); MS().render(); }
    else if (a === 'du-rm') { dl.leg.rm = !dl.leg.rm; dl.leg.entry = ''; duSave(); MS().render(); }
    else if (a === 'du-fin') { dl.leg.rm = false; dl.leg.entry = ''; duSubmit(duRem(dl.leg.turn)); }
    else if (a === 'du-d') duFinish(Number(b.getAttribute('data-d')));
    else if (a === 'du-undo') duUndo();
    else if (a === 'du-back') duBack();
    else if (a === 'du-quit') duQuit();
    else if (a === 'du-first') { if (!dl.leg.seq.length) { dl.leg.starter = 1 - dl.leg.starter; dl.leg.turn = dl.leg.starter; duSave(); MS().render(); } }
    else if (a === 'du-again') { var nm = dl.name, f = dl.winner === 0 ? 1 : 0; duStart(nm, dl.bestOf, f); }
    else if (a === 'du-detail') { var id = dl.id; dl = null; duLive(false); T.game = '501'; T.detail = id; window.scrollTo(0, 0); MS().render(); }
    else if (a === 'du-close') { dl = null; duLive(false); MS().render(); }
  });
  document.addEventListener('keydown', function (e) {
    if (!dl || dl.over || e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target && e.target.tagName; if (t === 'INPUT' || t === 'SELECT' || t === 'TEXTAREA') return;
    var L = dl.leg;
    if (L.pending != null) { if (/^[123]$/.test(e.key)) { e.preventDefault(); if (Number(e.key) >= minDarts(duRem(L.turn))) duFinish(Number(e.key)); } else if (e.key === 'Backspace' || e.key === 'Escape') { e.preventDefault(); duUndo(); } return; }
    if (/^[0-9]$/.test(e.key)) { e.preventDefault(); if (L.entry.length < 3) { L.entry += e.key; if (L.entry === '00') L.entry = '0'; } MS().render(); }
    else if (e.key === 'Backspace') { e.preventDefault(); if (L.entry) { L.entry = L.entry.slice(0, -1); MS().render(); } else duUndo(); }
    else if (e.key === 'Enter') { e.preventDefault(); duEntrySubmit(); }
  });

  // ---------- події ----------
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-tr]'); if (!b || !b.closest('#my-space')) return;
    var a = b.getAttribute('data-tr');
    if (navigator.vibrate && (a === 'k' || a === 'q' || a === 'ok')) { try { navigator.vibrate(8); } catch (x) {} }
    if (a === 'game') { T.game = b.getAttribute('data-g'); MS().render(); }
    else if (a === 'ghost') { T.ghostPick = true; MS().render(); focusSetup(); }
    else if (a === 'gcancel') { T.ghostPick = false; MS().render(); }
    else if (a === 'gfirst') { if (live && live.ghost && !live.scores.length) { live.gFirst = !live.gFirst; persist(); MS().render(); } }
    else if (a === 'gfirst-set') { T.ghostFirst = b.getAttribute('data-f') === '1'; MS().render(); }
    else if (a === 'gbo') { T.ghostPick = false; startMatch(Number(b.getAttribute('data-bo'))); }
    else if (a === 'mdetail') { var mid = b.getAttribute('data-mid'); live = null; document.body.classList.remove('ms-live'); wakeOff(); lset('ms_live', null); T.game = '501'; T.detail = mid; window.scrollTo(0, 0); MS().render(); }
    else if (a === 'mback') { T.detail = null; MS().render(); }
    else if (a === 'mdel') { delMatch(b.getAttribute('data-mid')); }
    else if (a === 'p-start') startP171(Number(b.getAttribute("data-vv")));
    else if (a === 'm-start') mStart();
    else if (a === 'm-ok') mAnswer(true);
    else if (a === 'm-no') mAnswer(false);
    else if (a === 'm-undo') { if (ml && ml.att && ml.att.length) { var la = ml.att.pop(); ml.t = la.t; MS().render(); } }
    else if (a === 'm-end') mEnd(false);
    else if (a === 'm-quit') { if (!ml.att || !ml.att.length || confirm('Вийти без збереження?')) { ml = null; document.body.classList.remove('ms-live'); wakeOff(); MS().render(); } }
    else if (a === 'm-close') { ml = null; document.body.classList.remove('ms-live'); MS().render(); }
    else if (a === 's-start') { var sv2 = b.getAttribute('data-s'); sStart(sv2 === 'rnd' ? SECTORS[Math.floor(Math.random() * SECTORS.length)] : Number(sv2)); }
    else if (a === 's-d') sDart(Number(b.getAttribute('data-n')));
    else if (a === 's-undo') { if (sl && sl.darts && sl.darts.length) { sl.darts.pop(); MS().render(); } }
    else if (a === 's-quit') { if (!sl.darts || !sl.darts.length || confirm('Вийти без збереження?')) { sl = null; document.body.classList.remove('ms-live'); wakeOff(); MS().render(); } }
    else if (a === 's-close') { sl = null; document.body.classList.remove('ms-live'); MS().render(); }
    else if (a === 'dr-del') { var did = Number(b.getAttribute('data-id')); if (confirm('Видалити запис зі статистики?')) MS().sb().from('drills').delete().eq('id', did).then(function (r) { if (r.error) return MS().fail(r.error); T.drills = T.drills.filter(function (l) { return l.id !== did; }); MS().render(); }); }
    else if (a === 'start') start('solo');
    else if (a === 'resume') { var sv = lget('ms_live'); if (sv) { back = lget('ms_back') || null; setLive(sv); } }
    else if (a === 'drop') { if (confirm('Скасувати незавершений лег?')) { lset('ms_live', null); MS().render(); } }
    else if (a === 'k') { if (live.entry.length < 3) { live.entry += b.getAttribute('data-n'); if (live.entry === '00') live.entry = '0'; } MS().render(); }
    else if (a === 'bs') { live.entry = live.entry.slice(0, -1); MS().render(); }
    else if (a === 'ok') entrySubmit();
    else if (a === 'q') { live.rm = false; submit(Number(b.getAttribute('data-n'))); }
    else if (a === 'mode') { live.rm = b.getAttribute('data-m') === 'r'; live.entry = ''; persist(); MS().render(); }
    else if (a === 'rm') { live.rm = !live.rm; live.entry = ''; persist(); MS().render(); }
    else if (a === 'fin') { live.rm = false; live.entry = ''; submit(rem()); }
    else if (a === 'd') chooseDarts(Number(b.getAttribute('data-d')));
    else if (a === 'undo') undo();
    else if (a === 'quit') quit();
    else if (a === 'lback') liveBack();
    else if (a === 'stats') { statsOpen = true; MS().render(); }
    else if (a === 'stats-x') { statsOpen = false; MS().render(); }
    else if (a === 'done') quit(true);
    else if (a === 'p-end') endP171Session();
    else if (a === 'again') again();
    else if (a === 'del') { var id = Number(b.getAttribute('data-id')); if (confirm('Видалити лег зі статистики?')) MS().sb().from('legs').delete().eq('id', id).then(function (r) { if (r.error) return MS().fail(r.error); T.legs = T.legs.filter(function (l) { return l.id !== id; }); MS().render(); }); }
  });
  // клавіатура на комп'ютері: цифри, Backspace, Enter, Ctrl+Z / Delete — скасувати візит
  document.addEventListener('keydown', function (e) {
    if (!live || e.ctrlKey && e.key.toLowerCase() !== 'z' || e.metaKey || e.altKey) return;
    var t = e.target && e.target.tagName; if (t === 'INPUT' || t === 'SELECT' || t === 'TEXTAREA') return;
    if (live.done) { if (e.key === 'Enter') { e.preventDefault(); again(); } return; }
    if (live.pending != null) {
      if (e.key === '1' || e.key === '2' || e.key === '3') { e.preventDefault(); if (Number(e.key) >= minDarts(rem())) chooseDarts(Number(e.key)); }
      else if (e.key === 'Escape' || e.key === 'Backspace') { e.preventDefault(); undo(); }
      return;
    }
    if (/^[0-9]$/.test(e.key)) { e.preventDefault(); if (live.entry.length < 3) { live.entry += e.key; if (live.entry === '00') live.entry = '0'; } MS().render(); }
    else if (e.key === 'Backspace') { e.preventDefault(); if (live.entry) { live.entry = live.entry.slice(0, -1); MS().render(); } else undo(); }
    else if (e.key === 'Enter') { e.preventDefault(); entrySubmit(); }
    else if (e.key === 'Delete' || (e.ctrlKey && e.key.toLowerCase() === 'z')) { e.preventDefault(); undo(); }
  });
  document.addEventListener('keydown', function (e) {
    var t = e.target && e.target.tagName; if (t === 'INPUT' || t === 'SELECT' || t === 'TEXTAREA' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (sl && !sl.summary) { if (/^[0-3]$/.test(e.key)) { e.preventDefault(); sDart(Number(e.key)); } else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); if (sl.darts.length) { sl.darts.pop(); MS().render(); } } }
    else if (ml && !ml.summary) { if (e.key === '1' || e.key === 'Enter') { e.preventDefault(); mAnswer(true); } else if (e.key === '0') { e.preventDefault(); mAnswer(false); } else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); if (ml.att.length) { ml.t = ml.att.pop().t; MS().render(); } } }
  });
  document.addEventListener('change', function (e) { if (e.target.hasAttribute && e.target.hasAttribute('data-trp') && e.target.closest('#my-space')) { T.period = e.target.value; MS().render(); } });

  window.__trainData = function () { return { legs: T.legs, drills: T.drills }; };
  window.__msExt = window.__msExt || [];
  window.__msExt.push(trainExt = {
    id: 'train', label: '🎯 Тренування', view: viewTrain, load: load,
    overview: function (year) {
      function iy(x) { return year === 'all' || new Date(x).getFullYear() === year; }
      var legs = T.legs.filter(function (l) { return l.finished !== false && iy(l.played_at); }), dr = T.drills.filter(function (r) { return iy(r.played_at); });
      var h = '', c = [];
      if (legs.length) {
        var a = agg(legs), ms = matches().filter(function (m) { return m.over && iy(m.date); });
        c.push(stt(legs.length, 'легів 501DO'), stt(f2(a.avg), 'середній за 3 дротики'), stt(f2(a.f9), 'середній за перші 9'), stt(Math.round(a.chk) + '%', 'закриття'), stt((a.best != null ? a.best + ' дрот.' : '—'), 'найкращий лег'));
        if (ms.length) c.push(stt(ms.filter(function (m) { return m.won; }).length + ' / ' + ms.length, 'матчів з тінню виграно'));
      }
      var p = dr.filter(function (r) { return r.game === 'p171'; }), m = dr.filter(function (r) { return r.game === 'm60'; }), sc = dr.filter(function (r) { return r.game === 'sector'; });
      if (p.length) { var pq = p171Passes(p); c.push(pq.count ? stt(pq.bestAtt + ' спроб / ' + pq.bestDarts + ' дрот.', '170+1: найкращий прохід') : stt('ще немає', '170+1: повний прохід')); }
      if (m.length) c.push(stt(Math.max.apply(null, m.map(function (r) { return r.target || 0; })) || '—', '60+10−1: найвища ціль'));
      if (sc.length) c.push(stt(sc.length, 'тренувань «Сектор»'));
      if (!c.length) return '';
      return '<div class="ms-stats">' + c.join('') + '</div><p style="margin:12px 0 0"><button type="button" class="ms-btn sec sm" data-t="train">До тренувань ›</button></p>';
    },
    override: function () { return viewDuel() || viewLive() || viewM60() || viewSector(); },
    exportSheets: function () {
      function d(x) { var t = new Date(x); return ('0' + t.getDate()).slice(-2) + '.' + ('0' + (t.getMonth() + 1)).slice(-2) + '.' + t.getFullYear(); }
      var out = [], legs = T.legs.filter(function (l) { return l.finished !== false; });
      out.push({ name: '501DO леги', rows: [['Дата', 'Режим', 'Дротиків', 'Середній за лег', 'Перші 9', 'Підходи', 'Результат проти тіні', 'Матч (best of)']].concat(legs.map(function (l) { var s = legStats(l); return [d(l.played_at), l.mode === 'ghost' ? 'з тінню' : l.mode === 'duel' ? 'матч із людиною: ' + (l.opp_name || '') : 'соло', l.darts, Math.round(s.avg * 100) / 100, Math.round(s.f9 * 100) / 100, l.scores.join(' '), l.mode === 'ghost' ? (l.ghost_result === 'win' ? 'перемога' : 'поразка') : '', l.best_of || '']; })) });
      out.push({ name: 'Матчі', rows: [['Дата', 'Суперник', 'Best of', 'Виграно легів', 'Програно легів', 'Підсумок']].concat(matches().map(function (m) { return [d(m.date), m.duel ? (m.opp || 'Суперник') : 'Тінь', m.bestOf, m.w, m.l, m.over ? (m.won ? 'перемога' : 'поразка') : 'перервано']; })) });
      var dr = T.drills;
      out.push({ name: '170+1', rows: [['Дата', 'Підходів на ціль', 'Ціль', 'Закрито', 'Дротиків', 'Підходи']].concat(dr.filter(function (r) { return r.game === 'p171'; }).map(function (r) { return [d(r.played_at), r.param, r.target, r.success ? 'так' : 'ні', r.darts, r.scores.join(' ')]; })) });
      out.push({ name: '60+10-1', rows: [['Дата', 'Підходів', 'Закрито', 'Найвище закриття', 'Цілі по порядку']].concat(dr.filter(function (r) { return r.game === 'm60'; }).map(function (r) { var o = r.detail && r.detail.oks ? r.detail.oks : []; return [d(r.played_at), r.scores.length, o.reduce(function (a, b) { return a + b; }, 0), r.target, r.scores.map(function (t, i) { return t + (o[i] ? '✓' : '✗'); }).join(' ')]; })) });
      out.push({ name: 'Сектор', rows: [['Дата', 'Сектор', 'Очок', 'Дротики (0-3)']].concat(dr.filter(function (r) { return r.game === 'sector'; }).map(function (r) { return [d(r.played_at), r.target === 25 ? 'Bull' : r.target, r.detail && r.detail.points != null ? r.detail.points : r.scores.reduce(function (a, b) { return a + b; }, 0), r.scores.join(' ')]; })) });
      return out;
    },
    reset: function () { T.legs = []; T.drills = []; T.detail = null; T.ghostPick = false; ml = null; sl = null; live = null; document.body.classList.remove('ms-live'); wakeOff(); }
  });
})();
