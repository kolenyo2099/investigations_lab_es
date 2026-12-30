import { addTo, dilate, countAreas, isReady, nextSample, unlike } from "./masks.js";

/* How it fits together
   `scan` is a hidden video that is stepped through a few pictures a second. Each picture is captured once,
   the people are found in that same capture, and both are kept in `samples`.
   `video` is a second hidden copy that plays at its own speed. The canvas only ever shows black, or a picture of that
   video drawn together with the covers of all the checked pictures around it, or, where the picture has changed too
   much since the last check, the nearest checked picture. Without those checked pictures nothing is drawn. */

const $ = (s) => document.querySelector(s);
// The step-by-step example shows what the models found in its own film. Everywhere else the models themselves run.
const LEARN = new URLSearchParams(location.search).has("learn");
const M = await import(LEARN ? "./example.js" : "./models.js"), { load, findPeople, isCovered } = M;
const video = $("#src"), scan = $("#scan"), out = $("#out"), outCtx = out.getContext("2d");
const MAX_SIDE = 1280; // longest side of the pictures that are kept for viewing
const BUFFER_S = 5; // after catching up, wait until this many seconds are covered
/* After about half a minute, Safari's engine still reports every seek as finished but hands over the same old picture
   (seen in macOS 26.7), so a viewer would miss what happens. Every browser on an iPhone or iPad uses that engine too. */
const STALE = navigator.vendor.startsWith("Apple") && !LEARN; // the film of the example is short, and nobody is hurt in it
const SAME = 14; // how much a picture may differ from the checked ones around it, 0 to 255, before they no longer speak for it
const HOLD_S = 0.25; // covers stay for this long before and after, in case the models miss someone for a moment

const SIZE_MB = { hurt: 262, most: 225 }; // what each way of covering downloads, with the detector that both use
let modelState = "loading", modelErr = "", arrived = 0;
let file = null, meta = null; // meta: { w, h, dur } or { error }
let samples = [], fps = 4;
let gen = 0, queue = Promise.resolve(), scanErr = "";
let msPer = 0, done = 0;
let wantPlay = false, drawnT = -1, unchecked = -1, held = 0, dirty = true, onScreen = null;

