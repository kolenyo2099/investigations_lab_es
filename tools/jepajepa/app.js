// Image and video search. One collection of pictures and video frames, saved in this
// browser (OPFS), looked at as groups of look-alikes, as a grid or as a map, and searched
// with a picture or with words. Everything runs in the page.
// The same file the tool used to bundle, loaded from jsDelivr at a pinned version:
// a bundled copy tripped GitHub's secret scanner on a random identifier in the minified code.
import * as T from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';

// SigLIP 2 base (Apache-2.0, google/siglip2-base-patch16-224), ONNX export pinned by commit.
const MODEL = { id: 'onnx-community/siglip2-base-patch16-224-ONNX', revision: 'ba1f3b0843f24bc5417d38e19c37b287d719b2f4', dim: 768, label: 'SigLIP 2 base' };
// Grounding DINO tiny (Apache-2.0), used only to check description results for boxes.
const DETECTOR = { id: 'onnx-community/grounding-dino-tiny-ONNX', revision: 'ff690b0a8050566c290287545bd059350f3e9096', threshold: 0.3 };
const DIM = MODEL.dim, THUMB = 256, VIEW_MAX = 1280;

T.env.allowLocalModels = false;
T.env.useBrowserCache = true;

// The example (../learn/) opens this page with ?learn. Its collection is kept apart from people's own and starts empty.
// What the models made of its pictures and words comes along (samples/known.json, made by tests/record.cjs), found by the
// SHA-256 of the file (and the number of the frame) or by the words. Anything else goes to the models as usual.
const LEARN = new URLSearchParams(location.search).has('learn'), STORE = LEARN ? 'jepajepa-learn' : 'jepajepa-v2';
let knownP = null, ran = false; // ran: the image model was used for the files just added
const known = () => (knownP ??= fetch('samples/known.json').then(r => r.json()).then(({ keys, vectors, boxes }) => {
  const all = new Float32Array(Uint8Array.from(atob(vectors), c => c.charCodeAt(0)).buffer);
  return { vecs: new Map(keys.map((k, i) => [k, all.subarray(i * DIM, (i + 1) * DIM)])), boxes: new Map(Object.entries(boxes)) };
}).catch(() => ({ vecs: new Map(), boxes: new Map() })));
const sumOf = async (f) => LEARN ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', await f.arrayBuffer()))].map(x => x.toString(16).padStart(2, '0')).join('') : undefined;

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (n) => n.toLocaleString('es');
const plural = (n, one, many = one + 's') => `${nf(n)} ${n === 1 ? one : many}`;
const fmtT = (s) => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
const mb = (b) => b < 1e6 ? `${Math.max(1, Math.round(b / 1e3))} KB` : `${(b / 1e6).toFixed(b < 1e8 ? 1 : 0)} MB`;
const tick = () => new Promise(r => setTimeout(r, 0));

// ---------------------------------------------------------------- collection state
let items = [];                      // {id,name,kind:'image'|'frame',src,t,key,w,h,to,tl,vm}
let emb = new Int8Array(0);          // n*DIM, each vector scaled to int8
let norms = new Float32Array(0);     // norm of each int8 vector
let thumbs = new Uint8Array(0), thumbsUsed = 0;
let nextId = 0, k = 0;
let groups = null, xy = null, mapSampled = false; // derived; null when stale
let dir = null, viewsDir = null;
let gen = 0;                         // bumped whenever the collection or grouping changes
function stale() { groups = xy = null; gen++; map.pts = []; }

function grow(arr, need, Ctor) {
  if (need <= arr.length) return arr;
  const out = new Ctor(Math.max(need, arr.length * 2, 1024));
  out.set(arr); return out;
}
function addVector(vec) {
  let max = 0; for (const x of vec) max = Math.max(max, Math.abs(x));
  const n = items.length, s = max ? 127 / max : 0;
  emb = grow(emb, (n + 1) * DIM, Int8Array); norms = grow(norms, n + 1, Float32Array);
  let nn = 0;
  for (let d = 0; d < DIM; d++) { const q = Math.round(vec[d] * s); emb[n * DIM + d] = q; nn += q * q; }
  norms[n] = Math.sqrt(nn) || 1;
}
function addThumb(bytes) {
  thumbs = grow(thumbs, thumbsUsed + bytes.length, Uint8Array);
  thumbs.set(bytes, thumbsUsed); const off = thumbsUsed; thumbsUsed += bytes.length; return off;
}
const unit = (i) => { const v = new Float32Array(DIM), nrm = norms[i]; for (let d = 0; d < DIM; d++) v[d] = emb[i * DIM + d] / nrm; return v; };

// Exhaustive cosine ranking of every item. ~40 ms per 50,000 items; no approximate index,
// so nothing is skipped.
function rank(q) {
  const n = items.length, sims = new Float32Array(n);
  let qn = 0; for (const x of q) qn += x * x; qn = Math.sqrt(qn) || 1;
  for (let i = 0; i < n; i++) { let s = 0; const o = i * DIM; for (let d = 0; d < DIM; d++) s += q[d] * emb[o + d]; sims[i] = s / (qn * norms[i]); }
  return Array.from(sims.keys()).sort((a, b) => sims[b] - sims[a]).map(i => ({ i, s: sims[i] }));
}

// ---------------------------------------------------------------- thumbnails
const urlCache = new Map();
function thumbUrl(it) {
  let u = urlCache.get(it.id);
  if (u) return u;
  u = URL.createObjectURL(new Blob([thumbs.subarray(it.to, it.to + it.tl)], { type: 'image/jpeg' }));
  urlCache.set(it.id, u);
  if (urlCache.size > 3000) { const [id, old] = urlCache.entries().next().value; URL.revokeObjectURL(old); urlCache.delete(id); }
  return u;
}
const toBytes = (canvas, q) => new Promise((res, rej) => canvas.toBlob(b => b ? b.arrayBuffer().then(a => res(new Uint8Array(a)), rej) : rej(new Error('No se pudo codificar la imagen')), 'image/jpeg', q));
function scaled(src, w, h, max) {
  const s = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c;
}

// Whether a video frame still shows the scene of the frame before it. Both are compared as small gray pictures, one moved
// over the other a little, because cameras move. The model alone cannot tell: to it, all scenes of an old black-and-white
// film are alike.
const GRAY = 24;
function small(canvas) { // each of its values is the mean of a square of the picture
  const n = GRAY * 4, c = document.createElement('canvas'), a = new Float32Array(GRAY * GRAY); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high'; x.drawImage(canvas, 0, 0, n, n); const d = x.getImageData(0, 0, n, n).data;
  for (let i = 0; i < n * n; i++) a[(i / n >> 2) * GRAY + (i % n >> 2)] += (0.3 * d[4 * i] + 0.59 * d[4 * i + 1] + 0.11 * d[4 * i + 2]) / 16; return a;
}
function sameScene(a, b) {
  let diff = 0; for (let i = 0; i < a.length; i++) diff += Math.abs(a[i] - b[i]); if (diff / a.length < 4) return true;
  for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) {
    let n = 0, p = 0, q = 0, pp = 0, qq = 0, pq = 0;
    for (let y = Math.max(0, v); y < GRAY + Math.min(0, v); y++) for (let x = Math.max(0, u); x < GRAY + Math.min(0, u); x++) { const s = a[y * GRAY + x], t = b[(y - v) * GRAY + x - u]; n++; p += s; q += t; pp += s * s; qq += t * t; pq += s * t; }
    if ((pq - p * q / n) / Math.sqrt((pp - p * p / n) * (qq - q * q / n) || 1) >= 0.7) return true; // how well the two fit, from -1 to 1
  }
  return false;
}

// ---------------------------------------------------------------- storage (OPFS)
const FILES = ['emb.bin', 'norms.bin', 'thumbs.bin'];
async function writeFile(d, name, data) { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); }
async function readFile(d, name) { return (await (await d.getFileHandle(name)).getFile()).arrayBuffer(); }

async function save() {
  if (!dir) return;
  const n = items.length;
  await writeFile(dir, 'emb.bin', emb.slice(0, n * DIM));
  await writeFile(dir, 'norms.bin', norms.slice(0, n));
  await writeFile(dir, 'thumbs.bin', thumbs.slice(0, thumbsUsed));
  await saveMeta(); // last: it is the commit marker that load() trusts
}
async function saveMeta() {
  if (!dir) return;
  const n = items.length;
  await writeFile(dir, 'meta.json', JSON.stringify({ schema: 1, model: MODEL.id, revision: MODEL.revision, dim: DIM, n, nextId, k, items, groups: groups && Array.from(groups), xy: xy && Array.from(xy, v => Math.round(v * 1000) / 1000), mapSampled }));
}

async function load() {
  try {
    const root = await navigator.storage.getDirectory();
    if (LEARN) try { await root.removeEntry(STORE, { recursive: true }); } catch { }
    dir = await root.getDirectoryHandle(STORE, { create: true });
    viewsDir = await dir.getDirectoryHandle('views', { create: true });
    if (!LEARN) try { await root.getFileHandle('version.json'); $('#old-note').hidden = false; } catch { }
    let meta; try { meta = JSON.parse(new TextDecoder().decode(await readFile(dir, 'meta.json'))); } catch { return; }
    if (meta.model !== MODEL.id || meta.dim !== DIM) return;
    const [e, nr, th] = await Promise.all(FILES.map(f => readFile(dir, f)));
    if (e.byteLength !== meta.n * DIM || nr.byteLength !== meta.n * 4) throw new Error('La colección guardada está incompleta.');
    emb = new Int8Array(e); norms = new Float32Array(nr); thumbs = new Uint8Array(th); thumbsUsed = thumbs.length;
    items = meta.items; nextId = meta.nextId; k = meta.k || 0;
    groups = meta.groups && Int32Array.from(meta.groups); xy = meta.xy && Float32Array.from(meta.xy, v => v ?? NaN); mapSampled = !!meta.mapSampled;
    if (groups && groups.length !== items.length) groups = xy = null;
  } catch (err) {
    dir = null;
    msg('Este navegador no permite que la herramienta guarde una colección (' + err.message + '). Puedes ver archivos, pero desaparecerán al cerrar la pestaña.');
  }
}

