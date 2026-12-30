// B-RAG: question answering over the user's own documents, entirely in the browser.
// Parsing: pdf.js and mammoth. Embeddings and the answer model: transformers.js.
// Storage: IndexedDB in this browser. Nothing the user adds is uploaded.

import { textBlocks, pdfBlocks, chunkBlocks, contextual, buildLex, lexScores, fuse, around, allMentions, mentions, sentences, tokenize, fold, ROW } from './prep.js';
import { checkAnswer, idsIn, CITE } from './check.js';

const TJS_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';
const PDFJS_URL = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38';
// The browser build: jsDelivr's +esm bundle of mammoth fails on load inside bluebird.
const MAMMOTH_URL = 'https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js';

// Revisions are pinned so the same files are downloaded every time.
// minScore: similarity below which no passage counts as relevant, measured by tests/quality.mjs.
// This repository's default file, chosen by dtype fp32, has its large word table stored in 8 bits.
const EMBED = { id: 'hotchpotch/bekko-embedding-v1-a8m', rev: 'c721113d59a1d91b447450324f51c4b3332c924a', dtype: 'fp32', minScore: 0.4, label: 'Bekko a8m' };
const GRANITE = { id: 'onnx-community/granite-4.0-1b-ONNX-web', rev: 'd65b1a480bfab70bc828208d7903cf9de4bdfaa1', name: 'Granite 4.0 1B' };
// Chrome's Prompt API asks pages to declare languages; it supports en, es, ja, de, fr.
const LM_OPTS = { expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] };
const DECLINE = 'Los documentos no responden a esta pregunta.';

const $ = (s) => document.querySelector(s);
const el = (tag, props, ...kids) => {
  const n = Object.assign(document.createElement(tag), props || {});
  n.append(...kids.flat().filter((k) => k != null && k !== false));
  return n;
};
const fN = (n) => n.toLocaleString('es');
const pl = (n, one, many) => `${fN(n)} ${n === 1 ? one : many}`;
function clampNum(v, min, max, fallback) {
  const n = Number(v);
  return v !== '' && Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}
let tjsPromise = null;
const tjs = () => (tjsPromise ||= import(TJS_URL));

// The step-by-step example (../learn/) opens the page with ?learn. It has a library of its own and brings along what the
// two models made of its texts, so that nothing has to be downloaded: samples/papers.json, by the hash of each text.
const LEARN = new URLSearchParams(location.search).has('learn');
let broughtP = null;
const brought = () => (broughtP ||= fetch('./samples/papers.json').then((r) => r.json()).then((j) => {
  const a = new Float32Array(Uint8Array.from(atob(j.vectors), (c) => c.charCodeAt(0)).buffer);
  return { vec: new Map(j.keys.map((k, i) => [k, a.slice(i * j.dim, (i + 1) * j.dim)])), answers: j.answers };
}).catch(() => ({ vec: new Map(), answers: {} })));
const hex = (d) => [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
const key = async (t) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))).slice(0, 16);

// ---------- IndexedDB ----------
const DB_NAME = LEARN ? 'lmp_rag_learn' : 'lmp_rag_db';
let dbP = null;
function openDB() {
  return (dbP ||= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('chunks')) db.createObjectStore('chunks', { keyPath: 'id' }).createIndex('docId', 'docId');
      if (!db.objectStoreNames.contains('docs')) db.createObjectStore('docs', { keyPath: 'docId' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}
async function tx(stores, mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction(stores, mode);
    const out = fn(t);
    t.oncomplete = () => resolve(out?.result ?? out);
    t.onerror = () => reject(t.error);
  });
}
const dbGetAll = (s) => tx(s, 'readonly', (t) => t.objectStore(s).getAll());
const dbClearAll = () => tx(['chunks', 'docs'], 'readwrite', (t) => { t.objectStore('chunks').clear(); t.objectStore('docs').clear(); });
const dbDeleteDoc = (docId) => tx(['chunks', 'docs'], 'readwrite', (t) => {
  t.objectStore('chunks').index('docId').openCursor(IDBKeyRange.only(docId)).onsuccess = (e) => {
    const c = e.target.result; if (c) { c.delete(); c.continue(); }
  };
  t.objectStore('docs').delete(docId);
});

// ---------- state ----------
const S = {
  docs: [],            // rows of the docs store
  chunks: null,        // cached rows of the chunks store, loaded on first search
  sessionFiles: [],    // File objects added in this session, for re-indexing
  sessionIds: new Set(),
  skip: new Set(),     // documents the person left out of the search
  lastRun: [],         // per-file results of the most recent indexing run
  gen: null, genInfo: null,
  stop: null, busy: false,
};
const usable = () => S.docs.filter((d) => d.embedModel);
const inScope = () => usable().filter((d) => !S.skip.has(d.docId));

async function refresh() {
  S.docs = (await dbGetAll('docs')).sort((a, b) => (a.docNum || 0) - (b.docNum || 0));
  S.chunks = null;
  const has = S.docs.length > 0;
  for (const b of document.querySelectorAll('#nav [data-go]')) if (b.dataset.go !== 'scr-import') b.disabled = !has;
  const u = usable(), nChunks = u.reduce((s, d) => s + d.numChunks, 0);
  $('#saved').hidden = !has;
  $('#saved-n').textContent = `${pl(S.docs.length, 'documento', 'documentos')} y ${pl(nChunks, 'pasaje', 'pasajes')}`;
  $('#lib-sum').textContent = u.length ? `${pl(u.length, 'documento', 'documentos')}, ${pl(nChunks, 'pasaje', 'pasajes')}` : 'Todavía no hay documentos en los que buscar.';
  renderScope();
  renderReview();
}

// Which documents to search.
function renderScope() {
  const u = usable(), n = inScope().length;
  $('#scope').hidden = u.length < 2;
  $('#scope-n').textContent = n === u.length ? 'Buscando en todos los documentos' : `Buscando en ${fN(n)} de ${pl(u.length, 'documento', 'documentos')}`;
  $('#scope-all').textContent = n ? 'Excluir todos' : 'Buscar en todos';
  $('#scope-list').replaceChildren(...u.map((d) => el('label', null, el('input', { type: 'checkbox', checked: !S.skip.has(d.docId), onchange: (e) => { S.skip[e.target.checked ? 'delete' : 'add'](d.docId); const b = $('#scope-list'), y = b.scrollTop, i = [...b.querySelectorAll('input')].indexOf(e.target); renderScope(); b.scrollTop = y; b.querySelectorAll('input')[i]?.focus(); } }), el('span', { textContent: d.docName }))));
}

// ---------- screens ----------
function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
  for (const b of document.querySelectorAll('#nav [data-go]')) b.classList.toggle('on', b.dataset.go === id);
  document.body.dataset.screen = id;
  if (id === 'scr-ask') $($('#find').hidden ? '#question' : '#words').focus();
}

