/* The models. Grounding DINO tiny, fine-tuned on Molmo's pointing, finds the people.
   To cover only people who look hurt or dead, two more models are used and either one is enough:
   - a YOLO26 detector, trained only on hurt people, looks at the whole picture;
   - a DINOv2 classifier judges each person who was found, and each place where the detector had only a faint suspicion.
   To cover everyone apart from some postures, a DINOv2 classifier, trained on Molmo's descriptions, estimates each person's posture.
   Either way, SAM 2.1 tiny traces the outline of whoever may have to be covered. */
import * as ort from "onnxruntime-web/webgpu";
import { nms, pack, packBox, outline, isHurt, leaveUncovered, crops } from "./masks.js";

/* The models live on Hugging Face, and the address names one commit, so visitors always get the files that were tested.
   The browser keeps them after the first visit. Nothing about the video is ever sent there. */
const MODELS = "kolenyo/censorama-2/resolve/de471df6c74a5cf048f7a13e172cf7884a40eabb/";
const here = (p) => new URL(p, import.meta.url), there = (p) => `https://huggingface.co/${MODELS}${p}`;
ort.env.wasm.wasmPaths = here("./vendor/").href;

export let device = "wasm";
let env, AutoModel, Sam2Model, AutoProcessor, RawImage, Tensor; // transformers.js, once it has arrived
let P, SIDE, dino, sam, samProc, posture, text, PO, HU, hurt, yolo;

async function get(p) {
  const url = there(p), shelf = await self.caches?.open("censorama-2").catch(() => {}), kept = await shelf?.match(url);
  if (kept) return kept;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`no se pudo descargar ${p.split("/").pop()} (${r.status})`);
  shelf?.put(url, r.clone()).catch(() => {}); // without room to keep it, the next visit downloads it again
  return r;
}
const json = async (p) => (await get(p)).json();
const sofar = {}; // bytes that have arrived, by file
let report = () => {};
const tell = (name, n) => { sofar[name] = n; report(Object.values(sofar).reduce((a, b) => a + b, 0) / 1e6); };
const progress_callback = (e) => { if (e.status === "progress") tell(e.file, e.loaded); };
async function session(p) {
  const rd = (await get(p)).body.getReader(), parts = [];
  for (let n = 0, r; !(r = await rd.read()).done;) { parts.push(r.value); tell(p, (n += r.value.length)); }
  return ort.InferenceSession.create(new Uint8Array(await new Blob(parts).arrayBuffer()), { executionProviders: [device] });
}

/* Fetches what is still missing for the chosen way of covering: "hurt" or "most". Calls must not overlap.
   `onMB` is told how many megabytes this way of covering has so far. */
