// Renders the kit from content.json as a set of records: the kit's own record, the starting path, the six stages
// (a chain of custody from the first question to protected evidence) with each worksheet and tool, the readings,
// and the investigations log.
const [content, learn] = await Promise.all([fetch("content.json").then((r) => r.json()), import("./tools/learn/examples.js").then((m) => m.EXAMPLES, () => [])]); // learn: the tools with an example that people do step by step

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const $ = (id) => document.getElementById(id);
const ext = 'target="_blank" rel="noopener"';
const TOOLS_DIR = "tools/";
const KIND = { browser: "En el navegador", extension: "Extensión de Chrome", desktop: "App de escritorio" };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const stageOf = new Map(content.stages.map((s, i) => [s.id, { ...s, n: i + 1 }]));
const toolById = new Map(content.tools.map((t) => [t.id, t]));
const sheetsFor = (t) => content.worksheets.filter((w) => w.tools?.includes(t.id));
const inStage = (id) => [content.worksheets.filter((w) => w.stage === id), content.tools.filter((t) => t.stage === id)];
const mono = (s) => `<span class="mono">${esc(s)}</span>`;
const SHIELD = `<svg class="mk" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>`;
const row = (k, v) => `<dt>${esc(k)}</dt><dd>${v}</dd>`;

// the kit's own record
const browserTools = content.tools.filter((t) => t.kind === "browser").length;
const years = content.investigations.map((v) => v.year);
$("kit-record").innerHTML = [
  row("Publicado por", "Human Rights Center Investigations Lab, UC Berkeley School of Law"),
  row("Se basa en", `El <a href="#resources">Protocolo de Berkeley</a> sobre investigaciones digitales de fuentes abiertas`),
  row("Contenido", `${mono(content.worksheets.length)} hojas de trabajo y ${mono(content.tools.length)} herramientas, en seis etapas`),
  row("Tus archivos", `<span class="safe">${SHIELD}Las ${browserTools} herramientas del navegador los procesan en tu propio dispositivo</span>`),
  row("Investigaciones", `${mono(content.investigations.length)} publicadas, ${mono(Math.min(...years) + "–" + Math.max(...years))}`),
  row("Código", `<a class="mono" href="https://github.com/kolenyo2099/investigations_lab_es">github.com/kolenyo2099/investigations_lab_es</a>`),
].join("");

// the starting path: the numbered worksheets, in order
const sheetLinks = (w) => `<a href="sheets/${w.id}.html">Leer</a><a href="${encodeURI(w.file)}" download>Archivo Word</a>`;
$("path").innerHTML = content.worksheets.filter((w) => w.step).sort((a, b) => a.step - b.step).map((w) => `
  <li>
    <span class="step mono" aria-hidden="true">${w.step}</span>
    <div class="path-main"><a class="title" href="sheets/${w.id}.html">${esc(w.title)}</a><p>${esc(w.summary)}</p></div>
    <span class="meta">Etapa ${stageOf.get(w.stage).n}: ${esc(stageOf.get(w.stage).name)}<br>${mono(w.version)}</span>
    <span class="acts">${sheetLinks(w)}</span>
  </li>`).join("");

// the chain: the stages as one linked sequence, which also marks where you are while scrolling
$("chain").innerHTML = content.stages.map((s, i) => {
  const [ws, ts] = inStage(s.id);
  return `<li><a href="#${s.id}"><span class="mono n">${i + 1}</span><b>${esc(s.name)}</b><span class="mono c">${plural(ws.length, "hoja", "hojas")} · ${plural(ts.length, "herramienta", "herramientas")}</span></a></li>`;
}).join("");

const toolActions = (t) => {
  const a = [];
  if (t.launch) a.push(`<a class="btn pri" href="${encodeURI(TOOLS_DIR + t.launch)}" ${ext} aria-label="Abrir ${esc(t.name)}">Abrir</a>`);
  if (t.store) a.push(`<a class="btn" href="${t.store}" ${ext}>Añadir a Chrome</a>`);
  if (t.source) a.push(`<a class="btn" href="${t.source}" ${ext}>${a.length ? "Código" : "Obtener"}</a>`);
  return a.join("");
};