// ---------- parsing ----------
// HTML (and DOCX, which mammoth turns into HTML) to text that keeps paragraphs,
// headings as "# " lines and table cells apart, for textBlocks in prep.js.
const BLOCK = 'p,div,section,article,li,ul,ol,dl,dt,dd,blockquote,pre,figure,figcaption,caption,table,tr,header,footer,aside,main';
function htmlToText(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const body = doc.body;
  if (!body) return '';
  body.querySelectorAll('script,style,noscript,template,svg,nav').forEach((n) => n.remove());
  body.querySelectorAll('br').forEach((n) => n.replaceWith('\n'));
  const flat = (n) => n.textContent.replace(/\s+/g, ' ').trim();
  body.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach((n) => n.replaceWith(`\n\n${'#'.repeat(+n.tagName[1])} ${flat(n)}\n\n`));
  // Word documents often mark headings only by setting a short paragraph in bold.
  body.querySelectorAll('p').forEach((n) => {
    const b = n.children.length === 1 && n.firstElementChild.matches('strong,b') ? n.firstElementChild : null;
    if (b && flat(b) === flat(n) && flat(n).length <= 100 && !/[.:;,]$/.test(flat(n))) n.replaceWith(`\n\n### ${flat(n)}\n\n`);
  });
  body.querySelectorAll('table').forEach((t) => {
    const cells = (n) => [...n.children].map(flat), rows = [...t.rows].filter((n) => n.closest('table') === t), first = rows[0] ? cells(rows[0]) : [];
    // Word does not say which row names the columns; a full first row without numbers is taken as one.
    const named = first.length > 1 && (rows[0].querySelector('th') || (rows.length > 2 && first.every((c) => c && c.length <= 60 && !/\d/.test(c))));
    rows.forEach((n, i) => { const c = cells(n); if (c.some(Boolean)) n.replaceWith(`\n\n${named && i ? `${ROW}${first.join(' | ')}${ROW}` : ''}${c.join(' | ')}\n\n`); });
  });
  body.querySelectorAll(BLOCK).forEach((n) => { n.before('\n\n'); n.append('\n\n'); });
  return body.textContent;
}

// Returns {blocks, pages, emptyPages}; pages is null for formats without pages.
async function extractBlocks(file) {
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf')) {
    const pdfjs = await import(`${PDFJS_URL}/+esm`);
    pdfjs.GlobalWorkerOptions.workerSrc = `${PDFJS_URL}/build/pdf.worker.min.mjs`;
    const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    const pages = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      pages.push({ page: p, items: content.items.filter((it) => 'str' in it).map((it) => ({ str: it.str, y: it.transform[5], h: it.height || Math.hypot(it.transform[2], it.transform[3]), eol: it.hasEOL })) });
      page.cleanup();
    }
    await pdf.destroy();
    const blocks = pdfBlocks(pages);
    const withText = new Set(blocks.map((b) => b.page));
    return { blocks, pages: pages.length, emptyPages: pages.map((p) => p.page).filter((p) => !withText.has(p)) };
  }
  if (name.endsWith('.docx')) {
    const r = await (await loadMammoth()).convertToHtml({ arrayBuffer: await file.arrayBuffer() });
    return { blocks: textBlocks(htmlToText(r.value || ''), { guess: false }), pages: null, emptyPages: [] };
  }
  if (/\.html?$/.test(name)) return { blocks: textBlocks(htmlToText(await file.text()), { guess: false }), pages: null, emptyPages: [] };
  if (/\.(txt|md|markdown)$/.test(name)) return { blocks: textBlocks(await file.text()), pages: null, emptyPages: [] };
  throw new Error('Este tipo de archivo no es compatible. Usa PDF, DOCX, TXT, Markdown o HTML.');
}

let mammothP = null;
const loadMammoth = () => (mammothP ||= new Promise((resolve, reject) => {
  const s = Object.assign(document.createElement('script'), { src: MAMMOTH_URL, onload: () => resolve(window.mammoth) });
  s.onerror = () => { mammothP = null; reject(new Error('No se pudo descargar desde jsDelivr el lector de documentos de Word.')); };
  document.head.append(s);
}));