export async function load(who, onMB) {
  for (const f in sofar) if (/^(hurt|posture)\//.test(f)) delete sofar[f]; // the other way's own files do not count
  report = onMB;
  if (!env) {
    ({ env, AutoModel, Sam2Model, AutoProcessor, RawImage, Tensor } = await import("@huggingface/transformers")); // index.html says where from
    env.backends.onnx.wasm.wasmPaths = here("./vendor/").href;
    env.remotePathTemplate = `${MODELS}{model}/`; // where "people" and "sam2.1-tiny" are found
  }
  if (!dino) {
    device = navigator.gpu && (await navigator.gpu.requestAdapter()) ? "webgpu" : "wasm";
    P = await json("people/prompt.json");
    SIDE = P.side;
    const ids = (k) => new Tensor("int64", BigInt64Array.from(P[k].map(BigInt)), [1, P[k].length]);
    text = { input_ids: ids("input_ids"), token_type_ids: ids("token_type_ids"), attention_mask: ids("attention_mask") };
    dino = await AutoModel.from_pretrained("people", { device, dtype: "q4f16", progress_callback });
  }
  if (who === "hurt") {
    HU ??= await json("hurt/hurt.json");
    hurt ??= await session("hurt/hurt.onnx");
    yolo ??= await session("hurt/yolo.onnx");
  }
  PO ??= await json("posture/posture.json"); // its last check number is about the outlines, which both ways of covering use
  if (who !== "hurt") posture ??= await session("posture/posture.onnx");
  samProc ??= await AutoProcessor.from_pretrained("sam2.1-tiny");
  sam ??= await Sam2Model.from_pretrained("sam2.1-tiny", { device, dtype: "q4f16", progress_callback });
  if (!proven[who] && !matches(await look(who), (who === "hurt" ? HU : PO).check)) throw new Error("esta tarjeta gráfica dio respuestas erróneas con una imagen de prueba, así que no se puede confiar en ella para cubrir a las personas");
  if (who === "hurt") proven.outlines ??= Math.abs((await lookOutline()) - PO.check.at(-1)) < 0.1; // wrong outlines are not used: the covers are then boxes
  proven[who] = true;
}

/* On some graphics cards a model runs without any error and still returns nonsense, which would look just like "nobody
   here". So before any video is prepared, the models look at one harmless picture (a NASA portrait of the astronaut Eileen
   Collins, upright on the left and on its side on the right), and their answers must be close to the ones they gave when
   they were tested. The numbers are in the `check` lists of hurt.json and posture.json. */
export async function look(who) {
  const bmp = await createImageBitmap(await (await fetch(here("./check.png"))).blob()), c = new OffscreenCanvas(bmp.width, bmp.height);
  c.getContext("2d", { willReadFrequently: true }).drawImage(bmp, 0, 0);
  const [person = nobody] = await detect(c, 0.01, 0.6), box = [{ b: [c.height, 0, c.width, c.height] }], place = (d) => d.b.map((v) => v / c.width);
  if (who === "most") return [person.s, ...place(person), ...(await judge(c, 1, box, PO, posture))[0], (await silhouettes(c, box))[0].n / (c.width * c.height)];
  const [seen = nobody] = await seeHurt(c, 0.001);
  return [person.s, ...place(person), (await judge(c, 1, box, HU, hurt))[0][1], seen.s, ...place(seen)];
}
async function lookOutline() {
  const bmp = await createImageBitmap(await (await fetch(here("./check.png"))).blob()), c = new OffscreenCanvas(bmp.width, bmp.height);
  c.getContext("2d", { willReadFrequently: true }).drawImage(bmp, 0, 0);
  return (await silhouettes(c, [{ b: [c.height, 0, c.width, c.height] }]))[0].n / (c.width * c.height);
}
const nobody = { s: NaN, b: [] };
const proven = {}; // the ways of covering whose models have given the right answers
const matches = (answers, right) => answers.length === right.length && answers.every((v, i) => Math.abs(v - right[i]) < 0.1); // a NaN fails

// Grounding DINO: the picture sits top-left in a 640 square, and pixel_mask marks where it is.
async function detect(canvas, th, overlap) {
  const w = canvas.width, h = canvas.height;
  const rgb = canvas.getContext("2d").getImageData(0, 0, w, h).data;
  const px = new Float32Array(3 * SIDE * SIDE), pm = new BigInt64Array(SIDE * SIDE);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, o = y * SIDE + x;
    for (let c = 0; c < 3; c++) px[c * SIDE * SIDE + o] = (rgb[i + c] / 255 - P.mean[c]) / P.std[c];
    pm[o] = 1n;
  }
  const out = await dino({ pixel_values: new Tensor("float32", px, [1, 3, SIDE, SIDE]),
                           pixel_mask: new Tensor("int64", pm, [1, SIDE, SIDE]), ...text });
  const lg = out.logits.data, bx = out.pred_boxes.data, boxes = [];
  for (let q = 0; q < 900; q++) {
    let m = -Infinity;
    for (let k = 0; k < 256; k++) m = Math.max(m, lg[q * 256 + k]);
    const s = 1 / (1 + Math.exp(-m));
    // A NaN would otherwise read as "nobody here", so stop instead of showing the picture.
    if (Number.isNaN(s)) throw new Error("el detector de personas devolvió un resultado inservible");
    if (s < th) continue;
    const [cx, cy, bw, bh] = bx.slice(q * 4, q * 4 + 4); // fractions of the picture
    boxes.push({ s, b: [(cx - bw / 2) * w, (cy - bh / 2) * h, (cx + bw / 2) * w, (cy + bh / 2) * h] });
  }
  return nms(boxes, overlap);
}

// The YOLO detector: where it sees or suspects a hurt person. The picture sits top-left in a grey 640 square.
async function seeHurt(canvas, th = HU.faint) {
  const w = canvas.width, h = canvas.height, rgb = canvas.getContext("2d").getImageData(0, 0, w, h).data;
  const px = new Float32Array(3 * SIDE * SIDE).fill(114 / 255), seen = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) px[(c * SIDE + y) * SIDE + x] = rgb[(y * w + x) * 4 + c] / 255;
  const o = (await yolo.run({ images: new ort.Tensor("float32", px, [1, 3, SIDE, SIDE]) })).output0.data;
  for (let q = 0, n = o.length / 5; q < n; q++) { // n guesses: all their centres x, then y, widths, heights and scores
    const [cx, cy, bw, bh, s] = [0, 1, 2, 3, 4].map((k) => o[k * n + q]);
    if (Number.isNaN(s)) throw new Error("el detector de personas heridas devolvió un resultado inservible");
    if (s >= th) seen.push({ s, b: [Math.max(0, cx - bw / 2), Math.max(0, cy - bh / 2), Math.min(w, cx + bw / 2), Math.min(h, cy + bh / 2)] });
  }
  return nms(seen, 0.7);
}

