// Web Worker for importing Zeeschuimer NDJSON/JSON exports.
//
// Reading, JSON parsing, normalization and the columnar index all run here, so a
// 50k-post file never blocks the page. Posts come back in batches (each one a
// small structured-clone hop on the main thread), then the index with its typed
// arrays transferred.
//
//   in:  { file }
//   out: { type: 'progress', percent, message }*
//        { type: 'posts', posts }*
//        { type: 'done', index, platformCounts, repeats }
//        { type: 'error', error }

import { ProgressiveFileLoader, buildColumnarIndex } from './performance-utils.js';
import { normalizeRawData, dropRepeats } from './normalization.js';

const BATCH = 5000;
const progress = (percent, message) => self.postMessage({ type: 'progress', percent, message });

self.onmessage = async ({ data: { file } }) => {
  try {
    const loader = new ProgressiveFileLoader((pct) => { if (pct <= 50) progress(pct, `Leyendo el archivo: ${Math.round(pct * 2)} %`); }, null);
    let parsed = await loader.loadNDJSON(file);
    // A file that is one JSON array (not one post per line) parses as one item.
    if (parsed.length === 1 && Array.isArray(parsed[0])) parsed = parsed[0];

    const posts = [], seen = new Set();
    const platformCounts = {};
    for (let i = 0; i < parsed.length; i += BATCH) {
      const batch = dropRepeats(normalizeRawData(parsed.slice(i, i + BATCH)), seen);
      for (let j = 0; j < batch.length; j++) {
        posts.push(batch[j]);
        const p = batch[j].platform || 'unknown';
        platformCounts[p] = (platformCounts[p] || 0) + 1;
      }
      self.postMessage({ type: 'posts', posts: batch });
      progress(50 + 40 * Math.min(1, (i + BATCH) / parsed.length), `Leyendo publicaciones: ${Math.min(i + BATCH, parsed.length).toLocaleString('es')} de ${parsed.length.toLocaleString('es')}`);
    }
    const repeats = parsed.length - posts.length;
    parsed = null;

    progress(92, 'Indexando autores, hashtags y enlaces');
    const index = buildColumnarIndex(posts);
    const transfer = Object.values(index).filter(v => ArrayBuffer.isView(v)).map(v => v.buffer);
    self.postMessage({ type: 'done', index, platformCounts, repeats }, transfer);
  } catch (error) {
    self.postMessage({ type: 'error', error: error.message });
  }
};
