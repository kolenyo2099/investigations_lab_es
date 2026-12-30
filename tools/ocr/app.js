// Text Reader: optical character recognition with Tesseract, in the browser. Each page keeps the picture, every word
// with its place in it and how sure the reader was of it, and the text as a person corrected it.
const V = '6.0.1', TESS = `https://cdn.jsdelivr.net/npm/tesseract.js@${V}/dist/`, CORE = 'https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.0', PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.2.108/build';
const LANGS = Object.fromEntries('eng inglés|ara árabe|fas persa|heb hebreo|kur kurdo (latino)|ckb kurdo (sorani)|pus pastún|urd urdu|tur turco|rus ruso|ukr ucraniano|bel bielorruso|spa español|por portugués|fra francés|deu alemán|ita italiano|nld neerlandés|pol polaco|ron rumano|ell griego|hun húngaro|ces checo|slk eslovaco|srp serbio (cirílico)|srp_latn serbio (latino)|hrv croata|bos bosnio|sqi albanés|bul búlgaro|mkd macedonio|aze azerí|hye armenio|kat georgiano|kaz kazajo|uzb uzbeko|uig uigur|chi_sim chino (simplificado)|chi_tra chino (tradicional)|jpn japonés|kor coreano|vie vietnamita|tha tailandés|mya birmano|khm jemer|lao lao|ind indonesio|msa malayo|tgl tagalo|hin hindi|ben bengalí|pan panyabí|guj guyaratí|mar maratí|nep nepalí|sin cingalés|tam tamil|tel telugu|kan canarés|mal malayalam|amh amárico|tir tigriña|swa suajili|yor yoruba|afr afrikáans|hat criollo haitiano|que quechua|syr siríaco|yid yidis|bod tibetano|swe sueco|nor noruego|dan danés|fin finés|est estonio|lav letón|lit lituano'.split('|').map(x => [x.slice(0, x.indexOf(' ')), x.slice(x.indexOf(' ') + 1)]));
const UNSURE = 70, MAX = 3200, SMALL = 2000, $ = (s) => document.querySelector(s);
const LEARN = new URLSearchParams(location.search).has('learn'); // the step-by-step example (learn/?ocr)
let pages = [], cur = null, chosen = '', worker = null, workerFor = '', busy = false, stopped = false, unsaved = false, nextId = 1;
const plural = (n, a, b = a + 's') => `${n.toLocaleString('es')} ${n === 1 ? a : b}`;
const status = (t) => { $('#status').textContent = t; }, msg = (t) => { $('#msg').textContent = t; $('#msg').hidden = !t; };
const bar = (f) => { $('#prog').hidden = f == null; $('#prog i').style.width = `${Math.round((f || 0) * 100)}%`; };
const show = (n) => { $('#scr-in').hidden = n !== 'in'; $('#scr-work').hidden = $('#more').hidden = n === 'in'; };
const isPdf = (f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);

// ---------------------------------------------------------------- bringing in
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const small = (c) => { const s = Math.min(1, 320 / Math.max(c.width, c.height)), t = canvas(c.width * s, c.height * s); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); return t.toDataURL('image/jpeg', .75); };
const add = (file, name, page, draw) => pages.push({ id: nextId++, file, name, page, draw, turn: 0, part: null, was: null, text: '', machine: '', lines: [], how: '', conf: null, langs: '', thumb: null }); // part: the box, was: the one that was read. lines: [{ turn, words: [{ t, c, b }] }], with the text, how sure, and the place
async function bring(list) {
  msg(''); const bad = [], before = pages.length;
  for (const f of list) try {
    if (isPdf(f)) {
      const pdfjs = await import(`${PDFJS}/pdf.min.mjs`); pdfjs.GlobalWorkerOptions.workerSrc = `${PDFJS}/pdf.worker.min.mjs`;
      const pdf = await pdfjs.getDocument({ data: await f.arrayBuffer() }).promise;
      // Pages are drawn when they are needed, so a long scan does not fill the memory.
      for (let i = 1; i <= pdf.numPages; i++) add(f, f.name, i, async () => { const p = await pdf.getPage(i), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: Math.min(3, MAX / Math.max(v0.width, v0.height)) }), c = canvas(v.width, v.height); await p.render({ canvasContext: c.getContext('2d'), viewport: v, canvas: c }).promise; return c; });
    } else {
      (await createImageBitmap(f)).close();
      add(f, f.name, null, async () => { const b = await createImageBitmap(f), s = Math.min(1, MAX / Math.max(b.width, b.height)), c = canvas(b.width * s, b.height * s); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close(); return c; });
    }
  } catch (e) { console.error(e); bad.push(f.name); }
  if (bad.length) { msg(`No se pudo abrir: ${bad.join(', ')}. La herramienta admite imágenes y PDF.`); status($('#msg').textContent); }
  if (pages.length > before) { show('work'); await open(pages[before]); }
}
async function picture(p) {
  let c = await p.draw();
  if (p.turn) { const side = p.turn % 180, t = canvas(side ? c.height : c.width, side ? c.width : c.height), x = t.getContext('2d'); x.translate(t.width / 2, t.height / 2); x.rotate(p.turn * Math.PI / 180); x.drawImage(c, -c.width / 2, -c.height / 2); c = t; }
  p.w = c.width; p.h = c.height; p.thumb = small(c); return c;
}

