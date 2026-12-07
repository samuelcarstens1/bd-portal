/* Game Plan tab: work target jobs as "plays" instead of one-off touches.
   - Today: the emails drafted this morning, the calls due, and the visits planned.
   - Plays: target jobs ranked by timing, size, our "in" and distance from Miami, each with its relationship stage and next move.
   - Visits: job sites and the builder's nearest office, grouped into Miami & Broward, day trips (3 hrs or less each way)
     and overnight trips; pick stops to plan a field day or trip, which puts them on the Calendar.
   - Scoreboard: plays by relationship stage and this week's touches against targets.
   - Trip (while a trip is planned): its stops by day, hotels, and progress worked out from the contact log.
   Reads bdp-projects (Projects tab), bdp-cnet-logs (Client Networks contact log), bdp-calendar, the morning call list
   (db collection callList) and email drafts (db collection radarOutreach). Saves play state on the project (p.play),
   settings and targets under bdp-gameplan, and visits as Calendar events. */
(function(){
  'use strict';
  const root = document.getElementById('gameplan'); if (!root) return;
  const L = window.BDP_LOCALE || 'en-US', ES = String(L).toLowerCase().indexOf('es') === 0;
  const tx = (en, es) => ES ? es : en;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => iso(new Date());
  const dayNum = (s) => { const d = new Date(String(s).slice(0, 10) + 'T12:00:00'); return isNaN(d) ? null : Math.floor(d / 864e5); };
  const fmtDay = (s) => { const d = new Date(String(s).slice(0, 10) + 'T12:00:00'); return isNaN(d) ? '' : d.toLocaleDateString(L, { weekday:'short', month:'short', day:'numeric' }); };
  const PJ = () => window.BDP_PROJECTS;
  const CN = () => window.CNET;

  // ---------- settings ----------
  const DEF = { home:{ label:'Miami (Edgewater)', lat:25.8003, lon:-80.1906 }, dayTripHrs:3, localHrs:1,
    targets:{ email:25, call:40, linkedin:10, visit:4, meet:2 } };
  function settings(){ const s = load('bdp-gameplan', {}) || {}; return Object.assign({}, DEF, s, { targets: Object.assign({}, DEF.targets, s.targets || {}) }); }

  // ---------- places: project cities and builder offices ----------
  const CITY = {
    'miami,fl':[25.7617,-80.1918], 'miamibeach,fl':[25.7907,-80.1300], 'sunrise,fl':[26.1338,-80.2706], 'fortlauderdale,fl':[26.1224,-80.1373],
    'westpalmbeach,fl':[26.7153,-80.0534], 'fortmyers,fl':[26.6406,-81.8723], 'estero,fl':[26.4381,-81.8068], 'naples,fl':[26.1420,-81.7948],
    'tampa,fl':[27.9506,-82.4572], 'palmetto,fl':[27.5214,-82.5723], 'orlando,fl':[28.5384,-81.3789], 'jacksonville,fl':[30.3322,-81.6557],
    'charlotte,nc':[35.2271,-80.8431], 'raleigh,nc':[35.7796,-78.6382], 'nashville,tn':[36.1627,-86.7816], 'houston,tx':[29.7604,-95.3698],
    'dallas,tx':[32.7767,-96.7970], 'sanantonio,tx':[29.4241,-98.4936], 'terrell,tx':[32.7360,-96.2753], 'austin,tx':[30.2672,-97.7431],
    'atlanta,ga':[33.7490,-84.3880], 'richlandparish,la':[32.4060,-91.7620], 'rayville,la':[32.4724,-91.7551], 'pecanisland,la':[29.6530,-92.4390],
    'neworleans,la':[29.9511,-90.0715], 'batonrouge,la':[30.4515,-91.1871], 'charleston,sc':[32.7765,-79.9311], 'panamacity,fl':[30.1588,-85.6602] };
  function cityKey(city, st){ return norm(String(city || '').replace(/\(.*?\)/g, '')) + ',' + String(st || '').toLowerCase(); }
  const PINS = () => ((window.OFFICEMAP_DATA || {}).pins || []);
  function siteLL(p){
    const k = cityKey(p.city, p.state); if (CITY[k]) return { lat: CITY[k][0], lon: CITY[k][1] };
    const c = norm(String(p.city || '').replace(/\(.*?\)/g, ''));
    const pin = PINS().find((x) => x.st === p.state && norm(x.o).indexOf(c) === 0 && c.length > 3);
    return pin ? { lat: pin.lat, lon: pin.lon } : null;
  }
  function miles(a, b){
    if (!a || !b) return null;
    const R = 3958.8, r = (x) => x * Math.PI / 180, dLa = r(b.lat - a.lat), dLo = r(b.lon - a.lon);
    const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLo / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  const driveHrs = (mi) => mi == null ? null : (mi * 1.15) / 63;   // road miles run ~15% longer than straight-line; ~63 mph average
  const fmtHrs = (h) => h == null ? tx('distance unknown', 'distancia desconocida') : h < 0.75 ? Math.max(10, Math.round(h * 60 / 5) * 5) + ' min' : (Math.round(h * 2) / 2) + ' hr';
  function zoneOf(h, st){ const s = settings(); if (h == null) return 'trip'; return h <= s.localHrs ? 'local' : h <= s.dayTripHrs ? 'day' : 'trip'; }
  const ZONES = { local:{ l:tx('Miami & Broward', 'Miami y Broward'), d:tx('An hour or less. Fit these into a weekly field day.', 'Una hora o menos. Encájelos en un día de campo semanal.') },
    day:{ l:tx('Day trips', 'Viajes de un día'), d:tx('Up to 3 hours each way. Out and back in one day.', 'Hasta 3 horas por trayecto. Ida y vuelta en un día.') },
    trip:{ l:tx('Overnight trips', 'Viajes con noche'), d:tx('More than 3 hours. Batch these by area and book a hotel.', 'Más de 3 horas. Agrúpelos por zona y reserve hotel.') } };
  // a builder's office nearest the job site (from the Office Map research)
  function nearestOffice(teamName, ll){
    const n = norm(teamName); if (n.length < 4) return null;
    const head = n.slice(0, Math.min(n.length, 8));
    const pins = PINS().filter((x) => { const m = norm(x.n); return m.indexOf(head) === 0 || n.indexOf(m.slice(0, 8)) === 0; });
    if (!pins.length) return null;
    return pins.map((x) => ({ x, d: ll ? miles(ll, { lat:x.lat, lon:x.lon }) : 0 })).sort((a, b) => a.d - b.d)[0].x;
  }

  // ---------- relationship stages ----------
  const REL = [
    { k:'No contact', c:'#9AA6BA' }, { k:'Name found', c:'#5AA9F0' }, { k:'Talked', c:'#E0B23C' }, { k:'Met in person', c:'#F2804A' },
    { k:'Asked to price', c:'#E8452C' }, { k:'Proposal', c:'#C44A08' }, { k:'Won', c:'#2E9E6B' }];
  const REL_ES = { 'No contact':'Sin contacto', 'Name found':'Nombre encontrado', 'Talked':'Conversamos', 'Met in person':'Nos reunimos', 'Asked to price':'Nos pidieron precio', 'Proposal':'Propuesta', 'Won':'Ganado' };
  const relL = (k) => ES ? (REL_ES[k] || k) : k;
  const relIx = (k) => Math.max(0, REL.findIndex((r) => r.k === k));
  const MEET = /in-person|lunch|site visit|golf/i;
  const TALKED = (t) => (t.type === 'Call' && (t.duration && t.duration !== 'u5' || (+t.feel || 0) > 0)) || /replied|reply:|got back|answered/i.test(t.note || '');

  // ---------- plays ----------
  function teamPeople(p){
    const out = [];
    (p.team || []).forEach((t) => (t.people || []).forEach((x) => out.push({ name:x.name, title:x.title || '', priority:x.priority || 'C', co:t.co, coName:t.name, role:t.role, why:x.why || '', email:x.email || '' })));
    return out.sort((a, b) => (a.priority > b.priority ? 1 : a.priority < b.priority ? -1 : 0));
  }
  function timingScore(p){
    const txt = [p.notes, p.brief && p.brief.stage].join(' ');
    if (/pre-permit|no ground broken|2029|2030/i.test(txt) && !/now/i.test((txt.match(/window:[^\n]*/i) || [''])[0])) return { v:0.5, l:tx('Later (2028+)', 'Más adelante (2028+)') };
    const w = (txt.match(/(?:labor )?window:\s*([^\n]*)/i) || [])[1] || '';
    if (/^\s*now/i.test(w) || /interiors (are )?(underway|active|climbing)|finish push|final interiors/i.test(txt)) return { v:3, l:tx('Interiors now', 'Interiores ahora') };
    if (p.intStart){ const m = (dayNum(p.intStart + '-15') - dayNum(today())) / 30; if (m <= 1) return { v:3, l:tx('Interiors now', 'Interiores ahora') }; if (m <= 6) return { v:2, l:tx('Interiors within 6 months', 'Interiores en 6 meses') }; }
    if (/dec 2026|q1 2027|jan 2027|early 2027|late 2026/i.test(w + ' ' + txt)) return { v:2, l:tx('Interiors within 6 months', 'Interiores en 6 meses') };
    return { v:1, l:tx('Timing not confirmed', 'Fechas sin confirmar') };
  }
  function sizeScore(p){
    const v = +p.value || 0, t = String(p.type || '') + ' ' + p.name;
    if (v >= 100e6 || /hospital|stadium|data center|airport|terminal|convention|tower/i.test(t)) return 3;
    if (/hotel|multifamily|residences|campus|mixed/i.test(t)) return 2;
    return 1;
  }
  function playOf(p, logs){
    const s = settings(), ppl = teamPeople(p), names = new Set(ppl.map((x) => norm(x.name)));
    const mine = logs.filter((t) => names.has(norm(t.name))).sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.created || 0) - (b.created || 0));
    let auto = ppl.length ? 'Name found' : 'No contact';
    if (mine.some(TALKED)) auto = 'Talked';
    if (mine.some((t) => MEET.test(t.type || ''))) auto = 'Met in person';
    if (p.stage === 'Pricing') auto = REL[Math.max(relIx(auto), relIx('Asked to price'))].k;
    if (p.stage === 'Won') auto = 'Won';
    const play = p.play || {}, stage = play.stage || auto;
    const ll = siteLL(p), mi = miles(s.home, ll), hrs = driveHrs(mi), zone = zoneOf(hrs);
    const client = (p.team || []).some((t) => t.co && CN() && CN().isClient && CN().isClient(t.co)) ||
      (p.team || []).some((t) => (CN() && CN().clients ? CN().clients() : []).some((k) => norm(k) && norm(t.name).indexOf(norm(k)) === 0));
    const inTxt = (String(p.notes || '').match(/The in we used:\s*([^\n]*)/i) || [])[1] || '';
    const inV = client ? 3 : mine.length ? 2 : inTxt && !/^none/i.test(inTxt) ? 1 : 0;
    const tim = timingScore(p), sz = sizeScore(p), dv = zone === 'local' ? 3 : zone === 'day' ? 2 : 1;
    const score = Math.round(((tim.v * 3) + (sz * 2) + (inV * 2) + (dv * 2)) / 30 * 100);
    const last = mine[mine.length - 1] || null;
    const visits = (play.visits || []).slice().sort((a, b) => a.date.localeCompare(b.date));
    const nextVisit = visits.find((v) => v.status !== 'done' && v.date >= today());
    const lastVisit = visits.filter((v) => v.status === 'done').slice(-1)[0];
    return { p, ppl, lead: ppl[0] || null, logs: mine, last, stage, auto, manual: !!play.stage, ll, mi, hrs, zone, client, inV, inTxt, tim, sz, score, nextVisit, lastVisit, active: !/^(Won|Lost|Passed)$/.test(p.stage || '') };
  }
  // the next move in the sequence: email, then call, then LinkedIn or an intro, then a visit, then lunch and a site walk
  function nextMove(x){
    const lead = x.lead ? x.lead.name : tx('the right person', 'la persona indicada');
    if (!x.ppl.length) return { k:'research', l:tx('Find who runs interiors on this job', 'Averiguar quién lleva los interiores') };
    if (x.nextVisit) return { k:'visit', l:tx('Visit planned ' + fmtDay(x.nextVisit.date), 'Visita planeada ' + fmtDay(x.nextVisit.date)) };
    const ri = relIx(x.stage), last = x.last, ago = last ? dayNum(today()) - dayNum(last.date) : null;
    if (ri >= relIx('Met in person')) return { k:'lunch', l:tx('Lunch or a site walk with ' + lead + ', then ask to price', 'Almuerzo o recorrido con ' + lead + ', luego pedir precio') };
    if (ri === relIx('Talked')) return { k:'visit', l:tx('Meet ' + lead + ' in person', 'Reunirse con ' + lead + ' en persona') };
    if (!last) return { k:'email', l:tx('Email ' + lead, 'Escribir a ' + lead) };
    if (last.type === 'Email' && ago >= 2) return { k:'call', l:tx('Call ' + lead, 'Llamar a ' + lead) };
    if (last.type === 'Call' && ago >= 2) return x.zone === 'trip' ? { k:'linkedin', l:tx('LinkedIn note or an intro to ' + lead, 'Nota en LinkedIn o presentación a ' + lead) } : { k:'visit', l:tx('Drop by the site or office', 'Pasar por la obra o la oficina') };
    return { k:'wait', l:tx('Give it two business days, then follow up', 'Esperar dos días hábiles y dar seguimiento') };
  }
  const MOVE_ICON = { email:'✉', call:'☎', linkedin:'in', visit:'⌖', lunch:'☕', research:'?', wait:'…' };

  // ---------- db reads: today's call list and drafts ----------
  const DBX = { calls:null, drafts:null, at:'' };
  async function loadDb(){
    const db = window.BDP_SYNC && window.BDP_SYNC.db && window.BDP_SYNC.db(); if (!db) return;
    const d = today(); if (DBX.at === d && DBX.calls) return;
    try { const c = await db.collection('callList').doc(d).get(); DBX.calls = c && c.exists ? (c.data() || {}) : {}; } catch (e) { DBX.calls = {}; }
    try { const q = await db.collection('radarOutreach').where('date', '==', d).get(); DBX.drafts = []; q.forEach((x) => { const v = x.data() || {}; if (v.status === 'draft ready') DBX.drafts.push(v); }); } catch (e) { DBX.drafts = []; }
    DBX.at = d; if (location.hash === '#gameplan') render();
  }

  // ---------- state ----------
  const S = { tab: load('bdp-gp-tab', 'today') || 'today', sel: new Set(), planDate: '', msg: '', all: false };
  function plays(){
    const logs = load('bdp-cnet-logs', []) || [], list = (PJ() ? PJ().list() : load('bdp-projects', [])) || [];
    return list.map((p) => playOf(p, logs)).sort((a, b) => b.score - a.score);
  }
  function weekStart(){ const d = new Date(); d.setHours(12, 0, 0, 0); const k = (d.getDay() + 6) % 7; d.setDate(d.getDate() - k); return iso(d); }

  // ---------- trips: a road trip plan (stops, hotels) whose progress comes from the contact log ----------
  // Trips live in bdp-gameplan.trips (synced, never exported). Each stop's status is worked out from Client Networks
  // contacts with its people (reached out → talked → met; trip.since limits the window if set), unless Samuel set it by hand
  // (meeting set, met, skip).
  const TRIP_ST = [
    { k:'none', l:tx('Not contacted', 'Sin contactar'), c:'#9AA6BA' },
    { k:'reached', l:tx('Reached out', 'Contactado'), c:'#E0B23C' },
    { k:'talked', l:tx('Talked', 'Conversamos'), c:'#F2804A' },
    { k:'set', l:tx('Meeting set', 'Reunión agendada'), c:'#2B6CB0' },
    { k:'met', l:tx('Met in person', 'Nos reunimos'), c:'#2E9E6B' },
    { k:'skip', l:tx('Not this trip', 'No en este viaje'), c:'#8A97AB' }];
  const tripSt = (k) => TRIP_ST.find((s) => s.k === k) || TRIP_ST[0];
  function trips(){ return (load('bdp-gameplan', {}) || {}).trips || []; }
  function activeTrip(){ const d = today(); return trips().filter((t) => (t.end || '') >= d).sort((a, b) => a.start.localeCompare(b.start))[0] || null; }
  function saveTrip(id, fn){
    const s = load('bdp-gameplan', {}) || {}; const t = (s.trips || []).find((x) => x.id === id); if (!t) return false;
    fn(t); return save('bdp-gameplan', s);
  }
  // contacts for a stop: its named people at that company (or anyone there when no one is named and no sibling stop names them)
  function stopLogs(trip, st, logs){
    const own = (st.people || []).map((p) => norm(p.name)).filter(Boolean);
    const others = new Set(); (trip.stops || []).forEach((o) => { if (o.id !== st.id && o.co === st.co) (o.people || []).forEach((p) => others.add(norm(p.name))); });
    return logs.filter((t) => (t.date || '') >= (trip.since || '') && (
      own.length ? own.includes(norm(t.name)) && (!st.co || (t.company || '') === st.co || !t.company)
                 : st.co && (t.company || '') === st.co && !others.has(norm(t.name))))
      .sort((a, b) => (a.date + (a.created || '')).localeCompare(b.date + (b.created || '')));
  }
  function stopState(trip, st, logs){
    const L2 = stopLogs(trip, st, logs), last = L2[L2.length - 1] || null;
    let auto = 'none';
    if (L2.length) auto = 'reached';
    if (L2.some((t) => TALKED(t) && !/auto-?reply|out of (the )?office|no longer (works|with)/i.test(t.note || ''))) auto = 'talked';
    if (L2.some((t) => MEET.test(t.type || '') && t.date >= trip.start && t.date <= trip.end)) auto = 'met';
    const k = st.status && st.status !== 'auto' ? st.status : auto;
    return { k, auto, last, n:L2.length };
  }
  function tripView(){
    const trip = activeTrip();
    if (!trip) return '<section class="gp-card"><p class="gp-muted">' + tx('No trip planned. Send Claude a trip plan and it will show up here with its stops and hotels.', 'No hay viaje planeado. Envíele a Claude un plan de viaje y aparecerá aquí con sus paradas y hoteles.') + '</p></section>';
    const logs = load('bdp-cnet-logs', []) || [], d = today();
    const rows = (trip.stops || []).map((st) => ({ st, s: stopState(trip, st, logs) }));
    const live = rows.filter((r) => r.s.k !== 'skip'), n = live.length || 1;
    const cnt = (ks) => live.filter((r) => ks.includes(r.s.k)).length;
    const touched = cnt(['reached', 'talked', 'set', 'met']), talked = cnt(['talked', 'set', 'met']), set = cnt(['set', 'met']), met = cnt(['met']);
    const days = (dayNum(trip.start) || 0) - (dayNum(d) || 0);
    const bar = (lbl, v) => '<div class="gp-frow"><span>' + esc(lbl) + '</span><div class="gp-fbar" role="img" aria-label="' + esc(lbl + ': ' + v + ' / ' + live.length) + '"><span style="width:' + Math.round(100 * v / n) + '%"></span></div><span class="gp-fn">' + v + ' / ' + live.length + '</span></div>';
    const lodging = (trip.lodging || []).map((h) => '<li class="gp-item"><label class="gp-check"><input type="checkbox" data-gp="tripbook" data-arg="' + esc(h.id) + '"' + (h.booked ? ' checked' : '') + '><span class="gp-sr">' + tx('Booked', 'Reservado') + '</span></label><div><b>' + esc(h.name) + '</b>' + (h.booked ? ' <span class="gp-tbook">' + tx('Booked', 'Reservado') + '</span>' : (h.first ? ' <span class="gp-warn">' + tx('Book this first', 'Reservar primero') + '</span>' : '')) +
      '<div class="gp-sub">' + esc([fmtDay(h.from) + ' → ' + fmtDay(h.to), h.nights ? h.nights + tx(' nights', ' noches') : '', h.address].filter(Boolean).join(' · ')) + '</div>' + (h.phone ? '<div class="gp-sub"><a href="tel:' + esc(h.phone.replace(/[^\d+]/g, '')) + '">' + esc(h.phone) + '</a>' + (h.note ? ' · ' + esc(h.note) : '') + '</div>' : '') + '</div></li>').join('');
    const toCall = rows.filter((r) => r.s.k === 'none').map((r) => r.st);
    const stopHtml = (r) => {
      const st = r.st, s = r.s, t = tripSt(s.k), lt = s.last;
      const ppl = (st.people || []).map((p) => (st.co ? '<button type="button" class="gp-link" data-gp="person" data-co="' + esc(st.co) + '" data-arg="' + esc(p.name) + '">' + esc(p.name) + '</button>' : '<b>' + esc(p.name) + '</b>') + (p.title ? ' <span class="gp-muted">' + esc(p.title) + '</span>' : '') + (p.phone ? ' · <a href="tel:' + esc(p.phone.replace(/[^\d+x]/g, '').replace(/x.*/, '')) + '">' + esc(p.phone) + '</a>' : '')).join('<br>');
      return '<li class="gp-tstop" style="--rc:' + t.c + '"><div class="gp-tstop-main"><div class="gp-tstop-head"><span class="gp-tco">' + (st.client ? '<span class="gp-star" title="' + tx('IB Group client', 'Cliente de IB Group') + '">★</span> ' : '') + esc(st.company) + '</span> <span class="gp-muted">· ' + esc(st.city || '') + '</span> <span class="gp-rel" style="--rc:' + t.c + '">' + esc(t.l) + (st.status && st.status !== 'auto' ? '' : ' <span class="gp-auto">' + tx('auto', 'auto') + '</span>') + '</span></div>' +
        (ppl ? '<div class="gp-sub gp-tppl">' + ppl + '</div>' : '') +
        (st.office ? '<div class="gp-sub">' + tx('Office', 'Oficina') + ': <a href="tel:' + esc(st.office.replace(/[^\d+]/g, '')) + '">' + esc(st.office) + '</a></div>' : '') +
        (st.goal ? '<div class="gp-ask">' + tx('Goal', 'Objetivo') + ': ' + esc(st.goal) + '</div>' : '') +
        (st.when ? '<div class="gp-ask"><b>' + tx('Meeting', 'Reunión') + ':</b> ' + esc(fmtDay(st.when) + (st.when.length > 10 ? ' ' + st.when.slice(11, 16) : '')) + '</div>' : '') +
        '<div class="gp-sub">' + (lt ? tx('Last touch', 'Último contacto') + ': ' + esc(fmtDay(lt.date) + ' · ' + (lt.type || '') + ' · ' + (lt.name || '')) + (s.n > 1 ? ' (' + s.n + ')' : '') : tx('No contact logged yet.', 'Sin contactos registrados aún.')) + '</div></div>' +
        '<div class="gp-tctl"><label class="gp-lbl" for="gpts-' + esc(st.id) + '">' + tx('Status', 'Estado') + '</label><select id="gpts-' + esc(st.id) + '" class="gp-sel" data-gp="tripst" data-arg="' + esc(st.id) + '"><option value="auto"' + (!st.status || st.status === 'auto' ? ' selected' : '') + '>' + tx('Auto: ', 'Auto: ') + esc(tripSt(s.auto).l) + '</option>' +
        ['set', 'met', 'skip'].map((k) => '<option value="' + k + '"' + (st.status === k ? ' selected' : '') + '>' + esc(tripSt(k).l) + '</option>').join('') + '</select>' +
        (st.status === 'set' || st.when ? '<label class="gp-lbl" for="gptw-' + esc(st.id) + '">' + tx('When', 'Cuándo') + '</label><input id="gptw-' + esc(st.id) + '" class="gp-in" type="datetime-local" min="' + esc(trip.start) + 'T00:00" max="' + esc(trip.end) + 'T23:59" value="' + esc(st.when ? (st.when.length > 10 ? st.when.slice(0, 16) : st.when + 'T09:00') : '') + '" data-gp="tripwhen" data-arg="' + esc(st.id) + '">' : '') +
        (st.co ? '<button type="button" class="gp-mini" data-gp="person" data-co="' + esc(st.co) + '" data-arg="' + esc((st.people && st.people[0] && st.people[0].name) || '') + '">' + tx('Log a contact', 'Registrar contacto') + '</button>' : '') + '</div></li>';
    };
    const blocks = (trip.days || []).map((b) => {
      const mine = rows.filter((r) => r.st.block === b.id);
      return '<section class="gp-card gp-tday"><h3 class="gp-h2">' + esc(b.label) + (mine.length ? ' <span class="gp-n">' + mine.length + '</span>' : '') + '</h3><div class="gp-sub">' + esc(b.route) + (b.night ? ' · ' + tx('Night', 'Noche') + ': ' + esc(b.night) : '') + '</div>' +
        (b.note ? '<p class="gp-muted gp-tight" style="margin-top:6px">' + esc(b.note) + '</p>' : '') +
        (mine.length ? '<ul class="gp-tstops">' + mine.map(stopHtml).join('') + '</ul>' : '') + '</section>';
    }).join('');
    return '<section class="gp-card gp-plan"><h2 class="gp-h2">' + esc(trip.name) + '</h2><div class="gp-sub">' + esc(fmtDay(trip.start) + ' → ' + fmtDay(trip.end)) + (trip.miles ? ' · ' + esc(trip.miles) : '') + (trip.budget ? ' · ' + tx('Budget', 'Presupuesto') + ' ' + esc(trip.budget) : '') + ' · ' +
      (days > 0 ? '<b>' + tx('Leave in ' + days + ' day' + (days === 1 ? '' : 's'), 'Salida en ' + days + ' día' + (days === 1 ? '' : 's')) + '</b>' : days === 0 ? '<b>' + tx('Leave today', 'Salida hoy') + '</b>' : '<b>' + tx('On the road', 'En ruta') + '</b>') + '</div>' +
      '<div class="gp-funnel" style="margin-top:12px">' + bar(tx('Reached out', 'Contactados'), touched) + bar(tx('Talked', 'Conversamos'), talked) + bar(tx('Meetings set', 'Reuniones agendadas'), set) + bar(tx('Met in person', 'Reuniones hechas'), met) + '</div>' +
      (S.msg ? '<p class="gp-msg" role="status">' + esc(S.msg) + '</p>' : '') + '</section>' +
      '<div class="gp-grid2" style="margin-bottom:16px">' +
      '<section class="gp-card"><h2 class="gp-h2">' + tx('Call next', 'Llamar ahora') + ' <span class="gp-n">' + toCall.length + '</span></h2>' + (toCall.length ? '<p class="gp-muted gp-tight">' + tx('No contact logged with these yet. Call to set a time, log it in Client Networks, and this list updates by itself.', 'Aún sin contactos registrados. Llame para agendar, regístrelo en Redes de clientes y esta lista se actualiza sola.') + '</p><ul class="gp-list">' + toCall.map((st) => '<li class="gp-item"><div><b>' + (st.client ? '★ ' : '') + (st.co ? '<button type="button" class="gp-link" data-gp="person" data-co="' + esc(st.co) + '" data-arg="' + esc('') + '">' + esc(st.company) + '</button>' : esc(st.company)) + '</b> <span class="gp-muted">· ' + esc(st.city || '') + '</span><div class="gp-sub">' + ((st.people || []).length ? st.people.map((p) => (st.co ? '<button type="button" class="gp-link" data-gp="person" data-co="' + esc(st.co) + '" data-arg="' + esc(p.name) + '">' + esc(p.name) + '</button>' : esc(p.name)) + (p.phone ? ' · <a href="tel:' + esc(p.phone.replace(/[^\d+x]/g, '').replace(/x.*/, '')) + '">' + esc(p.phone) + '</a>' : '')).join('<br>') : (st.co ? '<button type="button" class="gp-link" data-gp="person" data-co="' + esc(st.co) + '" data-arg="' + esc('') + '">' + tx('Office manager (name not known yet)', 'Gerente de la oficina (sin nombre aún)') + '</button>' : tx('Office manager (name not known yet)', 'Gerente de la oficina (sin nombre aún)'))) + '</div>' + ((st.people || []).some((p) => p.phone) || !st.office ? '' : '<div class="gp-sub">' + tx('Office', 'Oficina') + ': <a href="tel:' + esc(st.office.replace(/[^\d+]/g, '')) + '">' + esc(st.office) + '</a></div>') + '</div></li>').join('') + '</ul>' : '<p class="gp-muted">' + tx('Every stop has been contacted. Now turn them into set meetings.', 'Todas las paradas fueron contactadas. Ahora conviértalas en reuniones agendadas.') + '</p>') + '</section>' +
      '<section class="gp-card"><h2 class="gp-h2">' + tx('Hotels and car', 'Hoteles y auto') + ' <span class="gp-n">' + (trip.lodging || []).filter((h) => h.booked).length + ' / ' + (trip.lodging || []).length + '</span></h2><ul class="gp-list">' + lodging + '</ul></section></div>' +
      blocks;
  }
  function tripSummary(){
    const trip = activeTrip(); if (!trip) return '';
    const logs = load('bdp-cnet-logs', []) || [];
    const rows = (trip.stops || []).map((st) => stopState(trip, st, logs).k).filter((k) => k !== 'skip');
    const set = rows.filter((k) => k === 'set' || k === 'met').length, none = rows.filter((k) => k === 'none').length;
    const days = (dayNum(trip.start) || 0) - (dayNum(today()) || 0);
    return '<section class="gp-card gp-plan gp-tsum"><div><b>' + esc(trip.name) + '</b> <span class="gp-muted">· ' + (days > 0 ? tx('leave in ' + days + ' days', 'salida en ' + days + ' días') : tx('on the road', 'en ruta')) + '</span><div class="gp-sub">' +
      tx(set + ' of ' + rows.length + ' meetings set · ' + none + ' still to call', set + ' de ' + rows.length + ' reuniones agendadas · ' + none + ' por llamar') + '</div></div><button type="button" class="gp-mini" data-gp="tab" data-arg="trip">' + tx('Open trip', 'Abrir viaje') + '</button></section>';
  }
  // a set meeting goes on the Calendar too (one event per stop, updated when the time changes)
  function tripCalendar(trip, st){
    const EV = load('bdp-calendar', []) || [], id = 'trip-' + trip.id + '-' + st.id;
    const i = EV.findIndex((e) => e.id === id);
    if (!st.when || st.status !== 'set'){ if (i >= 0){ EV.splice(i, 1); save('bdp-calendar', EV); try { window.dispatchEvent(new Event('bdp:calendar')); } catch (e) {} } return; }
    const p = (st.people || [])[0] || {};
    const ev = Object.assign(i >= 0 ? EV[i] : { id, created:Date.now(), kind:'inperson', checklist:[{ t:tx('Business cards, W-9 and COI copies', 'Tarjetas, W-9 y COI'), done:false }], questions:[] }, {
      edited:Date.now(), title:tx('Meeting: ', 'Reunión: ') + st.company, date:st.when.slice(0, 10), time:st.when.length > 10 ? st.when.slice(11, 16) : '',
      who:p.name || '', role:p.title || '', company:st.company, companyKey:st.co || '', phones:(st.people || []).map((x) => x.phone).filter(Boolean).concat(st.office ? [st.office] : []),
      where:st.city || '', background:(st.goal || '') + '\n\n' + tx('Part of: ', 'Parte de: ') + trip.name });
    if (i >= 0) EV[i] = ev; else EV.push(ev);
    save('bdp-calendar', EV); try { window.dispatchEvent(new Event('bdp:calendar')); } catch (e) {}
  }

  // ---------- views ----------
  const chip = (k) => { const r = REL[relIx(k)]; return '<span class="gp-rel" style="--rc:' + r.c + '">' + esc(relL(k)) + '</span>'; };
  const zoneTag = (x) => '<span class="gp-zone gp-z-' + x.zone + '">' + esc(ZONES[x.zone].l) + ' · ' + esc(fmtHrs(x.hrs)) + '</span>';
  function tabs(){
    const t = [['today', tx('Today', 'Hoy')]].concat(activeTrip() ? [['trip', tx('Trip', 'Viaje')]] : []).concat([['plays', tx('Plays', 'Jugadas')], ['visits', tx('Visit planner', 'Planificador de visitas')], ['score', tx('Scoreboard', 'Marcador')]]);
    return '<div class="gp-tabs" role="tablist">' + t.map((x) => '<button type="button" role="tab" class="gp-tab' + (S.tab === x[0] ? ' gp-on' : '') + '" aria-selected="' + (S.tab === x[0]) + '" data-gp="tab" data-arg="' + x[0] + '">' + esc(x[1]) + '</button>').join('') + '</div>';
  }
  // Client Networks company key for a team company: its saved key, else a name match against the network's companies
  function coKeyFor(per){
    if (!CN() || !CN().hasCompany) return null;
    if (per.co && CN().hasCompany(per.co)) return per.co;
    const n = norm(per.coName); if (n.length < 4) return null;
    const hit = (CN().companies ? CN().companies() : []).find((c) => { const m = norm(c.name); return m.length >= 4 && (n.indexOf(m) === 0 || m.indexOf(n) === 0); });
    return hit && CN().hasPerson(per.name, hit.key) ? hit.key : null;
  }
  function personBtn(x, name, label){
    const per = x.ppl.find((q) => norm(q.name) === norm(name)), key = per ? coKeyFor(per) : null;
    if (per && key) return '<button type="button" class="gp-link" data-gp="person" data-co="' + esc(key) + '" data-arg="' + esc(per.name) + '">' + esc(label || per.name) + '</button>';
    return esc(label || name);
  }
  function viewToday(P){
    const d = today(), calls = (DBX.calls && DBX.calls.calls) || [], drafts = DBX.drafts || [];
    const visits = []; P.forEach((x) => ((x.p.play || {}).visits || []).forEach((v) => { if (v.date === d && v.status !== 'done') visits.push({ x, v }); }));
    const byProj = (nm) => P.find((x) => norm(x.p.name) === norm(nm) || (x.p.leadId && x.p.leadId === nm));
    const sec = (title, n, body, empty) => '<section class="gp-card"><h2 class="gp-h2">' + esc(title) + ' <span class="gp-n">' + n + '</span></h2>' + (n ? body : '<p class="gp-muted">' + esc(empty) + '</p>') + '</section>';
    const email = drafts.map((r) => '<li class="gp-item"><div><b>' + esc(r.person || '') + '</b> <span class="gp-muted">· ' + esc([r.title, r.company].filter(Boolean).join(', ')) + '</span><div class="gp-sub">' + esc(r.project || '') + (r.subject ? ' · ' + tx('Subject', 'Asunto') + ': ' + esc(r.subject) : '') + '</div></div></li>').join('');
    const call = calls.map((c) => { const x = byProj(c.leadId) || byProj(c.project);
      return '<li class="gp-item"><div><b>' + (x ? personBtn(x, c.name) : esc(c.name)) + '</b> <span class="gp-muted">· ' + esc([c.title, c.company].filter(Boolean).join(', ')) + '</span>' +
        '<div class="gp-sub">' + (c.phone ? '<a href="tel:' + esc(c.phone.replace(/[^\d+]/g, '')) + '">' + esc(c.phone) + '</a> · ' : '<span class="gp-warn">' + tx('No number yet', 'Sin número') + '</span> · ') + esc(c.project || '') + '</div>' +
        (c.ask ? '<div class="gp-ask">' + tx('Ask', 'Pregunta') + ': ' + esc(c.ask) + '</div>' : '') + '</div>' +
        (x ? '<button type="button" class="gp-mini" data-gp="proj" data-arg="' + esc(x.p.id) + '">' + tx('Project', 'Proyecto') + '</button>' : '') + '</li>'; }).join('');
    const sugg = ((DBX.calls && DBX.calls.visits) || []).filter((v) => !visits.some((y) => y.x.p.id === v.projectId));
    const sug = sugg.map((v) => { const x = P.find((y) => y.p.id === v.projectId) || byProj(v.project);
      return '<li class="gp-item"><div><b>' + esc(v.project || '') + '</b> <span class="gp-muted">· ' + tx('suggested', 'sugerida') + (v.driveTime ? ' · ' + esc(v.driveTime) : '') + '</span><div class="gp-sub">' + esc(v.where || '') + (v.office ? ' · ' + tx('Office: ', 'Oficina: ') + esc(v.office) : '') + '</div>' +
        (v.askFor ? '<div class="gp-ask">' + tx('Ask for', 'Preguntar por') + ': ' + esc(v.askFor) + '</div>' : '') + (v.why ? '<div class="gp-sub">' + esc(v.why) + '</div>' : '') + '</div>' +
        (x ? '<button type="button" class="gp-mini" data-gp="pick" data-arg="' + esc(x.p.id) + '">' + (S.sel.has(x.p.id) ? tx('✓ In visit plan', '✓ En el plan') : tx('Add to visit plan', 'Agregar al plan')) + '</button>' : '') + '</li>'; }).join('');
    const vis = visits.map(({ x, v }) => '<li class="gp-item"><div><b>' + esc(x.p.name) + '</b><div class="gp-sub">' + esc(v.where || [x.p.address, x.p.city, x.p.state].filter(Boolean).join(', ')) + '</div>' +
      (v.ask ? '<div class="gp-ask">' + tx('Ask for', 'Preguntar por') + ': ' + esc(v.ask) + '</div>' : '') + '</div><button type="button" class="gp-mini" data-gp="visited" data-arg="' + esc(x.p.id) + '" data-date="' + esc(v.date) + '">' + tx('Mark visited', 'Marcar visitada') + '</button></li>').join('');
    const loading = !DBX.at && window.BDP_SYNC && window.BDP_SYNC.db && window.BDP_SYNC.db();
    return tripSummary() + '<div class="gp-today-head"><b>' + esc(fmtDay(d)) + '</b> <span class="gp-muted">' + tx('Email first, call two business days later, then go see them.', 'Primero correo, llamada dos días hábiles después, luego visita.') + '</span></div>' +
      '<div class="gp-grid3">' +
      sec(tx('Emails to send', 'Correos por enviar'), drafts.length, '<p class="gp-muted gp-tight">' + tx('Drafted this morning in the Elite mailbox. Review and send.', 'Redactados esta mañana en el correo de Elite. Revise y envíe.') + '</p><ul class="gp-list">' + email + '</ul>', loading ? tx('Loading…', 'Cargando…') : tx('No drafts today.', 'No hay borradores hoy.')) +
      sec(tx('Calls to make', 'Llamadas por hacer'), calls.length, '<ul class="gp-list">' + call + '</ul>', loading ? tx('Loading…', 'Cargando…') : tx('No call list for today yet. It arrives after 8:30 AM on weekdays.', 'Aún no hay lista de llamadas. Llega después de las 8:30 a. m. entre semana.')) +
      sec(tx('Visits', 'Visitas'), visits.length + sugg.length, '<ul class="gp-list">' + vis + sug + '</ul>' + (sugg.length ? '<p class="gp-muted gp-tight">' + tx('Pick the suggested ones you want, then set a date in the Visit planner.', 'Elija las sugeridas que quiera y ponga fecha en el Planificador de visitas.') + '</p>' : ''), tx('No visits planned today. Plan a field day in the Visit planner.', 'No hay visitas hoy. Planee un día de campo en el Planificador de visitas.')) +
      '</div>' + nextUp(P);
  }
  function nextUp(P){
    const top = P.filter((x) => x.active).slice(0, 5);
    return '<section class="gp-card" style="margin-top:16px"><h2 class="gp-h2">' + tx('Top plays: next move', 'Jugadas principales: siguiente paso') + '</h2><ul class="gp-list">' +
      top.map((x) => { const m = nextMove(x); return '<li class="gp-item"><span class="gp-mv gp-mv-' + m.k + '" aria-hidden="true">' + MOVE_ICON[m.k] + '</span><div><b><button type="button" class="gp-link" data-gp="proj" data-arg="' + esc(x.p.id) + '">' + esc(x.p.name) + '</button></b> ' + chip(x.stage) + '<div class="gp-sub">' + esc(m.l) + '</div></div></li>'; }).join('') + '</ul></section>';
  }
  function playCard(x, i){
    const m = nextMove(x), lead = x.lead, p = x.p;
    const why = [x.tim.l, x.client ? tx('IB client', 'Cliente de IB') : x.inV === 2 ? tx('We have talked to them', 'Ya hablamos con ellos') : x.inV === 1 ? tx('Shared connection', 'Conexión en común') : tx('No in yet', 'Sin conexión aún')];
    return '<article class="gp-play"><div class="gp-play-top"><span class="gp-rank">' + (i + 1) + '</span><div class="gp-play-name"><button type="button" class="gp-link gp-pname" data-gp="proj" data-arg="' + esc(p.id) + '">' + esc(p.name) + '</button>' +
      '<div class="gp-sub">' + esc([p.city, p.state].filter(Boolean).join(', ')) + ' · ' + zoneTag(x) + '</div></div><span class="gp-score" title="' + esc(tx('Play score: timing, size, our in and distance', 'Puntaje: tiempo, tamaño, conexión y distancia')) + '">' + x.score + '</span></div>' +
      '<div class="gp-play-row"><label class="gp-lbl" for="gpSt' + i + '">' + tx('Relationship', 'Relación') + '</label><select id="gpSt' + i + '" class="gp-sel" data-gp="stage" data-arg="' + esc(p.id) + '">' +
        REL.map((r) => '<option value="' + r.k + '"' + (r.k === x.stage ? ' selected' : '') + '>' + esc(relL(r.k)) + (r.k === x.auto && !x.manual ? ' ' + tx('(from contact log)', '(del registro)') : '') + '</option>').join('') + '</select>' + (x.manual ? '<button type="button" class="gp-mini" data-gp="stageauto" data-arg="' + esc(p.id) + '">' + tx('Use contact log', 'Usar registro') + '</button>' : '') + '</div>' +
      (lead ? '<div class="gp-play-row"><span class="gp-lbl">' + tx('Decision-maker', 'Quien decide') + '</span><span>' + personBtn(x, lead.name) + ' <span class="gp-muted">· ' + esc([lead.title, lead.coName].filter(Boolean).join(', ')) + '</span></span></div>' : '') +
      '<div class="gp-play-row"><span class="gp-lbl">' + tx('Why it ranks', 'Por qué está aquí') + '</span><span class="gp-muted">' + esc(why.join(' · ')) + '</span></div>' +
      (x.last ? '<div class="gp-play-row"><span class="gp-lbl">' + tx('Last touch', 'Último contacto') + '</span><span class="gp-muted">' + esc(fmtDay(x.last.date) + ' · ' + x.last.type + ' · ' + x.last.name) + '</span></div>' : '') +
      '<div class="gp-next"><span class="gp-mv gp-mv-' + m.k + '" aria-hidden="true">' + MOVE_ICON[m.k] + '</span><span><b>' + tx('Next move', 'Siguiente paso') + ':</b> ' + esc(m.l) + '</span></div>' +
      '<div class="gp-actions"><button type="button" class="gp-mini" data-gp="pick" data-arg="' + esc(p.id) + '">' + (S.sel.has(p.id) ? tx('✓ In visit plan', '✓ En el plan de visitas') : tx('Add to visit plan', 'Agregar al plan de visitas')) + '</button>' +
      '<button type="button" class="gp-mini" data-gp="proj" data-arg="' + esc(p.id) + '">' + tx('Open project', 'Abrir proyecto') + '</button></div></article>';
  }
  function viewPlays(P){
    const act = P.filter((x) => x.active), list = S.all ? act : act.slice(0, 15);
    return '<div class="gp-bar"><p class="gp-muted" style="margin:0">' + tx('Ranked by when interiors start (most weight), job size, our in, and how close it is to Miami. Work the top 15; the rest wait.', 'Ordenadas por cuándo empiezan los interiores (más peso), tamaño, conexión y distancia desde Miami. Trabaje las 15 primeras; las demás esperan.') + '</p>' +
      (act.length > 15 ? '<button type="button" class="gp-mini" data-gp="all">' + (S.all ? tx('Show top 15', 'Ver las 15 primeras') : tx('Show all ' + act.length, 'Ver las ' + act.length)) + '</button>' : '') + '</div>' +
      (list.length ? '<div class="gp-plays">' + list.map(playCard).join('') + '</div>' : '<p class="gp-muted">' + tx('No open projects yet. Track jobs from the Labor Radar or add them on Projects.', 'Aún no hay proyectos abiertos.') + '</p>');
  }
  function stopHtml(x){
    const p = x.p, lead = x.lead, off = lead ? nearestOffice(lead.coName, x.ll) : null;
    const offTxt = off ? off.a + (x.ll && off.lat ? ' (' + fmtHrs(driveHrs(miles(settings().home, { lat:off.lat, lon:off.lon }))) + ')' : '') : '';
    return '<li class="gp-stop' + (S.sel.has(p.id) ? ' gp-picked' : '') + '"><label class="gp-check"><input type="checkbox" data-gp="pickbox" data-arg="' + esc(p.id) + '"' + (S.sel.has(p.id) ? ' checked' : '') + '><span class="gp-sr">' + tx('Pick ', 'Elegir ') + esc(p.name) + '</span></label>' +
      '<div class="gp-stop-body"><div><b>' + esc(p.name) + '</b> ' + chip(x.stage) + ' <span class="gp-score gp-score-s">' + x.score + '</span></div>' +
      '<div class="gp-sub">⌖ ' + tx('Job site', 'Obra') + ': ' + esc([p.address, p.city, p.state].filter(Boolean).join(', ') || tx('address not saved', 'dirección no guardada')) + ' · ' + esc(fmtHrs(x.hrs)) + '</div>' +
      (offTxt ? '<div class="gp-sub">🏢 ' + esc(off.n) + ' ' + tx('office', 'oficina') + ': ' + esc(offTxt) + '</div>' : '') +
      (lead ? '<div class="gp-ask">' + tx('Ask for', 'Preguntar por') + ': ' + personBtn(x, lead.name) + (lead.title ? ', ' + esc(lead.title) : '') + '</div>' : '<div class="gp-ask">' + tx('Ask for the superintendent', 'Preguntar por el superintendente') + '</div>') +
      '<div class="gp-sub">' + (x.nextVisit ? tx('Planned ', 'Planeada ') + esc(fmtDay(x.nextVisit.date)) : x.lastVisit ? tx('Last visit ', 'Última visita ') + esc(fmtDay(x.lastVisit.date)) : tx('Not visited yet', 'Sin visitar')) + '</div></div></li>';
  }
  function viewVisits(P){
    const act = P.filter((x) => x.active), groups = { local:[], day:[], trip:[] };
    act.forEach((x) => groups[x.zone].push(x));
    const metro = (x) => (x.p.state === 'FL' ? String(x.p.city || '').replace(/\(.*?\)/g, '').trim() : x.p.state) || tx('Other', 'Otro');
    const tripGroups = {}; groups.trip.forEach((x) => { const st = x.p.state || '?'; (tripGroups[st] = tripGroups[st] || []).push(x); });
    const picked = act.filter((x) => S.sel.has(x.p.id));
    const plan = '<section class="gp-card gp-plan"><h2 class="gp-h2">' + tx('Plan a field day or trip', 'Planear un día de campo o viaje') + ' <span class="gp-n">' + picked.length + '</span></h2>' +
      (picked.length ? '<ol class="gp-route">' + picked.slice().sort((a, b) => (a.hrs || 99) - (b.hrs || 99)).map((x) => '<li>' + esc(x.p.name) + ' <span class="gp-muted">· ' + esc(fmtHrs(x.hrs)) + '</span></li>').join('') + '</ol>' +
        '<div class="gp-planrow"><label class="gp-lbl" for="gpDate">' + tx('Date', 'Fecha') + '</label><input type="date" id="gpDate" class="gp-in" value="' + esc(S.planDate || '') + '" min="' + today() + '">' +
        '<button type="button" class="gp-btn" data-gp="plan">' + tx('Put on calendar', 'Poner en el calendario') + '</button><button type="button" class="gp-mini" data-gp="clear">' + tx('Clear', 'Limpiar') + '</button></div>' +
        '<p class="gp-muted gp-tight">' + tx('Stops are ordered closest first. Each one goes on the Calendar as an in-person visit with who to ask for.', 'Las paradas van de la más cercana a la más lejana. Cada una va al Calendario como visita en persona.') + '</p>'
        : '<p class="gp-muted">' + tx('Tick the jobs you want to hit below, pick a date, and they go on your calendar.', 'Marque las obras que quiere visitar, elija una fecha y van a su calendario.') + '</p>') +
      (S.msg ? '<p class="gp-msg" role="status">' + esc(S.msg) + '</p>' : '') + '</section>';
    const zone = (k, list, extra) => '<section class="gp-card"><h2 class="gp-h2">' + esc(ZONES[k].l) + ' <span class="gp-n">' + list.length + '</span></h2><p class="gp-muted gp-tight">' + esc(ZONES[k].d) + '</p>' + (extra || (list.length ? '<ul class="gp-stops">' + list.map(stopHtml).join('') + '</ul>' : '<p class="gp-muted">' + tx('None right now.', 'Ninguna por ahora.') + '</p>')) + '</section>';
    const trips = Object.keys(tripGroups).sort((a, b) => tripGroups[b].reduce((t, x) => t + x.score, 0) - tripGroups[a].reduce((t, x) => t + x.score, 0)).map((st) => {
      const L2 = tripGroups[st], warm = L2.filter((x) => relIx(x.stage) >= relIx('Talked')).length;
      return '<div class="gp-trip"><h3 class="gp-h3">' + esc(st) + ' <span class="gp-muted">· ' + L2.length + tx(' jobs', ' obras') + ' · ' + warm + tx(' warm', ' con relación') + '</span></h3>' +
        '<p class="gp-sub">' + (warm >= 3 ? tx('Ready for a trip: three or more relationships are warm.', 'Listo para un viaje: tres o más relaciones activas.') : tx('Warm up more of these by phone first. A trip pays off once 3 or more are talking to you.', 'Primero caliente más relaciones por teléfono. Un viaje vale la pena con 3 o más.')) + '</p>' +
        '<ul class="gp-stops">' + L2.map(stopHtml).join('') + '</ul></div>'; }).join('');
    return plan + '<div class="gp-zones">' + zone('local', groups.local) + zone('day', groups.day) + zone('trip', groups.trip, trips || '<p class="gp-muted">' + tx('None right now.', 'Ninguna por ahora.') + '</p>') + '</div>';
  }
  function viewScore(P){
    const s = settings(), act = P.filter((x) => x.active || x.stage === 'Won'), ws = weekStart(), logs = (load('bdp-cnet-logs', []) || []).filter((t) => (t.date || '') >= ws && (t.date || '') <= today());
    const cnt = (f) => logs.filter(f).length;
    const touch = [
      ['email', tx('Emails', 'Correos'), cnt((t) => t.type === 'Email' && !/sent as a text/i.test(t.note || ''))],
      ['call', tx('Calls', 'Llamadas'), cnt((t) => t.type === 'Call')],
      ['linkedin', tx('LinkedIn / texts', 'LinkedIn / mensajes'), cnt((t) => /linkedin|sent as a text/i.test(t.note || ''))],
      ['visit', tx('Site & office visits', 'Visitas a obras y oficinas'), cnt((t) => /site visit/i.test(t.type || '')) + P.reduce((n, x) => n + ((x.p.play || {}).visits || []).filter((v) => v.status === 'done' && v.date >= ws).length, 0)],
      ['meet', tx('Meetings & lunches', 'Reuniones y almuerzos'), cnt((t) => /in-person|lunch|golf/i.test(t.type || ''))]];
    const funnel = REL.map((r) => ({ r, n: act.filter((x) => x.stage === r.k).length }));
    const max = Math.max(1, ...funnel.map((f) => f.n));
    const moved = []; const names = new Map(); P.forEach((x) => x.ppl.forEach((q) => names.set(norm(q.name), x)));
    (load('bdp-cnet-logs', []) || []).forEach((t) => { if ((t.date || '') < ws) return; const x = names.get(norm(t.name)); if (!x) return; if (MEET.test(t.type || '') || TALKED(t)) moved.push({ x, t }); });
    return '<div class="gp-grid2"><section class="gp-card"><h2 class="gp-h2">' + tx('Plays by relationship stage', 'Jugadas por etapa de relación') + '</h2><p class="gp-muted gp-tight">' + tx('The real scoreboard: how many jobs have a relationship that has moved past a name.', 'El marcador real: cuántas obras tienen una relación más allá de un nombre.') + '</p>' +
      '<div class="gp-funnel">' + funnel.map((f) => '<div class="gp-frow"><span class="gp-flbl">' + esc(relL(f.r.k)) + '</span><span class="gp-fbar"><span style="width:' + Math.round(f.n / max * 100) + '%;background:' + f.r.c + '"></span></span><span class="gp-fn">' + f.n + '</span></div>').join('') + '</div></section>' +
      '<section class="gp-card"><h2 class="gp-h2">' + tx('This week\'s touches', 'Contactos de esta semana') + ' <span class="gp-muted" style="font-weight:400;font-size:13px">' + tx('since ', 'desde ') + esc(fmtDay(ws)) + '</span></h2>' +
      '<div class="gp-touch">' + touch.map((t) => { const g = +s.targets[t[0]] || 0, pct = g ? Math.min(100, Math.round(t[2] / g * 100)) : 0;
        return '<div class="gp-trow"><span class="gp-flbl">' + esc(t[1]) + '</span><span class="gp-fbar"><span style="width:' + pct + '%"></span></span><span class="gp-fn">' + t[2] + ' / <input type="number" min="0" class="gp-goal" data-gp="goal" data-arg="' + t[0] + '" value="' + g + '" aria-label="' + esc(tx('Weekly target for ', 'Meta semanal de ') + t[1]) + '"></span></div>'; }).join('') + '</div>' +
      '<p class="gp-muted gp-tight">' + tx('Targets are weekly and editable. Visits and meetings count the most: that is where jobs are won.', 'Las metas son semanales y editables. Las visitas y reuniones cuentan más: ahí se ganan las obras.') + '</p></section></div>' +
      '<section class="gp-card" style="margin-top:16px"><h2 class="gp-h2">' + tx('Relationships that moved this week', 'Relaciones que avanzaron esta semana') + ' <span class="gp-n">' + moved.length + '</span></h2>' +
      (moved.length ? '<ul class="gp-list">' + moved.map((m) => '<li class="gp-item"><div><b>' + esc(m.t.name) + '</b> <span class="gp-muted">· ' + esc(m.t.companyName || '') + '</span><div class="gp-sub">' + esc(fmtDay(m.t.date) + ' · ' + m.t.type + ' · ' + m.x.p.name) + '</div></div></li>').join('') + '</ul>' : '<p class="gp-muted">' + tx('None yet this week. A real conversation or a face-to-face visit moves a relationship; voicemails and unanswered emails do not.', 'Ninguna aún. Una conversación real o una visita mueve la relación; los buzones de voz y correos sin respuesta no.') + '</p>') + '</section>';
  }
  function render(){
    if (!root) return;
    const P = plays();
    root.innerHTML = tabs() + '<div class="gp-body">' + (S.tab === 'trip' && activeTrip() ? tripView() : S.tab === 'plays' ? viewPlays(P) : S.tab === 'visits' ? viewVisits(P) : S.tab === 'score' ? viewScore(P) : viewToday(P)) + '</div>';
  }

  // ---------- actions ----------
  function planVisits(){
    const d = (document.getElementById('gpDate') || {}).value || '';
    if (!d){ S.msg = tx('Pick a date first.', 'Elija una fecha primero.'); render(); const i = document.getElementById('gpDate'); if (i) i.focus(); return; }
    const P = plays().filter((x) => S.sel.has(x.p.id)).sort((a, b) => (a.hrs || 99) - (b.hrs || 99));
    const EV = load('bdp-calendar', []) || [];
    P.forEach((x, i) => {
      const lead = x.lead, off = lead ? nearestOffice(lead.coName, x.ll) : null;
      const where = [x.p.address, x.p.city, x.p.state].filter(Boolean).join(', ');
      const ask = lead ? lead.name + (lead.title ? ', ' + lead.title : '') : tx('the superintendent', 'el superintendente');
      const b = x.p.brief || {};
      EV.push({ id:'ev' + Date.now().toString(36) + i + Math.random().toString(36).slice(2, 5), created:Date.now(), edited:Date.now(), kind:'inperson',
        title:tx('Visit: ', 'Visita: ') + x.p.name, date:d, time:'', who: lead ? lead.name : '', role: lead ? lead.title : '', company: lead ? lead.coName : '', companyKey: lead && lead.co || '',
        phones:[], where: where + (off ? ' · ' + tx('Office: ', 'Oficina: ') + off.a : ''), projectId:x.p.id,
        background:[b.stage, b.why].filter(Boolean).join('\n\n'),
        checklist:[{ t:tx('Bring donuts or coffee for the trailer', 'Llevar donas o café para la oficina de obra'), done:false }, { t:tx('Business cards, W-9 and COI copies', 'Tarjetas, W-9 y COI'), done:false }],
        questions:[{ q:tx('Who runs interiors on this job?', '¿Quién lleva los interiores?'), a:'' }, { q:tx('When does framing and drywall start, and who has the package?', '¿Cuándo empiezan framing y drywall y quién tiene el paquete?'), a:'' }, { q:tx('Are any floors short on hangers or framers?', '¿Les faltan instaladores en algún piso?'), a:'' }] });
      PJ() && PJ().setPlay(x.p.id, (pl) => { pl.visits = (pl.visits || []).filter((v) => v.date !== d); pl.visits.push({ date:d, status:'planned', where, ask }); });
    });
    save('bdp-calendar', EV); try { window.dispatchEvent(new Event('bdp:calendar')); } catch (e) {}
    S.msg = tx(P.length + ' visits on your calendar for ' + fmtDay(d) + '.', P.length + ' visitas en su calendario para el ' + fmtDay(d) + '.');
    S.sel.clear(); S.planDate = ''; render();
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-gp]'); if (!b || b.tagName === 'SELECT' || b.tagName === 'INPUT' && b.type !== 'checkbox') return;
    const a = b.dataset.gp, arg = b.dataset.arg;
    if (a === 'tab'){ S.tab = arg; S.msg = ''; save('bdp-gp-tab', arg); render(); const t = root.querySelector('.gp-tab.gp-on'); if (t) t.focus(); }
    else if (a === 'proj'){ if (PJ() && PJ().open) PJ().open(arg); }
    else if (a === 'person'){ if (CN() && CN().open) CN().open(b.dataset.co, arg); }
    else if (a === 'pick' || a === 'pickbox'){ if (S.sel.has(arg)) S.sel.delete(arg); else S.sel.add(arg); S.msg = ''; if (a === 'pick'){ render(); } else render(); }
    else if (a === 'clear'){ S.sel.clear(); S.msg = ''; render(); }
    else if (a === 'plan') planVisits();
    else if (a === 'all'){ S.all = !S.all; render(); }
    else if (a === 'stageauto'){ PJ() && PJ().setPlay(arg, (pl) => { delete pl.stage; }); render(); }
    else if (a === 'tripbook'){ const tr = activeTrip(); if (tr) saveTrip(tr.id, (t) => { (t.lodging || []).forEach((h) => { if (h.id === arg) h.booked = b.checked; }); }); render(); const c = root.querySelector('[data-gp="tripbook"][data-arg="' + arg + '"]'); if (c) c.focus(); }
    else if (a === 'visited'){ const d = b.dataset.date; PJ() && PJ().setPlay(arg, (pl) => { (pl.visits || []).forEach((v) => { if (v.date === d) v.status = 'done'; }); }); render(); }
  });
  root.addEventListener('change', (e) => {
    const t = e.target, a = t.dataset && t.dataset.gp;
    if (a === 'stage'){ const v = t.value; PJ() && PJ().setPlay(t.dataset.arg, (pl, p) => { pl.stage = v; pl.hist = (pl.hist || []).concat([{ stage:v, date:today() }]).slice(-20); }); render(); }
    else if (a === 'goal'){ const s = load('bdp-gameplan', {}) || {}; s.targets = Object.assign({}, s.targets || {}, { [t.dataset.arg]: Math.max(0, +t.value || 0) }); save('bdp-gameplan', s); }
    else if (a === 'tripst' || a === 'tripwhen'){
      const tr = activeTrip(); if (!tr) return; const id = t.dataset.arg, v = t.value; let stop = null;
      saveTrip(tr.id, (x) => { stop = (x.stops || []).find((y) => y.id === id); if (!stop) return;
        if (a === 'tripst'){ if (v === 'auto') delete stop.status; else stop.status = v; if (v !== 'set' && v !== 'met') delete stop.when; }
        else { stop.when = v; if (v && (!stop.status || stop.status === 'auto')) stop.status = 'set'; } });
      if (stop) tripCalendar(tr, stop);
      S.msg = stop && stop.status === 'set' && stop.when ? tx('Meeting saved and added to the Calendar.', 'Reunión guardada y agregada al Calendario.') : tx('Saved.', 'Guardado.');
      render(); const f = document.getElementById((a === 'tripst' ? 'gpts-' : 'gptw-') + id) || document.getElementById('gpts-' + id); if (f) f.focus(); }
    else if (t.id === 'gpDate'){ S.planDate = t.value; }
  });
  const busy = () => { const a = document.activeElement; return a && root.contains(a) && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName); };
  const refresh = () => { if (location.hash === '#gameplan' && !busy()) render(); };
  window.addEventListener('hashchange', () => { if (location.hash === '#gameplan'){ render(); loadDb(); } });
  window.addEventListener('bdp:projects', refresh);
  window.addEventListener('cnet:logs', refresh);
  if (window.BDP_SYNC && window.BDP_SYNC.onRemote) ['bdp-projects', 'bdp-cnet-logs', 'bdp-gameplan', 'bdp-calendar'].forEach((k) => window.BDP_SYNC.onRemote(k, refresh));
  window.GAMEPLAN = { plays, nextMove, render, trips, activeTrip };
  render(); loadDb();
})();
