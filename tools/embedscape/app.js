/* EmbedScape: a network of texts, pictures, sound and video by what they are about. Flow: bring in -> check -> map.
   The method is in graph.js and network.js, the model in worker.js and model.js. */
import { MODEL, REVISION, MODEL_NAME, DIM, SIZE } from './model.js';
import { VOICES } from './voices.js';
import { canStream, streamAudioWindows, wholeFileWindows } from '../transcribe/audio-extractor.js';
const { Deck, ScatterplotLayer, LineLayer, IconLayer, OrthographicView } = window.deck;
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.2.108/build';
const SHEETJS = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs';
const LONG = 24000;                         // characters, roughly the 8,000 tokens the model reads
const SOUND_PART = 30, VIDEO_PART = 20;     // seconds that become one point
const FRAMES = 4;                           // pictures looked at in each part of a video
const MEDIA = ['text', 'photo', 'sound', 'video'];
const WORD = { text: ['texto', 'textos'], photo: ['foto', 'fotos'], sound: ['fragmento de audio', 'fragmentos de audio'], video: ['fragmento de video', 'fragmentos de video'] };

const $ = (s) => document.querySelector(s);
const fN = (n) => n.toLocaleString('es');
const pct = (a, b) => { const p = b ? Math.round((100 * a) / b) : 0; return a && !p ? 'menos del 1 %' : p + ' %'; };
const plural = (n, one, many = one + 's') => `${fN(n)} ${n === 1 ? one : many}`;
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v != null && v !== false) e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter((k) => k != null && k !== false));
  return e;
}
const put = (el, ...kids) => el.replaceChildren(...kids.flat().filter((k) => k != null && k !== false));
const status = (t) => ($('#status').textContent = t || '');


const count = (n, m) => plural(n, ...WORD[m]);
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const tick = () => new Promise((r) => setTimeout(r));

