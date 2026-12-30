// Everything Keepsake does without its page: the bookmark, the copy it receives, the ZIP file, the time stamps, the
// report and the check of an archive. Only facts() and viewable() need a browser; the rest is tested in Node.
import { esc, safeUrl } from '../case/core.js';
export { esc, safeUrl };

export const hex = (b) => [...new Uint8Array(b)].map(n => n.toString(16).padStart(2, '0')).join('');
export const stamp = (t) => `${new Date(t).toISOString().slice(0, 19).replace('T', ' ')} UTC`;
const dec = (x) => x.toLocaleString('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const size = (b) => b >= 1e9 ? `${dec(b / 1e9)} GB` : b >= 1e6 ? `${dec(b / 1e6)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`;
export const count = (n, one, many = one + 's') => `${n.toLocaleString('es')} ${n === 1 ? one : many}`;

// ---------------------------------------------------------------- the button, as the address of a bookmark
export const bookmark = (code, tool) => 'javascript:' + code.split('\n').filter(l => !/^\s*\/\//.test(l)).map(l => l.trim()).join('\n').replace('__TOOL__', tool).replace(/[%\n\r\t#]|[^\x20-\x7e]/g, encodeURIComponent);

// ---------------------------------------------------------------- the copy that the button hands over
// 'KEEPSAKE', the length of the description, the description, then the files one after another. It comes from someone
// else's web page, so nothing in it is taken on trust.
const NAME = /^(?:(?:dom|source|scrolled|frame-\d{1,4})\.html|text\.txt|screenshot-\d{1,3}\.png|files\/[a-z0-9-]{1,40}\.[a-z0-9]{2,5})$/;
export async function readPack(blob) {
  const bad = (why) => new Error(`Esta copia no se puede abrir porque ${why}.`), head = new DataView(await blob.slice(0, 12).arrayBuffer());
  if (head.byteLength < 12 || new TextDecoder().decode(new Uint8Array(head.buffer, 0, 8)) !== 'KEEPSAKE') throw bad('no la creó el botón de Keepsake');
  const n = head.getUint32(8, true), files = new Map(); let info, at = 12 + n;
  try { info = JSON.parse(await blob.slice(12, at).text()); } catch { throw bad('está dañada o incompleta'); }
  if (info?.format !== 'keepsake' || info.version !== 1) throw bad('se hizo con otra versión del botón. Pon el botón nuevo en la barra de marcadores');
  if (!safeUrl(info.url) && !/^file:/.test(info.url)) throw bad('no dice de qué página es copia');
  info.gone ??= []; info.lists ??= [];
  for (const k of ['files', 'gone', 'lists', 'list', 'shots', 'frames', 'recorded', 'notes', 'outside', 'styles', 'asked']) if (!Array.isArray(info[k])) throw bad('su descripción está incompleta');
  if (!info.lists.every(l => Array.isArray(l?.way) && Array.isArray(l.order)) || !info.gone.every(Array.isArray)) throw bad('su descripción está incompleta');
  if (![info.started, info.ended].every(t => !Number.isNaN(Date.parse(t)))) throw bad('no dice cuándo se hizo');
  for (const f of info.files) {
    if (!NAME.test(f?.name) || files.has(f.name) || !Number.isSafeInteger(f.size) || f.size < 0) throw bad('su lista de archivos no es correcta');
    files.set(f.name, blob.slice(at, at += f.size, String(f.type || '')));
  }
  if (at !== blob.size) throw bad('le falta una parte');
  return { info, files };
}

// ---------------------------------------------------------------- ZIP
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
async function crc32(blob) { let c = ~0; for (let o = 0; o < blob.size; o += 4e6) { const b = new Uint8Array(await blob.slice(o, o + 4e6).arrayBuffer()); for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); } return ~c >>> 0; }

// Without compression, because pictures and video do not shrink. The files stay on disk, so a long video is no trouble.
// ponytail: plain ZIP, so 4 GB and 65,535 files at most; needs ZIP64 beyond that.
export async function zip(entries, date = new Date()) {
  const te = new TextEncoder(), parts = [], dir = []; let at = 0;
  const dt = ((date.getFullYear() - 1980) << 25 | (date.getMonth() + 1) << 21 | date.getDate() << 16 | date.getHours() << 11 | date.getMinutes() << 5 | date.getSeconds() >> 1) >>> 0;
  const rec = (sig, fields) => { const b = new DataView(new ArrayBuffer(4 + fields.reduce((a, [w]) => a + w, 0))); b.setUint32(0, sig, true); let o = 4; for (const [w, v] of fields) { w === 2 ? b.setUint16(o, v, true) : b.setUint32(o, v, true); o += w; } return new Uint8Array(b.buffer); };
  if (entries.length > 65535 || entries.reduce((a, [, b]) => a + b.size, 0) > 4e9) throw new Error('Este archivo superaría los 4 GB, más de lo que admite un archivo ZIP.');
  for (const [name, blob] of entries) {
    const n = te.encode(name), common = [[2, 20], [2, 0x800], [2, 0], [4, dt], [4, await crc32(blob)], [4, blob.size], [4, blob.size], [2, n.length], [2, 0]];
    parts.push(rec(0x04034b50, common), n, blob); dir.push(rec(0x02014b50, [[2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), n); at += 30 + n.length + blob.size;
  }
  const len = dir.reduce((a, b) => a + b.length, 0);
  return new Blob([...parts, ...dir, rec(0x06054b50, [[2, 0], [2, 0], [2, entries.length], [2, entries.length], [4, len], [4, at], [2, 0]])], { type: 'application/zip' });
}
// Also reads archives that were unpacked and packed again by the computer, which are compressed and may have a folder around them.
export async function unzip(blob) {
  const bad = () => new Error('No se puede leer este archivo ZIP. Puede estar dañado o incompleto.'), from = Math.max(0, blob.size - 65557), tail = new DataView(await blob.slice(from).arrayBuffer());
  let e = tail.byteLength - 22; while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw bad();
  const n = tail.getUint16(e + 10, true), start = tail.getUint32(e + 16, true), d = new DataView(await blob.slice(start, start + tail.getUint32(e + 12, true)).arrayBuffer()), files = new Map(), td = new TextDecoder();
  try {
    for (let i = 0, o = 0; i < n; i++) {
      if (d.getUint32(o, true) !== 0x02014b50) throw 0;
      const how = d.getUint16(o + 10, true), packed = d.getUint32(o + 20, true), nl = d.getUint16(o + 28, true), at = d.getUint32(o + 42, true), name = td.decode(new Uint8Array(d.buffer, o + 46, nl)), l = new DataView(await blob.slice(at, at + 30).arrayBuffer());
      const data = at + 30 + l.getUint16(26, true) + l.getUint16(28, true), body = blob.slice(data, data + packed); if (body.size !== packed || how && how !== 8) throw 0;
      if (!name.endsWith('/') && !/(^|\/)(__MACOSX\/|\.DS_Store$)/.test(name)) files.set(name, how ? await new Response(body.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob() : body);
      o += 46 + nl + d.getUint16(o + 30, true) + d.getUint16(o + 32, true);
    }
  } catch { throw bad(); }
  const around = [...files.keys()].find(k => /(^|\/)hashes\.txt$/.test(k))?.replace(/hashes\.txt$/, '') || '';
  return new Map([...files].filter(([k]) => k.startsWith(around)).map(([k, v]) => [k.slice(around.length), v]));
}

// ---------------------------------------------------------------- the browser's own “Webpage, Single File” (MHTML)
// It also holds the pictures and style sheets that a site does not let the button read. Gives them by their address.
export async function mhtml(blob) {
  const t = new TextDecoder('latin1').decode(await blob.arrayBuffer()), line = /boundary="?([^"\r\n;]+)/i.exec(t.slice(0, 5000))?.[1], out = new Map(); if (!line) return out;
  for (const part of t.split(`--${line}`).slice(1)) {
    const cut = part.indexOf('\r\n\r\n'), h = (k) => new RegExp(`^${k}: *(.+)$`, 'im').exec(part.slice(0, cut))?.[1].trim() || '', type = h('Content-Type').split(';')[0].toLowerCase(), url = h('Content-Location'), how = h('Content-Transfer-Encoding').toLowerCase(), body = part.slice(cut + 4); if (cut < 0 || !url || !/^(base64|quoted-printable)$/.test(how) || !/^(image|video|audio|font)\/|^text\/css$/.test(type)) continue;
    try { out.set(url, new Blob([Uint8Array.from(how === 'base64' ? atob(body.replace(/\s/g, '')) : body.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (m, x) => String.fromCharCode(parseInt(x, 16))), c => c.charCodeAt(0))], { type })); } catch {}
  }
  return out;
}

// ---------------------------------------------------------------- time stamps (RFC 3161)
// An outside clock signs the fingerprint of the list of files, together with the time. It never sees the files.
export const CLOCKS = [
  { id: 'digicert', name: 'DigiCert, a través de rfc3161.ai.moda porque no responde directamente a las páginas web', url: 'https://rfc3161.ai.moda/digicert' },
  { id: 'sigstore', name: 'Sigstore', url: 'https://timestamp.sigstore.dev/api/v1/timestamp' }
];
const der = (tag, ...parts) => { const body = parts.flat(); return [tag, ...(body.length < 128 ? [body.length] : [0x82, body.length >> 8, body.length & 255]), ...body]; };
export const stampRequest = (digest, nonce) => new Uint8Array(der(0x30, [2, 1, 1], der(0x30, der(0x30, [6, 9, 0x60, 0x86, 0x48, 1, 0x65, 3, 4, 2, 1], [5, 0]), der(4, [...digest])), der(2, [...nonce].map((b, i) => i ? b : b & 0x7f | 1)), [1, 1, 0xff]));

const tlv = (b, at, end = b.length) => { let len = b[at + 1], start = at + 2; if (len & 128) { let n = len & 127; if (!n || n > 4) throw 0; len = 0; while (n--) len = len * 256 + b[start++]; } if (!(start + len <= end)) throw 0; return { tag: b[at], start, end: start + len }; };
const kids = (b, t) => { const out = []; for (let at = t.start; at < t.end;) { const k = tlv(b, at, t.end); out.push(k); at = k.end; } return out; };
const commonName = (b, name) => { for (const set of kids(b, name)) for (const pair of kids(b, set)) { const [id, v] = kids(b, pair); if (hex(b.subarray(id.start, id.end)) === '550403') return new TextDecoder().decode(b.subarray(v.start, v.end)); } return ''; };
// Reads the time, the fingerprint and the signer's name from an answer. It does not check the signature: the command in how-to-check.txt does.
export function readStamp(b) {
  try {
    const [status, token] = kids(b, tlv(b, 0)); if (b[kids(b, status)[0].start] > 1 || !token) return null;
    const signed = kids(b, kids(b, kids(b, token)[1])[0]), info = kids(b, tlv(b, kids(b, kids(b, signed[2])[1])[0].start)), print = kids(b, info[2])[1], nonce = info.slice(5).find(k => k.tag === 2);
    const m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)(\.\d+)?Z$/.exec(new TextDecoder().decode(b.subarray(info[4].start, info[4].end))); if (!m) return null;
    const people = signed[3]?.tag === 0xa0 ? kids(b, signed[3]).map(c => kids(b, kids(b, c)[0])).map(t => [t[5], t[3]].map(n => ({ raw: hex(b.subarray(n.start, n.end)), n }))) : [], signer = people.find(([s]) => !people.some(([o, by]) => by.raw === s.raw && o.raw !== s.raw)) || people[0];
    return { time: new Date(Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5], m[6], Math.round((m[7] || 0) * 1000))).toISOString(), print: hex(b.subarray(print.start, print.end)), nonce: nonce ? hex(b.subarray(nonce.start, nonce.end)) : '', by: signer ? commonName(b, signer[0].n) : '' };
  } catch { return null; }
}
export async function askClock(clock, digest, ask = fetch) {
  const nonce = crypto.getRandomValues(new Uint8Array(8)), body = stampRequest(digest, nonce), t0 = Date.now();
  const r = await ask(clock.url, { method: 'POST', headers: { 'Content-Type': 'application/timestamp-query' }, body, signal: AbortSignal.timeout(20000) }), t1 = Date.now(); if (!r.ok) throw new Error(`respondió con ${r.status}`);
  const token = new Uint8Array(await r.arrayBuffer()), s = readStamp(token); if (!s || s.print !== hex(digest) || s.nonce && !hex(body).includes(s.nonce)) throw new Error('dio una respuesta que no corresponde a la consulta');
  return { id: clock.id, service: clock.url, by: s.by, time: s.time, behind: Math.round((Date.parse(s.time) - (t0 + t1) / 2) / 100) / 10, token: new Blob([token]) };
}