const downloading = () => arrived ? `Preparando los modelos: ${Math.round(arrived)} de unos ${SIZE_MB[who()]} MB.` : "Preparando los modelos.";
const status = (msg, live = "polite") => { const el = $("#status"); el.ariaLive = live; el.textContent = msg; }; // "off": screen readers stay quiet
const fmtTime = (s) => {
  if (!Number.isFinite(s)) return "0:00";
  const m = Math.floor(s / 60), r = String(Math.floor(s % 60)).padStart(2, "0");
  return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}:${r}` : `${m}:${r}`;
};
const roughly = (s) => (s < 50 ? `unos ${Math.max(5, Math.ceil(s / 5) * 5)} segundos` : s < 90 ? "un minuto, aproximadamente" : `unos ${Math.round(s / 60)} minutos`);
// The size of the kept pictures, and of the screen from the start, so that nothing jumps when the first one is ready.
const shownSize = () => { const sc = Math.min(1, MAX_SIDE / Math.max(meta.w, meta.h)); return [Math.round(meta.w * sc), Math.round(meta.h * sc)]; };
const sampleAt = (t) => Math.min(samples.length - 1, Math.floor(t * fps + 1e-6));
const who = () => $("#who input:checked").value; // "hurt" covers only people who look hurt or dead, "most" covers by posture
const turn = (f) => (queue = queue.then(f, f)); // loading and preparing take turns: they share the graphics card and the `scan` video
const hold = () => Math.max(1, Math.ceil(HOLD_S * fps));
const canWatch = () => modelState === "ready" && meta?.w > 0 && !scanErr;

/* ─── Preparing the video ─── */
function seekTo(v, t) {
  return new Promise((ok, bad) => {
    const timer = setTimeout(() => end(bad, new Error("el navegador no pudo leer esta parte del video")), 20000);
    const onSeeked = () => end(ok), onError = () => end(bad, new Error("el navegador no pudo leer el video"));
    const end = (f, x) => { clearTimeout(timer); v.removeEventListener("seeked", onSeeked); v.removeEventListener("error", onError); f(x); };
    v.addEventListener("seeked", onSeeked); v.addEventListener("error", onError);
    v.currentTime = t;
  });
}

// Forget everything and prepare the video again. Called for a new file and whenever a detection option changes.
function restart() {
  const g = ++gen;
  samples = []; sheets.clear(); done = 0; msPer = 0; scanErr = ""; wantPlay = false;
  video.pause();
  blank();
  if (modelState === "ready" && meta?.w) {
    fps = Number($("#fps").value);
    samples = new Array(Math.max(1, Math.floor(meta.dur * fps))).fill(null);
    turn(() => prepare(g));
  }
  render();
}

async function prepare(g) {
  const opts = { who: who(), threshold: Number($("#th").value), trace: !!$("#trace").value, fps, file };
  const shot = new OffscreenCanvas(...shownSize()), ctx = shot.getContext("2d");
  try {
    for (let k; g === gen && (k = nextSample(samples, sampleAt(video.currentTime) - hold())) >= 0;) {
      const t0 = performance.now();
      await seekTo(scan, k / fps);
      if (g !== gen) return;
      ctx.drawImage(scan, 0, 0, shot.width, shot.height); // captured once; the covers are computed from this capture
      const [found, picture] = await Promise.all([findPeople(shot, { ...opts, k }), shot.convertToBlob({ type: "image/jpeg", quality: 0.9 })]);
      if (g !== gen) return;
      samples[k] = { picture, glance: glance(shot), ...found };
      done += 1;
      const ms = performance.now() - t0;
      if (done > 1) msPer = msPer ? msPer * 0.9 + ms * 0.1 : ms; // the first one includes the warm-up
      render();
    }
  } catch (err) {
    if (g !== gen) return;
    console.error(err);
    gen += 1; wantPlay = false; samples = [];
    scanErr = err.message || String(err);
    video.pause();
    blank();
    render();
  }
}

/* ─── Drawing ─── */
function blank() {
  if (meta?.w) [out.width, out.height] = shownSize();
  outCtx.filter = "none";
  outCtx.fillStyle = "#000";
  outCtx.fillRect(0, 0, out.width, out.height);
  $("#veil").hidden = false;
  drawnT = -1; unchecked = -1; onScreen = null; dirty = true;
}

// What can change while watching: how careful to be with hurt people, or which postures stay covered.
const choices = () => ({ care: $("#care input:checked").value, unticked: new Set([...$("#poses").querySelectorAll("input:not(:checked)")].map((c) => c.value)) });

// The covers of checked picture i, ready to be drawn. A few are kept, because each one is used for many pictures of the video.
const sheets = new Map();
function sheet(i) {
  let s = sheets.get(i);
  if (s) return s;
  const { w, h, people } = samples[i], now = choices(), mask = new Uint8Array(w * h), those = people.filter((p) => isCovered(p, now));
  for (const p of those) addTo(mask, p.shape, w);
  const grown = dilate(mask, w, h, Math.max(3, Math.round(0.024 * Math.min(w, h)))), canvas = new OffscreenCanvas(w, h), ctx = canvas.getContext("2d"), id = ctx.createImageData(w, h);
  for (let p = 0; p < grown.length; p++) if (grown[p]) id.data[p * 4 + 3] = 255; // solid black
  ctx.putImageData(id, 0, 0);
  s = { canvas, found: people.length, covered: those.length, areas: countAreas(grown, w) };
  sheets.set(i, s);
  if (sheets.size > 24) sheets.delete(sheets.keys().next().value);
  return s;
}

// One picture and its covers go onto the canvas in the same step, so the browser can never show the first without the second.
function paint(source, from, to) {
  const covers = [];
  for (let i = Math.max(0, from); i <= Math.min(samples.length - 1, to); i++) covers.push(sheet(i));
  const filters = [];
  if ($("#gray").checked) filters.push("grayscale(1)");
  if ($("#blurAll").checked) filters.push(`blur(${Math.max(8, Math.round(out.width / 40))}px)`);
  // A browser that cannot blur inside a canvas would ignore the filter and show a sharp picture, so there the whole canvas is blurred.
  out.style.filter = "filter" in CanvasRenderingContext2D.prototype ? "" : filters.join(" ");
  outCtx.fillStyle = "#000";
  outCtx.fillRect(0, 0, out.width, out.height);
  outCtx.filter = filters.join(" ") || "none";
  outCtx.drawImage(source, 0, 0, out.width, out.height);
  outCtx.filter = "none";
  for (const c of covers) outCtx.drawImage(c.canvas, 0, 0, out.width, out.height);
  $("#veil").hidden = true;
}

// A very small grey copy of a picture, to tell whether two pictures show the same scene.
const tiny = new OffscreenCanvas(24, 24).getContext("2d", { willReadFrequently: true });
function glance(source) {
  tiny.drawImage(source, 0, 0, 24, 24);
  const d = tiny.getImageData(0, 0, 24, 24).data, g = new Uint8Array(576);
  for (let i = 0; i < 576; i++) g[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8;
  return g;
}

/* Every picture of the video is shown, not only the checked ones. A picture in between is drawn with the covers of the
   checked pictures on both sides of it and of their neighbours. If it looks like neither side, for example after a cut,
   nobody has checked what is in it: then the nearest checked picture is shown instead. */
function draw(t, k) {
  if (dirty) unchecked = -1; // draw it again, with the options of now
  dirty = false; drawnT = t;
  const next = Math.min(samples.length - 1, k + 1), seen = glance(video);
  if (Math.min(unlike(seen, samples[k].glance), unlike(seen, samples[next].glance)) <= SAME) {
    paint(video, k - hold(), k + 1 + hold());
    unchecked = -1;
  } else {
    const near = t * fps - k < 0.5 ? k : next;
    held += 1;
    if (unchecked !== near) still(near);
  }
  const s = sheet(k);
  if (onScreen !== s) { onScreen = s; renderHeadline(); }
}
async function still(i) {
  unchecked = i;
  const g = gen;
  try {
    const bmp = await createImageBitmap(samples[i].picture);
    if (g === gen && unchecked === i && !video.seeking) paint(bmp, i - hold(), i + hold());
    bmp.close();
  } catch (err) { if (g === gen) stop(err); }
}
function stop(err) {
  console.error(err);
  wantPlay = false; video.pause(); blank();
  status(`No se pudo cubrir esta imagen, así que sigue oculta: ${err.message}`);
}

// The checked pictures that are needed around picture k before anything there may be shown.
const ready1 = (k) => isReady(samples, k, hold() + 1);
// Playing starts once the video can probably run to its end without waiting for the models. Crowded parts take longer than the average
// so far, hence the margin. If it does catch up, the last covered picture stays until enough is ready again.
function runsThrough(k) {
  for (let i = k; i < Math.min(samples.length, k + BUFFER_S * fps); i++) if (!ready1(i)) return false;
  let left = 0;
  for (let i = k; i < samples.length; i++) if (!samples[i]) left++;
  return left * msPer * 1.6 <= ((samples.length - k) / fps) * 1000;
}

function loop() {
  requestAnimationFrame(loop);
  if (!samples.length || $("#scr-work").hidden || video.seeking || video.readyState < 2) return;
  const t = video.currentTime, k = sampleAt(t);
  if (ready1(k)) {
    try { if (t !== drawnT || dirty) draw(t, k); } catch (err) { stop(err); return; }
    if (wantPlay && video.paused && !video.ended && runsThrough(k)) video.play().catch((e) => { wantPlay = false; render(); status(`No se pudo reproducir el video: ${e.message}`); });
  } else {
    if (!video.paused) video.pause(); // the last covered picture stays up while we wait
    $("#veil").hidden = false;
  }
}
requestAnimationFrame(loop);

/* ─── Screens ─── */
function show(name) {
  for (const s of ["in", "check", "work"]) $(`#scr-${s}`).hidden = s !== name;
  $("#nav").hidden = !file;
  for (const b of $("#nav").querySelectorAll("button")) b.classList.toggle("on", b.dataset.go === name);
  $(`#scr-${name} .live-slot`)?.append($("#care"), $("#poses")); // the same choices follow you from Check to Watch
  if (name !== "work") { wantPlay = false; video.pause(); }
  render();
}
$("#nav").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b && !b.disabled) show(b.dataset.go); });
$("#brand").addEventListener("click", () => show("in"));
$("#watchBtn").addEventListener("click", () => show("work"));
$("#changeWho").addEventListener("click", () => show("check"));