// The example (../learn/) opens this page with ?learn. It brings along what the model made of its own files, so that nobody has
// to download 400 MB to try it (samples/declaration.json, made by tests/record.cjs). All other material goes to the model as usual.
const LEARN = new URLSearchParams(location.search).has('learn');
let broughtP = null;
const brought = () => (broughtP ??= fetch('./samples/declaration.json').then((r) => r.json()).then(({ keys, vectors }) => {
  const v = new Float32Array(Uint8Array.from(atob(vectors), (c) => c.charCodeAt(0)).buffer);
  return new Map(keys.map((k, i) => [k, v.slice(i * DIM, (i + 1) * DIM)]));
}).catch(() => new Map()));
const keyOf = async (x) => x.key || (x.medium !== 'text' && Symbol()) || [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${x.as || 'item'} ${x.text}`)))].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');

/* ---------- state ---------- */
// S: { name, tables, docs, shots, clips, notes, items, vecs, net, tags, sel, hits, focus, colorBy, hide, tagOn, v }
// An item: { medium, text, label, link, file, page, t0, t1, thumb, also } where `also` lists word-for-word or file-for-file repeats.
let S = null;
const files = new Map();                    // the files of this visit, so a clip can be played; the browser does not keep them
let deckgl = null, view = null, run = 0, hoverI = -1;

/* ---------- screens ---------- */
function show(id) {
  for (const s of ['in', 'check', 'work']) $('#scr-' + s).hidden = s !== id;
  $('#nav').hidden = !S;
  for (const b of $('#nav').children) {
    b.classList.toggle('on', b.dataset.go === id);
    b.setAttribute('aria-current', b.dataset.go === id ? 'page' : 'false');
    b.disabled = (b.dataset.go === 'work' && !S?.net) || (b.dataset.go === 'check' && !!S?.opened);
  }
  $('.skip').href = '#scr-' + id;
  $('#dsName').textContent = S?.name || '';
}
$('#nav').addEventListener('click', (e) => e.target.dataset.go && show(e.target.dataset.go));
$('#brand').addEventListener('click', () => { stop(); S = null; files.clear(); show('in'); });

/* ---------- bring in ---------- */
function impMsg(t, err) { for (const m of document.querySelectorAll('.imp-msg')) { m.hidden = !t; m.textContent = t || ''; m.classList.toggle('err', !!err); } }
let adding = false;
$('#pick').addEventListener('click', () => { adding = false; $('#file').click(); });
$('#moreBtn').addEventListener('click', () => { adding = true; $('#file').click(); });
$('#file').addEventListener('change', (e) => { readFiles([...e.target.files], adding); e.target.value = ''; });
$('#sampleBtn').addEventListener('click', async () => {
  const r = await fetch('./sample-multilingual.csv');
  readFiles([new File([await r.blob()], 'sample-multilingual.csv', { type: 'text/csv' })]);
});
let dragN = 0;
addEventListener('dragenter', (e) => { e.preventDefault(); dragN++; document.body.classList.add('dragging'); });
addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; document.body.classList.remove('dragging'); } });
addEventListener('dragover', (e) => e.preventDefault());
// A dropped folder is read with everything in it.
async function dropped(dt) {
  const entries = [...dt.items].map((x) => x.webkitGetAsEntry?.()).filter(Boolean), out = [];
  if (!entries.some((e) => e.isDirectory)) return [...dt.files];
  const walk = async (e) => {
    if (e.isFile) return out.push(await new Promise((ok, no) => e.file(ok, no)));
    const rd = e.createReader();
    for (;;) { const l = await new Promise((ok, no) => rd.readEntries(ok, no)); if (!l.length) break; for (const x of l) await walk(x); }
  };
  for (const e of entries) await walk(e);
  return out.filter((f) => !f.name.startsWith('.'));
}
addEventListener('drop', async (e) => { e.preventDefault(); dragN = 0; document.body.classList.remove('dragging'); const more = !$('#scr-check').hidden; readFiles(await dropped(e.dataTransfer), more); });

const ext = (f) => (f.name.match(/\.([^.]+)$/)?.[1] || '').toLowerCase();
const IS = {
  photo: (f) => (/^image\//.test(f.type) || /^(jpe?g|png|gif|webp|bmp|avif)$/.test(ext(f))) && !/^(svg|heic|heif|tiff?)$/.test(ext(f)),
  video: (f) => /^video\//.test(f.type) || /^(mp4|m4v|mov|webm|mkv|ogv)$/.test(ext(f)),
  sound: (f) => /^audio\//.test(f.type) || /^(mp3|m4a|wav|ogg|oga|opus|flac|aac)$/.test(ext(f)),
};
const fresh = () => ({ name: '', tables: [], docs: [], shots: [], clips: [], notes: [], net: null });
const note = (t) => S.notes.push(t);
// Two files can have the same name in different folders; the second becomes "name (2)".
function register(f) { let key = f.name, i = 1; while (files.has(key) && files.get(key) !== f) key = `${f.name} (${++i})`; files.set(key, f); return key; }

let reading = false;
async function readFiles(list, add) {
  if (!list.length || reading) return;
  reading = true; stop();
  const before = S;
  if (list.length === 1 && ext(list[0]) === 'json') {
    try { impMsg('Leyendo ' + list[0].name + '…'); await loadMap(list[0]); } catch (err) { S = before; impMsg(`No se pudo leer ${list[0].name}. ${err.message || ''}`, true); }
    reading = false; return;
  }
  if (!add || !S?.name) { S = fresh(); files.clear(); show('in'); }
  S.net = null;
  const bad = [], odd = [];
  for (const [i, f] of list.entries()) {
    impMsg(list.length > 1 ? `Leyendo el archivo ${fN(i + 1)} de ${fN(list.length)}: ${f.name}` : `Leyendo ${f.name}…`);
    const e = ext(f);
    try {
      if (['csv', 'tsv'].includes(e)) await readCsv(f);
      else if (['xlsx', 'xls'].includes(e)) await readSheet(f);
      else if (['ndjson', 'jsonl'].includes(e)) readPosts(f.name, await f.text());
      else if (['txt', 'md', 'pdf'].includes(e)) await readDoc(f, e);
      else if (IS.photo(f)) S.shots.push({ file: f, name: register(f) });
      else if (IS.video(f)) await readClip(f, 'video');
      else if (IS.sound(f)) await readClip(f, 'sound');
      else odd.push(f.name);
    } catch (err) { bad.push(`${f.name} (${String(err.message || err).replace(/\.$/, '')})`); }
  }
  reading = false;
  if (bad.length) note(`${plural(bad.length, 'archivo')} ${bad.length === 1 ? 'no se pudo leer y queda fuera' : 'no se pudieron leer y quedan fuera'}: ${bad.slice(0, 5).join('; ')}${bad.length > 5 ? '; y otros' : ''}.`);
  if (odd.length) note(`${plural(odd.length, 'archivo')} de un tipo que esta herramienta no lee ${odd.length === 1 ? 'quedó fuera' : 'quedaron fuera'}: ${odd.slice(0, 5).join(', ')}${odd.length > 5 ? ' y otros' : ''}.`);
  const all = [...S.tables, ...S.docs, ...S.shots, ...S.clips];
  if (!all.length) { const t = S.notes.join(' '); S = before?.name && add ? before : null; if (!S) show('in'); return impMsg(t || 'No se pudo leer nada de su contenido.', true); }
  const names = [...new Set([...S.tables.map((t) => t.name), ...S.docs.map((d) => d.document), ...S.shots.map((f) => f.name), ...S.clips.map((c) => c.name)])];
  S.name = names.length === 1 ? names[0] : plural(names.length, 'archivo');
  impMsg('');
  review();
}

function addTable(name, rows, fields) { const t = { name, rows, fields, col: {} }; guessCols(t); S.tables.push(t); }
function readCsv(file) {
  return new Promise((ok, no) => Papa.parse(file, {
    header: true, skipEmptyLines: 'greedy',
    complete: (r) => {
      if (!r.data.length) return no(new Error('no tiene filas debajo del encabezado'));
      addTable(file.name, r.data, r.meta.fields || Object.keys(r.data[0]));
      if (r.errors.length) note(`${plural(r.errors.length, 'fila')} de ${file.name} con problemas de formato; los datos pueden estar incompletos.`);
      ok();
    },
    error: no,
  }));
}
async function readSheet(file) {
  const XLSX = await import(SHEETJS), wb = XLSX.read(await file.arrayBuffer());
  let got = 0;
  for (const s of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[s], { defval: '', raw: false });
    if (rows.length) { got++; addTable(wb.SheetNames.length > 1 ? `${file.name}, ${s}` : file.name, rows, Object.keys(rows[0])); }
  }
  if (!got) throw new Error('no tiene filas debajo del encabezado');
}

// Zeeschuimer NDJSON: pick out the post text, account and counts for Twitter/X, TikTok and Instagram.
function flattenPost(row) {
  const d = row.data || {};
  const g = (p, o = d) => p.split('.').reduce((a, k) => (a && typeof a === 'object' ? a[k] : undefined), o);
  const src = String(row.source_platform || '').toLowerCase();
  const pf = /twitter|x\.com/.test(src) ? 'twitter' : src.includes('instagram') ? 'instagram' : src.includes('tiktok') ? 'tiktok'
    : d.__typename === 'Tweet' || g('legacy.full_text') ? 'twitter' : g('author.uniqueId') || g('video.playAddr') ? 'tiktok'
    : g('caption.text') || g('owner.username') || d.image_versions2 ? 'instagram' : 'unknown';
  const o = {};
  for (const k in row) if (k !== 'data' && typeof row[k] !== 'object') o[k] = row[k];
  o.platform = pf;
  const ts = (s) => (s ? new Date(s * 1000).toISOString() : '');
  if (pf === 'twitter') {
    const u = g('core.user_results.result') || {}, L = d.legacy || {};
    Object.assign(o, {
      text: L.full_text || d.full_text || d.text || '',
      username: g('core.screen_name', u) || g('legacy.screen_name', u) || u.screen_name || '',
      full_name: g('core.name', u) || g('legacy.name', u) || u.name || '',
      likes: L.favorite_count || 0, retweets: L.retweet_count || 0, comments: L.reply_count || 0,
      views: parseInt(g('views.count')) || 0,
      hashtags: (g('legacy.entities.hashtags') || []).map((x) => x.text).join(', '),
      created_at: L.created_at || '',
    });
  } else if (pf === 'tiktok') {
    const a = d.author || {}, st = d.stats || d.statsV2 || {};
    Object.assign(o, {
      text: d.desc || g('contents.0.desc') || '', username: a.uniqueId || '', full_name: a.nickname || '',
      likes: parseInt(st.diggCount) || 0, comments: parseInt(st.commentCount) || 0, views: parseInt(st.playCount) || 0, shares: parseInt(st.shareCount) || 0,
      hashtags: [...new Set([...(d.challenges || []).map((c) => c.title), ...(d.textExtra || []).map((t) => t.hashtagName)].filter(Boolean))].join(', '),
      created_at: ts(d.createTime),
    });
  } else if (pf === 'instagram') {
    const ow = d.owner || d.user || {}, cap = g('caption.text') || '';
    Object.assign(o, {
      text: cap || d.accessibility_caption || '', username: ow.username || '', full_name: ow.full_name || '',
      likes: d.like_count || 0, comments: d.comment_count || 0, views: d.view_count || d.play_count || 0,
      hashtags: [...new Set((cap.match(/#[\wÀ-ɏ]+/g) || []).map((m) => m.slice(1)))].join(', '),
      created_at: ts(d.taken_at),
    });
  } else {
    Object.assign(o, {
      text: g('legacy.full_text') || g('caption.text') || d.desc || d.text || d.full_text || d.body || '',
      username: d.username || d.screen_name || '', created_at: d.created_at || d.timestamp || '',
    });
  }
  o.id = d.id || d.rest_id || d.pk || g('legacy.id_str') || o.id || '';
  return o;
}
function readPosts(name, text) {
  let bad = 0;
  const rows = text.split('\n').filter((l) => l.trim()).map((l) => { try { return flattenPost(JSON.parse(l)); } catch { bad++; return null; } }).filter(Boolean);
  if (!rows.length) throw new Error('ninguna línea es JSON válido');
  addTable(name, rows, [...new Set(rows.flatMap(Object.keys))]);
  if (bad) note(`${plural(bad, 'línea')} de ${name} no ${bad === 1 ? 'se pudo leer como JSON y se omitió' : 'se pudieron leer como JSON y se omitieron'}.`);
}

// Split text into passages of roughly a paragraph, breaking at sentence ends.
function chunk(t, max = 1200) {
  const out = []; let cur = '';
  for (const s of t.split(/(?<=[.!?。؟])\s+/)) {
    if (cur && cur.length + s.length > max) { out.push(cur); cur = ''; }
    cur += (cur ? ' ' : '') + s;
    while (cur.length > max * 1.5) { out.push(cur.slice(0, max)); cur = cur.slice(max); }
  }
  out.push(cur);
  return out.map((s) => s.trim()).filter(Boolean);
}
async function readDoc(f, e) {
  const put = (page, paras) => { let n = 0; for (const p of paras) for (const c of chunk(p)) S.docs.push({ label: `${f.name}${page ? ' p. ' + page : ''} #${++n}`, document: f.name, page, text: c }); };
  if (e !== 'pdf') {
    const t = (await f.text()).replace(/\r\n?/g, '\n');
    let paras = t.split(/\n\s*\n/);
    if (paras.length === 1) paras = t.split('\n'); // one text per line
    const had = S.docs.length;
    put('', paras.map((p) => p.replace(/\s+/g, ' ').trim()));
    if (S.docs.length === had) throw new Error('está vacío');
    return;
  }
  const pdf = await openPdf(f); let scans = 0;
  for (let i = 1; i <= pdf.numPages; i++) {
    const t = (await (await pdf.getPage(i)).getTextContent()).items.map((x) => x.str + (x.hasEOL ? ' ' : '')).join('').replace(/\s+/g, ' ').trim();
    if (t) put(i, [t]); else { S.shots.push({ file: f, name: register(f), page: i }); scans++; }
  }
  if (scans) note(`${plural(scans, 'página')} de ${f.name} sin capa de texto, probablemente por ser ${scans === 1 ? 'un escaneo. Se lee como imagen' : 'escaneos. Se leen como imágenes'}. El Lector de texto puede convertir antes los escaneos en texto.`);
}
let pdfjs = null;
async function openPdf(f) {
  pdfjs ??= await import(`${PDFJS}/pdf.min.mjs`);
  pdfjs.GlobalWorkerOptions.workerSrc = `${PDFJS}/pdf.worker.min.mjs`;
  return pdfjs.getDocument({ data: await f.arrayBuffer() }).promise;
}
function readClip(f, medium) {
  return new Promise((ok, no) => {
    const v = document.createElement(medium === 'video' ? 'video' : 'audio'), url = URL.createObjectURL(f), end = (fn, x) => { clearTimeout(to); URL.revokeObjectURL(url); fn(x); };
    const to = setTimeout(() => end(no, new Error('este navegador no puede reproducirlo')), 15000);
    v.preload = 'metadata';
    v.onerror = () => end(no, new Error('este navegador no puede reproducirlo'));
    v.onloadedmetadata = () => {
      const seconds = v.duration;
      if (medium === 'video' && !v.videoWidth) return end(no, new Error('este navegador no puede reproducirlo'));
      S.clips.push({ file: f, name: register(f), medium, seconds: isFinite(seconds) ? seconds : 0 }); end(ok);
    };
    v.src = url;
  });
}

