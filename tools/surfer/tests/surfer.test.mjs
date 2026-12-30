// Run: node --test tools/surfer/tests/surfer.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// Some modules look at the page on loading; nothing here draws.
globalThis.window = globalThis; globalThis.HTMLElement = globalThis.Node = class {}; globalThis.addEventListener ||= () => {};
const at = (f) => new URL(`../assets/js/${f}.js`, import.meta.url);
const { findCoAction, timePrecision, momentsOf, createdTogether, METHOD } = await import(at('co-action'));
const { rowsFromPosts, groupEvidence, contextLines, pairEvidence, sameWords, accountIndex, networkOf, packDetection, unpackDetection } = await import(at('evidence'));
const { normalizeRawData, dropRepeats } = await import(at('normalization'));
const { parseTimestamp, convertCSVToUnified } = await import(at('data-loader'));
const { generateInvestigationReport, generateCSVReport } = await import(at('report-generator'));
const { generateCoordinatedCluster, buildDetectionReportCard } = await import(at('synthetic-injection'));
const { mulberry32 } = await import(at('graph-algorithms'));
const { said: says, saySame } = await import(at('cib-algorithms'));
const { ProgressiveFileLoader } = await import(at('performance-utils'));
const { extractUrlCoshareNetwork } = await import(at('network-extraction'));
const { postMatchesNode } = await import(at('post-utils'));
const { setVerdicts } = await import(at('verdicts'));

const T0 = 1772323200 + 37; // 1 March 2026
const row = (user, t, o = {}) => ({ user, t: T0 + t, links: [], repost: null, ...o });
const crowd = (users, posts, days, seed = 1) => { const r = mulberry32(seed); return Array.from({ length: users * posts }, (_, i) => row(`u${i % users}`, Math.floor(r() * days * 86400))); };
const check = (rows, window = 60) => findCoAction(rows, { window });

// The real worker, run in this thread.
globalThis.self = globalThis; let answer; globalThis.postMessage = (m) => { if (m.type === 'complete' || m.type === 'error') answer(m); };
await import(at('cib-worker'));
const detect = (posts, window = 60) => new Promise((ok, no) => { answer = (m) => (m.error ? no(new Error(m.error)) : ok(unpackDetection(m.result))); globalThis.onmessage({ data: { type: 'detect', rows: rowsFromPosts(posts), window, meaning: false } }); });
const sample = readFileSync(new URL('../assets/samples/sample-x-export.ndjson', import.meta.url), 'utf8').trim().split('\n').map(l => JSON.parse(l));

test('one coincidence counts once, however many posts it holds', async () => {
  const once = async (rows) => (await check([...rows, ...crowd(30, 2, 20)])).signals.sync;
  assert.equal((await once([row('a', 100), row('b', 90), row('b', 110)])).need, null, 'one post against two');
  assert.equal((await once([row('a', 0), row('a', 5), row('b', 3), row('b', 8)])).need, null, 'two short threads');
  const r = await check([row('a', 0), row('b', 5), row('a', 90000), row('b', 90020), ...crowd(30, 2, 20)]);
  assert.deepEqual(r.pairs.map(p => [p.a, p.b, p.sync]), [['a', 'b', 2]], 'two separate days do count');
});

test('unrelated accounts are left alone, a planted group is found', async () => {
  let false_ = 0;
  for (let s = 1; s <= 5; s++) false_ += (await check(crowd(800, 5, 7, s))).groups.flat().length;
  assert.ok(false_ <= 8, `${false_} of 4,000 unrelated accounts were grouped`);
  const r = mulberry32(5), ring = Array.from({ length: 48 }, (_, i) => row(`ring${i % 8}`, Math.floor(i / 8) * 90000 + 500 + Math.floor(r() * 40)));
  const g = (await check([...crowd(800, 5, 7), ...ring])).groups[0];
  assert.equal(g.filter(u => u.startsWith('ring')).length, 8);
});

test('the same data gives the same answer', async () => {
  const rows = crowd(300, 6, 5); assert.deepEqual((await check(rows)).signals, (await check(rows)).signals);
});

test('one shared link or repost is not enough, two different ones are', async () => {
  const push = (link, t) => ['a', 'b', 'c'].map((u, i) => row(u, t + i * 10, { links: [link] })), rest = crowd(40, 3, 20);
  let r = await check([...push('x.org/1', 0), ...rest]);
  assert.equal(r.groups.length, 0); assert.equal(r.signals.links.once, 3);
  r = await check([...push('x.org/1', 0), ...push('x.org/1', 200000), ...rest]);
  assert.equal(r.signals.links.need, null, 'the same link twice is one link');
  r = await check([...push('x.org/1', 0), ...push('x.org/2', 200000), ...rest]);
  assert.equal(r.signals.links.need, 2); assert.deepEqual(r.groups, [['a', 'b', 'c']]);
  r = await check([row('a', 0, { repost: '1' }), row('b', 9, { repost: '2' }), ...rest]);
  assert.equal(r.signals.reposts.once, 0, 'two different posts of one account are not the same post');
});

