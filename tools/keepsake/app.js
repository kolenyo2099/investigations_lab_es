// Keepsake's own page: it hands out the button, receives the copy that the button makes, adds what only a person can
// know, seals everything and saves it as one ZIP file. The work itself is in core.js and capture.js.
import { esc, safeUrl, hex, stamp, size, count, bookmark, readPack, zip, unzip, mhtml, CLOCKS, askClock, ownAddress, siteAddresses, owner, facts, viewable, sums, samePage, missing, kept, report, howTo, check } from './core.js';
const $ = (s) => document.querySelector(s), HERE = new URL('./', location.href).href, hash = (b) => window.KitCase.hash(b), MAC = /mac|iphone|ipad/i.test(navigator.userAgentData?.platform || navigator.platform);
let S = null; // the copy on the screen: { info, files: name -> Blob, sums: name -> SHA-256, added, handed, compared, notes, form, saved }
const urls = []; const link = (b) => { const u = URL.createObjectURL(b); urls.push(u); return u; };
const say = (t, bad) => { const p = $('#say'); p.textContent = t || ''; p.classList.toggle('err', !!bad); if (t) p.scrollIntoView({ block: 'nearest' }); };
const show = (id) => { for (const s of ['start', 'copy-of', 'checked']) $(`#${s}`).hidden = s !== id; $('#again').hidden = id === 'start'; $('#main').scrollTop = 0; };
const guard = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { console.warn(e); say(e.message || 'Algo salió mal.', true); } };
const LEARN = new URLSearchParams(location.search).has('learn'); // the step-by-step example: nothing is remembered, saved to the disk or asked about on the way out
const remember = (k, v) => { if (LEARN) return ''; try { return v === undefined ? localStorage.getItem(k) || '' : localStorage.setItem(k, v); } catch { return ''; } };
const unsaved = () => S && !S.saved && !LEARN;

// ---------------------------------------------------------------- the start: the button, an address, a file
const code = fetch('./capture.js').then(r => r.text()).then(t => bookmark(t, HERE)); code.then(b => { $('#button').href = b; }).catch(() => say('No se pudo preparar el botón. Vuelve a cargar esta página.', true));
$('#button').onclick = (e) => { e.preventDefault(); say('Este botón funciona desde la barra de marcadores. Arrástralo allí, ve a la página que quieres conservar y púlsalo estando en ella.'); };
$('#keys').innerHTML = MAC ? '<kbd>⌘</kbd> <kbd>Mayús</kbd> <kbd>B</kbd>' : '<kbd>Ctrl</kbd> <kbd>Mayús</kbd> <kbd>B</kbd>';
$('#copy').onclick = guard(async () => { await navigator.clipboard.writeText(await code); say('Botón copiado. Pégalo como la dirección de un marcador.'); });
$('#go').onsubmit = (e) => { e.preventDefault(); let u = $('#url').value.trim(); if (!safeUrl(u)) return say('Escribe la dirección completa de la página, empezando por https://', true); say(''); window.open(u, '_blank', 'noopener,noreferrer'); };
$('#pick').onclick = () => $('#file').click(); $('#file').onchange = guard(async (e) => { const f = [...e.target.files]; e.target.value = ''; await take(f); });
$('#sample').onclick = guard(async () => { say('Abriendo la muestra.'); await open(await (await fetch('./samples/bridge.keepsake')).blob(), 'file'); });
$('#again').onclick = () => { if (unsaved() && !confirm('Esta copia aún no se ha guardado. ¿Quieres abandonarla?')) return; S = null; urls.splice(0).forEach(u => URL.revokeObjectURL(u)); say(''); show('start'); };
addEventListener('beforeunload', (e) => { if (unsaved()) e.preventDefault(); });
let over = 0; addEventListener('dragenter', () => { over++; document.body.classList.add('dragging'); }); addEventListener('dragleave', () => { if (--over <= 0) { over = 0; document.body.classList.remove('dragging'); } });
addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', guard(async (e) => { e.preventDefault(); over = 0; document.body.classList.remove('dragging'); const f = [...e.dataTransfer.files]; if (f.length) await take(f); }));

