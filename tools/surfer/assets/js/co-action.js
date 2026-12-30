/**
 * Who acts together, and how much of it chance explains. Pure: no DOM, no network, tested in Node.
 *
 * Three signals, one rule. For every pair of accounts, count the separate occasions on which
 *   sync     both posted within the time window of each other,
 *   links    both posted the same link within the window (each link counts once),
 *   reposts  both reposted or quoted the same post within the window (each post counts once).
 * A pair acts together when a count reaches the repeats needed.
 *
 * The chance check moves every post by a random amount, up to an hour either way, and counts again,
 * ROUNDS times. That keeps how much each account posts, when it is awake and how a news story swells
 * over hours, and breaks only the minute-by-minute timing. The repeats needed is the smallest number
 * (2 or more) at which no more than CHANCE_SHARE of the pairs would be expected by chance.
 */
import { mulberry32 } from './graph-algorithms.js';

export const METHOD = 2; // results saved by an older method are not comparable and are dropped on opening
export const SIGNALS = ['sync', 'links', 'reposts'];
export const ROUNDS = 20;
export const CHANCE_SHARE = 0.1;
const SHIFT = 3600, MAX_K = 200, MAX_PAIRS = 6e6, MIN_ROUNDS = 5, BUDGET_MS = 20000;
const USER = 2 ** 21; // packs (time, account) in one double: 2^31 seconds x 2^21 accounts < 2^53

/** How finely the times are recorded: 1 second, 60 or 1800; and how many posts have a date without a time. */
export function timePrecision(times) {
  let timed = 0, dateOnly = 0, minutes = 0, halfHours = 0;
  for (const t of times) {
    if (!(t > 0)) continue;
    timed++;
    if (t % 86400 === 0) dateOnly++;
    else { if (t % 60 === 0) minutes++; if (t % 1800 === 0) halfHours++; }
  }
  // A few posts really do fall on midnight; more than 2% of them do not.
  const drop = dateOnly >= 3 && dateOnly > timed * 0.02;
  const rest = timed - dateOnly, most = Math.max(5, rest * 0.95);
  return { timed, dateOnly: drop ? dateOnly : 0, step: halfHours >= most ? 1800 : minutes >= most ? 60 : 1 };
}

/** Count pairs in one list of packed (time, account) events, sorted. `bump(a, b, earlier, later)` per coincidence. */
function sweep(ev, window, bump) {
  let lo = 0;
  for (let i = 1; i < ev.length; i++) {
    const ti = Math.floor(ev[i] / USER), ui = ev[i] % USER;
    while (Math.floor(ev[lo] / USER) < ti - window) lo++;
    for (let j = lo; j < i; j++) {
      const uj = ev[j] % USER;
      if (uj !== ui) bump(ui < uj ? ui : uj, ui < uj ? uj : ui, Math.floor(ev[j] / USER), ti);
    }
  }
}

class PairCounts {
  constructor() { this.at = new Map(); this.n = []; this.last = []; }
  slot(a, b) {
    const key = a * USER + b;
    let s = this.at.get(key);
    if (s === undefined) {
      if (this.at.size >= MAX_PAIRS) throw new Error('Hay demasiadas publicaciones dentro de este margen de tiempo para compararlas. Elige un margen más corto o menos fechas.');
      s = this.n.length; this.at.set(key, s); this.n.push(0); this.last.push(-Infinity);
    }
    return s;
  }
}

/** Separate occasions: after one, neither account counts again until a full window has passed. */
function countTiming(ev, window) {
  const p = new PairCounts();
  sweep(ev, window, (a, b, t0, t1) => { const s = p.slot(a, b); if (t0 >= p.last[s]) { p.n[s]++; p.last[s] = t1 + window; } });
  return p;
}