function render() {
  for (const b of $("#nav").querySelectorAll("button")) if (b.dataset.go === "work") b.disabled = !canWatch();
  renderCheck();
  renderHeadline();
  $("#play").textContent = wantPlay ? "Pausar" : "Reproducir";
  $("#prog").value = samples.length ? done / samples.length : 0;
  $("#progText").textContent = progress();
}

function progress() {
  if (!samples.length) return "";
  if (done === samples.length) return "Todo el video está listo para mirar.";
  return `${Math.floor((100 * done) / samples.length)} % del video está listo` +
    (msPer ? `, y el resto debería tardar ${roughly(((samples.length - done) * msPer) / 1000)}.` : ".") +
    " Ya puedes pulsar Reproducir. El video empezará solo en cuanto pueda llegar hasta el final sin detenerse.";
}

/* ─── 1. Bring in ─── */
function impError(msg) { const el = $("#impMsg"); el.textContent = msg; el.hidden = !msg; }

function openFile(f) {
  if (STALE) return; // the reason is already on the screen
  if (!f.type.startsWith("video/") && !/\.(mp4|m4v|mov|webm|mkv|ogv|avi)$/i.test(f.name)) {
    impError(`${f.name} no parece un video. Elige un archivo MP4, MOV o WebM.`);
    return;
  }
  if (!notesSaved && notes.length && !confirm("No has guardado las notas del último video. ¿Abrir otro y perderlas?")) return;
  impError("");
  file = f; notes = []; notesSaved = true; renderNotes(); meta = null;
  restart();
  if (video.src) URL.revokeObjectURL(video.src);
  video.src = scan.src = URL.createObjectURL(f);
  $("#dsName").textContent = f.name;
  show("check");
}