async function saveView(id, blob) { if (viewsDir) try { await writeFile(viewsDir, id + '.bin', blob); return true; } catch { } return false; }
async function viewBlob(it) {
  if (it.vm && viewsDir) try { return new Blob([await readFile(viewsDir, it.id + '.bin')], { type: it.vm }); } catch { }
  return new Blob([thumbs.subarray(it.to, it.to + it.tl)], { type: 'image/jpeg' });
}

// ---------------------------------------------------------------- models
let device = null, vis = null, txt = null, det = null;
async function pickDevice() {
  if (device) return device;
  try { device = (navigator.gpu && await navigator.gpu.requestAdapter()) ? 'webgpu' : 'wasm'; } catch { device = 'wasm'; }
  return device;
}
function progressCb(label, size) {
  const files = {};
  return (p) => {
    if (p.status !== 'progress' || !p.total) return;
    files[p.file] = [p.loaded, p.total];
    let l = 0; for (const [a] of Object.values(files)) l += a;
    setProg(l / (size * 1e6), `Descargando ${label}: ${mb(l)} de unos ${size} MB. Solo ocurre una vez; el navegador guarda una copia.`);
  };
}
async function loadVision() {
  if (vis) return vis;
  const dev = await pickDevice(), opt = { revision: MODEL.revision, progress_callback: progressCb('el modelo de imágenes', 95) };
  const proc = await T.AutoProcessor.from_pretrained(MODEL.id, opt);
  let model;
  try { model = await T.SiglipVisionModel.from_pretrained(MODEL.id, { ...opt, device: dev, dtype: 'q8' }); }
  catch (e) { if (dev !== 'webgpu') throw e; device = 'wasm'; model = await T.SiglipVisionModel.from_pretrained(MODEL.id, { ...opt, device: 'wasm', dtype: 'q8' }); }
  return (vis = { proc, model });
}
async function loadText() {
  if (txt) return txt;
  const opt = { revision: MODEL.revision, progress_callback: progressCb('el modelo de texto', 318) };
  const tok = await T.AutoTokenizer.from_pretrained(MODEL.id, opt);
  const model = await T.SiglipTextModel.from_pretrained(MODEL.id, { ...opt, device: 'wasm', dtype: 'q8' });
  return (txt = { tok, model });
}
async function loadDetector() {
  if (det) return det;
  const dev = await pickDevice(), opt = { revision: DETECTOR.revision, progress_callback: progressCb('el detector de objetos', dev === 'webgpu' ? 361 : 205) };
  try { det = await T.pipeline('zero-shot-object-detection', DETECTOR.id, { ...opt, device: dev, dtype: dev === 'webgpu' ? 'fp16' : 'q8' }); }
  catch (e) { if (dev !== 'webgpu') throw e; det = await T.pipeline('zero-shot-object-detection', DETECTOR.id, { ...opt, device: 'wasm', dtype: 'q8' }); }
  return det;
}
const splitVecs = (data, n) => Array.from({ length: n }, (_, i) => data.subarray(i * DIM, (i + 1) * DIM));
async function embedImages(canvases, sums) { // sums: only with ?learn, what each picture is found by
  const have = LEARN && (await known()).vecs; if (have && sums.every(k => have.has(k))) return sums.map(k => have.get(k));
  const { proc, model } = await loadVision(); ran = true;
  const inputs = await proc(canvases.map(c => T.RawImage.fromCanvas(c)));
  const { pooler_output } = await model(inputs), vecs = splitVecs(pooler_output.data, canvases.length);
  if (have) sums.forEach((k, i) => have.set(k, vecs[i]));
  return vecs;
}
async function embedText(q) {
  const have = LEARN && (await known()).vecs, words = q.toLowerCase(); if (have?.has(words)) return have.get(words);
  const { tok, model } = await loadText();
  // SigLIP 2 was trained on lower-case text padded to 64 tokens.
  const inputs = tok([q.toLowerCase()], { padding: 'max_length', max_length: 64, truncation: true });
  const { pooler_output } = await model(inputs), vec = pooler_output.data.slice(0, DIM);
  if (have) have.set(words, vec);
  return vec;
}

// ---------------------------------------------------------------- bring in
const isMedia = (f) => /^(image|video)\//.test(f.type) || /\.(jpe?g|png|gif|webp|bmp|avif|mp4|m4v|mov|webm|mkv|ogv)$/i.test(f.name);
const isVideo = (f) => f.type.startsWith('video/') || /\.(mp4|m4v|mov|webm|mkv|ogv)$/i.test(f.name);
const fileKey = (f) => `${f.webkitRelativePath || f.name}|${f.size}|${f.lastModified}`;
let busy = false;

function videoFrames(file, every, max, onFrame) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video'), url = URL.createObjectURL(file);
    v.muted = true; v.preload = 'auto';
    const done = (e) => { URL.revokeObjectURL(url); v.removeAttribute('src'); v.load(); e ? reject(e) : resolve(); };
    const seek = (t) => new Promise((ok, no) => {
      const to = setTimeout(() => { v.onseeked = null; no(new Error('timeout')); }, 8000);
      v.onseeked = () => { clearTimeout(to); v.onseeked = null; ok(); };
      v.currentTime = t;
    });
    v.onerror = () => done(new Error('este navegador no puede reproducirlo'));
    v.onloadedmetadata = async () => {
      try {
        if (!v.videoWidth || !isFinite(v.duration)) throw new Error('este navegador no puede reproducirlo');
        const count = Math.min(max, Math.max(1, Math.floor(v.duration / every)));
        const step = v.duration / count;
        for (let i = 0; i < count; i++) {
          const t = Math.min(v.duration - 0.05, i * step + Math.min(step / 2, every / 2));
          try { await seek(t); } catch { continue; }
          await onFrame(scaled(v, v.videoWidth, v.videoHeight, VIEW_MAX), t, v.duration, i, count);
        }
        done();
      } catch (e) { done(e); }
    };
    v.src = url;
  });
}

async function ingest(fileList) {
  if (busy) return;
  const list = Array.from(fileList);
  if (!list.length) return;
  busy = true; ran = !LEARN; show('import'); msg(''); $('#drop').inert = true;
  const rep = { images: 0, videos: [], failed: [], other: [], dup: 0, before: items.length };
  const have = new Set(items.flatMap(it => [it.key, it.vkey]).filter(Boolean));
  const media = [];
  for (const f of list) {
    if (isMedia(f)) files.set(fileKey(f), f);
    if (!isMedia(f)) rep.other.push(f.name);
    else if (have.has(fileKey(f))) rep.dup++;
    else media.push(f);
  }
  try {
    if (media.length) {
      if (navigator.storage?.persist) navigator.storage.persist().catch(() => { });
      setProg(0, 'Cargando el modelo de imágenes.');
      if (!LEARN) await loadVision();
      const every = Math.max(0.2, +$('#opt-every').value || 1), max = Math.max(1, +$('#opt-max').value || 600);
      const B = device === 'webgpu' ? 8 : 1; // pictures at a time. In the 8-bit model they change each other's numbers a little, and on the processor several at once are no faster
      let batch = [];
      const flush = async () => {
        if (!batch.length) return;
        const vecs = await embedImages(batch.map(b => b.canvas), batch.map(b => b.meta.sum));
        for (let j = 0; j < batch.length; j++) {
          const b = batch[j], id = nextId++;
          const tc = scaled(b.canvas, b.canvas.width, b.canvas.height, THUMB);
          const tb = await toBytes(tc, 0.8);
          const view = b.view || new Blob([await toBytes(b.canvas, 0.85)], { type: 'image/jpeg' });
          const vm = await saveView(id, view) ? view.type || 'image/jpeg' : null;
          addVector(vecs[j]);
          items.push({ id, ...b.meta, to: addThumb(tb), tl: tb.length, vm });
        }
        batch = []; stale();
      };
      for (let fi = 0; fi < media.length; fi++) {
        const f = media[fi], key = fileKey(f), sum = await sumOf(f), label = `el archivo ${nf(fi + 1)} de ${nf(media.length)}`;
        if (isVideo(f)) {
          let got = 0, last = null; // last: the frame before, small
          try {
            await videoFrames(f, every, max, async (canvas, t, dur, i, count) => {
              const now = small(canvas), cut = !!last && !sameScene(last, now); last = now;
              batch.push({ canvas, meta: { name: f.name, kind: 'frame', src: f.name, t, key: key + '#' + t.toFixed(2), vkey: key, sum: sum && `${sum} ${i + 1}/${count}`, cut, w: canvas.width, h: canvas.height } });
              got++;
              setProg((fi + (i + 1) / count) / media.length, `Leyendo ${label}: ${f.name}, fotograma ${nf(i + 1)} de ${nf(count)} (${fmtT(t)} de ${fmtT(dur)}).`);
              if (batch.length >= B) await flush();
            });
            await flush();
            rep.videos.push({ name: f.name, frames: got });
          } catch (e) { await flush(); got ? rep.videos.push({ name: f.name, frames: got }) : rep.failed.push(`${f.name} (${e.message})`); }
        } else {
          setProg(fi / media.length, `Leyendo ${label}: ${f.name}.`);
          try {
            const bmp = await createImageBitmap(f);
            batch.push({ canvas: scaled(bmp, bmp.width, bmp.height, 512), view: f, meta: { name: f.webkitRelativePath || f.name, kind: 'image', src: null, t: null, key, sum, w: bmp.width, h: bmp.height } });
            bmp.close(); rep.images++;
            if (batch.length >= B) await flush();
          } catch { rep.failed.push(`${f.name} (el navegador no puede abrir esta imagen)`); }
        }
      }
      await flush();
      setProg(1, 'Guardando la colección en este navegador.');
      await save();
    }
  } catch (e) {
    rep.error = e.message || String(e);
    try { await save(); } catch { }
  } finally {
    busy = false; $('#prog').hidden = true; $('#drop').inert = false;
  }
  renderReview(rep);
}

