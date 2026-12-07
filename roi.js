/* Salary ROI — the total value of the pipeline divided by what the seat has cost IB Group so far:
   wages earned since the start date (annual salary ÷ 365 × days in role) + expenses logged on the Expense Report
   + any other expenses submitted outside the portal.
   Annual salary and other expenses are typed in on the Salary ROI tab and saved under "bdp-pay" (synced to the
   artifact's database, never exported to the public GitHub copy). Days in role come from the start date on the
   Annual Operation Plan (ib-ramp-plan-v1). */
(function(){
  'use strict';
  function $(id){ return document.getElementById(id); }
  function load(k,def){ try{ var v=JSON.parse(localStorage.getItem(k)); return v==null?def:v; }catch(e){ return def; } }
  function L(){ return window.BDP_LOCALE||'en-US'; }
  function money(n){ return '$'+Math.round(n).toLocaleString(L()); }
  function set(id,t){ var e=$(id); if(e) e.textContent=t; }
  function ratio(n){ return (n>=100?Math.round(n).toLocaleString(L()):n.toFixed(1))+'×'; }
  function num(v){ return Math.max(0,+String(v==null?'':v).replace(/[$,\s]/g,'')||0); }

  // same stage weights as the Pipeline tab
  var STAGE_W={'New':0.10,'Qualified':0.25,'Meeting set':0.40,'Proposal sent':0.60,'Verbal yes':0.85};
  function wgt(o){ return (+o.value||0)*(o.prob!=null&&o.prob!==''?(+o.prob/100):(STAGE_W[o.stage]||0)); }
  // older saves held weekly pay only: read it as an annual figure
  function annualOf(pay){ return +pay.annual||((+pay.weekly||0)*52)||0; }

  function numbers(){
    var pay=load('bdp-pay',{})||{}, annual=annualOf(pay), other=+pay.other||0;
    var start=(load('ib-ramp-plan-v1',{})||{}).startDate||'2026-09-14';
    var s=new Date(start+'T00:00:00'), now=new Date(); now.setHours(0,0,0,0);
    var days=Math.max(0,Math.round((now-s)/86400000)+1);
    var meta=load('bdp-expmeta',{rate:0.70})||{rate:0.70}, exp=load('bdp-expenses',[])||[];
    var expTotal=exp.reduce(function(t,e){ return t+(e.cat==='Miles Driven'?(+e.miles||0)*(+meta.rate||0):(+e.amount||0)); },0);
    var opps=load('bdp-opps',[])||[], open=opps.filter(function(o){ return o.stage!=='Won'&&o.stage!=='Lost'; });
    var priced=open.filter(function(o){ return (+o.value||0)>0; });
    var pipe=open.reduce(function(t,o){ return t+(+o.value||0); },0);
    var weighted=typeof window.bdpWeighted==='number'?window.bdpWeighted:open.reduce(function(t,o){ return t+wgt(o); },0);
    var wages=annual/365*days, cost=wages+expTotal+other;
    return {annual:annual,other:other,start:start,days:days,expTotal:expTotal,expN:exp.length,pipe:pipe,weighted:weighted,pricedN:priced.length,wages:wages,cost:cost};
  }

  function render(){
    var n=numbers(), has=n.annual>0&&n.cost>0;
    var roi=has?n.pipe/n.cost:0, wroi=has?n.weighted/n.cost:0;
    set('roiBig',has?ratio(roi):'—');
    set('roiBigSub',has?('Weighted pipeline: '+ratio(wroi)):'Enter your annual salary below');
    set('roiPipe',money(n.pipe)); set('roiPipeSub',n.pricedN+' open jobs with a value · weighted '+money(n.weighted));
    set('roiCost',has?money(n.cost):'—');
    set('roiCostSub',n.annual>0?(money(n.wages)+' wages + '+money(n.expTotal+n.other)+' expenses'):'Annual salary not entered yet');
    set('roiRowPay',n.annual>0?(money(n.annual)+' ÷ 365 × '+n.days+' days = '+money(n.wages)):'—');
    set('roiRowExp',money(n.expTotal)+' ('+n.expN+' logged)');
    set('roiRowOther',money(n.other));
    set('roiRowCost',has?money(n.cost):'—');
    set('roiRowRoi',has?(money(n.pipe)+' ÷ '+money(n.cost)+' = '+ratio(roi)):'—');
    set('roiRowW',has?(money(n.weighted)+' ÷ '+money(n.cost)+' = '+ratio(wroi)):'—');
    set('roiStart','Wages counted from your start date, '+new Date(n.start+'T12:00:00').toLocaleDateString(L(),{month:'short',day:'numeric',year:'numeric'})+' (set on the Annual Operation Plan).');
    set('ovRoi',has?ratio(roi):'—'); set('ovRoiSub',has?'Pipeline ÷ (wages + expenses)':'Enter annual salary on Salary ROI');
    var a=$('roiPay'); if(a&&document.activeElement!==a) a.value=n.annual?String(Math.round(n.annual)):'';
    var o=$('roiOther'); if(o&&document.activeElement!==o) o.value=n.other?String(n.other):'';
  }

  function savePay(){
    var a=$('roiPay'), o=$('roiOther'); if(!a) return;
    var cur=load('bdp-pay',{})||{}, annual=num(a.value), other=o?num(o.value):(+cur.other||0);
    if(annualOf(cur)===annual&&(+cur.other||0)===other&&cur.annual!=null) return;
    try{ localStorage.setItem('bdp-pay',JSON.stringify({annual:annual,other:other,updated:new Date().toISOString().slice(0,10)})); }catch(e){}
    var st=$('roiPaySaved'); if(st){ st.hidden=false; clearTimeout(st._t); st._t=setTimeout(function(){ st.hidden=true; },2000); }
    render(); }

  ['roiPay','roiOther'].forEach(function(id){ var inp=$(id); if(!inp) return;
    inp.addEventListener('change',savePay);
    inp.addEventListener('keydown',function(e){ if(e.key==='Enter'){ e.preventDefault(); savePay(); inp.blur(); } }); });
  window.addEventListener('hashchange',render); window.addEventListener('focus',render);
  if(window.BDP_SYNC&&BDP_SYNC.onRemote) ['bdp-pay','bdp-opps','bdp-expenses','bdp-expmeta','ib-ramp-plan-v1'].forEach(function(k){ BDP_SYNC.onRemote(k,render); });
  setInterval(function(){ if(location.hash==='#roi'||location.hash==='#overview'||!location.hash) render(); },5000);
  render();
})();
