/* Overview: Follow-ups. Every logged contact (Client Networks contact log, plus the old BusDev Map log) puts the person
   back on this list seven working days later (Mon -> the following Wed, Wed -> the following Fri).
   Only people due today or overdue show; a "Follow up on" date on the latest contact overrides the rule.
   Each name opens that person's Client Networks profile. */
(function(){
  'use strict';
  var L=window.BDP_LOCALE||'en-US', ES=(L||'').toLowerCase().indexOf('es')===0, tx=function(en,es){return ES?es:en};
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]}); }
  function nice(iso){ if(!iso) return ''; var d=new Date(iso+'T12:00:00'); return isNaN(d)?iso:d.toLocaleDateString(L,{weekday:'short',month:'short',day:'numeric'}); }
  function $(id){ return document.getElementById(id); }
  var MSG=null, SHOWOFF=false;
  function rows(){ var M=window.CNET; return M&&M.followups?M.followups():null; }
  function render(){
    var body=$('ovFUBody'); if(!body) return;
    var M=window.CNET, rs=rows();
    if(!rs){ body.innerHTML='<p class="sub13">'+tx('Loading Client Networks…','Cargando redes de clientes…')+'</p>'; return; }
    var today=new Date(), iso=today.getFullYear()+'-'+String(today.getMonth()+1).padStart(2,'0')+'-'+String(today.getDate()).padStart(2,'0');
    var over=rs.filter(function(r){return r.due<iso;}).length;
    $('ovFUFor').textContent=nice(iso)+' · '+rs.length+' '+tx('due','pendientes')+(over?' ('+over+' '+tx('overdue','atrasados')+')':'');
    var up=M.upcoming?M.upcoming(2):[], byDay={};
    up.forEach(function(r){ byDay[r.due]=(byDay[r.due]||0)+1; });
    var next=Object.keys(byDay).sort().map(function(d){ return nice(d)+': '+byDay[d]; }).join(' · ');
    var canW=M.fuCanWrite?M.fuCanWrite():false, off=M.fuRemoved?M.fuRemoved():[];
    var msg=MSG?'<p class="fu-msg" role="status">'+esc(MSG.text)+(MSG.undo?' <button type="button" class="fu-lnk" data-fu-undo="1">'+tx('Undo','Deshacer')+'</button>':'')+'</p>':'';
    var offHtml=off.length?'<p class="sub13 fu-offline">'+off.length+' '+(off.length===1?tx('person removed','persona quitada'):tx('people removed','personas quitadas'))+' · <button type="button" class="fu-lnk" data-fu-showoff="1" aria-expanded="'+(SHOWOFF?'true':'false')+'">'+(SHOWOFF?tx('Hide','Ocultar'):tx('Show','Mostrar'))+'</button></p>'+
      (SHOWOFF?'<ul class="fu-offlist">'+off.map(function(r){ return '<li><span>'+esc(r.person)+' · '+esc(r.company)+'</span>'+(canW?' <button type="button" class="fu-act" data-fu-hold="clear" data-fu-key="'+esc(r.key)+'" data-fu-who="'+esc(r.person)+'">'+tx('Put back','Restaurar')+'</button>':'')+'</li>'; }).join('')+'</ul>':''):'';
    var foot=offHtml+'<p class="sub13 fu-rule">'+tx('Everyone you contact comes back here 7 working days later (Monday → the following Wednesday, Wednesday → the following Friday). Log the contact in Client Networks and they move to their next date.','Cada persona que contacta vuelve aquí 7 días hábiles después (lunes → el miércoles siguiente, miércoles → el viernes siguiente). Registre el contacto en Redes de clientes y pasa a su siguiente fecha.')+(next?' <strong>'+tx('Coming up','Próximos')+'</strong> '+esc(next)+'.':'')+'</p>';
    if(!rs.length){ body.innerHTML=msg+'<p class="sub13">'+tx('Nobody is due today.','Nadie tiene seguimiento pendiente hoy.')+'</p>'+foot; return; }
    body.innerHTML=msg+'<table class="table fu-table"><thead><tr><th scope="col">'+tx('Name','Nombre')+'</th><th scope="col">'+tx('Company','Empresa')+'</th><th scope="col">'+tx('Role','Cargo')+'</th><th scope="col">'+tx('Last contact','Último contacto')+'</th><th scope="col">'+tx('Due','Vence')+'</th>'+(canW?'<th scope="col"><span class="fu-sr">'+tx('Actions','Acciones')+'</span></th>':'')+'</tr></thead><tbody>'+
      rs.map(function(r){
        var late=r.due<iso;
        return '<tr><td class="fu-n"><a class="fu-name" href="#network" data-fu="'+esc(r.companyKey)+'" data-fu-name="'+esc(r.person)+'">'+esc(r.person)+'</a></td>'+
          '<td class="fu-c">'+(r.client?'<span class="star" role="img" aria-label="IB Group client" title="IB Group client">★</span>':'')+esc(r.company)+'</td>'+
          '<td class="fu-r">'+esc(r.title||'—')+'</td>'+
          '<td class="fu-l">'+esc(nice(r.last.at))+(r.last.type?' <span class="sub13">· '+esc(r.last.type)+'</span>':'')+'</td>'+
          '<td class="fu-d'+(late?' fu-late':'')+'">'+(late?tx('Overdue · ','Atrasado · '):tx('Today','Hoy'))+(late?esc(nice(r.due)):'')+'</td>'+
          (canW?'<td class="fu-a"><button type="button" class="fu-act" data-fu-hold="month" data-fu-key="'+esc(r.key)+'" data-fu-who="'+esc(r.person)+'">'+tx('1 month','1 mes')+'</button><button type="button" class="fu-act fu-act-x" data-fu-hold="off" data-fu-key="'+esc(r.key)+'" data-fu-who="'+esc(r.person)+'">'+tx('Remove','Quitar')+'</button></td>':'')+'</tr>';
      }).join('')+'</tbody></table>'+foot;
  }
  document.addEventListener('click',function(e){
    var M=window.CNET, h=e.target.closest&&e.target.closest('#ovFU [data-fu-hold]');
    if(h&&M&&M.fuHold){
      var key=h.getAttribute('data-fu-key'), who=h.getAttribute('data-fu-who'), kind=h.getAttribute('data-fu-hold');
      var res=M.fuHold(key,kind);
      if(!res){ MSG={text:tx('Could not save. Try again.','No se pudo guardar. Intente de nuevo.')}; render(); return; }
      MSG={undo:{key:key,prev:res.before||null}, text: kind==='month'?who+' '+tx('moved to ','pasó al ')+nice(res.after.until)+'.' : kind==='off'?who+' '+tx('removed from follow-ups.','quitado de los seguimientos.') : who+' '+tx('is back on follow-ups.','volvió a los seguimientos.')};
      render(); return;
    }
    if(e.target.closest&&e.target.closest('#ovFU [data-fu-undo]')&&MSG&&MSG.undo&&M){ M.fuRestore(MSG.undo.key,MSG.undo.prev); MSG=null; render(); return; }
    if(e.target.closest&&e.target.closest('#ovFU [data-fu-showoff]')){ SHOWOFF=!SHOWOFF; render(); return; }
    var a=e.target.closest&&e.target.closest('#ovFU [data-fu]'); if(!a) return;
    e.preventDefault();
    if(window.CNET&&window.CNET.open) window.CNET.open(a.getAttribute('data-fu'), a.getAttribute('data-fu-name'));
  });
  var t; function later(){ clearTimeout(t); t=setTimeout(render,120); }
  window.addEventListener('bdmap:ready',later); window.addEventListener('bdmap:change',later); window.addEventListener('cnet:logs',later); window.addEventListener('cnet:clients',later);
  window.addEventListener('hashchange',function(){ if(location.hash==='#overview'||location.hash==='') later(); });
  // The list folds away (closed by default); this browser remembers whether it was left open
  var tog=$('ovFUToggle'), fuBody=$('ovFUBody');
  function setOpen(on){ if(!tog||!fuBody) return; tog.setAttribute('aria-expanded',on?'true':'false'); fuBody.hidden=!on; }
  if(tog){ var open=false; try{ open=localStorage.getItem('bdp-fu-open')==='1'; }catch(e){} setOpen(open);
    tog.addEventListener('click',function(){ var on=tog.getAttribute('aria-expanded')!=='true'; setOpen(on); try{ localStorage.setItem('bdp-fu-open',on?'1':'0'); }catch(e){} }); }
  var copy=$('ovFUCopy');
  if(copy) copy.addEventListener('click',async function(){
    var rs=rows(); if(!rs) return;
    var text=window.CNET.fuText?window.CNET.fuText():rs.map(function(r){ return '- '+r.person+', '+r.company; }).join('\n');
    try{ await navigator.clipboard.writeText(text); copy.textContent=tx('Copied','Copiado'); }catch(e){ copy.textContent=tx('Copy failed','Falló la copia'); }
    setTimeout(function(){ copy.textContent=tx('Copy list','Copiar lista'); },1500);
  });
  render();
})();
