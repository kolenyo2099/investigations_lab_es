import { pipeline, env, LogitsProcessor, StoppingCriteria } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';
import { sentences as split, mark, plainly, digits, letters, UNSURE } from './text.js';

env.allowLocalModels = false;
env.useBrowserCache = true;

// NLLB runs on WASM (q8) so it works in any browser; Gemma needs WebGPU.
const MODELS = {
    nllb: { name: 'Xenova/nllb-200-distilled-600M', task: 'translation', opts: { device: 'wasm', dtype: 'q8' } },
    gemma: { name: 'onnx-community/translategemma-text-4b-it-ONNX', task: 'text-generation', opts: { device: 'webgpu', dtype: 'q4' } },
};

let translator = null;
let activeModel = null;
let currentAbortId = null;

// Per-chunk input token budget. Gemma's generation is capped at max_new_tokens
// below, so its chunks stay small enough that translated output (which can run
// longer than the source) won't get truncated. NLLB gets one sentence at a time,
// and each is shown as soon as it is there.
const MAX_TOKENS = { nllb: 0, gemma: 600 };
const MAX_RETRIES = 2;

/* ─── Token estimation ─── */
function estimateTokens(text) {
    const cjk = (text.match(/[\u3000-\u9fff\uf900-\ufaff]/g) || []).length;
    return Math.ceil(cjk / 1.5 + (text.length - cjk) / 5);
}

/* ─── Build token-aware chunks from paragraphs ───
   Each chunk is an array of whole sentences (never a pre-joined string) so the
   caller can choose how to feed them to the model — see translateWithRetry. */
function buildChunks(text, maxTokens) {
    // Only a blank line counts as a paragraph break. A lone newline is usually just
    // a line-wrap artifact (common in PDF-extracted or copy-pasted text) — otherwise
    // each wrapped line becomes its own "chunk", and translation models reliably
    // hallucinate when fed a sentence fragment.
    const paragraphs = text.replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/);
    const chunks = [];

    for (const rawPara of paragraphs) {
        // A lone newline is just a line-wrap artifact — collapse to a space. (Tried
        // rejoining hyphenated wraps like "under-\nstanding" too, but there's no
        // reliable way to tell that apart from a real compound word split across
        // lines, e.g. "well-\nknown" — got "wellknown" out of a real test. Leaving
        // the hyphen alone is the safe default: worst case is a stray space, not a
        // corrupted word.)
        const para = rawPara.replace(/\s*\n\s*/g, ' ').trim();
        if (!para) continue;

        let bucket = [];
        let bucketTokens = 0;

        for (const s of split(para)) {
            const t = estimateTokens(s);
            if (bucket.length && bucketTokens + t > maxTokens) {
                chunks.push(bucket);
                bucket = [];
                bucketTokens = 0;
            }
            bucket.push(s);
            bucketTokens += t;
        }
        if (bucket.length) chunks.push(bucket);
        chunks.push('\n'); // paragraph boundary marker
    }
    if (chunks.at(-1) === '\n') chunks.pop();
    return chunks;
}

/* ─── One sentence with NLLB ─── */
// How sure the model was: the mean chance it gave to what it wrote, piece by piece. It is far lower where the model makes
// something up than where it translates.
class Sure extends LogitsProcessor {
    sum = 0; n = 0;
    _call(ids, logits) {
        const d = logits[0].data; let max = -Infinity, all = 0;
        for (const v of d) if (v > max) max = v;
        if (Number.isFinite(max) && max !== 0) { for (const v of d) all += Math.exp(v - max); this.sum -= Math.log(all); this.n++; } // 0: the first piece, which only names the language
        return logits;
    }
    get mean() { return this.n ? Math.exp(this.sum / this.n) : 0; }
}
// Small models can fall into a loop and repeat the same words up to the limit, which takes minutes. This stops it.
class Loop extends StoppingCriteria {
    stuck = false;
    _call(ids) {
        return ids.map(l => {
            for (let p = 1, n = l.length; p <= 12; p++) { // the last pieces came round three times or more, in steps of p
                const same = p * Math.max(3, Math.ceil(12 / p)); let i = 0;
                while (i < same && n > same + p && l[n - 1 - i] == l[n - 1 - i - p]) i++;
                if (i === same) return this.stuck = true;
            }
            return false;
        });
    }
}
async function one(text, src, tgt) {
    const sure = new Sure(), loop = new Loop(), [plain, back] = plainly(text, src);
    const [r] = await translator(plain, { src_lang: src, tgt_lang: tgt, num_beams: 1, logits_processor: [sure], stopping_criteria: [loop] });
    return { text: back(r.translation_text.trim()), sure: loop.stuck ? 0 : Math.round(sure.mean * 100), stuck: loop.stuck };
}

