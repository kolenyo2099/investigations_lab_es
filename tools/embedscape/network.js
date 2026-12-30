// Links, groups and the drawing, off the page. The method itself is in graph.js.
importScripts('../jepajepa/vendor/umap-js-1.4.0.min.js');
const SEED = 42, AROUND = 15;
self.onmessage = async ({ data: { X, n, d, media, kinds } }) => {
  try {
    const G = await import('./graph.js'), say = (p, text) => self.postMessage({ type: 'progress', p, text });
    let rows = 0; const total = n * (1 + Math.max(1, Math.min(5, Math.ceil(1500 / n))));
    const { links, rule, near, few } = G.links(X, n, d, media, { seed: SEED, kinds, onRow: () => { if (++rows % 200 === 0) say((60 * rows) / total, 'Comparando cada elemento con todos los demás y con el azar'); } });
    const { group, held, sizes, hold } = G.groups(links, n, SEED, (r) => say(60 + r / 2, `Buscando grupos, repetición ${r} de ${G.RUNS}`));

    // The drawing starts from the links, whatever their media, and fills up with the closest items of the same medium.
    const k = Math.min(AROUND, n - 1), W = near.W, step = W / near.kinds.length, linked = Array.from({ length: n }, () => []);
    const usual = {}, kind = (i, j) => G.pairKind(media[i], media[j]);
    for (let i = 0; i < n; i++) for (let p = i * W; p < (i + 1) * W; p++) if (near.idx[p] >= 0) { const u = (usual[kind(i, near.idx[p])] ??= [0, 0]); u[0] += 1 - near.sim[p]; u[1]++; }
    const far = (i, j, s) => (1 - s) / (usual[kind(i, j)][0] / usual[kind(i, j)][1] || 1); // distance on the scale of that pair of media
    for (const [a, b, s] of links) { linked[a].push([b, far(a, b, s)]); linked[b].push([a, far(a, b, s)]); }
    const idx = [], dist = [];
    for (let i = 0; i < n; i++) {
      const l = linked[i].sort((x, y) => x[1] - y[1]).slice(0, k - 1), has = new Set([i, ...l.map((x) => x[0])]), own = i * W + near.kinds.indexOf(media[i]) * step;
      const fill = (p, e) => { for (; p < e && l.length < k - 1; p++) { const j = near.idx[p]; if (j >= 0 && !has.has(j)) { has.add(j); l.push([j, far(i, j, near.sim[p])]); } } };
      fill(own, own + step); fill(i * W, (i + 1) * W);
      for (let j = 0; l.length < k - 1; j++) if (!has.has(j)) { has.add(j); l.push([j, 2]); }
      l.sort((x, y) => x[1] - y[1]);
      idx.push([i, ...l.map((x) => x[0])]); dist.push([0, ...l.map((x) => x[1])]);
    }
    const umap = new UMAP.UMAP({ nComponents: 2, nNeighbors: k, minDist: 0.15, random: G.rng(SEED) });
    umap.setPrecomputedKNN(idx, dist);
    const epochs = umap.initializeFit(idx);
    for (let e = 0; e < epochs; e++) { umap.step(); if (e % 20 === 0) say(70 + (28 * e) / epochs, 'Dibujando el mapa'); }
    const xy = umap.getEmbedding(), true_ = G.drawn({ idx: Int32Array.from(idx.flatMap((l) => l.slice(1))), k: k - 1 }, xy, n);
    self.postMessage({ type: 'done', net: { links, held, rule, few, group: [...group], sizes, hold, examples: G.examples(links, group, sizes.length), xy, drawn: true_.reduce((a, b) => a + b, 0) / n } });
  } catch (err) { self.postMessage({ type: 'error', message: err?.message || String(err) }); }
};
