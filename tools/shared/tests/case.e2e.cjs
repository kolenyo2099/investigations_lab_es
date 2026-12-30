// Runs the case file in a real browser. From the tools folder:  python3 -m http.server 8790 &  then
//   BASE=http://localhost:8790 node shared/tests/case.e2e.cjs      (needs Playwright with Chromium)
const { chromium } = require('playwright'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8790', PASS = 'four random words here', tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'case-'));
const step = (t) => console.log('ok  ' + t);
(async () => {
  const br = await chromium.launch(), ctx = await br.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 860 } }), errors = [];
  ctx.setDefaultTimeout(9000);
  ctx.on('page', p => { p.on('pageerror', e => errors.push(`${p.url()}: ${e.message}`)); p.on('console', m => /Content Security Policy/.test(m.text()) && errors.push(m.text())); });
  const p = await ctx.newPage();
  await p.goto(BASE + '/transcribe/');
  await p.click('.kit-context button:has-text("Empezar un caso")');
  await p.fill('dialog [name=n]', 'Test case'); await p.fill('dialog [name=p]', PASS); await p.fill('dialog [name=q]', PASS + 'x'); await p.click('dialog button.pri');
  await p.waitForSelector('dialog .err:has-text("distintas")'); await p.fill('dialog [name=q]', PASS); await p.click('dialog button.pri');
  await p.click('.kit-context button:has-text("Guardar en el caso")');
  await p.fill('dialog input[maxlength="200"]', 'Siren in the background'); await p.click('dialog summary:has-text("A quién o a qué")'); await p.fill('dialog input[maxlength="80"]', 'White van'); await p.click('dialog footer button.pri');
  await p.waitForSelector('.kit-context :text("1 hallazgo guardado como pista")'); step('a case started and a finding saved inside a tool');

  const raw = await p.evaluate(async () => { const d = await new Promise(r => { const q = indexedDB.open('kit-case'); q.onsuccess = () => r(q.result); }); let s = ''; for (const n of ['cases', 'rows']) { const all = await new Promise(r => { const q = d.transaction(n).objectStore(n).getAll(); q.onsuccess = () => r(q.result); }); for (const x of all) s += JSON.stringify(x, (k, v) => v instanceof ArrayBuffer ? new TextDecoder('latin1').decode(v) : v); } return s; });
  assert.ok(!/Siren|White van|four random/.test(raw)); step('nothing readable is stored in the browser');

  const [c] = await Promise.all([ctx.waitForEvent('page'), p.click('.kit-context a:has-text("Caso: Test case")')]);
  await c.waitForSelector('.headline:has-text("1 hallazgo")'); step('the case page opens without asking again');
  await c.click('[data-go=sources]');
  await c.setInputFiles('#add', path.join(__dirname, '../../case/tests/gps.jpg')); await c.waitForSelector('dt:has-text("Posición de la cámara")');
  assert.ok(await c.locator('dd:has-text("-1.50000, 36.75000")').count()); await c.click('[data-act=exif]'); await c.waitForSelector('#msg:has-text("Guardado como pista")');
  await c.setInputFiles('#one', []); const cmp = async (f) => { const [fc] = await Promise.all([c.waitForEvent('filechooser'), c.click('[data-act=verify]')]); await fc.setFiles(f); };
  await cmp(path.join(__dirname, '../../case/tests/gps.jpg')); await c.waitForSelector('#msg:has-text("Idéntico")');
  fs.writeFileSync(path.join(tmp, 'x.jpg'), 'other'); await cmp(path.join(tmp, 'x.jpg')); await c.waitForSelector('#msg:has-text("Distinto")'); await c.click('[data-act=close]'); step('a photo recorded with its fingerprint, metadata and an identity check');

  await c.click('[data-go=findings]'); await c.click('.fr:has-text("Metadatos de")');
  await c.click('button[value=checked]'); await c.waitForSelector('#msg:has-text("escribe cómo lo verificaste")');
  await c.fill('[name=how]', 'Compared with the street'); await c.click('button[value=checked]'); await c.waitForSelector('.dec .st.checked'); await c.click('[data-act=close]'); step('a finding cannot be marked as checked without saying how');

  await c.click('[data-go=write]'); await c.fill('#wtitle', 'Report title'); await c.fill('#wtext', '# What happened\n\nThe photo was taken in Kenya [F2].\n\nA siren is heard [F1].\n\nNo support here.');
  await c.waitForSelector('#cks li:has-text("nadie ha verificado")'); assert.equal(await c.locator('#cks li').count(), 2);
  const save = async (sel, page = c) => { const [d] = await Promise.all([page.waitForEvent('download'), page.click(sel)]); const f = path.join(tmp, d.suggestedFilename()); await d.saveAs(f); return f; };
  const rep = fs.readFileSync(await save('[data-form=report] button.pri'), 'utf8'); assert.match(rep, /Compared with the street/); assert.match(rep, /F1, sin verificar/); assert.match(rep, /[0-9a-f]{64}/); step('the write-up is questioned and the report traces its claims');
  const r = await ctx.newPage(); await r.setContent(rep); await r.close();

  await c.click('[data-go=map]'); await c.waitForSelector('#map path.leaflet-interactive'); await c.click('[data-go=time]'); await c.waitForSelector('.day:has-text("2024-03-05")'); step('map without any outside server, and the timeline');

  await c.click('[data-go=overview]'); const file = await save('[data-act=export]'); assert.ok(!fs.readFileSync(file).includes('Siren')); step('the exported case is sealed');
  // A colleague in another browser changes one finding and adds another; so do we; then the copies are merged.
  const ctx2 = await br.newContext({ acceptDownloads: true }), q = await ctx2.newPage(); q.setDefaultTimeout(9000); q.on('pageerror', e => errors.push(e.message)); await q.goto(BASE + '/case/');
  await q.waitForSelector('[data-act=gate]'); await q.setInputFiles('#open', file); await q.fill('#openf [name=p]', 'wrong wrong wrong'); await q.click('#openf button.pri'); await q.waitForSelector('#msg:has-text("no abre")');
  await q.fill('#openf [name=p]', PASS); await q.click('#openf button.pri'); await q.waitForSelector('.headline:has-text("2 hallazgos")'); step('a colleague opens it with the passphrase only');
  await q.evaluate(async () => { const K = KitCase, f = K.all('finding')[0]; await K.setStatus(f.id, 'dismissed', 'Not a siren', 'B'); await K.findings([{ title: 'Theirs' }]); });
  const img = await q.evaluate(async () => { const s = KitCase.all('source')[0], f = await KitCase.file(s); return [f.size, await KitCase.hash(f) === s.sha256]; }); assert.deepEqual(img, [fs.statSync(path.join(__dirname, '../../case/tests/gps.jpg')).size, true]);
  await c.evaluate(() => KitCase.findings([{ title: 'Ours' }]));
  const back = path.join(tmp, 'back.kitcase'); { const [d] = await Promise.all([q.waitForEvent('download'), q.click('[data-act=export]')]); await d.saveAs(back); }
  await c.setInputFiles('#open', back); await c.fill('#openf [name=p]', PASS); await c.click('#openf button.pri'); await c.waitForSelector('#msg:has-text("Combinado")');
  const m = await c.evaluate(() => KitCase.all('finding').map(f => [f.n, f.title.slice(0, 6), f.status])); assert.deepEqual(m, [[1, 'Siren ', 'dismissed'], [2, 'Metada', 'checked'], [3, 'Ours', 'lead'], [4, 'Theirs', 'lead']]); step('copies merge, and clashing numbers are sorted out');
  const bad = path.join(tmp, 'bad.kitcase'), b = fs.readFileSync(back); b[b.length - 5] ^= 1; const head = b.readUInt32BE(8); b[12 + head + 20] ^= 1; fs.writeFileSync(bad, b);
  await c.setInputFiles('#open', bad); await c.fill('#openf [name=p]', PASS); await c.click('#openf button.pri'); await c.waitForSelector('#msg:has-text("dañad")'); await c.click('[data-act=close]'); step('a damaged file is refused');

  await p.evaluate(() => KitCase.findings([{ title: 'From the other tab' }])); await c.click('[data-go=findings]'); await c.waitForSelector('.fr:has-text("From the other tab")'); step('open tabs keep up with each other');
  // hand the photo over to another tool, from the case
  await c.click('[data-go=sources]'); await c.click('tr[data-s] button'); const [sk] = await Promise.all([ctx.waitForEvent('page'), c.click('[data-send=skyline]')]);
  await sk.waitForFunction(() => typeof img !== 'undefined' && img?.naturalWidth === 64); step('a source opens in another tool');
  await c.click('[data-act=close]'); await c.click('#lock'); await c.waitForSelector('h1'); await p.waitForSelector('.kit-context button:has-text("Abrir tu caso")'); assert.equal(await p.evaluate(() => sessionStorage.getItem('kit-case')), null); step('locking closes the case in every tab');
  await c.click('[data-act=gate]'); await c.fill('dialog [name=p] >> nth=0', PASS); await c.click('dialog button.pri >> nth=0'); await c.click('[data-go=overview]'); await c.waitForSelector('.headline:has-text("5 hallazgos")');
  await c.setViewportSize({ width: 390, height: 800 }); for (const v of ['overview', 'findings', 'sources', 'subjects', 'time', 'map', 'write']) { await c.click(`[data-go=${v}] >> nth=0`); const o = await c.evaluate(() => document.querySelector('#view').scrollWidth - innerWidth); assert.ok(o <= 0, `${v} is ${o}px too wide`); } step('fits a phone');
  for (const want of [/pistas agregadas/, /ya estaban y se actualizaron/]) { await c.setInputFiles('#add', path.join(__dirname, '../../case/tests/sample.sidekick.zip')); await c.waitForFunction((r) => new RegExp(r).test(document.querySelector('#msg').textContent), want.source); }
  const side = await c.evaluate(async () => { const f = KitCase.all('finding').filter(x => x.tool === 'sidekick'), s = KitCase.get(f[0].source); return { n: f.length, status: f[0].status, text: await (await KitCase.file(s)).text(), url: s.url }; });
  assert.equal(side.n, 2); assert.equal(side.status, 'lead'); assert.match(side.text, /bridge was hit 2 times/); assert.match(side.url, /^http/); step('a record from the Sidekick extension');
  c.once('dialog', d => d.accept()); await c.click('[data-go=overview] >> nth=0'); await c.click('summary:has-text("Cambiar la frase")'); await c.click('[data-act=destroy]'); await c.waitForSelector('button:has-text("Empezar un caso")');
  assert.equal(await c.evaluate(() => new Promise(r => { const q = indexedDB.open('kit-case'); q.onsuccess = () => { const g = q.result.transaction(['rows', 'parts']); let n = 0; for (const s of ['rows', 'parts']) g.objectStore(s).count().onsuccess = e => { n += e.target.result; }; g.oncomplete = () => r(n); }; })), 0); step('deleting leaves nothing behind');
  assert.deepEqual(errors, []); step('no page errors'); await br.close(); fs.rmSync(tmp, { recursive: true });
})().catch(e => { console.error('FAILED', e.message); process.exit(1); });
