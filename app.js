'use strict';
// ================= utilità =================
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 6);
const enc = encodeURIComponent;
const pad = n => String(n).padStart(2, '0');
const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => isoOf(new Date());
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoOf(d); };
const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
const fDay = (iso, o = {weekday:'short', day:'numeric', month:'short'}) => iso ? new Date(iso + 'T12:00:00').toLocaleDateString('it-IT', o) : '';
const toMin = t => { const m = /^(\d{1,2})[:.](\d{2})/.exec(t || ''); return m ? (+m[1]) * 60 + (+m[2]) : null; };
const hm = m => `${pad(Math.floor(m / 60) % 24)}:${pad(Math.round(m) % 60)}`;
const dur = m => { m = Math.round(m || 0); return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) : ''}` : `${m} min`; };
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : 0; };
function money(n, c){ try { return new Intl.NumberFormat('it-IT', {style:'currency', currency:c || 'EUR', maximumFractionDigits:0}).format(n || 0); } catch(e) { return Math.round(n || 0) + ' ' + (c || ''); } }
const hav = (la1, lo1, la2, lo2) => { const R = 6371, r = Math.PI / 180, a = Math.sin((la2 - la1) * r / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin((lo2 - lo1) * r / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(a)); };
let toastT; function toast(m){ let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); } t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 3200); }
const countryName = cc => { try { return new Intl.DisplayNames(['it'], {type:'region'}).of(cc); } catch(e) { return cc; } };

const IC = {
  volo:'<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  treno:'<rect x="4" y="3" width="16" height="13" rx="3"/><path d="M4 11h16M8 16l-2 4M16 16l2 4M8 7h8"/>',
  bus:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M3 11h18M7 17v3M17 17v3"/>',
  traghetto:'<path d="M2 20c2 1 4 1 6 0s4-1 6 0 4 1 6 0M4 17l-1-5h18l-1 5M12 12V4M8 8h8"/>',
  auto:'<path d="M5 17h14v-5l-2-5H7l-2 5zM5 12h14"/><circle cx="8" cy="17" r="2"/><circle cx="16" cy="17" r="2"/>',
  altro:'<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>',
};
const icon = (k, w = 18) => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${IC[k] || IC.altro}</svg>`;
const MODES = {volo:'Volo', treno:'Treno', bus:'Bus', traghetto:'Traghetto', auto:'Auto / noleggio', altro:'Altro'};
const KINDS = {attivita:'Attività', pasto:'Pasto', trasferimento:'Trasferimento', riposo:'Riposo / tempo libero', altro:'Altro'};
const WHEN = {qualsiasi:'Qualsiasi ora', mattina:'Mattina', pomeriggio:'Pomeriggio', sera:'Sera'};

// ================= stato =================
const KEY = 'rotta.v1';
const defaults = () => ({trips:[], cur:null, settings:{home:'Abu Dhabi', homeRadius:170, currency:'EUR', theme:'auto', gkey:'', gmodel:''}, search:null, ui:{view:'cerca', day:null}});
const S = (() => { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.trips)) { const d = defaults(); return {...d, ...s, settings:{...d.settings, ...s.settings}, ui:{...d.ui, ...s.ui}}; } } catch(e) {} return defaults(); })();
let saveT; function save(){ clearTimeout(saveT); saveT = setTimeout(saveNow, 120); }
function saveNow(){ try { localStorage.setItem(KEY, JSON.stringify(S)); } catch(e) { toast('Memoria del browser piena: esporta un backup dalle impostazioni.'); } }
const trip = () => S.trips.find(t => t.id === S.cur) || null;
const cur = t => (t && t.currency) || S.settings.currency;
const pax = t => Math.max(1, (+t.adults || 0) + (+t.children || 0));
const ages = t => String(t.kidsAges || '').split(/[^\d]+/).filter(Boolean).map(Number);

function newTrip(o = {}){
  const t = {id:uid(), name:'', from:S.settings.home, to:'', start:'', end:'', adults:2, children:0, kidsAges:'', interests:'', currency:S.settings.currency, legs:[], stays:[], items:[], step:0, chat:[], actRes:null, created:Date.now(), ...o};
  if (!t.name) t.name = t.to ? `${t.to}${t.start ? ' · ' + fDay(t.start, {month:'short', year:'numeric'}) : ''}` : 'Nuovo viaggio';
  S.trips.unshift(t); S.cur = t.id; save(); return t;
}
function tripDays(t){ if (!t || !t.start) return []; const end = t.end && t.end >= t.start ? t.end : t.start; const n = Math.min(daysBetween(t.start, end), 59); return Array.from({length:n + 1}, (_, i) => addDays(t.start, i)); }
const itemCost = (it, t) => num(it.price) * (it.pp ? pax(t) : 1);
function costs(t){
  const tr = t.legs.reduce((s, l) => s + num(l.price), 0), st = t.stays.reduce((s, x) => s + num(x.price), 0), at = t.items.reduce((s, i) => s + itemCost(i, t), 0);
  return {tr, st, at, tot:tr + st + at};
}
// allarga le date del viaggio se una tratta o un'attività esce dai limiti
function stretch(t, d){ if (!d) return; if (!t.start || d < t.start) t.start = d; if (!t.end || d > t.end) t.end = d; }

// ================= giornate =================
function dayEvents(t, d){
  const ev = [];
  for (const l of t.legs) {
    if (!l.date) continue; const ad = l.arrDate || l.date; const s = toMin(l.dep), e = toMin(l.arr);
    const title = `${MODES[l.mode] || 'Tratta'} ${l.fromCode || l.from || ''} → ${l.toCode || l.to || ''}`;
    if (l.date === d) ev.push({k:l.mode || 'altro', src:'leg', id:l.id, s, e:ad === d ? (e ?? (s != null ? s + 60 : null)) : 1440, title, sub:l.carrier, tr:true});
    else if (ad === d && l.date < d) ev.push({k:l.mode || 'altro', src:'leg', id:l.id, s:0, e:e ?? 60, title:title + ' (arrivo)', sub:l.carrier, tr:true, cont:true});
  }
  for (const x of t.stays) {
    if (x.checkin === d) ev.push({k:'alloggio', src:'stay', id:x.id, s:toMin(x.inTime) ?? 900, e:null, title:'Check-in · ' + (x.name || 'alloggio'), sub:x.place, marker:true});
    if (x.checkout === d) ev.push({k:'alloggio', src:'stay', id:x.id, s:toMin(x.outTime) ?? 660, e:null, title:'Check-out · ' + (x.name || 'alloggio'), marker:true});
  }
  for (const it of t.items) if (it.date === d) { const s = toMin(it.time); ev.push({k:it.kind || 'attivita', src:'item', id:it.id, s, e:s != null ? s + (+it.dur || 60) : null, title:it.title, sub:[it.provider, it.place].filter(Boolean).join(' · '), obj:it}); }
  return ev;
}
function busyOf(ev){
  const b = [];
  for (const e of ev) {
    if (e.marker || e.s == null) continue; let s = e.s, en = e.e ?? e.s + 60;
    if (e.tr) { const fl = e.k === 'volo'; if (!e.cont) s -= fl ? 150 : 30; if (en < 1440) en += fl ? 90 : 20; }
    b.push([Math.max(0, s), Math.min(1440, en)]);
  }
  return b.sort((a, c) => a[0] - c[0]);
}
function freeIn(busy, a, z){ let best = 0, p = a; for (const [s, e] of busy) { if (e <= p) continue; if (s >= z) break; best = Math.max(best, Math.min(s, z) - p); p = Math.max(p, e); } return Math.max(best, z - p); }
function dayWarnings(t, d){
  const w = [], ev = dayEvents(t, d), days = tripDays(t);
  const timed = ev.filter(e => e.s != null && e.e != null && !e.marker).sort((a, b) => a.s - b.s);
  for (let i = 0; i < timed.length; i++) for (let j = i + 1; j < timed.length; j++) if (timed[j].s < timed[i].e) w.push({bad:1, msg:`«${timed[j].title}» si sovrappone a «${timed[i].title}».`});
  const legs = timed.filter(e => e.tr), acts = timed.filter(e => e.src === 'item' && e.k !== 'riposo');
  for (const L of legs) for (const A of acts) {
    const fl = L.k === 'volo';
    if (!L.cont && A.e <= L.s && L.s - A.e < (fl ? 150 : 30)) w.push({msg:`Poco margine tra «${A.title}» e la partenza delle ${hm(L.s)}: ${fl ? 'per un volo conta circa 2 ore e mezza tra trasferimento e controlli' : 'lascia almeno mezz’ora'}.`});
    if (L.e < 1440 && A.s >= L.e && A.s - L.e < (fl ? 90 : 20)) w.push({msg:`«${A.title}» inizia poco dopo l’arrivo delle ${hm(L.e)}: ${fl ? 'tra bagagli e trasferimento calcola almeno un’ora e mezza' : 'lascia un po’ di margine'}.`});
  }
  const actMin = acts.filter(a => a.k === 'attivita').reduce((s, a) => s + (a.e - a.s), 0), lim = +t.children > 0 ? 420 : 540;
  if (actMin > lim) w.push({msg:`Giornata molto piena: ${dur(actMin)} di attività${+t.children > 0 ? ' con i bambini' : ''}. Valuta di spostarne una.`});
  if (acts.length && !ev.some(e => e.k === 'pasto') && freeIn(busyOf(ev), 720, 870) < 45) w.push({msg:'Tra le 12 e le 14:30 non resta spazio per il pranzo.'});
  if (d !== days[days.length - 1] && days.length > 1) {
    const covered = t.stays.some(x => x.checkin && x.checkout && x.checkin <= d && x.checkout > d) || t.legs.some(l => l.date === d && (l.arrDate || l.date) > d);
    if (!covered) w.push({msg:'Per questa notte non c’è ancora un alloggio.'});
  }
  const pend = ev.filter(e => e.src === 'item' && e.s == null).length;
  if (pend) w.push({info:1, msg:`${pend} ${pend === 1 ? 'elemento senza orario' : 'elementi senza orario'}: usa «Sistema la giornata».`});
  return w;
}
const WIN = {mattina:[540, 750], pomeriggio:[840, 1110], sera:[1110, 1380], qualsiasi:[540, 1350]};
function autoPlan(t, d, meals = true){
  const ev = dayEvents(t, d), busy = busyOf(ev);
  const hasAct = t.items.some(i => i.date === d && i.kind === 'attivita');
  if (meals && hasAct) {
    const pastoAt = (a, z, w) => t.items.some(i => i.date === d && i.kind === 'pasto' && (toMin(i.time) == null ? (i.when === w || new RegExp(w, 'i').test(i.title || '')) : (toMin(i.time) >= a && toMin(i.time) <= z)));
    const firstLeg = ev.filter(e => e.tr && !e.cont && e.s != null).map(e => e.s - (e.k === 'volo' ? 150 : 30)).sort((a, b) => a - b)[0] ?? 1440;
    const lastArr = ev.filter(e => e.tr && e.e != null && e.e < 1440).map(e => e.e).sort((a, b) => b - a)[0] ?? 0;
    if (!pastoAt(690, 900, 'pranzo') && firstLeg > 840 && lastArr < 780) t.items.push({id:uid(), date:d, kind:'pasto', title:'Pranzo', dur:60, when:'pranzo'});
    if (!pastoAt(1080, 1320, 'cena') && firstLeg > 1260 && lastArr < 1230) t.items.push({id:uid(), date:d, kind:'pasto', title:'Cena', dur:75, when:'cena'});
  }
  const pend = t.items.filter(i => i.date === d && toMin(i.time) == null);
  const order = {mattina:0, pranzo:1, pomeriggio:2, cena:3, sera:4, qualsiasi:5};
  pend.sort((a, b) => (order[a.when] ?? 5) - (order[b.when] ?? 5) || (+b.dur || 60) - (+a.dur || 60));
  const W = {...WIN, pranzo:[750, 870], cena:[1170, 1290]};
  let ok = 0, ko = 0;
  const fits = (s, len) => s >= 0 && s + len <= 1440 && busy.every(([a, z]) => s + len + 15 <= a || s >= z + 15);
  for (const it of pend) {
    const len = +it.dur || 60; let [a, z] = W[it.when] || W.qualsiasi; let found = null;
    for (let s = a; s <= z && found == null; s += 15) if (s + len <= Math.max(z + len, 1380) && fits(s, len)) found = s;
    if (found == null) for (let s = 480; s + len <= 1410 && found == null; s += 15) if (fits(s, len)) found = s;
    if (found == null) { ko++; continue; }
    it.time = hm(found); busy.push([found, found + len]); busy.sort((x, y) => x[0] - y[0]); ok++;
  }
  return {ok, ko};
}
function dayCity(t, d){ const x = t.stays.find(s => s.checkin && s.checkin <= d && (!s.checkout || s.checkout > d)); return (x && (x.place || x.name)) || t.to || ''; }