/* ---------- check ---------- */
function guessCols(t) {
  const sample = t.rows.slice(0, 300), f = t.fields;
  const vals = (c) => sample.map((r) => String(r[c] ?? '').trim()).filter(Boolean);
  let text = '', best = 0;
  for (const c of f) {
    const v = vals(c).filter((x) => !/^https?:\/\//i.test(x) && isNaN(+x));
    const score = v.reduce((a, x) => a + x.length, 0) / (sample.length || 1);
    if (score > best) { best = score; text = c; }
  }
  const link = f.find((c) => { const v = vals(c); return v.length && v.filter((x) => /^https?:\/\//i.test(x)).length / v.length > 0.8; }) || '';
  const label = f.find((c) => c !== text && /^(title|headline|name|label|username|author|id)$/i.test(c)) || '';
  t.col = { text: text || f[0], label, link };
}

const SCRIPTS = ['Latin', 'Arabic', 'Cyrillic', 'Greek', 'Hebrew', 'Devanagari', 'Bengali', 'Han', 'Hangul', 'Thai', 'Ethiopic', 'Georgian', 'Armenian', 'Tamil']
  .map((s) => [s, new RegExp(`\\p{Script=${s}}`, 'gu')]);
const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const STOP = {
  English: 'the and of to in is was were for with from that this are be by on or not has have no his her their shall as at it',
  Spanish: 'el los las del y que por con una para se fue están la de en a su sus es no ni o un al como más ha han será son tiene nadie',
  French: 'le les des du et est une dans pour que au ont sont la de un en à a il elle ne sa son ses ou par sur avec ce qui aux être l d',
  Portuguese: 'o os do da dos em não uma com para que são foi a as à e de das no na um por ao ou se seu sua é será tem ninguém mais',
  German: 'der die das und ist nicht mit von ein eine den sind in zu im auf für des dem er sie es hat oder an bei wird werden darf niemand',
  Italian: 'il gli della di che è per una con non nel sono la le lo i e a da in un dei delle del alla al ha si suo ogni nessun essere o l',
};
const STOPSETS = Object.entries(STOP).map(([k, v]) => [k, new Set(v.split(' '))]);
// Display names; the keys are what langOf returns and what voices.js is indexed by.
const LANG_ES = { English: 'inglés', Spanish: 'español', French: 'francés', Portuguese: 'portugués', German: 'alemán', Italian: 'italiano', Japanese: 'japonés', Chinese: 'chino', Korean: 'coreano',
  'Arabic script': 'escritura árabe', 'Cyrillic script': 'escritura cirílica', 'Greek script': 'escritura griega', 'Hebrew script': 'escritura hebrea', 'Devanagari script': 'escritura devanagari', 'Bengali script': 'escritura bengalí',
  'Thai script': 'escritura tailandesa', 'Ethiopic script': 'escritura etíope', 'Georgian script': 'escritura georgiana', 'Armenian script': 'escritura armenia', 'Tamil script': 'escritura tamil',
  'No letters': 'sin letras', 'Unsure (Latin script)': 'dudoso (alfabeto latino)' };
// Rough language guess: the writing system, and for Latin script a vote of common words.
function langOf(t) {
  let best = '', n = 0;
  for (const [s, re] of SCRIPTS) { const c = (t.match(re) || []).length; if (c > n) { n = c; best = s; } }
  if (!best) return 'No letters';
  if (best === 'Han') return KANA.test(t) ? 'Japanese' : 'Chinese';
  if (best === 'Hangul') return 'Korean';
  if (best !== 'Latin') return best + ' script';
  const words = t.toLowerCase().match(/\p{L}+/gu) || [];
  let lang = 'Unsure (Latin script)', top = 0;
  for (const [k, set] of STOPSETS) { const c = words.filter((w) => set.has(w)).length; if (c > top) { top = c; lang = k; } }
  return lang;
}


// Every text of the collection, repeats folded into one item so that copies cannot pass for a group.
function textItems() {
  const by = new Map(); let empty = 0, repeats = 0;
  const add = (x) => {
    if (!x.text) return empty++;
    const had = by.get(x.text);
    if (had) { repeats++; had.also.push({ label: x.label, link: x.link || '' }); for (const t of x.tags || []) had.tags.push(t); return; }
    by.set(x.text, { medium: 'text', link: '', also: [], tags: [], ...x });
  };
  for (const t of S.tables) t.rows.forEach((r, i) => add({
    text: String(r[t.col.text] ?? '').trim(), label: (t.col.label && String(r[t.col.label] ?? '').trim()) || `${S.tables.length > 1 ? t.name + ', ' : ''}fila ${i + 1}`,
    link: t.col.link ? String(r[t.col.link] ?? '') : '', file: t.name, tags: Array.isArray(r[OLD_TAGS]) ? [...r[OLD_TAGS]] : [],
  }));
  for (const d of S.docs) add({ text: d.text, label: d.label, file: d.document, page: d.page || null });
  return { items: [...by.values()], empty, repeats };
}
const OLD_TAGS = '\u0000tags';              // tags carried over from a map made with the earlier model

const partsOf = (c) => Math.max(1, Math.round(c.seconds / (c.medium === 'video' ? VIDEO_PART : SOUND_PART)));
const mediaIn = () => MEDIA.filter((m) => (m === 'text' ? S.texts.items.length : m === 'photo' ? S.shots.length : m === 'video' ? S.clips.some((c) => c.medium === 'video') : S.clips.length));

function review() {
  const opt = (t, key, none) => h('select', { onchange: (e) => { t.col[key] = e.target.value; renderChecks(); } }, none && h('option', { value: '' }, none), t.fields.filter((c) => c !== OLD_TAGS).map((c) => h('option', { value: c, selected: c === t.col[key] }, c)));
  put($('#colsList'), S.tables.map((t) => h('div', {}, S.tables.length > 1 && h('p', { class: 'colname' }, t.name), h('div', { class: 'cols' },
    h('label', { class: 'fld' }, h('span', {}, 'Texto'), opt(t, 'text')),
    h('label', { class: 'fld' }, h('span', {}, 'Nombre que se muestra en cada punto'), opt(t, 'label', 'Número de fila')),
    h('label', { class: 'fld' }, h('span', {}, 'Enlace al original'), opt(t, 'link', 'Ninguno'))))));
  $('#colsBox').hidden = !S.tables.length;
  renderChecks();
  show('check');
  $('#scr-check').focus();
}

async function renderChecks() {
  S.texts = textItems();
  const { items, empty, repeats } = S.texts, L = [], vids = S.clips.filter((c) => c.medium === 'video'), snd = S.clips.filter((c) => c.medium === 'sound');
  const ck = (st, t) => L.push(h('li', { class: 'ck ' + st }, h('span', { class: 'ic', 'aria-hidden': 'true' }, st === 'ok' ? '✓' : st === 'warn' ? '!' : '✕'),
    h('span', {}, h('span', { class: 'sr' }, st === 'ok' ? 'Correcto: ' : st === 'warn' ? 'Aviso: ' : 'Problema: '), t)));
  const secs = (l) => clock(l.reduce((a, c) => a + c.seconds, 0)), vp = vids.reduce((a, c) => a + partsOf(c), 0), sp = snd.reduce((a, c) => a + partsOf(c), 0);
  if (S.tables.length) ck('ok', S.tables.map((t) => `${plural(t.rows.length, 'fila')} de ${t.name}, con el texto en la columna ${t.col.text}.`).slice(0, 6).join(' '));
  if (S.docs.length) ck('ok', `${plural(new Set(S.docs.map((d) => d.document)).size, 'documento')}, ${plural(S.docs.length, 'pasaje')} en total.`);
  if (S.shots.length) ck('ok', `${count(S.shots.length, 'photo')}; cada foto es un punto.`);
  if (vids.length) ck('ok', `${plural(vids.length, 'video')}, ${secs(vids)} en total: un punto por cada ${VIDEO_PART} segundos de imagen (unos ${fN(vp)}) y otro por cada ${SOUND_PART} segundos de su audio.`);
  if (snd.length) ck('ok', `${plural(snd.length, 'grabación', 'grabaciones')}, ${secs(snd)} en total: un punto por cada ${SOUND_PART} segundos, unos ${fN(sp)}.`);
  for (const t of S.notes) ck('warn', t);
  if (empty) ck('warn', `${plural(empty, 'fila')} sin texto ${empty === 1 ? 'quedará' : 'quedarán'} fuera.`);
  if (repeats) ck('warn', `${plural(repeats, 'texto')} ${repeats === 1 ? 'repite' : 'repiten'} otro palabra por palabra. Las repeticiones se unen en un solo punto que enumera sus copias, para que no puedan pasar por un grupo.`);
  const long = items.filter((x) => x.text.length > LONG).length;
  if (long) ck('warn', `${plural(long, 'texto')} ${long === 1 ? 'es más largo' : 'son más largos'} de lo que el modelo puede leer, y solo cuenta el comienzo${long === 1 ? '' : ' de cada uno'}.`);
  if (items.length) {
    const langs = {}; for (const t of items.slice(0, 5000)) { const l = langOf(t.text); langs[l] = (langs[l] || 0) + 1; }
    ck('ok', `Idiomas, aproximadamente${items.length > 5000 ? ' (primeros 5000 textos)' : ''}: ${Object.entries(langs).sort((a, b) => b[1] - a[1]).map(([k, c]) => `${LANG_ES[k] || k} ${pct(c, Math.min(items.length, 5000))}`).join(', ')}.`);
  }
  const total = items.length + S.shots.length + vp + sp;
  if (total < 20) ck('bad', 'Hay muy pocos elementos para distinguir los vínculos del azar. El mapa necesita al menos 20.');
  put($('#checks'), L);
  $('#ckTitle').textContent = `${S.name}: ${S.clips.length ? 'unos ' : ''}${plural(total, 'punto')}`;
  $('#buildBtn').disabled = total < 20;
  const media = mediaIn(), mb = SIZE.text + (media.some((m) => m === 'photo' || m === 'video') ? SIZE.photo : 0) + (media.includes('sound') ? SIZE.sound : 0);
  const gpu = !!(await navigator.gpu?.requestAdapter().catch(() => null));
  $('#modelNote').textContent = `La primera vez, el navegador descarga las partes de ${MODEL_NAME} que necesita esta colección, unos ${mb} MB, y las conserva. ${gpu ? 'Se ejecuta en la tarjeta gráfica de esta computadora.' : 'Este navegador no da acceso a una tarjeta gráfica, así que el trabajo lo hace el procesador.'}`;
  const slow = !gpu && media.length > (media.includes('text') ? 1 : 0), n = $('#ckNote');
  n.hidden = !slow; n.textContent = 'En el procesador, cada foto, fragmento de audio o de video tarda varios segundos. Si tienes muchos, usa un Chrome o Edge reciente en una computadora con tarjeta gráfica, o prueba primero con una parte de la colección.';
}

/* ---------- build ---------- */
let W = null, N = null, calls = new Map(), callId = 0, onDownload = null;
function stop() { run++; W?.terminate(); N?.terminate(); W = N = null; for (const c of calls.values()) c.no(new Error('stopped')); calls.clear(); resetBuild(); }
function heard(data) {
  if (data.type === 'download') return onDownload?.(data);
  if (data.type === 'broken') { for (const c of calls.values()) c.no(new Error(data.message || 'No se pudo iniciar el modelo.')); return calls.clear(); }
  const c = calls.get(data.id); if (!c) return;
  calls.delete(data.id); data.type === 'vecs' ? c.ok(data.vecs) : c.no(new Error(data.message));
}
// Without a graphics card, the model runs in a hidden frame where the browser allows several threads (engine/sw.js).
// Where that does not work, it runs in an ordinary worker, on one thread.
async function threaded() {
  if (!navigator.serviceWorker || await navigator.gpu?.requestAdapter().catch(() => null)) return null;
  const f = h('iframe', { src: './engine/', hidden: '', title: 'Motor de EmbedScape' });
  let hear, over = false; const end = () => { over = true; removeEventListener('message', hear); f.remove(); };
  const ready = new Promise((ok) => {
    hear = ({ data, source, origin }) => {
      if (source !== f.contentWindow || origin !== location.origin || !data?.engine) return;
      data.engine.type === 'frame' ? ok(data.engine.threads) : heard(data.engine);
    };
    addEventListener('message', hear);
  });
  const start = async () => {
    const reg = await navigator.serviceWorker.register('./engine/sw.js'), sw = reg.active || reg.waiting || reg.installing;
    if (sw.state !== 'activated') await new Promise((ok) => sw.addEventListener('statechange', () => sw.state === 'activated' && ok()));
    if (!over) document.body.append(f);
    return ready;
  };
  const works = await Promise.race([start().catch(() => false), new Promise((ok) => setTimeout(ok, 5000, false))]);
  if (!works) { end(); return null; }
  return { postMessage: (data, move) => f.contentWindow.postMessage(data, location.origin, move), terminate: end };
}
function plain() {
  const w = new Worker('./engine/worker.js', { type: 'module' });
  w.onmessage = ({ data }) => heard(data);
  w.onerror = (e) => heard({ type: 'broken', message: e.message });
  return w;
}
let starting = null;
async function ask(needs, batch) {
  const now = run, keys = LEARN && await Promise.all(batch.map(keyOf)), have = LEARN && await brought();
  if (LEARN && keys.every((k) => have.has(k))) return keys.map((k) => have.get(k));
  if (!W) {
    W = await (starting ??= threaded().then((t) => t || plain()).finally(() => { starting = null; }));
    if (now !== run) throw new Error('stopped');
  }
  const vecs = await new Promise((ok, no) => {
    const id = ++callId; calls.set(id, { ok, no });
    W.postMessage({ id, needs, batch }, batch.flatMap((b) => [...(b.frames || []).map((f) => f.data.buffer), ...(b.audio ? [b.audio.buffer] : [])]));
  });
  if (LEARN) keys.forEach((k, i) => have.set(k, vecs[i]));
  return vecs;
}
function prog(p, t) {
  $('#progText').textContent = t;
  $('#progFill').style.width = p + '%';
  $('.prog').setAttribute('aria-valuenow', Math.round(p));
}
function resetBuild() { $('#buildBtn').disabled = false; $('#moreBtn').disabled = false; $('#prog').hidden = true; $('#cancelBtn').hidden = false; }
$('#cancelBtn').addEventListener('click', stop);

function draw(src, w, h0, max) {
  const s = Math.min(1, max / Math.max(w, h0)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h0 * s));
  c.getContext('2d', { willReadFrequently: true }).drawImage(src, 0, 0, c.width, c.height);
  return c;
}
const pixels = (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height); return { data: d.data, width: d.width, height: d.height }; };
const small = (c) => draw(c, c.width, c.height, 160).toDataURL('image/jpeg', 0.75);
const sha = async (f) => (crypto.subtle ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', await f.arrayBuffer()))].map((b) => b.toString(16).padStart(2, '0')).join('') : `${f.name}|${f.size}`);

// Everything that is not text, one item at a time, so that only the item at hand is in memory.
async function* mediaItems(skip) {
  const seen = new Map(); let pdf = null, pdfOf = null;
  for (const f of S.shots) {
    try {
      let c;
      if (f.page) {
        if (pdfOf !== f.file) { pdf = await openPdf(f.file); pdfOf = f.file; }
        const p = await pdf.getPage(f.page), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: 1200 / Math.max(v0.width, v0.height) });
        c = document.createElement('canvas'); c.width = v.width; c.height = v.height;
        await p.render({ canvasContext: c.getContext('2d'), canvas: c, viewport: v }).promise;
      } else {
        const key = await sha(f.file);
        if (seen.has(key)) { seen.get(key).also.push({ label: f.name, link: '' }); continue; }
        const b = await createImageBitmap(f.file); c = draw(b, b.width, b.height, 1024); b.close();
        const item = { medium: 'photo', text: '', label: f.name, link: '', file: f.name, thumb: small(c), also: [], tags: [] };
        seen.set(key, item); yield { item, input: { medium: 'photo', frames: [pixels(c)], key } }; continue;
      }
      yield { item: { medium: 'photo', text: '', label: `${f.name} p. ${f.page}`, link: '', file: f.name, page: f.page, thumb: small(c), also: [], tags: [] }, input: { medium: 'photo', frames: [pixels(c)] } };
    } catch (err) { skip(f.name, err); }
  }
  for (const c of S.clips) {
    const base = { text: '', link: '', file: c.name, also: [], tags: [] };
    if (c.medium === 'video') try { yield* videoParts(c, base); } catch (err) { skip(c.name, err); }
    try { yield* soundParts(c, base, skip); } catch (err) { if (c.medium === 'sound') skip(c.name, err); } // many videos have no sound
  }
}
async function* videoParts(c, base) {
  const v = document.createElement('video'), url = URL.createObjectURL(c.file);
  v.muted = true; v.preload = 'auto';
  const on = (ev, ms, go) => new Promise((ok, no) => { const to = setTimeout(() => no(new Error('la lectura tardó demasiado')), ms); v.addEventListener(ev, () => { clearTimeout(to); ok(); }, { once: true }); v.onerror = () => { clearTimeout(to); no(new Error('este navegador no puede reproducirlo')); }; go(); });
  try {
    await on('loadeddata', 20000, () => { v.src = url; });
    const dur = isFinite(v.duration) ? v.duration : c.seconds, parts = partsOf({ ...c, seconds: dur }), len = dur / parts;
    for (let p = 0; p < parts; p++) {
      const frames = []; let thumb = '';
      for (let i = 0; i < FRAMES; i++) {
        const t = Math.min(dur - 0.05, (p + (i + 0.5) / FRAMES) * len);
        await on('seeked', 8000, () => { v.currentTime = Math.max(0, t); });
        const cv = draw(v, v.videoWidth, v.videoHeight, 640); thumb ||= small(cv); frames.push(pixels(cv));
      }
      yield { item: { ...base, medium: 'video', label: `${c.name} ${clock(p * len)}`, t0: p * len, t1: (p + 1) * len, thumb, also: [], tags: [] }, input: { medium: 'video', frames, seconds: len } };
    }
  } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
}
async function* soundParts(c, base, skip) {
  let got = 0; const id = LEARN && await sha(c.file);
  const read = async function* (windows) {
    for await (const w of windows) {
      if (w.meta) continue;
      got++;
      const a = w.audio; let peak = 0; for (let i = 0; i < a.length; i++) peak = Math.max(peak, Math.abs(a[i]));
      // Quiet recordings count: only a part with no signal at all is left out, and the page says so.
      if (peak < 0.0003) { skip(`${c.name} ${clock(w.offsetSec)}`, 'no tiene sonido'); continue; }
      if (a.length < 8000 && w.offsetSec > 0) continue; // the last half second of a longer file
      yield { item: { ...base, medium: 'sound', label: `${c.name} ${clock(w.offsetSec)}${c.medium === 'video' ? ' (audio)' : ''}`, t0: w.offsetSec, t1: w.offsetSec + a.length / 16000, also: [], tags: [] }, input: { medium: 'sound', audio: a, key: id && `${id} ${w.offsetSec}` } };
    }
  };
  if (canStream(c.file)) try { yield* read(streamAudioWindows(c.file, { windowSeconds: SOUND_PART })); return; } catch (err) { if (got) throw err; }
  yield* read(wholeFileWindows(c.file, { windowSeconds: SOUND_PART }));
}

const minutes = (ms) => (ms < 90000 ? `unos ${Math.max(5, Math.round(ms / 5000) * 5)} segundos` : `unos ${Math.round(ms / 60000)} minutos`);
$('#buildBtn').addEventListener('click', build);
async function build() {
  stop();
  const me = run, live = () => me === run, texts = S.texts.items, needs = mediaIn(), lost = [];
  $('#buildBtn').disabled = $('#moreBtn').disabled = true; $('#prog').hidden = false; prog(1, 'Iniciando el modelo…');
  try {
    onDownload = (d) => live() && prog((25 * d.loaded) / d.total, `Descargando el modelo: ${Math.round(d.loaded / 1e6)} de ${Math.round(d.total / 1e6)} MB. Solo ocurre una vez.`);
    await ask(needs, []);
    const items = [], vecs = [], keep = (x, v) => { items.push(x); vecs.push(v); };
    const nMedia = S.shots.length + S.clips.reduce((a, c) => a + partsOf(c) + (c.medium === 'video' ? Math.round(c.seconds / SOUND_PART) : 0), 0);
    // Texts of like length go together, so short ones do not wait for long ones; the order on the map stays that of the file.
    const order = texts.map((_, i) => i).sort((a, b) => texts[a].text.length - texts[b].text.length), tv = new Array(texts.length);
    let chars = 0, t0 = performance.now(); const all = texts.reduce((a, x) => a + x.text.length + 40, 0);
    for (let i = 0; i < order.length;) {
      let j = i + 1; const len = () => texts[order[j]].text.length * (j - i + 1);
      while (j < order.length && j - i < 16 && len() < 6000) j++;
      const ix = order.slice(i, j), v = await ask(needs, ix.map((k) => ({ medium: 'text', text: texts[k].text.slice(0, LONG) })));
      if (!live()) return;
      ix.forEach((k, a) => { tv[k] = v[a]; chars += texts[k].text.length + 40; });
      i = j;
      prog(25 + ((nMedia ? 20 : 55) * chars) / all, `Leyendo el texto ${fN(i)} de ${fN(texts.length)}${i > 40 ? `; quedan ${minutes(((performance.now() - t0) / chars) * (all - chars))}` : ''}`);
    }
    texts.forEach((x, i) => keep(x, tv[i]));
    let m = 0; t0 = performance.now();
    for await (const { item, input } of mediaItems((name, err) => lost.push(`${name} (${err.message || err})`))) {
      if (!live()) return;
      m++; prog(25 + (texts.length ? 20 : 0) + (texts.length ? 35 : 55) * Math.min(1, m / nMedia), `Leyendo ${item.label}${m > 3 && m < nMedia ? `; quedan ${minutes(((performance.now() - t0) / (m - 1)) * (nMedia - m + 1))}` : ''}`);
      let v; try { [v] = await ask(needs, [input]); } catch (err) { if (!live()) return; lost.push(`${item.label} (${err.message})`); continue; }
      keep(item, v);
    }
    if (!live()) return;
    if (items.length < 20) throw new Error(`Solo se ${items.length === 1 ? 'pudo' : 'pudieron'} leer ${plural(items.length, 'elemento')}, y el mapa necesita al menos 20.${lost.length ? ' Sin leer: ' + lost.slice(0, 3).join('; ') + '.' : ''}`);
    const X = new Float32Array(items.length * DIM); vecs.forEach((v, i) => X.set(v, i * DIM));
    const net = await network(X, items);
    if (!live()) return;
    // Tags given on the map before stay with their items when files are added.
    const same = (x) => `${x.medium} ${x.text || x.label}`, had = new Map(); S.tags?.forEach((set, t) => set.forEach((i) => { const k = same(S.items[i]); had.set(k, [...(had.get(k) || []), t]); }));
    Object.assign(S, { items, vecs: X, net, lost, tags: new Map() });
    items.forEach((x, i) => { for (const t of [...(x.tags || []), ...(had.get(same(x)) || [])]) { if (!S.tags.has(t)) S.tags.set(t, new Set()); S.tags.get(t).add(i); } delete x.tags; });
    resetBuild(); initWork(); openMap();
  } catch (err) {
    if (!live()) return;
    stop(); prog(0, `No se pudo crear el mapa. ${err.message}`); $('#prog').hidden = false; $('#cancelBtn').hidden = true;
  }
}
function network(X, items) {
  const media = items.map((x) => x.medium), kinds = items.map((x) => (x.medium === 'text' ? 'text:' + langOf(x.text) : x.medium));
  return new Promise((ok, no) => {
    N = new Worker('./network.js');
    N.onmessage = ({ data }) => { if (data.type === 'progress') return prog(80 + data.p / 5, data.text + '…'); N.terminate(); N = null; data.type === 'done' ? ok(data.net) : no(new Error(data.message)); };
    N.onerror = (e) => no(new Error(e.message || 'No se pudo calcular la red.'));
    N.postMessage({ X, n: media.length, d: DIM, media, kinds });
  });
}

function initWork() {
  S.tags ??= new Map(); S.sel = new Set(); S.fair = null;
  S.colorBy = 'group'; S.hide = new Set(); S.tagOn = new Set(); S.v = 0; S.lines = true;
  S.near = S.items.map(() => []);
  S.net.links.forEach(([a, b, s], e) => { S.near[a].push({ i: b, s, held: S.net.held[e] }); S.near[b].push({ i: a, s, held: S.net.held[e] }); });
  for (const l of S.near) l.sort((x, y) => y.s - x.s);
  S.media = MEDIA.filter((m) => S.items.some((x) => x.medium === m));
  unlist();
}

/* ---------- map ---------- */
const COLOURED = 8;                         // the largest groups get a colour of their own; more would not be told apart
let PAL = [], INK = [0, 0, 0], ACC = [200, 16, 46], OTHER = [152, 162, 169], REST = [75, 85, 99];
const rgb = (hex) => { const m = hex.trim().replace('#', ''); return [0, 2, 4].map((i) => parseInt(m.slice(i, i + 2), 16)); };
function readColors() {
  const cs = getComputedStyle(document.documentElement), v = (n) => cs.getPropertyValue(n);
  PAL = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => rgb(v('--s' + i)));
  INK = rgb(v('--ink')); ACC = rgb(v('--accent')); OTHER = rgb(v('--other')); REST = rgb(v('--ink-2'));
}
const groupColor = (g) => (g < 0 ? OTHER : g < COLOURED ? PAL[g] : REST);
const tagNames = () => [...S.tags.keys()];
const tagColor = (t) => { const i = tagNames().indexOf(t); return i < COLOURED ? PAL[i] : REST; };
const firstTag = (i) => tagNames().find((t) => S.tags.get(t).has(i));
const visible = (i) => !S.hide.has(S.items[i].medium) && (!S.tagOn.size || [...S.tagOn].some((t) => S.tags.get(t)?.has(i)));
const colorOf = (i) => (S.colorBy === 'tag' ? (firstTag(i) ? tagColor(firstTag(i)) : OTHER) : S.colorBy === 'medium' ? PAL[MEDIA.indexOf(S.items[i].medium)] : groupColor(S.net.group[i]));

