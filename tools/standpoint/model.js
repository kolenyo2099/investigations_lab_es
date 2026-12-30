// The map as metres, the outlines a camera would see, and the 3D model file. No page needed.
import { project, floor, ray, basis } from './solver.js';
const RAD = Math.PI / 180;

export function plane([lng0, lat0]) { // metres east and north of a spot on the globe, and back
  const s = Math.sin(lat0 * RAD), w = 1 - .00669437999 * s * s, E = 6378137 / Math.sqrt(w) * Math.cos(lat0 * RAD) * RAD, N = 6378137 * (1 - .00669437999) / w ** 1.5 * RAD;
  return { to: ([lng, lat]) => [(lng - lng0) * E, (lat - lat0) * N], from: ([e, n]) => [lng0 + e / E, lat0 + n / N] };
}

// ---- buildings: { rings: [outline, ...courtyards], color }, first in degrees, then in metres
const turned = (r) => r.reduce((s, a, i) => { const b = r[(i + 1) % r.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0); // above 0: anticlockwise on the map
export const open = (r) => r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1] ? r.slice(0, -1) : r;
export const inMetres = (blocks, pl) => blocks.map(b => ({ ...b, rings: b.rings.map((r, i) => { const m = open(r).map(pl.to); return turned(m) > 0 === (i > 0) ? m : m.reverse(); }) })); // outlines run clockwise, courtyards the other way
export const inside = (r, x, y) => { let odd = false; r.forEach((a, i) => { const b = r[(i + 1) % r.length]; if (a[1] > y !== b[1] > y && x < a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])) odd = !odd; }); return odd; }; // whether a spot lies within an outline
export const wallsOf = (blocks) => blocks.flatMap((b, i) => b.rings.flatMap(r => r.map((a, k) => ({ a, b: r[(k + 1) % r.length], i }))));

// project(), but null for what lies far beyond the edge of the photo. There the bend of the lens, which is only known within the photo, would fold things back into it
const sight = (p, X, im, B) => { const a = project(p, X, im, B); return a && ((X[0] - p[0]) ** 2 + (X[1] - p[1]) ** 2 + (X[2] - p[2]) ** 2) / a[2] ** 2 - 1 < (1.6 * im.hd / Math.exp(p[6])) ** 2 ? a : null; };