// ================= link di ricerca =================
const yymmdd = iso => iso ? iso.slice(2).replace(/-/g, '') : '';
const LK = {
  sky:(o, d, dt, rt, ad = 1, kids = []) => `https://www.skyscanner.it/trasporti/voli/${o.toLowerCase()}/${d.toLowerCase()}/${dt ? yymmdd(dt) + '/' : ''}${dt && rt ? yymmdd(rt) + '/' : ''}?adultsv2=${ad}${kids.length ? '&childrenv2=' + kids.join('%7C') : ''}&cabinclass=economy&rtn=${rt ? 1 : 0}`,
  gfl:(o, d, dt, rt) => `https://www.google.com/travel/flights?hl=it&q=${enc(`voli da ${o} a ${d}${dt ? ' il ' + dt : ''}${rt ? ' ritorno il ' + rt : ' solo andata'}`)}`,
  kayak:(o, d, dt, rt, ad = 1, kids = []) => `https://www.kayak.it/flights/${o}-${d}/${dt || ''}${rt ? '/' + rt : ''}${ad > 1 ? '/' + ad + 'adults' : ''}${kids.length ? '/children-' + kids.join('-') : ''}?sort=price_a`,
  maps:(a, b) => `https://www.google.com/maps/dir/?api=1&origin=${enc(a)}&destination=${enc(b)}&travelmode=transit`,
  r2r:(a, b) => `https://www.rome2rio.com/it/map/${enc(String(a).replace(/\s+/g, '-'))}/${enc(String(b).replace(/\s+/g, '-'))}`,
  gyg:q => `https://www.getyourguide.it/s/?q=${enc(q)}`,
  viator:q => `https://www.viator.com/it-IT/searchResults/all?text=${enc(q)}`,
  tiqets:q => `https://www.tiqets.com/it/search/?q=${enc(q)}`,
  google:q => `https://www.google.com/search?q=${enc(q)}`,
  booking:(p, a, b, t) => `https://www.booking.com/searchresults.it.html?ss=${enc(p)}${a ? '&checkin=' + a : ''}${b ? '&checkout=' + b : ''}&group_adults=${t ? +t.adults || 1 : 2}&group_children=${t ? +t.children || 0 : 0}${t ? ages(t).map(x => '&age=' + x).join('') : ''}&no_rooms=1`,
  airbnb:(p, a, b, t) => `https://www.airbnb.it/s/${enc(p)}/homes?${a ? 'checkin=' + a + '&' : ''}${b ? 'checkout=' + b + '&' : ''}adults=${t ? +t.adults || 1 : 2}&children=${t ? +t.children || 0 : 0}`,
  ghotels:(p, a, b) => `https://www.google.com/travel/hotels?hl=it&q=${enc('hotel ' + p)}${a ? '&checkin=' + a : ''}${b ? '&checkout=' + b : ''}`,
};
const ext = (href, label) => href ? `<a class="lk" href="${esc(href)}" target="_blank" rel="noopener">${esc(label)} ↗</a>` : '';
function legLinks(l, t){
  const out = [];
  if (l.url) out.push(ext(l.url, 'Prenota'));
  const ad = t ? +t.adults || 1 : 1, k = t ? ages(t) : [];
  if (l.mode === 'volo' && /^[A-Z]{3}$/.test(l.fromCode || '') && /^[A-Z]{3}$/.test(l.toCode || '')) out.push(ext(LK.sky(l.fromCode, l.toCode, l.date, '', ad, k), 'Skyscanner'), ext(LK.gfl(l.fromCode, l.toCode, l.date), 'Google Voli'), ext(LK.kayak(l.fromCode, l.toCode, l.date, '', ad, k), 'Kayak'));
  else if (l.from && l.to) out.push(ext(LK.maps(l.from, l.to), 'Google Maps'), ext(LK.r2r(l.from, l.to), 'Rome2Rio'), ext(LK.google(`${MODES[l.mode] || ''} ${l.from} ${l.to} ${l.carrier || ''} biglietti`), 'Cerca biglietti'));
  return out.join('');
}

