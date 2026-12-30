// The case page: everything the tools saved, in one place, with what still needs checking.
import { esc, safeUrl, STATUS, parseWhen, parsePlace, toStored, toShown, checkWriteup, findingsCsv, sourcesCsv, geojson, readExif, readSidekick, pointer, report } from './core.js';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
for (let i = 0; i < 100 && !window.KitBar && window.KitCase?.supported !== false; i++) await new Promise(r => setTimeout(r, 50));
const K = window.KitCase, B = window.KitBar;
const VIEWS = { overview: 'Resumen', findings: 'Hallazgos', sources: 'Fuentes', subjects: 'Sujetos', time: 'Cronología', map: 'Mapa', write: 'Informe' };
const KINDS = ['Person', 'Vehicle', 'Place', 'Organisation', 'Account', 'Flag, logo or marking', 'Weapon or equipment', 'Something else'];
// What is shown for each kind. The English value is what the case stores, so copies merge whatever the language.
const KIND_NAMES = { Person: 'Persona', Vehicle: 'Vehículo', Place: 'Lugar', Organisation: 'Organización', Account: 'Cuenta', 'Flag, logo or marking': 'Bandera, logotipo o marca', 'Weapon or equipment': 'Arma o equipo', 'Something else': 'Otra cosa' };
let view = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'overview', filt = { status: '', tool: '', source: '', subject: '', q: '' }, tiles = false, opened = null, dirty = false;
const plural = (n, a, b = a + 's') => `${n.toLocaleString('es')} ${n === 1 ? a : b}`;
const say = (t) => { const m = $('#msg'); m.textContent = t; m.hidden = !t; clearTimeout(say.t); say.t = setTimeout(() => { m.hidden = true; }, 7000); };
const run = async (fn) => { try { return await fn(); } catch (e) { console.error(e); say(e.message || 'No funcionó.'); } };
const D = () => ({ label: K.current.label, meta: K.meta(), findings: K.all('finding'), sources: K.all('source'), subjects: K.all('subject') });
const WHO = new URLSearchParams(location.search).has('learn') ? 'kit-learn-who' : 'kit-who', who = { get: () => localStorage.getItem(WHO) || '', set: (v) => v ? localStorage.setItem(WHO, v) : localStorage.removeItem(WHO) };
const download = (data, name, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); };
const base = () => K.current.label.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'case';
const opt = (v, t, sel) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(t)}</option>`;
const status = (s) => `<span class="st ${esc(s)}">${esc(STATUS[s])}</span>`;
const fld = (label, inner) => `<label class="fld"><span>${label}</span>${inner}</label>`;

// ---------------------------------------------------------------- drawing
function row(f, d) {
  const s = d.sources.find(x => x.id === f.source);
  return `<button type="button" class="fr" data-f="${esc(f.id)}"><span class="no">F${f.n}</span><span class="im">${f.thumb ? `<img src="${esc(f.thumb)}" alt="" loading="lazy">` : ''}</span><span><b>${esc(f.title)}</b><span class="m">${esc([s ? `S${s.n} ${s.name}` : 'Sin fuente', pointer(f), B.NAMES[f.tool]].filter(Boolean).join(' · '))}</span></span>${status(f.status)}</button>`;
}
const pages = {
  overview(d) {
    const by = (s) => d.findings.filter(f => f.status === s).length, m = d.meta, todo = [];
    const leads = by('lead'), noSrc = d.findings.filter(f => !f.source && f.status !== 'dismissed').length, noFrom = d.sources.filter(s => !s.url && !s.how).length, noCopy = d.sources.filter(s => s.sha256 && !s.copy).length, links = d.sources.filter(s => !s.sha256).length;
    const wr = checkWriteup(toShown(m.writeup, d.findings), d.findings);
    if (leads) todo.push([`${plural(leads, 'pista')} sin verificar`, 'findings', { status: 'lead' }]);
    if (noSrc) todo.push([`${plural(noSrc, 'hallazgo')} sin fuente`, 'findings', { source: 'none' }]);
    if (noFrom) todo.push([`${plural(noFrom, 'fuente')} sin anotar de dónde ${noFrom === 1 ? 'salió' : 'salieron'}`, 'sources']);
    if (links) todo.push([`${plural(links, 'enlace')} sin archivo; ${links === 1 ? 'la página puede' : 'las páginas pueden'} desaparecer`, 'sources']);
    if (noCopy) todo.push([`${plural(noCopy, 'archivo')} solo con huella digital, sin copia en el caso`, 'sources']);
    if (wr.length) todo.push([`${plural(wr.length, 'punto')} del informe por revisar`, 'write']);
    return `<p class="headline"><b>${plural(d.findings.length, 'hallazgo')}</b> de ${plural(d.sources.length, 'fuente')}. Verificados: ${by('checked')}; sin verificar: ${leads}; descartados: ${by('dismissed')}.</p>
    <div class="two${d.findings.length ? ' busy' : ''}"><section class="card"><header class="card-h"><h3>La pregunta</h3></header><form class="pad" data-form="meta">
      ${fld('Nombre del caso', `<input type="text" name="label" maxlength="80" required value="${esc(d.label)}">`)}${fld('¿Qué quieres averiguar?', `<textarea name="question" rows="3">${esc(m.question)}</textarea>`)}
      ${fld('Tu nombre o iniciales, para registrar quién verificó qué', `<input type="text" name="who" maxlength="60" value="${esc(who.get())}">`)}<p class="hint">Tus iniciales se guardan en este navegador fuera del caso, sin cifrar.</p><div class="acts"><button class="btn pri">Guardar</button></div></form></section>
    <section class="card"><header class="card-h"><h3>Por hacer</h3></header>${todo.length ? `<ul class="todo">${todo.map(([t, v, fl]) => `<li><span>${esc(t)}</span><button type="button" class="lnk" data-go="${v}" data-filter="${esc(JSON.stringify(fl || {}))}">Ver</button></li>`).join('')}</ul>` : `<p class="empty">${d.findings.length ? 'No queda nada pendiente.' : 'Todavía no se ha guardado nada. Abre cualquier herramienta y usa Guardar en el caso, o agrega fuentes aquí.'}</p>`}</section></div>
    <section class="card"><header class="card-h"><div><h3>Protege el caso</h3><p class="sub" id="saved"></p></div></header><div class="pad">
      <p>El caso existe solo en este navegador. Si borras los datos del navegador, se elimina, así que guarda una copia a menudo. El archivo guardado está cifrado con la misma frase de contraseña.</p>
      <div class="acts"><button class="btn pri" type="button" data-act="export">Guardar el caso en un archivo</button><button class="btn" type="button" data-act="share">Enviar el caso a un colega</button><button class="btn" type="button" data-act="merge">Combinar la copia de un colega</button></div>
      <p class="hint">Un colega abre el archivo con la frase de contraseña, que debes hacerle llegar por una vía distinta a la del archivo. «Enviar el caso a un colega» abre HRC Share, para lo cual ambos necesitan una contraseña del laboratorio. Al combinar su copia con la tuya, se conserva la versión más reciente de cada hallazgo.</p>
      <details><summary>Cambiar la frase de contraseña o eliminar el caso</summary><form class="acts" data-form="pass" style="margin-top:10px;align-items:flex-end">${fld('Frase actual', '<input type="password" name="old" required autocomplete="current-password">')}${fld('Frase nueva', `<input type="password" name="p" minlength="${K.MIN_PASS}" required autocomplete="new-password">`)}${fld('Repite la frase nueva', '<input type="password" name="q" required autocomplete="new-password">')}<button class="btn">Cambiar</button></form><p class="hint">Los archivos guardados antes se siguen abriendo con la frase anterior.</p><p><button class="btn" type="button" data-act="destroy">Eliminar este caso de este navegador</button></p></details></div></section>
    <section class="card"><header class="card-h"><h3>Herramientas que pueden agregarle contenido</h3></header><div class="pad"><div class="acts">${Object.entries({ queryforge: 'queryforge', kiln: 'kiln', 'ch-ch-changes': 'ch-ch-changes', ...Object.fromEntries(Object.entries(B.TOOLS).filter(([k]) => k !== 'hrcshare').map(([k, v]) => [k, v[0]])) }).map(([k, dir]) => `<a class="btn" href="../${dir}/" target="_blank">${esc(B.NAMES[k])}</a>`).join('')}</div></div></section>`;
  },
  findings(d) {
    const tools = [...new Set(d.findings.map(f => f.tool || ''))], q = filt.q.toLowerCase();
    const list = d.findings.filter(f => (!filt.status || f.status === filt.status) && (!filt.tool || (f.tool || 'hand') === filt.tool) && (!filt.source || (filt.source === 'none' ? !f.source : f.source === filt.source)) && (!filt.subject || f.subjects?.includes(filt.subject)) && (!q || [`F${f.n}`, f.title, f.text, f.note, f.how].join(' ').toLowerCase().includes(q)));
    return `<div class="filters"><button class="btn pri" type="button" data-act="new-finding">Escribir un hallazgo</button>
      ${fld('Buscar', `<input type="search" data-filt="q" value="${esc(filt.q)}">`)}${fld('Estado', `<select data-filt="status">${opt('', 'Cualquiera', filt.status)}${Object.entries(STATUS).map(([k, v]) => opt(k, v, filt.status)).join('')}</select>`)}
      ${fld('Herramienta', `<select data-filt="tool">${opt('', 'Cualquiera', filt.tool)}${tools.map(t => opt(t || 'hand', B.NAMES[t] || 'A mano', filt.tool)).join('')}</select>`)}${fld('Fuente', `<select data-filt="source">${opt('', 'Cualquiera', filt.source)}${opt('none', 'Sin fuente', filt.source)}${d.sources.map(s => opt(s.id, `S${s.n} ${s.name}`.slice(0, 60), filt.source)).join('')}</select>`)}
      ${fld('Se refiere a', `<select data-filt="subject">${opt('', 'Cualquiera', filt.subject)}${d.subjects.map(s => opt(s.id, s.name, filt.subject)).join('')}</select>`)}</div>
      <section class="card"><header class="card-h"><div><h3>${plural(list.length, 'hallazgo')}</h3><p class="sub">Abre uno para verificarlo, descartarlo o completarlo.</p></div><div class="ctl"><button class="btn sm" type="button" data-act="csv">Guardar como hoja de cálculo (.csv)</button></div></header>${list.map(f => row(f, d)).join('') || '<p class="empty">Ningún hallazgo coincide.</p>'}</section>`;
  },
  sources(d) {
    return `<div class="acts"><button class="btn pri" type="button" data-act="add-files">Agregar archivos</button><button class="btn" type="button" data-act="add-link">Agregar un enlace</button>${d.sources.length ? '<button class="btn" type="button" data-act="manifest">Guardar la lista de fuentes (.csv)</button>' : ''}</div>
      <p class="hint" style="max-width:80ch">Registra cada fuente antes de trabajar con ella. El caso calcula el SHA-256 de un archivo, una huella digital que cambia si cambia un solo byte, para que luego puedas demostrar que es el archivo que recopilaste. No puede descargar páginas web: guarda la página o haz una captura de pantalla y agrega aquí el archivo.</p>
      <section class="card">${d.sources.length ? `<div class="tbl-wrap" style="max-height:none;border:0"><table><thead><tr><th></th><th>Fuente</th><th>Procedencia</th><th>Recopilado</th><th>SHA-256</th><th>Copia</th><th class="num">Hallazgos</th></tr></thead><tbody>${d.sources.map(s => `<tr data-s="${esc(s.id)}"><td class="mono">S${s.n}</td><td><button type="button" class="lnk" style="text-align:left">${esc(s.name)}</button></td><td style="overflow-wrap:anywhere">${esc((s.url || s.how || 'Sin registrar').slice(0, 90))}</td><td class="nowrap">${esc(s.collected || 'Sin registrar')}</td><td class="mono">${s.sha256 ? esc(s.sha256.slice(0, 12)) + '…' : 'Sin archivo'}</td><td>${s.copy ? 'Sí' : 'No'}</td><td class="num">${d.findings.filter(f => f.source === s.id).length}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">Todavía no hay fuentes. Suelta archivos en cualquier parte de esta página o usa Agregar archivos.</p>'}</section>`;
  },
  subjects(d) {
    return `<form class="filters" data-form="subject">${fld('Nombre', '<input type="text" name="name" maxlength="80" required>')}${fld('Tipo', `<select name="kind">${KINDS.map(k => opt(k, KIND_NAMES[k])).join('')}</select>`)}<button class="btn pri">Agregar</button></form>
    <p class="hint" style="max-width:80ch">Un sujeto reúne lo que encontraron todas las herramientas sobre una persona, un vehículo, un lugar o un objeto. Agrupar hallazgos es decisión tuya; ninguna herramienta confirma que dos imágenes muestren a la misma persona.</p>
    ${d.subjects.map(s => { const fs = d.findings.filter(f => f.subjects?.includes(s.id)), src = new Set(fs.map(f => f.source).filter(Boolean)), also = d.subjects.filter(o => o.id !== s.id && d.findings.some(f => f.subjects?.includes(o.id) && (src.has(f.source) || f.subjects.includes(s.id))));
      return `<section class="card"><header class="card-h"><div><h3>${esc(s.name)}</h3><p class="sub">${esc(KIND_NAMES[s.kind] || s.kind)}. ${plural(fs.length, 'hallazgo')} en ${plural(src.size, 'fuente')}${also.length ? `; en la misma fuente que ${esc(also.map(o => o.name).join(', '))}` : ''}.</p></div><button class="btn sm" type="button" data-subj="${esc(s.id)}">Editar</button></header>${s.about ? `<p class="pad" style="margin:0">${esc(s.about)}</p>` : ''}${fs.map(f => row(f, d)).join('')}</section>`; }).join('') || '<section class="card"><p class="empty">Todavía no hay sujetos.</p></section>'}`;
  },
  time(d) {
    const all = d.findings.map(f => [parseWhen(f.when), f]), dated = all.filter(([w, f]) => w && f.status !== 'dismissed').sort((a, b) => a[0][0] - b[0][0]), un = all.filter(([w, f]) => !w && f.status !== 'dismissed').length, days = new Map();
    for (const [, f] of dated) { const k = f.when.slice(0, 10); days.set(k, [...(days.get(k) || []), f]); }
    return `<p class="headline"><b>${plural(dated.length, 'hallazgo')}</b> con fecha${un ? `; ${un} sin fecha ${un === 1 ? 'queda' : 'quedan'} fuera` : ''}. Los hallazgos descartados no se muestran.</p><section class="card">${[...days].map(([k, fs]) => `<div class="day"><time>${esc(k)}</time><div>${fs.map(f => row(f, d)).join('')}</div></div>`).join('') || '<p class="empty">Ponle fecha a un hallazgo y aparecerá aquí.</p>'}</section>
    ${dated.length ? '<div class="acts"><button class="btn" type="button" data-act="to-events">Abrir en el Explorador de datos de eventos</button></div>' : ''}`;
  },
  map(d) {
    const fs = d.findings.filter(f => f.place), groups = new Map(); for (const f of fs) groups.set(f.source, [...(groups.get(f.source) || []), f]);
    return `<p class="headline"><b>${plural(fs.length, 'hallazgo')}</b> con lugar. ${fs.length ? 'Verde: verificado; naranja: pista; gris: descartado.' : ''}</p><section class="card"><header class="card-h"><label class="chk"><input type="checkbox" id="tiles"${tiles ? ' checked' : ''}> Mapa de calles de fondo</label><p class="sub">Si lo activas, el servidor de OpenStreetMap ve qué zonas miras. El contorno viene incluido y no se conecta con nadie.</p><button class="btn sm" type="button" data-act="geojson"${fs.length ? '' : ' disabled'}>Guardar lugares (.geojson)</button></header><div id="map"></div></section>
    ${[...groups].filter(([, l]) => l.length > 1).map(([sid, l]) => { const s = d.sources.find(x => x.id === sid); return `<section class="card"><header class="card-h"><div><h3>Lugares candidatos para ${esc(s ? `S${s.n} ${s.name}` : 'hallazgos sin fuente')}</h3><p class="sub">Compáralos y registra por qué se descartó cada uno.</p></div></header><div class="tbl-wrap"><table><thead><tr><th></th><th>Lugar</th><th>Coordenadas</th><th>Estado</th><th>A favor y en contra</th></tr></thead><tbody>${[...l].sort((a, b) => ['checked', 'lead', 'dismissed'].indexOf(a.status) - ['checked', 'lead', 'dismissed'].indexOf(b.status)).map(f => `<tr data-f="${esc(f.id)}"><td class="mono">F${f.n}</td><td><button type="button" class="lnk" style="text-align:left">${esc(f.title)}</button></td><td class="mono nowrap">${f.place.lat.toFixed(5)}, ${f.place.lng.toFixed(5)}</td><td>${status(f.status)}</td><td>${esc([f.how, f.note].filter(Boolean).join(' ') || 'Todavía no hay nada escrito')}</td></tr>`).join('')}</tbody></table></div></section>`; }).join('')}`;
  },
  write(d) {
    const m = d.meta;
    return `<div class="wr"><section class="card"><header class="card-h"><div><h3>Informe</h3><p class="sub">Cita hallazgos como [F3]. Deja una línea en blanco entre párrafos y empieza los encabezados con #.</p></div></header><div class="pad">${fld('Título', `<input type="text" id="wtitle" maxlength="160" value="${esc(m.title || '')}">`)}<textarea id="wtext" aria-label="Informe">${esc(toShown(m.writeup, d.findings))}</textarea><p class="hint" id="wsaved" role="status">Se guarda en el caso mientras escribes.</p></div></section>
    <div style="display:grid;gap:16px"><section class="card"><header class="card-h"><h3>En qué se apoya</h3></header><ul class="cks" id="cks"></ul></section>
    <section class="card"><header class="card-h"><h3>Citar un hallazgo</h3></header><div class="pickf">${d.findings.filter(f => f.status !== 'dismissed').map(f => `<button type="button" class="fr" style="grid-template-columns:44px minmax(0,1fr) auto" data-cite="${f.n}"><span class="no">F${f.n}</span><b>${esc(f.title)}</b>${status(f.status)}</button>`).join('') || '<p class="empty">Todavía no hay hallazgos.</p>'}</div></section>
    <section class="card"><header class="card-h"><h3>Guardar como reporte</h3></header><form class="pad" data-form="report"><label class="chk"><input type="checkbox" name="leads"> Incluir las pistas sin verificar</label><label class="chk"><input type="checkbox" name="dismissed" checked> Incluir lo descartado y por qué</label><label class="chk"><input type="checkbox" name="pictures"> Incluir imágenes</label><label class="chk"><input type="checkbox" name="people"> Incluir quién recopiló y verificó</label><p class="hint">El reporte es una sola página web que se abre en cualquier navegador y se puede imprimir como PDF. No está cifrado. Cada afirmación enlaza a su hallazgo, y cada hallazgo a su fuente.</p><div class="acts"><button class="btn pri">Guardar el reporte</button></div></form></section>
    ${m.older?.length ? `<section class="card"><header class="card-h"><h3>Versiones anteriores</h3></header>${m.older.map((o, i) => `<details class="pad"><summary>${esc(o.at.slice(0, 16).replace('T', ' '))}</summary><p style="white-space:pre-wrap">${esc(toShown(o.text, d.findings))}</p><button class="btn sm" type="button" data-older="${i}">Usar esta versión</button></details>`).join('')}</section>` : ''}</div></div>`;
  }
};
let map = null;
async function drawMap() {
  map?.remove(); map = L.map('map', { worldCopyJump: true }).setView([20, 10], 2); const box = map.getContainer(); box.focus = () => HTMLElement.prototype.focus.call(box, { preventScroll: true }); // the page must not scroll under the first press on the map
  if (tiles) L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© colaboradores de OpenStreetMap' }).addTo(map);
  const pts = K.all('finding').filter(f => f.place), col = { checked: '#0a7b5e', lead: '#d97a00', dismissed: '#98a2a9' }, here = map;
  const g = L.featureGroup(pts.map(f => L.circleMarker([f.place.lat, f.place.lng], { radius: 8, color: '#0f1720', weight: 1.5, fillColor: col[f.status], fillOpacity: .9 }).bindTooltip(esc(`F${f.n} ${f.title}`)).on('click', () => openFinding(f.id))));
  if (pts.length) map.fitBounds(g.getBounds().pad(.3), { maxZoom: 14 });
  if (!tiles) { const t = await (await fetch('countries.json')).json(); if (map !== here) return; L.geoJSON(topojson.feature(t, t.objects.countries), { interactive: false, style: { fillColor: '#e5e8e3', fillOpacity: 1, color: '#9aa6ae', weight: .8 } }).addTo(map); }
  g.addTo(map).bringToFront();
}
function draw() {
  const v = $('#view'), on = !!K.current;
  $('#nav').hidden = $('#lock').hidden = !on;
  if (!on) { opened = null; if ($('#dlg').open) $('#dlg').close(); $('#dlg').replaceChildren(); v.dataset.view = ''; return gate(); }
  const keep = v.dataset.view === view ? v.scrollTop : 0, act = document.activeElement?.dataset?.filt, pos = document.activeElement?.selectionStart;
  $('#nav').innerHTML = Object.entries(VIEWS).map(([k, t]) => `<button type="button" data-go="${k}" class="${k === view ? 'on' : ''}" aria-pressed="${k === view}">${t}</button>`).join('');
  v.innerHTML = `<div class="page">${pages[view](D())}</div>`; v.dataset.view = view; v.scrollTop = keep;
  if (act) { const e = $(`[data-filt=${act}]`); e?.focus(); if (act === 'q') e.setSelectionRange(pos, pos); }
  if (view === 'map') run(drawMap); else { map?.remove(); map = null; }
  if (view === 'write') writeChecks();
  if (view === 'overview') K.list().then(l => { const c = l.find(x => x.id === K.current?.id), el = $('#saved'); if (el && c) el.textContent = c.saved ? `Guardado en un archivo por última vez: ${c.saved.slice(0, 16).replace('T', ' a las ')} UTC.` : 'Todavía no se ha guardado en un archivo.'; });
}
const go = (v, f) => { if (view === 'write') flush(); view = v; if (f) filt = { status: '', tool: '', source: '', subject: '', q: '', ...f }; history.replaceState(null, '', '#' + v); draw(); };
async function gate() {
  const cases = await K.list(); if (K.current) return;
  $('#view').innerHTML = `<div class="page"><div class="gate"><h1>Un solo registro de todo lo que encuentras</h1><p class="lede">Un caso reúne las herramientas. Lo que encuentres en un video, una transcripción, un mapa o un conjunto de documentos se puede guardar aquí con su fuente, verificar, ubicar en una cronología y redactar, para que cada afirmación se pueda rastrear hasta su origen.</p>
  <div class="acts" style="margin:22px 0"><button class="btn pri lg" type="button" data-act="gate">${cases.length ? 'Abrir tu caso' : 'Empezar un caso'}</button><button class="btn lg" type="button" data-act="merge">Abrir un archivo de caso</button></div>
  <a class="sample" href="../learn/?case" target="_top" style="margin-bottom:22px"><span class="badge">1 caso · Ejemplo</span><strong>El hospital de Chernígov</strong><span class="muted">Sigue un caso pequeño desde la pregunta hasta el informe. Se guarda aparte de tus propios casos.</span><span class="go">Aprender paso a paso</span></a>
  <p class="note">El caso se cifra con tu frase de contraseña y se queda en este navegador; ningún servidor lo recibe. Mientras está abierto, cualquiera que use esta computadora puede leerlo. Se bloquea cuando cierras las pestañas del kit o tras ${K.IDLE_MIN} minutos sin uso. Si olvidas la frase, nadie podrá abrir el caso.</p></div></div>`;
}