function layers() {
  const { xy, group, links } = S.net, hits = S.hits && new Set(S.hits), n0 = S.focus >= 0 ? new Set([S.focus, ...S.near[S.focus].map((x) => x.i)]) : null;
  const lit = (i) => (n0 ? n0.has(i) : hits ? hits.has(i) : S.group >= 0 ? group[i] === S.group : true);
  const data = S.items.map((_, i) => i).filter(visible), shown = new Set(data), pics = data.filter((i) => S.items[i].thumb), thumbs = pics.length <= 600;
  const upd = S.v, line = S.lines || n0 ? links.filter(([a, b]) => shown.has(a) && shown.has(b) && (n0 ? a === S.focus || b === S.focus : S.lines)) : [];
  const size = (i) => (i === S.focus ? 9 : hits?.has(i) ? 6 : group[i] < 0 ? 3 : 4.5);
  return [
    new LineLayer({ id: 'links', data: line, widthUnits: 'pixels', getWidth: n0 ? 1.5 : 1, getSourcePosition: (l) => xy[l[0]], getTargetPosition: (l) => xy[l[1]],
      getColor: ([a, b]) => (n0 ? [...INK, 200] : lit(a) && lit(b) ? [...REST, 70] : [...REST, 14]), updateTriggers: { getColor: upd, getWidth: upd } }),
    new ScatterplotLayer({ id: 'pts', data, pickable: true, stroked: true, radiusUnits: 'pixels', lineWidthUnits: 'pixels', getPosition: (i) => xy[i], getRadius: (i) => (thumbs && S.items[i].thumb ? 15 : size(i)),
      getFillColor: (i) => [...colorOf(i), lit(i) ? 235 : 40], getLineColor: (i) => (S.sel.has(i) ? [...ACC, 255] : i === S.focus || hits?.has(i) ? [...INK, 255] : [255, 255, 255, lit(i) ? 255 : 0]),
      getLineWidth: (i) => (S.sel.has(i) || i === S.focus ? 2 : 0.75), updateTriggers: { getRadius: upd, getFillColor: upd, getLineColor: upd, getLineWidth: upd } }),
    thumbs && pics.length && new IconLayer({ id: 'pics', data: pics, getPosition: (i) => xy[i], sizeUnits: 'pixels', getSize: 23, getIcon: (i) => ({ id: String(i), url: S.square[i], width: 64, height: 64 }), getColor: (i) => [255, 255, 255, lit(i) ? 255 : 60], updateTriggers: { getColor: upd } }),
  ].filter(Boolean);
}
function redraw() { S.v++; deckgl?.setProps({ layers: layers() }); renderSide(); }

