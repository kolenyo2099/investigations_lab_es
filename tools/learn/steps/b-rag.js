// Six official papers, 1942 to 2022, about the removal of people of Japanese ancestry in the United States: searched by
// meaning and by word, narrowed down, and summed up by a language model. What the two models make of these texts comes with
// the example (b-rag/samples/papers.json, made by b-rag/tests/record.cjs). Everything else is worked out there and then.
import { win, way, $, all, until, sleep, seen, named, put, give, file, toCase } from '../tool.js';

const PAPERS = { '1942-executive-order-9066': '1942 Executive Order 9066', '1944-korematsu-v-united-states': '1944 Korematsu v. United States', '1949-acheson-v-murakami': '1949 Acheson v. Murakami', '1976-proclamation-4417': '1976 Proclamation 4417', '1988-civil-liberties-act': '1988 Civil Liberties Act', '2022-day-of-remembrance': '2022 Day of Remembrance' }; // the file and the name it gets, which shows beside every result
const PAY = 'What did prisoners earn in a month?', PAGA = '¿Cuánto ganaban los presos en un mes?', LOYAL = 'What evidence of disloyalty was there?', SPIES = 'Was there evidence of espionage or sabotage?', LIFE = 'How did people live in the camps?', MANY = 'How many people of Japanese ancestry were removed?';
const K = () => win.kitLearn, papers = () => Promise.all(Object.entries(PAPERS).map(([f, n]) => file(`samples/${f}.txt`, `${n}.txt`, 'text/plain'))), on = (id) => $(id) && !$(id).hidden, open = () => $('#passage').open;
const last = () => K().asked.at(-1), came = (q) => () => !K().S.busy && last()?.q === q, hit = (cid) => all('#sources .res').find(e => $('.cid', e).textContent === cid), how = (cid) => /[\d.]+/.exec($('.res-f .hint', hit(cid))?.textContent)?.[0]; // how relevant a passage is
const fill = async (l) => { await until(K); await K().fill(l); }, begin = (then) => async () => { await fill(await papers()); $('#to-ask').click(); await then?.(); }, find = (w) => { $('#mode [data-m=find]').click(); if (w) { put('#words', w); $('#find-form button').click(); } };
const scroll = (w) => { const e = all('#pg-text p').find(e => e.textContent.includes(w)), t = win.document.createTreeWalker(e, 4), r = win.document.createRange(), box = $('#pg-text'); while (t.nextNode() && !t.currentNode.data.includes(w)); r.setStart(t.currentNode, t.currentNode.data.indexOf(w)); const y = r.getBoundingClientRect().top - box.getBoundingClientRect().top; if (y > box.clientHeight - 60) box.scrollTop += y - 60; }; // on a small screen the words that a step is about may be further down in the passage
const bring = (e) => async () => { e().scrollIntoView({ block: 'center', behavior: way.quick || way.still ? 'auto' : 'smooth' }); if (!way.quick) await sleep(600); }; // goes there first when it is far away, and the ring shows once the page rests
const written = () => came(MANY)() && !!last().text, cited = () => all('#answer .cite');
const count = () => $('.find-h b')?.textContent || '', counted = (w) => () => K().S.found?.q === w && count();

const ask = (q, h = '', then = '') => [
  { t: `Escribe <b>${q}</b>`, h, at: '#question', text: q },
  { t: 'Haz clic en <b>Buscar pasajes</b>.', h: then, at: '#findBtn', done: came(q) }
];
const look = (w, h = '', then = '') => [
  { t: `Escribe <b>${w}</b>.`, h, at: '#words', text: w },
  { t: 'Haz clic en <b>Buscar</b>.', h: then, at: '#find-form button', done: counted(w) }
];
const side = (h = 'En una pantalla pequeña, los ajustes están detrás de este botón.', want = true) => ({ t: `Haz clic en <b>${want ? 'Biblioteca y modelo' : 'Ocultar biblioteca y modelo'}</b>.`, h, at: '.side-flip', skip: () => !seen($('.side-flip')) || seen($('.side')) === want, done: () => seen($('.side')) === want });