/* ─── Translate one chunk (array of sentences) with retry ─── */
async function translateWithRetry(sentences, src, tgt, model) {
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        try {
            if (model === 'gemma') {
                // LLMs handle multi-sentence context well (and can use it for better
                // pronoun/reference resolution), so send the whole chunk as one message.
                const text = sentences.join(' ');
                const messages = [{
                    role: 'user',
                    content: [{ type: 'text', source_lang_code: src, target_lang_code: tgt, text }],
                }];
                const out = await translator(messages, { max_new_tokens: 1024 });
                return { ok: true, text: out[0].generated_text.pop().content };
            }
            // NLLB was trained on single sentences, so translate them one at a time.
            // Not batched: in transformers.js 4.3.2 a batch lets the shorter outputs run
            // on past their end token and invent text.
            const [s] = sentences;
            if (!letters(s)) return { ok: true, text: digits(s) }; // a page number, a row of stars
            const [no, rest] = mark(s);
            let r = await one(rest, src, tgt);
            if (no && r.sure < UNSURE) { // some sentences only work with their number or letter. The surer one counts
                const q = await one(s, src, tgt);
                if (q.sure > r.sure) r = { ...q, text: mark(q.text)[1].replace(/^\d+ /, n => no.includes(n.trim()) ? '' : n) };
            }
            return { ok: true, ...r, text: no + r.text };
        } catch (err) {
            if (attempt === MAX_RETRIES) return { ok: false, error: err.message, original: sentences.join(' ') };
            await new Promise(r => setTimeout(r, 200));
        }
    }
}

/* ─── Message handler ─── */
self.addEventListener('message', async (event) => {
    const msg = event.data;

    if (msg.type === 'load') {
        const model = msg.data?.model === 'gemma' ? 'gemma' : 'nllb';
        try {
            if (model === activeModel && translator) { self.postMessage({ status: 'ready' }); return; }

            if (model === 'gemma' && !navigator.gpu) {
                self.postMessage({ status: 'error', data: 'TranslateGemma necesita WebGPU, que este navegador no ofrece. Usa NLLB-200.' });
                return;
            }

            self.postMessage({ status: 'loading', data: 'Cargando el modelo' });

            if (translator?.dispose) { try { await translator.dispose(); } catch (_) { } }
            translator = null;
            activeModel = null;

            const { name, task, opts } = MODELS[model];
            const init = () => pipeline(task, name, {
                ...opts,
                progress_callback: (e) => {
                    if (e.status === 'progress_total') self.postMessage({ status: 'progress', data: { loaded: e.loaded, total: e.total } });
                },
            });
            try {
                translator = await init();
            } catch (err) {
                // A half-written cache entry is the usual cause; clear what is kept of this model and try once more. Not when the
                // connection failed, and never the models of the other tools, which are in the same cache.
                console.warn('Load failed, retrying', err);
                if (!/fetch|network|failed to load|trying to load/i.test(err?.message || err)) try { const c = await caches.open('transformers-cache'); for (const r of await c.keys()) if (r.url.includes(`/${name}/`)) await c.delete(r); } catch (_) { }
                translator = await init();
            }

            activeModel = model;
            self.postMessage({ status: 'ready' });
        } catch (err) { self.postMessage({ status: 'error', data: err.message }); }

    } else if (msg.type === 'translate') {
        const model = msg.data?.model === 'gemma' ? 'gemma' : 'nllb';
        if (!translator || model !== activeModel) { self.postMessage({ status: 'error', data: 'El modelo no está cargado' }); return; }

        const abortId = msg.abortId || Date.now();
        currentAbortId = abortId;

        try {
            const { text, src_lang, tgt_lang } = msg.data;
            const chunks = buildChunks(text, MAX_TOKENS[model]);
            const translatable = chunks.filter(c => c !== '\n');
            const total = translatable.length;
            let done = 0;

            for (const chunk of chunks) {
                if (currentAbortId !== abortId) { self.postMessage({ status: 'aborted' }); return; }

                if (chunk === '\n') { self.postMessage({ status: 'partial', data: '\n\n' }); continue; }

                done++;
                self.postMessage({ status: 'chunk_progress', data: { current: done, total } });

                const res = await translateWithRetry(chunk, src_lang, tgt_lang, model);
                if (currentAbortId !== abortId) { self.postMessage({ status: 'aborted' }); return; }

                const said = { a: chunk.join(' '), sure: res.sure, stuck: res.stuck, lost: !res.ok }; // what the text came from, and how sure the model was
                if (res.ok) {
                    self.postMessage({ status: 'partial', data: res.text + ' ', said });
                } else {
                    self.postMessage({ status: 'chunk_error', data: { chunk: done, total, error: res.error, original: res.original } });
                    self.postMessage({ status: 'partial', data: `[sin traducir: ${res.original}] `, said });
                }
            }
            self.postMessage({ status: 'complete', data: '' });
        } catch (err) { self.postMessage({ status: 'error', data: err.message }); }

    } else if (msg.type === 'abort') {
        currentAbortId = null;

    }
});
