/* ВФД · «Мій простір» · розділ «Навчання»: каталог уроків і тренажерів.
   Новий матеріал додається одним викликом:
   window.__learn.register({ id, icon, title, desc, meta, view: function () { return '<html>'; }, onOpen: function () {} });
   (скрипт матеріалу підключається ПІСЛЯ learn.js). */
(function () {
  'use strict';
  var items = [], cur = null, E;
  function MS() { return window.__ms; }
  function esc(s) { return MS() ? MS().esc(s) : String(s); }
  function find(id) { for (var i = 0; i < items.length; i++) if (items[i].id === id) return items[i]; return null; }
  function view() {
    var it = cur && find(cur);
    if (it) return '<div class="ms-row" style="margin-bottom:10px"><button type="button" class="ms-btn sec sm" data-ln="back">← До навчання</button><b style="align-self:center">' + esc(it.icon + ' ' + it.title) + '</b></div><div id="ln-body">' + it.view() + '</div>';
    var h = '<div class="ms-card"><b>🎓 Навчання</b><p class="sub" style="margin:6px 0 0">Тут зібрані уроки й тренажери, які допоможуть грати краще. Нові матеріали додаються поступово.</p></div>';
    if (!items.length) return h + '<div class="ms-card"><p class="sub" style="margin:0">Матеріалів поки немає.</p></div>';
    return h + items.map(function (x) {
      return '<button type="button" class="ln-card" data-ln="open" data-id="' + esc(x.id) + '"><span class="ln-ic">' + esc(x.icon) + '</span><span style="min-width:0"><b>' + esc(x.title) + '</b><span class="ln-d">' + esc(x.desc) + '</span>' + (x.meta ? '<span class="ln-m">' + esc(x.meta) + '</span>' : '') + '</span><span class="ln-go">›</span></button>';
    }).join('');
  }
  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('[data-ln]'); if (!el || !el.closest('#my-space')) return;
    if (el.getAttribute('data-ln') === 'open') {
      cur = el.getAttribute('data-id'); var it = find(cur); if (it && it.onOpen) it.onOpen();
      if (window.__track) window.__track('act:learn_open');
    } else cur = null;
    MS().render();
    try { var s = document.getElementById('my-space'); if (s) s.scrollIntoView({ block: 'start' }); } catch (x) {}
  });
  var st = document.createElement('style');
  st.textContent = '.ln-card{display:flex;gap:14px;align-items:center;width:100%;text-align:left;background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:14px;margin-bottom:12px;color:var(--cream);font:inherit;cursor:pointer}' +
    '.ln-card:hover{border-color:var(--gold)}.ln-ic{flex:none;width:48px;height:48px;border-radius:12px;background:var(--royal);display:flex;align-items:center;justify-content:center;font-size:24px}' +
    '.ln-card b{display:block;font-size:16px}.ln-d{display:block;color:var(--muted);font-size:13px;margin-top:3px;line-height:1.4}.ln-m{display:block;color:var(--gold);font-size:12px;margin-top:5px;font-weight:600}.ln-go{margin-left:auto;font-size:26px;color:var(--muted)}';
  document.head.appendChild(st);
  window.__learn = { register: function (m) { if (!find(m.id)) items.push(m); }, open: function (id) { cur = id; } };
  window.__msExt = window.__msExt || [];
  E = { id: 'learn', label: '🎓 Навчання', view: view, reset: function () { cur = null; } };
  window.__msExt.push(E);
})();