/** Different items (links, or reposted posts) both accounts posted within the window. */
function countItems(lists, window) {
  const p = new PairCounts();
  lists.forEach((ev, item) => sweep(ev, window, (a, b) => { const s = p.slot(a, b); if (p.last[s] !== item) { p.n[s]++; p.last[s] = item; } }));
  return p;
}

const pack = (t, u) => t * USER + u;

/** Per number of repeats k: how many pairs reach it; and per account, the most it reaches with any one other. */
function tally(p, users) {
  const pairs = new Float64Array(MAX_K + 2), best = new Uint8Array(users);
  p.at.forEach((s, key) => {
    const n = Math.min(MAX_K, p.n[s]), a = Math.floor(key / USER), b = key % USER;
    pairs[n]++;
    if (n > best[a]) best[a] = n;
    if (n > best[b]) best[b] = n;
  });
  for (let k = MAX_K; k > 0; k--) pairs[k] += pairs[k + 1];
  return { pairs, best };
}
const reach = (best, k) => { let n = 0; for (const b of best) if (b >= k) n++; return n; };

/**
 * @param {Array<{user:string,t:number,links?:string[],repost?:string}>} posts
 * @param {{window:number, seed?:number, yieldFn?:Function, onProgress?:Function}} o
 */
export async function findCoAction(posts, { window, seed = 1, yieldFn = null, onProgress = null }) {
  const precision = timePrecision(posts.map(p => p.t));
  const names = [], ids = new Map();
  const idOf = (u) => { let i = ids.get(u); if (i === undefined) { i = names.length; ids.set(u, i); names.push(u); } return i; };
  const events = { sync: [], links: new Map(), reposts: new Map() };
  const used = { links: 0, reposts: 0 };
  const add = (map, item, e) => { let l = map.get(item); if (!l) map.set(item, l = []); l.push(e); };
  // Times recorded only to the minute or half hour cannot support a shorter window.
  const usable = window >= (precision.step > 60 ? precision.step : 1);
  for (const p of posts) {
    const u = idOf(p.user);
    if (p.links?.length) used.links++;
    if (p.repost) used.reposts++;
    if (!usable || !(p.t > 0) || (precision.dateOnly && p.t % 86400 === 0)) continue;
    const e = pack(p.t, u);
    events.sync.push(e);
    for (const l of new Set(p.links || [])) add(events.links, l, e);
    if (p.repost) add(events.reposts, p.repost, e);
  }
  if (names.length >= USER) throw new Error('Hay demasiadas cuentas para compararlas.');

  // Only an item posted more than once can be shared by two accounts.
  const itemsOf = { links: [], reposts: [] }, itemNames = { links: [], reposts: [] };
  for (const s of ['links', 'reposts']) events[s].forEach((l, item) => { if (l.length > 1) { itemsOf[s].push(l); itemNames[s].push(item); } });

  const count = (shift) => {
    const move = (l) => Float64Array.from(l, shift || (e => e)).sort();
    return { sync: countTiming(move(events.sync), window), links: countItems(itemsOf.links.map(move), window), reposts: countItems(itemsOf.reposts.map(move), window) };
  };
  const real = count(null), n = names.length;
  const seen = Object.fromEntries(SIGNALS.map(s => [s, tally(real[s], n)]));

  // Move posts in whole steps, so minute-precise times stay minute-precise and collide as often as real ones.
  const reachShift = Math.max(SHIFT, window * 10), step = precision.step, half = Math.floor(reachShift / step);
  const rng = mulberry32(seed), shift = (e) => e + (Math.floor(rng() * (2 * half + 1)) - half) * step * USER;
  const rounds = [];
  const began = Date.now();
  if (events.sync.length > 1) {
    while (rounds.length < ROUNDS && (rounds.length < MIN_ROUNDS || Date.now() - began < BUDGET_MS)) {
      const c = count(shift);
      rounds.push(Object.fromEntries(SIGNALS.map(s => [s, tally(c[s], n)])));
      if (onProgress) onProgress(rounds.length, ROUNDS);
      if (yieldFn) await yieldFn();
    }
  }
  const R = rounds.length || 1;

  const signals = {};
  for (const s of SIGNALS) {
    const { pairs, best } = seen[s];
    const sum = (k) => rounds.reduce((x, r) => x + r[s].pairs[k], 0);
    let need = null;
    // One is added to the chance count, so that never seeing it in R rounds does not read as impossible.
    for (let k = 2; k <= MAX_K && pairs[k] > 0; k++) if ((sum(k) + 1) / R <= CHANCE_SHARE * pairs[k]) { need = k; break; }
    const at = need || 2;
    signals[s] = {
      need, at, // `at` is what the counts below are for: the repeats needed, or 2 when chance explains them all
      pairs: pairs[at], accounts: reach(best, at),
      chancePairs: sum(at) / R, chanceAccounts: rounds.reduce((x, r) => x + reach(r[s].best, at), 0) / R,
      once: reach(best, 1) - reach(best, 2),
    };
  }

  // Pairs that reach the repeats needed on any signal, with their counts on all three.
  const pairsOut = [], keys = new Set();
  for (const s of SIGNALS) if (signals[s].need) real[s].at.forEach((slot, key) => { if (real[s].n[slot] >= signals[s].need) keys.add(key); });
  keys.forEach(key => {
    const p = { a: names[Math.floor(key / USER)], b: names[key % USER], by: [] };
    for (const s of SIGNALS) { const slot = real[s].at.get(key); p[s] = slot === undefined ? 0 : real[s].n[slot]; if (signals[s].need && p[s] >= signals[s].need) p.by.push(s); }
    pairsOut.push(p);
  });
  const chanceAny = rounds.reduce((x, r) => { let c = 0; for (let u = 0; u < n; u++) if (SIGNALS.some(s => signals[s].need && r[s].best[u] >= signals[s].need)) c++; return x + c; }, 0) / R;

  return { signals, pairs: pairsOut, groups: groupPairs(pairsOut), chanceAccounts: chanceAny, precision, usable, used, rounds: rounds.length, shift: reachShift, accounts: n };
}