// The lines of the map as the camera would see them: the foot of every wall in view, and the top of walls whose height is known.
// What stands behind another building is left out. heights: height per building, or undefined. Returns [{ line: [[x, y], ...], known }].
export function outlines(p, im, walls, heights, reach = 150, tops = []) { // tops: takes the corners of the tops that can be seen, each as it is in the outline
  const B = basis(p), at = (x, y, h) => { const a = sight(p, [x, y, floor(p, x, y) + h], im, B); return a && a[2] > .5 && Math.abs(a[0] - im.w / 2) < im.w && Math.abs(a[1] - im.h / 2) < im.h * 2 ? a : null; };
  const cols = 1440, col = (x, y) => ((Math.atan2(x - p[0], y - p[1]) - p[3]) / (2 * Math.PI) % 1 + 1.5) % 1 * cols, dist = new Float32Array(cols).fill(Infinity), first = [], near = walls.filter(w => Math.min(Math.hypot(w.a[0] - p[0], w.a[1] - p[1]), Math.hypot(w.b[0] - p[0], w.b[1] - p[1])) < reach), out = [];
  const cross = (w, s, c) => { const x = w.b[0] - w.a[0], y = w.b[1] - w.a[1], d = s * y - c * x; return Math.abs(d) < 1e-9 ? Infinity : ((w.a[0] - p[0]) * y - (w.a[1] - p[1]) * x) / d; }; // how far a line of sight goes until it meets the wall
  for (const w of near) { // the nearest wall in every direction
    let i = col(...w.a), j = col(...w.b); if (Math.abs(i - j) > cols / 2) continue; if (i > j) [i, j] = [j, i]; // a wall right behind the camera
    for (let k = Math.ceil(i - .5); k + .5 <= j; k++) { const a = (k + .5) / cols * 2 * Math.PI - Math.PI + p[3], d = cross(w, Math.sin(a), Math.cos(a)); if (d > 0 && d < dist[k]) { dist[k] = d; first[k] = w; } }
  }
  const hides = near.filter(w => heights[w.i] !== undefined), free = (x, y, w) => { const f = first[Math.min(cols - 1, Math.floor(col(x, y)))], D = Math.hypot(x - p[0], y - p[1]); return !f || f === w || cross(f, (x - p[0]) / D, (y - p[1]) / D) > D - Math.max(.15, D * .004); };
  const over = (x, y, h, own) => { const D = Math.hypot(x - p[0], y - p[1]), z = floor(p, x, y) + h - p[2]; return !hides.some(w => { if (w === own) return false; const d = cross(w, (x - p[0]) / D, (y - p[1]) / D); if (!(d > 0 && d < D - .3)) return false; const X = p[0] + (x - p[0]) / D * d, Y = p[1] + (y - p[1]) / D * d, L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), t = ((X - w.a[0]) * (w.b[0] - w.a[0]) + (Y - w.a[1]) * (w.b[1] - w.a[1])) / L / L; return t > 0 && t < 1 && (floor(p, X, Y) + heights[w.i] - p[2]) / d > z / D; }); };
  const shared = (w) => { const dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1], l = Math.hypot(dx, dy) || 1, x = (w.a[0] + w.b[0]) / 2 - dy / l * .3, y = (w.a[1] + w.b[1]) / 2 + dx / l * .3, odd = new Set(); for (const v of near) if (v.i !== w.i && v.a[1] > y !== v.b[1] > y && x < v.a[0] + (y - v.a[1]) / (v.b[1] - v.a[1]) * (v.b[0] - v.a[0])) odd.has(v.i) ? odd.delete(v.i) : odd.add(v.i); return odd.size > 0; }; // a wall between two houses
  for (const w of near) {
    const { a, b, i } = w; if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) <= 0) continue; // the far side of a building
    const h = heights[i], n = Math.max(4, Math.min(120, Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) / .7))), S = Array.from({ length: n + 1 }, (_, k) => { const t = Math.min(.995, Math.max(.005, k / n)); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; });
    const runs = (see, z) => { let run = []; const end = () => { if (run.length > 1) out.push({ line: run, known: h !== undefined, i }); run = []; }; for (const q of S) { const s = see(...q) && at(...q, z); s ? run.push(s) : end(); } end(); };
    runs((x, y) => free(x, y, w), 0); if (h !== undefined && !shared(w)) runs((x, y) => over(x, y, h, w), h);
    if (h !== undefined) for (const [q, c] of [[S[0], a], [S[n], b]]) if (over(...q, h, w)) tops.push(c);
    for (const q of [S[0], S[n]]) if (free(...q, w)) { const u = at(...q, 0), v = at(...q, h ?? 2.5); if (u && v) out.push({ line: [u, v], known: h !== undefined, i }); }
  }
  return out;
}

// ---- the photo laid on the street, as seen from straight above: a square of n x n pixels, north up, that reaches so many metres around the camera
export function fromAbove(p, im, photo, reach, n) { // photo: { data, width, height }, the pixels of the photo, which may be smaller than im says
  const out = new Uint8ClampedArray(n * n * 4), B = basis(p), s = 2 * reach / n, W = photo.width, H = photo.height, D = photo.data;
  for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++, o += 4) {
    const dx = (i + .5) * s - reach, dy = reach - (j + .5) * s; if (dx * dx + dy * dy > reach * reach) continue; const x = p[0] + dx, y = p[1] + dy, g = floor(p, x, y) + p[12], a = sight(p, [x, y, g], im, B); if (!a) continue;
    const u = a[0] * W / im.w - .5, v = a[1] * H / im.h - .5, k = Math.floor(u), l = Math.floor(v); if (k < 0 || l < 0 || k >= W - 1 || l >= H - 1) continue;
    const fu = u - k, fv = v - l, q = (l * W + k) * 4; for (let c = 0; c < 3; c++) out[o + c] = (D[q + c] * (1 - fu) + D[q + 4 + c] * fu) * (1 - fv) + (D[q + W * 4 + c] * (1 - fu) + D[q + W * 4 + 4 + c] * fu) * fv; out[o + 3] = 255;
  }
  return out;
}