// ---------------------------------------------------------------- 2. check
async function renderReview(rep) {
  const added = items.length - rep.before, frames = rep.videos.reduce((a, v) => a + v.frames, 0);
  const list = [], ck = (st, html) => list.push(`<li class="ck ${st}"><span class="ic" aria-hidden="true">${st === 'ok' ? '✓' : st === 'warn' ? '!' : '✕'}</span><span><span class="sr">${st === 'ok' ? 'Hecho: ' : st === 'warn' ? 'Aviso: ' : 'Problema: '}</span>${html}</span></li>`);
  if (rep.imported) ck(rep.imported.n ? 'ok' : 'warn', `${plural(rep.imported.n, 'imagen añadida', 'imágenes añadidas')} desde ${esc(rep.imported.name)}. Un archivo de colección solo trae miniaturas, así que se abren a ese tamaño.`);
  if (rep.images) ck('ok', `${plural(rep.images, 'imagen añadida', 'imágenes añadidas')}.`);
  for (const v of rep.videos) ck('ok', `${esc(v.name)} dio ${plural(v.frames, 'fotograma')}, ${(+$('#opt-every').value || 1) === 1 ? 'uno por segundo' : `uno cada ${+$('#opt-every').value} segundos`}.`);
  if (rep.failed.length) ck(added ? 'warn' : 'bad', `No se ${rep.failed.length === 1 ? 'pudo leer' : 'pudieron leer'} ${plural(rep.failed.length, 'archivo')}: ${rep.failed.slice(0, 8).map(esc).join('; ')}${rep.failed.length > 8 ? '; y otros' : ''}.`);
  if (rep.dup) ck('warn', `${rep.imported ? plural(rep.dup, 'imagen', 'imágenes') : plural(rep.dup, 'archivo')} ya ${rep.dup === 1 ? 'estaba' : 'estaban'} en la colección y no se ${rep.dup === 1 ? 'volvió' : 'volvieron'} a añadir.${rep.imported ? '' : ' Sus momentos se pueden volver a ver en esta visita.'}`);
  if (rep.other.length) ck('warn', `${plural(rep.other.length, 'archivo')} ${rep.other.length === 1 ? 'no es una imagen ni un video y se omitió' : 'no son imágenes ni videos y se omitieron'}: ${rep.other.slice(0, 5).map(esc).join(', ')}${rep.other.length > 5 ? ' y otros' : ''}.`);
  if (rep.error) ck('bad', `La lectura se detuvo con un error: ${esc(rep.error)}. Se conserva lo leído antes del error.`);
  if (added && !rep.imported && !ran) ck('ok', `Lo que el modelo ${MODEL.label} obtuvo de estos archivos venía con el ejemplo, así que no tuvo que ejecutarse.`);
  else if (added && !rep.imported) ck(device === 'webgpu' ? 'ok' : 'warn', device === 'webgpu' ? `El modelo ${MODEL.label} se ejecutó en la tarjeta gráfica de esta computadora.` : `Este navegador no tiene WebGPU, así que el modelo ${MODEL.label} se ejecutó en el procesador. Es más lento, y sus números pueden diferir un poco de los de una tarjeta gráfica.`);
  let used = ''; try { const est = await navigator.storage.estimate(); used = `. Con los modelos en caché, esta herramienta usa unos ${mb(est.usage || 0)} del almacenamiento del navegador`; } catch { }
  ck(dir ? 'ok' : 'warn', dir ? `La colección ahora tiene ${plural(items.length, 'imagen', 'imágenes')}${used}. La colección se queda en este navegador hasta que la borres.` : `La colección tiene ${plural(items.length, 'imagen', 'imágenes')}, pero no se puede guardar en este navegador, así que desaparecerá al cerrar la pestaña.`);
  $('#rev').innerHTML = `<div>
      <p class="eyebrow">Revisa lo que se leyó</p>
      <h2>${!added ? 'No se añadió nada nuevo' : added === frames ? `${plural(frames, 'fotograma de video añadido', 'fotogramas de video añadidos')}` : `${plural(added, 'imagen añadida', 'imágenes añadidas')}${frames ? `, ${nf(frames)} de ellas fotogramas de video` : ''}`}</h2>
      <ul class="checks">${list.join('')}</ul>
      <p class="note">El modelo describe ahora cada imagen como una lista de números, y las imágenes con números similares le parecen similares. Los grupos y las búsquedas no usan nada más. El modelo no ha buscado nada en particular, y puede equivocarse de maneras que parecen convincentes.</p>
    </div>
    <div class="rev-side">
      ${items.length ? '<button class="btn pri lg" type="button" id="rev-go">Abrir la colección</button>' : ''}
      <button class="btn" type="button" id="rev-add">Añadir más archivos</button>
    </div>`;
  $('#rev-go')?.addEventListener('click', () => openWork('clusters'));
  $('#rev-add').addEventListener('click', () => $('#file').click());
  show('review');
  $('#rev-go')?.focus();
}

// ---------------------------------------------------------------- screens
let view = 'clusters', filter = '', stacked = true;
const LIMITS = 'El número bajo una imagen indica qué tan cerca está, y solo significa algo dentro de esta búsqueda: no es un nivel de confianza ni una probabilidad. Si lo que buscas no está aquí, puede que aun así esté en la colección. Al modelo se le pueden escapar cosas pequeñas, recortadas, invertidas, regrabadas, tapadas con texto o vistas desde otro ángulo, o que caigan entre los fotogramas muestreados. Revisa el material antes de concluir que algo no está.';
// The object detector reads English only, unlike the search model.
const EN_ONLY = 'El detector de objetos solo entiende inglés: para revisar con él, busca en inglés.';
function show(name) {
  for (const s of ['import', 'review', 'work']) $('#scr-' + s).hidden = s !== name;
  $('#hdr-add').hidden = name !== 'work';
  $('#hdr-count').textContent = items.length ? plural(items.length, 'imagen', 'imágenes') + ' en la colección' : '';
  if (name === 'import') renderSaved();
}
function openWork(v) { show('work'); renderFilter(); setView(v || view); }
function setView(v) {
  if (v === 'search' && !search) v = 'clusters';
  const moved = v !== view; view = v;
  $('#v-search').hidden = !search;
  for (const b of document.querySelectorAll('#views button')) { b.classList.toggle('on', b.dataset.view === v); b.setAttribute('aria-pressed', b.dataset.view === v); }
  for (const p of document.querySelectorAll('[data-view-panel]')) p.hidden = p.dataset.viewPanel !== v;
  for (const s of document.querySelectorAll('[data-for]')) s.hidden = !s.dataset.for.split(' ').includes(v);
  if (moved) toTop();
  draw();
}
const toTop = () => { $('#main').scrollTop = 0; $('#scr-work').scrollTop = 0; };
function draw() {
  const n = listed().length; $('#list-n').textContent = n ? ` ${nf(n)}` : '';
  ({ clusters: renderClusters, all: renderAll, map: renderMap, list: renderList, search: renderSearch })[view]();
}
function renderSaved() {
  $('#saved').innerHTML = items.length ? `<button class="sample" type="button" id="open-saved"><span class="peek">${items.filter((_, i) => i % Math.ceil(items.length / 5) === 0).slice(0, 5).map(it => `<img src="${thumbUrl(it)}" alt="">`).join('')}</span><strong>Abrir tu colección</strong><span class="muted">${plural(items.length, 'imagen', 'imágenes')} en este navegador</span><span class="go">Abrir</span></button>` : '';
  $('#open-saved')?.addEventListener('click', () => openWork());
}
function msg(t) { const m = $('#imp-msg'); m.hidden = !t; m.textContent = t; m.classList.toggle('err', !!t); }
function setProg(f, text) {
  if (!$('#scr-work').hidden) { $('#work-status').hidden = !text; $('#ws-fill').style.width = Math.round(Math.min(1, f) * 100) + '%'; $('#ws-text').textContent = text; return; }
  $('#prog').hidden = false; $('#prog-fill').style.width = Math.round(Math.min(1, f) * 100) + '%'; $('#prog-text').textContent = text;
}
const label = (it) => it.src ? `${it.src} en ${fmtT(it.t)}` : it.name;
const base = (s) => s.split('/').pop();

