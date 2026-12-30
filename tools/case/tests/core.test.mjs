import test from 'node:test'; import assert from 'node:assert/strict';
import { parseWhen, parsePlace, toStored, toShown, checkWriteup, csv, report, readExif, readSidekick, safeUrl } from '../core.js';
const id = (n) => `00000000-0000-0000-0000-00000000000${n}`, f = (n, status, more = {}) => ({ id: id(n), n, status, title: `t${n}`, text: '', source: 's', subjects: [], history: [], ...more });
test('dates of any precision, and impossible ones', () => { assert.equal(parseWhen('2024')[1], 'year'); assert.equal(parseWhen('2024-02-29 14:30')[1], 'minute'); assert.equal(parseWhen('2023-02-29'), null); assert.equal(parseWhen('2024-13'), null); assert.equal(parseWhen('last week'), null); });
test('coordinates', () => { assert.deepEqual(parsePlace('31.5, -34.4'), { lat: 31.5, lng: -34.4 }); assert.equal(parsePlace('95, 10'), null); assert.equal(parsePlace('Gaza'), null); });
test('a citation follows its finding when the number changes', () => { const s = toStored('Seen [F2]. Not [F9].', [f(2, 'lead')]); assert.equal(toShown(s, [{ ...f(2, 'lead'), n: 7 }]), 'Seen [F7]. Not [F9].'); assert.equal(toShown(s, []), 'Seen [hallazgo eliminado]. Not [F9].'); });
test('the write-up check asks what each paragraph rests on', () => { const r = checkWriteup('# Title\n\nNothing here.\n\nA [F1] b [F2] c [F3] d [F9].', [f(1, 'checked'), f(2, 'lead'), f(3, 'dismissed')]); assert.deepEqual(r.map(x => x.kind), ['warn', 'warn', 'bad', 'bad']); });
test('spreadsheet cells cannot start a formula; numbers stay numbers', () => { const r = csv([['=HYPERLINK("x")', -5.2, 'a,b']]); assert.match(r, /"'=HYPERLINK\(""x""\)",-5\.2,"a,b"/); });
test('the report escapes what it is given and marks what is unchecked', () => {
  const r = report({ label: 'L', meta: { writeup: `<img onerror=x> [F:${id(1)}] [F:${id(2)}]` }, findings: [f(1, 'checked', { title: '<script>', how: 'Compared', link: 'javascript:alert(1)' }), f(2, 'lead'), f(3, 'lead')], sources: [{ id: 's', n: 1, name: 'a', url: 'javascript:x', sha256: 'ab' }], subjects: [] });
  assert.ok(!/<script>|<img onerror|javascript:/.test(r)); assert.match(r, /F2, sin verificar/); assert.ok(!r.includes('id="F3"'), 'an uncited lead stays out unless asked for');
});
test('only web addresses become links', () => { assert.equal(safeUrl('javascript:x'), ''); assert.equal(safeUrl('https://a.b'), 'https://a.b'); });
test('a damaged photo gives no metadata rather than an error', () => { const b = new Uint8Array(64); b.set([0xff, 0xd8, 0xff, 0xe1, 0, 40, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x49, 0x49, 42, 0, 255, 255, 255, 255]); assert.equal(readExif(b.buffer), null); });
test('date, camera and position from a photo', async () => { const { readFileSync, existsSync } = await import('node:fs'); const p = new URL('./gps.jpg', import.meta.url); assert.ok(existsSync(p)); const b = readFileSync(p); const r = readExif(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); assert.equal(r.taken, '2024-03-05 14:30:00'); assert.equal(r.camera, 'Test Camera One'); assert.ok(Math.abs(r.place.lat + 1.5) < 1e-6 && Math.abs(r.place.lng - 36.75) < 1e-6); });
test('the lens, when the camera wrote it down as on a 35 mm camera', () => {
  const u = (v) => [v & 255, v >> 8 & 255, 0, 0], entry = (tag, type, v) => [tag & 255, tag >> 8, type, 0, 1, 0, 0, 0, ...u(v)], photo = (lens) => { const t = [0x49, 0x49, 42, 0, ...u(8), 1, 0, ...entry(0x8769, 4, 26), ...u(0), 1, 0, ...entry(0xa405, 3, lens), ...u(0)]; return new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, t.length + 8, 0x45, 0x78, 0x69, 0x66, 0, 0, ...t, 0xff, 0xd9, ...new Array(12).fill(0)]).buffer; };
  assert.deepEqual(readExif(photo(26)), { lens: 26 }); assert.equal(readExif(photo(0)), null, '0 means unknown');
});
test('a record from the Sidekick extension: files are checked, odd values are dropped', async () => {
  const { readFileSync } = await import('node:fs'), bytes = readFileSync(new URL('./sample.sidekick.zip', import.meta.url)), r = await readSidekick(new File([bytes], 'a.sidekick.zip'));
  assert.ok(r.sources[0].files.length >= 2); assert.equal(r.findings[0].tool, 'sidekick'); assert.equal(r.findings[0].when, '2026-03-03'); assert.match(r.sources[0].url, /^http/);
  const at = bytes.indexOf('Residents'), hurt = Buffer.from(bytes); hurt[at] ^= 1; await assert.rejects(readSidekick(new File([hurt], 'a')), /se modificó después de guardarse/);
  await assert.rejects(readSidekick(new File([bytes.subarray(0, 900)], 'a')), /No se puede usar/); await assert.rejects(readSidekick(new File(['hello'], 'a')), /No se puede usar/);
});
