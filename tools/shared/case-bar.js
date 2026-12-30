// The case controls that every tool shows in its kit strip: open a case, save findings to it, and pass a
// file on to another tool. kit-context.js loads this after case-core.js.
//
// A tool takes part by setting window.kitCase (all parts optional):
//   offer()          -> drafts to save, or a promise of them. A draft: { key, title, text, kind, at:{t0,t1}|{page},
//                       place:{lat,lng}, when, link, thumb, made:{by}, data, source:{file|url|sha256|name}, concerns:[name], pick:false }
//                       key makes a second save update the first; pick:false leaves it unticked.
//   file()           -> the File that is open, so it can be sent to another tool or kept in the case
//   receive(file)    -> take a file sent from another tool, when setting the tool's file input is not enough
//   Inside a tool's own dialog, a button with data-kit-save opens the save dialog on top of it.
//   window gets a "kit-case" event whenever the case opens, changes or locks.
// The dialog lives in a shadow root and its style in a constructed sheet, so no tool's CSS or CSP gets in the way.
(() => {
  const K = window.KitCase; if (!K?.supported) return;
  const BASE = new URL('../', document.querySelector('script[data-tool]').src).href; // tools/
  const me = document.querySelector('script[data-tool]').dataset.tool;
  // folder, name, what its file input takes, and where that input is
  const IMG = /^image\//, VID = /^video\/|\.(mp4|m4v|mov|webm|mkv)$/i, AUD = /^audio\/|\.(mp3|m4a|wav|ogg|opus|flac)$/i, DOC = /\.(pdf|docx|txt|md|html?)$/i;
  const TOOLS = {
    keepsake: ['keepsake', 'Keepsake', [/\.(keepsake|mhtml?|html?|zip)$/i], '#file'],
    ocr: ['ocr', 'Lector de texto', [IMG, /\.pdf$/i], '#file'], autobolt: ['autobolt', 'AutoBolt', [IMG], 'input[type=file][accept="image/*"]'], geolocator: ['geolocator', 'Geolocator', [IMG], '#imageUpload'],
    'same-same': ['same-same', 'Same Same', [IMG, VID, AUD], '#file'], standpoint: ['standpoint', 'Standpoint', [IMG, VID], '#file'],
    skyline: ['skyline', 'Skyline Finder', [IMG], '#file'], videologue: ['videologue', 'Videologue', [VID], '#file'], transcriber: ['transcribe', 'HRC Transcribir', [AUD, VID], '#file'],
    censorama: ['censorama', 'Censorama', [VID], '#file'], jepajepa: ['jepajepa', 'Jepa! Jepa!', [IMG, VID], '#file'], translate: ['translate', 'HRC Traducir', [/\.(pdf|docx|txt)$/i], '#file'],
    'b-rag': ['b-rag', 'B-RAG', [DOC], '#file'], embedscape: ['embedscape', 'EmbedScape', [/\.(csv|tsv|xlsx?|ndjson|jsonl|txt|md|pdf|json)$/i, IMG, VID, AUD], '#file'], events: ['events', 'Explorador de datos de eventos', [/\.(csv|tsv)$/i], '#file'],
    surfer: ['surfer', 'Schuim Surfer', [/\.(ndjson|jsonl|csv)$/i], '#file-input'], hrcshare: ['hrcshare', 'HRC Share', [/./], '#fileInput']
  };
  const NAMES = { queryforge: 'QueryForge', kiln: 'Kiln', 'ch-ch-changes': 'Ch-Ch-Changes', sidekick: 'Sidekick', case: 'Expediente', ...Object.fromEntries(Object.entries(TOOLS).map(([k, v]) => [k, v[1]])) };
  const takes = (id, f) => TOOLS[id][2].some(re => re.test(f.type || '') || re.test(f.name || ''));

  const h = (tag, props = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) if (v != null && v !== false) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : k in e && k !== 'list' ? e[k] = v : e.setAttribute(k, v);
    e.append(...kids.flat(Infinity).filter(x => x != null && x !== false)); return e;
  };
  const size = (b) => b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b >= 1e6 ? `${Math.round(b / 1e6)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`;
  const clock = (s) => { s = Math.floor(s); const p = (n) => String(n).padStart(2, '0'); return `${s >= 3600 ? Math.floor(s / 3600) + ':' : ''}${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`; };
  const plural = (n, one, many = one + 's') => `${n.toLocaleString('es')} ${n === 1 ? one : many}`;
  const where = (d) => [d.at?.t0 != null && (d.at.t1 > d.at.t0 + 1 ? `${clock(d.at.t0)} a ${clock(d.at.t1)}` : clock(d.at.t0)), d.at?.page && `página ${d.at.page}`, d.place && `${d.place.lat.toFixed(5)}, ${d.place.lng.toFixed(5)}`, d.when].filter(Boolean).join(' · ');

  // ---------------------------------------------------------------- strip
  const box = h('span'); box.style.cssText = 'margin-left:auto;display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center';
  const btnCss = 'all:revert;font:600 13px/1.3 inherit;font-family:inherit;height:24px;padding:0 10px;border-radius:3px;border:1px solid #1747a6;background:#1747a6;color:#fff;cursor:pointer;margin:0';
  const btn = (text, fn, title) => { const b = h('button', { type: 'button', textContent: text, title, onclick: fn }); b.style.cssText = btnCss; return b; };
  const note = h('span', { role: 'status' }); note.style.cssText = 'color:#0a7b5e;font-weight:600'; let noteT;
  const say = (t) => { note.textContent = t; clearTimeout(noteT); noteT = setTimeout(() => { note.textContent = ''; }, 8000); };
  let known = 0;
  function draw() {
    if (me === 'case') return;
    const a = h('a', { href: BASE + 'case/', textContent: K.current ? `Caso: ${K.current.label.length > 32 ? K.current.label.slice(0, 31) + '…' : K.current.label}` : '¿Qué es un caso?' });
    a.style.cssText = 'color:#1747a6;text-decoration:underline;text-underline-offset:2px';
    // On phones the button alone is enough: its dialog says what a case is.
    if (!K.current && matchMedia('(max-width: 640px)').matches) a.hidden = true, a.style.display = 'none';
    // A tool may hold unsaved work, so the case opens beside it. The new tab starts from a copy of this tab's session, key included.
    a.onclick = (e) => { if (K.current) { e.preventDefault(); window.open(a.href, '_blank'); } };
    box.replaceChildren(note, a, K.current ? btn('Guardar en el caso', () => openSave(), 'Guarda lo que encontró esta herramienta o escribe un hallazgo a mano') : btn(known ? 'Abrir tu caso' : 'Empezar un caso', () => openGate(), 'Guarda lo que encuentres en todas las herramientas en un solo registro cifrado en este navegador'));
  }
  const strip = () => { const s = document.querySelector('.kit-context'); if (s && box.parentNode !== s) s.append(box); return s; };
  const refresh = async () => { known = (await K.list().catch(() => [])).length; draw(); };
  K.on(refresh); K.ready.then(refresh); matchMedia('(max-width: 640px)').addEventListener('change', () => draw());
  K.on(() => dispatchEvent(new Event('kit-case'))); K.ready.then(() => dispatchEvent(new Event('kit-case')));
  document.addEventListener('click', (e) => { if (e.target.closest?.('[data-kit-save]')) openSave(); });
  if (!strip()) { const mo = new MutationObserver(() => { if (strip()) mo.disconnect(); }); mo.observe(document.documentElement, { childList: true, subtree: true }); }

  // ---------------------------------------------------------------- dialog
  const CSS = `:host{all:initial}*{box-sizing:border-box}dialog{font:14px/1.45 "Public Sans",system-ui,sans-serif;color:#0f1720;background:#fff;border:1px solid #7a8491;border-radius:3px;padding:0;width:min(680px,calc(100vw - 24px));max-height:calc(100dvh - 24px);overflow:auto}
dialog::backdrop{background:rgba(8,17,31,.55)}header,footer{position:sticky;background:#fff;padding:12px 18px;display:flex;gap:10px;align-items:center;z-index:2}header{top:0;border-bottom:1px solid #cdd3db}footer{bottom:0;border-top:1px solid #cdd3db;flex-wrap:wrap}
h2{margin:0;font-size:18px;flex:1}h3{margin:0 0 4px;font-size:14px}.b{padding:14px 18px;display:grid;gap:14px}p{margin:0}.hint{color:#4b5563;font-size:13.5px}.err{color:#b3261e;font-weight:600}.ok{color:#0a7b5e;font-weight:600}
button,input,select,textarea{font:inherit;color:inherit}button{height:32px;padding:0 12px;border-radius:3px;border:1px solid #7a8491;background:#fff;font-weight:600;font-size:13px;cursor:pointer}button:hover{background:#f4f5f7}button.pri{background:#1747a6;border-color:#1747a6;color:#fff}button:disabled{opacity:.45;cursor:not-allowed}
button.lnk{border:0;background:none;padding:0;height:24px;color:#1747a6;text-decoration:underline;font-weight:400}label.f{display:grid;gap:4px;font-weight:600;font-size:13.5px}label.f input,label.f select,label.f textarea{font-weight:400;border:1px solid #7a8491;border-radius:3px;padding:6px 9px;width:100%;background:#fff}textarea{min-height:64px;resize:vertical}
:focus-visible{outline:2px solid #0f1720;outline-offset:2px;box-shadow:0 0 0 5px #ffe26a}.list{border:1px solid #cdd3db;border-radius:3px;max-height:38vh;overflow:auto}.row{display:grid;grid-template-columns:18px auto minmax(0,1fr);gap:2px 10px;padding:8px 10px;border-top:1px solid #cdd3db;cursor:pointer;align-items:start}.row:first-child{border-top:0}.row img{width:56px;height:42px;object-fit:contain;background:#f4f5f7}.row b{overflow-wrap:anywhere}.row .x{color:#4b5563;font-size:13px;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.chips{display:flex;flex-wrap:wrap;gap:6px 14px}.chips label,.chk{display:inline-flex;gap:6px;align-items:flex-start}.acts{display:flex;flex-wrap:wrap;gap:6px 8px}details{border-top:1px solid #cdd3db;padding-top:10px}summary{cursor:pointer;font-weight:600}details>*+*{margin-top:10px}a{color:#1747a6}.sp{flex:1}`;
  let dlg = null;
  function dialog(title, body, foot) {
    if (!dlg) {
      const host = h('div'); document.body.append(host); const root = host.attachShadow({ mode: 'open' });
      const sheet = new CSSStyleSheet(); sheet.replaceSync(CSS); root.adoptedStyleSheets = [sheet];
      dlg = h('dialog'); root.append(dlg);
      // Tools listen for keys and drops on the page; typing here must not reach them.
      for (const ev of ['keydown', 'keyup', 'keypress', 'paste']) host.addEventListener(ev, e => e.stopPropagation());
    }
    dlg.setAttribute('aria-label', title);
    dlg.replaceChildren(h('header', {}, h('h2', { textContent: title }), h('button', { type: 'button', textContent: 'Cerrar', onclick: () => dlg.close() })), h('div', { className: 'b' }, body), ...(foot ? [h('footer', {}, foot)] : []));
    if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
    return dlg;
  }
  const field = (label, el) => h('label', { className: 'f' }, label, el);

  // Open or start a case, then carry on with what the person was doing.
  async function openGate(then) {
    const cases = await K.list(), msg = h('p', { className: 'err', role: 'alert' });
    const go = (fn) => async (e) => { e.preventDefault(); const b = e.target.querySelector('button.pri'); b.disabled = true; msg.textContent = ''; try { await fn(e.target.elements); dlg.close(); say('El caso está abierto.'); then?.(); } catch (x) { msg.textContent = x.message; } b.disabled = false; };
    const start = h('form', { onsubmit: go(async (f) => { if (f.p.value !== f.q.value) throw new Error('Las dos frases de contraseña son distintas.'); await K.create(f.n.value, f.p.value); }) },
      h('div', { className: 'b', style: 'padding:0' },
        field('Nombre del caso', h('input', { name: 'n', required: true, maxLength: 80, autocomplete: 'off' })),
        h('p', { className: 'hint', textContent: 'El nombre se muestra antes de escribir la frase de contraseña, así que elige uno que no revele nada.' }),
        field('Frase de contraseña', h('input', { name: 'p', type: 'password', required: true, minLength: K.MIN_PASS, autocomplete: 'new-password' })), field('La misma frase otra vez', h('input', { name: 'q', type: 'password', required: true, autocomplete: 'new-password' })),
        h('p', { className: 'hint', textContent: `Al menos ${K.MIN_PASS} caracteres; cuatro o cinco palabras al azar funcionan bien. Nadie puede recuperarla, y sin ella el caso no se puede leer.` }),
        h('div', {}, h('button', { className: 'pri', textContent: 'Empezar el caso' }))));
    const unlock = !!cases.length && h('form', { onsubmit: go((f) => K.unlock(f.c.value, f.p.value)) },
      h('div', { className: 'b', style: 'padding:0' }, field('Caso', h('select', { name: 'c' }, cases.map(c => h('option', { value: c.id, textContent: `${c.label}, iniciado el ${c.created.slice(0, 10)}` })))),
        field('Frase de contraseña', h('input', { name: 'p', type: 'password', required: true, autocomplete: 'current-password' })), h('div', {}, h('button', { className: 'pri', textContent: 'Abrir' }))));
    dialog(cases.length ? 'Abrir tu caso' : 'Empezar un caso', [
      h('p', { textContent: 'Un caso reúne en un solo lugar lo que encuentras con todas las herramientas del kit: las fuentes, los hallazgos y las personas, vehículos y lugares a los que se refieren. Está cifrado y se queda en este navegador.' }),
      msg, unlock, cases.length ? h('details', {}, h('summary', { textContent: 'Empezar otro caso' }), start) : start]);
    dlg.querySelector('input').focus();
  }

  const ask = async (name, ...a) => { try { return await (window.kitCase?.[name] || ADAPT[me]?.[name])?.(...a); } catch (e) { console.warn('This tool could not hand over its results:', e); } };

  async function openSave() {
    if (!K.current) return openGate(openSave);
    const drafts = (await ask('offer')) || [], file = await ask('file'), sources = K.all('source'), subjects = K.all('subject');
    const ticks = drafts.map(d => h('input', { type: 'checkbox', checked: d.pick !== false }));
    const go = h('button', { type: 'button', className: 'pri' }), msg = h('p', { role: 'status', className: 'hint' });
    const title = h('input', { maxLength: 200, oninput: () => count() }), text = h('textarea', {}), noteEl = h('textarea', {}), newSubj = h('input', { maxLength: 80, placeholder: 'Por ejemplo: camioneta blanca, placa termina en 47' });
    const own = drafts.find(d => d.source)?.source, ownName = own && (own.file?.name || own.name || own.url) || file?.name;
    const src = h('select', {}, h('option', { value: '', textContent: ownName ? `${ownName} (abierto en esta herramienta)` : 'Todavía sin fuente' }), sources.map(s => h('option', { value: s.id, textContent: `S${s.n} ${s.name}` })));
    const kept = file && h('input', { type: 'checkbox' }), subj = subjects.map(s => [s, h('input', { type: 'checkbox' })]);
    const count = () => { const n = ticks.filter(t => t.checked).length + (title.value.trim() ? 1 : 0); go.textContent = n ? `Guardar ${plural(n, 'hallazgo')}` : kept?.checked ? 'Guardar el archivo' : 'Guardar'; go.disabled = !n && !kept?.checked; };
    const all = (v) => { ticks.forEach(t => { t.checked = v; }); count(); };
    const list = drafts.map((d, i) => h('label', { className: 'row' }, ticks[i], d.thumb ? h('img', { src: d.thumb, alt: '' }) : h('span'), h('span', {}, h('b', { textContent: d.title }), where(d) && h('span', { className: 'x', textContent: where(d) }), d.text && h('span', { className: 'x', textContent: d.text.slice(0, 300) }))));
    ticks.forEach(t => t.addEventListener('change', count)); kept?.addEventListener('change', count);
    go.onclick = async () => {
      go.disabled = true; msg.className = 'hint'; msg.textContent = 'Guardando.';
      try {
        const chosen = drafts.filter((_, i) => ticks[i].checked), ids = subj.filter(([, t]) => t.checked).map(([s]) => s.id);
        if (newSubj.value.trim()) ids.push((await K.add('subject', { name: newSubj.value.trim(), kind: 'Something else', about: '' })).id);
        if (title.value.trim()) chosen.push({ title: title.value.trim(), text: text.value.trim(), kind: 'note', tool: me, source: own || (file ? { file } : null) });
        const got = new Map(), part = (p) => { msg.textContent = `Calculando el SHA-256 del archivo, ${Math.round(p * 100)} %.`; };
        const find = async (s) => { if (src.value) return src.value; if (!s) return null; const k = s.file || s.url || s.sha256 || s.name; if (!got.has(k)) got.set(k, (await K.source(s, part)).id); return got.get(k); };
        for (const d of chosen) d.sourceId = await find(d.source);
        const named = new Map(K.all('subject').map(s => [s.name.toLowerCase(), s.id]));
        for (const d of chosen) if (d.concerns) { d.subjects = []; for (const n of d.concerns) { const k = n.toLowerCase(); if (!named.has(k)) named.set(k, (await K.add('subject', { name: n, kind: 'Something else', about: '' })).id); d.subjects.push(named.get(k)); } }
        const res = chosen.length && await K.findings(chosen.map(({ sourceId, pick, concerns, ...d }) => ({ ...d, tool: d.tool || me, source: sourceId })), { subjects: ids, note: noteEl.value.trim(), who: who() });
        if (kept?.checked) { const s = src.value || (await K.source({ file }, part)).id; await K.keep(s, file, p => { msg.textContent = `Guardando una copia cifrada, ${Math.round(p * 100)} %.`; }); }
        dlg.close();
        say(!res ? 'El archivo está en el caso.' : [res.added && `${plural(res.added, 'hallazgo')} ${res.added === 1 ? 'guardado como pista' : 'guardados como pistas'}`, res.updated && `${res.updated} ya ${res.updated === 1 ? 'estaba, actualizado' : 'estaban, actualizados'}`].filter(Boolean).join('; ') + '.');
      } catch (e) { msg.className = 'err'; msg.textContent = e.message; go.disabled = false; }
    };
    dialog(`Guardar en ${K.current.label}`, [
      drafts.length ? h('div', {}, h('h3', { textContent: `Lo que ${NAMES[me]} tiene ahora` }), h('div', { className: 'list' }, list), drafts.length > 1 && h('p', { className: 'acts' }, h('button', { type: 'button', className: 'lnk', textContent: 'Marcar todos', onclick: () => all(true) }), h('button', { type: 'button', className: 'lnk', textContent: 'Desmarcar todos', onclick: () => all(false) })))
        : h('p', { className: 'hint', textContent: ADAPT[me]?.empty || `${NAMES[me]} todavía no tiene resultados que guardar. Igual puedes anotar lo que ves.` }),
      h('details', { open: !drafts.length }, h('summary', { textContent: 'Escribir un hallazgo a mano' }), field('Lo que encontraste, en una línea', title), field('Detalles', text)),
      field('Encontrado en', src),
      h('details', { open: !!subj.length }, h('summary', { textContent: 'A quién o a qué se refiere' }), subj.length ? h('div', { className: 'chips' }, subj.map(([s, t]) => h('label', {}, t, s.name))) : null, field('Agregar una persona, vehículo, lugar u objeto', newSubj)),
      field('Nota (opcional)', noteEl),
      kept && h('label', { className: 'chk' }, kept, h('span', {}, `Guardar en el caso una copia cifrada de ${file.name} (${size(file.size)})`, h('br'), h('span', { className: 'hint', textContent: 'Así el caso puede reproducirlo y pasarlo a otras herramientas. Sin copia solo conserva el nombre y la huella digital.' }))),
      file && sendList(file) && h('details', {}, h('summary', { textContent: 'Abrir este archivo en otra herramienta' }), sendList(file)),
      h('p', { className: 'hint', textContent: 'Todo se guarda como pista. En el caso lo marcas como verificado e indicas cómo lo comprobaste.' })
    ], [go, msg]);
    count();
  }
  const who = () => { try { return localStorage.getItem('kit-who') || ''; } catch { return ''; } };

  // ---------------------------------------------------------------- passing a file on
  const waiting = new Map(); // opened window -> File
  function send(to, payload) {
    const old = sessionStorage.getItem('kit-open'); // window.open copies this tab's session, so the note travels with it
    sessionStorage.setItem('kit-open', JSON.stringify({ to, ...(payload instanceof File ? { via: 'opener' } : payload) }));
    const w = window.open(`${BASE}${TOOLS[to][0]}/`, '_blank');
    old ? sessionStorage.setItem('kit-open', old) : sessionStorage.removeItem('kit-open');
    if (!w) return alert('El navegador bloqueó la pestaña nueva. Permite las ventanas emergentes en este sitio e inténtalo de nuevo.');
    if (payload instanceof File) waiting.set(w, payload);
  }
  const targets = (f) => Object.keys(TOOLS).filter(id => id !== me && takes(id, f));
  const sendList = (f) => { const t = targets(f); return t.length ? h('div', { className: 'acts' }, t.map(id => h('button', { type: 'button', textContent: TOOLS[id][1], onclick: () => send(id, f) }))) : null; };
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data?.kit) return;
    if (e.data.kit === 'ready' && waiting.has(e.source)) { e.source.postMessage({ kit: 'file', file: waiting.get(e.source) }, location.origin); waiting.delete(e.source); }
    if (e.data.kit === 'file' && e.source === window.opener && e.data.file instanceof File) deliver(e.data.file);
  });
  async function deliver(file) {
    if (window.kitCase?.receive) return window.kitCase.receive(file);
    const sel = TOOLS[me]?.[3]; let inp = null;
    for (let i = 0; i < 50 && !(inp = document.querySelector(sel)); i++) await new Promise(r => setTimeout(r, 100));
    if (!inp) return say(`No se pudo pasar ${file.name}. Elígelo a mano.`);
    const dt = new DataTransfer(); dt.items.add(file); inp.files = dt.files;
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  }
  (async () => {
    let o; try { o = JSON.parse(sessionStorage.getItem('kit-open')); } catch {}
    if (!o || o.to !== me) return;
    sessionStorage.removeItem('kit-open');
    if (document.readyState !== 'complete') await new Promise(r => addEventListener('load', r, { once: true }));
    await K.ready; await window.kitCase?.ready; await new Promise(r => setTimeout(r, 200));
    try {
      if (o.via === 'opener') window.opener?.postMessage({ kit: 'ready' }, location.origin);
      else if (o.source) { say('Abriendo el archivo del caso.'); const f = await K.file(K.get(o.source)); if (f) await deliver(f); }
      else if (o.finding) { const f = K.get(o.finding); if (f) await deliver(new File([f.text || f.title], `F${f.n}.txt`, { type: 'text/plain' })); }
    } catch (e) { say(`No se pudo abrir el archivo: ${e.message}`); }
  })();

  // ---------------------------------------------------------------- the three tools that exist here only as built bundles
  // Their code cannot be changed in this repository, so what they found is read from the page they draw
  // or from the file they export.
  let exported = null;
  if (me === 'kiln') {
    const blobs = new Map(), make = URL.createObjectURL, click = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = function (b) { const u = make.call(URL, b); if (b instanceof Blob && !(b instanceof File) && /geo\+json/.test(b.type)) blobs.set(u, b); return u; };
    HTMLAnchorElement.prototype.click = function () { const b = this.download && blobs.get(this.href); if (b) b.text().then(t => { exported = JSON.parse(t); say('Las coincidencias de Kiln ya se pueden guardar en el caso.'); }).catch(() => {}); return click.call(this); };
  }
  const asThumb = (img, max = 320) => { try { const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = h('canvas', { width: img.naturalWidth * s || 1, height: img.naturalHeight * s || 1 }); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .8); } catch { return null; } };
  const ADAPT = {
    autobolt: {
      offer: () => [...document.querySelectorAll('.links a[href*="geolocator/#"]')].map((a, i) => {
        const [lat, lng] = a.hash.slice(1).split(',').map(Number), row = a.closest('.links').parentElement, $ = (s) => row.querySelector(s)?.textContent.trim() || '';
        return { title: `Lugar ${i + 1} de AutoBolt: ${$('.t')}`, text: `El modelo puso ${$('.w')} de su peso a menos de 150 km de aquí, ${$('.s')}. Es dónde mirar, no dónde se tomó la foto.`, kind: 'place', place: { lat, lng }, made: { by: 'AutoBolt (StreetCLIP)' }, pick: i < 3 };
      })
    },
    'ch-ch-changes': {
      offer: () => {
        if (document.querySelector('#inspection')?.hidden !== false) return [];
        const $ = (s) => document.querySelector(s), links = [...document.querySelectorAll('#open-in-list a')], dates = [$('#source-before'), $('#source-after')].map(a => a?.textContent.trim());
        const m = links.map(a => decodeURIComponent(a.href)).map(u => /mapCenter=(-?[\d.]+),(-?[\d.]+)/.exec(u)).find(Boolean), terms = $('#searched-terms')?.textContent.trim();
        const place = m ? { lat: +m[2], lng: +m[1] } : null, day = (t) => /\d{4}-\d\d-\d\d/.exec(t || '')?.[0];
        return ['before', 'after'].map((w, i) => ({ title: `Imagen satelital de ${w === 'before' ? 'antes' : 'después'} del cambio, ${dates[i]}`, text: [terms, $('#inspection-fit')?.textContent.trim(), $('#image-credit')?.textContent.trim()].filter(Boolean).join(' '), kind: 'image', place, when: day(dates[i]), thumb: asThumb($(`#image-${w}`)), link: $(`#source-${w}`)?.href || '', made: { by: 'Ch-Ch-Changes (GeoRSCLIP)' } }));
      }, empty: 'Abre primero uno de los resultados. Se guardan las dos imágenes que estás comparando.'
    },
    kiln: {
      offer: () => (exported?.features || []).filter(f => !f.properties.is_reference).sort((a, b) => (a.properties.rank ?? 1e9) - (b.properties.rank ?? 1e9)).slice(0, 200).map((f, i) => { const p = f.properties; const n = p.rank ?? i + 1, [title, text] = p.change_similarity != null ? [`Mismo tipo de cambio ${n}`, `Similitud ${p.change_similarity} con el cambio elegido como ejemplo, ${p.after} comparado con ${p.before}.`] : p.change_score != null ? [`Posible cambio ${n}`, `${p.change_times_usual != null ? `${p.change_times_usual} veces el cambio habitual en esta zona` : `Puntuación de cambio ${p.change_score}`}, ${p.after} comparado con ${p.before}. Las nubes, la bruma y las estaciones pueden parecer un cambio.`] : p.concept_score != null ? [`Lugar que encaja con las etiquetas ${n}`, `Puntuación ${p.concept_score} tras aprender de celdas etiquetadas. Una buena puntuación no significa que sea el mismo tipo de sitio.`] : [`Lugar similar ${n}`, `${p.similarity_score != null ? `Similitud ${p.similarity_score} con la referencia. ` : ''}Que al modelo le parezca similar no significa que sea el mismo tipo de sitio.`]; return { key: `kiln:${p.chips_id}${p.after || ''}`, title, text: `${text} Escena satelital ${p.stac_item_id}.`, kind: 'place', place: { lat: p.center_lat, lng: p.center_lon }, when: p.datetime?.slice(0, 10), made: { by: 'Kiln' }, data: { bbox: [p.bbox_xmin, p.bbox_ymin, p.bbox_xmax, p.bbox_ymax] }, pick: i < 10 }; }),
      empty: 'Primero guarda tus resultados en Kiln como archivo de mapa (GeoJSON). Después aparecerán aquí para que elijas.'
    }
  };
  window.KitBar = { openGate, openSave, send, targets, takes, TOOLS, NAMES, clock, size, where, plural, h, say };
})();