$("#pick").addEventListener("click", () => $("#file").click());
$("#file").addEventListener("change", (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) openFile(f); });
addEventListener("dragover", (e) => { e.preventDefault(); $("#drop").classList.add("over"); });
addEventListener("dragleave", () => $("#drop").classList.remove("over"));
addEventListener("drop", (e) => {
  e.preventDefault();
  $("#drop").classList.remove("over");
  const f = e.dataTransfer?.files[0];
  if (f) openFile(f);
});

scan.addEventListener("loadedmetadata", () => {
  meta = Number.isFinite(scan.duration) ? { w: scan.videoWidth, h: scan.videoHeight, dur: scan.duration } : { error: "length" };
  if (meta.w) $("#seek").max = meta.dur;
  showTime();
  restart();
});
scan.addEventListener("error", () => { if (file) { meta = { error: "play" }; restart(); } });

/* ─── Notes on moments ─── */
let notes = [], notesSaved = true; // { t, text }
function renderNotes() {
  $("#notesCard").hidden = !notes.length;
  $("#notes").replaceChildren(...notes.map((n) => {
    const li = document.createElement("li"), go = document.createElement("button"), text = document.createElement("span"), del = document.createElement("button");
    li.style.cssText = "display:grid;grid-template-columns:70px minmax(0,1fr) auto;gap:10px;padding:8px 14px;border-top:1px solid var(--line)";
    go.type = del.type = "button"; go.className = del.className = "lnk"; go.textContent = fmtTime(n.t); go.title = "Ir a este momento"; del.textContent = "Eliminar"; text.textContent = n.text; text.style.overflowWrap = "anywhere";
    go.onclick = () => { wantPlay = false; video.pause(); blank(); video.currentTime = n.t; render(); };
    del.onclick = () => { notes = notes.filter((x) => x !== n); renderNotes(); };
    li.append(go, text, del); return li;
  }));
}
$("#noteForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const text = $("#noteText").value.trim(); if (!text || !file) return;
  notes.push({ t: video.currentTime, text }); notes.sort((a, b) => a.t - b.t); notesSaved = false;
  $("#noteText").value = ""; renderNotes(); status(`Nota añadida en ${fmtTime(video.currentTime)}.`);
});
$("#notesCsv").addEventListener("click", () => {
  const cell = (v) => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + [["Video", "Tiempo", "Segundos", "Nota"], ...notes.map((n) => [file.name, fmtTime(n.t), n.t.toFixed(2), n.text])].map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
  a.download = "video-notes.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); notesSaved = true;
});
addEventListener("beforeunload", (e) => { if (!notesSaved && notes.length) e.preventDefault(); });
// What the kit's "Save to case" button offers. No picture goes along: the point of this tool is not to show it.
window.kitCase = {
  offer() { if (notes.length) notesSaved = true; return notes.map((n) => ({ key: `censorama:${file.name}:${file.size}:${n.t.toFixed(2)}:${n.text}`, title: n.text, kind: "moment", at: { t0: n.t, t1: n.t }, source: { file } })); },
  file: () => file
};