test('groups on different days stay apart', async () => {
  const pair = (a, b, t) => [0, 1, 2].flatMap(k => [row(a, t + k * 9000, { links: [`x.org/${k}`] }), row(b, t + k * 9000 + 20, { links: [`x.org/${k}`] })]);
  const r = await check([...pair('a', 'b', 0), ...pair('c', 'd', 950000)]);
  assert.deepEqual(r.groups.map(g => [...g].sort()), [['a', 'b'], ['c', 'd']]);
});

test('dates without a time of day are not compared', async () => {
  const days = Array.from({ length: 50 }, (_, i) => ({ user: `u${i % 10}`, t: 1772323200 + 86400 * (i % 5), links: [], repost: null }));
  const r = await check(days);
  assert.equal(r.groups.length, 0); assert.equal(r.precision.dateOnly, 50);
  assert.equal(timePrecision(Array.from({ length: 50 }, (_, i) => 1772323200 + 60 * (i + 1))).step, 60);
});

test('moments, creation dates, evidence', () => {
  const m = momentsOf([row('a', 0), row('b', 30), row('a', 500), row('a', 520), row('c', 9000), row('b', 9001)], 60);
  assert.deepEqual(m.map(x => [x.accounts, x.seconds, x.posts.length]), [[2, 30, 2], [2, 1, 2]]);
  assert.equal(createdTogether([10, 20, 90000, 90005, 90010, 0]), 5 - 2); assert.equal(createdTogether([10, 900000]), 0);
  const e = groupEvidence([row('a', 0, { links: ['x'] }), row('b', 5, { links: ['x'] }), row('c', 90000, { links: ['x'] })], 60);
  assert.deepEqual([e.links[0].accounts, e.links[0].seconds], [2, 5], 'an account that posted the link days later is not counted');
});

test('X posts: older exports, wrapped posts, long posts, reposts', () => {
  const user = { rest_id: '7', legacy: { screen_name: 'old', name: 'Old', created_at: 'Mon Mar 02 10:00:00 +0000 2020' } };
  const tweet = (legacy, more = {}) => ({ source_platform: 'twitter.com', data: { rest_id: '99', core: { user_results: { result: user } }, legacy: { full_text: 'hi', created_at: 'Sun Mar 01 10:00:00 +0000 2026', ...legacy }, ...more } });
  const [a, b, c, d] = normalizeRawData([
    tweet({}), { source_platform: 'twitter.com', data: { __typename: 'TweetWithVisibilityResults', tweet: tweet({}).data } },
    tweet({ full_text: 'short…' }, { note_tweet: { note_tweet_results: { result: { text: 'the whole text https://a.org/x' } } } }),
    tweet({ full_text: 'RT @z: hello https://b.org/y', retweeted_status_result: { result: { tweet: { rest_id: '55', core: { user_results: { result: { rest_id: '3', legacy: { screen_name: 'z' } } } } } } } }),
  ]).map(p => p.data);
  assert.equal(a.author.uniqueId, 'old'); assert.equal(a.author.createTime, 1583143200); assert.equal(b.author.id, '7');
  assert.equal(c.desc, 'the whole text https://a.org/x'); assert.equal(c.urls[0].url, 'a.org/x');
  assert.equal(d.repost.postId, '55'); assert.equal(d.repost.targetName, 'z');
  const [r] = rowsFromPosts([{ data: d }]); assert.equal(r.repost, '55'); assert.deepEqual(r.links, [], 'a retweet does not also count as sharing its link');
  assert.equal(dropRepeats(normalizeRawData([tweet({}), tweet({})])).length, 1);
});