// ---------------------------------------------------------------- showing
async function open(p) {
  cur = p; const c = await picture(p); if (cur !== p) return;
  const v = $('#cv'); v.width = c.width; v.height = c.height; v.getContext('2d').drawImage(c, 0, 0);
  render();
}
function render() {
  const p = cur; if (!p) return;
  $('#count').textContent = pages.length;
  $('#pages').replaceChildren(...pages.map(q => { const b = document.createElement('button'); b.type = 'button'; b.className = 'pg'; b.setAttribute('aria-current', q === p); const i = document.createElement(q.thumb ? 'img' : 'span'); if (q.thumb) { i.src = q.thumb; i.alt = ''; } const s = document.createElement('span'), d = document.createElement('small'); s.textContent = q.page ? `${q.name}, página ${q.page}` : q.name; d.textContent = q.conf == null ? 'Sin leer' : `${plural(q.text.split(/\s+/).filter(Boolean).length, 'palabra')}${q.text !== q.machine ? ', con correcciones' : ''}`; s.append(d); b.append(i, s); b.onclick = () => { if (!busy) open(q); }; return b; }));
  const o = $('#ov'); o.setAttribute('viewBox', `0 0 ${p.w} ${p.h}`); o.replaceChildren();
  const rect = (x0, y0, x1, y1, cls) => { const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect'); for (const [k, v] of Object.entries({ x: x0, y: y0, width: x1 - x0, height: y1 - y0 })) r.setAttribute(k, v); if (cls) r.setAttribute('class', cls); o.append(r); };
  const words = p.lines.flatMap(l => l.words), un = words.filter(w => w.c < UNSURE).length, seen = left(p).filter(q => q.l.turn === p.turn); // what was read from the picture turned another way has its place there
  for (const q of seen) rect(...q.w.b); if (p.part) rect(...p.part, 'part');
  $('#whole').hidden = !p.part; const t = $('#text'); if (t.value !== p.text) { t.value = p.text; t.setSelectionRange(0, 0); chosen = ''; } t.readOnly = p.conf == null || busy;
  $('#tsub').textContent = p.conf == null ? 'Aún sin leer.' : p.text ? 'Corrígelo aquí. Encima se ve la línea de la imagen en la que estás.' : 'No se encontró texto.';
  $('#headline').textContent = p.conf == null ? 'Elige los idiomas y luego lee la página.' : !p.machine ? 'No se encontró texto. Prueba a girar la imagen, dibujar un recuadro alrededor del texto o elegir otro idioma.' : `${plural(words.length, 'palabra leída', 'palabras leídas')} en ${p.langs}${p.how === 'clean' ? ' a partir de una copia limpiada de la imagen' : ''}${un ? `. El lector tuvo dudas en ${un.toLocaleString('es')}${seen.length ? (un === 1 ? '; está marcada en la imagen' : '; están marcadas en la imagen') : ''}` : ''}. ${un > words.length / 2 && !p.was ? 'Dibuja un recuadro alrededor del texto y lee solo eso: así quedan fuera sellos, bordes y anotaciones a mano.' : 'También puede estar seguro y equivocarse, así que comprueba cada nombre, número y fecha.'}`;
  const any = pages.some(q => q.text), fresh = p.part && p.part !== p.was; $('#save').disabled = !any; $('#toTr').disabled = !p.text; $('#toRag').disabled = !any; $('#next').hidden = !un; $('#next').disabled = busy;
  $('#read').disabled = $('#add').disabled = $('#readAll').disabled = $('#turn').disabled = busy; $('#stop').hidden = !busy; $('#readAll').hidden = pages.length < 2; $('#add').hidden = !fresh || !p.text;
  $('#read').textContent = p.part ? !p.text ? 'Leer esta parte' : fresh ? 'Leer solo esta parte' : 'Volver a leer esta parte' : p.conf == null ? 'Leer esta página' : 'Volver a leer esta página'; line();
}

// ---------------------------------------------------------------- text and picture side by side
function pair(a, b, like) { // lays two lists side by side so that as much as possible agrees: the place in b for each of a, or -1
  const n = a.length, m = b.length, L = a.map((x, i) => b.map((y, j) => .01 + like(i, j))), best = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0)), at = Array(n).fill(-1);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], best[i + 1][j + 1] + L[i][j]);
  for (let i = 0, j = 0; i < n && j < m;) if (best[i][j] === best[i + 1][j + 1] + L[i][j]) at[i++] = j++; else best[i][j] === best[i + 1][j] ? i++ : j++;
  return at;
}
const key = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') || t, common = (a, b) => { const B = b.map(x => new Set(x)); return (i, j) => a[i].reduce((n, x) => n + B[j].has(x), 0) / Math.max(a[i].length, b[j].length, 1); }; // how much two of them share: words of a line, letters of a word
function places(p) { // every word of the text with the word of the picture it belongs to, also after lines were corrected, joined or added. Lines are compared by their words, or by their letters if no word agrees
  if (p.known?.text === p.text && p.known.lines === p.lines) return p.known.list;
  const rows = [...p.text.matchAll(/[^\n]*\S[^\n]*/g)].map(r => [...r[0].matchAll(/\S+/g)].map(w => ({ t: w[0], from: r.index + w.index, to: r.index + w.index + w[0].length }))), of = (l) => l.map(w => key(w.t)), a = rows.map(of), b = p.lines.map(l => of(l.words));
  const letters = (l) => l.map(x => [...x.join('')]), by = common(a, b), or = common(letters(a), letters(b)), lone = a.map((_, i) => !b.some((_, j) => by(i, j))); pair(a, b, (i, j) => lone[i] ? or(i, j) / 10 : by(i, j)).forEach((j, i) => { if (j < 0) return; const x = a[i], y = b[j], near = common(x.map(t => [...t]), y.map(t => [...t])); pair(x, y, (k, n) => x[k] === y[n] ? 1 : near(k, n) / 2).forEach((n, k) => { if (n >= 0) Object.assign(rows[i][k], { w: p.lines[j].words[n], l: p.lines[j] }); }); });
  p.known = { text: p.text, lines: p.lines, list: rows.flat() }; return p.known.list;
}
const middle = (l) => l.sort((a, b) => a - b)[l.length >> 1];
const left = (p) => places(p).filter(q => q.w?.c < UNSURE && q.t === q.w.t); // the marked words that are still as the reader wrote them
function line() { // the line of the picture where the cursor is, large, with a frame around the word. If several words are selected, the one that was surest
  const p = cur, list = p?.text ? places(p) : [], t = $('#text'), i = Math.max(0, list.findLastIndex(q => q.from <= t.selectionStart)); let x = list.filter(q => q.w && q.from >= t.selectionStart && q.to <= t.selectionEnd).sort((a, b) => b.w.c - a.w.c)[0]; for (let d = 0; d < list.length && !x; d++) x = [list[i - d], list[i + d]].find(q => q?.w);
  const c = $('#line'), open = p?.text ? left(p) : [], n = open.indexOf(list[i]); $('#where').textContent = n >= 0 ? `Palabra marcada ${n + 1} de ${open.length}` : open.length ? `${plural(open.length, 'palabra marcada', 'palabras marcadas')} sin cambios` : '';
  if (c.hidden = !x || x.l.turn !== p.turn) return; const [x0, y0, x1, y1] = x.w.b, mid = (w) => (w.b[0] + w.b[2]) / 2, near = [...x.l.words].sort((a, b) => Math.abs(mid(a) - mid(x.w)) - Math.abs(mid(b) - mid(x.w))).slice(0, 5); // the words around it say where the line runs, for a page that lies at an angle
  const k = devicePixelRatio, W = c.clientWidth, H = c.clientHeight, s = H / (2.8 * Math.max(8, middle(near.map(w => w.b[3] - w.b[1])))), g = c.getContext('2d'), far = W / 2 / s, cx = p.w < 2 * far ? p.w / 2 : Math.min(p.w - far, Math.max(far, mid(x.w))), cy = middle(near.map(w => (w.b[1] + w.b[3]) / 2));
  c.width = W * k; c.height = H * k; g.imageSmoothingQuality = 'high'; g.setTransform(k * s, 0, 0, k * s, k * (W / 2 - cx * s), k * (H / 2 - cy * s)); g.drawImage($('#cv'), 0, 0);
  g.fillStyle = 'rgba(255,226,106,.35)'; for (const { l, w: { b } } of open) if (l === x.l) g.fillRect(b[0], b[1], b[2] - b[0], b[3] - b[1]); g.strokeStyle = '#1747a6'; g.lineWidth = 2 / s; g.strokeRect(x0 - 4, y0 - 4, x1 - x0 + 8, y1 - y0 + 8);
}
function select(q) { // a word in the text, scrolled to where one can see it
  const t = $('#text'), s = getComputedStyle(t), d = Object.assign(document.createElement('div'), { textContent: t.value.slice(0, q.from) }), end = document.createElement('i'); d.append(end); d.style.cssText = `position:absolute;visibility:hidden;white-space:pre-wrap;overflow-wrap:break-word;box-sizing:border-box;width:${t.clientWidth}px;padding:${s.padding};font:${s.font}`; document.body.append(d); const y = end.offsetTop; d.remove();
  t.focus({ preventScroll: true }); t.setSelectionRange(q.from, q.to); chosen = `${q.from},${q.to}`; t.scrollTop = y - t.clientHeight / 3; line();
}