// ---------------------------------------------------------------- what is shown: a filter, and repeats stacked
const videoOf = (it) => it.vkey || it.src;
function renderFilter() {
  const vids = new Map(); for (const it of items) if (it.src) vids.set(videoOf(it), it.src);
  const imgs = items.some(it => !it.src);
  if (filter && filter !== 'img' && filter !== 'vid' && !vids.has(filter)) filter = '';
  $('#src').innerHTML = `<option value="">Todo</option>${imgs && vids.size ? '<option value="img">Solo imágenes</option><option value="vid">Solo fotogramas de video</option>' : ''}${[...vids].map(([id, name]) => `<option value="${esc(id)}">${esc(name)}</option>`).join('')}`;
  $('#src').value = filter; $('#src-f').hidden = !vids.size;
}
const passes = (i) => { const it = items[i]; return !filter || (filter === 'img' ? !it.src : filter === 'vid' ? !!it.src : videoOf(it) === filter); };
// Frames that follow one another in a video, look almost the same to the model and still show the same scene are shown as one picture.
// Nothing is dropped: the stack says how many it holds, and the viewer steps through every frame.
const ALIKE = 0.93; let stackGen = -1, stackOf = null;
function stacks() {
  if (stackGen === gen && stackOf?.length === items.length) return stackOf;
  stackOf = new Int32Array(items.length);
  for (let i = 1, r = 0, q = items.length ? unit(0) : null; i < items.length; i++) {
    let s = 0;
    if (items[i].src && videoOf(items[i]) === videoOf(items[r])) { const o = i * DIM; for (let d = 0; d < DIM; d++) s += q[d] * emb[o + d]; s /= norms[i]; }
    if (s < ALIKE || items[i].cut) { r = i; q = unit(i); }
    stackOf[i] = r;
  }
  stackGen = gen; return stackOf;
}
// rows: [{i, s?, det?}] in order. Each stack appears where its first member does.
function fold(rows) {
  if (!stacked) return rows.map(r => ({ ...r, all: [r.i] }));
  const st = stacks(), by = new Map();
  for (const r of rows) { const had = by.get(st[r.i]); if (!had) { by.set(st[r.i], { ...r, all: [r.i] }); continue; } had.all.push(r.i); if (r.s > had.s) had.s = r.s; had.det = had.det?.boxes.length ? had.det : r.det || had.det; } // a stack carries its best score
  return [...by.values()];
}
let seq = []; // what the viewer steps through: every picture of the view, in the order shown
const setSeq = (tiles) => { seq = tiles.flatMap(t => [t.i, ...t.all.filter(i => i !== t.i).sort((a, b) => a - b)]); };

function tile(r) {
  const it = items[r.i], d = r.det, many = r.all?.length > 1, ts = many ? r.all.map(i => items[i].t) : [], time = !it.src ? '' : many ? `${fmtT(Math.min(...ts))} a ${fmtT(Math.max(...ts))}` : fmtT(it.t);
  return `<div class="tile${it.pick ? ' kept' : ''}${many ? ' stack' : ''}"><button class="im" type="button" data-i="${r.i}" aria-label="Abrir ${esc(label(it))}${many ? `, uno de ${r.all.length} fotogramas casi idénticos` : ''}"><img src="${thumbUrl(it)}" alt="" loading="lazy">${time ? `<span class="tm">${time}</span>` : ''}${many ? `<span class="ct">${r.all.length} iguales</span>` : ''}</button>
    <button class="star" type="button" data-star="${r.i}" aria-pressed="${!!it.pick}" aria-label="Seleccionar ${esc(label(it))}" title="${it.pick ? 'En tu selección' : 'Añadir a tu selección'}">${STAR}</button>
    <div class="cap"><span class="nm" title="${esc(it.src || it.name)}">${esc(base(it.src || it.name))}</span>${r.s != null ? `<span class="sc">${r.s.toFixed(search?.kind === 'text' ? 3 : 2)}</span>` : ''}${d ? `<span class="det ${d.boxes.length ? 'yes' : 'no'}">${d.boxes.length ? `Recuadro: ${esc(boxWords(d))}` : 'Detector: sin recuadro'}</span>` : ''}${it.note ? `<span class="nt">${esc(it.note)}</span>` : ''}</div></div>`;
}
// The detector looks for each word on its own: a box for “person” says nothing about the vest. So the words are named, best score first.
const boxWords = (d, score) => [...new Map(d.boxes.map(b => [b.word, b.score]).reverse())].sort((a, b) => b[1] - a[1]).map(([w, s]) => score ? `${w} ${s.toFixed(2)}` : w).join(', ');
const STAR = '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M10 2.2l2.4 5 5.4.7-4 3.8 1 5.4L10 14.5l-4.8 2.6 1-5.4-4-3.8 5.4-.7z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>';
// A tile again after the viewer closed: a note or a star may have changed.
const refreshed = (btn) => { const i = +btn.dataset.i, st = stacks(), hit = view === 'search' ? search.list.find(r => r.i === i) : null; return tile({ i, s: hit?.s, det: hit?.det, all: stacked ? seq.filter(j => st[j] === st[i]) : [i] }); };
const grid = (tiles) => `<div class="grid">${tiles.map(tile).join('')}</div>`;
const more = (left, step) => left > 0 ? `<p class="more-p"><button class="btn" type="button" data-more-tiles>Mostrar ${nf(Math.min(step, left))} más</button> <span class="hint">${nf(left)} sin mostrar</span></p>` : '';

// ---------------------------------------------------------------- groups
let worker = null, grouping = null;
function autoK(n) { return Math.max(2, Math.min(40, Math.round(Math.sqrt(n / 2)))); }
function computeGroups() {
  if (grouping) return grouping;
  const g0 = gen, n = items.length, vecs = new Float32Array(n * DIM);
  for (let i = 0; i < n; i++) vecs.set(unit(i), i * DIM);
  worker ||= new Worker('worker.js');
  grouping = new Promise((res, rej) => {
    worker.onmessage = (e) => e.data.error ? rej(new Error(e.data.error)) : res(e.data);
    worker.onerror = (e) => rej(new Error(e.message || 'Falló el proceso de agrupación.'));
    worker.postMessage({ vecs, n, dim: DIM, k: Math.min(k || autoK(n), n) }, [vecs.buffer]);
  }).then(async (r) => { if (g0 !== gen) return; groups = r.groups; xy = r.xy; mapSampled = r.sampled; await saveMeta(); })
    .finally(() => { grouping = null; });
  return grouping;
}
// True once the groups are there; until then the given line says what is happening.
async function needGroups(line, v) {
  if (items.length < 2) { line.textContent = 'Añade al menos dos imágenes para ver grupos.'; return false; }
  while (!groups) {
    line.textContent = `Comparando ${plural(items.length, 'imagen', 'imágenes')}.`;
    try { await computeGroups(); } catch (e) { line.textContent = 'Falló la agrupación: ' + e.message; return false; }
    if (view !== v) return false;
  }
  return true;
}
const COLORS = () => { const cs = getComputedStyle(document.documentElement); return Array.from({ length: 8 }, (_, i) => cs.getPropertyValue('--s' + (i + 1)).trim()); };
const openGroups = new Set();
function grouped() {
  const by = new Map();
  groups.forEach((g, i) => { if (!by.has(g)) by.set(g, []); by.get(g).push(i); });
  return [...by.entries()].sort((a, b) => b[1].length - a[1].length).map(([g, idx], r) => ({ g, idx, n: r + 1 }));
}
const columns = () => { const w = $('#main').clientWidth - 32; return Math.max(2, Math.floor((w + 12) / (tileSize() + 12))); };
const tileSize = () => Math.min(+$('#size').value, innerWidth < 600 ? 150 : 999);
async function renderClusters() {
  $('#k').value = k || Math.min(autoK(items.length), Math.max(2, items.length));
  const head = $('#cl-head');
  if (!groups) $('#groups').innerHTML = '';
  if (!await needGroups(head, 'clusters')) return;
  const col = COLORS(), cols = columns(), all = [];
  const list = grouped().map(x => ({ ...x, tiles: fold(x.idx.filter(passes).map(i => ({ i }))) })).filter(x => x.tiles.length);
  head.textContent = `${plural(list.length, 'grupo')} de imágenes que al modelo le parecen similares, de mayor a menor. Un grupo sirve para ojear, no es un hallazgo.`;
  $('#groups').innerHTML = list.map(({ g, idx, n, tiles }) => {
    const open = openGroups.has(g), size = idx.filter(passes).length; all.push(...tiles);
    return `<section class="grp"><header><span class="dot" style="background:${col[g % 8]}"></span><h3>Grupo ${n}</h3><span class="muted">${plural(size, 'imagen', 'imágenes')}</span>${tiles.length > cols ? `<button class="lnk" type="button" data-more="${g}" aria-expanded="${open}">${open ? 'Ver una fila' : `Ver todas`}</button>` : ''}</header>${grid(open ? tiles : tiles.slice(0, cols))}</section>`;
  }).join('') || '<p class="empty">No hay nada en esta selección.</p>';
  setSeq(all);
}

// ---------------------------------------------------------------- everything, in the order it was added
const STEP = 120; let allShown = STEP;
function renderAll() {
  const tiles = fold(items.map((_, i) => ({ i })).filter(({ i }) => passes(i))); setSeq(tiles);
  $('#res-all').innerHTML = tiles.length ? grid(tiles.slice(0, allShown)) + more(tiles.length - allShown, STEP) : '<p class="empty">No hay nada en esta selección.</p>';
}

