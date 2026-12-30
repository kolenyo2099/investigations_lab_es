// The picture is evidence, so every part of the page has to stand where it belongs, once, even when the browser shows its
// pictures late because the computer is busy, or loses some. Four pages of coloured blocks are kept with late pictures, of
// which every third is lost, and every spot is compared, also where a tall bar at the bottom covered the first screen. Three
// of the pages take blocks out when they are out of sight, as social media do: one takes out the rows of a list, one fills
// the same few rows again and again, and one empties boxes. Their words then have to be in the text and in the copy to look
// at, all of them, once, and in order.
// From the tools folder:  python3 -m http.server 8790 &  then  BASE=http://localhost:8790 node keepsake/tests/picture.cjs [bands] [list] [again] [boxes]
// LATE=0 shows all pictures at once, DPR=1 is an older screen, BUTTON=<file> tries another capture.js.
const { chromium } = require('playwright'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process'), { pathToFileURL } = require('url');
const BASE = process.env.BASE || 'http://localhost:8790', LATE = +(process.env.LATE ?? 600), DPR = +(process.env.DPR ?? 2), N = 11, H = 460, BAND = 58, colour = (i) => [(i * 83) % 230 + 12, (i * 47) % 230 + 12, (i * 29 + 100) % 230 + 12];
const blocks = (kind) => { // runs in the page
  const css = (i) => `rgb(${colour(i)})`, all = Array.from({ length: N }, (_, i) => { const e = document.createElement(kind === 'list' ? 'li' : 'div'); e.className = 'block'; e.style.background = css(i); if (kind === 'list') e.style.transform = `translateY(${i * H}px)`; e.innerHTML = `<div><div><a href="/mill">Mill Lane</a></div><div>@mill</div></div><div><span>Post number ${i} says to </span><div style="display:inline"><a href="/who">@who</a></div><span> that the bridge is closed</span></div><a href="/mill/status/${i}">2h</a>`; return e; });
  const main = document.querySelector('main'), list = document.createElement('ul'), boxes = all.map(() => document.createElement('article')), shown = new Map(); if (kind === 'bands') return main.append(...all);
  main.append(...(kind === 'boxes' ? boxes : [list])); list.style.height = `${N * H}px`;
  const draw = () => {
    const near = all.map((_, i) => (i + 1) * H > scrollY - 200 && i * H < scrollY + innerHeight + 200), free = []; for (const [i, e] of shown) if (!near[i]) { shown.delete(i); if (kind === 'again') free.push(e); else e.remove(); }
    for (const [i, is] of near.entries()) if (is && !shown.has(i)) {
      if (kind === 'again') { const row = free.pop() || list.appendChild(document.createElement('li')), e = all[i].cloneNode(true); e.style.transform = ''; row.style.transform = `translateY(${i * H}px)`; row.replaceChildren(e); shown.set(i, row); continue; }
      const e = all[i].cloneNode(true); if (kind === 'boxes') boxes[i].append(e); else list.insertBefore(e, shown.get([...shown.keys()].filter(k => k > i).sort((x, y) => x - y)[0]) || null); shown.set(i, e);
    }
    free.forEach(e => e.remove()); if (kind === 'boxes') boxes.forEach((b, i) => { b.style.cssText = near[i] ? '' : `height:${H}px;overflow:hidden;opacity:0`; });
  };
  addEventListener('scroll', draw); draw();
};
(async () => {
  const br = await chromium.launch({ args: ['--auto-accept-this-tab-capture'] }), kinds = process.argv.length > 2 ? process.argv.slice(2) : ['bands', 'list', 'again', 'boxes'], tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'keepsake-'));
  await Promise.all(kinds.map(async (kind) => {
    const ctx = await br.newContext({ viewport: { width: 1000, height: 800 }, deviceScaleFactor: DPR, acceptDownloads: true }); ctx.setDefaultTimeout(60000);
    await ctx.route('https://blocks.example/', r => r.fulfill({ contentType: 'text/html', body: `<!doctype html><title>${kind}</title><style>body{margin:0;font:16px sans-serif}header{position:fixed;inset:0 0 auto;height:50px;background:#000;z-index:1}footer{position:fixed;inset:auto 0 0;height:190px;background:#000;z-index:1}ul{position:relative;margin:0;padding:0;list-style:none}li{position:absolute;inset:0 0 auto}.block{height:${H - 60}px;padding:60px 0 0 40px}</style><header></header><footer></footer><main></main><script>const N=${N},H=${H},colour=${colour};(${blocks})('${kind}')</script>` }));
    await ctx.addInitScript((late) => { const Real = window.MediaStreamTrackProcessor; let n = 0; if (late && Real) window.MediaStreamTrackProcessor = class { constructor(o) { const r = new Real(o).readable.getReader(); this.readable = { getReader: () => ({ read: async () => { let f = await r.read(); while (++n % 3 === 0 && !f.done) { f.value.close(); f = await r.read(); } await new Promise(ok => setTimeout(ok, late)); return f; } }) }; } }; }, LATE);
    if (process.env.BUTTON) await ctx.route('**/keepsake/capture.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(process.env.BUTTON) }));
    const tool = await ctx.newPage(); await tool.goto(`${BASE}/keepsake/`); await tool.waitForFunction(() => /^javascript:/.test(document.querySelector('#button').getAttribute('href'))); const mark = (await tool.getAttribute('#button', 'href')).replace("mode: 'closed'", "mode: 'open'"); assert.match(mark, /mode: 'open'/);
    const p = await ctx.newPage(); await p.goto('https://blocks.example/'); await p.bringToFront(); (await ctx.newCDPSession(p)).send('Page.navigate', { url: mark }).catch(() => {}); await p.getByRole('button', { name: 'Conservar esta página' }).click();
    const [t] = await Promise.all([ctx.waitForEvent('page'), p.getByRole('button', { name: 'Abrir en Keepsake' }).click()]); await t.waitForSelector('#form'); await t.waitForFunction(() => [...document.images].every(i => i.complete)); assert.doesNotMatch(await t.textContent('#copy-of .checks'), /no está completa/);
    const { w, h, rows } = await t.evaluate((k) => { const i = document.querySelector('[data-shot]'), c = Object.assign(document.createElement('canvas'), { width: i.naturalWidth, height: i.naturalHeight }), x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data, at = (px, py) => [...d.subarray((py * c.width + px) * 4, (py * c.width + px) * 4 + 3)]; return { w: c.width, h: c.height, rows: Array.from({ length: Math.floor(c.height / k / 5) }, (_, n) => [n * 5 + 2, ...[4, 600, 990].map(px => at(px * k, (n * 5 + 2) * k))]) }; }, DPR);
    assert.deepEqual([w, h], [1000 * DPR, (N * H + BAND) * DPR]); let bad = 0; const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 7);
    for (const [y, ...spots] of rows) {
      const at = y - BAND; if (at < 0 || Math.abs(at - 50) < 4 || at % H < 4 || at % H > H - 4) continue; // colours run into each other for a pixel or two where they meet
      const want = at < 50 ? [0, 0, 0] : colour(Math.floor(at / H)); for (const s of spots) if (!same(s, want)) { if (!bad++) console.log(`${kind}: at ${at} there is ${s}, and it should be ${want}`); }
    }
    assert.equal(bad, 0, `${kind}: ${bad} of ${rows.length * 3} spots are wrong`); console.log(`ok  ${kind}: every spot of the picture is right, ${rows.length * 3} of them, density ${DPR}, pictures ${LATE} ms late${LATE ? ', every third lost' : ''}`); if (kind === 'bands') return;

    await t.fill('[name=collector]', 'Test'); for (const k of ['clock', 'ip', 'whois']) await t.uncheck(`[name=${k}]`); const [d] = await Promise.all([t.waitForEvent('download'), t.click('#seal')]), zip = path.join(tmp, `${kind}.zip`), out = path.join(tmp, kind); await d.saveAs(zip); execFileSync('unzip', ['-q', zip, '-d', out]);
    const page = fs.readFileSync(path.join(out, 'original/dom.html.txt'), 'utf8'), words = fs.readFileSync(path.join(out, 'text.txt'), 'utf8'), one = (s, i) => s.split(`Post number ${i} says to @who that the bridge is closed`).length - 1, inPage = [...page.matchAll(/Post number (\d+) says/g)].length;
    assert.ok(inPage < 6, `${inPage} blocks were in the page itself`); assert.deepEqual(Array.from({ length: N }, (_, i) => one(words, i)), Array(N).fill(1), words);
    const v = await ctx.newPage(); await v.goto(pathToFileURL(path.join(out, 'page.html')).href); const seen = await v.evaluate(() => { const top = document.querySelector('ul,article').getBoundingClientRect().top; return [...document.querySelectorAll('.block')].map(e => [e.innerText.match(/number (\d+)/)[1], Math.round(e.getBoundingClientRect().top - top), getComputedStyle(e.parentElement).opacity]); });
    assert.deepEqual(seen, Array.from({ length: N }, (_, i) => [String(i), i * H, '1'])); console.log(`ok  ${kind}: the page held ${inPage} of its ${N} blocks, and the text and the copy to look at have them all, in order and in their place`);
  }));
  await br.close(); console.log('no errors');
})().catch(e => { console.error(e.message.slice(0, 1500)); process.exit(1); });
