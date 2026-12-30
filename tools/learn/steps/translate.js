// The law from 2010 that the military in Myanmar calls people up with, in Burmese: test the tool in that language first, then
// translate the law, find what the model made up, and save it with what is still open.
// The model is 900 MB, so translate/replay.js sends what it wrote for these two texts, unchanged (samples/recorded.json).
import { win, $, all, until, sleep, file, put, way, seen, toCase } from '../tool.js';

const REC = await (await fetch('../translate/samples/recorded.json')).json(), K = () => win.kitLearn, NAME = 'military-service-law-2010.docx', TERM = 'ပြည်သူ့စစ်မှုထမ်း', AS = 'military service';
const LAW = { council: 'နိုင်ငံတော်', number: '(နိုင်ငံတော်', date: '(၂၀၁၀', title: TERM, ages: '(ခ) စစ်မှုထမ်းရမည့်အသက်', chapter: 'အခန်း', signed: '(ပုံ)', rank: 'ဗိုလ်ချုပ်' }; // how the lines that matter begin
const RIGHT = { council: 'State Peace and Development Council', number: '(State Peace and Development Council Law No. 27/2010)', date: '(4 November 2010)', title: 'People’s Military Service Law', signed: '(Signed) Than Shwe', chapter: `Chapter 2: ${AS} [rest unclear]` };

// ---------------------------------------------------------------- the sentences, and what the tool found odd about them
const out = () => $('#outputText'), of = (key) => K().said.find(s => s.a.startsWith(LAW[key])), nth = (i) => K().said[i], says = (s) => K().text(s), odd = () => K().said.filter(s => K().doubts(s).length), real = () => K().said.filter(s => /\p{L}/u.test(s.a));
const here = () => K().said[Math.max(0, K().said.findLastIndex(s => s.from <= out().selectionStart))]; // the one that the cursor is in
const write = (t, from, to = from) => { out().setRangeText(t, from, to, 'end'); out().dispatchEvent(new win.Event('input', { bubbles: true })); }, fix = (s, right) => { const { from } = s; write(right, from, s.to); out().setSelectionRange(from, from); };
const wrong = () => K().said.filter(s => /civil service/i.test(says(s))), swap = () => { for (const s of wrong()) fix(s, says(s).replace(/Civil Service Act/, RIGHT.title).replace(/civil service/gi, (m) => m[0] === 'C' ? 'Military service' : AS)); }; // only the term
const chips = () => { let at = 0; return [...$('#words').childNodes].map(e => { const t = e.nodeType === 3 ? e.data : e.firstChild.data; at += t.length; return { e, t, from: at - t.length, to: at }; }).filter(c => c.e.dataset); }, first = () => chips()[0], last = () => chips().findLast(c => c.to <= TERM.length); // the words of the source, as this browser splits them

// ---------------------------------------------------------------- steps that come up more than once
const next = (want, t, h) => ({ t, h, at: '#next', many: true, done: () => here() === want() && out().selectionEnd > out().selectionStart, async run() { for (let i = 0; i < 40 && !this.done(); i++) { $('#next').click(); await sleep(way.quick ? 0 : 1200); } } });
const go = (want, t, h) => ({ t, h, at: '#outputText', before() { K().reach(want()); }, spot() { const [x, y] = K().spot(want().from + 4), r = out().getBoundingClientRect(); return [r.left + x, r.top + y - out().scrollTop]; }, run: () => K().select(want()), done: () => here() === want() });
let typed = 0; const correct = (key, ok, t, h) => ({ // the sentence is selected, so that people can type over it. It is done once the right one is there and the person has stopped typing
  t, h, at: '#outputText', get text() { const s = of(key), v = out().value; return v.slice(0, s.from) + RIGHT[key] + v.slice(s.to); }, done: () => ok.test(says(of(key))) && performance.now() - typed > 700, before() { K().select(of(key)); out().addEventListener('input', () => { typed = performance.now(); }); },
  async run() { const s = of(key), r = RIGHT[key]; if (way.quick || way.still) return write(r, s.from, s.to); for (let i = 0, { from, to } = s; i < r.length; i++, to = ++from) { write(r[i], from, to); await sleep(Math.min(60, 1500 / r.length)); } }
});
const panel = (what) => ({ t: 'Haz clic en <b>Idiomas, nombres e historial</b>.', h: '', at: '.side-flip', skip: () => !seen($('.side-flip')) || seen($(what)), before() { $('.side-flip').scrollIntoView({ block: 'center', behavior: 'instant' }); } }); // only on a phone, where the panel is folded
const translate = (h, n) => ({ t: 'Haz clic en <b>Traducir</b>.', h, at: '#translateBtn', slow: 'Las oraciones llegan una tras otra.', done: () => K().said.length === n && !K().busy });