// ---------------------------------------------------------------- map: pictures at their UMAP position, pushed apart
const map = { x: 0, y: 0, s: 1, size: 40, bmps: new Map(), pts: [] };
async function renderMap() {
  $('#map-note').hidden = false;
  if (!await needGroups($('#map-note'), 'map')) return;
  $('#map-note').textContent = 'Las imágenes cercanas le parecen similares al modelo. Las distancias son aproximadas, y el color del marco indica el grupo.' + (mapSampled ? ' El mapa contiene 4000 imágenes repartidas uniformemente; las demás vistas las contienen todas.' : '');
  layoutMap(); paintMap();
}
function layoutMap() {
  const box = $('#map').parentElement.getBoundingClientRect(), W = box.width, H = box.height, pad = 40;
  const tiles = fold(items.map((_, i) => ({ i })).filter(({ i }) => passes(i) && (!xy || Number.isFinite(xy[i * 2]))));
  const pts = tiles.map((t, j) => ({ i: t.i, n: t.all.length, x: xy ? xy[t.i * 2] : j, y: xy ? xy[t.i * 2 + 1] : 0 })); setSeq(tiles);
  map.pts = pts; map.x = map.y = 0; map.s = 1; if (!pts.length) return;
  const ext = (f) => { let a = Infinity, b = -Infinity; for (const p of pts) { a = Math.min(a, p[f]); b = Math.max(b, p[f]); } return [a, b]; };
  // The axes have no meaning of their own, so each is stretched to fill the space.
  const [x0, x1] = ext('x'), [y0, y1] = ext('y');
  map.size = Math.max(14, Math.min(84, Math.sqrt(W * H * 0.3 / pts.length)));
  // Half the position is the rank along the axis, so one distant cluster does not squeeze the rest into a corner.
  const spread = (f, a, b) => { const r = new Map([...pts].sort((p, q) => p[f] - q[f]).map((p, j) => [p, j / (pts.length - 1 || 1)])); return (p) => b > a ? (p[f] - a) / (b - a) / 2 + r.get(p) / 2 : 0.5; };
  const fx = spread('x', x0, x1), fy = spread('y', y0, y1);
  for (const p of pts) { p.px = pad + fx(p) * (W - 2 * pad); p.py = pad + fy(p) * (H - 2 * pad); }
  const gap = map.size + 6;
  for (let it = 0; it < 80; it++) {
    const cells = new Map(); let hit = 0;
    pts.forEach((p, j) => { p.cx = Math.floor(p.px / gap); p.cy = Math.floor(p.py / gap); const c = p.cx + ',' + p.cy; cells.has(c) ? cells.get(c).push(j) : cells.set(c, [j]); });
    pts.forEach((p, j) => {
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const m of cells.get((p.cx + a) + ',' + (p.cy + b)) || []) {
        if (m <= j) continue;
        const q = pts[m], dx = q.px - p.px || (m % 2 ? 0.1 : -0.1), dy = q.py - p.py || (m % 3 ? 0.1 : -0.1), ox = gap - Math.abs(dx), oy = gap - Math.abs(dy);
        if (ox <= 0 || oy <= 0) continue;
        hit++;
        if (ox < oy) { const s = Math.sign(dx) * ox / 2; p.px -= s; q.px += s; } else { const s = Math.sign(dy) * oy / 2; p.py -= s; q.py += s; }
      }
    });
    if (!hit) break;
  }
  // Pushing apart can cross the edge; bring everything back inside the frame.
  const [a, b] = ext('px'), [c, d] = ext('py'), sc = Math.min(1, (W - map.size - 16) / (b - a || 1), (H - map.size - 16) / (d - c || 1));
  map.s = sc; map.x = W / 2 - (a + b) / 2 * sc; map.y = H / 2 - (c + d) / 2 * sc;
}
const mapPx = () => map.size * Math.sqrt(map.s) * Math.min(1, Math.sqrt(map.s));
async function paintMap() {
  const cv = $('#map'), box = cv.parentElement.getBoundingClientRect(), dpr = devicePixelRatio || 1;
  cv.width = box.width * dpr; cv.height = box.height * dpr;
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (!groups) return;
  const col = COLORS(), size = Math.max(10, Math.min(220, map.size * map.s));
  for (const p of map.pts) {
    const it = items[p.i], sx = p.px * map.s + map.x, sy = p.py * map.s + map.y;
    if (!it || sx < -size || sy < -size || sx > box.width + size || sy > box.height + size) continue;
    const bmp = map.bmps.get(it.id), e = p === map.hot ? 5 : it.pick ? 4 : 2;
    ctx.fillStyle = p === map.hot ? '#0f1720' : col[groups[p.i] % 8];
    ctx.fillRect(sx - size / 2 - e, sy - size / 2 - e, size + 2 * e, size + 2 * e);
    if (bmp) ctx.drawImage(bmp, sx - size / 2, sy - size / 2, size, size);
  }
  const missing = map.pts.filter(p => items[p.i] && !map.bmps.has(items[p.i].id));
  if (missing.length && !map.loading) {
    map.loading = true; let n = 0;
    for (const p of missing) {
      const it = items[p.i]; if (!it) break; // the collection changed meanwhile
      try {
        const b = await createImageBitmap(new Blob([thumbs.subarray(it.to, it.to + it.tl)])), m = Math.min(b.width, b.height);
        map.bmps.set(it.id, await createImageBitmap(b, (b.width - m) / 2, (b.height - m) / 2, m, m, { resizeWidth: 128, resizeHeight: 128, resizeQuality: 'medium' })); b.close();
      } catch { map.bmps.set(it.id, null); }
      if (++n % 60 === 0 && view === 'map') { map.loading = true; paintMap(); }
    }
    map.loading = false; if (view === 'map') paintMap();
  }
}
function mapHit(ev) {
  const r = $('#map').getBoundingClientRect(), mx = ev.clientX - r.left, my = ev.clientY - r.top, h = Math.max(10, Math.min(220, map.size * map.s)) / 2 + 2;
  return map.pts.findLast(p => Math.abs(p.px * map.s + map.x - mx) < h && Math.abs(p.py * map.s + map.y - my) < h) || null;
}
function zoomMap(f, mx, my) {
  const r = $('#map').getBoundingClientRect(); mx ??= r.width / 2; my ??= r.height / 2;
  const s = Math.max(0.1, Math.min(30, map.s * f)), g = s / map.s;
  map.x = mx - (mx - map.x) * g; map.y = my - (my - map.y) * g; map.s = s; paintMap();
}
function setupMap() {
  const cv = $('#map'), tip = $('#maptip'); let drag = null; const hands = new Map(); let pinch = 0;
  cv.addEventListener('pointerdown', (e) => { hands.set(e.pointerId, e); drag = { x: e.clientX, y: e.clientY, mx: map.x, my: map.y, moved: 0 }; pinch = 0; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => {
    if (hands.has(e.pointerId)) hands.set(e.pointerId, e);
    if (hands.size === 2) {
      const [a, b] = [...hands.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), r = cv.getBoundingClientRect();
      if (pinch) zoomMap(d / pinch, (a.clientX + b.clientX) / 2 - r.left, (a.clientY + b.clientY) / 2 - r.top);
      pinch = d; drag = null; return;
    }
    if (drag) { map.x = drag.mx + e.clientX - drag.x; map.y = drag.my + e.clientY - drag.y; drag.moved = Math.max(drag.moved, Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y)); tip.hidden = true; paintMap(); return; }
    const p = mapHit(e); cv.style.cursor = p ? 'pointer' : 'grab'; tip.hidden = !p;
    if (p !== map.hot) { map.hot = p; paintMap(); if (p) tip.innerHTML = `<img src="${thumbUrl(items[p.i])}" alt=""><span>${esc(label(items[p.i]))}${p.n > 1 ? `, ${p.n} iguales` : ''}</span>`; }
    if (p) { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; tip.style.left = (x > r.width - 240 ? x - 236 : x + 16) + 'px'; tip.style.top = Math.max(8, Math.min(y + 16, r.height - 210)) + 'px'; }
  });
  const up = (e) => { hands.delete(e.pointerId); const d = drag; drag = null; pinch = 0; if (e.type === 'pointerup' && d && d.moved < 5) { const p = mapHit(e); if (p) openItem(p.i); } };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', () => { tip.hidden = true; if (map.hot) { map.hot = null; paintMap(); } });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); const r = cv.getBoundingClientRect(); zoomMap(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  $('#map-in').addEventListener('click', () => zoomMap(1.5)); $('#map-out').addEventListener('click', () => zoomMap(1 / 1.5));
  $('#map-reset').addEventListener('click', () => { layoutMap(); paintMap(); });
  let was = '', raf = 0;
  new ResizeObserver(() => { const m = $('#main'), now = m.clientWidth + (view === 'map' ? 'x' + m.clientHeight : ''); if (now === was || $('#scr-work').hidden) return; was = now; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (view === 'map' || view === 'clusters') draw(); }); }).observe($('#main'));
}

// ---------------------------------------------------------------- search, with a picture or with words
const PAGE = 48;
let search = null, asking = 0; // { kind, q, thumb, list, shown, byVideo, detected }
function searching(text) { $('#s-go').disabled = !!text; if (text) setProg(0, text); else $('#work-status').hidden = true; }
async function searchImage(src) {
  const id = ++asking; let vec, exclude = -1, thumb, q;
  if (typeof src === 'number') { vec = unit(src); exclude = src; thumb = thumbUrl(items[src]); q = label(items[src]); }
  else {
    try {
      searching('Leyendo la imagen.');
      const bmp = await createImageBitmap(src), c = scaled(bmp, bmp.width, bmp.height, 512); bmp.close();
      thumb = c.toDataURL('image/jpeg', 0.8); q = src.name || 'la imagen pegada';
      [vec] = await embedImages([c], [await sumOf(src)]);
    } catch (e) { if (id === asking) { searching(''); notice(`No se pudo leer esa imagen: ${e.message}`); } return; }
    if (id !== asking) return;
    searching('');
  }
  $('#tq').value = '';
  search = { kind: 'image', q, thumb, list: rank(vec).filter(r => r.i !== exclude), shown: PAGE }; notice(''); setView('search'); toTop();
}
async function searchText(q) {
  q = q.trim(); if (!q) return $('#tq').focus();
  const id = ++asking;
  searching(txt ? 'Buscando.' : 'Cargando el modelo de texto.');
  try {
    const vec = await embedText(q); if (id !== asking) return;
    $('#first-text').hidden = true;
    search = { kind: 'text', q, list: rank(vec), shown: PAGE }; notice(''); searching(''); setView('search'); toTop();
  } catch (e) { if (id === asking) { searching(''); notice(`Falló la búsqueda: ${e.message}`); } }
}
function notice(t) { $('#notice').hidden = !t; $('#notice').textContent = t; }
function clearSearch() { search = null; asking++; searching(''); $('#tq').value = ''; setView('clusters'); $('#tq').focus(); }

