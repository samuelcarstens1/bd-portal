/* Work Week Summary PDF ("Week in Review" for Juan Carlos), built from the portal's own data:
   1. What I did: touches by day, the network map of companies and people reached, targets vs actual.
   2. What it sets up: warm signals, relationships that moved, pipeline by stage, wins.
   3. Where I'm focused next week: the plan, follow-ups coming due, top plays and planned visits, notes.
   Then the daily reports and photos. Nothing here is typed in by hand except the plan, notes and wins. */
(function(){
  'use strict';
  var esc=function(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})};
  function load(k,d){ try{ var v=JSON.parse(localStorage.getItem(k)); return v==null?d:v; }catch(e){ return d; } }
  function addDays(s,n){ var d=new Date(s+'T12:00:00'); d.setDate(d.getDate()+n); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
  function fmtD(s,o){ return new Date(s+'T12:00:00').toLocaleDateString('en-US',o||{month:'short',day:'numeric'}); }
  function today(){ var d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
  function money(n){ n=+n||0; if(n>=1e6)return '$'+(n/1e6).toFixed(n>=1e7?0:1)+'M'; if(n>=1e3)return '$'+Math.round(n/1e3)+'K'; return '$'+Math.round(n); }
  var norm=function(s){ return String(s||'').toLowerCase().replace(/[^a-z0-9]/g,''); };
  var trunc=function(s,n){ s=String(s||'').replace(/\s+/g,' ').trim(); return s.length>n?s.slice(0,n-1).replace(/\s+\S*$/,'')+'…':s; };
  var MEET=/in-person|lunch|site visit|golf/i;
  var TALKED=function(t){ return (t.type==='Call'&&((t.duration&&t.duration!=='u5')||(+t.feel||0)>0))||/replied|reply:|got back|answered/i.test(t.note||''); };
  var kind=function(t){ return MEET.test(t.type||'')?'person':t.type==='Call'?'call':'email'; };
  var NAVY='#16233A', ORANGE='#C44A08', SAFETY='#F27A1A', STEEL='#5B6E8C', INK='#1B1F27', MUTE='#5B6270', LINE='#E3DFD5';
  var STAGE_PROB={ 'New':0.10, 'Qualified':0.25, 'Meeting set':0.40, 'Proposal sent':0.60, 'Verbal yes':0.85, 'Won':1, 'Lost':0 };

  // ---------- charts (inline SVG, print-safe) ----------
  function dayBars(days, logs){
    var W=340, H=135, padB=22, padT=18, cols=days.length, cw=W/cols, bw=Math.min(30,cw-16), F='font-family="Times New Roman,Times,serif"';
    var counts=days.map(function(d){ var c={call:0,email:0,person:0}; logs.forEach(function(t){ if(t.date===d)c[kind(t)]++; }); return c; });
    var top=Math.max(4,Math.max.apply(null,counts.map(function(c){return c.call+c.email+c.person;}))), hh=H-padT-padB, y=function(v){ return padT+hh*(1-v/top); };
    var g='';
    counts.forEach(function(c,i){
      var x=i*cw+(cw-bw)/2, base=0, tot=c.call+c.email+c.person;
      g+='<rect x="'+x+'" y="'+padT+'" width="'+bw+'" height="'+hh+'" rx="4" fill="#ECE7DC"/>';
      g+='<clipPath id="dc'+i+'"><rect x="'+x+'" y="'+padT+'" width="'+bw+'" height="'+hh+'" rx="4"/></clipPath><g clip-path="url(#dc'+i+')">';
      [['call',NAVY],['email',STEEL],['person',ORANGE]].forEach(function(k){ var n=c[k[0]]; if(!n)return; var y1=y(base+n), y0=y(base); g+='<rect x="'+x+'" y="'+y1+'" width="'+bw+'" height="'+Math.max(0,y0-y1)+'" fill="'+k[1]+'"/>'; base+=n; });
      g+='</g>';
      g+='<text x="'+(x+bw/2)+'" y="'+(tot?y(tot)-5:padT+hh-5)+'" text-anchor="middle" '+F+' font-size="13" font-weight="700" fill="'+(tot?INK:MUTE)+'">'+tot+'</text>';
      g+='<text x="'+(x+bw/2)+'" y="'+(H-6)+'" text-anchor="middle" '+F+' font-size="12.5" font-weight="700" fill="'+MUTE+'">'+fmtD(days[i],{weekday:'short'})+'</text>';
    });
    return '<svg viewBox="0 0 '+W+' '+H+'" width="100%" role="img" aria-label="Touches per day">'+g+'</svg>';
  }
  // hub-and-spoke map of who I reached: hub, companies (sized by touches), people (satellites)
  function netMap(cos){
    var W=720, H=280, cx=W/2, cy=H/2-6, RX=285, RY=94, list=cos.slice(0,10), n=list.length, g='';
    g+='<defs><pattern id="wkgrid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#24375A" stroke-width="1"/></pattern></defs>';
    g+='<rect width="'+W+'" height="'+H+'" fill="'+NAVY+'"/><rect width="'+W+'" height="'+H+'" fill="url(#wkgrid)"/>';
    var nodes='', lines='';
    list.forEach(function(c,i){
      var a=-Math.PI/2+i*2*Math.PI/Math.max(n,1), x=cx+RX*Math.cos(a), y=cy+RY*Math.sin(a), r=Math.min(22,11+c.touches*1.2);
      lines+='<line x1="'+cx+'" y1="'+cy+'" x2="'+x+'" y2="'+y+'" stroke="'+SAFETY+'" stroke-width="'+Math.min(4,1+c.touches/3)+'" opacity=".9"/>';
      var ppl=c.people.slice(0,4), m=ppl.length;
      ppl.forEach(function(p,j){
        var b=a+(j-(m-1)/2)*0.26, px=x+(r+22)*Math.cos(b), py=y+(r+22)*Math.sin(b)*0.8;
        lines+='<line x1="'+x+'" y1="'+y+'" x2="'+px+'" y2="'+py+'" stroke="'+SAFETY+'" stroke-width="1" opacity=".6"/>';
        nodes+='<circle cx="'+px+'" cy="'+py+'" r="'+(p.talked?6:4.5)+'" fill="'+(p.talked?SAFETY:'#C9D3E3')+'" stroke="'+NAVY+'" stroke-width="1.5"/>';
      });
      nodes+='<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="#F4F2EC" stroke="'+(c.isNew?SAFETY:'#C9D3E3')+'" stroke-width="'+(c.isNew?3:1.5)+'"'+(c.isNew?' stroke-dasharray="4 3"':'')+'/>';
      nodes+='<text x="'+x+'" y="'+(y+4)+'" text-anchor="middle" font-family="Times New Roman,Times,serif" font-size="12" font-weight="700" fill="'+NAVY+'">'+c.touches+'</text>';
      var ly=y+r+14, lx=x, anchor='middle';
      nodes+='<text x="'+lx+'" y="'+ly+'" text-anchor="'+anchor+'" font-family="Times New Roman,Times,serif" font-size="13" font-weight="700" fill="#fff" letter-spacing=".02em" stroke="'+NAVY+'" stroke-width="4" paint-order="stroke">'+esc(trunc(c.name,20).toUpperCase())+'</text>';
    });
    nodes+='<circle cx="'+cx+'" cy="'+cy+'" r="38" fill="'+ORANGE+'" stroke="#fff" stroke-width="3"/><text x="'+cx+'" y="'+(cy-2)+'" text-anchor="middle" font-family="Times New Roman,Times,serif" font-size="12.5" font-weight="700" fill="#fff">IB GROUP</text><text x="'+cx+'" y="'+(cy+14)+'" text-anchor="middle" font-family="Times New Roman,Times,serif" font-size="10.5" fill="#fff">'+cos.length+' companies</text>';
    return '<svg viewBox="0 0 '+W+' '+H+'" width="100%" role="img" aria-label="Companies and people reached this week">'+g+lines+nodes+'</svg>';
  }
  function hbars(rows, opt){
    opt=opt||{}; var max=Math.max(1,Math.max.apply(null,rows.map(function(r){return r.v;})));
    return '<div class="hb">'+rows.map(function(r){ var pct=r.goal?Math.min(100,Math.round(r.v/r.goal*100)):Math.round(r.v/max*100);
      return '<div class="hbr"><span class="hbl">'+esc(r.l)+'</span><span class="hbt"><span style="width:'+pct+'%;background:'+(r.c||ORANGE)+'"></span>'+(r.goal?'':'')+'</span><span class="hbn">'+(opt.fmt?opt.fmt(r.v):r.v)+(r.goal?' / '+r.goal:'')+'</span></div>'; }).join('')+'</div>';
  }

  // ---------- the report ----------
  function build(we, ctx){
    var RPT=ctx.RPT||{days:{},weeks:{}}, w=ctx.week||{wins:[],plan:'',notes:'',photos:[]}, t=ctx.totals||{calls:0,meetings:0,contacts:0,proposals:0};
    var start=addDays(we,-6), days=[]; for(var i=0;i<7;i++)days.push(addDays(start,i));
    var logsAll=load('bdp-cnet-logs',[])||[];
    var inWeek=function(x){ return x.date>=start&&x.date<=we; };
    var logs=logsAll.filter(inWeek), prev=logsAll.filter(function(x){ return x.date>=addDays(start,-7)&&x.date<addDays(start,0); });
    var shownDays=days.filter(function(d,i){ return i<5||logs.some(function(x){return x.date===d;}); });
    var before={}; logsAll.forEach(function(x){ if(x.date<start)before[x.company||x.companyName]=1; });
    // companies and people reached
    var byCo={};
    logs.forEach(function(x){ var k=x.company||norm(x.companyName); var c=byCo[k]||(byCo[k]={key:k,name:x.companyName||k,touches:0,people:{},isNew:!before[k],talk:0});
      c.touches++; if(TALKED(x)||MEET.test(x.type||''))c.talk++;
      var p=c.people[x.contact||x.name]||(c.people[x.contact||x.name]={name:x.name,talked:false}); if(TALKED(x)||MEET.test(x.type||''))p.talked=true; });
    var cos=Object.keys(byCo).map(function(k){ var c=byCo[k]; c.people=Object.keys(c.people).map(function(p){return c.people[p];}); return c; }).sort(function(a,b){ return b.touches-a.touches; });
    var people=cos.reduce(function(n,c){return n+c.people.length;},0), newCos=cos.filter(function(c){return c.isNew;}).length;
    var convo=logs.filter(function(x){ return TALKED(x)||MEET.test(x.type||''); }).length, inPerson=logs.filter(function(x){ return MEET.test(x.type||''); }).length;
    var cnt={call:0,email:0,person:0}; logs.forEach(function(x){ cnt[kind(x)]++; });
    var delta=function(a,b){ var d=a-b; return d===0?'<span class="dl">same as last week</span>':'<span class="dl '+(d>0?'up':'dn')+'">'+(d>0?'▲ ':'▼ ')+Math.abs(d)+' vs last week</span>'; };
    var prevConvo=prev.filter(function(x){ return TALKED(x)||MEET.test(x.type||''); }).length;
    // targets from Game Plan
    var gp=load('bdp-gameplan',{})||{}, tg=Object.assign({ email:25, call:40, visit:4, meet:2 }, gp.targets||{});
    // pipeline
    var OPPS=window.OPPS||load('bdp-opps',[])||[], open=OPPS.filter(function(o){ return o.stage!=='Won'&&o.stage!=='Lost'; });
    var openV=open.reduce(function(s,o){return s+(+o.value||0);},0), weighted=open.reduce(function(s,o){ return s+(+o.value||0)*(STAGE_PROB[o.stage]||0); },0);
    var wonWeek=OPPS.filter(function(o){ return o.stage==='Won'&&o.closed&&o.closed>=start&&o.closed<=we; });
    var priced=open.filter(function(o){return +o.value>0;});
    var stRows=['New','Qualified','Meeting set','Proposal sent','Verbal yes'].map(function(s){ var l=priced.filter(function(o){return o.stage===s;}); return { l:s+' ('+l.length+')', v:l.reduce(function(a,o){return a+(+o.value||0);},0), c:ORANGE }; });
    // plays (Projects + Game Plan)
    var GP=window.GAMEPLAN, plays=[]; try{ plays=GP&&GP.plays?GP.plays():[]; }catch(e){ plays=[]; }
    var moved=plays.filter(function(x){ return (x.logs||[]).some(function(l){ return inWeek(l)&&(TALKED(l)||MEET.test(l.type||'')); }); });
    var touchedPlays=plays.filter(function(x){ return (x.logs||[]).some(inWeek); });
    var nStart=addDays(we,1), nEnd=addDays(we,7);
    var topPlays=plays.filter(function(x){ return x.active; }).slice(0,5);
    var visits=[]; plays.forEach(function(x){ ((x.p.play||{}).visits||[]).forEach(function(v){ if(v.status!=='done'&&v.date>=nStart&&v.date<=nEnd)visits.push({x:x,v:v}); }); }); visits.sort(function(a,b){return a.v.date.localeCompare(b.v.date);});
    // warm signals: positive contacts this week, best first
    var seenW={}, warmAll=logs.filter(function(x){ return (+x.feel||0)>=1&&!/^subject:/i.test(String(x.note||'').trim()); }).sort(function(a,b){ var out=function(x){ return /^(sent|emailed|left (a )?(vm|voicemail|message))\b/i.test(String(x.note||'').trim())?1:0; }; return (+b.feel||0)-(+a.feel||0)||out(a)-out(b)||String(b.date).localeCompare(a.date)||(b.created||0)-(a.created||0); }).filter(function(x){ var k=x.company+'|'+(x.contact||x.name); if(seenW[k])return false; seenW[k]=1; return true; }), warm=warmAll.slice(0,4);
    // follow-ups
    var CN=window.CNET, fuDue=[], fuUp=[]; try{ fuDue=CN&&CN.followups?CN.followups():[]; fuUp=CN&&CN.upcoming?CN.upcoming(5):[]; }catch(e){}
    var fuByDay={}; fuUp.forEach(function(r){ (fuByDay[r.due]=fuByDay[r.due]||[]).push(r); });
    var planLines=String(w.plan||'').split(/\n+/).map(function(s){return s.replace(/^\s*[-•*\d.)]+\s*/,'').trim();}).filter(Boolean);
    var drep=days.filter(function(d){ return RPT.days[d]&&RPT.days[d].status&&RPT.days[d].status!=='none'; });

    var headline=logs.length?logs.length+' touches with '+people+' people at '+cos.length+' companies'+(newCos?' ('+newCos+' new)':'')+' · '+convo+' real conversation'+(convo===1?'':'s')+(inPerson?' · '+inPerson+' in person':''):'No contacts logged in Client Networks this week.';

    var TNR='"Times New Roman",Times,serif', PAPER='#F4F2EC', TRACK='#ECE7DC';
    var css='*{box-sizing:border-box;font-family:'+TNR+'}html{background:#fff}body{margin:0;padding:26px 30px;color:'+INK+';background:#fff;font-size:14px;line-height:1.4;-webkit-print-color-adjust:exact;print-color-adjust:exact}'+
      '.top{background:'+NAVY+';color:#fff;border-radius:14px;padding:16px 22px;display:flex;justify-content:space-between;gap:18px;align-items:center}'+
      '.brand{display:flex;gap:14px;align-items:center}.badge{flex:none;width:46px;height:46px;border-radius:10px;background:'+ORANGE+';color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:19px}'+
      '.top h1{font-size:30px;font-weight:700;margin:2px 0 2px;letter-spacing:-.01em}.ey{font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#AFC0DA}'+
      '.top .who{color:#D9E1EE;font-size:13.5px}.top .wk{text-align:right;flex:none;white-space:nowrap}.top .wk b{display:block;font-size:20px;color:#fff;margin-top:2px}'+
      '.hl{margin:12px 0 0;font-size:16px;font-weight:700}.hl i{font-style:normal;color:'+ORANGE+'}'+
      'h2{font-size:22px;font-weight:700;margin:14px 0 0;color:'+INK+';display:flex;align-items:center;gap:10px}'+
      'h2 .n{display:inline-flex;width:28px;height:28px;border-radius:8px;background:'+NAVY+';color:#fff;align-items:center;justify-content:center;font-size:16px}'+
      '.lede{color:'+MUTE+';margin:2px 0 10px;font-size:14px}'+
      '.ch{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin:0 0 10px}.ch h3{font-size:17px;font-weight:700;margin:0;color:'+INK+'}.ch .note{font-size:12.5px;color:'+MUTE+';text-align:right}'+
      'h4{font-size:15px;font-weight:700;margin:14px 0 6px}'+
      '.kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin:6px 0 0}.k{background:#fff;border:1px solid '+LINE+';border-radius:12px;padding:10px 13px}'+
      '.k .l{font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:'+MUTE+'}.k .v{font-size:30px;font-weight:700;line-height:1.1;margin:4px 0 2px}'+
      '.k.dark{background:'+NAVY+';border-color:'+NAVY+';color:#fff}.k.dark .l{color:#AFC0DA}.k.dark .v{color:'+SAFETY+'}.k.dark .dl{color:#D9E1EE}.k.dark .dl.up{color:#8FD4A8}'+
      '.dl{display:block;font-size:12.5px;color:'+MUTE+'}.dl.up{color:#2E7D4F}.dl.dn{color:#B23A2A}'+
      '.g2{display:grid;grid-template-columns:1fr 1fr;gap:12px}.card{background:#fff;border:1px solid '+LINE+';border-radius:12px;padding:14px 16px;break-inside:avoid}.map{border-radius:12px;overflow:hidden;break-inside:avoid;margin-top:12px}'+
      '.legend{display:flex;gap:14px;flex-wrap:wrap;font-size:12px;color:'+MUTE+';margin-top:6px}.legend i{display:inline-block;width:11px;height:11px;border-radius:3px;margin-right:5px;vertical-align:-1px}'+
      '.hb{display:flex;flex-direction:column;gap:9px}.hbr{display:grid;grid-template-columns:140px 1fr 70px;gap:10px;align-items:center;font-size:14px}.hbl{font-weight:700}'+
      '.hbt{height:18px;background:'+TRACK+';border-radius:4px;overflow:hidden;display:block}.hbt span{display:block;height:100%;border-radius:4px}.hbn{font-size:14px;font-weight:700;text-align:right;white-space:nowrap}'+
      '.li{padding:9px 0;border-top:1px solid #EDE9E0}.li:first-child{border-top:0;padding-top:0}.li b{font-weight:700}.li .s{color:'+MUTE+';font-size:12.5px}'+
      '.chip{display:inline-block;font-size:11.5px;font-weight:700;padding:1px 8px;border-radius:999px;background:'+PAPER+';border:1px solid '+LINE+';margin-left:5px}.chip.hot{background:#FBE9DF;border-color:#F2C3A6;color:'+ORANGE+'}'+
      '.big2{display:flex;gap:22px;flex-wrap:wrap;margin-bottom:12px}.big2 .v{font-size:26px;font-weight:700;line-height:1.1}.big2 .l{font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:'+MUTE+'}'+
      '.pb{break-before:page}ol.plan{margin:0;padding-left:22px}ol.plan li{margin:5px 0;font-size:15px}.muted{color:'+MUTE+'}'+
      '.day{background:#fff;border:1px solid '+LINE+';border-radius:10px;padding:11px 14px;margin-bottom:8px;break-inside:avoid}.day .ey{color:'+MUTE+'}.day p{white-space:pre-wrap;margin:4px 0 0;font-size:13.5px}'+
      '.photos{display:flex;flex-wrap:wrap;gap:10px}.photos figure{margin:0;width:220px;break-inside:avoid}.photos img{width:220px;height:165px;object-fit:cover;border-radius:8px;border:1px solid '+LINE+'}figcaption{font-size:12px;color:'+MUTE+';margin-top:4px}'+
      '.foot{margin-top:22px;font-size:11.5px;color:'+MUTE+';border-top:1px solid '+LINE+';padding-top:8px}@media print{body{padding:0}@page{size:letter;margin:12mm}}';

    var sec1='<h2><span class="n">1</span>What I did this week</h2><p class="lede">Every call, email and meeting logged in Client Networks, Mon '+fmtD(start)+' to Sun '+fmtD(we)+'.</p>'+
      '<div class="kpis">'+
        '<div class="k"><div class="l">Touches</div><div class="v">'+logs.length+'</div>'+delta(logs.length,prev.length)+'</div>'+
        '<div class="k"><div class="l">Companies</div><div class="v">'+cos.length+'</div><span class="dl">'+newCos+' new this week</span></div>'+
        '<div class="k"><div class="l">People</div><div class="v">'+people+'</div><span class="dl">'+t.contacts+' new contacts (reports)</span></div>'+
        '<div class="k dark"><div class="l">Conversations</div><div class="v">'+convo+'</div>'+delta(convo,prevConvo)+'</div>'+
        '<div class="k"><div class="l">In person</div><div class="v">'+inPerson+'</div><span class="dl">meetings, lunches, site visits</span></div>'+
      '</div>'+
      (cos.length?'<div class="map">'+netMap(cos)+'</div><div class="legend"><span><i style="background:'+ORANGE+';border-radius:50%"></i>IB Group</span><span><i style="background:#F4F2EC;border:2px dashed '+SAFETY+';border-radius:50%"></i>New company this week</span><span><i style="background:'+SAFETY+';border-radius:50%"></i>Person I talked with</span><span><i style="background:#C9D3E3;border-radius:50%"></i>Person reached (email or voicemail)</span><span>Number = touches with that company'+(cos.length>10?' · top 10 of '+cos.length+' shown':'')+'</span></div>':'')+
      '<div class="g2" style="margin-top:8px"><div class="card"><div class="ch"><h3>Touches by day</h3><span class="note">Calls · emails · in person</span></div>'+dayBars(shownDays,logs)+'<div class="legend"><span><i style="background:'+NAVY+'"></i>Calls '+cnt.call+'</span><span><i style="background:'+STEEL+'"></i>Emails '+cnt.email+'</span><span><i style="background:'+ORANGE+'"></i>In person '+cnt.person+'</span></div></div>'+
      '<div class="card"><div class="ch"><h3>Against my weekly targets</h3><span class="note">Done / weekly target</span></div>'+hbars([{l:'Emails',v:cnt.email,goal:+tg.email||0},{l:'Calls',v:cnt.call,goal:+tg.call||0},{l:'Visits',v:logs.filter(function(x){return /site visit/i.test(x.type||'');}).length,goal:+tg.visit||0},{l:'Meetings & lunches',v:logs.filter(function(x){return /in-person|lunch|golf/i.test(x.type||'');}).length,goal:+tg.meet||0}])+
      '<p class="muted" style="font-size:11px;margin:8px 0 0">Targets are set on the Game Plan scoreboard. Visits and meetings are where jobs are won.</p></div></div>';

    var winsAll=(w.wins||[]).map(function(x){return {t:x.text,d:x.date};}).concat(wonWeek.map(function(o){ return {t:'Won: '+o.project+(o.value?' ('+money(o.value)+')':''),d:o.closed}; }));
    var sec2='<h2 class="pb"><span class="n">2</span>What it sets up</h2><p class="lede">The relationships and work this week moved forward, and what they are worth.</p>'+
      '<div class="g2"><div class="card"><div class="ch"><h3>Warm signals</h3><span class="note">Contacts marked positive</span></div>'+(warm.length?warm.map(function(x){ return '<div class="li"><b>'+esc(x.name)+'</b> · '+esc(x.companyName||'')+' <span class="chip hot">'+((+x.feel||0)>=2?'Very positive':'Positive')+'</span><div class="s">'+esc(fmtD(x.date,{weekday:'short',month:'short',day:'numeric'})+' · '+x.type)+'</div><div>'+esc(trunc(x.note,130))+'</div></div>'; }).join(''):'<p class="muted">No contacts marked Positive this week.</p>')+'</div>'+
      '<div class="card"><div class="ch"><h3>Projects that moved</h3><span class="note">Real conversations</span></div>'+(moved.length?moved.slice(0,8).map(function(x){ var who=(x.logs||[]).filter(function(l){return inWeek(l)&&(TALKED(l)||MEET.test(l.type||''));}).map(function(l){return l.name;}); return '<div class="li"><b>'+esc(x.p.name)+'</b><span class="chip">'+esc(x.stage)+'</span><div class="s">Talked with '+esc(who.filter(function(v,i,a){return a.indexOf(v)===i;}).join(', '))+'</div></div>'; }).join(''):'<p class="muted">No project contacts reached a real conversation this week.</p>')+
        (touchedPlays.length>moved.length?'<p class="muted" style="margin:8px 0 0;font-size:11.5px">'+(touchedPlays.length-moved.length)+' more project'+(touchedPlays.length-moved.length===1?'':'s')+' touched by email or voicemail.</p>':'')+'</div></div>'+
      '<div class="g2" style="margin-top:14px"><div class="card"><div class="ch"><h3>Open pipeline</h3><span class="note">Priced · value · weighted</span></div><div class="big2"><div><div class="l">Open value</div><div class="v">'+money(openV)+'</div></div><div><div class="l">Weighted</div><div class="v">'+money(weighted)+'</div></div><div><div class="l">Priced</div><div class="v">'+priced.length+'</div></div></div>'+hbars(stRows,{fmt:money})+'<p class="muted" style="font-size:11.5px;margin:8px 0 0">As of '+esc(fmtD(today(),{month:'short',day:'numeric',year:'numeric'}))+', from the Pipeline tab, priced opportunities only. Weighted = value × the chance of each stage.</p></div>'+
      '<div class="card"><div class="ch"><h3>Wins</h3><span class="note">'+winsAll.length+' this week</span></div>'+(winsAll.length?winsAll.map(function(x){ return '<div class="li"><b>'+esc(x.t)+'</b><div class="s">'+esc(x.d||'')+'</div></div>'; }).join(''):'<p class="muted">None logged this week.</p>')+
        '<h4>Proposals this week</h4><div class="big2"><div><div class="v">'+t.proposals+'</div><div class="l">from daily reports</div></div></div></div></div>';

    var fuDays=Object.keys(fuByDay).sort();
    var sec3='<h2 class="pb"><span class="n">3</span>Where I\'m focused next week</h2><p class="lede">Week of '+fmtD(nStart)+' – '+fmtD(addDays(nStart,4))+'.</p>'+
      '<div class="card"><div class="ch"><h3>The plan</h3><span class="note">From the Work week summary</span></div>'+(planLines.length?'<ol class="plan">'+planLines.map(function(l){return '<li>'+esc(l)+'</li>';}).join('')+'</ol>':'<p class="muted">No plan written yet. Add it under "Plan for next week" on the Work week summary.</p>')+'</div>'+
      '<div class="g2" style="margin-top:14px"><div class="card"><div class="ch"><h3>Top plays to push</h3><span class="note">Game Plan · next move</span></div>'+(topPlays.length?topPlays.map(function(x){ var nm=GP&&GP.nextMove?GP.nextMove(x):null; return '<div class="li"><b>'+esc(x.p.name)+'</b><span class="chip">'+esc(x.stage)+'</span><span class="chip">score '+x.score+'</span><div class="s">'+esc([x.tim&&x.tim.l, x.p.city].filter(Boolean).join(' · '))+'</div>'+(nm?'<div>Next: '+esc(nm.l)+'</div>':'')+'</div>'; }).join(''):'<p class="muted">No projects on the Game Plan yet.</p>')+'</div>'+
      '<div class="card"><div class="ch"><h3>Follow-ups</h3><span class="note">7 working days apart</span></div><div class="big2"><div><div class="v">'+fuUp.length+'</div><div class="l">due next 5 working days</div></div><div><div class="v">'+fuDue.length+'</div><div class="l">due or overdue now</div></div></div>'+
        (fuDays.length?fuDays.map(function(d){ var r=fuByDay[d]; return '<div class="li"><b>'+esc(fmtD(d,{weekday:'short',month:'short',day:'numeric'}))+'</b> · '+r.length+'<div class="s">'+esc(r.slice(0,4).map(function(x){return x.person+' ('+x.company+')';}).join(', ')+(r.length>4?', +'+(r.length-4)+' more':''))+'</div></div>'; }).join(''):'')+
        '<p class="muted" style="font-size:11.5px;margin:8px 0 0">Everyone I contact comes due again 7 working days later. As of '+esc(fmtD(today()))+'.</p>'+
        '<h4>Visits planned</h4>'+(visits.length?visits.map(function(v){ return '<div class="li"><b>'+esc(fmtD(v.v.date,{weekday:'short',month:'short',day:'numeric'}))+'</b> · '+esc(v.x.p.name)+'<div class="s">'+esc([v.v.where,v.v.ask].filter(Boolean).join(' · '))+'</div></div>'; }).join(''):'<p class="muted">None on the calendar for next week.</p>')+'</div></div>'+
      '<div class="card" style="margin-top:12px"><div class="ch"><h3>Notes and decisions for Juan Carlos</h3><span class="note">Needs a decision or approval</span></div>'+(String(w.notes||'').trim()?'<p style="white-space:pre-wrap;margin:0">'+esc(w.notes)+'</p>':'<p class="muted">None this week.</p>')+'</div>';

    var app='<h2 class="pb">Daily reports</h2><p class="lede">Short version of each day. The full reports are in the portal under Daily Reports.</p>'+(drep.length?drep.map(function(d){ var r=RPT.days[d]; return '<div class="day"><div class="ey">'+fmtD(d,{weekday:'long',month:'short',day:'numeric'})+' · '+(r.status==='submitted'?'Submitted':'Draft')+' · Calls '+(r.calls||0)+' · Meetings '+(r.meetings||0)+' · New contacts '+(r.contacts||0)+' · Proposals '+(r.proposals||0)+'</div>'+(r.title?'<h4 style="margin:6px 0 0">'+esc(r.title)+'</h4>':'')+(r.happened?'<p>'+esc(trunc(r.happened,600))+'</p>':'')+(r.movement?'<p><b>Pipeline movement:</b> '+esc(trunc(r.movement,300))+'</p>':'')+(r.tomorrow?'<p><b>Next:</b> '+esc(trunc(r.tomorrow,300))+'</p>':'')+'</div>'; }).join(''):'<p class="muted">No daily reports this week.</p>')+
      ((w.photos||[]).length?'<h2>Photos ('+w.photos.length+')</h2><div class="photos">'+w.photos.map(function(p){return '<figure><img src="'+p.src+'" alt=""><figcaption>'+esc(p.name)+' · '+esc(p.date)+'</figcaption></figure>';}).join('')+'</div>':'');

    return '<!doctype html><html><head><meta charset="utf-8"><title>Week in Review — week ending '+we+'</title><style>'+css+'</style></head><body>'+
      '<div class="top"><div class="brand"><div class="badge">IB</div><div><div class="ey">IB Group Worldwide · Week in Review</div><h1>Work Week Summary</h1><div class="who">Samuel R. Carstens · Construction BD Manager, Strategic Accounts &amp; Data Centers · Prepared for Juan Carlos</div></div></div><div class="wk"><div class="ey">Week ending</div><b>'+esc(fmtD(we,{month:'short',day:'numeric',year:'numeric'}))+'</b><div class="who">'+esc(fmtD(start)+' – '+fmtD(we))+'</div></div></div>'+
      '<p class="hl">'+esc(headline)+(warmAll.length?' · <i>'+warmAll.length+' warm signal'+(warmAll.length===1?'':'s')+'</i>':'')+'</p>'+
      sec1+sec2+sec3+app+
      '<div class="foot">Generated '+esc(fmtD(today(),{month:'short',day:'numeric',year:'numeric'}))+' from the BD Progress Portal (Client Networks contact log, Pipeline, Projects and Game Plan). In the print dialog choose "Save as PDF".</div>'+
      '<script>window.addEventListener("load",function(){setTimeout(function(){window.print()},700)})<\/script></body></html>';
  }
  window.BDP_WEEKPDF={ build:build };
})();