// ---- what the photo shows of a scene: the ground, walls and roofs, cut into small pieces that know their place in the photo. What is hidden, or outside of the photo, is left out
export const roundly = (r) => turned(r) > 0 ? [...r].reverse() : r; // an outline that runs clockwise, as every outline here
export function shown(p, im, blocks, reach) { // blocks: [{ rings, h }] in metres, outlines clockwise. Returns { at: [[x, y, z], ...], uv: [[u, v], ...] }, three to a triangle, two centimetres in front of the surface
  const B = basis(p), at = [], uv = [], walls = blocks.flatMap(b => b.rings.flatMap(r => r.map((a, k) => ({ a, b: r[(k + 1) % r.length], h: b.h })))), Z = (x, y) => floor(p, x, y);
  const place = (q) => { const a = sight(p, q, im, B); return a && a[2] > .2 ? [a[0] / im.w, a[1] / im.h] : null; };
  const put = (l) => { // one piece, cut off at the edge of the photo
    for (const [i, s, e] of [[0, 1, 0], [0, -1, -1], [1, 1, 0], [1, -1, -1]]) { const d = l.map(q => s * q[1][i] - e); if (d.every(v => v >= 0)) continue; l = l.flatMap((a, j) => { const k = (j + 1) % l.length, b = l[k], t = d[j] / (d[j] - d[k]), c = d[j] >= 0 !== d[k] >= 0 && [0, 1].map(m => a[m].map((v, n) => v + (b[m][n] - v) * t)); return [d[j] >= 0 && a, c].filter(Boolean); }); }
    for (let k = 1; k + 1 < l.length; k++) for (const [q, t] of [l[0], l[k], l[k + 1]]) { at.push(q); uv.push(t); }
  };
  const see = (q, own) => { const a = place(q); if (!a || a.some(v => v < -.03 || v > 1.03)) return false; const x = q[0] - p[0], y = q[1] - p[1], z = q[2] - p[2], far = Math.hypot(x, y);
    return !walls.some(w => { if (w === own) return false; const X = w.b[0] - w.a[0], Y = w.b[1] - w.a[1], e = w.a[0] - p[0], n = w.a[1] - p[1], d = x * Y - y * X; if (Math.abs(d) < 1e-9) return false; const t = (e * Y - n * X) / d, u = (e * y - n * x) / d; return t > 0 && (1 - t) * far > .05 && u >= 0 && u <= 1 && p[2] + z * t < Z(p[0] + x * t, p[1] + y * t) + w.h - .02; }); }; // a wall stands in between
  const under = (q) => blocks.some(b => inside(b.rings[0], q[0], q[1])); // ground below a building: a piece may reach under the wall, where nobody sees it
  const cut = (f, s0, s1, t0, t1, own, up, k = 3) => { // whole pieces where all of it is in sight, and ever smaller ones along the edges of what hides it
    const c = [[s0, t0], [s1, t0], [s1, t1], [s0, t1]].map(q => f(...q)), v = c.map(q => q && see(q, own)), s = (s0 + s1) / 2, t = (t0 + t1) / 2, m = f(s, t), in_ = m && see(m, own), n = v.filter(Boolean).length; if (!n && !in_) return;
    if (in_ && (!k || c.every((q, i) => v[i] || q && !own && !up[3] && under(q)))) { const w = c.map(q => q && place(q)); if (w.every(Boolean)) put(c.map((q, i) => [q.map((x, j) => x + .02 * up[j]), w[i]])); return; }
    if (k) for (const [a, b] of [[s0, s], [s, s1]]) for (const [g, h] of [[t0, t], [t, t1]]) cut(f, a, b, g, h, own, up, k - 1);
  };
  const grid = (f, S, T, size, own, up) => { const n = Math.max(1, Math.ceil(S / size)), m = Math.max(1, Math.ceil(T / size)); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) cut(f, S * i / n, S * (i + 1) / n, T * j / m, T * (j + 1) / m, own, up); }, piece = (d) => Math.max(.25, Math.min(1.5, .035 * d));
  for (const w of walls) { const X = w.b[0] - w.a[0], Y = w.b[1] - w.a[1], l = Math.hypot(X, Y), side = X * (p[1] - w.a[1]) - Y * (p[0] - w.a[0]); if (l < .05 || side <= 0) continue; grid((s, t) => { const x = w.a[0] + X * s / l, y = w.a[1] + Y * s / l; return [x, y, Z(x, y) + t]; }, l, w.h, piece(Math.min(...[w.a, w.b].map(q => Math.hypot(q[0] - p[0], q[1] - p[1])))), w, [-Y / l, X / l, 0]); } // the far side of a building is never in sight
  for (const b of blocks) { const r = b.rings[0], x = r.map(q => q[0]), y = r.map(q => q[1]), [x0, x1, y0, y1] = [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)]; if (p[2] < Z((x0 + x1) / 2, (y0 + y1) / 2) + b.h + .1) continue; // a roof is only in sight from above
    grid((s, t) => b.rings.every((r, i) => inside(r, x0 + s, y0 + t) === !i) ? [x0 + s, y0 + t, Z(x0 + s, y0 + t) + b.h] : null, x1 - x0, y1 - y0, piece(Math.hypot((x0 + x1) / 2 - p[0], (y0 + y1) / 2 - p[1])), null, [0, 0, 1, 'roof']); }
  const half = 1.1 * Math.atan(Math.hypot(im.w, im.h) / 2 / Math.exp(p[6])), n = Math.ceil(2 * half / .05); for (let r = .4; r < reach; r *= 1.05) for (let i = 0; i < n; i++) cut((a, d) => { const x = p[0] + d * Math.sin(a), y = p[1] + d * Math.cos(a); return [x, y, Z(x, y) + p[12]]; }, p[3] - half + 2 * half * i / n, p[3] - half + 2 * half * (i + 1) / n, r, Math.min(reach, r * 1.05), null, [0, 0, 1], 2); // the ground: pieces that look about equally large in the photo
  return { at, uv };
}