// ---------------------------------------------------------------- one finding
let fileUrl = null; const dropUrl = () => { if (fileUrl) URL.revokeObjectURL(fileUrl); fileUrl = null; };
function show(html) { dropUrl(); $('#dlg').innerHTML = html; dirty = false; if (!$('#dlg').open) $('#dlg').showModal(); $('#dlg').scrollTop = 0; }
const head = (t) => `<div class="dlg-h"><h2 id="dlg-t">${esc(t)}</h2><button class="btn" type="button" data-act="close">Cerrar</button></div>`;
function openFinding(id) {
  const f = K.get(id); if (!f) return; const d = D(), s = d.sources.find(x => x.id === f.source); opened = { type: 'finding', id };
  const media = s && /^(video|audio)\//.test(s.mime) || f.at?.t0 != null;
  show(`${head(`F${f.n} ${f.title}`)}<div class="dlg"><div>
    ${f.thumb ? `<img src="${esc(f.thumb)}" alt="Imagen guardada con el hallazgo">` : ''}<div id="media"></div>
    ${s ? `<div class="acts">${s.copy ? `<button class="btn" type="button" data-act="play">${media ? 'Reproducir este momento' : 'Mostrar la fuente'}</button>` : s.sha256 ? `<button class="btn" type="button" data-act="play-pick">Elegir el archivo para ${media ? 'reproducir este momento' : 'mostrarlo'}</button>` : ''}</div>` : ''}
    <form data-form="finding" class="dlg" style="padding:0;grid-template-columns:minmax(0,1fr);gap:12px">${fld('Hallazgo', `<input type="text" name="title" required maxlength="200" value="${esc(f.title)}">`)}${fld('Detalles', `<textarea name="text" rows="${Math.min(10, 3 + Math.floor(f.text.length / 90))}">${esc(f.text)}</textarea>`)}${fld('Tu nota', `<textarea name="note" rows="2">${esc(f.note)}</textarea>`)}
      ${fld('Fecha de lo que muestra (2024, 2024-03, 2024-03-05 o 2024-03-05 14:30)', `<input type="text" name="when" value="${esc(f.when)}">`)}${fld('Lugar (latitud, longitud)', `<input type="text" name="place" value="${f.place ? `${f.place.lat}, ${f.place.lng}` : ''}">`)}
      ${fld('Fuente', `<select name="source">${opt('', 'Ninguna', f.source || '')}${d.sources.map(x => opt(x.id, `S${x.n} ${x.name}`, f.source)).join('')}</select>`)}
      <fieldset style="border:0;padding:0;margin:0"><legend class="hint" style="font-weight:600">Se refiere a</legend><div class="chips">${d.subjects.map(x => `<label class="chk"><input type="checkbox" name="subj" value="${esc(x.id)}"${f.subjects?.includes(x.id) ? ' checked' : ''}> ${esc(x.name)}</label>`).join('') || '<span class="hint">Primero agrega sujetos en la sección Sujetos.</span>'}</div></fieldset>
      <div class="acts"><button class="btn pri">Guardar cambios</button><button class="btn" type="button" data-act="del-finding">Eliminar</button></div></form></div>
  <div><form class="dec" data-form="status"><div>${status(f.status)}</div>${fld('¿Cómo lo verificaste, o por qué lo descartas?', `<textarea name="how" rows="4" placeholder="Por ejemplo: comparé el minarete, la curva del camino y la torre de agua con imágenes satelitales de marzo de 2024">${esc(f.how)}</textarea>`)}<div class="acts"><button class="btn pri" value="checked">Marcar como verificado</button><button class="btn" value="dismissed">Descartar</button>${f.status !== 'lead' ? '<button class="btn" value="lead">Volver a pista</button>' : ''}</div></form>
    <dl class="kv"><dt>Encontrado con</dt><dd>${esc(B.NAMES[f.tool] || 'A mano')}</dd>${f.made?.by ? `<dt>Sugerido por</dt><dd>${esc(f.made.by)}</dd>` : ''}${pointer(f) ? `<dt>Dónde</dt><dd>${esc(pointer(f))}</dd>` : ''}${safeUrl(f.link) ? `<dt>Enlace</dt><dd><a href="${esc(f.link)}" target="_blank" rel="noopener noreferrer">${esc(f.link)}</a></dd>` : ''}<dt>Guardado</dt><dd>${esc(f.created.slice(0, 16).replace('T', ' '))} UTC</dd></dl>
    ${sendTo(f, s)}<div><p class="hint">Qué se decidió</p><ol class="hist">${(f.history || []).map(h => `<li>${esc(h.at.slice(0, 16).replace('T', ' '))}: ${esc(STATUS[h.status])}${h.who ? `, ${esc(h.who)}` : ''}${h.how ? `. ${esc(h.how)}` : ''}</li>`).join('')}</ol></div></div></div>`);
}
function sendTo(f, s) {
  const b = []; if (f?.place) b.push(`<a class="btn sm" href="../geolocator/#${f.place.lat.toFixed(5)},${f.place.lng.toFixed(5)}" target="_blank">Geolocator, en este lugar</a>`);
  if (f && f.text.length > 1) b.push(...[['translate', 'HRC Traducir, con el texto']].map(([k, t]) => `<button class="btn sm" type="button" data-sendf="${k}">${t}</button>`));
  if (s?.copy) b.push(...B.targets({ name: s.name, type: s.mime }).map(k => `<button class="btn sm" type="button" data-send="${k}">${esc(B.NAMES[k])}</button>`));
  return b.length ? `<div><p class="hint">Abrir en otra herramienta</p><div class="acts">${b.join('')}</div></div>` : '';
}
async function media(file, f) {
  dropUrl(); fileUrl = URL.createObjectURL(file); const m = $('#media'), t = file.type; m.replaceChildren();
  if (/^(video|audio)\//.test(t)) { const v = document.createElement(t.startsWith('audio') ? 'audio' : 'video'); v.controls = true; v.src = fileUrl; v.onloadedmetadata = () => { v.currentTime = f?.at?.t0 || 0; v.play().catch(() => {}); }; v.onerror = () => { m.textContent = 'Este navegador no puede reproducir el archivo.'; }; m.append(v); }
  else if (t.startsWith('image/')) { const i = new Image(); i.src = fileUrl; i.alt = file.name; m.append(i); }
  else { const a = document.createElement('a'); a.href = fileUrl; a.download = file.name; a.className = 'btn'; a.textContent = `Guardar ${file.name} para abrirlo`; m.append(a); }
}

// ---------------------------------------------------------------- one source
function openSource(id) {
  const s = K.get(id); if (!s) return; opened = { type: 'source', id }; const u = safeUrl(s.url), e = s.exif;
  show(`${head(`S${s.n} ${s.name}`)}<div class="dlg"><form data-form="source" style="display:grid;gap:12px">${fld('Nombre', `<input type="text" name="name" required maxlength="300" value="${esc(s.name)}">`)}${fld('Dirección web de origen', `<input type="url" name="url" value="${esc(s.url)}" placeholder="https://">`)}${fld('Cuándo se recopiló', `<input type="text" name="collected" value="${esc(s.collected)}" placeholder="2024-03-05 14:30">`)}${fld('Recopilado por', `<input type="text" name="collector" maxlength="80" value="${esc(s.collector)}">`)}${fld('Cómo se recopiló', `<textarea name="how" rows="3" placeholder="Por ejemplo: descargado con yt-dlp; captura de la página completa; enviado por quien lo filmó">${esc(s.how)}</textarea>`)}${fld('Nota', `<textarea name="note" rows="2">${esc(s.note)}</textarea>`)}<div class="acts"><button class="btn pri">Guardar cambios</button><button class="btn" type="button" data-act="del-source">Eliminar</button></div><div id="media"></div></form>
  <div><dl class="kv">${s.sha256 ? `<dt>SHA-256</dt><dd class="mono">${esc(s.sha256)}</dd><dt>Tamaño</dt><dd>${esc(s.size?.toLocaleString('es'))} bytes</dd>` : ''}${s.modified ? `<dt>Fecha del archivo</dt><dd>${esc(s.modified.slice(0, 16).replace('T', ' '))} UTC, según esta computadora</dd>` : ''}${e ? `${e.taken ? `<dt>Fecha de la cámara</dt><dd>${esc(e.taken)}, según la configuración de la cámara</dd>` : ''}${e.camera ? `<dt>Cámara</dt><dd>${esc(e.camera)}</dd>` : ''}${e.place ? `<dt>Posición de la cámara</dt><dd>${e.place.lat.toFixed(5)}, ${e.place.lng.toFixed(5)}</dd>` : ''}` : ''}<dt>Copia en el caso</dt><dd>${s.copy ? 'Sí, cifrada' : 'No'}</dd>${s.verified ? `<dt>Última comparación</dt><dd>${esc(s.verified)}</dd>` : ''}</dl>
    ${e?.place || e?.taken ? '<p class="hint">Los metadatos de una foto son fáciles de cambiar y las plataformas suelen eliminarlos. <button type="button" class="lnk" data-act="exif">Guardarlos como pista</button></p>' : ''}
    <div class="acts">${s.sha256 ? '<button class="btn" type="button" data-act="verify">Comparar con un archivo</button>' : '<button class="btn" type="button" data-act="attach">Agregar la página o el archivo guardado</button>'}${s.copy ? '<button class="btn" type="button" data-act="view-copy">Mostrar la copia</button><button class="btn" type="button" data-act="get-copy">Guardar la copia</button><button class="btn" type="button" data-act="drop-copy">Quitar la copia</button>' : s.sha256 ? '<button class="btn" type="button" data-act="keep">Guardar una copia en el caso</button>' : ''}</div>
    ${u ? `<div><p class="hint">Conserva la página antes de que cambie. Keepsake la copia desde tu propio navegador, tal como la ves, y la copia se queda contigo.</p><div class="acts"><a class="btn sm" target="_blank" rel="noopener noreferrer" href="../keepsake/#url=${encodeURIComponent(u)}">Conservar la página con Keepsake</a></div></div><div><p class="hint">También puedes recurrir a un archivo público. El archivo, y quizá el sitio, sabrán que a alguien le interesa la página, y cualquiera podrá abrir la copia.</p><div class="acts"><a class="btn sm" target="_blank" rel="noopener noreferrer" href="https://web.archive.org/web/*/${esc(u)}">Buscar copias archivadas</a><a class="btn sm" target="_blank" rel="noopener noreferrer" href="https://web.archive.org/save/${esc(u)}">Guardar en Internet Archive</a><a class="btn sm" target="_blank" rel="noopener noreferrer" href="https://archive.ph/?run=1&amp;url=${encodeURIComponent(u)}">Guardar en archive.today</a></div></div>` : ''}
    ${sendTo(null, s)}<div>${K.all('finding').filter(f => f.source === id).map(f => row(f, D())).join('')}</div></div></div>`);
}
const nowText = () => new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
// What Sidekick saved: its files become sources with a copy, its findings leads that point to the text they came from.
async function addSidekick(file) {
  const { sources, findings } = await readSidekick(file), ids = new Map(), before = K.all('source').length;
  for (const s of sources) {
    for (const f of s.files) {
      say(`Agregando ${f.file.name}.`);
      const got = await K.source({ file: f.file, sha256: f.sha256, name: f.file.name, url: s.url, collected: f.at, collector: who.get(), how: `${f.what}, guardado con Sidekick. ${s.how}`, note: s.title });
      if (!got.copy && f.file.size <= 200e6) await K.keep(got.id, f.file);
      if (!ids.has(s.id)) ids.set(s.id, got.id);
    }
    if (!ids.has(s.id) && s.url) ids.set(s.id, (await K.source({ url: s.url, name: s.title, collected: s.read, collector: who.get(), how: s.how })).id);
  }
  const r = findings.length ? await K.findings(findings.map(({ from, ...f }) => ({ ...f, source: ids.get(from) || null })), { who: who.get() }) : { added: 0, updated: 0 };
  say([`Fuentes agregadas: ${K.all('source').length - before}`, r.added && `pistas agregadas: ${r.added}`, r.updated && `ya estaban y se actualizaron: ${r.updated}`].filter(Boolean).join('; ') + '.');
}
async function addFiles(list) {
  const records = list.filter(f => /\.sidekick( ?\(\d+\))?\.zip$/i.test(f.name)); for (const f of records) await run(() => addSidekick(f));
  list = list.filter(f => !records.includes(f)); if (!list.length) return;
  let n = 0, had = 0;
  for (const f of list) await run(async () => {
    const before = K.all('source').length; say(`Leyendo ${f.name}.`);
    const s = await K.source({ file: f, collector: who.get() }, p => say(`Leyendo ${f.name}, ${Math.round(p * 100)} %.`));
    K.all('source').length > before ? n++ : had++;
    if (/jpe?g$/i.test(f.type) && !s.exif) { const e = readExif(await f.slice(0, 262144).arrayBuffer()); if (e) await K.edit(s.id, x => { x.exif = e; }); }
    if (f.size <= 200e6 && !s.copy) await K.keep(s.id, f);
    if (list.length === 1) openSource(s.id);
  });
  say(`Fuentes agregadas: ${n}${had ? `; ya estaban: ${had}` : ''}. Los archivos de hasta 200 MB se copian, cifrados, en el caso.`);
}
let after = null; const pick = (fn) => { after = fn; $('#one').click(); };

// ---------------------------------------------------------------- write-up
let saveT = null;
function writeChecks() {
  const fs = K.all('finding'), c = checkWriteup($('#wtext').value, fs), has = $('#wtext').value.trim();
  $('#cks').innerHTML = !has ? '<li>Todavía no hay nada escrito.</li>' : c.length ? c.map(x => `<li><span class="${x.kind}">${x.kind === 'bad' ? 'Problema' : 'Revisar'}</span>: “${esc(x.open)}” ${esc(x.message)}.</li>`).join('') : '<li class="ok-t">Cada párrafo se apoya en hallazgos verificados y con fuente.</li>';
}
async function flush() {
  clearTimeout(saveT); if (!saveT || !$('#wtext')) return; saveT = null;
  const text = toStored($('#wtext').value, K.all('finding')), title = $('#wtitle').value.trim();
  await run(async () => { await K.edit('meta', m => { m.writeup = text; m.title = title; }); const s = $('#wsaved'); if (s) s.textContent = `Guardado a las ${new Date().toLocaleTimeString('es')}.`; });
}

// ---------------------------------------------------------------- actions
const acts = {
  gate: () => B.openGate(), close: () => $('#dlg').close(),
  export: () => run(async () => { say('Preparando el archivo del caso.'); const f = await K.exportFile(); download(f, f.name); draw(); say(`Guardado como ${f.name}.`); }),
  share: () => run(async () => B.send('hrcshare', await K.exportFile())),
  merge: () => $('#open').click(),
  destroy: () => { if (confirm(`¿Eliminar «${K.current.label}» de este navegador, con sus hallazgos, fuentes y copias? No se puede deshacer. Un archivo de caso que hayas guardado en otro lugar no se ve afectado.`)) run(() => K.destroy(K.current.id)); },
  csv: () => download(findingsCsv(D(), B.NAMES), `${base()}-findings.csv`, 'text/csv'), manifest: () => download(sourcesCsv(K.all('source')), `${base()}-sources.csv`, 'text/csv'), geojson: () => download(geojson(K.all('finding')), `${base()}-places.geojson`, 'application/geo+json'),
  'to-events': () => { const d = D(); B.send('events', new File([findingsCsv({ ...d, findings: d.findings.filter(f => parseWhen(f.when) && f.place && f.status !== 'dismissed') }, B.NAMES, true)], `${base()}-timeline.csv`, { type: 'text/csv' })); },
  'new-finding': () => run(async () => { const r = await K.findings([{ title: 'Hallazgo nuevo' }], { who: who.get() }); openFinding(r.ids[0]); $('#dlg [name=title]').select(); }),
  'del-finding': () => { if (confirm('¿Eliminar este hallazgo? Para dejar constancia de que lo consideraste, mejor descártalo.')) run(async () => { const id = opened.id; $('#dlg').close(); await K.remove(id); }); },
  'del-source': () => { if (confirm('¿Eliminar esta fuente y su copia? Sus hallazgos se conservan, sin fuente.')) run(async () => { const id = opened.id; $('#dlg').close(); await K.remove(id); }); },
  'add-files': () => $('#add').click(),
  'add-link': () => run(async () => { const u = prompt('Dirección web de la fuente:'); if (!u) return; if (!safeUrl(u.trim())) return say('Un enlace empieza con http:// o https://.'); const s = await K.source({ url: u.trim(), collected: nowText(), collector: who.get() }); openSource(s.id); }),
  play: () => run(async () => { const f = K.get(opened.id); await media(await K.file(K.get(f.source)), f); }),
  'play-pick': () => pick(async (file) => { const f = K.get(opened.id), s = K.get(f.source); say('Comparando el archivo con el registrado.'); if (await K.hash(file) !== s.sha256) return say('Es un archivo distinto: su SHA-256 no coincide con el de la fuente.'); say('El archivo coincide.'); await media(file, f); }),
  verify: () => pick(async (file) => { const id = opened.id, same = await K.hash(file) === K.get(id).sha256; if (same) { await K.edit(id, s => { s.verified = `${nowText()}, idéntico`; }); openSource(id); } say(same ? 'Idéntico: el archivo no ha cambiado desde que se registró.' : 'Distinto: no es el archivo que se registró, o ha cambiado.'); }),
  attach: () => pick(async (file) => { const id = opened.id, sha = await K.hash(file), other = K.all('source').find(x => x.sha256 === sha); if (other) return say(`Este archivo ya está aquí como S${other.n}.`); await K.edit(id, s => { s.sha256 = sha; s.size = file.size; s.mime = file.type; s.kind = 'file'; s.modified = new Date(file.lastModified).toISOString(); }); await K.keep(id, file); openSource(id); }),
  keep: () => pick(async (file) => { const id = opened.id; await K.keep(id, file, p => say(`Guardando una copia cifrada, ${Math.round(p * 100)} %.`)); openSource(id); say('La copia está en el caso.'); }),
  'view-copy': () => run(async () => media(await K.file(K.get(opened.id)))), 'get-copy': () => run(async () => { const f = await K.file(K.get(opened.id)); download(f, f.name); }),
  'drop-copy': () => { if (confirm('¿Quitar la copia del caso? El nombre y el SHA-256 se conservan, pero si es tu única copia, perderás el archivo.')) run(async () => { const id = opened.id; await K.drop(id); openSource(id); }); },
  exif: () => run(async () => { const s = K.get(opened.id), e = s.exif; await K.findings([{ key: `exif:${s.id}`, title: `Metadatos de ${s.name}`, text: [e.taken && `Fecha de la cámara: ${e.taken}, sin zona horaria.`, e.camera && `Cámara: ${e.camera}.`, e.place && 'El archivo incluye una posición.'].filter(Boolean).join(' '), kind: 'place', place: e.place, when: e.taken?.slice(0, 16), tool: 'case', source: s.id, made: { by: 'los metadatos EXIF de la foto' } }], { who: who.get() }); say('Guardado como pista.'); }),
  'del-subject': () => { if (confirm('¿Eliminar este sujeto? Sus hallazgos se conservan.')) run(async () => { const id = opened.id; $('#dlg').close(); await K.remove(id); }); }
};
function openSubject(id) {
  const s = K.get(id); if (!s) return; opened = { type: 'subject', id };
  show(`${head(s.name)}<form class="pad" data-form="subject-edit">${fld('Nombre', `<input type="text" name="name" required maxlength="80" value="${esc(s.name)}">`)}${fld('Tipo', `<select name="kind">${KINDS.map(k => opt(k, KIND_NAMES[k], s.kind)).join('')}</select>`)}${fld('Qué se sabe y cómo se relacionaron los hallazgos', `<textarea name="about" rows="5">${esc(s.about)}</textarea>`)}<div class="acts"><button class="btn pri">Guardar cambios</button><button class="btn" type="button" data-act="del-subject">Eliminar</button></div></form>`);
}
const forms = {
  meta: async (f) => { who.set(f.who.value.trim()); await K.edit('meta', m => { m.question = f.question.value.trim(); m.who = f.who.value.trim(); }); if (f.label.value.trim() !== K.current.label) await K.rename(f.label.value); say('Guardado.'); },
  pass: async (f) => { if (f.p.value !== f.q.value) throw new Error('Las dos frases nuevas son distintas.'); await K.changePass(f.old.value, f.p.value); draw(); say('Se cambió la frase de contraseña. Guarda un archivo de caso nuevo, porque los anteriores conservan la frase antigua.'); },
  subject: async (f) => { await K.add('subject', { name: f.name.value.trim(), kind: f.kind.value, about: '' }); },
  'subject-edit': async (f) => { await K.edit(opened.id, s => { s.name = f.name.value.trim(); s.kind = f.kind.value; s.about = f.about.value.trim(); }); $('#dlg').close(); },
  finding: async (f) => {
    const when = f.when.value.trim(), place = f.place.value.trim(), p = place ? parsePlace(place) : null;
    if (when && !parseWhen(when)) throw new Error('Escribe la fecha como 2024, 2024-03, 2024-03-05 o 2024-03-05 14:30.'); if (place && !p) throw new Error('Escribe el lugar como latitud, longitud, por ejemplo 31.5010, 34.4660.');
    const subs = [...f.subj ? [f.subj].flat() : []].flatMap(x => x instanceof RadioNodeList ? [...x] : [x]).filter(x => x.checked).map(x => x.value);
    await K.edit(opened.id, r => { const t = f.title.value.trim(), x = f.text.value.trim(); if (t !== r.title || x !== r.text) r.edited = true; Object.assign(r, { title: t, text: x, note: f.note.value.trim(), when: when || null, place: p, source: f.source.value || null, subjects: subs }); }); openFinding(opened.id); say('Guardado.');
  },
  status: async (f, btn) => { const how = f.how.value.trim(), st = btn.value; if (st !== 'lead' && !how) { f.how.focus(); throw new Error(st === 'checked' ? 'Primero escribe cómo lo verificaste. Una marca sin motivo no se podrá defender después.' : 'Primero escribe por qué lo descartas.'); } if (dirty && !confirm('Cambiaste el hallazgo sin guardar. ¿Continuar y perder esos cambios?')) return; await K.setStatus(opened.id, st, how, who.get()); openFinding(opened.id); },
  source: async (f) => { if (f.url.value && !safeUrl(f.url.value)) throw new Error('Una dirección web empieza con http:// o https://.'); await K.edit(opened.id, s => { for (const k of ['name', 'url', 'collected', 'collector', 'how', 'note']) s[k] = f[k].value.trim(); }); openSource(opened.id); say('Guardado.'); },
  report: async (f) => { await flush(); const o = Object.fromEntries(['leads', 'dismissed', 'pictures', 'people'].map(k => [k, f[k].checked])); download(report(D(), o, B.NAMES), `${base()}-report.html`, 'text/html'); say('Se guardó el reporte. No está cifrado.'); }
};

if (!K?.supported) $('#view').innerHTML = '<div class="page"><div class="gate"><h1>Este navegador no puede guardar un caso</h1><p class="lede">El caso necesita cifrado y almacenamiento que este navegador, o esta dirección, no ofrece. Usa un navegador actualizado y abre la página por https.</p></div></div>';
else {
  await K.ready; K.on(() => { // another tab may have added something; never redraw under someone who is typing
    if (K.current && view === 'write' && $('#view').dataset.view === 'write') return writeChecks();
    if (K.current && document.activeElement?.closest?.('#view form')) return;
    draw();
  });
  draw();
  $('#lock').onclick = async () => { await flush(); K.lock(); };
  document.addEventListener('click', (e) => {
    const t = (sel) => e.target.closest(sel); let x;
    if (x = t('[data-act]')) acts[x.dataset.act]?.();
    else if (x = t('[data-go]')) go(x.dataset.go, x.dataset.filter && JSON.parse(x.dataset.filter));
    else if (x = t('[data-f]')) openFinding(x.dataset.f);
    else if (x = t('[data-s]')) openSource(x.dataset.s);
    else if (x = t('[data-subj]')) openSubject(x.dataset.subj);
    else if (x = t('[data-cite]')) { const w = $('#wtext'); w.setRangeText(`${/\S$/.test(w.value.slice(0, w.selectionStart)) ? ' ' : ''}[F${x.dataset.cite}]`, w.selectionStart, w.selectionEnd, 'end'); w.focus(); w.dispatchEvent(new Event('input', { bubbles: true })); }
    else if (x = t('[data-older]')) run(async () => { const i = +x.dataset.older; await flush(); await K.edit('meta', m => { const o = m.older.splice(i, 1)[0]; if (m.writeup) m.older.push({ at: new Date().toISOString(), text: m.writeup }); m.writeup = o.text; }); draw(); });
    else if (x = t('[data-send]')) B.send(x.dataset.send, { source: opened.type === 'source' ? opened.id : K.get(opened.id).source });
    else if (x = t('[data-sendf]')) B.send(x.dataset.sendf, { finding: opened.id });
  });
  document.addEventListener('submit', (e) => { const f = e.target.dataset.form; if (!f) return; e.preventDefault(); const b = e.submitter; document.activeElement?.blur(); run(async () => { await forms[f](e.target.elements, b); if (['meta', 'subject'].includes(f)) draw(); }); });
  document.addEventListener('input', (e) => {
    if (e.target.dataset.filt) { filt[e.target.dataset.filt] = e.target.value; draw(); }
    else if (e.target.id === 'wtext' || e.target.id === 'wtitle') { writeChecks(); $('#wsaved').textContent = 'Not saved yet.'; clearTimeout(saveT); saveT = setTimeout(flush, 700); }
    else if (e.target.id === 'tiles') { tiles = e.target.checked; run(drawMap); }
    else if (e.target.closest('[data-form=finding]')) dirty = true;
  });
  $('#dlg').addEventListener('close', () => { opened = null; dropUrl(); $('#media')?.replaceChildren(); });
  $('#add').onchange = (e) => { const l = [...e.target.files]; e.target.value = ''; addFiles(l); };
  $('#one').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f && after) run(() => after(f)); };
  $('#open').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) openCaseFile(f); };
  addEventListener('dragover', e => e.preventDefault());
  addEventListener('drop', (e) => { e.preventDefault(); const l = [...e.dataTransfer.files]; if (l.length === 1 && /\.kitcase$/i.test(l[0].name)) openCaseFile(l[0]); else if (!l.length) return; else if (K.current) addFiles(l); else say('Open a case first, then drop the files again.'); });
  addEventListener('beforeunload', (e) => { if (saveT) { flush(); e.preventDefault(); } });
}
async function openCaseFile(file) {
  await run(async () => {
    const h = await K.peek(file);
    show(`${head('Abrir un archivo de caso')}<form class="pad" id="openf"><p><b>${esc(h.label)}</b>, guardado: ${esc(String(h.exported).slice(0, 16).replace('T', ' '))} UTC.${(await K.list()).some(c => c.id === h.id) ? ' Este caso ya está en este navegador, así que se combinarán los dos.' : ''}</p>${fld('Frase de contraseña de este caso', '<input type="password" name="p" required autocomplete="current-password">')}<div class="acts"><button class="btn pri">Abrir</button></div></form>`);
    $('#openf').onsubmit = (e) => { e.preventDefault(); run(async () => {
      const r = await K.importFile(file, e.target.elements.p.value); $('#dlg').close(); go('overview');
      say(r.merged ? `Combinado. Registros agregados: ${r.added}; actualizados: ${r.updated}.${r.renumbered.length ? ` ${r.renumbered.map(([t, a, b]) => `${t[0].toUpperCase()}${a} ahora es ${t[0].toUpperCase()}${b}`).join(', ')}, porque el número estaba ocupado.` : ''}` : 'El caso está abierto.');
    }); };
  });
}
