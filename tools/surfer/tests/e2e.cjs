// Posts that say nearly the same, in the page itself, with a small stand-in for the language model. With ONLINE=1 the first
// case uses the real one (135 MB). From the tools folder:  python3 -m http.server 8790 &  then  node surfer/tests/e2e.cjs   (needs Playwright with Chromium)
const { chromium } = require('playwright'), assert = require('node:assert/strict'), fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:8790', ONLINE = !!process.env.ONLINE, WAIT = ONLINE ? 150000 : 15000;
// The stand-in: texts about the same thing get the same numbers. Like the real runtime, it does not start a second time after a failure.
const MODEL = `let dead = false; const about = [/bridge|puente|جسر/i, /cat |gato/i];
export const pipeline = async (task, id, o) => { o.progress_callback({ status: 'progress', file: 'model', loaded: 45e6 }); dead ||= !(await fetch('/stand-in')).ok; if (dead) throw new Error('no runtime');
  return async (t) => { const data = new Float32Array(384), k = about.findIndex(a => a.test(t)); data[k < 0 ? 2 + [...t].reduce((h, c) => (h * 31 + c.charCodeAt()) % 380, 7) : k] = 1; return { data }; }; };`;
const BRIDGE = ['The bridge in the harbour is closed for repairs until March. #news', '#puerto El puente del puerto está cerrado por obras hasta marzo https://example.org/1', 'الجسر في الميناء مغلق للإصلاح حتى شهر مارس', '@someone The bridge at the harbour stays closed until March because of repairs'];
const CATS = ['My cat sleeps on the keyboard again', 'Mi gato duerme otra vez sobre el teclado'], REST = ['The football match ended without a goal', 'Prices of tomatoes doubled within a single week', 'She teaches mathematics at the evening school'];
const LEFT = ['Good morning #sunshine', 'RT @a0: The bridge in the harbour is closed for repairs until March.'];
const csv = (texts) => ['post_id,author,created_at,text', ...texts.map((t, i) => `${1000 + i},a${i},2026-03-${String(1 + i).padStart(2, '0')}T0${i % 10}:1${i % 6}:00Z,"${t}"`)].join('\n');

