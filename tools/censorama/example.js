/* For the step-by-step example (`?learn`): what the models found in its film, made once with models.js and kept unchanged in
   example.json.gz, so that nobody has to download 260 MB to see how the page works. It knows no other film. */
import { isHurt, leaveUncovered } from "./masks.js";

export const device = "example";
let D = null;
export async function load() {
  if (D) return;
  const r = await fetch(new URL("./example.json.gz", import.meta.url));
  if (!r.ok) throw new Error(`no se pudo descargar el ejemplo (${r.status})`);
  const d = await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).json();
  for (const list of Object.values(d.found)) for (const people of list) for (const p of people) p.shape.bits = Uint8Array.from(atob(p.shape.bits), (c) => c.charCodeAt(0));
  D = d;
}
export async function findPeople(picture, { who, k, fps, file, trace, threshold }) {
  if (file.name !== D.film || file.size !== D.bytes || fps !== D.fps || !trace || threshold !== 0.15) throw new Error("este ejemplo solo conoce su propia película, con las opciones de «Más opciones» sin cambios. Para tus propios videos, abre la herramienta");
  await new Promise((ok) => setTimeout(ok, 15)); // so that the progress can be seen
  return { w: D.w, h: D.h, people: D.found[who][k] };
}
export const isCovered = (person, { care, unticked }) => person.probs ? !leaveUncovered(person.probs, D.classes, unticked, D.sure) : isHurt(person, D.care[care]);