async function take(list) {
  if (!list.length) return; say('Abriendo tus archivos.');
  if (!S && list.length === 1) {
    if (/\.keepsake$/i.test(list[0].name)) return open(list[0], 'file');
    if (/\.zip$/i.test(list[0].name)) return look(list[0]);
  }
  if (!S || S.saved && !S.info) S = { info: null, files: new Map(), sums: new Map(), added: [], handed: 'hand', notes: [], form: {} };
  for (const f of list) {
    if (/\.keepsake$/i.test(f.name)) throw new Error('Este archivo es una copia de una página. Termina primero este archivo y abre ese después.');
    const n = S.added.length + 1, ext = /\.([a-z0-9]{1,8})$/i.exec(f.name)?.[1].toLowerCase(), plain = f.name.replace(/\.[^.]*$/, '').normalize('NFKD').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50), name = `added/${n}${plain ? `-${plain}` : ''}.${ext && !/^html?$/.test(ext) ? ext : ext ? `${ext}.txt` : 'bin'}`;
    if (S.added.some(a => a.sha256 && a.size === f.size && a.was === f.name)) continue;
    const a = { name, was: f.name, size: f.size, type: f.type, modified: f.lastModified ? new Date(f.lastModified).toISOString() : '', sha256: await hash(f) }; S.files.set(name, f); S.sums.set(name, a.sha256); S.added.push(a);
    if (/\.mht(ml)?$/i.test(f.name)) { // the browser's own copy says what it is a copy of
      const top = await f.slice(0, 4000).text(), h = (k) => new RegExp(`^${k}: *(.+)$`, 'im').exec(top)?.[1].trim() || '', u = safeUrl(h('Snapshot-Content-Location')), t = h('Subject'); a.of = u; if (h('Date')) a.made = new Date(h('Date')).toISOString();
      if (S.info && u && u.split('#')[0] !== S.info.url.split('#')[0]) S.warn = `El archivo ${f.name} dice que es una copia de ${u}. Comprueba que guardaste la página correcta.`;
      if (S.info) await fill(a, f);
      if (!S.info) { S.form.url ||= u; let title = t; try { title = t.replace(/=\?utf-8\?Q\?(.*?)\?=\s*/gi, (m, x) => decodeURIComponent(x.replace(/_/g, ' ').replace(/=/g, '%'))); } catch {} S.form.title ||= title; }
    }
  }
  S.saved = null; draw(); say(S.warn || (S.info ? 'Añadido a este archivo.' : ''), !!S.warn); S.warn = null;
}

// Pictures and style sheets that the button was not allowed to read, taken out of the browser's own copy.
async function fill(a, file) {
  const has = await mhtml(file); let n = S.info.list.length; a.gave = 0;
  for (const i of S.info.list) { const b = !i.file && has.get(i.url); if (!b?.size) continue; const ext = { 'image/jpeg': 'jpg', 'image/svg+xml': 'svg', 'text/css': 'css' }[b.type] || /\/([a-z0-9]{2,5})$/.exec(b.type)?.[1] || 'bin', name = (() => { while (S.files.has(`files/${++n}.${ext}`)); return `files/${n}.${ext}`; })(); S.files.set(name, b); S.sums.set(name, await hash(b)); Object.assign(i, { file: name, size: b.size, type: b.type, out: a.name }); a.gave++; }
}

