/* ВФД · «Мій простір» · відгуки: баги, ідеї, побажання + бейдж «Співавтор сайту» + панель адміністратора */
(function () {
  'use strict';
  var F = { rows: [], old: false, admin: false, all: [], top: [], topY: 'year', filter: 'new', kind: 'idea', draft: '', busy: false, loaded: false };
  var KINDS = [['bug', '🐞 Помилка'], ['idea', '💡 Ідея / функція'], ['other', '✍ Інше']];
  var ST = { 'new': ['Надіслано', '#8aa0ff'], seen: ['Переглянуто', '#f5c518'], planned: ['У плані', '#f5a35a'], done: ['Впроваджено 🏅', '#6fdc9a'], declined: ['Не плануємо', '#9aa0b8'] };
  var E;
  function MS() { return window.__ms; }
  function esc(s) { return MS().esc(s); }
  function fmt(iso) { try { var d = new Date(iso); return ('0' + d.getDate()).slice(-2) + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + d.getFullYear(); } catch (e) { return ''; } }
  function kindLabel(k) { for (var i = 0; i < KINDS.length; i++) if (KINDS[i][0] === k) return KINDS[i][1]; return k; }
  function chip(s) { var c = ST[s] || ST['new']; return '<span style="font:700 11px Inter,sans-serif;color:#101535;background:' + c[1] + ';border-radius:999px;padding:3px 9px;white-space:nowrap">' + c[0] + '</span>'; }
  function newCount() { return F.admin ? F.all.filter(function (r) { return r.status === 'new'; }).length : 0; }
  function setLabel() { if (E) E.label = '💬 Відгук' + (newCount() ? ' · ' + newCount() : ''); }

  // ---------- дані ----------
  function load() {
    var sb = MS().sb(); if (!sb) return Promise.resolve();
    return sb.from('feedback').select('*').order('created_at', { ascending: false }).limit(200).then(function (r) {
      if (r.error) { F.old = true; F.rows = []; return; }
      F.old = false; F.rows = r.data || [];
      return sb.rpc('is_feedback_admin').then(function (a) {
        F.admin = !!(a && !a.error && a.data);
        if (!F.admin) { F.all = []; return; }
        return adminLoad();
      });
    }).then(function () { F.loaded = true; setLabel(); }, function () { F.loaded = true; });
  }
  function adminLoad() {
    var sb = MS().sb(), y = new Date().getFullYear();
    return Promise.all([sb.rpc('feedback_admin_list'), sb.rpc('feedback_top', F.topY === 'all' ? {} : { p_year: y })]).then(function (a) {
      F.all = (a[0] && !a[0].error && a[0].data) || []; F.top = (a[1] && !a[1].error && a[1].data) || []; setLabel();
    });
  }
  function reloadAll() { return load().then(function () { MS().render(); }); }

  // ---------- екран ----------
  function ctx() {
    var m = MS().member && MS().member();
    return ['tab=' + (document.querySelector('.ms-tabs button.on') ? document.querySelector('.ms-tabs button.on').textContent.trim() : ''),
      'vp=' + window.innerWidth + 'x' + window.innerHeight, window.matchMedia && matchMedia('(display-mode: standalone)').matches ? 'app' : 'web',
      (navigator.userAgent || '').slice(0, 160)].join('; ');
  }
  function viewForm() {
    var h = '<div class="ms-card"><b>💬 Знайшли помилку чи маєте ідею?</b>' +
      '<p class="sub" style="margin:6px 0 10px">Напишіть нам. Це допомагає зробити сайт кращим. За кожну впроваджену пропозицію чи виправлену помилку ви отримаєте бейдж «Співавтор сайту» (×N, росте з кожною впровадженою). Найактивніші учасники отримають офлайн-подарунок від федерації.</p>' +
      '<div class="ms-tabs" style="margin-bottom:10px;padding-bottom:0">' + KINDS.map(function (k) { return '<button type="button" data-fb="kind" data-k="' + k[0] + '" class="' + (F.kind === k[0] ? 'on' : '') + '">' + k[1] + '</button>'; }).join('') + '</div>' +
      '<textarea class="ms-in" id="fb-body" rows="6" maxlength="2000" placeholder="' + (F.kind === 'bug' ? 'Що сталося, де саме (яка вкладка, яка кнопка) і що ви очікували побачити?' : F.kind === 'idea' ? 'Що б ви хотіли бачити на сайті? Чим це буде корисно?' : 'Ваше повідомлення') + '">' + esc(F.draft) + '</textarea>' +
      '<div class="sub" style="display:flex;justify-content:space-between;margin:6px 0 10px;font-size:12px"><span>До повідомлення автоматично додається вкладка та тип пристрою: це допомагає знайти помилку.</span><span id="fb-cnt">' + F.draft.length + '/2000</span></div>' +
      '<button type="button" class="ms-btn" data-fb="send"' + (F.busy ? ' disabled' : '') + '>' + (F.busy ? 'Надсилаю…' : 'Надіслати') + '</button></div>';
    return h;
  }
  function viewMine() {
    var done = F.rows.filter(function (r) { return r.status === 'done'; }).length;
    var h = '<div class="ms-card"><div class="ms-row" style="justify-content:space-between"><b>Мої звернення · ' + F.rows.length + '</b>' + (done ? '<span class="ms-badge" style="background:var(--gold)">🛠 Співавтор сайту ×' + done + '</span>' : '') + '</div>';
    if (!F.rows.length) return h + '<p class="sub" style="margin:8px 0 0">Ви ще нічого не надсилали.</p></div>';
    return h + F.rows.map(function (r) {
      return '<div class="ms-item" style="display:block"><div class="ms-row" style="justify-content:space-between;align-items:center"><span class="sub" style="margin:0">' + kindLabel(r.kind) + ' · ' + fmt(r.created_at) + '</span>' + chip(r.status) + '</div>' +
        '<div style="margin:6px 0 0;white-space:pre-wrap;word-break:break-word;font-size:14px">' + esc(r.body) + '</div>' +
        (r.admin_note ? '<div style="margin:8px 0 0;padding:8px 10px;border-left:3px solid var(--gold);background:var(--bg);border-radius:6px;font-size:13px"><b>Відповідь федерації:</b> ' + esc(r.admin_note) + '</div>' : '') + '</div>';
    }).join('') + '</div>';
  }
  function viewAdmin() {
    var list = F.all.filter(function (r) { return F.filter === 'all' || r.status === 'new'; });
    var h = '<div class="ms-card" style="border-color:var(--gold)"><div class="ms-row" style="justify-content:space-between;align-items:center"><b>🛡 Панель адміністратора</b>' +
      '<span class="ms-row" style="gap:6px"><button type="button" class="ms-btn sm ' + (F.filter === 'new' ? '' : 'sec') + '" data-fb="filter" data-f="new">Нові · ' + newCount() + '</button><button type="button" class="ms-btn sm ' + (F.filter === 'all' ? '' : 'sec') + '" data-fb="filter" data-f="all">Усі · ' + F.all.length + '</button></span></div>';
    if (!list.length) h += '<p class="sub" style="margin:8px 0 0">' + (F.filter === 'new' ? 'Нових звернень немає.' : 'Звернень поки немає.') + '</p>';
    h += list.map(function (r) {
      return '<div class="ms-item" style="display:block" data-fbid="' + r.id + '"><div class="ms-row" style="justify-content:space-between;align-items:center"><span class="sub" style="margin:0"><b>' + esc(r.player_name || '—') + '</b> · ' + esc(r.email || '') + '<br>' + kindLabel(r.kind) + ' · ' + fmt(r.created_at) + '</span>' + chip(r.status) + '</div>' +
        '<div style="margin:6px 0 0;white-space:pre-wrap;word-break:break-word;font-size:14px">' + esc(r.body) + '</div>' +
        (r.context ? '<div class="sub" style="margin:4px 0 0;font-size:11px;word-break:break-all">' + esc(r.context) + '</div>' : '') +
        '<input class="ms-in" data-fbnote placeholder="Відповідь гравцеві (необов\'язково)" value="' + esc(r.admin_note || '') + '" style="margin-top:8px">' +
        '<div class="ms-row" style="margin-top:8px;gap:6px">' + ['seen', 'planned', 'done', 'declined'].map(function (s) { return '<button type="button" class="ms-btn sm ' + (r.status === s ? '' : 'sec') + '" data-fb="st" data-s="' + s + '">' + ST[s][0] + '</button>'; }).join('') + '</div></div>';
    }).join('') + '</div>';
    h += '<div class="ms-card"><div class="ms-row" style="justify-content:space-between;align-items:center"><b>🏆 Рейтинг активності</b><span class="ms-row" style="gap:6px"><button type="button" class="ms-btn sm ' + (F.topY === 'year' ? '' : 'sec') + '" data-fb="top" data-y="year">' + new Date().getFullYear() + '</button><button type="button" class="ms-btn sm ' + (F.topY === 'all' ? '' : 'sec') + '" data-fb="top" data-y="all">Весь час</button></span></div>' +
      '<p class="sub" style="margin:4px 0 8px">Бали = звернення (крім відхилених) + 2 за кожне впроваджене.</p>';
    if (!F.top.length) h += '<p class="sub" style="margin:0">Поки порожньо.</p>';
    else h += '<div style="display:grid;grid-template-columns:24px 1fr 46px 46px 46px;gap:6px;font-size:11px;color:var(--muted);font-weight:700"><span>#</span><span>Гравець</span><span>звер.</span><span>впр.</span><span>бали</span></div>' +
      F.top.map(function (t, i) { return '<div style="display:grid;grid-template-columns:24px 1fr 46px 46px 46px;gap:6px;padding:6px 0;border-top:1px solid var(--line);font-size:13px"><span>' + (i + 1) + '</span><span style="min-width:0;overflow:hidden;text-overflow:ellipsis">' + esc(t.player_name || t.email || '—') + '</span><span>' + t.sent + '</span><span>' + t.done + '</span><b>' + t.score + '</b></div>'; }).join('');
    return h + '</div>';
  }
  function view() {
    if (F.old) return '<div class="ms-warn">Для цього розділу потрібне оновлення бази (schema8.sql). Поки що відгуки недоступні.</div>';
    return viewForm() + viewMine() + (F.admin ? viewAdmin() : '');
  }

  // ---------- події ----------
  document.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'fb-body') { F.draft = e.target.value; var c = document.getElementById('fb-cnt'); if (c) c.textContent = F.draft.length + '/2000'; }
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-fb]'); if (!b || !b.closest('#my-space')) return;
    var a = b.getAttribute('data-fb'), sb = MS().sb();
    if (a === 'kind') { var t = document.getElementById('fb-body'); if (t) F.draft = t.value; F.kind = b.getAttribute('data-k'); MS().render(); }
    else if (a === 'send') {
      var ta = document.getElementById('fb-body'); if (ta) F.draft = ta.value;
      var body = F.draft.trim();
      if (body.length < 10) return MS().toast('Напишіть хоча б кілька слів (від 10 символів)');
      F.busy = true; MS().render();
      sb.rpc('send_feedback', { p_kind: F.kind, p_body: body, p_context: ctx() }).then(function (r) {
        F.busy = false;
        if (r.error) { MS().render(); return MS().fail(r.error); }
        F.draft = ''; MS().toast('Дякуємо! Звернення надіслано 🙌'); return reloadAll();
      }, function (err) { F.busy = false; MS().render(); MS().fail(err); });
    }
    else if (a === 'filter') { F.filter = b.getAttribute('data-f'); MS().render(); }
    else if (a === 'top') { F.topY = b.getAttribute('data-y'); adminLoad().then(function () { MS().render(); }); }
    else if (a === 'st') {
      var it = b.closest('[data-fbid]'), id = Number(it.getAttribute('data-fbid')), note = it.querySelector('[data-fbnote]').value;
      sb.rpc('feedback_set_status', { p_id: id, p_status: b.getAttribute('data-s'), p_note: note }).then(function (r) { if (r.error) return MS().fail(r.error); MS().toast('Збережено'); return reloadAll(); }, MS().fail);
    }
  });

  window.__fbApi = { doneCount: function () { return F.rows.filter(function (r) { return r.status === 'done'; }).length; } };
  window.__msExt = window.__msExt || [];
  E = { id: 'feedback', label: '💬 Відгук', view: view, load: load, reset: function () { F.rows = []; F.all = []; F.top = []; F.admin = false; F.draft = ''; setLabel(); } };
  window.__msExt.push(E);
})();
