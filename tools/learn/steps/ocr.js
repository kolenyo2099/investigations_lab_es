// The letter of the US ambassador in Korea, 26 July 1950: read it, correct it beside the picture, add what was left out, save it.
// The reading happens here and now. What is wrong in it is found by comparing it with the wording below, so the texts stay
// true if the reader reads differently one day. The readings in letter-1950-read.json serve only those who jump to a part.
import { win, $, until, sleep, file, give, drag, put, way, seen, toCase } from '../tool.js';

const READ = await (await fetch('../ocr/samples/letter-1950-read.json')).json(), K = () => win.kitLearn, cur = () => K().cur, FILES = [1, 2].map(n => `samples/letter-1950-page-${n}.png`);
const DATE = 'American Embassy, July 26, 1950', NUMBER = '795.00/7-2650', LETTER = `The refugee problem has developed aspects of a serious
and even critical military nature, aside from the welfare
aspects. Necessarily, decisions are being made by the mili-
tary in regard to it, and in view of the possibility of
repercussions in the United States from the effectuation of
these decisions, I have thought it desirable to inform you
of them.

The enemy has used the refugees to his advantage in
many ways: by forcing them south and so clogging the roads
as to interfere with military movements; by using them as a
channel for infiltration of agents; and most dangerous of
all by disguising their own troops as refugees, who after
passing through our lines proceed, after dark, to produce
hidden weapons, and then attack our units from the rear.
Too often such attacks have been devastatingly successful.
Such infiltrations had a considerable part in the defeat of
the 24th Division at Taejon.

Naturally, the Army is determined to end this threat.
Yesterday evening a meeting was arranged, by 8th Army HQ
request, at the office of the Home Minister at the temporary
Capitol. G-1, G-2, Provost Marshall, CIC, the Embassy, the
Home and Social Affairs Ministries, and the Director [of]
National Police. The following decisions were made:

1. Leaflet drops will be made north of US lines warning
the people not to proceed south, that they risk being fired
upon if they do so. If refugees do appear from north of US
lines they will receive warning shots, and if they then
persist in advancing they will be shot.`, CURFEW = `6. In all cities, towns curfew will be at 9 p.m., with
effective enforcement at 10 p.m. Any unauthorized person on
streets after 10 p.m. is to be arrested, and carefully examined.
This last item is already in effect.`;

// ---------------------------------------------------------------- where things are, and what the reader made of them
const place = ([x, y]) => { const r = $('#cv').getBoundingClientRect(), k = r.width / cur().w; return [r.left + x * k, r.top + y * k]; }; // a spot of the picture on the screen
const words = () => cur().lines.flatMap(l => l.words), unsure = () => words().filter(w => w.c < K().UNSURE).length, plain = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const near = (x, y) => K().places(cur()).filter(q => q.l?.turn === cur().turn).map(q => ({ q, d: Math.hypot(Math.max(q.w.b[0] - x, 0, x - q.w.b[2]), Math.max(q.w.b[1] - y, 0, y - q.w.b[3])) })).sort((a, b) => a.d - b.d)[0].q; // the word at a spot of the picture
const chosen = () => { const t = $('#text'); return K().places(cur()).find(q => q.from === t.selectionStart && q.to === t.selectionEnd); };
const part = (is) => { const l = K().places(cur()).filter(q => q.l && is(q.l)), t = $('#text'); return { from: l[0]?.from ?? t.selectionStart, to: l.at(-1)?.to ?? t.selectionEnd }; }, added = { date: (l) => l.turn === 0 && l.words[0].b[1] < 500, number: (l) => l.turn === 270 }; // what was added, in the text
const curfew = () => { const t = cur().text, from = t.lastIndexOf('\n', near(...HOUR).from) + 1; return { from, to: from + [...t.slice(from).matchAll(/\n|$/g)][3].index }; }; // the four lines of the decision about it
const said = (q) => `“${cur().text.slice(q.from, q.to).replace(/\s+/g, ' ')}”`;
function gaps(a, b) { // in how many places two texts differ
  [a, b] = [a, b].map(t => t.split(/\s+/).filter(Boolean)); const L = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0)); for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  let n = 0, open = false; for (let i = 0, j = 0; i < a.length || j < b.length;) if (a[i] === b[j]) { i++; j++; open = false; } else { if (!open) n++; open = true; if (j >= b.length || i < a.length && L[i + 1][j] >= L[i][j + 1]) i++; else j++; } return n;
}