// ---------------------------------------------------------------- reading
async function reader() {
  const langs = [...new Set([$('#l1').value, $('#l2').value].filter(Boolean))], id = langs.join('+');
  if (worker && workerFor === id) return worker;
  await worker?.terminate(); worker = null; status('Cargando el lector. Cada idioma nuevo se descarga una vez y queda guardado en este navegador.');
  const load = async () => {
    const T = (await import(TESS + 'tesseract.esm.min.js')).default; let failed = null;
    return Promise.race([T.createWorker(langs, 1, { workerPath: TESS + 'worker.min.js', corePath: CORE, logger: (m) => { if (m.status === 'recognizing text') bar(m.progress); }, errorHandler: (e) => { failed?.(new Error(String(e?.message || e))); } }), new Promise((_, no) => { failed = no; })]);
  };
  worker = await load().catch(() => new Promise(ok => setTimeout(ok, 1500)).then(load)); // a second try, for a weak connection
  workerFor = id; return worker;
}
function copy(c, [x0, y0, x1, y1], how) { // what the reader gets. large: twice the size. clean: the grain smoothed and the background evened out, for worn or grey copies
  const s = how === 'large' ? 2 : 1, w = x1 - x0, h = y1 - y0, t = canvas(w * s, h * s), x = t.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, t.width, t.height); x.drawImage(c, x0, y0, w, h, 0, 0, t.width, t.height); if (how !== 'clean') return t;
  const img = x.getImageData(0, 0, w, h), d = img.data; let g = new Uint8ClampedArray(w * h), o = new Uint8ClampedArray(w * h); for (let i = 0; i < g.length; i++) g[i] = .3 * d[i * 4] + .59 * d[i * 4 + 1] + .11 * d[i * 4 + 2];
  for (let n = 0; n < 4; n++) for (const k of [1, w]) { o.set(g); for (let i = w; i < g.length - w; i++) o[i] = (g[i - k] + 2 * g[i] + g[i + k]) / 4; [g, o] = [o, g]; }
  const B = 100, nx = Math.ceil(w / B), ny = Math.ceil(h / B), sum = new Float64Array(nx * ny), num = new Float64Array(nx * ny), at = (i, j) => sum[Math.min(ny - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))]; // how light each block is, and between the blocks what lies in between
  for (let y = 0, i = 0; y < h; y++) for (let q = 0; q < w; q++, i++) { const b = (y / B | 0) * nx + (q / B | 0); sum[b] += g[i]; num[b]++; } for (let b = 0; b < sum.length; b++) sum[b] /= num[b];
  for (let y = 0, i = 0; y < h; y++) { const v = y / B - .5, j = Math.floor(v), f = v - j; for (let q = 0; q < w; q++, i++) { const u = q / B - .5, k = Math.floor(u), e = u - k; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 235 * g[i] / Math.max(40, (at(k, j) * (1 - e) + at(k + 1, j) * e) * (1 - f) + (at(k, j + 1) * (1 - e) + at(k + 1, j + 1) * e) * f); } }
  x.putImageData(img, 0, 0); return t;
}
async function look(w, c, box) { // reads it. If more than a quarter of the words are unsure, it reads a cleaned and, if it is small, a larger copy as well, and keeps what the reader was surest of
  let best = null; for (const how of ['', 'clean', ...(Math.max(box[2] - box[0], box[3] - box[1]) <= SMALL ? ['large'] : [])]) {
    if (how) status(`Muchas palabras son dudosas. Leyendo también una copia ${how === 'clean' ? 'limpiada' : 'ampliada'}.`); bar(0);
    const { data } = await w.recognize(copy(c, box, how), {}, { text: true, blocks: true }), s = how === 'large' ? 2 : 1, lines = (data.blocks || []).flatMap(k => k.paragraphs).flatMap(k => k.lines).map(l => ({ words: l.words.map(k => ({ t: k.text, c: Math.round(k.confidence), b: [k.bbox.x0, k.bbox.y0, k.bbox.x1, k.bbox.y1].map((v, i) => Math.round(v / s + box[i % 2])) })) }));
    const all = lines.flatMap(l => l.words), sure = all.filter(k => k.c >= UNSURE).length, score = all.length ? 2 * sure - all.length : -1e9; if (!best || score > best.score) best = { score, how, lines, text: (data.text || '').replace(/[ \t]+\n/g, '\n').trim(), conf: data.confidence }; if (stopped || all.length && sure >= .75 * all.length) break;
  } return best;
}
function take(p, got, more) { // puts a reading into the page. more: beside what is there, above it if it stands higher on the page
  const lines = got.lines.map(l => ({ turn: p.turn, ...l })), top = (l) => Math.min(...l.flatMap(k => k.words).map(k => k.b[1])), same = p.lines.filter(l => l.turn === p.turn), above = more && same.length && top(lines) < top(same), join = (a, b) => (above ? [b, a] : [a, b]).filter(Boolean).join('\n\n');
  if (more) { p.text = join(p.text, got.text); p.machine = join(p.machine, got.text); p.lines = above ? [...lines, ...p.lines] : [...p.lines, ...lines]; p.part = null; } else { p.text = p.machine = got.text; p.lines = lines; p.how = got.how; unsaved = false; }
  p.was = p.part; p.conf = got.conf; if (got.langs || workerFor) p.langs = got.langs || workerFor.split('+').map(l => LANGS[l]).join(' y '); return above ? 0 : p.text.length - got.text.length; // where it begins in the text
}
async function read(list, more) {
  if (busy) return; busy = true; stopped = false; render(); let n = 0;
  try {
    for (const p of list) {
      if (stopped) break;
      if (!more && p.conf != null && p.text !== p.machine && !confirm(`Corregiste el texto de ${p.page ? `la página ${p.page}` : p.name}. ¿Volver a leerlo y perder las correcciones?`)) continue;
      const w = await reader(); if (cur !== p) await open(p); status(list.length > 1 ? `Leyendo ${n + 1} de ${list.length}.` : 'Leyendo.');
      const got = await look(w, await picture(p), (p.part || [0, 0, p.w, p.h]).map(Math.round)), from = take(p, got, more); n++; render(); if (more && got.text) select({ from, to: from + got.text.length }); // to be seen, and typed over if it is wrong
    }
    status(stopped ? 'Detenido.' : 'Listo.');
  } catch (e) { console.error(e); worker = null; workerFor = ''; status(stopped ? 'Detenido.' : `Falló la lectura: ${!e?.message || /fetch|network|load|undefined/i.test(e.message) ? 'no se pudo descargar el lector o el idioma. Comprueba que se pueda acceder a cdn.jsdelivr.net.' : e.message}`); }
  busy = false; bar(null); render();
}