/** Accounts connected by pairs, largest group first. */
export function groupPairs(pairs) {
  const up = new Map(), find = (x) => { while (up.get(x) !== x) { up.set(x, up.get(up.get(x))); x = up.get(x); } return x; };
  for (const { a, b } of pairs) { for (const x of [a, b]) if (!up.has(x)) up.set(x, x); up.set(find(a), find(b)); }
  const out = new Map();
  for (const x of up.keys()) { const r = find(x); if (!out.has(r)) out.set(r, []); out.get(r).push(x); }
  return [...out.values()].sort((a, b) => b.length - a.length || (a[0] < b[0] ? -1 : 1));
}

/** The most accounts created within a day of each other. */
export function createdTogether(times, span = 86400) {
  const s = times.filter(t => t > 0).sort((a, b) => a - b);
  let best = 0, lo = 0;
  for (let i = 0; i < s.length; i++) { while (s[i] - s[lo] > span) lo++; best = Math.max(best, i - lo + 1); }
  return best >= 2 ? best : 0;
}

/**
 * Times a group acted together: runs of posts by two or more of its accounts, each within the window of
 * the one before. `posts` are { user, t, ... }; anything else on them is kept.
 */
export function momentsOf(posts, window) {
  const s = posts.filter(p => p.t > 0).sort((a, b) => a.t - b.t), out = [];
  for (let i = 0; i < s.length;) {
    let j = i + 1;
    while (j < s.length && s[j].t - s[j - 1].t <= window) j++;
    const run = s.slice(i, j), users = new Set(run.map(p => p.user));
    if (users.size > 1) out.push({ start: run[0].t, seconds: run[run.length - 1].t - run[0].t, accounts: users.size, posts: run });
    i = j;
  }
  return out;
}
