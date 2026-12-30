// Web worker for the coordination check, so the page stays responsive.
//   in:  { type: 'detect', rows, window, meaning } | { type: 'ping', pingId }
//   out: { type: 'progress', message } | { type: 'complete', result } | { type: 'error', error } | { type: 'pong', pingId }
// Every post is used; nothing is sampled. Who is in a group is decided in co-action.js alone. Names,
// creation dates and text are then compared inside each group, as context. If asked, a language model also
// finds posts that say nearly the same among all posts in view, whether or not there is a group.

import { METHOD, findCoAction, createdTogether } from './co-action.js';
import { fmt, groupEvidence, plural, rowsByGroup } from './evidence.js';
import { findTemplatePairs, groupSimilarUsernames, said, saySame } from './cib-algorithms.js';

// Multilingual (50+ languages) paraphrase model, pinned to one revision so results stay reproducible.
// The weights come from huggingface.co once and are then kept in the browser cache.
const MODEL = { id: 'Xenova/paraphrase-multilingual-MiniLM-L12-v2', revision: '2c4055b12046f11709e9df2c122e59ffbdc2f900', mb: 135 };
const LIKE_NAME = 0.8, LIKE_WORDS = 0.3, LIKE_MEANING = 0.85, BURST = 5, MIN_TEXT = 20;

const progress = (message) => self.postMessage({ type: 'progress', message });
const yieldNow = () => new Promise(r => setTimeout(r, 0));

let model = null;
const known = new Map(); // what a post says -> its numbers, so that looking again does not read it again
async function load() {
  const { pipeline } = await import('./transformers.min.js'), got = new Map();
  return pipeline('feature-extraction', MODEL.id, { revision: MODEL.revision, quantized: true, progress_callback: (e) => {
    if (e.status !== 'progress') return;
    got.set(e.file, e.loaded);
    progress(`Cargando el modelo de lenguaje: ${Math.round([...got.values()].reduce((a, b) => a + b, 0) / 1e6)} de ${MODEL.mb} MB`);
  } });
}

/** The numbers of each text, as the rows of a table. Each is read alone, because texts that are read together change one another's numbers.
 *  ponytail: one reader, about 70 posts a second on a fast laptop; several workers would be faster, at some 300 MB of memory each. */
async function read(texts) {
  if (known.size > 1e5) known.clear();
  const fresh = texts.filter(t => !known.has(t));
  if (fresh.length) model ||= await load();
  const start = performance.now();
  let told = 0;
  for (let i = 0; i < fresh.length; i++) {
    known.set(fresh[i], Float32Array.from((await model(fresh[i], { pooling: 'mean', normalize: true })).data));
    const now = performance.now(), left = (now - start) / (i + 1) * (fresh.length - i - 1) / 6e4; // minutes
    if (now - told < 300) continue;
    told = now;
    progress(`Leyendo lo que dicen las publicaciones: ${fmt(i + 1)} de ${fmt(fresh.length)}, ${left < 0.8 ? 'queda menos de un minuto' : `tiempo restante aproximado: ${plural(Math.round(left), 'minuto')}`}`);
  }
  return table(texts);
}
const table = (texts) => { const dims = known.get(texts[0]).length, m = new Float32Array(texts.length * dims); texts.forEach((t, i) => m.set(known.get(t), i * dims)); return [m, dims]; };

/** text -> the posts with it. Only what accounts wrote themselves: a repost says the same by nature. */
function byText(rows, what) {
  const by = new Map();
  for (const r of rows) { const t = r.own && what(r.text); if (t) by.has(t) ? by.get(t).push(r) : by.set(t, [r]); }
  return [[...by.keys()], [...by.values()], [...by.values()].map(l => new Set(l.map(r => r.user)))];
}