test('CSV times and IDs', async () => {
  assert.equal(parseTimestamp('2026-03-01 10:00:05', 'iso'), 1772359205); assert.equal(parseTimestamp('2026-03-01T10:00:05+01:00', 'iso'), 1772355605);
  assert.equal(parseTimestamp('01/03/2026 10:00:05', 'eu'), 1772359205); assert.equal(parseTimestamp('3/1/2026 10:00:05 PM', 'us'), 1772402405);
  assert.equal(parseTimestamp('01/03/2026', 'eu') % 86400, 0); assert.equal(parseTimestamp('1.77E+09', 'unix'), null); assert.equal(parseTimestamp('nonsense', 'iso'), null);
  assert.equal(parseTimestamp('1772359205', 'unix'), 1772359205); assert.equal(parseTimestamp('1772359205000', 'unix-ms'), 1772359205);
  const map = { authorId: 'i', authorUsername: 'n', postId: 'p', timestamp: 't', text: 'x' }, rows = [['1.2E+18', 'ann', '1', '2026-03-01 10:00', 'a'], ['1.2E+18', 'bob', '2', '2026-03-01 10:00', 'b'], ['1.2E+18', 'bob', '2', '2026-03-01 10:00', 'b']];
  const out = await convertCSVToUnified({ headers: ['i', 'n', 'p', 't', 'x'], rows }, map, 'iso');
  assert.deepEqual(out.map(p => p.data.author.id), ['ann', 'bob'], 'rounded IDs do not merge accounts, repeated rows are dropped');
});

const said = (name, desc, more = {}) => ({ data: { desc, author: { id: name, uniqueId: name }, createTime: T0, ...more } });

test('CSV: links from their column, hashtags and names from the text, no author ID needed', async () => {
  const map = { authorUsername: 'n', postId: 'p', timestamp: 't', text: 'x', links: 'l' }, day = '2026-03-01 10:00';
  const rows = [['ann', '1', day, 'Look @bob, #a_b and mail@c.org https://t.co/xyz', 'https://www.a.org/1?utm_source=t https://b.org/2'], ['bob', '2', day, 'see https://c.org/3', '']];
  const [a, b] = (await convertCSVToUnified({ headers: ['n', 'p', 't', 'x', 'l'], rows }, map, 'iso')).map(p => p.data);
  assert.equal(a.author.id, 'ann'); assert.deepEqual(a.urls.map(u => u.url), ['a.org/1', 'b.org/2'], 'the short link in the text stands for one of them'); assert.deepEqual(b.urls.map(u => u.url), ['c.org/3']);
  assert.deepEqual(a.challenges.map(h => h.title), ['a_b']); assert.deepEqual(a.textExtra.map(m => m.userUniqueId), ['bob']);
});

test('two accounts: every number says the same', async () => {
  const link = (k) => ({ links: [`x.org/${k}`] }), rows = [row('a', 0, link(1)), row('b', 30, link(1)), row('a', 50), row('b', 100), row('a', 125, link(2)), row('b', 170, link(2)), ...[1, 2, 3].flatMap(k => [row('a', k * 9000, link(k + 2)), row('b', k * 9000 + 9, link(k + 2))])];
  const [pair] = (await check([...rows, ...crowd(30, 2, 20)])).pairs, e = pairEvidence(rows, 'a', 'b', { window: 60, precision: { dateOnly: 0 } });
  assert.deepEqual([pair.sync, pair.links], [e.moments.length, e.links.length]); assert.equal(groupEvidence(rows, 60).moments.length, pair.sync);
  assert.equal(groupEvidence([row('a', -37 - 86400), row('b', -37 - 86400)], 60, 1).moments.length, 0, 'a date without a time is not a time together');
});

test('the same words, whatever stands around them', () => {
  const posts = [said('ann', 'This tradegy is on #FSIS https://a.org/1'), said('bob', '@ann this tradegy is on! #KochFarms'), said('cat', 'RT @ann: This tradegy is on'), said('ann', 'This tradegy is on'), said('dan', 'so sad'), said('eve', 'So sad!')];
  assert.deepEqual(sameWords(posts, posts[0]), ['bob']); assert.deepEqual(sameWords(posts, posts[4]), [], 'a few words are too common to say anything');
});

test('a link in the network leads to its posts', async () => {
  const posts = [said('ann', '', { urls: [{ url: 'a.org/1' }] }), said('bob', '', { urls: [{ url: 'a.org/1' }, { url: 'b.org' }] })], net = await extractUrlCoshareNetwork(posts), dot = net.nodes.find(n => n.id === 'url_a.org/1');
  assert.deepEqual([dot.type, dot.count], ['link', 2]); assert.equal(posts.filter(p => postMatchesNode(p, dot)).length, 2);
});

