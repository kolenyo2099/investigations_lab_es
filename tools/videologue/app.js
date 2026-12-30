// Videologue: a catalogue of the things that appear in a set of videos, kept in this browser
// (IndexedDB), with subjects, collections and contact sheets. Everything runs in the page.
import { iou, nms, Tracker, dot, decodeYunet, isCut, timecode, safeName, csv, zip, GROUPS, groupOf, quality, refresh, upgrade, overlap, mergeThings, canSplit, splitOff, reconcile, together } from './core.js';

// All pinned. D-FINE (Apache-2.0 code; weights trained on Objects365). fp16 is NOT used for
// D-FINE: on WebGPU it runs without an error and finds nothing.
const MODELS = {
  gpu: { id: 'onnx-community/dfine_m_obj365-ONNX', revision: 'f78e69849ffb6dfacbc648b61a11b3af83a06204', dtype: 'fp32', label: 'D-FINE M (Objects365)', mb: 79 },
  cpu: { id: 'onnx-community/dfine_s_obj365-ONNX', revision: 'a61e4cdfe4f9d3188a305d91e37dbf38688ffbb8', dtype: 'q8', label: 'D-FINE S (Objects365, 8-bit)', mb: 11 },
  looks: { id: 'onnx-community/dinov2-with-registers-small', revision: 'ec7abea1a8757ec4f9f7b26399d31234ffaa6e6a', label: 'DINOv2 small' },
  words: { id: 'onnx-community/grounding-dino-tiny-ONNX', revision: 'ff690b0a8050566c290287545bd059350f3e9096', label: 'Grounding DINO tiny' },
};
const LIBRARY = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js', MEDIAPIPE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0';
const GUN_MIN = 0.2, WAR_MIN = 0.5, FACE_MIN = 0.8, WORDS_MIN = 0.35; // what the README's check measured, or each model's usual setting
const FRAME_MAX = 1600, CROP_MAX = 900, PAGE = 120, HASH_MAX = 512 * 1024 * 1024;
// The step-by-step example (../learn/) opens the page with ?learn. It has a catalogue of its own and brings along what the
// models said about its films, so that they need not be downloaded: samples/answers.json, made by tests/record.cjs, by the
// SHA-256 of each film. {things: {second: {model, boxes: [[label, score, …box]…]}}, faces: {second: …}, looks: [[second, box, vector]…]}
const LEARN = new URLSearchParams(location.search).has('learn'), brought = LEARN ? await fetch('samples/answers.json').then(r => r.json()).catch(() => ({})) : {};

// What the tool shows for the labels of the models (Objects365 names in lower case). A label that is missing here is shown as it is.
const LABEL_ES = {"person": "persona", "car": "auto", "suv": "SUV", "van": "furgoneta", "sports car": "auto deportivo", "pickup truck": "camioneta", "truck": "camión", "heavy truck": "camión pesado", "bus": "autobús", "motorcycle": "motocicleta", "bicycle": "bicicleta", "scooter": "scooter", "tricycle": "triciclo", "rickshaw": "bicitaxi", "fire truck": "camión de bomberos", "ambulance": "ambulancia", "machinery vehicle": "vehículo de maquinaria", "crane": "grúa", "train": "tren", "carriage": "carruaje", "boat": "bote", "ship": "barco", "sailboat": "velero", "airplane": "avión", "helicopter": "helicóptero", "hot-air balloon": "globo aerostático", "flag": "bandera", "traffic sign": "señal de tráfico", "stop sign": "señal de alto", "speed limit sign": "señal de límite de velocidad", "crosswalk sign": "señal de cruce peatonal", "traffic light": "semáforo", "traffic cone": "cono de tráfico", "street lights": "farolas", "surveillance camera": "cámara de vigilancia", "tent": "carpa", "awning": "toldo", "barrel/bucket": "barril/cubeta", "fire hydrant": "hidrante", "backpack": "mochila", "handbag/satchel": "bolso", "luggage": "equipaje", "briefcase": "maletín", "storage box": "caja", "helmet": "casco", "mask": "mascarilla", "hat": "sombrero", "glasses": "lentes", "boots": "botas", "gloves": "guantes", "camera": "cámara", "cell phone": "teléfono celular", "tablet": "tableta", "laptop": "computadora portátil", "megaphone": "megáfono", "microphone": "micrófono", "binoculars": "binoculares", "tripod": "trípode", "knife": "cuchillo", "hammer": "martillo", "shovel": "pala", "baseball bat": "bate de béisbol", "chainsaw": "motosierra", "ladder": "escalera", "fire extinguisher": "extintor", "wheelchair": "silla de ruedas", "stroller": "carriola", "umbrella": "paraguas", "medal": "medalla", "lighter": "encendedor", "dog": "perro", "cat": "gato", "horse": "caballo", "cow": "vaca", "sheep": "oveja", "donkey": "burro", "camel": "camello", "pig": "cerdo", "chicken": "pollo", "goose": "ganso", "duck": "pato", "pigeon": "paloma", "wild bird": "ave silvestre", "parrot": "loro", "elephant": "elefante", "bear": "oso", "zebra": "cebra", "giraffe": "jirafa", "lion": "león", "monkey": "mono", "deer": "ciervo", "yak": "yak", "rabbit": "conejo", "antelope": "antílope", "sneakers": "zapatillas", "chair": "silla", "other shoes": "otros zapatos", "lamp": "lámpara", "desk": "escritorio", "cup": "taza", "bottle": "botella", "plate": "plato", "cabinet/shelf": "armario/estante", "bowl/basin": "cuenco", "picture/frame": "cuadro", "book": "libro", "leather shoes": "zapatos de cuero", "bench": "banco", "potted plant": "planta en maceta", "pillow": "almohada", "vase": "florero", "flower": "flor", "bracelet": "pulsera", "monitor/tv": "monitor/televisor", "dining table": "mesa de comedor", "belt": "cinturón", "moniter/tv": "monitor/televisor", "basket": "canasta", "necktie": "corbata", "trash bin/can": "bote de basura", "slippers": "pantuflas", "stool": "taburete", "sandals": "sandalias", "high heels": "tacones", "couch": "sofá", "pen/pencil": "bolígrafo/lápiz", "towel": "toalla", "soccer": "balón de fútbol", "balloon": "globo", "keyboard": "teclado", "watch": "reloj de pulsera", "clock": "reloj", "bread": "pan", "cake": "pastel", "fork": "tenedor", "spoon": "cuchara", "candle": "vela", "mirror": "espejo", "sink": "lavabo", "toilet": "inodoro", "bed": "cama", "refrigerator": "refrigerador", "apple": "manzana", "banana": "plátano", "orange/tangerine": "naranja", "sandwich": "sándwich", "pizza": "pizza", "donut": "dona", "hamburger": "hamburguesa", "fruit": "fruta", "vegetable": "verdura", "egg": "huevo", "fish": "pez", "kite": "cometa", "skateboard": "patineta", "surfboard": "tabla de surf", "tennis racket": "raqueta de tenis", "basketball": "balón de baloncesto", "baseball": "pelota de béisbol", "skis": "esquís", "snowboard": "snowboard", "guitar": "guitarra", "piano": "piano", "drum": "tambor", "violin": "violín", "power outlet": "enchufe", "air conditioner": "aire acondicionado", "fan": "ventilador", "printer": "impresora", "mouse": "ratón", "remote": "control remoto", "speaker": "altavoz", "stuffed toy": "peluche", "toy": "juguete", "necklace": "collar", "ring": "anillo", "scarf": "bufanda", "bow tie": "corbatín", "face": "rostro", "possible firearm": "posible arma de fuego", "possible victim": "posible víctima", "possible soldier": "posible soldado", "possible knife": "posible cuchillo", "possible heavy weapon": "posible arma pesada", "possible weapon": "posible arma"};
const KIND_ES = { Person: 'Persona', Vehicle: 'Vehículo', Place: 'Lugar', 'Flag, logo or marking': 'Bandera, logotipo o marca', 'Weapon or equipment': 'Arma o equipo', 'Something else': 'Otra cosa' };
const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (n) => n.toLocaleString('es');
const plural = (n, one, many = one + 's') => `${nf(n)} ${n === 1 ? one : many}`;
const uid = () => crypto.randomUUID();
const stamp = () => new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
const WARN = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M8 1.8 14.8 14H1.2Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 6.2v3.6M8 11.6v.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