// Square cut-outs of the thumbnails for the map.
async function squares() {
  S.square ??= {};
  const l = S.items.map((x, i) => [x.thumb, i]).filter(([t, i]) => t && !S.square[i]);
  if (l.length > 600) return;
  await Promise.all(l.map(([t, i]) => new Promise((ok) => {
    const im = new Image(); im.onerror = ok; im.onload = () => { const c = document.createElement('canvas'), s = Math.min(im.width, im.height); c.width = c.height = 64; c.getContext('2d').drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, 64, 64); S.square[i] = c.toDataURL('image/jpeg', 0.8); ok(); }; im.src = t;
  })));
}
async function openMap() {
  show('work');
  $('#scr-work').focus();
  readColors(); renderHeadline(); renderSide();
  await squares();
  requestAnimationFrame(() => {
    const box = $('#deck'); view = whole(); $('#fitBtn').hidden = true;
    deckgl?.finalize();
    deckgl = new Deck({
      parent: box, views: new OrthographicView({ flipY: false }), initialViewState: view, controller: true, layers: layers(),
      pickingRadius: matchMedia('(pointer: coarse)').matches ? 12 : 3, // a finger is less exact than a mouse
      onViewStateChange: ({ viewState }) => { const f = whole(); view = viewState; $('#fitBtn').hidden = Math.abs(view.zoom - f.zoom) < 0.01 && view.target.every((v, j) => Math.abs(v - f.target[j]) < 0.01); },
      getCursor: ({ isHovering, isDragging }) => (isDragging ? 'grabbing' : isHovering ? 'pointer' : 'grab'),
      getTooltip: ({ object }) => typeof object === 'number' && { text: `${S.items[object].label}${S.items[object].text ? '\n' + clip(S.items[object].text, 140) : ''}\n${plural(S.near[object].length, 'vínculo')}`, style: { maxWidth: '320px', whiteSpace: 'pre-wrap', fontSize: '13px', fontFamily: 'var(--sans)', background: 'var(--ink)', color: 'var(--bg)', borderRadius: '6px', padding: '6px 8px' } },
      onClick: (info, ev) => {
        const i = info.object, src = ev?.srcEvent || {};
        if (typeof i !== 'number') { if (S.focus >= 0) { S.focus = -1; redraw(); } return; }
        if (src.shiftKey || src.metaKey || src.ctrlKey) { S.sel.has(i) ? S.sel.delete(i) : S.sel.add(i); redraw(); }
        else { S.focus = i; redraw(); openDetail(i); }
      },
    });
    const cv = box.querySelector('canvas');
    if (cv) { cv.tabIndex = 0; cv.setAttribute('aria-label', `Mapa de red de ${fN(S.items.length)} elementos. Las flechas desplazan y las teclas más y menos acercan y alejan; usa los resultados de búsqueda y la lista de grupos para llegar a cada elemento.`); }
  });
}
// The view that shows every point, for the size that the map has now: beside a list it is narrower, and a phone can be turned.
function whole() {
  const box = $('#deck'), [[x0, x1], [y0, y1]] = [0, 1].map((j) => S.net.xy.reduce(([a, b], p) => [Math.min(a, p[j]), Math.max(b, p[j])], [Infinity, -Infinity]));
  return { target: [(x0 + x1) / 2, (y0 + y1) / 2, 0], zoom: Math.log2(Math.min(box.clientWidth / ((x1 - x0) * 1.12 || 1), box.clientHeight / ((y1 - y0) * 1.12 || 1))) };
}
function fly(to, ms = 400) { view = { ...view, ...to }; deckgl?.setProps({ initialViewState: { ...to, transitionDuration: ms, at: performance.now() } }); } // at: the same place counts as new, for people who have moved the map since
function flyTo(i) { S.focus = i; fly({ target: [...S.net.xy[i], 0], zoom: Math.max(view.zoom, whole().zoom + 2) }); $('#fitBtn').hidden = false; redraw(); }
$('#fitBtn').addEventListener('click', () => { S.focus = -1; fly(whole()); $('#fitBtn').hidden = true; redraw(); });
new ResizeObserver(() => { if (deckgl && $('#deck').clientWidth && $('#fitBtn').hidden) fly(whole(), 0); }).observe($('#deck'));

