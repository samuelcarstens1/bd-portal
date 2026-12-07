/* Back button: one place, every tab. Takes you to the page you were just viewing, including views inside a tab
   (a project, a contact profile, a pipeline drill-down). Every history entry the portal makes carries a navIdx, so the
   button knows whether there is a portal page to go back to. Tabs with views of their own register a restore function:
   BDP_NAV.on(view, fn(state)) and call BDP_NAV.push(view, state) when the view changes. */
(function(){
  'use strict';
  var H = {}, restoring = false, freshAt = 0;
  var hp = history.pushState.bind(history), hr = history.replaceState.bind(history);
  function cur(){ var s = history.state; return s && typeof s.navIdx === 'number' ? s.navIdx : 0; }
  function copy(o){ var r = {}; if (o && typeof o === 'object') for (var k in o) r[k] = o[k]; return r; }
  history.pushState = function(st, t, u){ var s = copy(st); s.navIdx = cur() + 1; var r = hp(s, t, u); paint(); return r; };
  history.replaceState = function(st, t, u){ var s = copy(st); if (typeof s.navIdx !== 'number') s.navIdx = cur(); return hr(s, t, u); };
  var last = cur();
  if (!history.state || typeof history.state.navIdx !== 'number') hr({ navIdx: 0, view: location.hash.slice(1) }, '', location.href);
  window.addEventListener('popstate', function(e){
    var st = e.state;
    if (!st || typeof st.navIdx !== 'number'){ hr({ navIdx: last + 1, view: location.hash.slice(1) }, '', location.href); freshAt = Date.now(); }
    else if (st.view && H[st.view]){ restoring = true; try { H[st.view](st.s || null); } catch (x) {} restoring = false; }
    last = cur(); paint();
  });
  window.addEventListener('hashchange', function(){
    if (!history.state || typeof history.state.navIdx !== 'number'){ hr({ navIdx: last + 1, view: location.hash.slice(1) }, '', location.href); freshAt = Date.now(); }
    last = cur(); paint();
  });
  function push(view, s){
    if (restoring) return;
    var st = history.state || {};
    // a tab just opened by its link: record its inner view on that same entry instead of adding a second one
    if (st.view === view && !st.s && Date.now() - freshAt < 1500) hr({ navIdx: cur(), view: view, s: s }, '', location.href);
    else if (st.view === view && JSON.stringify(st.s || null) === JSON.stringify(s || null)) return;
    else history.pushState({ view: view, s: s }, '', location.href);
    last = cur(); paint();
  }
  var ES = /^es/i.test(window.BDP_LOCALE || '') || (function(){ try { return localStorage.getItem('bdp-lang') === 'es'; } catch (x) { return false; } })();
  function paint(){
    var b = document.getElementById('navBack'); if (!b) return;
    var can = cur() > 0; b.disabled = !can; b.setAttribute('aria-disabled', String(!can));
    b.title = can ? (ES ? 'Volver a la página anterior' : 'Go back to the page you were just viewing') : (ES ? 'No hay página anterior' : 'No earlier page yet');
  }
  function mount(){
    var main = document.querySelector('main.main'); if (!main || document.getElementById('navBack')) return;
    var row = document.createElement('div'); row.className = 'navback-row';
    row.innerHTML = '<button type="button" id="navBack" class="navback"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg><span>' + (ES ? 'Atrás' : 'Back') + '</span></button>';
    main.insertBefore(row, main.firstChild);
    row.firstChild.addEventListener('click', function(){ if (cur() > 0) history.back(); });
    paint();
  }
  window.BDP_NAV = { on: function(v, fn){ H[v] = fn; }, push: push, restoring: function(){ return restoring; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