// ---------------------------------------------------------------- storage
// videos: {id,key,name,size,modified,sha256,w,h,dur,added,passes:[{at,every,min,same,kinds,models,through,looked,skipped,stopped,error}]}
// things: {id,videoId,subjectId,status,own,seen:[{t0,t1,n,thumb,path,q,hand,lead,group,label,model,score,t,box,crop,frame,vec}]}
//   and, copied from the best of `seen` by refresh(): group,label,lead,hand,model,score,t,box,crop,frame,vec
// subjects: {id,name,kind,about,created}
// collections: {id,name,about,items:[{id,note}],created}
const STORES = ['videos', 'things', 'collections', 'subjects'];
let db = null, videos = [], things = [], collections = [], subjects = [];
const files = new Map();             // video id -> File, for this visit only
const byId = (id) => things.find(t => t.id === id), vid = (t) => videos.find(v => v.id === t.videoId);
function open() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(LEARN ? 'videologue-learn' : 'videologue', 2);
    r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); };
    r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); res(r.result); }; r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('otra pestaña lo está usando'));
  });
}
// fn receives a function that gives each store; resolves only once everything is on disk.
function write(fn) {
  if (!db) return Promise.resolve();
  return new Promise((res, rej) => {
    const tx = db.transaction(STORES, 'readwrite');
    tx.oncomplete = res; tx.onerror = tx.onabort = () => rej(tx.error || new Error('el navegador no permitió guardar'));
    fn((s) => tx.objectStore(s));
  });
}
const saveFailed = (e) => alert(`No se pudo guardar este cambio en el navegador (${e.message}). Se perderá al cerrar la pestaña.`);
const save = (store, ...rows) => write(s => rows.forEach(r => s(store).put(r))).catch(saveFailed);
const all = (store) => new Promise((res, rej) => { const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
// Catalogues from before searches could be repeated kept the one search on the video itself.
function oldVideo(v) {
  if (v.passes) return v;
  const { every, through, looked, skipped, stopped, error, models, added } = v;
  v.passes = [{ at: added, every, kinds: [], models: models || [], through, looked, skipped, stopped: !!stopped, error: error || null }];
  for (const k of ['every', 'through', 'looked', 'skipped', 'stopped', 'error', 'models']) delete v[k];
  return v;
}
async function load() {
  try { db = await open(); [videos, things, collections, subjects] = await Promise.all(STORES.map(all)); videos.forEach(oldVideo); things.forEach(upgrade); }
  catch (e) { db = null; msg(`Este navegador no permite que la herramienta guarde su trabajo (${e.message}). Aún puedes revisar videos, pero lo que se encuentre desaparecerá al cerrar la pestaña.`); }
}

// ---------------------------------------------------------------- words shown for a thing
// Labels are stored in English, as the models give them (and as collection files keep them). Only what is shown is Spanish.
const nameKey = (t) => t.own || t.label, es = (l) => Object.hasOwn(LABEL_ES, l) ? LABEL_ES[l] : l;
const name = (t) => t.own || (t.hand ? t.label : es(t.label)); // what a person wrote by hand stays as written
const vname = (t) => vid(t)?.name || 'archivo desconocido';
const status = (t) => t.status === 'confirmed' ? '<span class="ok-t">Marcada como correcta</span>' : t.status === 'rejected' ? '<span class="no-t">Marcada como errónea</span>' : t.lead ? `<span class="lead">${WARN} Pista sin validar</span>` : t.hand ? '<span class="ok-t">Añadida a mano</span>' : '';
const plainStatus = (t) => t.status === 'confirmed' ? 'Marcada como correcta por una persona' : t.status === 'rejected' ? 'Marcada como errónea por una persona' : t.lead ? 'PISTA SIN VALIDAR, no revisada por una persona' : t.hand ? 'Añadida a mano por una persona' : 'Sin revisar por una persona';
const unchecked = (t) => t.status === 'unchecked' && (t.lead || !t.hand);
const short = (sec) => timecode(sec).slice(0, -4);
const passText = (p) => `${p.kinds.length ? p.kinds.join(', ') : 'tipos no registrados'}, una imagen cada ${p.every} segundos${p.stopped || p.error ? `, solo hasta ${short(p.through)}` : ''}${p.skipped ? `, ${plural(p.skipped, 'imagen omitida', 'imágenes omitidas')}` : ''}`;
const urls = new Map();
function url(blob) { let u = urls.get(blob); if (!u) urls.set(blob, u = URL.createObjectURL(blob)); return u; }

// ---------------------------------------------------------------- models
let device = null; const loaded = {};
async function pickDevice() {
  if (device) return device;
  try { const a = await navigator.gpu?.requestAdapter(); device = a ? { gpu: true, f16: a.features.has('shader-f16') } : { gpu: false }; } catch { device = { gpu: false }; }
  $('#dl-note').textContent = `La primera vez que añades un video, esta herramienta descarga unos ${device.gpu ? 150 : 60} MB: sus modelos de Hugging Face y el código que los ejecuta de jsDelivr. El navegador guarda una copia. ${device.gpu ? '' : 'Este navegador no puede usar la tarjeta gráfica para este trabajo, así que la herramienta usa un modelo más pequeño y lee los videos más despacio.'}`;
  if (!device.gpu) $('#described-hint').textContent = 'Úsalo para todo lo que no esté en las listas de arriba. Este navegador no puede usar la tarjeta gráfica, así que cada descripción añade unos 12 segundos por imagen. Pruébalo primero con un video corto.';
  return device;
}
const progress = (label) => { const f = {}; return (p) => { if (p.status !== 'progress' || !p.total) return; f[p.file] = [p.loaded, p.total]; const [l, t] = Object.values(f).reduce((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]); prog(l / t, `Descargando ${label}: ${Math.round(l / 1e6)} de ${Math.round(t / 1e6)} MB. Ocurre una sola vez.`); }; };
const once = (key, fn) => loaded[key] ||= fn().catch(e => { delete loaded[key]; throw e; });

// The library that runs the models comes from another server, so it is fetched only when a model is needed. Everything else works without it.
let T; const library = () => once('library', async () => { T = await import(LIBRARY); T.env.allowLocalModels = false; T.env.localModelPath = new URL('models/', import.meta.url).href; });
const things365 = () => once('things', async () => {
  await library();
  const load = async (m, dev) => { const o = { revision: m.revision, progress_callback: progress('el modelo que encuentra cosas') }; return { m, proc: await T.AutoProcessor.from_pretrained(m.id, o), net: await T.AutoModelForObjectDetection.from_pretrained(m.id, { ...o, dtype: m.dtype, device: dev }) }; };
  if (!(await pickDevice()).gpu) return load(MODELS.cpu, 'wasm');
  try { return await load(MODELS.gpu, 'webgpu'); } catch (e) { console.warn('WebGPU failed; using the processor.', e); return load(MODELS.cpu, 'wasm'); }
});
const faceNet = () => once('faces', async () => {
  await library();
  T.env.allowLocalModels = true; // YuNet is served from this folder, not from a model host
  try { return await T.AutoModel.from_pretrained('yunet', { local_files_only: true, dtype: 'fp32', device: 'wasm' }); } finally { T.env.allowLocalModels = false; }
});
const looksNet = (safe) => once(safe ? 'looks-cpu' : 'looks', async () => {
  await library();
  const d = await pickDevice(), gpu = d.gpu && d.f16 && !safe, o = { revision: MODELS.looks.revision, progress_callback: progress('el modelo que compara imágenes') };
  return { gpu, proc: await T.AutoProcessor.from_pretrained(MODELS.looks.id, o), net: await T.AutoModel.from_pretrained(MODELS.looks.id, { ...o, dtype: gpu ? 'fp16' : 'q8', device: gpu ? 'webgpu' : 'wasm' }) };
});
const wordsNet = () => once('words', async () => {
  await library();
  const d = await pickDevice(), gpu = d.gpu && d.f16;
  return T.pipeline('zero-shot-object-detection', MODELS.words.id, { revision: MODELS.words.revision, dtype: gpu ? 'fp16' : 'q8', device: gpu ? 'webgpu' : 'wasm', progress_callback: progress('el modelo que lee descripciones') });
});
const warNet = () => once('war', async () => {
  prog(0, 'Cargando el modelo anterior de armas y víctimas.');
  const M = await import(MEDIAPIPE + '/vision_bundle.mjs');
  return M.ObjectDetector.createFromOptions(await M.FilesetResolver.forVisionTasks(MEDIAPIPE + '/wasm'), { baseOptions: { modelAssetPath: 'exported_model 2/war-c2yrn_detector.tflite', delegate: 'CPU' }, scoreThreshold: WAR_MIN, runningMode: 'IMAGE' });
});

async function detect(frame) {
  const { m, proc, net } = await things365(), size = [[frame.height, frame.width]];
  const out = await net(await proc(T.RawImage.fromCanvas(frame)));
  const r = proc.image_processor.post_process_object_detection(out, GUN_MIN, size)[0]; // the lowest score that anyone can ask for
  return { model: m.label, boxes: r.boxes.map((box, i) => [net.config.id2label[r.classes[i]], r.scores[i], ...box]) };
}
async function findThings(frame, opt, told, t) {
  const { model, boxes } = told?.things[t] || await detect(frame), dets = []; if (told) told.things[t] = { model, boxes };
  for (const [label, score, ...box] of boxes) {
    const group = groupOf(label);
    if (group === 'gun') { if (opt.gun && score >= GUN_MIN) dets.push({ group, label: 'possible firearm', lead: true, score, box, model }); }
    else if (score >= opt.min && opt.groups.has(group) && label !== 'None') dets.push({ group, label: label.toLowerCase(), score, box, model });
  }
  return nms(dets, 0.8);
}
// YuNet reads a 640 px square, so a large frame is also read in four overlapping parts to keep small faces.
const sq = Object.assign(document.createElement('canvas'), { width: 640, height: 640 }), sqx = sq.getContext('2d', { willReadFrequently: true });
async function findFaces(frame, told, t) {
  if (told?.faces[t]) return told.faces[t];
  const net = await faceNet(), { width: W, height: H } = frame, parts = [[0, 0, W, H]], dets = [];
  if (Math.max(W, H) > 960) for (const x of [0, .45]) for (const y of [0, .45]) parts.push([x * W, y * H, .55 * W, .55 * H]);
  for (const [x0, y0, w, h] of parts) {
    const scale = 640 / Math.max(w, h), x = new Float32Array(3 * 640 * 640);
    sqx.fillStyle = '#000'; sqx.fillRect(0, 0, 640, 640); sqx.drawImage(frame, x0, y0, w, h, 0, 0, w * scale, h * scale);
    const px = sqx.getImageData(0, 0, 640, 640).data;
    for (let i = 0, n = 640 * 640; i < n; i++) { x[i] = px[i * 4 + 2]; x[n + i] = px[i * 4 + 1]; x[2 * n + i] = px[i * 4]; } // blue, green, red, as trained
    dets.push(...decodeYunet(await net({ input: new T.Tensor('float32', x, [1, 3, 640, 640]) }), FACE_MIN, { x0, y0, scale }));
  }
  const out = nms(dets, 0.3).map(d => ({ ...d, label: 'face', model: 'YuNet' })); if (told) told.faces[t] = out;
  return out;
}
async function findDescribed(frame, phrases) {
  const net = await wordsNet(), img = T.RawImage.fromCanvas(frame), dets = [];
  // One phrase at a time: asked together, a strong match for one hides the others.
  for (const p of phrases) for (const o of await net(img, [p + '.'], { threshold: WORDS_MIN }))
    dets.push({ group: 'described: ' + p, label: p, score: o.score, box: [o.box.xmin, o.box.ymin, o.box.xmax, o.box.ymax], model: MODELS.words.label });
  return nms(dets, 0.6);
}
async function findWar(frame) {
  const r = (await warNet()).detect(frame);
  return nms(r.detections.map(d => {
    const c = d.categories[0], l = c.categoryName, b = d.boundingBox;
    const label = l === 'victim' || l === 'soldier' || l === 'Knife' ? `possible ${l.toLowerCase()}` : /heavy/i.test(l) ? 'possible heavy weapon' : 'possible weapon';
    return { group: 'war ' + label, label, lead: true, score: c.score, box: [b.originX, b.originY, b.originX + b.width, b.originY + b.height], model: 'Modelo de armas y víctimas del laboratorio (sin validar)' };
  }), 0.5);
}
async function describeLook(canvas, safe = false) {
  const { gpu, proc, net } = await looksNet(safe);
  const h = (await net(await proc([T.RawImage.fromCanvas(canvas)]))).last_hidden_state, v = Float32Array.from(h.data.slice(0, h.dims[2]));
  const n = Math.sqrt(dot(v, v));
  if (!(n > 0 && isFinite(n))) { if (gpu) return describeLook(canvas, true); throw new Error('el modelo de imágenes no dio una respuesta utilizable'); }
  return v.map(x => x / n);
}

// How the example's film looked to the model there. A box that a person drew is never quite the same, so the nearest one counts.
const toldLook = (told, t, d) => {
  const [near, v] = (told?.looks || []).filter(l => Math.abs(l[0] - t) < .02).map(l => [iou(l[1], d.box), l[2]]).sort((a, b) => b[0] - a[0])[0] || [0];
  return near > (d.hand ? .6 : .999) ? typeof v === 'string' ? new Float32Array(Uint8Array.from(atob(v), c => c.charCodeAt(0)).buffer) : v : null;
};

// ---------------------------------------------------------------- reading a video
const isVideo = (f) => f.type.startsWith('video/') || /\.(mp4|m4v|mov|webm|mkv|ogv|3gp)$/i.test(f.name);
const fileKey = (f) => `${f.webkitRelativePath || f.name}|${f.size}|${f.lastModified}`;
const canvasOf = (src, sx, sy, sw, sh, max) => { const s = Math.min(1, max / Math.max(sw, sh)), c = new OffscreenCanvas(Math.max(1, Math.round(sw * s)), Math.max(1, Math.round(sh * s))), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height); return c; };
// Pictures are encoded in a worker: on the page itself the browser waits for an idle moment first,
// which cost up to a second for each picture here.
const encoder = new Worker(URL.createObjectURL(new Blob([`onmessage = async ({ data: [id, b, quality] }) => {
  try { const c = new OffscreenCanvas(b.width, b.height); c.getContext('2d').drawImage(b, 0, 0); b.close(); postMessage([id, await c.convertToBlob({ type: 'image/jpeg', quality })]); }
  catch (e) { postMessage([id, null, String(e.message || e)]); } }`], { type: 'text/javascript' })));
const waiting = new Map(); let nextJpeg = 0;
encoder.onmessage = ({ data: [id, blob, error] }) => { const [res, rej] = waiting.get(id); waiting.delete(id); blob ? res(blob) : rej(new Error('no se pudo guardar una imagen: ' + error)); };
const jpeg = async (c, quality = 0.9) => { const b = await createImageBitmap(c), id = nextJpeg++; return new Promise((res, rej) => { waiting.set(id, [res, rej]); encoder.postMessage([id, b, quality], [b]); }); };
const tinyx = new OffscreenCanvas(32, 18).getContext('2d', { willReadFrequently: true });
const tiny = (c) => { tinyx.drawImage(c, 0, 0, 32, 18); return tinyx.getImageData(0, 0, 32, 18).data; };
const sha256 = async (f) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await f.arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join('');
let busy = false, stopAsked = false;

function openVideo(file) {
  return new Promise((res, rej) => {
    const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.playsInline = true;
    v.onerror = () => rej(new Error('este navegador no puede reproducir este tipo de video'));
    v.onloadeddata = () => v.videoWidth && isFinite(v.duration) ? res(v) : rej(new Error('este navegador no puede leer sus imágenes ni su duración'));
    v.src = URL.createObjectURL(file);
  });
}
const seek = (v, t) => new Promise((res, rej) => {
  if (Math.abs(v.currentTime - t) < 1e-4) return res(); // already there, and no event would come
  const to = setTimeout(() => rej(new Error('timeout')), 10000);
  v.onseeked = () => { clearTimeout(to); res(); };
  v.currentTime = t;
});

// Everything one appearance needs to stand on its own: the cut-out, the whole frame, a small picture and its look.
async function sighting(frame, d, o, told) {
  const { width: W, height: H } = frame, [x0, y0, x1, y1] = d.box, px = (x1 - x0) * .08, py = (y1 - y0) * .08;
  const cx = Math.max(0, x0 - px), cy = Math.max(0, y0 - py), crop = canvasOf(frame, cx, cy, Math.min(W, x1 + px) - cx, Math.min(H, y1 + py) - cy, CROP_MAX);
  let vec = toldLook(told, o.t, d);
  if (!vec) try { vec = await describeLook(crop); told?.looks.push([o.t, d.box, vec]); } catch (e) { if (!d.hand) throw e; console.warn('No look for this entry.', e); } // what a person marked is kept even without the model
  return { ...o, group: d.group, label: d.label, model: d.model, score: d.score, lead: !!d.lead, hand: !!d.hand, box: d.box, q: quality(d.score, d.box), vec,
    thumb: await jpeg(canvasOf(crop, 0, 0, crop.width, crop.height, 200), .8), crop: await jpeg(crop), frame: await jpeg(canvasOf(frame, 0, 0, W, H, FRAME_MAX), .85) };
}
const kindsOf = (opt) => [...[...opt.groups].map(g => g === 'other' ? 'todo lo demás' : GROUPS[g][0].toLowerCase()), ...(opt.faces ? ['rostros'] : []), ...opt.phrases.map(p => `"${p}"`), ...(opt.gun ? ['posibles armas de fuego'] : []), ...(opt.war ? ['modelo anterior de armas y víctimas'] : [])];

// Reads a new video, or with `rec` searches one that is already in the catalogue once more.
async function readVideo(file, opt, say, rec = null) {
  const v = await openVideo(file), W = v.videoWidth, H = v.videoHeight, found = [], used = new Set(), kinds = kindsOf(opt), told = LEARN ? brought[await sha256(file)] ||= { things: {}, faces: {}, looks: [] } : null;
  rec ||= { id: uid(), key: fileKey(file), name: file.webkitRelativePath || file.name, size: file.size, modified: file.lastModified, sha256: null, w: W, h: H, dur: v.duration, passes: [], added: Date.now() };
  const pass = { at: Date.now(), every: opt.every, min: opt.min, same: opt.same, kinds, models: [], through: 0, looked: 0, skipped: 0, stopped: false, error: null };
  // A track is finished: describe its best picture, then join it to an earlier entry that looks alike, or start one.
  const finish = async (k) => {
    const seen = await sighting(k.frame, k.best, { t0: k.t0, t1: k.t1, n: k.n, t: k.at, path: k.path }, told);
    let twin = null, s = opt.same;
    if (opt.same < 1) for (const f of found) if (f.group === k.group) { const d = dot(f.vec, seen.vec); if (d >= s && !f.seen.some(o => overlap(o, k))) { s = d; twin = f; } } // two things on screen together are two things
    if (twin) { twin.seen.push(seen); refresh(twin); }
    else found.push(refresh({ id: uid(), videoId: rec.id, subjectId: null, status: 'unchecked', own: '', seen: [seen] }));
  };
  const tracker = new Tracker(Math.max(opt.every * 2.5, 1)), count = kinds.length && Math.max(1, Math.ceil((v.duration - 0.05) / opt.every)), began = performance.now();
  let error = null, before = null;
  try {
    for (let i = 0; i < count && !stopAsked; i++) {
      const t = Math.min(Math.max(0, v.duration - 0.05), i * opt.every);
      try { await seek(v, t); } catch { pass.skipped++; continue; }
      const frame = canvasOf(v, 0, 0, W, H, Infinity), dets = [];
      if (opt.groups.size || opt.gun) dets.push(...await findThings(frame, opt, told, t));
      if (opt.faces) dets.push(...await findFaces(frame, told, t));
      if (opt.phrases.length) dets.push(...await findDescribed(frame, opt.phrases));
      if (opt.war) dets.push(...await findWar(frame));
      for (const d of dets) { d.box = [Math.max(0, d.box[0]), Math.max(0, d.box[1]), Math.min(W, d.box[2]), Math.min(H, d.box[3])]; used.add(d.model); }
      // After a cut, a box in the same place is something else, so nothing is followed across one.
      const now = tiny(frame); if (before && isCut(before, now)) for (const k of tracker.finish()) await finish(k);
      before = now;
      const { hits, closed } = tracker.update(dets.filter(d => d.box[2] - d.box[0] >= 8 && d.box[3] - d.box[1] >= 8), t);
      for (const [k, d] of hits) { (k.path ||= []).push([+t.toFixed(3), ...d.box.map(Math.round)]); const q = quality(d.score, d.box); if (!(q <= k.q)) Object.assign(k, { q, best: d, at: t, frame }); }
      for (const k of closed) await finish(k);
      pass.looked++; pass.through = t;
      const left = (performance.now() - began) / (i + 1) * (count - i - 1) / 1000;
      say((i + 1) / count, `${timecode(t).slice(0, -4)} de ${timecode(v.duration).slice(0, -4)}, ${plural(found.length + tracker.open.length, 'cosa')} hasta ahora, ${left > 90 ? `quedan unos ${Math.round(left / 60)} minutos` : left > 5 ? `quedan unos ${Math.round(left / 5) * 5} segundos` : 'casi listo'}`);
      await new Promise(r => setTimeout(r));
    }
  } catch (e) { error = e; }
  try { for (const k of tracker.finish()) await finish(k); } catch (e) { error ||= e; }
  URL.revokeObjectURL(v.src); v.removeAttribute('src'); v.load();
  if (kinds.length) {
    if (!pass.looked) throw error || new Error(stopAsked ? 'se detuvo antes de leerlo' : 'no se pudo leer ninguna de sus imágenes');
    pass.stopped = stopAsked && pass.looked + pass.skipped < count; pass.error = error ? String(error.message || error) : null; pass.models = [...used];
  }
  if (!rec.sha256 && file.size <= HASH_MAX) try { rec.sha256 = await sha256(file); } catch { }
  for (const f of found) f.seen.sort((a, b) => a.t0 - b.t0);
  return { rec, found, pass: kinds.length ? pass : null };
}

function options() {
  const f = $('#look').elements, num = (n, d) => { const x = parseFloat(f[n].value); return Number.isFinite(x) ? Math.min(+f[n].max, Math.max(+f[n].min, x)) : d; };
  return {
    groups: new Set($$('#look-groups input:checked').map(i => i.value)), faces: f.faces.checked, gun: f.gun.checked, war: f.war.checked,
    phrases: f.described.checked ? [...new Set(f.phrases.value.toLowerCase().split(/[,;\n]/).map(s => s.replace(/[.\s]+/g, ' ').trim()).filter(Boolean))].slice(0, 5) : [],
    every: num('every', .5), min: num('min', .4), same: num('same', .8),
  };
}
const nothing = (opt) => !kindsOf(opt).length;
async function ingest(list) {
  if (busy) return;
  const given = [...list], opt = options();
  if (!given.length) return;
  again = []; show('import'); msg('');
  const rep = { done: [], failed: [], dup: [], other: 0 }, have = new Set(videos.map(v => v.key)), todo = [];
  for (const f of given) {
    if (!isVideo(f)) rep.other++;
    else if (have.has(fileKey(f))) { const v = videos.find(v => v.key === fileKey(f)); if (v) { rep.dup.push(v.id); files.set(v.id, f); } }
    else { have.add(fileKey(f)); todo.push([f]); }
  }
  await readAll(todo, opt, rep);
}
// Searches videos that are already in the catalogue once more, with the choices on the first screen.
async function searchAgain() {
  const opt = options(), list = again.map(id => videos.find(v => v.id === id)).filter(v => v && files.has(v.id));
  if (busy || !list.length) return;
  if (nothing(opt)) return msg('Elige al menos un tipo de cosa que buscar y vuelve a buscar.');
  msg(''); await readAll(list.map(v => [files.get(v.id), v]), opt, { done: [], failed: [], dup: [], other: 0 });
}
async function readAll(todo, opt, rep) {
  const lock = (on) => { $('#drop').inert = $('#look').inert = $('#again').inert = $('#import-btn').disabled = on; };
  busy = true; stopAsked = false; $('#stop').disabled = false; lock(true);
  try {
    navigator.storage?.persist?.().catch(() => { });
    const known = LEARN && (await Promise.all(todo.map(([f]) => sha256(f)))).every(h => brought[h]);
    if (todo.length && !nothing(opt) && !known) {
      prog(0, 'Cargando los modelos.');
      if (opt.groups.size || opt.gun) await things365();
      if (opt.faces) await faceNet();
      if (opt.phrases.length) await wordsNet();
      if (opt.war) await warNet();
      await looksNet();
    }
    for (const [i, [f, old]] of todo.entries()) {
      if (stopAsked) { rep.failed.push(`${f.name} (se detuvo antes de leerlo)`); continue; }
      try {
        const { rec, found, pass } = await readVideo(f, opt, (p, text) => prog((i + p) / todo.length, `Leyendo ${todo.length > 1 ? `el video ${i + 1} de ${todo.length}, ` : ''}${f.name}: ${text}.`), old);
        if (old && !videos.includes(old)) throw new Error('se quitó del catálogo entretanto');
        const { fresh, touched, again: known } = reconcile(found, things.filter(t => t.videoId === rec.id), Math.max(opt.every, ...rec.passes.map(p => p.every)) / 2);
        if (pass) rec.passes.push(pass);
        if (!old) videos.push(rec);
        things.push(...fresh); files.set(rec.id, f); rep.done.push({ v: rec, pass, n: fresh.length, known, old: !!old });
        try { await write(s => { s('videos').put(rec); [...fresh, ...touched].forEach(x => s('things').put(x)); }); } catch (e) { rep.unsaved = e.message; }
      } catch (e) { rep.failed.push(`${f.name} (${e.message || e})`); }
    }
  } catch (e) { rep.error = String(e.message || e); }
  busy = false; again = []; $('#prog').hidden = true; lock(false);
  review(rep);
}

// ---- finding a video's file again. The browser forgets files between visits, so the person points to it.
let connWanted = null;
function needFile(v, then) { if (files.has(v.id)) return then(); connWanted = [v, then]; $('#conn').click(); }
async function connect(f) {
  const [v, then] = connWanted || []; connWanted = null; if (!v || !f) return;
  let ok = f.size === v.size && (f.lastModified === v.modified && f.name === v.name.split('/').pop());
  if (!ok && f.size === v.size && v.sha256) ok = await sha256(f) === v.sha256; // a copy, or a file someone else sent
  if (!ok) return alert(`Este no es el archivo que se leyó como ${v.name}. Elige ese archivo.`);
  files.set(v.id, f); then();
}
let again = []; // ids of the videos that are about to be searched once more
function startAgain(ids) { again = ids; msg(''); show('import'); $('#again-go').focus(); }

// ---------------------------------------------------------------- 2. check
function review(rep) {
  const ck = [], add = (st, html) => ck.push(`<li class="ck ${st}"><span class="ic" aria-hidden="true">${st === 'ok' ? '✓' : st === 'warn' ? '!' : '✕'}</span><span><span class="sr">${st === 'ok' ? 'Listo: ' : st === 'warn' ? 'Aviso: ' : 'Problema: '}</span>${html}</span></li>`);
  let n = 0;
  for (const { v, pass: p, n: c, known, old } of rep.done) {
    n += c;
    if (!p) { add('ok', `${esc(v.name)} se añadió sin buscar en él, porque no se eligió ningún tipo de cosa. Puedes añadir cosas suyas a mano o buscar más tarde.`); continue; }
    const cut = p.stopped || p.error;
    add(cut || p.skipped ? 'warn' : 'ok', `${esc(v.name)} dio ${old ? plural(c, 'cosa nueva', 'cosas nuevas') : plural(c, 'cosa')} de ${plural(p.looked, 'imagen', 'imágenes')}, una cada ${p.every} segundos.${known ? ` ${plural(known, 'aparición ya estaba', 'apariciones ya estaban')} en el catálogo y no se ${known === 1 ? 'añadió' : 'añadieron'} otra vez.` : ''}${cut ? ` ${p.error ? `La lectura terminó con un error (${esc(p.error)})` : 'La detuviste'} en ${timecode(p.through)}, así que el resto de este video no se ha mirado.` : ''}${p.skipped ? ` No se pudieron leer ${plural(p.skipped, 'imagen', 'imágenes')}, que se ${p.skipped === 1 ? 'omitió' : 'omitieron'}.` : ''}`);
  }
  if (rep.imported) { n = rep.imported.n; add('ok', `Se abrió la colección "${esc(rep.imported.name)}" con ${plural(n, 'cosa')}. Sus etiquetas y marcas las puso quien te la envió.`); }
  if (rep.failed.length) add(rep.done.length ? 'warn' : 'bad', `No se pudieron leer ${plural(rep.failed.length, 'video')}: ${rep.failed.slice(0, 8).map(esc).join('; ')}${rep.failed.length > 8 ? '; y otros' : ''}.`);
  if (rep.dup?.length) add('ok', `${plural(rep.dup.length, 'video ya estaba', 'videos ya estaban')} en el catálogo y no se volvió a buscar en ${rep.dup.length === 1 ? 'él' : 'ellos'}. El archivo ya está conectado, así que puedes verlo, añadir cosas a mano o buscar otra cosa.`);
  if (rep.other) add('warn', `${plural(rep.other, 'archivo no es un video y se dejó fuera', 'archivos no son videos y se dejaron fuera')}.`);
  if (rep.unsaved) add('bad', `No se pudieron guardar los resultados en este navegador (${esc(rep.unsaved)}), así que desaparecerán al cerrar la pestaña. Exporta antes lo que necesites.`);
  if (rep.error) add('bad', `El trabajo se detuvo por un error: ${esc(rep.error)}. Si aún se estaba descargando un modelo, comprueba la conexión, recarga esta página y vuelve a añadir los videos.`);
  if (!db) add('warn', 'Este navegador no está guardando tu trabajo, así que desaparecerá al cerrar la pestaña.');
  $('#rev').innerHTML = `<div><p class="eyebrow">Revisa lo que se leyó</p><h2>${n ? `${plural(n, 'cosa añadida', 'cosas añadidas')} a tu catálogo` : 'No se añadió nada nuevo'}</h2><ul class="checks">${ck.join('')}</ul>
    <p class="note">Son sugerencias de un modelo que nunca ha visto tu caso. Se le escapan cosas, les pone nombres equivocados y puede listar a una persona varias veces o juntar dos cosas parecidas en una sola entrada. Que algo no esté aquí no significa que no esté en el video.</p></div>
    <div class="rev-side">${videos.length ? `<button class="btn pri lg" type="button" id="rev-go">${rep.imported ? 'Abrir la colección' : 'Ver lo encontrado'}</button>` : ''}${rep.dup?.length ? '<button class="btn" type="button" id="rev-again">Buscar otra cosa en ellos</button>' : ''}<button class="btn" type="button" id="rev-add">${rep.done.length ? 'Añadir más videos' : 'Volver'}</button></div>`;
  $('#rev-go')?.addEventListener('click', () => work(rep.imported ? 'collections' : 'things'));
  $('#rev-again')?.addEventListener('click', () => startAgain(rep.dup));
  $('#rev-add').addEventListener('click', () => show('import'));
  show('review'); $('#rev-go')?.focus();
}

// ---------------------------------------------------------------- screens
// like: {vecs, title, skip, subject}. at: which appearance of the open entry is on show.
let view = 'things', like = null, shown = PAGE, order = [], current = null, at = 0, coll = null, subj = null;
const hidden = new Set(), chosen = new Set();
function show(s) {
  for (const x of ['import', 'review', 'work']) $('#scr-' + x).hidden = x !== s;
  $('#views').hidden = $('#hdr-add').hidden = s !== 'work';
  $('#hdr-count').textContent = things.length ? `${plural(things.length, 'cosa')} de ${plural(videos.length, 'video')}` : '';
  if (s === 'import') {
    const list = again.map(id => videos.find(v => v.id === id)).filter(Boolean);
    $('#again').hidden = !list.length; $('#drop').hidden = !!list.length;
    $('#again-list').textContent = list.length === 1 ? list[0].name : `${plural(list.length, 'video')}: ${list.slice(0, 5).map(v => v.name).join(', ')}${list.length > 5 ? ' y otros' : ''}`;
    $('#saved').innerHTML = videos.length ? `<button class="sample" type="button"><span class="badge">Guardado en este navegador</span><strong>Volver a tu catálogo</strong><span class="muted">Contiene ${plural(things.length, 'cosa')} de ${plural(videos.length, 'video')}${collections.length ? ` y ${plural(collections.length, 'colección', 'colecciones')}` : ''}.</span><span class="go">Abrir el catálogo</span></button>` : '';
    $('#saved button')?.addEventListener('click', () => work());
  }
}
function work(v = view) {
  if (v !== view) $('#main').scrollTop = 0;
  view = v; show('work');
  for (const b of $$('#views button')) { const on = b.dataset.view === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
  for (const e of $$('#scr-work [data-for]')) e.hidden = e.dataset.for !== v;
  draw();
}
const draw = () => ({ things: renderThings, subjects: renderSubjects, collections: renderCollections })[view]();
const msg = (t) => { const m = $('#imp-msg'); m.hidden = !t; m.textContent = t; m.classList.toggle('err', !!t); };
const prog = (f, text) => { if (!busy) return; $('#prog').hidden = false; $('#prog-fill').style.width = Math.round(Math.min(1, f) * 100) + '%'; $('#prog-text').textContent = text; };

// ---------------------------------------------------------------- 3. found things
function listThings() {
  const v = $('#f-video').value, st = $('#f-status').value, so = $('#f-sort').value;
  const passed = things.filter(t => (!v || t.videoId === v) && (st === 'all' || (st === 'open' ? t.status !== 'rejected' : st === 'unchecked' ? unchecked(t) : st === 'hand' ? t.hand : t.status === st)));
  const at = new Map(videos.map((x, i) => [x.id, i])), often = (t) => t.seen.reduce((a, s) => a + s.n, 0);
  let list = passed.filter(t => !hidden.has(nameKey(t)));
  if (like) { list = list.filter(t => t.vec && !like.skip?.has(t.id)); const s = new Map(list.map(t => [t, Math.max(...like.vecs.map(v => dot(v, t.vec)))])); list.sort((a, b) => s.get(b) - s.get(a)); }
  else list.sort(so === 'score' ? (a, b) => (b.score ?? 2) - (a.score ?? 2) : so === 'often' ? (a, b) => often(b) - often(a) : (a, b) => at.get(a.videoId) - at.get(b.videoId) || a.seen[0].t0 - b.seen[0].t0);
  return { passed, list };
}
const tile = (t, extra = '') => `<div class="tile${chosen.has(t.id) ? ' sel' : ''}" data-id="${esc(t.id)}">
  <button class="im" type="button" data-open aria-label="Abrir ${esc(name(t))} de ${esc(vname(t))} en ${timecode(t.t)}"><img src="${url(t.crop)}" alt="" loading="lazy"></button>${extra}</div>`;
function renderThings() {
  const fv = $('#f-video'), keep = fv.value;
  fv.innerHTML = `<option value="">Todos (${plural(videos.length, 'video')})</option>` + videos.map(v => `<option value="${esc(v.id)}">${esc(v.name)}</option>`).join('');
  fv.value = videos.some(v => v.id === keep) ? keep : '';
  const { passed, list } = listThings(), counts = new Map();
  for (const t of passed) counts.set(nameKey(t), (counts.get(nameKey(t)) || 0) + 1);
  $('#f-labels').innerHTML = [...counts].sort((a, b) => b[1] - a[1]).map(([l, n]) => `<label class="${hidden.has(l) ? 'off' : ''}" style="grid-template-columns:16px minmax(0,1fr) auto"><input type="checkbox" value="${esc(l)}" ${hidden.has(l) ? '' : 'checked'}><span class="t">${esc(es(l))}</span><span class="n">${nf(n)}</span></label>`).join('') || '<p class="hint">Nada coincide con estos filtros.</p>';
  $('#vids').innerHTML = videos.map(v => `<div class="vrow"><b>${esc(v.name)}</b><button class="lnk" type="button" data-rm="${esc(v.id)}" aria-label="Quitar ${esc(v.name)}">Quitar</button><span class="muted">${v.dur ? `dura ${short(v.dur)}, ` : ''}${plural(things.filter(t => t.videoId === v.id).length, 'cosa')}${v.imported ? ', de un archivo de colección' : ''}</span>
    <span class="muted">${v.passes.length ? v.passes.map(p => `Se buscó: ${esc(passText(p))}.`).join('<br>') : 'Aún sin buscar.'}</span><button class="lnk" type="button" data-again="${esc(v.id)}" aria-label="Volver a buscar en ${esc(v.name)}">${v.passes.length ? 'Buscar otra vez' : 'Buscar'}</button></div>`).join('');
  order = list.map(t => t.id);
  const leads = list.filter(t => t.lead && t.status === 'unchecked').length;
  $('#t-mark').hidden = !videos.length;
  $('#t-head').innerHTML = !things.length ? videos.length ? 'Aún no hay nada en tu catálogo. Puedes añadir cosas de tus videos a mano o buscar en ellos.' : 'Aún no hay nada en tu catálogo. Añade un video para empezar.'
    : like ? `Ordenadas por su parecido con <b style="font-size:inherit">${esc(like.title)}</b>, las más parecidas primero.${like.subject ? ' Se omite lo que ya le pertenece. Marca las que muestren el mismo sujeto.' : ''} Un parecido no es una identificación. <button class="lnk" type="button" id="unlike">Volver a la lista completa</button>`
    : `<b>${nf(list.length)}</b> ${list.length === 1 ? 'cosa' : 'cosas'} de ${plural(new Set(list.map(t => t.videoId)).size, 'video')}${leads ? `, con ${plural(leads, 'pista sin validar', 'pistas sin validar')} que una persona aún debe revisar` : ''}.`;
  $('#unlike')?.addEventListener('click', () => { like = null; renderThings(); });
  $('#t-grid').innerHTML = list.slice(0, shown).map(t => tile(t, `<label class="tick"><span class="sr">Elegir ${esc(name(t))} en ${timecode(t.t)}</span><input type="checkbox" data-pick ${chosen.has(t.id) ? 'checked' : ''}></label>
    <div class="cap"><b>${esc(name(t))}</b>${status(t)}<span class="mono">${timecode(t.t)}</span><span class="f" title="${esc(vname(t))}">${esc(vname(t))}</span>${t.seen.length > 1 ? `<span>Vista ${t.seen.length} veces por separado</span>` : ''}${t.subjectId && subjOf(t) ? `<span>Parte de <b style="font-size:inherit">${esc(subjOf(t).name)}</b></span>` : ''}</div>`)).join('');
  $('#t-more').hidden = list.length <= shown; $('#t-more button').textContent = `Mostrar más de las ${nf(list.length)}`;
  renderPicked();
}
const collOptions = () => `<option value="new">Una colección nueva</option>${collections.map(c => `<option value="${esc(c.id)}" ${c === coll ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}`;
const subjOf = (t) => subjects.find(s => s.id === t.subjectId);
const subjOptions = (sel, none) => `${none ? '<option value="">Ninguno</option>' : ''}<option value="new">Un sujeto nuevo</option>${subjects.map(s => `<option value="${esc(s.id)}" ${s.id === sel ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}`;
function renderPicked() {
  const n = chosen.size, vs = new Set([...chosen].map(i => byId(i)?.videoId));
  $('#picked').innerHTML = n ? `<b>${plural(n, 'cosa elegida', 'cosas elegidas')}</b>
      <span class="grp"><label class="sr" for="p-to">Colección</label><select id="p-to">${collOptions()}</select><button class="btn sm${like?.subject ? '' : ' pri'}" type="button" data-act="add">Añadir a la colección</button></span>
      <span class="grp"><label class="sr" for="p-sub">Sujeto</label><select id="p-sub">${subjOptions(like?.subject || subj?.id)}</select><button class="btn sm${like?.subject ? ' pri' : ''}" type="button" data-act="subject">Mismo sujeto</button></span>
      ${n > 1 && vs.size === 1 ? '<button class="btn sm" type="button" data-act="merge" title="Para una cosa que se listó más de una vez en el mismo video">Fusionar en una entrada</button>' : ''}
      <button class="btn sm" type="button" data-act="confirmed">Marcar como correcta</button><button class="btn sm" type="button" data-act="rejected">Marcar como errónea</button><button class="lnk" type="button" data-act="none">Quitar la selección</button>`
    : `<span class="muted">Marca imágenes para añadirlas a una colección, indicar que muestran el mismo sujeto, fusionar repeticiones o señalar si la herramienta acertó.</span>${order.length ? `<button class="lnk" type="button" data-act="all">Elegir las ${nf(order.length)}</button>` : ''}`;
}
function addTo(id, ids) {
  let c = collections.find(x => x.id === id);
  if (!c) {
    const n = prompt('¿Cómo quieres llamar a esta colección?', `Colección ${collections.length + 1}`); if (n === null) return null;
    collections.push(c = { id: uid(), name: n.trim().slice(0, 140) || `Colección ${collections.length + 1}`, about: '', items: [], created: Date.now() });
  }
  const have = new Set(c.items.map(i => i.id)); c.items.push(...ids.filter(i => !have.has(i)).map(id => ({ id, note: '' })));
  coll = c; save('collections', c); return c;
}
// Subjects are the investigator's own decision that several entries, in any video, show the same person or thing.
function toSubject(id, ids) {
  const list = ids.map(byId).filter(Boolean); let s = subjects.find(x => x.id === id);
  if (!s) {
    const n = prompt('¿Cómo quieres llamar a este sujeto? Para una persona no identificada, lo mejor es una descripción como "hombre con gorra roja".', `Sujeto ${subjects.length + 1}`); if (n === null) return null;
    subjects.push(s = { id: uid(), name: n.trim().slice(0, 140) || `Sujeto ${subjects.length + 1}`, kind: '', about: '', created: Date.now() });
  }
  const moved = list.filter(t => t.subjectId && t.subjectId !== s.id && subjOf(t));
  if (moved.length && !confirm(`${plural(moved.length, 'entrada pertenece', 'entradas pertenecen')} a otro sujeto (${[...new Set(moved.map(t => subjOf(t).name))].join(', ')}). ¿${moved.length === 1 ? 'Moverla' : 'Moverlas'} a "${s.name}"?`)) { if (!subjects.some(x => x.id === id)) subjects.pop(); return null; }
  list.forEach(t => { t.subjectId = s.id; }); subj = s;
  write(w => { w('subjects').put(s); list.forEach(t => w('things').put(t)); }).catch(saveFailed); return s;
}
async function merge(ids) {
  const list = ids.map(byId).filter(Boolean); if (list.length < 2) return false;
  if (new Set(list.map(t => t.subjectId).filter(Boolean)).size > 1) { alert('Estas entradas pertenecen a sujetos distintos. Sácalas primero de uno y después fusiónalas.'); return false; }
  const clash = list.some((a, i) => list.slice(i + 1).some(b => a.group === b.group && a.seen.some(x => b.seen.some(y => overlap(x, y)))));
  if (!confirm(`¿Fusionar ${list.length} entradas en una?${clash ? ' Algunas están en pantalla en el mismo momento, así que pueden ser cosas distintas.' : ''} ${list.some(t => t.seen.some(s => !s.crop)) ? 'Algunas apariciones las guardó una versión anterior de esta herramienta y no se podrán volver a separar.' : 'Más tarde puedes volver a separar una aparición abriendo la entrada.'}`)) return false;
  const [keep, ...rest] = list, gone = new Set(rest.map(t => t.id)); mergeThings(list);
  const inColl = collections.filter(c => c.items.some(i => gone.has(i.id)));
  for (const c of inColl) {
    let kept = null; // the merged entry takes the place of the first of them, with all their notes
    c.items = c.items.filter(i => {
      if (i.id !== keep.id && !gone.has(i.id)) return true;
      if (!kept) { kept = i; i.id = keep.id; return true; }
      if (i.note) kept.note = [kept.note, i.note].filter(Boolean).join(' / '); return false;
    });
  }
  things = things.filter(t => !gone.has(t.id)); if (like) like.skip?.forEach(i => { if (gone.has(i)) like.skip.add(keep.id); });
  await write(s => { s('things').put(keep); gone.forEach(i => s('things').delete(i)); inColl.forEach(c => s('collections').put(c)); }).catch(saveFailed);
  return true;
}
function split(t, i) {
  if (!canSplit(t, i)) return null;
  const n = splitOff(t, i, uid()); things.push(n); save('things', t, n); return n;
}
async function deleteThing(t) {
  const inColl = collections.filter(c => c.items.some(i => i.id === t.id));
  if (!confirm(`¿Eliminar "${name(t)}" del catálogo?${inColl.length ? ' También desaparecerá de tus colecciones.' : ''} No se puede deshacer.`)) return false;
  for (const c of inColl) c.items = c.items.filter(i => i.id !== t.id);
  things = things.filter(x => x !== t); chosen.delete(t.id);
  await write(s => { s('things').delete(t.id); inColl.forEach(c => s('collections').put(c)); }).catch(saveFailed); return true;
}
function mark(ids, st) { const l = ids.map(byId).filter(Boolean); l.forEach(t => { t.status = st; }); return save('things', ...l); }

async function remove(videoId) {
  const v = videos.find(x => x.id === videoId), gone = things.filter(t => t.videoId === videoId), ids = new Set(gone.map(t => t.id));
  const inColl = collections.filter(c => c.items.some(i => ids.has(i.id)));
  if (!confirm(`¿Quitar ${v.name} y lo encontrado en él (${plural(gone.length, 'cosa')})?${inColl.length ? ` También desaparecerá de ${inColl.map(c => `"${c.name}"`).join(', ')}.` : ''} No se puede deshacer. Tu archivo de video no se toca.`)) return;
  for (const c of inColl) c.items = c.items.filter(i => !ids.has(i.id));
  things = things.filter(t => !ids.has(t.id)); videos = videos.filter(x => x !== v); ids.forEach(i => chosen.delete(i)); like = null; files.delete(videoId);
  await write(s => { s('videos').delete(videoId); ids.forEach(i => s('things').delete(i)); inColl.forEach(c => s('collections').put(c)); });
  show('work'); renderThings();
}
async function wipe() {
  if (!confirm(`¿Eliminar de este navegador ${plural(things.length, 'cosa')}${subjects.length ? `, ${plural(subjects.length, 'sujeto')}` : ''} y ${plural(collections.length, 'colección', 'colecciones')}? No se puede deshacer, así que descarga antes las colecciones que quieras conservar. Tus archivos de video no se tocan.`)) return;
  await write(s => STORES.forEach(x => s(x).clear()));
  videos = []; things = []; collections = []; subjects = []; chosen.clear(); like = coll = subj = null; again = []; for (const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); show('import');
}

// ---------------------------------------------------------------- one thing
const boxStyle = (t, box = t.box) => { const v = vid(t), [a, b, c, d] = box; return `left:${a / v.w * 100}%;top:${b / v.h * 100}%;width:${(c - a) / v.w * 100}%;height:${(d - b) / v.h * 100}%`; };
const span = (s) => `${timecode(s.t0)}${s.t1 > s.t0 ? ` a ${timecode(s.t1)}` : ''}`;
function openThing(id, n = null) {
  const t = byId(id), v = t && vid(t); if (!t || !v) return;
  if (n === null || !t.seen[n]?.crop) n = Math.max(0, t.seen.findIndex(s => s.crop && s.crop === t.crop));
  current = id; at = n; const s = t.seen[n], pos = order.indexOf(id), file = files.get(v.id), old = t.seen.some(x => !x.crop);
  $('#dlg-prev').disabled = pos <= 0; $('#dlg-next').disabled = pos < 0 || pos >= order.length - 1;
  $('#dlg-t').textContent = name(t);
  $('#dlg-b').innerHTML = `<div><div class="view" id="d-view"><img src="${url(s.frame)}" alt="El fotograma en ${timecode(s.t)}"><span class="bx" style="${boxStyle(t, s.box)}"></span></div>
      <p class="hint" style="margin-top:8px"><button class="lnk" type="button" data-d="play">${file ? 'Ver este momento en el video' : 'Elegir el archivo de video para ver este momento'}</button>${file ? '' : '. El navegador no conserva tus archivos entre visitas. El video no se volverá a leer.'}</p>
      <h3 style="margin:16px 0 0;font-size:15px">Dónde se vio</h3>
      <p class="hint">${t.seen.length > 1 ? 'Elige una imagen para ver su fotograma. Estas apariciones se agruparon porque a un modelo le parecen iguales o porque una persona las fusionó. Si una muestra otra cosa, sácala y será una entrada propia.' : 'La herramienta sigue cada cosa por su posición en la imagen, así que puede saltar de una persona a otra cuando se cruzan.'}${old ? ' Las apariciones sin fotograma las guardó una versión anterior de esta herramienta y no se pueden abrir ni separar.' : ''}</p>
      <div class="seen">${t.seen.slice(0, 200).map((x, i) => `<figure><button class="im" type="button" data-seen="${i}" aria-pressed="${i === n}" ${x.crop ? '' : 'disabled'} aria-label="Ver el fotograma en ${timecode(x.t ?? x.t0)}"><img src="${url(x.thumb)}" alt=""></button><figcaption class="tl-time">${span(x)}${canSplit(t, i) ? `<br><button class="lnk" type="button" data-split="${i}" aria-label="Separar la aparición de ${timecode(x.t0)}">Separar</button>` : ''}</figcaption></figure>`).join('')}</div></div>
    <div>${t.lead && t.status === 'unchecked' ? `<p class="note" style="margin-top:0;border-color:var(--caveat)"><span class="lead">${WARN} Esta es una pista sin validar.</span> El detector que la sugirió se equivoca a menudo. Mira el fotograma, y el video a su alrededor, antes de fiarte.</p>` : ''}
      <dl><dt>Archivo</dt><dd>${esc(v.name)}</dd><dt>Momento</dt><dd class="mono">${timecode(s.t)}</dd>${s.hand ? `<dt>Etiqueta</dt><dd>${esc(s.label)}, escrita por una persona</dd>` : `<dt>Etiqueta de la herramienta</dt><dd>${esc(es(s.label))}</dd><dt>Puntuación</dt><dd>${s.score.toFixed(2)} de ${esc(s.model)}. Sirve para ordenar suposiciones; no es una probabilidad.</dd>`}<dt>Revisión</dt><dd>${esc(plainStatus(t))}</dd>${v.sha256 ? `<dt>SHA-256 del archivo</dt><dd class="mono" style="font-size:11.5px">${esc(v.sha256)}</dd>` : ''}</dl>
      <div class="acts"><button class="btn" type="button" data-d="confirmed" aria-pressed="${t.status === 'confirmed'}">La etiqueta es correcta</button><button class="btn" type="button" data-d="rejected" aria-pressed="${t.status === 'rejected'}">La etiqueta es errónea</button>${t.status !== 'unchecked' ? '<button class="lnk" type="button" data-d="unchecked">Deshacer la marca</button>' : ''}</div>
      <label class="fld"><span>Tu propia etiqueta, si lo llamarías de otra forma</span><input type="text" id="d-own" maxlength="80" value="${esc(t.own)}" placeholder="${esc(es(t.label))}"></label>
      <label class="fld"><span>Sujeto que muestra</span><select id="d-sub">${subjOptions(t.subjectId, true)}</select></label>
      <label class="fld"><span>Colección</span><select id="d-to">${collOptions()}</select></label>
      <div class="acts"><button class="btn pri" type="button" data-d="add">Añadir a la colección</button><button class="btn" type="button" data-kit-save>Guardar en el caso</button>${t.vec ? '<button class="btn" type="button" data-d="like">Buscar cosas parecidas</button>' : ''}<button class="btn" type="button" data-d="mark">Añadir otra cosa de este video</button>${t.seen.every(x => x.hand) ? '<button class="btn ghost" type="button" data-d="delete">Eliminar</button>' : ''}</div>
      <p class="hint" id="d-msg" role="status" style="margin-top:8px"></p></div>`;
  if (!$('#dlg').open) $('#dlg').showModal();
}
// What the kit's "Save to case" button offers: the open entry, or the ticked ones, or everything in view. What a person has gathered in a collection or a subject is ticked at once.
window.kitCase = {
  async offer() {
    if ($('#scr-work').hidden) return [];
    const one = $('#dlg').open && byId(current), own = !one && view !== 'things', notes = new Map(own && view === 'collections' && coll ? coll.items.map(i => [i.id, i.note]) : []), list = one ? [one] : chosen.size && !own ? [...chosen].map(byId) : order.map(byId).filter(t => t && t.status !== 'rejected').slice(0, 200);
    return Promise.all(list.filter(t => t && vid(t)).map(async t => {
      const v = vid(t), s = one ? t.seen[at] : t.seen.find(x => x.crop && x.crop === t.crop) || t.seen[0], who = subjOf(t)?.name;
      return { key: `videologue:${v.sha256 || v.id}:${t.id}`, title: name(t), kind: 'moment', at: { t0: s.t0, t1: s.t1 }, thumb: await dataUrl(s.thumb), concerns: who ? [who] : null, source: v.sha256 ? { sha256: v.sha256, name: v.name, size: v.size } : files.has(v.id) ? { file: files.get(v.id) } : { name: v.name, size: v.size },
        text: [notes.get(t.id), t.seen.length > 1 && `Vista ${t.seen.length} veces: ${t.seen.slice(0, 20).map(span).join(', ')}${t.seen.length > 20 ? ' y más tarde' : ''}.`, t.own && t.own !== t.label && !s.hand && `La herramienta la llamó «${es(t.label)}».`, t.lead && 'Pista sin validar: el detector que la sugirió se equivoca a menudo.', t.status === 'confirmed' && 'Una persona marcó la etiqueta como correcta en Videologue.'].filter(Boolean).join(' '),
        made: s.hand ? null : { by: `Videologue (${s.model || 'detector de objetos'})` }, pick: !!one || own || chosen.size > 0 };
    }));
  },
  file: () => files.get($('#dlg').open ? byId(current)?.videoId : files.size === 1 ? [...files.keys()][0] : '') || null
};
async function dlgAct(a) {
  const t = byId(current), s = t.seen[at];
  if (['confirmed', 'rejected', 'unchecked'].includes(a)) { mark([t.id], a); openThing(t.id, at); $(`#dlg-b [data-d=${a}]`)?.focus(); }
  if (a === 'add') { const c = addTo($('#d-to').value, [t.id]); if (c) { $('#d-to').innerHTML = collOptions(); $('#d-msg').textContent = `Ya está en "${c.name}".`; } }
  if (a === 'like') { like = { vecs: [s.vec || t.vec], title: `${name(t)} de ${vname(t)}` }; $('#f-video').value = ''; shown = PAGE; $('#dlg').close(); work('things'); $('#main').scrollTop = 0; } // from all videos, whatever the list was showing
  if (a === 'mark') { $('#dlg').close(); openMark(t.videoId, s.t); }
  if (a === 'delete' && await deleteThing(t)) $('#dlg').close();
  if (a === 'play') needFile(vid(t), () => {
    if (current !== t.id || !$('#dlg').open) return;
    const v = document.createElement('video'), u = URL.createObjectURL(files.get(t.videoId)); v.controls = v.muted = true; v.src = u; v.onloadedmetadata = () => { v.currentTime = Math.max(0, s.t - 1); v.play().catch(() => { }); }; $('#d-view').replaceChildren(v);
  });
}

// ---------------------------------------------------------------- adding a thing by hand
// shot: {frame, box, t}, the picture and box as they were when the person drew it.
const mk = { v: null, el: null, shot: null, from: 0, to: 0 };
function openMark(videoId, t = 0) {
  const v = videos.find(x => x.id === videoId) || videos.find(x => files.has(x.id)) || videos[0]; if (!v) return;
  const f = $('#mark-f').elements;
  f.video.innerHTML = videos.map(x => `<option value="${esc(x.id)}" ${x === v ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
  $('#mark-labels').innerHTML = [...new Set(things.map(name))].sort().map(l => `<option value="${esc(l)}">`).join('');
  f.sub.innerHTML = subjOptions(like?.subject, true); f.coll.innerHTML = `<option value="">Ninguna</option>${collOptions().replace(' selected', '')}`;
  $('#mark-msg').textContent = '';
  if (!$('#mark').open) $('#mark').showModal();
  markVideo(v, t);
}
function markVideo(v, t = 0) {
  markClear(); dropMarkVideo(); mk.v = v;
  const has = files.has(v.id); $('#mark-need').hidden = has; $('#mark-play').hidden = !has;
  $('#mark-name').textContent = v.name; if (!has) return;
  const el = document.createElement('video'); mk.el = el; el.muted = true; el.playsInline = true; el.preload = 'auto';
  el.onloadedmetadata = () => { $('#mark-at').max = el.duration; el.currentTime = Math.min(t, el.duration); };
  el.onerror = () => { if (mk.el === el) $('#mark-msg').textContent = 'Este navegador no puede reproducir este video.'; };
  el.ontimeupdate = el.onseeked = markTime; el.onplay = el.onpause = () => { $('#mark-pp').textContent = el.paused ? 'Reproducir' : 'Pausa'; };
  el.src = URL.createObjectURL(files.get(v.id)); $('#mark-view').prepend(el);
}
function dropMarkVideo() { const el = mk.el; mk.el = null; if (el) { el.pause(); el.onerror = null; URL.revokeObjectURL(el.src); el.remove(); el.removeAttribute('src'); el.load(); } }
function markTime() {
  const t = mk.el?.currentTime ?? 0; $('#mark-at').value = t; $('#mark-t').textContent = timecode(t);
  $('#mark-box').hidden = !mk.shot || Math.abs(mk.shot.t - t) > .02;
}
function markClear() { mk.shot = null; $('#mark-box').hidden = true; markState(); }
function markState() {
  const s = mk.shot; $('#mark-save').disabled = !s; $('#mark-span').hidden = !s;
  $('#mark-how').textContent = s ? `Marcaste la imagen en ${timecode(s.t)}. Dibuja de nuevo para cambiarlo.` : 'Detente en el momento justo y dibuja con el ratón o el dedo un recuadro alrededor de la cosa.';
  if (s) $('#mark-range').textContent = `Visible de ${timecode(mk.from)} a ${timecode(mk.to)}.`;
}
function markShot(box) {
  const el = mk.el, t = el.currentTime;
  mk.shot = { frame: canvasOf(el, 0, 0, el.videoWidth, el.videoHeight, Infinity), box, t }; mk.from = mk.to = t;
  $('#mark-box').style.cssText = boxStyle({ videoId: mk.v.id }, box); markTime(); markState();
}
function markDraw(e) { // pointer pressed on the picture
  const el = mk.el; if (!el || el.readyState < 2 || el.seeking || e.button) return;
  e.preventDefault(); el.pause();
  const area = $('#mark-draw'), R = area.getBoundingClientRect(), W = el.videoWidth, H = el.videoHeight, pt = (ev) => [Math.min(1, Math.max(0, (ev.clientX - R.left) / R.width)) * W, Math.min(1, Math.max(0, (ev.clientY - R.top) / R.height)) * H], a = pt(e);
  const box = (ev) => { const b = pt(ev); return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])].map(Math.round); };
  area.setPointerCapture(e.pointerId);
  area.onpointermove = (ev) => { $('#mark-box').hidden = false; $('#mark-box').style.cssText = boxStyle({ videoId: mk.v.id }, box(ev)); };
  area.onpointerup = area.onpointercancel = (ev) => {
    area.onpointermove = area.onpointerup = area.onpointercancel = null; const b = box(ev);
    if (ev.type === 'pointerup' && b[2] - b[0] >= 8 && b[3] - b[1] >= 8) { markShot(b); if (!$('#mark-f').elements.label.value) $('#mark-f').elements.label.focus(); }
    else if (mk.shot) { $('#mark-box').style.cssText = boxStyle({ videoId: mk.v.id }, mk.shot.box); markTime(); } else $('#mark-box').hidden = true;
  };
}
async function markSave() {
  const f = $('#mark-f').elements, label = f.label.value.trim(), say = (t) => { $('#mark-msg').textContent = t; }, { shot, v, from, to } = mk;
  if (!shot) return; if (!label) { say('Escribe qué es.'); return f.label.focus(); }
  $('#mark-save').disabled = true; say('Guardando. La primera vez, la herramienta también descarga el modelo pequeño que compara imágenes.');
  try {
    const seen = await sighting(shot.frame, { group: 'by hand', label, model: 'Añadida a mano', score: null, hand: true, box: shot.box }, { t0: from, t1: to, n: 1, t: shot.t, path: [[+shot.t.toFixed(3), ...shot.box]] }, brought[v.sha256]);
    if (!videos.includes(v)) throw new Error('el video se quitó del catálogo');
    const t = refresh({ id: uid(), videoId: v.id, subjectId: null, status: 'unchecked', own: '', seen: [seen] });
    things.push(t); await save('things', t);
    if (f.sub.value) { const s = toSubject(f.sub.value, [t.id]); f.sub.innerHTML = subjOptions(s?.id, true); }
    if (f.coll.value) { const c = addTo(f.coll.value, [t.id]); f.coll.innerHTML = `<option value="">Ninguna</option>${collOptions()}`; if (!c) f.coll.value = ''; }
    if (mk.shot === shot) markClear();
    f.label.value = ''; say(`"${label}" ya está en tu catálogo.${seen.vec ? '' : ' No se pudo comparar con otras imágenes, así que no aparecerá al buscar parecidos.'} Puedes marcar otra cosa.`);
  } catch (e) { say(`No se pudo añadir: ${e.message}`); markState(); }
}

// ---------------------------------------------------------------- subjects
const SUBJ_KINDS = ['Person', 'Vehicle', 'Place', 'Flag, logo or marking', 'Weapon or equipment', 'Something else'];
const membersOf = (s) => { const o = new Map(videos.map((v, i) => [v.id, i])); return things.filter(t => t.subjectId === s.id && vid(t)).sort((a, b) => o.get(a.videoId) - o.get(b.videoId) || a.seen[0].t0 - b.seen[0].t0); };
function renderSubjects() {
  if (!subjects.includes(subj)) subj = subjects[0] || null;
  $('#slist').innerHTML = subjects.map(s => { const m = membersOf(s); return `<button class="cbtn" type="button" data-s="${esc(s.id)}" aria-current="${s === subj}"><b>${esc(s.name)}</b><span class="muted">${m.length ? `${plural(m.length, 'entrada')} en ${plural(new Set(m.map(t => t.videoId)).size, 'video')}` : 'Nada todavía'}</span></button>`; }).join('') || '<p class="hint">Aún no has creado ninguno.</p>';
  const el = $('#sview');
  if (!subj) { order = []; el.innerHTML = '<p class="headline">Un sujeto es una persona, un vehículo, un lugar o un símbolo que sigues a lo largo de tus videos. Tú decides qué le pertenece, y la herramienta muestra dónde aparece y qué más está en pantalla con él. Marca imágenes en «Cosas encontradas» y elige «Mismo sujeto», o crea uno aquí.</p>'; return; }
  const m = membersOf(subj), vs = [...new Set(m.map(t => t.videoId))].map(id => videos.find(v => v.id === id)), open = m.filter(unchecked).length; order = m.map(t => t.id);
  const met = subjects.filter(s => s !== subj).map(s => [s, together(m, membersOf(s))]).filter(([, l]) => l.length).map(([s, l]) => [s, l, new Set(l.map(x => x.videoId)).size]).sort((a, b) => b[2] - a[2] || b[1].length - a[1].length);
  el.innerHTML = `<section class="card"><div class="cform"><label class="fld"><span>Nombre</span><input type="text" id="s-name" maxlength="140" value="${esc(subj.name)}"></label>
      <label class="fld"><span>Tipo</span><select id="s-kind"><option value="">Sin elegir</option>${SUBJ_KINDS.map(k => `<option value="${k}" ${k === subj.kind ? 'selected' : ''}>${KIND_ES[k]}</option>`).join('')}</select></label>
      <label class="fld"><span>Lo que sabes y por qué crees que muestran el mismo sujeto</span><textarea id="s-about" rows="3" maxlength="4000">${esc(subj.about)}</textarea></label>
      <div class="side-acts"><button class="btn pri" type="button" data-s-act="like" ${m.some(t => t.vec) ? '' : 'disabled'}>Buscar más parecidas</button><button class="btn" type="button" data-s-act="mark" ${videos.length ? '' : 'disabled'}>Añadir un avistamiento a mano</button><button class="btn" type="button" data-s-act="coll" ${m.length ? '' : 'disabled'}>Crear una colección</button><button class="btn ghost" type="button" data-s-act="del">Eliminar</button></div>
      <p class="hint">Una persona decidió que estas entradas muestran el mismo sujeto. La herramienta compara imágenes y nunca te dice quién es alguien.${open ? ` ${plural(open, 'entrada de aquí aún no se ha revisado', 'entradas de aquí aún no se han revisado')}.` : ''}</p></div></section>
    ${m.length ? `<section class="card"><div class="cform"><h2 class="sub-h">Dónde aparece</h2>${vs.map(v => `<div class="strip"><span class="f" title="${esc(v.name)}">${esc(v.name)}</span><div class="lane">${m.filter(t => t.videoId === v.id).flatMap(t => t.seen.map((s, i) => `<button type="button" data-go="${esc(t.id)}" data-n="${i}" style="left:${Math.min(99, s.t0 / v.dur * 100)}%;width:${Math.max(0, s.t1 - s.t0) / v.dur * 100}%" title="${esc(name(t))}, ${span(s)}" aria-label="${esc(name(t))}, ${span(s)}"></button>`)).join('')}</div><span class="mono">${short(v.dur)}</span></div>`).join('')}
      ${met.length ? `<h2 class="sub-h">En pantalla al mismo tiempo</h2><ul class="met">${met.map(([s, l, n]) => `<li><button class="lnk" type="button" data-s="${esc(s.id)}">${esc(s.name)}</button> en ${plural(n, 'video')}: ${l.slice(0, 4).map(x => `<span class="mono">${timecode(x.t0)}</span> en ${esc(videos.find(v => v.id === x.videoId).name)}`).join('; ')}${l.length > 4 ? `; y ${l.length - 4} más` : ''}</li>`).join('')}</ul>` : ''}
      <p class="hint">Un hueco significa que nadie ha añadido un avistamiento ahí. No significa que el sujeto no estuviera.</p></div></section>
    <div class="grid">${m.map(t => tile(t, `<div class="cap"><b>${esc(name(t))}</b>${status(t)}<span class="mono">${timecode(t.t)}</span><span class="f" title="${esc(vname(t))}">${esc(vname(t))}</span><button class="lnk" type="button" data-s-out aria-label="Sacar ${esc(name(t))} en ${timecode(t.t)} de este sujeto">Sacar</button></div>`)).join('')}</div>` : '<p class="headline">Aún no hay nada en este sujeto. Marca imágenes en «Cosas encontradas» y elige «Mismo sujeto».</p>'}`;
}
async function subjAct(a) {
  const s = subj, m = membersOf(s);
  if (a === 'like') { like = { vecs: m.flatMap(t => t.seen.map(x => x.vec)).filter(Boolean), title: s.name, skip: new Set(m.map(t => t.id)), subject: s.id }; $('#f-video').value = ''; shown = PAGE; chosen.clear(); work('things'); $('#main').scrollTop = 0; }
  if (a === 'mark') { openMark(m[0]?.videoId); $('#mark-f').elements.sub.value = s.id; }
  if (a === 'coll') { const c = { id: uid(), name: s.name, about: s.about, items: m.map(t => ({ id: t.id, note: '' })), created: Date.now() }; collections.push(c); coll = c; save('collections', c); work('collections'); }
  if (a === 'del') {
    if (!confirm(`¿Eliminar el sujeto "${s.name}" y lo que escribiste sobre él? Sus entradas siguen en tu catálogo. No se puede deshacer.`)) return;
    const l = things.filter(t => t.subjectId === s.id); l.forEach(t => { t.subjectId = null; }); subjects = subjects.filter(x => x !== s); if (like?.subject === s.id) like = null;
    await write(w => { w('subjects').delete(s.id); l.forEach(t => w('things').put(t)); }).catch(saveFailed); renderSubjects();
  }
}

// ---------------------------------------------------------------- collections
const itemsOf = (c) => c.items.map(i => ({ ...i, t: byId(i.id) })).filter(i => i.t && vid(i.t));
function renderCollections() {
  if (!collections.includes(coll)) coll = collections[0] || null;
  $('#clist').innerHTML = collections.map(c => `<button class="cbtn" type="button" data-c="${esc(c.id)}" aria-current="${c === coll}"><b>${esc(c.name)}</b><span class="muted">${plural(c.items.length, 'cosa')}</span></button>`).join('') || '<p class="hint">Aún no has creado ninguna.</p>';
  const el = $('#cview');
  if (!coll) { el.innerHTML = '<p class="headline">Una colección es donde reúnes lo que importa, de cualquiera de tus videos, en el orden que quieras y con tus notas. Crea una aquí o marca imágenes en «Cosas encontradas» y añádelas.</p>'; return; }
  const items = itemsOf(coll); order = items.map(i => i.id);
  el.innerHTML = `<section class="card"><div class="cform"><label class="fld"><span>Nombre</span><input type="text" id="c-name" maxlength="140" value="${esc(coll.name)}"></label>
      <label class="fld"><span>Para qué es esta colección</span><textarea id="c-about" rows="2" maxlength="4000">${esc(coll.about)}</textarea></label>
      <div class="side-acts"><button class="btn pri" type="button" data-c-act="sheet" ${items.length ? '' : 'disabled'}>Crear hoja de contactos</button><button class="btn" type="button" data-c-act="zip" ${items.length ? '' : 'disabled'}>Descargar imágenes y tabla</button><button class="btn" type="button" data-c-act="file" ${items.length ? '' : 'disabled'}>Descargar archivo de colección</button><button class="btn" type="button" data-c-act="sort" ${items.length > 1 ? '' : 'disabled'}>Ordenar por video y momento</button><button class="btn ghost" type="button" data-c-act="del">Eliminar</button></div>
      <p class="hint" id="c-msg" role="status">Las imágenes y la tabla vienen en un archivo ZIP con cada imagen, su archivo de origen y su momento. El archivo de colección se puede volver a abrir en Videologue en otra computadora.</p></div></section>
    ${items.length ? `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(210px,1fr))">${items.map((i, k) => tile(i.t, `<div class="cap"><b>${k + 1}. ${esc(name(i.t))}</b>${status(i.t)}<span class="mono">${timecode(i.t.t)}</span><span class="f" title="${esc(vname(i.t))}">${esc(vname(i.t))}</span>
      <textarea data-note maxlength="600" aria-label="Nota de la imagen ${k + 1}" placeholder="Escribe una nota sobre esta imagen">${esc(i.note)}</textarea>
      <span class="mv"><button class="lnk" type="button" data-mv="-1" ${k ? '' : 'disabled'} aria-label="Mover antes la imagen ${k + 1}">Antes</button><button class="lnk" type="button" data-mv="1" ${k < items.length - 1 ? '' : 'disabled'} aria-label="Mover después la imagen ${k + 1}">Después</button><button class="lnk" type="button" data-mv="0" aria-label="Sacar la imagen ${k + 1} de la colección">Sacar</button></span></div>`)).join('')}</div>` : '<p class="headline">Esta colección está vacía. Marca imágenes en «Cosas encontradas» y añádelas aquí.</p>'}`;
}
async function collAct(a) {
  const c = coll, say = (t) => { $('#c-msg').textContent = t; };
  if (a === 'sheet') return openSheet();
  if (a === 'sort') { const at = new Map(videos.map((v, i) => [v.id, i])); c.items = itemsOf(c).sort((x, y) => at.get(x.t.videoId) - at.get(y.t.videoId) || x.t.t - y.t.t).map(({ id, note }) => ({ id, note })); save('collections', c); return renderCollections(); }
  if (a === 'del') { if (!confirm(`¿Eliminar la colección "${c.name}" y sus notas? Sus cosas siguen en tu catálogo. No se puede deshacer.`)) return; collections = collections.filter(x => x !== c); await write(s => s('collections').delete(c.id)); return renderCollections(); }
  say('Preparando la descarga.');
  try { a === 'zip' ? await exportZip(c) : await exportFile(c); say('El archivo está en tus descargas.'); } catch (e) { say(`No se pudo crear el archivo: ${e.message}`); }
}

// ---------------------------------------------------------------- exports
function download(blob, file) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
const dataUrl = (b) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(b); });
const CAVEAT = 'Las etiquetas y recuadros los sugirió un modelo informático y pueden estar equivocados. Algo que falte aquí puede aparecer en los videos.';

async function exportZip(c) {
  const items = itemsOf(c), out = [], rows = [['Número', 'Etiqueta', 'Etiqueta de la herramienta', 'Archivo de origen', 'Momento en el video', 'Segundos', 'Todas las apariciones', 'Sujeto', 'Revisión', 'Añadida a mano', 'Detector sin validar', 'Puntuación', 'Modelo', 'Recuadro izquierda', 'Recuadro arriba', 'Recuadro derecha', 'Recuadro abajo', 'Ancho del fotograma', 'Alto del fotograma', 'SHA-256 del origen', 'Nota', 'Imagen', 'Fotograma']];
  for (const [k, { t, note }] of items.entries()) {
    const v = vid(t), base = `${String(k + 1).padStart(3, '0')}_${safeName(name(t), 30)}_${safeName(v.name.split('/').pop(), 50)}_${timecode(t.t).replace(/[:.]/g, '-')}.jpg`;
    out.push(['pictures/' + base, new Uint8Array(await t.crop.arrayBuffer())], ['frames/' + base, new Uint8Array(await t.frame.arrayBuffer())]);
    rows.push([k + 1, name(t), t.hand ? t.label : es(t.label), v.name, timecode(t.t), +t.t.toFixed(3), t.seen.map(s => `${timecode(s.t0)} a ${timecode(s.t1)}`).join('; '), subjOf(t)?.name || '', plainStatus(t), t.hand ? 'sí' : 'no', t.lead ? 'sí' : 'no', t.score === null ? '' : +t.score.toFixed(3), t.model, ...t.box.map(Math.round), v.w, v.h, v.sha256 || '', note, 'pictures/' + base, 'frames/' + base]);
  }
  out.push(['items.csv', csv(rows)], ['about.txt', `${c.name}\n\n${c.about ? c.about + '\n\n' : ''}Hecho con Videologue el ${stamp()}.\n${CAVEAT}\nLos tiempos se cuentan desde el inicio de cada archivo de video. No son la fecha ni la hora en que ocurrieron los hechos.\n\nCómo se buscó en los videos\n${[...new Set(items.map(i => vid(i.t)))].map(v => `${v.name}\n${v.passes.map(p => `  - ${passText(p)}`).join('\n') || '  - la herramienta no buscó en él'}`).join('\n')}\n`]);
  download(new Blob(zip(out), { type: 'application/zip' }), safeName(c.name) + '.zip');
}
async function exportFile(c) {
  const items = itemsOf(c), vs = new Set(items.map(i => vid(i.t)));
  const subs = new Set(items.map(i => subjOf(i.t)).filter(Boolean));
  const out = { format: 'videologue-collection', version: 2, made: stamp(), name: c.name, about: c.about, videos: [...vs], subjects: [...subs], items: [] };
  const vec = (v) => v && Array.from(v, x => +x.toFixed(4)), full = async (s) => ({ ...s, thumb: await dataUrl(s.thumb), ...(s.crop ? { vec: vec(s.vec), crop: await dataUrl(s.crop), frame: await dataUrl(s.frame) } : {}) });
  for (const { t, note } of items) { const { id, videoId, subjectId, status, own } = t; out.items.push({ note, thing: { id, videoId, subjectId: subs.has(subjOf(t)) ? subjectId : null, status, own, seen: await Promise.all(t.seen.map(full)) } }); }
  download(new Blob([JSON.stringify(out)], { type: 'application/json' }), safeName(c.name) + '.videologue');
}
// A collection file comes from someone else, so every field is checked before it is kept.
async function importFile(file) {
  msg('');
  try {
    const d = JSON.parse(await file.text()); if (d?.format !== 'videologue-collection' || ![1, 2].includes(d.version) || !Array.isArray(d.items) || !Array.isArray(d.videos)) throw new Error('no es una colección de Videologue');
    const str = (x, n) => typeof x === 'string' ? x.slice(0, n) : '', num = (x) => { if (typeof x !== 'number' || !isFinite(x)) throw new Error('está dañado'); return x; };
    const pic = (x) => { const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(x); if (!m) throw new Error('una de sus imágenes está dañada'); return new Blob([Uint8Array.from(atob(m[1]), ch => ch.charCodeAt(0))], { type: 'image/jpeg' }); };
    const smap = new Map(), newS = [], map = new Map(), newV = [], newT = [], oldT = [], items = [], list = (x) => Array.isArray(x) ? x : [];
    const vecOf = (x) => { if (x === null) return null; if (!Array.isArray(x) || x.length !== 384) throw new Error('está dañado'); return Float32Array.from(x, num); };
    const boxOf = (x) => { if (!Array.isArray(x) || x.length !== 4) throw new Error('está dañado'); return x.map(num); };
    const look = (x) => { const score = x.score === null ? null : num(x.score), box = boxOf(x.box); return { group: str(x.group, 120), label: str(x.label, 80), model: str(x.model, 120), score, t: num(x.t), box, vec: vecOf(x.vec), crop: pic(x.crop), frame: pic(x.frame), lead: !!x.lead, hand: !!x.hand || score === null }; };
    const passOf = (p) => ({ at: num(p.at ?? 0), every: num(p.every), kinds: list(p.kinds).slice(0, 40).map(k => str(k, 120)), models: [], through: num(p.through), looked: num(p.looked), skipped: num(p.skipped), stopped: !!p.stopped, error: str(p.error, 300) || null });
    for (const s of list(d.subjects)) { const have = subjects.find(x => x.id === s.id), n = have || { id: /^[0-9a-f-]{36}$/.test(s.id) ? s.id : uid(), name: str(s.name, 140) || 'Sujeto', kind: SUBJ_KINDS.includes(s.kind) ? s.kind : '', about: str(s.about, 4000), created: Date.now() }; smap.set(s.id, n); if (!have) newS.push(n); }
    for (const v of d.videos) {
      const key = str(v.key, 2000), have = videos.find(x => x.key === key);
      if (have) { map.set(v.id, have); continue; }
      const n = { id: uid(), key, name: str(v.name, 500) || 'archivo desconocido', size: num(v.size), modified: num(v.modified), sha256: /^[0-9a-f]{64}$/.test(v.sha256) ? v.sha256 : null, w: num(v.w), h: num(v.h), dur: num(v.dur), passes: (d.version === 1 ? [v] : list(v.passes)).slice(0, 200).map(passOf), added: Date.now(), imported: true };
      map.set(v.id, n); newV.push(n);
    }
    for (const { note, thing: t } of d.items) {
      const v = map.get(t.videoId), sub = smap.get(t.subjectId)?.id || null; if (!v || !Array.isArray(t.seen) || !t.seen.length) throw new Error('está dañado');
      const n = { id: uid(), videoId: v.id, subjectId: sub, status: ['confirmed', 'rejected'].includes(t.status) ? t.status : 'unchecked', own: str(t.own, 80), seen: t.seen.map(s => {
        const o = { t0: num(s.t0), t1: num(s.t1), n: num(s.n), thumb: pic(s.thumb) }; if (!s.crop) return o;
        const l = look(s); return { ...o, ...l, q: quality(l.score, l.box), path: list(s.path).slice(0, 1e5).map(p => { if (!Array.isArray(p) || p.length !== 5) throw new Error('está dañado'); return p.map(num); }) };
      }) };
      if (d.version === 1) { Object.assign(n, look(t)); upgrade(n); }
      if (!n.seen.some(s => s.crop)) throw new Error('está dañado');
      refresh(n);
      const same = things.find(x => x.videoId === v.id && x.t === n.t && x.label === n.label && iou(x.box, n.box) > .99);
      if (!same) newT.push(n); else if (sub && !same.subjectId) { oldT.push([same, sub]); }
      items.push({ id: (same || n).id, note: str(note, 600) });
    }
    const c = { id: uid(), name: str(d.name, 140) || 'Colección', about: str(d.about, 4000), items, created: Date.now() };
    oldT.forEach(([t, sub]) => { t.subjectId = sub; });
    await write(s => { newV.forEach(v => s('videos').put(v)); [...newT, ...oldT.map(([t]) => t)].forEach(t => s('things').put(t)); newS.forEach(x => s('subjects').put(x)); s('collections').put(c); });
    videos.push(...newV); things.push(...newT); subjects.push(...newS); collections.push(c); coll = c;
    review({ done: [], failed: [], imported: { name: c.name, n: items.length } });
  } catch (e) { msg(`No se pudo abrir este archivo de colección: ${e instanceof SyntaxError ? 'no es una colección de Videologue' : e.message}. No se añadió nada.`); }
}

// Contact sheets are drawn as A4 pages at 300 dots per inch, captions included, so that a picture
// cannot be separated from its source and time.
const PW = 2480, PH = 3508, MG = 130, GAP = 44;
function wrap(x, text, w, max) {
  const lines = []; let line = '';
  for (const word of String(text).split(/(?<=[\s/_-])/)) {
    let rest = word;
    if (line && x.measureText(line + rest).width > w) { lines.push(line); line = ''; }
    while (x.measureText(rest).width > w) { let n = rest.length - 1; while (n > 1 && x.measureText(rest.slice(0, n)).width > w) n--; lines.push(rest.slice(0, n)); rest = rest.slice(n); }
    line += rest;
  }
  if (line) lines.push(line);
  if (lines.length > max) { lines.length = max; lines[max - 1] = lines[max - 1].slice(0, -2) + '…'; }
  return lines.map(l => l.trimEnd());
}
async function sheetPages(c, o, only) {
  await document.fonts.ready; await Promise.all(['400 30px "Public Sans"', '700 30px "Public Sans"', '500 30px "Red Hat Mono"'].map(f => document.fonts.load(f)));
  const items = itemsOf(c), w = (PW - 2 * MG - GAP * (o.cols - 1)) / o.cols, ih = w * (o.pic === 'frame' ? .5625 : .85), fs = Math.max(24, 40 - o.cols * 2.5), lh = fs * 1.3;
  const sans = (b, s = fs) => `${b} ${s}px "Public Sans", sans-serif`, mono = `500 ${fs}px "Red Hat Mono", monospace`;
  const mx = document.createElement('canvas').getContext('2d');
  const cells = items.map(({ t, note }, k) => {
    const L = [], put = (font, text, max, color) => { mx.font = font; for (const l of wrap(mx, text, w, max)) L.push([font, l, color]); };
    put(sans(700), `${k + 1}. ${name(t)}`, 2, '#0f1720'); put(mono, timecode(t.t), 1, '#0f1720'); put(sans(400), vname(t), 3, '#4b5563');
    if (t.status !== 'unchecked' || t.lead || t.hand) put(sans(700, fs * .88), plainStatus(t), 2, t.status === 'confirmed' || (t.hand && !t.lead) ? '#0a7b5e' : '#9a5200');
    if (o.notes && note) put(sans(400), note, 5, '#0f1720');
    return { t, L, h: ih + 14 + L.length * lh };
  });
  const head = (x, n) => { let y = MG; if (!n) { x.fillStyle = '#0f1720'; x.font = sans(800, 72); for (const l of wrap(x, o.title, PW - 2 * MG, 2)) { y += 76; x.fillText(l, MG, y); } x.font = sans(400, 34); x.fillStyle = '#4b5563'; for (const l of c.about ? wrap(x, c.about.replace(/\s+/g, ' '), PW - 2 * MG, 4) : []) { y += 46; x.fillText(l, MG, y + 14); } y += 60; } return y; };
  // Lay the rows out over pages first, so each page can print "page 2 of 5".
  const rows = [], pages = [[]]; for (let i = 0; i < cells.length; i += o.cols) rows.push(cells.slice(i, i + o.cols));
  let y = head(mx, 0);
  for (const r of rows) { const h = Math.max(...r.map(q => q.h)); if (y + h > PH - MG - 110 && pages.at(-1).length) { pages.push([]); y = head(mx, 1); } pages.at(-1).push([y, r]); y += h + GAP; }
  const out = [];
  for (const [n, page] of pages.entries()) {
    if (only && n) break;
    const cv = document.createElement('canvas'); cv.width = PW; cv.height = PH; const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, PW, PH); x.imageSmoothingQuality = 'high'; head(x, n);
    for (const [top, r] of page) for (const [j, q] of r.entries()) {
      const X = MG + j * (w + GAP), b = await createImageBitmap(o.pic === 'frame' ? q.t.frame : q.t.crop), s = Math.min(w / b.width, ih / b.height), bw = b.width * s, bh = b.height * s, bx = X + (w - bw) / 2, by = top + (ih - bh) / 2;
      x.fillStyle = '#f4f5f7'; x.fillRect(X, top, w, ih); x.drawImage(b, bx, by, bw, bh); b.close();
      if (o.pic === 'frame') { const v = vid(q.t), [a, e, f, g] = q.t.box, R = [bx + a / v.w * bw, by + e / v.h * bh, (f - a) / v.w * bw, (g - e) / v.h * bh]; x.lineWidth = 9; x.strokeStyle = '#0f1720'; x.strokeRect(...R); x.lineWidth = 5; x.strokeStyle = '#ffe26a'; x.strokeRect(...R); }
      let ty = top + ih + 14; for (const [font, l, col] of q.L) { ty += lh; x.font = font; x.fillStyle = col; x.fillText(l, X, ty - lh * .25); }
    }
    x.fillStyle = '#cdd3db'; x.fillRect(MG, PH - MG - 78, PW - 2 * MG, 3); x.font = sans(400, 28); x.fillStyle = '#4b5563';
    x.fillText(`Videologue, ${stamp()}. ${CAVEAT}`, MG, PH - MG - 32, PW - 2 * MG); x.fillText(`Los tiempos se cuentan desde el inicio de cada archivo. Página ${n + 1} de ${pages.length}.`, MG, PH - MG + 8);
    out.push(cv);
  }
  return { out, total: pages.length };
}
const sheetOpts = () => { const f = $('#sheet-f').elements; return { title: f.title.value.trim() || coll.name, pic: f.pic.value, cols: +f.cols.value, notes: f.notes.checked }; };
let drawing = 0;
async function previewSheet() {
  const me = ++drawing, { out: [p], total } = await sheetPages(coll, sheetOpts(), true); if (me !== drawing) return;
  const c = $('#sheet-prev').getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(p, 0, 0, 1240, 1754);
  $('#sheet-n').textContent = `${plural(itemsOf(coll).length, 'imagen', 'imágenes')} en ${plural(total, 'página A4', 'páginas A4')}. ${total > 1 ? 'Estás viendo la primera página.' : ''}`;
}
function openSheet() { $('#sheet-f').elements.title.value = coll.name; $('#sheet-msg').textContent = ''; $('#sheet').showModal(); previewSheet(); }
async function sheetPng() {
  const o = sheetOpts(), { out } = await sheetPages(coll, o), png = (c) => new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('la página es demasiado grande para este navegador')), 'image/png'));
  if (out.length === 1) return download(await png(out[0]), safeName(o.title) + '.png');
  const f = []; for (const [i, c] of out.entries()) f.push([`${safeName(o.title)}-page-${String(i + 1).padStart(2, '0')}.png`, new Uint8Array(await (await png(c)).arrayBuffer())]);
  download(new Blob(zip(f), { type: 'application/zip' }), safeName(o.title) + '-contact-sheet.zip');
}
async function sheetHtml() {
  const o = sheetOpts(), figs = [];
  for (const [k, { t, note }] of itemsOf(coll).entries()) figs.push(`<figure><div class="p"><div class="i"><img src="${await dataUrl(o.pic === 'frame' ? t.frame : t.crop)}" alt="">${o.pic === 'frame' ? `<span style="${boxStyle(t)}"></span>` : ''}</div></div><figcaption><b>${k + 1}. ${esc(name(t))}</b><code>${timecode(t.t)}</code>${esc(vname(t))}${t.status !== 'unchecked' || t.lead || t.hand ? `<em>${esc(plainStatus(t))}</em>` : ''}${o.notes && note ? `<p>${esc(note)}</p>` : ''}</figcaption></figure>`);
  download(new Blob([`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(o.title)}</title><style>@page{size:A4;margin:12mm}body{font:12px/1.4 system-ui,sans-serif;color:#0f1720;margin:24px auto;max-width:1100px;padding:0 16px}h1{font-size:26px;margin:0 0 6px}.g{display:grid;grid-template-columns:repeat(${o.cols},minmax(0,1fr));gap:14px;margin-top:18px}figure{margin:0;break-inside:avoid}.p{background:#f4f5f7;aspect-ratio:${o.pic === 'frame' ? '16/9' : '1/.85'};display:grid;place-items:center;overflow:hidden}.i{position:relative;max-height:100%}img{display:block;max-width:100%;max-height:${o.pic === 'frame' ? '100%' : `${Math.round(900 / o.cols * .85)}px`}}.i span{position:absolute;border:2px solid #ffe26a;outline:1px solid #0f1720}figcaption{margin-top:5px;overflow-wrap:anywhere;color:#4b5563}figcaption b,figcaption code,figcaption em{display:block;color:#0f1720}figcaption em{font-style:normal;font-weight:700;color:#9a5200}figcaption p{margin:3px 0 0;color:#0f1720}footer{margin-top:22px;border-top:1px solid #cdd3db;padding-top:8px;color:#4b5563}@media print{body{margin:0;padding:0;max-width:none}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}}</style></head><body><h1>${esc(o.title)}</h1>${coll.about ? `<p>${esc(coll.about)}</p>` : ''}<div class="g">${figs.join('')}</div><footer>Hecho con Videologue el ${stamp()}. ${CAVEAT} Los tiempos se cuentan desde el inicio de cada archivo.</footer></body></html>`], { type: 'text/html' }), safeName(o.title) + '-contact-sheet.html');
}

// ---------------------------------------------------------------- wiring
async function dropped(dt) {
  const entries = [...dt.items].map(i => i.webkitGetAsEntry?.()).filter(Boolean), out = [];
  if (!entries.length) return [...dt.files];
  const walk = async (en, path) => {
    if (en.isFile) out.push(await new Promise((r, j) => en.file(f => { if (path) Object.defineProperty(f, 'webkitRelativePath', { value: path + f.name }); r(f); }, j)));
    else { const rd = en.createReader(); let b; do { b = await new Promise((r, j) => rd.readEntries(r, j)); for (const c of b) await walk(c, path + en.name + '/'); } while (b.length); }
  };
  for (const en of entries) await walk(en, '');
  return out;
}
const on = (s, ev, fn) => $(s).addEventListener(ev, fn);
const hit = (e, sel) => e.target.closest(sel), idOf = (e) => hit(e, '[data-id]')?.dataset.id;

$('#look-groups').innerHTML = Object.entries({ ...GROUPS, other: ['Todo lo demás', ''] }).map(([k, [title, l]]) => `<label class="pick"><input type="checkbox" value="${k}" ${['people', 'vehicles', 'street', 'carried'].includes(k) ? 'checked' : ''}><strong>${title}</strong>${k === 'people' ? '' : `<span class="hint">${k === 'other' ? 'Añade muebles, comida, equipo deportivo, ropa y unas 200 cosas cotidianas más, lo que suele dar una lista muy larga.' : `Por ejemplo, ${{ vehicles: 'autos, camionetas, camiones pesados, ambulancias, helicópteros y barcos', street: 'banderas, señales de tráfico, carpas, barriles y cámaras de vigilancia', carried: 'cascos, mascarillas, mochilas, teléfonos, cámaras, megáfonos y cuchillos', animals: 'perros, caballos, burros y camellos' }[k]}.`}</span>`}</label>`).join('');
// The choices sit below the drop area, so say above it what the next search will look for.
const lookSum = () => {
  const f = $('#look').elements, on = $$('#look-groups input:checked').map(i => i.closest('.pick').querySelector('strong').textContent.toLowerCase());
  if (f.faces.checked) on.push('rostros'); if (f.described.checked) on.push('lo que describas'); if (f.gun.checked) on.push('posibles armas de fuego'); if (f.war.checked) on.push('armas y posibles víctimas (modelo débil)');
  $('#look-sum').textContent = on.length ? `Buscará ${new Intl.ListFormat('es').format(on)}.` : 'No buscará en los videos; añades las cosas a mano.';
};
$('#look').addEventListener('change', lookSum); lookSum();
$('#look-go').onclick = () => { const l = $('#look'); l.scrollIntoView({ block: 'start' }); l.querySelector('input').focus({ preventScroll: true }); };
on('#look', 'submit', e => e.preventDefault());
on('#look', 'input', () => { const f = $('#look').elements; $('#o-min').textContent = (+f.min.value).toFixed(2); $('#o-same').textContent = (+f.same.value).toFixed(2); $('#phrases-f').hidden = !f.described.checked; });
on('#brand', 'click', () => { if (!busy) show('import'); });
on('#pick', 'click', () => $('#file').click()); on('#pick-dir', 'click', () => $('#dir').click()); on('#hdr-add', 'click', () => { again = []; show('import'); });
for (const i of ['#file', '#dir']) on(i, 'change', e => { ingest(e.target.files); e.target.value = ''; });
on('#again-go', 'click', searchAgain); on('#again-no', 'click', () => { again = []; videos.length ? work('things') : show('import'); });
on('#conn', 'change', e => { const f = e.target.files[0]; e.target.value = ''; connect(f); }); on('#conn', 'cancel', () => { connWanted = null; });
on('#stop', 'click', () => { stopAsked = true; $('#stop').disabled = true; });
on('#import-btn', 'click', () => $('#import-file').click());
on('#import-file', 'change', e => { if (e.target.files[0]) importFile(e.target.files[0]); e.target.value = ''; });
for (const b of $$('#views button')) b.addEventListener('click', () => { like = null; work(b.dataset.view); });
for (const s of ['#f-video', '#f-status', '#f-sort']) on(s, 'change', () => { shown = PAGE; like = s === '#f-sort' ? null : like; renderThings(); });
on('#f-labels', 'change', e => { const l = e.target.value, focus = l; e.target.checked ? hidden.delete(l) : hidden.add(l); renderThings(); $$('#f-labels input').find(i => i.value === focus)?.focus(); });
on('#f-all', 'click', () => { hidden.clear(); renderThings(); }); on('#f-none', 'click', () => { things.forEach(t => hidden.add(nameKey(t))); renderThings(); });
on('#t-more', 'click', () => { shown += PAGE; renderThings(); });
on('#vids', 'click', e => { const b = hit(e, '[data-rm]'), a = hit(e, '[data-again]')?.dataset.again; if (b) remove(b.dataset.rm); if (a && !busy) needFile(videos.find(v => v.id === a), () => startAgain([a])); });
on('#t-mark', 'click', () => openMark($('#f-video').value)); on('#wipe', 'click', wipe);
on('#t-grid', 'click', e => { if (hit(e, '[data-open]')) openThing(idOf(e)); });
on('#t-grid', 'change', e => { const id = idOf(e); e.target.checked ? chosen.add(id) : chosen.delete(id); hit(e, '.tile').classList.toggle('sel', e.target.checked); renderPicked(); });
on('#picked', 'click', async e => {
  const a = hit(e, '[data-act]')?.dataset.act, ids = order.filter(i => chosen.has(i)).concat([...chosen].filter(i => !order.includes(i))); if (!a) return;
  if (a === 'add') { const c = addTo($('#p-to').value, ids); if (!c) return; chosen.clear(); renderThings(); $('#picked').insertAdjacentHTML('afterbegin', `<b role="status">Añadido a "${esc(c.name)}".</b>`); return; }
  if (a === 'subject') { const s = toSubject($('#p-sub').value, ids); if (!s) return; if (like?.subject === s.id) ids.forEach(i => like.skip.add(i)); chosen.clear(); renderThings(); $('#picked').insertAdjacentHTML('afterbegin', `<b role="status">Ahora forma parte de "${esc(s.name)}".</b>`); return; }
  if (a === 'merge') { if (!await merge(ids)) return; chosen.clear(); renderThings(); $('#picked').insertAdjacentHTML('afterbegin', '<b role="status">Fusionado en una entrada.</b>'); return; }
  if (a === 'all') order.forEach(i => chosen.add(i)); else { if (a !== 'none') await mark(ids, a); chosen.clear(); }
  renderThings();
});
on('#dlg-b', 'click', e => {
  const a = hit(e, '[data-d]')?.dataset.d, n = hit(e, '[data-seen]')?.dataset.seen, x = hit(e, '[data-split]')?.dataset.split;
  if (a) dlgAct(a);
  if (n) { openThing(current, +n); $(`#dlg-b [data-seen="${n}"]`)?.focus(); }
  if (x && split(byId(current), +x)) { openThing(current); $('#d-msg').textContent = 'Esa aparición es ahora una entrada propia, que nadie ha revisado todavía.'; $('#dlg-b [data-seen]')?.focus(); }
});
on('#dlg-b', 'change', e => { if (e.target.id === 'd-own') { const t = byId(current); t.own = e.target.value.trim(); $('#dlg-t').textContent = name(t); save('things', t); }
  if (e.target.id === 'd-sub') { const t = byId(current); if (e.target.value) { const s = toSubject(e.target.value, [t.id]); if (s) $('#d-msg').textContent = `Ahora pertenece a "${s.name}".`; } else { t.subjectId = null; save('things', t); } e.target.innerHTML = subjOptions(t.subjectId, true); } });
on('#mark-draw', 'pointerdown', markDraw);
on('#mark-pp', 'click', () => { const v = mk.el; if (v) v.paused ? v.play().catch(() => { }) : v.pause(); });
on('#mark-at', 'input', e => { if (mk.el) { mk.el.pause(); mk.el.currentTime = +e.target.value; } });
on('#mark', 'click', e => {
  const b = hit(e, '[data-step]')?.dataset.step, a = hit(e, '[data-m]')?.dataset.m, el = mk.el;
  if (b && el) { el.pause(); el.currentTime = Math.min(el.duration, Math.max(0, el.currentTime + +b)); }
  if (a === 'whole' && el?.readyState >= 2 && !el.seeking) { el.pause(); markShot([0, 0, el.videoWidth, el.videoHeight]); }
  if (a === 'from' && el) { if (el.currentTime <= mk.shot.t) { mk.from = el.currentTime; markState(); } else $('#mark-msg').textContent = 'El inicio tiene que ser anterior a la imagen que marcaste.'; }
  if (a === 'to' && el) { if (el.currentTime >= mk.shot.t) { mk.to = el.currentTime; markState(); } else $('#mark-msg').textContent = 'El final tiene que ser posterior a la imagen que marcaste.'; }
  if (a === 'file') { const v = mk.v; needFile(v, () => { if ($('#mark').open && mk.v === v) markVideo(v); }); }
});
on('#mark-f', 'change', e => { if (e.target.name === 'video') markVideo(videos.find(v => v.id === e.target.value)); });
on('#mark-f', 'submit', e => { e.preventDefault(); markSave(); });
on('#mark', 'close', () => { dropMarkVideo(); markClear(); if (!$('#scr-work').hidden) draw(); });
on('#s-new', 'click', () => { if (toSubject('new', [])) renderSubjects(); });
for (const s of ['#slist', '#sview']) on(s, 'click', e => {
  const b = hit(e, '[data-s]'), a = hit(e, '[data-s-act]')?.dataset.sAct, g = hit(e, '[data-go]'), out = hit(e, '[data-s-out]');
  if (b) { subj = subjects.find(x => x.id === b.dataset.s); renderSubjects(); } else if (a) subjAct(a); else if (g) openThing(g.dataset.go, +g.dataset.n);
  else if (out) { const t = byId(idOf(e)); t.subjectId = null; save('things', t); renderSubjects(); } else if (hit(e, '[data-open]')) openThing(idOf(e));
});
on('#sview', 'change', e => {
  const k = { 's-name': 'name', 's-kind': 'kind', 's-about': 'about' }[e.target.id]; if (!k) return;
  subj[k] = k === 'name' ? e.target.value.trim() || subj.name : e.target.value; save('subjects', subj); if (k === 'name') $('#slist [aria-current=true] b').textContent = subj.name;
});
on('#dlg-prev', 'click', () => openThing(order[order.indexOf(current) - 1])); on('#dlg-next', 'click', () => openThing(order[order.indexOf(current) + 1]));
on('#dlg', 'close', () => { $('#dlg-b').innerHTML = ''; if (!$('#scr-work').hidden) { draw(); $(`[data-id="${current}"] [data-open]`)?.focus({ preventScroll: true }); } });
for (const b of $$('[data-close]')) b.addEventListener('click', () => b.closest('dialog').close());
on('#c-new', 'click', () => { if (addTo('new', [])) renderCollections(); });
on('#clist', 'click', e => { const b = hit(e, '[data-c]'); if (b) { coll = collections.find(c => c.id === b.dataset.c); renderCollections(); } });
on('#cview', 'click', e => {
  const a = hit(e, '[data-c-act]')?.dataset.cAct; if (a) return collAct(a);
  if (hit(e, '[data-open]')) return openThing(idOf(e));
  const m = hit(e, '[data-mv]')?.dataset.mv; if (m == null) return;
  const i = coll.items.findIndex(x => x.id === idOf(e)), [x] = coll.items.splice(i, 1); if (m !== '0') coll.items.splice(i + +m, 0, x);
  save('collections', coll); renderCollections(); $(`#cview [data-id="${x.id}"] [data-mv="${m}"]`)?.focus();
});
on('#cview', 'change', e => {
  const v = e.target.value; if (e.target.id === 'c-name') coll.name = v.trim() || coll.name; else if (e.target.id === 'c-about') coll.about = v; else if (e.target.matches('[data-note]')) coll.items.find(x => x.id === idOf(e)).note = v; else return;
  save('collections', coll); if (e.target.id === 'c-name') $('#clist [aria-current=true] b').textContent = coll.name;
});
on('#sheet-f', 'input', previewSheet);
const sheetGo = async (fn) => { const m = $('#sheet-msg'); m.textContent = 'Preparando la hoja de contactos.'; try { await fn(); m.textContent = 'La hoja de contactos está en tus descargas.'; } catch (e) { m.textContent = `No se pudo crear la hoja de contactos: ${e.message}`; } };
on('#sheet-f', 'submit', e => { e.preventDefault(); sheetGo(sheetPng); }); on('#sheet-html', 'click', () => sheetGo(sheetHtml));
let depth = 0; const over = (v) => { depth = v; document.body.classList.toggle('dragging', v > 0); };
addEventListener('dragenter', e => { if (e.dataTransfer.types.includes('Files')) over(depth + 1); }); addEventListener('dragleave', () => over(Math.max(0, depth - 1)));
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', async e => { e.preventDefault(); over(0); if (!$$('dialog').some(d => d.open)) ingest(await dropped(e.dataTransfer)); });
addEventListener('beforeunload', e => { if (busy) e.preventDefault(); });

await load(); show('import'); await pickDevice();
if (LEARN) window.kitLearn = { brought, all: () => things.map(t => ({ ...t, film: vname(t) })) }; // for the steps and for tests/record.cjs