// Results listed per source video, frames in time order: the catalogue view.
function byVideoSections(list) {
  const by = new Map();
  for (const x of list) { const it = items[x.i], key = it.src ? videoOf(it) : ''; if (!by.has(key)) by.set(key, []); by.get(key).push(x); }
  return [...by.entries()].sort((a, b) => (!a[0] - !b[0]) || b[1].length - a[1].length).map(([key, xs]) => {
    xs = [...xs].sort((a, b) => (items[a.i].t ?? 0) - (items[b.i].t ?? 0));
    return { title: key ? items[xs[0].i].src : 'Imágenes', sub: key ? `${plural(xs.length, 'fotograma')}, entre ${fmtT(items[xs[0].i].t)} y ${fmtT(items[xs.at(-1).i].t)}` : plural(xs.length, 'imagen', 'imágenes'), rows: xs };
  });
}
function hits() { // what the results show now: { tiles, rows, left }
  const tiles = fold(search.list.filter(r => passes(r.i))), top = tiles.slice(0, search.shown), byI = new Map(search.list.map(r => [r.i, r]));
  return { tiles: top, rows: top.flatMap(t => t.all.map(i => byI.get(i))), left: tiles.length - top.length };
}
function renderSearch() {
  const box = $('#res-search'), r = search; if (!r) return;
  const { tiles, rows, left } = hits(), total = r.list.length, text = r.kind === 'text';
  let body, order = tiles;
  if (r.byVideo) { const secs = byVideoSections(rows).map(s => ({ ...s, tiles: fold(s.rows) })); order = secs.flatMap(s => s.tiles); body = secs.map(s => `<section class="grp"><header><h3>${esc(s.title)}</h3><span class="muted">${esc(s.sub)}</span></header>${grid(s.tiles)}</section>`).join(''); }
  else body = grid(tiles);
  setSeq(order);
  const check = Math.min(24, tiles.length);
  box.innerHTML = `<header class="sh">${r.thumb ? `<img src="${r.thumb}" alt="La imagen con la que buscaste">` : ''}<div class="sh-t"><h2>${text ? `“${esc(r.q)}”` : `Imágenes parecidas a ${esc(r.q)}`}</h2><p class="hint">${plural(total, 'imagen ordenada', 'imágenes ordenadas')} por cercanía, primero las más próximas. La clasificación nunca sale vacía, así que las últimas pueden no tener nada que ver. <button class="lnk" type="button" data-limits aria-expanded="${!!r.limits}">Qué se puede escapar</button></p></div>
    <div class="ctl"><label class="fld"><span>Orden</span><select data-order><option value="">Más cercanas primero</option><option value="v"${r.byVideo ? ' selected' : ''}>Por video, en orden temporal</option></select></label>${text ? `<button class="btn" type="button" data-detect${check ? '' : ' disabled'} title="La primera vez descarga un detector de objetos. ${EN_ONLY}">Revisar las ${check} primeras con un detector de objetos</button>` : ''}<button class="btn" type="button" data-export>Descargar como página</button><button class="btn" type="button" data-clear>Borrar</button></div></header>
    ${text ? `<p class="hint">${EN_ONLY}</p>` : ''}
    ${r.limits ? `<p class="note">${LIMITS}</p>` : ''}
    ${r.detected ? `<p class="note">El detector de objetos (Grounding DINO) buscó “${esc(r.q)}” en ${plural(r.detected.length, 'imagen', 'imágenes')} y dibujó un recuadro en ${nf(r.list.filter(x => x.det?.boxes.length).length)}. Busca cada palabra por separado: mira debajo de cada imagen qué palabras encontró y ábrela para ver dónde. Un recuadro puede estar equivocado. Al detector también se le escapan cosas pequeñas, borrosas o parcialmente ocultas, así que la falta de recuadro no significa que la cosa no esté.</p>` : ''}
    ${tiles.length ? body + more(left, PAGE) : '<p class="empty">No hay nada en esta selección.</p>'}`;
}
async function detect() {
  const r = search, top = hits().tiles.slice(0, 24).map(t => r.list.find(x => x.i === t.i)); if (!top.length) return;
  searching('Cargando el detector de objetos.');
  try {
    const query = r.q.toLowerCase().replace(/\s*,\s*/g, '. ').replace(/[.\s]+$/, '') + '.', have = LEARN && (await known()).boxes, by = (x) => `${items[x.i].sum} ${query}`;
    const d = have && top.every(x => have.has(by(x))) ? null : await loadDetector();
    for (let j = 0; j < top.length; j++) {
      if (search !== r) break;
      setProg(j / top.length, `Buscando “${r.q}” en la imagen ${j + 1} de ${top.length}.`);
      const out = d ? await d(await T.RawImage.fromBlob(await viewBlob(items[top[j].i])), [query], { threshold: DETECTOR.threshold, percentage: true }) : have.get(by(top[j]));
      if (d && have) have.set(by(top[j]), out);
      top[j].det = { q: r.q, boxes: out.sort((a, b) => b.score - a.score).slice(0, 10).map(o => ({ score: o.score, word: o.label.trim(), ...o.box })) };
      await tick();
    }
    r.detected = top;
  } catch (e) { notice('Falló el detector de objetos: ' + (e.message || e)); }
  searching(''); if (search === r && view === 'search') renderSearch();
}

// ---------------------------------------------------------------- shortlist
const listed = () => items.map((it, i) => ({ i, it })).filter(({ it }) => it.pick || it.note).map(({ i }) => ({ i }));
function renderList() {
  const l = listed().map(r => ({ ...r, all: [r.i] })); setSeq(l);
  $('#res-list').innerHTML = l.length ? `<header class="sh"><div class="sh-t"><h2>${plural(l.length, 'imagen seleccionada', 'imágenes seleccionadas')}</h2><p class="hint">Con tus notas. Esto es lo que ofrece <b>Guardar en el caso</b>.</p></div><div class="ctl"><button class="btn" type="button" data-export>Descargar como página</button></div></header>${grid(l)}` : `<div class="empty"><p>Aún no has seleccionado nada.</p><p>Usa la estrella de una imagen para guardarla aquí, o abre una y escríbele una nota.</p></div>`;
}
let noteTimer = 0;
function changed() { clearTimeout(noteTimer); noteTimer = setTimeout(saveMeta, 500); const n = listed().length; $('#list-n').textContent = n ? ` ${nf(n)}` : ''; }
function keep(i, on = !items[i].pick) {
  items[i].pick = on; changed();
  for (const b of document.querySelectorAll(`[data-star="${i}"]`)) { b.setAttribute('aria-pressed', on); b.title = on ? 'En tu selección' : 'Añadir a tu selección'; b.closest('.tile')?.classList.toggle('kept', on); }
}
// What the kit's "Save to case" button offers: the open picture, or else the shortlist, or else the search results in view.
window.kitCase = {
  async offer() {
    const open = $('#dlg').open ? [{ i: current }] : [], res = !open.length && view === 'search' && search ? hits().tiles.slice(0, 60) : [], l = open.length ? open : listed().length ? listed() : res;
    return Promise.all(l.map(async ({ i, s }) => { const it = items[i], f = files.get(it.vkey || it.key); return { key: `jepajepa:${it.key}:${it.t ?? ''}`, title: it.note || label(it), text: [it.note && label(it), s != null && search.kind === 'text' && `Entre las imágenes más cercanas a las palabras "${search.q}", similitud ${s.toFixed(3)}.`].filter(Boolean).join('. '), kind: it.src ? 'moment' : 'image', at: it.src ? { t0: it.t, t1: it.t } : null, thumb: await dataUrl(it), source: f ? { file: f } : { name: it.src || it.name }, made: s != null ? { by: `Jepa! Jepa! (${MODEL.label})` } : null, pick: open.length > 0 || !!it.pick || !!it.note }; }));
  },
  file: () => $('#dlg').open && items[current] ? files.get(items[current].vkey || items[current].key) || null : null
};