// ---- the 3D model as one glTF file (.glb), which Blender, SketchUp and most viewers open. Metres; up is Y, north is -Z.
export function ears(r) { // cut an outline into triangles
  const v = r.map((_, i) => i), out = [], area = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), s = Math.sign(turned(r)) || 1; let guard = r.length * r.length;
  while (v.length > 3 && guard-- > 0) { const i = guard % v.length, [a, b, c] = [v[(i + v.length - 1) % v.length], v[i], v[(i + 1) % v.length]]; if (area(r[a], r[b], r[c]) * s < 0) continue; if (v.some(k => k !== a && k !== b && k !== c && [[a, b], [b, c], [c, a]].every(([x, y]) => area(r[x], r[y], r[k]) * s > 0))) continue; out.push([a, b, c]); v.splice(i, 1); }
  if (v.length === 3) out.push(v); return s > 0 ? out : out.map(t => [t[0], t[2], t[1]]);
}
export function glb({ p, im, blocks, things = [], photo, pieces }) { // blocks: [{ name, rings, h, known }], things: [{ name, a: [e, n, up], b }], photo: bytes of a JPEG, pieces: from shown()
  const bin = [], views = [], acc = [], meshes = [], nodes = []; let size = 0;
  const put = (bytes, target) => { views.push({ buffer: 0, byteOffset: size, byteLength: bytes.length, ...(target && { target }) }); bin.push(bytes); size += bytes.length; const pad = (4 - size % 4) % 4; if (pad) { bin.push(new Uint8Array(pad)); size += pad; } return views.length - 1; };
  const list = (l, type, target) => { const n = { VEC3: 3, VEC2: 2 }[type], f = new Float32Array(l.flat()), v = put(new Uint8Array(f.buffer), target); acc.push({ bufferView: v, componentType: 5126, count: l.length, type, ...(type === 'VEC3' && { min: [0, 1, 2].map(k => l.reduce((m, q) => Math.min(m, q[k]), Infinity)), max: [0, 1, 2].map(k => l.reduce((m, q) => Math.max(m, q[k]), -Infinity)) }) }); return acc.length - 1; }, X = ([e, n, u]) => [e, u, -n];
  const mesh = (name, tris, material, uv) => { const P = tris.map(X), N = tris.flatMap((_, i) => { if (i % 3) return []; const [a, b, c] = [P[i], P[i + 1], P[i + 2]], u = [0, 1, 2].map(k => b[k] - a[k]), v = [0, 1, 2].map(k => c[k] - a[k]), m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...m) || 1, q = m.map(x => x / l); return [q, q, q]; }); meshes.push({ name, primitives: [{ attributes: { POSITION: list(P, 'VEC3', 34962), NORMAL: list(N, 'VEC3', 34962), ...(uv && { TEXCOORD_0: list(uv, 'VEC2', 34962) }) }, material }] }); nodes.push({ name, mesh: meshes.length - 1 }); };
  for (const b of blocks) {
    const T = [], z = (q, h) => [q[0], q[1], floor(p, ...q) + h]; for (const r of b.rings) r.forEach((a, i) => { const c = r[(i + 1) % r.length]; T.push(z(a, 0), z(a, b.h), z(c, b.h), z(a, 0), z(c, b.h), z(c, 0)); });
    if (b.rings.length === 1) for (const t of ears(b.rings[0])) T.push(...t.map(i => z(b.rings[0][i], b.h))); if (T.length) mesh(b.name, T, b.known ? 0 : 1); // a block with a courtyard keeps an open top
  }
  for (const t of things) { const d = [t.b[0] - t.a[0], t.b[1] - t.a[1], t.b[2] - t.a[2]], l = Math.hypot(...d) || 1, w = .04, s = Math.abs(d[2]) > l * .7 ? [1, 0, 0] : [0, 0, 1], u = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]].map(x => x / l), v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]].map(x => x / l), c = (q, i, j) => q.map((x, k) => x + w * (i * u[k] + j * v[k])), R = [[1, 1], [-1, 1], [-1, -1], [1, -1]], T = []; R.forEach((q, i) => { const n = R[(i + 1) % 4]; T.push(c(t.a, ...q), c(t.a, ...n), c(t.b, ...n), c(t.a, ...q), c(t.b, ...n), c(t.b, ...q)); }); mesh(t.name, T, 2); }
  if (photo && pieces?.at.length) mesh('Lo que muestra la foto', pieces.at, 4, pieces.uv);
  const [R, U, F] = basis(p), D = 2, C = [p[0], p[1], p[2]], card = [[0, 0], [im.w, 0], [im.w, im.h], [0, im.h]].map(([u, v]) => { const r = ray(p, u, v, im), k = D / (r[0] * F[0] + r[1] * F[1] + r[2] * F[2]); return C.map((x, i) => x + r[i] * k); }), pic = photo && put(photo);
  if (photo) mesh('Foto, 2 m delante de la cámara', [card[0], card[3], card[2], card[0], card[2], card[1]], 3, [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]);
  nodes.push({ name: 'Cámara', camera: 0, matrix: [...X(R), 0, ...X(U), 0, ...X(F).map(x => -x), 0, ...X(C), 1] });
  const paint = (name, c, more) => ({ name, doubleSided: true, pbrMetallicRoughness: { baseColorFactor: c, metallicFactor: 0, roughnessFactor: 1 }, ...more });
  const json = { asset: { version: '2.0', generator: 'Standpoint, Investigations Lab Kit' }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, accessors: acc, bufferViews: views, buffers: [{ byteLength: size }], cameras: [{ type: 'perspective', perspective: { yfov: 2 * Math.atan(im.h / 2 / Math.exp(p[6])), aspectRatio: im.w / im.h, znear: .1 } }],
    materials: [paint('Altura según la foto', [.38, .38, .37, 1]), paint('Altura desconocida', [.2, .21, .23, 1]), paint('Medido', [1, .75, .1, 1]), photo && { name: 'Foto', doubleSided: true, alphaMode: 'BLEND', pbrMetallicRoughness: { baseColorTexture: { index: 0 }, baseColorFactor: [1, 1, 1, .6], metallicFactor: 0, roughnessFactor: 1 } }, photo && { name: 'Foto sobre la escena', doubleSided: true, pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 1 } }].filter(Boolean),
    ...(photo && { images: [{ bufferView: pic, mimeType: 'image/jpeg' }], samplers: [{ wrapS: 33071, wrapT: 33071 }], textures: [{ source: 0, sampler: 0 }] }) };
  let head = new TextEncoder().encode(JSON.stringify(json)); if (head.length % 4) { const h = new Uint8Array(head.length + 4 - head.length % 4).fill(32); h.set(head); head = h; }
  const all = new Uint8Array(28 + head.length + size), d = new DataView(all.buffer); d.setUint32(0, 0x46546c67, true); d.setUint32(4, 2, true); d.setUint32(8, all.length, true); d.setUint32(12, head.length, true); d.setUint32(16, 0x4e4f534a, true); all.set(head, 20); d.setUint32(20 + head.length, size, true); d.setUint32(24 + head.length, 0x004e4942, true);
  let o = 28 + head.length; for (const b of bin) { all.set(b, o); o += b.length; } return all;
}