// ---------------------------------------------------------------- who is where, asked from outside services
const get = async (url, ask, headers) => { const r = await ask(url, { headers, signal: AbortSignal.timeout(12000), cache: 'no-store', referrerPolicy: 'no-referrer' }); if (!r.ok) throw Object.assign(new Error(`respondió con ${r.status}`), { status: r.status }); return r; };
export async function ownAddress(ask = fetch) { const t = await (await get('https://cloudflare-dns.com/cdn-cgi/trace', ask)).text(), ip = /^ip=([0-9a-f.:]+)$/im.exec(t)?.[1]; if (!ip) throw new Error('no dio ninguna dirección'); return ip; }
export async function siteAddresses(host, ask = fetch) {
  const all = await Promise.all([['A', 1], ['AAAA', 28]].map(async ([type, n]) => ((await (await get(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`, ask, { Accept: 'application/dns-json' })).json()).Answer || []).filter(a => a.type === n).map(a => String(a.data))));
  return all.flat();
}
// The register of domain names (WHOIS, in its modern form called RDAP). www.example.co.uk is not in it, example.co.uk is.
export async function owner(host, ask = fetch) {
  for (let h = host; h.includes('.'); h = h.slice(h.indexOf('.') + 1)) {
    let r; try { r = await (await get(`https://rdap.org/domain/${encodeURIComponent(h)}`, ask)).json(); } catch (e) { if (e.status === 404 || e.status === 400) continue; throw e; }
    const who = (role) => { const e = (r.entities || []).find(e => e.roles?.includes(role)), v = Object.fromEntries((e?.vcardArray?.[1] || []).map(x => [x[0], x[3]])); return [v.org, v.fn].flat().filter(x => typeof x === 'string' && x).filter((x, i, a) => a.indexOf(x) === i).join(', '); }, when = (what) => (r.events || []).find(e => e.eventAction === what)?.eventDate || '';
    return { domain: r.ldhName || h, holder: who('registrant'), registrar: who('registrar'), registered: when('registration'), changed: when('last changed'), expires: when('expiration'), servers: (r.nameservers || []).map(n => n.ldhName).filter(Boolean) };
  }
  throw new Error('no tiene una entrada pública para este nombre');
}

// ---------------------------------------------------------------- what the page says about itself
// Some sites number their posts by the time they were made.
export function numberDate(url) {
  let u; try { u = new URL(url); } catch { return null; } const host = u.hostname.replace(/^(www|mobile|m)\./, ''), date = (ms) => { const n = Number(ms); return n > 1.26e12 && n < Date.now() + 864e5 ? new Date(n).toISOString() : null; };
  let m; if (/^(x|twitter)\.com$/.test(host) && (m = /\/status\/(\d{12,20})/.exec(u.pathname))) return date((BigInt(m[1]) >> 22n) + 1288834974657n);
  if (/(^|\.)tiktok\.com$/.test(host) && (m = /\/(?:video|photo)\/(\d{18,20})/.exec(u.pathname))) return date((BigInt(m[1]) >> 32n) * 1000n);
  if (/^instagram\.com$/.test(host) && (m = /\/(?:p|reel|tv)\/([\w-]{10,12})(?:\/|$)/.exec(u.pathname))) { let id = 0n; for (const c of m[1]) id = id * 64n + BigInt('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'.indexOf(c)); return date((id >> 23n) + 1314220021721n); }
  return null;
}
export function facts(html, url) {
  const d = new DOMParser().parseFromString(html, 'text/html'), out = [], seen = new Set(), add = (what, value, from) => { value = String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 600); if (value && !seen.has(what + value) && out.length < 60) { seen.add(what + value); out.push([what, value, from]); } };
  const META = { 'og:title': 'Título', 'og:site_name': 'Sitio', 'og:type': 'Tipo de página', 'og:description': 'Descripción', description: 'Descripción', author: 'Autoría', 'article:author': 'Autoría', 'article:published_time': 'Publicado', 'article:modified_time': 'Modificado', 'og:updated_time': 'Modificado', date: 'Fecha', 'dc.date': 'Fecha', 'dc.creator': 'Autoría', 'dcterms.created': 'Creado', 'dcterms.modified': 'Modificado', pubdate: 'Publicado', lastmod: 'Modificado', datepublished: 'Publicado', uploaddate: 'Subido', datemodified: 'Modificado', 'geo.position': 'Lugar', icbm: 'Lugar', 'place:location:latitude': 'Latitud', 'place:location:longitude': 'Longitud', 'og:video:release_date': 'Estrenado', generator: 'Creado con' };
  const canon = d.querySelector('link[rel~=canonical]')?.getAttribute('href'); if (canon) add('Dirección que usa el propio sitio', canon, 'link');
  for (const m of d.querySelectorAll('meta[content]')) { const k = (m.getAttribute('property') || m.getAttribute('name') || m.getAttribute('itemprop') || '').toLowerCase(); if (META[k]) add(META[k], m.getAttribute('content'), k); }
  const walk = (o, deep = 0) => { if (!o || typeof o !== 'object' || deep > 5) return; if (Array.isArray(o)) return o.slice(0, 20).forEach(x => walk(x, deep + 1)); const by = (v) => [v].flat().map(a => a?.name || (typeof a === 'string' ? a : '')).filter(Boolean).join(', '); for (const [k, what] of [['@type', 'Tipo de página'], ['headline', 'Título'], ['datePublished', 'Publicado'], ['uploadDate', 'Subido'], ['dateCreated', 'Creado'], ['dateModified', 'Modificado'], ['duration', 'Duración']]) if (typeof o[k] === 'string') add(what, o[k], 'JSON-LD'); add('Autoría', by(o.author || o.creator), 'JSON-LD'); if (o['@graph'] || o.mainEntity) walk(o['@graph'] || o.mainEntity, deep + 1); };
  for (const s of [...d.querySelectorAll('script[type="application/ld+json"]')].slice(0, 10)) try { walk(JSON.parse(s.textContent)); } catch {}
  for (const t of [...d.querySelectorAll('time[datetime]')].slice(0, 12)) add('Hora en la página', `${t.getAttribute('datetime')}${t.textContent.trim() ? ` (se muestra como «${t.textContent.trim().slice(0, 80)}»)` : ''}`, 'time');
  const n = numberDate(url); if (n) add('Publicación, calculada a partir del número del mensaje', stamp(n), 'address');
  return out;
}

// ---------------------------------------------------------------- a copy to look at
// The page as the browser had it, made safe to open: no scripts, nothing fetched from the internet, pictures from the
// archive's own folder. info.styles puts back the styles that scripts had added, by their place in the page.
const POLICY = "default-src 'none'; img-src 'self' file: data:; media-src 'self' file: data:; font-src 'self' file: data:; style-src 'unsafe-inline'; form-action 'none'";
// A script can put a button inside a button, or a row of a list inside a row. Read as HTML, the inner one closes the outer one,
// and everything after it lands in another place. So the inner one gets a name that browsers do not know.
const TAGS = /<!--[^]*?-->|<(script|style|textarea|title|noscript|iframe|xmp|noembed|noframes)\b(?:[^>"']|"[^"]*"|'[^']*')*>[^]*?<\/\1>|<(\/?)([a-z][^\s\/>]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
export const untangle = (html) => { const open = []; return html.replace(TAGS, (m, raw, end, tag, rest) => {
  if (!tag || /^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/i.test(tag)) return m;
  if (end) return open.pop() === `x-${tag}` ? `</x-${tag}>` : m;
  const inner = tag === 'button' ? open.includes(tag) : tag === 'li' && open.findLast(t => !/-|^(div|p|address|span|a|b|i|em|strong|label)$/.test(t)) === tag;
  open.push(inner ? `x-${tag}` : tag); return inner ? `<x-${tag}${rest}>` : m;
}); };
export async function viewable({ html, base, styles, frame = null, info, text }) {
  const d = new DOMParser().parseFromString(untangle(html), 'text/html'), local = new Map(info.list.filter(i => i.file).map(i => [i.url, i.file])), abs = (u, b = base) => { try { return new URL(u, b).href.split('#')[0]; } catch { return ''; } }, find = (u, b) => u && (/^data:image\//i.test(u) ? u : local.get(abs(u, b)));
  for (const i of info.list) if (/\.svg$/.test(i.file || '') && i.size < 3e4) local.set(i.url, `data:image/svg+xml,${encodeURIComponent(await text(i.file))}`); // browsers refuse a mask from a file beside the page
  const css = async (code, b, deep = 0) => {
    const sheets = new Map(); for (const [whole, , u] of code.matchAll(/@import\s+(?:url\()?\s*(['"]?)([^'")\s;]+)\1\s*\)?[^;]*;/g)) { const f = find(u, b); sheets.set(whole, f && deep < 4 && !/^data:/.test(f) ? await css(await text(f), abs(u, b), deep + 1) : ''); }
    for (const [a, c] of sheets) code = code.replace(a, () => c);
    return code.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^'")\s][^)]*?))\s*\)/g, (m, p, q, s) => { const u = p ?? q ?? s; if (/^(files\/|#|data:(image|font|application\/(x-)?font))/i.test(u)) return m; const f = find(u, b); return f ? `url("${f}")` : 'url("data:,")'; });
  };
  // A style sheet can be written out in its own address.
  const written = (u) => { const m = /^data:text\/css([^,]*),([^]*)$/i.exec(u); try { return !m ? '' : /;base64/i.test(m[1]) ? new TextDecoder().decode(Uint8Array.from(atob(m[2]), c => c.charCodeAt(0))) : decodeURIComponent(m[2]); } catch { return ''; } };
  const nodes = (r) => { const all = [r]; for (const t of r.querySelectorAll('template[shadowrootmode]')) all.push(...nodes(t.content)); return all; };
  d.querySelectorAll('noscript').forEach(e => e.remove());
  const films = [...info.recorded, ...info.list.filter(i => i.file)], tape = new Map(), clips = nodes(d.documentElement).flatMap(r => [...r.querySelectorAll('video')]); if (!frame) for (const x of films) if (clips[x.at]) tape.set(clips[x.at], x.file);
  // What a long list had taken out of the page goes back into that list, so that all of it can be read. Many lists give
  // every row a fixed place and themselves a fixed height; here the rows simply follow each other. Others keep an empty box.
  if (!frame && info.gone?.length) {
    const all = await text('original/scrolled.html.txt'), free = (e) => { for (const [k, v] of [['position', 'relative'], ['inset', 'auto'], ['transform', 'none']]) e.style?.setProperty(k, v, 'important'); }; let from = 0;
    const fixed = new Set(), lists = info.lists.map(({ way, tag, order, fixed: rowsFixed }) => {
      let e = d.documentElement; for (const i of way) e = e && [...e.children].filter(c => !c.matches('template[shadowrootmode]'))[i]; if (e?.localName !== tag || e === d.body) return d.body;
      const rows = [...e.children]; for (const k of rowsFixed || !rows.length ? ['height', 'min-height', 'max-height', 'padding', 'opacity', 'overflow', 'transform'] : ['padding']) e.style.removeProperty(k);
      if (rowsFixed) { fixed.add(e); rows.forEach(free); if (rows.length === order.length) e.append(...order.map(i => rows[i]).filter(Boolean)); } return e;
    });
    for (const [n, len] of info.gone) { const t = d.createElement('template'); t.innerHTML = untangle(all.slice(from, from += len)); t.content.querySelectorAll('style').forEach(e => e.remove()); if (fixed.has(lists[n])) [...t.content.children].forEach(free); (lists[n] || d.body).append(t.content); }
  }
  const roots = nodes(d.documentElement);
  for (const [i, r] of roots.entries()) {
    const made = styles?.[i], tags = [...r.querySelectorAll('style')]; if (made && made.tags?.length === tags.length) made.tags.forEach((c, n) => { if (typeof c === 'string') tags[n].textContent = c; });
    for (const s of tags) s.textContent = await css(s.textContent, base);
    r.querySelectorAll('script,base,meta[http-equiv],link:not([rel~=stylesheet]),object,embed,applet,portal').forEach(e => e.remove());
    for (const l of r.querySelectorAll('link')) { const h = l.getAttribute('href') || '', f = find(h), s = d.createElement('style'); if (l.media) s.media = l.media; if (!l.disabled) s.textContent = /^data:/i.test(h) ? await css(written(h), base) : f ? await css(await text(f), abs(h)) : ''; l.replaceWith(s); }
    for (const e of r.querySelectorAll('*')) {
      for (const a of [...e.attributes]) if (/^on|^(ping|formaction|action|srcdoc|nonce|integrity|background|manifest|autoplay)$/i.test(a.name) || /^\s*(javascript|vbscript):/i.test(a.value)) e.removeAttribute(a.name);
      if (/url\(/i.test(e.getAttribute('style') || '')) e.setAttribute('style', await css(e.getAttribute('style'), base));
      if (e.matches('a[href],area[href]')) { e.title = abs(e.getAttribute('href')); e.setAttribute('href', '#'); e.removeAttribute('target'); }
      if (e.matches('img,source,video,audio,track,input[type=image]')) {
        const set = (e.getAttribute('srcset') || '').split(/,\s+|\s+[\d.]+[wx]\s*,?\s*/).map(x => x.trim()).filter(Boolean), was = e.getAttribute('src'), f = [was, ...set].map(u => find(u)).find(Boolean); e.removeAttribute('srcset'); e.removeAttribute('sizes'); e.removeAttribute('loading'); e.removeAttribute('crossorigin');
        if (e.localName === 'source' && e.parentNode?.localName === 'picture') { f ? e.setAttribute('srcset', f) : e.remove(); continue; }
        const rec = tape.get(e) || e.localName === 'video' && /^blob:/.test(was || '') && films.find(x => x.src === was)?.file; if (rec || f) e.setAttribute('src', rec || f); else if (was) { e.removeAttribute('src'); e.title = `No está en esta copia: ${abs(was)}`; }
        if (e.poster) { const p = find(e.getAttribute('poster')); p ? e.setAttribute('poster', p) : e.removeAttribute('poster'); } if (e.localName === 'video' || e.localName === 'audio') e.setAttribute('controls', '');
      }
      if (e.localName === 'image' || e.localName === 'use') for (const k of ['href', 'xlink:href']) { const u = e.getAttribute(k); if (u && !u.startsWith('#')) { const f = find(u); f ? e.setAttribute(k, f) : e.removeAttribute(k); } }
      if (/^i?frame$/.test(e.localName)) {
        const at = info.frames.findIndex(f => !f.used && f.src === e.getAttribute('src')), f = info.frames[at], s = d.createElement(f && !frame ? 'iframe' : 'div'); if (f && !frame) for (const k of ['class', 'id', 'style', 'width', 'height']) if (e.hasAttribute(k)) s.setAttribute(k, e.getAttribute(k));
        if (f && !frame) { f.used = true; s.setAttribute('sandbox', ''); s.setAttribute('srcdoc', await viewable({ html: await text(f.name), base: f.url, styles: f.styles, frame: f, info, text })); } else if (info.outside.includes(e.getAttribute('src')) || info.outside.includes(abs(e.getAttribute('src')))) { s.textContent = `No está en esta copia: ${abs(e.getAttribute('src'))}`; s.setAttribute('style', 'padding:8px 12px;border:1px dashed #7a8491;font:13px/1.45 system-ui,sans-serif;overflow-wrap:anywhere'); } else s.hidden = true; e.replaceWith(s);
      }
    }
    for (const c of made?.adopted || []) if (typeof c === 'string') { const s = d.createElement('style'); s.textContent = await css(c, base); (r === d.documentElement ? d.body : r).append(s); }
  }
  const m = (k, v, c) => { const e = d.createElement('meta'); e.setAttribute(k, v); if (c) e.setAttribute('content', c); return e; }; const like = d.createElement('style'); like.textContent = 'x-button{display:inline-block}x-li{display:list-item}'; d.head.prepend(m('charset', 'utf-8'), m('http-equiv', 'Content-Security-Policy', POLICY), like);
  if (!frame) { const p = d.createElement('p'); p.setAttribute('style', 'all:initial;display:block;position:relative;z-index:2147483647;padding:8px 14px;background:#ffe26a;color:#0f1720;font:14px/1.45 system-ui,sans-serif'); p.textContent = `Copia para consultar, creada por Keepsake a partir de la página ${base} tal como estaba el ${stamp(info.started)}. Los scripts y los enlaces están desactivados. ${info.list.some(i => i.what === 'style' && !i.file) ? 'El sitio no dejó copiar todas sus hojas de estilo, así que se ve más sencilla que la página. La imagen muestra cómo se veía. ' : ''}Los archivos intactos están en la carpeta «original».`; d.body.prepend(p); }
  return `<!DOCTYPE html>\n${d.documentElement.outerHTML}`;
}

// ---------------------------------------------------------------- the report
// It follows the online data collection form in annex IV of the Berkeley Protocol, and gives facts and numbers only.
// Some sites go from page to page without opening a new one, and then this is about the page where the visitor came in.
export const samePage = (u, page) => !u || u.split('#')[0] === page.split('#')[0];
export const sums = (list) => list.map(f => `${f.sha256}  ${f.name}\n`).join('');
export const missing = (info) => { const by = new Map(), got = new Set(info.recorded.map(r => r.src)); for (const i of info.list) if (!i.file && !i.aside && !got.has(i.url) && /image|video|audio|captions/.test(i.what)) { const k = `${i.what === 'image' ? 'imagen' : i.what === 'audio' ? 'archivo de sonido' : i.what === 'captions' ? 'juego de subtítulos' : 'video'}|${i.why || 'motivo desconocido'}`; by.set(k, (by.get(k) || 0) + 1); } return [...by].map(([k, n]) => { const [what, why] = k.split('|'); return { n, what: count(n, what, { imagen: 'imágenes', 'archivo de sonido': 'archivos de sonido', 'juego de subtítulos': 'juegos de subtítulos' }[what]), why }; }); };
export function kept(info) { // counts of what the button copied, for the screen and the report
  const n = (re) => { const all = info.list.filter(i => re.test(i.what) && (i.file || !i.aside)); return [all.filter(i => i.file).length, all.length]; };
  return [['Imágenes', n(/^image$/)], ['Videos copiados como archivos', n(/^video$/)], ['Versiones más nítidas de estos, sin sonido', n(/^video without/)], ['Archivos de sonido', n(/^audio$/)], ['Subtítulos', n(/^captions$/)], ['Hojas de estilo y sus partes', n(/^style/)]].filter(([, [, all]]) => all);
}
export function report(r, preview = '') {
  const c = r.collection, b = r.button, row = (k, v) => v == null || v === '' || Array.isArray(v) && !v.length ? '' : `<tr><th scope="row">${esc(k)}</th><td>${[v].flat().map(x => x?.html ?? esc(x)).join('<br>')}</td></tr>`, link = (n) => ({ html: `<a href="${esc(encodeURI(n))}">${esc(n)}</a>` }), table = (...rows) => `<table>${rows.join('')}</table>`, when = (t) => t ? `${stamp(t)}` : '';
  const none = 'No registrado', local = (t) => { try { return ` (${new Date(t).toLocaleString('es', { timeZone: b?.zone || c.zone, dateStyle: 'medium', timeStyle: 'medium' })} en ${b?.zone || c.zone})`; } catch { return ''; } }, orig = r.files.filter(f => f.name.startsWith('original/')), shots = r.files.filter(f => /^screenshot-/.test(f.name)), o = r.target.owner;
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Informe de recopilación: ${esc(r.target.title || r.target.url)}</title>
<style>body{margin:0 auto;max-width:980px;padding:28px 20px 60px;font:15px/1.5 "Public Sans",system-ui,sans-serif;color:#0f1720;background:#fff}h1{margin:0 0 4px;font-size:27px;line-height:1.2;overflow-wrap:anywhere}h2{margin:34px 0 8px;font-size:18px;border-top:2px solid #0f1720;padding-top:10px}h3{margin:20px 0 6px;font-size:15px}p{margin:0 0 10px;overflow-wrap:anywhere}table{border-collapse:collapse;width:100%;table-layout:fixed}th,td{padding:6px 10px 6px 0;border-bottom:1px solid #cdd3db;text-align:left;vertical-align:top;overflow-wrap:anywhere}th[scope=row]{width:30%;font-weight:600}.files th:first-child{width:34%}.files th:nth-child(2){width:12%}.all th:first-child{width:21%}.all th:nth-child(2){width:37%}.files td,.all td,.mono{font:12.5px/1.5 "Red Hat Mono",ui-monospace,Menlo,monospace}.all{margin-bottom:20px}.all td{font-size:11.5px}.s{color:#4b5563}img{display:block;max-width:100%;border:1px solid #cdd3db;margin:12px 0}a{color:#1747a6}@media print{body{padding:0}h2{break-after:avoid}tr,img{break-inside:avoid}}</style></head><body>
<p class="s">Informe de recopilación</p><h1>${esc(r.target.title || 'Página sin título')}</h1><p class="mono">${esc(r.target.url)}</p>
<h2>1. Quién recopiló</h2>${table(row('Investigación', c.investigation || none), row('Recopilado por', c.collector || none), row('Dirección de internet de quien recopiló', c.ip || none), row('Cuenta usada en el sitio', c.account || 'No se indicó ninguna'), row('Por qué se conservó la página', c.why), row('Inicio de la recopilación', when(c.started) + (c.started ? local(c.started) : '')), row('Fin de la recopilación', when(c.ended) + (c.ended ? local(c.ended) : '')), row('Archivo sellado', when(c.sealed) + local(c.sealed)))}
<h2>2. Qué se recopiló</h2>${table(row('Dirección web', r.target.url), row('Dirección desde la que se llegó', b?.referrer), row('Código HTML', orig.length ? orig.map(f => ({ html: `${link(f.name).html}, ${/source/.test(f.name) ? 'tal como lo envió el sitio' : /dom/.test(f.name) ? 'tal como lo tenía el navegador' : /scrolled/.test(f.name) ? 'partes que la página volvió a quitar al desplazarse' : 'una página dentro de la página'}` })) : none), row('Imagen de la página', shots.length ? shots.map(f => ({ html: `${link(f.name).html}${f.width ? `, ${f.width.toLocaleString('es')} × ${f.height.toLocaleString('es')} píxeles` : ''}` })) : r.added.some(f => /^image|pdf/.test(f.type)) ? 'La añadió quien recopiló; ver «Añadido por quien recopiló»' : none), b?.photographed ? row('Fotografiada', `${when(b.photographed.from)} a ${when(b.photographed.to).slice(11)}`) : '', b ? row('Datos copiados', [...kept(b).map(([k, [n, all]]) => `${k}: ${n.toLocaleString('es')} de ${all.toLocaleString('es')}`), b.recorded.length ? `Videos grabados durante la reproducción: ${b.recorded.length}` : '', b.gone?.length ? `Partes de más abajo: ${b.gone.length.toLocaleString('es')}` : '', b.frames.length ? `Páginas dentro de la página: ${b.frames.length}` : ''].filter(Boolean)) : '', row('Direcciones de internet del sitio', r.target.addresses?.length ? r.target.addresses : none), o ? row('Nombre de dominio', [o.domain, o.holder && `Titular: ${o.holder}`, o.registrar && `Registrador: ${o.registrar}`, o.registered && `Registrado: ${o.registered.slice(0, 10)}`, o.changed && `Último cambio: ${o.changed.slice(0, 10)}`, o.expires && `Vigente hasta: ${o.expires.slice(0, 10)}`, o.servers?.length && `Servidores de nombres: ${o.servers.join(', ').toLowerCase()}`].filter(Boolean)) : row('Nombre de dominio', none))}
${preview ? `<h3>La página, en tamaño reducido</h3><img src="${esc(preview)}" alt="La página tal como se fotografió">` : ''}
${r.facts.length ? `<h3>Lo que la página dice de sí misma</h3>${table(...r.facts.map(([k, v]) => row(k, v)))}` : ''}
${b && (missing(b).length || b.outside.length) ? `<h3>Sin copiar</h3>${table(...missing(b).map(m => row(m.what, m.why)), ...b.outside.map(u => row('Parte de otro sitio', u)))}` : ''}
${r.added.length ? `<h3>Añadido por quien recopiló</h3><table class="files"><tr><th>Archivo</th><th>Tamaño</th><th>Nombre que tenía</th></tr>${r.added.map(f => `<tr><td>${link(f.name).html}</td><td>${size(f.size)}</td><td>${esc(f.was)}</td></tr>`).join('')}</table>` : ''}
<h3>Lo que sabe sobre el contenido quien recopiló</h3>${table(row('Cuándo se creó', r.known.when || none), row('Dónde', r.known.where || none), row('Quién lo creó', r.known.author || none), row('Cómo se sabe', r.known.basis), row('Nota', r.known.note))}
<h2>3. El archivo</h2>${table(row('Archivo', r.seal.file), row('Lista de huellas (SHA-256)', { html: `${link('hashes.txt').html}, ${count(r.files.length, 'archivo')}` }), row('Huella de esa lista', { html: `<span class="mono">${esc(r.seal.sha256)}</span>` }), ...(r.seal.stamps.length ? r.seal.stamps.map(s => row('Sello de tiempo independiente', [when(s.time), s.by && `Firmado por ${s.by}`, `Solicitado a ${s.service}`, link(`seal/${s.id}.tsr`)].filter(Boolean))) : [row('Sello de tiempo independiente', none)]), r.seal.stamps.length ? row('Reloj de esta computadora comparado con los sellos de tiempo', r.seal.stamps.map(s => s.behind === 0 ? 'No se midió ninguna diferencia' : `${dec(Math.abs(s.behind))} segundos de ${s.behind > 0 ? 'atraso' : 'adelanto'}`)) : '')}
<h2>4. Cómo se recopiló</h2>${table(row('Programa', `Keepsake, Investigations Lab (${r.tool})`), b ? row('Navegador', [(b.browser?.brands || []).filter(x => !/not.?a.?brand/i.test(x)).join(', '), b.browser?.agent].filter(Boolean)) : '', b ? row('Computadora', [b.browser?.platform, `Ventana de ${b.page?.window?.join(' × ')} píxeles, densidad ${b.page?.density}`, `Zona horaria ${b.zone}`]) : '', b?.sent ? row('Respuesta del sitio', `${b.sent.status || 'Desconocida'}, consultado de nuevo el ${when(b.sent.at)}`) : '', b?.loaded ? row(samePage(b.loaded.url, b.url) ? 'Página abierta' : 'Sitio abierto en esta pestaña', [`${when(b.loaded.at)}${b.loaded.status ? `, respuesta ${b.loaded.status}` : ''}`, samePage(b.loaded.url, b.url) ? '' : `en ${b.loaded.url}`].filter(Boolean)) : '', row('Cómo llegó la copia a Keepsake', { page: 'La entregó la propia página', file: 'Se abrió desde un archivo guardado por el botón', hand: 'Archivos elegidos por quien recopiló' }[c.handed]), row('Copia comparada al llegar', c.compared), row('Servicios de hora', r.seal.stamps.length ? r.seal.stamps.map(s => s.service) : 'Ninguno'), row('Servicio de direcciones de internet', c.ip || r.target.addresses?.length ? 'cloudflare-dns.com' : 'Ninguno'), row('Registro de nombres de dominio', o ? 'rdap.org' : 'Ninguno'))}
${b?.notes.length || c.notes.length ? `<h3>Notas tomadas durante la recopilación</h3><ul>${[...(b?.notes || []), ...c.notes].map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
<h2>Todos los archivos</h2><table class="all"><tr><th>Archivo</th><th>SHA-256</th><th>Procedencia</th></tr>${r.files.map(f => `<tr><td>${link(f.name).html}<br>${size(f.size)}</td><td>${esc(f.sha256)}</td><td>${esc(f.from || '')}</td></tr>`).join('')}</table>
<p class="s">Este informe se genera a partir de record.json, que está en la lista de huellas. El propio informe no está en esa lista, porque muestra la huella de la lista. how-to-check.txt, en la carpeta «seal», explica cómo cualquiera puede comprobar el archivo.</p></body></html>`;
}
export const howTo = (r) => `CÓMO COMPROBAR ESTE ARCHIVO

La forma fácil
  Abre ${r.tool} y arrastra allí el archivo ZIP. Compara cada archivo con la
  lista y muestra los sellos de tiempo. El archivo no sale de tu computadora.

A mano, en una computadora Mac o Linux, en la carpeta descomprimida
  1. Compara cada archivo con la lista:
       shasum -a 256 -c hashes.txt
  2. La huella de la propia lista debe ser:
       ${r.seal.sha256}
     Para verla:
       shasum -a 256 hashes.txt
${r.seal.stamps.map((s, i) => `  ${i + 3}. El sello de tiempo en seal/${s.id}.tsr indica ${stamp(s.time)}${s.by ? `, firmado por ${s.by}` : ''}.
     Para comprobar su firma:
${s.id === 'sigstore' ? `       curl -o chain.pem https://timestamp.sigstore.dev/api/v1/timestamp/certchain
       openssl ts -verify -in seal/sigstore.tsr -data hashes.txt -CAfile chain.pem`
    : `       openssl ts -verify -in seal/${s.id}.tsr -data hashes.txt -CAfile /etc/ssl/cert.pem
     En Linux, el último archivo suele ser /etc/ssl/certs/ca-certificates.crt.`}
`).join('')}
Los archivos de la carpeta "original" son exactamente lo que tenía el navegador.
Terminan en .txt para que no se ejecuten ni contacten con el sitio al abrirlos.
`;

// ---------------------------------------------------------------- checking an archive
export async function check(files, hash) {
  const list = files.get('hashes.txt'); if (!list) throw new Error('Este archivo ZIP no es un archivo de Keepsake porque no tiene lista de huellas (hashes.txt).');
  const rows = [...(await list.text()).matchAll(/^([0-9a-f]{64})  (.+)$/gm)].map(m => ({ name: m[2], want: m[1] })), named = new Set(rows.map(r => r.name)), print = await hash(list), stamps = []; let record = null;
  for (const r of rows) { const b = files.get(r.name); r.state = !b ? 'missing' : await hash(b) === r.want ? 'same' : 'changed'; }
  for (const [n, b] of files) if (/^seal\/.+\.tsr$/.test(n)) { const s = readStamp(new Uint8Array(await b.arrayBuffer())); stamps.push({ name: n, time: s?.time, by: s?.by, fits: s?.print === print }); }
  try { if (rows.some(r => r.name === 'record.json' && r.state === 'same')) record = JSON.parse(await files.get('record.json').text()); } catch {}
  return { rows, print, stamps, record, extra: [...files.keys()].filter(n => !named.has(n) && !/^(hashes\.txt|report\.html|seal\/.*)$/.test(n)) };
}
