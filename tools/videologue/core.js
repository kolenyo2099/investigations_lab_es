// The parts of Videologue that need no page and no model, so tests/core.test.mjs can check them.

export const iou = (a, b) => {
  const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  if (w <= 0 || h <= 0) return 0;
  const i = w * h;
  return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i);
};

// Keep the best of overlapping boxes that share a group, so one van is not also a car.
export function nms(dets, limit) {
  const kept = [];
  for (const d of [...dets].sort((a, b) => b.score - a.score))
    if (!kept.some(k => k.group === d.group && iou(k.box, d.box) > limit)) kept.push(d);
  return kept;
}

// Follows boxes from one sampled frame to the next by overlap. A track that is not seen for
// `patience` seconds is closed. ponytail: greedy matching on overlap only, so fast movers break
// into several tracks and are rejoined by looks later; add motion prediction if that is too weak.
export class Tracker {
  constructor(patience, minIou = 0.25) { this.patience = patience; this.minIou = minIou; this.open = []; }
  // Returns { hits: [[track, det]], closed: [track] }.
  update(dets, t) {
    const closed = this.open.filter(k => t - k.t1 > this.patience);
    this.open = this.open.filter(k => t - k.t1 <= this.patience);
    const pairs = [];
    for (const d of dets) for (const k of this.open) if (k.group === d.group) { const s = iou(k.box, d.box); if (s >= this.minIou) pairs.push([s, k, d]); }
    pairs.sort((a, b) => b[0] - a[0]);
    const used = new Set(), hits = [];
    for (const [, k, d] of pairs) if (!used.has(k) && !used.has(d)) { used.add(k).add(d); hits.push([k, d]); }
    for (const d of dets) if (!used.has(d)) { const k = { group: d.group, t0: t, n: 0 }; this.open.push(k); hits.push([k, d]); }
    for (const [k, d] of hits) { k.box = d.box; k.t1 = t; k.n++; }
    return { hits, closed };
  }
  finish() { const c = this.open; this.open = []; return c; }
}

// Whether two small RGBA copies of successive pictures differ enough to be a cut. A wrong yes only
// splits a track, which can be joined again by looks; a wrong no would hide one thing behind another.
export function isCut(a, b, limit = 28) { let s = 0; for (let i = 0; i < a.length; i++) if (i % 4 < 3) s += Math.abs(a[i] - b[i]); return s / (a.length * .75) > limit; }

export const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

// ---- Entries. A thing is one entry in the catalogue; `seen` lists its appearances. Each appearance
// keeps its own pictures, box and look, so entries can be merged and split again without a loss.
export const quality = (score, b) => (score ?? 1) * Math.sqrt(Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]));
export const bestSeen = (thing) => thing.seen.reduce((a, s) => s.crop && (!a || s.q > a.q) ? s : a, null);
// The entry shows its best appearance. It stays a lead if any part of it came from an unvalidated detector.
export function refresh(thing) {
  const { label, model, score, t, box, vec, crop, frame, hand, group } = bestSeen(thing);
  return Object.assign(thing, { label, model, score, t, box, vec, crop, frame, group, hand: !!hand, lead: thing.seen.some(s => s.lead) });
}
// Entries saved before appearances kept their own pictures: only the best one can be given its pictures back.
export function upgrade(thing) {
  if (thing.seen.some(s => s.crop)) return thing;
  const s = thing.seen.find(s => s.t0 <= thing.t && thing.t <= s.t1) || thing.seen[0], { group, label, model, score, t, box, vec, crop, frame, lead } = thing;
  Object.assign(s, { group, label, model, score, t, box, vec, crop, frame, lead: !!lead, q: quality(score, box), path: [[t, ...box]] });
  return thing;
}
export const overlap = (a, b) => a.t0 <= b.t1 && b.t0 <= a.t1;
// Puts every appearance into the first entry. The marks survive only if they all agree.
export function mergeThings([keep, ...rest]) {
  const all = [keep, ...rest];
  keep.status = all.every(t => t.status === keep.status) ? keep.status : 'unchecked';
  keep.own = all.map(t => t.own).find(Boolean) || '';
  keep.subjectId = all.map(t => t.subjectId).find(Boolean) || null;
  keep.seen = all.flatMap(t => t.seen).sort((a, b) => a.t0 - b.t0);
  return refresh(keep);
}
export const canSplit = (thing, i) => !!thing.seen[i]?.crop && thing.seen.some((s, j) => j !== i && s.crop);
// Takes one appearance out and returns it as an entry of its own, which nobody has checked yet.
export function splitOff(thing, i, id) {
  const [s] = thing.seen.splice(i, 1);
  refresh(thing);
  return refresh({ id, videoId: thing.videoId, status: 'unchecked', own: '', subjectId: null, seen: [s] });
}

