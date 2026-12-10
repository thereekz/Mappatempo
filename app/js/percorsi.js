// Percorsi guidati ("lezioni"): una sequenza di tappe (anno, vista, livelli, eventuale confronto, titolo e testo).
// Il percorso viaggia tutto nel link (compresso), senza server; la bozza resta salvata nel browser.
// Modalità "incorporata" (embed=1 nel link) per blog, Moodle, Google Sites: niente pannelli, solo mappa, anno e scheda del percorso.
// Usa le variabili e funzioni globali dello script principale (map, $, year, setYear, stopAnim, toast, fmtYear,
// applyLayerToggles, applyWdToggles, writeState, REDUCED, CMP) solo quando viene chiamato.
(function () {
  const T = { tour: null, i: 0, draft: null, editIdx: -1, yAnim: 0, embed: false };
  window.TOUR = T;
  const DRAFT_KEY = 'atlante.percorsoBozza';
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const r = (v, d) => +(+v).toFixed(d);

  // ---------- codifica nel link: JSON compresso (deflate) in base64 per URL ----------
  function b64u(bytes) { let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64u(s) { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')); const out = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i); return out; }
  async function encode(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    if (window.CompressionStream) {
      const st = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
      return 'z' + b64u(new Uint8Array(await new Response(st).arrayBuffer()));
    }
    return 'j' + b64u(bytes);
  }
  async function decode(s) {
    const bytes = unb64u(s.slice(1));
    if (s[0] === 'z') {
      const st = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return JSON.parse(await new Response(st).text());
    }
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  const hashParams = () => new URLSearchParams(location.hash.slice(1));
  const baseUrl = () => location.origin + location.pathname;
  function setHash(fn) {
    const p = hashParams(); fn(p);
    history.replaceState(null, '', '#' + p.toString().replace(/%2F/g, '/'));
  }

  // ---------- vista attuale e applicazione di una tappa ----------
  function layerString() {
    return ($('lyBase').checked ? 'b' : '') + ['2', '4', '6'].filter(g => $('lyOhm' + g).checked).join('') +
      ($('lyCity').checked ? 'c' : '') + ($('lyBattle').checked ? 'x' : '');
  }
  function setLayers(l) {
    $('lyBase').checked = l.includes('b');
    for (const g of ['2', '4', '6']) $('lyOhm' + g).checked = l.includes(g);
    $('lyCity').checked = l.includes('c'); $('lyBattle').checked = l.includes('x');
    applyLayerToggles(); applyWdToggles(); writeState();
  }
  function current() {
    const c = map.getCenter();
    const s = { y: r(year, 4), c: [r(c.lng, 3), r(c.lat, 3)], z: r(map.getZoom(), 2), l: layerString() };
    if (Math.abs(map.getBearing()) > 0.5) s.br = r(map.getBearing(), 1);
    if (map.getPitch() > 0.5) s.p = r(map.getPitch(), 1);
    if (window.CMP && CMP.active) s.b = r(CMP.yearB, 4);
    return s;
  }
  // tra due tappe vicine nel tempo (dal 1816) gli anni scorrono, così si vedono i confini cambiare
  function moveYear(from, to) {
    cancelAnimationFrame(T.yAnim);
    const span = Math.abs(to - from);
    if (REDUCED || from === null || from < 1816 || to < 1816 || span === 0 || span > 150) return setYear(to);
    const dur = Math.min(4000, 1200 + span * 40), t0 = performance.now();
    const ease = x => x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
    const step = now => {
      const k = Math.min(1, (now - t0) / dur);
      setYear(k >= 1 ? to : from + (to - from) * ease(k));
      if (k < 1) T.yAnim = requestAnimationFrame(step);
      else setTimeout(() => map.triggerRepaint(), 300);   // a volte il globo non ridisegna da solo l'ultimo fotogramma
    };
    T.yAnim = requestAnimationFrame(step);
  }
  function applyStop(s, prevYear, instant) {
    stopAnim();
    setLayers(s.l || 'b');
    if (window.CMP) {
      if (s.b !== undefined) { if (!CMP.active) CMP.open(); CMP.setYearB(s.b); }
      else if (CMP.active) CMP.close();
    }
    map.flyTo({ center: s.c, zoom: s.z, bearing: s.br || 0, pitch: s.p || 0, duration: instant || REDUCED ? 0 : 2400, essential: true });
    if (instant) setYear(s.y); else moveYear(prevYear, s.y);
  }

  // ---------- presentazione ----------
  function card() { return $('tourCard'); }
  function renderCard() {
    const t = T.tour, s = t.s[T.i], n = t.s.length;
    const bTxt = s.b !== undefined ? ` <span class="tcCmp">confronto con ${esc(fmtYear(s.b))}</span>` : '';
    card().innerHTML = `
      <div class="tcTop"><span class="tcTour">${esc(t.t || 'Percorso')}</span><span class="tcNum">${T.i + 1} / ${n}</span>
        ${T.embed ? '' : '<button class="icoBtn" id="tcEdit" title="Modifica questo percorso" aria-label="Modifica il percorso">✎</button><button class="icoBtn" id="tcClose" title="Esci dal percorso" aria-label="Esci dal percorso">✕</button>'}</div>
      <h2 class="tcTitle">${esc(s.h || fmtYear(s.y))}</h2>
      <div class="tcYear">${esc(fmtYear(s.y))}${bTxt}</div>
      ${s.x ? `<div class="tcText">${esc(s.x)}</div>` : ''}
      <div class="tcNav"><button id="tcPrev" ${T.i === 0 ? 'disabled' : ''}>← Indietro</button>
        <span class="tcDots">${t.s.map((_, k) => `<i class="${k === T.i ? 'on' : ''}"></i>`).join('')}</span>
        <button id="tcNext" ${T.i === n - 1 ? 'disabled' : ''}>Avanti →</button></div>`;
    $('tcPrev').onclick = () => T.go(T.i - 1);
    $('tcNext').onclick = () => T.go(T.i + 1);
    if (!T.embed) { $('tcClose').onclick = T.exit; $('tcEdit').onclick = editFromTour; }
  }
  T.play = function (tour, i = 0, { fromLink = false } = {}) {
    if (!tour || !tour.s || !tour.s.length) return toast('Il percorso non ha tappe');
    if (!T.tour) T.prevLayers = layerString();   // all'uscita tornano i livelli scelti prima del percorso
    T.tour = tour; T.fromLink = fromLink;
    closeEditor();
    document.body.classList.add('touring');
    card().hidden = false;
    T.i = -1; T.go(Math.max(0, Math.min(tour.s.length - 1, i)), true);
  };
  T.go = function (i, first) {
    const t = T.tour; if (!t || i < 0 || i >= t.s.length || i === T.i) return;
    const prev = T.i >= 0 ? t.s[T.i].y : null;
    T.i = i; renderCard();
    applyStop(t.s[i], prev, false);
    if (T.fromLink) setHash(p => p.set('tappa', String(i + 1)));
    $('tcNext')?.disabled ? $('tcPrev')?.focus() : $('tcNext')?.focus({ preventScroll: true });
  };
  T.exit = function () {
    cancelAnimationFrame(T.yAnim);
    T.tour = null; card().hidden = true; card().innerHTML = '';
    document.body.classList.remove('touring');
    if (window.CMP && CMP.active) CMP.close();   // il confronto aperto da una tappa si chiude con il percorso
    if (T.prevLayers) { setLayers(T.prevLayers); T.prevLayers = null; }
    setHash(p => { p.delete('percorso'); p.delete('tappa'); });
  };

  // ---------- editor ----------
  function loadDraft() {
    try { T.draft = JSON.parse(localStorage.getItem(DRAFT_KEY)) || null; } catch (_) { T.draft = null; }
    if (!T.draft || !Array.isArray(T.draft.s)) T.draft = { v: 1, t: '', s: [] };
  }
  function saveDraft() { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(T.draft)); } catch (_) {} }
  // la riga «dalla vista attuale» segue anno e zoom mentre l'editor è aperto
  setInterval(() => { if (typeof $ !== 'function' || !$('tourPanel')) return; const v = $('tpView'); if (v && !$('tourPanel').hidden) v.textContent = viewTxt(); }, 700);
  function closeEditor() { $('tourPanel').hidden = true; $('tourBtn').setAttribute('aria-pressed', 'false'); T.editIdx = -1; }
  function openEditor() {
    if (T.tour) { cancelAnimationFrame(T.yAnim); T.tour = null; card().hidden = true; document.body.classList.remove('touring'); }
    loadDraft();
    $('tourPanel').hidden = false; $('tourBtn').setAttribute('aria-pressed', 'true');
    renderEditor();
  }
  function editFromTour() {
    const t = T.tour;
    loadDraft();
    if (T.draft.s.length && JSON.stringify(T.draft) !== JSON.stringify(t) &&
        !confirm('Nel tuo browser c\'è già una bozza di percorso. Vuoi sostituirla con questo percorso?')) return;
    T.draft = JSON.parse(JSON.stringify(t)); saveDraft();
    setHash(p => { p.delete('percorso'); p.delete('tappa'); });
    openEditor();
  }
  function viewTxt() {
    const s = current();
    return `${fmtYear(s.y)}${s.b !== undefined ? ' ⇆ ' + fmtYear(s.b) : ''} · zoom ${s.z.toFixed(1)}`;
  }
  function renderEditor() {
    const d = T.draft, editing = T.editIdx >= 0;
    const list = d.s.map((s, k) => `
      <li class="${k === T.editIdx ? 'sel' : ''}"><span class="tpN">${k + 1}</span>
        <button class="tpGo" data-k="${k}" title="Vai a questa tappa"><b>${esc(s.h || 'Senza titolo')}</b><span>${esc(fmtYear(s.y))}${s.b !== undefined ? ' ⇆ ' + esc(fmtYear(s.b)) : ''}</span></button>
        <button class="icoBtn" data-up="${k}" title="Sposta su" aria-label="Sposta su" ${k === 0 ? 'disabled' : ''}>↑</button>
        <button class="icoBtn" data-dn="${k}" title="Sposta giù" aria-label="Sposta giù" ${k === d.s.length - 1 ? 'disabled' : ''}>↓</button>
        <button class="icoBtn" data-ed="${k}" title="Modifica" aria-label="Modifica la tappa">✎</button>
        <button class="icoBtn" data-rm="${k}" title="Elimina" aria-label="Elimina la tappa">✕</button></li>`).join('');
    const cur = editing ? d.s[T.editIdx] : { h: '', x: '' };
    $('tourPanel').innerHTML = `
      <div class="tpTop"><b>Percorso guidato</b><button class="icoBtn" id="tpClose" title="Chiudi" aria-label="Chiudi">✕</button></div>
      <label class="tpLbl">Titolo del percorso<input id="tpTitle" type="text" maxlength="90" value="${esc(d.t)}" placeholder="es. L'Europa dopo la Grande guerra"></label>
      ${d.s.length ? `<ol class="tpList">${list}</ol>` : '<div class="cmpNote">Nessuna tappa. Scegli anno e area sulla mappa (anche un confronto), scrivi titolo e testo e premi «Aggiungi tappa».</div>'}
      <div class="tpForm">
        <div class="tpSec">${editing ? `Modifica tappa ${T.editIdx + 1}` : 'Nuova tappa'} <span>dalla vista attuale: <span id="tpView">${esc(viewTxt())}</span></span></div>
        <input id="tpH" type="text" maxlength="90" placeholder="Titolo della tappa" value="${esc(cur.h)}">
        <textarea id="tpX" rows="4" maxlength="1200" placeholder="Testo (facoltativo): cosa osservare, domande per la classe…">${esc(cur.x)}</textarea>
        <div class="cmpActions">${editing ? '<button id="tpSave">Salva tappa</button><button id="tpCancel">Annulla</button>' : '<button id="tpAdd">+ Aggiungi tappa</button>'}</div>
      </div>
      <div class="tpSec">Usa e condividi</div>
      <div class="cmpActions tpWrap">
        <button id="tpPlay" ${d.s.length ? '' : 'disabled'}>▶ Presenta</button>
        <button id="tpLink" ${d.s.length ? '' : 'disabled'}>Copia link</button>
        <button id="tpEmbed" ${d.s.length ? '' : 'disabled'}>Codice da incorporare</button>
        <button id="tpEmbedView" title="Codice per inserire la vista attuale (senza percorso) in un altro sito">Incorpora questa vista</button>
        <button id="tpClear" ${d.s.length || d.t ? '' : 'disabled'}>Svuota</button>
      </div>
      <div class="cmpNote">La bozza resta salvata solo in questo browser. Il link contiene tutto il percorso: chi lo apre lo vede senza registrarsi.</div>`;
    wireEditor();
  }
  function wireEditor() {
    const d = T.draft, P = $('tourPanel');
    $('tpClose').onclick = closeEditor;
    $('tpTitle').oninput = e => { d.t = e.target.value; saveDraft(); };
    const take = () => ({ ...current(), h: $('tpH').value.trim(), x: $('tpX').value.trim() });
    if ($('tpAdd')) $('tpAdd').onclick = () => {
      if (!$('tpH').value.trim()) { $('tpH').focus(); return toast('Scrivi un titolo per la tappa'); }
      d.s.push(take()); saveDraft(); renderEditor(); toast(`Tappa ${d.s.length} aggiunta`);
    };
    if ($('tpSave')) $('tpSave').onclick = () => { d.s[T.editIdx] = take(); T.editIdx = -1; saveDraft(); renderEditor(); toast('Tappa aggiornata con la vista attuale'); };
    if ($('tpCancel')) $('tpCancel').onclick = () => { T.editIdx = -1; renderEditor(); };
    P.querySelectorAll('[data-up],[data-dn],[data-rm],[data-ed],.tpGo').forEach(b => b.onclick = () => {
      const k = +(b.dataset.up ?? b.dataset.dn ?? b.dataset.rm ?? b.dataset.ed ?? b.dataset.k);
      if (b.dataset.up !== undefined) { [d.s[k - 1], d.s[k]] = [d.s[k], d.s[k - 1]]; T.editIdx = -1; }
      else if (b.dataset.dn !== undefined) { [d.s[k + 1], d.s[k]] = [d.s[k], d.s[k + 1]]; T.editIdx = -1; }
      else if (b.dataset.rm !== undefined) { d.s.splice(k, 1); T.editIdx = -1; }
      else { applyStop(d.s[k], year, true); if (b.dataset.ed !== undefined) T.editIdx = k; }
      saveDraft(); renderEditor();
    });
    $('tpPlay').onclick = () => T.play(JSON.parse(JSON.stringify(d)), 0);
    $('tpLink').onclick = async () => copy(await tourUrl(false), 'Link del percorso copiato');
    $('tpEmbed').onclick = async () => copy(iframe(await tourUrl(true)), 'Codice da incorporare copiato: incollalo nel tuo sito (modalità HTML)');
    $('tpEmbedView').onclick = () => {
      writeState();
      setTimeout(() => {
        const p = hashParams(); p.delete('percorso'); p.delete('tappa'); p.set('embed', '1');
        copy(iframe(baseUrl() + '#' + p.toString().replace(/%2F/g, '/')), 'Codice della vista attuale copiato');
      }, 450);
    };
    $('tpClear').onclick = () => {
      if (!confirm('Vuoi cancellare titolo e tappe di questa bozza? Non si può annullare.')) return;
      T.draft = { v: 1, t: '', s: [] }; T.editIdx = -1; saveDraft(); renderEditor();
    };
  }
  async function tourUrl(embed) {
    const url = baseUrl() + '#percorso=' + await encode(T.draft) + (embed ? '&embed=1' : '');
    if (url.length > 8000) toast('Attenzione: il link è molto lungo, alcuni siti potrebbero tagliarlo. Accorcia i testi.');
    return url;
  }
  const iframe = src => `<iframe src="${src}" width="100%" height="620" style="border:0;border-radius:8px" allow="fullscreen" loading="lazy" title="Mappatempo"></iframe>`;
  async function copy(text, msg) {
    try { await navigator.clipboard.writeText(text); toast(msg); }
    catch (_) { window.prompt('Copia questo testo:', text); }
  }

  // ---------- avvio ----------
  T.init = function () {
    T.embed = hashParams().get('embed') === '1';
    if (T.embed) {
      document.body.classList.add('embed');
      const p = hashParams(); p.delete('embed');
      $('openFull').href = baseUrl() + '#' + p.toString().replace(/%2F/g, '/');
    }
    $('tourBtn').onclick = () => $('tourPanel').hidden ? openEditor() : closeEditor();
    addEventListener('keydown', e => {
      if (!T.tour || (e.target.closest && e.target.closest('input[type=text], textarea'))) return;
      if (e.key === 'PageDown') { e.preventDefault(); T.go(T.i + 1); }
      if (e.key === 'PageUp') { e.preventDefault(); T.go(T.i - 1); }
    });
  };
  // un link può essere stato modificato a mano o troncato: tengo solo tappe con valori validi
  function clean(t) {
    const num = (v, lo, hi) => { v = +v; return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : null; };
    const txt = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
    const s = (Array.isArray(t && t.s) ? t.s : []).slice(0, 60).map(x => {
      if (!x || !Array.isArray(x.c)) return null;
      const y = num(x.y, -123000, MAX_YEAR), lon = num(x.c[0], -180, 180), lat = num(x.c[1], -85, 85), z = num(x.z, 0, 9);
      if (y === null || lon === null || lat === null || z === null) return null;
      const o = { y, c: [lon, lat], z, l: txt(x.l, 8) || 'b', h: txt(x.h, 90), x: txt(x.x, 1200) };
      const br = num(x.br, -180, 180), p = num(x.p, 0, 85), b = num(x.b, -123000, MAX_YEAR);
      if (br) o.br = br; if (p) o.p = p; if (x.b !== undefined && b !== null) o.b = b;
      return o;
    }).filter(Boolean);
    return { v: 1, t: txt(t && t.t, 90), s };
  }
  // dopo il caricamento dei dati: un percorso nel link parte da solo
  T.boot = async function () {
    const p = hashParams(), code = p.get('percorso');
    if (!code) return;
    try {
      const tour = clean(await decode(code));
      T.play(tour, (parseInt(p.get('tappa'), 10) || 1) - 1, { fromLink: true });
    } catch (err) { toast('Il link del percorso non è valido o è incompleto'); }
  };
})();
