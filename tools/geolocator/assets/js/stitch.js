/* ========== PANORAMA STITCHING: PANEL ==========
   1. The investigator ticks photos in left-to-right order; stitch-worker.js finds matching points
      between neighbours.
   2. Each pair is listed with its points and fit. A pair can be edited by hand: click a feature in
      the left photo, then the same feature in the right one. Pairs with too little detail
      (sky, haze) need at least four such points before the panorama can be built.
   3. The worker projects the photos; the preview, fit and warnings are shown before anything is
      added, and a record of how the panorama was made can be downloaded. */
/* global StitchCore */
(function () {
  const MAX_PHOTOS = 6;
  const MIN_BY_HAND = 4;
  const MAX_OUTPUT_PIXELS = 16000000; // also keeps the canvas inside Safari's limits
  const OPENCV = { file: 'assets/vendor/opencv/opencv.js', version: '4.10.0', sha256: 'e9aa95159522347410aba2321a72b19a71764de737b29030a341439ab60ea724' };
  const VERSION = document.currentScript.src.split('?')[1] || ''; // the worker has to be from the same version as this file
  const $ = (id) => document.getElementById(id);
  let order = [];
  let worker = null;
  let layers = [];
  let pairs = []; // [{ matches, auto: {pa, pb}, hand: {pa, pb} }]
  let editing = -1;
  let scales = []; // at what size the worker looked at each photo
  let pending = null; // left-photo click waiting for its partner
  let result = null;

  // The protractor and other non-photo layers have no data: URL.
  const stitchable = () => imageLayers.filter((layer) => layer.image && layer.image.src.startsWith('data:'));
  const size = (layer) => ({ w: layer.image.naturalWidth, h: layer.image.naturalHeight });
  const count = (pts) => pts.pa.length / 2;
  const pointsOf = (p) => ({ pa: [...p.auto.pa, ...p.hand.pa], pb: [...p.auto.pb, ...p.hand.pb] });
  // Twice the uncertainty of the field of view: the true value lies within it in about 19 of 20 cases.
  const fovRange = (sol) => [2, -2].map((k) => StitchCore.hfovDeg(sol.s * Math.exp(k * sol.share)));
  const pairReady = (p) => count(pointsOf(p)) >= StitchCore.MANY || count(p.hand) >= MIN_BY_HAND;

  function setStatus(text, isError) {
    const el = $('stitchStatus');
    el.textContent = text;
    el.classList.toggle('error', !!isError);
  }

  function el(tag, props, children) {
    const node = Object.assign(document.createElement(tag), props || {});
    (children || []).forEach((c) => node.append(c));
    return node;
  }

  /* ---------- choosing photos ---------- */

  function renderList() {
    const list = $('stitchList');
    list.innerHTML = '';
    stitchable().forEach((layer) => {
      const box = el('input', { type: 'checkbox', checked: order.includes(layer.id), disabled: !!worker || pairs.length > 0 });
      box.onchange = () => {
        order = box.checked ? [...order, layer.id].slice(0, MAX_PHOTOS) : order.filter((id) => id !== layer.id);
        renderList();
      };
      const badge = el('span', { className: 'stitch-order', textContent: order.includes(layer.id) ? String(order.indexOf(layer.id) + 1) : '' });
      list.appendChild(el('li', {}, [el('label', {}, [box, badge, el('img', { src: layer.image.src, alt: '' }), ` ${layer.name} (${layer.image.naturalWidth}\u00a0×\u00a0${layer.image.naturalHeight})`])]));
    });
    $('stitchRun').hidden = pairs.length > 0;
    $('stitchRun').disabled = order.length < 2 || !!worker;
    $('stitchRestart').hidden = pairs.length === 0;
  }

  function clearResult() {
    result = null;
    $('stitchResult').hidden = true;
    $('stitchResult').innerHTML = '';
    $('stitchAdd').hidden = true;
    $('stitchRecord').hidden = true;
  }

  function reset() {
    if (worker) { worker.terminate(); worker = null; }
    layers = []; pairs = []; editing = -1; pending = null;
    clearResult();
    $('stitchPairs').hidden = true;
    $('stitchEditor').hidden = true;
    $('stitchBuild').hidden = true;
    setStatus('');
  }

  function openStitch() {
    if (stitchable().length < 2) {
      showToast('Añade al menos dos fotos superpuestas antes de unirlas.', { type: 'error' });
      return;
    }
    reset();
    order = order.filter((id) => stitchable().some((layer) => layer.id === id));
    renderList();
    $('stitchDialog').showModal();
  }

  function closeStitch() {
    reset();
    $('stitchDialog').close();
  }

  function pixelsOf(layer) {
    const { w, h } = size(layer);
    const canvas = el('canvas', { width: w, height: h });
    const ctx = canvas.getContext('2d');
    ctx.drawImage(layer.image, 0, 0);
    return { name: layer.name, w, h, data: ctx.getImageData(0, 0, w, h).data };
  }

  /* ---------- step 1: find points ---------- */

  function run() {
    const chosen = order.map((id) => imageLayers.find((layer) => layer.id === id)).filter(Boolean);
    if (chosen.length < 2) return;
    reset();
    layers = chosen;
    setStatus('Empezando…');
    const images = layers.map(pixelsOf);
    worker = new Worker(`assets/js/stitch-worker.js?${VERSION}`);
    worker.onerror = (event) => { setStatus(`La unión de fotos se detuvo: ${event.message || 'error desconocido'}.`, true); reset(); renderList(); };
    worker.onmessage = ({ data }) => {
      if (data.type === 'progress') setStatus(data.text);
      else if (data.type === 'error') { setStatus(data.message, true); if (result && result.pending) { result = null; renderPairs(); } }
      else if (data.type === 'matched') { scales = data.scales; onMatched(data.pairs); }
      else if (data.type === 'rendered') onRendered(data.image, data.layout).catch((error) => setStatus(error.message, true));
    };
    renderList();
    worker.postMessage({ type: 'match', images }, images.map((im) => im.data.buffer));
  }

  function onMatched(found) {
    pairs = found.map((f) => ({ matches: f.matches, auto: { pa: f.pa, pb: f.pb }, hand: { pa: [], pb: [] } }));
    renderList();
    renderPairs();
    const weak = pairs.map((p, i) => (pairReady(p) ? null : i)).filter((i) => i !== null);
    if (!weak.length) { build(); return; }
    setStatus(`Hay muy poco detalle en común para alinear automáticamente: ${weak.map((i) => `fotos ${i + 1} y ${i + 2}`).join(', ')}. Usa Editar puntos para marcar al menos ${MIN_BY_HAND} elementos visibles en ambas, como cimas, esquinas de tejados, postes o bordes de ventanas, repartidos por la zona común. Después crea el panorama.`);
  }

  /* ---------- step 2: review and edit pairs ---------- */

  // Fit with every pair that has at least four points; null when some pair has fewer.
  function trySolve() {
    if (!pairs.length || pairs.some((p) => count(pointsOf(p)) < 4)) return null;
    try { return StitchCore.solve(layers.map(size), pairs.map(pointsOf)); } catch { return null; }
  }

  function verdict(p, fit) {
    if (!pairReady(p)) return 'Faltan puntos';
    if (!fit) return '';
    return fit.rmse < 1.5 ? 'Bueno' : fit.rmse < 3 ? 'Revisar la unión' : 'Malo';
  }

  function renderPairs() {
    const sol = trySolve();
    const body = el('tbody');
    pairs.forEach((p, i) => {
      const fit = sol && sol.fits[i];
      const auto = count(p.auto), hand = count(p.hand);
      const edit = el('button', { className: 'btn sm', type: 'button', textContent: editing === i ? 'Editando' : 'Editar puntos', disabled: editing === i });
      edit.onclick = () => openEditor(i);
      body.appendChild(el('tr', {}, [
        el('td', { textContent: `${i + 1} y ${i + 2}` }),
        el('td', { textContent: `${auto} ${auto === 1 ? 'hallado' : 'hallados'}${hand ? `, ${hand} a mano` : ''}` }),
        el('td', { textContent: fit ? `${fit.rmse.toFixed(2)} px (${fit.rmseDeg.toFixed(3)}°)` : '–' }),
        el('td', { textContent: verdict(p, fit) }),
        el('td', {}, [edit])
      ]));
    });
    const table = el('table', { className: 'stitch-table' });
    table.innerHTML = '<thead><tr><th>Fotos</th><th>Puntos coincidentes</th><th>Ajuste</th><th>Veredicto</th><th></th></tr></thead>';
    table.appendChild(body);
    $('stitchPairs').replaceChildren(table);
    $('stitchPairs').hidden = false;
    $('stitchBuild').hidden = !!result;
    $('stitchBuild').disabled = !pairs.every(pairReady) || !worker;
  }

  function errorColour(px) { return px < 2 ? '#12b76a' : px < 5 ? '#f79009' : '#d92d20'; }

  function openEditor(i) {
    editing = i; pending = null;
    const box = $('stitchEditor');
    const intro = el('p', { textContent: `Fotos ${i + 1} y ${i + 2}: haz clic en un elemento de la foto izquierda y luego en el mismo elemento de la derecha. Elige elementos nítidos y lejanos repartidos por la zona común; los objetos cercanos se desplazan al girar la cámara. Haz clic en un punto numerado para quitarlo. Los puntos pequeños son los hallados automáticamente. Los colores muestran a qué distancia está cada punto de donde lo sitúa el ajuste: verde por debajo de 2 px, ámbar por debajo de 5 px y rojo a partir de ahí.` });
    const canvases = [0, 1].map((side) => el('canvas', { className: 'stitch-edit-canvas' }));
    canvases.forEach((c, side) => { c.onclick = (event) => clickPhoto(side, event, c); });
    const readout = el('p', { className: 'hint', id: 'stitchEditReadout' });
    const removeAuto = el('button', { className: 'btn sm', type: 'button', textContent: 'Quitar los puntos automáticos' });
    removeAuto.onclick = () => { pairs[i].auto = { pa: [], pb: [] }; edited(); };
    const undo = el('button', { className: 'btn sm', type: 'button', textContent: 'Deshacer último punto' });
    undo.onclick = () => { const h = pairs[i].hand; if (pending) pending = null; else { h.pa.splice(-2); h.pb.splice(-2); } edited(); };
    const done = el('button', { className: 'btn sm pri', type: 'button', textContent: 'Listo' });
    done.onclick = () => { editing = -1; pending = null; box.hidden = true; renderPairs(); };
    box.replaceChildren(intro, el('div', { className: 'stitch-edit-pair' }, canvases), readout, el('div', { className: 'row' }, [removeAuto, undo, done]));
    box.hidden = false;
    renderPairs();
    drawEditor();
    box.scrollIntoView({ block: 'nearest' });
  }

  // Any change to the points makes an earlier preview stale.
  function edited() {
    if (result) clearResult();
    renderPairs();
    drawEditor();
  }

  function editorCanvases() { return [...$('stitchEditor').querySelectorAll('canvas')]; }

  function drawEditor() {
    if (editing < 0) return;
    const p = pairs[editing], a = layers[editing], b = layers[editing + 1];
    const sol = trySolve();
    const pts = pointsOf(p);
    let errors = null;
    if (sol) errors = StitchCore.pointErrors(sol.fits[editing], sol.s, pts, size(a), size(b));
    else if (count(pts) >= 4) {
      const fit = StitchCore.fitPair(pts, size(a), size(b));
      errors = StitchCore.pointErrors(fit, fit.s, pts, size(a), size(b));
    }
    const nAuto = count(p.auto);
    editorCanvases().forEach((canvas, side) => {
      const layer = side ? b : a, { w, h } = size(layer);
      const cssW = canvas.clientWidth || 340, dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssW * h / w * dpr);
      canvas.style.height = `${cssW * h / w}px`;
      const k = canvas.width / w, ctx = canvas.getContext('2d');
      ctx.drawImage(layer.image, 0, 0, canvas.width, canvas.height);
      const list = side ? pts.pb : pts.pa;
      for (let j = 0; j < list.length / 2; j++) {
        const x = list[2 * j] * k, y = list[2 * j + 1] * k, colour = errors ? errorColour(errors[j]) : '#ffffff';
        ctx.strokeStyle = '#000'; ctx.fillStyle = colour; ctx.lineWidth = dpr;
        if (j < nAuto) { ctx.beginPath(); ctx.arc(x, y, 2.5 * dpr, 0, 7); ctx.fill(); ctx.stroke(); continue; }
        ctx.beginPath(); ctx.arc(x, y, 8 * dpr, 0, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#000'; ctx.font = `700 ${10 * dpr}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(j - nAuto + 1), x, y + 0.5 * dpr);
      }
      if (pending && !side) {
        ctx.strokeStyle = '#ffeb3b'; ctx.lineWidth = 2 * dpr;
        ctx.beginPath(); ctx.arc(pending[0] * k, pending[1] * k, 9 * dpr, 0, 7); ctx.stroke();
      }
    });
    const hand = count(p.hand), fitText = errors ? ` El ajuste de este par es de ${Math.sqrt(errors.reduce((s, e) => s + e * e, 0) / errors.length).toFixed(2)} px.` : '';
    $('stitchEditReadout').textContent = pending
      ? 'Ahora haz clic en el mismo elemento en la foto derecha.'
      : `${hand} ${hand === 1 ? 'punto puesto' : 'puntos puestos'} a mano${nAuto ? ` y ${nAuto} ${nAuto === 1 ? 'hallado' : 'hallados'} automáticamente` : ''}.${hand < MIN_BY_HAND && !pairReady(p) ? ` Pon al menos ${MIN_BY_HAND}.` : ''}${fitText}`;
  }

  function clickPhoto(side, event, canvas) {
    const p = pairs[editing], layer = layers[editing + side], { w } = size(layer);
    const rect = canvas.getBoundingClientRect(), k = rect.width / w;
    const x = (event.clientX - rect.left) / k, y = (event.clientY - rect.top) / k;
    const own = side ? p.hand.pb : p.hand.pa;
    // Clicking near a numbered point removes that pair.
    for (let j = 0; j < own.length / 2; j++) {
      if (Math.hypot(own[2 * j] - x, own[2 * j + 1] - y) * k < 10) {
        p.hand.pa.splice(2 * j, 2); p.hand.pb.splice(2 * j, 2); pending = null;
        edited();
        return;
      }
    }
    if (!side) { pending = [x, y]; drawEditor(); return; }
    if (!pending) { $('stitchEditReadout').textContent = 'Primero haz clic en el elemento en la foto izquierda.'; return; }
    p.hand.pa.push(pending[0], pending[1]); p.hand.pb.push(x, y); pending = null;
    edited();
  }

  /* ---------- step 3: build, review, add ---------- */

  function build() {
    const sol = trySolve();
    if (!sol || !pairs.every(pairReady)) return;
    if (imageLayers.length >= MAX_IMAGE_LAYER_COUNT) {
      setStatus(`El proyecto ya tiene ${MAX_IMAGE_LAYER_COUNT} capas de imagen, el máximo posible. Quita una primero.`, true);
      return;
    }
    // Room left under the per-image and per-project pixel limits.
    const maxPixels = Math.min(MAX_OUTPUT_PIXELS, MAX_IMAGE_PIXELS, MAX_TOTAL_IMAGE_PIXELS - loadedImagePixels());
    if (maxPixels < 1000000) {
      setStatus('Las fotos ya ocupan casi los 60 megapíxeles que admite un proyecto, así que no cabe un panorama. Quita una foto que no vayas a unir e inténtalo de nuevo.', true);
      return;
    }
    editing = -1; pending = null; $('stitchEditor').hidden = true;
    clearResult();
    $('stitchBuild').disabled = true;
    result = { pending: true, sol, maxPixels };
    worker.postMessage({ type: 'render', R: sol.R, s: sol.s, ref: sol.ref, maxPixels });
  }

  function warningsFor(sol) {
    const out = [];
    const fov = StitchCore.hfovDeg(sol.s);
    if (fov < 15 || fov > 120) out.push(`El campo de visión estimado (${fov.toFixed(1)}°) es inusual: puede que las fotos no sean del mismo punto o estén recortadas de forma distinta.`);
    if (sol.fovFromFewPoints) out.push('Todos los pares dependen de unos pocos puntos puestos a mano, así que el campo de visión, y con él los grados por píxel, solo se conoce aproximadamente. Comprueba un rumbo conocido antes de medir ángulos.');
    if (pairs.length > 1) sol.fits.forEach((f, i) => { if (f.rmse > 1.5 && f.rmse > 1.3 * sol.free[i].rmse && count(pointsOf(pairs[i])) >= StitchCore.MANY) out.push(`Las fotos ${i + 1} y ${i + 2} encajarían mejor con un campo de visión propio (${StitchCore.hfovDeg(sol.free[i].s).toFixed(0)}° en lugar de ${fov.toFixed(0)}°), lo que suele indicar un cambio de zoom o un recorte. Habrá desajustes en las uniones.`); });
    sol.fits.forEach((f, i) => { if (f.rmse > 3) out.push(`Las fotos ${i + 1} y ${i + 2} solo encajan con un error de ${f.rmse.toFixed(1)} px. Probablemente la cámara se movió entre ambas (paralaje), algo de la zona común se movió o hay un punto mal puesto.`); });
    return out;
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('No se pudo leer la imagen unida.'));
      reader.readAsDataURL(blob);
    });
  }

  async function onRendered(imageData, layout) {
    if (!result || !result.pending) return; // the points changed while it was rendering
    const { sol } = result;
    const canvas = el('canvas', { width: imageData.width, height: imageData.height, className: 'stitch-preview' });
    const ctx = canvas.getContext('2d');
    ctx.putImageData(imageData, 0, 0);
    // JPEG has no transparency: paint the uncovered corners a neutral dark grey.
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#2b2b2b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    if (!blob) throw new Error('El navegador no pudo codificar el panorama.');
    const fov = StitchCore.hfovDeg(sol.s), spanDeg = (layout.tMax - layout.tMin) * 180 / Math.PI, off = 200 * sol.share, [low, high] = fovRange(sol).map((v) => v.toFixed(1));
    result = { sol, layout, blob, dataUrl: await blobToDataUrl(blob), fov, spanDeg, warnings: warningsFor(sol), added: null };

    const box = $('stitchResult');
    box.replaceChildren(canvas,
      el('p', { textContent: `El panorama abarca ${spanDeg.toFixed(1)}° de rumbo, a ${layout.degPerPx.toFixed(4)}° por píxel (${layout.W} × ${layout.H} px), centrado en la foto ${sol.ref + 1}. El campo de visión horizontal de la cámara resultó de ${fov.toFixed(1)}°${off < 50 ? `${low === high ? '' : `, probablemente entre ${low}° y ${high}°`}. Los ángulos del panorama tienen la misma incertidumbre relativa, ${off < 1 ? 'aquí menos del 1 %' : `aquí en torno al ${Math.round(off)} %`}.` : ', pero estas fotos apenas permiten fijarlo. No midas ángulos en este panorama.'}` }),
      ...result.warnings.map((text) => el('p', { className: 'stitch-warning', textContent: text })),
      el('p', { className: 'hint', textContent: 'Esta es una imagen derivada, no una fotografía. Cada parte proviene de la foto cuyo centro está más cerca, con uniones duras y sin mezclas. A lo ancho del panorama, la distancia horizontal es el rumbo, así que los ángulos horizontales se leen directamente, con la exactitud indicada arriba; la distancia vertical no es proporcional al ángulo. Conserva las fotos originales y descarga el registro, que enumera cada punto usado, si se halló o se puso a mano, y una huella de cada fuente.' }));
    box.hidden = false;
    renderPairs();
    $('stitchAdd').hidden = false;
    $('stitchRecord').hidden = false;
    setStatus('Revisa las uniones en la vista previa antes de añadirlo. Si editas puntos, habrá que generar otra vista previa.');
  }

  function add() {
    if (!result || !result.blob || result.added) return;
    if (result.blob.size > MAX_IMAGE_FILE_BYTES || loadedImageBytes() + result.blob.size > MAX_TOTAL_IMAGE_FILE_BYTES) {
      setStatus('El panorama haría que el proyecto superara su límite de 45 MB. Quita una foto que ya no necesites y vuelve a crearlo.', true);
      return;
    }
    const image = new Image();
    image.onload = () => {
      result.added = addFittedLayer(`Panorama de ${layers.length} fotos (derivado, ${result.layout.degPerPx.toFixed(4)}° por px)`, image);
      $('stitchAdd').hidden = true;
      setStatus('Añadido a las capas. Si puede llegar a ser evidencia, descarga también el registro.');
    };
    image.onerror = () => setStatus('No se pudo cargar la imagen unida.', true);
    image.src = result.dataUrl;
  }

  async function sha256(bytes) {
    if (!window.crypto || !crypto.subtle) return null; // needs https or localhost
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  }

  const dataUrlBytes = (url) => Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  const round = (a) => Array.from(a, (v) => Math.round(v * 10) / 10);

  async function downloadRecord() {
    if (!result || !result.blob) return;
    const { sol, layout } = result;
    const record = {
      format: 'geolocator-stitch-record',
      version: 1,
      created: new Date().toISOString(),
      note: 'Imagen derivada. Los hashes son SHA-256 de los bytes de imagen guardados en el proyecto de Geolocator (null si la página no se sirvió por https o localhost). Los puntos son coordenadas de píxel a resolución completa, primero x y luego y.',
      method: {
        library: OPENCV,
        detector: 'AKAZE (valores predeterminados de OpenCV), sobre una copia de como máximo 1600 px en el lado largo. Si una foto da menos de 800 puntos, las fotos de menos de 1600 px se amplían como máximo tres veces, con el umbral de detección dividido por el mismo factor. La escala usada para cada foto figura junto a ella',
        matching: 'Hamming por fuerza bruta, razón del vecino más próximo 0,75, homografía RANSAC a 3 px (escala de trabajo) para descartar atípicos; los pares con menos de 8 supervivientes no conservan puntos automáticos',
        byHand: 'puntos puestos por quien investiga en el editor de pares, haciendo clic en las fotos tal como se muestran',
        model: 'cámara girada en torno a un punto fijo; un campo de visión común, el de menor error sobre todos los puntos juntos (de los pares con al menos 12 puntos, si los hay); rotación ajustada por cada par vecino por mínimos cuadrados sobre todos los puntos, encadenada desde la foto de referencia',
        projection: 'cilíndrica en torno a la foto de referencia; las columnas son rumbo y las filas, altura en un cilindro unitario',
        seams: 'duras; cada píxel de salida viene de la foto cuyo centro está más cerca en ángulo',
        blending: 'none'
      },
      sources: await Promise.all(layers.map(async (layer, i) => ({
        order: i + 1, name: layer.name, ...size(layer), scaleForPoints: Math.round(scales[i] * 1000) / 1000, sha256: await sha256(dataUrlBytes(layer.image.src))
      }))),
      result: {
        layerName: result.added ? result.added.name : null,
        width: layout.W,
        height: layout.H,
        format: 'image/jpeg, calidad 0,92',
        sha256: await sha256(new Uint8Array(await result.blob.arrayBuffer())),
        referencePhoto: sol.ref + 1,
        fieldOfViewDeg: result.fov,
        fieldOfViewProbablyBetweenDeg: Number.isFinite(sol.share) ? fovRange(sol) : null,
        spanDeg: result.spanDeg,
        degreesPerPixel: layout.degPerPx,
        leftEdgeDegFromReferenceCentre: layout.tMin * 180 / Math.PI,
        rotations: sol.R.map((r) => r.map((v) => Math.round(v * 1e6) / 1e6))
      },
      pairs: pairs.map((p, i) => ({
        photos: [i + 1, i + 2],
        candidateMatches: p.matches,
        fitPx: sol.fits[i].rmse,
        fitDeg: sol.fits[i].rmseDeg,
        found: { left: round(p.auto.pa), right: round(p.auto.pb) },
        placedByHand: { left: round(p.hand.pa), right: round(p.hand.pb) }
      })),
      warnings: result.warnings
    };
    const link = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(record, null, 1)], { type: 'application/json' })), download: `stitch-record-${record.created.slice(0, 19).replace(/[:T]/g, '-')}.json` });
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const dialog = $('stitchDialog');
    if (!dialog) return;
    $('stitchRun').onclick = run;
    $('stitchRestart').onclick = () => { reset(); renderList(); };
    $('stitchBuild').onclick = build;
    $('stitchAdd').onclick = add;
    $('stitchRecord').onclick = downloadRecord;
    dialog.addEventListener('close', reset);
    window.addEventListener('resize', () => { if (editing >= 0) drawEditor(); });
  });

  window.openStitch = openStitch;
  window.closeStitch = closeStitch;
})();
