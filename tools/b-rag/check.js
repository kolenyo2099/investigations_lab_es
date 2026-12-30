// Compares an answer with the passages it cites. It looks for words, numbers and quotes;
// it cannot tell whether a sentence means the same as its passage, or whether the passage is true.
import { fold, sentences } from './prep.js';

export const CITE = /\[([^\[\]\n]{1,80})\]/g;
export const idsIn = (s) => (s.match(/D\d+\s*-\s*C\d+/g) || []).map((x) => x.replace(/\s/g, ''));

const WORDS = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
// Spanish too, without accents, as fold() leaves them. From two on: "un" and "una" are also the article.
const PALABRAS = 'cero . dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte'.split(' ');
// Decimal digits of any script: Unicode keeps each set of ten in order, starting with its zero.
const ZEROS = [0x30, 0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xe50, 0xed0, 0xf20, 0x1040, 0x17e0, 0xff10];
const digits = (s) => s.replace(/\p{Nd}/gu, (c) => { const v = c.codePointAt(0), z = ZEROS.find((k) => v >= k && v < k + 10); return z === undefined ? c : String(v - z); });
// 1,200 and 1.200 and 1 200 are the same number; 7.5 and 7,5 as well.
export const numbers = (s) => (digits(s).match(/\d+(?:[.,:٫٬\u00a0\u202f ]\d{3}(?!\d))+|\d+(?:[.,:٫]\d+)*/g) || []).map((x) => x.replace(/[.,٫٬\u00a0\u202f ](?=\d{3}(?!\d))/g, '').replace(/[,٫]/g, '.').replace(/^0+(?=\d)/, ''));

const script = (s) => ['Latin', 'Cyrillic', 'Greek', 'Arabic', 'Hebrew', 'Han', 'Devanagari', 'Hangul'].map((k) => [k, (s.match(new RegExp(`\\p{Script=${k}}`, 'gu')) || []).length]).sort((a, b) => b[1] - a[1])[0][0];
const names = (s) => {
  const words = [...s.matchAll(/[\p{L}\p{M}][\p{L}\p{M}'’]*/gu)].map((m) => ({ w: m[0], at: m.index }));
  const rest = words.slice(1), up = rest.filter((x) => /^\p{Lu}/u.test(x.w) && x.w.length > 1);
  // In German every noun has a capital, so capitals say nothing about names.
  return up.length > 4 && up.length > rest.length * 0.4 ? [] : up.map((x) => x.w.replace(/['’]s?$/u, ''));
};
const QUOTE = /["“„«]([^"“”„«»]{8,}?)["”“»]/g;

// The answer in sentences; a citation that follows the full stop belongs to the sentence before it.
export function split(answer) {
  const out = [];
  for (const line of answer.split(/\n+/)) {
    const first = out.length;
    // Brackets are hidden from the splitter, which otherwise may break inside them.
    const kept = [], safe = line.replace(CITE, (m) => idsIn(m).length ? `\ue000${kept.push(m) - 1}\ue001` : m);
    for (const s of sentences(safe)) {
      const [, lead, body] = s.match(/^((?:\s*\ue000\d+\ue001[\s.,;]*)*)([\s\S]*)$/);
      if (lead && out.length > first) out[out.length - 1] += ` ${lead.trim()}`; else if (lead) { out.push(lead + body); continue; }
      if (body.trim()) out.push(body.trim());
    }
    for (let i = first; i < out.length; i++) out[i] = out[i].replace(/\ue000(\d+)\ue001/g, (_, n) => kept[n]);
  }
  return out;
}

// passages: [{cid, seen}], where `seen` is all the text the model was given under that ID.
// Returns {sentences, cited, checked, issues: [{sentence, kind: 'uncited'|'number'|'name'|'quote'|'unknown', what, other}], skippedNames}.
export function checkAnswer(answer, passages, decline = '') {
  const by = new Map(passages.map((p) => [p.cid, p])), r = { sentences: 0, cited: 0, checked: 0, issues: [], skippedNames: 0 };
  const src = new Map(passages.map((p) => {
    const f = ` ${fold(p.seen).text} `, n = new Set(numbers(p.seen)); for (const words of [WORDS, PALABRAS]) words.forEach((w, i) => { if (f.includes(` ${w} `)) n.add(String(i)); });
    return [p.cid, { f, n, script: script(p.seen) }];
  }));
  for (const sentence of split(answer)) {
    const ids = [...sentence.matchAll(CITE)].flatMap((m) => idsIn(m[1])), text = sentence.replace(CITE, (m) => (idsIn(m).length ? '' : m)).replace(/^\s*([-*•]|\d{1,3}[.)])\s+/, '').trim();
    if (!/[\p{L}\p{N}]/u.test(text) || (decline && text.includes(decline.replace(/\.$/, ''))) || /^the (documents?|passages?|text) (do|does) not (answer|contain|mention|say)\b/i.test(text) || /^(los?|las?|el) (documentos?|pasajes?|texto) no (responden?|contienen?|mencionan?|dicen?|dice)(?!\p{L})/iu.test(text)) continue;
    r.sentences++;
    const add = (kind, what = '', test) => r.issues.push({ sentence, kind, what, other: test ? passages.filter((p) => !ids.includes(p.cid) && test(src.get(p.cid))).map((p) => p.cid) : [] });
    for (const id of ids) if (!by.has(id)) add('unknown', id);
    const cited = ids.filter((id) => by.has(id)).map((id) => src.get(id));
    if (!cited.length) { if (!ids.length) add('uncited'); continue; }
    r.cited++;
    const need = (kind, what, test) => { r.checked++; if (!cited.some(test)) add(kind, what, test); };
    const quoted = [...text.matchAll(QUOTE)].map((m) => m[1]);
    for (const q of quoted) { const parts = q.split(/\.{3}|…/).map((x) => fold(x).text.trim()).filter(Boolean); need('quote', q, (s) => parts.every((x) => s.f.includes(x))); }
    const plain = quoted.reduce((t, q) => t.replace(q, ' '), text);
    for (const n of new Set(numbers(plain))) need('number', n, (s) => s.n.has(n));
    if (cited.every((s) => s.script !== script(plain))) { if (names(plain).length) r.skippedNames++; continue; }
    // The end of a word may differ, because many languages inflect names.
    for (const w of new Set(names(plain))) { const k = fold(w).text.trim(); need('name', w, (s) => s.f.includes(` ${k.length > 5 ? k.slice(0, -2) : k}`)); }
  }
  return r;
}
