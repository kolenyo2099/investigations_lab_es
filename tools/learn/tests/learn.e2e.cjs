// Goes through an example in Chrome, step by step, on a computer (c) or a phone (p):
//   BASE=http://localhost:8790 node learn/tests/learn.e2e.cjs <tool> [part] [c|p] [hand|own|odd] [until step]
// hand: with real clicks, taps, typing and drags at the place that the ring shows. own: with "Do it for me".
// odd: what people also do: press the wrong thing, go back, play and pause, jump, look around.
// ONE=1 stops at the end of the part. SIZE=1920x1080 takes another window. SHOTS=<folder> saves a picture of every step. HOOK=<module> prepares the browser first,
// for example to take the libraries from disk.
const { chromium, devices } = require('playwright'), [, , tool, part = '1', kind = 'c', how = 'hand', until = '999'] = process.argv, phone = kind === 'p', BASE = process.env.BASE || 'http://localhost:8790';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), c = await b.newContext({ ...(phone ? devices['iPhone 13'] : { viewport: { width: 1366, height: 768 } }), ...(process.env.SIZE && { viewport: { width: parseInt(process.env.SIZE), height: +process.env.SIZE.split('x')[1] } }) }), p = await c.newPage(), cdp = await c.newCDPSession(p), T = Date.now(); let bad = 0;
  if (process.env.HOOK) await require(process.env.HOOK)(c);
  const log = (...a) => console.log(((Date.now() - T) / 1000).toFixed(1).padStart(6), ...a), is = (v, t) => { if (!v) bad++; console.log(v ? 'ok  ' : 'NOT ', t); }, done = async () => { await b.close(); if (bad) { console.log(`${bad} NOT OK`); process.exitCode = 1; } };
  p.on('pageerror', e => { bad++; log('PAGE ERROR', e.message); }); p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|WebGL|GroupMarker|swiftshader/i.test(m.text())) log(m.type().toUpperCase(), m.text().slice(0, 300)); });
  const state = () => p.evaluate(() => {
    const s = guide.steps[guide.at] || {}, el = (q) => document.querySelector(q), mid = (q) => { const e = el(q); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; };
    return { at: guide.at, n: guide.steps.length, ready: guide.ready, state: el('#guide').dataset.state, t: el('#what').textContent, hint: el('#hint').textContent, acts: [...document.querySelectorAll('#acts button,#acts a')].map(b => b.textContent).join(), spot: mid('#spot'), goal: mid('#goal'), ring: mid('#ring'), text: s.text, pick: s.pick, many: !!s.many };
  });
  const press = ([x, y]) => phone ? p.touchscreen.tap(x, y) : p.mouse.click(x, y), next = (l, ms) => p.waitForFunction((l) => guide.at !== l && guide.ready, l, { timeout: ms }).then(() => true, () => false);
  async function pull(a, b) { // from one spot to the other, which may shift on the way
    const touch = (type, q) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: q ? [{ x: q[0], y: q[1] }] : [] }), go = (q) => phone ? touch('touchMove', q) : p.mouse.move(...q), way = (a, b, n) => Array.from({ length: n }, (_, i) => a.map((v, k) => v + (b[k] - v) * (i + 1) / n));
    if (phone) await touch('touchStart', a); else { await p.mouse.move(...a); await p.mouse.down(); } for (const q of way(a, b, 12)) await go(q); const g = (await state()).goal; if (g) for (const q of way(b, g, 4)) await go(q); await (phone ? touch('touchEnd') : p.mouse.up());
  }
  async function still(w) { for (let k = 0; k < 60 && w.state === 'do' && !w.spot && !w.ring; k++) { await p.waitForTimeout(100); w = await state(); } for (let k = 0, o = '', same = 0; k < 25; k++) { const q = JSON.stringify([w.spot, w.ring]); same = q === o ? same + 1 : 0; if (same >= (w.goal ? 4 : 1) && (w.ring || w.spot || w.state !== 'do')) break; o = q; await p.waitForTimeout(110); w = await state(); } return w; } // until the ring rests. A drag waits longer, because a slow scroll can begin late and would move the place under it

  const cursor = () => p.evaluate(() => [...document.querySelectorAll('iframe')].some(f => { let a = f.contentDocument.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a?.matches('input,textarea,[contenteditable]'); })); // is somebody writing somewhere?
  await p.goto(`${BASE}/learn/?${tool}${how === 'odd' ? '' : `#${part}`}`); await p.waitForFunction(() => window.guide, null, { timeout: 20000 });
  if (how === 'odd') return odd().then(done);
  for (let last = -1; ;) {
    const ok = await next(last, 45000); if (last < 0) await p.waitForTimeout(500); /* the page still moves a little when its fonts arrive. Nobody presses that fast */ let w = await state(); if (!ok) { bad++; log('STUCK', JSON.stringify(w)); break; } last = w.at; if (w.at >= +until || process.env.ONE && await p.evaluate((n) => guide.steps.slice(0, n + 1).filter(s => s.part).length, w.at) > +part) break;
    w = await still(w); log(`${w.at}/${w.n} [${w.state}] ${w.t}${w.hint ? ` (${w.hint})` : ''}`); if (process.env.SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.SHOTS}/${tool}-${kind}-${String(w.at).padStart(3, '0')}.png` }); } if (w.at >= w.n) break;
    if (w.state === 'look') { await p.click('[data-act=next]'); continue; } if (w.state !== 'do') continue; if (how === 'own') { await p.click('[data-act=own]'); continue; }
    if (w.spot && w.goal) await pull(w.spot, w.goal);
    else if (w.text !== undefined) { await press(w.ring); await p.waitForTimeout(100); if (!await cursor()) { log('no cursor there, pressed again'); w = await still(await state()); await press(w.ring); await p.waitForTimeout(100); } await p.keyboard.press('ControlOrMeta+a'); await (w.text ? p.keyboard.type(w.text) : p.keyboard.press('Delete')); }
    else if (w.pick !== undefined) await (await p.frames()[1].evaluateHandle(([x, y]) => document.elementFromPoint(x, y).closest('select'), w.ring)).asElement().selectOption(String(w.pick));
    else if (w.spot || w.ring) { await press(w.spot || w.ring); for (let k = 0; w.many && k < 80; k++) { await p.waitForTimeout(250); const n = await state(); if (n.at !== w.at || !n.ready) break; if (n.spot || n.ring) await press(n.spot || n.ring); } }
    else { bad++; log('NOTHING TO PRESS'); break; }
  }
  await done();

  async function odd() {
    const act = async (x) => { await p.click(`[data-act=${x}]`); await p.waitForTimeout(200); }, at = (n, ms = 30000) => p.waitForFunction((n) => guide.at === n && guide.ready, n, { timeout: ms }).then(() => true, () => false); let s;
    is(await at(0), 'starts at the first step'); s = await state(); const kind0 = s.state;
    if (kind0 === 'do') { const q = await p.evaluate(() => { const f = document.querySelector('iframe'), r = document.querySelector('#ring').getBoundingClientRect(); return [r.x > 200 ? 20 : f.clientWidth - 20, 60]; }); await press(q); await p.waitForTimeout(200); s = await state(); is(s.at === 0 && /no es parte de este paso/.test(s.hint), `a wrong press: ${s.hint}`); }
    await act(kind0 === 'do' ? 'own' : 'next'); is(await at(1), 'done for me'); await act('back'); s = await state(); is(s.state === 'old', `back shows the step before: ${s.t} (${s.acts})`); await act('on'); s = await state(); is(s.state !== 'old', `on again: ${s.t}`);
    await act('play'); is(await p.waitForFunction(() => guide.at >= 3, null, { timeout: 45000 }).then(() => true, () => false), 'plays by itself'); await act('pause'); await p.waitForTimeout(1500); const k = (await state()).at; await p.waitForTimeout(2500); is((await state()).at === k, `stays when paused, at step ${k}`);
    const parts = await p.evaluate(() => guide.steps.flatMap((s, i) => s.part ? [i] : [])), m = Math.min(3, parts.length); if (phone) { await p.click('#open'); is(await p.isVisible('#parts'), 'all parts open on the phone'); } await p.click(`#parts li:nth-child(${m}) button`); is(await at(parts[m - 1], 60000), `jumps to part ${m}`); is(await p.evaluate(() => location.hash) === `#${m}`, 'the address keeps the part');
    if (phone) await p.click('#open'); await p.click('#alone'); await p.waitForTimeout(200); s = await state(); is(s.state === 'free', `looking around: ${s.t}`);
    is(await p.evaluate(() => { const f = document.querySelector('iframe').contentWindow, b = [...f.document.querySelectorAll('button,a')].find(b => b.getClientRects().length); let ok = false; b.addEventListener('click', (e) => { ok = true; e.preventDefault(); e.stopPropagation(); }, { once: true }); b.click(); return ok; }), 'everything reacts then'); await p.evaluate(() => guide.jump(0)); is(await at(0), 'and it can start again');
  }
})();