// ---------------------------------------------------------------- the copy arrives
async function open(blob, handed, origin) {
  const { info, files } = await readPack(blob), place = (n) => /^(dom|source|scrolled|frame-\d+)\.html$/.test(n) ? `original/${n}.txt` : n, all = new Map(), prints = new Map(); let same = 0, given = 0;
  for (const [i, f] of info.files.entries()) { if (i % 10 === 0) say(`Comparando el archivo ${i + 1} de ${info.files.length} con la página de origen.`); const b = files.get(f.name), h = await hash(b); if (f.sha256) { given++; if (f.sha256 === h) same++; } all.set(place(f.name), b); prints.set(place(f.name), h); }
  for (const f of info.frames) f.name = place(f.name); if (info.sent?.file) info.sent.file = place(info.sent.file); delete info.files;
  S = { info, files: all, sums: prints, added: [], handed, notes: [], form: {}, compared: given ? `${same.toLocaleString('es')} de ${count(given, 'archivo')} ${same === 1 ? 'tenía' : 'tenían'} la huella que se tomó en la página` : 'La página no pudo tomar huellas, así que se tomaron al llegar', broken: given - same };
  if (origin && new URL(info.url).origin !== origin) S.notes.push(`La copia la entregó ${origin}, que no es el sitio del que es copia.`);
  if (S.broken) S.notes.push(`${count(S.broken, 'archivo')} no ${S.broken === 1 ? 'tenía' : 'tenían'} la huella que se tomó en la página.`);
  draw(); say('');
}
if (location.hash === '#from-page' && window.opener) {
  const from = window.opener; say('La página está entregando su copia.');
  addEventListener('message', guard(async (e) => { if (e.source?.top !== from.top || !(e.data?.keepsake instanceof Blob)) return; from.postMessage('keepsake-got', e.origin); await open(e.data.keepsake, 'page', e.origin); from.postMessage('keepsake-done', e.origin); }));
  from.postMessage('keepsake-ready', '*'); // only says that this tab is open; the page's address is not known yet
} else if (/^#url=/.test(location.hash)) { try { $('#url').value = safeUrl(decodeURIComponent(location.hash.slice(5))); } catch {} }
if (location.hash) history.replaceState(null, '', location.pathname + location.search);

// ---------------------------------------------------------------- the copy on the screen
const ck = (kind, html) => `<li class="ck ${kind}"><span class="ic" aria-hidden="true">${kind === 'ok' ? '✓' : '!'}</span><div>${html}</div></li>`;
const addPicture = () => /firefox/i.test(navigator.userAgent) ? 'Vuelve a la página, pulsa el botón derecho del ratón y elige «Hacer captura de pantalla» y luego «Guardar página completa».' : /^((?!chrom).)*safari/i.test(navigator.userAgent) ? 'Vuelve a la página y elige «Exportar como PDF» en el menú Archivo.' : 'Vuelve a la página, abre la ventana de impresión y guarda la página como PDF.';
const saveKeys = MAC ? '⌘ S' : 'Ctrl S';
function draw() {
  const i = S.info, shots = i?.shots || [], title = i ? i.title || 'Página sin título' : S.form.title || 'Archivos que guardaste tú', address = i?.url || '';
  const tapes = i ? [...i.recorded, ...i.list.filter(x => x.at >= 0)].filter(x => S.files.has(x.file)) : [], lost = i ? missing(i) : [], parts = i ? kept(i) : [], answer = i ? [i.loaded, i.sent].find(x => x?.status && samePage(x.url, i.url))?.status : 0;
  $('#copy-of').innerHTML = `<div>
    <p class="eyebrow">${S.saved ? 'Esta copia está guardada.' : 'Esta copia solo está en esta pestaña hasta que la guardes.'}</p><h2>${esc(title)}</h2>${address ? `<p class="addr">${esc(address)}</p>` : ''}
    ${shots.length ? `<div class="pic" tabindex="0" role="region" aria-label="Imagen de la página">${shots.map((s, n) => `<img data-shot="${n}" alt="La página tal como se fotografió${shots.length > 1 ? `, parte ${n + 1}` : ''}">`).join('')}</div>` : ''}
    ${tapes.map((r, n) => `<video class="tape" controls preload="metadata" data-tape="${n}" aria-label="Video ${n + 1} de la página"></video>`).join('')}
    <h3>Qué contiene el archivo</h3><ul class="checks">
      ${i ? `${shots.length ? ck('ok', `Una imagen de ${i.page.whole === false ? 'la parte que estaba en pantalla' : 'la página'}, ${shots.map(s => `${s.width.toLocaleString('es')} × ${s.height.toLocaleString('es')}`).join(' y ')} píxeles, tomada el ${stamp(i.photographed.from)}.`) : S.added.some(a => /^image\/|pdf/.test(a.type)) ? '' : ck('warn', `Todavía no hay una imagen de la página, y el protocolo la pide. <p class="hint">${addPicture()} Después arrastra el archivo aquí.</p>`)}
      ${answer >= 400 ? ck('warn', `El sitio respondió con el error ${esc(answer)} al abrir esta página. Comprueba que es la página que querías y no un mensaje de error.`) : ''}
      ${ck(i.sent ? 'ok' : 'warn', i.sent ? 'El código de la página, tanto como lo envió el sitio como lo tenía tu navegador.' : 'El código de la página tal como lo tenía tu navegador. El sitio no permitió una segunda copia tal como lo envió.')}
      ${ck('ok', i.gone.length ? `El texto de la página, con ${count(i.gone.length, 'parte')} de más abajo que la página había vuelto a quitar al desplazarse.` : 'El texto de la página.')}
      ${parts.map(([k, [n, all]]) => ck(n === all || !/^(Imágenes|Videos|Archivos de sonido)/.test(k) || /^Videos/.test(k) && all - n <= i.recorded.length ? 'ok' : 'warn', `${esc(k)}: ${n.toLocaleString('es')} de ${all.toLocaleString('es')}.`)).join('')}
      ${i.recorded.length ? ck('ok', `${count(i.recorded.length, 'video')} ${i.recorded.length === 1 ? 'grabado' : 'grabados'} durante la reproducción.`) : ''}
      ${lost.length || i.outside.length ? ck('warn', `Sin copiar: ${[...lost.map(m => `${esc(m.what)} (${esc(m.why)})`), ...(i.outside.length ? [`${count(i.outside.length, 'parte')} de otro sitio`] : [])].join(', ')}.${lost.some(m => /video/.test(m.what)) ? '<p class="hint">Para conservar un video, abre su propia publicación o página, ponlo en marcha allí y vuelve a pulsar el botón. Keepsake podrá entonces copiarlo o grabarlo mientras se reproduce.</p>' : ''}${S.added.some(a => /\.mht/i.test(a.was)) || !i.outside.length && lost.every(m => /video/.test(m.what)) ? '' : `<p class="hint">Todavía puedes conservar ${lost.some(m => /video/.test(m.what)) ? 'el resto' : 'estos elementos'}. Vuelve a la página, pulsa ${saveKeys}, elige el formato «Página web, un solo archivo» y arrastra ese archivo aquí.</p>`}`) : ''}
      ${i.notes.map(n => ck(/^(Las barras y los recuadros|Bars and boxes)/.test(n) ? 'ok' : 'warn', esc(n))).join('')}${S.broken ? ck('bad', `${count(S.broken, 'archivo')} ${S.broken === 1 ? 'cambió' : 'cambiaron'} por el camino. Vuelve a hacer la copia.`) : ''}` : ''}
      ${S.added.map((a, n) => ck('ok', `${esc(a.was)}, ${size(a.size)}, añadido por ti. ${a.gave ? `De él ${a.gave === 1 ? 'salió' : 'salieron'} ${count(a.gave, 'archivo que faltaba', 'archivos que faltaban')}. ` : ''}${S.saved ? '' : `<button class="lnk" type="button" data-drop="${n}">Quitar</button>`}`)).join('')}
    </ul><p style="margin:16px 0 0"><button class="btn" type="button" id="more">Añadir un archivo</button></p>
  </div>${S.saved ? done() : form()}`;
  $('#copy-of').querySelectorAll('[data-shot]').forEach(img => { img.src = link(S.files.get(shots[+img.dataset.shot].name)); });
  $('#copy-of').querySelectorAll('[data-tape]').forEach(v => { v.src = link(S.files.get(tapes[+v.dataset.tape].file)); });
  $('#more').onclick = () => $('#file').click();
  $('#copy-of').querySelectorAll('[data-drop]').forEach(b => { b.onclick = () => { const [a] = S.added.splice(+b.dataset.drop, 1); for (const x of [a, ...(i?.list || []).filter(x => x.out === a.name).map(x => ({ name: x.file, x }))]) { S.files.delete(x.name); S.sums.delete(x.name); if (x.x) { delete x.x.file; delete x.x.out; } } hold(); draw(); }; });
  if (S.saved) wire(); else { $('#form').onsubmit = guard(async (e) => { e.preventDefault(); await seal(); }); $('#form').oninput = hold; }
  show('copy-of');
}
const hold = () => { const f = $('#form'); if (f) for (const e of f.elements) if (e.name) S.form[e.name] = e.type === 'checkbox' ? e.checked : e.value; };
function form() {
  const f = S.form, v = (k, d = '') => esc(f[k] ?? d), on = (k) => f[k] === false ? '' : 'checked', field = (name, label, hint = '', more = '', area = false) => `<label class="fld"><span>${label}</span>${area ? `<textarea name="${name}" rows="2">${v(name)}</textarea>` : `<input type="text" name="${name}" value="${v(name)}" autocomplete="off" ${more}>`}${hint ? `<span class="hint">${hint}</span>` : ''}</label>`;
  const newest = S.added.map(a => a.made || a.modified).sort().at(-1) || new Date().toISOString(), here = (t) => { const d = new Date(t); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
  if (f.collector == null) f.collector = remember('kit-who'); if (f.investigation == null) f.investigation = window.KitCase?.current?.label || '';
  let host = ''; try { host = new URL(S.info?.url || f.url).hostname; } catch {}
  return `<form class="rev-side" id="form"><h2>Completa el registro</h2>
    ${S.info ? '' : `${field('url', 'Dirección de la página', '', 'required inputmode="url" placeholder="https://"')}${field('title', 'Título de la página')}<label class="fld"><span>Cuándo la guardaste</span><input type="datetime-local" name="when0" required value="${v('when0', here(newest))}"></label>`}
    ${field('collector', 'Tu nombre', 'También valen iniciales o un número de personal, siempre que tu organización sepa de quién se trata.', 'required maxlength="120"')}
    ${field('investigation', 'Investigación')}
    ${field('why', 'Por qué conservas esta página', '', '', true)}
    ${field('account', 'Cuenta con la que iniciaste sesión', 'Déjalo vacío si no habías iniciado sesión. El archivo muestra la cuenta allí donde la muestre la página. Su código también puede contener claves de tu visita, así que cierra la sesión en el sitio antes de compartir el archivo; normalmente eso las inutiliza.')}
    <details ${f.when || f.where || f.author || f.basis || f.note ? 'open' : ''}><summary>Lo que sabes sobre el contenido</summary>
      ${field('when', 'Cuándo se creó')}${field('where', 'Dónde')}${field('author', 'Quién lo creó')}${field('basis', 'Cómo lo sabes', '', '', true)}${field('note', 'Algo más', '', '', true)}</details>
    <fieldset><legend>Qué consultar al guardar</legend>
      <label class="tick"><input type="checkbox" name="clock" ${on('clock')}><span>La hora, de dos relojes independientes<span class="hint">Firman la huella del archivo, lo que demuestra que existía en ese momento. Nunca ven la página.</span></span></label>
      <label class="tick"><input type="checkbox" name="ip" ${on('ip')}><span>La dirección de internet de esta computadora<span class="hint">El protocolo la pide. Se consulta a Cloudflare y la dirección queda en el archivo. No la incluyas si eso pudiera poner a alguien en peligro.</span></span></label>
      <label class="tick"><input type="checkbox" name="whois" ${on('whois')}><span>Quién administra el sitio<span class="hint">Se consulta a Cloudflare y al registro público de nombres sobre ${host ? `«${esc(host)}»` : 'el nombre del sitio'}.</span></span></label></fieldset>
    <button class="btn pri lg" id="seal">Sellar y guardar el archivo</button>
    <p class="hint">${S.handed === 'hand' ? 'Tus archivos no han salido de esta computadora.' : 'Hasta ahora, nada ha salido de tu computadora.'}</p></form>`;
}

// ---------------------------------------------------------------- seal and save
async function seal() {
  hold(); const f = S.form, i = S.info, url = i?.url || safeUrl(f.url.trim()), b = $('#seal'); if (!url) throw new Error('Escribe la dirección completa de la página, empezando por https://');
  b.disabled = true; const tell = (t) => { b.textContent = t; };
  try {
    remember('kit-who', f.collector.trim());
    const host = new URL(url).hostname, notes = [...S.notes], ask = async (on, what, fn) => { if (!on) return null; try { return await fn(); } catch (e) { notes.push(`${what} ${e.status || /^(dio|no dio|respondió|no tiene)/.test(e.message) ? e.message : 'no respondió'}.`); return null; } };
    tell('Consultando quién administra el sitio'); const [ip, addresses, who] = await Promise.all([ask(f.ip, 'El servicio de la dirección de internet de esta computadora', ownAddress), ask(f.whois && host, 'El servicio de las direcciones de internet del sitio', () => siteAddresses(host)), ask(f.whois && host.includes('.'), 'El registro de nombres de dominio', () => owner(host))]);
    if (!f.ip) notes.push('Quien recopiló decidió no registrar la dirección de internet de esta computadora.'); if (!f.whois) notes.push('Quien recopiló decidió no consultar quién administra el sitio.');
    tell('Creando una copia para consultar'); const text = async (n) => (await S.files.get(n)?.text()) ?? '', html = i ? await text('original/dom.html.txt') : '', out = new Map(S.files), prints = new Map(S.sums), put = async (n, v, type) => { const x = new Blob([v], { type }); out.set(n, x); prints.set(n, await hash(x)); };
    if (i) try { const info = structuredClone(i); await put('page.html', await viewable({ html, base: i.url, styles: i.styles, info, text }), 'text/html'); } catch (e) { console.warn(e); notes.push('No se pudo crear la copia para consultar. La imagen y los archivos originales están completos.'); }
    const now = new Date(), moment = i ? null : new Date(f.when0).toISOString(), shots = new Map((i?.shots || []).map(s => [s.name, s])), t = (k) => (f[k] || '').trim();
    const r = {
      format: 'keepsake-record', version: 1, tool: HERE,
      collection: { investigation: t('investigation'), collector: t('collector'), account: t('account'), why: t('why'), ip, started: i?.started || moment, ended: i?.ended || moment, sealed: now.toISOString(), zone: Intl.DateTimeFormat().resolvedOptions().timeZone, handed: S.handed, compared: S.compared || '', notes },
      target: { url, title: i?.title ?? t('title'), addresses: addresses || [], owner: who }, known: { when: t('when'), where: t('where'), author: t('author'), basis: t('basis'), note: t('note') },
      facts: i ? facts(html, url) : [], added: S.added.map(({ name, was, size, type, sha256, modified, of }) => ({ name, was, size, type, sha256, modified, of })), button: i
    };
    const rank = (n) => ['page.html', 'screenshot', 'text.txt', 'original/', 'files/', 'added/'].findIndex(p => n.startsWith(p)), names = [...out.keys()].sort((a, c) => rank(a) - rank(c) || a.localeCompare(c, 'en', { numeric: true }));
    const from = new Map(i ? [...i.list.filter(x => x.file).map(x => [x.file, x.out ? `${x.url}, extraído de ${x.out}` : x.width ? `${x.url}, ${x.width} × ${x.height} píxeles${x.sound ? '' : ', sin sonido'}` : x.url]), ...i.recorded.map(x => [x.file, `Grabado desde ${stamp(x.from)} hasta ${stamp(x.to)}${x.complete ? '' : ', detenido antes del final'}`]), ...i.frames.map(x => [x.name, x.url]), ['original/dom.html.txt', i.url], ...(i.gone.length ? [['original/scrolled.html.txt', i.url]] : []), ...(i.sent ? [[i.sent.file || 'original/source.html.txt', i.sent.url]] : [])] : []);
    r.files = names.map(n => ({ name: n, size: out.get(n).size, sha256: prints.get(n), ...(from.has(n) ? { from: from.get(n) } : {}), ...(shots.has(n) ? { width: shots.get(n).width, height: shots.get(n).height } : {}) }));
    await put('record.json', JSON.stringify(r, null, 1), 'application/json'); r.files.push({ name: 'record.json', size: out.get('record.json').size, sha256: prints.get('record.json') });
    const list = new Blob([sums(r.files)], { type: 'text/plain' }), print = await hash(list), digest = Uint8Array.from(print.match(/../g), x => parseInt(x, 16));
    tell('Pidiendo la hora'); const stamps = f.clock ? (await Promise.all(CLOCKS.map(c => ask(true, `El servicio de hora ${c.url}`, () => askClock(c, digest))))).filter(Boolean) : []; if (!f.clock) notes.push('Quien recopiló decidió no pedir un sello de tiempo independiente.');
    tell('Empaquetando'); const name = `${host.replace(/[^a-z0-9.-]/gi, '') || 'page'} ${(r.collection.started).slice(0, 16).replace(/[T:]/g, '-')}`; r.seal = { file: `${name}.zip`, sha256: print, stamps };
    const page = new Blob([report(r, await small(i?.shots?.[0] && S.files.get(i.shots[0].name)))], { type: 'text/html' }), folder = names.concat('record.json').map(n => [n, out.get(n)]);
    const pack = await zip([['report.html', page], ...folder, ['hashes.txt', list], ...stamps.map(s => [`seal/${s.id}.tsr`, s.token]), ['seal/how-to-check.txt', new Blob([howTo(r)])]], now);
    S.saved = { file: new File([pack], `${name}.zip`, { type: 'application/zip' }), page, r, thumb: await small(i?.shots?.[0] && S.files.get(i.shots[0].name), 320, 240) }; if (!LEARN) save(); say(''); draw();
  } finally { if (b.isConnected) { b.disabled = false; tell('Sellar y guardar el archivo'); } }
}
// The top of the picture, small enough to stand in the report or in the case.
async function small(blob, w = 900, most = 1500) {
  if (!blob) return ''; try { const m = await createImageBitmap(blob), k = Math.min(1, w / m.width), c = Object.assign(document.createElement('canvas'), { width: Math.round(m.width * k), height: Math.round(Math.min(m.height * k, most)) }), x = c.getContext('2d'); x.drawImage(m, 0, 0, m.width, c.height / k, 0, 0, c.width, c.height); m.close(); return c.toDataURL('image/jpeg', .82); } catch { return ''; }
}
const clock = (st) => { const s = st.map(x => x.behind).sort((a, b) => Math.abs(b) - Math.abs(a))[0]; return Math.abs(s) < 2 ? 'El reloj de tu computadora coincide con esta hora con una diferencia de menos de dos segundos.' : `El reloj de tu computadora está ${count(Math.round(Math.abs(s)), 'segundo')} ${s > 0 ? 'atrasado' : 'adelantado'}. El informe también lo indica.`; };
const save = () => { const a = Object.assign(document.createElement('a'), { href: link(S.saved.file), download: S.saved.file.name }); a.click(); };
function done() {
  const { file, r } = S.saved, c = r.collection, st = r.seal.stamps;
  return `<div class="rev-side" id="done"><h2>El archivo está guardado</h2><p style="margin:0">${esc(file.name)}, ${size(file.size)}, ${LEARN ? 'estaría ahora' : 'está'} en tu carpeta de descargas. Abre report.html dentro de él para leer todo sobre esta recopilación.</p>
    <ul class="checks" style="margin:0">
      ${ck('ok', `${count(r.files.length, 'archivo')}, cada uno con su propia huella (SHA-256).`)}
      ${st.length ? ck('ok', `${st.map(s => `${stamp(s.time)}, firmado por ${esc(s.by || s.service)}`).join('<br>')}<p class="hint">${clock(st)}</p>`) : ck('warn', c.notes.some(n => /decidió no pedir un sello de tiempo/.test(n)) ? 'No hay sello de tiempo independiente porque decidiste no incluirlo.' : 'Los relojes no respondieron, así que no hay sello de tiempo independiente. Puedes pulsar «Cambiar el registro» y volver a guardar.')}
      ${c.notes.filter(n => !/decidió no|servicio de hora/.test(n)).map(n => ck('warn', esc(n))).join('')}</ul>
    <p style="margin:0">Conserva este archivo tal como está y trabaja con una copia. Tener tres copias en dos lugares distintos es una buena costumbre.</p>
    <div class="acts"><button class="btn pri" type="button" data-kit-save>Guardar en el caso</button><button class="btn" type="button" id="read">Leer el informe</button><button class="btn" type="button" id="resave">Descargar de nuevo</button><button class="btn" type="button" id="change">Cambiar el registro</button></div>
    <p class="hint">Huella de la lista de archivos:</p><p class="print" style="margin:-10px 0 0">${esc(r.seal.sha256)}</p></div>`;
}
function wire() { $('#read').onclick = () => window.open(link(S.saved.page), '_blank', 'noopener'); $('#resave').onclick = save; $('#change').onclick = () => { S.saved = null; draw(); }; }

// ---------------------------------------------------------------- checking an archive
async function look(file) {
  say('Comparando cada archivo con su huella.'); const c = await check(await unzip(file), hash), bad = c.rows.filter(r => r.state !== 'same'), r = c.record, row = (k, v) => v ? `<tr><th scope="row">${esc(k)}</th><td>${v}</td></tr>` : '', fine = !bad.length && !c.extra.length && c.rows.length, dated = c.stamps.some(s => s.fits);
  $('#checked').innerHTML = `<div><p class="eyebrow">${esc(file.name)}</p><h2>${!fine ? 'Este archivo no está como se selló' : dated ? 'Nada ha cambiado desde que se selló este archivo' : 'Los archivos coinciden con la lista de este archivo'}</h2>
    <ul class="checks">${ck(bad.length ? 'bad' : 'ok', `${(c.rows.length - bad.length).toLocaleString('es')} de ${count(c.rows.length, 'archivo')} ${c.rows.length - bad.length === 1 ? 'tiene' : 'tienen'} la huella que figura en la lista.`)}
      ${bad.map(x => ck('bad', `${esc(x.name)} ${x.state === 'missing' ? 'falta' : 'se modificó'}.`)).join('')}${c.extra.map(n => ck('bad', `${esc(n)} no está en la lista. Alguien lo añadió después.`)).join('')}
      ${c.stamps.map(s => s.time ? ck(s.fits ? 'ok' : 'bad', s.fits ? `La lista de huellas existía el ${stamp(s.time)}, según ${esc(s.by || s.name)}.` : `${esc(s.name)} es un sello de tiempo de otra lista de archivos.`) : ck('warn', `No se pudo leer ${esc(s.name)}.`)).join('') || ck('warn', 'El archivo no tiene un sello de tiempo independiente, así que no demuestra cuándo se creó.')}</ul>
    ${r ? `<h3>Qué dice el registro</h3><table class="t"><tbody>${row('Dirección web', esc(r.target?.url))}${row('Título', esc(r.target?.title))}${row('Recopilado', r.collection?.started ? stamp(r.collection.started) : '')}${row('Sellado', r.collection?.sealed ? stamp(r.collection.sealed) : '')}${row('Recopilado por', esc(r.collection?.collector))}${row('Investigación', esc(r.collection?.investigation))}</tbody></table>` : ''}</div>
    <div class="rev-side"><h2>Qué significa esta comprobación</h2><p style="margin:0">${c.stamps.length ? 'Quien cambie un archivo tiene que cambiar también la lista, y entonces los sellos de tiempo dejan de coincidir. Por eso hay que fijarse en las horas de la izquierda.</p><p style="margin:0">Esta página lee los sellos de tiempo, pero no comprueba sus firmas. El archivo how-to-check.txt que va dentro tiene el comando para hacerlo.' : 'Sin un sello de tiempo, alguien podría haber cambiado a la vez un archivo y la lista. Si anotaste la huella de abajo cuando se creó el archivo, todavía puedes compararla.'}</p>
    <p style="margin:0">El informe no está en la lista, porque muestra la huella de la propia lista; compáralo con el registro de la izquierda.</p><p class="hint">Huella de la lista de archivos:</p><p class="print" style="margin:-10px 0 0">${esc(c.print)}</p></div>`;
  show('checked'); say('');
}

// ---------------------------------------------------------------- the case file
window.kitCase = {
  file: () => S?.saved?.file || null, receive: guard((f) => take([f])),
  offer: () => { if (!S?.saved) return []; const { file, r, thumb } = S.saved, c = r.collection; return [{ key: `keepsake:${r.seal.sha256}`, kind: 'image', title: `Página web conservada: ${r.target.title || r.target.url}`.slice(0, 200), text: `${r.target.url}, recopilada el ${stamp(c.started)} por ${c.collector}. ${count(r.files.length, 'archivo')}, huella de la lista ${r.seal.sha256}. ${r.seal.stamps.map(s => `Sello de tiempo ${stamp(s.time)}, firmado por ${s.by || s.service}.`).join(' ')}`.trim(), when: c.started.slice(0, 10), link: r.target.url, thumb: thumb || null, made: { by: 'Keepsake' }, source: { file, name: r.target.title || r.target.url, url: r.target.url, collected: c.started, collector: c.collector, how: 'Conservada con Keepsake desde el navegador de quien la recopiló. El archivo incluye el informe.' } }]; }
};