/* ─── 2. Check ─── */
function renderCheck() {
  const hurt = who() === "hurt";
  for (const m of $("#who").querySelectorAll(".mode")) m.classList.toggle("on", m.firstElementChild.checked);
  $("#poses").hidden = $("#mostOpts").hidden = hurt;
  $("#care").hidden = !hurt;
  $("#whoText").textContent = hurt ? "Solo se cubre a quienes parezcan heridos o muertos; los demás siguen visibles."
    : "Se cubre a todos, salvo a quienes estén en las posturas que desmarques aquí.";
  if (!file) return;
  $("#ckTitle").textContent = file.name;
  const list = [], ck = (cls, text) => list.push([cls, text]);
  if (meta?.error === "length") ck("bad", "Este video no indica cuánto dura, así que no se puede preparar. Convertirlo a MP4 (H.264) y abrirlo de nuevo debería ayudar.");
  else if (meta?.error || meta?.w === 0) ck("bad", "Este navegador no puede reproducir el archivo, o no tiene imagen. Convertirlo a MP4 (H.264) y abrirlo de nuevo debería ayudar.");
  else if (!meta) ck("warn", "Leyendo el video.");
  else {
    const small = meta.h < 300;
    ck(small ? "warn" : "ok", `El video dura ${fmtTime(meta.dur)} y su imagen es de ${meta.w} × ${meta.h} píxeles.` +
      (small ? " A este tamaño las personas se ven pequeñas, y esas son las que los modelos pasan por alto con más frecuencia." : ""));
  }
  if (modelState === "error") ck("bad", `No se pudieron cargar los modelos (${modelErr}). Recarga la página para intentarlo de nuevo.`);
  else if (modelState === "loading") ck("warn", `${downloading()} La primera vez que los usas, esto tarda un poco.`);
  else if (LEARN) ck("ok", "Este ejemplo muestra lo que los modelos encontraron en esta película. Con tu propio video, se ejecutan en tu dispositivo.");
  else if (M.device === "webgpu") ck("ok", "Los modelos están listos y se ejecutan en tu tarjeta gráfica.");
  else ck("warn", "Los modelos están listos, pero este navegador no puede usar tu tarjeta gráfica, así que preparar el video será muy lento. Con una versión reciente de Chrome o Edge debería ser mucho más rápido.");
  if (scanErr) ck("bad", `La preparación del video se detuvo, así que no se muestra nada: ${scanErr}. Si cambias una opción o abres el video de nuevo, volverá a empezar.`);
  else if (samples.length) ck(done === samples.length ? "ok" : "warn", progress());
  $("#checks").replaceChildren(...list.map(([cls, text]) => {
    const li = document.createElement("li"), ic = document.createElement("span"), tx = document.createElement("span");
    li.className = `ck ${cls}`; ic.className = "ic"; ic.setAttribute("aria-hidden", "true");
    ic.textContent = { ok: "✓", warn: "!", bad: "×" }[cls]; tx.textContent = text;
    li.append(ic, tx);
    return li;
  }));
  $("#watchBtn").disabled = !canWatch();
  $("#watchHint").textContent = canWatch() ? "El video se abre en pausa y difuminado, para que empieces cuando sientas que puedes."
    : modelState === "loading" ? "Los modelos se están preparando." : "Primero revisa las notas sobre tu video.";
}
for (const id of ["fps", "trace", "th"]) $(`#${id}`).addEventListener("change", restart);
$("#who").addEventListener("change", ready);
$("#th").addEventListener("input", (e) => { $("#thV").textContent = Number(e.target.value).toFixed(2); });