// ---------------------------------------------------------------- viewer
const files = new Map(); // the files added in this visit, so a moment can be watched; the browser does not keep them
let current = -1, viewUrl = null, vidUrl = null;
async function openItem(i) {
  const it = items[i], dlg = $('#dlg'); if (!it) return;
  current = i; stopVideo();
  const at = seq.indexOf(i), det = search?.kind === 'text' && view === 'search' ? search.list.find(r => r.i === i)?.det : null, hit = view === 'search' ? search?.list.find(r => r.i === i) : null;
  $('#dlg-pos').textContent = at < 0 ? '' : `${nf(at + 1)} de ${nf(seq.length)}`;
  $('#dlg-prev').disabled = at <= 0; $('#dlg-next').disabled = at < 0 || at >= seq.length - 1;
  $('#dlg-t').textContent = base(it.src || it.name);
  $('#dlg-note').value = it.note || ''; const st = $('#dlg-keep'); st.dataset.star = i; st.setAttribute('aria-pressed', !!it.pick); st.title = 'Añadir a tu selección (K)';
  const rows = [it.src && ['Momento', fmtT(it.t)], !it.src && it.name !== base(it.name) && ['Ruta', it.name], it.w && ['Tamaño', `${it.w} × ${it.h}`], groups && ['Grupo', `${grouped().find(x => x.g === groups[i]).n}`], hit && ['Similitud', hit.s.toFixed(3)], det && ['Detector', det.boxes.length ? `dibujó ${plural(det.boxes.length, 'recuadro')}: ${boxWords(det, true)}` : `no dibujó ningún recuadro para “${det.q}”`], !it.vm && ['Nota', 'Solo se conserva la miniatura.']].filter(Boolean);
  $('#dlg-dl').innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('');
  const asked = view === 'search' && search?.kind === 'image' ? search.thumb : ''; $('#dlg-q').hidden = !asked; if (asked) $('#dlg-qi').src = asked; // beside the result, to compare the details
  const watch = it.src && files.has(videoOf(it));
  $('#dlg-watch').hidden = !watch; $('#dlg-nov').hidden = !it.src || watch;
  // The frames around this one, and the closest pictures from anywhere else.
  const same = it.src ? items.map((x, j) => j).filter(j => items[j].src && videoOf(items[j]) === videoOf(it)) : [], p = same.indexOf(i), a = Math.max(0, Math.min(p - 4, same.length - 9));
  const strip = (l, now) => l.map(j => `<button type="button" data-go="${j}"${j === now ? ' aria-current="true"' : ''} title="${esc(label(items[j]))}"><img src="${thumbUrl(items[j])}" alt="${esc(label(items[j]))}">${items[j].src ? `<span>${fmtT(items[j].t)}</span>` : ''}</button>`).join('');
  $('#dlg-same').hidden = same.length < 2; $('#dlg-same-l').innerHTML = strip(same.slice(a, a + 9), i);
  const seen = new Set(), st2 = stacks(), near = rank(unit(i)).filter(r => r.i !== i && !(it.src && items[r.i].src && videoOf(items[r.i]) === videoOf(it)) && !seen.has(st2[r.i]) && seen.add(st2[r.i])).slice(0, 6).map(r => r.i);
  $('#dlg-near').hidden = !near.length; $('#dlg-near-l').innerHTML = strip(near);
  // Focus rests on the picture, so the arrow keys work from the start and after a button switches off.
  if (!dlg.open) { dlg.showModal(); $('.info').scrollTop = 0; $('#stage').focus({ focusVisible: false }); } else if (!dlg.contains(document.activeElement) || document.activeElement.disabled || document.activeElement === dlg) $('#stage').focus();
  const img = $('#dlg-img'), blob = await viewBlob(it); if (current !== i) return;
  document.querySelectorAll('#dlg-view .bx').forEach(b => b.remove());
  if (viewUrl) URL.revokeObjectURL(viewUrl);
  img.alt = label(it); img.src = viewUrl = URL.createObjectURL(blob);
  for (const b of det?.boxes || []) {
    const el = document.createElement('div'); el.className = 'bx'; el.innerHTML = `<span>${esc(b.word)}</span>`;
    Object.assign(el.style, { left: b.xmin * 100 + '%', top: b.ymin * 100 + '%', width: (b.xmax - b.xmin) * 100 + '%', height: (b.ymax - b.ymin) * 100 + '%' });
    $('#dlg-view').append(el);
  }
}
const step = (d) => { const j = seq.indexOf(current) + d; if (seq.includes(current) && j >= 0 && j < seq.length) openItem(seq[j]); };
function stopVideo() { const v = $('#dlg-vid'); if (!v.hidden) v.pause(); v.hidden = true; $('#dlg-view').hidden = false; if (vidUrl) { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(vidUrl); vidUrl = null; } $('#dlg-watch').textContent = 'Ver desde aquí'; }
function watch() {
  if (vidUrl) return stopVideo();
  const it = items[current], v = $('#dlg-vid'); vidUrl = URL.createObjectURL(files.get(videoOf(it)));
  v.src = vidUrl; v.currentTime = Math.max(0, it.t - 1); v.hidden = false; $('#dlg-view').hidden = true; v.play().catch(() => { }); $('#dlg-watch').textContent = 'Volver al fotograma';
}
async function removeItem(i) {
  const it = items[i];
  if (!confirm(`¿Quitar ${label(it)} de la colección? No se puede deshacer.`)) return;
  const at = seq.indexOf(i), next = seq[at + 1] ?? seq[at - 1];
  items.splice(i, 1);
  emb.copyWithin(i * DIM, (i + 1) * DIM, (items.length + 1) * DIM);
  norms.copyWithin(i, i + 1, items.length + 1);
  // ponytail: the thumbnail bytes stay in thumbs.bin until the collection is cleared; compact if it matters.
  try { await viewsDir?.removeEntry(it.id + '.bin'); } catch { }
  stale();
  if (search) { const f = (l) => l.filter(r => r.i !== i).map(r => ((r.i > i && r.i--), r)); search.list = f(search.list); if (search.detected) search.detected = search.detected.filter(r => search.list.includes(r)); }
  await save();
  if (!items.length) { $('#dlg').close(); search = null; return show('import'); }
  show('work'); renderFilter(); setView(view);
  if (next == null) $('#dlg').close(); else openItem(next > i ? next - 1 : next);
}

// ---------------------------------------------------------------- files out and in
const download = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
const stamp = () => new Date().toISOString().slice(0, 10);
const dataUrl = (it) => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(new Blob([thumbs.subarray(it.to, it.to + it.tl)], { type: 'image/jpeg' })); });

// Collection file: "JJC1", u32 header length, JSON header, int8 vectors, float32 norms, thumbnails.
function exportCollection() {
  const n = items.length, head = new TextEncoder().encode(JSON.stringify({ model: MODEL.id, revision: MODEL.revision, dim: DIM, n, items: items.map(({ vm, ...rest }) => rest) }));
  const pad = (4 - ((8 + head.length + n * DIM) % 4)) % 4;
  download(new Blob([new TextEncoder().encode('JJC1'), new Uint32Array([head.length]), head, emb.slice(0, n * DIM), new Uint8Array(pad), norms.slice(0, n), thumbs.slice(0, thumbsUsed)]), `collection-${stamp()}.jjcollection`);
}
async function importCollection(file) {
  try {
    const buf = await file.arrayBuffer(), u8 = new Uint8Array(buf);
    if (new TextDecoder().decode(u8.subarray(0, 4)) !== 'JJC1') throw new Error('Este no es un archivo de colección de esta herramienta.');
    const hl = new DataView(buf).getUint32(4, true), head = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + hl)));
    if (head.model !== MODEL.id || head.dim !== DIM) throw new Error('Esta colección se hizo con otro modelo y no se puede mezclar con esta.');
    let off = 8 + hl; const e = u8.subarray(off, off += head.n * DIM); off += (4 - (off % 4)) % 4;
    const nr = new Float32Array(buf.slice(off, off += head.n * 4)), th = u8.subarray(off);
    const have = new Set(items.map(it => it.key)); let added = 0, dup = 0;
    const rep = { images: 0, videos: [], failed: [], other: [], dup: 0, before: items.length };
    head.items.forEach((it, j) => {
      if (have.has(it.key)) { dup++; return; }
      const to = addThumb(th.subarray(it.to, it.to + it.tl));
      const n = items.length;
      emb = grow(emb, (n + 1) * DIM, Int8Array); norms = grow(norms, n + 1, Float32Array);
      emb.set(e.subarray(j * DIM, (j + 1) * DIM), n * DIM); norms[n] = nr[j];
      items.push({ ...it, id: nextId++, to, vm: null }); added++;
    });
    rep.dup = dup; rep.imported = { n: added, name: file.name }; stale();
    await save();
    renderReview(rep);
  } catch (err) { show('import'); msg(err.message); }
}
async function exportPage(title, intro, sections) {
  const parts = [];
  for (const s of sections) {
    const cells = [];
    for (const x of s.rows) cells.push(`<figure><img src="${await dataUrl(items[x.i])}" alt=""><figcaption>${esc(label(items[x.i]))}${items[x.i].note ? `<br><b>${esc(items[x.i].note)}</b>` : ''}${x.s != null ? `<br>similitud ${x.s.toFixed(3)}` : ''}${x.det ? `<br>detector: ${x.det.boxes.length ? esc(boxWords(x.det, true)) : 'sin recuadro'}` : ''}</figcaption></figure>`);
    parts.push(`<h2>${esc(s.title)}</h2><div class="g">${cells.join('')}</div>`);
  }
  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>body{font:14px/1.45 system-ui,sans-serif;margin:24px;color:#0b1f3a;max-width:1200px}h1{font-size:24px}h2{font-size:16px;margin-top:28px;border-top:1px solid #e0e6ee;padding-top:12px}.note{border-left:3px solid #8490a3;padding:8px 12px;background:#f3f6fa;max-width:70ch}.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}figure{margin:0}img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:6px;border:1px solid #e0e6ee}figcaption{font-size:12px;color:#33445d;overflow-wrap:anywhere}</style></head><body><h1>${esc(title)}</h1><p class="note">${esc(intro)}</p><p>Creada el ${stamp()} con la herramienta de búsqueda de imágenes y videos de Investigations Lab, con el modelo ${MODEL.label}.</p>${parts.join('')}</body></html>`;
  download(new Blob([html], { type: 'text/html' }), title.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\w-]+/g, '-').toLowerCase().slice(0, 60) + '.html');
}
async function exportGroups() {
  if (!groups) await computeGroups();
  const by = new Map(); groups.forEach((g, i) => { if (!by.has(g)) by.set(g, []); by.get(g).push({ i }); });
  const order = [...by.values()].sort((a, b) => b.length - a.length);
  await exportPage(`Grupos de imágenes parecidas, ${stamp()}`, 'Cada grupo reúne imágenes que el modelo ve visualmente similares. Un grupo no es un hallazgo: imágenes de lo mismo pueden caer en grupos distintos, e imágenes sin relación pueden compartir uno.', order.map((rows, r) => ({ title: `Grupo ${r + 1}: ${plural(rows.length, 'imagen', 'imágenes')}`, rows })));
}
async function exportResults() {
  const { rows } = hits(), title = search.kind === 'text' ? `Imágenes que coinciden con "${search.q}"` : `Imágenes parecidas a ${search.q}`;
  await exportPage(title, 'Estas son las imágenes más cercanas de la colección, ordenadas por similitud. El número solo compara imágenes dentro de esta búsqueda. Las imágenes que no aparecen pueden mostrar igualmente lo que se buscó.', search.byVideo ? byVideoSections(rows).map(x => ({ ...x, title: `${x.title}: ${x.sub}` })) : [{ title: `${plural(rows.length, 'resultado')}, de mejor a peor`, rows }]);
}
async function clearAll() {
  if (!confirm(`¿Borrar de este navegador toda la colección (${plural(items.length, 'imagen', 'imágenes')})? No se puede deshacer. Si quieres conservarla, descárgala antes.`)) return;
  try { const root = await navigator.storage.getDirectory(); await root.removeEntry(STORE, { recursive: true }); } catch { }
  items = []; emb = new Int8Array(0); norms = new Float32Array(0); thumbs = new Uint8Array(0); thumbsUsed = 0; nextId = 0; k = 0; stale(); map.bmps.clear();
  search = null; filter = ''; view = 'clusters';
  await load(); show('import');
}
async function removeOld() {
  if (!confirm('¿Eliminar las colecciones guardadas por la versión anterior de esta herramienta? No se puede deshacer.')) return;
  const root = await navigator.storage.getDirectory();
  for (const f of ['embeddings.bin', 'norms.bin', 'centroids.bin', 'metadata.json', 'thumbnails.bin', 'version.json', 'originals', 'collections']) try { await root.removeEntry(f, { recursive: true }); } catch { }
  $('#old-note').hidden = true;
}