const near0 = (x) => (x < 1 ? 'menos de uno' : `unos ${fN(Math.round(x))}`);
function renderHeadline() {
  const { links, sizes, rule, drawn } = S.net, n = S.items.length, inG = sizes.reduce((a, b) => a + b, 0), chance = Object.values(rule).reduce((a, r) => a + r.chance, 0), alone = S.near.filter((l) => !l.length).length;
  put($('#headline'), h('b', {}, fN(links.length)), ` ${links.length === 1 ? 'vínculo' : 'vínculos'} entre ${fN(n)} elementos. El azar por sí solo daría ${near0(chance)}. `,
    sizes.length ? [h('b', {}, fN(sizes.length)), ` ${sizes.length === 1 ? 'grupo se mantuvo unido' : 'grupos se mantuvieron unidos'} al alterar la colección, con ${fN(inG)} elementos.`] : 'Ningún grupo se mantuvo unido.');
  const name = (k) => k.split('|').map((m) => WORD[m][1]).filter((x, i, a) => a.indexOf(x) === i).join(' y ');
  const rows = Object.entries(rule).sort((a, b) => b[1].found - a[1].found);
  put($('#rule'), h('table', { class: 'nums' }, h('thead', {}, h('tr', {}, ['Entre', 'Vínculos', 'Por azar', 'Similitud necesaria'].map((t, i) => h('th', { class: i ? 'num' : null }, t)))),
    h('tbody', {}, rows.map(([k, r]) => h('tr', {}, h('td', {}, name(k)), h('td', { class: 'num' }, fN(r.found)), h('td', { class: 'num' }, r.at == null ? '' : r.chance < 1 ? 'menos de 1' : fN(Math.round(r.chance))), h('td', { class: 'num' }, r.at == null ? 'ninguno la alcanza' : r.at.toFixed(2)))))));
  $('#ruleNote').textContent = `${plural(alone, 'elemento')} sin ningún vínculo. El dibujo mantiene junto a cada elemento el ${pct(drawn, 1)} de sus vecinos más cercanos, así que fíate más de las líneas que de las distancias.${S.net.few?.length ? ` No hay suficientes ${S.net.few.map((m) => WORD[m][1]).join(' ni ')} para comparar con el azar, así que no tienen vínculos.` : ''}${S.lost?.length ? ` Fuera: ${S.lost.slice(0, 4).join('; ')}${S.lost.length > 4 ? ` y ${S.lost.length - 4} más` : ''}.` : ''}`;
}

const nameOf = (i) => { const x = S.items[i]; return x.text ? clip(x.text, 90) : x.label; };
function renderSide() {
  const { sizes, hold, examples, group } = S.net;
  $('#clCnt').textContent = `${fN(sizes.length)}`;
  const mix = (g) => S.media.map((m) => [m, S.items.filter((x, i) => group[i] === g && x.medium === m).length]).filter(([, c]) => c).map(([m, c]) => count(c, m)).join(', ');
  put($('#clList'), sizes.length ? sizes.map((n, g) => h('button', { type: 'button', class: 'grp', 'aria-pressed': S.group === g, onclick: () => { S.group === g ? unlist() : listGroup(g); redraw(); $('#clList').children[g]?.focus(); } },
    h('span', { class: 'dot', style: `background:rgb(${groupColor(g)})` }), h('span', { class: 't' }, `Grupo ${g + 1}`), h('span', { class: 'n' }, fN(n)),
    S.items[examples[g]].thumb && h('img', { src: S.items[examples[g]].thumb, alt: '' }), h('span', { class: 'ex' }, S.items[examples[g]].text ? [`${clip(S.items[examples[g]].label, 40)}: `, h('bdi', {}, clip(S.items[examples[g]].text, 90))] : S.items[examples[g]].label), h('span', { class: 'm' }, `${S.media.length > 1 ? mix(g) + '. ' : ''}Estabilidad: ${pct(hold[g], 1)}`)))
    : h('p', { class: 'hint' }, 'Nada aquí se parece lo suficiente, con suficiente frecuencia, para llamarlo grupo. La búsqueda y los vínculos sueltos siguen funcionando.'));
  $('#medSec').hidden = S.media.length < 2;
  put($('#medList'), S.media.map((m) => h('label', { class: S.hide.has(m) ? 'off' : '' }, h('input', { type: 'checkbox', checked: !S.hide.has(m), onchange: (e) => { e.target.checked ? S.hide.delete(m) : S.hide.add(m); redraw(); } }),
    h('span', { class: 'dot', style: `background:rgb(${S.colorBy === 'medium' ? PAL[MEDIA.indexOf(m)] : OTHER})` }), h('span', { class: 't' }, WORD[m][1][0].toUpperCase() + WORD[m][1].slice(1)), h('span', { class: 'n' }, fN(S.items.filter((x) => x.medium === m).length)))));
  $('#selCnt').textContent = `Selección: ${fN(S.sel.size)}`;
  put($('#tagNames'), tagNames().map((t) => h('option', { value: t })));
  put($('#tagList'), S.tags.size ? tagNames().map((t) => h('label', {},
    h('input', { type: 'checkbox', checked: S.tagOn.has(t), 'aria-label': `Mostrar solo los elementos con la etiqueta ${t}`, onchange: (e) => { e.target.checked ? S.tagOn.add(t) : S.tagOn.delete(t); redraw(); } }),
    h('span', { class: 'dot', style: `background:rgb(${tagColor(t)})` }), h('span', { class: 't' }, t), h('span', { class: 'n' }, fN(S.tags.get(t).size))))
    : h('p', { class: 'hint' }, 'Todavía no hay etiquetas. Al marcar aquí una etiqueta se muestran solo los elementos que la llevan.'));
  for (const b of document.querySelectorAll('[data-color]')) { const on = b.dataset.color === S.colorBy; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.hidden = b.dataset.color === 'medium' && S.media.length < 2; }
  $('#lines').checked = S.lines;
}
document.querySelectorAll('[data-color]').forEach((b) => b.addEventListener('click', () => { S.colorBy = b.dataset.color; redraw(); }));
$('#lines').addEventListener('change', (e) => { S.lines = e.target.checked; redraw(); });

