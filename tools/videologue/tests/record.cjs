// Makes samples/answers.json: what the models said about the films of the example (../learn/), so that nobody has to download
// them for it. Everything comes from the tool itself with its real models; the numbers are only rounded. It takes the larger of
// the two detectors, as on a computer with WebGPU, but runs it on the processor, so no graphics card is needed. At the end the
// films are read again with the answers alone and have to give the same catalogue. Takes some minutes and a connection:
//   python3 -m http.server 8790 &   then, from the tools folder,   node videologue/tests/record.cjs [folder that keeps the browser's downloads]
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), BASE = process.env.BASE || 'http://localhost:8790';
const DIR = path.join(__dirname, '../samples'), OUT = path.join(DIR, 'answers.json'), FILMS = [1, 2, 3].map(n => path.join(DIR, `car-park-${n}.mp4`)), profile = process.argv[2] || path.join(os.tmpdir(), 'videologue-record');
const LIMITS = [.4, .25, .2, .3, .35, .45, .5]; // the example uses the first two. With the others the slider can be tried out without a download
const HAND = { film: 'car-park-3.mp4', box: [345, 100, 475, 360], label: 'empty place' }; // drawn at the beginning of that film
const LARGE = [['await navigator.gpu?.requestAdapter()', '{ features: new Set() }'], ["load(MODELS.gpu, 'webgpu')", "load(MODELS.gpu, 'wasm')"]];
const catalogue = () => new Promise((ok) => { const q = indexedDB.open('videologue-learn'); q.onsuccess = () => { const r = q.result.transaction('things').objectStore('things').getAll(); r.onsuccess = () => { ok(r.result.map(t => JSON.stringify([t.label, t.score?.toFixed(3), t.t, t.box.map(Math.round), t.seen.map(s => [s.t0, s.t1, s.n])])).sort()); q.result.close(); }; }; });

(async () => {
  const c = await chromium.launchPersistentContext(profile, { viewport: { width: 1280, height: 900 } }), T = Date.now(), log = (...a) => console.log(`${Math.round((Date.now() - T) / 1000)} s`, ...a);
  const open = async (real) => {
    const p = await c.newPage(); p.setDefaultTimeout(0); p.on('pageerror', e => log('error', e.message)); p.on('dialog', d => d.accept());
    await p.route(`${BASE}/**`, async (r) => {
      const u = r.request().url(); if (real && u.endsWith('answers.json')) return r.abort();
      const a = await r.fetch(); let body = await a.body(); if (real && u.endsWith('videologue/app.js')) for (const [x, y] of LARGE) { const t = body.toString(); if (!t.includes(x)) throw new Error('app.js has changed: ' + x); body = t.replace(x, y); }
      await r.fulfill({ response: a, body, headers: { ...a.headers(), 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'credentialless' } }); // lets the models use several cores
    });
    if (!real) await p.route(u => /(^|\.)(huggingface\.co|hf\.co)$/.test(u.hostname), r => { log('ERROR: the answers are not complete, the tool asked for', r.request().url().slice(0, 90)); return r.abort(); });
    await p.goto(`${BASE}/videologue/?learn`); await p.waitForFunction(() => window.kitLearn); return p;
  };
  const search = async (p, min) => {
    if (await p.isVisible('#saved button')) { await p.click('#saved button'); await p.evaluate(() => document.querySelector('#wipe').click()); await p.waitForFunction(() => !document.querySelector('#saved button')); }
    await p.evaluate((v) => { const e = document.querySelector('#look').elements.min; e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, min);
    await p.setInputFiles('#file', FILMS);
    for (let last = ''; await p.evaluate(() => document.querySelector('#scr-review').hidden); await p.waitForTimeout(500)) { const s = (await p.textContent('#prog-text')).replace(/\d+ cosas?.*/, ''); if (s !== last && min === LIMITS[0]) log(last = s); }
    log(`lowest score ${min}:`, await p.innerText('#rev h2')); const all = await p.evaluate(catalogue); await p.click('#rev-go'); return all;
  };
  const mark = async (p) => {
    await p.selectOption('#f-video', { label: HAND.film }); await p.click('#t-mark'); await p.waitForFunction(() => document.querySelector('#mark-view video')?.readyState >= 2);
    const r = await p.locator('#mark-draw').boundingBox(), [x0, y0, x1, y1] = HAND.box.map((v, i) => i % 2 ? r.y + v / 720 * r.height : r.x + v / 1280 * r.width); await p.mouse.move(x0, y0); await p.mouse.down(); await p.mouse.move(x1, y1, { steps: 5 }); await p.mouse.up();
    await p.fill('#mark-f [name=label]', HAND.label); await p.click('#mark-save'); await p.waitForFunction(() => /ya está en tu catálogo/.test(document.querySelector('#mark-msg').textContent)); log(await p.textContent('#mark-msg')); await p.click('#mark [data-close]'); await p.click('#brand');
  };
  const run = async (p) => { const l = []; for (const m of LIMITS) { l.push(await search(p, m)); if (m === LIMITS[0]) await mark(p); else await p.click('#brand'); } return l; };

  const p = await open(true), first = await run(p);
  const got = await p.evaluate(() => {
    const b64 = (v) => btoa(String.fromCharCode(...new Uint8Array(Float32Array.from(v).buffer))), n = (x) => +x.toPrecision(6), each = (o, f) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)]));
    return each(kitLearn.brought, o => ({ things: each(o.things, ({ model, boxes }) => ({ model, boxes: boxes.map(([l, ...x]) => [l, ...x.map(n)]) })), faces: each(o.faces, l => l.map(d => ({ ...d, score: n(d.score), box: d.box.map(n) }))), looks: o.looks.map(([t, b, v]) => [t, b.map(n), b64(v)]) }));
  });
  fs.writeFileSync(OUT, JSON.stringify(got)); log(fs.statSync(OUT).size, 'bytes'); await p.close();
  const second = await run(await open(false)), bad = LIMITS.filter((m, i) => JSON.stringify(first[i]) !== JSON.stringify(second[i]));
  for (const m of bad) { const [a, b] = [first, second].map(x => x[LIMITS.indexOf(m)]); log(`lowest score ${m}: NOT the same catalogue:\n${a.filter(x => !b.includes(x)).join('\n')}\nbecame\n${b.filter(x => !a.includes(x)).join('\n')}`); }
  log(bad.length ? 'NOT the same' : 'With the answers alone the catalogues are the same.'); await c.close(); process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