async function fileHash(file) {
  return hex(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
}

// ---------- embeddings ----------
let worker = null, jobs = new Map(), jobN = 0;
async function embed(texts) {
  if (!LEARN) return compute(texts);
  const { vec } = await brought(), have = await Promise.all(texts.map(async (t) => vec.get(await key(t))));
  const made = have.every(Boolean) ? [] : await compute(texts.filter((t, i) => !have[i]));
  return have.map((v) => v || made.shift());
}
function compute(texts) {
  if (!worker) {
    worker = new Worker('./embed-worker.js', { type: 'module' });
    const fail = (why) => { worker = null; for (const j of jobs.values()) j.no(new Error(why)); jobs.clear(); };
    worker.onmessage = ({ data }) => {
      if (data.load != null) return setStatus(`Descargando el modelo de búsqueda: ${Math.round(data.load * 100)} %. Solo ocurre una vez; el navegador guarda una copia.`);
      const j = jobs.get(data.n); jobs.delete(data.n);
      if (data.error) j.no(new Error(data.error));
      else j.ok(texts0(data.data, data.dim));
    };
    worker.onerror = (e) => fail(e.message || 'No se pudo iniciar el modelo de búsqueda.');
  }
  return new Promise((ok, no) => { jobs.set(++jobN, { ok, no }); worker.postMessage({ n: jobN, url: TJS_URL, model: EMBED.id, rev: EMBED.rev, dtype: EMBED.dtype, texts }); });
}
const texts0 = (a, dim) => Array.from({ length: a.length / dim }, (_, i) => a.slice(i * dim, (i + 1) * dim));
const BATCH = 8;

// Libraries made with an earlier search model get new vectors from the text already stored.
async function convertOld() {
  const old = usable().filter((d) => d.embedModel !== EMBED.id); if (!old.length) return;
  const total = old.reduce((n, d) => n + d.numChunks, 0); let done = 0;
  for (const d of old) {
    const rows = await tx('chunks', 'readonly', (t) => t.objectStore('chunks').index('docId').getAll(d.docId));
    for (let i = 0; i < rows.length; i += BATCH) {
      setStatus(`Preparando tu biblioteca para el nuevo modelo de búsqueda, una sola vez: pasaje ${fN(done)} de ${fN(total)}.`);
      const part = rows.slice(i, i + BATCH); (await embed(part.map((c) => contextual(c, c.docName)))).forEach((v, j) => { part[j].embedding = v.buffer; });
      done += part.length;
    }
    const doc = { ...d, embedModel: EMBED.id };
    await tx(['chunks', 'docs'], 'readwrite', (t) => { rows.forEach((row) => t.objectStore('chunks').put(row)); t.objectStore('docs').put(doc); });
    Object.assign(d, doc);
  }
  S.chunks = null; renderReview();
}

// ---------- indexing ----------
async function indexFiles(files) {
  if (S.busy || !files.length) return;
  const size = clampNum(els.chunkSize.value, 200, 4000, 1000);
  const overlap = clampNum(els.chunkOverlap.value, 0, 2000, 150);
  S.busy = true;
  const msg = $('#imp-msg'), prog = $('#imp-prog');
  msg.hidden = false; msg.classList.remove('err'); prog.hidden = false;
  const bar = (p) => { prog.firstElementChild.style.width = `${Math.round(p * 100)}%`; };
  setStatus = (t) => { msg.textContent = t; };
  S.lastRun = [];
  let docNum = Math.max(0, ...S.docs.map((d) => d.docNum || 0));
  try {
    await convertOld();
    for (const [fi, file] of files.entries()) {
      const r = { name: file.name, pages: 0, empty: [], chunks: 0, error: null };
      S.lastRun.push(r);
      try {
        setStatus(`Leyendo ${file.name} (${fi + 1} de ${files.length}).`);
        const hash = await fileHash(file);
        const same = S.docs.find((d) => d.hash === hash);
        if (same) { r.dup = same.docName; continue; }
        const ex = await extractBlocks(file);
        r.isPdf = ex.pages != null;
        r.pages = ex.pages || 0;
        r.empty = ex.emptyPages;
        const parts = chunkBlocks(ex.blocks, { size, overlap });
        if (!parts.length) throw new Error(r.isPdf
          ? 'No se pudo leer ningún texto. Probablemente sea un PDF escaneado sin capa de texto, que necesita OCR antes de que esta herramienta pueda usarlo.'
          : 'El archivo no contiene texto.');
        const num = ++docNum, docId = `doc_${Date.now().toString(36)}_${num}`, rows = [];
        for (let i = 0; i < parts.length; i += BATCH) {
          setStatus(`Preparando ${file.name}: pasaje ${fN(Math.min(i + BATCH, parts.length))} de ${fN(parts.length)}.`);
          bar((fi + i / parts.length) / files.length);
          const vecs = await embed(parts.slice(i, i + BATCH).map((p) => contextual(p, file.name)));
          vecs.forEach((v, j) => {
            const k = i + j, p = parts[k];
            rows.push({ id: `${docId}:${k}`, docId, docName: file.name, cid: `D${num}-C${k + 1}`, page: p.page, pageEnd: p.pageEnd, section: p.section, columns: p.columns, rep: p.rep, opens: p.opens, text: p.text, embedding: v.buffer });
          });
        }
        // Passages and the document row are written together, so a failed write leaves neither.
        const doc = { docId, docNum: num, docName: file.name, hash, numChunks: rows.length, pages: r.isPdf ? r.pages : null, emptyPages: r.empty, embedModel: EMBED.id, size: file.size, chunkSize: size, overlap, prep: 3, addedAt: Date.now() };
        await tx(['chunks', 'docs'], 'readwrite', (t) => { rows.forEach((row) => t.objectStore('chunks').put(row)); t.objectStore('docs').put(doc); });
        S.docs.push(doc);
        S.sessionIds.add(docId);
        r.chunks = rows.length; r.docId = docId;
      } catch (err) {
        r.error = err?.message || String(err);
      }
    }
    msg.hidden = true;
    await refresh();
    show('scr-review');
  } catch (err) {
    console.error(err);
    msg.classList.add('err');
    setStatus(`La indexación se detuvo: ${err?.message || err}. Comprueba tu conexión, porque la primera vez el modelo de búsqueda se descarga desde Hugging Face.`);
  } finally {
    S.busy = false; prog.hidden = true; bar(0);
    setStatus = setAskStatus;
  }
}

function addFiles(list) {
  const files = [...list];
  if (!files.length) return;
  if (S.busy) {
    const msg = $('#imp-msg');
    msg.hidden = false; msg.classList.add('err');
    msg.textContent = 'La herramienta está ocupada con otra tarea. Vuelve a añadir estos archivos cuando termine.';
    return;
  }
  S.sessionFiles.push(...files);
  indexFiles(files);
}

// ---------- check screen ----------
function ck(state, text) {
  return el('li', { className: `ck ${state}` },
    el('span', { className: 'ic', ariaHidden: 'true', textContent: state === 'ok' ? '✓' : state === 'warn' ? '!' : '✕' }),
    el('span', null, el('span', { className: 'sr', textContent: state === 'ok' ? 'Hecho: ' : state === 'warn' ? 'Revisar: ' : 'Problema: ' }), text));
}
function renderReview() {
  const u = usable(), legacy = S.docs.length - u.length;
  const nChunks = u.reduce((s, d) => s + d.numChunks, 0);
  const pdfPages = u.reduce((s, d) => s + (d.pages || 0), 0), other = u.filter((d) => d.pages == null).length;
  $('#rev-h').textContent = u.length
    ? `${pl(u.length, 'documento listo', 'documentos listos')} para buscar, en ${pl(nChunks, 'pasaje', 'pasajes')}`
    : 'Todavía no se ha podido leer ningún documento';
  const items = [];
  const failed = S.lastRun.filter((r) => r.error);
  const dups = S.lastRun.filter((r) => r.dup);
  const okRun = S.lastRun.filter((r) => !r.error && !r.dup);
  if (okRun.length) items.push(ck('ok', `${pl(okRun.length, 'archivo recién leído', 'archivos recién leídos')}: ${okRun.map((r) => `${r.name} (${r.isPdf ? pl(r.pages, 'página', 'páginas') + ', ' : ''}${pl(r.chunks, 'pasaje', 'pasajes')})`).join('; ')}.`));
  if (u.length) items.push(ck('ok', `La biblioteca tiene ${pl(u.length, 'documento', 'documentos')}${pdfPages ? `, con ${pl(pdfPages, 'página de PDF', 'páginas de PDF')}${other ? ` y ${pl(other, 'archivo sin páginas', 'archivos sin páginas')}` : ''}` : ''}.`));
  for (const r of okRun.filter((r) => r.empty.length)) {
    items.push(ck('warn', `${r.name}: ${fN(r.empty.length)} de ${pl(r.pages, 'página', 'páginas')} no ${r.empty.length === 1 ? 'tenía texto y se omitió' : 'tenían texto y se omitieron'} (${r.empty.length > 12 ? 'entre ellas, ' : ''}${r.empty.length === 1 ? 'página' : 'páginas'} ${r.empty.slice(0, 12).join(', ')}). Las páginas escaneadas necesitan OCR antes.`));
  }
  for (const r of failed) items.push(ck('bad', `No se pudo usar ${r.name}. ${r.error}`));
  for (const r of dups) items.push(ck('warn', `Se omitió ${r.name} porque el mismo archivo ya está en la biblioteca${r.dup !== r.name ? ` como ${r.dup}` : ''}.`));
  if (legacy) items.push(ck('bad', `${pl(legacy, 'documento fue indexado', 'documentos fueron indexados')} por una versión anterior de esta herramienta y no se ${legacy === 1 ? 'puede' : 'pueden'} buscar. ${legacy === 1 ? 'Bórralo abajo y vuelve a añadir el archivo' : 'Bórralos abajo y vuelve a añadir los archivos'}.`));
  const old = u.filter((d) => d.prep !== 3).length;
  if (old) items.push(ck('warn', `${pl(old, 'documento fue leído', 'documentos fueron leídos')} por una versión anterior de esta herramienta. ${old === 1 ? 'Se puede' : 'Se pueden'} buscar, pero el recuento de menciones puede fallar y faltan los nombres de columna de las tablas. Para corregirlo, ${old === 1 ? 'bórralo y vuelve a añadirlo' : 'bórralos y vuelve a añadirlos'}.`));
  $('#rev-checks').replaceChildren(...items);
  $('#to-ask').disabled = !u.length;
  $('#rebuild').disabled = !S.sessionFiles.length;

  $('#doc-list').replaceChildren(...S.docs.map((d) => {
    const list = el('ol', { hidden: true });
    const toggle = el('button', { type: 'button', className: 'btn sm', textContent: 'Ver pasajes' });
    toggle.onclick = async () => {
      if (list.hidden && !list.childElementCount) {
        const rows = (await tx('chunks', 'readonly', (t) => t.objectStore('chunks').index('docId').getAll(d.docId))).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
        list.append(...rows.map((c) => {
          const b = el('button', { type: 'button', className: 'lnk', textContent: c.text.slice(0, 140).replace(/\s+/g, ' ') });
          b.onclick = () => openPassage(c);
          return el('li', null, el('span', { className: 'cid', textContent: c.cid }), b);
        }));
      }
      list.hidden = !list.hidden;
      toggle.textContent = list.hidden ? 'Ver pasajes' : 'Ocultar pasajes';
    };
    const del = el('button', { type: 'button', className: 'btn sm ghost', textContent: 'Borrar' });
    del.onclick = async () => {
      if (!confirm(`¿Borrar ${d.docName} y sus pasajes de este navegador?`)) return;
      await dbDeleteDoc(d.docId); S.sessionIds.delete(d.docId); S.skip.delete(d.docId); await refresh();
    };
    const meta = d.embedModel
      ? `${d.pages != null ? pl(d.pages, 'página', 'páginas') + ', ' : ''}${pl(d.numChunks, 'pasaje', 'pasajes')}, añadido el ${new Date(d.addedAt).toLocaleDateString('es')}`
      : 'Indexado por una versión anterior; no se puede buscar';
    return el('div', { className: 'doc' },
      el('div', { className: 'doc-h' }, el('b', { textContent: d.docName }), el('span', { className: 'hint', textContent: meta }), el('span', { className: 'sp' }), toggle, del),
      list);
  }));
}

// ---------- retrieval ----------
// All passages in reading order, kept in memory until the library changes.
async function loadChunks() {
  if (S.chunks) return;
  const ids = new Map(usable().map((d, i) => [d.docId, i])), num = (c) => +c.id.slice(c.id.lastIndexOf(':') + 1);
  S.chunks = (await dbGetAll('chunks')).filter((c) => ids.has(c.docId)).map((c) => ({ ...c, vec: new Float32Array(c.embedding) })).sort((a, b) => ids.get(a.docId) - ids.get(b.docId) || num(a) - num(b));
  S.lex = buildLex(S.chunks.map((c) => contextual(c, c.docName)));
}
// The passage with the sentences around it, which is what the answer model reads.
function withContext(list) {
  const got = new Set(list.map((p) => p.n));
  return list.map((p) => { const a = around(p, got.has(p.n - 1) ? null : S.chunks[p.n - 1], got.has(p.n + 1) ? null : S.chunks[p.n + 1]); const given = [a.before, p.text, a.after].filter(Boolean).join(' '); return { ...p, given, seen: `${contextual(p, p.docName)}\n${given}` }; });
}
// Every passage, scored by embedding similarity (score) and by keywords (bm25,
// cover), ranked by the fusion of both, with `relevant` set by fuse().
async function retrieve(question, minScore) {
  await convertOld(); await loadChunks();
  const [q] = await embed([question]);
  const lex = lexScores(S.lex, question);
  // ponytail: brute-force scan, fine below roughly 20k passages.
  return fuse(S.chunks.flatMap((c, n) => {
    if (S.skip.has(c.docId)) return [];
    let s = 0;
    for (let i = 0; i < q.length; i++) s += q[i] * c.vec[i];
    return [{ ...c, n, score: s, ...lex[n] }];
  }), { minScore });
}
const where = (p, name = true, [one, many] = ['página', 'páginas']) => [name ? p.docName : null, p.page != null ? (p.pageEnd && p.pageEnd !== p.page ? `${many} ${p.page}–${p.pageEnd}` : `${one} ${p.page}`) : null, p.section ? `“${p.section}”` : null].filter(Boolean).join(', ');

// ---------- answer models ----------
async function chromeAvailable() {
  try {
    if (!('LanguageModel' in self)) return false;
    return (await LanguageModel.availability(LM_OPTS)) !== 'unavailable';
  } catch { return false; }
}

function progressTracker(label) {
  const files = new Map(), prog = $('#ask-prog');
  prog.hidden = false;
  return (e) => {
    if (e.status !== 'progress' || !e.total) return;
    files.set(e.file, [e.loaded, e.total]);
    let l = 0, t = 0;
    for (const [a, b] of files.values()) { l += a; t += b; }
    prog.firstElementChild.style.width = `${Math.round((l / t) * 100)}%`;
    setStatus(`Descargando ${label}: ${(l / 1e9).toFixed(2)} de ${(t / 1e9).toFixed(2)} GB. Solo ocurre una vez; el navegador guarda una copia.`);
  };
}

async function loadGranite() {
  const want = els.device.value;
  if (S.gen && S.genInfo.want === want) return;
  const { pipeline } = await tjs();
  // q4 everywhere: the q4f16 export of this revision outputs only "!" on WebGPU (fp16 overflow), tested 2026-11-29.
  const dtype = 'q4';
  let device = 'wasm';
  if (want === 'auto' && navigator.gpu && await navigator.gpu.requestAdapter().catch(() => null)) device = 'webgpu';
  setStatus(`Cargando ${GRANITE.name}.`);
  S.gen = await pipeline('text-generation', GRANITE.id, { revision: GRANITE.rev, device, dtype, progress_callback: progressTracker(GRANITE.name) });
  S.genInfo = { want, device, dtype };
  $('#ask-prog').hidden = true;
}

const SYSTEM = [
  "You answer questions using only the passages from the user's documents that are given to you.",
  'Write your answer in full sentences. End each sentence that uses a passage with that passage ID in square brackets, for example: The meeting took place on 4 May [D1-C3].',
  'Use only IDs that appear in the passages.',
  'If passages disagree, say so and cite both.',
  `If the passages do not contain the answer, reply with exactly this sentence and nothing else: ${DECLINE}`,
  'Answer in the language of the question, briefly, and do not add facts that are not in the passages.',
].join('\n');
// One worked example. Without it Granite 1B answered correctly but almost never cited (tested 2026-11-29).
const SHOT = [
  { role: 'user', content: userPrompt('When did the board meet, and was the budget approved?', [
    { cid: 'D7-C2', docName: 'minutes.pdf', page: 3, section: 'Attendance', text: 'The board met on 4 May 2021 in Accra. Nine members attended.' },
    { cid: 'D7-C5', docName: 'minutes.pdf', page: 6, pageEnd: 7, section: 'Decisions', text: 'The budget was approved by a vote of seven to two.' },
  ]) },
  { role: 'assistant', content: 'The board met on 4 May 2021 in Accra [D7-C2]. The budget was approved by seven votes to two [D7-C5].' },
];
function userPrompt(question, passages) {
  const src = passages.map((p) => `[${p.cid}] (${where(p, true, ['page', 'pages'])}${p.columns ? `, columns: ${p.columns}` : ''})\n${p.given ?? p.text}`).join('\n\n');
  // The reminder sits last because small models follow the end of the prompt best.
  return `Passages:\n\n${src}\n\nQuestion: ${question}\n\nAnswer from the passages. End every sentence with the ID of the passage it comes from, in square brackets.`;
}

async function generate(engine, question, passages, onText) {
  const user = userPrompt(question, passages), old = LEARN && engine === 'granite' && (await brought()).answers[await key(user)];
  // The recorded line may be in English (samples/papers.json) or in Spanish (made again by tests/record.cjs).
  if (old) { onText(old.text); return old.who.replace('Answered by', 'Respondió').replace(/ on (WASM|WebGPU)\)/, ' en $1)').replace(/(run in this|ejecutado en esta) (page|página)/, `ejecutado en esta página el ${new Date(old.on).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}. El ejemplo trae la respuesta ya hecha`); }
  if (engine === 'chrome') {
    const ctrl = new AbortController();
    S.stop = () => ctrl.abort();
    const session = await LanguageModel.create({
      ...LM_OPTS,
      initialPrompts: [{ role: 'system', content: SYSTEM }, ...SHOT],
      monitor(m) {
        m.addEventListener('downloadprogress', (e) => {
          $('#ask-prog').hidden = false;
          $('#ask-prog').firstElementChild.style.width = `${Math.round(e.loaded * 100)}%`;
          setStatus(`Chrome está descargando su modelo integrado: ${Math.round(e.loaded * 100)} %.`);
        });
      },
    });
    $('#ask-prog').hidden = true;
    let out = '';
    try {
      for await (const piece of session.promptStreaming(user, { signal: ctrl.signal })) { out += piece; onText(out); }
    } finally { session.destroy?.(); }
    return 'Respondió el modelo integrado de Chrome (Gemini Nano) a través de la Prompt API. Chrome elige y actualiza este modelo, así que no se conoce su versión exacta.';
  }
  await loadGranite();
  const { TextStreamer, InterruptableStoppingCriteria } = await tjs();
  const stopping = new InterruptableStoppingCriteria();
  S.stop = () => stopping.interrupt();
  let out = '';
  const streamer = new TextStreamer(S.gen.tokenizer, { skip_prompt: true, skip_special_tokens: true, callback_function: (t) => { out += t; onText(out); } });
  setStatus(`Redactando la respuesta con ${GRANITE.name}.`);
  await S.gen([{ role: 'system', content: SYSTEM }, ...SHOT, { role: 'user', content: user }], { max_new_tokens: 400, do_sample: false, streamer, stopping_criteria: stopping });
  const { device, dtype } = S.genInfo;
  return `Respondió ${GRANITE.name} (${GRANITE.id}, revisión ${GRANITE.rev.slice(0, 7)}, ${dtype} en ${device === 'webgpu' ? 'WebGPU' : 'WASM'}), ejecutado en esta página.`;
}

