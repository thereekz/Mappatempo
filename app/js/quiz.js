// Quiz: «Che anno è?» (guardi i confini e indovini l'anno) e «Indovina lo Stato» (riconosci lo Stato evidenziato),
// più una sfida del giorno: 5 domande uguali per tutti, generate dalla data con un generatore pseudo-casuale.
// Le domande usano solo CShapes-Europe (1816–1885) e CShapes 2.0 (1886–2019), le fonti con date precise.
// Usa le variabili e funzioni globali dello script principale (map, $, year, setYear, stopAnim, toast, fmtYear,
// labelInfo, lineW, applyLayerToggles, applyWdToggles, writeState, REDUCED, CMP, TOUR, DATA, CS_START, EMPTY).
(function () {
  const Q = { active: false, hideYear: false };
  window.QUIZ = Q;
  const DAILY_KEY = 'atlante.quizGiorno', STREAK_KEY = 'atlante.quizSerie';
  const FIRST = 1816, LAST = 2019, N_DAILY = 5, N_TRAIN = 10;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const card = () => $('quizCard');

  // ---------- generatore pseudo-casuale con seme (stesse domande per tutti nello stesso giorno) ----------
  function rng(seed) {
    return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function seedOf(str) { let h = 2166136261; for (const ch of str) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; }
  const pad = n => String(n).padStart(2, '0');
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const dayTxt = k => { const [y, m, d] = k.split('-'); return `${+d}/${+m}/${y}`; };
  const pickOne = (arr, rand) => arr[Math.floor(rand() * arr.length)];
  function shuffle(a, rand) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // ---------- dati ----------
  const infoCache = new WeakMap();
  const info = f => { if (!infoCache.has(f)) infoCache.set(f, labelInfo(f.geometry) || { pt: [0, 0], km2: 0 }); return infoCache.get(f); };
  const famOf = y => y < CS_START ? DATA.ce : DATA.cs;
  // solo Stati indipendenti a quella data: le colonie in CShapes hanno spesso il nome dello Stato nato dopo
  const active = (fc, y) => fc.features.filter(f => f.properties.s <= y && f.properties.e > y && !f.properties.dep);
  const dist = (a, b) => { const k = Math.cos((a[1] + b[1]) / 2 * Math.PI / 180); return Math.hypot((a[0] - b[0]) * k, a[1] - b[1]); };
  // periodo di esistenza di uno Stato con quel nome (tutte le sue versioni nella stessa fonte)
  const spanCache = new Map();
  function lifeSpan(fc, n) {
    const key = (fc === DATA.ce ? 'ce|' : 'cs|') + n;
    if (!spanCache.has(key)) {
      let s = Infinity, e = -Infinity;
      for (const f of fc.features) if (f.properties.n === n && !f.properties.dep) { s = Math.min(s, f.properties.s); e = Math.max(e, f.properties.e); }
      spanCache.set(key, [s, e]);
    }
    return spanCache.get(key);
  }

  // aree per «Che anno è?»: l'Europa ha date precise dal 1816, il resto del mondo dal 1886
  const REGIONS = [
    { n: 'Europa', c: [15, 50], z: 3.1, from: 1816, w: 4 },
    { n: 'Europa orientale e Medio Oriente', c: [36, 42], z: 3.2, from: 1886, w: 2 },
    { n: 'Africa', c: [18, 3], z: 2.4, from: 1886, w: 2 },
    { n: 'Asia', c: [95, 30], z: 2.3, from: 1886, w: 1 }
  ];
  function yearQuestion(rand) {
    const tot = REGIONS.reduce((a, r) => a + r.w, 0); let x = rand() * tot, reg = REGIONS[0];
    for (const r of REGIONS) { if ((x -= r.w) < 0) { reg = r; break; } }
    const y = Math.floor(reg.from + rand() * (LAST - reg.from + 1)) + 0.5;
    return { kind: 'anno', y, reg };
  }
  function stateQuestion(rand) {
    for (let tries = 0; tries < 60; tries++) {
      const y = Math.floor(FIRST + rand() * (LAST - FIRST + 1)) + 0.5;
      const act = active(famOf(y), y);
      const big = act.filter(f => info(f).km2 >= 40000);
      if (!big.length) continue;
      const ans = pickOne(big, rand), ap = info(ans).pt, n = ans.properties.n;
      // le alternative sono gli Stati vicini: così non basta sapere in che continente si è
      const near = act.filter(f => f.properties.n !== n && info(f).km2 >= 3000).sort((a, b) => dist(ap, info(a).pt) - dist(ap, info(b).pt));
      const names = [];
      for (const f of near) { if (!names.includes(f.properties.n)) names.push(f.properties.n); if (names.length === 3) break; }
      if (names.length < 3) continue;
      return { kind: 'stato', y, f: ans, answer: n, opts: shuffle([n, ...names], rand) };
    }
    return yearQuestion(rand);
  }
  function makeGame(mode) {
    const daily = mode === 'giorno', key = dayKey();
    const rand = rng(daily ? seedOf('mappatempo|' + key) : (Date.now() ^ (Math.random() * 1e9)) >>> 0);
    const qs = [];
    const n = daily ? N_DAILY : N_TRAIN;
    for (let i = 0; i < n; i++) {
      const kind = daily ? (i % 2 ? 'anno' : 'stato') : mode;
      qs.push(kind === 'anno' ? yearQuestion(rand) : stateQuestion(rand));
    }
    return { mode, daily, key, qs, i: 0, pts: [], answered: false };
  }
  const yearPts = d => d <= 1 ? 100 : Math.max(0, Math.round(100 * (1 - (d - 1) / 30)));
  const mark = p => p >= 80 ? '🟩' : p >= 40 ? '🟨' : '🟥';

  // ---------- mappa: Stato evidenziato, nomi nascosti ----------
  const LBL = ['hb-label', 'ce-label', 'cs-label', 'ne-label'];
  let lblOpacity = null;
  function ensureLayers() {
    if (map.getSource('qz')) return;
    map.addSource('qz', { type: 'geojson', data: EMPTY });
    map.addLayer({ id: 'qz-fill', type: 'fill', source: 'qz', paint: { 'fill-color': '#ffd34d', 'fill-opacity': 0.55 } });
    map.addLayer({ id: 'qz-line', type: 'line', source: 'qz', layout: { 'line-join': 'round' },
      paint: { 'line-color': '#fff1b8', 'line-width': lineW(1.8, 4.5) } });
    lblOpacity = map.getPaintProperty('cs-label', 'text-opacity');
  }
  function setNames(on) { for (const id of LBL) if (map.getLayer(id)) map.setPaintProperty(id, 'text-opacity', on ? lblOpacity : 0); }
  function showQuestion(q) {
    ensureLayers();
    if (q.kind === 'stato') {
      map.getSource('qz').setData({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: q.f.geometry, properties: {} }] });
      setNames(false);
      const inf = info(q.f), z = Math.max(1.6, Math.min(5.5, 7.6 - 0.8 * Math.log10(inf.km2 + 1)));
      map.flyTo({ center: inf.pt, zoom: z, pitch: 0, bearing: 0, duration: REDUCED ? 0 : 1800, essential: true });
    } else {
      map.getSource('qz').setData(EMPTY);
      setNames(true);
      map.flyTo({ center: q.reg.c, zoom: q.reg.z, pitch: 0, bearing: 0, duration: REDUCED ? 0 : 1800, essential: true });
    }
    setYear(q.y);
  }

  // ---------- scheda ----------
  function head(g) {
    const tot = g.pts.reduce((a, b) => a + b, 0);
    return `<div class="tcTop"><span class="tcTour">${g.daily ? 'Sfida del ' + esc(dayTxt(g.key)) : g.mode === 'anno' ? 'Che anno è?' : 'Indovina lo Stato'}</span>
      <span class="tcNum">${Math.min(g.i + 1, g.qs.length)} / ${g.qs.length} · ${tot} punti</span>
      <button class="icoBtn" id="qzClose" title="Esci dal quiz (Esc)" aria-label="Esci dal quiz">✕</button></div>`;
  }
  function renderMenu() {
    const done = loadDaily();
    const st = loadStreak();
    card().innerHTML = `
      <div class="tcTop"><span class="tcTour">Quiz</span><button class="icoBtn" id="qzClose" title="Esci dal quiz (Esc)" aria-label="Esci dal quiz">✕</button></div>
      <h2 class="tcTitle">Mettiti alla prova</h2>
      <button class="qzBig" data-m="giorno"><b>Sfida del giorno</b><span>${done ? `fatta: ${done.pts.reduce((a, b) => a + b, 0)} / ${N_DAILY * 100} ${done.pts.map(mark).join('')} · rivedi e condividi` : `${N_DAILY} domande, uguali per tutti oggi`}${st.n > 1 ? ` · serie di ${st.n} giorni` : ''}</span></button>
      <button class="qzBig" data-m="anno"><b>Che anno è?</b><span>guarda i confini e indovina l'anno, dal 1816 al 2019</span></button>
      <button class="qzBig" data-m="stato"><b>Indovina lo Stato</b><span>riconosci lo Stato evidenziato in giallo</span></button>
      <div class="cmpNote">Le domande nascono dai confini di CShapes (1816–2019). Durante il quiz puoi spostare e ingrandire la mappa.</div>`;
    card().querySelectorAll('.qzBig').forEach(b => b.onclick = () => startGame(b.dataset.m));
    $('qzClose').onclick = Q.exit;
  }
  function renderQuestion() {
    const g = Q.game, q = g.qs[g.i];
    let body;
    if (q.kind === 'anno') {
      const mid = Math.round((q.reg.from + LAST) / 2);
      body = `<h2 class="tcTitle">Che anno è?</h2>
        <div class="tcYear">Area: ${esc(q.reg.n)} · tra il ${q.reg.from} e il ${LAST}</div>
        <div class="qzGuess"><output id="qzOut">${mid}</output>
          <input id="qzRange" type="range" min="${q.reg.from}" max="${LAST}" step="1" value="${mid}" aria-label="Il tuo anno">
          <div class="qzEnds"><span>${q.reg.from}</span><span>${LAST}</span></div></div>
        <div class="tcNav"><span class="cmpNote" style="margin:0">frecce ← → per regolare</span><button id="qzOk">Conferma</button></div>`;
    } else {
      body = `<h2 class="tcTitle">Quale Stato è evidenziato?</h2>
        <div class="tcYear">Anno ${esc(fmtYear(q.y))} · i nomi sulla mappa sono nascosti</div>
        <div class="qzOpts">${q.opts.map((o, k) => `<button data-k="${k}">${esc(o)}</button>`).join('')}</div>`;
    }
    card().innerHTML = head(g) + body + '<div id="qzFb" aria-live="polite"></div>';
    $('qzClose').onclick = Q.exit;
    if (q.kind === 'anno') {
      const r = $('qzRange');
      r.oninput = () => { $('qzOut').textContent = r.value; };
      $('qzOk').onclick = () => answer(+r.value);
      r.focus({ preventScroll: true });
    } else {
      card().querySelectorAll('.qzOpts button').forEach(b => b.onclick = () => answer(q.opts[+b.dataset.k]));
    }
    Q.hideYear = true;
    showQuestion(q);
  }
  function answer(v) {
    const g = Q.game, q = g.qs[g.i]; if (g.answered) return;
    g.answered = true; Q.hideYear = false;
    let pts, html;
    if (q.kind === 'anno') {
      const real = Math.floor(q.y), d = Math.abs(v - real);
      pts = yearPts(d);
      html = `<b>Era il ${real}.</b> Hai detto ${v}${d ? ` (${d} ${d === 1 ? 'anno' : 'anni'} di differenza)` : ''}: <b>${pts} punti</b>.${clue(q)}`;
      $('qzRange').disabled = true; $('qzOk').remove();
    } else {
      pts = v === q.answer ? 100 : 0;
      card().querySelectorAll('.qzOpts button').forEach(b => { const o = q.opts[+b.dataset.k]; b.disabled = true;
        b.classList.toggle('ok', o === q.answer); b.classList.toggle('no', o === v && o !== q.answer); });
      const [s, e] = lifeSpan(famOf(q.y), q.answer);
      html = `${pts ? '<b>Giusto!</b>' : `<b>No:</b> era <b>${esc(q.answer)}</b>.`} ${pts} punti.` +
        `<span class="qzClue">Stato indipendente con questo nome, nei dati: ${spanTxt2(s, e)}.</span>`;
      setNames(true);
    }
    g.pts.push(pts);
    const last = g.i === g.qs.length - 1;
    $('qzFb').innerHTML = `<div class="qzFb ${pts >= 80 ? 'good' : pts >= 40 ? 'mid' : 'bad'}">${html}</div>
      <div class="tcNav"><span class="tcDots">${g.qs.map((_, k) => `<i class="${k < g.pts.length ? 'on' : ''}"></i>`).join('')}</span>
      <button id="qzNext">${last ? 'Vedi il risultato' : 'Avanti →'}</button></div>`;
    card().querySelector('.tcNum').textContent = `${g.i + 1} / ${g.qs.length} · ${g.pts.reduce((a, b) => a + b, 0)} punti`;
    $('qzNext').onclick = next; $('qzNext').focus({ preventScroll: true });
    if (last && g.daily) saveDaily(g);
  }
  // indizio dopo «Che anno è?»: lo Stato visibile con la vita più breve aiuta a datare la mappa
  function clue(q) {
    const fc = famOf(q.y), b = map.getBounds();
    let best = null;
    for (const f of active(fc, q.y)) {
      const inf = info(f); if (inf.km2 < 20000) continue;
      const [x, y] = inf.pt; if (x < b.getWest() || x > b.getEast() || y < b.getSouth() || y > b.getNorth()) continue;
      const [s, e] = lifeSpan(fc, f.properties.n), len = Math.min(e, LAST + 1) - s;
      if (s > FIRST && (!best || len < best.len)) best = { n: f.properties.n, s, e, len };
    }
    return best ? `<span class="qzClue">Indizio: ${esc(best.n)}, Stato indipendente nei dati ${spanTxt2(best.s, best.e)}.</span>` : '';
  }
  // CShapes-Europe si ferma al 1885 e CShapes 2.0 parte dal 1886: chi arriva a quei limiti «continua»
  function spanTxt2(s, e) {
    const from = s <= FIRST ? "dall'inizio dei dati (1816)" : s === CS_START ? "dall'inizio dei dati (1886)" : 'dal ' + fmtYear(s);
    const to = e > LAST ? 'a oggi' : e >= CS_START - 0.01 && e <= CS_START ? 'fino al 1885 (fine dei dati europei)' : 'al ' + fmtYear(e);
    return `${from} ${to}`;
  }
  function next() {
    const g = Q.game;
    if (g.i < g.qs.length - 1) { g.i++; g.answered = false; renderQuestion(); } else renderSummary();
  }
  function renderSummary() {
    const g = Q.game, tot = g.pts.reduce((a, b) => a + b, 0), max = g.qs.length * 100;
    map.getSource('qz') && map.getSource('qz').setData(EMPTY); setNames(true);
    const st = loadStreak();
    const rows = g.qs.map((q, k) => `<div class="cmpRow"><span>${mark(g.pts[k])} ${q.kind === 'anno' ? `Che anno è? · ${esc(q.reg.n)}, ${Math.floor(q.y)}` : `${esc(q.answer)} nel ${Math.floor(q.y)}`}</span><span>${g.pts[k]}</span></div>`).join('');
    card().innerHTML = `
      <div class="tcTop"><span class="tcTour">${g.daily ? 'Sfida del ' + esc(dayTxt(g.key)) : 'Risultato'}</span><button class="icoBtn" id="qzClose" title="Esci dal quiz (Esc)" aria-label="Esci dal quiz">✕</button></div>
      <h2 class="tcTitle">${tot} / ${max}</h2>
      <div class="tcYear">${g.pts.map(mark).join('')}${g.daily && st.n > 1 ? ` · serie di ${st.n} giorni` : ''}</div>
      <div style="margin-top:8px">${rows}</div>
      <div class="cmpActions tpWrap" style="margin-top:12px">
        ${g.daily ? '<button id="qzShare">Condividi il risultato</button>' : `<button id="qzAgain">Altre ${N_TRAIN} domande</button>`}
        <button id="qzMenu">Menu del quiz</button><button id="qzEnd">Esci</button></div>
      ${g.daily ? '<div class="cmpNote">Domani c\'è una nuova sfida.</div>' : ''}`;
    $('qzClose').onclick = $('qzEnd').onclick = Q.exit;
    $('qzMenu').onclick = renderMenu;
    if ($('qzAgain')) $('qzAgain').onclick = () => startGame(g.mode);
    if ($('qzShare')) $('qzShare').onclick = () => share(g);
  }
  async function share(g) {
    const tot = g.pts.reduce((a, b) => a + b, 0);
    const url = location.origin + location.pathname + '#quiz=giorno';
    const text = `Mappatempo · sfida del ${dayTxt(g.key)}\n${tot}/${g.qs.length * 100} ${g.pts.map(mark).join('')}`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ text, url }); return; }
      await navigator.clipboard.writeText(text + '\n' + url); toast('Risultato copiato: incollalo dove vuoi');
    } catch (err) { if (err && err.name !== 'AbortError') window.prompt('Copia questo testo:', text + '\n' + url); }
  }

  // ---------- risultato della sfida del giorno e serie di giorni ----------
  function loadDaily() {
    try { const d = JSON.parse(localStorage.getItem(DAILY_KEY)); return d && d.key === dayKey() && Array.isArray(d.pts) ? d : null; } catch (_) { return null; }
  }
  function loadStreak() {
    try {
      const s = JSON.parse(localStorage.getItem(STREAK_KEY)) || { last: '', n: 0 };
      const y = new Date(); y.setDate(y.getDate() - 1);
      return s.last === dayKey() || s.last === dayKey(y) ? s : { last: s.last, n: 0 };
    } catch (_) { return { last: '', n: 0 }; }
  }
  function saveDaily(g) {
    try {
      localStorage.setItem(DAILY_KEY, JSON.stringify({ key: g.key, pts: g.pts }));
      const s = loadStreak();
      if (s.last !== g.key) localStorage.setItem(STREAK_KEY, JSON.stringify({ last: g.key, n: s.n + 1 }));
    } catch (_) {}
  }

  // ---------- entrata e uscita ----------
  function enter() {
    if (Q.active) return;
    if (!window.DATA) return toast('I dati non sono ancora caricati, riprova tra un attimo');
    stopAnim();
    if (window.TOUR && TOUR.tour) TOUR.exit();
    if (window.CMP && CMP.active) CMP.close();
    if (!$('tourPanel').hidden) $('tourBtn').click();
    $('expMenu').classList.remove('open');
    document.querySelectorAll('.maplibregl-popup').forEach(p => p.remove());
    const c = map.getCenter();
    Q.prev = { y: year, c: [c.lng, c.lat], z: map.getZoom(), br: map.getBearing(), p: map.getPitch(),
      ly: ['lyBase', 'lyOhm2', 'lyOhm4', 'lyOhm6', 'lyCity', 'lyBattle'].map(id => $(id).checked) };
    // solo i confini principali: OHM, città e battaglie darebbero troppi indizi (o troppo pochi)
    $('lyBase').checked = true; for (const id of ['lyOhm2', 'lyOhm4', 'lyOhm6', 'lyCity', 'lyBattle']) $(id).checked = false;
    applyLayerToggles(); applyWdToggles();
    Q.active = true; document.body.classList.add('quizzing'); $('quizBtn').setAttribute('aria-pressed', 'true');
    card().hidden = false;
  }
  function startGame(mode) {
    if (mode === 'giorno') {
      const done = loadDaily();
      if (done) {   // già giocata oggi: si rivede il risultato
        const g = makeGame('giorno'); g.pts = done.pts; g.i = g.qs.length - 1; Q.game = g; return renderSummary();
      }
    }
    Q.game = makeGame(mode); renderQuestion();
  }
  Q.open = function (mode) {
    enter(); if (!Q.active) return;
    if (mode) startGame(mode); else renderMenu();
  };
  Q.exit = function () {
    if (!Q.active) return;
    Q.active = false; Q.hideYear = false; Q.game = null;
    document.body.classList.remove('quizzing'); $('quizBtn').setAttribute('aria-pressed', 'false');
    card().hidden = true; card().innerHTML = '';
    if (map.getSource('qz')) map.getSource('qz').setData(EMPTY);
    if (lblOpacity !== null) setNames(true);
    const p = Q.prev;
    if (p) {
      ['lyBase', 'lyOhm2', 'lyOhm4', 'lyOhm6', 'lyCity', 'lyBattle'].forEach((id, k) => { $(id).checked = p.ly[k]; });
      applyLayerToggles(); applyWdToggles();
      map.jumpTo({ center: p.c, zoom: p.z, bearing: p.br, pitch: p.p });
      setYear(p.y);
    }
    const h = new URLSearchParams(location.hash.slice(1));
    if (h.has('quiz')) { h.delete('quiz'); history.replaceState(null, '', '#' + h.toString().replace(/%2F/g, '/')); }
    writeState();
  };
  Q.init = function () {
    $('quizBtn').onclick = () => Q.active ? Q.exit() : Q.open();
    addEventListener('keydown', e => { if (Q.active && e.key === 'Escape') Q.exit(); });
  };
  // un link #quiz=giorno (o =anno, =stato) apre subito il quiz
  Q.boot = function () {
    const m = new URLSearchParams(location.hash.slice(1)).get('quiz');
    if (m) Q.open(['giorno', 'anno', 'stato'].includes(m) ? m : null);
  };
})();