/* ---------- search ---------- */
$('#qForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = $('#q').value.trim(), me = S;
  if (!text) return;
  status(W ? 'Buscando…' : `Cargando el modelo para buscar. Si este navegador aún no lo tiene, descarga ${SIZE.text} MB.`);
  onDownload = (d) => status(`Descargando el modelo: ${Math.round(d.loaded / 1e6)} de ${Math.round(d.total / 1e6)} MB.`);
  try { const [v] = await ask(['text'], [{ medium: 'text', as: 'search', text }]); if (S !== me) return; status(''); S.qvec = v; S.qtext = text; S.qi = -1; runSearch(); }
  catch (err) { if (err.message !== 'stopped') status('La búsqueda falló. ' + err.message); }
});
$('#th').addEventListener('input', () => { $('#thVal').textContent = $('#th').value; if (S.qvec) runSearch(); });
// The model also scores texts in the same language higher, whatever they are about. What each language adds was measured (voices.js) and is taken out of every text.
function fair() {
  if (S.fair) return S.fair;
  const X = (S.fair = Float32Array.from(S.vecs));
  S.items.forEach((x, i) => {
    const v = x.medium === 'text' && VOICES[langOf(x.text)]; if (!v) return;
    const o = i * DIM; let s = 0; for (let j = 0; j < DIM; j++) s += (X[o + j] -= v[j]) ** 2;
    s = Math.sqrt(s) || 1; for (let j = 0; j < DIM; j++) X[o + j] /= s;
  });
  return X;
}
// Each medium has its own list. The model scores a text against a text higher than against a photo of the same thing, so one ranking would bury the photos.
function runSearch() {
  const q = S.qvec, n = +$('#th').value, X = fair(), score = (i) => { let s = 0; for (let j = 0; j < DIM; j++) s += X[i * DIM + j] * q[j]; return s; };
  const lists = S.media.map((m) => [m, S.items.map((x, i) => (x.medium === m && i !== S.qi ? { i, s: score(i) } : null)).filter(Boolean).sort((a, b) => b.s - a.s).slice(0, n)]).filter(([, l]) => l.length);
  S.hits = lists.flatMap(([, l]) => l.map((x) => x.i)); S.focus = -1; S.group = -1;
  list('Elementos más cercanos', `Lo más cercano a “${clip(S.qtext, 40)}”${lists.length > 1 ? ', con una lista por tipo' : ''}.`, S.hits, lists.flatMap(([m, l]) => [lists.length > 1 && h('li', { class: 'hit-h' }, `${WORD[m][1][0].toUpperCase()}${WORD[m][1].slice(1)}, de ${l[0].s.toFixed(2)} a ${l.at(-1).s.toFixed(2)}`),
    ...l.map(({ i, s }) => h('li', {}, hitButton(i, s.toFixed(3), () => { flyTo(i); openDetail(i); })))]).filter(Boolean));
  redraw();
}
// The list beside the map: the results of a search, or everything in a group.
function list(title, sum, items, rows) { S.listed = items; $('#resH').textContent = title; $('#resSum').textContent = sum; put($('#results'), rows); $('#results').scrollTop = 0; $('#resTools').hidden = !items.length; for (const e of document.querySelectorAll('.thr,#thHint')) e.hidden = !S.hits; }
function unlist() { S.hits = S.qvec = null; S.focus = S.group = -1; $('#q').value = ''; list('Elementos más cercanos', '', [], []); }
function listGroup(g) {
  unlist(); S.group = g; const l = S.items.map((_, i) => i).filter((i) => S.net.group[i] === g).sort((a, b) => S.near[b].length - S.near[a].length);
  list(`Grupo ${g + 1}`, `${plural(l.length, 'elemento')}; primero los que tienen más vínculos.`, l, l.slice(0, 300).map((i) => h('li', {}, hitButton(i, plural(S.near[i].length, 'vínculo'), () => { flyTo(i); openDetail(i); }))));
}
const groupName = (i) => (S.net.group[i] < 0 ? 'sin grupo' : `grupo ${S.net.group[i] + 1}`);
const hitButton = (i, num, go) => h('button', { type: 'button', class: 'hit' + (S.items[i].thumb ? ' pic' : ''), 'data-i': i, onclick: go }, S.items[i].thumb && h('img', { src: S.items[i].thumb, alt: '' }),
  h('span', { class: 'hit-t', dir: 'auto' }, S.items[i].text ? clip(S.items[i].text, 110) : S.items[i].label), h('span', { class: 'hit-m' }, `${S.items[i].text ? S.items[i].label + ' · ' : ''}${groupName(i)} · ${num}`));
// Arrow keys move between results.
$('#results').addEventListener('keydown', (e) => {
  if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;
  const bs = [...$('#results').querySelectorAll('button')], i = bs.indexOf(document.activeElement);
  if (i < 0) return;
  e.preventDefault();
  bs[Math.max(0, Math.min(bs.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))].focus();
});
$('#clearQ').addEventListener('click', () => { unlist(); redraw(); });
$('#selRes').addEventListener('click', () => { S.listed.forEach((i) => S.sel.add(i)); $('#tagSec').open = true; redraw(); $('#tagInput').focus(); });

/* ---------- tags ---------- */
$('#tagForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const t = $('#tagInput').value.trim();
  if (!t) return status('Primero escribe el nombre de una etiqueta.');
  if (!S.sel.size) return status('Primero selecciona algunos elementos.');
  if (!S.tags.has(t)) S.tags.set(t, new Set());
  S.sel.forEach((i) => S.tags.get(t).add(i));
  status(`Etiqueta ${t} añadida a ${plural(S.sel.size, 'elemento')}.`);
  redraw();
});
$('#untagBtn').addEventListener('click', () => {
  const t = $('#tagInput').value.trim();
  if (!S.tags.has(t)) return status(t ? `No hay ninguna etiqueta llamada ${t}.` : 'Escribe la etiqueta que quieres quitar.');
  S.sel.forEach((i) => S.tags.get(t).delete(i));
  if (!S.tags.get(t).size) { S.tags.delete(t); S.tagOn.delete(t); }
  status(`Etiqueta ${t} quitada de los elementos seleccionados.`);
  redraw();
});
$('#clearSel').addEventListener('click', () => { S.sel.clear(); redraw(); });

