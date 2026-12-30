/* Is one picture a copy of another, and which part does it show? Points found in both (AKAZE) must agree on one
   shift and size (RANSAC), and then the whole overlapping area has to look alike, not only the points: two cameras
   in the same room can agree on the points of a single flat wall. A fixed camera shows the same place all day, so in
   videos the same things have to move as well. */
/* global cv */
importScripts('../geolocator/assets/vendor/opencv/opencv.js');
const ready = new Promise((ok) => self.cv.then((m) => { delete m.then; self.cv = m; ok(); }));
const WORK = 960;

function compare(pairs, single) {
  const keep = [], t = (x) => (keep.push(x), x);
  try {
    const det = t(new cv.AKAZE()), bf = t(new cv.BFMatcher(cv.NORM_HAMMING, false)), none = t(new cv.Mat());
    const grey = (im) => { const c = t(cv.matFromImageData(im)), g = t(new cv.Mat()), k = Math.min(1, WORK / Math.max(im.width, im.height)); cv.cvtColor(c, g, cv.COLOR_RGBA2GRAY); if (k < 1) cv.resize(g, g, new cv.Size(Math.round(im.width * k), Math.round(im.height * k)), 0, 0, cv.INTER_AREA); return g; };
    const points = (m) => { const k = t(new cv.KeyPointVector()), d = t(new cv.Mat()); det.detectAndCompute(m, none, k, d); return [k, d]; };
    const list = pairs.filter(p => p[0] && p[1]).map(([a, b]) => { const A = grey(a), B = grey(b); return { A, B, pa: points(A) }; }); if (!list.length) return { copy: false };
    let best = null;
    for (const mirrored of [false, true]) {
      const s = [], d = []; for (const p of list) { const x = t(new cv.Mat()); mirrored ? cv.flip(p.B, x, 1) : p.B.copyTo(x); const [ka, da] = p.pa, [kb, db] = points(x); if (da.rows < 3 || db.rows < 3) continue; const v = t(new cv.DMatchVectorVector()); bf.knnMatch(db, da, v, 2);
        for (let i = 0; i < v.size(); i++) { const q = v.get(i); if (q.size() < 2) continue; const u = q.get(0), w = q.get(1); if (u.distance < .75 * w.distance) { const g = kb.get(u.queryIdx).pt, h = ka.get(u.trainIdx).pt; s.push(g.x, g.y); d.push(h.x, h.y); } } }
      const n = s.length / 2; if (n < 8) continue; const mask = t(new cv.Mat()), M = t(cv.estimateAffine2D(t(cv.matFromArray(n, 1, cv.CV_32FC2, s)), t(cv.matFromArray(n, 1, cv.CV_32FC2, d)), mask, cv.RANSAC, 4)); if (!M.rows) continue;
      let agree = 0; for (let i = 0; i < mask.rows; i++) agree += mask.data[i] ? 1 : 0; if (!best || agree > best.agree) best = { agree, n, mirrored, m: Array.from(M.data64F) }; if (best.agree > 60 && best.agree / best.n > .6) break;
    }
    const no = { copy: false, agree: best?.agree || 0, points: best?.n || 0 }; if (!best || best.agree < (single ? 12 : 20) || best.agree / best.n < .3) return no;
    const [sx, k1, tx, k2, sy, ty] = best.m; if (sx <= 0 || sy <= 0 || Math.abs(k1) > .06 * sx || Math.abs(k2) > .06 * sy || sx / sy > 2 || sy / sx > 2) return no; // turned or skewed: another camera
    // lay every copy over its original and compare block by block
    const W = list[0].A.cols, H = list[0].A.rows, bw = list[0].B.cols, bh = list[0].B.rows, X0 = Math.max(0, Math.ceil(tx) + 3), Y0 = Math.max(0, Math.ceil(ty) + 3), X1 = Math.min(W, Math.floor(tx + sx * bw) - 3), Y1 = Math.min(H, Math.floor(ty + sy * bh) - 3), S = 16, mid = (l) => l.length ? l.sort((p, q) => p - q)[l.length >> 1] : 0, alike = [], diff = new Map(), light = [];
    const M = t(cv.matFromArray(2, 3, cv.CV_64F, best.m)); if (X1 - X0 < 40 || Y1 - Y0 < 40) return no;
    for (const p of list) {
      if (p.A.cols !== W || p.B.cols !== bw) continue; const x = t(new cv.Mat()), w = t(new cv.Mat()); best.mirrored ? cv.flip(p.B, x, 1) : p.B.copyTo(x); cv.warpAffine(x, w, M, new cv.Size(W, H), cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar(0)); const a = p.A.data, b = w.data;
      // the copy may be darker or paler. Fit that on the parts that agree, so that a covered area cannot spoil the fit
      const px = []; for (let y = Y0; y < Y1; y += 4) for (let z = X0; z < X1; z += 4) px.push(y * W + z);
      const line = (use) => { let c = 0, u = 0, v = 0, uu = 0, uv = 0; for (const i of use) { c++; u += b[i]; v += a[i]; uu += b[i] * b[i]; uv += a[i] * b[i]; } const q = c * uu - u * u, g = q > c * c ? Math.max(.4, Math.min(2.5, (c * uv - u * v) / q)) : 1; return [g, (v - g * u) / c]; };
      let g = 1, o = 0, off = Infinity; for (let i = 0, rnd = 1; i < 40; i++) { const two = [0, 1].map(() => px[(rnd = rnd * 16807 % 2147483647) % px.length]), d = b[two[0]] - b[two[1]]; if (Math.abs(d) < 25) continue; const G = (a[two[0]] - a[two[1]]) / d; if (G < .4 || G > 2.5) continue; const O = a[two[0]] - G * b[two[0]], e = mid(px.filter((_, j) => j % 7 === 0).map(j => Math.abs(a[j] - G * b[j] - O))); if (e < off) { off = e; g = G; o = O; } }
      for (let i = 0; i < 3; i++) { const e = px.map(j => Math.abs(a[j] - g * b[j] - o)), m = mid([...e]); [g, o] = line(px.filter((_, j) => e[j] <= Math.max(3, m * 1.5))); }
      for (let y = Y0; y + 40 <= Y1; y += 40) for (let z = X0; z + 40 <= X1; z += 40) { let n = 0, u1 = 0, v1 = 0, uu = 0, vv = 0, uv = 0; for (let j = 0; j < 40; j += 2) for (let i = 0; i < 40; i += 2) { const c = (y + j) * W + z + i, P = a[c], Q = b[c]; n++; u1 += P; v1 += Q; uu += P * P; vv += Q * Q; uv += P * Q; } const vu = uu / n - (u1 / n) ** 2, vq = vv / n - (v1 / n) ** 2; if (vu > 20) alike.push((uv / n - u1 * v1 / n / n) / Math.sqrt(vu * vq + 1)); }
      const now = [[], []]; light.push(now); // how light each block is, in both
      for (let y = Y0; y + S <= Y1; y += S) for (let z = X0; z + S <= X1; z += S) { let e = 0, u = 0, v = 0, uu = 0, vv = 0; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const c = (y + j) * W + z + i, P = a[c], Q = b[c]; e += Math.abs(P - (g * Q + o)); u += P; v += Q; uu += P * P; vv += Q * Q; } now[0].push(u / S / S); now[1].push(v / S / S); const n = S * S, had = uu / n - (u / n) ** 2, has = (vv / n - (v / n) ** 2) * g * g; if (had > 60 && has < .04 * had) e = 99 * n; // detail that is gone: covered, blacked out or blurred
        const key = z + ',' + y; if (!diff.has(key)) diff.set(key, []); diff.get(key).push(e / S / S); }
    }
    const sim = mid(alike); if (sim < (single ? .8 : .65)) return { ...no, alike: sim };
    // from one moment to the next: does what changes in one change in the other? Looked at from both sides, because a caption or a mark that wanders is in one only
    const moves = [0, 1].map(k => { let n = 0, pq = 0, pp = 0, qq = 0; for (let i = 1; i < light.length; i++) for (let j = 0; j < light[i][k].length; j++) { const p = light[i][k][j] - light[i - 1][k][j], q = light[i][1 - k][j] - light[i - 1][1 - k][j]; if (Math.abs(p) < 8) continue; n++; pq += p * q; pp += p * p; qq += q * q; } return n < 12 ? null : pq / Math.sqrt(pp * qq || 1); });
    if (!moves.includes(null) && Math.max(...moves) < .3) return { ...no, alike: sim }; // the same place at another time
    // a caption or a covered patch stays put, so a block has to differ in most of the pictures
    const blocks = [...diff].map(([k, l]) => [...k.split(',').map(Number), mid(l)]), usual = mid(blocks.map(b => b[2])), hot = blocks.filter(b => b[2] > Math.max(14, usual * 3.5)), r = (v, of) => v / of;
    return { copy: true, mirrored: best.mirrored, agree: best.agree, points: best.n, alike: sim, rect: [r(tx, W), r(ty, H), r(tx + sx * bw, W), r(ty + sy * bh, H)], // in shares of the fuller picture
      changed: hot.length >= Math.max(3, blocks.length * .015) ? { share: hot.length / blocks.length, blocks: hot.map(b => [r(b[0], W), r(b[1], H), r(S, W), r(S, H)]) } : null };
  } finally { keep.forEach(m => m.delete()); }
}
onmessage = async ({ data }) => { try { await ready; postMessage({ n: data.n, out: compare(data.pairs, data.single) }); } catch (e) { postMessage({ n: data.n, error: typeof e === 'number' ? 'OpenCV se quedó sin memoria' : e.message || String(e) }); } };
