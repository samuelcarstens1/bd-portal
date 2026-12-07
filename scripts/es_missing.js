#!/usr/bin/env node
/* Lists the on-screen text the Spanish switch has no translation for.
   Usage: node scripts/es_missing.js <site url> <out.json>
   Opens the site in Spanish, visits every tab (and, with DEEP=1, every project page), and writes
   {"<tab>": ["English text", ...]} — exactly the strings data/i18n.json needs keys for.
   Keys are made with the page's own hash (window.BDP_MT.key) and saved alongside as {"keys": {text: key}}. */
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const [url,out]=process.argv.slice(2);const b=await chromium.launch();const p=await b.newPage({viewport:{width:1280,height:900}});
await p.addInitScript(()=>{try{localStorage.setItem('bdp-lang','es')}catch(e){}});
await p.goto(url);await p.waitForTimeout(9000);
const views=await p.evaluate(()=>Array.from(document.querySelectorAll('.nav a[data-view]')).map(a=>a.dataset.view));
const seen=new Set(),res={};
const grab=async name=>{const m=await p.evaluate(()=>window.BDP_MT?window.BDP_MT.missing():[]);const fresh=m.filter(x=>!seen.has(x));fresh.forEach(x=>seen.add(x));if(fresh.length)res[name]=(res[name]||[]).concat(fresh);};
for(const v of views){await p.evaluate(v=>{location.hash='#'+v},v);await p.waitForTimeout(1500);
  await p.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));await p.waitForTimeout(400);await grab(v);}
if(process.env.DEEP){
  // every project page
  const ids=await p.evaluate(()=>{try{return JSON.parse(localStorage.getItem('bdp-projects')||'[]').map(x=>x.id)}catch(e){return []}});
  for(const id of ids){await p.evaluate(id=>{window.BDP_PROJECTS&&window.BDP_PROJECTS.open(id)},id);await p.waitForTimeout(450);await grab('project-pages');}
  // every Client Networks company profile
  const cos=await p.evaluate(()=>Object.keys(window.CNET_COMPANIES||{}));
  for(const c of cos){await p.evaluate(c=>{try{window.CNET&&window.CNET.open(c,null,'profile')}catch(e){}},c);await p.waitForTimeout(450);await grab('company-pages');}
  // every daily report
  await p.evaluate(()=>{location.hash='#reports'});await p.waitForTimeout(800);
  const days=await p.evaluate(()=>{try{return Object.keys((JSON.parse(localStorage.getItem('bdp-reports')||'{}').days)||{})}catch(e){return []}});
  for(const d of days){await p.evaluate(d=>{const el=document.querySelector('[data-day="'+d+'"],[data-date="'+d+'"]');if(el)el.click();},d);await p.waitForTimeout(350);await grab('daily-reports');}
}
const keys=await p.evaluate(a=>{const o={};a.forEach(t=>{o[t]=window.BDP_MT.key(t)});return o;},[...seen]);
fs.writeFileSync(out,JSON.stringify({tabs:res,keys:keys}));
for(const k in res)console.log(k.padEnd(14),String(res[k].length).padStart(5),'strings',String(res[k].reduce((a,s)=>a+s.length,0)).padStart(7),'chars');
await b.close();})();