// ================= aeroporti e luoghi =================
const AP = a => ({iata:a[0], name:a[1], city:a[2], cc:a[3], lat:a[4], lon:a[5], big:a[6]});
const apByCode = code => { const a = AIRPORTS.find(x => x[0] === code); return a ? AP(a) : null; };
function apSearch(q, n = 6){
  q = q.trim().toLowerCase(); if (q.length < 2) return [];
  const sc = a => { const c = a[0].toLowerCase(), city = (a[2] || '').toLowerCase(), name = a[1].toLowerCase(); return c === q ? 0 : city.startsWith(q) ? 1 + (a[6] ? 0 : .5) : name.includes(q) || city.includes(q) ? 3 + (a[6] ? 0 : .5) : 9; };
  return AIRPORTS.map(a => [sc(a), a]).filter(x => x[0] < 9).sort((x, y) => x[0] - y[0]).slice(0, n).map(x => AP(x[1]));
}
const geoMem = {};
async function geocode(q){
  q = (q || '').trim(); if (!q) throw new Error('luogo vuoto');
  const m = /\(([A-Z]{3})\)\s*$/.exec(q) || (/^[A-Z]{3}$/.test(q) ? [q, q] : null);
  if (m) { const a = apByCode(m[1]); if (a) return {name:a.city || a.name, lat:a.lat, lon:a.lon, cc:a.cc, airport:a.iata}; }
  if (geoMem[q]) return geoMem[q];
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&accept-language=it&q=${enc(q)}`);
  if (!r.ok) throw new Error('geocodifica non disponibile');
  const j = await r.json(); if (!j.length) throw new Error(`non trovo «${q}» sulla mappa`);
  const g = j[0]; const out = {name:g.name || g.display_name.split(',')[0], full:g.display_name, lat:+g.lat, lon:+g.lon, cc:(g.address?.country_code || '').toUpperCase(), country:g.addresstype === 'country' || g.type === 'administrative' && g.addresstype === 'country'};
  geoMem[q] = out; return out;
}
function nearAirports(g, radius, max = 8){
  if (g.country) return AIRPORTS.filter(a => a[3] === g.cc).map(a => ({...AP(a), km:Math.round(hav(g.lat, g.lon, a[4], a[5]))})).sort((a, b) => b.big - a.big || a.km - b.km).slice(0, max);
  const all = AIRPORTS.map(a => ({...AP(a), km:Math.round(hav(g.lat, g.lon, a[4], a[5]))})).sort((a, b) => a.km - b.km);
  const inR = all.filter(a => a.km <= radius);
  if (!inR.length) return all.slice(0, 2);
  // prima tutti i grandi aeroporti nel raggio (più voli low cost), poi i più vicini
  const pick = [...inR.filter(a => a.big), ...inR.filter(a => !a.big)].slice(0, max);
  return pick.sort((a, b) => a.km - b.km);
}
// stima grezza del trasferimento via terra (solo orientativa)
function groundEst(km){ if (km < 8) return null; const road = km * 1.25; const min = Math.round(road / 70 * 60 + 25); const eur = Math.max(5, Math.round(road * 0.07)); return {min, eur}; }

// ================= interfaccia di base =================
const V = {};
function go(view){ S.ui.view = view; save(); render(); window.scrollTo(0, 0); }
function render(){
  const t = trip();
  document.documentElement.dataset.theme = S.settings.theme === 'auto' ? '' : S.settings.theme;
  $('#tripName').textContent = t ? t.name : 'Nessun viaggio';
  $$('.nav button').forEach(b => b.classList.toggle('on', b.dataset.nav === S.ui.view));
  $('#dock').innerHTML = '';
  (V[S.ui.view] || V.cerca)();
}
document.addEventListener('click', e => {
  const n = e.target.closest('[data-nav]'); if (n) return go(n.dataset.nav);
  const b = e.target.closest('[data-act]'); if (!b) return;
  const f = ACT[b.dataset.act]; if (f) { e.preventDefault(); f(b, e); }
});
const ACT = {};

// ---------- finestra modulo generica ----------
const dlg = $('#dlg');
function sheet(title, body, foot){
  dlg.innerHTML = `<form method="dialog" id="sheetF"><div class="dh"><h2 class="h2" style="margin:0;flex:1">${esc(title)}</h2><button type="button" class="ib" data-close aria-label="Chiudi"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div><div class="db">${body}</div>${foot ? `<div class="df">${foot}</div>` : ''}</form>`;
  dlg.querySelector('[data-close]').onclick = () => dlg.close();
  if (!dlg.open) dlg.showModal();
  return dlg.querySelector('form');
}
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
function field(f, v){
  const id = 'f_' + f.k, val = v ?? f.def ?? '';
  if (f.type === 'check') return `<label class="chk" style="align-self:flex-start"><input type="checkbox" name="${f.k}" ${val ? 'checked' : ''}> ${esc(f.label)}</label>`;
  if (f.type === 'select') return `<label class="f" for="${id}">${esc(f.label)}<select id="${id}" name="${f.k}">${Object.entries(f.options).map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(val) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  if (f.type === 'textarea') return `<label class="f" for="${id}">${esc(f.label)}<textarea id="${id}" name="${f.k}" placeholder="${esc(f.ph || '')}">${esc(val)}</textarea></label>`;
  return `<label class="f" for="${id}">${esc(f.label)}<input id="${id}" name="${f.k}" type="${f.type || 'text'}" value="${esc(val)}" placeholder="${esc(f.ph || '')}" ${f.type === 'number' ? 'inputmode="decimal" step="any"' : ''} ${f.req ? 'required' : ''} ${f.list ? `list="${f.list}"` : ''}></label>`;
}
function form(title, fields, obj, onSave, onDel){
  const rows = []; for (let i = 0; i < fields.length; i++) { const f = fields[i]; if (f.half && fields[i + 1]?.half) { rows.push(`<div class="grid2">${field(f, obj[f.k])}${field(fields[i + 1], obj[fields[i + 1].k])}</div>`); i++; } else rows.push(field(f, obj[f.k])); }
  const fm = sheet(title, rows.join(''), `${onDel ? '<button type="button" class="btn" data-del style="color:var(--bad)">Elimina</button>' : ''}<span style="flex:1"></span><button type="button" class="btn" data-close2>Annulla</button><button class="btn pri">Salva</button>`);
  fm.querySelector('[data-close2]').onclick = () => dlg.close();
  if (onDel) fm.querySelector('[data-del]').onclick = () => { if (confirm('Eliminare?')) { onDel(); dlg.close(); save(); render(); } };
  fm.onsubmit = e => { e.preventDefault(); const o = {}; for (const f of fields) { const el = fm.elements[f.k]; o[f.k] = f.type === 'check' ? el.checked : f.type === 'number' ? (el.value === '' ? '' : num(el.value)) : el.value.trim(); } onSave(o); dlg.close(); save(); render(); };
  setTimeout(() => fm.querySelector('input,select,textarea')?.focus(), 50);
}

// ---------- moduli ----------
const TRIP_F = () => [
  {k:'name', label:'Nome del viaggio', ph:'Es. Natale in Italia'},
  {k:'from', label:'Partenza', half:1}, {k:'to', label:'Destinazione principale', half:1, req:1},
  {k:'start', label:'Primo giorno', type:'date', half:1, req:1}, {k:'end', label:'Ultimo giorno', type:'date', half:1},
  {k:'adults', label:'Adulti', type:'number', half:1}, {k:'children', label:'Bambini', type:'number', half:1},
  {k:'kidsAges', label:'Età dei bambini (es. 11, 12)', half:1}, {k:'currency', label:'Valuta', type:'select', options:{EUR:'Euro', AED:'Dirham', USD:'Dollaro', GBP:'Sterlina', CHF:'Franco svizzero'}, half:1},
  {k:'interests', label:'Interessi e ritmo', type:'textarea', ph:'Es. cibo, storia, niente levatacce, una giornata di riposo'},
];
function editTrip(t){ form(t ? 'Dati del viaggio' : 'Nuovo viaggio', TRIP_F(), t || {from:S.settings.home, adults:2, children:0, currency:S.settings.currency}, o => { if (t) { Object.assign(t, o); if (!t.name) t.name = t.to; } else { newTrip(o); S.ui.view = 'viaggio'; } }, t ? () => delTrip(t) : null); }
function delTrip(t){ S.trips = S.trips.filter(x => x !== t); if (S.cur === t.id) S.cur = S.trips[0]?.id || null; }
const LEG_F = [
  {k:'mode', label:'Mezzo', type:'select', options:MODES, half:1}, {k:'carrier', label:'Compagnia / vettore', half:1},
  {k:'from', label:'Da', half:1}, {k:'fromCode', label:'Codice (es. AUH)', half:1},
  {k:'to', label:'A', half:1}, {k:'toCode', label:'Codice (es. BLQ)', half:1},
  {k:'date', label:'Data partenza', type:'date', half:1}, {k:'dep', label:'Ora partenza', type:'time', half:1},
  {k:'arrDate', label:'Data arrivo (se diversa)', type:'date', half:1}, {k:'arr', label:'Ora arrivo', type:'time', half:1},
  {k:'price', label:'Prezzo totale (tutti i passeggeri)', type:'number', half:1}, {k:'url', label:'Link prenotazione', type:'url', half:1},
  {k:'booked', label:'Già prenotato', type:'check'}, {k:'notes', label:'Note', type:'textarea'},
];
function editLeg(t, l){ form(l ? 'Tratta' : 'Nuova tratta', LEG_F, l || {mode:'volo', date:t.start}, o => { o.fromCode = (o.fromCode || '').toUpperCase(); o.toCode = (o.toCode || '').toUpperCase(); if (l) Object.assign(l, o); else t.legs.push({id:uid(), ...o}); stretch(t, o.date); }, l ? () => t.legs = t.legs.filter(x => x !== l) : null); }
const STAY_F = [
  {k:'name', label:'Nome alloggio', req:1}, {k:'place', label:'Città / zona'},
  {k:'checkin', label:'Check-in', type:'date', half:1}, {k:'inTime', label:'Ora check-in', type:'time', half:1},
  {k:'checkout', label:'Check-out', type:'date', half:1}, {k:'outTime', label:'Ora check-out', type:'time', half:1},
  {k:'price', label:'Prezzo totale', type:'number', half:1}, {k:'url', label:'Link', type:'url', half:1},
  {k:'booked', label:'Già prenotato', type:'check'}, {k:'notes', label:'Note', type:'textarea'},
];
function editStay(t, x, pre){ form(x ? 'Alloggio' : 'Nuovo alloggio', STAY_F, x || {place:t.to, checkin:t.start, checkout:t.end, inTime:'15:00', outTime:'11:00', ...pre}, o => { if (x) Object.assign(x, o); else t.stays.push({id:uid(), ...o}); }, x ? () => t.stays = t.stays.filter(y => y !== x) : null); }
function ITEM_F(t){ const ds = {}; for (const d of tripDays(t)) ds[d] = fDay(d); return [
  {k:'title', label:'Cosa', req:1}, {k:'kind', label:'Tipo', type:'select', options:KINDS, half:1}, {k:'date', label:'Giorno', type:'select', options:ds, half:1},
  {k:'time', label:'Ora di inizio (vuota = la sistemo io)', type:'time', half:1}, {k:'dur', label:'Durata (minuti)', type:'number', half:1},
  {k:'when', label:'Momento preferito', type:'select', options:WHEN, half:1}, {k:'place', label:'Luogo / punto d’incontro', half:1},
  {k:'price', label:'Prezzo', type:'number', half:1}, {k:'provider', label:'Fornitore (Viator, GetYourGuide…)', half:1},
  {k:'pp', label:'Il prezzo è a persona', type:'check'}, {k:'url', label:'Link prenotazione', type:'url'},
  {k:'booked', label:'Già prenotato', type:'check'}, {k:'notes', label:'Note', type:'textarea'},
]; }
function editItem(t, it, pre){ if (!t.start) return toast('Imposta prima le date del viaggio.'); form(it ? 'Modifica' : 'Aggiungi al giorno', ITEM_F(t), it || {kind:'attivita', dur:120, when:'qualsiasi', date:S.ui.day || t.start, pp:true, ...pre}, o => { o.dur = +o.dur || 60; if (it) Object.assign(it, o); else t.items.push({id:uid(), ...o}); S.ui.day = o.date; }, it ? () => t.items = t.items.filter(x => x !== it) : null); }

ACT.trips = () => {
  const list = S.trips.map(t => `<div class="card" style="margin:0;display:flex;gap:10px;align-items:center;${t.id === S.cur ? 'border-color:var(--acc)' : ''}"><button type="button" class="btn ghost" data-pick="${t.id}" style="flex:1;justify-content:flex-start;text-align:left;padding:4px"><span><b>${esc(t.name)}</b><br><span class="sub">${t.start ? fDay(t.start) + (t.end ? ' – ' + fDay(t.end) : '') : 'senza date'} · ${money(costs(t).tot, cur(t))}</span></span></button><button type="button" class="btn sm" data-dup="${t.id}">Duplica</button></div>`).join('') || '<p class="sub">Nessun viaggio salvato.</p>';
  const fm = sheet('I tuoi viaggi', list, '<button type="button" class="btn pri wide" data-new>+ Nuovo viaggio</button>');
  fm.querySelector('[data-new]').onclick = () => editTrip(null);
  fm.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { S.cur = b.dataset.pick; S.ui.day = null; save(); dlg.close(); if (S.ui.view === 'cerca') S.ui.view = 'viaggio'; render(); });
  fm.querySelectorAll('[data-dup]').forEach(b => b.onclick = () => { const o = JSON.parse(JSON.stringify(S.trips.find(t => t.id === b.dataset.dup))); o.id = uid(); o.name += ' (copia)'; o.chat = []; S.trips.unshift(o); S.cur = o.id; save(); dlg.close(); render(); });
};
ACT.settings = () => {
  const s = S.settings;
  const fm = sheet('Impostazioni', `
    <div class="grid2">${field({k:'home', label:'Parto di solito da'}, s.home)}${field({k:'homeRadius', label:'Aeroporti di partenza entro (km)', type:'number'}, s.homeRadius)}</div>
    <div class="grid2">${field({k:'currency', label:'Valuta', type:'select', options:{EUR:'Euro', AED:'Dirham', USD:'Dollaro', GBP:'Sterlina', CHF:'Franco svizzero'}}, s.currency)}${field({k:'theme', label:'Tema', type:'select', options:{auto:'Automatico', light:'Chiaro', dark:'Scuro'}}, s.theme)}</div>
    <div class="card" style="margin:4px 0 0;background:var(--bg)"><h3 class="h3">Assistente Gemini</h3>
      <p class="sub" style="margin:0 0 8px">Serve una chiave gratuita di Google AI Studio. Resta salvata solo in questo browser e viene inviata solo a Google.</p>
      ${field({k:'gkey', label:'Chiave API Gemini', type:'password', ph:'AIza…'}, s.gkey)}
      <div class="row" style="margin-top:8px"><a class="lk" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Crea una chiave ↗</a><span class="sp"></span><button type="button" class="btn sm" data-test>Verifica e scegli il modello</button></div>
      <div id="mdl" style="margin-top:8px">${s.gmodel ? `<p class="sub" style="margin:0">Modello: <b class="mono">${esc(s.gmodel)}</b></p>` : ''}</div>
    </div>
    <div class="row"><button type="button" class="btn sm" data-exp>Esporta backup</button><label class="btn sm" style="cursor:pointer">Importa backup<input type="file" accept="application/json,.json" data-imp hidden></label><span class="sp"></span><button type="button" class="btn sm" data-wipe style="color:var(--bad)">Cancella tutto</button></div>
  `, '<span style="flex:1"></span><button class="btn pri">Salva</button>');
  fm.querySelector('[data-test]').onclick = async b => {
    const key = fm.elements.gkey.value.trim(); const box = fm.querySelector('#mdl'); if (!key) return box.innerHTML = '<p class="warnbox">Incolla prima la chiave.</p>';
    box.innerHTML = '<span class="spin"></span>';
    try { const ms = await AI.models(key); const def = s.gmodel && ms.some(m => m.id === s.gmodel) ? s.gmodel : AI.pickDefault(ms);
      box.innerHTML = `<p class="pill ok">Chiave valida</p>${field({k:'gmodel', label:'Modello', type:'select', options:Object.fromEntries(ms.map(m => [m.id, m.label + ' · ' + m.id]))}, def)}<p class="sub">Consigliato: un modello «Flash», veloce e incluso nel piano gratuito.</p>`;
    } catch(e) { box.innerHTML = `<p class="warnbox bad">La chiave non funziona: ${esc(e.message)}</p>`; }
  };
  fm.querySelector('[data-exp]').onclick = () => download('rotta-backup-' + today() + '.json', JSON.stringify({...S, settings:{...S.settings, gkey:''}}, null, 1), 'application/json');
  fm.querySelector('[data-imp]').onchange = async e => { try { const j = JSON.parse(await e.target.files[0].text()); if (j.trips) { const ids = new Set(S.trips.map(t => t.id)); for (const t of j.trips) if (!ids.has(t.id)) S.trips.push(t); } else if (j.legs) { j.id = uid(); S.trips.unshift(j); S.cur = j.id; } save(); dlg.close(); render(); toast('Importato.'); } catch(er) { toast('File non valido.'); } };
  fm.querySelector('[data-wipe]').onclick = () => { if (confirm('Cancellare tutti i viaggi e le impostazioni da questo browser?')) { localStorage.removeItem(KEY); location.reload(); } };
  fm.onsubmit = e => { e.preventDefault(); const E = fm.elements; Object.assign(s, {home:E.home.value.trim() || 'Abu Dhabi', homeRadius:num(E.homeRadius.value) || 170, currency:E.currency.value, theme:E.theme.value, gkey:E.gkey.value.trim()}); if (E.gmodel) s.gmodel = E.gmodel.value; save(); dlg.close(); render(); };
};
function download(name, text, type = 'text/plain'){ const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type})); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }

// ================= CERCA =================
function searchDefaults(){
  const t = trip();
  return {from:S.settings.home, to:t?.to || '', date:t?.start || addDays(today(), 30), ret:t?.end && t?.end !== t?.start ? t.end : '', adults:t?.adults ?? 2, children:t?.children ?? 0, ages:t?.kidsAges || '', flex:'0', modes:['volo', 'treno', 'bus', 'traghetto'], prio:'costo', radius:250, notes:'', res:null};
}
V.cerca = () => {
  const q = S.search || (S.search = searchDefaults());
  const ck = (k, l) => `<label class="chk"><input type="checkbox" name="m_${k}" ${q.modes.includes(k) ? 'checked' : ''}>${icon(k, 15)} ${l}</label>`;
  $('#view').innerHTML = `
  <h1 class="ttl">Dove vuoi andare?</h1>
  <form class="card" id="sf" autocomplete="off">
    <div class="grid2">
      <div class="ac">${field({k:'from', label:'Da', ph:'Città, aeroporto o paese', req:1}, q.from)}</div>
      <div class="ac">${field({k:'to', label:'A', ph:'Es. Bergamo', req:1}, q.to)}</div>
    </div>
    <div class="row" style="justify-content:flex-end;margin:-4px 0 4px"><button type="button" class="btn sm ghost" data-act="swap">⇅ Inverti</button></div>
    <div class="grid2">${field({k:'date', label:'Andata', type:'date', req:1}, q.date)}${field({k:'ret', label:'Ritorno (facoltativo)', type:'date'}, q.ret)}</div>
    <div class="grid3" style="margin-top:10px">${field({k:'adults', label:'Adulti', type:'number'}, q.adults)}${field({k:'children', label:'Bambini', type:'number'}, q.children)}${field({k:'ages', label:'Età bambini', ph:'11, 12'}, q.ages)}</div>
    <div class="grid3" style="margin-top:10px">
      ${field({k:'flex', label:'Date flessibili', type:'select', options:{'0':'Date esatte', '1':'± 1 giorno', '3':'± 3 giorni'}}, q.flex)}
      ${field({k:'prio', label:'Priorità', type:'select', options:{costo:'Spendere meno', equilibrio:'Equilibrio', tempo:'Fare prima'}}, q.prio)}
      ${field({k:'radius', label:'Aeroporti alternativi entro (km)', type:'number'}, q.radius)}
    </div>
    <p class="sub" style="margin:12px 0 6px">Mezzi che vanno bene</p>
    <div class="row">${ck('volo', 'Aereo')}${ck('treno', 'Treno')}${ck('bus', 'Bus')}${ck('traghetto', 'Traghetto')}${ck('auto', 'Auto a noleggio')}</div>
    <div style="margin-top:10px">${field({k:'notes', label:'Altre richieste (facoltativo)', ph:'Es. solo bagaglio a mano, evitare scali notturni, arrivare entro le 18'}, q.notes)}</div>
    <button class="btn pri wide" style="margin-top:12px">${icon('volo', 18)} Trova le combinazioni</button>
  </form>
  <div id="res">${resultsHTML(q)}</div>`;
  const fm = $('#sf');
  fm.onsubmit = e => { e.preventDefault(); runSearch(readSearch(fm)); };
  for (const k of ['from', 'to']) acBind(fm.elements[k]);
};
function readSearch(fm){
  const E = fm.elements, q = S.search;
  Object.assign(q, {from:E.from.value.trim(), to:E.to.value.trim(), date:E.date.value, ret:E.ret.value, adults:num(E.adults.value) || 1, children:num(E.children.value), ages:E.ages.value.trim(), flex:E.flex.value, prio:E.prio.value, radius:num(E.radius.value) || 250, notes:E.notes.value.trim(), modes:Object.keys(MODES).filter(k => E['m_' + k]?.checked)});
  save(); return q;
}
ACT.swap = () => { const fm = $('#sf'); const a = fm.elements.from.value; fm.elements.from.value = fm.elements.to.value; fm.elements.to.value = a; };
function acBind(inp){
  const box = inp.closest('.ac'); let menu;
  const close = () => { menu?.remove(); menu = null; };
  inp.addEventListener('input', () => {
    close(); const r = apSearch(inp.value); if (!r.length) return;
    menu = document.createElement('div'); menu.className = 'menu';
    menu.innerHTML = r.map(a => `<button type="button" data-v="${esc((a.city || a.name) + ' (' + a.iata + ')')}"><b class="mono">${a.iata}</b> ${esc(a.city || '')} <span class="sub">· ${esc(a.name)} · ${esc(countryName(a.cc))}</span></button>`).join('');
    menu.onclick = e => { const b = e.target.closest('button'); if (b) { inp.value = b.dataset.v; close(); } };
    box.append(menu);
  });
  inp.addEventListener('blur', () => setTimeout(close, 180));
}
async function runSearch(q){
  q.res = {status:'geo'}; $('#res').innerHTML = resultsHTML(q);
  try {
    const [gf, gt] = await Promise.all([geocode(q.from), geocode(q.to)]);
    const fromAp = gf.airport ? [{...apByCode(gf.airport), km:0}, ...nearAirports(gf, S.settings.homeRadius, 6).filter(a => a.iata !== gf.airport)].slice(0, 6) : nearAirports(gf, S.settings.homeRadius, 6);
    const toAp = nearAirports(gt, q.radius, 8);
    q.res = {status:'ok', gf, gt, fromAp, toAp, oSel:fromAp[0]?.iata, ai:AI.ready() ? {status:'loading'} : {status:'nokey'}};
  } catch(e) { q.res = {status:'err', err:e.message}; save(); $('#res').innerHTML = resultsHTML(q); return; }
  save(); $('#res').innerHTML = resultsHTML(q);
  $('#res').scrollIntoView({behavior:'smooth', block:'start'});
  if (AI.ready()) aiRoutes(q);
}
async function aiRoutes(q){
  q.res.ai = {status:'loading'}; $('#res').innerHTML = resultsHTML(q);
  try { q.res.ai = {status:'ok', ...(await AI.routes(q))}; }
  catch(e) { q.res.ai = {status:'err', err:AI.errText(e)}; }
  save(); if (S.ui.view === 'cerca') $('#res').innerHTML = resultsHTML(q);
}
ACT.aiRetry = () => aiRoutes(S.search);
ACT.osel = b => { S.search.res.oSel = b.dataset.code; save(); $('#res').innerHTML = resultsHTML(S.search); };
function resultsHTML(q){
  const R = q.res; if (!R) return `<div class="note">Scrivi partenza e destinazione: cerco gli aeroporti vicini a entrambe (anche quelli meno ovvi), poi l’assistente confronta voli, treni e bus con i prezzi trovati sul web e ti propone le combinazioni più convenienti.</div>`;
  if (R.status === 'geo') return `<div class="card row"><span class="spin"></span> Cerco i luoghi e gli aeroporti vicini…</div>`;
  if (R.status === 'err') return `<div class="warnbox bad">Non riesco a completare la ricerca: ${esc(R.err)}.</div>`;
  const kids = ages({kidsAges:q.ages}).slice(0, +q.children || 0);
  const o = R.oSel;
  const fromChips = R.fromAp.map(a => `<button type="button" class="chk" data-act="osel" data-code="${a.iata}" style="${a.iata === o ? 'border-color:var(--acc);background:color-mix(in srgb,var(--acc) 12%,var(--card))' : ''}"><b class="mono">${a.iata}</b> ${esc(a.city || a.name)}${a.km ? ` <span class="sub">${a.km} km</span>` : ''}</button>`).join('');
  const toRows = R.toAp.map(a => { const g = groundEst(a.km); return `<div class="leg" style="grid-template-columns:54px 1fr"><div class="mono" style="font-size:20px;font-weight:600">${a.iata}</div><div>
    <div><b>${esc(a.city || a.name)}</b> <span class="sub">· ${esc(a.name)}</span></div>
    <div class="sub">${a.km < 8 ? 'Praticamente a destinazione' : `${a.km} km da ${esc(R.gt.name)} · trasferimento stimato ${dur(g.min)}, da circa ${money(g.eur * ((+q.adults || 1) + (+q.children || 0)), 'EUR')} in bus o treno`}</div>
    <div class="links">${o ? ext(LK.sky(o, a.iata, q.date, q.ret, q.adults, kids), 'Skyscanner') + ext(LK.gfl(o, a.iata, q.date, q.ret), 'Google Voli') + ext(LK.kayak(o, a.iata, q.date, q.ret, q.adults, kids), 'Kayak') : ''}${a.km >= 8 ? ext(LK.maps(a.name + ' ' + a.iata, q.to), 'Fino a ' + q.to) + ext(LK.r2r(a.city || a.name, q.to), 'Rome2Rio') : ''}</div>
  </div></div>`; }).join('');
  return `
  ${aiHTML(q)}
  <div class="card">
    <h2 class="h2">Aeroporti da confrontare</h2>
    <p class="sub" style="margin:0 0 8px">Parti da (tocca per cambiare i link)</p>
    <div class="row">${fromChips}</div>
    <p class="sub" style="margin:14px 0 0">Atterraggio entro ${q.radius} km da <b>${esc(R.gt.name)}</b></p>
    ${toRows}
    <div class="links" style="border-top:1px dashed var(--line);padding-top:10px">${ext(LK.r2r(q.from, q.to), 'Tutte le combinazioni su Rome2Rio')}${ext(LK.maps(q.from, q.to), 'Google Maps')}</div>
    <p class="sub" style="margin:8px 0 0">Tempi e costi dei trasferimenti sono stime grezze basate sulla distanza: i link aprono le ricerche vere con le tue date.</p>
  </div>`;
}
function aiHTML(q){
  const A = q.res.ai || {};
  if (A.status === 'nokey') return `<div class="card"><h2 class="h2">Soluzioni con i prezzi</h2><p class="sub">Collega Gemini (gratis) e l’assistente cercherà sul web le combinazioni più convenienti: voli diretti, aeroporti alternativi più bus o treno, partenze da altri aeroporti degli Emirati.</p><button class="btn teal" data-act="settings">Collega Gemini</button></div>`;
  if (A.status === 'loading') return `<div class="card"><div class="row"><span class="spin"></span><b>L’assistente sta confrontando prezzi e combinazioni sul web</b></div><p class="sub" style="margin:6px 0 0">Di solito ci vogliono 20–60 secondi. Intanto puoi aprire i link qui sotto.</p></div>`;
  if (A.status === 'err') return `<div class="warnbox bad">${esc(A.err)} <button class="btn sm" data-act="aiRetry">Riprova</button></div>`;
  if (A.status !== 'ok') return '';
  const sols = A.solutions || [];
  return `<h2 class="h2" style="margin:6px 0 10px">Le combinazioni migliori</h2>
  ${A.noweb ? '<div class="warnbox">Ricerca web non disponibile con questo modello: i prezzi sono stime generali. Verificali con i link.</div>' : ''}
  ${sols.map((s, i) => solHTML(s, i, q)).join('') || '<div class="empty">Nessuna combinazione trovata. Riprova con date flessibili o più mezzi.</div>'}
  ${(A.tips || []).length ? `<div class="card"><h3 class="h3">Consigli</h3><ul style="margin:0;padding-left:1.2em">${A.tips.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
  ${(A.sources || []).length ? `<details class="more card"><summary>Fonti consultate (${A.sources.length})</summary><div class="links">${A.sources.slice(0, 20).map(s => ext(s.uri, s.title || 'fonte')).join('')}</div></details>` : ''}
  <p class="sub">Prezzi trovati sul web il ${new Date(A.at || Date.now()).toLocaleString('it-IT', {day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'})}: possono essere cambiati, verifica sempre prima di prenotare. <button class="btn sm ghost" data-act="aiRetry">Aggiorna</button></p>`;
}
function solHTML(s, i, q){
  const t = {adults:q.adults, children:q.children, kidsAges:q.ages};
  const c = s.currency || 'EUR', p = (+q.adults || 1) + (+q.children || 0);
  return `<div class="sol"><div class="hd"><div style="flex:1"><div class="row" style="gap:6px"><span class="rank">#${i + 1}</span>${s.tag ? `<span class="pill acc">${esc(s.tag)}</span>` : ''}${s.confidence ? `<span class="pill ${s.confidence === 'alta' ? 'ok' : s.confidence === 'bassa' ? 'warn' : ''}">prezzo ${esc(s.confidence === 'alta' ? 'verificato' : s.confidence === 'bassa' ? 'stimato' : 'indicativo')}</span>` : ''}</div>
    <h3 class="h3" style="margin:6px 0 2px">${esc(s.title)}</h3><div class="sub">${s.durationMin ? 'Porta a porta ' + dur(s.durationMin) + ' · ' : ''}${s.changes != null ? (s.changes ? s.changes + (s.changes === 1 ? ' cambio' : ' cambi') : 'diretto') : ''}</div></div>
    <div style="text-align:right"><div class="big">${money(s.total, c)}</div><div class="sub">${p > 1 ? money(s.total / p, c) + ' a testa' : 'totale'}</div></div></div>
    <div class="legs">${(s.legs || []).map(l => `<div class="leg"><div class="ic">${icon(l.mode, 17)}</div><div>
      <div><b>${esc(l.from)}${l.fromCode ? ` <span class="mono">${esc(l.fromCode)}</span>` : ''} → ${esc(l.to)}${l.toCode ? ` <span class="mono">${esc(l.toCode)}</span>` : ''}</b></div>
      <div class="sub">${[l.date ? fDay(l.date) : '', l.dep && l.arr ? l.dep + '–' + l.arr : l.dep, l.carrier, l.price ? money(l.price, c) : ''].filter(Boolean).map(esc).join(' · ')}</div>
      ${l.notes ? `<div class="sub">${esc(l.notes)}</div>` : ''}<div class="links">${legLinks(l, t)}</div></div></div>`).join('')}
      ${s.why ? `<p class="sub" style="margin:8px 0 0">${esc(s.why)}</p>` : ''}</div>
    <div class="ft"><button class="btn pri sm" data-act="useSol" data-i="${i}">Aggiungi al viaggio</button></div></div>`;
}
ACT.useSol = b => {
  const q = S.search, s = q.res.ai.solutions[+b.dataset.i], t0 = trip();
  const apply = t => { for (const l of s.legs || []) { t.legs.push({id:uid(), mode:l.mode || 'altro', from:l.from, fromCode:l.fromCode || '', to:l.to, toCode:l.toCode || '', date:l.date || q.date, dep:l.dep || '', arr:l.arr || '', arrDate:l.arrDate || '', carrier:l.carrier || '', price:num(l.price), url:l.url || '', notes:[l.notes, s.title].filter(Boolean).join(' · ')}); stretch(t, l.date); } t.step = 0; S.ui.view = 'viaggio'; save(); dlg.close(); render(); toast('Tratte aggiunte all’itinerario.'); };
  const mk = () => newTrip({from:q.from, to:q.to, start:q.date, end:q.ret || q.date, adults:q.adults, children:q.children, kidsAges:q.ages});
  if (!t0) return apply(mk());
  const fm = sheet('Dove la aggiungo?', `<p style="margin:0">${esc(s.title)} · ${money(s.total, s.currency)}</p>`, `<button type="button" class="btn" data-n>Nuovo viaggio</button><span style="flex:1"></span><button type="button" class="btn pri" data-c>A «${esc(t0.name)}»</button>`);
  fm.querySelector('[data-n]').onclick = () => apply(mk());
  fm.querySelector('[data-c]').onclick = () => apply(t0);
};

// ================= ITINERARIO =================
const STEPS = ['Trasporti', 'Alloggi', 'Giorni e attività', 'Riepilogo'];
V.viaggio = () => {
  const t = trip();
  if (!t) { $('#view').innerHTML = `<h1 class="ttl">Il tuo itinerario</h1><div class="empty"><p style="margin:0 0 10px">Non hai ancora un viaggio. Crealo qui, oppure parti da una ricerca e aggiungi la combinazione che ti piace.</p><div class="row" style="justify-content:center"><button class="btn pri" data-act="newTrip">+ Nuovo viaggio</button><button class="btn" data-nav="cerca">Cerca un percorso</button></div></div>`; return; }
  const step = t.step || 0, c = costs(t), n = tripDays(t).length;
  $('#view').innerHTML = `
    <div class="row" style="align-items:flex-start;margin-bottom:10px"><div style="flex:1"><h1 class="ttl" style="margin:0">${esc(t.name)}</h1>
      <div class="sub">${esc(t.from || '?')} → ${esc(t.to || '?')} · ${t.start ? fDay(t.start, {day:'numeric', month:'short'}) + (t.end && t.end !== t.start ? ' – ' + fDay(t.end, {day:'numeric', month:'short', year:'numeric'}) : '') + ` · ${n} ${n === 1 ? 'giorno' : 'giorni'}` : 'date da decidere'} · ${+t.adults || 0} adulti${+t.children ? ', ' + t.children + ' bambini' : ''}</div></div>
      <button class="btn sm" data-act="editTrip">Modifica</button></div>
    <div class="steps">${STEPS.map((s, i) => `<button data-act="step" data-s="${i}" class="${i === step ? 'on' : i < step ? 'done' : ''}"><b>${i + 1}</b>${s}</button>`).join('')}</div>
    <div id="stepBody">${[stepLegs, stepStays, stepDays, stepSum][step](t)}</div>`;
  $('#dock').innerHTML = `<div class="bar"><div class="in"><div><div class="tot">${money(c.tot, cur(t))}</div><small>${pax(t) > 1 ? money(c.tot / pax(t), cur(t)) + ' a persona · ' : ''}trasporti ${money(c.tr, cur(t))} · alloggi ${money(c.st, cur(t))} · attività ${money(c.at, cur(t))}</small></div>
    ${step > 0 ? `<button class="btn sm" data-act="step" data-s="${step - 1}" style="background:transparent;color:inherit;border-color:currentColor;margin-left:auto">←</button>` : ''}
    ${step < 3 ? `<button class="btn pri" data-act="step" data-s="${step + 1}" ${step > 0 ? 'style="margin-left:0"' : ''}>${STEPS[step + 1]} →</button>` : ''}</div></div>`;
  if (step === 2) bindDays(t);
};
ACT.newTrip = () => editTrip(null);
ACT.editTrip = () => editTrip(trip());
ACT.step = b => { const t = trip(); t.step = +b.dataset.s; save(); render(); window.scrollTo(0, 0); };

// ---- passo 1: trasporti
function legHTML(l, t){
  return `<div class="tk" data-act="editLeg" data-id="${l.id}" role="button" tabindex="0">
    <div class="row" style="margin-bottom:8px;gap:6px"><span class="pill">${icon(l.mode, 13)} ${esc(MODES[l.mode] || 'Tratta')}</span>${l.carrier ? `<span class="sub">${esc(l.carrier)}</span>` : ''}<span class="sp"></span>${l.booked ? '<span class="pill ok">prenotato</span>' : '<span class="pill warn">da prenotare</span>'}</div>
    <div class="codes"><div class="code">${esc(l.fromCode || (l.from || '').slice(0, 3).toUpperCase())}<small>${esc(l.from)}</small></div>
      <div class="mid">${icon(l.mode, 24)}</div>
      <div class="code r">${esc(l.toCode || (l.to || '').slice(0, 3).toUpperCase())}<small>${esc(l.to)}</small></div></div>
    <div class="meta"><span><b>${l.date ? fDay(l.date) : 'data?'}</b> ${esc(l.dep || '')}${l.arr ? ' → ' + esc(l.arr) + (l.arrDate && l.arrDate !== l.date ? ' (' + fDay(l.arrDate, {day:'numeric', month:'short'}) + ')' : '') : ''}</span><span class="price">${l.price !== '' && l.price != null ? money(num(l.price), cur(t)) : ''}</span></div>
    ${l.notes ? `<div class="sub" style="margin-top:4px">${esc(l.notes)}</div>` : ''}
    <div class="links" onclick="event.stopPropagation()">${legLinks(l, t)}</div></div>`;
}
function stepLegs(t){
  const legs = [...t.legs].sort((a, b) => (a.date || '9').localeCompare(b.date || '9') || (a.dep || '').localeCompare(b.dep || ''));
  return `${legs.map(l => legHTML(l, t)).join('') || '<div class="empty">Nessuna tratta. Cerca la combinazione più conveniente o aggiungila a mano.</div>'}
    <div class="row"><button class="btn pri" data-act="findOut">${icon('volo', 16)} Cerca l’andata</button><button class="btn" data-act="findBack">Cerca il ritorno</button><button class="btn" data-act="addLeg">+ Tratta a mano</button></div>
    <div class="note">Tocca una tratta per modificare orari, prezzo o segnarla come prenotata. Gli orari servono al passo 3 per costruire le giornate.</div>`;
}
ACT.addLeg = () => editLeg(trip());
ACT.editLeg = b => { const t = trip(); editLeg(t, t.legs.find(l => l.id === b.dataset.id)); };
ACT.findOut = () => { const t = trip(); S.search = {...searchDefaults(), from:t.from || S.settings.home, to:t.to, date:t.start || addDays(today(), 30), ret:''}; go('cerca'); };
ACT.findBack = () => { const t = trip(); S.search = {...searchDefaults(), from:t.to, to:t.from || S.settings.home, date:t.end || t.start, ret:''}; go('cerca'); };

// ---- passo 2: alloggi
function stepStays(t){
  const days = tripDays(t), nights = days.slice(0, -1);
  const cov = d => t.stays.some(x => x.checkin && x.checkout && x.checkin <= d && x.checkout > d) || t.legs.some(l => l.date === d && (l.arrDate || l.date) > d);
  const place = t.to || '';
  return `${nights.length ? `<div class="card"><h3 class="h3">Notti coperte</h3><div class="nights">${nights.map(d => `<span class="${cov(d) ? 'ok' : ''}">${fDay(d, {day:'numeric', month:'short'})}</span>`).join('')}</div><p class="sub" style="margin:0">${nights.filter(cov).length} su ${nights.length}. In rosso le notti senza alloggio (i voli notturni contano come coperti).</p></div>` : '<div class="note">Imposta le date del viaggio per vedere le notti da coprire.</div>'}
    ${t.stays.map(x => `<div class="tk" data-act="editStay" data-id="${x.id}" role="button" tabindex="0"><div class="row"><b style="font-size:17px">${esc(x.name)}</b><span class="sp"></span>${x.booked ? '<span class="pill ok">prenotato</span>' : '<span class="pill warn">da prenotare</span>'}</div>
      <div class="sub">${esc(x.place || '')}</div>
      <div class="meta"><span>${fDay(x.checkin)} → ${fDay(x.checkout)} · ${x.checkin && x.checkout ? daysBetween(x.checkin, x.checkout) + ' notti' : ''}</span><span class="price">${x.price !== '' && x.price != null ? money(num(x.price), cur(t)) : ''}</span></div>
      ${x.url ? `<div class="links" onclick="event.stopPropagation()">${ext(x.url, 'Apri')}</div>` : ''}</div>`).join('') || '<div class="empty">Nessun alloggio ancora.</div>'}
    <div class="row"><button class="btn pri" data-act="addStay">+ Aggiungi alloggio</button><button class="btn" data-act="askStay">Chiedi all’assistente dove dormire</button></div>
    ${place ? `<div class="card" style="margin-top:12px"><h3 class="h3">Cerca a ${esc(place)}</h3><div class="links">${ext(LK.booking(place, t.start, t.end, t), 'Booking')}${ext(LK.airbnb(place, t.start, t.end, t), 'Airbnb')}${ext(LK.ghotels(place, t.start, t.end), 'Google Hotel')}</div><p class="sub" style="margin:8px 0 0">I link si aprono già con date e numero di persone. Trovato quello giusto? Aggiungilo qui con il prezzo.</p></div>` : ''}`;
}
ACT.addStay = () => editStay(trip());
ACT.editStay = b => { const t = trip(); editStay(t, t.stays.find(x => x.id === b.dataset.id)); };
ACT.askStay = () => { const t = trip(); AI.prefill(`Consigliami le zone migliori dove dormire a ${t.to} per questo viaggio, con 2-3 alloggi concreti e i prezzi per le nostre date. Tieni conto dei trasporti che ho già.`); go('chat'); };

// ---- passo 3: giorni
function stepDays(t){
  const days = tripDays(t);
  if (!days.length) return `<div class="empty">Imposta il primo e l’ultimo giorno del viaggio.<br><button class="btn pri" data-act="editTrip" style="margin-top:10px">Imposta le date</button></div>`;
  if (!S.ui.day || !days.includes(S.ui.day)) S.ui.day = days[0];
  const d = S.ui.day, ev = dayEvents(t, d), W = dayWarnings(t, d);
  const timed = ev.filter(e => e.s != null).sort((a, b) => a.s - b.s), pend = ev.filter(e => e.s == null);
  let html = '', last = null;
  for (const e of timed) {
    if (last != null && e.s - last >= 60) html += `<div class="gap">libero ${dur(e.s - last)} <button data-act="addAt" data-t="${hm(last)}">+ aggiungi qui</button></div>`;
    html += `<div class="slot"><div class="t">${hm(e.s)}</div><div class="ev k-${e.tr ? e.k : e.k}" data-act="editEv" data-src="${e.src}" data-id="${e.id}" role="button" tabindex="0"><div class="e1">${e.tr ? icon(e.k, 15) : ''}<b>${esc(e.title)}</b>${e.e != null && !e.marker ? `<span class="sub">fino alle ${e.e >= 1440 ? 'mezzanotte e oltre' : hm(e.e)}</span>` : ''}${e.obj?.booked ? '<span class="pill ok">prenotato</span>' : ''}</div>${e.sub || e.obj?.price ? `<div class="e2">${esc(e.sub || '')}${e.obj && num(e.obj.price) ? ' · ' + money(itemCost(e.obj, t), cur(t)) : ''}</div>` : ''}</div></div>`;
    if (!e.marker) last = Math.max(last ?? 0, e.e ?? e.s);
  }
  const city = dayCity(t, d), ar = t.actRes;
  return `<div class="days">${days.map((x, i) => `<button class="day ${x === d ? 'on' : ''}" data-act="day" data-d="${x}">${dayWarnings(t, x).some(w => !w.info) ? '<i></i>' : ''}<span class="sub">Giorno ${i + 1}</span><b>${fDay(x, {weekday:'short', day:'numeric'})}</b></button>`).join('')}</div>
    <div class="card">
      <div class="row"><h2 class="h2" style="margin:0">${fDay(d, {weekday:'long', day:'numeric', month:'long'})}</h2><span class="sp"></span><span class="pill">${esc(city)}</span></div>
      ${W.map(w => `<div class="warnbox ${w.bad ? 'bad' : ''}" ${w.info ? 'style="border-color:var(--teal);background:var(--card2)"' : ''}>${esc(w.msg)}</div>`).join('')}
      <div class="tl">${html || '<p class="sub">Niente in programma con un orario.</p>'}</div>
      ${pend.length ? `<h3 class="h3" style="margin-top:10px">Da mettere in orario</h3>${pend.map(e => `<div class="ev k-${e.k}" data-act="editEv" data-src="item" data-id="${e.id}" role="button" tabindex="0"><div class="e1"><b>${esc(e.title)}</b><span class="sub">${dur(+e.obj.dur || 60)} · ${esc(WHEN[e.obj.when] || e.obj.when || '')}</span></div></div>`).join('')}` : ''}
      <div class="row" style="margin-top:12px"><button class="btn sm pri" data-act="addItem">+ Attività</button><button class="btn sm" data-act="addMeal">+ Pasto o pausa</button><button class="btn sm teal" data-act="autoPlan">Sistema la giornata</button><button class="btn sm" data-act="askDay">Chiedi all’assistente</button></div>
    </div>
    <div class="card" id="actBox">
      <h2 class="h2">Trova attività</h2>
      <div class="grid2">${field({k:'acity', label:'Dove'}, ar?.city || city)}${field({k:'aint', label:'Cosa vi piace', ph:'Es. tour a piedi, musei, cibo'}, ar?.interests ?? t.interests ?? '')}</div>
      <div class="row" style="margin-top:10px"><button class="btn teal" data-act="findAct">Cerca con l’assistente</button><span class="sp"></span><span class="sub">o apri:</span></div>
      <div class="links" id="actLinks"></div>
      <div id="actRes">${actResHTML(t)}</div>
    </div>`;
}
function actLinks(c, i){ const q = (c + ' ' + (i || '')).trim(); return ext(LK.gyg(q), 'GetYourGuide') + ext(LK.viator(q), 'Viator') + ext(LK.tiqets(c), 'Tiqets') + ext(LK.google('cose da fare a ' + c + ' ' + (i || '')), 'Google'); }
function bindDays(t){
  const c = $('#f_acity'), i = $('#f_aint'), L = $('#actLinks'); if (!c) return;
  const upd = () => L.innerHTML = actLinks(c.value, i.value); upd(); c.oninput = upd; i.oninput = upd;
  $('.days .day.on')?.scrollIntoView({inline:'center', block:'nearest'});
}
function actResHTML(t){
  const R = t.actRes; if (!R) return '';
  if (R.status === 'loading') return `<div class="row" style="margin-top:12px"><span class="spin"></span> Cerco su GetYourGuide, Viator e simili…</div>`;
  if (R.status === 'err') return `<div class="warnbox bad" style="margin-top:12px">${esc(R.err)}</div>`;
  return `<p class="sub" style="margin:14px 0 6px">${R.list.length} proposte per ${esc(R.city)} · prezzi dal web, da verificare</p>` + R.list.map((a, k) => `<div class="tk" style="padding:12px">
    <div class="row" style="gap:6px">${a.provider ? `<span class="pill">${esc(a.provider)}</span>` : ''}${a.kids ? '<span class="pill ok">ok per bambini</span>' : ''}${a.when && a.when !== 'qualsiasi' ? `<span class="pill">${esc(WHEN[a.when] || a.when)}</span>` : ''}${a.rating ? `<span class="sub">★ ${esc(a.rating)}</span>` : ''}</div>
    <b style="display:block;margin:6px 0 2px;font-size:16px">${esc(a.title)}</b>
    <div class="sub">${a.durMin ? dur(a.durMin) + ' · ' : ''}${a.price ? 'da ' + money(a.price, a.currency || cur(t)) + ' a persona' : 'prezzo da verificare'}${a.book ? ' · ' + esc(a.book) : ''}</div>
    ${a.desc ? `<p style="margin:6px 0 0;font-size:14px">${esc(a.desc)}</p>` : ''}
    <div class="links"><button class="btn sm pri" data-act="takeAct" data-k="${k}">Aggiungi a ${fDay(S.ui.day, {weekday:'short', day:'numeric'})}</button>${ext(a.url, 'Apri')}${ext(LK.gyg(a.title), 'GYG')}${ext(LK.viator(a.title), 'Viator')}</div></div>`).join('')
    + ((R.sources || []).length ? `<details class="more"><summary>Fonti (${R.sources.length})</summary><div class="links">${R.sources.slice(0, 15).map(s => ext(s.uri, s.title || 'fonte')).join('')}</div></details>` : '');
}
ACT.day = b => { S.ui.day = b.dataset.d; save(); render(); };
ACT.addItem = () => editItem(trip());
ACT.addAt = b => editItem(trip(), null, {time:b.dataset.t});
ACT.addMeal = () => editItem(trip(), null, {kind:'pasto', title:'Pranzo', dur:60, pp:true, when:'qualsiasi'});
ACT.editEv = b => { const t = trip(), id = b.dataset.id; if (b.dataset.src === 'leg') editLeg(t, t.legs.find(x => x.id === id)); else if (b.dataset.src === 'stay') editStay(t, t.stays.find(x => x.id === id)); else editItem(t, t.items.find(x => x.id === id)); };
ACT.autoPlan = () => { const t = trip(); const r = autoPlan(t, S.ui.day); save(); render(); toast(r.ok + r.ko === 0 ? 'Niente da sistemare: aggiungi prima delle attività.' : r.ko ? `Sistemate ${r.ok}; ${r.ko} non ci stanno: spostale in un altro giorno.` : 'Giornata sistemata: controlla gli orari.'); };
ACT.askDay = () => { const t = trip(); AI.prefill(`Organizza al meglio la giornata del ${fDay(S.ui.day, {weekday:'long', day:'numeric', month:'long'})} a ${dayCity(t, S.ui.day)}: tieni conto di trasporti, orari di apertura e pause. Se manca qualcosa di interessante, proponilo.`); go('chat'); };
ACT.findAct = async () => {
  const t = trip(); const city = $('#f_acity').value.trim(), interests = $('#f_aint').value.trim();
  if (!city) return toast('Scrivi dove.');
  if (!AI.ready()) { toast('Collega Gemini nelle impostazioni, o usa i link qui sotto.'); return ACT.settings(); }
  t.actRes = {status:'loading', city, interests}; $('#actRes').innerHTML = actResHTML(t);
  try { const r = await AI.activities({city, interests, t, day:S.ui.day}); t.actRes = {status:'ok', city, interests, ...r}; }
  catch(e) { t.actRes = {status:'err', city, interests, err:AI.errText(e)}; }
  save(); if ($('#actRes')) $('#actRes').innerHTML = actResHTML(t);
};
ACT.takeAct = b => { const t = trip(), a = t.actRes.list[+b.dataset.k]; editItem(t, null, {title:a.title, kind:'attivita', dur:a.durMin || 120, when:a.when || 'qualsiasi', price:a.price || '', pp:true, provider:a.provider || '', url:a.url || '', place:a.place || t.actRes.city, notes:a.book || ''}); };

// ---- passo 4: riepilogo
function stepSum(t){
  const c = costs(t), C = cur(t), days = tripDays(t);
  const todo = [...t.legs.filter(x => !x.booked && num(x.price)).map(x => ({k:'leg', id:x.id, title:`${MODES[x.mode]} ${x.from} → ${x.to}`, d:x.date, p:num(x.price), url:x.url})), ...t.stays.filter(x => !x.booked).map(x => ({k:'stay', id:x.id, title:x.name, d:x.checkin, p:num(x.price), url:x.url})), ...t.items.filter(x => !x.booked && (num(x.price) || x.url)).map(x => ({k:'item', id:x.id, title:x.title, d:x.date, p:itemCost(x, t), url:x.url}))].sort((a, b) => (a.d || '').localeCompare(b.d || ''));
  const warnN = days.reduce((s, d) => s + dayWarnings(t, d).filter(w => !w.info).length, 0);
  return `<div class="card"><h2 class="h2">Costi</h2><table class="t">
      <tr><td>Trasporti (${t.legs.length})</td><td class="n">${money(c.tr, C)}</td></tr>
      <tr><td>Alloggi (${t.stays.length})</td><td class="n">${money(c.st, C)}</td></tr>
      <tr><td>Attività e pasti segnati (${t.items.filter(i => num(i.price)).length})</td><td class="n">${money(c.at, C)}</td></tr>
      <tr><th>Totale</th><th class="n">${money(c.tot, C)}</th></tr>
      ${pax(t) > 1 ? `<tr><td class="sub">A persona (${pax(t)})</td><td class="n sub">${money(c.tot / pax(t), C)}</td></tr>` : ''}
      ${days.length ? `<tr><td class="sub">Al giorno</td><td class="n sub">${money(c.tot / days.length, C)}</td></tr>` : ''}</table></div>
    ${warnN ? `<div class="warnbox">Ci sono ${warnN} avvisi nelle giornate (pallino arancione al passo 3).</div>` : ''}
    <div class="card"><h2 class="h2">Da prenotare</h2>${todo.map(x => `<div class="row" style="padding:7px 0;border-bottom:1px solid var(--line)"><label class="chk" style="padding:4px 8px"><input type="checkbox" data-act="book" data-k="${x.k}" data-id="${x.id}"></label><div style="flex:1"><b>${esc(x.title)}</b><div class="sub">${x.d ? fDay(x.d) : ''}${x.p ? ' · ' + money(x.p, C) : ''}</div></div>${ext(x.url, 'Prenota')}</div>`).join('') || '<p class="sub">Tutto prenotato, oppure non hai ancora inserito prezzi.</p>'}</div>
    <div class="card"><h2 class="h2">Giorno per giorno</h2>${days.map((d, i) => { const ev = dayEvents(t, d).filter(e => e.s != null).sort((a, b) => a.s - b.s); return `<div style="padding:8px 0;border-bottom:1px solid var(--line)"><b>Giorno ${i + 1} · ${fDay(d, {weekday:'long', day:'numeric', month:'long'})}</b><div class="sub">${ev.map(e => `${hm(e.s)} ${esc(e.title)}`).join(' · ') || 'libero'}</div></div>`; }).join('')}</div>
    <div class="row noprint"><button class="btn" data-act="ics">Aggiungi al calendario (.ics)</button><button class="btn" data-act="share">Condividi</button><button class="btn" data-act="print">Stampa o PDF</button><button class="btn" data-act="expTrip">Esporta viaggio</button></div>`;
}
ACT.book = b => { const t = trip(); const arr = {leg:t.legs, stay:t.stays, item:t.items}[b.dataset.k]; const x = arr.find(y => y.id === b.dataset.id); if (x) { x.booked = true; save(); setTimeout(render, 250); toast('Segnato come prenotato.'); } };
ACT.print = () => window.print();
ACT.expTrip = () => { const t = trip(); download(t.name.replace(/[^\w\- ]+/g, '').trim() + '.json', JSON.stringify(t, null, 1), 'application/json'); };
function tripText(t){
  const C = cur(t), c = costs(t);
  return `${t.name}\n${t.from} → ${t.to} · ${fDay(t.start)} – ${fDay(t.end)}\n\n` + tripDays(t).map((d, i) => `Giorno ${i + 1} · ${fDay(d, {weekday:'long', day:'numeric', month:'long'})}\n` + (dayEvents(t, d).filter(e => e.s != null).sort((a, b) => a.s - b.s).map(e => `  ${hm(e.s)} ${e.title}`).join('\n') || '  libero')).join('\n\n') + `\n\nTotale stimato: ${money(c.tot, C)}`;
}
ACT.share = async () => { const t = trip(), text = tripText(t); try { if (navigator.share) await navigator.share({title:t.name, text}); else { await navigator.clipboard.writeText(text); toast('Itinerario copiato.'); } } catch(e) {} };
ACT.ics = () => {
  const t = trip(), L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Rotta//IT'];
  const dt = (d, m) => d.replace(/-/g, '') + 'T' + hm(m).replace(':', '') + '00';
  const clean = s => String(s || '').replace(/[,;\\]/g, ' ').replace(/\n/g, ' ');
  for (const d of tripDays(t)) for (const e of dayEvents(t, d)) { if (e.s == null || e.marker || e.cont) continue; const endD = e.e >= 1440 ? (t.legs.find(l => l.id === e.id)?.arrDate || d) : d; const endM = e.e >= 1440 ? (toMin(t.legs.find(l => l.id === e.id)?.arr) ?? 0) : (e.e ?? e.s + 60); L.push('BEGIN:VEVENT', 'UID:' + e.id + '-' + d + '@rotta', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z', 'DTSTART:' + dt(d, e.s), 'DTEND:' + dt(endD, endM), 'SUMMARY:' + clean(e.title), 'DESCRIPTION:' + clean(e.sub), 'END:VEVENT'); }
  L.push('END:VCALENDAR'); download(t.name.replace(/[^\w\- ]+/g, '').trim() + '.ics', L.join('\r\n'), 'text/calendar');
};