const worksheet = (w) => `
  <li class="ws" id="ws-${w.id}">
    <span class="step mono" ${w.step ? `title="Paso ${w.step} del recorrido inicial"` : 'aria-hidden="true"'}>${w.step ?? ""}</span>
    <div><a class="title" href="sheets/${w.id}.html">${esc(w.title)}</a><p>${esc(w.summary)}</p>
      ${w.tools ? `<p class="rel">Se usa con ${w.tools.map((id) => `<a href="#tool-${id}">${esc(toolById.get(id).name)}</a>`).join(", ")}</p>` : ""}</div>
    <span class="meta">${mono(w.version)}</span>
    <span class="acts">${sheetLinks(w)}</span>
  </li>`;

const tool = (t) => {
  const taught = sheetsFor(t), guided = learn.find((e) => `${e.id}/` === t.launch);
  return `
  <li class="tl" id="tool-${t.id}">
    <b class="name">${esc(t.name)}</b>
    <div><p>${esc(t.summary)}</p>
      ${taught.length ? `<p class="rel"><b>Lee antes:</b> ${taught.map((w) => `<a href="sheets/${w.id}.html">${esc(w.title)}</a>`).join(", ")}</p>` : ""}${guided ? `<p class="rel"><b>Aprende:</b> <a href="${TOOLS_DIR}learn/?${guided.id}" ${ext} title="${esc(guided.what)}">paso a paso, con un ejemplo</a></p>` : ""}</div>
    <span class="meta"><b>${KIND[t.kind]}</b>${t.needs ? `<br>${esc(t.needs)}` : ""}</span>
    <span class="acts">${toolActions(t)}</span>
  </li>`;
};

$("stage-list").innerHTML = content.stages.map((s, i) => {
  const [ws, ts] = inStage(s.id);
  return `
  <section class="stage" id="${s.id}" aria-labelledby="${s.id}-h">
    <div class="stage-head">
      <span class="n mono" aria-hidden="true">${i + 1}</span>
      <h3 id="${s.id}-h">${esc(s.name)}</h3>
      <p>${esc(s.line)}</p>
      <p class="proto"><b>En el Protocolo de Berkeley:</b> ${esc(s.protocol)}</p>
    </div>
    <h4>Hojas de trabajo</h4>
    ${ws.length ? `<ol class="rows">${ws.map(worksheet).join("")}</ol>` : `<p class="none">Todavía no hay hojas de trabajo para esta etapa.</p>`}
    <h4>Herramientas</h4>
    ${ts.length ? `<ul class="rows">${ts.map(tool).join("")}</ul>` : `<p class="none">Todavía no hay herramientas para esta etapa.</p>`}
  </section>`;
}).join("");

$("readings-list").innerHTML = content.readings.map((r) => `
  <li><a class="title" href="${r.url}" ${ext}>${esc(r.title)}</a>
    <span class="meta">${esc(r.by)}${r.year ? `, ${mono(r.year)}` : ""}</span>
    <p>${esc(r.note)}</p></li>`).join("");

// the investigations log: the latest ten, the rest one click away
const invRows = (list) => list.map((v) => `<tr><td class="mono">${v.year}</td><td><a href="${v.url}" ${ext}>${esc(v.title)}</a></td></tr>`).join("");
const sorted = [...content.investigations].sort((a, b) => b.year - a.year);
const table = (list) => `<table class="log"><thead><tr><th scope="col">Año</th><th scope="col">Investigación</th></tr></thead><tbody>${invRows(list)}</tbody></table>`;
$("inv").innerHTML = `${table(sorted.slice(0, 10))}
  <details class="more"><summary>Ver las ${sorted.length} investigaciones</summary>${table(sorted.slice(10))}</details>`;

// mark the stage you are reading in the chain
const links = new Map([...document.querySelectorAll("#chain a")].map((a) => [a.hash.slice(1), a]));
const spy = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    links.forEach((a) => a.removeAttribute("aria-current"));
    const a = links.get(e.target.id);
    if (!a) continue;
    a.setAttribute("aria-current", "step");
    const chain = $("chain"), li = a.parentElement;
    chain.scrollTo({ left: li.offsetLeft - (chain.clientWidth - li.offsetWidth) / 2 });
  }
}, { rootMargin: "-40% 0px -55% 0px" });
document.querySelectorAll(".stage").forEach((s) => spy.observe(s));
