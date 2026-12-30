// The matching itself: plain functions, no page, no library, no model. Tested in tests/engine.test.mjs.
//
// A "trace" is what is compared: rows of numbers at a steady rate. For sound, 32 rows (bands from 200 to 3800 Hz)
// that keep only sudden rises, 100 times a second. For pictures, one row: how much the picture changes, 10 times a second.
//   { fps, n, rows: [typed array], m: [mean], k: [scale] }   value = (row[t] - m) * k, so each row has length 1

export const RATE = 8000, HOP = 80, WIN = 256, BANDS = 32, SOUND_FPS = RATE / HOP, PIC_FPS = 10;
export const FOUND = 7;       // least strength for a match by sound to be reported
const CAP = 4, STEP = CAP / 255;

// ---- Fourier transform, in place; tables are kept per size
const tables = new Map();
function table(n) { if (!tables.has(n)) { const c = new Float64Array(n / 2), s = new Float64Array(n / 2); for (let i = 0; i < n / 2; i++) { c[i] = Math.cos(2 * Math.PI * i / n); s[i] = Math.sin(2 * Math.PI * i / n); } if (tables.size > 6) tables.clear(); tables.set(n, [c, s]); } return tables.get(n); }
export function fft(re, im, inv = false) {
  const n = re.length, [C, S] = table(n), sg = inv ? 1 : -1;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const h = len >> 1, st = n / len;
    for (let i = 0; i < n; i += len) for (let k = 0, w = 0; k < h; k++, w += st) {
      const p = i + k, q = p + h, c = C[w], s = sg * S[w], xr = re[q] * c - im[q] * s, xi = re[q] * s + im[q] * c;
      re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi;
    }
  }
  if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
const pow2 = (n) => { let p = 1; while (p < n) p <<= 1; return p; };

function level(rows, fps) { // mean 0 and length 1 for every row
  const m = [], k = [];
  for (const r of rows) { let s = 0, q = 0; for (const v of r) s += v; s /= r.length || 1; for (const v of r) q += (v - s) ** 2; m.push(s); k.push(q > 0 ? 1 / Math.sqrt(q) : 0); }
  return { fps, n: rows[0].length, rows, m, k };
}
// value divided by the average over the surrounding two seconds, so that loud and quiet passages count alike
function running(o, half, fn) { const n = o.length, c = new Float64Array(n + 1); for (let t = 0; t < n; t++) c[t + 1] = c[t] + o[t]; for (let t = 0; t < n; t++) { const a = Math.max(0, t - half), z = Math.min(n, t + half + 1); fn(t, (c[z] - c[a]) / (z - a)); } }

// ---- sound: push 8 kHz mono pieces, then finish()
export class Listener {
  constructor() {
    const mel = (f) => 2595 * Math.log10(1 + f / 700), hz = (m) => 700 * (10 ** (m / 2595) - 1), lo = mel(200), hi = mel(3800);
    const edge = Array.from({ length: BANDS + 1 }, (_, i) => hz(lo + (hi - lo) * i / BANDS) / RATE * WIN);
    this.bins = Array.from({ length: BANDS }, (_, b) => { const a = Math.max(1, Math.floor(edge[b])); return [a, Math.max(a + 1, Math.ceil(edge[b + 1]))]; });
    this.hann = Float64Array.from({ length: WIN }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / WIN));
    this.E = Array.from({ length: BANDS }, () => new Float32Array(4096)); this.t = 0; this.rest = new Float32Array(0); this.re = new Float64Array(WIN); this.im = new Float64Array(WIN);
  }
  push(x) {
    const y = new Float32Array(this.rest.length + x.length); y.set(this.rest); y.set(x, this.rest.length); let i = 0; const { re, im } = this;
    for (; i + WIN <= y.length; i += HOP) {
      if (this.t === this.E[0].length) this.E = this.E.map(e => { const o = new Float32Array(e.length * 2); o.set(e); return o; });
      for (let k = 0; k < WIN; k++) { re[k] = y[i + k] * this.hann[k]; im[k] = 0; }
      fft(re, im);
      for (let b = 0; b < BANDS; b++) { const [a, z] = this.bins[b]; let s = 1e-10; for (let k = a; k < z; k++) s += re[k] * re[k] + im[k] * im[k]; this.E[b][this.t] = Math.log(s / (z - a)); }
      this.t++;
    }
    this.rest = y.slice(i);
  }
  finish() {
    const n = this.t; if (n < 3 * SOUND_FPS) return null; let heard = false;
    const rows = this.E.map(e => {
      // Pure silence says nothing. Lift it to just under the quietest real sound, so that sound coming back is no event.
      const some = []; for (let t = 0, st = Math.max(1, n >> 14); t < n; t += st) if (e[t] > -20) some.push(e[t]);
      if (some.length) { heard = true; const low = some.sort((a, b) => a - b)[Math.floor(some.length * .05)] - 1; for (let t = 0; t < n; t++) if (e[t] < low) e[t] = low; }
      const d = new Float32Array(n), q = new Uint8Array(n); for (let t = 2; t < n; t++) d[t] = Math.max(0, e[t] - e[t - 2]);
      running(d, SOUND_FPS, (t, avg) => { q[t] = Math.min(CAP, d[t] / (.15 + avg)) / STEP; }); return q; // capped: no single moment may decide
    });
    this.E = null; return heard ? level(rows, SOUND_FPS) : null;
  }
}
export const soundTrace = (x) => { const l = new Listener(); l.push(x); return l.finish(); };

