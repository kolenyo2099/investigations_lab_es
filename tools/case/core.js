// Pure functions for the case page: no page, no storage, so they can be tested in Node.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const safeUrl = (u) => /^https?:\/\//i.test(u || '') ? u : '';
export const STATUS = { lead: 'Pista sin verificar', checked: 'Verificado', dismissed: 'Descartado' };

// Dates may be a year, a month, a day or a moment. Returns [start in ms, precision] or null.
export function parseWhen(w) {
  const m = /^(\d{4})(?:-(\d\d)(?:-(\d\d)(?:[T ](\d\d):(\d\d)(?::(\d\d)(?:\.\d+)?)?\s*(?:Z|UTC)?)?)?)?$/.exec(String(w || '').trim()); if (!m) return null;
  const [, y, mo, d, h, mi, s] = m, t = Date.UTC(+y, (mo || 1) - 1, +(d || 1), +(h || 0), +(mi || 0), +(s || 0)), back = new Date(t);
  if (back.getUTCMonth() !== (mo || 1) - 1 || back.getUTCDate() !== +(d || 1) || h > 23 || mi > 59) return null;
  return [t, h ? 'minute' : d ? 'day' : mo ? 'month' : 'year'];
}
// "12.34, -5.6", also pasted from a map link
export function parsePlace(s) {
  const m = /(-?\d{1,2}(?:\.\d+)?)\s*[,; /]\s*(-?\d{1,3}(?:\.\d+)?)/.exec(String(s || '')); if (!m) return null;
  const lat = +m[1], lng = +m[2]; return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

// ---- write-up: people type [F3]; it is stored by id, so a renumbered finding keeps its citation
const CITE = /\[F(\d+)\]/g, STORED = /\[F:([0-9a-f-]{36})\]/g;
export const toStored = (text, findings) => { const by = new Map(findings.map(f => [f.n, f.id])); return text.replace(CITE, (m, n) => by.has(+n) ? `[F:${by.get(+n)}]` : m); };
export const toShown = (text, findings) => { const by = new Map(findings.map(f => [f.id, f.n])); return (text || '').replace(STORED, (m, id) => by.has(id) ? `[F${by.get(id)}]` : '[hallazgo eliminado]'); };
export const paragraphs = (text) => text.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
export const isHeading = (p) => /^#{1,3} [^\n]+$/.test(p);
// What an editor would ask of each paragraph: does it rest on something, and has anyone checked it?
export function checkWriteup(text, findings) {
  const by = new Map(findings.map(f => [f.n, f])), out = [];
  paragraphs(text).forEach((p, i) => {
    if (isHeading(p)) return;
    const cites = [...new Set([...p.matchAll(CITE)].map(m => +m[1]))], open = p.slice(0, 60) + (p.length > 60 ? '…' : '');
    const add = (kind, message) => out.push({ i, open, kind, message });
    if (/\[hallazgo eliminado\]/.test(p)) add('bad', 'cita un hallazgo que se eliminó');
    if (!cites.length) return void add('warn', 'no cita ningún hallazgo');
    for (const n of cites) { const f = by.get(n); if (!f) add('bad', `cita F${n}, que no existe`); else if (f.status === 'dismissed') add('bad', `se apoya en F${n}, que fue descartado`); else if (f.status !== 'checked') add('warn', `se apoya en F${n}, que nadie ha verificado`); else if (!f.source) add('warn', `se apoya en F${n}, que no tiene fuente`); }
  });
  return out;
}

// ---- tables
const cell = (v) => { v = String(v ?? ''); if (/^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v)) v = "'" + v; return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; }; // a leading = would run as a formula in a spreadsheet
export const csv = (rows) => '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
const names = (ids, list) => (ids || []).map(id => list.find(s => s.id === id)?.name).filter(Boolean).join('; ');
export function findingsCsv({ findings, sources, subjects }, TOOLS = {}, machine = false) { // machine: the date and place keep the headings the Event Data Explorer looks for
  return csv([['Número', 'Estado', 'Hallazgo', 'Detalles', 'Nota', ...(machine ? ['Date', 'Latitude', 'Longitude'] : ['Fecha', 'Latitud', 'Longitud']), 'Momento (segundos)', 'Página', 'Se refiere a', 'Fuente', 'Dirección de la fuente', 'SHA-256 de la fuente', 'Encontrado con', 'Cómo se verificó', 'Guardado'],
    ...findings.map(f => { const s = sources.find(x => x.id === f.source); return [`F${f.n}`, STATUS[f.status], f.title, f.text, f.note, f.when, f.place?.lat, f.place?.lng, f.at?.t0, f.at?.page, names(f.subjects, subjects), s && `S${s.n} ${s.name}`, s?.url, s?.sha256, TOOLS[f.tool] || f.tool, f.how, f.created]; })]);
}
export const sourcesCsv = (sources) => csv([['Número', 'Nombre', 'Dirección', 'SHA-256', 'Bytes', 'Tipo', 'Recopilado', 'Recopilado por', 'Cómo se recopiló', 'Nota', 'Copia en el caso', 'Última comparación con el original', 'Agregado al caso'], ...sources.map(s => [`S${s.n}`, s.name, s.url, s.sha256, s.size, s.mime, s.collected, s.collector, s.how, s.note, s.copy ? 'sí' : 'no', s.verified, s.created])]);
export const geojson = (findings) => JSON.stringify({ type: 'FeatureCollection', features: findings.filter(f => f.place).map(f => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [f.place.lng, f.place.lat] }, properties: { number: `F${f.n}`, title: f.title, details: f.text, status: f.status, date: f.when, how_checked: f.how } })) }, null, 1);