/* ─── 3. Watch ─── */
function renderHeadline() {
  const el = $("#headline");
  if (scanErr) { el.textContent = `La preparación del video se detuvo, así que no se muestra nada: ${scanErr}.`; return; }
  if (!onScreen) { el.textContent = "La pantalla permanece oscura hasta que las personas de esta parte del video estén cubiertas."; return; }
  const { found, covered, areas } = onScreen, b = document.createElement("b");
  if (who() === "hurt") { // counts what is on the screen, because the models often mark one person more than once
    b.textContent = areas;
    if (areas) el.replaceChildren(b, ` ${areas === 1 ? "zona está cubierta" : "zonas están cubiertas"} en esta imagen porque puede que haya alguien herido.`);
    else el.textContent = "Los modelos no vieron a nadie herido en esta imagen.";
    return;
  }
  b.textContent = covered;
  el.replaceChildren(b, found === covered
    ? ` ${covered === 1 ? "persona está cubierta" : "personas están cubiertas"} en esta imagen.`
    : ` de las ${found} personas encontradas en esta imagen ${covered === 1 ? "está cubierta" : "están cubiertas"}, y las demás parecen estar en una postura que decidiste dejar visible.`);
}

$("#play").addEventListener("click", () => {
  wantPlay = !wantPlay;
  if (!wantPlay) video.pause();
  else if (video.ended) { blank(); video.currentTime = 0; }
  render();
});
video.addEventListener("ended", () => { wantPlay = false; render(); });
const showTime = () => {
  $("#seek").value = video.currentTime;
  $("#time").textContent = `${fmtTime(video.currentTime)} / ${fmtTime(meta?.dur)}`;
};
video.addEventListener("timeupdate", showTime);
video.addEventListener("loadedmetadata", showTime);
$("#seek").addEventListener("input", (e) => { blank(); renderHeadline(); video.currentTime = Number(e.target.value); });
$("#mute").addEventListener("change", (e) => { video.muted = e.target.checked; });
for (const el of [$("#blurAll"), $("#gray"), $("#care"), $("#poses")]) el.addEventListener("change", () => { sheets.clear(); dirty = true; });
// Space plays or pauses and B blurs, wherever the focus is, unless a control would use the key itself.
addEventListener("keydown", (e) => {
  if ($("#scr-work").hidden || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.composedPath()[0].matches?.("input[type=text], input:not([type]), input[type=password], textarea, select")) return;
  if (e.code === "Space" && !e.target.closest("button, input[type=checkbox], a")) { e.preventDefault(); $("#play").click(); }
  else if (e.key.toLowerCase() === "b") $("#blurAll").click();
});

/* ─── Start ─── */
// Loads what the chosen way of covering needs, then prepares the video. Runs again whenever that choice changes.
async function ready() {
  const want = who();
  modelState = "loading"; arrived = 0;
  status(downloading());
  restart();
  try {
    await turn(() => want === who() && load(want, (mb) => {
      arrived = Math.min(SIZE_MB[want], mb);
      if (want === who() && modelState === "loading") { status(downloading(), "off"); renderCheck(); }
    }));
    if (want !== who()) return; // the choice changed meanwhile, and that change has its own call
    modelState = "ready";
    status("Los modelos están listos.");
  } catch (err) {
    if (want !== who()) return;
    console.error(err);
    modelState = "error"; modelErr = err.message || String(err);
    status("No se pudieron cargar los modelos.");
  }
  restart();
}
if (STALE) {
  $("#pick").disabled = true;
  impError("Abre esta página en Chrome o Edge en una computadora. En Safari, y en cualquier navegador de un iPhone o iPad, la imagen puede quedarse fija mientras el video avanza, y podrías perderte algo importante sin darte cuenta.");
} else ready();
// For the example: the picture on the screen is the one at this moment, covered with the settings of now.
if (LEARN) window.kitLearn = { ready: () => !!onScreen && !dirty && !video.seeking && drawnT === video.currentTime && $("#veil").hidden };