// ---- pictures: raw[t] is the change from one sampled picture to the next; speed stretches it
export function pictureTrace(raw, speed = 1) {
  const n = Math.floor(raw.length * speed), y = new Float32Array(n); if (n < 3 * PIC_FPS) return null;
  for (let t = 0; t < n; t++) { const p = t / speed, i = Math.min(raw.length - 2, Math.floor(p)), a = p - i; y[t] = raw[i] * (1 - a) + raw[i + 1] * a; }
  const d = new Float32Array(n); running(y, 2 * PIC_FPS, (t, avg) => { d[t] = y[t] - avg; }); return level([d], PIC_FPS);
}

// ---- how well does B fit A at every shift? Two rows share one transform: the real part adds up both.
function agreement(A, B) { // B no longer than A; returns the sums for shifts -B.n+1 .. A.n-1
  const la = A.n, lb = B.n, N = la + lb <= 32768 ? pow2(la + lb) : Math.max(16384, pow2(3 * lb)), use = N - lb + 1, out = new Float64Array(la + lb), starts = [];
  for (let s = -lb + 1; s < la; s += use) starts.push(s);
  const acc = starts.map(() => [new Float64Array(N), new Float64Array(N)]), ar = new Float64Array(N), ai = new Float64Array(N), br = new Float64Array(N), bi = new Float64Array(N);
  const put = (dst, T, b, from, len) => { dst.fill(0); if (b >= T.rows.length) return; const r = T.rows[b], m = T.m[b], k = T.k[b]; for (let i = Math.max(0, -from), e = Math.min(len, T.n - from); i < e; i++) dst[i] = (r[from + i] - m) * k; };
  for (let b = 0; b < A.rows.length; b += 2) {
    put(br, B, b, 0, lb); put(bi, B, b + 1, 0, lb); fft(br, bi);
    starts.forEach((s, j) => { put(ar, A, b, s, N); put(ai, A, b + 1, s, N); fft(ar, ai); const [re, im] = acc[j]; for (let i = 0; i < N; i++) { re[i] += ar[i] * br[i] + ai[i] * bi[i]; im[i] += ai[i] * br[i] - ar[i] * bi[i]; } });
  }
  starts.forEach((s, j) => { const [re, im] = acc[j]; fft(re, im, true); for (let i = 0; i < use && s + i < la; i++) out[s + i + lb - 1] = re[i]; }); return out;
}

// offset: seconds of A before B starts. strength: height of the best fit, in units of the usual wobble. peaks: other shifts worth a look.
export function match(A, B) {
  if (!A || !B) return null; if (B.n > A.n) { const r = match(B, A); return r && { ...r, offset: -r.offset, peaks: r.peaks.map(p => -p) }; }
  const la = A.n, lb = B.n, fps = A.fps, sum = agreement(A, B), mo = Math.round(Math.min(5 * fps, lb * .5)), from = -lb + mo, to = la - mo;
  const at = (l) => { const o = Math.min(la, l + lb) - Math.max(0, l); return sum[l + lb - 1] / Math.sqrt(o / lb); };
  let best = -1e9, bl = 0, s = 0, q = 0, c = 0; for (let l = from; l <= to; l++) { const v = at(l); s += v; q += v * v; c++; if (v > best) { best = v; bl = l; } }
  const mean = s / c, sd = Math.sqrt(Math.max(1e-12, q / c - mean * mean)), high = [];
  for (let l = from + 1; l < to; l++) { const v = at(l); if ((v - mean) / sd > 5 && v >= at(l - 1) && v >= at(l + 1)) high.push([v, l]); }
  const peaks = [bl]; for (const [, l] of high.sort((x, y) => y[0] - x[0])) { if (peaks.length >= 8) break; if (peaks.every(p => Math.abs(p - l) > .25 * fps)) peaks.push(l); }
  const y0 = at(Math.max(from, bl - 1)), y2 = at(Math.min(to, bl + 1)), d = (y0 - y2) / (2 * (y0 - 2 * best + y2) || 1);
  return { offset: (bl + (Math.abs(d) < 1 ? d : 0)) / fps, strength: (best - mean) / sd, alike: best / A.rows.length, sd, peaks: peaks.map(p => p / fps) };
}

