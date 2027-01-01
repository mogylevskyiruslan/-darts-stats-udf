/* ВФД · «Мій простір» · БЕТА · етап 1 (вхід, закриття, ігри, щоденник, «Мій рік») */
(function () {
  'use strict';
  var SB_URL = 'https://zlqggxwjqqiyhqfujaza.supabase.co';
  var SB_KEY = 'sb_publishable_5oQwriCZ0BkXnuQC4MsqaA_yWwjXkeb';
  var SKIP = [159, 162, 163, 165, 166, 168, 169];
  var VALUES = []; for (var v = 41; v <= 170; v++) if (SKIP.indexOf(v) < 0) VALUES.push(v);

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function fmtDate(s) { if (!s) return ''; var d = new Date(s); if (isNaN(d)) return esc(s); return ('0' + d.getDate()).slice(-2) + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + d.getFullYear(); }
  function yearOf(s) { return new Date(s).getFullYear(); }
  function nums(str) { return String(str || '').split(/[\s,;]+/).map(Number).filter(function (n) { return isFinite(n) && n > 0; }); }
  function num(x) { if (x === '' || x == null) return null; var n = Number(String(x).replace(',', '.')); return isFinite(n) ? n : null; }
  function int0(x) { var n = parseInt(x, 10); return isFinite(n) && n >= 0 ? n : 0; }

  // ---------- CSS ----------
  var css = document.createElement('style');
  css.textContent = [
    '#my-space{max-width:760px;margin:0 auto;padding:18px 16px 40px;color:var(--cream)}',
    '#my-space h2{font:800 22px Montserrat,Inter,sans-serif;margin:0 0 4px}',
    '#my-space .sub{color:var(--muted);font-size:13px;margin:0 0 14px}',
    '.ms-card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:14px;margin-bottom:12px}',
    '.ms-btn{background:var(--gold);color:#101535;border:0;border-radius:10px;padding:11px 16px;font:700 14px Inter,sans-serif;cursor:pointer}',
    '.ms-btn.sec{background:var(--panel-2);color:var(--cream);border:1px solid var(--line)}',
    '.ms-btn.sm{padding:7px 11px;font-size:12px}',
    '.ms-btn[disabled]{opacity:.45;cursor:not-allowed}',
    '.ms-tabs{display:flex;gap:6px;overflow-x:auto;margin:0 0 14px;padding:0 0 9px;scrollbar-width:thin;scrollbar-color:var(--royal-light) var(--panel);cursor:grab;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch}',
    '.ms-tabs::-webkit-scrollbar{height:8px}.ms-tabs::-webkit-scrollbar-track{background:var(--panel);border-radius:999px}.ms-tabs::-webkit-scrollbar-thumb{background:var(--royal-light);border-radius:999px;min-width:48px}.ms-tabs::-webkit-scrollbar-thumb:hover{background:var(--gold)}',
    '.ms-tabs.drag{cursor:grabbing;user-select:none;-webkit-user-select:none}.ms-tabs.drag button{pointer-events:none}',
    '@media (hover:none){.ms-tabs{padding-bottom:0;scrollbar-width:none}.ms-tabs::-webkit-scrollbar{display:none}}',
    '.ms-tabs button{flex:none;border:1px solid var(--line);background:var(--panel);color:var(--muted);padding:9px 14px;border-radius:999px;font:600 13px Inter,sans-serif;cursor:pointer}',
    '.ms-tabs button.on{background:var(--royal);border-color:var(--royal-light);color:#fff}',
    '.ms-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}',
    '.ms-in{background:var(--bg);border:1px solid var(--line);color:var(--cream);border-radius:9px;padding:9px 10px;font:16px Inter,sans-serif;width:100%;min-width:0;max-width:100%;box-sizing:border-box}',
    'input[type=date].ms-in{-webkit-appearance:none;appearance:none;min-height:44px;display:block;text-align:left}',
    '.ms-btn.ok{background:#2e8b57;color:#fff}',
    '.ms-or{display:flex;align-items:center;gap:10px;margin:16px 0 12px;color:var(--muted);font-size:12px}.ms-or:before,.ms-or:after{content:"";flex:1;height:1px;background:var(--line)}',
    '.ms-lmsg{margin-top:10px;font-size:13px;line-height:1.45}.ms-lmsg.err{color:#ff8a8a}.ms-lmsg.ok{color:#6fdc9a}.ms-code{letter-spacing:.35em;font-size:22px;text-align:center;font-weight:700}',
    '.ms-danger{margin-top:56px;padding:14px;border:1px dashed rgba(255,110,110,.45);border-radius:14px;background:rgba(255,90,90,.05)}.ms-danger-t{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#ff8a8a;margin-bottom:10px}',
    '.ms-btn.dgr-out{background:transparent;color:#ffb4b4;border:1px solid rgba(255,110,110,.6)}.ms-btn.dgr{background:#c0392b;color:#fff;border:1px solid #c0392b}.ms-btn.dgr:hover{background:#a82f22}.ms-btn.dgr[disabled]{opacity:.4}',
    '.ms-src{background:var(--panel);border:1px solid var(--line);border-left:5px solid var(--c);border-radius:14px;padding:14px;margin-bottom:14px}.ms-src.site{--c:#4a64e8}.ms-src.local{--c:#fcc202}.ms-src.train{--c:#2ecc71}',
    '.ms-srch{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.ms-srch b{font-size:16px}',
    '.ms-badge{font:700 10px Inter,sans-serif;letter-spacing:.04em;text-transform:uppercase;color:#101535;background:var(--c,var(--gold));border-radius:999px;padding:4px 9px}',
    '.ms-f{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px}.ms-f label{min-width:0;display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--muted)}.ms-f .w{grid-column:1/-1}',
    '.ms-stats{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}',
    '.ms-stat{background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:12px}.ms-stat b{display:block;font:800 22px Montserrat,Inter,sans-serif;color:var(--gold)}.ms-stat span{font-size:11px;color:var(--muted)}',
    '.ms-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}',
    '@media(min-width:560px){.ms-grid{grid-template-columns:repeat(8,1fr)}}',
    '.ms-c{position:relative;background:var(--bg);border:1px solid var(--line);color:var(--cream);border-radius:10px;padding:11px 0;font:700 15px Inter,sans-serif;cursor:pointer;text-align:center;user-select:none}',
    '.ms-c.done{background:#1c3b2a;border-color:#2e8b57;color:#8fe3b0}',
    '.ms-c i{position:absolute;top:-6px;right:-4px;min-width:17px;height:17px;border-radius:9px;background:var(--gold);color:#101535;font:800 10px Inter,sans-serif;font-style:normal;display:grid;place-items:center;padding:0 3px}',
    '.ms-bar{height:8px;background:var(--bg);border-radius:6px;overflow:hidden;margin:8px 0}.ms-bar>div{height:100%;background:linear-gradient(90deg,var(--gold-2),var(--gold))}',
    '.ms-item{border-top:1px solid var(--line);padding:10px 0;display:flex;gap:10px;justify-content:space-between;align-items:flex-start}.ms-item:first-child{border-top:0}',
    '.ms-item small{color:var(--muted);display:block;margin-top:2px;line-height:1.5}',
    '.ms-x{background:none;border:0;color:var(--muted);font-size:18px;cursor:pointer;padding:0 4px}',
    '.pf{display:flex;gap:14px;align-items:center;background:linear-gradient(135deg,var(--panel),var(--panel-2));border:1px solid var(--line);border-radius:18px;padding:14px;margin-bottom:14px}',
    '.pf-av{flex:none;width:76px;height:76px;border-radius:50%;background:var(--royal);border:3px solid var(--gold);overflow:hidden;display:flex;align-items:center;justify-content:center;font:800 26px Montserrat,Inter,sans-serif;color:#fff}.pf-av{position:relative}.pf-av img{position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover}',
    '.pf-i{min-width:0;flex:1}.pf-i h2{margin:0}.pf-n{color:var(--gold);font-weight:700;font-size:13px}.pf-m{color:var(--muted);font-size:12px;margin-top:3px;line-height:1.4}.pf-b{font-size:13px;margin-top:6px;line-height:1.45}',
    '.pf-f label{display:block;font-size:12px;color:var(--muted);margin:10px 0 4px}',
    '.ms-warn{background:#3a2a10;border:1px solid #8a6a20;color:#ffd98a;border-radius:12px;padding:11px 13px;font-size:13px;margin-bottom:12px}',
    '.ms-toast{position:fixed;left:50%;bottom:92px;transform:translateX(-50%);background:#0c1230;border:1px solid var(--gold);color:var(--cream);padding:10px 14px;border-radius:12px;z-index:200;font-size:13px;display:flex;gap:12px;align-items:center}',
    '.ms-toast button{background:none;border:0;color:var(--gold);font:700 13px Inter,sans-serif;cursor:pointer}',
    '.ms-modal{position:fixed;inset:0;background:rgba(5,8,25,.75);z-index:210;display:grid;place-items:center;padding:16px}.ms-modal>div{background:var(--bg);border:1px solid var(--line);border-radius:16px;padding:16px;max-width:420px;width:100%;max-height:80vh;overflow:auto}',
    '#beta-me{position:relative}#beta-me.in::after{content:"";position:absolute;top:5px;right:5px;width:8px;height:8px;border-radius:50%;background:#2ecc71}'
  ].join('\n');
  document.head.appendChild(css);

  // ---------- каркас ----------
  var sec = document.createElement('section');
  sec.id = 'my-space'; sec.setAttribute('data-i18n-skip', '');
  sec.className = 'beta-hide';
  var ft = document.querySelector('footer'); if (ft && ft.parentNode) ft.parentNode.insertBefore(sec, ft); else document.body.appendChild(sec);

  var deferredInstall = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferredInstall = e; });
  function isStandalone() { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true; }
  function confirmModal(o) {
    var m = document.createElement('div'); m.className = 'ms-modal'; m.setAttribute('data-i18n-skip', '');
    m.innerHTML = '<div><b style="font-size:18px">' + o.title + '</b><p class="sub" style="margin:8px 0 12px">' + o.text + '</p>' +
      (o.check ? '<label style="display:flex;gap:8px;align-items:flex-start;font-size:13px;margin:0 0 12px;line-height:1.4"><input type="checkbox" id="ms-cm-chk" style="margin-top:2px"><span>' + o.check + '</span></label>' : '') +
      '<div class="ms-row" style="justify-content:flex-end"><button type="button" class="ms-btn sec sm" data-close="1">Скасувати</button><button type="button" class="ms-btn ' + (o.danger ? 'dgr' : '') + ' sm" id="ms-cm-ok"' + (o.check ? ' disabled' : '') + '>' + o.ok + '</button></div></div>';
    m.addEventListener('click', function (e) { if (e.target === m || e.target.getAttribute('data-close')) m.remove(); });
    document.body.appendChild(m);
    var chk = m.querySelector('#ms-cm-chk'), ok = m.querySelector('#ms-cm-ok');
    if (chk) chk.addEventListener('change', function () { ok.disabled = !chk.checked; });
    ok.addEventListener('click', function () { if (ok.disabled) return; m.remove(); o.onOk(); });
    (o.check ? m.querySelector('[data-close]') : ok).focus();
    m.addEventListener('keydown', function (e) { if (e.key === 'Escape') m.remove(); });
  }
  function installHelp() {
    var ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    var m = document.createElement('div'); m.className = 'ms-modal'; m.setAttribute('data-i18n-skip', '');
    m.innerHTML = '<div><b style="font-size:18px">Додати на головний екран</b><p class="sub" style="margin:8px 0">' + (ios ?
      'У Safari натисніть кнопку «Поділитися» (квадрат зі стрілкою) → «На екран “Додому”» → «Додати».' :
      'У Chrome натисніть ⋮ (меню) → «Додати на головний екран» або «Встановити застосунок».') +
      '</p><p class="sub" style="margin:0 0 12px">Після цього іконка ВФД відкриватиме Мій простір одним дотиком.</p><button type="button" class="ms-btn sec sm" data-close="1">Закрити</button></div>';
    m.addEventListener('click', function (e) { if (e.target === m || e.target.getAttribute('data-close')) m.remove(); });
    document.body.appendChild(m);
  }
  var lastTabTracked = null;
  var sb = null, session = null, member = null, tab = 'overview', year = 'all';   // за замовчуванням показуємо весь період; рік гравець обирає сам
  var D = { checkouts: [], events: [], skills: [] };
  var checkMode = 'add', checkDate = today();
  var toastT = null;

  function toast(msg, undo) {
    var old = document.querySelector('.ms-toast'); if (old) old.remove();
    var t = document.createElement('div'); t.className = 'ms-toast'; t.setAttribute('data-i18n-skip', ''); t.innerHTML = '<span>' + esc(msg) + '</span>' + (undo ? '<button type="button">Скасувати</button>' : '');
    if (undo) t.querySelector('button').onclick = function () { t.remove(); undo(); };
    document.body.appendChild(t); clearTimeout(toastT); toastT = setTimeout(function () { t.remove(); }, undo ? 6000 : 2500);
  }
  function fail(e) { console.error(e); toast('Помилка: ' + ((e && e.message) || e)); }

  function canWrite() { return !!(member && member.has_current); }

  // ---------- Supabase ----------
  function init() {
    if (!window.supabase || !window.supabase.createClient) { render(); return; }
    sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    sb.auth.onAuthStateChange(function (ev, s) {
      var had = !!session; session = s || null;
      document.getElementById('beta-me') && document.getElementById('beta-me').classList.toggle('in', !!session);
      if (ev === 'SIGNED_IN' && !had) { setTimeout(afterLogin, 0); }
      if (ev === 'SIGNED_OUT') { member = null; D = { checkouts: [], events: [], skills: [] }; window.__ms.reset(); render(); }
    });
    sb.auth.getSession().then(function (r) {
      session = r.data && r.data.session; 
      var me = document.getElementById('beta-me'); if (me) me.classList.toggle('in', !!session);
      if (session) afterLogin(); else render();
    });
  }

  function afterLogin() {
    sec.innerHTML = '<div class="ms-card">Завантаження…</div>';
    if (sessionStorage.getItem('ms_go') && window.__betaShow) { sessionStorage.removeItem('ms_go'); window.__betaShow('my-space', true); }
    ensureProfile().then(function () { return sb.rpc('my_membership'); }).then(function (r) {
      if (r.error) throw r.error;
      var row = Array.isArray(r.data) ? r.data[0] : r.data;
      member = row || null;
      if (!member) { render(); return; }
      return loadAll().then(render);
    }).catch(function (e) { fail(e); render(); });
  }

  function ensureProfile() {
    return sb.from('profiles').select('user_id').maybeSingle().then(function (r) {
      if (r.error) throw r.error;
      if (r.data) return;
      var c = localStorage.getItem('ms_consent');
      if (!c) return; // згоду покаже render()
      return sb.from('profiles').insert({ user_id: session.user.id, email: session.user.email, consent_at: c }).then(function (x) { if (x.error) throw x.error; localStorage.removeItem('ms_consent'); });
    }).then(function () { return sb.from('profiles').select('user_id').maybeSingle(); }).then(function (r) { needConsent = !(r && r.data); return needConsent ? null : loadProfile(); });
  }
  var needConsent = false, PROF = null, editProf = false, PFIELDS = ['nickname', 'region', 'club', 'hand', 'darts_info', 'fav_format', 'season_goal', 'bio', 'photo', 'is_public'];
  function loadProfile() {
    return sb.from('profiles').select('user_id,' + PFIELDS.join(',')).maybeSingle().then(function (r) {
      if (r.error) { PROF = { _old: true }; return; } // схему 5 ще не запущено
      PROF = r.data || {};
    });
  }
  function siteBio() { try { return (playerBios && playerBios[siteName(member.player_name)]) || {}; } catch (e) { return {}; } }
  function siteBioPhoto(img) {
    var n = encodeURIComponent(siteName(member.player_name));
    return '<img src="../player_photos/' + n + '.jpg" alt="" onerror="this.onerror=function(){this.onerror=function(){this.remove()};this.src=\'../player_photos/' + n + '.png\'};this.src=\'../player_photos/' + n + '.jpeg\'">';
  }
  function initials() { return String(member.player_name || '?').split(/\s+/).slice(0, 2).map(function (x) { return x.charAt(0); }).join('').toUpperCase(); }
  function viewProfile() {
    var P = PROF || {}, B = siteBio();
    if (editProf) {
      function v(k, f) { return esc(P[k] != null && P[k] !== '' ? P[k] : (f || '')); }
      return '<form id="ms-pff" class="ms-card pf-f"><b>Мій профіль</b><p class="sub" style="margin:4px 0 0">Видно лише вам. Порожні поля підтягуються з основного сайту, де є дані.</p>' +
        '<div class="ms-row" style="margin-top:12px;align-items:center"><div class="pf-av" id="pf-prev">' + (P.photo ? '<img src="' + esc(P.photo) + '">' : siteBioPhoto() + initials()) + '</div><div><button type="button" class="ms-btn sec sm" data-pf="photo">📷 Обрати фото</button> ' + (P.photo ? '<button type="button" class="ms-btn sec sm" data-pf="nophoto">Прибрати</button>' : '') + '<input type="file" id="pf-file" accept="image/*" style="display:none"></div></div>' +
        '<label>Псевдонім / Nickname</label><input class="ms-in" name="nickname" maxlength="40" value="' + v('nickname', B.nickname !== 'Інший' ? B.nickname : '') + '">' +
        '<label>Регіон / місто</label><input class="ms-in" name="region" maxlength="60" value="' + v('region', B.region) + '">' +
        '<label>Клуб</label><input class="ms-in" name="club" maxlength="60" value="' + v('club') + '">' +
        '<label>Ігрова рука</label><select class="ms-in" name="hand"><option value="">—</option><option' + (P.hand === 'права' ? ' selected' : '') + '>права</option><option' + (P.hand === 'ліва' ? ' selected' : '') + '>ліва</option></select>' +
        '<label>Дартс (виробник, модель, вага)</label><input class="ms-in" name="darts_info" maxlength="80" value="' + v('darts_info', [B.dartsManufacturer, B.dartsModel, B.dartsWeight ? B.dartsWeight + ' г' : ''].filter(Boolean).join(' ')) + '">' +
        '<label>Улюблений формат</label><input class="ms-in" name="fav_format" maxlength="40" value="' + v('fav_format') + '" placeholder="501DO, Cricket…">' +
        '<label>Ціль на сезон</label><input class="ms-in" name="season_goal" maxlength="120" value="' + v('season_goal') + '" placeholder="наприклад: середній 60+">' +
        '<label>Про мене (до 600 символів)</label><textarea class="ms-in" name="bio" rows="4" maxlength="600">' + v('bio') + '</textarea>' +
        '<label style="display:flex;gap:8px;align-items:flex-start;margin-top:12px"><input type="checkbox" name="is_public"' + (P.is_public ? ' checked' : '') + ' style="margin-top:2px"><span>Дозволити показ мого профілю на сайті (зараз нікуди не публікується, це лише ваша згода на майбутнє)</span></label>' +
        '<div class="ms-row" style="margin-top:14px"><button class="ms-btn" type="submit">Зберегти</button><button type="button" class="ms-btn sec" data-pf="cancel">Скасувати</button></div></form>';
    }
    var nick = P.nickname || (B.nickname && B.nickname !== 'Інший' ? B.nickname : ''), region = P.region || B.region || '';
    var darts = P.darts_info || [B.dartsManufacturer, B.dartsModel, B.dartsWeight ? B.dartsWeight + ' г' : ''].filter(Boolean).join(' ');
    var meta = [region, P.club, P.hand ? P.hand + ' рука' : '', darts, P.fav_format ? 'формат: ' + P.fav_format : '', B.startYear ? 'грає з ' + String(B.startYear).replace(' рік', '') : ''].filter(Boolean);
    return '<div class="pf"><div class="pf-av">' + (P.photo ? '<img src="' + esc(P.photo) + '" alt="">' : siteBioPhoto() + initials()) + '</div><div class="pf-i"><h2>' + esc(member.player_name) + '</h2>' +
      (nick ? '<div class="pf-n">«' + esc(nick) + '»</div>' : '') + '<div class="pf-m">' + esc(meta.join(' · ') || session.user.email) + '</div>' +
      (P.season_goal ? '<div class="pf-m">🎯 ' + esc(P.season_goal) + '</div>' : '') + (P.bio ? '<div class="pf-b">' + esc(P.bio) + '</div>' : '') +
      '<p style="margin:8px 0 0;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="ms-btn sec sm" data-pf="edit">✏️ Редагувати профіль</button><button type="button" class="theme-sw" style="padding:6px 10px;font-size:12px">' + (window.__getTheme && window.__getTheme() === 'light' ? '🌙 Темна тема' : '☀ Світла тема') + '</button></p></div></div>';
  }
  function resizePhoto(file, cb) {
    var rd = new FileReader();
    rd.onload = function () {
      var im = new Image();
      im.onload = function () {
        var S = 360, w = im.width, h = im.height, k = Math.min(1, S / Math.min(w, h)), c = document.createElement('canvas'), side = Math.min(w, h);
        c.width = c.height = Math.round(side * k);
        c.getContext('2d').drawImage(im, (w - side) / 2, (h - side) / 2, side, side, 0, 0, c.width, c.height);
        cb(c.toDataURL('image/jpeg', 0.82));
      };
      im.onerror = function () { toast('Не вдалося прочитати зображення'); };
      im.src = rd.result;
    };
    rd.readAsDataURL(file);
  }
  function saveProfile(form) {
    var f = form.elements, row = {};
    ['nickname', 'region', 'club', 'hand', 'darts_info', 'fav_format', 'season_goal', 'bio'].forEach(function (k) { row[k] = (f[k].value || '').trim() || null; });
    row.is_public = !!f.is_public.checked; row.photo = PROF.photo || null;
    sb.from('profiles').update(row).eq('user_id', session.user.id).select().then(function (r) {
      if (r.error) return fail(r.error);
      PROF = Object.assign({}, PROF, row); editProf = false; render(); toast('Профіль збережено');
    });
  }
  sec.addEventListener('click', function (e) {
    var b = e.target.closest('[data-pf]'); if (!b) return; var a = b.getAttribute('data-pf');
    if (a === 'edit') { if (PROF && PROF._old) return toast('Спершу запустіть schema5.sql у Supabase'); editProf = true; render(); }
    else if (a === 'cancel') { editProf = false; render(); }
    else if (a === 'photo') { var fi = document.getElementById('pf-file'); if (fi) fi.click(); }
    else if (a === 'nophoto') { PROF.photo = null; var pv = document.getElementById('pf-prev'); if (pv) pv.innerHTML = siteBioPhoto() + initials(); b.remove(); }
  });
  sec.addEventListener('change', function (e) {
    if (e.target.id !== 'pf-file' || !e.target.files[0]) return;
    resizePhoto(e.target.files[0], function (d) { PROF.photo = d; var pv = document.getElementById('pf-prev'); if (pv) pv.innerHTML = '<img src="' + d + '">'; });
  });

  function loadAll() {
    return Promise.all([
      sb.from('checkouts').select('id,value,achieved_at').order('achieved_at', { ascending: false }),
      sb.from('local_events').select('*').order('event_date', { ascending: false }),
      sb.from('skills').select('*').order('created_at', { ascending: false })
    ]).then(function (a) {
      a.forEach(function (x) { if (x.error) throw x.error; });
      D.checkouts = a[0].data || []; D.events = a[1].data || []; D.skills = a[2].data || [];
    }).then(function () { return Promise.all(EXT.filter(function (x) { return x.load; }).map(function (x) { return x.load(); })); });
  }

  // ---------- рендер ----------
  function render() {
    try { if (session && member) lgLoad(); } catch (e) {}
    if (!window.supabase) { sec.innerHTML = '<h2>Мій простір</h2><div class="ms-warn">Не вдалося завантажити модуль входу (supabase.js). Перевірте, що файл завантажено в папку beta/.</div>'; return; }
    if (!session) return renderLogin();
    if (needConsent) return renderConsent();
    if (!member) return renderNoMember();
    if (window.__track && lastTabTracked !== tab) { lastTabTracked = tab; window.__track('ms:' + tab); }
    for (var oi = 0; oi < EXT.length; oi++) { if (EXT[oi].override) { var ov = EXT[oi].override(); if (ov) { sec.innerHTML = ov; if (EXT[oi].after) EXT[oi].after(); return; } } }
    var head = viewProfile();
    if (!canWrite()) head += '<div class="ms-warn">Тур-карти на ' + new Date().getFullYear() + ' рік не знайдено. Ваші дані доступні для перегляду; додавати нові записи можна після отримання тур-карти.</div>';
    var _last = { feedback: 1, usage: 1 }, _vis = function (x) { return x.id && !(x.hidden && x.hidden()); };
    var tabs = [['overview', '📊 Статистика']].concat(EXT.filter(function (x) { return _vis(x) && !_last[x.id]; }).map(function (x) { return [x.id, x.label]; })).concat([['checkouts', '🎯 Закриття'], ['events', '🏆 Ігри'], ['skills', '📓 Щоденник']]).concat(EXT.filter(function (x) { return _vis(x) && _last[x.id]; }).map(function (x) { return [x.id, x.label]; }));
    head += '<div class="ms-tabs">' + tabs.map(function (t) { return '<button type="button" data-t="' + t[0] + '" class="' + (t[0] === tab ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</div>';
    var ext = EXT.filter(function (x) { return x.id === tab; })[0];
    var body = ext ? ext.view() : tab === 'checkouts' ? viewCheckouts() : tab === 'events' ? viewEvents() : tab === 'skills' ? viewSkills() : viewOverview();
    var foot = '<div class="ms-row" style="margin-top:18px">' + (isStandalone() ? '' : '<button type="button" class="ms-btn sec sm" data-a="install">📲 На головний екран</button>') + '<button type="button" class="ms-btn sec sm" data-a="export">⬇ Експорт в Excel</button><button type="button" class="ms-btn sec sm" data-t="feedback">💬 Відгук і ідеї</button><a class="ms-btn sec sm" href="instruction.html" target="_blank" rel="noopener" style="text-decoration:none">ℹ️ Інструкція</a></div>' +
      '<div class="ms-danger"><div class="ms-danger-t">Акаунт і дані</div><div class="ms-row"><button type="button" class="ms-btn dgr-out sm" data-a="logout">⎋ Вийти з акаунта</button><button type="button" class="ms-btn dgr sm" data-a="wipe">🗑 Видалити всі мої дані</button></div></div>';
    var prevScroll = []; try { [].forEach.call(sec.querySelectorAll('.ms-tabs'), function (el, i) { prevScroll[i] = el.scrollLeft; }); } catch (e) {}
    sec.innerHTML = head + body + foot;
    tabsInit(prevScroll);
  }
  // ---------- рядок вкладок: центрування активної, перетягування мишею, колесо ----------
  function tabsInit(prev) {
    try {
      [].forEach.call(sec.querySelectorAll('.ms-tabs'), function (el, i) {
        if (prev && prev[i]) el.scrollLeft = prev[i];
        var on = el.querySelector('button.on'); if (!on) return;
        var target = Math.max(0, on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2);
        if (Math.abs(target - el.scrollLeft) < 2) return;
        if (prev && prev[i] != null && el.scrollTo) { try { el.scrollTo({ left: target, behavior: 'smooth' }); } catch (e) { el.scrollLeft = target; } }
        else el.scrollLeft = target;
      });
    } catch (e) {}
  }
  (function () {
    var d = null, justDragged = false;
    document.addEventListener('mousedown', function (e) {
      if (e.button !== 0) return;
      var el = e.target.closest && e.target.closest('.ms-tabs'); if (!el || !sec.contains(el)) return;
      d = { el: el, x: e.clientX, left: el.scrollLeft, moved: false };
    });
    document.addEventListener('mousemove', function (e) {
      if (!d) return;
      var dx = e.clientX - d.x;
      if (!d.moved && Math.abs(dx) > 5) { d.moved = true; d.el.classList.add('drag'); }
      if (d.moved) { d.el.scrollLeft = d.left - dx; e.preventDefault(); }
    });
    function end() { if (!d) return; if (d.moved) { justDragged = true; setTimeout(function () { justDragged = false; }, 0); } d.el.classList.remove('drag'); d = null; }
    document.addEventListener('mouseup', end);
    window.addEventListener('blur', end);
    // після перетягування не вважати це кліком по вкладці
    document.addEventListener('click', function (e) { if (justDragged && e.target.closest && e.target.closest('.ms-tabs')) { e.stopPropagation(); e.preventDefault(); } }, true);
    // коліщатко миші над рядком вкладок гортає його вбік (на краях пропускає прокрутку сторінки)
    document.addEventListener('wheel', function (e) {
      var el = e.target.closest && e.target.closest('.ms-tabs'); if (!el || !sec.contains(el) || el.scrollWidth <= el.clientWidth + 1) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.ctrlKey) return;
      var max = el.scrollWidth - el.clientWidth;
      if ((e.deltaY < 0 && el.scrollLeft <= 0) || (e.deltaY > 0 && el.scrollLeft >= max - 1)) return;
      e.preventDefault(); el.scrollLeft += e.deltaY;
    }, { passive: false });
  })();

  function renderLogin() {
    var consent = '<label style="display:flex;gap:10px;align-items:flex-start;font-size:13px;line-height:1.5;margin:12px 0"><input type="checkbox" id="ms-consent" style="margin-top:3px"><span>Погоджуюсь на обробку моїх особистих даних (email та записи тренувань і досягнень) для роботи сервісу. Дані бачу лише я. <a href="../privacy.html" target="_blank" rel="noopener" style="color:var(--gold)">Політика конфіденційності</a></span></label>';
    sec.innerHTML = '<h2>Мій простір</h2><p class="sub">Особистий кабінет власників тур-карти ВФД: таблиця закриттів, журнал ігор, щоденник саморозвитку.</p>' +
      '<div class="ms-card">' + consent + '<button type="button" class="ms-btn" id="ms-login" disabled>Увійти через Google</button>' +
      '<div class="ms-or"><span>або без Google, кодом з листа</span></div>' +
      '<div id="ms-em"><input type="email" class="ms-in" id="ms-email" placeholder="Ваш email зі списку власників тур-карти" autocomplete="email" inputmode="email" autocapitalize="off"><div style="margin-top:8px"><button type="button" class="ms-btn sec" id="ms-send" disabled>Отримати код на пошту</button></div></div>' +
      '<div id="ms-cd" hidden><p class="sub" style="margin:0 0 8px">Ми надіслали код на <b id="ms-cd-em"></b>. Введіть його нижче. Лист може потрапити у «Спам».</p><input class="ms-in ms-code" id="ms-code" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="······"><div class="ms-row" style="margin-top:8px"><button type="button" class="ms-btn" id="ms-verify" disabled>Підтвердити</button><button type="button" class="ms-btn sec sm" id="ms-resend" disabled>Надіслати ще раз</button><button type="button" class="ms-btn sec sm" id="ms-chg">Інша пошта</button></div></div>' +
      '<div class="ms-lmsg" id="ms-lmsg" role="status"></div>' +
      '<p class="sub" style="margin:10px 0 0">Використовуйте email, який вказано в списку власників тур-карти.</p></div><p class="sub"><a href="instruction.html" target="_blank" rel="noopener" style="color:var(--gold)">ℹ️ Інструкція користувача</a></p>';
    var cb = sec.querySelector('#ms-consent'), bt = sec.querySelector('#ms-login');
    var em = sec.querySelector('#ms-email'), sendB = sec.querySelector('#ms-send'), cdBox = sec.querySelector('#ms-cd'), emBox = sec.querySelector('#ms-em'),
        codeI = sec.querySelector('#ms-code'), verB = sec.querySelector('#ms-verify'), resB = sec.querySelector('#ms-resend'), chgB = sec.querySelector('#ms-chg'), msg = sec.querySelector('#ms-lmsg');
    var sentTo = '', cool = 0, coolT = null, busy = false;
    function say(t, k) { msg.className = 'ms-lmsg' + (k ? ' ' + k : ''); msg.textContent = t || ''; }
    function emOk() { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em.value.trim()); }
    function codeOk() { return /^\d{6,8}$/.test(codeI.value.replace(/\s/g, '')); }
    function sync() { bt.disabled = !cb.checked; sendB.disabled = !(cb.checked && emOk()) || busy; verB.disabled = !(cb.checked && codeOk()) || busy; resB.disabled = cool > 0 || busy; resB.textContent = cool > 0 ? 'Ще раз через ' + cool + ' с' : 'Надіслати ще раз'; }
    function tick() { clearInterval(coolT); coolT = setInterval(function () { cool--; if (cool <= 0 || !document.body.contains(sendB)) { cool = 0; clearInterval(coolT); } sync(); }, 1000); }
    cb.onchange = sync; em.oninput = sync; codeI.oninput = sync;
    bt.onclick = function () {
      if (!cb.checked || !sb) return;
      localStorage.setItem('ms_consent', new Date().toISOString());
      sessionStorage.setItem('ms_go', '1');
      sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } }).then(function (r) { if (r.error) fail(r.error); });
    };
    function send() {
      if (!cb.checked || !sb || busy) return;
      var addr = (sentTo && cdBox.hidden === false ? sentTo : em.value.trim()).toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(addr)) { say('Перевірте адресу пошти.', 'err'); return; }
      busy = true; say('Надсилаємо код…'); sync();
      localStorage.setItem('ms_consent', new Date().toISOString());
      sb.auth.signInWithOtp({ email: addr, options: { shouldCreateUser: true } }).then(function (r) {
        busy = false;
        if (r.error) {
          var rl = r.error.status === 429 || /rate|too many|seconds/i.test(r.error.message || '');
          say(rl ? 'Забагато спроб. Зачекайте хвилину-дві й спробуйте ще раз.' : 'Не вдалося надіслати код: ' + (r.error.message || 'невідома помилка'), 'err'); sync(); return;
        }
        sentTo = addr; sec.querySelector('#ms-cd-em').textContent = addr; emBox.hidden = true; cdBox.hidden = false;
        say('Код надіслано.', 'ok'); cool = 60; tick(); sync(); codeI.value = ''; codeI.focus();
      }, function (e) { busy = false; say('Не вдалося надіслати код: ' + (e && e.message || e), 'err'); sync(); });
    }
    sendB.onclick = send; resB.onclick = send;
    em.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); send(); } };
    chgB.onclick = function () { cdBox.hidden = true; emBox.hidden = false; sentTo = ''; say(''); em.focus(); sync(); };
    function verify() {
      if (!cb.checked || !sb || busy || !codeOk()) return;
      busy = true; say('Перевіряємо…'); sync();
      sessionStorage.setItem('ms_go', '1');
      sb.auth.verifyOtp({ email: sentTo, token: codeI.value.replace(/\s/g, ''), type: 'email' }).then(function (r) {
        busy = false;
        if (r.error) { sessionStorage.removeItem('ms_go'); say(/expired|invalid/i.test(r.error.message || '') || r.error.status === 403 || r.error.status === 400 ? 'Код невірний або застарів. Перевірте цифри або запросіть новий.' : 'Помилка: ' + (r.error.message || 'невідома'), 'err'); sync(); }
        else say('Входимо…', 'ok');
      }, function (e) { busy = false; sessionStorage.removeItem('ms_go'); say('Помилка: ' + (e && e.message || e), 'err'); sync(); });
    }
    verB.onclick = verify;
    codeI.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); verify(); } };
  }
  function renderConsent() {
    sec.innerHTML = '<h2>Мій простір</h2><div class="ms-card"><label style="display:flex;gap:10px;align-items:flex-start;font-size:13px;line-height:1.5"><input type="checkbox" id="ms-consent2" style="margin-top:3px"><span>Погоджуюсь на обробку моїх особистих даних. <a href="../privacy.html" target="_blank" rel="noopener" style="color:var(--gold)">Політика конфіденційності</a></span></label><p></p><button type="button" class="ms-btn" id="ms-c2" disabled>Продовжити</button> <button type="button" class="ms-btn sec" data-a="logout">Вийти</button></div>';
    var cb = sec.querySelector('#ms-consent2'), bt = sec.querySelector('#ms-c2');
    cb.onchange = function () { bt.disabled = !cb.checked; };
    bt.onclick = function () { localStorage.setItem('ms_consent', new Date().toISOString()); afterLogin(); };
  }
  function renderNoMember() {
    sec.innerHTML = '<h2>Мій простір</h2><div class="ms-warn">Email <b>' + esc(session.user.email) + '</b> не знайдено у списку власників тур-карти. Напишіть організаторам ВФД, щоб додали вашу пошту, або увійдіть з іншою адресою.</div><button type="button" class="ms-btn sec" data-a="logout">Вийти</button>';
  }


  // ---------- закриття: ручні + автоматичні (журнал ігор, основний сайт) ----------
  function hideKey() { return 'ms_cohide_' + (session ? session.user.id : ''); }
  function hidden() { try { return JSON.parse(localStorage.getItem(hideKey()) || '[]'); } catch (e) { return []; } }
  function setHidden(a) { try { localStorage.setItem(hideKey(), JSON.stringify(a)); } catch (e) {} }
  function autoAll() {
    var out = [];
    D.events.forEach(function (e) {
      var seen = {};
      (e.checkouts100 || []).forEach(function (v) { v = Number(v); if (VALUES.indexOf(v) < 0) return; seen[v] = (seen[v] || 0) + 1; out.push({ id: 'ev:' + e.id + ':' + v + ':' + seen[v], value: v, achieved_at: new Date(String(e.event_date).slice(0, 10) + 'T12:00:00').toISOString(), auto: 'game', label: e.title }); });
    });
    try {
      lgVisible().forEach(function (x) {
        var v = x.p.highOut; if (!v || VALUES.indexOf(v) < 0 || !x.ts) return;
        out.push({ id: 'lgc:' + x.tdid + ':' + v, value: v, achieved_at: new Date(x.ts * 1000).toISOString(), auto: 'league', label: lgTitle(x) });
      });
    } catch (e) {}
    try {
      var name = siteName(member && member.player_name);
      (nakkaPlayerStats || []).forEach(function (r) {
        if (r.name !== name || r.isUDL || !r.highOut || VALUES.indexOf(r.highOut) < 0) return;
        var m = String(r.date || '').match(/(\d\d)\.(\d\d)\.(\d{4})/); if (!m) return;
        out.push({ id: 'st:' + r.date + ':' + (r.tournament || '') + ':' + r.highOut, value: r.highOut, achieved_at: new Date(m[3] + '-' + m[2] + '-' + m[1] + 'T12:00:00').toISOString(), auto: 'site', label: r.tournament || 'турнір' });
      });
    } catch (e) {}
    return out;
  }
  function autoVisible() { var h = hidden(); return autoAll().filter(function (c) { return h.indexOf(c.id) < 0; }); }
  function COS() { return D.checkouts.concat(autoVisible()); }
  function hideAuto(id) { var h = hidden(); if (h.indexOf(id) < 0) h.push(id); setHidden(h); render(); toast('Сховано. Повернути можна кнопкою «Показати сховані»', function () { setHidden(hidden().filter(function (x) { return x !== id; })); render(); }); }


  // ---------- Ліги Nakka (авто, з data/leagues.json) ----------
  var LG = null, LGM = null, lgDone = false;
  try { lgDone = localStorage.getItem('ms_lgdone') === '1'; } catch (e) {}
  function lgBase() { return /\/beta\//.test(location.pathname) ? '../data/' : 'data/'; }
  function lgLoad() {
    if (LG !== null) return; LG = false;
    try {
      fetch(lgBase() + 'leagues.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
        if (!j || !j.leagues || !j.leagues.length) return;
        LG = j; LGM = null;
        if (session && member && (tab === 'events' || tab === 'overview' || tab === 'checkouts')) render();
      }).catch(function () {});
    } catch (e) {}
  }
  function lgHideKey() { return 'ms_lghide_' + (session ? session.user.id : ''); }
  function lgHidden() { try { return JSON.parse(localStorage.getItem(lgHideKey()) || '[]'); } catch (e) { return []; } }
  function lgSetHidden(a) { try { localStorage.setItem(lgHideKey(), JSON.stringify(a)); } catch (e) {} }
  // усі етапи ліг, де зіграв власник кабінету (за канонічним ім'ям / аліасами)
  function lgMine() {
    if (!LG || !member) return [];
    var nm = siteName(member.player_name), key = nkey(nm);
    if (LGM && LGM.key === key) return LGM.list;
    var out = [];
    LG.leagues.forEach(function (L) {
      (L.events || []).forEach(function (e) {
        var me = null;
        (e.players || []).forEach(function (p) { if (!me && (p.name === nm || nkey(p.name) === key)) me = p; });
        if (!me) return;
        var ets = e.ts || 0;
        if (!ets) (e.matches || []).forEach(function (m) { if (m.ts && (!ets || m.ts < ets)) ets = m.ts; });
        var dt = e.date; if (ets && (!dt || /1970$/.test(dt))) { var dd = new Date(ets * 1000); dt = ('0' + dd.getDate()).slice(-2) + '.' + ('0' + (dd.getMonth() + 1)).slice(-2) + '.' + dd.getFullYear(); }
        out.push({ id: 'lg:' + e.tdid, tdid: e.tdid, league: L.title, title: e.title, ts: ets, date: dt, completed: !!e.completed, p: me, ev: e, n: e.n });
      });
    });
    out.sort(function (a, b) { return b.ts - a.ts; });
    LGM = { key: key, list: out }; return out;
  }
  function lgVisible(all) {
    var h = lgHidden();
    return lgMine().filter(function (x) { return (all || h.indexOf(x.id) < 0) && (!lgDone || x.completed); });
  }
  function lgYear(x) { return x.ts ? new Date(x.ts * 1000).getFullYear() : yearUa(x.date); }
  function lgPlace(x) {
    var pl = x.p.place;
    if (!pl) return x.completed ? '—' : 'триває';
    var m = pl === 1 ? '🥇 ' : pl === 2 ? '🥈 ' : pl === 3 ? '🥉 ' : '';
    return m + pl + ' місце' + (x.completed ? '' : ' · проміжне');
  }
  function lgTitle(x) { var t = x.title || ''; return (x.league && t.toLowerCase().indexOf(String(x.league).toLowerCase().slice(0, 10)) < 0) ? x.league + ' · ' + t : t; }
  function lgList() {
    var all = lgMine();
    if (!all.length) return '';
    var list = lgVisible(), nHid = lgHidden().filter(function (id) { return all.some(function (x) { return x.id === id; }); }).length;
    var h = '<div class="ms-card"><div class="ms-row" style="justify-content:space-between"><b>🏅 Ліги Nakka</b><span class="ms-badge">авто</span></div>' +
      '<p class="sub" style="margin:4px 0 8px">Етапи ліг, де ви зіграли. Додаються самі. Натисніть на етап, щоб побачити свою статистику. 🙈 ховає запис тільки у вас.</p>' +
      '<div class="tr-mode" style="grid-template-columns:1fr 1fr;margin:0 0 8px"><button type="button" data-lgf="all" class="' + (lgDone ? '' : 'on') + '">Усі етапи</button><button type="button" data-lgf="done" class="' + (lgDone ? 'on' : '') + '">Лише завершені</button></div>';
    var shown = list.filter(function (x) { return year === 'all' || lgYear(x) === year; });
    h += shown.length ? shown.map(function (x) {
      var s = x.p;
      return '<div class="ms-item" style="cursor:pointer" data-lg="' + esc(x.id) + '"><div><b>' + esc(lgTitle(x)) + '</b> · ' + esc(x.date) + (x.completed ? '' : ' <span class="ms-badge">триває</span>') +
        '<small>' + esc(lgPlace(x)) + ' · сер. ' + s.avg + (s.match ? ' · матчі ' + s.winMatch + '/' + s.match : '') + (s.ton80 ? ' · 180: ' + s.ton80 : '') + '</small></div><button class="ms-x" data-lghide="' + esc(x.id) + '" type="button" title="Сховати цей етап">🙈</button></div>';
    }).join('') : '<p class="sub">За цей період етапів немає.</p>';
    if (nHid) h += '<p style="margin:10px 0 0"><button type="button" class="ms-btn sec sm" data-lgunhide="1">Показати сховані (' + nHid + ')</button></p>';
    return h + '</div>';
  }
  function lgModal(id) {
    var x = lgMine().filter(function (y) { return y.id === id; })[0]; if (!x) return;
    var s = x.p, key = nkey(s.name);
    var ms = (x.ev.matches || []).filter(function (m) { return nkey(m.a) === key || nkey(m.b) === key; }).sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); });
    var mw = 0;
    var rows = ms.map(function (m) {
      var me = nkey(m.a) === key, my = me ? m.sa : m.sb, op = me ? m.sb : m.sa, oppn = me ? m.b : m.a, a1 = me ? m.aa : m.ba, a2 = me ? m.ba : m.aa, win = my > op; if (win) mw++;
      return '<div class="ms-item"><span><b style="color:' + (win ? 'var(--green,#3fb950)' : my === op ? 'inherit' : 'var(--red,#f85149)') + '">' + my + ':' + op + '</b> · ' + esc(oppn) + '<small style="display:block;color:var(--muted)">' + esc(m.rd.replace(x.title, '').trim()) + ' · сер. ' + (a1 != null ? a1 : '—') + ' / ' + (a2 != null ? a2 : '—') + '</small></span></div>';
    }).join('');
    var legsTot = s.winLeg;
    var m = document.createElement('div'); m.className = 'ms-modal'; m.setAttribute('data-i18n-skip', '');
    m.innerHTML = '<div><b style="font-size:18px">' + esc(lgTitle(x)) + '</b><p class="sub" style="margin:2px 0 8px">' + esc(x.date) + ' · ' + esc(lgPlace(x)) + (x.n ? ' · учасників: ' + x.n : '') + (x.completed ? '' : ' · етап ще триває, дані проміжні') + '</p>' +
      '<div class="ms-stats">' + st(s.avg, 'середній') + st(s.match ? s.winMatch + ' / ' + s.match : '—', 'матчі виграно / зіграно') + st(legsTot || 0, 'виграно легів') + st(s.ton80 || 0, '180') + (s.ton00 != null ? st(s.ton00, '100+ (100–139)') + st((s.ton40 || 0) + (s.ton70 || 0), '140+ (140–179)') : '') +
      st(s.highOutCount || 0, 'закриттів 100+') + st(s.highOut || '—', 'найкраще закриття') + st(s.bestLeg > 8 ? s.bestLeg + ' дрот.' : '—', 'найкращий лег') + st(s.coPct != null ? s.coPct + '%' : '—', '% закриття') + '</div>' +
      (rows ? '<b style="display:block;margin:12px 0 4px">Матчі' + (ms.length ? ' (' + mw + ' з ' + ms.length + ' виграно)' : '') + '</b>' + rows : '<p class="sub">Окремих матчів немає в даних.</p>') +
      '<p><button type="button" class="ms-btn sec sm" data-close="1">Закрити</button></p></div>';
    m.addEventListener('click', function (e) { if (e.target === m || e.target.getAttribute('data-close')) m.remove(); });
    document.body.appendChild(m);
  }
  // динаміка середнього по всіх локальних іграх (ручні + ліги)
  var lgcMode = 'games', lgcSel = -1, LGP = [];
  function lgChart(ev, lgs) {
    var pts = [];
    ev.forEach(function (e) { if (e.avg_game != null) pts.push({ t: new Date(String(e.event_date).slice(0, 10) + 'T12:00:00').getTime(), a: Number(e.avg_game), n: e.title, src: 'm' }); });
    lgs.forEach(function (x) { pts.push({ t: x.ts * 1000, a: x.p.avg, n: lgTitle(x), src: 'l', pl: lgPlace(x) }); });
    if (pts.length < 2) return '';
    pts.sort(function (x, y) { return x.t - y.t; });
    var tot = pts.reduce(function (q, x) { return q + x.a; }, 0) / pts.length;
    // ковзне середнє по 5 ігор
    pts.forEach(function (x, i) { var w = pts.slice(Math.max(0, i - 4), i + 1); x.ma = w.reduce(function (q, y) { return q + y.a; }, 0) / w.length; });
    var series;
    if (lgcMode === 'months') {
      var by = {}; pts.forEach(function (x) { var d = new Date(x.t), k = d.getFullYear() * 12 + d.getMonth(); (by[k] = by[k] || []).push(x); });
      series = Object.keys(by).sort(function (x, y) { return x - y; }).map(function (k) { var g = by[k], d = new Date(g[0].t); return { t: g[0].t, a: g.reduce(function (q, y) { return q + y.a; }, 0) / g.length, n: ['січ', 'лют', 'бер', 'кві', 'тра', 'чер', 'лип', 'сер', 'вер', 'жов', 'лис', 'гру'][d.getMonth()] + ' ' + d.getFullYear() + ': ' + g.length + ' ігор', src: 'mo' }; });
    } else series = pts;
    LGP = series;
    var W = 320, H = 150, L = 30, R = 8, T = 10, B = 22, ys = series.map(function (x) { return x.a; });
    var mn = Math.floor(Math.min.apply(null, ys) - 1), mx = Math.ceil(Math.max.apply(null, ys) + 1), sp = mx - mn || 1;
    function X(i) { return L + (series.length > 1 ? i * (W - L - R) / (series.length - 1) : (W - L - R) / 2); }
    function Y(v) { return T + (mx - v) / sp * (H - T - B); }
    var g = '';
    for (var k = 0; k <= 3; k++) { var v = mn + sp * k / 3; g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" stroke="currentColor" stroke-opacity=".12"/><text x="' + (L - 4) + '" y="' + (Y(v) + 3).toFixed(1) + '" text-anchor="end" font-size="9" fill="currentColor" fill-opacity=".6">' + v.toFixed(1) + '</text>'; }
    // підписи осі X: рік/місяць
    var lastLab = ''; series.forEach(function (x, i) { var d = new Date(x.t), lab = d.getFullYear() + '.' + ('0' + (d.getMonth() + 1)).slice(-2); if (lab !== lastLab && (series.length < 14 || d.getMonth() % 3 === 0 || i === 0) && i % Math.max(1, Math.round(series.length / 6)) === 0) { g += '<text x="' + X(i).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="9" fill="currentColor" fill-opacity=".6">' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + String(d.getFullYear()).slice(2) + '</text>'; lastLab = lab; } });
    g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(tot).toFixed(1) + '" y2="' + Y(tot).toFixed(1) + '" stroke="#8b9" stroke-dasharray="4 3" stroke-width="1"/>';
    var line = series.map(function (x, i) { return X(i).toFixed(1) + ',' + Y(lgcMode === 'months' ? x.a : x.ma).toFixed(1); }).join(' ');
    g += '<polyline fill="none" stroke="var(--gold,#d4af37)" stroke-width="2.2" points="' + line + '"/>';
    series.forEach(function (x, i) { g += '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(x.a).toFixed(1) + '" r="' + (i === lgcSel ? 5 : 3) + '" fill="' + (x.src === 'l' ? '#4aa3ff' : x.src === 'm' ? '#ff9f43' : 'var(--gold,#d4af37)') + '" fill-opacity="' + (lgcMode === 'months' ? 1 : .85) + '"/><circle data-lgpt="' + i + '" cx="' + X(i).toFixed(1) + '" cy="' + Y(x.a).toFixed(1) + '" r="11" fill="transparent" style="cursor:pointer"/>'; });
    var sel = lgcSel >= 0 && series[lgcSel] ? series[lgcSel] : null;
    var info = sel ? '<b>' + sel.a.toFixed(2) + '</b> · ' + esc(sel.n) + (sel.src !== 'mo' ? ' · ' + new Date(sel.t).toLocaleDateString('uk-UA') : '') + (sel.pl ? ' · ' + esc(sel.pl) : '') : 'Торкніться точки, щоб побачити гру';
    var last5 = pts.slice(-5), prev5 = pts.slice(-10, -5), l5 = last5.reduce(function (q, y) { return q + y.a; }, 0) / last5.length;
    var trend = prev5.length ? (l5 - prev5.reduce(function (q, y) { return q + y.a; }, 0) / prev5.length) : null;
    var bestG = pts.reduce(function (q, y) { return y.a > q.a ? y : q; }, pts[0]);
    return '<div style="margin-top:12px"><div class="ms-row" style="justify-content:space-between"><b style="font-size:14px">📈 Динаміка середнього</b></div>' +
      '<div class="tr-mode" style="grid-template-columns:1fr 1fr;margin:6px 0"><button type="button" data-lgc="games" class="' + (lgcMode === 'games' ? 'on' : '') + '">По іграх</button><button type="button" data-lgc="months" class="' + (lgcMode === 'months' ? 'on' : '') + '">По місяцях</button></div>' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;color:inherit" role="img" aria-label="Динаміка середнього">' + g + '</svg>' +
      '<p class="sub" style="margin:2px 0 6px;min-height:20px">' + info + '</p>' +
      '<p class="sub" style="margin:0">' + (lgcMode === 'games' ? 'Лінія: ковзне середнє за 5 ігор · ' : 'Лінія: середній за місяць · ') + 'пунктир: середній за період ' + tot.toFixed(2) + '<br><span style="color:#4aa3ff">●</span> ліги · <span style="color:#ff9f43">●</span> ваші записи</p>' +
      '<div class="ms-stats" style="margin-top:8px">' + st(l5.toFixed(2), 'останні 5 ігор') + st(trend == null ? '—' : (trend >= 0 ? '▲ +' : '▼ ') + trend.toFixed(2), 'до попередніх 5') + st(bestG.a.toFixed(2), 'найкраща гра · ' + new Date(bestG.t).toLocaleDateString('uk-UA')) + st(pts.length, 'ігор у графіку') + '</div></div>';
  }

  // ---------- Огляд ----------
  function yearsAvail() {
    var s = {}; s[new Date().getFullYear()] = 1;
    COS().forEach(function (c) { s[yearOf(c.achieved_at)] = 1; });
    D.events.forEach(function (e) { s[yearOf(e.event_date)] = 1; });
    try { lgVisible().forEach(function (x) { s[lgYear(x)] = 1; }); } catch (e) {}
    D.skills.forEach(function (k) { s[yearOf(k.done_at || k.created_at)] = 1; });
    return Object.keys(s).map(Number).sort(function (a, b) { return b - a; });
  }
  var siteRetry = 0;
  function yearUa(d) { return Number(String(d || '').slice(-4)); }
  function nkey(n) {
    return String(n || '').toLowerCase().replace(/[ʼ'’`]/g, '').replace(/ё/g, 'е').replace(/[єе]/g, 'е').replace(/[иіїы]/g, 'и').replace(/[^a-zа-я ]/g, '').split(/\s+/).filter(Boolean).sort().join(' ');
  }
  function siteName(raw) {
    var al = window.__nameAliases || {}, n = String(raw || '').trim().replace(/\s+/g, ' ');
    if (al[n]) n = al[n];
    var pool = [];
    try { pool = (nakkaPlayerStats || []).map(function (r) { return r.name; }); } catch (e) {}
    if (pool.indexOf(n) >= 0) return n;
    var k = nkey(n), hit = null;
    // порівняння без урахування регістру, є/е, і/и, порядку слів
    pool.concat((typeof leaderboard !== 'undefined' ? leaderboard : []).map(function (p) { return p.name; })).forEach(function (x) { if (!hit && nkey(x) === k) hit = x; });
    if (!hit && al) Object.keys(al).forEach(function (a) { if (!hit && nkey(a) === k) hit = al[a]; });
    return hit || n;
  }
  function siteBlock() {
    var name = siteName(member && member.player_name), ready = typeof nakkaPlayerStats !== 'undefined' && nakkaPlayerStats && nakkaPlayerStats.length;
    var head = '<div class="ms-src site"><div class="ms-srch"><b>🏛 Всеукраїнські турніри</b><span class="ms-badge">авто · основний сайт</span></div>' +
      '<p class="sub" style="margin:2px 0 10px">Створюється автоматично з протоколів ВФД та Nakka: Чемпіонати й Кубки України' + ((document.getElementById('global-toggle-udl') || {}).checked ? ' та УДЛ/ЗУДЛ (перемикач УДЛ увімкнено)' : '') + '. Ви цю статистику не редагуєте.</p>';
    if (!ready) {
      if (siteRetry++ < 12) setTimeout(function () { if (tab === 'overview' && session && member) render(); }, 1000);
      return head + '<p class="sub">Завантажуємо дані сайту…</p></div>';
    }
    var gt = document.getElementById('global-toggle-udl'), withUdl = !!(gt && gt.checked);
    var rows = nakkaPlayerStats.filter(function (r) { return r.name === name && (withUdl || !r.isUDL) && (year === 'all' || yearUa(r.date) === year); });
    var inLists = (typeof leaderboard !== 'undefined' && (leaderboard.some(function (p) { return p.name === name; }) || (typeof leaderboardWomen !== 'undefined' && leaderboardWomen.some(function (p) { return p.name === name; }))));
    var rating = null;
    [typeof currentRatingMen !== 'undefined' ? currentRatingMen : null, typeof currentRatingWomen !== 'undefined' ? currentRatingWomen : null].forEach(function (cr) {
      if (cr && cr.rows) cr.rows.forEach(function (r) { if (r.name === name) rating = r; });
    });
    var profBtn = '<p style="margin:12px 0 0"><button type="button" class="ms-btn sec sm" data-prof="1">Повний профіль на сайті ›</button></p>';
    var hasProfile = inLists || !!rating || nakkaPlayerStats.some(function (r) { return r.name === name; }) ||
      (typeof playerBios !== 'undefined' && playerBios && !!playerBios[name]) || (typeof curatedPlayerNames !== 'undefined' && curatedPlayerNames && curatedPlayerNames.indexOf(name) >= 0);
    if (!rows.length && !rating && !inLists) {
      if (hasProfile) return head + '<p class="sub">Ваш профіль на сайті існує, але даних про Чемпіонати й Кубки України поки немає. Вони з\'являться тут автоматично після участі у всеукраїнських турнірах ВФД. Решту історії дивіться в повному профілі.</p>' + profBtn + '</div>';
      return head + '<p class="sub">Профіль «' + esc(name) + '» на основному сайті поки не знайдено. Він з\'явиться після участі в турнірах ВФД, або перевірте, що ім\'я в списку власників тур-карти збігається з іменем на сайті.</p></div>';
    }
    var sum = function (f) { return rows.reduce(function (a, r) { return a + (r[f] || 0); }, 0); };
    var cells = [];
    if (rating) cells.push(st(rating.rank + ' місце', 'у поточному рейтингу'), st(rating.total, 'балів рейтингу'));
    if (rows.length) {
      var avgs = rows.map(function (r) { return r.avg || 0; });
      var legsB = rows.filter(function (r) { return r.bestLeg > 8; }).map(function (r) { return r.bestLeg; });
      var mt = sum('match'), mw = sum('winMatch');
      cells.push(st(rows.length, withUdl ? 'турнірів (з УДЛ) із даними Nakka' : 'турнірів із даними Nakka'), st((avgs.reduce(function (a, b) { return a + b; }, 0) / rows.length).toFixed(2), 'середній по турнірах'), st(Math.max.apply(null, avgs).toFixed(2), 'найкращий середній'),
        st(mt ? mw + ' / ' + mt : '—', 'матчів виграно / зіграно'), st(sum('ton80'), '180'), st(sum('highOutCount'), 'закриттів 100+'),
        st(Math.max.apply(null, rows.map(function (r) { return r.highOut || 0; })) || '—', 'найкраще закриття'), st(legsB.length ? Math.min.apply(null, legsB) + ' дрот.' : '—', 'найкращий лег'));
    }
    // місця на етапах Кубку України
    var g = 0, sl = 0, br = 0;
    if (year === 'all' && typeof leaderboard !== 'undefined') {
      var e = leaderboard.filter(function (p) { return p.name === name; })[0] || (typeof leaderboardWomen !== 'undefined' ? leaderboardWomen.filter(function (p) { return p.name === name; })[0] : null);
      if (e) { g = e.gold || 0; sl = e.silver || 0; br = e.bronze || 0; }
    } else if (typeof tournaments !== 'undefined') {
      tournaments.forEach(function (t) {
        if (t.isUDL || t.name !== 'Кубок України' || yearUa(t.date) !== year) return;
        [t.nakkaMedals || t.medals, t.nakkaMedalsWomen || t.medalsWomen].forEach(function (m) { if (!m) return; if (m.gold === name) g++; if (m.silver === name) sl++; if ((m.bronze || []).indexOf(name) >= 0) br++; });
      });
    }
    var medals = (g + sl + br) ? '<div class="ms-stat" style="grid-column:1/-1"><b>🥇 ' + g + ' · 🥈 ' + sl + ' · 🥉 ' + br + '</b><span>місця на етапах Кубку України</span></div>' : '';
    if (!cells.length && !medals) return head + '<p class="sub">За цей період немає даних про участь у всеукраїнських турнірах.</p>' + profBtn + '</div>';
    return head + '<div class="ms-stats">' + cells.join('') + medals + '</div>' + profBtn + '</div>';
  }
  function viewOverview() {
    var ys = yearsAvail();
    function inY(d) { return year === 'all' || yearOf(d) === year; }
    var ck = COS().filter(function (c) { return inY(c.achieved_at); });
    var ev = D.events.filter(function (e) { return inY(e.event_date); });
    var done = D.skills.filter(function (k) { return k.status === 'done' && k.done_at && inY(k.done_at); });
    var ckSite = ck.length;
    ck = ck.filter(function (c) { return c.auto !== 'site'; });   // локальна статистика: без закриттів із всеукраїнських турнірів
    var uniq = {}; ck.forEach(function (c) { uniq[c.value] = 1; });
    var lgs = lgVisible().filter(function (x) { return inY2(x); });
    var hasLeg = lgs.every(function (x) { return x.p.leg != null; }), has140 = lgs.every(function (x) { return x.p.ton40 != null; }), has100 = lgs.every(function (x) { return x.p.ton00 != null; });
    function inY2(x) { return year === 'all' || lgYear(x) === year; }
    var avgs = ev.map(function (e) { return e.avg_game; }).filter(function (x) { return x != null; }).map(Number).concat(lgs.map(function (x) { return x.p.avg; }));
    var avg = avgs.length ? (avgs.reduce(function (a, b) { return a + b; }, 0) / avgs.length).toFixed(2) : '—';
    var lp = 0, lw = 0, c180 = 0, c140 = 0, c100 = 0, best = null, hi = 0, mt = 0, mw = 0;
    ev.forEach(function (e) { mt += e.m || 0; mw += e.mw || 0; lp += e.legs_played || 0; lw += e.legs_won || 0; c180 += e.c180; c140 += e.c140; c100 += e.c100; (e.best_legs || []).forEach(function (b) { if (best == null || b < best) best = b; }); (e.checkouts100 || []).forEach(function (b) { if (b > hi) hi = b; }); });
    lgs.forEach(function (x) { var q = x.p; lw += q.winLeg || 0; if (q.leg != null) lp += q.leg; c180 += q.ton80 || 0; c140 += (q.ton40 || 0) + (q.ton70 || 0); c100 += q.ton00 || 0; mt += q.match || 0; mw += q.winMatch || 0; if (q.bestLeg > 8 && (best == null || q.bestLeg < best)) best = q.bestLeg; if ((q.highOut || 0) > hi) hi = q.highOut; });
    ck.forEach(function (c) { if (c.value > hi) hi = c.value; });
    var sel = '<select class="ms-in" id="ms-year" style="width:auto"><option value="all"' + (year === 'all' ? ' selected' : '') + '>За весь період</option>' + ys.map(function (y) { return '<option' + (y === year ? ' selected' : '') + '>' + y + '</option>'; }).join('') + '</select>';
    var h = '<div class="ms-row" style="justify-content:space-between;margin-bottom:6px"><b style="font-size:17px">' + (year === 'all' ? 'Моя статистика · весь період' : 'Моя статистика · ' + year) + '</b>' + sel + '</div>' +
      '<p class="sub" style="margin:0 0 12px">У вас три окремі статистики. Вони не змішуються: різні джерела даних.</p>';
    h += siteBlock();
    h += '<div class="ms-src local"><div class="ms-srch"><b>🏆 Локальні турніри та зустрічі</b><span class="ms-badge">вручну + турніри + ліги Nakka</span></div>' +
      '<p class="sub" style="margin:2px 0 10px">Усе, що ви граєте поза всеукраїнськими турнірами: ваші записи вручну, турніри в системі ВФД та етапи ліг Nakka (додаються самі). Рахується разом.</p><div class="ms-stats">' +
      st(ev.length + lgs.length, 'ігор / турнірів (' + ev.length + ' у журналі + ' + lgs.length + ' ліг)') + st(avg, 'середній за гру') + st(hasLeg && lp ? lw + ' / ' + lp : String(lw), hasLeg && lp ? 'леги виграно / зіграно' : 'легів виграно') + (mt ? st(mw + ' / ' + mt, 'матчі виграно / зіграно') : '') + st([c180].concat(has140 ? [c140] : []).concat(has100 ? [c100] : []).join(' · '), ['180'].concat(has140 ? ['140+'] : []).concat(has100 ? ['100+'] : []).join(' · ')) +
      st(ck.length, 'усіх закриттів') + st(hi || '—', 'найвище закриття') + st(best != null ? best + ' дрот.' : '—', 'найкращий лег') +
      st(done.length, 'опанованих навичок') + '</div>' +
      lgChart(ev, lgs) + '<p class="ms-row" style="margin:12px 0 0"><button type="button" class="ms-btn sec sm" data-t="events">Журнал ігор ›</button><button type="button" class="ms-btn sec sm" data-t="checkouts">Таблиця закриттів ›</button><button type="button" class="ms-btn sec sm" data-t="skills">Щоденник ›</button></p></div>';
    var tr = EXT.filter(function (x) { return x.overview; }).map(function (x) { return x.overview(year); }).join('');
    h += '<div class="ms-src train"><div class="ms-srch"><b>🎯 Тренування</b><span class="ms-badge">із тренувань у кабінеті</span></div>' +
      '<p class="sub" style="margin:2px 0 10px">Рахується з ваших тренувальних легів і вправ: 501DO, з тінню, 170+1, 60+10−1, сектор.</p>' + (tr || '<p class="sub">Ще немає тренувань за цей період.</p>') + '</div>';
    return h;
  }
  function st(v, l) { return '<div class="ms-stat"><b>' + esc(v) + '</b><span>' + esc(l) + '</span></div>'; }

  // ---------- Закриття ----------
  function viewCheckouts() {
    var cnt = {}, ys = yearsAvail(); function inY(d) { return year === 'all' || yearOf(d) === year; }
    var list = COS().filter(function (c) { return inY(c.achieved_at); }); list.forEach(function (c) { cnt[c.value] = (cnt[c.value] || 0) + 1; });
    var got = Object.keys(cnt).length, pct = Math.round(got / VALUES.length * 100), nAuto = list.filter(function (c) { return c.auto; }).length, nHid = hidden().length;
    var w = canWrite();
    var sel = '<select class="ms-in" id="ms-year" style="width:auto"><option value="all"' + (year === 'all' ? ' selected' : '') + '>Весь період</option>' + ys.map(function (y) { return '<option' + (y === year ? ' selected' : '') + '>' + y + '</option>'; }).join('') + '</select>';
    var h = '<div class="ms-card"><div class="ms-row" style="justify-content:space-between"><b>Таблиця закриттів · ' + (year === 'all' ? 'весь період' : year) + '</b>' + sel + '</div><p class="sub" style="margin:6px 0 4px">' + got + ' з ' + VALUES.length + ' · ' + pct + '%</p><div class="ms-bar"><div style="width:' + pct + '%"></div></div>';
    h += '<p class="sub" style="margin:8px 0">Крім ваших записів, сюди автоматично потрапляють закриття 100+ з «Ігор» та найкращі закриття з турнірів основного сайту' + (nAuto ? ' (зараз автоматичних: ' + nAuto + ')' : '') + '. Автоматичні записи можна сховати в режимі «Показує записи».</p>';
    h += '<p class="sub" style="margin:0 0 6px">Що робить натискання на число:</p><div class="tr-mode" style="grid-template-columns:1fr 1fr;margin:0 0 10px"><button type="button" data-cm="add" class="' + (checkMode === 'add' ? 'on' : '') + '">➕ Додає закриття</button><button type="button" data-cm="hist" class="' + (checkMode === 'hist' ? 'on' : '') + '">🕑 Показує записи</button></div>';
    if (checkMode === 'add' && w) h += '<label class="sub" style="margin:0 0 10px;display:flex;gap:6px;align-items:center">Дата закриття: <input type="date" id="ms-cdate" class="ms-in" style="width:auto" value="' + checkDate + '" max="' + today() + '"></label>';
    h += '<div class="ms-grid">' + VALUES.map(function (v) { return '<button type="button" class="ms-c' + (cnt[v] ? ' done' : '') + '" data-v="' + v + '">' + v + (cnt[v] ? '<i>' + cnt[v] + '</i>' : '') + '</button>'; }).join('') + '</div>';
    if (nHid) h += '<p style="margin:10px 0 0"><button type="button" class="ms-btn sec sm" data-cm="unhide">Показати сховані автоматичні (' + nHid + ')</button></p>';
    var rec = D.checkouts.slice().sort(function (x, y) { return x.achieved_at < y.achieved_at ? 1 : x.achieved_at > y.achieved_at ? -1 : (y.id - x.id); }).slice(0, 5);
    if (rec.length && w) h += '<div style="margin-top:14px"><b style="font-size:14px">Останні додані вручну</b>' + rec.map(function (c, i) { return '<div class="ms-item"><span><b>' + c.value + '</b> · ' + fmtDate(c.achieved_at) + '</span><button type="button" class="ms-btn sec sm" data-delev-co="' + c.id + '">↶ Скасувати</button></div>'; }).join('') + '</div>';
    if (!w) h += '<p class="sub">Режим перегляду: додавання недоступне без тур-карти поточного року.</p>';
    return h + '</div>';
  }
  function addCheckout(v) {
    var d = checkDate || today(); if (d > today()) d = today();
    var at = d === today() ? new Date().toISOString() : new Date(d + 'T12:00:00').toISOString();
    sb.from('checkouts').insert({ value: v, achieved_at: at }).select('id,value,achieved_at').single().then(function (r) {
      if (r.error) throw r.error;
      D.checkouts.unshift(r.data); render();
      toast('Закриття ' + v + ' додано', function () { delCheckout(r.data.id, true); });
    }).catch(fail);
  }
  function delCheckout(id, quiet) {
    sb.from('checkouts').delete().eq('id', id).then(function (r) {
      if (r.error) return fail(r.error);
      D.checkouts = D.checkouts.filter(function (c) { return c.id !== id; });
      render(); if (!quiet) toast('Видалено');
    });
  }
  function histModal(v) {
    var list = COS().filter(function (c) { return c.value === v && (year === 'all' || yearOf(c.achieved_at) === year); }).sort(function (a, b) { return a.achieved_at < b.achieved_at ? 1 : -1; });
    var m = document.createElement('div'); m.className = 'ms-modal'; m.setAttribute('data-i18n-skip', '');
    m.innerHTML = '<div><b style="font-size:18px">Закриття ' + v + '</b><p class="sub">' + (list.length ? 'Записів: ' + list.length : 'Ще не було') + '</p>' +
      list.map(function (c) { return '<div class="ms-item"><span>' + fmtDate(c.achieved_at) + (c.auto ? ' <small style="color:var(--muted)">· ' + (c.auto === 'site' ? '🏛 сайт: ' : c.auto === 'league' ? '🏅 ліга: ' : '🏆 ігри: ') + esc(c.label) + '</small>' : '') + '</span>' + (c.auto ? '<button class="ms-x" data-hide="' + esc(c.id) + '" type="button" title="Сховати автоматичний запис">🙈</button>' : (canWrite() ? '<button class="ms-x" data-del="' + c.id + '" type="button" title="Видалити це закриття">🗑</button>' : '')) + '</div>'; }).join('') +
      '<p><button type="button" class="ms-btn sec sm" data-close="1">Закрити</button></p></div>';
    m.addEventListener('click', function (e) {
      if (e.target === m || e.target.getAttribute('data-close')) m.remove();
      var d = e.target.getAttribute('data-del'); if (d) { m.remove(); delCheckout(Number(d)); }
      var hd = e.target.getAttribute('data-hide'); if (hd) { m.remove(); hideAuto(hd); }
    });
    document.body.appendChild(m);
  }

  // ---------- Ігри ----------
  var evEdit = null;
  function viewEvents() {
    var w = canWrite(), h = '';
    if (w) {
      var E = evEdit ? D.events.filter(function (x) { return x.id === evEdit; })[0] : null;
      function ev(k, d) { return E && E[k] != null ? esc(String(E[k])) : (d === undefined ? '' : d); }
      h += '<div class="ms-card"' + (E ? ' id="ms-evedit" style="border-color:var(--gold)"' : '') + '><b>' + (E ? '✏️ Редагувати запис' : 'Додати гру / турнір') + '</b><form id="ms-evf" class="ms-f" style="margin-top:10px">' +
        '<label>Дата<input class="ms-in" type="date" name="event_date" required value="' + (E ? String(E.event_date).slice(0, 10) : today()) + '"></label>' +
        '<label>Назва<input class="ms-in" name="title" required maxlength="120" placeholder="Напр. Локальний турнір" value="' + ev('title') + '"></label>' +
        '<label>Середній за турнір<input class="ms-in" name="avg_tournament" inputmode="decimal" value="' + ev('avg_tournament') + '"></label>' +
        '<label>Середній за гру<input class="ms-in" name="avg_game" inputmode="decimal" value="' + ev('avg_game') + '"></label>' +
        '<label>Леги зіграні<input class="ms-in" name="legs_played" inputmode="numeric" value="' + ev('legs_played') + '"></label>' +
        '<label>Леги виграні<input class="ms-in" name="legs_won" inputmode="numeric" value="' + ev('legs_won') + '"></label>' +
        '<label>180<input class="ms-in" name="c180" inputmode="numeric" value="' + ev('c180', '0') + '"></label>' +
        '<label>140+<input class="ms-in" name="c140" inputmode="numeric" value="' + ev('c140', '0') + '"></label>' +
        '<label>100+<input class="ms-in" name="c100" inputmode="numeric" value="' + ev('c100', '0') + '"></label>' +
        '<label>Закриття через булл (к-сть)<input class="ms-in" name="bull_checkouts" inputmode="numeric" value="' + ev('bull_checkouts', '0') + '"></label>' +
        '<label class="w">Закриття 100+ (значення через кому)<input class="ms-in" name="checkouts100" placeholder="напр. 120, 107" value="' + (E ? esc((E.checkouts100 || []).join(', ')) : '') + '"></label>' +
        '<label class="w">Найкращі леги (дротиків, через кому)<input class="ms-in" name="best_legs" placeholder="напр. 15, 18" value="' + (E ? esc((E.best_legs || []).join(', ')) : '') + '"></label>' +
        '<label class="w">Нотатки<input class="ms-in" name="notes" maxlength="500" value="' + ev('notes') + '"></label>' +
        '<div class="w ms-row"><button class="ms-btn" type="submit">' + (E ? 'Зберегти зміни' : 'Зберегти') + '</button>' + (E ? '<button class="ms-btn sec" type="button" data-evcancel="1">Скасувати</button>' : '') + '</div></form></div>';
    }
    var lall = lgMine(), items = [];
    D.events.forEach(function (e) { items.push({ t: new Date(String(e.event_date).slice(0, 10) + 'T12:00:00').getTime(), m: e }); });
    lgVisible().forEach(function (x) { items.push({ t: x.ts * 1000, l: x }); });
    items.sort(function (x, y) { return y.t - x.t; });
    var nHidL = lgHidden().filter(function (id) { return lall.some(function (x) { return x.id === id; }); }).length;
    h += '<div class="ms-card"><b>Журнал ігор</b>' + (window.__tour && window.__tour.any() ? '<p class="sub" style="margin:4px 0 8px">🎯 Турніри, зіграні в системі ВФД, додаються самі. Торкніться турніру, щоб побачити матчі.</p>' : '') + (lall.length ? '<p class="sub" style="margin:4px 0 8px">Ваші записи та етапи ліг Nakka (🏅, додаються самі) в одному списку. Торкніться етапу ліги, щоб побачити статистику. 🙈 ховає запис тільки у вас.</p><div class="tr-mode" style="grid-template-columns:1fr 1fr;margin:0 0 8px"><button type="button" data-lgf="all" class="' + (lgDone ? '' : 'on') + '">Усі етапи</button><button type="button" data-lgf="done" class="' + (lgDone ? 'on' : '') + '">Лише завершені ліги</button></div>' : '') +
      (items.length ? items.map(function (it) {
        if (it.l) {
          var x = it.l, q = x.p;
          return '<div class="ms-item" style="cursor:pointer" data-lg="' + esc(x.id) + '"><div><b>🏅 ' + esc(lgTitle(x)) + '</b> · ' + esc(x.date) + (x.completed ? '' : ' <span class="ms-badge">триває</span>') +
            '<small>' + esc(lgPlace(x)) + ' · сер. ' + q.avg + (q.match ? ' · матчі ' + q.winMatch + '/' + q.match : '') + (q.ton80 ? ' · 180: ' + q.ton80 : '') + '</small></div><button class="ms-x" data-lghide="' + esc(x.id) + '" type="button" title="Сховати цей етап">🙈</button></div>';
        }
        var e = it.m; if (e.tour) return window.__tour.item(e);
        return '<div class="ms-item"><div><b>' + esc(e.title) + '</b> · ' + fmtDate(e.event_date) + '<small>' +
          [e.avg_game != null ? 'сер. гра ' + e.avg_game : '', e.avg_tournament != null ? 'сер. турнір ' + e.avg_tournament : '', e.legs_played != null ? 'леги ' + (e.legs_won || 0) + '/' + e.legs_played : '',
          '180: ' + e.c180 + ' · 140+: ' + e.c140 + ' · 100+: ' + e.c100, (e.checkouts100 || []).length ? 'закриття 100+: ' + e.checkouts100.join(', ') : '', e.bull_checkouts ? 'булл: ' + e.bull_checkouts : '', (e.best_legs || []).length ? 'найкращі леги: ' + e.best_legs.join(', ') : '', e.notes || ''].filter(Boolean).map(esc).join(' · ') + '</small></div>' +
          (w ? '<button class="ms-x" data-evedit="' + e.id + '" type="button" title="Редагувати цей запис">✏️</button><button class="ms-x" data-delev="' + e.id + '" type="button" title="Видалити цей запис">🗑</button>' : '') + '</div>';
      }).join('') : '<p class="sub">Поки порожньо.</p>') +
      (nHidL ? '<p style="margin:10px 0 0"><button type="button" class="ms-btn sec sm" data-lgunhide="1">Показати сховані етапи ліг (' + nHidL + ')</button></p>' : '') + (window.__tour ? window.__tour.foot() : '') + '</div>';
    return h;
  }
  function saveEvent(form) {
    var f = form.elements;
    var row = { event_date: f.event_date.value, title: f.title.value.trim(), avg_tournament: num(f.avg_tournament.value), avg_game: num(f.avg_game.value),
      legs_played: f.legs_played.value === '' ? null : int0(f.legs_played.value), legs_won: f.legs_won.value === '' ? null : int0(f.legs_won.value),
      c180: int0(f.c180.value), c140: int0(f.c140.value), c100: int0(f.c100.value), bull_checkouts: int0(f.bull_checkouts.value),
      checkouts100: nums(f.checkouts100.value), best_legs: nums(f.best_legs.value), notes: f.notes.value.trim() || null };
    if (!row.title) return;
    if (evEdit) {
      var eid = evEdit;
      return sb.from('local_events').update(row).eq('id', eid).select('*').single().then(function (r) {
        if (r.error) throw r.error;
        D.events = D.events.map(function (x) { return x.id === eid ? r.data : x; }); D.events.sort(function (a, b) { return a.event_date < b.event_date ? 1 : -1; }); evEdit = null; render(); toast('Зміни збережено');
      }).catch(fail);
    }
    sb.from('local_events').insert(row).select('*').single().then(function (r) {
      if (r.error) throw r.error;
      D.events.unshift(r.data); D.events.sort(function (a, b) { return a.event_date < b.event_date ? 1 : -1; }); render(); toast('Збережено');
    }).catch(fail);
  }

  // ---------- Щоденник ----------
  function viewSkills() {
    var w = canWrite(), open = D.skills.filter(function (k) { return k.status === 'open'; }), done = D.skills.filter(function (k) { return k.status === 'done'; });
    var h = '';
    if (w) h += '<div class="ms-card"><b>Нова ціль / навичка / виправлення техніки</b><form id="ms-skf" style="margin-top:10px;display:grid;gap:8px"><input class="ms-in" name="title" required maxlength="140" placeholder="Що хочу опанувати?"><span class="sub" style="margin:-2px 0 0">Наприклад: стабільний вихід на D16</span><input class="ms-in" name="note" maxlength="500" placeholder="Нотатка (необов\'язково)"><div><button class="ms-btn" type="submit">Додати</button></div></form></div>';
    function it(k) {
      return '<div class="ms-item"><div>' + (k.status === 'done' ? '<span style="color:#2ecc71;font-weight:800">✓ </span>' : '') + '<b>' + esc(k.title) + '</b><small>' + (k.note ? esc(k.note) + '<br>' : '') + 'Додано ' + fmtDate(k.created_at) + (k.status === 'done' ? ' · опановано ' + fmtDate(k.done_at) : '') + (k.result ? '<br>Результат: ' + esc(k.result) : '') + '</small></div>' +
        (w ? '<div class="ms-row" style="flex:none;flex-wrap:nowrap">' + (k.status === 'open' ? '<button class="ms-btn ok sm" type="button" data-skdone="' + k.id + '">✓</button>' : '<button class="ms-btn sec sm" type="button" data-skopen="' + k.id + '">↺</button>') + '<button class="ms-x" type="button" data-skdel="' + k.id + '">✕</button></div>' : '') + '</div>';
    }
    h += '<div class="ms-card"><b>В роботі (' + open.length + ')</b>' + (open.map(it).join('') || '<p class="sub">Немає активних цілей.</p>') + '</div>';
    h += '<div class="ms-card"><b>Опановано (' + done.length + ')</b>' + (done.map(it).join('') || '<p class="sub">Поки нічого.</p>') + '</div>';
    return h;
  }
  function skillUpdate(id, patch) {
    sb.from('skills').update(patch).eq('id', id).select('*').single().then(function (r) {
      if (r.error) throw r.error;
      D.skills = D.skills.map(function (k) { return k.id === id ? r.data : k; }); render();
    }).catch(fail);
  }
  function doneModal(id) {
    var m = document.createElement('div'); m.className = 'ms-modal'; m.setAttribute('data-i18n-skip', '');
    m.innerHTML = '<div><b>Навичку опановано 🎉</b><p class="sub">Що вийшло? (необов\'язково)</p><input class="ms-in" id="ms-res" maxlength="300" placeholder="Результат"><p class="ms-row"><button type="button" class="ms-btn" data-ok="1">Зберегти</button><button type="button" class="ms-btn sec" data-close="1">Скасувати</button></p></div>';
    m.addEventListener('click', function (e) {
      if (e.target === m || e.target.getAttribute('data-close')) m.remove();
      if (e.target.getAttribute('data-ok')) { var v = m.querySelector('#ms-res').value.trim(); m.remove(); skillUpdate(id, { status: 'done', done_at: new Date().toISOString(), result: v || null }); }
    });
    document.body.appendChild(m);
  }

  // ---------- дії ----------
  // ---------- експорт в Excel (.xlsx без сторонніх бібліотек) ----------
  var XMIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  function crc32(buf) {
    var t = crc32.t; if (!t) { t = crc32.t = []; for (var n = 0; n < 256; n++) { var c0 = n; for (var k = 0; k < 8; k++) c0 = c0 & 1 ? 0xEDB88320 ^ (c0 >>> 1) : c0 >>> 1; t[n] = c0 >>> 0; } }
    var c = 0xFFFFFFFF; for (var i = 0; i < buf.length; i++) c = t[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function zipStore(files) {
    var enc = new TextEncoder(), parts = [], cd = [], off = 0;
    files.forEach(function (f) {
      var nm = enc.encode(f.name), data = enc.encode(f.text), crc = crc32(data), sz = data.length;
      var lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(12, 0x21, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, sz, true); lh.setUint32(22, sz, true); lh.setUint16(26, nm.length, true);
      parts.push(new Uint8Array(lh.buffer), nm, data);
      var ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(14, 0x21, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, sz, true); ch.setUint32(24, sz, true); ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
      cd.push(new Uint8Array(ch.buffer), nm); off += 30 + nm.length + sz;
    });
    var cdsize = 0; cd.forEach(function (x) { cdsize += x.length; });
    var end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cdsize, true); end.setUint32(16, off, true);
    return new Blob(parts.concat(cd, [new Uint8Array(end.buffer)]), { type: XMIME });
  }
  function xesc(v) { return String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function colL(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function sheetXml(rows) {
    var widths = []; rows.forEach(function (r) { r.forEach(function (v, i) { var l = v == null ? 0 : String(v).length; widths[i] = Math.min(60, Math.max(widths[i] || 8, l + 2)); }); });
    var x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>';
    widths.forEach(function (w, i) { x += '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; });
    x += '</cols><sheetData>';
    rows.forEach(function (r, ri) {
      x += '<row r="' + (ri + 1) + '">';
      r.forEach(function (v, ci) {
        if (v == null || v === '') return;
        var ref = colL(ci) + (ri + 1);
        if (typeof v === 'number' && isFinite(v) && ri > 0) x += '<c r="' + ref + '"><v>' + v + '</v></c>';
        else x += '<c r="' + ref + '" t="inlineStr"' + (ri === 0 ? ' s="1"' : '') + '><is><t xml:space="preserve">' + xesc(v) + '</t></is></c>';
      });
      x += '</row>';
    });
    return x + '</sheetData></worksheet>';
  }
  function buildXlsx(sheets) {
    var used = {};
    sheets.forEach(function (sh, i) { var n = String(sh.name).replace(/[\[\]:*?\/\\]/g, ' ').slice(0, 31) || ('Аркуш' + (i + 1)); while (used[n.toLowerCase()]) n = n.slice(0, 28) + '_' + i; used[n.toLowerCase()] = 1; sh._n = n; });
    var files = [];
    files.push({ name: '[Content_Types].xml', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map(function (_, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '</Types>' });
    files.push({ name: '_rels/.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' });
    files.push({ name: 'xl/workbook.xml', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + sheets.map(function (sh, i) { return '<sheet name="' + xesc(sh._n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets></workbook>' });
    files.push({ name: 'xl/_rels/workbook.xml.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map(function (_, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') + '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' });
    files.push({ name: 'xl/styles.xml', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>' });
    sheets.forEach(function (sh, i) { files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', text: sheetXml(sh.rows) }); });
    return zipStore(files);
  }
  function fd(s) { if (!s) return ''; var d = new Date(s); if (isNaN(d)) return String(s); return ('0' + d.getDate()).slice(-2) + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + d.getFullYear(); }
  function exportData() {
    try {
      var sheets = [];
      var ck = COS().sort(function (a, b) { return a.achieved_at < b.achieved_at ? 1 : -1; });
      sheets.push({ name: 'Закриття', rows: [['Дата', 'Закриття', 'Джерело']].concat(ck.map(function (c) { return [fd(c.achieved_at), c.value, c.auto === 'site' ? 'сайт: ' + c.label : c.auto === 'game' ? 'ігри: ' + c.label : 'вручну']; })) });
      sheets.push({ name: 'Ігри', rows: [['Дата', 'Назва', 'Середній за турнір', 'Середній за гру', 'Леги зіграні', 'Леги виграні', '180', '140+', '100+', 'Закриття 100+', 'Закриття через булл', 'Найкращі леги', 'Нотатки']].concat(D.events.map(function (e) { return [fd(e.event_date), e.title, e.avg_tournament, e.avg_game, e.legs_played, e.legs_won, e.c180, e.c140, e.c100, (e.checkouts100 || []).join(', '), e.bull_checkouts, (e.best_legs || []).join(', '), e.notes]; })) });
      sheets.push({ name: 'Щоденник', rows: [['Ціль / навичка', 'Нотатка', 'Статус', 'Додано', 'Опановано', 'Результат']].concat(D.skills.map(function (k) { return [k.title, k.note, k.status === 'done' ? 'опановано' : 'в роботі', fd(k.created_at), fd(k.done_at), k.result]; })) });
      EXT.forEach(function (x) { if (x.exportSheets) x.exportSheets().forEach(function (sh) { sheets.push(sh); }); });
      var blob = buildXlsx(sheets);
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'vfd-moi-dani-' + today() + '.xlsx'; a.style.display = 'none';
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      toast('Файл Excel сформовано');
    } catch (e) { fail(e); }
  }
  function wipe() {
    confirmModal({ title: 'Видалити всі дані?', text: 'З «Мого простору» буде видалено закриття, ігри, щоденник, відгуки та згоду. Цю дію неможливо скасувати.', check: 'Я розумію, що дані зникнуть назавжди', ok: 'Видалити все', danger: true, onOk: function () {
      sb.rpc('delete_my_data').then(function (r) { if (r.error) return fail(r.error); D = { checkouts: [], events: [], skills: [] }; PROF = null; window.__ms.reset(); needConsent = true; render(); toast('Дані видалено'); });
    } });
  }
  function logout() { confirmModal({ title: 'Вийти з акаунта?', text: 'Щоб повернутись у «Мій простір», доведеться увійти знову за поштою.', ok: 'Вийти', onOk: function () { sb.auth.signOut(); } }); }

  sec.addEventListener('click', function (e) {
    var t = e.target;
    var b = t.closest('[data-prof],[data-t],[data-a],[data-v],[data-cm],[data-delev-co],[data-evedit],[data-evcancel],[data-delev],[data-lgpt],[data-lgc],[data-lg],[data-lghide],[data-lgunhide],[data-lgf],[data-skdone],[data-skopen],[data-skdel]'); if (!b) return;
    if (b.hasAttribute('data-lgc')) { lgcMode = b.getAttribute('data-lgc'); lgcSel = -1; render(); }
    else if (b.hasAttribute('data-lgpt')) { var pi = Number(b.getAttribute('data-lgpt')); lgcSel = lgcSel === pi ? -1 : pi; var sy = window.scrollY; render(); window.scrollTo(0, sy); }
    else if (b.hasAttribute('data-lghide')) { var lid = b.getAttribute('data-lghide'); var lh = lgHidden(); if (lh.indexOf(lid) < 0) lh.push(lid); lgSetHidden(lh); LGM = null; render(); toast('Сховано. Повернути можна кнопкою «Показати сховані»', function () { lgSetHidden(lgHidden().filter(function (z) { return z !== lid; })); render(); }); }
    else if (b.hasAttribute('data-lgunhide')) { lgSetHidden([]); render(); }
    else if (b.hasAttribute('data-lgf')) { lgDone = b.getAttribute('data-lgf') === 'done'; try { localStorage.setItem('ms_lgdone', lgDone ? '1' : '0'); } catch (x) {} render(); }
    else if (b.hasAttribute('data-lg')) lgModal(b.getAttribute('data-lg'));
    else if (b.hasAttribute('data-prof')) { if (typeof openPlayerProfile === 'function') openPlayerProfile(siteName(member.player_name)); }
    else if (b.hasAttribute('data-t')) { tab = b.getAttribute('data-t'); evEdit = null; window.scrollTo(0, 0); render(); }
    else if (b.hasAttribute('data-evedit')) { evEdit = Number(b.getAttribute('data-evedit')); render(); window.scrollTo(0, 0); var ee = document.getElementById('ms-evedit'); if (ee && ee.scrollIntoView) ee.scrollIntoView({ block: 'start' }); }
    else if (b.hasAttribute('data-evcancel')) { evEdit = null; render(); }
    else if (b.hasAttribute('data-delev-co')) delCheckout(Number(b.getAttribute('data-delev-co')))
    else if (b.hasAttribute('data-cm')) { var cmv = b.getAttribute('data-cm'); if (cmv === 'unhide') { setHidden([]); render(); } else { checkMode = cmv; render(); } }
    else if (b.hasAttribute('data-v')) { var v = Number(b.getAttribute('data-v')); if (checkMode === 'hist' || !canWrite()) histModal(v); else addCheckout(v); }
    else if (b.hasAttribute('data-delev')) { if (confirm('Видалити запис?')) { var id = Number(b.getAttribute('data-delev')); sb.from('local_events').delete().eq('id', id).then(function (r) { if (r.error) return fail(r.error); D.events = D.events.filter(function (x) { return x.id !== id; }); render(); }); } }
    else if (b.hasAttribute('data-skdone')) doneModal(Number(b.getAttribute('data-skdone')));
    else if (b.hasAttribute('data-skopen')) skillUpdate(Number(b.getAttribute('data-skopen')), { status: 'open', done_at: null, result: null });
    else if (b.hasAttribute('data-skdel')) { if (confirm('Видалити?')) { var sid = Number(b.getAttribute('data-skdel')); sb.from('skills').delete().eq('id', sid).then(function (r) { if (r.error) return fail(r.error); D.skills = D.skills.filter(function (x) { return x.id !== sid; }); render(); }); } }
    else { var a = b.getAttribute('data-a'); if (a === 'install') { if (deferredInstall) { deferredInstall.prompt(); deferredInstall = null; } else installHelp(); } else if (a === 'logout') logout(); else if (a === 'export') exportData(); else if (a === 'wipe') wipe(); }
  });
  sec.addEventListener('change', function (e) { if (e.target.id === 'ms-year') { year = e.target.value === 'all' ? 'all' : Number(e.target.value); render(); } if (e.target.id === 'ms-cdate' && e.target.value) { checkDate = e.target.value; render(); } });
  sec.addEventListener('submit', function (e) {
    e.preventDefault();
    if (e.target.id === 'ms-pff') return saveProfile(e.target);
    if (e.target.id === 'ms-evf') saveEvent(e.target);
    if (e.target.id === 'ms-skf') { var f = e.target.elements; var title = f.title.value.trim(); if (!title) return; sb.from('skills').insert({ title: title, note: f.note.value.trim() || null }).select('*').single().then(function (r) { if (r.error) throw r.error; D.skills.unshift(r.data); render(); }).catch(fail); }
  });

  var EXT = window.__msExt || [];
  window.__ms = {
    sb: function () { return sb; }, canWrite: canWrite, render: render, esc: esc, toast: toast, fail: fail, el: sec,
    data: function () { return D; }, profile: function () { return PROF || {}; }, siteName: function () { return siteName(member && member.player_name); }, uid: function () { return session && session.user.id; },
    member: function () { return member; }, year: function () { return year; }, reset: function () { EXT.forEach(function (x) { x.reset && x.reset(); }); },
    setTab: function (t) { tab = t; render(); }
  };
  document.addEventListener('change', function (e) { if (e.target && e.target.id === 'global-toggle-udl' && session && member) { try { render(); } catch (x) {} } });
  init();
})();