// ---------------------------------------------------------------- steps that come up more than once
const box = (want, t, h) => [
  { t: 'Haz clic en <b>Dibujar recuadro</b>.', h: 'Ahora el dedo dibuja sobre la imagen. Si no, mueve la página.', at: '#box', skip: () => !seen($('#box')) },
  { t, h, at: '#view', spot: () => place(want.slice(0, 2)), to: () => place(want.slice(2)), run() { return drag(this.spot(), this.to); }, after() { cur().part = [...want]; K().render(); },
    done: () => { const b = cur().part, k = $('#cv').getBoundingClientRect().width / cur().w; return b && b !== cur().was && want.every((v, i) => Math.abs(b[i] - v) * k < 24); } }
];
const read = (id, t, h) => ({ t, h, at: id, slow: () => /^Falló la lectura/.test($('#status').textContent) ? 'La descarga falló. Revisa tu conexión y vuelve a hacer clic en el botón.' : 'El lector se está cargando. Después lee, lo que tarda unos segundos.', most: 150000, done: () => !K().busy && !!cur().conf && (id === '#add' ? !cur().part : cur().part && cur().part === cur().was) });
let typed = 0; const correct = (what, right, ok, t, h) => ({ // the wrong words are selected, so that people can type over them. It is done once the right ones are there and the person has stopped typing
  t, h, at: '#text', get text() { const q = what(); return cur().text.slice(0, q.from) + right + cur().text.slice(q.to); }, done: () => ok.test(cur().text) && performance.now() - typed > 600, before() { K().select(what()); $('#text').addEventListener('input', () => { typed = performance.now(); }); },
  async run() { const e = $('#text'), q = what(), [a, z] = [e.value.slice(0, q.from), e.value.slice(q.to)]; for (let i = way.quick || way.still ? right.length : 1; i <= right.length; i++) { put(e, a + right.slice(0, i) + z); e.setSelectionRange(q.from + i, q.from + i); await sleep(Math.min(70, 1300 / right.length)); } }
});
const find = (x, y, t, h) => ({ t, h, at: '#view', spot: () => { const [a, b, c, d] = near(x, y).w.b; return place([(a + c) / 2, (b + d) / 2]); }, run: () => K().select(near(x, y)), done: () => chosen()?.w === near(x, y).w });

async function enter(n) { // brings the freshly opened tool to where part n begins
  await until(() => K()); await K().bring(await Promise.all(FILES.map(f => file(f)))); const [a, b] = K().pages, take = (p, r, more) => { p.turn = r.turn; p.part = [...r.part]; K().take(p, r, more); p.turn = 0; };
  if (n > 2) take(a, READ.body); if (n > 3) a.text = LETTER;
  if (n > 4) { take(a, READ.date, true); a.text = a.text.replace(READ.date.text, DATE); take(a, READ.number, true); a.text = a.text.replace(READ.number.text, NUMBER); }
  if (n > 5) { take(b, READ.second); await K().open(b); const q = curfew(); b.text = b.text.slice(0, q.from) + CURFEW + b.text.slice(q.to); } await K().open(n > 5 ? b : a);
}
let rest = 0; // how many places the example corrected
const swap = (q, right) => { const t = cur().text; rest = gaps(t.slice(q.from, q.to), right); put('#text', t.slice(0, q.from) + right + t.slice(q.to)); K().select({ from: q.from, to: q.from }); }; // the example corrects it
const WARNING = [1592, 1630], FIRED = [1595, 1665], AGENTS = [1030, 1045], HOUR = [1330, 1636]; // where the words are in the pictures

