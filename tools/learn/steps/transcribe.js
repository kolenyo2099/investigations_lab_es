// A speech in the European Parliament on the crackdown in Iran, 18 December 2019: let the smallest model write it down, listen
// where it guessed, take the better model, correct what is left, say who speaks, and save it.
// The smallest model runs here and now. What it writes can differ a little from one computer to the next, so the steps find the
// lines by their time, and what is wrong in them by comparing them with the wording below. The default model is too large for an
// example, so transcribe/samples/recorded.json has what it wrote, unchanged.
import { win, $, until, sleep, file, put, way, seen, toCase } from '../tool.js';

const REC = await (await fetch('../transcribe/samples/recorded.json')).json(), K = () => win.kitLearn, NAME = 'speech-2019-12-18.m4a', SMALL = '#models input[value*="whisper-tiny"]', BEST = '#models input[value*="large-v3-turbo"]';
const SAID = `Mrs Ward. Mr President, Amnesty International has just reported that over 300 people were killed and thousands arrested in a violent crackdown against peaceful protests in Iran. The recent wave of protests has seen over 7,000 activists, journalists, students and protesters arrested, all of whom could now be facing torture whilst being detained. We cannot stand idly by while the Ayatollah blames this on a foreign plot to oust him. It’s quite clear that the Iranian authorities wish to crush all political dissent and opposition. When speaking about Iran, I must mention the ongoing cruel imprisonment of dual national Nazanin Zaghari-Ratcliffe on trumped-up charges, and also the situation of UK permanent resident Aras Amiri, who has carried out extraordinary service as a promoter of Iranian arts and culture but now finds herself behind bars, a bargaining chip in a cynical game of diplomatic chess. Finally, I wish to raise awareness of the ongoing harassment of journalists and their families in Iran, including those working for the BBC Persian Service. If we value media freedom, we must defend it everywhere.`;
const AT = { amnesty: 10, plot: 34, dissent: 40, name: 50 }, FULL = 'Zaghari-Ratcliffe', FIRST = 'Mr President,'; // AT: when it is said, in seconds