// ---- a record saved by the Sidekick extension: a zip without compression, with sidekick.json and the files it lists
export async function readSidekick(file) {
  const bad = (why) => new Error(`No se puede usar este archivo de Sidekick: ${why}.`), buf = new Uint8Array(await file.arrayBuffer()), d = new DataView(buf.buffer), td = new TextDecoder(), files = new Map();
  let e = buf.length - 22; while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw bad('está dañado o incompleto');
  try {
    for (let i = 0, o = d.getUint32(e + 16, true), n = d.getUint16(e + 10, true); i < n; i++) {
      if (d.getUint32(o, true) !== 0x02014b50 || d.getUint16(o + 10, true) !== 0) throw 0;
      const size = d.getUint32(o + 24, true), nl = d.getUint16(o + 28, true), at = d.getUint32(o + 42, true), from = at + 30 + d.getUint16(at + 26, true) + d.getUint16(at + 28, true);
      if (from + size > e) throw 0;
      files.set(td.decode(buf.subarray(o + 46, o + 46 + nl)), buf.slice(from, from + size)); o += 46 + nl + d.getUint16(o + 30, true) + d.getUint16(o + 32, true);
    }
  } catch { throw bad('se descomprimió y se volvió a comprimir, o está dañado'); }
  let info; try { info = JSON.parse(td.decode(files.get('sidekick.json'))); } catch { throw bad('falta su lista de fuentes'); }
  if (info?.format !== 'sidekick' || info.version !== 1 || !Array.isArray(info.sources) || !Array.isArray(info.findings)) throw bad('se creó con una versión que esta página no conoce');
  const str = (v, n = 20000) => typeof v === 'string' ? v.slice(0, n) : '', sources = [];
  for (const s of info.sources) {
    const mine = [];
    for (const f of Array.isArray(s.files) ? s.files : []) {
      const bytes = files.get(f.path); if (!bytes) throw bad(`falta ${str(f.path, 100)}`);
      const sha256 = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('');
      if (sha256 !== f.sha256) throw bad(`${str(f.path, 100)} se modificó después de guardarse`);
      mine.push({ file: new File([bytes], str(f.path, 200).replace(/^.*[\\/]/, ''), { type: str(f.mime, 100) }), sha256, what: str(f.what, 200), at: str(f.at, 40) });
    }
    sources.push({ id: str(s.id, 10), title: str(s.title, 300), url: safeUrl(str(s.url, 4000)), read: str(s.read, 40), how: str(s.how, 4000), files: mine });
  }
  const findings = info.findings.map(f => ({ key: str(f.key, 200) || null, kind: 'note', title: str(f.title, 200) || 'Hallazgo sin título', text: str(f.text), when: parseWhen(str(f.when, 40)) ? str(f.when, 40) : null, link: safeUrl(str(f.link, 4000)), from: str(f.source, 10), at: Number.isInteger(f.at?.page) ? { page: f.at.page } : null, made: f.made?.by ? { by: str(f.made.by, 200) } : null, tool: 'sidekick' }));
  return { sources, findings };
}