// ---------- ask ----------
let setAskStatus = (t) => { $('#status').textContent = t; };
let setStatus = setAskStatus;

function renderAnswer(text, passages) {
  const valid = new Map(passages.map((p) => [p.cid, p]));
  const nodes = [], used = new Set();
  let last = 0;
  for (const m of text.matchAll(CITE)) {
    const ids = idsIn(m[1]);
    if (!ids.length) continue;
    nodes.push(text.slice(last, m.index));
    ids.forEach((id, i) => {
      if (i) nodes.push(' ');
      const p = valid.get(id);
      if (p) {
        used.add(id);
        nodes.push(el('button', { type: 'button', className: 'cite', textContent: id, title: `Abrir el pasaje ${id} de ${p.docName}`, onclick: () => openPassage(p) }));
      } else {
        nodes.push(el('span', { className: 'bad-cite', textContent: id, title: 'Este ID no es de ninguno de los pasajes que recibió el modelo' }));
      }
    });
    last = m.index + m[0].length;
  }
  nodes.push(text.slice(last));
  $('#answer').replaceChildren(...nodes);
  return used;
}

// The words of the question worth marking: those that are not found all over the library.
const keyWords = (q) => [...new Set(tokenize(q))].filter((t) => S.lex.df.has(t) && (t.length > 3 || /\d|[^\x00-\x7f]/.test(t)) && (S.lex.N < 8 || S.lex.df.get(t) <= Math.max(3, S.lex.N / 5)));
// The part of a passage with most of those words, in whole sentences. If it has none of them, as when the question is in
// another language, nothing tells which part is meant, so more of it is shown.
function excerpt(text, words, max = 340) {
  const parts = text.split('\n\n').flatMap((t) => sentences(t).map((x, i) => [x, i ? ' ' : '\n'])), ss = parts.map((x) => x[0]), n = ss.map((x) => new Set(mentions(x, words).map((m) => m.term)).size);
  if (!n.some(Boolean)) max *= 2;
  let a = Math.max(0, n.indexOf(Math.max(...n))), b = a + 1, len = ss[a].length;
  while (b < ss.length && len + ss[b].length < max) len += ss[b++].length;
  while (a > 0 && len + ss[a - 1].length < max) len += ss[--a].length;
  const t = parts.slice(a, b).map(([x, gap], i) => (i ? gap : '') + x).join('');
  return `${a ? '… ' : ''}${t}${b < ss.length ? ' …' : ''}`;
}
function renderSources(passages, used, note, words, low = false) {
  $('#sources-card').hidden = !passages.length;
  $('#sources-h').textContent = low ? 'No se encontró ningún pasaje relevante' : pl(passages.length, 'pasaje encontrado', 'pasajes encontrados');
  $('#sources-sub').textContent = note;
  $('#sources').replaceChildren(...passages.map((p) => {
    const t = excerpt(p.text, words), copy = el('button', { type: 'button', className: 'lnk', textContent: 'Copiar con fuente' });
    copy.onclick = async () => { try { await navigator.clipboard.writeText(`“${flat(p.text)}”\n${where(p)}`); copy.textContent = 'Copiado'; } catch { copy.textContent = 'Se bloqueó la copia'; } setTimeout(() => { copy.textContent = 'Copiar con fuente'; }, 2500); };
    return el('li', { className: `res${used?.has(p.cid) ? ' cited' : ''}${low ? ' low' : ''}` },
      el('p', { className: 'res-h' }, el('b', { textContent: p.docName }), el('span', { textContent: where(p, false) }), used?.has(p.cid) ? el('span', { className: 'tag', textContent: 'Citado en la respuesta' }) : null),
      el('p', { className: 'res-t', dir: 'auto' }, marked(t, mentions(t, words))),
      el('p', { className: 'res-f' }, el('button', { type: 'button', className: 'lnk', textContent: 'Leer en contexto', onclick: () => openPassage(p, mentions(p.text, words)) }), copy,
        el('span', { className: 'cid', textContent: p.cid }), el('span', { className: 'hint', textContent: `relevancia ${p.score.toFixed(2)}` })));
  }));
}

