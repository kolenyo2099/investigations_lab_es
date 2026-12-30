// node --test tools/same-same/tests/engine.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict';
import { fft, soundTrace, Listener, match, follow, matchPictures, arrange, ownTime, missing, clock, readWhen, writeWhen, RATE, FOUND } from '../engine.js';
import { parseMoov, readPlace } from '../boxes.js';

const rnd = (s) => () => (s = s * 16807 % 2147483647) / 2147483647, near = (a, b, d, m) => assert.ok(Math.abs(a - b) <= d, `${m || ''} ${a} is not within ${d} of ${b}`);
function street(sec, seed) { const r = rnd(seed), x = new Float32Array(sec * RATE); for (let k = 0; k < sec * 3; k++) { const at = Math.floor(r() * (x.length - 4000)), f = 250 + r() * 3000, g = .1 + r() * .5, d = 20 + r() * 60; for (let i = 0; i < 4000; i++) x[at + i] += g * Math.exp(-i / RATE * d) * (Math.sin(2 * Math.PI * f * i / RATE) + (r() - .5)); } return x; }
const mic = (x, from, sec, gain, noise, seed) => { const r = rnd(seed); return x.slice(from * RATE, (from + sec) * RATE).map(v => v * gain + (r() - .5) * noise); };

test('the transform undoes itself', () => { const r = rnd(3), a = Float64Array.from({ length: 256 }, r), re = a.slice(), im = new Float64Array(256); fft(re, im); fft(re, im, true); a.forEach((v, i) => near(re[i], v, 1e-9)); });
test('two microphones at one event line up, an unrelated one does not', () => {
  const s = street(60, 7), a = soundTrace(mic(s, 0, 40, .8, .02, 1)), b = soundTrace(mic(s, 12.5, 30, .2, .03, 2)), c = soundTrace(mic(street(60, 99), 5, 30, .8, .02, 3)), m = match(a, b), back = match(b, a);
  near(m.offset, 12.5, .02); assert.ok(m.strength > 12, `strength ${m.strength}`); near(back.offset, -12.5, .02); assert.ok(match(a, c).strength < FOUND);
});
test('sound given in pieces makes the same trace', () => { const x = mic(street(12, 5), 0, 12, .8, .02, 1), l = new Listener(); for (let i = 0; i < x.length; i += 1111) l.push(x.slice(i, i + 1111)); const p = l.finish(), q = soundTrace(x); assert.equal(p.n, q.n); assert.deepEqual(p.rows[9], q.rows[9]); });
test('a muted stretch does not decide the match', () => { const s = street(60, 7), a = mic(s, 0, 40, .8, .02, 1), b = mic(s, 10, 30, .8, .02, 2); a.fill(0, 15 * RATE, 18 * RATE); b.fill(0, 20 * RATE, 23 * RATE); near(match(soundTrace(a), soundTrace(b)).offset, 10, .02); });
test('silence and very short sound give no trace', () => { assert.equal(soundTrace(new Float32Array(RATE * 10)), null); assert.equal(soundTrace(new Float32Array(RATE)), null); });
test('a cut is found where it is', () => {
  const s = mic(street(60, 7), 0, 60, .8, .01, 1), cut = new Float32Array(45 * RATE); cut.set(s.slice(0, 20 * RATE)); cut.set(s.slice(35 * RATE), 20 * RATE); const A = soundTrace(s), B = soundTrace(cut), g = follow(A, B, match(A, B));
  assert.equal(g.length, 2); near(g[0].shift, 0, .05); near(g[1].shift, 15, .05); near(g[1].from, 20, .4); assert.match(missing(g, 60, 45)[0], /^15\.0 s recortados en 0:(19|20)/); assert.equal(follow(A, A, match(A, A)).length, 1);
});
test('a faster copy is recognised by its picture', () => {
  const r = rnd(11), raw = new Float32Array(700); for (let i = 0; i < 700; i++) raw[i] = 1 + r() * (i % 60 < 20 ? 3 : 1); const at = (t) => { const i = Math.floor(t), a = t - i; return raw[i] * (1 - a) + (raw[i + 1] ?? 0) * a; }, B = Float32Array.from({ length: 400 }, (_, i) => at(100 + i * 1.2)), m = matchPictures(raw, B);
  near(m.speed, 1.2, .011); near(m.offset, 10, .3);
});
test('linked files get one clock, whatever the order of the links', () => {
  const items = [{ id: 1, dur: 60 }, { id: 2, dur: 30 }, { id: 3, dur: 20 }, { id: 4, dur: 10 }], seg = (shift, to) => [{ from: 0, to, shift }], links = [{ key: 'b', a: 2, b: 3, strength: 9, segs: seg(5, 20) }, { key: 'a', a: 1, b: 2, strength: 20, segs: seg(-4, 30) }, { key: 'c', a: 1, b: 3, strength: 8, segs: seg(3, 20) }], [g, lone] = arrange(items, links);
  assert.deepEqual(g.ids, [2, 3, 1].sort((x, y) => g.place[x][0].shift - g.place[y][0].shift)); near(g.place[2][0].shift, 0, 1e-9); near(g.place[1][0].shift, 4, 1e-9); near(g.place[3][0].shift, 5, 1e-9); assert.deepEqual(lone.ids, [4]); near(g.clash[0].by, 2, 1e-9);
  items[2].moved = 1; near(arrange(items, links)[0].place[3][0].shift, 6, 1e-9);
});
test('the time within a cut or faster copy', () => { const s = [{ from: 0, to: 10, shift: 0, rate: 1 }, { from: 10, to: 20, shift: 5, rate: 1 }]; assert.equal(ownTime(s, 3), 3); assert.equal(ownTime(s, 12), null); assert.equal(ownTime(s, 16), 11); assert.equal(ownTime([{ from: 0, to: 10, shift: 2, rate: 2 }], 12), 5); });
test('clocks and dates', () => { assert.equal(clock(83.456), '1:23.46'); assert.equal(clock(59.999), '1:00.00'); assert.equal(clock(3725), '1:02:05.00'); assert.equal(writeWhen(readWhen('2026-05-01 17:42:10') + 1.5), '2026-05-01 17:42:11.5'); for (const bad of ['2026-02-31 10:00', '2026-05-01', '2026-13-01 10:00', 'x']) assert.equal(readWhen(bad), null); });
test('what phones write into MP4 files', () => {
  const box = (t, ...b) => { const n = b.reduce((s, x) => s + x.length, 8), o = new Uint8Array(n); new DataView(o.buffer).setUint32(0, n); for (let i = 0; i < 4; i++) o[4 + i] = t.charCodeAt(i); let p = 8; for (const x of b) { o.set(x, p); p += x.length; } return o; }, head = new Uint8Array(20); new DataView(head.buffer).setUint32(4, 2082844800 + Date.UTC(2026, 4, 1, 17, 42, 10) / 1000);
  const s = '+37.8716-122.2590/', xyz = new Uint8Array(4 + s.length); xyz[1] = s.length; for (let i = 0; i < s.length; i++) xyz[4 + i] = s.charCodeAt(i); const all = new Uint8Array([...box('mvhd', head), ...box('udta', box('\u00a9xyz', xyz))]), m = parseMoov(new DataView(all.buffer));
  assert.equal(m.when, '2026-05-01 17:42:10 UTC'); assert.deepEqual(readPlace(m.place), { lat: 37.8716, lng: -122.259 }); assert.equal(readPlace('+00.0000+000.0000/'), null);
});