export default [
  { part: 'Añadir los documentos', enter: () => fill([]), t: 'Haz clic en <b>Elegir archivos</b> y abre los seis documentos.', h: 'En 1942 Estados Unidos sacó de sus hogares a unas 120 000 personas de ascendencia japonesa y las retuvo en campos. Estos son documentos del gobierno, los tribunales y el Congreso sobre ello. El ejemplo los pone por ti.', at: '#pick', instead: true, run: async () => give('#file', await papers()), done: () => on('#scr-review') },
  { t: 'La herramienta leyó los documentos y los dividió en <b>133 pasajes</b>.', h: 'Un modelo de búsqueda calcula de qué trata cada pasaje. La herramienta descarga ese modelo una vez, 165 MB. El ejemplo trae el resultado para estos documentos, así que aquí no se descarga nada.', at: '#rev-h', look: true },
  { t: 'Mira aquí si <b>cada archivo</b> se leyó.', h: 'Las páginas escaneadas sin texto también se nombrarían aquí. El Lector de texto, otra herramienta del kit, primero las convierte en texto.', at: '#rev-checks', look: true },
  { t: 'Haz clic en <b>Documentos y pasajes</b>.', h: 'Comprueba por tu cuenta lo que leyó la herramienta. Allí también puedes cambiar la longitud de los pasajes antes de añadir más archivos.', at: '#scr-review .mapping summary', done: () => $('#scr-review .mapping').open },
  { t: 'Haz clic en <b>Ver pasajes</b> junto a la orden de 1942.', at: '#doc-list .doc button', done: () => all('#doc-list .doc ol')[0].children.length > 0 },
  { t: 'Haz clic en el <b>primer pasaje</b>.', h: 'D1-C1 significa documento 1, pasaje 1. Verás estos números junto a cada resultado.', at: '#doc-list .doc .lnk', done: open },
  { t: 'Así leyó la herramienta la <b>orden de 1942</b>.', h: 'Compara algunos pasajes con el original. Una palabra mal leída no se podrá encontrar después. El texto gris es lo que sigue en el documento.', at: '#passage', look: true, free: true },
  { t: 'Haz clic en <b>Cerrar</b>.', at: '#pg-close', done: () => !open() },
  { t: 'Haz clic en <b>Buscar en ellos</b>.', at: '#to-ask', done: () => on('#scr-ask') },

  { part: 'Preguntar con tus propias palabras', enter: begin(), t: `Escribe <b>${PAY}</b>`, h: 'Pregunta como le preguntarías a una persona.', at: '#question', text: PAY },
  { t: 'Haz clic en <b>Buscar pasajes</b>.', h: 'El botón de al lado además redacta una respuesta. Eso viene después.', at: '#findBtn', done: came(PAY) },
  { t: 'Encontró <b>un pasaje</b>: 12 dólares al mes, o 16 para el personal calificado.', h: 'La palabra «earn» no aparece en él. La herramienta compara de qué tratan la pregunta y el pasaje, y también las palabras que comparten. Esas quedan marcadas.', at: () => hit('D3-C8'), look: true },
  { t: () => `La <b>relevancia ${how('D3-C8')}</b> indica qué tan cercanos son la pregunta y el pasaje, de 0 a 1.`, h: () => `Por debajo de ${$('#minScore').value} un pasaje se considera no relevante. El número no dice nada sobre si el pasaje es verdad.`, at: () => $('.res-f', hit('D3-C8')), look: true },
  { t: 'Haz clic en <b>Leer en contexto</b>.', h: 'Lo que viene antes y después puede cambiar lo que significa una oración. Léelo siempre.', at: () => $('.res-f button', hit('D3-C8')), done: open },
  { t: 'Es de una <b>sentencia de 1949</b>, sobre el campo de Tule Lake.', h: 'El texto antes y después del pasaje está en gris. Quienes trabajaban en libertad y construyeron las mismas casas cobraban de 12 a 20 dólares al día, escribe el juez.', at: '#passage', look: true, free: true },
  { t: 'Haz clic en <b>Cerrar</b>.', at: '#pg-close', done: () => !open() },
  ...ask(PAGA, 'La misma pregunta en español. Puedes preguntar en un idioma distinto al de los documentos. El modelo conoce unos 100.'),
  { t: () => `El <b>mismo pasaje</b> otra vez, con relevancia ${how('D3-C8')}.`, h: 'Entre dos idiomas los números son más bajos y se escapan más pasajes. Si puedes, pregunta también en el idioma de los documentos.', at: () => hit('D3-C8'), look: true },
  ...ask(LOYAL, 'El ejército dijo que algunas de estas personas eran desleales a Estados Unidos. ¿Qué dicen los documentos sobre eso?'),
  { t: () => `<b>${$('#sources-h').textContent}</b>. Todos son de la sentencia de 1944.`, h: 'Fred Korematsu se había quedado en su ciudad aunque el ejército le había ordenado irse. La Corte Suprema falló en su contra. Lee todos los pasajes antes de seguir.', at: '#sources-card', look: true, free: true },
  { t: 'Este dice: «There was <b>evidence of disloyalty</b> on the part of some» (hubo pruebas de deslealtad por parte de algunos).', h: 'Otro dice que «no reliable evidence is cited» (no se cita ninguna prueba fiable). ¿Cómo puede una sentencia decir las dos cosas?', at: () => hit('D2-C21'), look: true },
  { t: 'Mira <b>quién está hablando</b>.', h: 'Lo dice el encabezado entre comillas. «Opinion of the Court» es lo que decidieron los jueces, por seis a tres. «Dissenting» es lo que escribió un juez que no estuvo de acuerdo. Di siempre a quién citas.', at: () => $('.res-h', hit('D2-C21')), look: true },

  { part: 'Buscar cada mención', enter: begin(), t: 'Haz clic en <b>Buscar cada mención</b>.', h: 'Una pregunta trae los mejores pasajes, nunca todos. Para un nombre, un número o una palabra quieres cada lugar donde aparece.', at: '#mode [data-m=find]', before: bring(() => $('#mode')), done: () => on('#find') },
  ...look('DeWitt', 'El general DeWitt dio las órdenes en la Costa Oeste.'),
  { t: () => `<b>${count()}</b>, todas en la sentencia de 1944.`, h: 'La tabla las cuenta por documento. Un cero puede significar que el nombre no está o que está escrito de otra forma.', at: '.tbl', look: true },
  ...look('DeWitt, De Witt', 'La sentencia de 1949 escribe el nombre en dos palabras. Las mayúsculas, los acentos y los guiones no cambian nada para la herramienta, pero un espacio sí.'),
  { t: () => `Ahora hay <b>${count()}</b>, en dos documentos.`, h: 'Piensa en todas las formas en que se puede escribir un nombre: otras grafías, abreviaturas, errores de tipeo, otros alfabetos. Haz clic en una línea para leerla en su pasaje.', at: '#find-out', look: true, free: true },
  { t: 'Escribe <b>concentration camp</b>.', h: '¿Cómo llamaban los documentos a estos lugares?', at: '#words', text: 'concentration camp' },
  { t: 'Quita la marca de <b>Solo palabras completas</b>.', h: 'Así también cuenta «concentration camps». Hazlo siempre con el árabe y otros idiomas que unen las palabras entre sí.', at: '.chk', done: () => !$('#whole').checked },
  { t: 'Haz clic en <b>Buscar</b>.', at: '#find-form button', done: counted('concentration camp') },
  { t: () => `<b>${count()}</b>, y solo en la sentencia de 1944.`, h: 'El Tribunal califica la palabra de «unjustifiable» (injustificable). El juez Roberts, que disintió, llama a los «Relocation Centers» un «euphemism for concentration camps» (eufemismo de campos de concentración). Las palabras también pueden ser un hallazgo.', at: '#find-out .sources', look: true, free: true },
  ...look('000, thousand', '¿Cuántas personas fueron trasladadas? Esto encuentra cada número de miles, en cifras o en palabras.'),
  { t: 'Los documentos dan <b>cuatro cifras</b> para estas personas.', h: '112 000 en 1944, 110 000 en 1949, más de cien mil en 1976, unas 120 000 en 2022. La herramienta no puede saber cuál es correcta. Anota quién la dio, cuándo y a quién cuenta.', at: '#find-out .sources', look: true, free: true },
  { t: '<b>Descargar como hoja de cálculo</b> conserva esta lista.', h: 'Tiene cada lugar, con el documento, la página y las palabras de alrededor.', at: named('Descargar como hoja de cálculo'), look: true, free: true },

  { part: 'Elegir los documentos', enter: begin(() => find()), t: 'Haz clic en <b>Hacer una pregunta</b>.', h: 'Los pasajes sobre deslealtad salieron todos de un solo documento. ¿Qué dicen los demás?', at: '#mode [data-m=ask]', before: bring(() => $('#mode')), done: () => !on('#find') },
  side(),
  { t: 'Haz clic en <b>Buscando en todos los documentos</b>.', at: '#scope-n', done: () => $('#scope').open },
  { t: 'Quita la marca de <b>1944 Korematsu v. United States.txt</b>.', h: 'También puedes excluirlos todos con un clic y luego marcar solo los que quieras.', at: () => all('#scope-list label')[1], done: () => K().S.skip.size === 1 },
  side('Esto vuelve a cerrar los ajustes.', false),
  ...ask(SPIES),
  { t: 'Un pasaje, de la <b>ley de 1988</b>.', h: () => `El Congreso escribe que no hubo «acts of espionage or sabotage documented by the Commission» (actos de espionaje o sabotaje documentados por la Comisión). La relevancia es solo ${how('D5-C4')}. El pasaje se muestra porque tiene las palabras poco comunes de tu pregunta.`, at: '#sources-card', look: true },
  side('Ahora recupera el documento que dejaste fuera.'),
  { t: 'Vuelve a <b>marcarlo</b>.', h: 'Tu elección se mantiene hasta que la cambies. Si algo no aparece, mira aquí primero.', at: () => all('#scope-list label')[1], done: () => !K().S.skip.size },
  side('Esto vuelve a cerrar los ajustes.', false),

  { part: 'Cuando no se encuentra nada', enter: begin(), t: `Escribe <b>${LIFE}</b>`, at: '#question', text: LIFE },
  { t: 'Haz clic en <b>Buscar pasajes</b>.', at: '#findBtn', done: came(LIFE) },
  { t: '<b>No se encontró ningún pasaje relevante.</b> Eso no significa que no haya nada.', h: () => `Ningún pasaje alcanzó el mínimo de ${$('#minScore').value}. Así que la herramienta muestra los más cercanos.`, at: '#sources-card .card-h', look: true },
  { t: () => `Lee el <b>más cercano</b>, con relevancia ${how('D3-C9')}.`, h: '«Apartments 20 by 25 feet were assigned to a group of 6 members» (se asignaban viviendas de 20 por 25 pies a grupos de 6 personas). Responde la pregunta, aunque su número es un poco bajo. Mira también los demás.', at: () => hit('D3-C9'), look: true },
  side(),
  { t: 'Haz clic en <b>Más opciones</b>.', h: 'Allí también indicas cuántos pasajes trae una pregunta. El modelo para respuestas redactadas se elige arriba.', at: '.side details.fsec summary', done: () => $('.side details.fsec').open },
  { t: 'Pon la <b>Puntuación mínima de relevancia</b> en <b>0.35</b>.', h: 'Bájala si se te escapan pasajes.', at: '#minScore', text: '0.35' },
  side('Esto vuelve a cerrar los ajustes.', false),
  { t: 'Haz clic en <b>Buscar pasajes</b>.', at: '#findBtn', done: () => !K().S.busy && !!last()?.passages.length },
  { t: () => `Ahora son <b>${$('#sources-h').textContent}</b>.`, h: 'Un mínimo más bajo encuentra más, y más de eso no vendrá al caso. Es un filtro contra el ruido, no una medida de verdad. También puedes preguntar con otras palabras o buscar una palabra.', at: '#sources-card', look: true, free: true },

  { part: 'Una respuesta redactada', enter: begin(), t: `Escribe <b>${MANY}</b>`, h: 'Por la búsqueda de cifras sabes que los documentos dan cuatro.', at: '#question', text: MANY },
  { t: 'Haz clic en <b>Buscar y redactar respuesta</b>.', h: 'Un pequeño modelo de lenguaje la redacta a partir de los pasajes encontrados, en tu dispositivo. Es una descarga de 1,8 GB, una sola vez. El ejemplo trae lo que el modelo escribió a partir de estos pasajes, así que aquí no se descarga nada.', at: '#askBtn', done: written },
  { t: 'Esta es la <b>respuesta</b> que escribió el modelo.', h: 'Una oración, con el pasaje que cita. La línea de abajo dice qué modelo la escribió y cuándo.', at: '#answer', look: true },
  { t: () => `Haz clic en <b>${cited()[0]?.textContent}</b>.`, h: 'Lee cada pasaje citado. El modelo puede equivocarse incluso donde cita uno.', at: () => cited()[0], done: open },
  { t: 'La respuesta es casi <b>palabra por palabra</b> lo que dice esta proclamación.', h: 'Así que la cita es correcta. Pero es lo que dijo un presidente en 1976, 34 años después. ¿Es todo lo que dicen los documentos?', at: '#passage', look: true, free: true },
  { t: 'Haz clic en <b>Cerrar</b>.', at: '#pg-close', done: () => !open() },
  { t: 'La herramienta mira si los <b>nombres, números y citas</b> están en los pasajes citados.', h: 'Lo que no encuentra se enumera aquí. Solo compara palabras. Si una oración significa lo que dice su pasaje, lo juzgas tú.', at: '#check', look: true },
  { t: 'Ahora busca lo que <b>omite</b>. Haz clic en <b>Leer en contexto</b> en el documento de 2022.', h: 'Al modelo se le dieron cinco pasajes, y este es uno de ellos.', at: () => $('.res-f button', hit('D6-C1')), before: bring(() => hit('D6-C1')), done: open },
  { t: 'Aquí dice <b>some 120,000</b> (unas 120 000).', h: 'El modelo tenía este pasaje y no mencionó la cifra. 112 000 y 110 000 ni siquiera estaban entre los cinco. Para contar o enumerar, usa Buscar cada mención.', at: '#passage', before: () => scroll('120,000'), look: true, free: true },
  { t: 'Haz clic en <b>Cerrar</b>.', at: '#pg-close', done: () => !open() },

  { part: 'Guardarlo', enter: begin(async () => { put('#question', MANY); $('#askBtn').click(); await until(written, 8000); }), t: '<b>Copiar con fuente</b> copia un pasaje junto con el nombre de su documento.', h: 'En un PDF se añade la página. En un informe, cita el pasaje y no la respuesta redactada.', at: () => $('#sources .res-f'), look: true, free: true },
  { t: '<b>Descargar todas las búsquedas de esta visita</b> conserva un registro de tu trabajo.', h: 'Tiene cada pregunta, cuándo la hiciste, los documentos en los que se buscó, los pasajes encontrados y la respuesta. Guárdalo antes de cerrar la página, porque la herramienta no conserva la lista.', at: '#logBtn', look: true, free: true },
  ...toCase('Los pasajes que cita la respuesta están marcados. La respuesta también se ofrece, pero sin marcar, porque no es una prueba.')
];
export const end = { t: 'Así se buscó en los seis documentos.', h: 'Ahora toma documentos tuyos. Mira primero cómo se leyeron. Pregunta de varias formas, busca cada grafía y abre cada pasaje antes de citarlo.' };