// Every search in this visit. Kept in memory only.
const asked = [];
const now = () => new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
const flat = (t) => t.replace(/\s+/g, ' ').trim();
const short = (t, n = 170) => (t.length > n ? `${t.slice(0, t.lastIndexOf(' ', n) + 1 || n)}…` : t);
function logText() {
  return [`Búsquedas en B-RAG, ${new Date().toISOString().slice(0, 10)}`, 'Las respuestas las redactó un modelo de lenguaje a partir de los pasajes indicados. Comprueba cada una con el documento.', '',
    ...asked.flatMap((a, i) => [`${i + 1}. ${a.q}`, `${a.at}, ${a.scope}`, '', ...(a.text ? [a.text, '', a.who, ...a.notes.map((x) => `- ${x}`), ''] : []), ...a.passages.flatMap((p) => [`  ${p.cid}${a.used.has(p.cid) ? ' (citado)' : ''} ${where(p)}`, `      ${flat(p.text)}`]), '', ''])].join('\n');
}
const scopeText = () => { const n = inScope().length, all = usable().length; return n === all ? (n === 1 ? 'el único documento' : `los ${fN(n)} documentos`) : `${fN(n)} de ${pl(all, 'documento', 'documentos')}: ${inScope().map((d) => d.docName).join('; ')}`; };