// Folders dropped onto the page arrive as directory entries; walk them for files.
async function droppedFiles(dt) {
  const entries = [...dt.items].map(i => i.webkitGetAsEntry?.()).filter(Boolean);
  if (!entries.length) return [...dt.files];
  const out = [];
  const walk = async (en, path) => {
    if (en.isFile) out.push(await new Promise((r, j) => en.file(f => { Object.defineProperty(f, 'webkitRelativePath', { value: path + f.name }); r(f); }, j)));
    else if (en.isDirectory) { const rd = en.createReader(); let batch; do { batch = await new Promise((r, j) => rd.readEntries(r, j)); for (const c of batch) await walk(c, path + en.name + '/'); } while (batch.length); }
  };
  for (const en of entries) await walk(en, '');
  return out;
}

// ---------------------------------------------------------------- wiring
function wire() {
  $('#brand').addEventListener('click', () => { if (!busy) show('import'); });
  $('#pick').addEventListener('click', () => $('#file').click());
  $('#pick-dir').addEventListener('click', () => $('#dir').click());
  $('#hdr-add').addEventListener('click', () => $('#file').click());
  for (const id of ['#file', '#dir']) $(id).addEventListener('change', (e) => { ingest(e.target.files); e.target.value = ''; });
  $('#import-btn').addEventListener('click', () => $('#import-file').click());
  $('#import-file').addEventListener('change', (e) => { if (e.target.files[0]) importCollection(e.target.files[0]); e.target.value = ''; });
  $('#old-rm').addEventListener('click', removeOld);

  // Toolbar
  for (const b of document.querySelectorAll('#views button')) b.addEventListener('click', () => setView(b.dataset.view));
  const regroup = (n) => { k = Math.max(2, Math.min(60, items.length, Math.round(n) || autoK(items.length))); openGroups.clear(); groups = xy = null; gen++; draw(); };
  $('#k').addEventListener('change', () => regroup(+$('#k').value));
  $('#k-less').addEventListener('click', () => regroup(+$('#k').value - 1)); $('#k-more').addEventListener('click', () => regroup(+$('#k').value + 1));
  $('#src').addEventListener('change', () => { filter = $('#src').value; allShown = STEP; draw(); });
  $('#stacked').addEventListener('change', () => { stacked = $('#stacked').checked; draw(); });
  $('#size').addEventListener('input', () => { $('#main').style.setProperty('--tile', $('#size').value + 'px'); if (view === 'clusters') draw(); });
  addEventListener('click', (e) => { const m = $('#menu'); if (m.open && (!m.contains(e.target) || e.target.closest('#menu button'))) m.open = false; });

  // Pictures, wherever they are shown
  $('#main').addEventListener('click', (e) => {
    const on = (s) => e.target.closest(s);
    if (on('[data-star]')) { keep(+on('[data-star]').dataset.star); if (view === 'list') renderList(); return; }
    if (on('[data-i]')) return openItem(+on('[data-i]').dataset.i);
    if (on('[data-more]')) { const g = +on('[data-more]').dataset.more; openGroups.has(g) ? openGroups.delete(g) : openGroups.add(g); renderClusters().then(() => $(`[data-more="${g}"]`)?.focus()); return; }
    if (on('[data-more-tiles]')) { if (view === 'all') { allShown += STEP; renderAll(); } else { search.shown += PAGE; renderSearch(); } return; }
    if (on('[data-clear]')) return clearSearch();
    if (on('[data-limits]')) { search.limits = !search.limits; renderSearch(); $('[data-limits]').focus(); return; }
    if (on('[data-detect]')) return detect();
    if (on('[data-export]')) return view === 'list' ? exportPage(`Selección, ${stamp()}`, 'Imágenes que una persona eligió de la colección, con sus notas.', [{ title: 'Selección', rows: listed() }]) : exportResults();
  });
  $('#main').addEventListener('change', (e) => { if (e.target.matches('[data-order]')) { search.byVideo = !!e.target.value; renderSearch(); $('[data-order]').focus(); } });

  // Search
  $('#sform').addEventListener('submit', (e) => { e.preventDefault(); searchText($('#tq').value); });
  $('#qpick').addEventListener('click', () => $('#qfile').click());
  $('#qfile').addEventListener('change', (e) => { if (e.target.files[0]) searchImage(e.target.files[0]); e.target.value = ''; });
  document.addEventListener('paste', (e) => {
    if ($('#scr-work').hidden || $('#dlg').open) return;
    const f = [...e.clipboardData.files].find(f => f.type.startsWith('image/')); if (f) { e.preventDefault(); searchImage(f); }
  });

  // Viewer
  const dlg = $('#dlg');
  $('#dlg-x').addEventListener('click', () => dlg.close());
  $('#dlg-prev').addEventListener('click', () => step(-1)); $('#dlg-next').addEventListener('click', () => step(1));
  dlg.addEventListener('keydown', (e) => {
    if (e.target.matches('textarea,input,video') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'ArrowRight') step(1); else if (e.key.toLowerCase() === 'k') keep(current); else return;
    e.preventDefault();
  });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) return dlg.close(); const g = e.target.closest('[data-go]'); if (g) openItem(+g.dataset.go); });
  dlg.addEventListener('close', () => { stopVideo(); if (!$('#scr-work').hidden && (view === 'list' || view === 'map')) draw(); else for (const t of document.querySelectorAll(`#main [data-i="${current}"]`)) if (t.offsetParent) { t.closest('.tile').outerHTML = refreshed(t); $(`#main [data-i="${current}"]`)?.focus({ preventScroll: true }); break; } });
  $('#dlg-keep').addEventListener('click', () => keep(current));
  $('#dlg-note').addEventListener('input', () => { items[current].note = $('#dlg-note').value.trim(); changed(); });
  $('#dlg-watch').addEventListener('click', watch);
  $('#dlg-sim').addEventListener('click', () => { const i = current; dlg.close(); searchImage(i); });
  $('#dlg-del').addEventListener('click', () => removeItem(current));

  $('#export').addEventListener('click', exportCollection);
  $('#export-map').addEventListener('click', exportGroups);
  $('#clear').addEventListener('click', clearAll);
  // Drag and drop: a picture dropped on the search bar searches; anywhere else files are added to the collection.
  let depth = 0;
  addEventListener('dragenter', (e) => { if (e.dataTransfer.types.includes('Files')) { depth++; document.body.classList.add('dragging'); } });
  addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; document.body.classList.remove('dragging'); } });
  addEventListener('dragover', (e) => e.preventDefault());
  addEventListener('drop', async (e) => {
    e.preventDefault(); depth = 0; document.body.classList.remove('dragging');
    if (!$('#scr-work').hidden && e.target.closest?.('#sform')) { const f = [...e.dataTransfer.files].find(f => f.type.startsWith('image/')); if (f) searchImage(f); return; }
    ingest(await droppedFiles(e.dataTransfer));
  });
  setupMap();
}

wire();
await load();
show('import');
if (LEARN) window.kitLearn = { // for the example: what is in the collection, and where a picture is on the map
  get items() { return items; }, get search() { return search; }, get view() { return view; }, get k() { return +$('#k').value; }, known, unit, open: openItem,
  spot: (i) => { const p = map.pts.find(p => p.i === i), r = $('#map').getBoundingClientRect(); return p && [r.left + p.px * map.s + map.x, r.top + p.py * map.s + map.y]; }
};