(async () => {
  const br = await chromium.launch(), errors = [], card = (p) => p.locator('#said-results').innerText();
  const idle = (p, has) => p.waitForFunction((has) => !document.querySelector('#loading').classList.contains('active') && document.querySelector('#said-results').textContent.includes(has), has, { timeout: WAIT });
  /** A page with a file open and checked once, without the comparison. `model` says whether the stand-in can be loaded, at once or later. */
  const open = async (file, model = () => true, before = () => {}) => {
    const ctx = await br.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 } }), p = await ctx.newPage(); ctx.setDefaultTimeout(15000); p.asked = 0;
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => /Content Security Policy/.test(m.text()) && errors.push(m.text()));
    if (!ONLINE) { await ctx.route('**/transformers.min.js', r => { p.asked++; return r.fulfill({ contentType: 'text/javascript', body: MODEL }); }); await ctx.route('**/stand-in', async r => r.fulfill({ status: await model() ? 200 : 503 }).catch(() => {})); }
    await p.addInitScript(before);
    await p.goto(BASE + '/surfer/');
    if (!file) await p.click('#sample-btn'); else { await p.setInputFiles('#file-input', file); if (/csv$/.test(file.name)) await p.getByRole('button', { name: 'Leer el archivo' }).click(); }
    if (!/gz$/.test(file?.name)) { await p.click('#open-explorer-btn'); await p.waitForFunction(() => !document.querySelector('#cib-btn').disabled); await p.click('#cib-btn'); await idle(p, 'Comparar por significado'); }
    return p;
  };
  const table = (texts) => ({ name: 'posts.csv', mimeType: 'text/csv', buffer: Buffer.from(csv(texts)) }), get = async (p, button) => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(button)]); return fs.readFileSync(await d.path()); };

  const cases = {
    async 'posts are compared without any group, shown, exported and kept'() {
      const p = await open(table([...BRIDGE, ...CATS, ...REST, ...LEFT])); assert.equal(p.asked, 0, 'nothing is fetched before it is asked for'); assert.match(await p.innerText('#headline'), /^Ninguna cuenta/);
      await p.click('#compare-now'); await idle(p, 'escribieron casi lo mismo'); const text = await card(p);
      assert.match(text, /^6 cuentas escribieron casi lo mismo que otra, en 2 conjuntos de publicaciones\. Surfer leyó 9 publicaciones para esto y dejó fuera 2, que/); assert.match(text, /4 cuentas, 4 publicaciones con 4 redacciones/); assert.match(text, /2 cuentas, 2 publicaciones con 2 redacciones/);
      assert.ok(await p.isChecked('#compare-meaning')); assert.equal(await p.evaluate(() => document.activeElement.id), 'said-h'); assert.match(await p.innerText('#headline'), /^Ninguna cuenta/, 'the check itself is not touched');
      assert.deepEqual(await p.locator('#said-results li').first().locator('[data-account]').allInnerTexts(), ['@a0', '@a1', '@a2', '@a3'], 'in the order of time');
      await p.evaluate(() => { document.querySelector('#section-export').open = true; }); const html = String(await get(p, '#export-report-btn')); assert.match(html, /<h2>Publicaciones que dicen casi lo mismo/); assert.match(html, /4 publicaciones<\/summary>/);
      const project = await get(p, '#save-project-btn'); await p.click('#said-results [data-account=a2]'); assert.equal(await p.textContent('#modal-title'), '@a2'); await p.click('#modal-close');
      await p.fill('#date-start', '2026-03-03'); await p.locator('#date-start').blur(); await p.waitForFunction(() => getComputedStyle(document.querySelector('#said-panel')).display === 'none'); // other posts in view, so the old answer goes
      const q = await open({ name: 'project.json.gz', mimeType: 'application/gzip', buffer: project }); await idle(q, 'escribieron casi lo mismo'); assert.equal(await card(q), text); assert.ok(await q.isChecked('#compare-meaning')); assert.equal(q.asked, 0);
    },
    async 'when nobody says the same, and when there is nothing to read, it says so'() {
      const [p, q] = await Promise.all([open(table(REST)), open(table(['Good morning #sunshine', 'so true', '#a #b #c #d #e #f']))]);
      await Promise.all([p.click('#compare-now'), q.click('#compare-now')]); await idle(p, 'No hay dos cuentas que hayan escrito casi lo mismo. Surfer leyó 3 publicaciones'); await idle(q, 'No había nada que comparar'); assert.equal(q.asked, 0, 'no download for nothing');
    },
    async 'a group stays as it was, and gets a sentence about the meaning'() {
      const p = await open(null), before = await p.innerText('#headline'); assert.match(before, /^12 cuentas/); assert.doesNotMatch(await p.innerText('#cib-results'), /significado/);
      await p.click('#compare-now'); await idle(p, 'escribieron casi lo mismo'); assert.equal(await p.innerText('#headline'), before); assert.match(await p.innerText('#cib-results'), /textos con casi el mismo significado que los de otra/);
    },
    async 'a model that cannot be loaded is reported, and trying again works'() {
      let up = false; const p = await open(table([...BRIDGE, ...REST]), () => up); await p.click('#compare-now'); await idle(p, 'No se pudo cargar el modelo de lenguaje'); assert.match(await p.innerText('#headline'), /^Ninguna cuenta/);
      up = true; await p.click('#compare-now'); await idle(p, '4 cuentas escribieron casi lo mismo');
    },
    async 'cancelling leaves everything as it was'() {
      let up = () => new Promise(() => {}); const p = await open(table([...BRIDGE, ...REST]), () => up()); await p.click('#compare-now'); await p.waitForFunction(() => document.querySelector('#loading-text').textContent === 'Cargando el modelo de lenguaje: 45 de 135 MB'); await p.click('#cancel-cib-btn');
      await idle(p, 'Comparar por significado'); await p.waitForFunction(() => !document.querySelector('#compare-meaning').checked); up = () => true; await p.click('#compare-now'); await idle(p, '4 cuentas escribieron casi lo mismo');
    },
    async 'a check that is running is not taken for one that was interrupted'() { // a second after opening, the page looks for one; here later, so that the check is surely running
      let go; const p = await open(table([...BRIDGE, ...REST]), () => new Promise(ok => { go = ok; }), () => { const later = window.setTimeout; window.looked = new Promise(ok => { window.setTimeout = (f, ms, ...a) => (ms === 1000 && !window.look ? (window.look = async () => { await f(); ok(); }, 0) : later(f, ms, ...a)); }); });
      await p.click('#compare-now'); await p.waitForFunction(() => /45 de 135/.test(document.querySelector('#loading-text').textContent)); await p.evaluate(() => { look(); }); await p.waitForTimeout(700); assert.doesNotMatch(await p.innerText('header'), /sesión anterior/); go(true); await idle(p, '4 cuentas escribieron casi lo mismo');
    }
  };
  await Promise.all(Object.entries(cases).slice(0, ONLINE ? 1 : 9).map(async ([name, run]) => { try { await run(); console.log('ok  ' + name); } catch (e) { errors.push(`${name}: ${e.message}`); } }));
  await br.close(); assert.deepEqual(errors, []); console.log('all well');
})().catch(e => { console.error(e); process.exit(1); });