// ---------------------------------------------------------------- using the text
const note = (p) => { const n = p.text !== p.machine && left(p).length; return p.text === p.machine ? 'Lectura automática; cotéjala con la imagen.' : `Corregido por una persona.${n ? ` ${plural(n, 'palabra dudosa', 'palabras dudosas')} para el lector ${n === 1 ? 'sigue tal como la leyó' : 'siguen tal como las leyó'}.` : ''}`; };
const whole = () => pages.filter(p => p.text).map(p => `[${p.page ? `${p.name}, página ${p.page}` : p.name}. ${note(p)}]\n${p.text}`).join('\n\n');
const base = () => (cur?.name || 'texto').replace(/\.[^.]+$/, '');
$('#save').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([`Texto leído de imágenes con el Lector de texto (Tesseract) de Investigations Lab, ${new Date().toISOString().slice(0, 10)}.\n\n${whole()}\n`], { type: 'text/plain;charset=utf-8' })); a.download = `${base()}.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); unsaved = false; };
const pass = (to, text) => window.KitBar ? KitBar.send(to, new File([text], `${base()}.txt`, { type: 'text/plain' })) : status('Este navegador no puede pasar texto entre herramientas. Descárgalo.');
$('#toTr').onclick = () => pass('translate', cur.text); $('#toRag').onclick = () => pass('b-rag', whole());
window.kitCase = {
  offer: () => { unsaved = false; return pages.filter(p => p.text).map(p => { const s = $('#text'), sel = p === cur && `${s.selectionStart},${s.selectionEnd}` !== chosen /* what the tool selected does not count */ ? s.value.slice(s.selectionStart, s.selectionEnd).trim() : '', t = sel || p.text; return { key: sel ? null : `ocr:${p.name}:${p.file.size}:${p.page || 1}`, title: `“${t.replace(/\s+/g, ' ').replace(/^(.{100,160}) .*$/, '$1 …')}”`, text: `${t}\n\n${note(p)}`, kind: 'passage', at: p.page ? { page: p.page } : null, thumb: p.thumb, source: { file: p.file }, made: { by: 'Lector de texto (Tesseract)' }, pick: p === cur || pages.length < 10 }; }); },
  file: () => cur?.file || null
};

// ---------------------------------------------------------------- wiring
for (const [id, none] of [['#l1', ''], ['#l2', 'Sin segundo idioma']]) $(id).append(...(none ? [new Option(none, '')] : []), ...Object.entries(LANGS).sort((a, b) => a[1].localeCompare(b[1], 'es')).map(([k, v]) => new Option(v, k)));
$('#l1').value = LEARN ? 'eng' : 'spa'; // the letter of the example is in English
$('#pick').onclick = $('#more').onclick = () => $('#file').click(); $('#brand').onclick = () => { if (!busy) show('in'); };
$('#file').onchange = (e) => { const l = [...e.target.files]; e.target.value = ''; if (l.length && !busy) bring(l); };
$('#read').onclick = () => read([cur]); $('#add').onclick = () => read([cur], true); $('#readAll').onclick = () => read(pages);
$('#stop').onclick = async () => { stopped = true; status('Se detendrá después de esta página.'); };
$('#turn').onclick = () => { cur.turn = (cur.turn + 90) % 360; cur.part = cur.was = null; open(cur); };
$('#whole').onclick = () => { cur.part = null; render(); };
let later = 0; $('#text').oninput = () => { cur.text = $('#text').value; unsaved = true; chosen = ''; line(); clearTimeout(later); later = setTimeout(render, 300); }; // not when the field is left: that would rebuild the list of pages under the pointer, and the click would be lost
for (const e of ['keyup', 'pointerup', 'focus', 'select']) $('#text').addEventListener(e, () => setTimeout(line)); addEventListener('resize', () => { if (cur) line(); });
$('#next').onclick = () => { const l = left(cur), at = $('#text').selectionEnd; if (l.length) select(l.find(q => q.from >= at) || l[0]); };
$('#box').onclick = () => drawing(!$('#view').classList.contains('draw'));
const drawing = (v) => { $('#view').classList.toggle('draw', v); $('#box').setAttribute('aria-pressed', v); }; let drawn = false; // with a finger the picture scrolls and zooms until "Draw a box" is pressed
const at = (q) => { const r = $('#cv').getBoundingClientRect(); return [Math.min(1, Math.max(0, (q.clientX - r.left) / r.width)) * cur.w, Math.min(1, Math.max(0, (q.clientY - r.top) / r.height)) * cur.h]; };
$('#view').addEventListener('pointerdown', (e) => {
  drawn = false; if (busy || !cur || e.pointerType === 'touch' && !$('#view').classList.contains('draw')) return; const [x, y] = at(e), old = cur.part;
  e.preventDefault(); $('#view').setPointerCapture(e.pointerId);
  const move = (q) => { const [a, b] = at(q); cur.part = [Math.min(x, a), Math.min(y, b), Math.max(x, a), Math.max(y, b)]; render(); };
  const up = () => { $('#view').removeEventListener('pointermove', move); if (cur.part !== old && (cur.part[2] - cur.part[0] < 12 || cur.part[3] - cur.part[1] < 12)) cur.part = old; drawn = cur.part !== old; if (drawn) drawing(false); render(); };
  $('#view').addEventListener('pointermove', move); $('#view').addEventListener('pointerup', up, { once: true }); $('#view').addEventListener('pointercancel', up, { once: true });
});
$('#view').onclick = (e) => { if (drawn || busy || !cur?.text) return; const [x, y] = at(e), q = places(cur).find(q => q.l?.turn === cur.turn && x > q.w.b[0] - 6 && x < q.w.b[2] + 6 && y > q.w.b[1] - 6 && y < q.w.b[3] + 6); if (q) { select(q); $('#text').scrollIntoView({ block: 'nearest' }); } }; // a word in the picture is found in the text
$('#sample').onclick = async () => { try { $('#l1').value = 'eng'; bring(await Promise.all([1, 2].map(async n => { const r = await fetch(`samples/letter-1950-page-${n}.png`); if (!r.ok) throw new Error(r.status); return new File([await r.blob()], `letter-1950-page-${n}.png`, { type: 'image/png' }); }))); } catch (e) { console.error(e); msg('No se pudo cargar la carta. Comprueba tu conexión.'); } };
let drags = 0;
addEventListener('dragenter', () => { if (++drags === 1) document.body.classList.add('dragging'); }); addEventListener('dragleave', () => { if (--drags <= 0) { drags = 0; document.body.classList.remove('dragging'); } });
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); drags = 0; document.body.classList.remove('dragging'); const l = [...e.dataTransfer.files]; if (l.length && !busy) bring(l); });
addEventListener('paste', e => { if (e.target.closest?.('textarea')) return; const l = [...e.clipboardData.files]; if (l.length && !busy) bring(l); });
addEventListener('beforeunload', e => { if (unsaved && pages.some(p => p.text !== p.machine)) e.preventDefault(); });
if (LEARN) window.kitLearn = { get cur() { return cur; }, get pages() { return pages; }, get busy() { return busy; }, bring, open, take, places, select, render, UNSURE }; // for the step-by-step example (learn/steps/ocr.js)