/* One classifier's probabilities for each box. The boxes were found in a picture `up` times the size of this one, which
   is not shrunk for judging, because the cut-offs were chosen on pictures at their own size. People are judged 16 at a
   time: a crowd then needs no more graphics memory than a small group, and the next crops are cut while one group runs. */
async function judge(canvas, up, boxes, C, net) {
  const N = C.size, K = C.classes.length, W = canvas.width, H = canvas.height, probs = [];
  if (!boxes.length) return probs;
  const rgba = canvas.getContext("2d").getImageData(0, 0, W, H).data;
  let running = null;
  const collect = async () => {
    const l = (await running).logits.data;
    for (let i = 0; i < l.length; i += K) {
      const e = Array.from(l.slice(i, i + K), Math.exp), z = e.reduce((a, b) => a + b, 0);
      probs.push(e.map((v) => v / z));
    }
  };
  for (let i = 0; i < boxes.length; i += 16) {
    const some = boxes.slice(i, i + 16), px = crops(rgba, W, H, some.map((d) => d.b.map((v) => v / up)), C);
    if (running) await collect();
    running = net.run({ pixels: new ort.Tensor("float32", px, [some.length, 3, N, N]) });
  }
  await collect();
  return probs;
}

// SAM's best of three silhouettes for each box, or the box itself when SAM returns next to nothing. `careful` picks the shape with `outline`.
async function silhouettes(canvas, boxes, careful = false) {
  const w = canvas.width, h = canvas.height, plane = w * h, shapes = [];
  const inp = await samProc(await RawImage.fromCanvas(canvas), { input_boxes: [boxes.map((d) => d.b)] });
  const emb = await sam.get_image_embeddings(inp); // once per picture
  for (let i = 0; i < boxes.length; i++) { // this export of the decoder takes one box per call
    const out = await sam({ ...emb, input_boxes: inp.input_boxes.slice(null, [i, i + 1], null) });
    const [m] = await samProc.post_process_masks(out.pred_masks, inp.original_sizes, inp.reshaped_input_sizes);
    const iou = out.iou_scores.data, md = m.data, [x0, y0, x1, y1] = boxes[i].b;
    if (careful) { shapes.push(outline([0, 1, 2].map((j) => (p) => md[j * plane + p]), Array.from(iou), boxes[i].b, w, h)); continue; }
    let best = 0;
    for (let j = 1; j < 3; j++) if (iou[j] > iou[best]) best = j;
    const shape = pack((p) => md[best * plane + p], w, h);
    shapes.push(shape.n < 0.1 * (x1 - x0) * (y1 - y0) ? packBox(boxes[i].b, w, h) : shape);
  }
  return shapes;
}

/* Everyone found in one captured picture, with shapes measured in a w x h picture whose longest side is 640.
   Covering hurt people gives [{ p, s, shape }]. Only those whom the careful setting covers are traced; the lighter one covers fewer.
   Covering most people gives [{ probs, shape }]. Everyone gets a shape either way, so that the choice of
   who stays covered can change while watching without running the models again: `isCovered` applies it. */
export async function findPeople(picture, { who, threshold, trace }) {
  const up = SIDE / Math.max(picture.width, picture.height);
  const w = Math.round(picture.width * up), h = Math.round(picture.height * up);
  const work = new OffscreenCanvas(w, h);
  work.getContext("2d", { willReadFrequently: true }).drawImage(picture, 0, 0, w, h);
  if (who === "hurt") {
    const found = await detect(work, HU.people, 0.6), seen = await seeHurt(work);
    const all = [...found.map(({ b }) => ({ b })), ...seen], probs = await judge(picture, up, all, HU, hurt); // only `seen` keeps its scores
    const people = all.map(({ b, s }, i) => ({ p: probs[i][1], s, shape: packBox(b, w, h) }));
    if (trace && proven.outlines) {
      const some = all.map((_, i) => i).filter((i) => isHurt(people[i], HU.care.careful));
      if (some.length) (await silhouettes(work, some.map((i) => all[i]), true)).forEach((shape, j) => { people[some[j]].shape = shape; });
    }
    return { w, h, people };
  }
  const boxes = await detect(work, threshold, 0.5);
  if (!boxes.length) return { w, h, people: [] };
  const probs = await judge(picture, up, boxes, PO, posture);
  const shapes = trace ? await silhouettes(work, boxes) : boxes.map((d) => packBox(d.b, w, h));
  return { w, h, people: boxes.map((_, i) => ({ probs: probs[i], shape: shapes[i] })) };
}
// `care` is "careful" or "lighter", for hurt people. `unticked` holds the postures that may stay visible, for everyone.
export const isCovered = (person, { care, unticked }) =>
  person.probs ? !leaveUncovered(person.probs, PO.classes, unticked, PO.sure) : isHurt(person, HU.care[care]);