// Whether two appearances from separate searches of one video are the same detection: same kind, and in
// the same place for at least half of the moments both searches looked at. A path is [[t, x0, y0, x1, y1]].
export function samePath(a, b, tol) {
  let met = 0, near = 0;
  if (a.group !== b.group || !a.path?.length || !b.path?.length) return 0;
  for (const p of a.path) {
    let q = null, d = tol + 1e-6;
    for (const o of b.path) if (Math.abs(o[0] - p[0]) <= d) { d = Math.abs(o[0] - p[0]); q = o; }
    if (q) { met++; if (iou(p.slice(1), q.slice(1)) > 0.5) near++; }
  }
  return met && near * 2 >= met ? near : 0;
}
// Compares what a repeat search found with what the catalogue holds. An appearance already known only
// lengthens the known one; the rest is returned as new entries. Nothing a person did is changed.
export function reconcile(found, known, tol) {
  const fresh = [], touched = new Set(), old = known.flatMap(t => t.seen.map(s => [t, s])); let again = 0;
  for (const f of found) {
    f.seen = f.seen.filter(s => {
      let top = 0, hit = null;
      for (const o of old) { const n = samePath(s, o[1], tol); if (n > top) { top = n; hit = o; } }
      if (!hit) return true;
      const [t, o] = hit, times = new Set(o.path.map(p => p[0]));
      again++;
      const more = s.path.filter(p => !times.has(p[0]));
      if (more.length) { o.path = [...o.path, ...more].sort((a, b) => a[0] - b[0]); o.n += more.length; o.t0 = Math.min(o.t0, s.t0); o.t1 = Math.max(o.t1, s.t1); touched.add(t); }
      return false;
    });
    if (f.seen.length) fresh.push(refresh(f));
  }
  return { fresh, touched: [...touched], again };
}
// The moments when two sets of entries are on screen in the same video at the same time.
export function together(as, bs) {
  const out = [];
  for (const a of as) for (const b of bs) if (a.videoId === b.videoId) for (const x of a.seen) for (const y of b.seen)
    if (overlap(x, y)) out.push({ videoId: a.videoId, t0: Math.max(x.t0, y.t0), t1: Math.min(x.t1, y.t1) });
  return out.sort((x, y) => x.t0 - y.t0);
}

// YuNet's raw outputs to boxes, after OpenCV's face_detect.cpp. `x0`, `y0` and `scale` say which
// part of the frame the 640 px input showed.
export function decodeYunet(out, threshold, { x0 = 0, y0 = 0, scale = 1 } = {}) {
  const dets = [], clamp = (v) => Math.min(1, Math.max(0, v));
  for (const s of [8, 16, 32]) {
    const cols = 640 / s, cls = out[`cls_${s}`].data, obj = out[`obj_${s}`].data, bb = out[`bbox_${s}`].data;
    for (let i = 0; i < cls.length; i++) {
      const score = Math.sqrt(clamp(cls[i]) * clamp(obj[i]));
      if (score < threshold) continue;
      const cx = (i % cols + bb[i * 4]) * s, cy = (Math.floor(i / cols) + bb[i * 4 + 1]) * s;
      const w = Math.exp(bb[i * 4 + 2]) * s, h = Math.exp(bb[i * 4 + 3]) * s;
      dets.push({ group: 'face', score, box: [x0 + (cx - w / 2) / scale, y0 + (cy - h / 2) / scale, x0 + (cx + w / 2) / scale, y0 + (cy + h / 2) / scale] });
    }
  }
  return dets;
}

// 83.4 -> "0:01:23.400". Whole milliseconds first, so 59.9996 becomes 0:01:00.000.
export function timecode(sec) {
  const ms = Math.max(0, Math.round(sec * 1000)), p = (n, w = 2) => String(n).padStart(w, '0');
  return `${Math.floor(ms / 3600000)}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}.${p(ms % 1000, 3)}`;
}