/** Sets of posts in view, from different accounts, that say nearly the same. */
async function sayings(rows) {
  const [texts, posts, users] = byText(rows, said), all = posts.flat().length, who = new Set();
  if (!all) return { posts: 0, left: rows.length, accounts: 0, sets: [] };
  const [m, dims] = await read(texts), { sets } = await saySame(m, users, dims, LIKE_MEANING, yieldNow, (part) => progress(`Comparando lo que dicen las publicaciones: ${Math.round(100 * part)} %`));
  const out = sets.map(set => {
    const mine = set.flatMap(k => posts[k]).sort((a, b) => (a.t || 1e12) - (b.t || 1e12)), accounts = new Set(mine.map(r => r.user));
    accounts.forEach(u => who.add(u));
    return { i: posts[set[0]][0].i, texts: set.length, accounts: accounts.size, posts: mine.map(r => r.i) }; // i: a post with the words that the others are closest to
  });
  return { posts: all, left: rows.length - all, accounts: who.size, sets: out.sort((a, b) => b.accounts - a.accounts || b.posts.length - a.posts.length) };
}

/** Accounts that wrote the same as another account of the group: in wording and, if the posts were read, in meaning. */
async function sameText(rows, meaning) {
  const [texts, , users] = byText(rows, t => t.length >= MIN_TEXT && t);
  const cross = (i, j) => users[i].size > 1 || users[j].size > 1 || [...users[i]][0] !== [...users[j]][0];
  const like = users.map(u => u.size - 1);
  (await findTemplatePairs(texts.map(text => ({ text })), LIKE_WORDS, 5, cross, yieldNow)).forEach(({ i, j }) => { like[i]++; like[j]++; });
  const count = (list, n) => new Set(list.flatMap((u, i) => (n[i] ? [...u] : []))).size, text = count(users, like);
  if (!meaning) return { text };
  const [what, , whose] = byText(rows, said);
  if (!what.length) return { text, meaning: 0 };
  const [m, dims] = table(what);
  return { text, meaning: count(whose, (await saySame(m, whose, dims, LIKE_MEANING, yieldNow)).like) };
}

const hasBurst = (times, window) => { const s = times.filter(t => t > 0).sort((a, b) => a - b); return s.some((t, i) => i >= BURST - 1 && t - s[i - BURST + 1] <= window); };

async function detect(rows, window, meaning) {
  progress('Contando cuántas veces actúan juntas las cuentas');
  const r = await findCoAction(rows, { window, yieldFn: yieldNow, onProgress: (n, all) => progress(`Comparando con el azar: ronda ${n} de ${all}`) });

  let same = null;
  if (meaning) try { same = await sayings(rows); } catch (err) { same = { failed: true, why: model ? err.message : '' }; } // everything else still stands

  const names = new Map(), groups = r.groups.map(users => ({ users }));
  const parts = rowsByGroup(rows, groups);
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i], mine = parts[i], label = `Grupo ${i + 1} de ${groups.length}`;
    progress(`${label}: comparando nombres y textos`);
    const e = groupEvidence(mine, window, r.precision.dateOnly), created = new Map(), times = new Map();
    for (const x of mine) { names.set(x.user, x.name); if (x.created) created.set(x.user, x.created); if (!times.has(x.user)) times.set(x.user, []); times.get(x.user).push(x.t); }
    Object.assign(g, { posts: mine.length, times: e.moments.length, links: e.links.length, reposts: e.reposts.length });
    const alike = await groupSimilarUsernames(g.users.map(u => [u, names.get(u)]), LIKE_NAME, yieldNow);
    g.context = {
      created: createdTogether([...created.values()]), createdKnown: created.size,
      names: alike.reduce((n, a) => n + a.length, 0),
      bursts: [...times.values()].filter(t => hasBurst(t, window)).length,
    };
    Object.assign(g.context, await sameText(mine, same && !same.failed));
    await yieldNow();
  }
  // Most evidence first: times together, then shared links and reposts, then size.
  groups.sort((a, b) => b.times - a.times || (b.links + b.reposts) - (a.links + a.reposts) || b.users.length - a.users.length);

  const { signals, pairs, chanceAccounts, precision, usable, used, rounds, shift, accounts } = r;
  return { method: METHOD, window, said: same, posts: rows.length, accounts, suspiciousUsers: groups.flatMap(g => g.users), names: [...names], groups, pairs, signals, chanceAccounts, precision, usable, used, rounds, shift };
}

self.onmessage = async ({ data: m }) => {
  if (m.type === 'ping') return self.postMessage({ type: 'pong', pingId: m.pingId });
  if (m.type !== 'detect') return;
  try { self.postMessage({ type: 'complete', result: await detect(m.rows, m.window, m.meaning) }); }
  catch (error) { self.postMessage({ type: 'error', error: error.message }); }
};