export default [
  { part: 'Abrir la carta', t: 'Haz clic en <b>Elegir archivos</b> y abre las dos páginas de la carta.', h: 'El 26 de julio de 1950, el embajador de Estados Unidos en Corea escribió a Washington qué se había decidido sobre los refugiados. La carta era confidencial y solo se difundió ampliamente en 2006. El ejemplo pone los dos archivos por ti.', at: '#pick', instead: true, run: async () => give('#file', await Promise.all(FILES.map(f => file(f)))), done: () => K()?.pages.length === 2 && $('#cv').height === cur().h },
  { t: 'Esta es la <b>página 1</b>, una copia gastada.', h: 'Texto mecanografiado, sellos encima, notas al margen y un borde oscuro. El lector no los distingue. Toma cada mancha oscura por una letra, así que le indicarás qué parte leer.', at: '#view', look: true },
  { t: 'El <b>idioma</b> es correcto: inglés.', h: 'El lector tiene que saber qué letras y palabras esperar. Con <b>También en el texto</b> agregas un segundo idioma. Elige solo lo que está ahí, porque uno equivocado añade errores.', at: '#l1', look: true, free: true },

  ...box(READ.body.part, 'Arrastra un <b>recuadro</b> alrededor de la carta mecanografiada, de una esquina a la otra.', 'Desde «The refugee problem» hasta «they will be shot». Si se lee entera, esta página da el doble de palabras, y más de la mitad son dudosas: sellos, notas y el borde oscuro.').map((s, i) => i ? s : Object.assign(s, { part: 'Leer una parte', enter: () => enter(2) })),
  read('#read', 'Haz clic en <b>Leer esta parte</b>.', 'La primera vez, la herramienta descarga su lector y el archivo para inglés, unos 4 MB en total. El navegador los conserva. La carta se queda en tu dispositivo.'),
  { t: () => `${words().length} palabras, y el lector tuvo dudas en <b>${unsure()}</b>.`, h: 'Califica cada palabra de 0 a 100. Por debajo de 70, la palabra queda marcada en la imagen. La cifra dice qué tan seguro estaba el lector. No dice si la palabra es correcta.', at: '#headline', look: true },

  { ...find(...WARNING, 'Haz clic en la palabra marcada <b>bajo el sello</b>, en el borde derecho.', 'Viene después de «north of US lines». Un clic en una palabra de la imagen la encuentra en el texto.'), part: 'Comparar y corregir', enter: () => enter(3) },
  correct(() => near(...WARNING), 'warning', /lines warning/i, 'Su renglón aparece ampliado encima del texto. Escribe lo que leas allí: <b>warning</b>.', () => `El lector leyó ${said(near(...WARNING))}. Dos de las letras están bajo sellos. Las demás, y el resto de la oración, muestran qué palabra es.`),
  { t: () => { const q = chosen(); return q ? `“<b>${q.t}</b>” ${plain(LETTER).includes(plain(q.t)) ? 'está bien, así que déjala' : 'también está mal, pero déjala por ahora'}. Haz clic otra vez en <b>Siguiente palabra marcada</b>.` : 'Haz clic en <b>Siguiente palabra marcada</b>.'; }, h: 'Lleva de una marca a la siguiente, para que no se te pase ninguna. Una marca no significa que la palabra esté mal. Compara y sigue si está bien.', at: '#next', many: true, before() { const t = $('#text'), q = near(...WARNING); t.setSelectionRange(q.to, q.to); }, done: () => chosen()?.w === near(...FIRED).w,
    async run() { for (let i = 0; i < 60 && chosen()?.w !== near(...FIRED).w; i++) { $('#next').click(); await sleep(way.quick ? 0 : 1500); } } },
  correct(() => near(...FIRED), 'fired', /being fired/i, 'Esta está mal. Escribe <b>fired</b>.', () => `El lector leyó ${said(near(...FIRED))}, porque el sello tapa la primera letra. La oración sigue con «upon if they do so», y dos renglones más abajo habla de «warning shots».`),
  { ...find(...AGENTS, 'Ahora una palabra <b>sin marca</b>. Haz clic en ella.', 'Está en el segundo párrafo, después de «infiltration of».'), skip: () => near(...AGENTS).t === 'agents;' },
  Object.assign(correct(() => near(...AGENTS), 'agents;', /infiltration of agents/i, 'Escribe <b>agents;</b>', () => `El lector leyó ${said(near(...AGENTS))}, y estaba seguro en ${near(...AGENTS).w.c} de 100. Nada te advierte de un error así. Solo se encuentra comparando cada renglón con la imagen.`), { skip: () => near(...AGENTS).t === 'agents;' }),
  { t: () => `Los otros <b>${rest} lugares</b> ya se corrigieron por ti.`, h: 'Con un documento tuyo, sigue así, renglón por renglón. Lo que está tapado y solo se puede adivinar va entre corchetes, como «the Director [of] National Police».', at: '#text', look: true, before() { if (cur().text !== LETTER) swap({ from: 0, to: cur().text.length }, LETTER); } },

  ...box(READ.date.part, 'Arrastra un recuadro alrededor del <b>lugar y la fecha</b>, arriba a la derecha.', 'El primer recuadro los dejó fuera, y una carta sin fecha cuesta usarla.').map((s, i) => i ? s : Object.assign(s, { part: 'Agregar lo que falta', enter: () => enter(4) })),
  read('#add', 'Haz clic en <b>Añadir esta parte al texto</b>.', 'Conserva lo que ya está. «Leer solo esta parte» lo reemplazaría.'),
  correct(() => part(added.date), DATE, /American Embassy[\s,]+July 26, 1950/i, `Escríbelo tal como está en la imagen: <b>${DATE}</b>.`, () => `El lector leyó ${said(part(added.date))}. La parte nueva está seleccionada, así que lo que escribas la reemplaza.`),
  { t: 'Esta página tiene <b>tres fechas</b>.', h: '26 de julio: se escribió la carta. 10 de agosto: sello de la Oficina de Asuntos del Lejano Oriente en Washington. 8 de septiembre, en el borde derecho: se archivó. Si citas una fecha, di cuál es.', at: '#view', look: true },
  { t: () => { const n = Math.max(1, (270 - cur().turn) / 90); return `Haz clic en <b>Girar</b> hasta que el número del borde derecho quede derecho: ${n === 1 ? 'una vez' : `${n} veces`} más.`; }, h: 'El número corre hacia abajo por el borde de la página. El lector solo lee renglones derechos.', at: '#turn', many: true, done: () => cur().turn === 270 && $('#cv').height === cur().h && $('#cv').width === cur().w,
    async run() { while (cur().turn !== 270) { const o = cur().turn; $('#turn').click(); await until(() => cur().turn !== o && $('#cv').height === cur().h, 5000); await sleep(way.quick ? 0 : 700); } } },
  ...box(READ.number.part, 'Arrastra un recuadro alrededor del <b>número</b>. Ahora está arriba.', 'Los números de expediente, los sellos y las fechas suelen decir de dónde viene un documento.'),
  read('#add', 'Haz clic en <b>Añadir esta parte al texto</b>.', 'El borde es casi negro allí. Si hay muchas palabras dudosas, la herramienta lee también una copia limpia de la imagen y se queda con la mejor lectura.'),
  Object.assign(correct(() => part(added.number), NUMBER, /795\.00\/7-2650/, `Escribe <b>${NUMBER}</b>.`, () => `El lector leyó ${said(part(added.number))}. 795.00 era el expediente sobre política en Corea, y después de la barra viene la fecha, 7-26-50. Es la fecha de arriba, así que una confirma la otra.`), { async after() { cur().turn = 0; await K().open(cur()); } }), // page 1 stands upright again

  { part: 'Leer una copia mala', enter: () => enter(5), t: 'Haz clic en <b>Páginas</b>.', h: 'Muestra todas las páginas abiertas.', at: '.side-flip', skip: () => !seen($('.side-flip')) || seen($('.pg')) },
  { t: 'Haz clic en la <b>segunda página</b> de la lista.', h: 'Cada página conserva su propio texto y sus marcas. Si hay muchas, «Leer todas las páginas» las lee una tras otra.', at: () => win.document.querySelectorAll('.pg')[1], done: () => cur() === K().pages[1] && $('#cv').height === cur().h },
  ...box(READ.second.part, 'Arrastra un recuadro alrededor de las decisiones <b>4, 5 y 6</b>.', 'Esta copia es peor que la primera página: gris, llena de puntos y torcida.'),
  read('#read', 'Haz clic en <b>Leer esta parte</b>.', 'Aquí muchas palabras serán dudosas. La herramienta lee entonces también una copia limpia, así que tarda cerca del doble.'),
  { t: () => `${words().length} palabras, con dudas en <b>${unsure()}</b>${cur().how === 'clean' ? ', incluso a partir de la copia limpia' : ''}.`, h: 'Casi una de cada dos palabras es dudosa. Un texto así te ayuda a encontrar un pasaje. Antes de citarlo, compara ese pasaje con la imagen palabra por palabra.', at: '#headline', look: true },
  find(...HOUR, 'Haz clic en la marca después de «<b>curfew will be at</b>».', 'La última decisión de la página fija un toque de queda en todas las ciudades. ¿Desde qué hora?'),
  correct(() => near(...HOUR), '9', /curfew will be at 9\b/i, 'Escribe <b>9</b>.', () => `El lector leyó ${said(near(...HOUR))} en lugar del 9. Una sola cifra equivocada puede cambiar lo que dice un documento, así que revisa cada número, nombre y fecha.`),
  { t: () => `Los otros <b>${rest} lugares</b> de la decisión 6 ya se corrigieron por ti.`, h: 'Este pasaje ya se puede citar. Las decisiones 4 y 5 están como las escribió el lector. Eso basta para encontrarlas con una búsqueda.', at: '#text', look: true, before() { if (!cur().text.includes(CURFEW)) swap(curfew(), CURFEW); } },

  { part: 'Guardarlo', enter: () => enter(6), t: 'Elige a dónde va el texto ahora.', h: '<b>Traducir</b> lo lleva a HRC Traducir. <b>Buscar con B-RAG</b> encuentra los pasajes que responden una pregunta. <b>Descargar</b> junta todas las páginas en un archivo de texto. Indica qué páginas corrigió una persona.', at: () => $('#save').parentElement, look: true },
  { t: 'Aquí hay un <b>pasaje</b> seleccionado. Solo eso va al caso.', h: 'Antes de guardar, selecciona lo que importa, aquí el toque de queda. Si no hay nada seleccionado, se ofrece el texto de toda la página.', at: '#text', look: true, before() { const q = curfew(); K().select({ from: q.from, to: q.from }); $('#text').setSelectionRange(q.from, q.to); } }, // as a person would, not the tool
  ...toCase('Ofrece la primera página entera y, de la segunda, el pasaje seleccionado.')
];
export const end = { t: 'Así se leyó la carta.', h: 'Ahora toma una foto, un escaneo o un PDF tuyo. Lee solo la parte que necesites. Mira primero las palabras marcadas y después cada nombre, número y fecha.' };
