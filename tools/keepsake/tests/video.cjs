// Video that a site only streams. When the site has told its player, or written in the page, where the whole file is, that file
// has to be kept as it is, and never the file of another video. Without such a file the video is recorded while it plays. The
// recording has to hold all of it, with the sound in step, also when the internet stalls halfway, and the record has to name
// the page where the button was pressed, also when the site goes on to somebody else's video at the end. All clips are made here.
// From the tools folder:  python3 -m http.server 8790 &  then  BASE=http://localhost:8790 node keepsake/tests/video.cjs
// BROWSER=chrome uses the installed Chrome. BUTTON=<file> tries another capture.js. ONLY=told, written, list or recorded runs one part.
const { chromium } = require('playwright'), assert = require('node:assert/strict'), fs = require('fs'), http = require('http'), { createHash } = require('crypto');
const BASE = process.env.BASE || 'http://localhost:8790', ONLY = process.env.ONLY, LONG = 5, STALL = 2500, sha = (b) => createHash('sha256').update(b).digest('hex');

// ---------------------------------------------------------------- what runs in the pages
// Three films at once: the right one with sound, the same one sharper but silent, and another film of the same length, sharper still.
const make = async (LONG) => {
  const a = new AudioContext(), tone = a.createOscillator(), out = a.createMediaStreamDestination(); await a.resume(); tone.connect(out); tone.start();
  const right = (x, w, h, t) => { x.fillStyle = `hsl(${t * 60} 70% 35%)`; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.fillRect(w * t / LONG * .8, h * .3, w * .2, h * .4); }, other = (x, w, h, t) => { x.fillStyle = '#eee'; x.fillRect(0, 0, w, h); x.fillStyle = '#111'; x.fillRect(0, h * t / LONG * .6, w, h * .4); };
  const films = [[160, 90, right, 1], [320, 180, right, 0], [480, 270, other, 1]].map(([w, h, paint, sound]) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), s = c.captureStream(30), bits = []; if (sound) s.addTrack(out.stream.getAudioTracks()[0]); const rec = new MediaRecorder(s, { mimeType: `video/mp4;codecs=vp9${sound ? ',opus' : ''}` }); rec.ondataavailable = e => bits.push(e.data); return { draw: (t) => paint(c.getContext('2d'), w, h, t), rec, bits, over: new Promise(r => { rec.onstop = r; }) }; });
  const t0 = performance.now(), paint = () => films.forEach(f => f.draw((performance.now() - t0) / 1000)); paint(); films.forEach(f => f.rec.start()); const timer = setInterval(paint, 15); await new Promise(r => setTimeout(r, LONG * 1000)); films.forEach(f => f.rec.stop()); await Promise.all(films.map(f => f.over)); clearInterval(timer);
  return Promise.all(films.map(async f => { const all = new Blob(f.bits), b = new Uint8Array(await all.arrayBuffer()), v = Object.assign(document.createElement('video'), { src: URL.createObjectURL(all) }); await new Promise(r => { v.onloadedmetadata = r; }); if (Math.abs(v.duration - LONG) > .4) throw new Error(`This computer was too slow to make the clips: ${v.duration} s instead of ${LONG}.`); let s = ''; for (let i = 0; i < b.length; i += 9000) s += String.fromCharCode(...b.subarray(i, i + 9000)); return btoa(s); }));
};
// A player that gets its video in parts, so that the page only shows a blob: address. It makes its video element when it starts, as X does.
const player = async (told) => {
  const v = Object.assign(document.createElement('video'), { width: 640, controls: true }), ms = new MediaSource(); v.src = URL.createObjectURL(ms); document.querySelector('video').replaceWith(v); if (told) v['__reactFiber$test'] = { memoizedProps: { muted: false }, return: { memoizedProps: { player: { variants: told.map(src => ({ src })) } }, return: null } };
  await new Promise(r => { ms.onsourceopen = r; }); const sb = ms.addSourceBuffer('video/mp4;codecs="vp09.00.10.08,opus"'), b = await (await fetch('/stream')).arrayBuffer(); await new Promise(r => { sb.onupdateend = r; sb.appendBuffer(b); }); ms.endOfStream(); await v.play();
};
// A clip with a white flash and a beep at every half second, which stalls halfway.
const stalling = async ([LONG, STALL, told]) => {
  const c = Object.assign(document.createElement('canvas'), { width: 320, height: 180 }), x = c.getContext('2d'), a = new AudioContext(), tone = a.createOscillator(), gain = a.createGain(), out = a.createMediaStreamDestination(), type = 'video/webm;codecs=vp8,opus'; await a.resume(); tone.connect(gain).connect(out); gain.gain.value = 0; tone.start();
  const s = c.captureStream(30); s.addTrack(out.stream.getAudioTracks()[0]); const rec = new MediaRecorder(s, { mimeType: type }), bits = [], t0 = a.currentTime + .1; rec.ondataavailable = e => bits.push(e.data);
  for (let n = 1; n < LONG; n++) { gain.gain.setValueAtTime(.8, t0 + n + .5); gain.gain.setValueAtTime(0, t0 + n + .6); }
  const draw = setInterval(() => { const t = a.currentTime - t0; x.fillStyle = t > 1 && t % 1 >= .5 && t % 1 < .6 ? '#fff' : `rgb(0,0,${Math.round(t * 40) % 60})`; x.fillRect(0, 0, 320, 180); }, 8);
  rec.start(); await new Promise(r => setTimeout(r, LONG * 1000 + 100)); await new Promise(r => { rec.onstop = r; rec.stop(); }); clearInterval(draw);
  const all = await new Blob(bits).arrayBuffer(), cut = Math.round(all.byteLength * .45), v = document.querySelector('video'), ms = new MediaSource(); let late = false; v['__reactFiber$test'] = { memoizedProps: { src: told } };
  v.src = URL.createObjectURL(ms); await new Promise(r => { ms.onsourceopen = r; }); const sb = ms.addSourceBuffer(type), add = (b) => new Promise(r => { sb.onupdateend = r; sb.appendBuffer(b); }); ms.duration = LONG; await add(all.slice(0, cut)); await v.play(); await new Promise(r => setTimeout(r, 300)); v.pause();
  v.addEventListener('waiting', () => { if (!late && v.currentTime > .5) { late = true; window.stalled = true; setTimeout(async () => { await add(all.slice(cut)); ms.endOfStream(); }, STALL); } });
  v.addEventListener('ended', () => { history.pushState(null, '', '/somebody-else/2'); document.title = 'Another video'; }); v.addEventListener('pause', () => { if (v.currentTime > LONG - .3) { history.pushState(null, '', '/somebody-else/2'); document.title = 'Another video'; } });
};