export const safeName = (s, max = 60) => (String(s).normalize('NFC').replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, max)) || 'untitled';

// Quotes every cell, and stops a spreadsheet from running a cell that starts like a formula.
export const csv = (rows) => '\uFEFF' + rows.map(r => r.map(c => {
  let s = String(c ?? ''); if (typeof c !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}).join(',')).join('\r\n') + '\r\n';

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = (b) => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };

// A ZIP without compression: the pictures inside are JPEG and PNG and would not shrink.
// ponytail: plain ZIP, so 4 GB and 65,535 files at most; needs ZIP64 beyond that.
export function zip(files, date = new Date()) {
  const enc = new TextEncoder(), parts = [], dir = []; let at = 0;
  const dt = ((date.getFullYear() - 1980) << 25 | (date.getMonth() + 1) << 21 | date.getDate() << 16 | date.getHours() << 11 | date.getMinutes() << 5 | date.getSeconds() >> 1) >>> 0;
  const rec = (sig, fields) => { const b = new DataView(new ArrayBuffer(4 + fields.reduce((a, [w]) => a + w, 0))); b.setUint32(0, sig, true); let o = 4; for (const [w, v] of fields) { w === 2 ? b.setUint16(o, v, true) : b.setUint32(o, v, true); o += w; } return new Uint8Array(b.buffer); };
  for (const [name, data] of files) {
    const n = enc.encode(name), d = typeof data === 'string' ? enc.encode(data) : data;
    const common = [[2, 20], [2, 0x800], [2, 0], [4, dt], [4, crc32(d)], [4, d.length], [4, d.length], [2, n.length], [2, 0]];
    parts.push(rec(0x04034b50, common), n, d);
    dir.push(rec(0x02014b50, [[2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), n);
    at += 30 + n.length + d.length;
  }
  const size = dir.reduce((a, b) => a + b.length, 0);
  if (at + size > 0xFFFFFFFF || files.length > 65535) throw new Error('Esta colección es demasiado grande para un solo archivo ZIP. Divídela en colecciones más pequeñas.');
  return [...parts, ...dir, rec(0x06054b50, [[2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0]])];
}

// Which detector labels (Objects365 names) go in which group of things to look for.
export const GROUPS = {
  people: ['Personas', 'Person'],
  vehicles: ['Vehículos, embarcaciones y aeronaves', 'Car|SUV|Van|Sports Car|Pickup Truck|Truck|Heavy Truck|Bus|Motorcycle|Bicycle|Scooter|Tricycle|Rickshaw|Fire Truck|Ambulance|Machinery Vehicle|Crane|Train|Carriage|Boat|Ship|Sailboat|Airplane|Helicopter|Hot-air balloon'],
  street: ['Banderas, señales y mobiliario urbano', 'Flag|Traffic Sign|Stop Sign|Speed Limit Sign|Crosswalk Sign|Traffic Light|Traffic cone|Street Lights|Surveillance Camera|Tent|Awning|Barrel/bucket|Fire Hydrant'],
  carried: ['Cosas que la gente lleva o viste', 'Backpack|Handbag/Satchel|Luggage|Briefcase|Storage box|Helmet|Mask|Hat|Glasses|Boots|Gloves|Camera|Cell Phone|Tablet|Laptop|Megaphone|Microphone|Binoculars|Tripod|Knife|Hammer|Shovel|Baseball Bat|Chainsaw|Ladder|Fire Extinguisher|Wheelchair|Stroller|Umbrella|Medal|Lighter'],
  animals: ['Animales', 'Dog|Cat|Horse|Cow|Sheep|Donkey|Camel|Pig|Chicken|Goose|Duck|Pigeon|Wild Bird|Parrot|Elephant|Bear|Zebra|Giraffe|Lion|Monkey|Deer|Yak|Rabbit|Antelope'],
};
const LABEL_GROUP = new Map(Object.entries(GROUPS).flatMap(([g, [, l]]) => l.split('|').map(x => [x, g])));
// Guns are never an ordinary thing: they are reported only as leads, and only when asked for.
export const groupOf = (label) => label === 'Gun' ? 'gun' : LABEL_GROUP.get(label) || 'other';
