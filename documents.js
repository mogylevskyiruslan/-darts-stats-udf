/* ВФД · розділ «Документи»: документи із закритих папок Google Диска.
   Відвідувачі бачать лише те, що відкрив адміністратор. Права перевіряє сервер (Apps Script + Supabase), а не цей файл. */
(function () {
  'use strict';
  var DOCS_API = 'https://script.google.com/macros/s/AKfycbxZ2tOFof1QDHu9cS2rYCmcOQ4_B36lfVB_hd8Kn7npx91I4q65u6SySmQGJfkIn21IEA/exec';

  var sec = document.getElementById('documents'); if (!sec) return;
  var S = { items: [], by: {}, kids: {}, admin: false, loaded: 0, busy: false, err: '', open: {}, q: '', filter: 'all', asVisitor: false, confirm: null, saving: {} };
  var seq = 0, lastUid = null;

  // ---------- мова ----------
  var EN = {
    'Нормативні документи': 'Regulatory documents',
    'Офіційні документи федерації. Їх можна переглянути тут або скачати.': 'Official documents of the federation. View them here or download.',
    'Пошук документа…': 'Search documents…', 'Переглянути': 'View', 'Скачати': 'Download', 'Завантаження…': 'Loading…',
    'Документи скоро з\'являться.': 'Documents will appear soon.', 'Нічого не знайдено.': 'Nothing found.', 'Спробувати ще раз': 'Try again',
    'Не вдалося завантажити документи.': 'Could not load the documents.', 'Вхід для адміністраторів': 'Administrator sign-in',
    'Відкриваємо документ…': 'Opening the document…', 'Закрити': 'Close', 'Збільшити': 'Zoom in', 'Зменшити': 'Zoom out',
    'Не вдалося відкрити документ.': 'Could not open the document.', 'Скачуємо…': 'Downloading…', 'КБ': 'KB', 'МБ': 'MB'
  };
  function en() { return document.documentElement.getAttribute('lang') === 'en'; }
  function t(s) { return en() && EN[s] || s; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function plural(n) { var a = n % 10, b = n % 100; return a === 1 && b !== 11 ? 'документ' : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 'документи' : 'документів'; }
  function cnt(n) { return en() ? n + (n === 1 ? ' document' : ' documents') : n + ' ' + plural(n); }

  // ---------- стилі ----------
  var st = document.createElement('style');
  st.textContent = [
    '#documents{max-width:900px}#documents .section-sub{margin-bottom:18px}',
    '.dc-in{width:100%;background:var(--panel);border:1px solid var(--line);color:var(--cream);border-radius:10px;padding:12px 14px;font:16px Inter,sans-serif}',
    '.dc-in:focus-visible,#documents button:focus-visible,.dc-v button:focus-visible{outline:2px solid var(--gold);outline-offset:2px}',
    '.dc-adm{border:1px solid var(--gold);border-radius:12px;padding:12px 14px;margin-bottom:14px;background:var(--panel);font-size:14px;line-height:1.45}',
    '.dc-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.dc-adm .dc-row{margin-top:10px}',
    '.dc-b{border:1px solid var(--line);background:var(--panel-2);color:var(--cream);border-radius:9px;padding:9px 13px;min-height:40px;font:600 13px Inter,sans-serif;cursor:pointer}',
    '.dc-b.on,.dc-b.main{background:var(--gold);border-color:var(--gold);color:#101535}.dc-b[disabled]{opacity:.5;cursor:default}',
    '.dc-list{margin-top:14px;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--panel)}',
    '.dc-f{display:flex;align-items:center;gap:8px;border-top:1px solid var(--line)}.dc-list>.dc-f:first-child,.dc-list>.dc-d:first-child{border-top:0}',
    '.dc-fb{flex:1;min-width:0;display:flex;align-items:center;gap:10px;background:none;border:0;color:var(--cream);text-align:left;padding:14px;font:700 15px Inter,sans-serif;cursor:pointer}',
    '.dc-fb i{flex:none;font-style:normal;color:var(--gold);transition:transform .15s}.dc-fb[aria-expanded=true] i{transform:rotate(90deg)}',
    '.dc-fb span{min-width:0;overflow-wrap:anywhere}.dc-fb small{display:block;color:var(--muted);font-weight:500;font-size:12px;margin-top:2px}',
    '.dc-f .dc-b{flex:none;margin-right:12px}',
    '.dc-d{border-top:1px solid var(--line);padding:12px 14px;display:flex;gap:10px 12px;align-items:center;flex-wrap:wrap}',
    '.dc-t{flex:none;width:42px;padding:6px 0;border-radius:7px;text-align:center;font:800 10px Inter,sans-serif;color:#fff;background:#5a6390}',
    '.dc-t.pdf{background:#c0392b}.dc-t.document{background:#2b5cc4}.dc-t.spreadsheet{background:#1f7a48}.dc-t.presentation{background:#b8560f}.dc-t.image{background:#7a3fa8}',
    '.dc-n{flex:1 1 220px;min-width:0;overflow-wrap:anywhere;font-size:15px;line-height:1.35}.dc-n small{display:block;color:var(--muted);font-size:12px;margin-top:3px}',
    '.dc-sw{display:inline-flex;align-items:center;gap:8px;background:none;border:0;color:var(--muted);font:600 13px Inter,sans-serif;cursor:pointer;padding:9px 0;min-width:118px;min-height:40px}',
    '.dc-sw i{flex:none;width:38px;height:22px;border-radius:11px;background:var(--line);position:relative;transition:background .15s}.dc-sw i:after{content:"";position:absolute;left:3px;top:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:left .15s}',
    '.dc-sw[aria-checked=true]{color:var(--cream)}.dc-sw[aria-checked=true] i{background:#2e8b57}.dc-sw[aria-checked=true] i:after{left:19px}.dc-sw[disabled]{opacity:.5}',
    '.dc-msg{padding:26px 14px;text-align:center;color:var(--muted);font-size:14px}.dc-login{display:inline-block;margin-top:18px;background:none;border:0;padding:8px 0;color:var(--muted);font:500 12px Inter,sans-serif;text-decoration:underline;cursor:pointer}',
    '.dc-v{position:fixed;inset:0;z-index:100000;background:#2a2d3a;display:flex;flex-direction:column}',
    '.dc-vh{display:flex;align-items:center;gap:6px;padding:8px 10px;padding-top:calc(8px + env(safe-area-inset-top));background:#101535;color:#fff}.dc-vh b{flex:1;min-width:0;font:600 14px Inter,sans-serif;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.dc-vh button{flex:none;min-width:42px;height:42px;border:1px solid #3a4684;border-radius:9px;background:#1a2250;color:#fff;font:600 14px Inter,sans-serif;cursor:pointer;padding:0 10px}',
    '.dc-vb{flex:1;overflow:auto;-webkit-overflow-scrolling:touch;padding:10px}.dc-vb .dc-msg{color:#e6e9f7;padding-top:70px}',
    '.dc-p{margin:0 auto 10px;background:#fff;box-shadow:0 1px 6px rgba(0,0,0,.4)}.dc-p canvas{display:block;width:100%;height:100%}.dc-vb img{display:block;margin:0 auto;max-width:100%}',
    '@media(max-width:560px){#documents{padding-left:14px;padding-right:14px}.dc-n{flex-basis:calc(100% - 60px)}.dc-d>.dc-b{flex:1}.dc-f .dc-b{padding:8px 10px;font-size:12px}.dc-sw{flex:1 0 100%}}'
  ].join('');
  document.head.appendChild(st);

  // ---------- звернення до сервера ----------
  function sb() { return window.__ms && window.__ms.sb && window.__ms.sb(); }
  function session() {
    var c = sb(); if (!c) return Promise.resolve(null);
    return c.auth.getSession().then(function (r) { return r.data && r.data.session || null; }, function () { return null; });
  }
  function api(body) {
    return session().then(function (s) {
      if (s) body.token = s.access_token;
      return fetch(DOCS_API, { method: 'POST', body: JSON.stringify(body), redirect: 'follow' });   // text/plain: без preflight
    }).then(function (r) { return r.json(); }).then(function (j) { if (!j || !j.ok) { var e = new Error(j && j.error || ''); e.shown = true; throw e; } return j; });
  }
  function toast(m, undo) { if (window.__ms && window.__ms.toast) window.__ms.toast(m, undo); }

  function load(fresh) {
    if (!DOCS_API) { render(); return Promise.resolve(); }
    var my = ++seq; S.busy = true; S.err = ''; render();
    return api({ action: 'list', fresh: !!fresh }).then(function (j) {
      if (my !== seq) return;
      S.busy = false; S.loaded = Date.now(); S.admin = j.admin === true; S.items = j.items || []; S.by = {}; S.kids = {};
      S.items.forEach(function (x) { S.by[x.id] = x; });
      S.items.forEach(function (x) { var p = x.parent || ''; (S.kids[p] = S.kids[p] || []).push(x); });
      Object.keys(S.kids).forEach(function (k) {
        if (k === '') return;                                         // кореневі папки: у заданому порядку
        S.kids[k].sort(function (a, b) { return (b.folder ? 1 : 0) - (a.folder ? 1 : 0) || a.name.localeCompare(b.name, 'uk', { numeric: true }); });
      });
      render();
    }, function (e) { if (my !== seq) return; S.busy = false; S.err = e.shown && e.message && !en() ? e.message : t('Не вдалося завантажити документи.'); render(); });
  }

  // ---------- перелік ----------
  function adminView() { return S.admin && !S.asVisitor; }
  function shown(x) {
    if (!S.admin) return true;
    if (S.asVisitor) return x.visible && !x.big;
    return S.filter === 'all' || (S.filter === 'on') === !!x.visible;
  }
  function files(id, all) {
    var out = [], stack = [id], n = 0;
    while (stack.length && n++ < 20000) (S.kids[stack.pop()] || []).forEach(function (x) { if (x.folder) stack.push(x.id); else if (all || shown(x)) out.push(x); });
    return out;
  }
  function path(x) { var a = [], p = S.by[x.parent], n = 0; while (p && n++ < 50) { a.unshift(p.name); p = S.by[p.parent]; } return a.join(' › '); }
  function ext(x) {
    var m = /\.([a-z0-9]{2,4})$/i.exec(x.name);
    return m ? m[1].toUpperCase() : { pdf: 'PDF', document: 'DOC', spreadsheet: 'XLS', presentation: 'PPT', image: 'IMG' }[x.kind] || '···';
  }
  function meta(x, withPath) {
    var a = [], d = new Date(x.modified);
    if (withPath) a.push(path(x));
    if (!isNaN(d)) a.push(('0' + d.getDate()).slice(-2) + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + d.getFullYear());
    if (x.size) a.push(x.size < 1048576 ? Math.max(1, Math.round(x.size / 1024)) + ' ' + t('КБ') : (x.size / 1048576).toFixed(1).replace('.', en() ? '.' : ',') + ' ' + t('МБ'));
    return a.map(esc).join(' · ');
  }
  function rowDoc(x, lvl, withPath) {
    var h = '<div class="dc-d"' + (lvl ? ' style="padding-left:' + (14 + Math.min(lvl, 4) * 14) + 'px"' : '') + '><span class="dc-t ' + esc(x.kind) + '">' + esc(ext(x)) + '</span>' +
      '<div class="dc-n">' + esc(x.name.replace(/\.[a-z0-9]{2,4}$/i, '')) + '<small>' + meta(x, withPath) + '</small></div>';
    if (x.big) h += adminView() ? '<small style="color:#f5a35a">Понад 30 МБ: на сайті не відкриється</small>' : '';
    else h += (x.view ? '<button type="button" class="dc-b" data-dc="view" data-id="' + esc(x.id) + '">' + t('Переглянути') + '</button>' : '') +
      '<button type="button" class="dc-b" data-dc="get" data-id="' + esc(x.id) + '">' + t('Скачати') + '</button>';
    if (adminView()) h += '<button type="button" class="dc-sw" role="switch" aria-checked="' + !!x.visible + '" aria-label="Видимий для всіх: ' + esc(x.name) + '" data-dc="sw" data-id="' + esc(x.id) + '"' + (S.saving[x.id] ? ' disabled' : '') + '><i></i>' + (x.visible ? 'Видно всім' : 'Лише адміни') + '</button>';
    return h + '</div>';
  }
  function rowFolder(x, lvl) {
    var vis = files(x.id), n = vis.length, open = !!S.open[x.id], h, all = files(x.id, true), on = 0;
    if (!n && !(adminView() && S.filter === 'all')) return '';
    all.forEach(function (f) { if (f.visible) on++; });
    h = '<div class="dc-f"><button type="button" class="dc-fb" style="padding-left:' + (14 + Math.min(lvl, 4) * 14) + 'px" aria-expanded="' + open + '" data-dc="fold" data-id="' + esc(x.id) + '"><i>▸</i><span>' + esc(x.name) +
      '<small>' + (adminView() ? (all.length ? 'Видно всім: ' + on + ' з ' + all.length : 'Порожня папка') : cnt(n)) + '</small></span></button>';
    if (adminView() && all.length) h += '<button type="button" class="dc-b" data-dc="fsw" data-id="' + esc(x.id) + '" data-on="' + (on < all.length ? 1 : 0) + '">' + (on < all.length ? 'Показати всім' : 'Приховати') + '</button>';
    h += '</div>';
    if (S.confirm && S.confirm.id === x.id) {
      var c = S.confirm.ids.length;
      h += '<div class="dc-d" role="alertdialog" aria-label="Підтвердження"><div class="dc-n">' + (S.confirm.on ? 'Відкрити для всіх ' + c + ' ' + plural(c) + ' у цій папці, разом із вкладеними папками?' : 'Приховати від відвідувачів ' + c + ' ' + plural(c) + ' у цій папці?') +
        (S.confirm.on ? '<small>Документи, які додадуться пізніше, залишаться прихованими.</small>' : '') + '</div>' +
        '<button type="button" class="dc-b main" data-dc="yes">' + (S.confirm.on ? 'Так, відкрити' : 'Так, приховати') + '</button><button type="button" class="dc-b" data-dc="no">Скасувати</button></div>';
    }
    if (open) h += tree(x.id, lvl + 1);
    return h;
  }
  function tree(id, lvl) { return (S.kids[id] || []).map(function (x) { return x.folder ? rowFolder(x, lvl) : shown(x) ? rowDoc(x, lvl) : ''; }).join(''); }

  function listHtml() {
    if (!DOCS_API) return '<div class="dc-msg">' + t('Документи скоро з\'являться.') + '</div>';
    if (S.err) return '<div class="dc-msg">' + esc(S.err) + '<br><br><button type="button" class="dc-b" data-dc="reload">' + t('Спробувати ще раз') + '</button></div>';
    if (S.busy && !S.items.length || !S.loaded) return '<div class="dc-msg" role="status">' + t('Завантаження…') + '</div>';
    var h, q = S.q.trim().toLowerCase();
    if (q) {
      var w = q.split(/\s+/);
      h = S.items.filter(function (x) { if (x.folder || !shown(x)) return false; var s = (x.name + ' ' + path(x)).toLowerCase(); return w.every(function (k) { return s.indexOf(k) >= 0; }); }).map(function (x) { return rowDoc(x, 0, true); }).join('');
      return h ? '<div class="dc-list">' + h + '</div>' : '<div class="dc-msg">' + t('Нічого не знайдено.') + '</div>';
    }
    h = tree('', 0);
    return h ? '<div class="dc-list">' + h + '</div>' : '<div class="dc-msg">' + (adminView() ? 'Тут порожньо.' : t('Документи скоро з\'являться.')) + '</div>';
  }
  function adminHtml() {
    if (!S.admin) return '';
    if (S.asVisitor) return '<div class="dc-adm">Так розділ бачать відвідувачі.<div class="dc-row"><button type="button" class="dc-b main" data-dc="visitor">Повернутись до керування</button></div></div>';
    var all = S.items.filter(function (x) { return !x.folder; }), on = all.filter(function (x) { return x.visible; }).length;
    function fb(k, l) { return '<button type="button" class="dc-b' + (S.filter === k ? ' on' : '') + '" aria-pressed="' + (S.filter === k) + '" data-dc="flt" data-k="' + k + '">' + l + '</button>'; }
    return '<div class="dc-adm"><b>Ви адміністратор документів.</b> Нові файли з Диска бачать лише адміни, доки ви їх не відкриєте.' +
      '<div class="dc-row">' + fb('all', 'Усі ' + all.length) + fb('off', 'Приховані ' + (all.length - on)) + fb('on', 'Видно всім ' + on) + '</div>' +
      '<div class="dc-row"><button type="button" class="dc-b" data-dc="fresh"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? 'Оновлюємо…' : 'Оновити з Диска') + '</button><button type="button" class="dc-b" data-dc="visitor">Як бачать відвідувачі</button></div></div>';
  }
  function shell() {
    sec.innerHTML = '<h2>' + t('Нормативні документи') + '</h2><p class="section-sub">' + t('Офіційні документи федерації. Їх можна переглянути тут або скачати.') + '</p>' +
      '<div id="dc-adm"></div><input type="search" class="dc-in" id="dc-q" placeholder="' + esc(t('Пошук документа…')) + '" aria-label="' + esc(t('Пошук документа…')) + '" autocomplete="off"><div id="dc-l"></div><div id="dc-foot"></div>';
    sec.querySelector('#dc-q').value = S.q;
    sec.querySelector('#dc-q').addEventListener('input', function () { S.q = this.value; render(); });
  }
  function render() {
    var a = document.activeElement, key = a && a.getAttribute && sec.contains(a) && a.getAttribute('data-dc') ? [a.getAttribute('data-dc'), a.getAttribute('data-id')] : null;
    sec.querySelector('#dc-adm').innerHTML = adminHtml();
    sec.querySelector('#dc-l').innerHTML = listHtml();
    sec.querySelector('#dc-foot').innerHTML = DOCS_API && S.loaded && !S.admin && !lastUid ? '<button type="button" class="dc-login" data-dc="login">' + t('Вхід для адміністраторів') + '</button>' : '';
    if (key) Array.prototype.some.call(sec.querySelectorAll('[data-dc="' + key[0] + '"]'), function (b) { if (b.getAttribute('data-id') === key[1]) { b.focus({ preventScroll: true }); return true; } });
  }

  // ---------- відкрити / приховати ----------
  function setVisible(ids, on, silent) {
    var c = sb(); if (!c || !ids.length) return;
    ids.forEach(function (i) { S.saving[i] = 1; }); render();
    c.rpc('docs_set', { p_ids: ids, p_visible: on }).then(function (r) {
      ids.forEach(function (i) { delete S.saving[i]; });
      if (r.error) throw r.error;
      ids.forEach(function (i) { if (S.by[i]) S.by[i].visible = on; }); render();
      if (!silent) toast(on ? 'Відкрито для всіх: ' + ids.length + ' ' + plural(ids.length) : 'Приховано: ' + ids.length + ' ' + plural(ids.length), function () { setVisible(ids, !on, true); });
    }).then(null, function (e) { ids.forEach(function (i) { delete S.saving[i]; }); render(); toast('Не збережено: ' + (e && e.message || 'немає зв\'язку')); });
  }

  // ---------- файли ----------
  var mem = {}, memKeys = [];
  function getFile(x, mode) {
    var k = x.id + ':' + mode + ':' + x.modified;
    if (mem[k]) return mem[k];
    mem[k] = api({ action: 'file', id: x.id, mode: mode }).then(function (j) {
      var s = atob(j.data), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
      return { name: j.name, mime: j.mime, bytes: u };
    });
    memKeys.push(k); if (memKeys.length > 4) delete mem[memKeys.shift()];
    mem[k].catch(function () { delete mem[k]; });
    return mem[k];
  }
  function errText(e) { return e && e.shown && e.message && !en() ? e.message : t('Не вдалося відкрити документ.'); }
  function download(x, btn) {
    var old = btn && btn.textContent; if (btn) { btn.disabled = true; btn.textContent = t('Скачуємо…'); }
    if (window.__track) window.__track('act:doc_get');
    getFile(x, 'download').then(function (f) {
      var a = document.createElement('a'), u = URL.createObjectURL(new Blob([f.bytes], { type: f.mime === 'application/pdf' ? f.mime : 'application/octet-stream' }));
      a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
    }).catch(function (e) { toast(errText(e)); }).then(function () { if (btn) { btn.disabled = false; btn.textContent = old; } });
  }

  // ---------- перегляд ----------
  var V = null, pdfLib = null;
  function lib() {
    if (!pdfLib) { pdfLib = import('./pdf.min.mjs').then(function (m) { m.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', location.href).href; return m; }); pdfLib.catch(function () { pdfLib = null; }); }
    return pdfLib;
  }
  function close(fromPop) {
    if (!V) return; var v = V; V = null;
    if (v.io) v.io.disconnect(); if (v.task) v.task.destroy();
    v.el.remove(); document.documentElement.style.overflow = '';
    if (!fromPop && history.state && history.state.dcView) history.back();
    if (v.from && document.contains(v.from)) v.from.focus({ preventScroll: true });
  }
  window.addEventListener('popstate', function () { close(true); });
  document.addEventListener('keydown', function (e) {
    if (!V) return;
    if (e.key === 'Escape') { close(); return; }
    if (e.key === 'Tab') { var b = V.el.querySelectorAll('button:not([hidden])'), f = b[0], l = b[b.length - 1]; if (e.shiftKey && document.activeElement === f) { e.preventDefault(); l.focus(); } else if (!e.shiftKey && document.activeElement === l) { e.preventDefault(); f.focus(); } }
  });
  function view(x, from) {
    close(true);
    if (window.__track) window.__track('act:doc_view');
    var el = document.createElement('div'); el.className = 'dc-v'; el.setAttribute('data-i18n-skip', ''); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', x.name);
    el.innerHTML = '<div class="dc-vh"><b>' + esc(x.name) + '</b><button type="button" data-v="-" aria-label="' + t('Зменшити') + '" hidden>−</button><button type="button" data-v="+" aria-label="' + t('Збільшити') + '" hidden>+</button><button type="button" data-v="get" aria-label="' + t('Скачати') + '">⬇</button><button type="button" data-v="x" aria-label="' + t('Закрити') + '">✕</button></div><div class="dc-vb" tabindex="0"><div class="dc-msg" role="status">' + t('Відкриваємо документ…') + '</div></div>';
    document.body.appendChild(el); document.documentElement.style.overflow = 'hidden';
    var v = V = { el: el, body: el.querySelector('.dc-vb'), zoom: 1, from: from };
    try { history.pushState({ dcView: 1 }, '', location.href); } catch (e) { }
    el.querySelector('[data-v=x]').focus();
    el.querySelector('.dc-vh').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return; var k = b.getAttribute('data-v');
      if (k === 'x') close(); else if (k === 'get') download(x);
      else { var z = Math.min(4, Math.max(.5, v.zoom * (k === '+' ? 1.25 : .8))); if (z !== v.zoom) { v.zoom = z; layout(v); } }
    });
    function bad(e) { if (V === v) { console.error(e); v.body.innerHTML = '<div class="dc-msg">' + esc(errText(e)) + '</div>'; } }
    getFile(x, 'view').then(function (f) {
      if (V !== v) return;
      if (/^image\/(jpeg|png|gif|webp)$/.test(f.mime)) {
        var fr = new FileReader(); fr.onload = function () { if (V !== v) return; var im = new Image(); im.alt = x.name; im.src = fr.result; v.body.innerHTML = ''; v.body.appendChild(im); }; fr.readAsDataURL(new Blob([f.bytes], { type: f.mime })); return;
      }
      if (f.mime !== 'application/pdf') throw new Error('mime');
      return lib().then(function (L) {
        if (V !== v) return;
        v.task = L.getDocument({ data: f.bytes.slice(), isEvalSupported: false, enableXfa: false });
        return v.task.promise.then(function (doc) {
          v.doc = doc; v.pages = [];
          var all = []; for (var i = 1; i <= doc.numPages; i++) all.push(i <= 60 || doc.numPages <= 60 ? doc.getPage(i) : null);
          return Promise.all(all).then(function (ps) {
            if (V !== v) return;
            var d = ps[0].getViewport({ scale: 1 });
            v.pages = ps.map(function (p, n) { var q = p ? p.getViewport({ scale: 1 }) : d; return { n: n + 1, w: q.width, h: q.height }; });
            v.body.innerHTML = ''; v.pages.forEach(function (p) { p.el = document.createElement('div'); p.el.className = 'dc-p'; p.el._p = p; v.body.appendChild(p.el); });
            el.querySelector('[data-v="-"]').hidden = el.querySelector('[data-v="+"]').hidden = false;
            v.io = new IntersectionObserver(function (es) { es.forEach(function (en) { var p = en.target._p; p.on = en.isIntersecting; if (p.on) paint(v, p); else drop(p); }); }, { root: v.body, rootMargin: '100% 0px' });
            layout(v); v.pages.forEach(function (p) { v.io.observe(p.el); });
          });
        });
      });
    }).catch(bad);
  }
  function drop(p) { if (p.rt) { p.rt.cancel(); p.rt = null; } p.key = null; var c = p.el.querySelector('canvas'); if (c) { c.width = c.height = 0; c.remove(); } }
  function layout(v) {
    if (!v.pages) return;
    var W = Math.min(v.body.clientWidth - 20, 900), top = v.body.scrollHeight ? v.body.scrollTop / v.body.scrollHeight : 0;
    v.pages.forEach(function (p) { p.cw = Math.round(W * v.zoom); p.ch = Math.round(p.cw * p.h / p.w); p.el.style.width = p.cw + 'px'; p.el.style.height = p.ch + 'px'; });
    v.body.scrollTop = top * v.body.scrollHeight;
    v.pages.forEach(function (p) { if (p.on) paint(v, p); });
  }
  function paint(v, p) {
    var key = p.cw + 'x' + p.ch; if (p.key === key) return; if (p.rt) { p.rt.cancel(); p.rt = null; } p.key = key;
    v.doc.getPage(p.n).then(function (pg) {
      if (V !== v || p.key !== key) return;
      var s = p.cw / pg.getViewport({ scale: 1 }).width * Math.min(window.devicePixelRatio || 1, 2.5), vp = pg.getViewport({ scale: s }), over = Math.sqrt(vp.width * vp.height / 12e6);
      if (over > 1) vp = pg.getViewport({ scale: s / over });
      var c = document.createElement('canvas'); c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
      c.setAttribute('role', 'img'); c.setAttribute('aria-label', (en() ? 'Page ' : 'Сторінка ') + p.n);
      p.rt = pg.render({ canvasContext: c.getContext('2d'), viewport: vp });
      return p.rt.promise.then(function () { if (p.key !== key) return; p.rt = null; p.el.innerHTML = ''; p.el.appendChild(c); });
    }).catch(function (e) { if (!e || e.name !== 'RenderingCancelledException') { console.error(e); if (p.key === key) p.key = null; } });
  }
  var rz; window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { if (V) layout(V); }, 150); });

  // ---------- події ----------
  sec.addEventListener('click', function (e) {
    var b = e.target.closest('[data-dc]'); if (!b) return;
    var k = b.getAttribute('data-dc'), id = b.getAttribute('data-id'), x = S.by[id];
    if (k === 'fold') { S.open[id] = !S.open[id]; render(); }
    else if (k === 'view' && x) view(x, b);
    else if (k === 'get' && x) download(x, b);
    else if (k === 'sw' && x) setVisible([id], !x.visible);
    else if (k === 'fsw') { var on = b.getAttribute('data-on') === '1'; S.confirm = { id: id, on: on, ids: files(id, true).filter(function (f) { return !!f.visible !== on; }).map(function (f) { return f.id; }) }; render(); }
    else if (k === 'yes' && S.confirm) { var c = S.confirm; S.confirm = null; setVisible(c.ids, c.on); }
    else if (k === 'no') { S.confirm = null; render(); }
    else if (k === 'flt') { S.filter = b.getAttribute('data-k'); S.confirm = null; render(); }
    else if (k === 'visitor') { S.asVisitor = !S.asVisitor; S.confirm = null; render(); }
    else if (k === 'fresh') load(true);
    else if (k === 'reload') load();
    else if (k === 'login') { try { sessionStorage.setItem('dc_back', String(Date.now())); } catch (z) { } if (window.__betaShow) window.__betaShow('my-space'); }
  });
  document.addEventListener('langchange', function () { shell(); render(); });

  function visibleNow() { return !sec.classList.contains('beta-hide') && sec.offsetParent !== null; }
  function maybeLoad() { if (visibleNow() && !S.busy && (!S.loaded || Date.now() - S.loaded > 300000)) load(); }
  function onSession(s) {
    var uid = s && s.user && s.user.id || null, back = 0;
    if (uid !== lastUid) {
      lastUid = uid; seq++; S.busy = false; S.loaded = 0; S.items = []; S.by = {}; S.kids = {}; S.admin = false; S.asVisitor = false; S.filter = 'all'; S.confirm = null; mem = {}; memKeys = [];
      render(); maybeLoad();
    }
    if (!uid) return;
    try { back = Number(sessionStorage.getItem('dc_back')) || 0; sessionStorage.removeItem('dc_back'); } catch (z) { }
    if (back && Date.now() - back < 1800000) sb().rpc('is_docs_admin').then(function (r) { if (r && r.data === true) setTimeout(function () { if (window.__betaShow) window.__betaShow('documents'); }, 400); });
  }

  sec.setAttribute('data-i18n-skip', '');
  shell(); render();
  if (sb()) {
    sb().auth.onAuthStateChange(function (ev, s) { setTimeout(function () { onSession(s); }, 0); });
  }
  new MutationObserver(maybeLoad).observe(sec, { attributes: true, attributeFilter: ['class'] });
  session().then(function (s) { onSession(s); maybeLoad(); });
})();
