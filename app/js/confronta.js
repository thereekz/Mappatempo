// Confronto tra due date: mappa divisa da un cursore (a sinistra l'anno mostrato, a destra un secondo anno)
// e, tra il 1816 e il 2019, elenco dei territori passati da uno Stato all'altro nell'area inquadrata, esportabile in CSV.
// Usa le variabili e funzioni globali dello script principale (map, $, year, DATA, loadHb, hbSnapFor, makeLabels, lineW,
// fmtYear, parseYear, toast, CE_START, CS_START, NE_START, MAX_YEAR, HB_EU) solo quando viene chiamato.
(function () {
  const CMP = { active: false, yearB: null, frac: 0.5, mapB: null, result: null, busy: false, token: 0 };
  window.CMP = CMP;
  const EMPTY_FC = { type: 'FeatureCollection', features: [] };
  const MIN_KM2 = 300;        // sotto questa superficie le differenze sono quasi sempre dovute alla semplificazione dei contorni
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const nf = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 });

  // ---------- superfici sulla sfera (km²), come nelle librerie GIS ----------
  const R = 6371.0088, rad = d => d * Math.PI / 180;
  function ringKm2(r) {
    let a = 0; const n = r.length;
    if (n < 4) return 0;
    for (let i = 0; i < n; i++) {
      const p1 = r[i], p2 = r[(i + 1) % n], p3 = r[(i + 2) % n];
      a += (rad(p3[0]) - rad(p1[0])) * Math.sin(rad(p2[1]));
    }
    return Math.abs(a * R * R / 2);
  }
  const mpKm2 = mp => mp.reduce((s, poly) => s + poly.reduce((t, r, i) => t + (i ? -1 : 1) * ringKm2(r), 0), 0);
  const asMP = g => g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  function mpBox(mp) {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const poly of mp) for (const [x, y] of poly[0]) { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; }
    return b;
  }
  const touch = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
  const isActive = y => f => f.properties.s <= y && f.properties.e > y;

  // ---------- dati di una data qualsiasi (stesse fonti della mappa principale) ----------
  async function dataAt(y) {
    if (y >= NE_START) { const f = DATA.ne.features.filter(isActive(y)); return { fc: { type: 'FeatureCollection', features: f }, pts: makeLabels({ features: f }) }; }
    if (y >= CS_START) { const f = DATA.cs.features.filter(isActive(y)); return { fc: { type: 'FeatureCollection', features: f }, pts: makeLabels({ features: f }) }; }
    const feats = [], pts = [];
    const snap = hbSnapFor(y);
    if (snap !== null) {
      const d = await loadHb(snap, y >= CE_START && HB_EU.has(snap));
      feats.push(...d.fc.features); pts.push(...d.pts.features);
    }
    if (y >= CE_START) {   // CShapes-Europe sopra historical-basemaps, come nella mappa principale
      const f = DATA.ce.features.filter(isActive(y));
      feats.push(...f); pts.push(...makeLabels({ features: f }).features);
    }
    return { fc: { type: 'FeatureCollection', features: feats }, pts: { type: 'FeatureCollection', features: pts } };
  }

  // ---------- seconda mappa (solo confini, nessun controllo: segue la principale) ----------
  function createMapB() {
    const st = map.getStyle();
    const div = document.createElement('div'); div.id = 'mapB';
    $('map').after(div);
    const m = new maplibregl.Map({
      container: div, interactive: false, attributionControl: false,
      center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch(),
      style: { version: 8, projection: { type: 'globe' }, glyphs: st.glyphs,
        sky: { ...st.sky, 'atmosphere-blend': 0 }, light: st.light,
        sources: { bm: st.sources.bm }, layers: [st.layers.find(l => l.id === 'bm')] }
    });
    m.on('load', () => {
      m.addSource('b', { type: 'geojson', data: EMPTY_FC });
      m.addSource('b-pt', { type: 'geojson', data: EMPTY_FC });
      m.addLayer({ id: 'b-fill', type: 'fill', source: 'b', paint: { 'fill-color': ['to-color', ['get', 'c']],
        'fill-opacity': ['match', ['get', 'p'], 1, 0.26, 2, 0.36, 0.46] } });
      m.addLayer({ id: 'b-case', type: 'line', source: 'b', filter: ['>=', ['get', 'p'], 2], layout: { 'line-join': 'round' },
        paint: { 'line-color': '#0b1220', 'line-opacity': 0.55, 'line-blur': 0.6, 'line-width': lineW(1.6, 4.5) } });
      m.addLayer({ id: 'b-line3', type: 'line', source: 'b', filter: ['==', ['get', 'p'], 3], layout: { 'line-join': 'round' },
        paint: { 'line-color': '#fff8ea', 'line-opacity': 0.92, 'line-width': lineW(0.6, 2) } });
      m.addLayer({ id: 'b-line2', type: 'line', source: 'b', filter: ['==', ['get', 'p'], 2], layout: { 'line-join': 'round' },
        paint: { 'line-color': '#fff8ea', 'line-opacity': 0.8, 'line-dasharray': [4, 3], 'line-width': lineW(0.55, 1.7) } });
      m.addLayer({ id: 'b-line1', type: 'line', source: 'b', filter: ['==', ['get', 'p'], 1], layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#ffd9a0', 'line-opacity': 0.8, 'line-dasharray': [0.1, 2.6], 'line-width': lineW(1, 2.6) } });
      m.addLayer({ id: 'b-label', type: 'symbol', source: 'b-pt', layout: {
        'text-field': ['get', 'n'], 'text-font': ['Noto Sans Bold'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 1, ['*', ['get', 'ls'], 0.62], 4, ['get', 'ls'], 7, ['*', ['get', 'ls'], 1.35]],
        'text-transform': ['case', ['==', ['get', 'dep'], 1], 'none', 'uppercase'],
        'text-letter-spacing': ['case', ['==', ['get', 'dep'], 1], 0.02, 0.13], 'text-max-width': 8, 'text-line-height': 1.15,
        'symbol-sort-key': ['-', 0, ['get', 'a']], 'text-padding': 4 },
        paint: { 'text-color': ['case', ['==', ['get', 'dep'], 1], '#d9cfb8', '#fbf3e0'], 'text-halo-color': 'rgba(20,14,6,.85)', 'text-halo-width': 1.5, 'text-halo-blur': 0.5 } });
      showB();
    });
    return m;
  }
  const sync = () => {
    if (!CMP.mapB) return;
    CMP.mapB.jumpTo({ center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() });
    markStale();
  };
  async function showB() {
    const m = CMP.mapB; if (!m || !m.getSource('b')) return;
    const y = CMP.yearB, tok = ++CMP.token;
    try {
      const d = await dataAt(y);
      if (tok !== CMP.token || !CMP.mapB) return;
      m.getSource('b').setData(d.fc); m.getSource('b-pt').setData(d.pts);
    } catch (err) { toast('Dati non disponibili per il ' + fmtYear(y) + ': ' + err.message); }
  }

  // ---------- cursore ----------
  const divX = () => Math.round(map.getContainer().clientWidth * CMP.frac);
  CMP.divX = divX;
  function layout() {
    const x = divX();
    if ($('mapB')) $('mapB').style.clipPath = `inset(0 0 0 ${x}px)`;
    $('cmpDiv').style.left = x + 'px';
  }
  function labels() {
    $('cmpYA').textContent = fmtYear(year);
    $('cmpYB').textContent = fmtYear(CMP.yearB);
  }
  CMP.onYear = () => { if (CMP.active) { labels(); markStale(); } };

  // ---------- elenco dei cambiamenti ----------
  let ceBox = null;
  function viewBox() {
    const b = map.getBounds();
    let w = b.getWest(), e = b.getEast(), s = b.getSouth(), n = b.getNorth();
    if (e - w > 300 || map.getZoom() < 1.8) return [-180, -85, 180, 85];
    return [Math.max(-180, w), Math.max(-89, s), Math.min(180, e), Math.min(89, n)];
  }
  function markStale() {
    if (!CMP.active || !CMP.result) return;
    CMP.result = null;
    $('cmpList').innerHTML = '<div class="cmpNote">La vista o le date sono cambiate: premi <b>Elenco cambiamenti</b> per aggiornare.</div>';
    $('cmpCsv').disabled = true;
  }
  async function computeChanges(yA, yB) {
    const lo = Math.min(yA, yB), hi = Math.max(yA, yB);
    if (lo < CE_START || hi >= NE_START)
      return { err: "L'elenco dei cambiamenti si può calcolare solo tra il 1816 e il 2019 (dati CShapes, confrontabili tra loro). Fuori da questo periodo le fonti non sono confrontabili: il confronto resta solo visivo." };
    const famA = yA < CS_START ? 'ce' : 'cs', famB = yB < CS_START ? 'ce' : 'cs';
    let box = viewBox();
    const world = box[2] - box[0] >= 300;   // vista che comprende un polo o tutto il globo: si calcola sul mondo intero
    if (famA === 'ce' || famB === 'ce') {   // prima del 1886 i dati comparabili coprono solo l'Europa
      if (!ceBox) { ceBox = [Infinity, Infinity, -Infinity, -Infinity]; for (const f of DATA.ce.features) { const b = mpBox(asMP(f.geometry)); ceBox = [Math.min(ceBox[0], b[0]), Math.min(ceBox[1], b[1]), Math.max(ceBox[2], b[2]), Math.max(ceBox[3], b[3])]; } }
      box = [Math.max(box[0], ceBox[0]), Math.max(box[1], ceBox[1]), Math.min(box[2], ceBox[2]), Math.min(box[3], ceBox[3])];
      if (box[0] >= box[2] || box[1] >= box[3]) return { err: "Prima del 1886 l'elenco copre solo l'Europa (CShapes-Europe): inquadra l'Europa." };
    }
    const PC = window.polygonClipping;
    const boxPoly = [[[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]], [box[0], box[1]]]];
    const inBox = f => touch(mpBox(asMP(f.geometry)), box);
    const fa = DATA[famA].features.filter(f => isActive(yA)(f) && inBox(f));
    const fb = DATA[famB].features.filter(f => isActive(yB)(f) && inBox(f));
    // per nome: insiemi di poligoni nelle due date (stessa fonte e stessi poligoni = invariato, nessun calcolo)
    const byName = new Map();
    const add = (f, k) => { const n = f.properties.n; if (!byName.has(n)) byName.set(n, { n, A: [], B: [], c: f.properties.c }); byName.get(n)[k].push(f); };
    fa.forEach(f => add(f, 'A')); fb.forEach(f => add(f, 'B'));
    const clip = feats => {
      let g = [];
      for (const f of feats) {
        const mp = asMP(f.geometry), b = mpBox(mp);
        const inside = b[0] >= box[0] && b[1] >= box[1] && b[2] <= box[2] && b[3] <= box[3];
        const c = inside ? mp : PC.intersection(mp, boxPoly);
        g = g.length ? PC.union(g, c) : c;
      }
      return g;
    };
    const changed = [];
    for (const s of byName.values()) {
      const same = famA === famB && s.A.length === s.B.length && s.A.every(f => s.B.includes(f));
      if (same) continue;
      s.gA = clip(s.A); s.gB = clip(s.B);
      s.kA = mpKm2(s.gA); s.kB = mpKm2(s.gB);
      s.lost = s.gA.length && s.gB.length ? PC.difference(s.gA, s.gB) : s.gA;
      s.gain = s.gA.length && s.gB.length ? PC.difference(s.gB, s.gA) : s.gB;
      s.lostBox = s.lost.length ? mpBox(s.lost) : null; s.gainBox = s.gain.length ? mpBox(s.gain) : null;
      changed.push(s);
      await sleep(0);   // lascia respirare l'interfaccia
    }
    const transfers = [];
    for (const L of changed) {
      if (!L.lostBox) continue;
      for (const G of changed) {
        if (G === L || !G.gainBox || !touch(L.lostBox, G.gainBox)) continue;
        const k = mpKm2(PC.intersection(L.lost, G.gain));
        if (k >= MIN_KM2) transfers.push({ from: L.n, to: G.n, km2: k });
      }
      await sleep(0);
    }
    transfers.sort((a, b) => b.km2 - a.km2);
    const states = changed.map(s => {
      const d = s.kB - s.kA;
      const esito = !s.A.length ? 'compare' : !s.B.length ? 'scompare' : d > 0 ? 'si ingrandisce' : 'si riduce';
      return { n: s.n, c: s.c, kA: s.kA, kB: s.kB, d, esito };
    }).filter(s => s.esito === 'compare' || s.esito === 'scompare' ? Math.max(s.kA, s.kB) >= MIN_KM2 : Math.abs(s.d) >= Math.max(MIN_KM2, 0.003 * Math.max(s.kA, s.kB)))
      .sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
    const src = famA === famB ? (famA === 'cs' ? 'CShapes 2.0' : 'CShapes-Europe') : 'CShapes-Europe e CShapes 2.0';
    const where = !world ? "nell'area inquadrata" : famA === 'ce' || famB === 'ce' ? "in tutta l'area di CShapes-Europe (la vista comprende un polo o tutto il globo)" : "in tutto il mondo (la vista comprende un polo o tutto il globo)";
    return { yA, yB, box, transfers, states, src, where };
  }
  function renderList(r) {
    if (r.err) { $('cmpList').innerHTML = `<div class="cmpNote">${r.err}</div>`; return; }
    const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
    let h = `<div class="cmpHead">Dal ${fmtYear(r.yA)} al ${fmtYear(r.yB)}<span>${r.where} · ${r.src}</span></div>`;
    if (!r.transfers.length && !r.states.length) h += `<div class="cmpNote">Nessun cambiamento di confine ${r.where}.</div>`;
    if (r.transfers.length) {
      h += '<div class="cmpSec">Territori passati di mano</div>';
      h += r.transfers.slice(0, 60).map(t => `<div class="cmpRow"><span>${esc(t.from)} <b>→</b> ${esc(t.to)}</span><span>${nf.format(t.km2)} km²</span></div>`).join('');
      if (r.transfers.length > 60) h += `<div class="cmpNote">…e altri ${r.transfers.length - 60} (tutti nel CSV)</div>`;
    }
    if (r.states.length) {
      h += '<div class="cmpSec">Stati cambiati</div>';
      h += r.states.slice(0, 60).map(s => `<div class="cmpRow"><span><i style="background:${s.c}"></i>${esc(s.n)} <em>${s.esito}</em></span><span>${s.d > 0 ? '+' : s.d < 0 ? '−' : ''}${nf.format(Math.abs(s.d))} km²</span></div>`).join('');
    }
    h += `<div class="cmpNote">Superfici calcolate sui contorni semplificati della mappa, ${r.where.includes('polo') ? r.where : 'solo ' + r.where}: sono stime, arrotondate. Differenze sotto i 300 km² non sono mostrate.${r.where.includes('polo') ? " Per un'area precisa, avvicinati finché il polo esce dalla vista." : ''}</div>`;
    $('cmpList').innerHTML = h;
  }
  CMP.compute = async function () {
    if (CMP.busy) return;
    CMP.busy = true; $('cmpCsv').disabled = true;
    $('cmpList').innerHTML = '<div class="cmpNote">Calcolo i cambiamenti…</div>';
    const t0 = performance.now();
    try {
      const r = await computeChanges(year, CMP.yearB);
      if (!CMP.active) return;
      CMP.result = r.err ? null : r;
      renderList(r);
      $('cmpCsv').disabled = !CMP.result;
      console.info(`Confronto calcolato in ${Math.round(performance.now() - t0)} ms`);
    } catch (err) {
      $('cmpList').innerHTML = `<div class="cmpNote">Calcolo non riuscito (${err.message}). Prova ad avvicinarti all'area che ti interessa.</div>`;
    } finally { CMP.busy = false; }
  };
  CMP.csv = function () {
    const r = CMP.result; if (!r) return;
    const q = v => { const s = String(v); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const k = v => Math.round(v);
    const L = [
      ['Mappatempo - confronto tra due date'], ['Data iniziale', fmtYear(r.yA)], ['Data finale', fmtYear(r.yB)],
      ['Area (lon/lat)', r.box.map(v => v.toFixed(2)).join(' ')], ['Fonte', r.src + ' (ETH Zurigo, CC BY-NC-SA 4.0)'],
      ['Nota', 'superfici stimate sui contorni semplificati, solo nell\'area indicata; differenze sotto 300 km² escluse'], [],
      ['Territori passati di mano'], ['Da', 'A', 'km²'], ...r.transfers.map(t => [t.from, t.to, k(t.km2)]), [],
      ['Stati cambiati'], ['Stato', `km² ${fmtYear(r.yA)}`, `km² ${fmtYear(r.yB)}`, 'Differenza km²', 'Esito'],
      ...r.states.map(s => [s.n, k(s.kA), k(s.kB), k(s.d), s.esito])
    ];
    const text = '﻿' + L.map(row => row.map(q).join(';')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    a.download = `mappatempo_confronto_${String(fmtYear(r.yA)).replace(/\W+/g, '')}-${String(fmtYear(r.yB)).replace(/\W+/g, '')}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  };

  // ---------- apertura e chiusura ----------
  CMP.open = function () {
    if (CMP.active) return;
    CMP.active = true;
    if (CMP.yearB === null) {
      const to = parseYear($('toInput').value);
      CMP.yearB = to !== null && Math.abs(to - year) >= 1 ? to : Math.min(MAX_YEAR, Math.round(year) + 10);
    }
    $('cmpYearB').value = fmtYear(CMP.yearB);
    document.body.classList.add('comparing');
    // su schermi stretti il pannello del confronto prende il posto di quello principale, che si riduce
    if (innerWidth <= 860 && !$('top').classList.contains('collapsed')) $('collTop').click();
    $('cmpBtn').setAttribute('aria-pressed', 'true');
    CMP.mapB = createMapB();
    map.on('move', sync);
    layout(); labels();
    $('cmpList').innerHTML = '<div class="cmpNote">Trascina la linea per spostare il confronto. Premi <b>Elenco cambiamenti</b> per vedere quali territori sono passati di mano nell\'area inquadrata.</div>';
    $('cmpCsv').disabled = true;
  };
  CMP.close = function () {
    if (!CMP.active) return;
    CMP.active = false; CMP.result = null; CMP.token++;
    map.off('move', sync);
    CMP.mapB?.remove(); CMP.mapB = null; $('mapB')?.remove();
    document.body.classList.remove('comparing');
    $('cmpBtn').setAttribute('aria-pressed', 'false');
  };
  CMP.setYearB = function (y) {
    CMP.yearB = Math.max(-123000, Math.min(MAX_YEAR, y));
    $('cmpYearB').value = fmtYear(CMP.yearB);
    labels(); showB(); markStale();
  };

  CMP.init = function () {
    $('cmpBtn').onclick = () => CMP.active ? CMP.close() : CMP.open();
    $('cmpClose').onclick = CMP.close;
    $('cmpCalc').onclick = CMP.compute;
    $('cmpCsv').onclick = CMP.csv;
    $('cmpSwap').onclick = () => { const a = year, b = CMP.yearB; setYear(b); CMP.setYearB(a); };
    const yb = $('cmpYearB');
    const apply = () => { const v = parseYear(yb.value); yb.classList.toggle('bad', v === null); if (v !== null) CMP.setYearB(v); };
    yb.addEventListener('change', apply);
    yb.addEventListener('keydown', e => { if (e.key === 'Enter') { apply(); yb.blur(); } e.stopPropagation(); });
    // trascinamento della linea
    const h = $('cmpDiv');
    h.addEventListener('pointerdown', e => {
      e.preventDefault(); h.setPointerCapture(e.pointerId);
      const move = ev => { CMP.frac = Math.min(0.95, Math.max(0.05, ev.clientX / map.getContainer().clientWidth)); layout(); };
      const up = () => { h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); };
      h.addEventListener('pointermove', move); h.addEventListener('pointerup', up);
    });
    h.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault(); e.stopPropagation();
        CMP.frac = Math.min(0.95, Math.max(0.05, CMP.frac + (e.key === 'ArrowLeft' ? -0.03 : 0.03))); layout();
      }
    });
    addEventListener('resize', () => { if (CMP.active) layout(); });
  };
})();
