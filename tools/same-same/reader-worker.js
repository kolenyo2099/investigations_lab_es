// Reads files piece by piece, turns sound and pictures into traces, and compares traces. Nothing leaves the device.
import { Input, BlobSource, ALL_FORMATS, AudioSampleSink, VideoSampleSink, CanvasSink } from './vendor/mediabunny.min.mjs';
import { Listener, match, follow, matchPictures, RATE, PIC_FPS } from './engine.js';
import { readExif } from '../case/core.js';
import { readMoov, readPlace } from './boxes.js';

const files = new Map(); // id -> { file, input, v, a, dur, sound, change }
let stopped = false;
const jobs = {
  async open({ id, file }) {
    if (/^image\//.test(file.type) || /\.(jpe?g|png|webp|avif|gif|bmp)$/i.test(file.name)) {
      const bm = await createImageBitmap(file), f = { kind: 'photo', w: bm.width, h: bm.height, says: {} }; bm.close(); files.set(id, { file });
      const x = readExif(await file.slice(0, 1 << 20).arrayBuffer()); if (x) f.says = { when: x.taken, device: x.camera, place: x.place }; return f;
    }
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS }), v = await input.getPrimaryVideoTrack(), a = await input.getPrimaryAudioTrack();
    if (!v && !a) throw new Error('No contiene imágenes ni sonido.');
    const dur = await input.computeDuration(), rec = { file, input, v, a, dur }, f = { kind: v ? 'video' : 'sound', dur, kbps: Math.round(file.size * 8 / dur / 1000), says: {}, sound: !!a, problems: [] }; files.set(id, rec);
    if (v) { f.w = v.displayWidth; f.h = v.displayHeight; f.codec = v.codec || 'desconocido'; f.fps = (await v.computePacketStats(120)).averagePacketRate; if (!await v.canDecode()) { f.problems.push(`Este navegador no puede leer sus imágenes (${f.codec}).`); rec.v = null; f.blind = true; } }
    if (a) f.ears = a.codec || 'desconocido';
    if (a && !await a.canDecode()) { f.problems.push(`Este navegador no puede leer su sonido (${a.codec || 'desconocido'}).`); rec.a = null; f.sound = false; }
    const raw = (await input.getMetadataTags().catch(() => ({}))).raw || {}, get = (k) => typeof raw[k] === 'string' ? raw[k].trim() : '', moov = await readMoov(file).catch(() => null);
    f.says = { when: get('com.apple.quicktime.creationdate') || moov?.when || '', device: [get('com.apple.quicktime.make') || moov?.make, get('com.apple.quicktime.model') || moov?.model].filter(Boolean).join(' '), place: readPlace(get('com.apple.quicktime.location.ISO6709') || moov?.place || ''), program: get('com.apple.quicktime.software') || get('©too') || get('©swr') || get('ENCODER') || '' };
    return f;
  },
  async sound({ id }, tell) {
    const r = files.get(id); if (!r?.a) return false; if (r.sound !== undefined) return !!r.sound;
    const ear = new Listener(); let at = 0, last = 0; // at: samples passed on so far, on the file's own clock
    for await (const s of new AudioSampleSink(r.a).samples()) {
      if (stopped) { s.close(); throw new Error('stopped'); }
      const n = s.numberOfFrames, ch = s.numberOfChannels, q = s.sampleRate / RATE, mix = new Float32Array(n), one = new Float32Array(n);
      for (let c = 0; c < ch; c++) { s.copyTo(one, { planeIndex: c, format: 'f32-planar' }); for (let i = 0; i < n; i++) mix[i] += one[i] / ch; }
      const t0 = s.timestamp * RATE, first = Math.ceil(t0), end = Math.ceil(t0 + n / q); s.close(); if (end <= at) continue;
      if (first > at + 2) { ear.push(new Float32Array(Math.min(first - at, 3600 * RATE))); at = first; }
      const out = new Float32Array(end - at); for (let i = 0; i < out.length; i++) { const a = Math.max(0, Math.floor((at + i - t0) * q)), z = Math.min(n, Math.max(a + 1, Math.floor((at + i + 1 - t0) * q))); let v = 0; for (let k = a; k < z; k++) v += mix[k]; out[i] = z > a ? v / (z - a) : 0; }
      ear.push(out); at = end; if (at - last > 20 * RATE) { last = at; tell(at / RATE / r.dur); }
    }
    r.sound = ear.finish(); return !!r.sound;
  },
  async change({ id }, tell) {
    const r = files.get(id); if (!r?.v) return false; if (r.change) return true;
    const W = 64, H = 36, c = new OffscreenCanvas(W, H), x = c.getContext('2d', { willReadFrequently: true }), n = Math.floor(r.dur * PIC_FPS), out = new Float32Array(Math.max(1, n)); let prev = null, next = 0, i = 0, held = 0;
    const grey = (s) => { s.draw(x, 0, 0, W, H); const d = x.getImageData(0, 0, W, H).data, g = new Uint8Array(W * H); for (let k = 0; k < g.length; k++) g[k] = (d[k * 4] * 77 + d[k * 4 + 1] * 150 + d[k * 4 + 2] * 29) >> 8; return g; };
    for await (const s of new VideoSampleSink(r.v).samples()) {
      const timestamp = s.timestamp; if (stopped) { s.close(); throw new Error('stopped'); } if (timestamp * PIC_FPS < next - .001) { s.close(); continue; }
      const g = grey(s); s.close(); const t = Math.min(n - 1, Math.floor(timestamp * PIC_FPS + .001)); if (prev && t >= 0) { let s = 0; for (let k = 0; k < g.length; k++) s += Math.abs(g[k] - prev[k]); const v = Math.log(1 + s / g.length / Math.max(1, t - held)); for (let k = held + 1; k <= t; k++) out[k] = v; }
      prev = g; held = t; next = Math.floor(timestamp * PIC_FPS + .001) + 1; if (++i % 100 === 0) tell(timestamp / r.dur);
    }
    r.change = out; return true;
  },
  match({ a, b }) { const A = files.get(a).sound, B = files.get(b).sound, m = A && B && match(A, B); return m ? { offset: m.offset, strength: m.strength, alike: m.alike, segs: m.strength >= 6 ? follow(A, B, m) : null } : null; },
  pictures({ a, b }) { const A = files.get(a).change, B = files.get(b).change; return A && B ? matchPictures(A, B) : null; },
  async frames({ id, times, edge }) {
    const r = files.get(id), list = []; if (!r?.v) return list; const w = r.v.displayWidth, h = r.v.displayHeight, k = Math.min(1, edge / Math.max(w, h)), W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k)), sink = new CanvasSink(r.v, { width: W, height: H, fit: 'fill' });
    for (const t of times) { const c = await sink.getCanvas(Math.max(0, t)); list.push(c ? c.canvas.getContext('2d').getImageData(0, 0, W, H) : null); } return list;
  },
  async photo({ id, edge }) { const bm = await createImageBitmap(files.get(id).file), k = Math.min(1, edge / Math.max(bm.width, bm.height)), c = new OffscreenCanvas(Math.round(bm.width * k), Math.round(bm.height * k)), x = c.getContext('2d'); x.drawImage(bm, 0, 0, c.width, c.height); bm.close(); return [x.getImageData(0, 0, c.width, c.height)]; },
  forget({ id }) { files.get(id)?.input?.dispose?.(); files.delete(id); return true; },
  go() { stopped = false; return true; }
};
onmessage = async ({ data }) => {
  if (data.type === 'stop') { stopped = true; return; }
  try { const out = await jobs[data.type](data, (p) => postMessage({ n: data.n, part: Math.min(1, p) })); postMessage({ n: data.n, out }, Array.isArray(out) ? out.filter(Boolean).map(x => x.data.buffer) : []); }
  catch (e) { postMessage({ n: data.n, error: e.message || String(e) }); }
};
