'use strict';
// ================= ASSISTENTE (Gemini con la tua chiave) =================
const GURL = 'https://generativelanguage.googleapis.com/v1beta/';
const AI = {
  ready: () => !!S.settings.gkey,
  async models(key){
    const r = await fetch(`${GURL}models?pageSize=200`, {headers:{'x-goog-api-key':key}});
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error?.message || 'HTTP ' + r.status);
    return (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent') && /gemini/i.test(m.name) && !/image|tts|audio|live|embed|robotics|computer/i.test(m.name))
      .map(m => ({id:m.name.replace(/^models\//, ''), label:m.displayName || m.name}));
  },
  pickDefault(list){ const ids = list.map(m => m.id); return ['gemini-flash-latest'].find(x => ids.includes(x)) || ids.find(x => /flash/.test(x) && !/lite|preview|exp/.test(x)) || ids.find(x => /flash/.test(x)) || ids[0]; },
  errText(e){
    return {key:'La chiave Gemini non funziona: controllala nelle impostazioni.', rate:'Limite del piano gratuito di Gemini raggiunto: riprova tra un po’.', busy:'I server di Google sono sovraccarichi: riprova tra qualche minuto.', timeout:'Google non ha risposto in tempo. Riprova.', net:'Connessione interrotta. Controlla la rete e riprova.', parse:'La risposta non era leggibile. Riprova.', nokey:'Collega prima Gemini nelle impostazioni.'}[e.code] || ('Errore: ' + (e.message || 'sconosciuto'));
  },
  async gen(body, timeout = 170000, retried = false){
    if (!S.settings.gkey) { const e = new Error('chiave mancante'); e.code = 'nokey'; throw e; }
    const model = S.settings.gmodel || 'gemini-flash-latest';
    const ac = new AbortController(), tm = setTimeout(() => ac.abort(), timeout);
    try {
      const r = await fetch(`${GURL}models/${encodeURIComponent(model)}:generateContent`, {method:'POST', headers:{'content-type':'application/json', 'x-goog-api-key':S.settings.gkey}, body:JSON.stringify(body), signal:ac.signal});
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        const e = new Error(j.error?.message || 'HTTP ' + r.status); e.status = r.status;
        e.code = r.status === 429 ? 'rate' : r.status >= 500 ? 'busy' : ((r.status === 400 && /api key/i.test(e.message)) || r.status === 401 || r.status === 403) ? 'key' : r.status === 404 ? 'model' : 'error';
        throw e;
      }
      return j;
    } catch(e) {
      if (e.name === 'AbortError') { const x = new Error('timeout'); x.code = 'timeout'; throw x; }
      if (e.code === 'model' && !retried) { const ms = await AI.models(S.settings.gkey); S.settings.gmodel = AI.pickDefault(ms); save(); clearTimeout(tm); return AI.gen(body, timeout, true); }
      if (!e.code) e.code = 'net';
      throw e;
    } finally { clearTimeout(tm); }
  },
  textOf: j => (j.candidates?.[0]?.content?.parts || []).filter(p => p.text && !p.thought).map(p => p.text).join(''),
  sourcesOf(j){ const seen = new Set(), out = []; for (const c of j.candidates?.[0]?.groundingMetadata?.groundingChunks || []) { const w = c.web; if (w?.uri && !seen.has(w.title + w.uri)) { seen.add(w.title + w.uri); out.push({uri:w.uri, title:w.title}); } } return out; },
  // una richiesta con la ricerca Google attiva; se il modello non la supporta, riprova senza
  async grounded(prompt, sys){
    const body = {systemInstruction:{parts:[{text:sys}]}, contents:[{role:'user', parts:[{text:prompt}]}], generationConfig:{temperature:.3, maxOutputTokens:12000}};
    try { const j = await AI.gen({...body, tools:[{googleSearch:{}}]}); return {text:AI.textOf(j), sources:AI.sourcesOf(j), noweb:false}; }
    catch(e) { if (e.code === 'error' || (e.code === 'rate' && /search|ground/i.test(e.message))) { const j = await AI.gen(body); return {text:AI.textOf(j), sources:[], noweb:true}; } throw e; }
  },
  parseJSON(text){
    const m = /```(?:json)?\s*([\s\S]*?)```/.exec(text); let s = m ? m[1] : text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
    try { return JSON.parse(s); } catch(e) {}
    try { return JSON.parse(s.replace(/,\s*([}\]])/g, '$1').replace(/[“”]/g, '"')); } catch(e) { const x = new Error('json'); x.code = 'parse'; throw x; }
  },
  async routes(q){
    const kids = String(q.ages || '').split(/[^\d]+/).filter(Boolean).slice(0, +q.children || 0);
    const R = q.res || {}, C = trip()?.currency || S.settings.currency;
    const prio = {costo:'prezzo totale più basso', tempo:'tempo porta a porta più breve', equilibrio:'miglior rapporto tra prezzo e tempo'}[q.prio] || 'prezzo';
    const prompt = `Oggi è ${today()}. Trova i modi più convenienti per andare porta a porta da «${q.from}» a «${q.to}».
Andata: ${q.date}${+q.flex ? ` (date flessibili ± ${q.flex} giorni: se un giorno vicino costa molto meno, proponilo)` : ''}.
${q.ret ? `Ritorno: ${q.ret} da «${q.to}» a «${q.from}». Ogni soluzione deve includere andata e ritorno, anche con aeroporti diversi tra andata e ritorno.` : 'Solo andata.'}
Viaggiatori: ${q.adults} adulti${+q.children ? `, ${q.children} bambini${kids.length ? ' (età ' + kids.join(', ') + ')' : ''}` : ''}.
Mezzi ammessi: ${q.modes.map(m => MODES[m]).join(', ')}.
Priorità: ${prio}.
${q.notes ? 'Altre richieste: ' + q.notes : ''}
Aeroporti di partenza possibili: ${(R.fromAp || []).map(a => `${a.iata} (${a.city || a.name}${a.km ? ', ' + a.km + ' km' : ''})`).join(', ') || 'decidi tu'}.
Aeroporti di arrivo possibili con distanza dalla destinazione: ${(R.toAp || []).map(a => `${a.iata} (${a.city || a.name}, ${a.km} km)`).join(', ') || 'decidi tu'}.

Metodo:
1. Usa la ricerca Google per trovare prezzi reali e attuali per quelle date: Google Voli, Skyscanner, Kayak, siti delle compagnie (anche low cost come Air Arabia, flydubai, Wizz Air, Ryanair, easyJet, Pegasus); per terra Trenitalia, Italo, FlixBus, Omio, navette aeroportuali, traghetti.
2. Confronta: voli diretti; voli verso aeroporti alternativi più treno, bus o navetta fino a destinazione; partenze da altri aeroporti di partenza (aggiungi tempo e costo per raggiungerli); scali «fai da te» con low cost, se il margine tra i voli è sicuro.
3. Calcola il totale per tutti i viaggiatori, trasferimenti a terra inclusi. Specifica nelle note se il prezzo comprende solo il bagaglio a mano.

Rispondi SOLO con un blocco \`\`\`json, con questa struttura:
{"solutions":[{"title":"breve descrizione","tag":"più economica | più veloce | equilibrio | alternativa","total":0,"currency":"${C}","durationMin":0,"changes":0,"confidence":"alta | media | bassa","why":"perché conviene, cosa tenere presente","legs":[{"mode":"volo | treno | bus | traghetto | auto | altro","from":"città, aeroporto o stazione","fromCode":"codice IATA se volo","to":"…","toCode":"…","date":"AAAA-MM-GG","dep":"HH:MM","arr":"HH:MM","arrDate":"AAAA-MM-GG solo se diverso","carrier":"compagnia","price":0,"url":"link alla prenotazione o alla ricerca, solo se lo hai visto","notes":"bagaglio, frequenza, dove si prende"}]}],"tips":["consigli pratici per risparmiare"]}
Da 3 a 6 soluzioni, ordinate per ${prio}, diverse tra loro. "price" e "total" sono importi totali per tutti i viaggiatori, in ${C}, numeri senza simboli. "confidence": alta solo se hai visto quel prezzo per quelle date in una fonte; bassa se è una stima. Non inventare numeri di volo né orari: se non li conosci lascia la stringa vuota. Orari in ora locale.`;
    const r = await AI.grounded(prompt, 'Sei un esperto di viaggi low cost e trasporti multimodali. Rispondi in italiano. Sei preciso sui prezzi e onesto quando stimi.');
    const j = AI.parseJSON(r.text);
    const sols = (j.solutions || []).map(s => ({...s, total:num(s.total) || (s.legs || []).reduce((a, l) => a + num(l.price), 0), currency:s.currency || C, legs:(s.legs || []).map(l => ({...l, mode:MODES[l.mode] ? l.mode : 'altro', fromCode:(l.fromCode || '').toUpperCase().slice(0, 3), toCode:(l.toCode || '').toUpperCase().slice(0, 3), price:num(l.price)}))}));
    return {solutions:sols, tips:j.tips || [], sources:r.sources, noweb:r.noweb, at:Date.now()};
  },
  async activities({city, interests, t, day}){
    const C = cur(t);
    const prompt = `Trova 8 attività da prenotare a «${city}» per un viaggio ${t.start ? `dal ${t.start} al ${t.end || t.start}` : ''}${day ? ` (giorno di interesse: ${day})` : ''}.
Viaggiatori: ${t.adults || 1} adulti${+t.children ? `, ${t.children} bambini${t.kidsAges ? ' (età ' + t.kidsAges + ')' : ''}` : ''}.
${interests ? 'Interessi: ' + interests + '.' : ''}${t.interests && t.interests !== interests ? ' Note sul viaggio: ' + t.interests : ''}
Usa la ricerca Google: preferisci esperienze su GetYourGuide, Viator, Tiqets, Musement o i siti ufficiali (musei, attrazioni). Mescola cose famose e chicche. Controlla durata, prezzo, giorni di chiusura e se va prenotato in anticipo.
Rispondi SOLO con un blocco \`\`\`json:
{"activities":[{"title":"","provider":"GetYourGuide | Viator | Tiqets | sito ufficiale | …","url":"link alla pagina, solo se lo hai visto","durMin":0,"price":0,"currency":"${C}","when":"mattina | pomeriggio | sera | qualsiasi","kids":true,"rating":"es. 4,7 (1.200 recensioni)","book":"es. prenota 2 giorni prima, chiuso il lunedì","place":"punto d'incontro","desc":"una frase su cosa si fa"}]}
"price" è il prezzo a persona per un adulto, numero senza simboli.`;
    const r = await AI.grounded(prompt, 'Sei una guida esperta che prepara itinerari. Rispondi in italiano, con informazioni concrete e verificabili.');
    const j = AI.parseJSON(r.text);
    const list = (j.activities || []).map(a => ({...a, price:num(a.price), durMin:num(a.durMin) || 120, when:WHEN[a.when] ? a.when : 'qualsiasi'}));
    return {list, sources:r.sources, noweb:r.noweb};
  },
  prefill(text){ S.ui.prefill = text; save(); },
};

// ---------- chat ----------
function md(s){
  s = esc(s);
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
       .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener">link ↗</a>')
       .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\W)\*(?!\s)(.+?)\*(?=\W|$)/g, '$1<i>$2</i>');
  const out = []; let list = null;
  for (const line of s.split('\n')) {
    const li = /^\s*(?:[-*•]|\d+[.)])\s+(.*)/.exec(line);
    if (li) { if (!list) { list = []; } list.push(`<li>${li[1]}</li>`); continue; }
    if (list) { out.push(`<ul>${list.join('')}</ul>`); list = null; }
    const h = /^#{1,4}\s+(.*)/.exec(line);
    if (h) out.push(`<p><b>${h[1]}</b></p>`); else if (line.trim()) out.push(`<p>${line}</p>`);
  }
  if (list) out.push(`<ul>${list.join('')}</ul>`);
  return out.join('');
}
const chatLog = () => { const t = trip(); return t ? (t.chat || (t.chat = [])) : (S.freeChat || (S.freeChat = [])); };
let busy = false, status = '', undoSnap = null;
V.chat = () => {
  const t = trip(), log = chatLog();
  const sugg = t ? [`Il mio itinerario sta in piedi? Controlla orari e costi`, `Cosa posso fare a ${t.to || 'destinazione'} ${+t.children ? 'con i bambini' : ''}?`, `Trova il modo più economico per arrivare a ${t.to || 'destinazione'}`, `Riempi le giornate libere con attività adatte a noi`]
    : [`Trova il modo più economico per andare da ${S.settings.home} a Bergamo a fine dicembre`, 'Progetta un viaggio di 5 giorni in Giappone con budget medio', 'Dove posso andare per un weekend lungo spendendo poco?'];
  $('#view').innerHTML = `
    <div class="row" style="margin-bottom:8px"><h1 class="ttl" style="margin:0">Assistente</h1><span class="sp"></span>${log.length ? '<button class="btn sm ghost" data-act="chatClear">Nuova chat</button>' : ''}</div>
    ${!AI.ready() ? `<div class="card"><p style="margin-top:0">Per parlare con l’assistente serve la tua chiave Gemini (gratuita). L’assistente può cercare prezzi sul web, aggiungere tratte, alloggi e attività al viaggio e sistemare le giornate.</p><button class="btn teal" data-act="settings">Collega Gemini</button></div>` : ''}
    <p class="sub" style="margin:0 0 10px">${t ? `Lavora sul viaggio «${esc(t.name)}».` : 'Nessun viaggio aperto: se serve, l’assistente ne crea uno.'} Le modifiche che fa si possono annullare.</p>
    <div class="chat" id="msgs">${log.map(m => m.role === 'user' ? `<div class="bub me">${esc(m.text)}</div>` : m.role === 'model' ? `<div class="bub ai">${md(m.text)}</div>` : `<div class="bub sys">${esc(m.text)}${m.undo && undoSnap && undoSnap.at === m.undo ? ' <button class="btn sm" data-act="undo">Annulla modifiche</button>' : ''}</div>`).join('')}
    ${busy ? `<div class="bub ai"><span class="spin" style="width:14px;height:14px;vertical-align:-2px"></span> <span id="stat">${esc(status || 'Ci penso')}</span><span class="dots"></span></div>` : ''}</div>
    ${!log.length && !busy ? `<div class="sugg">${sugg.map(s => `<button data-act="sugg">${esc(s)}</button>`).join('')}</div>` : ''}`;
  $('#dock').innerHTML = `<div class="composer"><form class="in" id="cf"><textarea id="ci" rows="1" placeholder="Scrivi all’assistente…" aria-label="Messaggio"></textarea><button class="btn pri" ${busy ? 'disabled' : ''} aria-label="Invia"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></form></div>`;
  const ci = $('#ci'); if (S.ui.prefill) { ci.value = S.ui.prefill; S.ui.prefill = ''; save(); }
  const grow = () => { ci.style.height = 'auto'; ci.style.height = Math.min(140, ci.scrollHeight) + 'px'; }; ci.oninput = grow; grow();
  ci.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer:fine)').matches) { e.preventDefault(); $('#cf').requestSubmit(); } };
  $('#cf').onsubmit = e => { e.preventDefault(); const v = ci.value.trim(); if (v && !busy) { ci.value = ''; send(v); } };
  setTimeout(() => window.scrollTo(0, document.body.scrollHeight), 30);
};
ACT.sugg = b => send(b.textContent);
ACT.chatClear = () => { const t = trip(); if (t) t.chat = []; else S.freeChat = []; save(); render(); };
ACT.undo = () => { if (!undoSnap) return; S.trips = undoSnap.trips; S.cur = undoSnap.cur; const log = chatLog(); log.push({role:'sys', text:'Modifiche annullate.'}); undoSnap = null; save(); render(); };
function setStatus(s){ status = s; const el = $('#stat'); if (el) el.textContent = s; }

