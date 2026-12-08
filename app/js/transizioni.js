// Transizioni animate tra un confine e il successivo (CShapes 2.0 e CShapes-Europe).
// Quando cambia l'assetto, il territorio che passa da uno Stato all'altro cambia colore a fasce concentriche,
// partendo dal lato dello Stato che lo acquista; il territorio che resta senza Stato si svuota dall'esterno.
// Il calcolo usa polygon-clipping (MIT) solo sull'area inquadrata.
// Usa le variabili globali dello script principale (map, $, anim, REDUCED) solo quando viene chiamato.
(function () {
  const BANDS = 12;          // fasce per ogni area che cambia
  const MAX_CHANGED = 24;    // oltre questo numero di territori cambiati nella vista: nessuna animazione
  const BUDGET_MS = 160;     // tempo massimo di calcolo, poi si rinuncia
  const QUICK_MS = 150;      // cambiamenti più ravvicinati (cursore trascinato, animazione veloce): niente transizione
  const EMPTY_FC = { type: 'FeatureCollection', features: [] };
  const opFor = p => p === 1 ? 0.26 : p === 2 ? 0.36 : 0.46;   // come l'opacità dei territori principali
  const bbCache = new WeakMap();

  const TR = { data: {}, lastY: {}, tf: {}, run: null, lastChange: 0 };
  window.TR = TR;

  const asMP = g => g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  function fbb(f) {
    let b = bbCache.get(f); if (b) return b;
    b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const poly of asMP(f.geometry)) for (const [x, y] of poly[0]) {
      if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y;
    }
    bbCache.set(f, b); return b;
  }
  function mpBox(mp) {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const poly of mp) for (const [x, y] of poly[0]) { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; }
    return b;
  }
  function ringArea(r) { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); return Math.abs(s / 2); }
  function polyArea(poly) { return poly.reduce((a, r, i) => a + (i ? -1 : 1) * ringArea(r), 0); }
  function centroid(mp) {
    let sx = 0, sy = 0, sa = 0;
    for (const poly of mp) {
      const r = poly[0]; let a = 0, cx = 0, cy = 0;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const f = r[j][0] * r[i][1] - r[i][0] * r[j][1]; a += f; cx += (r[j][0] + r[i][0]) * f; cy += (r[j][1] + r[i][1]) * f;
      }
      if (Math.abs(a) < 1e-12) continue;
      const w = Math.abs(a); sx += cx / (3 * a) * w; sy += cy / (3 * a) * w; sa += w;
    }
    return sa ? [sx / sa, sy / sa] : null;
  }
  // area inquadrata (con un margine), in gradi; a zoom basso tutto il mondo
  function viewBox() {
    const b = map.getBounds();
    let w = b.getWest(), e = b.getEast(), s = b.getSouth(), n = b.getNorth();
    if (e - w > 300 || map.getZoom() < 1.8) return [-180, -85, 180, 85];
    const dx = (e - w) * 0.1, dy = (n - s) * 0.1;
    return [Math.max(-180, w - dx), Math.max(-89, s - dy), Math.min(180, e + dx), Math.min(89, n + dy)];
  }
  // cerchio in gradi, corretto per la latitudine (distanze circa uguali in tutte le direzioni)
  function circle(c, r) {
    const k = Math.max(0.2, Math.cos(c[1] * Math.PI / 180)), out = [];
    for (let i = 0; i <= 40; i++) { const a = i / 40 * 2 * Math.PI; out.push([c[0] + r * Math.cos(a) / k, c[1] + r * Math.sin(a)]); }
    out[40] = out[0];
    return out;
  }

  TR.init = function () {
    map.addSource('tr', { type: 'geojson', data: EMPTY_FC, generateId: true });
    const on = ['boolean', ['feature-state', 'on'], false];
    map.addLayer({ id: 'tr-fill', type: 'fill', source: 'tr', paint: {
      'fill-color': ['case', on, ['to-color', ['get', 'cn']], ['to-color', ['get', 'co']]],
      'fill-opacity': ['case', on, ['get', 'an'], ['get', 'ao']] } });
    map.addLayer({ id: 'tr-front', type: 'line', source: 'tr', filter: ['>=', ['get', 't'], 0], layout: { 'line-join': 'round' }, paint: {
      'line-color': '#ffe7b0', 'line-width': 1.6, 'line-blur': 1,
      'line-opacity': ['case', ['boolean', ['feature-state', 'front'], false], 0.7, 0] } });
  };

  TR.finish = function () {
    const r = TR.run; if (!r) return;
    TR.run = null;
    if (TR.tf[r.src]) map.setFilter(r.src + '-fill', TR.tf[r.src]);
    map.getSource('tr').setData(EMPTY_FC);
  };

  // chiamata dopo ogni cambio di data di una fonte (tf = filtro per data appena applicato ai suoi livelli)
  TR.onDate = function (src, y, tf) {
    TR.tf[src] = tf;
    const prev = TR.lastY[src]; TR.lastY[src] = y;
    const fc = TR.data[src];
    if (prev === undefined || !fc || !map.getSource('tr')) return;
    let changed = false;
    const co = [], cn = [];
    fc.features.forEach((f, i) => {
      const p = f.properties, a = p.s <= prev && p.e > prev, b = p.s <= y && p.e > y;
      if (a && !b) co.push(i); else if (b && !a) cn.push(i);
    });
    changed = co.length || cn.length;
    if (!changed) {
      // stessa situazione: se c'è una transizione in corso il filtro deve continuare a nascondere i territori animati
      if (TR.run && TR.run.src === src) map.setFilter(src + '-fill', ['all', tf, TR.run.excl]);
      return;
    }
    // durante l'evoluzione automatica limiti più stretti, perché il calcolo non rallenti lo scorrere del tempo
    const playing = anim && !anim.paused;
    const now = performance.now(), quick = now - TR.lastChange < (playing ? 400 : QUICK_MS);
    TR.lastChange = now;
    TR.finish();
    if (quick || !window.polygonClipping || REDUCED || !$('lyBase').checked) return;
    try { start(src, fc, co, cn, now, playing ? 80 : BUDGET_MS); }
    catch (err) { console.warn('Transizione saltata:', err); TR.finish(); }
  };

  function start(src, fc, co, cn, t0, budget) {
    const PC = window.polygonClipping;
    const vb = viewBox();
    const vbPoly = [[[vb[0], vb[1]], [vb[2], vb[1]], [vb[2], vb[3]], [vb[0], vb[3]], [vb[0], vb[1]]]];
    const inView = i => { const b = fbb(fc.features[i]); return b[0] < vb[2] && b[2] > vb[0] && b[1] < vb[3] && b[3] > vb[1]; };
    const vo = co.filter(inView), vn = cn.filter(inView);
    if (!vo.length && !vn.length) return;
    if (vo.length + vn.length > MAX_CHANGED) return;
    const slow = () => performance.now() - t0 > budget;

    // territori cambiati, ritagliati sulla vista e riuniti per nome
    const group = ids => {
      const m = new Map();
      for (const i of ids) {
        const f = fc.features[i], p = f.properties, bb = fbb(f);
        const inside = bb[0] >= vb[0] && bb[1] >= vb[1] && bb[2] <= vb[2] && bb[3] <= vb[3];
        const g = inside ? asMP(f.geometry) : PC.intersection(asMP(f.geometry), vbPoly);
        if (!g.length) continue;
        const cur = m.get(p.n);
        if (cur) cur.g = PC.union(cur.g, g); else m.set(p.n, { g, c: p.c, op: opFor(p.p) });
      }
      return m;
    };
    const O = group(vo), N = group(vn);
    const lost = new Map(), gain = new Map(), core = new Map();
    for (const [n, o] of O) {
      const nw = N.get(n);
      lost.set(n, nw ? PC.difference(o.g, nw.g) : o.g);
      if (nw) core.set(n, PC.intersection(o.g, nw.g));
    }
    for (const [n, nw] of N) { const o = O.get(n); gain.set(n, o ? PC.difference(nw.g, o.g) : nw.g); }
    if (slow()) return;

    const minA = (vb[2] - vb[0]) * (vb[3] - vb[1]) * 2e-6;   // scarta le schegge dovute alla semplificazione
    const feats = [];
    const push = (mp, t, nw, od) => {
      for (const poly of mp) {
        if (polyArea(poly) < minA) continue;
        feats.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: poly }, properties: {
          t, cn: nw ? nw.c : '#000000', an: nw ? nw.op : 0, co: od ? od.c : '#000000', ao: od ? od.op : 0 } });
      }
    };
    // parte che resta allo stesso Stato: sempre con il colore attuale
    for (const [n, g] of core) push(g, -1, N.get(n), N.get(n));

    const anchorOf = n => { const c = core.get(n); return (c && c.length && centroid(c)) || centroid((N.get(n) || O.get(n)).g); };
    // si confrontano solo le aree i cui rettangoli di ingombro si sovrappongono (molto più veloce)
    const lostL = [...lost].filter(([, g]) => g.length).map(([n, g]) => ({ n, g, b: mpBox(g) }));
    const gainL = [...gain].filter(([, g]) => g.length).map(([n, g]) => ({ n, g, b: mpBox(g) }));
    const touch = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
    const regions = [];
    for (const G of gainL) {
      const near = lostL.filter(L => L.n !== G.n && touch(G.b, L.b));
      for (const L of near) {
        const r = PC.intersection(G.g, L.g);
        if (r.length) regions.push({ g: r, nw: N.get(G.n), od: O.get(L.n), anchor: anchorOf(G.n), inv: false });
      }
      const rest = near.length ? PC.difference(G.g, ...near.map(L => L.g)) : G.g;
      if (rest.length) regions.push({ g: rest, nw: N.get(G.n), od: null, anchor: anchorOf(G.n), inv: false });
      if (slow()) return;
    }
    for (const L of lostL) {
      const near = gainL.filter(G => G.n !== L.n && touch(G.b, L.b));
      const rest = near.length ? PC.difference(L.g, ...near.map(G => G.g)) : L.g;
      if (rest.length) regions.push({ g: rest, nw: null, od: O.get(L.n), anchor: anchorOf(L.n), inv: true });
    }
    if (slow()) return;

    // ogni area che cambia è divisa in fasce concentriche attorno al centro dello Stato di riferimento
    for (const R of regions) {
      const c = R.anchor || centroid(R.g); if (!c) continue;
      const k = Math.max(0.2, Math.cos(c[1] * Math.PI / 180));
      let dmax = 0;
      for (const poly of R.g) for (const [x, y] of poly[0]) dmax = Math.max(dmax, Math.hypot((x - c[0]) * k, y - c[1]));
      let dmin = Infinity;
      for (const poly of R.g) for (const [x, y] of poly[0]) dmin = Math.min(dmin, Math.hypot((x - c[0]) * k, y - c[1]));
      dmin *= 0.7; dmax *= 1.06;
      for (let b = 0; b < BANDS; b++) {
        const r0 = dmin + (dmax - dmin) * b / BANDS, r1 = dmin + (dmax - dmin) * (b + 1) / BANDS;
        const ring = b === 0 ? [circle(c, r1)] : [circle(c, r1), circle(c, r0).reverse()];
        const piece = PC.intersection(R.g, ring);
        const t = (b + 0.5) / BANDS;
        push(piece, R.inv ? 1 - t : t, R.nw, R.od);
      }
      if (slow()) return;
    }
    if (!feats.length) return;

    const excl = ['!', ['in', ['id'], ['literal', vn]]];
    map.getSource('tr').setData({ type: 'FeatureCollection', features: feats });
    map.moveLayer('tr-fill', src + '-case'); map.moveLayer('tr-front', src + '-case');
    map.setFilter(src + '-fill', ['all', TR.tf[src], excl]);
    const run = TR.run = { src, excl, t0: performance.now(), dur: anim && !anim.paused ? 700 : 1100, ts: feats.map(f => f.properties.t), state: [] };
    const ease = x => x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
    const step = now => {
      if (TR.run !== run) return;
      const raw = Math.min(1, (now - run.t0) / run.dur), P = ease(raw);
      run.ts.forEach((t, id) => {
        const on = t < P, front = on && t >= 0 && t > P - 0.14 && raw < 1;
        const s = (on ? 1 : 0) + (front ? 2 : 0);
        if (run.state[id] !== s) { run.state[id] = s; map.setFeatureState({ source: 'tr', id }, { on, front }); }
      });
      if (raw >= 1) return setTimeout(() => { if (TR.run === run) TR.finish(); }, 60);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
})();