async function enter(n) { // brings the freshly opened tool to where part n begins
  await until(() => K() && $('#testLang option:nth-child(3)'));
  if (n < 4) { put('#testLang', 'mya_Mymr'); $('#test').click(); } else K().useText(REC[1].text, NAME, { kind: 'Documento de Word', file: await file(`samples/${NAME}`) });
  await until(() => K().ready, 10000); K().translate(); await until(() => !K().busy, 15000);
  if (n > 4) for (const k of ['council', 'number', 'date']) fix(of(k), RIGHT[k]); if (n > 5) { put($('#gloss'), `${TERM} = ${AS}`); fix(of('title'), RIGHT.title); swap(); fix(of('signed'), RIGHT.signed); } if (n > 6) fix(of('chapter'), RIGHT.chapter); out().setSelectionRange(0, 0);
}
let more = 0; // in how many more sentences the example corrects the term

export default [
  { part: 'Probar el idioma', t: 'En «¿Qué tal funciona en tu idioma?», elige <b>Birmano</b>.', h: 'En 2024 los militares de Myanmar empezaron a reclutar con una ley de 2010. La ley está en birmano. Antes de traducirla, prueba qué tan bien funciona la herramienta en ese idioma. Este ejemplo traduce al inglés.', at: '#testLang', pick: 'mya_Mymr' },
  { t: 'Haz clic en <b>Probar</b>.', h: 'Carga cinco artículos de la Declaración Universal de Derechos Humanos en birmano. Se conoce su redacción oficial en inglés, así que puedes compararla con lo que sale.', at: '#test', done: () => seen($('#translateBtn')) && K().ready },
  { t: 'La herramienta dice <b>lo que leyó</b>.', h: 'Ahora descargaría su modelo, de 900 MB, una vez. El ejemplo trae lo que el modelo escribió para estos textos, así que aquí no se descarga nada. El texto se queda en tu dispositivo.', at: '#checks', look: true },
  translate('El modelo toma una oración tras otra, unos segundos cada una. Aquí el resultado grabado va más rápido.', 8),

  { part: 'Leer el resultado', enter: () => enter(2), t: () => `La herramienta dice que revises primero <b>${odd().length} de ${real().length}</b> oraciones.`, h: 'Puntúa qué tan seguro estaba el modelo de cada oración, de 0 a 100, y compara los números de ambos textos. Cuando se probó, casi todas las oraciones por debajo de 50 tenían algo mal.', at: '#headline', look: true },
  next(() => nth(0), 'Haz clic en <b>Siguiente a revisar</b>.', 'Lleva de una oración dudosa a la siguiente, para que no se te escape ninguna.'),
  { t: 'Compárala con la <b>redacción oficial</b>.', h: 'Sobre la traducción están la oración en birmano, lo que tiene de raro y, aquí, también cómo debería leerse. La idea principal pasó. “Cruel, inhuman or degrading” (cruel, inhumano o degradante) se volvió “insult” (insulto).', at: '#strip', look: true },
  next(() => nth(5), 'Haz clic otra vez en <b>Siguiente a revisar</b>.', 'Lee la oración como si no conocieras la redacción oficial. ¿Notarías que está mal?'),
  { t: 'El artículo protege a las personas de <b>perder</b> sus bienes.', h: 'La traducción dice que no pueden renunciar a ellos. Es buen inglés y dice otra cosa. La mayoría de los errores de un modelo de traducción son así.', at: '#strip', look: true },
  next(() => nth(7), 'Haz clic una vez más en <b>Siguiente a revisar</b>.', 'Es la última oración dudosa de este texto.'),
  { t: 'Un <b>derecho</b> se volvió una noticia.', h: () => `Nadie puede ser obligado a pertenecer a una asociación, dice el artículo. La traducción informa que no se está obligando a la gente. El modelo estaba ${nth(7).sure} de 100 seguro.`, at: '#strip', look: true },
  go(() => nth(6), 'Ahora haz clic en la oración <b>anterior</b>. No estaba en la lista.', 'Puedes hacer clic en cualquier oración. Su original aparece entonces sobre la traducción.'),
  { t: 'Esta está bien, <b>palabra por palabra</b>.', h: 'Así que en birmano la herramienta muestra de qué trata un texto. Lo que quieras citar debe revisarlo alguien que lea birmano. Prueba tu propio idioma de la misma manera.', at: '#strip', look: true },

  { part: 'Abrir la ley', enter: () => enter(3), t: 'Haz clic en <b>Importar</b>.', h: 'La herramienta trabaja con un texto a la vez. Guarda lo que necesites antes de abrir el siguiente. Allí también se puede pegar un texto corto.', at: '#nav [data-go=in]', done: () => seen($('#pick')) },
  { t: 'Haz clic en <b>Elegir archivo</b> y abre la ley.', h: 'Es la Ley del Servicio Militar Popular del 4 de noviembre de 2010, como documento de Word. Donde hay «…», se dejaron fuera secciones para el ejemplo. El ejemplo pone el archivo por ti.', at: '#pick', instead: true, slow: 'La herramienta carga su lector de documentos de Word.', run: async () => K().readFile(await file(`samples/${NAME}`)), done: () => seen($('#translateBtn')) && K().ready && !!K().doc.kind },
  { t: 'La herramienta dedujo el idioma por las <b>letras</b>.', h: 'Otros idiomas se escriben con las mismas letras, como el shan. Si la deducción está mal, elige el idioma correcto en «De». En «A» puedes elegir otro que no sea inglés.', at: '#checks', look: true },
  { t: 'Haz clic en <b>Texto tal como se enviará al modelo</b>.', h: 'Mira si entró todo: el título, las secciones, la firma. Los PDF a menudo pierden partes o mezclan sus columnas.', at: '.mapping summary', done: () => $('.mapping').open },
  { t: 'En <b>Más opciones</b> hay un segundo modelo.', h: 'Suele ser mejor en los 50 idiomas que conoce, pero el birmano no es uno de ellos. Necesita un navegador más nuevo y una descarga de 3.1 GB.', at: '#moreOpts', look: true, free: true },
  translate('La firma del final y el título del principio se traducen como todo lo demás. Ahí es donde más falla.', REC[1].messages.filter(m => m.said).length),

  { part: 'Comparar los números', enter: () => enter(4), t: () => `Revisa primero <b>${odd().length} de ${real().length}</b> oraciones.`, h: 'Una ley está llena de números: fechas, edades, años. Tienen que ser iguales en ambos textos. Así que los números son lo que puedes comprobar sin saber el idioma.', at: '#headline', look: true },
  next(() => of('council'), 'Haz clic en <b>Siguiente a revisar</b>.', 'Es la segunda línea de la ley.'),
  { t: 'Un número bajo no significa que esté <b>mal</b>.', h: 'Esto está casi bien. El gobierno militar de entonces se llamaba en inglés “State Peace and Development Council”. El ejemplo lo corrige por ti en el paso siguiente.', at: '#strip', look: true, after: () => fix(of('council'), RIGHT.council) },
  next(() => of('number'), 'Haz clic en <b>Siguiente a revisar</b>.', 'Después compara los números. En la oración en birmano, las cifras pequeñas son los mismos números en los dígitos que conoces.'),
  correct('number', /development council law no\.? ?27.?2010/i, `Escribe <b>${RIGHT.number}</b>.`, 'El modelo inventó una oración sobre India. El original tiene 27/2010, el número de la ley, y antes el mismo nombre de arriba. La oración está seleccionada, así que lo que escribes la reemplaza.'),
  next(() => of('date'), 'Haz clic en <b>Siguiente a revisar</b>.', '¿Qué números tiene esta línea en birmano?'),
  correct('date', /4 november 2010|november 4,? 2010/i, `Escribe <b>${RIGHT.date}</b>.`, 'El modelo escribió sobre la Biblia. La línea tiene 2010 y 4, y entre ellos နိုဝင်ဘာ, la palabra para noviembre. Es la fecha de la ley.'),
  go(() => of('ages'), 'Haz clic en la oración larga de las <b>edades</b>.', 'No está en la lista. Compara sus números igualmente, uno tras otro.'),
  { t: 'Hombres de 18 a 35, mujeres de 18 a 27: los números <b>coinciden</b>.', h: 'Para personas calificadas sube hasta 45 y 35. Noticias de 2024 dan las mismas edades. Una segunda fuente que no dependa del modelo es la mejor comprobación.', at: '#strip', look: true },

  { ...go(() => of('title'), 'Haz clic en <b>The Civil Service Act</b>, el título de la ley.', () => `El modelo estaba ${of('title').sure} de 100 seguro, así que no está en la lista. Pero esta ley trata de personas que tienen que ir al ejército. Eso no es “civil service” (función pública).`), part: 'Corregir nombres y términos', enter: () => enter(5) },
  { t: () => `En el título en birmano, sobre la traducción, haz clic en <b>${first()?.t}</b>.`, h: 'Esta palabra y las siguientes significan servicio militar. Un diccionario, una persona que hable el idioma o una nota en ambos idiomas te dicen estas cosas. Un clic te ahorra escribirlas.', at: () => first()?.e, done: () => !$('#term').hidden },
  { t: () => `Ahora haz clic en <b>${last()?.t}</b>.`, h: 'El segundo clic toma también lo que está en medio.', at: () => last()?.e, skip: () => $('#termSrc').textContent === TERM, done: () => $('#termSrc').textContent === TERM },
  { t: `Escribe cómo debe traducirse: <b>${AS}</b>.`, h: '', at: '#termTo', text: AS },
  { t: 'Haz clic en <b>Añadir a nombres y términos</b>.', h: 'No puedes decirle al modelo que use tus palabras. Pero la herramienta busca el término en cada oración y dice dónde la traducción no lo tiene.', at: '#term button', done: () => $('#gloss').value.includes(AS) },
  { t: () => `Ahora hay <b>${odd().length}</b> oraciones en la lista.`, h: () => `El original tiene el término en ${K().said.filter(s => s.a.includes(TERM)).length} oraciones, y la traducción de ninguna dice “${AS}”. Un modelo comete el mismo error una y otra vez, y está bastante seguro.`, at: '#headline', look: true },
  correct('title', /people.?s military service law/i, `Escribe <b>${RIGHT.title}</b>.`, 'La ONU y las agencias de noticias llaman así a la ley en inglés. Usa el nombre habitual de una ley, una oficina o un grupo, para que otras personas puedan encontrarlo.'),
  { t: () => `Ahora “civil service” quedó corregido en <b>${more} oraciones más</b>.`, h: 'Solo se cambia el término. Todo lo demás queda como lo escribió el modelo.', at: '#outputText', look: true, before() { more ||= wrong().length; swap(); K().select(of('title')); out().scrollTop = 0; } },
  go(() => of('signed'), 'Haz clic en <b>Millions of gold</b> (millones de oro), cerca del final.', () => `Aquí es donde se firma la ley. El modelo estaba ${of('signed').sure} de 100 seguro.`),
  correct('signed', /than shwe/i, `Escribe <b>${RIGHT.signed}</b>.`, 'သန်း significa millón y ရွှေ significa oro. Aquí son un nombre: el general Than Shwe, que dirigió el gobierno militar hasta 2011. Los modelos traducen los nombres palabra por palabra, y nada te avisa.'),

  { ...next(() => of('chapter'), 'Haz clic en <b>Siguiente a revisar</b>.', 'Quedan unas pocas oraciones.'), part: 'Marcar lo que queda abierto', enter: () => enter(6), before() { out().setSelectionRange(0, 0); } },
  correct('chapter', /chapter 2.*military service.*\[/i, `Escribe <b>${RIGHT.chapter}</b>.`, 'El original no tiene ningún versículo de la Biblia. Tiene el número 2, အခန်း, que significa capítulo, y el término que ya conoces. Escribe abiertamente lo que no está claro. Un vacío que todos ven es mejor que una suposición.'),
  next(() => of('rank'), 'Haz clic en <b>Siguiente a revisar</b>.', 'Lleva a las líneas bajo la firma.'),
  { t: 'Deja estas dos líneas <b>como están</b>.', h: 'Dan el rango y el cargo de quien firmó. No tienes que resolverlo todo. La herramienta cuenta lo que queda abierto, y la descarga lo señala para quien lo revise.', at: '#strip', look: true },
  panel('#spk'),
  { t: 'Marca esto solo cuando sea <b>cierto</b>.', h: 'Una persona que hable el idioma vería lo que tú y la herramienta pasaron por alto: la primera línea debería decir “Union of Myanmar”. Cuando alguien haya revisado el texto, marca esto y anota quién fue. Si cambias el texto después, la marca se quita.', at: () => $('#spk').closest('label'), look: true },

  { part: 'Guardarlo', enter: () => enter(7), t: 'Elige cómo conservar la traducción.', h: '<b>Copiar</b> toma el texto. <b>Descargar ambos en paralelo</b> lleva el original, la traducción y lo que aún falta revisar, oración por oración. También dice que nadie que hable el idioma la ha revisado.', at: () => $('#pairBtn').parentElement, look: true, free: true },
  panel('#histSec'),
  { t: 'El <b>historial</b> está desactivado.', h: 'Activado, guarda tus traducciones en este navegador, y cualquiera que use esta computadora puede leerlas. Un expediente las guarda cifradas.', at: '#histSec', look: true },
  ...toCase('Ofrece la traducción con su original, y dice cómo se hizo y quién la revisó.')
];
export const end = { t: 'Así se tradujo la ley.', h: 'Ahora prueba tu propio idioma y después abre un texto tuyo. Mira primero los números y los nombres, y pide a alguien que hable el idioma que revise lo que quieras usar.' };