function tripSummary(t){
  if (!t) return 'Nessun viaggio aperto.';
  const days = tripDays(t);
  return JSON.stringify({nome:t.name, da:t.from, a:t.to, inizio:t.start, fine:t.end, adulti:t.adults, bambini:t.children, eta_bambini:t.kidsAges, interessi:t.interests, valuta:cur(t),
    tratte:t.legs.map(l => ({id:l.id, modo:l.mode, da:l.from, codice_da:l.fromCode, a:l.to, codice_a:l.toCode, data:l.date, partenza:l.dep, arrivo:l.arr, data_arrivo:l.arrDate, vettore:l.carrier, prezzo:l.price, prenotato:!!l.booked})),
    alloggi:t.stays.map(x => ({id:x.id, nome:x.name, luogo:x.place, checkin:x.checkin, checkout:x.checkout, prezzo:x.price, prenotato:!!x.booked})),
    giornate:days.map(d => ({giorno:d, luogo:dayCity(t, d), elementi:t.items.filter(i => i.date === d).map(i => ({id:i.id, titolo:i.title, tipo:i.kind, ora:i.time || null, durata_min:i.dur, prezzo:i.price, a_persona:!!i.pp, prenotato:!!i.booked})), avvisi:dayWarnings(t, d).map(w => w.msg)})),
    totale:Math.round(costs(t).tot)});
}
function ensureTrip(o = {}){
  let t = trip(); if (t) return t;
  const free = S.freeChat || []; t = newTrip(o); t.chat = free; S.freeChat = []; return t;
}
const P = (type, description, extra = {}) => ({type, description, ...extra});
const TOOLS = [
  {name:'leggi_viaggio', description:'Legge lo stato aggiornato del viaggio aperto (tratte, alloggi, giornate con id, avvisi).'},
  {name:'cerca_web', description:'Cerca informazioni aggiornate sul web (prezzi, orari, aperture, consigli). Restituisce una risposta con le fonti.', parameters:{type:'object', properties:{domanda:P('string', 'cosa cercare, in modo preciso')}, required:['domanda']}},
  {name:'cerca_percorsi', description:'Confronta le combinazioni più convenienti di aerei, treni, bus e traghetti tra due luoghi, con aeroporti alternativi e prezzi dal web. Lento (fino a un minuto).', parameters:{type:'object', properties:{da:P('string', 'partenza'), a:P('string', 'destinazione'), data:P('string', 'AAAA-MM-GG'), ritorno:P('string', 'AAAA-MM-GG, facoltativo'), note:P('string', 'richieste particolari')}, required:['da', 'a', 'data']}},
  {name:'cerca_attivita', description:'Cerca attività prenotabili (GetYourGuide, Viator, Tiqets, siti ufficiali) in un luogo, con durata e prezzo.', parameters:{type:'object', properties:{luogo:P('string', 'città o zona'), interessi:P('string', 'cosa interessa')}, required:['luogo']}},
  {name:'aggiorna_viaggio', description:'Crea il viaggio se non esiste o ne cambia i dati generali.', parameters:{type:'object', properties:{nome:P('string', ''), da:P('string', ''), a:P('string', 'destinazione principale'), inizio:P('string', 'AAAA-MM-GG'), fine:P('string', 'AAAA-MM-GG'), adulti:P('integer', ''), bambini:P('integer', ''), eta_bambini:P('string', 'es. 11, 12'), interessi:P('string', '')}}},
  {name:'aggiungi_tratta', description:'Aggiunge una tratta (volo, treno, bus…) al viaggio.', parameters:{type:'object', properties:{modo:P('string', 'mezzo', {enum:Object.keys(MODES)}), da:P('string', ''), codice_da:P('string', 'IATA se volo'), a:P('string', ''), codice_a:P('string', ''), data:P('string', 'AAAA-MM-GG'), partenza:P('string', 'HH:MM'), arrivo:P('string', 'HH:MM'), data_arrivo:P('string', 'AAAA-MM-GG se diversa'), vettore:P('string', ''), prezzo:P('number', 'totale per tutti'), link:P('string', ''), note:P('string', '')}, required:['modo', 'da', 'a', 'data']}},
  {name:'aggiungi_alloggio', description:'Aggiunge un alloggio.', parameters:{type:'object', properties:{nome:P('string', ''), luogo:P('string', ''), checkin:P('string', 'AAAA-MM-GG'), checkout:P('string', 'AAAA-MM-GG'), prezzo:P('number', 'totale'), link:P('string', ''), note:P('string', '')}, required:['nome', 'checkin', 'checkout']}},
  {name:'aggiungi_attivita', description:'Aggiunge un\'attività, un pasto, una pausa o un trasferimento a un giorno. Senza ora, la app la sistema da sola con sistema_giornata.', parameters:{type:'object', properties:{giorno:P('string', 'AAAA-MM-GG'), ora:P('string', 'HH:MM, facoltativa'), durata_min:P('integer', ''), titolo:P('string', ''), tipo:P('string', '', {enum:Object.keys(KINDS)}), momento:P('string', '', {enum:Object.keys(WHEN)}), prezzo:P('number', ''), a_persona:P('boolean', 'true se il prezzo è a persona'), fornitore:P('string', ''), link:P('string', ''), luogo:P('string', ''), note:P('string', '')}, required:['giorno', 'titolo']}},
  {name:'modifica_elemento', description:'Modifica una tratta, un alloggio o un elemento di una giornata, indicato con il suo id. Passa solo i campi da cambiare.', parameters:{type:'object', properties:{id:P('string', ''), titolo:P('string', ''), giorno:P('string', 'AAAA-MM-GG'), ora:P('string', 'HH:MM, vuota per togliere l\'orario'), durata_min:P('integer', ''), prezzo:P('number', ''), link:P('string', ''), note:P('string', ''), prenotato:P('boolean', '')}, required:['id']}},
  {name:'rimuovi_elemento', description:'Rimuove una tratta, un alloggio o un elemento di una giornata.', parameters:{type:'object', properties:{id:P('string', '')}, required:['id']}},
  {name:'sistema_giornata', description:'Mette in orario gli elementi senza ora di un giorno, rispettando trasporti e margini, e aggiunge pranzo e cena se mancano.', parameters:{type:'object', properties:{giorno:P('string', 'AAAA-MM-GG'), pasti:P('boolean', 'aggiungi pranzo e cena (default sì)')}, required:['giorno']}},
];
const STAT = {leggi_viaggio:'Rileggo il viaggio', cerca_web:'Cerco sul web', cerca_percorsi:'Confronto voli, treni e bus (può volerci un minuto)', cerca_attivita:'Cerco attività', aggiorna_viaggio:'Aggiorno il viaggio', aggiungi_tratta:'Aggiungo la tratta', aggiungi_alloggio:'Aggiungo l’alloggio', aggiungi_attivita:'Aggiungo all’itinerario', modifica_elemento:'Modifico', rimuovi_elemento:'Rimuovo', sistema_giornata:'Sistemo la giornata'};
let changed = 0;
const RUN = {
  leggi_viaggio: () => JSON.parse(tripSummary(trip()) === 'Nessun viaggio aperto.' ? '{"viaggio":null}' : tripSummary(trip())),
  async cerca_web({domanda}){ const r = await AI.grounded(domanda + `\n(Oggi è ${today()}. Rispondi in modo conciso con dati concreti e prezzi.)`, 'Rispondi in italiano.'); return {risposta:r.text, fonti:r.sources.slice(0, 6).map(s => s.title + ' ' + s.uri)}; },
  async cerca_percorsi({da, a, data, ritorno, note}){
    const t = trip(); const q = {from:da, to:a, date:data, ret:ritorno || '', adults:t?.adults || 1, children:t?.children || 0, ages:t?.kidsAges || '', flex:'0', modes:['volo', 'treno', 'bus', 'traghetto'], prio:'costo', radius:250, notes:note || ''};
    try { const [gf, gt] = await Promise.all([geocode(da), geocode(a)]); q.res = {fromAp:nearAirports(gf, S.settings.homeRadius, 6), toAp:nearAirports(gt, 250, 8)}; } catch(e) {}
    const r = await AI.routes(q);
    S.search = {...q, res:{...(q.res || {}), status:'ok', gf:{name:da}, gt:{name:a}, fromAp:q.res?.fromAp || [], toAp:q.res?.toAp || [], oSel:q.res?.fromAp?.[0]?.iata, ai:{status:'ok', ...r}}}; save();
    return {soluzioni:r.solutions, consigli:r.tips, nota:'Le soluzioni sono visibili anche nella scheda Cerca.'};
  },
  async cerca_attivita({luogo, interessi}){ const t = trip() || {adults:1, children:0}; const r = await AI.activities({city:luogo, interests:interessi || '', t, day:S.ui.day}); if (trip()) { trip().actRes = {status:'ok', city:luogo, interests:interessi || '', ...r}; save(); } return {attivita:r.list}; },
  aggiorna_viaggio(o){ const map = {nome:'name', da:'from', a:'to', inizio:'start', fine:'end', adulti:'adults', bambini:'children', eta_bambini:'kidsAges', interessi:'interests'}; const v = {}; for (const [k, f] of Object.entries(map)) if (o[k] != null && o[k] !== '') v[f] = o[k]; const t = trip(); if (t) Object.assign(t, v); else ensureTrip(v); changed++; return {ok:true}; },
  aggiungi_tratta(o){ const t = ensureTrip({to:o.a, start:o.data}); const l = {id:uid(), mode:MODES[o.modo] ? o.modo : 'altro', from:o.da, fromCode:(o.codice_da || '').toUpperCase(), to:o.a, toCode:(o.codice_a || '').toUpperCase(), date:o.data, dep:o.partenza || '', arr:o.arrivo || '', arrDate:o.data_arrivo || '', carrier:o.vettore || '', price:o.prezzo ?? '', url:o.link || '', notes:o.note || ''}; t.legs.push(l); stretch(t, o.data); changed++; return {ok:true, id:l.id}; },
  aggiungi_alloggio(o){ const t = ensureTrip({start:o.checkin, end:o.checkout}); const x = {id:uid(), name:o.nome, place:o.luogo || t.to, checkin:o.checkin, checkout:o.checkout, inTime:'15:00', outTime:'11:00', price:o.prezzo ?? '', url:o.link || '', notes:o.note || ''}; t.stays.push(x); stretch(t, o.checkin); stretch(t, o.checkout); changed++; return {ok:true, id:x.id}; },
  aggiungi_attivita(o){ const t = ensureTrip({start:o.giorno}); const it = {id:uid(), date:o.giorno, time:o.ora || '', dur:o.durata_min || 90, title:o.titolo, kind:KINDS[o.tipo] ? o.tipo : 'attivita', when:WHEN[o.momento] ? o.momento : 'qualsiasi', price:o.prezzo ?? '', pp:o.a_persona ?? true, provider:o.fornitore || '', url:o.link || '', place:o.luogo || '', notes:o.note || ''}; t.items.push(it); stretch(t, o.giorno); changed++; return {ok:true, id:it.id}; },
  modifica_elemento(o){ const t = trip(); if (!t) return {errore:'nessun viaggio'}; const x = t.legs.find(y => y.id === o.id) || t.stays.find(y => y.id === o.id) || t.items.find(y => y.id === o.id); if (!x) return {errore:'id non trovato'};
    const isItem = t.items.includes(x), isLeg = t.legs.includes(x);
    if (o.titolo != null) x[isItem ? 'title' : isLeg ? 'carrier' : 'name'] = o.titolo;
    if (o.giorno) { if (isItem) x.date = o.giorno; else if (isLeg) x.date = o.giorno; }
    if (o.ora != null) { if (isItem) x.time = o.ora; else if (isLeg) x.dep = o.ora; }
    if (o.durata_min != null && isItem) x.dur = o.durata_min;
    if (o.prezzo != null) x.price = o.prezzo; if (o.link != null) x.url = o.link; if (o.note != null) x.notes = o.note; if (o.prenotato != null) x.booked = o.prenotato;
    changed++; return {ok:true}; },
  rimuovi_elemento({id}){ const t = trip(); if (!t) return {errore:'nessun viaggio'}; const n = t.legs.length + t.stays.length + t.items.length; t.legs = t.legs.filter(x => x.id !== id); t.stays = t.stays.filter(x => x.id !== id); t.items = t.items.filter(x => x.id !== id); if (n === t.legs.length + t.stays.length + t.items.length) return {errore:'id non trovato'}; changed++; return {ok:true}; },
  sistema_giornata({giorno, pasti}){ const t = trip(); if (!t) return {errore:'nessun viaggio'}; const r = autoPlan(t, giorno, pasti !== false); changed++; return {sistemati:r.ok, non_entrano:r.ko, giornata:t.items.filter(i => i.date === giorno).map(i => ({titolo:i.title, ora:i.time}))}; },
};
function sysPrompt(){
  const t = trip();
  return `Sei Rotta, un assistente che progetta viaggi su misura con un occhio attento ai costi. Rispondi in italiano, in modo diretto e pratico, con frasi brevi ed elenchi quando aiutano.
Oggi è ${today()} (${fDay(today(), {weekday:'long'})}). L'utente di solito parte da ${S.settings.home}. Valuta preferita: ${cur(t)}.
Cosa sai fare:
- trovare le combinazioni più convenienti con qualsiasi mezzo (strumento cerca_percorsi), anche atterrando in aeroporti alternativi e proseguendo in treno o bus;
- cercare attività su GetYourGuide, Viator e simili (cerca_attivita) e informazioni aggiornate (cerca_web);
- costruire e modificare l'itinerario con gli strumenti aggiungi_*, modifica_elemento, rimuovi_elemento, sistema_giornata.
Regole:
- Per prezzi, orari e aperture usa sempre gli strumenti di ricerca, mai la memoria. Indica che i prezzi vanno verificati prima di prenotare.
- Quando costruisci le giornate considera: margini prima dei voli (circa 2 ore e mezza tra trasferimento e controlli) e dopo l'arrivo (circa un'ora e mezza), jet lag il primo giorno, pause pranzo, ritmo più lento con i bambini, giorni di chiusura dei musei, distanze tra le attività.
- Modifica il viaggio quando l'utente lo chiede o approva una proposta. Se la richiesta è chiara («aggiungi», «organizza», «riempi») procedi senza chiedere conferma: l'utente può annullare.
- Dopo aver modificato, riassumi in poche righe cosa hai cambiato e il nuovo totale.
- Se mancano dati essenziali (date, numero di persone) chiedili in una frase.

Viaggio aperto (JSON):
${tripSummary(t)}`;
}
async function send(text){
  if (!AI.ready()) { toast('Collega prima Gemini.'); return ACT.settings(); }
  const log = chatLog(); log.push({role:'user', text}); busy = true; status = 'Ci penso'; changed = 0;
  const snap = {trips:JSON.parse(JSON.stringify(S.trips)), cur:S.cur, at:Date.now()};
  save(); render();
  const hist = log.filter(m => m.role === 'user' || m.role === 'model').slice(-16).map(m => ({role:m.role, parts:[{text:m.text}]}));
  const contents = hist; let reply = '', err = '';
  try {
    for (let step = 0; step < 10; step++) {
      const j = await AI.gen({systemInstruction:{parts:[{text:sysPrompt()}]}, contents, tools:[{functionDeclarations:TOOLS}], generationConfig:{temperature:.5, maxOutputTokens:8192}});
      const parts = j.candidates?.[0]?.content?.parts || [];
      contents.push({role:'model', parts:parts.length ? parts : [{text:''}]});
      const txt = parts.filter(p => p.text && !p.thought).map(p => p.text).join('');
      if (txt) reply += (reply ? '\n\n' : '') + txt;
      const calls = parts.filter(p => p.functionCall);
      if (!calls.length) break;
      const resp = [];
      for (const p of calls) {
        const {name, args} = p.functionCall; setStatus(STAT[name] || 'Lavoro');
        let out; try { out = RUN[name] ? await RUN[name](args || {}) : {errore:'strumento sconosciuto'}; } catch(e) { out = {errore:AI.errText(e)}; }
        resp.push({functionResponse:{name, response:(out && typeof out === 'object' && !Array.isArray(out)) ? out : {risultato:out}}});
      }
      save(); contents.push({role:'user', parts:resp});
    }
  } catch(e) { err = AI.errText(e); }
  busy = false;
  const L = chatLog();
  if (L !== log) for (const m of log) if (!L.includes(m)) L.push(m);
  if (reply) L.push({role:'model', text:reply});
  if (err) L.push({role:'sys', text:err});
  if (changed) { undoSnap = snap; L.push({role:'sys', text:`L’assistente ha modificato il viaggio (${changed} ${changed === 1 ? 'modifica' : 'modifiche'}).`, undo:snap.at}); }
  save(); if (S.ui.view === 'chat') render(); else toast('L’assistente ha risposto.');
}

// ---------- avvio ----------
if (!S.trips.length && S.ui.view === 'viaggio') S.ui.view = 'cerca';
render();
