// Learn a tool with an example, step by step: learn/?<tool>, and learn/?<tool>#3 for its third part.
//
// The tool runs in a frame, just as people know it, with ?learn in its address. Beside it this page says what to do, one
// step at a time, with a yellow ring around what to press. The person does each step in the real tool, or presses "Do it
// for me", or "Play" to watch. Nothing else in the tool reacts meanwhile, so nobody gets lost. A tool that keeps things in
// the browser keeps those of the example apart: it looks for ?learn itself.
//
// steps/<tool>.js exports the steps as a list. A step:
//   part     the name of a new part, on its first step. enter: async () => brings a freshly opened tool to where this part
//            begins, for people who jump to it. Without it the steps before are done quickly
//   count    a short line above the step, such as "Mark 3 of 14"
//   t, h     what to do now, in one sentence, and why, or what there is to see. HTML, or a function that returns it
//   at       what the step is about: a selector, or a function that finds the element. It gets the ring, and only it can be
//            used during the step. also: more that can be used, a list of the same. ring: false leaves the ring out
//   instead  pressing `at` runs `run` and not the tool's own action, for buttons that would ask for a file
//   spot     () => [x, y] in the frame: a ring to be pressed there. Pressing it calls run
//   to       () => [x, y]: something in `at` has to be dragged from spot to here
//   text     what has to be typed into `at`. pick: the value that has to be chosen there
//   any      with text: other words are fine too, so it is done once something was typed and the person has stopped for a
//            moment. It can also be a function that says whether what is there is enough
//   run      what "Do it for me" does. Without it: `at` is pressed, gets the text, or the value
//   done     () => true once the step is done. Without it: when `at` was pressed, or holds the text or the value
//   look     there is nothing to do but look. "Next" goes on. free: `at` can be used meanwhile
//   wait     nothing to do either: it goes on by itself once done() is true
//   before   async () => runs first. after: async () => runs when the step is done. skip: () => true leaves the step out
//   page     the page that has to be in the frame from here on, such as '../standpoint/?learn', for an example that leads through
//            several tools
//   many     it takes several presses. t is then written anew after each
//   slow     what to say when it takes longer than a few seconds. most: after how many ms to offer to go on anyway
// It can also export end = { t, h }, the last words, and url, if the tool has to be opened with another address.
import { frame, win, way, sleep, until, seen, find, put, type } from './tool.js';
import { EXAMPLES } from './examples.js';

const el = (id) => document.getElementById(id), make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.flat().filter(k => k != null && k !== false)); return e; };
const TAP = matchMedia('(pointer: coarse)').matches, words = (t) => TAP ? String(t ?? '').replace(/\b([Hh])az (?:doble )?clic(?: en)?\b/g, (_, h) => h === 'H' ? 'Toca' : 'toca').replace(/\b([Hh])acer clic(?: en)?\b/g, (_, h) => h === 'H' ? 'Tocar' : 'tocar') : String(t ?? '');
const safe = (f) => { try { return f?.(); } catch { return null; } }, swap = (e, t) => { if (e.was !== t) { e.innerHTML = String(t ?? '').replace(/\d{4}-\d\d-\d\d/g, '<span class="nb">$&</span>'); e.was = t; } }, on = (e, v) => { if (e.hidden === v) e.hidden = !v; };

const id = location.search.slice(1).split('&')[0], ex = EXAMPLES.find(e => e.id === id);
if (ex) lead(ex).catch(e => { console.error(e); swap(el('what'), 'No se pudo abrir el ejemplo.'); swap(el('why'), location.protocol === 'file:' ? 'Abre las herramientas desde una dirección web o un servidor local, no directamente desde una carpeta.' : 'Revisa tu conexión y vuelve a cargar la página.'); });
else { el('stage').remove(); el('list').hidden = false; document.body.classList.add('all'); el('examples').append(...EXAMPLES.map(e => make('li', {}, make('a', { href: `?${e.id}` }, make('b', { textContent: e.name }), make('span', { textContent: e.what }))))); }