/* ---------- detail ---------- */
let detailI = -1, playUrl = null;
const isWeb = (u) => /^https?:\/\//i.test(u || '');
const copiesOf = (x) => (x.also?.length ? `Aparece ${fN(x.also.length + 1)} veces: también como ${x.also.slice(0, 5).map((a) => a.label).join(', ')}${x.also.length > 5 ? ` y ${fN(x.also.length - 5)} más` : ''}.` : '');
function endPlay() { put($('#dMedia')); if (playUrl) URL.revokeObjectURL(playUrl); playUrl = null; }
function openDetail(i) {
  detailI = i; endPlay();
  const it = S.items[i], tags = tagNames().filter((t) => S.tags.get(t).has(i)), f = files.get(it.file), g = S.net.group[i];
  $('#dTitle').textContent = it.label;
  $('#dMeta').textContent = [g < 0 ? 'Sin grupo' : `Grupo ${g + 1}`, plural(S.near[i].length, 'vínculo'), tags.length && 'etiquetas: ' + tags.join(', ')].filter(Boolean).join(' · ');
  if (f && !(it.medium === 'photo' && it.page) && it.medium !== 'text') {
    playUrl = URL.createObjectURL(f);
    const src = playUrl + (it.t0 != null ? `#t=${it.t0.toFixed(1)},${it.t1.toFixed(1)}` : ''); // the browser plays only this part
    put($('#dMedia'), it.medium === 'photo' ? h('img', { src, alt: it.label }) : IS.video(f) && it.medium === 'video' ? h('video', { src, controls: true }) : h('audio', { src, controls: true }));
  } else if (it.medium !== 'text') put($('#dMedia'), it.thumb && h('img', { src: it.thumb, alt: it.label }), it.t0 != null && h('p', { class: 'hint' }, `De ${clock(it.t0)} a ${clock(it.t1)}. Los archivos no se guardan en un mapa, así que no se puede reproducir aquí.`));
  $('#dText').textContent = it.text; $('#dText').hidden = !it.text;
  $('#dAlso').textContent = copiesOf(it); $('#dAlso').hidden = !it.also?.length;
  put($('#dLink'), isWeb(it.link) ? h('a', { href: it.link, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir el original') : null);
  put($('#dNear'), S.near[i].length ? [h('h4', {}, 'Vinculado con'), h('ol', { class: 'res' }, S.near[i].slice(0, 30).map((x) => h('li', {}, hitButton(x.i, `similitud ${x.s.toFixed(2)}, estabilidad ${pct(x.held, 1)}`, () => { flyTo(x.i); openDetail(x.i); $('#detail').scrollTop = 0; }))))] : h('p', { class: 'hint' }, 'Nada más en la colección está más cerca de este elemento de lo que lo pondría el azar.'));
  $('#dSelect').textContent = S.sel.has(i) ? 'Quitar de la selección' : 'Seleccionar para etiquetar';
  if (!$('#detail').open) $('#detail').showModal();
}
$('#detail').addEventListener('close', endPlay);
$('#dSelect').addEventListener('click', () => { S.sel.has(detailI) ? S.sel.delete(detailI) : S.sel.add(detailI); $('#detail').close(); redraw(); });
$('#dSimilar').addEventListener('click', () => { S.qvec = fair().slice(detailI * DIM, (detailI + 1) * DIM); S.qtext = nameOf(detailI); S.qi = detailI; $('#q').value = ''; $('#detail').close(); runSearch(); });
$('#detail').addEventListener('click', (e) => { if (e.target === $('#detail')) $('#detail').close(); });

/* ---------- save and open ---------- */
function download(parts, type, name) { const a = h('a', { href: URL.createObjectURL(new Blob(parts, { type })), download: S.name.replace(/\.[^.]+$/, '') + name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
const b64 = (X) => { const b = new Uint8Array(X.buffer, X.byteOffset, X.byteLength); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
$('#saveBtn').addEventListener('click', () => {
  download([JSON.stringify({ tool: 'embedscape', version: 4, model: MODEL, revision: REVISION, dim: DIM, name: S.name, items: S.items, vecs: b64(S.vecs), net: S.net, lost: S.lost, tags: Object.fromEntries([...S.tags].map(([t, s]) => [t, [...s]])) })], 'application/json', '-map.json');
  status('Se guardó el mapa con ' + plural(S.items.length, 'elemento') + '.');
});
const safe = (v) => { v = String(v ?? ''); return /^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v) ? "'" + v : v; }; // a leading = would run as a formula in a spreadsheet
const csv = (rows) => ['\ufeff' + Papa.unparse(rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, safe(v)]))))];
$('#csvBtn').addEventListener('click', () => {
  const { group, hold } = S.net;
  download(csv(S.items.map((x, i) => ({ Elemento: i + 1, Tipo: WORD[x.medium][0], Nombre: x.label, Texto: x.text, Archivo: x.file || '', Página: x.page || '', Desde: x.t0 != null ? clock(x.t0) : '', Hasta: x.t1 != null ? clock(x.t1) : '', Enlace: x.link || '', Copias: (x.also?.length || 0) + 1,
    Grupo: group[i] < 0 ? '' : group[i] + 1, 'Estabilidad del grupo': group[i] < 0 ? '' : hold[group[i]].toFixed(2), Vínculos: S.near[i].length, Etiquetas: tagNames().filter((t) => S.tags.get(t).has(i)).join('; ') }))), 'text/csv', '-items.csv');
  status(`Se descargaron ${plural(S.items.length, 'elemento')} con sus grupos y etiquetas.`);
});
$('#linksBtn').addEventListener('click', () => {
  download(csv(S.net.links.map(([a, b, s], e) => ({ 'Elemento A': a + 1, 'Elemento B': b + 1, 'Nombre A': S.items[a].label, 'Nombre B': S.items[b].label, 'Tipo A': WORD[S.items[a].medium][0], 'Tipo B': WORD[S.items[b].medium][0], Similitud: s.toFixed(4), Estabilidad: S.net.held[e].toFixed(2) }))), 'text/csv', '-links.csv');
  status(`Se descargaron ${plural(S.net.links.length, 'vínculo')}.`);
});
// What tells an item from the others in the case. Where several share a link or a name, as the articles of one page do, that is not enough: saving one would write over the other, and the page would carry the name of one article.
function inCase() {
  const by = [(x) => (isWeb(x.link) ? x.link : x.label), (x) => `${x.link || ''} ${x.label}`, (x) => `${x.link || ''} ${x.label} ${(x.text || '').slice(0, 300)}`], n = by.map((f) => { const m = new Map(); for (const x of S.items) m.set(f(x), (m.get(f(x)) || 0) + 1); return m; });
  return (x) => { const k = n.findIndex((m, j) => m.get(by[j](x)) === 1); return { key: `embedscape:${S.name}:${by.at(k)(x)}`, alone: k === 0 }; };
}
// What the kit's "Save to case" button offers: the open item, or the selected ones, or the tagged ones, or what is in the list.
window.kitCase = {
  offer() {
    if (!S?.net || $('#scr-work').hidden) return [];
    const open = $('#detail').open ? [detailI] : [], tagged = [...new Set([...S.tags.values()].flatMap((s) => [...s]))];
    const l = open.length ? open : S.sel.size ? [...S.sel] : tagged.length ? tagged : S.listed;
    const own = inCase();
    return l.slice(0, 200).map((i) => {
      const it = S.items[i], tags = tagNames().filter((t) => S.tags.get(t).has(i)), web = isWeb(it.link), f = files.get(it.file), { key, alone } = own(it);
      return { key, title: clip((it.text || it.label).replace(/\s+/g, ' ').trim(), 160),
        text: [it.text, tags.length && `Etiquetas: ${tags.join(', ')}.`, `De ${it.label} en ${S.name}, ${groupName(i)}, ${plural(S.near[i].length, 'vínculo')}.`, copiesOf(it)].filter(Boolean).join('\n'),
        kind: it.medium === 'text' ? 'passage' : it.medium === 'photo' ? 'image' : 'moment', link: web ? it.link : '', at: it.t0 != null ? { t0: it.t0, t1: it.t1 } : it.page ? { page: +it.page } : null, thumb: it.thumb || null,
        source: web ? { url: it.link, name: alone ? it.label : '' } : f ? { file: f } : { name: it.file || S.name }, pick: open.length > 0 || S.sel.size > 0 || tagged.length > 0 };
    });
  },
  file: () => ($('#detail').open && files.get(S?.items?.[detailI]?.file)) || null,
};
async function loadMap(file) {
  const d = JSON.parse(await file.text());
  if (d.tool !== 'embedscape' || !Array.isArray(d.items)) throw new Error('No es un mapa guardado desde esta herramienta.');
  if (d.version === 3) { // made with the earlier model: keep the texts and tags, and build it again
    S = fresh(); files.clear(); S.name = d.name;
    const tags = d.items.map(() => []); for (const [t, ids] of Object.entries(d.tags || {})) for (const i of ids) tags[i]?.push(t);
    S.tables.push({ name: d.name, rows: d.items.map((x, i) => ({ ...x, [OLD_TAGS]: tags[i] })), fields: ['label', 'text', 'link'], col: { text: 'text', label: 'label', link: 'link' } });
    note('Este mapa se creó con la versión anterior. Aquí están sus textos y etiquetas; hay que volver a crear el mapa con el modelo nuevo.');
    impMsg(''); return review();
  }
  if (d.model !== MODEL || d.revision !== REVISION || d.dim !== DIM) throw new Error('Se creó con otro modelo, así que buscar en él daría resultados erróneos.');
  const raw = Uint8Array.from(atob(d.vecs), (c) => c.charCodeAt(0)), n = d.items.length;
  if (raw.length !== n * DIM * 4 || d.net?.xy?.length !== n || d.net?.group?.length !== n) throw new Error('Faltan partes del archivo o no coinciden.');
  for (const x of d.items) if (x.thumb && !/^data:image\/jpeg;base64,/.test(x.thumb)) x.thumb = ''; // nothing is fetched because a file says so
  files.clear();
  S = { ...fresh(), name: d.name, opened: true, items: d.items, vecs: new Float32Array(raw.buffer), net: d.net, lost: d.lost || [], tags: new Map(Object.entries(d.tags || {}).map(([t, ids]) => [t, new Set(ids)])) };
  initWork(); impMsg('');
  await openMap();
}

show('in');
if (LEARN) window.kitLearn = { // for the example: what is on the map, a quick way to it, and where a point is on the screen
  get S() { return S; }, brought, add: (l) => readFiles(l, true), fill: async (l) => { await readFiles(l); await build(); }, open: (i) => { S.focus = i; redraw(); openDetail(i); },
  spot: (i) => { const b = $('#deck').getBoundingClientRect(), [x, y] = deckgl.getViewports()[0].project([...S.net.xy[i], 0]); return [b.left + x, b.top + y]; },
};