// ---- the photo's own metadata: date, camera and position from a JPEG's EXIF block
export function readExif(buf) {
  const d = new DataView(buf); if (d.byteLength < 12 || d.getUint16(0) !== 0xffd8) return null;
  for (let o = 2; o + 10 < d.byteLength && d.getUint8(o) === 0xff;) {
    const mark = d.getUint8(o + 1), len = d.getUint16(o + 2); if (mark === 0xda) return null;
    if (mark === 0xe1 && d.getUint32(o + 4) === 0x45786966) { try { return tiff(new DataView(buf, o + 10, Math.min(len - 8, d.byteLength - o - 10))); } catch { return null; } }
    o += 2 + len;
  }
  return null;
}
function tiff(d) {
  const le = d.getUint16(0) === 0x4949, u16 = (o) => d.getUint16(o, le), u32 = (o) => d.getUint32(o, le), W = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
  const ifd = (o) => { const out = {}; for (let i = 0, n = u16(o); i < n; i++) { const e = o + 2 + i * 12, type = u16(e + 2), c = u32(e + 4), at = (W[type] || 1) * c > 4 ? u32(e + 8) : e + 8; out[u16(e)] = type === 2 ? Array.from({ length: c }, (_, k) => String.fromCharCode(d.getUint8(at + k))).join('').replace(/\0.*$/s, '').trim() : type === 5 ? Array.from({ length: Math.min(c, 8) }, (_, k) => u32(at + k * 8) / u32(at + k * 8 + 4)) : type === 3 ? u16(at) : u32(at); } return out; };
  const a = ifd(u32(4)), x = a[0x8769] ? ifd(a[0x8769]) : {}, g = a[0x8825] ? ifd(a[0x8825]) : {}, out = {};
  const t = /^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d:\d\d)/.exec(x[0x9003] || a[0x0132] || ''); if (t) out.taken = `${t[1]}-${t[2]}-${t[3]} ${t[4]}`;
  if (x[0xa405] > 0) out.lens = x[0xa405]; // focal length as on a 35 mm camera
  if (a[0x010f] || a[0x0110]) out.camera = [a[0x010f], a[0x0110]].filter(Boolean).join(' ');
  if (Array.isArray(g[2]) && Array.isArray(g[4])) { const deg = (v, neg) => (v[0] + v[1] / 60 + v[2] / 3600) * (neg ? -1 : 1), lat = deg(g[2], g[1] === 'S'), lng = deg(g[4], g[3] === 'W'); if (Number.isFinite(lat + lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng)) out.place = { lat, lng }; }
  return Object.keys(out).length ? out : null;
}