async function lead(ex) {
  document.title = `${ex.name}, paso a paso · Investigations Lab`; el('name').textContent = ex.name; el('own').href = `../${ex.id}/`; frame.title = `${ex.name} con el ejemplo`; el('guide').hidden = false;
  const { default: steps, end = {}, url = `../${ex.id}/?learn` } = await import(`./steps/${ex.id}.js`);
  const parts = steps.flatMap((s, i) => s.part ? [{ name: s.part, i, enter: s.enter }] : []), partOf = (i) => parts.findLastIndex(p => p.i <= i), read = new Set(); let edited = 0; // when something was typed last
  // at: the step that is due, view: the one that is shown, turn: goes up with every change, so that what still runs for an earlier one stops
  let at = -1, view = -1, turn = 0, ready = false, pressed = false, typed = false, playing = false, showing = false, free = false, down = false, goal = -1, target = null, clips = [], late = 0, lost = 0;
  const say = (v) => words(typeof v === 'function' ? safe(v) : v), now = () => steps[at], ring = el('ring'), dot = el('spot'), aim = el('goal'), path = el('path'), hand = el('hand'), acts = el('acts'), open = el('open');

  // ---------------------------------------------------------------- the panel
  const items = parts.map((p, k) => make('li', {}, make('button', { type: 'button', textContent: p.name, onclick: () => { menu(false); jump(k); } }))); el('parts').append(...items);
  const menu = (v) => { el('guide').classList.toggle('open', v); open.setAttribute('aria-expanded', v); }; open.onclick = () => menu(!el('guide').classList.contains('open'));
  const DO = {
    own: ['Hazlo por mí', () => show()], next: ['Siguiente', () => pass(), 'pri'], on: ['Continuar', () => { view = at; draw(); }, 'pri'], anyway: ['Continuar igual', () => { playing = false; step(at + 1); }],
    play: ['Reproducir', () => { playing = true; draw(); go(); }], pause: ['Pausar', () => { playing = false; draw(); }], back: ['Atrás', () => { playing = false; view = Math.max(0, Math.min(view, steps.length) - 1); draw(); }], again: ['Empezar de nuevo', () => jump(0)]
  };
  acts.onclick = (e) => { const b = e.target.closest('[data-act]'); if (b) DO[b.dataset.act][1](); };
  function draw() {
    const s = steps[view], old = view < at, last = !s && !old, k = way.quick ? partOf(goal) : partOf(Math.min(view, steps.length - 1)), had = acts.contains(document.activeElement);
    items.forEach((li, i) => { li.className = i === k && !last ? 'now' : i < partOf(at) || last ? 'done' : ''; i === k && !last ? li.firstChild.setAttribute('aria-current', 'step') : li.firstChild.removeAttribute('aria-current'); }); open.textContent = last ? 'Terminado' : `${k + 1} ${parts[k].name}`;
    const a = parts[k].i, z = parts[k + 1]?.i ?? steps.length; items[k].style.setProperty('--part', `${last ? 100 : Math.round(100 * (view - a) / (z - a))}%`); el('guide').dataset.state = free ? 'free' : last ? 'end' : way.quick || !ready ? 'busy' : old ? 'old' : s.look ? 'look' : s.wait ? 'wait' : 'do'; el('guide').dataset.step = way.quick ? 'quick' : at;
    const more = s?.any && !old ? ' Puedes usar tus propias palabras.' : '', [n, t, h] = free ? ['', 'Ahora puedes usar todo.', 'Para seguir con el ejemplo, elige una parte arriba. Empezará desde cero.'] : way.quick ? ['', 'Un momento', 'Se están haciendo por ti los pasos anteriores a esta parte.'] : last ? ['', end.t || 'Ese fue todo el ejemplo.', end.h || 'Explora aquí o haz lo mismo con tus propios archivos.'] : [old ? 'Ya hecho' : s.count || '', s.t, more ? `${say(s.h)}${more}` : s.h];
    on(el('count'), !!n); el('count').textContent = n; swap(el('what'), say(t)); swap(el('why'), say(h)); on(el('why'), !!el('why').was);
    const l = free ? [] : way.quick ? ['pause'] : last ? ['again', 'back'] : old ? ['on', 'back'] : [s.look ? 'next' : s.wait ? null : 'own', late > 1 && 'anyway', playing ? 'pause' : 'play', view > 0 && 'back'].filter(Boolean), key = `${l}${ready}${last}`;
    if (acts.was !== key) {
      acts.was = key; acts.replaceChildren(...(last && !free ? [make('a', { className: 'btn pri', href: `../${ex.id}/`, textContent: 'Usarla para mi trabajo' })] : []), ...l.map(x => make('button', { type: 'button', className: `btn ${DO[x][2] || ''}`, textContent: DO[x][0], disabled: !ready && ['own', 'next'].includes(x) }))); acts.querySelectorAll('button').forEach((b, i) => { b.dataset.act = l[i]; });
      if (had && !acts.contains(document.activeElement)) (acts.querySelector('button:not(:disabled),a') || el('what')).focus({ preventScroll: true });
    }
  }
  let calm = 0; const hint = (t, ms = 7000) => { swap(el('hint'), t); clearTimeout(calm); if (t) calm = setTimeout(() => swap(el('hint'), ''), ms); };
  const again = (e) => { e.classList.remove('again'); void e.offsetWidth; e.classList.add('again'); }, nudge = () => { const s = now(); again(ring); again(dot); hint(!ready || way.quick ? 'Un momento.' : view !== at ? 'Presiona primero «Continuar».' : s.look ? 'Presiona «Siguiente» para continuar.' : s.wait ? 'Un momento, la herramienta está trabajando.' : 'Eso no es parte de este paso. Usa lo que muestra el anillo amarillo o presiona «Hazlo por mí».'); };

  // ---------------------------------------------------------------- the ring and the pointer. The frame starts at the top left, so its places are those of this page
  const cut = (r) => [r.left, r.top, r.right, r.bottom], meet = (a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])], room = () => [0, 0, frame.clientWidth, frame.clientHeight];
  const clipping = (e) => { const l = []; for (let c = e, p = e?.parentElement; p && p !== p.ownerDocument.body && win.getComputedStyle(c).position !== 'fixed'; c = p, p = p.parentElement) { const { overflow, display } = win.getComputedStyle(p); if (/auto|scroll|hidden|clip/.test(overflow) && display !== 'contents') l.push(p); } return l; }, shown = (e) => clips.reduce((a, c) => meet(a, cut(c.getBoundingClientRect())), meet(cut(e.getBoundingClientRect()), room())); // the part of it that can be seen
  const set = (e, l, t, w, h) => { const k = [l, t, w, h].map(v => Math.round(v * 2)).join(); if (e.key !== k) { e.key = k; e.style.left = `${l}px`; e.style.top = `${t}px`; if (w) { e.style.width = `${w}px`; e.style.height = `${h}px`; } } };
  function place() {
    requestAnimationFrame(place); const s = now(), live = s && ready && view === at && !free && !way.quick; if (!live) return [ring, aim, dot, path].forEach(e => on(e, false)); if (target && !seen(target)) target = null; if (!target && s.at) { target = safe(() => find(s.at)); clips = clipping(target); }
    const r = target && shown(target), was = stood; stood = r && String(cut(target.getBoundingClientRect()).map(Math.round)); if (r && (r[2] - r[0] <= 6 || r[3] - r[1] <= 6 || far(target)) && !showing && scrolled !== at) { if (!out || stood !== was) out = performance.now(); else if (performance.now() - out > 500 && tries < 3) { out = 0; tries++; bring(target); } } else out = 0;
    const v = !!r && !s.spot && !s.wait && s.ring !== false && !showing && r[2] - r[0] > 6 && r[3] - r[1] > 6; if (v) { const [a, b, c, d] = meet([r[0] - 3, r[1] - 3, r[2] + 3, r[3] + 3], [6, 6, room()[2] - 6, room()[3] - 6]); set(ring, a, b, c - a, d - b); } on(ring, v); // around it, and never beyond the edge of the window
    const p = s.spot && safe(s.spot), q = s.to && safe(s.to), b = r || room(), inside = (p) => !!p && within(p, b); if (p) { set(dot, ...p); dot.style.pointerEvents = q || showing ? 'none' : ''; } on(dot, inside(p)); if (q) set(aim, ...q); on(aim, inside(q)); if (p && q) { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); set(path, ...p, Math.max(1, d - 34), 4); path.style.transform = `rotate(${Math.atan2(q[1] - p[1], q[0] - p[0])}rad) translate(19px,-2px)`; } on(path, inside(p) && inside(q) && !showing);
    if (p && !inside(p) && !showing) { if (!lost) lost = performance.now(); else if (performance.now() - lost > 1500 && lost > 0) { lost = -1; hint('El punto está fuera de la vista. Aleja el zoom para encontrarlo o presiona «Hazlo por mí».', 1e6); } } else if (lost) { if (lost < 0) hint(''); lost = 0; }
  }
  let out = 0, tries = 0, scrolled = -1, stood = ''; // a tool may scroll by itself and take the place out of sight. Once the page is at rest it is brought back, unless the person has scrolled
  const under = (e, [a, b, c, d]) => [b + 4, (b + d) / 2, d - 4].some(y => { let p = e.getRootNode().elementFromPoint((a + c) / 2, y); if (e.contains(p)) return false; for (; p && !p.contains(e); p = p.parentElement) if (/sticky|fixed/.test(win.getComputedStyle(p).position)) return true; return false; }); // a bar that stays in place covers it
  const within = (p, b) => p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3], far = (e) => { const s = now(), a = s?.spot && cut(e.getBoundingClientRect()), b = a && shown(e); if (!b || b.join() === a.join()) return false; const l = [s.spot, s.to].map(f => f && safe(f)).filter(Boolean); return l.length > 0 && l.every(p => within(p, a)) && !l.every(p => within(p, b)) && l; }; // the spots of a step in a map or picture that is larger than the window, when they are not in view
  const whole = (e) => { const r = e.getBoundingClientRect(), v = shown(e); return !under(e, v) && v[2] - v[0] >= .98 * Math.min(r.width, room()[2]) && v[3] - v[1] >= .98 * Math.min(r.height, room()[3]); }, frames = () => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)));
  async function bring(e) { // into view, if it is not
    if (!e) return; for (let p = e.parentElement; p; p = p.parentElement) p.scrollTo({ left: p.scrollLeft, top: p.scrollTop, behavior: 'instant' }); // a scroll that is still under way ends here, or the places measured next would be wrong
    if (whole(e) && !far(e)) return; const me = turn; if (!way.still && !way.quick) { await frames(); if (!e.isConnected) e = safe(() => find(now().at)); } if (me === turn && e) move(e); // browsers lose a smooth scroll that begins in the moment in which another one is stopped. Meanwhile the tool may have drawn the place anew
  }
  function move(e) {
    const l = far(e), page = e.ownerDocument.scrollingElement; for (let c = e.parentElement; l && c; c = c.parentElement) if (c === page || /auto|scroll/.test(win.getComputedStyle(c).overflowY)) {
      const [, a, , b] = c === page ? room() : meet(cut(c.getBoundingClientRect()), room()), by = l.reduce((y, p) => y + p[1] / l.length, 0) - (a + b) / 2, was = c.scrollTop, to = (top, behavior) => c.scrollTo({ top, behavior }); to(was + 2 * Math.sign(by), 'instant'); if (c.scrollTop === was) continue; /* the page often scrolls in the place of its body */
      to(was, 'instant'); return to(was + by, way.still || way.quick ? 'instant' : 'smooth');
    }
    if (!whole(e)) e.scrollIntoView({ block: e.getBoundingClientRect().height > .8 * room()[3] ? 'start' : 'center', inline: 'nearest', behavior: way.still || way.quick ? 'auto' : 'smooth' });
  }
  let last = null; const lies = (x, y) => { hand.style.transform = `translate(${x - 4}px,${y - 2}px)`; last = [x, y]; }; way.move = (x, y) => { if (!hand.hidden) lies(x, y); }; way.point = point;
  async function point([x, y]) { // the pointer goes there and presses
    if (way.still || way.quick) return; const b = acts.getBoundingClientRect(), a = last || [b.left + 40, b.top + 10]; on(hand, true);
    await hand.animate([a, [x, y]].map(([x, y]) => ({ transform: `translate(${x - 4}px,${y - 2}px)` })), { duration: Math.min(700, 250 + Math.hypot(x - a[0], y - a[1]) * .7), easing: 'ease-in-out' }).finished; lies(x, y); await hand.firstElementChild.animate([{ transform: 'scale(1)' }, { transform: 'scale(.78)' }, { transform: 'scale(1)' }], 200).finished;
  }
  const rest = () => { on(hand, false); last = null; };

  // ---------------------------------------------------------------- the steps
  async function step(n) {
    const me = ++turn; if (way.quick && n >= goal) way.quick = false; at = view = Math.min(n, steps.length); const s = now(); ready = pressed = typed = false; late = tries = out = 0; target = null; if (!way.quick) hint('');
    if (!s) { playing = false; rest(); ready = true; slowly(false); draw(); el('what').focus({ preventScroll: true }); return; } if (!way.quick) history.replaceState(null, '', partOf(at) ? `#${partOf(at) + 1}` : location.pathname + location.search);
    if (safe(s.skip)) return step(n + 1); draw(); slowly(true); if (s.page && win.location.href.split('#')[0] !== new URL(s.page, location.href).href) { await load(s.page); if (me !== turn) return; } try { await s.before?.(); } catch (e) { console.warn(`Step ${n}:`, e); } if (me !== turn) return; if (safe(s.skip)) return step(n + 1);
    if (s.at && !await until(() => me !== turn || find(s.at), 20000)) { ready = true; late = 2; way.quick = playing = false; slowly(false); draw(); return hint('Esto no está donde el ejemplo esperaba.', 1e6); } if (me !== turn) return;
    halo(); target = find(s.at); clips = clipping(target); await bring(target); if (me !== turn) return; ready = true; slowly(false); draw(); if (!way.quick) hint(''); if (!s.look) finishes(s, n, me); if (playing || way.quick) go();
  }
  let slow = []; const slowly = (on) => { slow.forEach(clearTimeout); slow = on ? [[5000, 'Un momento, se está preparando.'], [45000, 'Esto está tardando más de lo normal. Si no pasa nada, revisa tu conexión y vuelve a cargar la página.']].map(([ms, t]) => setTimeout(() => way.quick || hint(t, 1e6), ms)) : []; }; // what is said while a step is not ready yet
  const halo = () => { for (const { shadowRoot: r } of win.document.body.children) if (r && !r.calm) { r.calm = true; const c = new win.CSSStyleSheet(); c.replaceSync(':focus-visible{box-shadow:none}'); r.adoptedStyleSheets = [...r.adoptedStyleSheets, c]; } }; // the dialog of the case marks the focus in the same yellow
  async function finishes(s, n, me) { // goes on once the step is done
    const e = () => find(s.at), same = (v) => String(v ?? '').trim().replace(/\s+/g, ' ').toLowerCase(), ok = s.done || (s.any ? () => (typed || performance.now() - edited > 1800) && (typeof s.any === 'function' ? s.any() : same(e()?.value).length > 2 && e().value !== was) : s.text !== undefined ? () => same(e()?.value) === same(s.text) : s.pick !== undefined ? () => e()?.value === String(s.pick) : () => pressed), t = performance.now(), was = s.any && e()?.value;
    while (me === turn) { if (!down && !showing && safe(ok)) break; if (s.many && view === at) swap(el('what'), say(s.t)); const w = performance.now() - t; if (s.wait || pressed && !s.many) { if (w > 4000 && !late) { late = 1; hint(say(s.slow || 'Un momento.'), 1e6); } if (w > (s.most || 40000) && late < 2) { late = 2; draw(); } } await sleep(50); }
    if (me !== turn) return; ready = false; if (s.text !== undefined && !typed) e()?.dispatchEvent(new win.Event('change', { bubbles: true })); /* typed by hand: tools often take a text only when its field is left */ try { await s.after?.(); } catch (x) { console.warn(`Step ${n}:`, x); } if (me === turn) { if (!way.quick && !s.wait) await sleep(250); if (me === turn) step(n + 1); }
  }
  async function show(own) { // does the step. own: the person pressed the right spot, so no pointer has to go there
    const s = now(), me = turn; if (!s || !ready || showing || view !== at || s.look || s.wait) return; showing = true;
    try {
      const e = find(s.at), p = safe(s.spot); if (!own) { if (e && !p) { await bring(e); if (!way.still && !way.quick) await sleep(250); } const r = e && shown(e); if (p || r) await point(p || [r[0] + Math.min((r[2] - r[0]) / 2, 160), r[1] + Math.min((r[3] - r[1]) / 2, 60)]); } if (me !== turn) return;
      if (s.run) await s.run(own); else if (s.text !== undefined) { typed = true; await type(e, s.text); } else if (s.pick !== undefined) put(e, s.pick); else e.click(); pressed = true;
    } catch (x) { console.warn(`Step ${at}:`, x); if (me === turn) { late = 2; draw(); hint('No funcionó. Inténtalo a mano o continúa.', 1e6); } } finally { showing = false; if (me === turn) draw(); if (!playing) setTimeout(() => { if (!playing && !showing) rest(); }, 1100); }
  }
  async function go() { // by itself, slowly enough to read along
    const me = turn, s = now(); if (!s || !ready) return; if (!way.quick) { const h = say(s.h), n = `${say(s.t)} ${h}`.length, fresh = !read.has(h), t = performance.now(), ms = s.look ? Math.max(2600, 55 * n) : fresh ? Math.min(8000, 1000 + 40 * n) : 420; read.add(h); if (!await until(() => me !== turn || !playing || performance.now() - t > ms) || me !== turn || !playing) return; }
    s.look ? pass() : s.wait || show();
  }
  async function pass() { const me = turn; ready = false; try { await now().after?.(); } catch (x) { console.warn(`Step ${at}:`, x); } if (me === turn) step(at + 1); } // on from a step where there was only something to look at
  frame.addEventListener('load', () => { win.document.documentElement.style.setProperty('--marker', 'color-mix(in srgb,var(--pri) 25%,transparent)'); /* the tools mark what has the focus in yellow, which would look like the ring */ for (const t of WATCH) win.addEventListener(t, guard, { capture: true, passive: false }); for (const t of ['wheel', 'touchmove', 'keydown']) win.addEventListener(t, (e) => { if (e.isTrusted) scrolled = at; }, { capture: true, passive: true }); win.addEventListener('beforeunload', e => e.stopImmediatePropagation(), true); }); // nobody loses work by leaving an example, so nothing has to ask
  const load = (page) => new Promise(ok => { frame.addEventListener('load', ok, { once: true }); win.location.replace(new URL(page, location.href)); });
  async function jump(k) { // to the beginning of a part
    const p = parts[k], me = ++turn, was = playing; playing = free = false; rest(); hint(''); at = view = goal = p.i; way.quick = !p.enter && k > 0; ready = false; target = null; draw(); slowly(true); await load(p.enter && steps.slice(0, p.i + 1).findLast(s => s.page)?.page || url); if (me !== turn) return; if (k && !p.enter) return step(0);
    try { await p.enter?.(); } catch (e) { console.warn(e); } if (me === turn) { playing = was; step(p.i); }
  }
  el('alone').onclick = () => { turn++; slowly(false); free = true; playing = way.quick = false; ready = true; rest(); hint(''); menu(false); draw(); };

  // ---------------------------------------------------------------- only what the step is about reacts
  const WATCH = ['pointerdown', 'mousedown', 'touchstart', 'click', 'dblclick', 'auxclick', 'contextmenu', 'keydown', 'dragenter', 'dragover', 'drop', 'pointerup', 'pointercancel', 'input'];
  function guard(e) {
    if (e.type === 'input') { edited = performance.now(); return; } if (e.type === 'pointerup' || e.type === 'pointercancel') { down = false; return; } const p = e.composedPath(), s = now(); if (free) return;
    const use = s && view === at && ready && !showing && !way.quick && !s.wait && !(s.look && !s.free) ? [!s.spot || s.to ? target : null, ...(s.also || []).map(a => safe(() => find(a))), steps[at - 1]?.any && safe(() => find(steps[at - 1].at)) /* people may still be writing there */].filter(Boolean) : [], mine = use.some(a => p.includes(a) || a.control && a.control === p[0]);
    if (!e.isTrusted) { if (s && target && p.includes(target) && e.type === 'click') setTimeout(() => { pressed = true; }); return; } // the guide itself, or the tool
    if (mine && s.instead && target && p.includes(target)) { if (e.type === 'click' || e.type === 'keydown' && /^(Enter| )$/.test(e.key)) { e.stopImmediatePropagation(); e.preventDefault(); show(true); } else if (e.type !== 'keydown') e.stopImmediatePropagation(); return; }
    if (mine) { const q = s.to && e.type === 'pointerdown' && safe(s.spot); if (!q || Math.hypot(e.clientX - q[0], e.clientY - q[1]) < 36) { if (e.type === 'pointerdown') down = true; if (e.type === 'click' && target && (p.includes(target) || target.control === p[0])) { const me = turn; setTimeout(() => { if (me === turn) pressed = true; }); } return; } }
    if (e.type === 'keydown' && (/^(Tab|Shift|Control|Alt|Meta|F\d+)$/.test(e.key) || /^(Arrow|Page|Home|End)/.test(e.key) && !e.target.closest?.('[role=button],[role=slider],input,select,canvas'))) return;
    e.stopImmediatePropagation(); if (e.cancelable && !/^(pointerdown|touchstart)$/.test(e.type)) e.preventDefault(); if (/^(pointerdown|keydown)$/.test(e.type) && !showing) nudge();
  }
  dot.onclick = () => show(true); dot.addEventListener('wheel', (e) => { e.preventDefault(); win.document.elementFromPoint(e.clientX, e.clientY)?.dispatchEvent(new win.WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY, deltaX: e.deltaX, deltaY: e.deltaY, deltaMode: e.deltaMode })); }, { passive: false });

  window.guide = { steps, jump, step, show, get at() { return at; }, get ready() { return ready && !way.quick && !showing; } }; place(); jump(Math.min(parts.length, Math.max(1, +location.hash.slice(1) || 1)) - 1);
}