// What the kit's "Save to case" button offers: passages, the answer, or places where a word stands.
window.kitCase = {
  offer() {
    const src = (p) => { const d = S.docs.find((x) => x.docId === p.docId), sha = [d?.hash, d?.id].find((x) => /^[0-9a-f]{64}$/.test(x || '')); return sha ? { sha256: sha, name: p.docName, size: d.size } : { name: p.docName }; };
    const row = (p, why, pick) => ({ key: `b-rag:${p.docName}:${p.page ?? ''}:${p.text.slice(0, 80)}`, title: `“${short(flat(p.text))}”`, text: `${p.text}\n\n${why}`, kind: 'passage', at: p.page != null ? { page: p.page } : null, source: src(p), made: { by: 'Búsqueda de B-RAG' }, pick });
    if (!$('#find').hidden) {
      const seen = new Set(), list = (S.found?.hits || []).map((h) => h.c).filter((c) => !seen.has(c.id) && seen.add(c.id));
      return list.slice(0, 50).map((c) => row(c, `Encontrado al buscar las palabras: ${S.found.q}`, false));
    }
    const a = asked.at(-1); if (!a?.passages.length || $('#sources-card').hidden) return [];
    const list = a.used.size ? a.passages.filter((p) => a.used.has(p.cid)) : a.passages;
    return [...list.map((p) => row(p, `${a.used.has(p.cid) ? 'Citado en la respuesta a' : 'Encontrado para'} la pregunta: ${a.q}`, a.used.has(p.cid))),
      ...(a.text ? [{ title: `Respuesta: ${a.q}`.slice(0, 200), text: `${a.text}\n\n${[a.who, ...a.notes].join('\n')}\nUna respuesta redactada por un modelo de lenguaje no es una prueba; los pasajes sí lo son.`, kind: 'answer', source: src(list[0]), made: { by: 'Respuesta de B-RAG' }, pick: false }] : [])];
  }
};

// What the comparison of the answer with its passages found, as counts and a list to look at.
const KIND = { uncited: () => 'no cita ningún pasaje', unknown: (w) => `cita ${w}, un pasaje que el modelo no recibió`, number: (w) => `el número ${w} no está en el pasaje citado`, name: (w) => `“${w}” no está en el pasaje citado`, quote: (w) => `la cita “${w}” no aparece palabra por palabra en el pasaje citado` };
function renderCheck(r) {
  const notes = r.issues.map((i) => `${KIND[i.kind](i.what)}${i.other.length ? `, pero está en ${i.other.join(', ')}` : ''}: “${flat(i.sentence.replace(CITE, (m) => (idsIn(m).length ? '' : m))).replace(/ ([.,;:!?])/g, '$1')}”`);
  const head = `${pl(r.sentences, 'oración', 'oraciones')}, ${fN(r.cited)} con un pasaje citado. ${pl(r.checked, 'nombre, número o cita comparado', 'nombres, números y citas comparados')}, ${fN(r.issues.filter((i) => ['number', 'name', 'quote'].includes(i.kind)).length)} sin encontrar.`;
  $('#check').hidden = !r.sentences; $('#check').classList.toggle('bad', !!notes.length);
  $('#check').replaceChildren(...[el('p', { textContent: head }), notes.length ? el('ul', null, notes.map((n) => el('li', { textContent: n[0].toUpperCase() + n.slice(1) }))) : null,
    r.skippedNames ? el('p', { className: 'hint', textContent: `No se compararon los nombres de ${pl(r.skippedNames, 'oración', 'oraciones')}, porque el pasaje está en otro sistema de escritura.` }) : null, el('p', { className: 'hint', textContent: 'Esto compara palabras. No puede saber si una oración significa lo mismo que su pasaje, ni si el documento tiene razón.' })].filter(Boolean));
  return [head, ...notes];
}

