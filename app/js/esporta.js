// Esportazione: immagine PNG della vista e video dell'evoluzione.
// Si compone una tela con cielo, globo e una didascalia (anno, fonti, indirizzo del sito); i pannelli dell'interfaccia restano fuori.
// Usa le funzioni globali dello script principale (map, $, year, anim, readRange, setYear, stopAnim, toast, fmtYear, clearHover, pending).
(function () {
  const EXP = { recording: null };
  window.EXP = EXP;
  const SITE = 'mappatempo.netlify.app';
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function fileYear(y) { return fmtYear(y).replace(/\s+/g, '').replace(/\./g, '').replace(/[^\w-]/g, ''); }
  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  // fonti attive, prese dai crediti della mappa (cambiano con l'epoca e i livelli accesi)
  function sourcesText() {
    const el = document.querySelector('.maplibregl-ctrl-attrib-inner');
    const t = el ? el.textContent.replace(/\s+/g, ' ').replace(/MapLibre\s*\|?\s*/i, '').replace(/^\s*\|\s*/, '').trim() : '';
    return t;
  }
  // aspetta che la mappa abbia finito di caricare e disegnare (al massimo qualche secondo)
  function whenIdle(max = 8000) {
    return new Promise(res => {
      let done = false; const fin = () => { if (!done) { done = true; res(); } };
      map.once('idle', fin); setTimeout(fin, max); map.triggerRepaint();
    });
  }
  // copia del globo appena disegnato (va letta subito dopo il disegno, poi il buffer WebGL si svuota)
  function grabMap() {
    return new Promise(res => {
      map.once('render', () => {
        const c = map.getCanvas(), copy = document.createElement('canvas');
        copy.width = c.width; copy.height = c.height; copy.getContext('2d').drawImage(c, 0, 0);
        res(copy);
      });
      map.triggerRepaint();
    });
  }

  function roundRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function wrap(g, text, maxW) {
    const words = text.split(' '), lines = []; let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
    if (cur) lines.push(cur);
    return lines;
  }
  // disegna sfondo, stelle, globo e didascalia sulla tela di uscita
  function compose(g, W, H, mapImg) {
    const k = W / map.getContainer().clientWidth;   // unità della didascalia proporzionali alla larghezza
    const bg = g.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, Math.max(W, H) * 0.75);
    bg.addColorStop(0, '#0d1a33'); bg.addColorStop(0.55, '#060a14'); bg.addColorStop(1, '#020308');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const st = $('stars'); if (st) { g.globalAlpha = 0.8; g.drawImage(st, 0, 0, W, H); g.globalAlpha = 1; }
    g.drawImage(mapImg, 0, 0, W, H);

    // riquadro con anno ed epoca, in basso a sinistra
    const pad = 14 * k, x = 16 * k;
    // stesso carattere con le grazie della pagina (variabile --serif)
    const SERIF = () => getComputedStyle(document.documentElement).getPropertyValue('--serif').trim() || 'Georgia, serif';
    const yTxt = fmtYear(year), era = $('eraLabel') ? $('eraLabel').textContent : '';
    g.font = `700 ${42 * k}px ${SERIF()}`; const wYear = g.measureText(yTxt).width;
    g.font = `600 ${11 * k}px Inter, "Segoe UI", sans-serif`; const wEra = g.measureText(era.toUpperCase()).width;
    const boxW = Math.max(wYear, wEra, 90 * k) + pad * 2, boxH = 92 * k;
    const src = sourcesText();
    g.font = `400 ${10.5 * k}px Inter, "Segoe UI", sans-serif`;
    const srcLines = wrap(g, (src ? 'Fonti: ' + src + '  ·  ' : '') + SITE, W - x * 2 - pad * 2).slice(0, 3);
    const srcH = srcLines.length * 14 * k + pad * 1.2;
    const by = H - 16 * k - srcH - 8 * k - boxH;
    g.fillStyle = 'rgba(14,18,28,.78)'; roundRect(g, x, by, boxW, boxH, 12 * k); g.fill();
    g.fillStyle = '#e3b766'; g.font = `700 ${11 * k}px Inter, "Segoe UI", sans-serif`; g.textBaseline = 'alphabetic';
    g.fillText('MAPPATEMPO', x + pad, by + pad + 9 * k);
    g.fillStyle = '#f3d9a4'; g.font = `700 ${42 * k}px ${SERIF()}`;
    g.fillText(yTxt, x + pad, by + pad + 50 * k);
    g.fillStyle = '#a29c8c'; g.font = `600 ${11 * k}px Inter, "Segoe UI", sans-serif`;
    g.fillText(era.toUpperCase(), x + pad, by + pad + 68 * k);

    // fonti e indirizzo, in basso su tutta la larghezza
    const sy = H - 16 * k - srcH;
    g.fillStyle = 'rgba(14,18,28,.78)'; roundRect(g, x, sy, W - x * 2, srcH, 10 * k); g.fill();
    g.fillStyle = '#cfc8b8'; g.font = `400 ${10.5 * k}px Inter, "Segoe UI", sans-serif`;
    srcLines.forEach((l, i) => g.fillText(l, x + pad, sy + pad * 0.6 + 11 * k + i * 14 * k));
  }

  // ---------- Immagine ----------
  EXP.png = async function (scale = 1) {
    if (EXP.recording) return;
    clearHover();
    toast(scale > 1 ? 'Preparo l\'immagine grande…' : 'Preparo l\'immagine…');
    const old = map.getPixelRatio();
    // doppia risoluzione: la mappa viene ridisegnata più fitta (limite dei 4096 pixel di lato)
    const pr = Math.min(old * scale, 4096 / map.getCanvas().clientWidth, 4096 / map.getCanvas().clientHeight);
    try {
      if (pr !== old) map.setPixelRatio(pr);
      await whenIdle();
      const img = await grabMap();
      const out = document.createElement('canvas'); out.width = img.width; out.height = img.height;
      await document.fonts.ready;
      compose(out.getContext('2d'), out.width, out.height, img);
      const blob = await new Promise(r => out.toBlob(r, 'image/png'));
      if (!blob) throw new Error('immagine vuota');
      download(blob, `mappatempo_${fileYear(year)}${scale > 1 ? '_grande' : ''}.png`);
      toast(`Immagine salvata (${out.width}×${out.height} pixel)`);
    } catch (err) {
      toast('Immagine non riuscita: ' + err.message);
    } finally {
      if (map.getPixelRatio() !== old) map.setPixelRatio(old);
    }
  };

  // ---------- Video ----------
  function pickMime() {
    if (!window.MediaRecorder) return null;
    return ['video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
      .find(t => MediaRecorder.isTypeSupported(t)) || null;
  }
  EXP.canVideo = () => !!pickMime() && !!HTMLCanvasElement.prototype.captureStream;

  EXP.video = async function () {
    if (EXP.recording) return EXP.stopVideo();
    const r = readRange();
    if (!r) return toast('Controlla gli anni «da» e «a» dell\'evoluzione');
    const mime = pickMime();
    if (!mime || !HTMLCanvasElement.prototype.captureStream) return toast('Questo browser non può registrare video: prova con Chrome, Edge o Firefox');
    stopAnim(); clearHover();
    const rec = EXP.recording = { stop: false };
    setUI(true);
    toast('Preparo la registrazione…');
    setYear(r.from);
    await whenIdle(10000);
    while (pending > 0 && !rec.stop) await sleep(200);

    const mc = map.getCanvas();
    // al massimo 1920 pixel di larghezza; dimensioni pari (richieste dai codificatori video)
    const sc = Math.min(1, 1920 / mc.width);
    const W = Math.round(mc.width * sc / 2) * 2, H = Math.round(mc.height * sc / 2) * 2;
    const last = document.createElement('canvas'); last.width = mc.width; last.height = mc.height;
    const lg = last.getContext('2d');
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    const og = out.getContext('2d');
    // a ogni disegno del globo se ne tiene una copia; la tela di uscita si ricompone a ogni fotogramma
    const onRender = () => { lg.clearRect(0, 0, last.width, last.height); lg.drawImage(mc, 0, 0); };
    map.on('render', onRender); map.triggerRepaint();
    await sleep(100);
    let raf = 0;
    const frame = () => { compose(og, W, H, last); raf = requestAnimationFrame(frame); };
    frame();

    const chunks = [];
    const mr = new MediaRecorder(out.captureStream(30), { mimeType: mime, videoBitsPerSecond: 8e6 });
    mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    const stopped = new Promise(res => { mr.onstop = res; });
    mr.start(500);
    toast('Registrazione in corso: premi ⏺ per fermarla prima');

    const loopWas = $('loop').checked; $('loop').checked = false;
    await sleep(800);                                   // breve pausa sul primo anno
    if (!rec.stop) $('play').click();
    while (!rec.stop && anim) await sleep(150);         // fino alla fine dell'evoluzione
    if (!rec.stop) await sleep(1500);                   // pausa sull'ultimo anno
    if (anim) stopAnim();
    $('loop').checked = loopWas;

    mr.stop(); await stopped;
    cancelAnimationFrame(raf); map.off('render', onRender);
    EXP.recording = null; setUI(false);
    const ext = mime.startsWith('video/mp4') ? 'mp4' : 'webm';
    const blob = new Blob(chunks, { type: mime.split(';')[0] });
    if (!blob.size) return toast('Registrazione vuota: riprova');
    download(blob, `mappatempo_${fileYear(r.from)}-${fileYear(r.to)}.${ext}`);
    toast(`Video salvato (${ext.toUpperCase()}, ${(blob.size / 1048576).toFixed(1)} MB)`);
  };
  EXP.stopVideo = function () { if (EXP.recording) EXP.recording.stop = true; };

  // ---------- Pulsante e menu ----------
  function setUI(rec) {
    const b = $('expBtn'); if (!b) return;
    b.classList.toggle('rec', rec);
    b.title = rec ? 'Ferma la registrazione' : 'Esporta immagine o video';
    b.setAttribute('aria-label', rec ? 'Ferma la registrazione' : 'Esporta');
  }
  function closeMenu() { $('expMenu').classList.remove('open'); $('expBtn').setAttribute('aria-expanded', 'false'); }
  EXP.init = function () {
    const btn = $('expBtn'), menu = $('expMenu');
    if (!btn || !menu) return;
    btn.onclick = e => {
      e.stopPropagation();
      if (EXP.recording) return EXP.stopVideo();
      const r = readRange();
      $('expVidTxt').textContent = r ? `${fmtYear(r.from)} → ${fmtYear(r.to)}, come l'evoluzione impostata` : 'imposta prima «da» e «a» dell\'evoluzione';
      $('expVid').disabled = !EXP.canVideo();
      if (!EXP.canVideo()) $('expVidTxt').textContent = 'non disponibile in questo browser';
      const open = !menu.classList.contains('open');
      menu.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open));
      if (open) menu.querySelector('button:not(:disabled)')?.focus();
    };
    menu.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      closeMenu();
      if (b.id === 'expPng') EXP.png(1);
      else if (b.id === 'expPng2') EXP.png(2);
      else if (b.id === 'expVid') EXP.video();
    });
    document.addEventListener('click', e => { if (!menu.contains(e.target)) closeMenu(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && menu.classList.contains('open')) { closeMenu(); btn.focus(); } });
  };
})();
