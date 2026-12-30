// The case file: one encrypted record of sources, findings and subjects that every tool in the
// kit can write to. Storage and cryptography only; case-bar.js and ../case/ are the interface.
// Classic script, so it also loads in tools with a strict script-src. It defines window.KitCase.
//
// How it is kept: IndexedDB "kit-case". Each case has a random AES-256 key, stored only wrapped by
// a key derived from the passphrase (PBKDF2, SHA-256). Every record and file part is sealed with
// AES-GCM, bound to its own id so sealed rows cannot be swapped around. While a case is open the
// key sits in this tab's sessionStorage and is handed to other open tabs of the kit on request;
// it goes when the tab closes, when the case is locked, or after IDLE_MIN minutes without use.
// What this does not protect against is written down in ../case/README.md.
(() => {
  if (globalThis.KitCase) return;
  const learn = new URLSearchParams(globalThis.location?.search).get('learn'), DB = learn == null ? 'kit-case' : `kit-learn${learn}`; // the examples in ../learn have practice cases of their own
  const ITER = 600000, IDLE_MIN = 30, PART = 4 * 1024 * 1024, MAGIC = 'KITCASE1', MIN_PASS = 12;
  const te = new TextEncoder(), td = new TextDecoder();
  const now = () => new Date().toISOString(), uid = () => crypto.randomUUID();
  const b64 = (buf) => { let s = ''; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s); };
  const unb64 = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const supported = !!(globalThis.crypto?.subtle && globalThis.indexedDB && globalThis.navigator?.locks);

  // ---------------------------------------------------------------- SHA-256
  // crypto.subtle needs the whole file in memory at once, so a long video is hashed in pieces here.
  const K = new Uint32Array(64);
  { let n = 0; for (let c = 2; n < 64; c++) { let p = true; for (let i = 2; i * i <= c; i++) if (c % i === 0) { p = false; break; } if (p) { const r = Math.cbrt(c); K[n++] = (r - Math.floor(r)) * 4294967296; } } }
  class Sha256 {
    constructor() { this.h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]); this.tail = new Uint8Array(0); this.n = 0; this.w = new Uint32Array(64); }
    blocks(u, end) {
      const w = this.w, H = this.h;
      for (let o = 0; o < end; o += 64) {
        for (let i = 0, j = o; i < 16; i++, j += 4) w[i] = u[j] << 24 | u[j + 1] << 16 | u[j + 2] << 8 | u[j + 3];
        for (let i = 16; i < 64; i++) {
          const x = w[i - 15], y = w[i - 2];
          w[i] = w[i - 16] + w[i - 7] + ((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ x >>> 3) + ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ y >>> 10);
        }
        let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
        for (let i = 0; i < 64; i++) {
          const t1 = h + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + (e & f ^ ~e & g) + K[i] + w[i] | 0;
          const t2 = ((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + (a & b ^ a & c ^ b & c) | 0;
          h = g; g = f; f = e; e = d + t1 | 0; d = c; c = b; b = a; a = t1 + t2 | 0;
        }
        H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
      }
    }
    update(u) {
      this.n += u.length;
      if (this.tail.length) { const j = new Uint8Array(this.tail.length + u.length); j.set(this.tail); j.set(u, this.tail.length); u = j; }
      const end = u.length - u.length % 64;
      this.blocks(u, end); this.tail = u.slice(end);
      return this;
    }
    hex() {
      const t = this.tail, pad = new Uint8Array((t.length < 56 ? 64 : 128)), bits = this.n * 8, dv = new DataView(pad.buffer);
      pad.set(t); pad[t.length] = 0x80;
      dv.setUint32(pad.length - 8, Math.floor(bits / 4294967296)); dv.setUint32(pad.length - 4, bits >>> 0);
      this.blocks(pad, pad.length);
      return [...this.h].map(x => x.toString(16).padStart(8, '0')).join('');
    }
  }
  const hexOf = (buf) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  async function hash(file, onPart) {
    if (file.size <= 128 * 1024 * 1024) return hexOf(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
    const s = new Sha256();
    for (let o = 0; o < file.size; o += PART) { s.update(new Uint8Array(await file.slice(o, o + PART).arrayBuffer())); onPart?.(Math.min(1, (o + PART) / file.size)); }
    return s.hex();
  }

  // ---------------------------------------------------------------- cryptography
  async function wrapKey(pass, salt, iter) {
    const raw = await crypto.subtle.importKey('raw', te.encode(pass.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  const dataKey = (raw) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  async function seal(k, aad, bytes) { const iv = crypto.getRandomValues(new Uint8Array(12)); return { iv, ct: await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(aad) }, k, bytes) }; }
  const unseal = (k, aad, r) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: r.iv, additionalData: te.encode(aad) }, k, r.ct);
  async function lockBox(id, raw, pass) {
    if (pass.length < MIN_PASS) throw new Error(`Usa una frase de contraseña de al menos ${MIN_PASS} caracteres.`);
    const salt = crypto.getRandomValues(new Uint8Array(16)), w = await seal(await wrapKey(pass, salt, ITER), `key|${id}`, raw);
    return { salt: b64(salt), iter: ITER, iv: b64(w.iv), key: b64(w.ct) };
  }
  async function openBox(id, box, pass) {
    if (!(box?.iter >= 100000 && box.iter <= 10000000)) throw new Error('Este archivo de caso está dañado.');
    try { return new Uint8Array(await unseal(await wrapKey(pass, unb64(box.salt), box.iter), `key|${id}`, { iv: unb64(box.iv), ct: unb64(box.key) })); }
    catch { throw new Error('Esa frase de contraseña no abre este caso.'); }
  }

  // ---------------------------------------------------------------- database
  // Rows are keyed "case|record|stamp", so a tab can see what changed by reading keys alone.
  let dbP = null;
  const open = () => dbP ||= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('cases', { keyPath: 'id' }); r.result.createObjectStore('rows'); r.result.createObjectStore('parts'); };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbP = null; }; res(r.result); };
    r.onerror = () => { dbP = null; rej(r.error); };
  });
  async function tx(stores, mode, fn) {
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction(stores, mode); let out;
      t.oncomplete = () => res(out instanceof IDBRequest ? out.result : out); t.onerror = t.onabort = () => rej(t.error || new Error('El navegador se negó a guardar.'));
      out = fn(n => t.objectStore(n));
    });
  }
  const under = (p) => IDBKeyRange.bound(p + '|', p + '|\uffff');

  // ---------------------------------------------------------------- the open case
  let cur = null;                    // { id, label, box, key, raw }
  let recs = new Map(), stamps = new Map(); // record id -> record / row key
  const listeners = new Set();
  const emit = () => listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } });
  const chan = globalThis.document && globalThis.BroadcastChannel ? new BroadcastChannel(DB) : null;
  const S = { get: () => { try { return JSON.parse(sessionStorage.getItem(DB)); } catch { return null; } }, set: (v) => { try { v ? sessionStorage.setItem(DB, JSON.stringify(v)) : sessionStorage.removeItem(DB); } catch {} } };
  const seen = () => { try { return +localStorage.getItem(`${DB}-used`) || 0; } catch { return Date.now(); } };
  let touched = 0;
  const touch = () => { const t = Date.now(); if (cur && t - touched > 10000) { touched = t; try { localStorage.setItem(`${DB}-used`, t); } catch {} } };
  const idle = () => Date.now() - seen() > IDLE_MIN * 60000;

  let syncing = Promise.resolve();
  const sync = () => syncing = syncing.catch(() => {}).then(async () => {
    if (!cur) return;
    const c = cur, keys = await tx(['rows'], 'readonly', s => s('rows').getAllKeys(under(c.id))), alive = new Set(), fresh = [];
    for (const k of keys) { const id = k.split('|')[1]; alive.add(id); if (stamps.get(id) !== k) fresh.push([id, k]); }
    const rows = await Promise.all(fresh.map(([, k]) => tx(['rows'], 'readonly', s => s('rows').get(k))));
    for (let i = 0; i < fresh.length; i++) {
      const [id, k] = fresh[i]; if (!rows[i]) continue; // replaced meanwhile; the next change message brings it
      const r = JSON.parse(td.decode(await unseal(c.key, `${c.id}|${id}`, rows[i])));
      if (cur !== c) return;
      recs.set(id, r); stamps.set(id, k);
    }
    for (const id of [...recs.keys()]) if (!alive.has(id)) { recs.delete(id); stamps.delete(id); }
  });
  async function writeRows(list) { // inside the lock
    const c = cur, rows = await Promise.all(list.map(async r => [r, `${c.id}|${r.id}|${uid()}`, await seal(c.key, `${c.id}|${r.id}`, te.encode(JSON.stringify(r)))]));
    await tx(['rows'], 'readwrite', s => { for (const [r, k, row] of rows) { const old = stamps.get(r.id); if (old) s('rows').delete(old); s('rows').put(row, k); } });
    for (const [r, k] of rows) { recs.set(r.id, r); stamps.set(r.id, k); }
  }
  const locked = () => new Error('El caso está bloqueado. Ábrelo primero con su frase de contraseña.');
  const change = (fn) => navigator.locks.request(DB, async () => {
    if (!cur) throw locked();
    await sync();
    const out = await fn(); touch(); emit(); chan?.postMessage({ t: 'changed', id: cur?.id });
    return out;
  });
  const live = (type) => [...recs.values()].filter(r => r.type === type && !r.deleted).sort((a, b) => (a.n || 0) - (b.n || 0));
  const nextN = (type) => 1 + Math.max(0, ...[...recs.values()].filter(r => r.type === type).map(r => r.n || 0));

  async function setOpen(row, raw, quiet) {
    cur = { id: row.id, label: row.label, key: await dataKey(raw), raw }; recs = new Map(); stamps = new Map();
    if (!quiet) { touched = 0; touch(); }
    S.set({ id: row.id, key: b64(raw) });
    await sync(); emit();
  }
  function forget() { cur = null; recs = new Map(); stamps = new Map(); S.set(null); emit(); }

  const api = {
    supported, MIN_PASS, IDLE_MIN, hash, Sha256,
    get current() { return cur && { id: cur.id, label: cur.label }; },
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    list: () => tx(['cases'], 'readonly', s => s('cases').getAll()).then(l => l.map(({ id, label, created, saved }) => ({ id, label, created, saved })).sort((a, b) => b.created.localeCompare(a.created))),
    async create(label, pass) {
      label = label.trim(); if (!label) throw new Error('Ponle un nombre al caso.');
      const id = uid(), raw = crypto.getRandomValues(new Uint8Array(32)), row = { id, label, created: now(), box: await lockBox(id, raw, pass) };
      await tx(['cases'], 'readwrite', s => s('cases').put(row));
      navigator.storage?.persist?.().catch(() => {});
      await setOpen(row, raw); chan?.postMessage({ t: 'opened', id, key: b64(raw) });
      await change(() => writeRows([{ id: 'meta', type: 'meta', question: '', who: '', writeup: '', created: now(), updated: now() }]));
    },
    async unlock(id, pass) {
      const row = await tx(['cases'], 'readonly', s => s('cases').get(id)); if (!row) throw new Error('Este caso ya no está en este navegador.');
      const raw = await openBox(id, row.box, pass);
      await setOpen(row, raw); chan?.postMessage({ t: 'opened', id, key: b64(raw) });
    },
    lock() { forget(); chan?.postMessage({ t: 'lock' }); },
    async rename(label) { label = label.trim(); if (!label || !cur) return; const row = await tx(['cases'], 'readonly', s => s('cases').get(cur.id)); row.label = cur.label = label; await tx(['cases'], 'readwrite', s => s('cases').put(row)); emit(); chan?.postMessage({ t: 'changed', id: cur.id }); },
    async changePass(oldPass, pass) {
      if (!cur) throw locked();
      const row = await tx(['cases'], 'readonly', s => s('cases').get(cur.id)), raw = await openBox(cur.id, row.box, oldPass);
      row.box = await lockBox(cur.id, raw, pass); await tx(['cases'], 'readwrite', s => s('cases').put(row));
    },
    async destroy(id) {
      await tx(['cases', 'rows', 'parts'], 'readwrite', s => { s('cases').delete(id); s('rows').delete(under(id)); s('parts').delete(under(id)); });
      if (cur?.id === id) api.lock(); else emit();
    },

    // records
    get: (id) => { const r = recs.get(id); return r && !r.deleted ? structuredClone(r) : null; },
    all: (type) => live(type).map(r => structuredClone(r)),
    meta: () => structuredClone(recs.get('meta') || { id: 'meta', type: 'meta', question: '', who: '', writeup: '' }),
    // Change one record through a function, on its newest version, so two tabs do not overwrite each other.
    edit: (id, fn) => change(async () => { const r = structuredClone(recs.get(id)); if (!r || r.deleted) return null; fn(r); r.updated = now(); await writeRows([r]); return r; }),
    add: (type, props) => change(async () => { const r = { ...props, id: uid(), type, n: nextN(type), created: now(), updated: now() }; await writeRows([r]); return structuredClone(r); }),
    // A removed record leaves an empty marker, so a merge with a colleague's copy does not bring it back.
    remove: (id) => change(async () => {
      const r = recs.get(id); if (!r) return; const t = now(), out = [{ id, type: r.type, n: r.n, deleted: true, updated: t }];
      if (r.type === 'source') { if (r.copy) await tx(['parts'], 'readwrite', s => s('parts').delete(under(`${cur.id}|${r.copy}`))); for (const f of live('finding')) if (f.source === id) out.push({ ...f, source: null, updated: t }); }
      if (r.type === 'subject') for (const f of live('finding')) if (f.subjects?.includes(id)) out.push({ ...f, subjects: f.subjects.filter(x => x !== id), updated: t });
      await writeRows(out);
    }),
    // A source is known by the hash of its file, or by its address when there is no file. A link that was saved before gets the file that was later made of it.
    async source(s, onPart) {
      if (s.id) return api.get(s.id);
      const sha256 = s.sha256 || (s.file ? await hash(s.file, onPart) : null), f = s.file;
      return change(async () => {
        const all = live('source'), same = all.filter(x => x.name === s.name); // a name alone is only good enough when it can mean one source
        const had = sha256 ? all.find(x => x.sha256 === sha256) : s.url ? all.find(x => x.url === s.url) : same.length === 1 ? same[0] : same.find(x => !x.sha256 && !x.url);
        if (had) return structuredClone(had);
        const was = sha256 && s.url && all.find(x => x.url === s.url && !x.sha256) || null;
        const r = { id: uid(), type: 'source', n: was?.n ?? nextN('source'), created: now(), copy: null, ...was, kind: sha256 ? 'file' : s.url ? 'link' : 'other', name: was && was.name !== was.url && was.name || s.name || f?.name || s.url || 'Fuente sin nombre', url: s.url || '', sha256, size: s.size ?? f?.size ?? null, mime: s.mime ?? f?.type ?? '', modified: s.modified || (f?.lastModified ? new Date(f.lastModified).toISOString() : null), collected: s.collected || was?.collected || null, collector: s.collector || was?.collector || '', how: [was?.how, s.how].filter(Boolean).join(' '), note: [was?.note, s.note].filter(Boolean).join(' '), updated: now() };
        await writeRows([r]); return structuredClone(r);
      });
    },
    // Findings saved twice from the same tool update the first copy. What a person wrote or decided stays.
    findings: (drafts, common = {}) => change(async () => {
      const t = now(), known = new Map(live('finding').filter(f => f.key).map(f => [f.key, f])), out = []; let n = nextN('finding'), added = 0;
      for (const d of drafts) {
        const had = d.key && known.get(d.key), subs = [...new Set([...(had?.subjects || []), ...(d.subjects || []), ...(common.subjects || [])])];
        if (had) { out.push({ ...had, ...Object.fromEntries(['at', 'place', 'when', 'thumb', 'made', 'data', 'link'].filter(k => d[k] != null).map(k => [k, d[k]])), text: had.edited ? had.text : d.text ?? had.text, title: had.edited ? had.title : d.title || had.title, source: had.source || d.source || null, subjects: subs, updated: t }); continue; }
        added++;
        const status = d.status === 'checked' && d.how || d.status === 'dismissed' ? d.status : 'lead';
        out.push({ id: uid(), type: 'finding', n: n++, key: d.key || null, kind: d.kind || 'note', title: d.title || 'Hallazgo sin título', text: d.text || '', note: d.note || common.note || '', tool: d.tool || '', made: d.made || null, source: d.source || null, at: d.at || null, place: d.place || null, when: d.when || null, link: d.link || '', thumb: d.thumb || null, data: d.data || null, subjects: subs, status, how: d.how || '', history: [{ at: t, status, how: d.how || '', who: common.who || '' }], created: t, updated: t });
      }
      await writeRows(out); return { added, updated: out.length - added, ids: out.map(f => f.id) };
    }),
    setStatus: (id, status, how, who) => api.edit(id, f => { f.status = status; f.how = how; (f.history ||= []).push({ at: now(), status, how, who }); }),

    // copies of source files
    async keep(sourceId, file, onPart) {
      const c = cur; if (!c) throw locked();
      const src = api.get(sourceId); if (!src || src.copy) return src;
      if (src.sha256 && await hash(file, p => onPart?.(p / 2)) !== src.sha256) throw new Error('No es el mismo archivo: su SHA-256 es distinto.');
      const fid = uid();
      try {
        for (let i = 0, o = 0; o < file.size || i === 0; i++, o += PART) {
          const row = await seal(c.key, `${c.id}|${fid}|${i}`, await file.slice(o, o + PART).arrayBuffer());
          await tx(['parts'], 'readwrite', s => s('parts').put(row, `${c.id}|${fid}|${String(i).padStart(6, '0')}`));
          onPart?.(0.5 + Math.min(1, (o + PART) / (file.size || 1)) / 2);
        }
      } catch (e) { await tx(['parts'], 'readwrite', s => s('parts').delete(under(`${c.id}|${fid}`))).catch(() => {}); throw /quota/i.test(e?.name + e?.message) ? new Error('A este navegador no le queda espacio para una copia de este archivo.') : e; }
      return api.edit(sourceId, s => { s.copy = fid; s.size = file.size; });
    },
    async file(src) {
      if (!src?.copy || !cur) return null;
      const c = cur, keys = await tx(['parts'], 'readonly', s => s('parts').getAllKeys(under(`${c.id}|${src.copy}`))), out = [];
      for (const k of keys) { const i = +k.split('|')[2]; out.push(new Blob([await unseal(c.key, `${c.id}|${src.copy}|${i}`, await tx(['parts'], 'readonly', s => s('parts').get(k)))])); }
      const f = new File(out, src.name.replace(/^.*[\\/]/, ''), { type: src.mime || '' });
      if (src.size != null && f.size !== src.size) throw new Error('La copia guardada en el caso está incompleta.');
      return f;
    },
    drop: (sourceId) => change(async () => { const s = recs.get(sourceId); if (!s?.copy) return; await tx(['parts'], 'readwrite', st => st('parts').delete(under(`${cur.id}|${s.copy}`))); await writeRows([{ ...s, copy: null, updated: now() }]); }),

    // One file with the whole case, still sealed with the same passphrase: magic, header length, header, then the sealed bytes.
    async exportFile() {
      const c = cur; if (!c) throw locked();
      await sync();
      const row = await tx(['cases'], 'readonly', s => s('cases').get(c.id)), idx = [], blobs = [];
      for (const store of ['rows', 'parts']) for (const k of await tx([store], 'readonly', s => s(store).getAllKeys(under(c.id)))) {
        const r = await tx([store], 'readonly', s => s(store).get(k)); if (!r) continue;
        idx.push([store, k, b64(r.iv), r.ct.byteLength]); blobs.push(new Blob([r.ct]));
      }
      const head = te.encode(JSON.stringify({ format: 1, id: c.id, label: row.label, created: row.created, box: row.box, exported: now(), rows: idx })), len = new Uint8Array(4);
      new DataView(len.buffer).setUint32(0, head.length);
      row.saved = now(); await tx(['cases'], 'readwrite', s => s('cases').put(row));
      return new File([te.encode(MAGIC), len, head, ...blobs], `${c.label.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'case'}-${now().slice(0, 10)}.kitcase`, { type: 'application/octet-stream' });
    },
    async peek(file) {
      const bad = () => new Error('Este no es un archivo de caso creado con este kit, o está dañado.');
      const h = new Uint8Array(await file.slice(0, 12).arrayBuffer()); if (h.length < 12 || td.decode(h.slice(0, 8)) !== MAGIC) throw bad();
      const n = new DataView(h.buffer).getUint32(8); if (12 + n > file.size) throw bad();
      let head; try { head = JSON.parse(await file.slice(12, 12 + n).text()); } catch { throw bad(); }
      if (head.format !== 1 || !/^[0-9a-f-]{36}$/.test(head.id) || !Array.isArray(head.rows)) throw bad();
      let o = 12 + n;
      const rows = head.rows.map(([store, k, iv, len]) => { if (!['rows', 'parts'].includes(store) || !String(k).startsWith(head.id + '|') || !(len >= 0)) throw bad(); const r = { store, k, iv, from: o, len }; o += len; return r; });
      if (o !== file.size) throw bad();
      return { id: head.id, label: String(head.label), created: String(head.created), box: head.box, exported: head.exported, rows };
    },
    // Opens a case file. When the same case is already here the two are merged: the newer version of each
    // record wins, and an older write-up is kept beside the new one rather than thrown away.
    async importFile(file, pass) {
      const h = await api.peek(file), raw = await openBox(h.id, h.box, pass), key = await dataKey(raw);
      const read = async (r) => ({ iv: unb64(r.iv), ct: await file.slice(r.from, r.from + r.len).arrayBuffer() });
      const theirs = [];
      for (const r of h.rows.filter(r => r.store === 'rows')) { const id = r.k.split('|')[1]; let rec; try { rec = JSON.parse(td.decode(await unseal(key, `${h.id}|${id}`, await read(r)))); } catch { throw new Error('Parte de este archivo de caso está dañada, así que no se abrió nada.'); } if (rec.id !== id) throw new Error('Parte de este archivo de caso está dañada, así que no se abrió nada.'); theirs.push(rec); }
      const here = await tx(['cases'], 'readonly', s => s('cases').get(h.id));
      const parts = h.rows.filter(r => r.store === 'parts');
      if (!here) await tx(['cases'], 'readwrite', s => s('cases').put({ id: h.id, label: h.label, created: h.created, box: h.box, saved: h.exported }));
      await setOpen(here || h, raw); chan?.postMessage({ t: 'opened', id: h.id, key: b64(raw) });
      const res = await change(async () => {
        const out = mergeRecords([...recs.values()], theirs);
        // Copies first, so no record ever points at a file that is not there.
        const wanted = new Set([...recs.values(), ...out.write].filter(r => r.copy).map(r => r.copy));
        for (const r of parts) if (wanted.has(r.k.split('|')[1])) { const row = await read(r); await tx(['parts'], 'readwrite', s => s('parts').put(row, r.k)); }
        if (out.write.length) await writeRows(out.write);
        return out;
      });
      return { id: h.id, merged: !!here, added: res.added, updated: res.updated, renumbered: res.renumbered };
    },
    mergeRecords
  };

  function mergeRecords(mine, theirs) {
    const have = new Map(mine.map(r => [r.id, r])), write = [], renumbered = []; let added = 0, updated = 0;
    const used = {}; for (const r of mine) (used[r.type] ||= new Set()).add(r.n);
    for (const t of theirs) {
      const m = have.get(t.id);
      if (m && m.updated >= t.updated) {
        if (t.id === 'meta' && t.writeup && t.writeup !== m.writeup && !(m.older || []).some(o => o.text === t.writeup)) write.push({ ...m, older: [...(m.older || []), { at: t.updated, text: t.writeup }] });
        continue;
      }
      const r = { ...t };
      if (t.id === 'meta' && m?.writeup && m.writeup !== t.writeup) r.older = [...(t.older || []), { at: m.updated, text: m.writeup }];
      // A copy of the file kept on one side only is still a copy.
      if (m?.copy && !r.copy && !r.deleted) r.copy = m.copy;
      if (!m && r.n && used[r.type]?.has(r.n)) { const from = r.n; r.n = 1 + Math.max(...used[r.type], ...theirs.filter(x => x.type === r.type).map(x => x.n || 0)); r.updated = new Date().toISOString(); renumbered.push([r.type, from, r.n]); }
      if (r.n) (used[r.type] ||= new Set()).add(r.n);
      if (!r.deleted) m ? updated++ : t.id !== 'meta' && added++;
      write.push(r);
    }
    return { write, added, updated, renumbered };
  }

  if (chan) chan.onmessage = async ({ data: m }) => {
    if (m.t === 'lock') { if (cur) forget(); }
    else if (m.t === 'ask') { if (cur) chan.postMessage({ t: 'answer', id: cur.id, key: b64(cur.raw) }); }
    else if (m.t === 'opened' || m.t === 'answer') { if (m.t === 'answer' && cur || cur?.id === m.id) return; await take(m); }
    else if (m.t === 'changed' && cur?.id === m.id) { const row = await tx(['cases'], 'readonly', s => s('cases').get(m.id)); if (row && cur) cur.label = row.label; await sync(); emit(); }
  };
  async function take({ id, key }) {
    const row = await tx(['cases'], 'readonly', s => s('cases').get(id)).catch(() => null);
    if (!row) return S.set(null);
    try { await setOpen(row, unb64(key), true); } catch { forget(); }
  }
  // Reopen what this tab had open, or ask the kit's other tabs.
  api.ready = (async () => {
    if (!supported) return;
    const s = S.get();
    if (s && !idle()) return take(s);
    S.set(null);
    if (chan && !idle()) { chan.postMessage({ t: 'ask' }); await new Promise(r => { const t = setTimeout(r, 250), off = api.on(() => { if (cur) { clearTimeout(t); off(); r(); } }); }); }
  })().catch(e => console.warn('The case could not be reopened:', e));
  if (globalThis.document) {
    for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, touch, { capture: true, passive: true });
    setInterval(() => { if (cur && idle()) api.lock(); }, 30000);
  }
  globalThis.KitCase = api;
})();
