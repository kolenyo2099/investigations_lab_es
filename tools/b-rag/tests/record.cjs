// Makes samples/papers.json, what the example (../learn/) brings along: the vectors of its passages and questions, and
// the written answers. Everything comes from the real page with the real models, so it needs a connection and time: the
// answers take minutes each on a processor. From the tools folder:
//   python3 -m http.server 8790 &  then  node b-rag/tests/record.cjs [vectors|answers] [folder that keeps the browser's downloads]
// MODELS=folder takes the models from <folder>/<model id>/ instead of Hugging Face. The answer model is too large for that, so let the browser keep it.
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8790', OUT = path.join(__dirname, '../samples/papers.json'), [, , what = 'vectors', profile = path.join(os.tmpdir(), 'b-rag-record')] = process.argv;
const PAPERS = { '1942-executive-order-9066.txt': '1942 Executive Order 9066.txt', '1944-korematsu-v-united-states.txt': '1944 Korematsu v. United States.txt', '1949-acheson-v-murakami.txt': '1949 Acheson v. Murakami.txt', '1976-proclamation-4417.txt': '1976 Proclamation 4417.txt', '1988-civil-liberties-act.txt': '1988 Civil Liberties Act.txt', '2022-day-of-remembrance.txt': '2022 Day of Remembrance.txt' };
module.exports = { PAPERS }; if (require.main !== module) return; // core.test.mjs takes the names from here
const { chromium } = require('playwright'), QUESTIONS = JSON.parse(process.env.QUESTIONS || '[]'), old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT)) : { answers: {} };
(async () => {
  const ctx = await chromium.launchPersistentContext(profile, { viewport: { width: 1200, height: 900 } }), p = await ctx.newPage(); p.setDefaultTimeout(0); p.on('pageerror', (e) => console.log('error', e.message));
  if (process.env.MODELS) await ctx.route('https://huggingface.co/**', (r) => {
    const m = r.request().url().match(/co\/(.+?)\/resolve\/[^/]+\/([^?]+)/), f = path.join(process.env.MODELS, m[1], m[2]), headers = { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*' };
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, headers }); return r.request().headers().range ? r.fulfill({ status: 206, headers: { ...headers, 'content-range': `bytes 0-0/${fs.statSync(f).size}` }, body: '{' }) : r.fulfill({ path: f, headers }); // it asks for one byte to learn the size
  });
  await p.route(`${BASE}/**`, async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, headers: { ...a.headers(), 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'credentialless' } }); }); // lets the models use several cores
  if (what === 'vectors') await p.route('**/samples/papers.json', (r) => r.abort()); // so that nothing is taken from the last time
  await p.goto(`${BASE}/b-rag/?learn`); await p.waitForFunction(() => window.kitLearn);
  await p.evaluate(async (names) => { const files = []; for (const [f, name] of Object.entries(names)) files.push(new File([await (await fetch(`./samples/${f}`)).blob()], name, { type: 'text/plain' })); await kitLearn.fill(files); }, PAPERS); console.log(await p.textContent('#rev-h'));
  if (what === 'vectors') {
    const got = await p.evaluate(async (qs) => {
      const { contextual } = await import('./prep.js'), db = await new Promise((ok) => { const q = indexedDB.open('lmp_rag_learn'); q.onsuccess = () => ok(q.result); }), rows = await new Promise((ok) => { const q = db.transaction('chunks').objectStore('chunks').getAll(); q.onsuccess = () => ok(q.result); });
      const all = [...rows.map((c) => [contextual(c, c.docName), new Float32Array(c.embedding)])]; for (const q of qs) all.push([q, (await kitLearn.embed([q]))[0]]);
      const dim = all[0][1].length, a = new Float32Array(all.length * dim), keys = []; for (const [i, [t, v]] of all.entries()) { a.set(v, i * dim); keys.push(await kitLearn.key(t)); }
      let s = ''; const b = new Uint8Array(a.buffer); for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return { dim, keys, vectors: btoa(s) };
    }, QUESTIONS);
    const { id, rev } = new Function(`return ${fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8').match(/const EMBED = (\{.*?\});/)[1]}`)();
    fs.writeFileSync(OUT, JSON.stringify({ about: 'Made by tests/record.cjs with the tool itself. keys: the first 16 digits of the SHA-256 of each text, vectors: 32-bit numbers in base64.', model: id, revision: rev, made: new Date().toISOString().slice(0, 10), ...got, answers: old.answers }, null, 1)); console.log(got.keys.length, 'vectors,', fs.statSync(OUT).size, 'bytes');
  } else for (const q of QUESTIONS) {
    const t = Date.now(), key = await p.evaluate(async (q) => kitLearn.key(await kitLearn.prompt(q)), q); await p.evaluate((q) => { document.querySelector('[data-go=scr-ask]').click(); document.querySelector('#question').value = q; document.querySelector('#askBtn').click(); }, q);
    for (let last = ''; await p.evaluate(() => document.querySelector('#askBtn').disabled); await p.waitForTimeout(5000)) { const s = await p.textContent('#status'); if (s !== last) console.log(`${Math.round((Date.now() - t) / 1000)} s`, last = s); }
    const { text, who } = await p.evaluate(() => { const { text, who } = kitLearn.asked.at(-1); return { text, who }; }); console.log(`${Math.round((Date.now() - t) / 1000)} s\n${q}\n${text}\n${who}\n${await p.innerText('#check')}\n`);
    const j = JSON.parse(fs.readFileSync(OUT)); j.answers[key] = { question: q, text, who: who.replace(/ Recibió .*/, ''), on: new Date().toISOString().slice(0, 10) }; if (text && !process.env.TRY) fs.writeFileSync(OUT, JSON.stringify(j, null, 1));
  }
  await ctx.close();
})().catch((e) => { console.error(e); process.exit(1); });