// Follow B through A: which part of B fits at which shift? A change of shift is a cut. Returns [{ from, to, shift }] in B's own time.
export function follow(A, B, m) {
  const fps = A.fps, g = Math.max(1, Math.round(fps / 10)), T = Math.floor(B.n / g), L = m.peaks.map(p => Math.round(p * fps)), K = L.length, cost = 4 * m.sd;
  const sc = L.map(l => { const o = new Float64Array(T); for (let b = 0; b < A.rows.length; b++) { const ra = A.rows[b], rb = B.rows[b], ma = A.m[b], mb = B.m[b], k = A.k[b] * B.k[b]; for (let t = Math.max(0, -l), e = Math.min(T * g, A.n - l); t < e; t++) o[(t / g) | 0] += (ra[t + l] - ma) * (rb[t] - mb) * k; } return o; });
  // best path over "fits at shift k" or "fits nowhere", where every change has a price
  let v = new Float64Array(K + 1); const back = Array.from({ length: T }, () => new Uint8Array(K + 1));
  for (let t = 0; t < T; t++) { let b = 0; for (let k = 1; k <= K; k++) if (v[k] > v[b]) b = k; const n = new Float64Array(K + 1); for (let k = 0; k <= K; k++) { const stay = v[k] >= v[b] - cost; back[t][k] = stay ? k : b; n[k] = (stay ? v[k] : v[b] - cost) + (k < K ? sc[k][t] : 0); } v = n; }
  let k = v.indexOf(Math.max(...v)), segs = [], cur = null; for (let t = T - 1; t >= 0; t--) { if (!cur || cur.k !== k) segs.unshift(cur = { k, from: t, to: t + 1, gain: 0 }); cur.from = t; if (k < K) cur.gain += sc[k][t]; k = back[t][k]; }
  segs = segs.filter(s => s.k < K && s.gain > 5 * m.sd * Math.sqrt((s.to - s.from) / T)); const out = [];
  for (const s of segs) { const p = out.at(-1), x = { from: s.from * g / fps, to: s.to * g / fps, shift: s.k ? L[s.k] / fps : m.offset }; if (p && Math.abs(p.shift - x.shift) < .2) p.to = x.to; else out.push(x); }
  return out.length ? out : [{ from: Math.max(0, -m.offset), to: Math.min(B.n, A.n - m.offset * fps) / fps, shift: m.offset }];
}

// B is a copy of A that may run faster or slower: try speeds by the picture trace
export function matchPictures(rawA, rawB) {
  const A = pictureTrace(rawA); if (!A) return null; let best = null, plain = null;
  for (let i = 0; i <= 120; i++) { const speed = Math.round((.75 + i * .005) * 1000) / 1000, r = match(A, pictureTrace(rawB, speed)); if (!r) continue; if (speed === 1) plain = r; if (!best || r.strength * r.alike > best.strength * best.alike) best = { ...r, speed }; }
  if (plain && (!best || plain.alike > best.alike - .1)) best = { ...plain, speed: 1 }; if (!best) return null;
  return { ...best, segs: best.speed === 1 ? follow(A, pictureTrace(rawB), best) : null };
}