test('the example: what its steps and the README say', async () => {
  const table = await new ProgressiveFileLoader(() => {}, () => {}).loadCSV(new Blob([readFileSync(new URL('../samples/thanksgiving-2015.csv', import.meta.url))]));
  const posts = await convertCSVToUnified(table, { authorUsername: 'author', postId: 'tweet_id', timestamp: 'publish_date', text: 'content', links: 'links', followers: 'followers' }, 'us'), kind = new Map(table.rows.map(r => [r[0], r[6]]));
  assert.deepEqual([posts.length, new Set(posts.map(p => p.data.author.id)).size], [6463, 150]);
  const one = await detect(posts), five = await detect(posts, 300), size = (d) => [d.suspiciousUsers.size, Math.round(d.chanceAccounts)];
  assert.deepEqual([size(one), size(five), size(await detect(posts, 1800))], [[62, 12], [59, 13], [75, 39]]); assert.equal([...five.suspiciousUsers].filter(u => one.suspiciousUsers.has(u)).length, 57);
  assert.deepEqual(one.groups.map(g => [g.users.length, g.times]), [[2, 334], [60, 65]]); assert.ok(one.groups[1].users.every(u => kind.get(u) === 'Fearmonger')); assert.equal([...kind.values()].filter(k => k === 'Fearmonger').length, 107);
  const before = await detect(posts.filter(p => p.data.createTime < Date.UTC(2015, 10, 26) / 1000)); assert.deepEqual([...before.names.values()].sort(), ['SCREAMYMONKEY', 'SPECIALAFFAIR']);
});

test('the sample: its twelve planted accounts and nobody else', async () => {
  const posts = dropRepeats(normalizeRawData(sample)), det = await detect(posts);
  assert.equal(det.suspiciousUsers.size, 12); assert.ok([...det.names.values()].every(n => n.startsWith('civic_voice_')));
  assert.equal(det.groups[0].context.created, 12); assert.equal(det.groups[0].context.names, 12);
  assert.equal(accountIndex(det).size, 12); assert.equal(networkOf(det, posts).links.length, det.pairs.length);
  assert.deepEqual(unpackDetection(JSON.parse(JSON.stringify(packDetection(det)))), det);
  assert.equal(unpackDetection({ suspiciousUsers: ['1'], userScores: [['1', 80]] }), null, 'results of the older method are dropped'); assert.equal(METHOD, 2);
});

test('what a post says, without what surrounds it', () => {
  assert.equal(says('#DogThanking Rotten #turkey for Thanksgiving_dinner. Enjoy your meal! #foodpoisoning, #USDA! https://t.co/abc'), 'Rotten turkey for Thanksgiving dinner. Enjoy your meal!');
  assert.equal(says('.@someone @other_1 The bridge is closed until March'), '. The bridge is closed until March');
  assert.equal(says('@someone so true, thank you https://t.co/abc #news'), '', 'four words'); assert.equal(says('#one #two #three #four #five #six'), ''); assert.equal(says(null), '');
  for (const t of ['港口的大桥将关闭维修到三月', 'สะพานที่ท่าเรือจะปิดซ่อมจนถึงเดือนมีนาคม', 'جسر الميناء مغلق للإصلاح حتى آذار']) assert.equal(says(`#x ${t}`), t); // two of these languages have no spaces between words
  assert.ok(says('word '.repeat(5000)).length <= 500);
});

test('posts that say nearly the same: every pair, and each post in one set', async () => {
  const dims = 384, n = 400, r = mulberry32(3), m = new Float32Array(n * dims), users = Array.from({ length: n }, (_, i) => new Set(i % 50 ? [`u${i % 23}`] : [`u${i % 23}`, 'v']));
  for (let i = 0; i < n; i++) { const c = mulberry32(100 + i % 40); let s = 0; for (let d = 0; d < dims; d++) { m[i * dims + d] = c() - 0.5 + 0.55 * (r() - 0.5); s += m[i * dims + d] ** 2; } for (let d = 0; d < dims; d++) m[i * dims + d] /= Math.sqrt(s); }
  const near = (i, j) => { let s = 0; for (let d = 0; d < dims; d++) s += m[i * dims + d] * m[j * dims + d]; return s; }, LIMIT = 0.77, like = users.map(u => u.size - 1);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j && near(i, j) >= LIMIT && new Set([...users[i], ...users[j]]).size > 1) like[i]++;
  const got = await saySame(m, users, dims, LIMIT), all = got.sets.flat();
  assert.deepEqual([...got.like], like, 'the shortcut leaves nothing out'); assert.ok(like.some(x => x > 2) && like.some(x => x < 9), 'neither all nor none');
  assert.equal(new Set(all).size, all.length); assert.ok(got.sets.length > 10);
  for (const [first, ...rest] of got.sets) { assert.ok(rest.every(j => near(first, j) >= LIMIT)); assert.ok(new Set([first, ...rest].flatMap(k => [...users[k]])).size > 1); }
  const own = await saySame(m, users.map(() => new Set(['only one'])), dims, LIMIT); assert.deepEqual([own.sets.length, Math.max(...own.like)], [0, 0], 'nobody agrees with themselves');
});

