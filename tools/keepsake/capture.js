// The Keepsake button. The bookmark carries this whole file, and the browser runs it inside the page that is being kept.
// Strict sites refuse outside scripts, innerHTML and style attributes, and may replace the browser's own functions, so
// this uses none of the first three and takes the functions it needs from an empty frame of its own.
// Comments may only stand on lines of their own: app.js drops those lines when it makes the bookmark.
(async () => {
  const TOOL = '__TOOL__', VERSION = 1, SCREENS = 60, BIGGEST = 1e9;
  if (document.querySelector('keepsake-panel')) return;
  const started = new Date(), notes = [], files = [], sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const el = (tag, props, ...kids) => { const e = document.createElement(tag); Object.assign(e, props); e.append(...kids); return e; };

  // ---------------------------------------------------------------- the panel
  const host = document.createElement('keepsake-panel'), root = host.attachShadow({ mode: 'closed' }), sheet = new CSSStyleSheet();
  sheet.replaceSync(`:host{all:initial}*{box-sizing:border-box}iframe{display:none}
section{position:fixed;z-index:2147483647;inset:16px 16px auto auto;margin:0;width:min(400px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;padding:18px 20px;border:1px solid #7a8491;border-radius:3px;background:#fff;color:#0f1720;font:15px/1.5 system-ui,sans-serif;box-shadow:0 8px 30px rgba(8,17,31,.35);color-scheme:light;text-align:left}
h2{margin:0 0 8px;font-size:18px;line-height:1.25}p{margin:0 0 10px}ul{margin:0 0 10px;padding-left:18px}label{display:flex;gap:8px;margin:0 0 6px;align-items:baseline}
div{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}button{font:600 14px/1 system-ui,sans-serif;min-height:36px;padding:0 14px;border-radius:3px;border:1px solid #7a8491;background:#fff;color:#0f1720;cursor:pointer}button.main{background:#1747a6;border-color:#1747a6;color:#fff}
:focus-visible{outline:2px solid #0f1720;outline-offset:2px;box-shadow:0 0 0 5px #ffe26a}progress{width:100%;accent-color:#1747a6}`);
  root.adoptedStyleSheets = [sheet];
  // It floats beside the page, which stays usable: cookie notices can be closed and videos started while it is open.
  const box = el('section', { popover: 'manual' }), spare = el('iframe', { title: '' });
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-labelledby', 't'); root.append(box, spare); (document.querySelector('dialog:modal') || document.documentElement).append(host);
  for (const ev of ['keydown', 'keyup', 'keypress', 'click', 'mousedown', 'pointerdown', 'focusin']) host.addEventListener(ev, e => e.stopPropagation());
  const own = spare.contentWindow, digest = own.crypto.subtle;
  let onStop = null; const leave = [];
  const close = () => { onStop?.(); leave.forEach(f => f()); host.remove(); };
  box.addEventListener('keydown', e => { if (e.key === 'Escape') onStop ? onStop() : close(); });
  // Shows a title, some text and buttons, and waits until one is pressed. Without buttons it shows and goes on.
  const say = (title, body, ...buttons) => new Promise(done => {
    box.replaceChildren(el('h2', { id: 't', textContent: title }), ...body.map(b => typeof b === 'string' ? el('p', { textContent: b }) : b),
      el('div', {}, ...buttons.map(([text, value], i) => el('button', { type: 'button', textContent: text, className: i ? '' : 'main', onclick: () => done(value) }))));
    if (!box.matches(':popover-open')) box.showPopover(); box.querySelector('button')?.focus({ preventScroll: true }); if (!buttons.length) done();
  });
  // A step that can be cut short: stopping keeps what there is so far.
  let stopped = false; const step = (title, text, label = 'Parar aquí') => { stopped = false; const p = el('p', { textContent: text }); box.setAttribute('aria-live', 'polite'); say(title, [p], [label, 0]).then(() => { stopped = true; }); onStop = () => { stopped = true; }; return (t) => { p.textContent = t; }; };

  // ---------------------------------------------------------------- how the page scrolls
  const page = document.scrollingElement || document.documentElement;
  let scroller = page;
  // Some web apps scroll a box inside the page.
  if (page.scrollHeight < innerHeight + 60) {
    let best = innerWidth * innerHeight * .2;
    for (const e of document.querySelectorAll('body *')) if (e.scrollHeight > e.clientHeight + 60 && e.clientWidth * e.clientHeight > best && /auto|scroll|overlay/.test(getComputedStyle(e).overflowY)) { best = e.clientWidth * e.clientHeight; scroller = e; }
  }
  const inner = scroller !== page, home = scroller.scrollTop;
  const to = (y) => scroller.scrollTo({ top: y, behavior: 'instant' }), end = () => scroller.scrollHeight - (inner ? scroller.clientHeight : innerHeight);
  const area = () => { if (!inner) return { x: 0, y: 0, w: document.documentElement.clientWidth || innerWidth, h: innerHeight }; const r = scroller.getBoundingClientRect(), x = Math.max(0, r.left + scroller.clientLeft), y = Math.max(0, r.top + scroller.clientTop); return { x, y, w: Math.min(scroller.clientWidth, innerWidth - x), h: Math.min(scroller.clientHeight, innerHeight - y) }; };

  // ---------------------------------------------------------------- 1. ask
  const deep = (sel) => { const out = []; for (const r of roots()) out.push(...r.querySelectorAll(sel)); return out; };
  function roots(from = document, all = [from]) { for (const e of from.querySelectorAll('*')) if (e.shadowRoot && e !== host) { all.push(e.shadowRoot); roots(e.shadowRoot, all); } return all; }
  const secure = !!navigator.mediaDevices?.getDisplayMedia, allowed = document.featurePolicy?.allowsFeature?.('display-capture') !== false, tabs = !!window.CaptureController && !!window.MediaStreamTrackProcessor;
  const all = el('input', { type: 'radio', name: 'k', checked: true }), one = el('input', { type: 'radio', name: 'k' });
  const go = await say('Conservar esta página como evidencia', [
    'Primero deja la página como quieres conservarla: cierra los avisos de cookies, abre los comentarios y despliega el texto cortado. Puedes hacerlo con este recuadro abierto. Si la página tiene un video importante, ponlo en marcha para que Keepsake también lo conserve.',
    ...(secure && tabs ? [allowed ? 'Después tu navegador preguntará si se puede ver esta pestaña. Elige permitirlo, porque así se fotografía la página. Las imágenes se quedan en tu computadora.' : 'Este sitio no permite fotografiar su propia pestaña, así que se abrirá una ventana pequeña para que elijas esta pestaña en una lista.'] : ['Este navegador no puede fotografiar la página desde aquí, así que después se te pedirá que añadas una imagen.']),
    el('label', {}, all, `La página entera, hasta ${SCREENS} pantallas`), el('label', {}, one, 'Solo lo que está ahora en pantalla')], ['Conservar esta página', 1], ['Cancelar', 0]);
  if (!go) return close();
  // Pages can change their address and title by themselves, while they scroll or when a video ends. These are the ones that count.
  const whole = all.checked, address = location.href, title = document.title, here = address.split('#')[0];

  // ---------------------------------------------------------------- the tab as a stream of pictures
  let stream = null, track = null, last = null, lastAt = 0;
  if (secure && tabs) {
    let media = navigator.mediaDevices, pop = null; const ctl = new CaptureController();
    try {
      if (!allowed) {
        pop = own.open('', '_blank', 'popup,width=460,height=320'); if (!pop) throw 0;
        pop.document.title = 'Keepsake'; const b = pop.document.createElement('button'); b.textContent = `Elige la pestaña llamada «${document.title.slice(0, 80)}»`; b.style.cssText = 'font:600 16px system-ui;padding:14px;margin:24px'; pop.document.body.append(b);
        say('Ve a la ventana pequeña', ['Pulsa el botón que hay en ella y elige esta pestaña en la lista que muestra tu navegador.']);
        await new Promise((ok, no) => { b.onclick = ok; const t = setInterval(() => { if (pop.closed) { clearInterval(t); no(0); } }, 300); leave.push(() => clearInterval(t)); });
        media = pop.navigator.mediaDevices;
      } else say('Esperando a tu navegador', ['Permite que se vea esta pestaña en la pregunta que muestra tu navegador.']);
      const px = Math.max(1, devicePixelRatio);
      stream = await media.getDisplayMedia({ video: { displaySurface: 'browser', width: { ideal: Math.ceil(innerWidth * px) }, height: { ideal: Math.ceil(innerHeight * px) }, frameRate: { ideal: 30 } }, audio: true, ...(allowed ? { preferCurrentTab: true, selfBrowserSurface: 'include', controller: ctl } : { selfBrowserSurface: 'exclude' }) });
      track = stream.getVideoTracks()[0]; leave.push(() => { stream.getTracks().forEach(t => t.stop()); last?.close(); last = null; pop?.close(); });
      if (track.getSettings().displaySurface !== 'browser') throw 0;
      const reader = new MediaStreamTrackProcessor({ track, maxBufferSize: 1 }).readable.getReader();
      (async () => { for (;;) { const { value, done } = await reader.read(); if (done) break; last?.close(); last = value; lastAt = performance.now(); } })().catch(() => {});
      await sleep(700);
    } catch (e) { stream?.getTracks().forEach(t => t.stop()); track = null; pop?.close(); notes.push(e?.name === 'NotAllowedError' ? 'La página no se fotografió porque no se permitió al navegador ver la pestaña.' : `No se pudo fotografiar la página desde aquí${e?.message ? ` (${e.message})` : ''}.`); }
  } else notes.push(secure ? 'Este navegador no puede fotografiar una página desde dentro de ella.' : 'No se pudo fotografiar la página desde aquí porque el sitio no tiene una conexión segura (https).');

  // ---------------------------------------------------------------- 2. let everything load
  // Many sites load pictures and text only when they come into view, so go through the page once before photographing it.
  const inView = () => deep('img').filter(i => { const r = i.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.width > 2; });
  const settle = async (most = 1500) => { const t = performance.now(); await sleep(180); while (performance.now() - t < most && !inView().every(i => i.complete)) await sleep(80); };
  // Channels such as Telegram's load older messages whenever the top is reached, which pushes everything down. The top is
  // then the place that stays put: what was first when the button was pressed.
  let first = home;
  const top0 = async () => { first = 0; for (let n = 0; n < 4; n++) { to(first); await settle(); if (Math.abs(scroller.scrollTop - first) < 3) break; first = scroller.scrollTop; } };
  // A long list, such as the posts of an account, holds only what is near the screen and takes the rest out of the page as it
  // goes by. What is taken out on the way down is kept too, with the height at which it stood, because some lists use their
  // boxes again further down. Two parts are the same when their links and words are, whatever they count.
  const gone = new Map(), origin = new WeakMap(), height = new WeakMap(), key = (n) => `${[n, ...n.querySelectorAll('a[href]')].map(a => a.href || '').join(' ')}|${n.textContent.replace(/[\d.,]+\w?/g, '')}`;
  const stands = (e) => e.getBoundingClientRect().top + scroller.scrollTop, look = () => { for (const e of document.body.querySelectorAll('*')) height.set(e, stands(e)); };
  const watch = new own.MutationObserver(all => { for (const m of all) for (const n of m.removedNodes) { origin.set(n, m.target); if (height.has(n) && gone.size < 5000 && !n.matches('script,style,link,template') && (n.textContent.trim().length > 20 || n.querySelector('a img,video'))) gone.set(key(n), n); } });
  performance.setResourceTimingBufferSize(20000);
  if (whole && end() > 0) {
    const tell = step('Cargando la página entera', 'Keepsake baja por la página para que se cargue todo.');
    await top0(); watch.observe(document.body, { childList: true, subtree: true }); look(); const down = () => scroller.scrollTop - first, h = area().h;
    for (let n = 2; n <= SCREENS && !stopped; n++) {
      to(scroller.scrollTop + h * .9); tell(`Pantalla ${n} de ${(end() - first) / h > SCREENS ? `un máximo de ${SCREENS}` : `unas ${Math.max(n, Math.ceil((end() - first) / h) + 1)}`}. En una página sin final, pulsa el botón cuando hayas visto suficiente.`);
      await settle(); look(); if (scroller.scrollTop >= end() - 2) { await sleep(900); look(); if (scroller.scrollTop >= end() - 2) break; }
    }
    if (stopped) notes.push('La persona que conservaba la página detuvo el desplazamiento antes del final.');
    else if (scroller.scrollTop < end() - 2) notes.push(`La página tiene más de ${SCREENS} pantallas. Lo que hay más abajo no se conservó.`);
  }
  const deepest = whole ? Math.min(scroller.scrollTop, end()) : home;
  if (whole && deepest > 0) { look(); to(first); await settle(); }
  watch.disconnect();

  // ---------------------------------------------------------------- 3. what the page is made of
  await say('Copiando la página', ['Tarda unos segundos.']);
  const EXT = { 'image/jpeg': 'jpg', 'image/svg+xml': 'svg', 'image/x-icon': 'ico', 'image/vnd.microsoft.icon': 'ico', 'text/css': 'css', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'video/quicktime': 'mov', 'video/mp2t': 'ts', 'text/vtt': 'vtt', 'application/font-woff2': 'woff2', 'application/font-woff': 'woff', 'application/pdf': 'pdf' };
  const ending = (type, url) => EXT[type] || /^(?:image|audio|video|font)\/([a-z0-9]{2,5})$/.exec(type)?.[1] || /\.([a-z0-9]{2,5})$/i.exec(new URL(url).pathname)?.[1]?.toLowerCase() || 'bin';
  const add = (name, blob, more = {}) => { files.push({ name, blob, ...more }); return name; };
  const serial = (d) => {
    const e = d.documentElement, tag = e.cloneNode(false).outerHTML.replace(/<\/[^>]*>$/, '');
    let inside = e.getHTML ? e.getHTML({ shadowRoots: roots(d).slice(1) }) : e.innerHTML; if (d === document) inside = inside.replace(host.outerHTML, '');
    return `${d.doctype ? new XMLSerializer().serializeToString(d.doctype) : ''}${tag}${inside}</html>`;
  };
  // Styles that scripts have put in do not show in the HTML, so they are kept beside it, in the order of the page.
  const text = (s) => { try { return [...s.cssRules].map(r => r.cssText).join('\n'); } catch { return null; } };
  const styles = (d) => roots(d).map(r => ({ tags: [...r.querySelectorAll('style')].map(s => s.textContent.trim() ? null : s.sheet && text(s.sheet)), adopted: [...(r.adoptedStyleSheets || [])].map(text) }));
  const frames = [], outside = [];
  for (const f of deep('iframe,frame')) {
    const url = f.src || ''; let d = null; try { d = f.contentDocument; } catch {}
    if (d?.documentElement && d.body && (d.body.childElementCount || d.body.textContent.trim())) { const name = `frame-${frames.length + 1}.html`; add(name, new own.Blob([serial(d)], { type: 'text/html' })); frames.push({ name, url: d.URL, src: f.getAttribute('src'), styles: styles(d) }); }
    else if (/^https?:/.test(url) && f.offsetWidth > 60 && f.offsetHeight > 60) outside.push(url);
  }
  const clips = deep('video'); add('dom.html', new own.Blob([serial(document)], { type: 'text/html' }));
  // The parts that are not in the page now, from top to bottom, each with the way to the list it was in: which child of <html>,
  // which child of that, and so on. A box that was taken out later, was filled with something else or has moved leads to the
  // list that box was in. The rows that are still there may stand in another order than they are written, and may
  // each have a fixed place, one below the other. Both are noted too.
  const lists = new Map(), way = (e) => { const w = []; for (; e.parentElement; e = e.parentElement) w.unshift([...e.parentElement.children].indexOf(e)); return w; };
  const listOf = (n) => { let e = n; for (let i = 0; e && !e.isConnected && i < 30; i++) { while (e.parentElement) e = e.parentElement; e = origin.get(e); } if (!e?.isConnected) return null; if (e !== document.body && (e.childElementCount === 1 && e.textContent.trim() || !e.childElementCount && Math.abs(stands(e) - height.get(n)) > innerHeight / 2)) e = e.parentElement; if (!lists.has(e)) { const rows = [...e.children].map((c, i) => ({ i, r: c.getBoundingClientRect(), own: /absolute/.test(getComputedStyle(c).position) })).sort((a, b) => a.r.top - b.r.top); lists.set(e, { n: lists.size, way: way(e), tag: e.localName, kids: new Set([...e.children].map(key)), order: rows.map(c => c.i), fixed: rows.some(c => c.r.height > 9) && rows.every((c, i) => c.own && (!i || !c.r.height || c.r.top > rows[i - 1].r.bottom - 9)) }); } return lists.get(e); };
  const parts = [...gone].filter(([, n]) => !n.isConnected).map(([k, n]) => ({ k, n, l: listOf(n) })).filter(p => !p.l?.kids.has(p.k)).sort((a, b) => height.get(a.n) - height.get(b.n)).map(({ n, l }) => ({ n, html: n.outerHTML, list: l ? l.n : -1 }));
  if (parts.length) add('scrolled.html', new own.Blob(parts.map(p => p.html), { type: 'text/html' }));
  // Their words, with a new line where one is likely: what is not on the screen has no lines of its own.
  const flows = (c) => c && (c.nodeType === 3 ? c.data.trim() : /^(span|a|b|i|em|strong|time|img|button)$/.test(c.localName));
  const words = (e) => { let s = ''; for (const c of e.childNodes) { if (c.nodeType === 3) s += c.data.replace(/\s+/g, ' '); if (c.nodeType !== 1 || /^(script|style|template|noscript|svg)$/.test(c.localName)) continue; const t = words(c); s += /^(p|li|h\d|article|section|header|footer|blockquote|tr|figure|br)$/.test(c.localName) || c.localName === 'div' && !flows(c.previousSibling) && !flows(c.nextSibling) ? `\n${t}\n` : (c.previousSibling?.nodeType === 1 && /\S$/.test(s) && /^\S/.test(t) ? ' ' : '') + t; } return s; };
  add('text.txt', new own.Blob([document.body?.innerText || '', ...(parts.length ? ['\n\n\n---------- Más abajo. La página mostró estas partes al desplazarse y después volvió a quitarlas. ----------\n'] : []), ...parts.map(p => `\n${words(p.n).replace(/\s*\n\s*/g, '\n').replace(/^(.+)(?:\n\1)+$/gm, '$1').trim()}\n`)], { type: 'text/plain' }));
  const made = styles(document), nav = performance.getEntriesByType('navigation')[0], size = [scroller.scrollWidth, scroller.scrollHeight];
  // The page as the server sends it. A second request, answered from the browser's own store when it can be.
  const wait = (ms) => own.AbortSignal.timeout(ms); let sent = null;
  for (const cache of ['force-cache', 'no-cache']) try {
    const r = await own.fetch(here, { cache, credentials: 'include', signal: wait(20000) }), b = await r.blob(); if (!b.size) continue;
    // A tab can also show a PDF, a picture or a video by itself: then this is the file.
    sent = { file: add(/html|xml/.test(document.contentType) ? 'source.html' : `files/original.${ending(document.contentType, r.url)}`, b), url: r.url, status: r.status, headers: [...r.headers], at: new Date().toISOString() }; break;
  } catch {}
  if (!sent) notes.push('El sitio no dejó que la página volviera a pedir su propio HTML, así que no hay una copia tal como la envió el servidor. Se conserva el HTML tal como lo tenía el navegador.');

  // ---------------------------------------------------------------- 4. photograph it, screen by screen
  const shots = [];
  if (track?.readyState === 'live' && last) {
    await say('Fotografiando la página', ['La página se desplaza sola. Deja esta pestaña en primer plano y pulsa la tecla Escape para parar.']); await sleep(1200);
    const hidden = [], bars = []; let esc = false; const key = (e) => { if (e.key === 'Escape') esc = true; };
    own.addEventListener.call(window, 'keydown', key, true); host.style.display = 'none';
    const calm = new CSSStyleSheet(); calm.replaceSync('*{scroll-behavior:auto!important;scroll-snap-type:none!important;caret-color:transparent!important}'); const had = [...document.adoptedStyleSheets]; document.adoptedStyleSheets = [...had, calm];
    // Bars that stay in place while the page moves would cover the text on every screen: they are shown once.
    const set = (e, css) => { const was = e.getAttribute('style'); hidden.push(() => was == null ? e.removeAttribute('style') : e.setAttribute('style', was)); for (const [k, v] of Object.entries(css)) e.style.setProperty(k, v, 'important'); };
    const hide = (e) => { bars.push(e); set(e, { visibility: 'hidden' }); for (const q of e.querySelectorAll('*')) if (getComputedStyle(q).visibility === 'visible') set(q, { visibility: 'hidden' }); };
    const bar = () => {
      const n = bars.length;
      for (const e of deep('*')) { if (bars.includes(e) || e === host || e === flag || inner && e.contains(scroller)) continue; const p = getComputedStyle(e).position; if (p === 'fixed') hide(e); else if (p === 'sticky') { bars.push(e); set(e, { position: 'relative', inset: 'auto' }); } }
      // In front of a box that scrolls there can also be things that are not fixed, such as a cookie notice.
      if (inner) { const r = area(); for (let i = 1; i < 36; i++) for (let e of document.elementsFromPoint(r.x + r.w * (i % 6) / 6 + 1, r.y + r.h * Math.floor(i / 6) / 6 + 1)) { if (e === host || e === flag) continue; if (scroller.contains(e) || e.contains(scroller)) break; while (!e.parentElement.contains(scroller)) e = e.parentElement; if (!bars.includes(e)) hide(e); } }
      return bars.length > n;
    };
    // On a busy computer the pictures of the tab arrive late, and a late one shows a part of the page that has gone by. So a
    // small pink mark is put in the corner until a picture shows it, and taken away until one no longer does: that one is new.
    // The mark is on a sheet of glass over the page, so that nothing lights up or opens under the mouse pointer. Now and then
    // the browser loses a picture, and on a page that stands still no other one follows. The glass then changes its colour by
    // less than a screen can show, until one comes.
    const from = new Date(), canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) }), eye = canvas(1, 1).getContext('2d', { willReadFrequently: true }), flag = el('i', { popover: 'manual' });
    for (const [k, v] of Object.entries({ all: 'initial', position: 'fixed', inset: '0', width: '100vw', height: '100vh', background: 'linear-gradient(#f0f, #f0f) 0 0 / 0 0 no-repeat', 'z-index': 2147483647 })) flag.style.setProperty(k, v, 'important');
    host.before(flag); flag.showPopover();
    const pink = () => { eye.drawImage(last, 8 * last.displayWidth / innerWidth, 8 * last.displayWidth / innerWidth, 1, 1, 0, 0, 1, 1); const [r, g, b] = eye.getImageData(0, 0, 1, 1).data; return r > 200 && g < 90 && b > 200; };
    const fresh = async () => {
      for (const on of [true, false]) {
        flag.style.setProperty('background-size', on ? '16px 16px' : '0 0', 'important');
        for (let t = performance.now(), n = 0; pink() !== on; await sleep(20)) {
          const ms = performance.now() - t; if (track.readyState !== 'live' || ms > 10000) throw new Error('el navegador dejó de mostrarla');
          if (ms > 250 * (n + 1)) flag.style.setProperty('background-color', `color(srgb 1 0 1 / ${n++ % 2 ? 0 : .001})`, 'important');
        }
      }
      for (const t = performance.now(); performance.now() - lastAt < 120 && performance.now() - t < 600;) await sleep(20);
      return last;
    };
    const A = area(), k = last.displayWidth / innerWidth, W = Math.round((inner ? innerWidth : A.w) * k), foot = inner ? innerHeight - A.y - A.h : 0, total = deepest - scroller.scrollTop + A.y + A.h + foot;
    const most = Math.floor(Math.min(30000, 8e7 / W) / k), band = 58; let c = null, x = null, top = 0, off = 0, covered = 0, broke = '';
    const open = () => {
      c = canvas(W, (Math.min(most, total - top + A.h) + band) * k); x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      x.fillStyle = '#0f1720'; x.font = `600 ${13 * k}px system-ui,sans-serif`; let u = address; while (u.length > 20 && x.measureText(u).width > W - 24 * k) u = `${u.slice(0, -9)}…`; x.fillText(u, 12 * k, 22 * k);
      x.font = `${13 * k}px system-ui,sans-serif`; x.fillText(`Fotografiada ${from.toISOString().slice(0, 19).replace('T', ' ')} UTC según el reloj de esta computadora${total > most ? `, parte ${shots.length + 1}` : ''}`, 12 * k, 43 * k, W - 24 * k); x.fillRect(0, (band - 1) * k, W, k);
    };
    const finish = async (h) => {
      let d = c; if (h < most) { d = canvas(W, Math.min(c.height, (h + band) * k)); d.getContext('2d').drawImage(c, 0, 0); }
      const b = await new Promise(r => d.toBlob(r, 'image/png')); if (!b) throw new Error('el navegador no pudo crear la imagen'); shots.push({ name: add(`screenshot-${shots.length + 1}.png`, b), width: d.width, height: d.height, from: top }); c.width = d.width = 0;
    };
    const put = (f, sx, sy, w, h, dy) => x.drawImage(f, sx * k, sy * k, w * k, h * k, Math.round(sx * k), Math.round((dy - top + band) * k), Math.round(w * k), Math.round(h * k));
    // Pages shift while they scroll. So each screen is lined up by things that were on the one before, not by how far it scrolled.
    const stays = (e) => { for (; e && e !== scroller; e = e.parentElement) if (/fixed|sticky/.test(getComputedStyle(e).position)) return true; return false; };
    const marks = () => [.15, .3, .5, .7, .85].flatMap(q => [20, 70].map(up => document.elementsFromPoint(A.x + A.w * q, A.y + A.h - up).find(e => scroller.contains(e) && e !== scroller && e !== document.body && e !== document.documentElement && e.getBoundingClientRect().height < A.h && !stays(e)))).filter(Boolean).map(e => ({ e, at: e.getBoundingClientRect().top }));
    try {
      open(); put(await fresh(), 0, 0, innerWidth, innerHeight, 0);
      // A bar at the bottom, such as a cookie notice, covers a part of the page: the next screen starts above it.
      covered = Math.min(A.y + A.h, ...deep('*').filter(e => e !== flag && e !== host && /fixed|sticky/.test(getComputedStyle(e).position)).map(e => e.getBoundingClientRect()).filter(r => r.height && r.bottom > A.y + A.h - 62 && r.top > A.y + A.h * .4).map(r => r.top));
      for (let n = 1; whole && !esc && track.readyState === 'live' && n < SCREENS + 10 && scroller.scrollTop < Math.min(deepest, end()) - 1; n++) {
        document.title = `${Math.min(99, Math.round(covered / total * 100))} % fotografiado`;
        const m = marks(), was = scroller.scrollTop, had = off; let aim = was + covered - A.y - off - 60, f = null;
        for (let tries = 0; tries < 4; tries++) {
          to(aim); bar(); await settle(600); bar(); f = await fresh();
          const by = m.filter(q => q.e.isConnected && q.e.getClientRects().length).map(q => q.at - q.e.getBoundingClientRect().top).sort((a, b) => a - b); off = had + (by[by.length >> 1] || scroller.scrollTop - was);
          if (A.y + off <= covered) break; aim = scroller.scrollTop - (A.y + off - covered) - 30;
        }
        if (Math.abs(f.displayWidth / innerWidth - k) > .02) throw new Error('la ventana cambió de tamaño'); if (off <= had) break;
        const draw = () => put(f, A.x, A.y, A.w, A.h, A.y + off); draw(); covered = A.y + off + A.h;
        while (covered > top + most) { await finish(most); top += most; open(); draw(); }
      }
    } catch (e) { broke = e.message; }
    try { if (covered) await finish(covered + foot - top); } catch (e) { broke ||= e.message; }
    if (broke) notes.push(`La imagen de la página no está completa porque ${broke}.`);
    if (shots.length) {
      if (esc) notes.push('La fotografía se detuvo con la tecla Escape, así que la imagen no está completa.');
      if (bars.length) notes.push('Las barras y los recuadros que se quedan fijos al desplazarse aparecen una sola vez, arriba en la imagen, o se omiten donde tapaban la página.');
    }
    flag.remove(); shots.taken = { from: from.toISOString(), to: new Date().toISOString(), scale: k };
    hidden.reverse().forEach(f => f()); document.adoptedStyleSheets = had; document.title = title; window.removeEventListener('keydown', key, true); host.style.display = ''; to(home);
  }

  // ---------------------------------------------------------------- 5. pictures, sound, video, style sheets
  const want = new Map(), used = (u, what, aside) => { try { u = new URL(u, document.baseURI).href.split('#')[0]; } catch { return; } if (/^(https?|blob):/.test(u) && u !== here && !want.has(u)) want.set(u, { what, ...(aside ? { aside } : {}) }); };
  const inside = (sel) => [...deep(sel), ...parts.flatMap(({ n }) => [...n.querySelectorAll(sel)])];
  for (const v of inside('video,audio')) { if (v.currentSrc) used(v.currentSrc, v.localName); if (v.poster) used(v.poster, 'image'); v.querySelectorAll('track[src]').forEach(t => used(t.src, 'captions')); }
  for (const i of inside('img')) if (i.naturalWidth > 2 || !i.complete) used(i.currentSrc || i.src, 'image');
  for (const i of deep('image,input[type=image],embed[src],object[data],link[rel~=icon]')) used(i.href?.baseVal || i.href || i.src || i.data, 'image');
  for (const l of deep('link[rel~=stylesheet]')) used(l.href, 'style');
  for (const e of deep('*')) for (const p of [null, '::before', '::after']) { const s = getComputedStyle(e, p); if (s.backgroundImage !== 'none' || s.maskImage && s.maskImage !== 'none') for (const m of `${s.backgroundImage} ${s.maskImage}`.matchAll(/url\("([^"]+)"\)/g)) used(m[1], 'image'); }
  const seen = performance.getEntriesByType('resource');
  for (const r of seen) if (/^(css|img|image|video|audio|track|input)$/.test(r.initiatorType) || r.initiatorType === 'link' && /\.(css|woff2?|png|jpe?g|webp|avif|gif|svg)(\?|$)/i.test(r.name)) used(r.name, r.initiatorType === 'css' ? 'style part' : 'image', true);
  const list = [...want].map(([url, how]) => ({ url, ...how })), tell = step('Copiando imágenes y archivos', `0 de ${list.length}`, 'Omitir el resto'); let done = 0;
  const STREAMED = 'el sitio solo lo transmite en streaming', get = async (item) => {
    if (stopped) { item.why = 'omitido'; return; }
    for (const cache of ['force-cache', 'reload']) try {
      const r = await own.fetch(item.url, { cache, signal: wait(/video|audio/.test(item.what) ? 600000 : 12000) }); if (!r.ok) { item.why = `el sitio respondió con ${r.status}`; continue; }
      if (+r.headers.get('content-length') > BIGGEST) { item.why = 'pesa más de 1 GB'; return; }
      const b = await r.blob(), type = (r.headers.get('content-type') || b.type).split(';')[0].trim().toLowerCase(); if (!b.size) { item.why = 'vacío'; continue; } if (/mpegurl|dash\+xml/.test(type)) { item.why = STREAMED; return; } if (/^text\/html|javascript|json/.test(type)) { item.why = 'no es una imagen, sonido, video ni hoja de estilo'; return; }
      item.type = type; item.blob = b; delete item.why; return;
    } catch (e) { if (e.name === 'TimeoutError') { item.why = 'el sitio no respondió a tiempo'; return; } item.why ||= item.url.startsWith('blob:') ? STREAMED : 'el sitio no permite que la página lo lea'; }
  };
  // Aside is what the site asked for without showing it, such as previews. It is kept if it can be, and not missed if not.
  let next = 0; await Promise.all(Array.from({ length: 8 }, async () => { while (next < list.length) { await get(list[next++]); tell(`${++done} de ${list.length}`); } }));
  list.forEach((i, n) => { if (!i.blob) return; i.file = add(`files/${String(n + 1).padStart(3, '0')}.${ending(i.type, i.url)}`, i.blob); i.size = i.blob.size; delete i.blob; });

  // ---------------------------------------------------------------- 6. video that the site only streams
  // The player gets it in small parts. But the site has often told its player, or written in the code of the page, where the
  // whole file is, and asking for that file is much quicker than playing it. Sites that are made with React keep what a player
  // was told beside the player. What is found nearest to the video comes first.
  const told = async (v) => {
    const all = [], known = new Set(), been = new WeakSet(); let left = 2e5, e = v, key;
    const dig = (o, deep) => {
      if (typeof o === 'string') {
        if (/mp4/.test(o)) for (const [u] of o.replace(/\\+u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\+\//g, '/').replace(/&amp;/g, '&').matchAll(/https?:\/\/[^\s"'<>\\]+/g)) if (/\.mp4(?:[?#]|$)|mime_type=video/.test(u) && !known.has(u)) { known.add(u); all.at(-1).push(u); }
      } else if (o && typeof o === 'object' && deep && !o.nodeType && o !== window && !been.has(o) && left-- > 0) {
        been.add(o); for (const k of Object.keys(o)) if (!/^(return|child|sibling|alternate|stateNode|_owner)$/.test(k)) try { dig(o[k], deep - 1); } catch {}
      }
    };
    while (e && !(key = Object.keys(e).find(k => k.startsWith('__reactFiber$')))) e = e.parentElement;
    for (let f = e?.[key], n = 0; f && n < 60; f = f.return, n++) { all.push([]); dig(f.memoizedProps, 8); }
    all.push([]); for (const s of document.scripts) dig(s.textContent);
    all.push([]); dig(await files.find(f => f.name === 'source.html')?.blob.text());
    return all.filter(a => a.length);
  };
  // Safari only knows whether a file has sound once it has loaded a part of it.
  const late = 'audioTracks' in HTMLVideoElement.prototype, film = (src, crossOrigin) => new Promise(ok => { const w = el('video', { muted: true, preload: late ? 'auto' : 'metadata', crossOrigin, [late ? 'onloadeddata' : 'onloadedmetadata']: () => ok(w), onerror: () => ok(), src }); setTimeout(ok, 8000); });
  const loud = (x) => x.mozHasAudio ?? !!(x.audioTracks || x.captureStream().getAudioTracks()).length, mean = (a) => a.reduce((n, x) => n + x, 0) / a.length;
  // A file is only kept when it is as long as the video on the page and shows the same picture, at two or more of three moments
  // that the player has loaded. A picture without contrast, such as a black one, proves nothing.
  const alike = async (v, w) => {
    const eye = el('canvas', { width: 32, height: 32 }).getContext('2d', { willReadFrequently: true }), [a, b] = Array.from({ length: v.buffered.length }, (_, i) => [v.buffered.start(i), v.buffered.end(i)]).sort((a, b) => b[1] - b[0] - a[1] + a[0])[0]; let same = 0;
    const glance = async (x, t) => { x.currentTime = t; await Promise.race([new Promise(r => x.addEventListener('seeked', r, { once: true })), sleep(5000)]); eye.clearRect(0, 0, 32, 32); eye.drawImage(x, 0, 0, 32, 32); return [...eye.getImageData(0, 0, 32, 32).data].filter((_, i) => i % 4 < 3); };
    for (const q of [.15, .5, .85]) { const t = a + (b - a) * q, x = await glance(v, t), y = await glance(w, t), m = mean(x); if (mean(x.map((c, i) => Math.abs(c - y[i]))) < mean(x.map(c => Math.abs(c - m))) / 2) same++; }
    return same > 1;
  };
  const entire = async (v, tell) => {
    const long = v.duration, sound = loud(v), got = [], fit = [], area = (f) => f.width * f.height;
    for (const some of await told(v)) {
      const films = []; let next = 0;
      await Promise.all(Array.from({ length: 12 }, async () => { while (next < some.length && next < 200 && !stopped) { const n = next++; for (const mode of ['anonymous', 'use-credentials']) { const w = await film(some[n], mode); if (!w) continue; films[n] = { url: some[n], credentials: mode === 'anonymous' ? 'omit' : 'include', width: w.videoWidth, height: w.videoHeight, long: w.duration, sound: loud(w) }; w.removeAttribute('src'); w.load(); break; } } }));
      fit.push(...films.filter(f => f.width && Math.abs(f.long - long) < 1)); fit.sort((a, b) => area(b) - area(a));
      const keep = async (f) => {
        f.tried = true; const r = await own.fetch(f.url, { credentials: f.credentials, cache: 'no-store', signal: wait(600000) }), size = +r.headers.get('content-length'), type = (r.headers.get('content-type') || '').split(';')[0], bits = []; let n = 0; if (!r.ok || size > BIGGEST) return;
        for (const from = r.body.getReader(); ;) { const { value, done } = await from.read(); if (done) break; if (stopped) return void from.cancel(); bits.push(new own.Blob([value])); const was = n; n += value.length; if (n > BIGGEST) return void from.cancel(); if (n / 1e6 >> 0 > was / 1e6 >> 0) tell(`Keepsake encontró el archivo completo y ha copiado ${n / 1e6 >> 0}${size ? ` de ${Math.ceil(size / 1e6)}` : ''} MB.`); }
        const blob = new own.Blob(bits, { type: /^video\//.test(type) ? type : 'video/mp4' }), src = own.URL.createObjectURL(blob), w = await film(src), fits = w && await alike(v, w); own.URL.revokeObjectURL(src); if (fits) got.push({ ...f, blob }); return fits;
      };
      for (const f of fit) if ((f.sound || !sound) && !f.tried && !stopped && await keep(f).catch(() => {})) break;
      if (!got.length) continue;
      // Some sites have a sharper picture in a file without sound. That one is kept as well.
      for (const f of fit) if (!f.sound && area(f) > area(got[0]) && !stopped && await keep(f).catch(() => {})) break;
      break;
    }
    return got;
  };
  // Those that have been started, up to five. The first is the one that was on the screen when the button was pressed.
  to(home); await settle(600); const far = (v) => Math.abs(stands(v) + v.offsetHeight / 2 - home - innerHeight / 2), slot = (v) => list.findIndex(i => i.url === v.currentSrc.split('#')[0]);
  const streams = () => deep('video').filter(v => v.getBoundingClientRect().width > 100 && (!/^https?:/.test(v.currentSrc) || list[slot(v)]?.why === STREAMED)).sort((a, b) => far(a) - far(b)), did = new Set(), going = () => streams().filter(v => v.played.length && v.readyState > 1 && !did.has(v));
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`, rest = [], recorded = [], idle = streams().length;
  if (idle && !going().length) {
    step(idle > 1 ? `Esta página tiene ${idle} videos` : 'Esta página tiene un video', 'Keepsake puede copiar un video cuando se reproduce. Si quieres conservar uno, dale a reproducir ahora.', idle > 1 ? 'Dejarlos fuera' : 'Dejarlo fuera');
    while (!stopped && !going().length) await sleep(200);
    if (stopped) notes.push(idle > 1 ? `Quien conservó la página dejó fuera ${idle} videos.` : 'Quien conservó la página dejó fuera un video.');
  }
  for (let v; did.size < 5 && ([v] = going(), v);) {
    did.add(v); const tell = step(did.size > 1 ? 'Copiando el siguiente video' : 'Copiando el video', 'Keepsake busca el archivo completo del video, porque es mucho más rápido que grabarlo.', 'Dejarlo fuera'), at = v.currentTime; v.pause();
    const got = await entire(v, tell).catch(() => []); v.currentTime = at;
    got.forEach((f, k) => { let n = k ? -1 : slot(v); if (n < 0) n = list.length; list[n] = { url: f.url, what: k ? 'video without sound' : 'video', file: add(`files/${String(n + 1).padStart(3, '0')}.${ending(f.blob.type, f.url)}`, f.blob), size: f.blob.size, type: f.blob.type, width: f.width, height: f.height, sound: f.sound, ...(k ? {} : { src: v.currentSrc, at: clips.indexOf(v) }) }; });
    if (!got.length) stopped ? notes.push('Quien conservó la página dejó fuera un video.') : rest.push(v);
  }
  const others = streams().filter(v => !did.has(v) && slot(v) < 0).length; onStop = null;
  if (did.size && others) notes.push(`${others === 1 ? 'Otro video de la página no está' : `Otros ${others} videos de la página no están`} en esta copia. Keepsake copia hasta cinco videos que se hayan puesto en marcha.`);
  // What cannot be copied is recorded while it plays. Safari and Firefox have no way to do that.
  if (rest.length && !rest[0].captureStream) { notes.push(`${rest.length > 1 ? `No se pudieron copiar ${rest.length} videos` : 'No se pudo copiar un video'} de la página, y este navegador no puede ${rest.length > 1 ? 'grabarlos' : 'grabarlo'}. Chrome, Edge y Brave sí pueden.`); rest.length = 0; }
  for (const [n, v] of rest.entries()) {
    const long = Number.isFinite(v.duration) ? v.duration : 0; v.scrollIntoView({ block: 'center', behavior: 'instant' });
    const more = rest.length - n, want = await say(more > 1 ? `Esta página tiene ${n ? 'otros ' : ''}${more} videos` : `Esta página tiene ${n ? 'otro' : 'un'} video`, [`${more > 1 ? 'El sitio solo los transmite en streaming, así que no se pueden copiar como archivos. Esta pregunta es sobre el que ves ahora; los demás vienen después.' : 'El sitio solo lo transmite en streaming, así que no se puede copiar como archivo.'} Keepsake puede grabarlo mientras se reproduce${long ? `, lo que tarda ${mmss(long)} minutos` : ''}. La grabación es un archivo nuevo, y el informe lo indica.`], [more > 1 ? 'Grabar este video' : 'Grabar el video', 1], ['Dejarlo fuera', 0], ...(more > 1 ? [['Dejarlos todos fuera', 2]] : []));
    if (want !== 1) { notes.push(want ? `Quien conservó la página dejó fuera ${more} videos.` : 'Quien conservó la página dejó fuera un video.'); if (want) break; continue; }
    const was = [v.loop, v.playbackRate]; let mixer = null;
    try {
      const tell = step('Grabando el video', 'Deja esta pestaña en primer plano.', 'Detener la grabación'), chunks = [], t0 = new Date();
      v.loop = false; v.playbackRate = 1; if (long) v.currentTime = 0; await Promise.race([v.play(), sleep(4000)]).catch(() => {});
      while ((v.paused || v.seeking || v.readyState < 3) && !stopped) { tell(v.paused ? 'Dale a reproducir al video. La grabación empieza en cuanto se reproduzca.' : 'El video se está cargando.'); await sleep(100); }
      // When a video stalls, Chrome's recorder loses the step between picture and sound, unless the sound comes from its mixer.
      let live = v.captureStream(); const sound = live.getAudioTracks();
      if (sound.length) { mixer = new AudioContext(); await Promise.race([mixer.resume(), sleep(1000)]); if (mixer.state === 'running') { const to = mixer.createMediaStreamDestination(); mixer.createMediaStreamSource(new MediaStream(sound)).connect(to); live = new MediaStream([...live.getVideoTracks(), ...to.stream.getAudioTracks()]); } }
      const type = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)), rec = new MediaRecorder(live, { mimeType: type, videoBitsPerSecond: Math.max(25e5, Math.min(12e6, v.videoWidth * v.videoHeight * 4)) });
      rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); }; const over = new Promise(r => { rec.onstop = r; }); rec.start(1000);
      // While the video waits for the internet or stands still, the recording does too.
      const still = () => { if (rec.state === 'recording') rec.pause(); }, plays = () => { if (rec.state === 'paused') rec.resume(); }; v.addEventListener('waiting', still); v.addEventListener('pause', still); v.addEventListener('playing', plays);
      while (!stopped && !v.ended && rec.state !== 'inactive' && !(long && v.currentTime > long - .1)) { await sleep(200); tell(`${mmss(v.currentTime)}${long ? ` de ${mmss(long)}` : ''}. ${v.paused ? 'El video está detenido. Dale a reproducir para continuar.' : 'Deja esta pestaña en primer plano.'}`); }
      const complete = !stopped; v.removeEventListener('waiting', still); v.removeEventListener('pause', still); v.removeEventListener('playing', plays); if (rec.state !== 'inactive') rec.stop(); await Promise.race([over, sleep(5000)]); v.pause(); if (!chunks.length) throw 0;
      recorded.push({ file: add(`files/recording-${recorded.length + 1}.${type.startsWith('video/mp4') ? 'mp4' : 'webm'}`, new own.Blob(chunks, { type: type.split(';')[0] })), src: v.currentSrc, at: clips.indexOf(v), from: t0.toISOString(), to: new Date().toISOString(), width: v.videoWidth, height: v.videoHeight, duration: long, complete });
    } catch { notes.push('No se pudo grabar un video de la página porque el sitio lo protege.'); }
    mixer?.close(); [v.loop, v.playbackRate] = was; onStop = null;
  }
  leave.splice(0).forEach(f => f());

  // ---------------------------------------------------------------- 7. pack it and hand it over
  await say('Empaquetando', ['Ya casi está.']);
  const hex = (b) => [...new Uint8Array(b)].map(n => n.toString(16).padStart(2, '0')).join('');
  for (const f of files) if (digest && f.blob.size < 2e8) f.sha256 = hex(await digest.digest('SHA-256', await f.blob.arrayBuffer()));
  if (location.href.split('#')[0] !== here) notes.push(`Mientras se conservaba, la página cambió su propia dirección a ${location.href}.`);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone, ua = navigator.userAgentData;
  const info = {
    format: 'keepsake', version: VERSION, url: address, title, referrer: document.referrer, started: started.toISOString(), ended: new Date().toISOString(), zone, offset: -started.getTimezoneOffset(),
    page: { width: size[0], height: size[1], window: [innerWidth, innerHeight], density: devicePixelRatio, charset: document.characterSet, type: document.contentType, modified: document.lastModified, language: document.documentElement.lang, box: inner, whole },
    browser: { agent: navigator.userAgent, brands: ua?.brands?.map(b => `${b.brand} ${b.version}`), platform: ua?.platform || navigator.platform, languages: navigator.languages },
    sent, loaded: nav && { url: nav.name, at: new Date(performance.timeOrigin).toISOString(), status: nav.responseStatus, protocol: nav.nextHopProtocol, how: nav.type }, photographed: shots.taken || null, shots: [...shots], styles: made, frames, gone: parts.map(p => [p.list, p.html.length]), lists: [...lists.values()].map(({ way, tag, order, fixed }) => ({ way, tag, order, fixed })), outside: [...new Set(outside)], list, recorded, notes: [...new Set(notes)],
    asked: seen.map(r => ({ url: r.name, by: r.initiatorType, status: r.responseStatus, bytes: r.encodedBodySize })),
    files: files.map(({ name, blob, sha256 }) => ({ name, size: blob.size, type: blob.type, sha256 }))
  };
  const head = new own.TextEncoder().encode(own.JSON.stringify(info)), pack = new own.Blob(['KEEPSAKE', new Uint32Array([head.length]), head, ...files.map(f => f.blob)], { type: 'application/x-keepsake' });
  const its = list.filter(i => i.file || !i.aside), copied = `${its.filter(i => i.file).length} de sus ${its.length} archivos se han copiado`, missing = its.filter(i => !i.file && /image|video|audio/.test(i.what)).length - recorded.length, summary = [shots.length ? `La página está fotografiada${missing > 0 ? `, y ${copied}` : ' y sus imágenes están copiadas'}.` : `${copied}, pero todavía no hay una imagen de la página.`, 'Ahora Keepsake se abre en otra pestaña, donde puedes revisarlo todo, añadir tu nombre y guardar el archivo.'];
  const save = () => { const a = el('a', { href: own.URL.createObjectURL(pack), download: `${location.hostname} ${started.toISOString().slice(0, 16).replace(/[T:]/g, '-')}.keepsake` }); root.append(a); a.click(); };
  for (;;) {
    const w = await say('La página está copiada', summary, ['Abrir en Keepsake', 1], ['Guardar como archivo', 2], ['Descartar', 0]);
    if (!w) return close();
    if (w === 1) {
      // The tool answers to the empty frame that opened it, where the site's own scripts do not hear it.
      const tab = own.open(`${TOOL}#from-page`, '_blank'), ok = await new Promise(r => {
        const hear = (e) => { if (e.origin !== new URL(TOOL).origin || e.source !== tab) return; if (e.data === 'keepsake-ready') tab.postMessage({ keepsake: pack }, e.origin); if (e.data === 'keepsake-got') { clearTimeout(t); say('Entregando la copia', ['Deja abierta esta pestaña un momento.']); } if (e.data === 'keepsake-done') { stop(); r(true); } };
        const stop = () => { own.removeEventListener('message', hear); clearTimeout(t); }, t = setTimeout(() => { stop(); r(false); }, 20000); own.addEventListener('message', hear);
        if (!tab || tab.closed) { stop(); r(false); }
      });
      if (ok) { await say('Entregada', ['Keepsake ya tiene la página, en su propia pestaña. Puedes cerrar esta.'], ['Cerrar este mensaje', 1]); return close(); }
      summary.splice(0, 9, 'Este sitio no deja que sus páginas se comuniquen con otra pestaña. Guarda la copia como archivo y arrástralo a Keepsake.');
      if (await say('Un paso más', summary, ['Guardar el archivo', 1], ['Volver', 0])) { save(); summary.splice(0, 9, 'El archivo está en tu carpeta de descargas. Arrástralo a Keepsake para terminar el archivo.'); }
    } else { save(); summary.splice(0, 9, 'El archivo está en tu carpeta de descargas. Arrástralo a Keepsake para terminar el archivo.'); }
  }
})();
