// node --test tools/keepsake/tests/      (the button and the page are exercised in a browser by e2e.cjs)
import test from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto'; import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { bookmark, readPack, zip, unzip, mhtml, untangle, stampRequest, readStamp, askClock, owner, numberDate, report, check, sums, missing, howTo } from '../core.js';
const here = (n) => new URL(n, import.meta.url), sha = async (b) => createHash('sha256').update(new Uint8Array(await b.arrayBuffer())).digest('hex'), code = readFileSync(here('../capture.js'), 'utf8');
const info = (files, more = {}) => ({ format: 'keepsake', version: 1, url: 'https://example.org/a?b=1', title: 'A page', started: '2026-12-28T10:00:00.000Z', ended: '2026-12-28T10:00:20.000Z', zone: 'Europe/Madrid', files, list: [], shots: [], frames: [], recorded: [], notes: [], outside: [], styles: [], asked: [], ...more });
const pack = (i, ...blobs) => { const h = new TextEncoder().encode(JSON.stringify(i)); return new Blob(['KEEPSAKE', new Uint32Array([h.length]), h, ...blobs]); };

test('the bookmark is the whole button, small enough for every browser', () => {
  const b = bookmark(code, 'https://example.org/tool/'), back = decodeURIComponent(b.slice(11));
  assert.ok(b.startsWith('javascript:') && /^[\x20-\x7e]+$/.test(b)); assert.ok(b.length < 65000, `${b.length} characters`); new Function(back); assert.ok(back.includes("TOOL = 'https://example.org/tool/'") && !/^\s*\/\//m.test(back));
});
test('a copy opens as it was packed, and a damaged or hostile one does not', async () => {
  const f = [{ name: 'dom.html', size: 5, type: 'text/html' }, { name: 'files/001.jpg', size: 3, type: 'image/jpeg' }], good = pack(info(f), 'hello', 'abc'), p = await readPack(good);
  assert.equal(await p.files.get('files/001.jpg').text(), 'abc'); assert.equal(p.files.get('dom.html').type, 'text/html');
  for (const [b, why] of [[new Blob(['short']), /no la creó/], [good.slice(0, good.size - 1), /falta una parte/], [good.slice(0, 40), /dañada/], [pack(info([{ name: '../../x.html', size: 5 }]), 'hello'), /no es correcta/], [pack(info([{ name: 'dom.html', size: -5 }])), /no es correcta/], [pack({ ...info(f), version: 9 }, 'hello', 'abc'), /otra versión/], [pack({ ...info(f), url: 'javascript:alert(1)' }, 'hello', 'abc'), /de qué página/], [pack({ ...info(f), list: null }, 'hello', 'abc'), /incompleta/]]) await assert.rejects(readPack(b), why);
});
test('ZIP: other programs can read it, and it is read back after the computer packed it again', async () => {
  const z = await zip([['report.html', new Blob(['<p>é'])], ['files/a 1.bin', new Blob([new Uint8Array(9e6).map((_, i) => i * 7)])], ['hashes.txt', new Blob([''])]]), dir = mkdtempSync(join(tmpdir(), 'keepsake-')); writeFileSync(join(dir, 'a.zip'), new Uint8Array(await z.arrayBuffer()));
  assert.match(execFileSync('unzip', ['-t', join(dir, 'a.zip')], { encoding: 'utf8' }), /No errors detected/); const back = await unzip(z); assert.equal(back.size, 3); assert.equal(back.get('files/a 1.bin').size, 9e6); assert.equal(await back.get('report.html').text(), '<p>é');
  execFileSync('unzip', ['-q', join(dir, 'a.zip'), '-d', join(dir, 'my archive')]); execFileSync('zip', ['-qr', 'b.zip', 'my archive'], { cwd: dir }); const again = await unzip(new Blob([readFileSync(join(dir, 'b.zip'))])); assert.equal(await again.get('report.html').text(), '<p>é'); assert.equal(await sha(again.get('files/a 1.bin')), await sha(back.get('files/a 1.bin')));
  await assert.rejects(unzip(new Blob(['no zip'])), /No se puede leer/);
});
test('pictures and style sheets come out of the browser\'s own single file', async () => {
  const line = '----MultipartBoundary--x9----', part = (type, how, url, body) => `------MultipartBoundary--x9----\r\nContent-Type: ${type}\r\nContent-Transfer-Encoding: ${how}\r\nContent-Location: ${url}\r\n\r\n${body}\r\n`;
  const m = await mhtml(new Blob([`From: <Saved by Blink>\r\nSnapshot-Content-Location: https://e.org/\r\nMIME-Version: 1.0\r\nContent-Type: multipart/related;\r\n\ttype="text/html";\r\n\tboundary="${line}"\r\n\r\n\r\n`, part('text/html', 'quoted-printable', 'https://e.org/', '<p>a=3Db'), part('image/png', 'base64', 'https://cdn.e.org/a.png?x=1', 'iVBO\r\nRw=='), part('image/png', 'binary', 'https://cdn.e.org/b.png', '\x89PNG'), part('text/css', 'quoted-printable', 'https://cdn.e.org/a.css', 'a::after { content: "=E2=9C=\r\n=93"; }'), `--${line}--\r\n`]));
  assert.deepEqual([...m.keys()], ['https://cdn.e.org/a.png?x=1', 'https://cdn.e.org/a.css']); assert.deepEqual([...new Uint8Array(await m.get('https://cdn.e.org/a.png?x=1').arrayBuffer())], [0x89, 0x50, 0x4e, 0x47]); assert.equal((await m.get('https://cdn.e.org/a.css').text()).trim(), 'a::after { content: "✓"; }'); assert.equal((await mhtml(new Blob(['nothing']))).size, 0);
});
test('a button in a button and a row in a row get another name, and nothing else changes', () => {
  const same = '<!DOCTYPE html><html><head><script>"<button><button>"</script></head><body><!-- <li><li> --><ul><li title="<li>">a<ul><li>b</li></ul></li><li>c<br></li></ul><button>d</button><button>e</button><svg><path d="M0"></path></svg></body></html>'; assert.equal(untangle(same), same);
  assert.equal(untangle('<button class="a"><div><button class="b" title="x>y">1</button><img src="i"></div></button><p>2</p>'), '<button class="a"><div><x-button class="b" title="x>y">1</x-button><img src="i"></div></button><p>2</p>');
  assert.equal(untangle('<ul><li><div><li>1</li></div></li><li>2</li></ul>'), '<ul><li><div><x-li>1</x-li></div></li><li>2</li></ul>');
});
test('time stamps of two real services are read, and one for something else is refused', async () => {
  const digest = createHash('sha256').update('hello').digest();
  for (const [file, by] of [['sectigo', /^Sectigo Public Time Stamping Signer/], ['sigstore', /^sigstore-tsa$/]]) { const s = readStamp(new Uint8Array(readFileSync(here(`${file}.tsr`)))); assert.equal(s.print, digest.toString('hex')); assert.match(s.by, by); assert.match(s.time, /^2026-12-28T\d\d:/); }
  assert.equal(readStamp(new Uint8Array([0x30, 3, 1, 2, 3])), null); assert.equal(readStamp(new Uint8Array(0)), null);
  assert.match(Buffer.from(stampRequest(digest, new Uint8Array(8).fill(0xff))).toString('hex'), /^30430201013031300d060960864801650304020105000420[0-9a-f]{64}02087fffffffffffffff0101ff$/ /* as OpenSSL reads it */);
  const other = async () => new Response(readFileSync(here('sectigo.tsr'))); await assert.rejects(askClock({ id: 'x', url: 'https://x' }, new Uint8Array(32), other), /no corresponde/);
});
test('the register of names is asked for the part that is registered', async () => {
  const asked = [], ask = async (u) => { asked.push(u); return /\/bbc\.co\.uk$/.test(u) ? Response.json({ ldhName: 'bbc.co.uk', events: [{ eventAction: 'registration', eventDate: '1996-08-01T00:00:00Z' }], entities: [{ roles: ['registrar'], vcardArray: ['vcard', [['fn', {}, 'text', 'A registrar']]] }] }) : new Response('', { status: 404 }); };
  const o = await owner('www.bbc.co.uk', ask); assert.deepEqual([o.domain, o.registrar, o.registered.slice(0, 4), asked.length], ['bbc.co.uk', 'A registrar', '1996', 2]); await assert.rejects(owner('nothing.example', ask), /no tiene una entrada pública/);
});
test('the time in the number of a post', () => {
  assert.equal(numberDate('https://x.com/elonmusk/status/1585841080431321088')?.slice(0, 16), '2022-10-28T03:49'); assert.equal(numberDate('https://example.org/status/1585841080431321088'), null); assert.equal(numberDate('https://x.com/a/status/20'), null);
});
test('the report shows hostile text as text, and the archive is checked file by file', async () => {
  const evil = '"><script>alert(1)</script><img src=x onerror=alert(2)>', b = info([], { title: evil, list: [{ url: 'https://e.org/1.jpg', what: 'image', type: 'image/jpeg', file: 'files/001.jpg', size: 3 }, { url: 'https://e.org/2.jpg', what: 'image', why: evil }], outside: [evil], notes: [evil], browser: { brands: ['Chromium 159'], agent: evil, platform: 'macOS' }, page: { window: [1200, 800], density: 2 }, photographed: { from: '2026-12-28T10:00:05Z', to: '2026-12-28T10:00:15Z' }, sent: { status: 200, at: '2026-12-28T10:00:05Z' } });
  assert.deepEqual(missing(b), [{ n: 1, what: '1 imagen', why: evil }]);
  const body = [['text.txt', new Blob(['words'])], ['original/dom.html.txt', new Blob([evil])], ['record.json', new Blob(['{"target":{"url":"https://example.org/a"}}'])]], files = await Promise.all(body.map(async ([name, x]) => ({ name, size: x.size, sha256: await sha(x) }))), list = new Blob([sums(files)]);
  const r = { tool: 'https://example.org/tool/', collection: { collector: evil, started: b.started, ended: b.ended, sealed: b.ended, handed: 'page', notes: [], zone: 'Europe/Madrid' }, target: { url: b.url, title: evil, addresses: ['192.0.2.1'], owner: { domain: evil } }, known: { when: evil }, facts: [['Title', evil]], added: [{ name: 'added/1.pdf', was: evil, size: 9, type: 'application/pdf' }], files, button: b, seal: { file: 'a.zip', sha256: await sha(list), stamps: [{ id: 'digicert', time: b.ended, by: evil, service: 'https://rfc3161.ai.moda', behind: -.4 }] } };
  const html = report(r, 'data:image/jpeg;base64,AAAA'); assert.ok(!/<script|<img src=x/i.test(html)); assert.ok(!/undefined|NaN|\[object/.test(html), /.{40}(undefined|NaN|\[object).{40}/.exec(html)?.[0]); assert.match(html, /Imágenes: 1 de 2/); assert.match(html, /0,4 segundos de adelanto/); assert.match(howTo(r), /openssl ts -verify -in seal\/digicert\.tsr/);
  const all = await unzip(await zip([...body, ['hashes.txt', list], ['report.html', new Blob([html])], ['seal/digicert.tsr', new Blob([readFileSync(here('sectigo.tsr'))])]])), ok = await check(all, sha); assert.deepEqual(ok.rows.map(x => x.state), ['same', 'same', 'same']); assert.equal(ok.record.target.url, 'https://example.org/a'); assert.equal(ok.stamps[0].fits, false); assert.deepEqual(ok.extra, []);
  all.set('text.txt', new Blob(['Words'])); all.delete('original/dom.html.txt'); all.set('files/new.jpg', new Blob(['x'])); const no = await check(all, sha); assert.deepEqual(no.rows.map(x => x.state), ['changed', 'missing', 'same']); assert.deepEqual(no.extra, ['files/new.jpg']); await assert.rejects(check(new Map(), sha), /no es un archivo de Keepsake/);
});
