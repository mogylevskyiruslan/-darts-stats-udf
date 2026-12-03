/* ВФД · Мій простір · Онлайн-гра з камерою (БЕТА)
 * 501DO між двома власниками кабінету: рахунок синхронізується через Supabase Realtime (broadcast),
 * відео дошки йде напряму між пристроями (WebRTC). Коли кидає суперник, його потік збільшується
 * і перекриває ваш. Вводити рахунок можна на будь-якому пристрої під вашим акаунтом.
 * Без нових таблиць: запрошення йдуть через наявну таблицю duels (payload.online). */
(function () {
  'use strict';
  function MS() { return window.__ms; }
  function esc(s) { return MS().esc(s); }
  var sum = function (a) { return a.reduce(function (x, y) { return x + y; }, 0); };
  function lget(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function lset(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function rnd(n) { var a = new Uint8Array(n), s = ''; (window.crypto || window.msCrypto).getRandomValues(a); for (var i = 0; i < n; i++) s += 'abcdefghjkmnpqrstuvwxyz23456789'[a[i] % 31]; return s; }
  function ICE() { return window.MS_ICE && window.MS_ICE.length ? window.MS_ICE : [{ urls: 'stun:stun.l.google.com:19302' }]; }

  var chSt = '—', helloT = null, lobbyBo = 3, ext = null, members = [], invites = [], pollT = null;
  var S = null;          // активна гра
  var ch = null, dev = rnd(6), peers = {}, local = null, facing = 'user', camErr = '', wake = null;
  var wrap = null, vMe = null, vOpp = null;   // постійні DOM-вузли (не пересоздаються при render)
  var editLi = null, statsOpen = false, ent = '', askDarts = false, flash = '', finishedSaved = {};

  // ---------- CSS ----------
  (function css() {
    var s = document.createElement('style');
    s.textContent =
      '#on-wrap{position:fixed;inset:0;z-index:300;background:var(--bg,#0a0e2a);display:flex;flex-direction:column;color:var(--cream,#f1f3ff);font-family:Inter,sans-serif}' +
      '#on-wrap .on-top{display:flex;align-items:center;gap:8px;padding:8px 12px;background:rgba(12,18,48,.96);border-bottom:1px solid var(--line,#2a3270);font-size:13px}' +
      '#on-wrap .on-top b{font:800 15px Montserrat,Inter,sans-serif;color:var(--gold,#ffc400)}#on-wrap .on-top .sp{flex:1}' +
      '#on-wrap .on-sc{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:8px 10px}' +
      '#on-wrap .on-p{background:var(--panel,#141a47);border:2px solid var(--line,#2a3270);border-radius:14px;padding:8px 10px;text-align:center;transition:border-color .2s,box-shadow .2s}' +
      '#on-wrap .on-p.act{border-color:var(--gold,#ffc400);box-shadow:0 0 0 2px rgba(255,196,0,.25)}' +
      '#on-wrap .on-p .nm{font-size:12px;color:var(--muted,#9aa3d6);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '#on-wrap .on-p .rm{font:800 44px/1.05 Montserrat,Inter,sans-serif;color:var(--gold,#ffc400)}' +
      '#on-wrap .on-p .lg{font-size:12px;color:var(--muted,#9aa3d6)}#on-wrap .on-p .lg b{color:var(--cream,#f1f3ff)}' +
      '#on-wrap .on-vid{position:relative;flex:1 1 34%;min-height:150px;margin:0 10px;border-radius:14px;overflow:hidden;background:#05071a;border:1px solid var(--line,#2a3270)}' +
      '#on-wrap .tile{position:absolute;overflow:hidden;background:#05071a;transition:left .35s ease,top .35s ease,width .35s ease,height .35s ease;border-radius:10px;left:0;top:0;width:100%;height:100%}' +
      '#on-wrap .tile video{width:100%;height:100%;object-fit:cover;background:#05071a}' +
      '#on-wrap .tile .lb{position:absolute;left:6px;top:6px;background:rgba(0,0,0,.6);color:#fff;font-size:11px;padding:2px 7px;border-radius:6px}' +
      '#on-wrap .tile .ph{position:absolute;inset:0;display:grid;place-items:center;text-align:center;color:var(--muted,#9aa3d6);font-size:12px;padding:8px}' +
      '#on-wrap .on-vid.bm .t-me,#on-wrap .on-vid.bo .t-opp{left:0;top:0;width:100%;height:100%;z-index:1;border-radius:0}' +
      '#on-wrap .on-vid.bm .t-opp,#on-wrap .on-vid.bo .t-me{left:calc(68% - 8px);top:calc(62% - 8px);width:32%;height:38%;z-index:3;border:2px solid var(--gold,#ffc400)}' +
      '#on-wrap .on-cam{position:absolute;left:8px;bottom:8px;z-index:5;display:flex;gap:6px}' +
      '#on-wrap .on-cam button{background:rgba(10,14,42,.85);color:#fff;border:1px solid var(--line,#2a3270);border-radius:10px;padding:7px 10px;font-size:13px;cursor:pointer}' +
      '#on-wrap .on-cam button.on{background:#1f8a4c;border-color:#1f8a4c}' +
      '#on-wrap .on-turn{padding:6px 12px;text-align:center;font-size:13px;color:var(--muted,#9aa3d6);min-height:30px}#on-wrap .on-turn b{color:var(--gold,#ffc400)}' +
      '#on-wrap .on-kp{padding:6px 10px calc(10px + env(safe-area-inset-bottom));background:rgba(12,18,48,.96);border-top:1px solid var(--line,#2a3270)}' +
      '#on-wrap .on-ent{display:flex;align-items:center;gap:8px;margin-bottom:6px}' +
      '#on-wrap .on-ent .v{flex:1;text-align:center;font:800 28px Montserrat,Inter,sans-serif;background:var(--panel,#141a47);border-radius:10px;padding:2px 0;min-height:40px}' +
      '#on-wrap .on-q{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:6px}' +
      '#on-wrap .on-g{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}' +
      '#on-wrap .on-kp button{background:var(--panel,#141a47);color:var(--cream,#f1f3ff);border:1px solid var(--line,#2a3270);border-radius:10px;padding:15px 0;font:700 21px Inter,sans-serif;cursor:pointer;touch-action:manipulation}' +
      '#on-wrap .on-kp .q{font-size:19px;padding:13px 0;color:var(--gold,#ffc400)}' +
      '#on-wrap .on-kp button:active{background:var(--gold,#ffc400);color:#101535}' +
      '#on-wrap .on-kp .ok{background:var(--gold,#ffc400);color:#101535;border-color:var(--gold,#ffc400)}' +
      '#on-wrap .on-kp .fin{grid-column:span 2;background:#1f8a4c;border-color:#1f8a4c;color:#fff}' +
      '#on-wrap .on-kp button:disabled{opacity:.35}' +
      '#on-wrap .on-sub{display:flex;gap:8px;margin-top:6px}#on-wrap .on-sub button{flex:1;font-size:13px;padding:11px 0;font-weight:600}' +
      '#on-wrap .on-center{flex:1;overflow:auto;padding:18px 16px}#on-wrap.over .on-vid{flex:0 0 26%}#on-wrap.over .on-center{padding:10px 12px}' +
      '#on-wrap .on-card{background:var(--panel,#141a47);border:1px solid var(--line,#2a3270);border-radius:14px;padding:14px;margin-bottom:12px}' +
      '#on-wrap .on-btn{background:var(--gold,#ffc400);color:#101535;border:0;border-radius:12px;padding:12px 16px;font:700 14px Inter,sans-serif;cursor:pointer}' +
      '#on-wrap .on-btn.sec{background:var(--panel,#141a47);color:var(--cream,#f1f3ff);border:1px solid var(--line,#2a3270)}' +
      '#on-wrap .on-flash{position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);background:rgba(0,0,0,.82);color:#fff;border-radius:14px;padding:12px 18px;font:700 20px Montserrat,Inter,sans-serif;z-index:20;pointer-events:none;text-align:center}' +
      '#on-wrap .on-st{position:absolute;inset:0;z-index:30;background:var(--bg,#0a0e2a);display:flex;flex-direction:column}#on-wrap .on-st .bd{flex:1;overflow:auto;padding:10px 12px}' +
      '#on-wrap .on-stg{display:grid;grid-template-columns:1fr auto 1fr;gap:4px 10px;font-size:14px;text-align:center}#on-wrap .on-stg .l{color:var(--muted,#9aa3d6);font-size:12px}#on-wrap .on-stg b{color:var(--gold,#ffc400)}' +
      '#on-wrap .on-lt{display:grid;grid-template-columns:28px 1fr 1fr;gap:3px 8px;font-size:13px;text-align:center;margin:6px 0 14px}#on-wrap .on-lt .h{color:var(--muted,#9aa3d6);font-size:11px}#on-wrap .on-lt button{background:var(--panel,#141a47);color:var(--cream,#f1f3ff);border:1px solid var(--gold,#ffc400);border-radius:8px;padding:5px 8px;font-size:13px}#on-wrap .on-lt .fx{color:#9fd8ff}' +
      '.on-lobby .ms-card input,.on-lobby .ms-card select{width:100%;margin:6px 0}';
    document.head.appendChild(s);
  })();

  // ---------- логіка матчу (чистий редьюсер з журналу візитів) ----------
  function toWin(cfg) { return Math.floor((cfg.bestOf || 3) / 2) + 1; }
  function derive(log, cfg) {
    var legs = [], wins = { A: 0, B: 0 }, cur = null, target = toWin(cfg), over = false, i = 0, forced = 0, edits = {};
    log.forEach(function (e, j) { if (e && e.k === 'e' && e.ti < j && log[e.ti] && log[e.ti].k === 'v' && log[e.ti].p === e.p) edits[e.ti] = e.s; });
    function newLeg() { var idx = legs.length; cur = { i: idx, starter: idx % 2 === 0 ? 'A' : 'B', A: [], B: [], win: null, t: 0 }; legs.push(cur); }
    function remOf(p) { return 501 - sum(cur[p].map(function (v) { return v.s; })); }
    newLeg();
    log.forEach(function (e, li) {
      if (over || e.k !== 'v') return;
      var n = cur.A.length + cur.B.length, turn = n % 2 === 0 ? cur.starter : (cur.starter === 'A' ? 'B' : 'A');
      if (e.p !== turn) return;
      var ed = edits[li] != null, rm = remOf(e.p), v = { s: ed ? edits[li] : e.s, d: e.d || 3, bust: ed ? false : !!e.bust, fin: !!e.fin, t: e.t, li: li, ed: ed };
      if (!v.bust && !v.fin && (v.s > rm || rm - v.s === 1 || rm - v.s === 0)) { v.s = 0; v.bust = true; forced++; }
      if (v.fin && v.s !== rm) { v.s = 0; v.fin = false; v.bust = true; forced++; }
      cur[e.p].push(v); cur.t = e.t || cur.t;
      if (v.fin) { cur.win = e.p; wins[e.p]++; if (wins[e.p] >= target) over = true; else newLeg(); }
    });
    var last = legs[legs.length - 1], n = last.A.length + last.B.length, turn = over ? null : (n % 2 === 0 ? last.starter : (last.starter === 'A' ? 'B' : 'A'));
    return { forced: forced, legs: legs, cur: last, wins: wins, over: over, winner: over ? (wins.A > wins.B ? 'A' : 'B') : null, turn: turn, target: target, rem: { A: 501 - sum(last.A.map(function (v) { return v.s; })), B: 501 - sum(last.B.map(function (v) { return v.s; })) } };
  }
  function legDarts(vs) { return vs.reduce(function (a, v) { return a + (v.d || 3); }, 0); }
  function avgOf(legs, p) { var sc = 0, dr = 0; legs.forEach(function (l) { l[p].forEach(function (v) { sc += v.s; dr += v.d || 3; }); }); return dr ? sc / dr * 3 : 0; }
  function myRole() { return S && S.cfg ? (S.cfg.A.uid === MS().uid() ? 'A' : S.cfg.B && S.cfg.B.uid === MS().uid() ? 'B' : null) : null; }
  function other(r) { return r === 'A' ? 'B' : 'A'; }

  // ---------- Realtime ----------
  function send(payload) { try { ch && ch.send({ type: 'broadcast', event: 'g', payload: Object.assign({ dev: dev }, payload) }); } catch (e) {} }
  function persist() { if (S) lset('ms_on', { room: S.room, host: S.host, cfg: S.cfg, log: S.log, saved: finishedSaved[S.room] || false }); }
  function myMeta() { var m = MS().member() || {}; return { dev: dev, uid: MS().uid(), name: MS().siteName ? (MS().siteName() || m.player_name) : m.player_name, cam: !!local, host: !!(S && S.host) }; }
  function track() { try { ch && ch.track(myMeta()); } catch (e) {} }
  function roster() {
    var out = [];
    try { var st = ch.presenceState(); Object.keys(st).forEach(function (k) { (st[k] || []).forEach(function (m) { if (m && m.dev) out.push(m); }); }); } catch (e) {}
    return out;
  }
  function joinRoom(room, host, cfgIn, logIn) {
    leaveRoom(true);
    S = { room: room, host: !!host, cfg: cfgIn || null, log: logIn || [], status: 'wait' };
    if (S.host && !S.cfg) { var me = myMeta(); S.cfg = { A: { uid: me.uid, name: me.name }, B: null, bestOf: S.bestOf || 3 }; }
    document.body.classList.add('ms-live'); try { wakeOn(); persist(); ensureWrap(); paint(); } catch (e0) { console.error(e0); }
    try {
      var sb = MS().sb();
      ch = sb.channel('ms-on-' + room, { config: { broadcast: { self: false, ack: false }, presence: { key: dev } } });
      ch.on('broadcast', { event: 'g' }, function (m) { try { onMsg(m.payload || m); } catch (e) { console.error(e); } });
      ch.on('presence', { event: 'sync' }, function () { reconcile(); });
      ch.on('presence', { event: 'leave' }, function () { reconcile(); });
      chSt = 'підключаємось'; ch.subscribe(function (st, err) {
        chSt = st === 'SUBSCRIBED' ? 'є' : String(st).toLowerCase(); if (S) try { paint(); } catch (e1) {}
        if (st === 'SUBSCRIBED') { track(); send({ t: 'hello', meta: myMeta() }); }
        else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') { console.error('realtime', st, err); netErr('Немає зв\'язку із сервером гри (' + st + '). Перевірте інтернет і спробуйте ще раз.'); }
      });
    } catch (e) { console.error(e); netErr('Не вдалося підключитись: ' + (e && e.message || e)); }
    clearInterval(helloT); helloT = setInterval(function () { if (!S) return clearInterval(helloT); if (S.cfg && S.cfg.B) return; track(); send({ t: 'hello', meta: myMeta() }); try { paint(); } catch (e2) {} }, 3000);
    MS().render();
  }
  function netErr(t) { camErr = t; try { paint(); } catch (e) {} var c = document.querySelector('#on-wrap .on-card p'); if (c) c.innerHTML = esc(t); }
  function leaveRoom(silent) {
    clearInterval(helloT);
    stopCam(); Object.keys(peers).forEach(closePeer);
    try { if (ch) { ch.unsubscribe(); var sb = MS().sb(); sb.removeChannel && sb.removeChannel(ch); } } catch (e) {}
    ch = null; S = null; ent = ''; askDarts = false; document.body.classList.remove('ms-live'); wakeOff();
    if (wrap && wrap.parentNode) wrap.parentNode.removeChild(wrap);
    if (!silent) { lset('ms_on', null); MS().render(); }
  }
  function onMsg(p) {
    if (!S || !p || p.dev === dev) return;
    if (p.t === 'hello') {
      if (S.host && p.meta && p.meta.uid !== S.cfg.A.uid) {
        if (!S.cfg.B) { S.cfg.B = { uid: p.meta.uid, name: p.meta.name }; persist(); }
        if (S.cfg.B.uid !== p.meta.uid) { send({ t: 'full', to: p.dev }); return; }
      }
      if (S.cfg) send({ t: 'sync', to: p.dev, cfg: S.cfg, log: S.log });
      paint();
    } else if (p.t === 'sync') {
      if (p.to && p.to !== dev) return;
      if (!S.cfg || (p.cfg && p.cfg.B && !S.cfg.B)) S.cfg = p.cfg;
      if (p.log && p.log.length > S.log.length) S.log = p.log;
      persist(); paint();
    } else if (p.t === 'full') {
      if (p.to === dev) { flashMsg('Кімната вже зайнята'); setTimeout(function () { leaveRoom(); }, 1400); }
    } else if (p.t === 'v') {
      if (p.idx === S.log.length) { S.log.push(p.e); afterLog(); }
      else if (p.idx > S.log.length) send({ t: 'need', to: p.dev });
    } else if (p.t === 'trunc') {
      if (p.len < S.log.length) { S.log.length = p.len; editLi = null; afterLog(); }
    } else if (p.t === 'undo') {
      if (p.idx === S.log.length - 1) { S.log.pop(); afterLog(); }
    } else if (p.t === 'need') {
      if (p.to === dev) send({ t: 'sync', to: p.dev, cfg: S.cfg, log: S.log });
    } else if (p.t === 'reneg') { closePeer('view:' + p.dev); setTimeout(reconcile, 200); }
    else if (p.t === 'rtc') { if (p.to === dev) onRtc(p); }
  }
  function flashMsg(t) { flash = t; paint(); setTimeout(function () { if (flash === t) { flash = ''; paint(); } }, 1600); }
  function afterLog() { var d = derive(S.log, S.cfg); persist(); ent = ''; askDarts = false; paint(); if (d.over) saveResults(d); }

  // ---------- Камера і WebRTC ----------
  function wakeOn() { try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (w) { wake = w; }, function () {}); } catch (e) {} }
  function wakeOff() { try { wake && wake.release(); } catch (e) {} wake = null; }
  var AUDIO = { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, spk = true;
  function startCam(flip) {
    camErr = '';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { camErr = 'Браузер не підтримує камеру'; paint(); return; }
    var oldA = flip && local ? local.getAudioTracks()[0] : null, vc = { facingMode: facing, width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 24, max: 30 } };
    navigator.mediaDevices.getUserMedia({ video: vc, audio: oldA ? false : AUDIO }).catch(function (e) {
      if (e && e.name === 'NotAllowedError') throw e;
      return navigator.mediaDevices.getUserMedia({ video: vc, audio: false });      // немає мікрофона: лише відео
    }).then(function (st) {
      var had = !!local;
      if (local) local.getTracks().forEach(function (t) { if (t !== oldA) t.stop(); });
      local = st; if (oldA) st.addTrack(oldA);
      track(); applyLocal();
      if (had && flip) {
        Object.keys(peers).forEach(function (k) {
          if (peers[k].role !== 'pub') return;
          var snd = peers[k].pc.getSenders().filter(function (x) { return x.track && x.track.kind === 'video'; })[0];
          if (snd) snd.replaceTrack(st.getVideoTracks()[0]).catch(function () { closePeer(k); });
        });
      } else if (had) { Object.keys(peers).forEach(function (k) { if (peers[k].role === 'pub') closePeer(k); }); send({ t: 'reneg' }); }
      paint();
    }, function (e) { camErr = e && e.name === 'NotAllowedError' ? 'Немає дозволу на камеру. Дозвольте доступ у налаштуваннях браузера.' : 'Не вдалося увімкнути камеру'; paint(); });
  }
  function micTrack() { return local && local.getAudioTracks()[0]; }
  function stopCam(keep) { if (local) { local.getTracks().forEach(function (t) { t.stop(); }); local = null; } if (!keep) { Object.keys(peers).forEach(function (k) { if (peers[k].role === 'pub') closePeer(k); }); track(); applyLocal(); paint(); } }
  function applyLocal() { if (vMe && S) paintVideos(); }
  function ensurePeer(d, role) {
    var key = role + ':' + d;
    if (peers[key]) return peers[key];
    var pc = new RTCPeerConnection({ iceServers: ICE() }), o = { pc: pc, pend: [], stream: null, role: role, d: d, key: key };
    peers[key] = o;
    pc.onicecandidate = function (e) { if (e.candidate) send({ t: 'rtc', to: d, k: 'ice', r: role, d: e.candidate }); };
    pc.ontrack = function (e) { o.stream = e.streams && e.streams[0] ? e.streams[0] : new MediaStream([e.track]); paintVideos(); };
    pc.onconnectionstatechange = function () {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') { if (peers[key] === o) { closePeer(key); setTimeout(reconcile, 1500); } }
      paintVideos();
    };
    return o;
  }
  function closePeer(key) { var o = peers[key]; if (!o) return; try { o.pc.close(); } catch (e) {} delete peers[key]; paintVideos(); }
  function reconcile() {
    if (!S) return;
    var r = roster(), alive = {};
    r.forEach(function (m) { alive[m.dev] = m; });
    Object.keys(peers).forEach(function (k) { var o = peers[k]; if (!alive[o.d] || (o.role === 'view' && !alive[o.d].cam)) closePeer(k); });
    r.forEach(function (m) {
      if (m.dev === dev || !m.cam || peers['view:' + m.dev]) return;
      viewerConnect(m.dev);
    });
    paint();
  }
  function viewerConnect(d) {
    var o = ensurePeer(d, 'view');
    try { o.pc.addTransceiver('video', { direction: 'recvonly' }); o.pc.addTransceiver('audio', { direction: 'recvonly' }); } catch (e) {}
    o.pc.createOffer().then(function (of) { return o.pc.setLocalDescription(of).then(function () { send({ t: 'rtc', to: d, k: 'offer', d: of }); }); }, function () { closePeer(o.key); });
  }
  function onRtc(p) {
    var d = p.dev, o;
    if (p.k === 'offer') {
      if (!local) return;                       // публікувати нічого
      if (peers['pub:' + d]) closePeer('pub:' + d);
      o = ensurePeer(d, 'pub');
      local.getTracks().forEach(function (t) { o.pc.addTrack(t, local); });
      o.pc.setRemoteDescription(p.d).then(function () { return o.pc.createAnswer(); }).then(function (an) { return o.pc.setLocalDescription(an).then(function () { send({ t: 'rtc', to: d, k: 'answer', d: an }); capBitrate(o.pc); flushIce(o); }); }, function () { closePeer(o.key); });
    } else if (p.k === 'answer') {
      o = peers['view:' + d]; if (!o) return;
      o.pc.setRemoteDescription(p.d).then(function () { flushIce(o); }, function () { closePeer(o.key); });
    } else if (p.k === 'ice') {
      o = peers[(p.r === 'view' ? 'pub:' : 'view:') + d]; if (!o) return;
      if (o.pc.remoteDescription) o.pc.addIceCandidate(p.d).catch(function () {}); else o.pend.push(p.d);
    }
  }
  function flushIce(o) { while (o.pend.length) o.pc.addIceCandidate(o.pend.shift()).catch(function () {}); }
  function capBitrate(pc) { try { pc.getSenders().forEach(function (s) { if (!s.track || s.track.kind !== 'video') return; var pr = s.getParameters(); if (!pr.encodings || !pr.encodings.length) pr.encodings = [{}]; pr.encodings[0].maxBitrate = 700000; s.setParameters(pr); }); } catch (e) {} }
  function streamFor(role) {
    if (!S || !S.cfg) return null;
    var me = myRole(), m = roster(), uid = S.cfg[role] && S.cfg[role].uid, found = null;
    if (role === me && local) return local;
    Object.keys(peers).forEach(function (k) { var o = peers[k]; if (o.role !== 'view' || !o.stream) return; var mm = m.filter(function (x) { return x.dev === o.d; })[0]; if (mm && mm.uid === uid) found = o.stream; });
    return found;
  }

  // ---------- Відображення ----------
  function ensureWrap() {
    if (wrap && wrap.parentNode) return;
    if (!wrap) {
      wrap = document.createElement('div'); wrap.id = 'on-wrap'; wrap.setAttribute('data-i18n-skip', '');
      wrap.innerHTML = '<div id="on-ui" style="display:flex;flex-direction:column;flex:1;min-height:0"></div>';
    }
    document.body.appendChild(wrap);
    if (!vMe) buildVideo();
    var u = document.getElementById('on-ui'); if (u) u.removeAttribute('data-mode');
  }
  function buildVideo() {
    vMe = document.createElement('video'); vOpp = document.createElement('video');
    [vMe, vOpp].forEach(function (v) { v.setAttribute('playsinline', ''); v.muted = true; v.autoplay = true; });
  }
  function paintVideos() {
    if (!S || !vMe) return;
    var me = myRole(), op = me ? other(me) : 'B', sm = streamFor(me || 'A'), so = streamFor(op);
    if (vMe.srcObject !== sm) vMe.srcObject = sm;
    if (vOpp.srcObject !== so) vOpp.srcObject = so;
    vMe.muted = true; vOpp.muted = !spk;
    if (sm && vMe.paused) vMe.play().catch(function () {});
    if (so && vOpp.paused) vOpp.play().catch(function () {});
    var pm = document.getElementById('on-ph-me'), po = document.getElementById('on-ph-opp');
    if (pm) pm.style.display = sm ? 'none' : 'grid';
    if (po) po.style.display = so ? 'none' : 'grid';
  }
  function zone(id) { return document.getElementById(id); }
  function setMode(ui, mode) {
    if (ui.getAttribute('data-mode') === mode) return;
    ui.setAttribute('data-mode', mode);
    if (mode === 'game') {
      ui.innerHTML = '<div id="z-top"></div><div id="z-sc"></div><div class="on-vid bm" id="on-vid"><div class="tile t-me" id="on-tm"><span class="lb" id="lb-me"></span><div class="ph" id="on-ph-me"></div></div>' +
        '<div class="tile t-opp" id="on-to"><span class="lb" id="lb-opp"></span><div class="ph" id="on-ph-opp">Немає відео від суперника</div></div><div class="on-cam" id="z-cam"></div></div><div id="z-info"></div><div id="z-kp" style="display:flex;flex-direction:column;flex:0 1 auto;min-height:0"></div>';
      zone('on-tm').insertBefore(vMe, zone('on-tm').firstChild); zone('on-to').insertBefore(vOpp, zone('on-to').firstChild);
    } else ui.innerHTML = '<div id="z-all" style="display:flex;flex-direction:column;flex:1;min-height:0"></div>';
  }
  function paint() {
    if (!S) return;
    ensureWrap();
    var ui = document.getElementById('on-ui'); if (!ui) return;
    var me = myRole(), cfg = S.cfg;
    if (!cfg || !cfg.B) { setMode(ui, 'wait'); zone('z-all').innerHTML = waitHtml(); return; }
    if (!me) { setMode(ui, 'busy'); zone('z-all').innerHTML = '<div class="on-center"><div class="on-card"><b>Кімната вже зайнята</b></div><button class="on-btn" data-on="leave">Закрити</button></div>'; return; }
    setMode(ui, 'game');
    var d = derive(S.log, cfg), d0 = d, op = other(me), turn = d.turn, mine = turn === me;
    var nm = function (r) { return esc(cfg[r].name || (r === 'A' ? 'Гравець A' : 'Гравець B')); };
    var avg = function (r) { var a = avgOf(d.legs, r); return a ? a.toFixed(1) : '—'; };
    var lastV = function (r) { var v = d.cur[r]; return v.length ? (v[v.length - 1].bust ? 'перебір' : v[v.length - 1].s) : '—'; };
    var pcard = function (r) {
      return '<div class="on-p' + (turn === r ? ' act' : '') + '"><div class="nm">' + nm(r) + (r === me ? ' (ви)' : '') + '</div><div class="rm">' + d.rem[r] + '</div>' +
        '<div class="lg">леги <b>' + d.wins[r] + '</b> · сер. <b>' + avg(r) + '</b> · ост. <b>' + lastV(r) + '</b></div></div>';
    };
    zone('z-top').innerHTML = '<div class="on-top"><b>🎥 Онлайн</b><span>BO' + cfg.bestOf + '</span><span class="sp"></span>' + (d0.over ? '' : (d0.legs.length > 1 ? '<button class="on-btn sec" style="padding:6px 9px;font-size:12px" data-on="lback">↩ Лег</button>' : '')) + '<button class="on-btn sec" style="padding:6px 9px;font-size:12px" data-on="stats">📊</button><button class="on-btn sec" style="padding:6px 9px;font-size:12px" data-on="copy" title="Посилання, щоб вводити очки з іншого пристрою">🔗 2-й пристрій</button><button class="on-btn sec" style="padding:6px 9px;font-size:12px" data-on="leave">Вийти</button></div>';
    zone('z-sc').innerHTML = '<div class="on-sc">' + pcard(me) + pcard(op) + '</div>';
    zone('on-vid').className = 'on-vid ' + (turn === op ? 'bo' : 'bm');
    zone('lb-me').textContent = cfg[me].name || 'Ви'; zone('lb-opp').textContent = cfg[op].name || 'Суперник';
    zone('on-ph-me').textContent = local ? 'Вмикаємо…' : 'Ваша камера вимкнена';
    zone('z-cam').innerHTML = '<button type="button" data-on="cam" class="' + (local ? 'on' : '') + '">📷 ' + (local ? 'Камера ввімкнена' : 'Увімкнути камеру') + '</button>' + (local ? '<button type="button" data-on="flip">🔄</button>' + (micTrack() ? '<button type="button" data-on="mic" class="' + (micTrack().enabled ? 'on' : '') + '">' + (micTrack().enabled ? '🎤' : '🎤✕') + '</button>' : '') : '') + '<button type="button" data-on="spk">' + (spk ? '🔊' : '🔇') + '</button>';
    zone('z-info').innerHTML = d.over ? '<div class="on-turn"><b>Матч завершено</b></div>' : '<div class="on-turn">' + (camErr ? '<span style="color:#ff8a8a">' + esc(camErr) + '</span><br>' : '') + (editLi != null ? '<b>✎ Виправлення підходу</b> · введіть новий рахунок' : mine ? '<b>Ваш візит</b> · введіть набрані очки' : 'Кидає <b>' + nm(turn) + '</b>…') + '</div>';
    zone('z-kp').innerHTML = d.over ? overHtml(d, me) : keypad(d, me, mine);
    wrap.classList.toggle('over', !!d.over); zone('z-kp').style.flex = d.over ? '1 1 auto' : '0 1 auto';
    var fl = ui.querySelector('.on-flash'); if (fl) fl.remove();
    var so = ui.querySelector('.on-st'); if (so) so.remove();
    if (statsOpen) { var sd = document.createElement('div'); sd.className = 'on-st'; sd.innerHTML = statsHtml(d, me); ui.appendChild(sd); }
    if (flash) { var f = document.createElement('div'); f.className = 'on-flash'; f.textContent = flash; ui.appendChild(f); }
    paintVideos();
  }
  function waitHtml() {
    var rs = roster(), others = rs.filter(function (m) { return m.dev !== dev; }), same = others.filter(function (m) { return m.uid === MS().uid(); }).length;
    var diag = '<p style="color:var(--muted);font-size:12px;margin:10px 0 0">Зв\'язок із сервером: ' + esc(chSt) + ' · інших пристроїв у кімнаті: ' + others.length + (same ? ' (з вашого ж акаунта: ' + same + ' — суперник має зайти зі свого акаунта)' : '') + '</p>';
    var link = location.origin + location.pathname + '?online=' + S.room + '#my-space';
    return '<div class="on-top"><b>🎥 Онлайн 501DO</b><span class="sp"></span><button class="on-btn sec" style="padding:6px 10px;font-size:12px" data-on="leave">Вийти</button></div>' +
      '<div class="on-center"><div class="on-card"><b>' + (S.host ? 'Очікуємо суперника…' : 'Підключаємось до гри…') + '</b><p style="color:var(--muted);font-size:13px;margin:8px 0">' + (S.host ? 'Суперник побачить запрошення в «🎥 Онлайн» у своєму кабінеті. Або надішліть посилання в месенджері:' : 'Якщо нічого не відбувається, переконайтесь, що автор гри ще в кімнаті.') + '</p>' +
      (S.host ? '<input readonly value="' + esc(link) + '" style="width:100%;padding:10px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--cream)" onclick="this.select()"><p style="margin:10px 0 0;display:flex;gap:8px"><button class="on-btn" data-on="copy">📋 Скопіювати посилання</button>' + (navigator.share ? '<button class="on-btn sec" data-on="share">Поділитись</button>' : '') + '</p>' : '') + diag + '</div></div>';
  }
  function keypad(d, me, mine) {
    var ed = editLi != null, rm = d.rem[me], dis = (mine || ed) ? '' : ' disabled';
    var q = [60, 100, 140].map(function (n) { return '<button type="button" class="q" data-on="q" data-v="' + n + '"' + dis + '>' + n + '</button>'; }).join('');
    var nums = '123456789'.split('').map(function (n) { return '<button type="button" data-on="d" data-v="' + n + '"' + dis + '>' + n + '</button>'; }).join('');
    if (askDarts && !ed) {
      return '<div class="on-kp"><div class="on-turn" style="min-height:0"><b>Закриття ' + rm + '!</b> Скількома дротиками?</div><div class="on-g" style="grid-template-columns:repeat(3,1fr)">' +
        [1, 2, 3].map(function (n) { return '<button type="button" class="ok" data-on="fin" data-v="' + n + '">' + n + '</button>'; }).join('') + '</div><div class="on-sub"><button type="button" data-on="back">Назад</button></div></div>';
    }
    var canClose = mine && !ed && rm <= 170 && [169, 168, 166, 165, 163, 162, 159].indexOf(rm) < 0;
    var last = S.log.length && S.log[S.log.length - 1].p === me;
    return '<div class="on-kp"><div class="on-ent"><div class="v">' + (ent || (mine || ed ? '' : '·')) + '</div></div><div class="on-q">' + q + '</div><div class="on-g">' + nums +
      '<button type="button" data-on="del"' + dis + '>⌫</button><button type="button" data-on="d" data-v="0"' + dis + '>0</button><button type="button" class="ok" data-on="' + (ed ? 'eok' : 'ok') + '"' + dis + '>' + (ed ? 'Виправити' : 'OK') + '</button>' +
      (ed ? '' : '<button type="button" class="fin" data-on="close"' + (canClose ? '' : ' disabled') + '>🎯 Закрив(ла)</button>') + '</div>' +
      '<div class="on-sub">' + (ed ? '<button type="button" data-on="ecancel">Скасувати виправлення</button>' : '<button type="button" data-on="undo"' + (last ? '' : ' disabled') + '>↶ Скасувати візит</button><button type="button" data-on="stats">📊 Статистика</button>') + '</div></div>';
  }
  function statsHtml(d, me) {
    var op = other(me), cfg = S.cfg;
    function pst(p) {
      var sc = 0, dr = 0, f9s = 0, f9d = 0, t1 = 0, t4 = 0, t8 = 0, best = 0, co = 0;
      d.legs.forEach(function (l) { l[p].forEach(function (v, i) { sc += v.s; dr += v.d || 3; if (i < 3) { f9s += v.s; f9d += 3; } if (v.s >= 180) t8++; else if (v.s >= 140) t4++; else if (v.s >= 100) t1++; if (v.s > best) best = v.s; if (v.fin && v.s > co) co = v.s; }); });
      return { avg: dr ? (sc / dr * 3).toFixed(1) : '—', f9: f9d ? (f9s / f9d * 3).toFixed(1) : '—', t1: t1, t4: t4, t8: t8, best: best || '—', co: co || '—', legs: d.wins[p] };
    }
    var a = pst(me), b = pst(op), nmv = function (r) { return esc((cfg[r] && cfg[r].name) || (r === me ? 'Ви' : 'Суперник')); };
    var rows = [['Леги', 'legs'], ['Середній', 'avg'], ['Перші 9', 'f9'], ['100+', 't1'], ['140+', 't4'], ['180', 't8'], ['Кращий візит', 'best'], ['Закриття', 'co']].map(function (r) { return '<b>' + a[r[1]] + '</b><span class="l">' + r[0] + '</span><b>' + b[r[1]] + '</b>'; }).join('');
    var h = '<div class="on-top"><b>📊 Статистика</b><span class="sp"></span><button class="on-btn" style="padding:6px 12px;font-size:12px" data-on="stats-x">Закрити</button></div><div class="bd">' +
      '<div class="on-stg"><b>' + nmv(me) + '</b><span></span><b>' + nmv(op) + '</b>' + rows + '</div>';
    d.legs.slice().reverse().forEach(function (l) {
      var isCur = l === d.cur && !d.over, n = Math.max(l[me].length, l[op].length), ra = { v: 501 }, rb = { v: 501 }, t = '';
      function cell(p, rem, i) {
        var v = l[p][i]; if (!v) return '<span></span>';
        rem.v -= v.s;
        var canEd = p === me && isCur && !v.fin, txt = (v.bust ? 'перебір' : v.s) + ' · ' + rem.v;
        return canEd ? '<button type="button" data-on="edit" data-li="' + v.li + '">' + txt + ' ✎</button>' : '<span' + (v.ed ? ' class="fx"' : '') + '>' + txt + (v.ed ? ' ✎' : '') + '</span>';
      }
      for (var i = 0; i < n; i++) t += '<span class="h">' + (i + 1) + '</span>' + cell(me, ra, i) + cell(op, rb, i);
      h += '<div style="margin-top:14px"><b>Лег ' + (l.i + 1) + (l.win ? ' · ' + (l.win === me ? 'ваш' : 'суперника') : ' · триває') + '</b> <span style="color:var(--muted);font-size:12px">(' + (l.starter === me ? 'ви починали' : 'починав суперник') + ')</span></div>' +
        '<div class="on-lt"><span class="h">№</span><span class="h">' + nmv(me) + '</span><span class="h">' + nmv(op) + '</span>' + t + '</div>';
    });
    return h + '<p style="color:var(--muted);font-size:12px">✎ Свої підходи поточного лега можна виправити: натисніть на підхід. Повернутись до попереднього лега можна кнопкою «↩ Лег» нагорі.</p></div>';
  }
  function overHtml(d, me) {
    var win = d.winner === me;
    var rows = d.legs.filter(function (l) { return l.win; }).map(function (l, i) {
      return '<div style="display:flex;justify-content:space-between;font-size:13px;padding:4px 0;border-top:1px solid var(--line)"><span>Лег ' + (i + 1) + ' · ' + (l.win === me ? 'ви' : 'суперник') + '</span><span>' + legDarts(l.A) + ' / ' + legDarts(l.B) + ' дрот.</span></div>';
    }).join('');
    return '<div class="on-center" style="flex:1"><div class="on-card"><b style="font-size:18px">' + (win ? '🏆 Перемога!' : 'Матч програно') + ' · ' + d.wins[me] + ':' + d.wins[other(me)] + '</b>' + rows +
      '<p style="color:var(--muted);font-size:12px;margin:8px 0 0">Леги збережено у вашу статистику (режим «Матч з суперником»).</p></div><p style="display:flex;gap:8px"><button class="on-btn sec" data-on="stats">📊 Статистика</button><button class="on-btn" data-on="leave">Завершити</button></p></div>';
  }

  // ---------- Введення ----------
  function submit(v, darts, fin) {
    var d = derive(S.log, S.cfg), me = myRole();
    if (d.turn !== me) return;
    var e = { k: 'v', p: me, s: v, d: darts || 3, t: Date.now() };
    if (fin) e.fin = true;
    var rm = d.rem[me];
    if (!fin && (v > rm || rm - v === 1 || rm - v === 0)) { if (v === rm) { askDarts = true; ent = String(v); paint(); return; } e.s = 0; e.bust = true; flashMsg('Перебір'); }
    var idx = S.log.length; S.log.push(e); send({ t: 'v', idx: idx, e: e }); afterLog();
  }
  function undo() {
    if (!S.log.length || S.log[S.log.length - 1].p !== myRole()) return;
    var idx = S.log.length - 1; S.log.pop(); send({ t: 'undo', idx: idx }); afterLog();
  }
  function submitEdit(v) {
    var me = myRole(), li = editLi; if (li == null || v < 0 || v > 180) { flashMsg('Від 0 до 180'); return; }
    var e = { k: 'e', p: me, ti: li, s: v, t: Date.now() }, before = derive(S.log, S.cfg), after = derive(S.log.concat([e]), S.cfg);
    if (after.forced > before.forced || after.wins.A !== before.wins.A || after.wins.B !== before.wins.B) { flashMsg('Такий рахунок неможливий'); return; }
    var idx = S.log.length; S.log.push(e); send({ t: 'v', idx: idx, e: e }); editLi = null; afterLog(); flashMsg('Виправлено');
  }
  function prevLeg() {
    var d = derive(S.log, S.cfg); if (d.over || d.legs.length < 2) return;
    var pl = d.legs[d.legs.length - 2], fin = pl[pl.win].filter(function (v) { return v.fin; })[0]; if (!fin) return;
    if (!confirm('Повернутись до попереднього лега? Фінальний підхід того лега буде скасовано в обох гравців.')) return;
    S.log.length = fin.li; send({ t: 'trunc', len: fin.li }); editLi = null; afterLog();
  }
  function saveResults(d) {
    if (!S || finishedSaved[S.room] || typeof window.__trSaveLeg !== 'function') return;
    finishedSaved[S.room] = true; persist();
    var me = myRole(), op = other(me), oppName = S.cfg[op].name || 'Суперник', mid = 'on-' + S.room;
    d.legs.forEach(function (l, i) {
      if (!l.win) return;
      var mineV = l[me], oppV = l[op], won = l.win === me;
      var lastD = mineV.length ? (mineV[mineV.length - 1].d || 3) : 3, full = won;
      window.__trSaveLeg({ client_id: 'on-' + S.room + '-' + i + '-' + MS().uid(), played_at: new Date(l.t || Date.now()).toISOString(), mode: 'duel', start_score: 501,
        scores: mineV.length ? mineV.map(function (v) { return v.s; }) : [0], darts: legDarts(mineV) || 3, last_darts: full ? lastD : 3, finished: true,
        ghost_result: won ? 'win' : 'loss', ghost_scores: oppV.length ? oppV.map(function (v) { return v.s; }) : [0], ghost_darts: legDarts(oppV) || 3,
        match_id: mid, best_of: S.cfg.bestOf, opp_name: oppName, owner_first: l.starter === me });
    });
    MS().toast('Матч збережено у вашу статистику');
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-on]'); if (!b) return;
    var a = b.getAttribute('data-on');
    if (S && b.closest('#on-wrap')) {
      if (a === 'd') { if (ent.length < 3) { ent += b.getAttribute('data-v'); if (Number(ent) > 180) ent = ent.slice(0, -1); paint(); } }
      else if (a === 'q') { var v = Number(b.getAttribute('data-v')); if (editLi != null) { ent = String(v); paint(); } else submit(v, 3, false); }
      else if (a === 'del') { ent = ent.slice(0, -1); paint(); }
      else if (a === 'ok') { if (ent === '') { flashMsg('Введіть очки'); return; } submit(Number(ent), 3, false); }
      else if (a === 'close') { var d = derive(S.log, S.cfg); askDarts = true; ent = String(d.rem[myRole()]); paint(); }
      else if (a === 'fin') { var dd = derive(S.log, S.cfg); submit(dd.rem[myRole()], Number(b.getAttribute('data-v')), true); }
      else if (a === 'back') { askDarts = false; ent = ''; paint(); }
      else if (a === 'undo') undo();
      else if (a === 'stats') { statsOpen = true; paint(); }
      else if (a === 'stats-x') { statsOpen = false; paint(); }
      else if (a === 'edit') { editLi = Number(b.getAttribute('data-li')); ent = ''; askDarts = false; statsOpen = false; paint(); }
      else if (a === 'ecancel') { editLi = null; ent = ''; paint(); }
      else if (a === 'eok') { if (ent === '') { flashMsg('Введіть очки'); return; } submitEdit(Number(ent)); }
      else if (a === 'lback') { prevLeg(); }
      else if (a === 'cam') { if (local) stopCam(); else startCam(); }
      else if (a === 'flip') { facing = facing === 'user' ? 'environment' : 'user'; startCam(true); }
      else if (a === 'mic') { var mt = micTrack(); if (mt) { mt.enabled = !mt.enabled; paint(); } }
      else if (a === 'spk') { spk = !spk; paintVideos(); paint(); }
      else if (a === 'copy') { var link = location.origin + location.pathname + '?online=' + S.room + '#my-space'; try { navigator.clipboard.writeText(link); MS().toast('Посилання скопійовано'); } catch (x) { MS().toast(link); } }
      else if (a === 'share') { var l2 = location.origin + location.pathname + '?online=' + S.room + '#my-space'; try { navigator.share({ title: 'Онлайн-гра в дартс', url: l2 }); } catch (x) {} }
      else if (a === 'leave') { var dv = S.cfg && S.cfg.B ? derive(S.log, S.cfg) : null; if (dv && !dv.over && S.log.length && !confirm('Вийти з матчу? Незавершений матч не збережеться.')) return; if (!dv || dv.over) lset('ms_on', null); leaveRoom(false); }
      return;
    }
    if (a === 'bo') { var oe = document.getElementById('on-opp'), ov = oe ? oe.value : ''; lobbyBo = Number(b.getAttribute('data-bo')); MS().render(); oe = document.getElementById('on-opp'); if (oe && ov) oe.value = ov; }
    else if (a === 'new') newGame(b.getAttribute('data-bo'));
    else if (a === 'join') joinByCode();
    else if (a === 'accept') acceptInvite(Number(b.getAttribute('data-id')));
    else if (a === 'decline') answer(Number(b.getAttribute('data-id')), false);
    else if (a === 'resume') { if (S) { ensureWrap(); paint(); } else { var sv = lget('ms_on'); if (sv) joinRoom(sv.room, sv.host, sv.cfg, sv.log); } }
    else if (a === 'drop') { if (S) leaveRoom(false); else { lset('ms_on', null); MS().render(); } }
  });

  // ---------- Лобі ----------
  function loadInvites() {
    var sb = MS().sb(), me = MS().uid(); if (!sb || !me) return Promise.resolve();
    return Promise.all([
      sb.rpc('duel_members').then(function (r) { members = r.error ? [] : (r.data || []).map(function (x) { return x.player_name; }); }, function () { members = []; }),
      sb.from('duels').select('id,from_user,from_name,match_id,payload,status,created_at').order('created_at', { ascending: false }).limit(50).then(function (r) {
        var now = Date.now();
        invites = (r.error ? [] : (r.data || [])).filter(function (d) { return d.payload && d.payload.online && d.status === 'pending' && d.from_user !== me && now - new Date(d.created_at).getTime() < 3 * 3600 * 1000; });
      }, function () { invites = []; })
    ]).then(function () { if (ext) ext.label = '🎥 Онлайн' + (invites.length ? ' · ' + invites.length : ''); });
  }
  function newGame(bo) {
    var sel = document.getElementById('on-opp'), name = sel ? sel.value : '';
    var room = rnd(10);
    S = null;
    var cfgBo = Number(bo) || 3;
    var me = MS().member() || {};
    var start = function () { joinRoom(room, true, { A: { uid: MS().uid(), name: MS().siteName ? MS().siteName() : me.player_name }, B: null, bestOf: cfgBo }, []); };
    if (name) {
      MS().sb().rpc('send_duel', { p_match: 'on-' + room, p_name: name, p_payload: { online: 1, room: room, bestOf: cfgBo, t: Date.now() } }).then(function (r) {
        if (r.error) { MS().fail(r.error); return; }
        MS().toast('Запрошення надіслано ' + name); start();
      });
    } else start();
  }
  function joinByCode() {
    var inp = document.getElementById('on-code'); var v = inp ? inp.value.trim() : '';
    var m = v.match(/online=([a-z0-9]{6,20})/i) || v.match(/^([a-z0-9]{6,20})$/i);
    if (!m) { MS().toast('Вставте посилання або код кімнати'); return; }
    joinRoom(m[1].toLowerCase(), false, null, []);
  }
  function acceptInvite(id) {
    var d = invites.filter(function (x) { return x.id === id; })[0]; if (!d) return;
    MS().sb().rpc('answer_duel', { p_id: id, p_accept: true }).then(function (r) {
      if (r.error) { MS().fail(r.error); return; }
      invites = invites.filter(function (x) { return x.id !== id; });
      joinRoom(d.payload.room, false, null, []);
    });
  }
  function answer(id, ok) {
    MS().sb().rpc('answer_duel', { p_id: id, p_accept: ok }).then(function (r) { if (r.error) return MS().fail(r.error); invites = invites.filter(function (x) { return x.id !== id; }); MS().render(); });
  }
  function viewLobby() {
    var w = MS().canWrite(), sv = lget('ms_on'), h = '<div class="on-lobby">';
    if (sv && sv.cfg && sv.cfg.B) { var dd = derive(sv.log || [], sv.cfg); if (!dd.over) h += '<div class="ms-warn">Є незавершена онлайн-гра. <button type="button" class="ms-btn sm" data-on="resume">Повернутись</button> <button type="button" class="ms-btn sec sm" data-on="drop">Скинути</button></div>'; }
    h += '<div class="ms-card"><b>🎥 Онлайн-гра з камерою</b><p class="sub" style="margin:6px 0 0">Грайте 501DO з іншим власником кабінету на відстані. Вмикайте камеру на телефоні чи веб-камеру: ви бачите дошку суперника, а коли він кидає, його відео збільшується. Очки кожен вводить за себе, на цьому ж пристрої або на іншому під тим самим акаунтом. Матч потрапляє в статистику обох.</p></div>';
    if (invites.length) {
      h += '<div class="ms-card" style="border-left:5px solid var(--gold)"><b>📨 Вас запрошують</b>' + invites.map(function (d) {
        return '<div style="border-top:1px solid var(--line);padding:10px 0;margin-top:10px"><div><b>' + esc(d.from_name) + '</b> · BO' + (d.payload.bestOf || 3) + ' · ' + new Date(d.created_at).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' }) + '</div><div class="ms-row" style="margin-top:8px"><button type="button" class="ms-btn sm" data-on="accept" data-id="' + d.id + '"' + (w ? '' : ' disabled') + '>🎯 Приєднатись</button><button type="button" class="ms-btn sec sm" data-on="decline" data-id="' + d.id + '">Відхилити</button></div></div>';
      }).join('') + '</div>';
    }
    h += '<div class="ms-card"><b>Нова гра</b><label class="sub" style="display:block;margin:8px 0 0">Суперник</label><select id="on-opp" class="ms-in"><option value="">Без запрошення (надішлю посилання сам)</option>' + members.map(function (n) { return '<option>' + esc(n) + '</option>'; }).join('') + '</select>' +
      '<label class="sub" style="display:block;margin:12px 0 4px">Формат: best of</label><div class="tr-sg" style="grid-template-columns:repeat(4,1fr)">' + [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21].map(function (n) { return '<button type="button" data-on="bo" data-bo="' + n + '"' + (lobbyBo === n ? ' style="background:var(--royal);color:#fff;border-color:var(--royal-light)"' : '') + '>' + n + '</button>'; }).join('') + '</div>' +
      '<div class="ms-row" style="margin-top:14px"><button type="button" class="ms-btn" data-on="new" data-bo="' + lobbyBo + '"' + (w ? '' : ' disabled') + '>▶ Створити гру · best of ' + lobbyBo + '</button></div></div>';
    h += '<div class="ms-card"><b>Приєднатись за посиланням</b><input id="on-code" class="ms-in" placeholder="Вставте посилання або код кімнати"><p style="margin:6px 0 0"><button type="button" class="ms-btn sec sm" data-on="join">Приєднатись</button></p></div>';
    h += '<p class="sub">Потрібен стабільний інтернет з обох боків. Камеру можна ввімкнути вже в самій грі. Бета-функція: якщо відео не з\'єднується, перезапустіть камеру кнопкою «Вимкнути і ввімкнути».</p></div>';
    return h;
  }

  window.__onDebug = function () { return { peers: Object.keys(peers).map(function (d) { var o = peers[d]; return [d, o.role, o.pc.connectionState, o.pc.iceConnectionState, o.pc.signalingState, !!o.stream]; }), roster: roster().map(function (m) { return [m.dev, m.uid, m.cam]; }), me: dev, local: !!local }; };
  // ---------- підключення до кабінету ----------
  window.__msExt = window.__msExt || [];
  window.__msExt.push(ext = {
    id: 'online', label: '🎥 Онлайн',
    view: viewLobby,
    load: function () {
      if (!pollT) pollT = setInterval(function () { if (!S) loadInvites().then(function () { if (document.querySelector('.on-lobby') && !S) MS().render(); }); }, 20000);
      return loadInvites().then(function () {
        var m = location.search.match(/[?&]online=([a-z0-9]{6,20})/i);
        if (m && !S) { var code = m[1].toLowerCase(); history.replaceState(null, '', location.pathname + location.hash); setTimeout(function () { if (MS().canWrite()) joinRoom(code, false, null, []); else MS().toast('Для онлайн-гри потрібна чинна тур-карта'); }, 300); }
      });
    },
    override: function () { return S ? '<div class="ms-card"><b>🎥 Онлайн-гра триває</b><p style="margin:10px 0 0"><button type="button" class="ms-btn sm" data-on="resume">Повернутись</button> <button type="button" class="ms-btn sec sm" data-on="drop">Вийти з гри</button></p></div>' : ''; },
    reset: function () { leaveRoom(true); invites = []; members = []; }
  });
})();