// ---- the report: one page that opens anywhere, with every claim traceable to its source
const clock = (s) => { s = Math.floor(s); const p = (n) => String(n).padStart(2, '0'); return `${s >= 3600 ? Math.floor(s / 3600) + ':' : ''}${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`; };
export const pointer = (f) => [f.at?.t0 != null && `en ${clock(f.at.t0)}${f.at.t1 > f.at.t0 + 1 ? ` a ${clock(f.at.t1)}` : ''}`, f.at?.page && `página ${f.at.page}`, f.when, f.place && `${f.place.lat.toFixed(5)}, ${f.place.lng.toFixed(5)}`].filter(Boolean).join(', ');
export function report({ label, meta, findings, sources, subjects }, opt = {}, TOOLS = {}) {
  const text = toShown(meta.writeup, findings), by = new Map(findings.map(f => [f.n, f])), cited = new Set([...text.matchAll(CITE)].map(m => +m[1]));
  const checked = findings.filter(f => f.status === 'checked'), leads = findings.filter(f => f.status === 'lead' && (opt.leads || cited.has(f.n))), out = findings.filter(f => f.status === 'dismissed' && (opt.dismissed || cited.has(f.n)));
  const shown = new Set([...checked, ...leads, ...out].map(f => f.n)), used = sources.filter(s => [...checked, ...leads, ...out].some(f => f.source === s.id));
  const inline = (p) => esc(p).replace(CITE, (m, n) => { const f = by.get(+n); return f && shown.has(+n) ? `<a class="c ${f.status}" href="#F${n}">F${n}${f.status === 'checked' ? '' : f.status === 'lead' ? ', sin verificar' : ', descartado'}</a>` : m; }).replace(/\n/g, '<br>');
  const body = paragraphs(text).map(p => isHeading(p) ? `<h3>${esc(p.replace(/^#+ /, ''))}</h3>` : `<p>${inline(p)}</p>`).join('\n');
  const item = (f) => { const s = sources.find(x => x.id === f.source), tool = TOOLS[f.tool] || f.tool, last = [...(f.history || [])].reverse().find(h => h.status === f.status);
    return `<li id="F${f.n}"><span class="n">F${f.n}</span><div>${opt.pictures && f.thumb ? `<img src="${esc(f.thumb)}" alt="">` : ''}<b>${esc(f.title)}</b>${pointer(f) ? `<div class="m">${esc(pointer(f))}</div>` : ''}${f.text ? `<p>${esc(f.text)}</p>` : ''}${f.note ? `<p>${esc(f.note)}</p>` : ''}<dl>
<dt>Fuente</dt><dd>${s ? `<a href="#S${s.n}">S${s.n}</a> ${esc(s.name)}` : 'No se registró'}</dd>${f.subjects?.length ? `<dt>Se refiere a</dt><dd>${esc(names(f.subjects, subjects))}</dd>` : ''}${safeUrl(f.link) ? `<dt>Enlace</dt><dd><a href="${esc(f.link)}">${esc(f.link)}</a></dd>` : ''}
<dt>Encontrado con</dt><dd>${esc(tool || 'a mano')}${f.made?.by ? `, sugerido por ${esc(f.made.by)}` : ''}</dd>${f.status === 'checked' ? `<dt>Verificado</dt><dd>${esc(f.how)}${last ? ` (${esc(last.at.slice(0, 10))}${opt.people && last.who ? `, ${esc(last.who)}` : ''})` : ''}</dd>` : f.status === 'dismissed' ? `<dt>Descartado porque</dt><dd>${esc(f.how)}</dd>` : ''}</dl></div></li>`; };
  const part = (title, intro, list) => list.length ? `<h2>${title}</h2><p class="m">${intro}</p><ol>${list.map(item).join('\n')}</ol>` : '';
  const machine = [...new Set([...checked, ...leads].map(f => f.made?.by).filter(Boolean))];
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"><title>${esc(meta.title || label)}</title><style>
body{font:16px/1.55 system-ui,sans-serif;color:#0f1720;max-width:76ch;margin:0 auto;padding:32px 20px}h1{line-height:1.15;margin:0 0 6px}h2{margin:36px 0 4px;border-top:2px solid #0f1720;padding-top:12px}ol{list-style:none;padding:0;margin:0}li{display:grid;grid-template-columns:44px minmax(0,1fr);padding:12px 0;border-top:1px solid #cdd3db;break-inside:avoid}li p{margin:6px 0}.n{font-weight:700}.m{color:#4b5563;font-size:14px}dl{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:2px 12px;margin:6px 0 0;font-size:14px}dt{color:#4b5563}dd{margin:0;overflow-wrap:anywhere}img{max-width:220px;max-height:160px;float:right;margin:0 0 8px 12px}a{color:#1747a6}.c{font-size:.82em;font-weight:700;text-decoration:none;border:1px solid;border-radius:3px;padding:0 4px;white-space:nowrap}.c.lead{color:#9a5200}.c.dismissed{color:#b3261e}code{font-size:13px;overflow-wrap:anywhere}:target{background:#fff6c9}
</style></head><body><h1>${esc(meta.title || label)}</h1><p class="m">${new Date().toISOString().slice(0, 10)}${opt.people && meta.who ? `, preparado por ${esc(meta.who)}` : ''}</p>${meta.question ? `<p><b>Pregunta:</b> ${esc(meta.question)}</p>` : ''}
${body}
${part('Hallazgos verificados', 'Cada uno fue verificado por una persona de la forma que se indica.', checked)}${part('Pistas que nadie ha verificado', 'Pueden ser erróneas. Se incluyen para que quien lea vea qué sigue abierto.', leads)}${part('Considerado y descartado', 'Se conserva para que quien lea vea qué se examinó y por qué se descartó.', out)}
${used.length ? `<h2>Fuentes</h2><p class="m">El SHA-256 es una huella digital del archivo: quien tenga el mismo archivo puede calcularla de nuevo y compararla.</p><ol>${used.map(s => `<li id="S${s.n}"><span class="n">S${s.n}</span><div><b>${esc(s.name)}</b><dl>${safeUrl(s.url) ? `<dt>Dirección</dt><dd><a href="${esc(s.url)}">${esc(s.url)}</a></dd>` : ''}${s.sha256 ? `<dt>SHA-256</dt><dd><code>${esc(s.sha256)}</code></dd>` : ''}${s.collected ? `<dt>Recopilado</dt><dd>${esc(s.collected)}${opt.people && s.collector ? `, ${esc(s.collector)}` : ''}</dd>` : ''}${s.how ? `<dt>Cómo</dt><dd>${esc(s.how)}</dd>` : ''}</dl></div></li>`).join('\n')}</ol>` : ''}
<h2>Cómo se hizo</h2><p>Cuando se escribió esta página, los hallazgos del caso eran: verificados, ${checked.length}; sin verificar, ${findings.filter(f => f.status === 'lead').length}; descartados, ${findings.filter(f => f.status === 'dismissed').length}.${machine.length ? ` Algunos los sugirieron modelos o herramientas informáticas: ${esc(machine.join('; '))}. Pueden equivocarse y pasar cosas por alto.` : ''} La marca de verificado registra lo que una persona dice haber hecho; el caso no lo demuestra.</p></body></html>`;
}