test('planted test posts are found', async () => {
  const { posts, accountIds } = generateCoordinatedCluster({ size: 6, postsPerAccount: 8, baseTime: 1772400000 });
  const card = buildDetectionReportCard(accountIds, await detect([...normalizeRawData(sample), ...posts]));
  assert.equal(card.caught, 6); assert.deepEqual(card.hits.map(h => h[0]), ['sync', 'links']);
});

test('the report and CSV give counts, escape what platforms send, and pass no judgement', async () => {
  const evil = '=cmd<script>alert(1)</script>';
  const posts = [0, 1, 2].flatMap(k => ['1', '2'].map((id, i) => ({ platform: 'csv', data: { id: `${k}${id}`, createTime: T0 + k * 90000 + i * 9, desc: `${evil} ${k}`, urls: [{ url: `x.org/${k}"><img src=x>` }], author: { id, uniqueId: id === '1' ? evil : 'bob' }, authorStats: { followerCount: 5 }, _csv: { url: 'javascript:alert(1)' } } })));
  const det = await detect(posts); assert.equal(det.groups.length, 1);
  setVerdicts([['2', { v: 'unsure', note: 'Read <b>all</b>' }]]);
  const html = generateInvestigationReport(det, posts, { file: '<i>.csv', platform: 'CSV', duplicates: 2, minEngagement: 0, made: new Date(0) });
  assert.ok(!/<script|<img|<i>\.csv|javascript:|<b>all/.test(html)); assert.ok(html.includes('Read &lt;b&gt;all&lt;/b&gt;')); assert.ok(html.includes('se omitieron: 2.'));
  assert.ok(!/puntuaci|riesgo|sospechos|coordinad|recomend|probable|hallazgo/i.test(html.replace(/<style>[\s\S]*?<\/style>/, '')), 'no judgement words');
  assert.ok(!/(src|href)="http/.test(html), 'loads nothing');
  const csv = generateCSVReport(det, posts).trim().split('\r\n');
  assert.equal(csv.length, 3); assert.ok(csv.some(l => l.includes(`"'${evil}"`))); assert.ok(csv.some(l => l.includes('"No se puede saber"')));
  const none = await detect(posts.slice(0, 2)); assert.equal(none.groups.length, 0);
  assert.ok(generateInvestigationReport(none, posts.slice(0, 2), { file: 'x', made: new Date(0) }).includes('no alcanzado'), 'a report with no groups still opens');
});

test('posts that say nearly the same: nothing is left unsaid, in the report and in a saved project', async () => {
  const posts = [0, 1, 2].flatMap(k => ['ann', 'bob'].map((u, i) => ({ platform: 'csv', data: { id: `${k}${u}`, createTime: T0 + k * 90000 + i * 9, desc: `The bridge <b>${k}</b> is closed until March, says ${u}`, urls: [], author: { id: u, uniqueId: u } } })));
  const det = await detect(posts), report = () => generateInvestigationReport(det, posts, { file: 'x.csv', made: new Date(0) }); assert.equal(det.said, null);
  assert.ok(report().includes('No se comparó')); assert.ok(!contextLines(det.groups[0]).some(l => /significado/.test(l)));
  det.said = { failed: true, why: '' }; assert.ok(report().includes('No se comparó'));
  det.groups[0].context.meaning = 0; assert.ok(contextLines(det.groups[0]).some(l => /^Ninguna cuenta publicó textos con casi el mismo significado/.test(l)));
  det.said = { posts: 5, left: 1, accounts: 2, sets: [{ i: 1, posts: [0, 1, 3], accounts: 2, texts: 3 }] };
  const kept = unpackDetection(JSON.parse(JSON.stringify(packDetection(det)))); assert.deepEqual(kept.said, det.said);
  const html = report(), part = html.slice(html.indexOf('<h2>Publicaciones que dicen casi lo mismo'), html.indexOf('<h2>Cómo se contó'));
  assert.match(part, /<dt>publicaciones leídas<\/dt><dd>5<\/dd>/); assert.match(part, /The bridge &lt;b&gt;0&lt;\/b&gt; is closed until March, says bob<details><summary>3 publicaciones/); assert.equal(part.match(/@bob/g).length, 2);
  assert.match(html, /leyó 5 publicaciones para esto y dejó fuera 1, que/); assert.ok(!html.includes('No se comparó'));
  assert.ok(!/puntuaci|riesgo|sospechos|coordinad|recomend|probable|hallazgo/i.test(html.replace(/<style>[\s\S]*?<\/style>/, '')), 'no judgement words');
});