// ---------------------------------------------------------------- the lines, and what is wrong in them
const lines = () => K().S.chunks, at = (t) => Math.max(0, lines().findLastIndex(c => c.timestamp[0] <= t)), now = () => K().S.cur, row = (i) => $('#tx').children[i], text = (i) => row(i)?.lastChild, time = (i) => row(i)?.querySelector('.t'), who = (i) => row(i)?.querySelector('.spk'), doubts = (i) => K().doubts(lines()[i]), clean = (t) => t.replace(/\s+/g, ' ').trim();
const tokens = (t) => clean(t).replace(/-/g, '- ').split(' ').map(w => ({ w, k: w.toLowerCase().replace(/’/g, "'").replace(/[^\p{L}\p{N}']/gu, '') })).filter(x => x.k), join = (l) => l.map(x => x.w).join(' ').replace(/- /g, '-').replace(/[.,]$/, '');
function wrong(i) { // where a line differs from what is said: [[what it says, what it should say], …]. A single word comes with its neighbors
  const a = lines().flatMap((c, n) => tokens(c.text).map(x => ({ ...x, n }))), b = tokens(SAID), L = Array.from({ length: a.length + 1 }, () => new Int16Array(b.length + 1)), same = (x, y) => a[x] && b[y] && a[x].k === b[y].k, out = [];
  for (let x = a.length - 1; x >= 0; x--) for (let y = b.length - 1; y >= 0; y--) L[x][y] = same(x, y) ? L[x + 1][y + 1] + 1 : Math.max(L[x + 1][y], L[x][y + 1]);
  for (let x = 0, y = 0; x < a.length || y < b.length;) {
    if (same(x, y)) { x++; y++; continue; } const p = x, q = y; while ((x < a.length || y < b.length) && !same(x, y)) if (y >= b.length || x < a.length && L[x + 1][y] >= L[x][y + 1]) x++; else y++;
    if ((a[p] || a.at(-1)).n !== i) continue; const few = Math.min(x - p, y - q) < 2, l = +(few && a[p - 1]?.n === i), r = +(few && a[x]?.n === i); out.push([a.slice(p - l, x + r), b.slice(q - l, y + r)].map(join));
  } return out;
}
const list = (l) => l.map(t => `“${t}”`).join(' y '), wrote = (i) => list(wrong(i).map(w => w[0])), should = (i) => list(wrong(i).map(w => w[1]));

// ---------------------------------------------------------------- steps that come up more than once
const played = (end = () => Infinity) => async () => { const m = K().media; if (!way.quick) await until(() => m.paused || m.currentTime > end(), 25000); m.pause(); }; // the next step comes once it was heard
const next = (t, h) => ({ t, h, at: '#next', after: played() }), listen = (i, t, h, end, more) => ({ t, h, at: () => time(i()), async after() { const n = i(); await played(() => end || lines()[n].timestamp[1])(); K().mark(n); }, ...more });
const answer = (i, t, h, more) => ({ t, h, at: () => row(i()), look: true, free: true, also: ['#play', '#slow'], ...more });
const check = (t, h, more) => [next(t, h), // to the next line with a mark, what is wrong in it, and, the first time that one is right, what to do then
  answer(now, () => wrong(now()).length ? `El discurso dice <b>${should(now())}</b>.` : 'Esta línea está <b>bien</b>.', () => { const i = now(), w = wrong(i); return !w.length ? `“${doubts(i)[0]?.w}” está marcada, y es lo que dice la persona que habla. Una marca no significa que una palabra esté mal. Te dice que escuches.` : `El modelo escribió ${wrote(i)}. ${i === at(AT.amnesty) ? 'Así que el borrador no dice quién contó los muertos. ' : ''}${i === at(AT.plot) && w.length === 2 ? 'El primer error se ve raro. El segundo es una palabra común, y cambia el sentido.' : more}`; }),
  { t: 'Así que haz clic en <b>La línea está bien</b>.', h: 'Su marca desaparece y queda una línea menos por revisar. La descarga dice cuántas líneas ha confirmado una persona.', at: '#right', skip: () => wrong(now()).length || lines().some(c => c.right), done: () => lines()[now()].right }];
const middle = (r) => { const b = r.getClientRects()[0]; return [b.left + b.width / 2, b.top + b.height / 2]; }, sel = () => win.getSelection(), cursor = (i, k) => { text(i).focus({ preventScroll: true }); sel().collapse(text(i).firstChild, k); };
let typed = 0; const write = (i, what, right, ok, t, h) => ({ // only the place that is chosen has to be typed. Whoever types the whole line gets there as well
  t, h, at: () => text(i()), get text() { return right(clean(text(i()).textContent)); }, done: () => ok.test(clean(text(i()).textContent)) && performance.now() - typed > 700, before() { text(i()).addEventListener('input', () => { typed = performance.now(); }); },
  async run() { const r = sel().getRangeAt(0).cloneRange(); text(i()).focus({ preventScroll: true }); sel().removeAllRanges(); sel().addRange(r); for (const c of way.quick || way.still ? [what] : what) { win.document.execCommand('insertText', false, c); await sleep(Math.min(70, 1300 / what.length)); } }
});

const say = (i, t) => { text(i).textContent = t; text(i).dispatchEvent(new win.Event('input', { bubbles: true })); }, withName = (t) => t.replace(/Zagarai Ratcliffe/, FULL), withStart = (t) => `${FIRST} ${t}`;
let brought = ''; // what to say when the text does not come from the model here and now
async function show(model, rec) { brought = 'Esto es lo que escribió el modelo cuando se hizo el ejemplo. '; $(model).click(); K().setupWork(); K().reach('scr-work'); K().show('scr-work'); await K().replay(rec, 0); } // what one of the models wrote
async function enter(n) { // brings the freshly opened tool to where part n begins
  await until(() => K()); K().pickFile(await file(`samples/${NAME}`)); await until(() => !$('#go').disabled, 10000); $('#more').open = true;
  await (n < 4 ? show(SMALL, REC.tiny) : show(BEST, REC.best)); if (n > 4) for (const [i, f] of [[at(AT.name), withName], [1, withStart]]) say(i, f(lines()[i].text));
  if (n > 5) for (const [i, t] of [[0, 'Chair'], [1, 'Mrs Ward']]) { put(who(i), t); who(i).dispatchEvent(new win.Event('change', { bubbles: true })); }
}

export default [
  { part: 'Abrir la grabación', t: 'Haz clic en <b>Elegir archivo</b> y abre la grabación.', h: 'Es un discurso en el Parlamento Europeo sobre la represión de las protestas en Irán, del 18 de diciembre de 2019, de 84 segundos. Está en inglés. El ejemplo pone el archivo por ti. Activa el sonido.', at: '#pick', instead: true, run: async () => K().pickFile(await file(`samples/${NAME}`)), done: () => seen($('#rv-checks li')) && !$('#go').disabled },
  { t: 'La herramienta dice <b>lo que leyó</b>.', h: 'La grabación se queda en tu dispositivo. Solo se descarga el modelo, que es el programa que escribe lo que oye.', at: '#rv-checks', look: true },
  { t: 'El <b>idioma</b> es correcto: inglés.', h: 'El modelo no descubre por sí solo qué idioma oye. Si aquí se elige el equivocado, escribe tonterías o una traducción aproximada.', at: '#lang', look: true, free: true },
  { t: 'Haz clic en <b>Más opciones</b>.', h: 'Hay cuatro modelos. Cuanto más grandes son, menos errores cometen y más tardan. Aquí también puedes pedir la hora de cada palabra y elegir si se recortan los silencios largos.', at: '#more summary', done: () => $('#more').open },
  { t: 'Elige <b>Whisper tiny</b>, el más pequeño.', h: 'Empieza con él para ver en qué se equivoca una transcripción. Más adelante usarás el mejor.', at: () => $(SMALL).closest('label'), done: () => $(SMALL).checked },
  { t: 'Haz clic en <b>Transcribir</b>.', h: 'La herramienta descarga este modelo, de 40 MB, una vez. Después escucha, lo que tarda cerca de medio minuto en la mayoría de las computadoras.', at: '#go', before() { brought = ''; }, slow: 'Primero se descarga el modelo. Después escribe línea por línea.', most: 90000, done: () => !K().S.busy && (lines().length > 0 || seen($('#headline')) && /No se pudo|memoria|detuvo|Detenida/.test($('#headline').textContent)) },

  { part: 'Leer el borrador', enter: () => enter(2), t: 'Se lee bien. ¿Está <b>bien</b>?', h: () => `${brought}La herramienta dice que revises primero ${lines().filter((c, i) => doubts(i).length).length} de ${lines().length} líneas. En esas líneas el modelo dudó de alguna palabra. Esas palabras están marcadas.`, at: '#headline', look: true, async before() { if (lines().length) return; await show(SMALL, REC.tiny); brought = 'El modelo no cargó, así que esto es lo que escribió cuando se hizo el ejemplo. '; } }, // without a connection
  ...check('Haz clic en <b>Siguiente a revisar</b> y escucha.', 'Reproduce la primera línea con una marca. Compara lo que oyes con lo escrito.', 'Vuelve a escuchar con «Reproducir línea». «Más lento» ayuda con los nombres.'),
  ...check('Haz clic otra vez en <b>Siguiente a revisar</b>.', 'Lee mientras suena.', 'Algunos errores se ven raros. Otros son palabras comunes que parecen encajar. Esos se pasan por alto fácilmente.'),
  ...check('Haz clic una vez más en <b>Siguiente a revisar</b>.', 'Escucha hasta el final de la línea.', 'Algunos errores se ven raros. Otros son palabras comunes que parecen encajar. Esos se pasan por alto fácilmente.'),
  listen(() => at(AT.dissent), () => `Ahora una línea <b>sin marca</b>. Haz clic en su hora, ${time(at(AT.dissent)).textContent}.`, 'Al hacer clic en una hora, la grabación suena desde allí.', 0, { skip: () => !wrong(at(AT.dissent)).length || doubts(at(AT.dissent)).length }),
  answer(() => at(AT.dissent), () => `El discurso dice <b>${should(at(AT.dissent))}</b>.`, () => `El modelo escribió ${wrote(at(AT.dissent))} y estaba seguro. Ninguna marca avisa de un error así. Solo escuchando se encuentra.`, { skip: () => !wrong(at(AT.dissent)).length || doubts(at(AT.dissent)).length }),
  listen(() => at(AT.name), () => `Haz clic en la hora <b>${time(at(AT.name)).textContent}</b>.`, 'La persona que habla nombra a una mujer que entonces estaba presa en Irán, y dice con qué base.'),
  answer(() => at(AT.name), 'Es <b>Nazanin Zaghari-Ratcliffe</b>, “on trumped-up charges” (con cargos inventados).', () => `El modelo escribió ${wrote(at(AT.name))}. Los nombres son lo que más suelen errar estos modelos, y de lo que depende una investigación.`),

  { part: 'Usar un modelo mejor', enter: () => enter(3), t: 'Haz clic en <b>Revisar</b>.', h: 'Lleva de vuelta a los ajustes. La grabación sigue abierta.', at: '#nav [data-s=scr-review]' },
  { t: 'Elige <b>Whisper large-v3-turbo</b>.', h: 'Es el mejor de los cuatro, y el que usa la herramienta si no eliges.', at: () => $(BEST).closest('label'), done: () => $(BEST).checked },
  { t: 'Este modelo pesa <b>865 MB</b>.', h: () => `La herramienta lo descargaría ahora, una vez. El ejemplo trae lo que escribió para este discurso, así que aquí no se descarga nada. En una computadora sin un procesador gráfico rápido necesitó ${Math.round(REC.best.secs / 60)} minutos.`, at: () => $('#rv-checks').lastChild, look: true },
  { t: 'Haz clic en <b>Transcribir</b>.', h: 'Con una grabación larga tuya, deja la herramienta trabajando toda la noche, o prueba primero el modelo con un fragmento corto.', at: '#go', before() { brought = ''; }, done: () => lines().length === REC.best.lines.length && !K().S.busy },
  { t: 'Mira ahora los <b>mismos lugares</b>.', h: '“Amnesty International”, “to oust him”, “dissent and opposition” y “trumped-up charges” están bien. Si puedes esperar, usa el mejor modelo.', at: '#tx', look: true, free: true, also: ['#play', '#slow'] },

  { ...next('Haz clic en <b>Siguiente a revisar</b> y escucha.', () => `${brought}El mejor modelo dudó solo en ${lines().filter((c, i) => doubts(i).length).length === 1 ? 'una línea' : 'unas pocas líneas'}.`), part: 'Corregirlo', enter: () => enter(4) },
  { t: () => `Haz clic en el nombre marcado, <b>${doubts(at(AT.name))[0]?.w || ''}</b>.`, h: 'Al hacer clic en un lugar marcado queda seleccionado, y puedes escribir encima.', at: () => text(at(AT.name)), spot: () => middle(doubts(at(AT.name))[0].r), run() { const c = lines()[at(AT.name)], { r } = K().doubts(c)[0]; cursor(at(AT.name), r.startOffset + 1); K().pick(c); }, done: () => doubts(at(AT.name))[0]?.w === String(sel()) },
  write(() => at(AT.name), FULL, withName, /zaghari[- ]ratcliffe/i, `Escribe <b>${FULL}</b>.`, 'No puedes oír cómo se escribe un nombre. Búscalo en una segunda fuente, como noticias o documentos judiciales.'),
  listen(() => 0, 'Haz clic en la primera hora, <b>00:00</b>, y lee mientras suena.', 'Las marcas solo muestran palabras que el modelo escribió. No muestran lo que dejó fuera.', 9),
  answer(() => 1, 'El discurso empieza con “<b>Mr President</b>” (señor presidente).', 'Se dice después de una pausa, y el modelo lo dejó fuera. Mientras lees, la línea que suena queda marcada. Haz eso con cada pasaje que quieras citar.'),
  { t: 'Haz clic <b>antes de “Amnesty”</b>.', h: '', at: () => text(1), spot: () => { const r = win.document.createRange(); r.setStart(text(1).firstChild, 0); r.setEnd(text(1).firstChild, 1); const b = r.getClientRects()[0]; return [b.left + 2, b.top + b.height / 2]; }, run: () => cursor(1, 0), done: () => text(1).contains(sel().anchorNode) && sel().isCollapsed && sel().anchorOffset === 0 },
  write(() => 1, `${FIRST} `, withStart, /^mr\.? president,? ?amnesty/i, `Escribe <b>${FIRST}</b>`, 'Escribe lo que se dice, palabra por palabra. Si no entiendes una palabra, escribe [ininteligible].'),
  { t: 'Dice <b>más de 300 muertos</b> y <b>más de 7000 detenciones</b>.', h: 'Eso se dijo. Si es cierto es otra pregunta. Amnistía Internacional contó al menos 304 muertos hasta el 16 de diciembre de 2019, y la ONU al menos 7000 detenciones hasta el 6 de diciembre.', at: () => row(1), look: true },

  { part: 'Decir quién habla', enter: () => enter(5), t: 'En la primera línea, escribe <b>Chair</b> (la presidencia) en «Hablante».', h: 'La primera voz es otra persona: quien preside la sesión y da la palabra al siguiente orador.', at: () => who(0), text: 'Chair', any: true },
  { t: 'En la segunda línea, escribe <b>Mrs Ward</b>.', h: 'Ese es el nombre que dijo la presidencia. Las líneas de abajo son de la misma persona hasta que nombres a otra.', at: () => who(1), text: 'Mrs Ward', any: true },
  { t: 'La grabación solo da el <b>apellido</b>.', h: 'Saber quién es tiene que venir de otra fuente. El Parlamento publica un acta de cada sesión, con nombres completos. Anota lo que sabes y de dónde.', at: () => row(1), look: true },

  { part: 'Guardarlo', enter: () => enter(6), t: 'Haz clic en <b>Archivo y descargas</b>.', h: '', at: '.side-flip', skip: () => !seen($('.side-flip')) || seen($('#exports')), before() { $('.side-flip').scrollIntoView({ block: 'center', behavior: 'instant' }); } }, // only on a phone, where the panel is folded
  { t: 'Elige lo que <b>necesites</b>.', h: 'El texto sirve para leer y citar, con las horas. Los subtítulos van con un video. Cada uno dice qué modelo lo escribió, cuándo, a partir de qué archivo y cuántas líneas corrigió una persona.', at: '#exports', look: true, free: true },
  ...toCase('Ofrece la transcripción completa y cada línea como cita con su hora.')
];
export const end = { t: 'Así se puso el discurso por escrito.', h: 'Ahora toma una grabación tuya, en cualquier idioma de la lista. Escucha primero en las marcas. Después escucha cada pasaje que quieras citar.' };