setTimeout(() => { console.error('The test took too long.'); process.exit(1); }, 90000).unref();
(async () => {
  const br = await chromium.launch({ ...(process.env.BROWSER ? { channel: process.env.BROWSER } : {}), args: ['--auto-accept-this-tab-capture', '--autoplay-policy=no-user-gesture-required'] }), ctx = await br.newContext({ viewport: { width: 1000, height: 700 } }); ctx.setDefaultTimeout(30000);
  if (process.env.BUTTON) await ctx.route('**/keepsake/capture.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(process.env.BUTTON) }));
  const lab = await ctx.newPage(); await lab.goto(`${BASE}/keepsake/`); const [right, sharp, other] = (await lab.evaluate(make, LONG)).map(b => Buffer.from(b, 'base64')); await lab.waitForFunction(() => /^javascript:/.test(document.querySelector('#button').getAttribute('href'))); const mark = (await lab.getAttribute('#button', 'href')).replace("mode: 'closed'", "mode: 'open'");
  // The site. Its films stand on another address, which only answers to who has been on the page, and one of them wants its whole signature.
  const asked = [], site = http.createServer((q, a) => {
    const u = new URL(q.url, 'http://x'), at = `http://media.clips.localhost:${site.address().port}`, film = { '/right.mp4': right, '/signed.mp4': right, '/sharp.mp4': sharp, '/other.mp4': other }[u.pathname]; if (film) asked.push(u.pathname);
    if (u.pathname === '/stream') return a.writeHead(200).end(right);
    if (film) {
      const open = /key=1/.test(q.headers.cookie || '') && (u.pathname !== '/signed.mp4' || u.searchParams.get('sig') === 'a=b' && u.searchParams.get('x') === '1'), [, from, to] = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range || '') || [], part = film.subarray(+from || 0, to ? +to + 1 : film.length);
      return a.writeHead(!open ? 403 : from ? 206 : 200, { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'content-length': open ? part.length : 0, ...(from ? { 'content-range': `bytes ${from}-${+from + part.length - 1}/${film.length}` } : {}), 'access-control-allow-origin': q.headers.origin || '*', 'access-control-allow-credentials': 'true' }).end(open ? part : '');
    }
    a.writeHead(200, { 'content-type': 'text/html', 'set-cookie': 'key=1; Domain=clips.localhost; Path=/' }).end(`<!doctype html><title>The bridge</title><h1>The bridge</h1><video controls width="640"></video><script type="application/json">{"file":"${at.replaceAll('/', '\\/')}\\/${u.pathname === '/written' ? 'signed.mp4?sig=a\\u00253Db\\u0026x=1' : 'right.mp4'}"}</script>`);
  }); await new Promise(r => site.listen(0, r)); const port = site.address().port, home = `http://clips.localhost:${port}`, media = `http://media.clips.localhost:${port}`;

  const press = (p, name) => p.getByRole('button', { name }).click(), button = async (p) => { (await ctx.newCDPSession(p)).send('Page.navigate', { url: mark }).catch(() => {}); await press(p, 'Conservar esta página'); };
  const seal = async (p) => { const [t] = await Promise.all([ctx.waitForEvent('page'), press(p, 'Abrir en Keepsake')]); await t.waitForSelector('#form'); const has = await t.textContent('#copy-of .checks'), shown = await t.locator('video.tape').count(); await t.fill('[name=collector]', 'Test'); for (const k of ['clock', 'ip', 'whois']) await t.uncheck(`[name=${k}]`); await Promise.all([t.waitForEvent('download'), t.click('#seal')]); await t.waitForSelector('#done'); return { t, has, shown }; };
  const read = (t) => t.evaluate(async () => { const { unzip } = await import('./core.js'), files = await unzip(window.kitCase.file()), r = JSON.parse(await files.get('record.json').text()); return { url: r.target.url, films: r.button.list.filter(i => /^video/.test(i.what)), recorded: r.button.recorded, files: r.files, notes: r.button.notes, page: await files.get('page.html').text(), report: await files.get('report.html').text() }; });

  if (!ONLY || ONLY === 'told') { // the player was told of the other film and of the sharper one without sound, and the one with sound stands in the page
    const p = await ctx.newPage(); await p.goto(`${home}/told`); await p.bringToFront(); await p.evaluate(player, ['other', 'sharp'].map(n => `${media}/${n}.mp4`)); const t0 = Date.now(); await button(p); const { t, has, shown } = await seal(p), r = await read(t), print = (n) => r.files.find(f => f.name === n);
    assert.deepEqual(r.films.map(f => [f.url, f.width, f.height, f.sound]), [[`${media}/right.mp4`, 160, 90, true], [`${media}/sharp.mp4`, 320, 180, false]]); assert.equal(print(r.films[0].file).sha256, sha(right)); assert.equal(print(r.films[1].file).sha256, sha(sharp)); assert.ok(asked.includes('/other.mp4')); assert.equal(r.recorded.length, 0);
    assert.match(has, /Videos copiados como archivos: 1 de 1/); assert.match(has, /Versiones más nítidas de estos, sin sonido: 1 de 1/); assert.doesNotMatch(has, /durante la reproducción|Sin copiar/); assert.equal(shown, 1); assert.ok(r.page.includes(`src="${r.films[0].file}"`)); assert.match(print(r.films[0].file).from, /right\.mp4, 160 × 90 píxeles$/); assert.match(print(r.films[1].file).from, /sharp\.mp4, 320 × 180 píxeles, sin sonido$/); assert.ok(r.report.includes('320 × 180 píxeles, sin sonido'));
    console.log(`ok  the whole file is kept as it is, with the sharper one without sound, and not the other film of the same length (${((Date.now() - t0) / 1000).toFixed(1)} s)`); await p.close(); await t.close();
  }
  if (!ONLY || ONLY === 'written') { // the address stands in the page, and nobody has pressed play yet
    const p = await ctx.newPage(); await p.goto(`${home}/written`); await p.bringToFront(); await button(p); await p.getByText('dale a reproducir ahora').waitFor(); await p.evaluate(player, null); const { t, has } = await seal(p), r = await read(t);
    assert.equal(r.films.length, 1); assert.equal(r.films[0].url, `${media}/signed.mp4?sig=a%3Db&x=1`); assert.equal(r.files.find(f => f.name === r.films[0].file).sha256, sha(right)); assert.match(has, /Videos copiados como archivos: 1 de 1/); assert.deepEqual(r.notes, []);
    console.log('ok  a video that is started when Keepsake asks for it is kept too, from an address that stands in the page'); await p.close(); await t.close();
  }
  if (!ONLY || ONLY === 'list') { // the browser plays a streaming list by itself, and the list is not the video
    await ctx.route('https://lists.example/**', r => r.fulfill(/m3u8$/.test(r.request().url()) ? { contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-TARGETDURATION:4\n#EXTINF:4,\na.ts\n#EXT-X-ENDLIST\n' } : { contentType: 'text/html', body: '<!doctype html><title>The news</title><h1>The news</h1><video controls width="640" src="/live.m3u8"></video>' }));
    const p = await ctx.newPage(); await p.goto('https://lists.example/'); await p.bringToFront(); await button(p); await press(p, 'Dejarlo fuera'); const { t, has } = await seal(p); assert.match(has, /Videos copiados como archivos: 0 de 1/); assert.match(has, /Sin copiar: 1 video \(el sitio solo lo transmite en streaming\)/); assert.match(has, /Quien conservó la página dejó fuera/); console.log('ok  a streaming list does not count as a copied video'); await p.close(); await t.close();
  }
  if (!ONLY || ONLY === 'recorded') { // the player was only told of another film of the same length
    await ctx.route('https://clips.example/**', r => r.fulfill(/mp4$/.test(r.request().url()) ? { contentType: 'video/mp4', body: other } : { contentType: 'text/html', body: '<!doctype html><title>The bridge</title><h1>The bridge</h1><video controls width="640"></video>' }));
    const p = await ctx.newPage(); await p.goto('https://clips.example/mill-lane/1'); await p.bringToFront(); await p.evaluate(stalling, [LONG, STALL, 'https://clips.example/other.mp4']); await button(p); await press(p, 'Grabar el video'); const { t, has } = await seal(p); assert.ok(await p.evaluate(() => window.stalled), 'the clip did not stall');
    assert.equal(await t.textContent('#copy-of h2'), 'The bridge'); assert.equal(await t.textContent('#copy-of .addr'), 'https://clips.example/mill-lane/1'); assert.match(has, /1 video grabado durante la reproducción/); assert.match(has, /cambió su propia dirección a https:\/\/clips\.example\/somebody-else\/2/); console.log('ok  the record names the page where the button was pressed, and says that the page went on to another');
    const r = await t.evaluate(async () => {
      const { unzip } = await import('./core.js'), files = await unzip(window.kitCase.file()), name = [...files.keys()].find(n => /^files\/recording-1\./.test(n)), v = Object.assign(document.createElement('video'), { src: URL.createObjectURL(files.get(name)) }), a = new AudioContext(), ear = a.createAnalyser(), eye = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }), loud = new Float32Array(256), hush = a.createGain(); ear.fftSize = 256; hush.gain.value = 0;
      a.createMediaElementSource(v).connect(ear).connect(hush).connect(a.destination); await a.resume(); const at = { flash: [], beep: [] }, was = {}; await v.play(); const t0 = performance.now();
      while (!v.ended && performance.now() - t0 < 12000) { eye.drawImage(v, 0, 0, 1, 1); ear.getFloatTimeDomainData(loud); for (const [k, on] of [['flash', eye.getImageData(0, 0, 1, 1).data[0] > 150], ['beep', loud.some(x => Math.abs(x) > .1)]]) { if (on && !was[k]) at[k].push(Math.round(performance.now() - t0)); was[k] = on; } await new Promise(r => setTimeout(r, 5)); }
      return { name, seconds: (performance.now() - t0) / 1000, at };
    }), rec = await read(t);
    console.log(`    ${r.name}, ${r.seconds.toFixed(1)} s, flashes at ${r.at.flash.join(', ')} ms, beeps at ${r.at.beep.join(', ')} ms`); assert.equal(rec.url, 'https://clips.example/mill-lane/1'); assert.equal(rec.recorded[0].complete, true); assert.ok(rec.films.every(f => !f.file), 'the other film was kept'); assert.ok(Math.abs(r.seconds - LONG) < .6, `the recording has ${r.seconds} s`);
    assert.equal(r.at.flash.length, LONG - 1); assert.equal(r.at.beep.length, LONG - 1); r.at.flash.forEach((f, i) => assert.ok(Math.abs(f - r.at.beep[i]) < 150, 'picture and sound are not in step')); assert.ok(rec.page.includes(`src="${r.name}"`)); console.log('ok  the recording holds the whole video, without the wait, and picture and sound are in step');
  }
  site.close(); await br.close(); console.log('no errors');
})().catch(e => { console.error(e.message.slice(0, 1500)); process.exit(1); });