async function ask(write) {
  const q = $('#question').value.trim();
  if (!q) { setStatus('Primero escribe una pregunta.'); $('#question').focus(); return; }
  if (S.busy) return;
  if (!inScope().length) { setStatus('Todos los documentos están excluidos. Elige al menos uno para buscar.'); return; }
  S.busy = true;
  $('#findBtn').disabled = $('#askBtn').disabled = true; $('#stopBtn').hidden = false;
  $('#answer-card').hidden = $('#sources-card').hidden = $('#check').hidden = true; $('#answered').textContent = '';
  const engine = document.querySelector('input[name=engine]:checked').value;
  const k = clampNum(els.topK.value, 1, 20, 5);
  const min = clampNum(els.minScore.value, 0, 1, EMBED.minScore);
  const entry = { q, at: now(), scope: scopeText(), text: '', who: '', notes: [], passages: [], used: new Set() };
  try {
    setStatus('Buscando en tus documentos.');
    const ranked = await retrieve(q, min);
    const words = keyWords(q), relevant = withContext(ranked.filter((p) => p.relevant).slice(0, k));
    if (S.stopped) return setStatus('Detenido.');
    asked.push(entry); $('#logBtn').hidden = false;
    if (!relevant.length) {
      const closest = [...ranked].sort((a, b) => b.score - a.score).slice(0, k);
      entry.text = 'No se encontró ningún pasaje relevante.';
      renderSources(closest, null, `${write ? 'No se redactó ninguna respuesta. ' : ''}Estos son los más cercanos, por debajo de la puntuación de relevancia de ${min.toFixed(2)}. Prueba con otras palabras o con Buscar cada mención.`, words, true);
      setStatus('');
      return;
    }
    entry.passages = relevant;
    const note = `Primero el más parecido, de ${pl(new Set(relevant.map((p) => p.docId)).size, 'documento', 'documentos')}. Las palabras de tu pregunta aparecen marcadas.`;
    renderSources(relevant, null, note, words);
    if (!write) return setStatus('');
    $('#answer').textContent = ''; $('#answer-card').hidden = false;
    setStatus('Preparando el modelo de respuesta.');
    let text = '';
    const who = await generate(engine, q, relevant, (t) => { text = t; renderAnswer(t, relevant); });
    entry.text = text.trim(); entry.used = renderAnswer(entry.text, relevant);
    renderSources(relevant, entry.used, note, words);
    entry.who = $('#answered').textContent = `${who} Recibió ${pl(relevant.length, 'pasaje', 'pasajes')}.${S.stopped ? ' Se detuvo antes de terminar.' : ''}`;
    entry.notes = renderCheck(checkAnswer(entry.text, relevant, DECLINE));
    setStatus(S.stopped ? 'Detenido.' : '');
  } catch (err) {
    console.error(err);
    if (S.stopped) setStatus('Detenido.');
    else setStatus(`${write ? 'Falló la respuesta' : 'Falló la búsqueda'}: ${err?.message || err}`);
  } finally {
    S.busy = false; S.stop = null; S.stopped = false;
    $('#findBtn').disabled = $('#askBtn').disabled = false; $('#stopBtn').hidden = true; $('#ask-prog').hidden = true;
  }
}