// ---- put everything that is linked on one clock
// links: { a, b, strength, copy, speed, segs:[{from,to,shift}] }  where time in a = shift + time in b * speed
// returns groups: { ids, place: { id: [{ from, to, shift, rate }] }, used, clash }   where group time = shift + own time * rate
export function arrange(items, links) {
  const by = Object.fromEntries(items.map(x => [x.id, x])), up = Object.fromEntries(items.map(x => [x.id, x.id])), top = (x) => up[x] === x ? x : top(up[x]), used = [], rest = [];
  const main = (l) => l.segs.reduce((p, s) => s.to - s.from > p.to - p.from ? s : p);
  for (const l of [...links].sort((x, y) => (y.hand ? 1 : 0) - (x.hand ? 1 : 0) || (y.copy ? 1 : 0) - (x.copy ? 1 : 0) || y.strength - x.strength)) { const p = top(l.a), q = top(l.b); if (p === q) rest.push(l); else { up[p] = q; used.push(l); } }
  const groups = new Map(); for (const x of items) { const t = top(x.id); if (!groups.has(t)) groups.set(t, []); groups.get(t).push(x.id); }
  return [...groups.values()].map(ids => {
    const place = {}, root = ids.reduce((p, x) => by[x].dur > by[p].dur ? x : p), mine = used.filter(l => ids.includes(l.a)); place[root] = [{ from: 0, to: by[root].dur, shift: 0, rate: 1 }];
    const lead = (id) => place[id].reduce((p, s) => s.to - s.from > p.to - p.from ? s : p);
    for (let go = true; go;) { go = false; for (const l of mine) {
      if (place[l.a] && !place[l.b]) { const p = lead(l.a); place[l.b] = l.segs.map(s => ({ from: s.from, to: s.to, shift: p.shift + p.rate * s.shift, rate: p.rate * (l.speed || 1) })); go = true; }
      else if (place[l.b] && !place[l.a]) { const p = lead(l.b), r = l.speed || 1; place[l.a] = [{ from: 0, to: by[l.a].dur, shift: p.shift - p.rate * main(l).shift / r, rate: p.rate / r }]; go = true; }
    } }
    for (const id of ids) for (const s of place[id]) s.shift += by[id].moved || 0;
    const zero = Math.min(...ids.flatMap(id => place[id].map(s => s.shift + s.from * s.rate))); for (const id of ids) for (const s of place[id]) s.shift -= zero;
    const clash = rest.filter(l => ids.includes(l.a) && !l.copy && (l.speed || 1) === 1 && place[l.a].length + place[l.b].length + l.segs.length === 3).map(l => ({ a: l.a, b: l.b, by: Math.abs(lead(l.b).shift - lead(l.a).shift - main(l).shift) })).filter(c => c.by > .2);
    return { ids: ids.sort((x, y) => start(place[x]) - start(place[y])), place, used: mine, clash, end: Math.max(...ids.flatMap(id => place[id].map(s => s.shift + s.to * s.rate))) };
  }).sort((x, y) => y.ids.length - x.ids.length);
}
export const start = (segs) => Math.min(...segs.map(s => s.shift + s.from * s.rate));
export const ownTime = (segs, t) => { for (const s of segs) { const o = (t - s.shift) / s.rate; if (o >= s.from - 1e-6 && o < s.to) return o; } return null; };

// ---- text for tables and findings
export const secs = (s, d = 2) => `${s < 0 ? '−' : ''}${Math.abs(s).toFixed(d)} s`;
export const clock = (s) => { const n = s < 0 ? '−' : '', x = Math.round(Math.abs(s) * 100) / 100, h = Math.floor(x / 3600), m = Math.floor(x / 60) % 60, r = (x % 60).toFixed(2).padStart(5, '0'); return `${n}${h ? h + ':' + String(m).padStart(2, '0') : m}:${r}`; };
// "2026-05-01 17:42:10", with no time zone: read and written as it stands
export const readWhen = (t) => { const m = /^\s*(\d{4})-(\d\d?)-(\d\d?)[ T]+(\d\d?):(\d\d)(?::(\d\d(?:\.\d+)?))?\s*$/.exec(t); if (!m || +m[2] > 12 || !+m[2] || +m[3] > 31 || !+m[3] || +m[4] > 23 || +m[5] > 59 || +(m[6] || 0) >= 60) return null; const v = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]); return new Date(v).getUTCDate() === +m[3] ? v / 1000 + +(m[6] || 0) : null; };
export const writeWhen = (s) => new Date(Math.round(s * 10) * 100).toISOString().replace('T', ' ').slice(0, 21);
// what is missing between the parts of a copy
export function missing(segs, durA, durB) {
  const out = [], f = segs[0], z = segs.at(-1);
  if (f.from > 2) out.push(`sus primeros ${secs(f.from, 1)} no están en el otro archivo`); else if (f.shift + f.from > .3) out.push(`faltan los primeros ${secs(f.shift + f.from, 1)}`);
  for (let i = 1; i < segs.length; i++) { const p = segs[i - 1], s = segs[i], gap = s.shift - p.shift; if (gap > 0) out.push(`${secs(gap, 1)} recortados en ${clock(s.from)}`); else out.push(`retrocede ${secs(-gap, 1)} en ${clock(s.from)}`); if (s.from - p.to > 2) out.push(`${secs(s.from - p.to, 1)} de otro origen en ${clock(p.to)}`); }
  if (durB - z.to > 2) out.push(`sus últimos ${secs(durB - z.to, 1)} no están en el otro archivo`); else if (durA - z.shift - z.to > .3) out.push(`faltan los últimos ${secs(durA - z.shift - z.to, 1)}`);
  return out;
}