// ---------- every mention ----------
function marked(text, spans) {
  const out = []; let at = 0;
  for (const m of spans) { out.push(text.slice(at, m.start), el('mark', { textContent: text.slice(m.start, m.end) })); at = m.end; }
  return [...out, text.slice(at)];
}
const SHOW = 200;
async function findMentions(ev) {
  ev?.preventDefault();
  const q = $('#words').value.trim(), terms = q.split(/[,،;\n]/).map((t) => t.trim()).filter((t) => fold(t).text.trim());
  const out = $('#find-out');
  if (!terms.length) { out.replaceChildren(el('p', { className: 'hint', textContent: 'Primero escribe una palabra, un nombre o un número.' })); return; }
  if (S.busy) { out.replaceChildren(el('p', { className: 'hint', textContent: 'Espera a que termine la otra tarea.' })); return; }
  await loadChunks();
  const docs = inScope(), hits = allMentions(S.chunks.filter((c) => !S.skip.has(c.docId)), terms, { whole: $('#whole').checked });
  S.found = { q, hits };
  const per = docs.map((d) => { const h = hits.filter((x) => x.c.docId === d.docId); return { d, h, pages: [...new Set(h.map((x) => x.c.page).filter((x) => x != null))] }; }).sort((a, b) => b.h.length - a.h.length);
  const paged = docs.some((d) => d.pages != null), withAny = per.filter((x) => x.h.length).length;
  const table = el('table', { className: 'tbl' }, el('thead', null, el('tr', null, el('th', { textContent: 'Documento' }), el('th', { className: 'num', textContent: 'Menciones' }), paged && el('th', { textContent: 'Páginas' }))),
    el('tbody', null, per.slice(0, 500).map((x) => el('tr', null, el('td', { textContent: x.d.docName }), el('td', { className: 'num', textContent: fN(x.h.length) }), paged && el('td', { textContent: x.pages.slice(0, 30).join(', ') + (x.pages.length > 30 ? ' …' : '') })))));
  const line = (h) => {
    let from = Math.max(0, h.start - 80), to = Math.min(h.text.length, h.end + 120);
    // Cut between words where there are spaces.
    if (from) { const i = h.text.indexOf(' ', from); if (i > 0 && i < h.start) from = i + 1; }
    if (to < h.text.length) { const i = h.text.lastIndexOf(' ', to); if (i >= h.end) to = i; }
    const same = hits.filter((x) => x.c === h.c && !!x.heading === !!h.heading);
    return el('li', null, el('button', { type: 'button', className: 'src', onclick: () => openPassage(h.c, same.filter((x) => !x.heading)) },
      el('span', { className: 'src-h' }, el('span', { className: 'cid', textContent: h.c.cid }), el('span', { textContent: where(h.c) + (h.heading ? ', en el título' : '') })),
      el('span', { className: 'src-t', dir: 'auto' }, from ? '…' : '', ...marked(h.text.slice(from, to).replace(/\n\n/g, '\n '), [{ start: h.start - from, end: h.end - from }]), to < h.text.length ? '…' : '')));
  };
  const save = el('button', { type: 'button', className: 'btn sm', textContent: 'Descargar como hoja de cálculo', onclick: () => {
    const cell = (v) => { v = String(v ?? ''); if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`; return `"${v.replace(/"/g, '""')}"`; };
    download([['documento', 'página', 'pasaje', 'encontrado', 'texto'], ...hits.map((h) => [h.c.docName, h.c.page, h.c.cid, h.text.slice(h.start, h.end), flat(h.text.slice(Math.max(0, h.start - 80), h.end + 120))])].map((x) => x.map(cell).join(',')).join('\r\n'), 'mentions.csv', 'text/csv');
  } });
  out.replaceChildren(el('div', { className: 'find-h' }, el('p', null, el('b', { textContent: pl(hits.length, 'mención', 'menciones') }), ` en ${fN(withAny)} de ${pl(docs.length, 'documento', 'documentos')}`, terms.length > 1 ? `: ${terms.map((t) => `${t} ${fN(hits.filter((h) => h.term === t).length)}`).join(', ')}` : ''), hits.length ? save : null),
    ...(docs.length ? [table] : []), ...(hits.length ? [el('ol', { className: 'sources' }, hits.slice(0, SHOW).map(line))] : []), ...(hits.length > SHOW ? [el('p', { className: 'hint', textContent: `Se muestran las primeras ${SHOW}. La hoja de cálculo tiene las ${fN(hits.length)}.` })] : []));
}
function download(text, name, type) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob(['\ufeff' + text], { type: `${type};charset=utf-8` })), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function mode(find) {
  $('#find').hidden = !find; $('#ask-pane').hidden = find;
  for (const b of document.querySelectorAll('#mode button')) { const on = (b.dataset.m === 'find') === find; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
  $(find ? '#words' : '#question').focus();
}

async function openPassage(p, spans = []) {
  await loadChunks();
  const n = S.chunks.findIndex((c) => c.id === p.id), near = (c) => (c?.docId === p.docId ? c : null);
  $('#pg-t').textContent = `${p.cid}, ${p.docName}`;
  $('#pg-meta').textContent = [where(p, false) || null, p.columns ? `columnas: ${p.columns}` : null, p.score != null ? `relevancia ${p.score.toFixed(2)}` : null].filter(Boolean).join(', ');
  const side = (c, before) => { if (!c) return null; const t = around(p, before ? c : null, before ? null : c, 1e4); return el('p', { className: 'near', dir: 'auto', textContent: (before ? t.before : t.after) }); };
  $('#pg-text').replaceChildren(...[side(near(S.chunks[n - 1]), true), el('p', { className: 'this', dir: 'auto' }, marked(p.text, spans)), side(near(S.chunks[n + 1]), false)].filter((x) => x?.textContent));
  $('#passage').showModal();
  // If the passage does not fit, it is shown from its beginning, under the last lines of what comes before.
  const box = $('#pg-text'); box.scrollTop = 0; const a = box.getBoundingClientRect(), b = $('#pg-text .this').getBoundingClientRect(); if (b.bottom > a.bottom) box.scrollTop = b.top - a.top - 48;
}

// ---------- wiring ----------
const els = {
  chunkSize: $('#chunkSize'), chunkOverlap: $('#chunkOverlap'), 
  topK: $('#topK'), minScore: $('#minScore'), device: $('#device'),
};
els.minScore.value = EMBED.minScore;

$('#pick').onclick = () => $('#file').click();
$('#file').onchange = (e) => { addFiles(e.target.files); e.target.value = ''; };
$('#sample').onclick = async () => {
  const r = await fetch('./samples/field-report.txt');
  addFiles([new File([await r.text()], 'field-report.txt', { type: 'text/plain' })]);
};
$('#saved-open').onclick = () => show(usable().length ? 'scr-ask' : 'scr-review');
$('#brand').onclick = () => show('scr-import');
for (const b of document.querySelectorAll('#nav [data-go]')) b.onclick = () => show(b.dataset.go);
$('#to-ask').onclick = () => show('scr-ask');
$('#lib-check').onclick = () => show('scr-review');
$('#add-more').onclick = () => show('scr-import');
$('#rebuild').onclick = async () => {
  for (const id of S.sessionIds) await dbDeleteDoc(id);
  S.sessionIds.clear();
  await refresh();
  show('scr-import');
  indexFiles(S.sessionFiles);
};
$('#wipe').onclick = async () => {
  if (!confirm('¿Borrar todos los documentos, pasajes y vectores que esta herramienta ha guardado en este navegador? No se puede deshacer. Los modelos descargados permanecen en la caché del navegador.')) return;
  await dbClearAll(); S.sessionIds.clear(); S.sessionFiles = []; S.lastRun = [];
  await refresh(); show('scr-import');
};
$('#ask-form').addEventListener('submit', (e) => { e.preventDefault(); ask(false); });
$('#askBtn').onclick = () => ask(true);
$('#question').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); ask(false); } });
$('#find-form').addEventListener('submit', findMentions);
for (const b of document.querySelectorAll('#mode button')) b.onclick = () => mode(b.dataset.m === 'find');
$('#scope-all').onclick = () => { S.skip = new Set(inScope().length ? usable().map((d) => d.docId) : []); renderScope(); };
$('#stopBtn').onclick = () => { S.stopped = true; S.stop?.(); };
$('#copyBtn').onclick = async () => {
  const t = `${$('#answer').textContent}\n\n${[$('#answered').textContent, ...asked.at(-1).notes].join('\n')}`;
  try { await navigator.clipboard.writeText(t); setStatus('Se copió la respuesta.'); } catch { setStatus('El navegador bloqueó la copia.'); }
};
$('#logBtn').onclick = () => download(logText(), `searches-${new Date().toISOString().slice(0, 10)}.txt`, 'text/plain');
$('#pg-close').onclick = () => $('#passage').close();
$('#passage').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
for (const r of document.querySelectorAll('input[name=engine]')) {
  r.addEventListener('change', () => document.querySelectorAll('#engines .mode').forEach((m) => m.classList.toggle('on', m.contains(document.querySelector('input[name=engine]:checked')))));
}

// Drag and drop anywhere on the page.
let dragDepth = 0;
addEventListener('dragenter', (e) => { if (e.dataTransfer?.types?.includes('Files')) { dragDepth++; document.body.classList.add('dragging'); } });
addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; document.body.classList.remove('dragging'); } });
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => {
  e.preventDefault(); dragDepth = 0; document.body.classList.remove('dragging');
  if (e.dataTransfer?.files?.length) { show('scr-import'); addFiles(e.dataTransfer.files); }
});

refresh().catch((e) => console.error(e));
chromeAvailable().then((ok) => { $('#eng-chrome').hidden = !ok; });

// For the steps of the example, and for tests/record.cjs, which makes samples/papers.json.
if (LEARN) window.kitLearn = {
  S, asked, embed, key, prompt: async (q) => userPrompt(q, withContext((await retrieve(q, EMBED.minScore)).filter((p) => p.relevant).slice(0, 5))),
  async fill(files) { // an empty library, then these files
    Object.assign(S, { sessionFiles: [...files], sessionIds: new Set(), skip: new Set(), lastRun: [] }); await dbClearAll(); await refresh(); show('scr-import'); await indexFiles(files);
  }
};
