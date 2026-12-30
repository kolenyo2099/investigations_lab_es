// The Universal Declaration of Human Rights in the six official languages of the United Nations, and a reading in Spanish:
// which texts belong together, where that goes wrong, what is said in the recording, and a search by meaning. What the model
// makes of these files comes with the example (embedscape/samples/declaration.json, made by embedscape/tests/record.cjs).
// The links, the groups, the map and the results are worked out there and then.
import { win, way, $, all, until, sleep, seen, give, file, toCase } from '../tool.js';

const SOUND = 'declaration-spanish.mp3', MARRY = 'who may marry', BALL = 'football match', LETTERS = 'the police read my letters', PRIVACY = 'privacy of letters and calls'; // the searches, as in record.cjs
const ASYLUM = 'Article 14, Chinese', TORTURE = 'Article 5, Chinese', NATION = 'Article 15, Arabic', MARRIAGE = `${SOUND} 6:30`, WRONG = `${SOUND} 3:00`; // what is opened on the map
const K = () => win.kitLearn, S = () => K().S, on = (id) => $(id) && !$(id).hidden, table = () => file('samples/declaration.csv', 'declaration.csv', 'text/csv'), voice = () => file(`samples/${SOUND}`, SOUND, 'audio/mpeg');
const item = (name) => S().items.findIndex(x => x.label === name), open = () => $('#detail').open, shows = (name) => () => open() && $('#dTitle').textContent === name, group = (name) => S().net.group[item(name)], button = (name) => () => $('#clList').children[group(name)];
const lines = (box) => all(`${box} .hit`).map(e => ({ e, name: S().items[e.dataset.i].label, much: /(\d\.\d+)(?=, estabilidad|$)/.exec(e.textContent)?.[1] })), line = (box, name) => lines(box).find(l => l.name === name), much = (box, n) => (+lines(box)[n]?.much).toFixed(2); // the lines of a list, and how alike each is
const began = (then) => async () => { await until(K); await K().fill([await table(), await voice()]); await until(() => on('#scr-work') && $('#deck canvas'), 20000); await sleep(400); await then?.(); };
const bring = (e) => async () => { e().scrollIntoView({ block: 'center', behavior: way.quick || way.still ? 'auto' : 'smooth' }); if (!way.quick) await sleep(600); }; // goes there first when it is far away, and the ring shows once the page rests

const point = (name, h) => ({ t: 'Haz clic en el <b>punto</b> dentro del anillo.', h, at: '#deck', before: bring(() => $('#deck')), spot: () => K().spot(item(name)), run: () => K().open(item(name)), done: shows(name) }); // a point on the map
const close = { t: 'Haz clic en <b>Cerrar</b>.', at: '.d-x button', done: () => !open() };
const whole = (h) => ({ t: 'Haz clic en <b>Ver el mapa completo</b>.', h, at: '#fitBtn', before: bring(() => $('#deck')), skip: () => !on('#fitBtn'), done: () => !on('#fitBtn') });
const clear = (h) => ({ t: 'Haz clic en <b>Vaciar la lista</b>.', h, at: '#clearQ', done: () => !S().listed.length }), alike = (name, h) => ({ t: 'Haz clic en <b>Buscar similares</b>.', h, at: '#dSimilar', done: () => !open() && S().qi === item(name) });
const side = (h = 'En una pantalla pequeña, los grupos, las etiquetas y el guardado están detrás de este botón.', want = true) => ({ t: `Haz clic en <b>${want ? 'Grupos' : 'Ocultar grupos'}, etiquetas y guardado</b>.`, h, at: '.side-flip', before: bring(() => $('.side-flip')), skip: () => !seen($('.side-flip')) || seen($('.side')) === want, done: () => seen($('.side')) === want }), back = side('', false);
const choose = (name, h) => [side(), { t: () => `Haz clic en <b>Grupo ${group(name) + 1}</b>.`, h, at: button(name), before: bring(button(name)), done: () => S().group === group(name) }, back];
const search = (q, h = '') => [{ t: `Escribe <b>${q}</b> (en inglés).`, h, at: '#q', text: q, before: bring(() => $('#qForm')) }, { t: 'Haz clic en <b>Buscar</b>.', at: '#qForm button', done: () => S().qtext === q }];

export default [
  { part: 'Cargarlo', t: 'Haz clic en <b>Elegir archivos</b> y abre la tabla.', h: 'Contiene la Declaración Universal de Derechos Humanos en los seis idiomas oficiales de las Naciones Unidas: 30 artículos, 180 filas. Aquí cualquiera puede comprobar qué va junto, y así ver hasta dónde fiarse de la herramienta.', at: '#pick', instead: true, run: async () => give('#file', await table()), done: () => on('#scr-check') },
  { t: 'La herramienta leyó <b>180 filas</b>.', h: 'Mira aquí primero. Aquí se nombran las filas sin texto, los textos que se repiten palabra por palabra y los archivos que no se pueden leer.', at: () => $('#checks .ck'), look: true },
  { t: 'Deduce los <b>idiomas</b> por las letras y por las palabras comunes.', h: 'Lo que los textos de un idioma tienen en común se quita antes de compararlos. Si no, el árabe quedaría unido con el árabe solo por ser árabe.', at: () => all('#checks .ck').at(-1), look: true },
  { t: 'Haz clic en <b>Columnas (detectadas automáticamente)</b>.', at: '#colsBox summary', done: () => $('#colsBox').open },
  { t: 'Solo se compara la columna bajo <b>Texto</b>.', h: 'Los nombres, como “Article 5, Spanish”, son para ti. La herramienta no los usa. Si eligió la columna equivocada, elige otra aquí.', at: '#colsList', look: true },
  { t: 'Haz clic en <b>Añadir más archivos</b> y abre la grabación.', h: 'Una persona voluntaria lee la Declaración en voz alta en español. Ninguna lista dice qué artículo se lee cuándo.', at: '#moreBtn', instead: true, run: async () => K().add([await voice()]), done: () => S()?.clips.length > 0 && on('#scr-check') },
  { t: 'La grabación cuenta como <b>unos 16 puntos</b>, uno por cada 30 segundos.', h: 'Una parte puede tener el final de un tema y el principio del siguiente.', at: () => all('#checks .ck').find(e => e.textContent.includes('grabaci')), look: true },
  { t: 'Haz clic en <b>Crear el mapa</b>.', h: 'La herramienta descarga su modelo una vez, 396 MB para texto y sonido. El ejemplo trae lo que el modelo sacó de estos dos archivos, así que aquí no se descarga nada. Los vínculos se calculan ahora.', at: '#buildBtn', done: () => on('#scr-work') && !!$('#deck canvas') },

  { part: 'Leer el mapa', enter: began(), t: () => `La herramienta trazó <b>${$('#headline b').textContent} vínculos</b>. El azar por sí solo daría ${/daría (.+?)\. /.exec($('#headline').textContent)[1]}.`, h: 'Así que cerca de un vínculo de cada diez puede ser azar, y nadie puede ver cuál. Comprueba un vínculo antes de apoyarte en él.', at: '#headline', look: true },
  { t: 'Haz clic en <b>Cómo se contaron los vínculos</b>.', at: '.rule summary', done: () => $('.rule').open },
  { t: 'Solo se unen los pares que superan la <b>similitud necesaria</b>.', h: () => `Por debajo, elementos que no tienen nada que ver alcanzan las mismas cifras. El dibujo mantiene juntos solo el ${/\d+ ?%/.exec($('#ruleNote').textContent)[0]} de los vecinos más cercanos, así que fíate más de las líneas que de las distancias.`, at: '.rule', look: true, after: () => { $('.rule').open = false; } },
  ...choose(ASYLUM, 'Cada grupo muestra uno de sus textos. “Estabilidad 100 %” significa que la herramienta buscó grupos 20 veces, cada vez sin una quinta parte de los elementos, y estos se mantuvieron juntos cada vez.'),
  { t: 'Es el <b>Article 14</b> en los seis idiomas, y una parte de la grabación.', h: 'La herramienta solo tenía los textos y el sonido.', at: '#results', look: true },
  point(ASYLUM, 'Los puntos de este grupo brillan ahora; los demás están tenues.'),
  { t: 'Está unido al <b>Article 14</b> en los otros cinco idiomas.', h: () => `Así te enteras de qué trata un texto sin leer su idioma. El número dice cuánto se parecen dos elementos, aquí de ${much('#dNear', 0)} hasta ${much('#dNear', 4)}.`, at: '#dNear', look: true },
  { t: 'Haz clic en <b>Article 14, English</b>.', at: () => line('#dNear', 'Article 14, English')?.e, done: shows('Article 14, English') },
  { t: 'Así que el texto en chino trata del <b>asilo</b>.', h: '“Abrir el original” lleva a la fuente, si tu tabla tiene enlaces. Antes de citar un texto, pide a una persona que conozca el idioma que lo traduzca.', at: '#detail', look: true },
  close, whole('Seguir un vínculo acercó el mapa.'),

  { part: 'Dónde se equivoca', enter: began(), t: () => `Hay 30 artículos, pero solo <b>${all('#headline b')[1].textContent} grupos</b>.`, h: 'Así que algunos grupos deben contener más de un artículo. Cuenta así siempre que sepas más o menos qué esperar.', at: '#headline', look: true },
  ...choose(TORTURE, 'Un artículo en seis idiomas da seis textos. Este grupo tiene 18, y una parte de la grabación.'),
  { t: 'Son <b>tres artículos</b>: 4, 5 y 9.', h: 'Tratan de la esclavitud, la tortura y la detención arbitraria. Los tres dicen lo que no se debe hacer a nadie. La herramienta junta lo que se parece, no solo lo que es igual.', at: '#results', look: true },
  point(TORTURE, 'Este es el artículo sobre la tortura, en chino.'),
  { t: 'Sus traducciones <b>no siempre van primero</b>.', h: () => `El artículo sobre la detención, en chino, tiene ${line('#dNear', 'Article 9, Chinese').much}. El artículo sobre la tortura, en francés, solo tiene ${line('#dNear', 'Article 5, French').much}. No hay un número a partir del cual dos textos digan lo mismo.`, at: '#dNear', look: true },
  close, clear('Entonces todos los puntos vuelven a brillar.'),
  point(NATION, 'Es tenue y pequeño. Los puntos así no están en ningún grupo.'),
  { t: '<b>Nada está unido</b> a él.', h: 'Es el Article 15 en árabe, sobre la nacionalidad. Todas sus traducciones están en la tabla. Que falte un vínculo no significa que no haya nada.', at: '#dNear', look: true },
  alike(NATION, 'Esto enumera los elementos más cercanos, aunque no superen el límite.'),
  { t: () => `${['Ninguna', 'Una', 'Dos', 'Tres', 'Cuatro', 'Las cinco'][lines('#results').filter(l => /^Article 15,/.test(l.name)).length]} de sus cinco traducciones ${lines('#results').filter(l => /^Article 15,/.test(l.name)).length > 1 ? 'están' : 'está'} <b>entre los diez más cercanos</b>.`, h: 'Haz esto siempre que algo quede solo. Estas cifras se cuentan de otra manera que las de los vínculos. Compáralas solo dentro de una misma lista.', at: '#results', look: true },
  clear(),

  { part: 'Lo que dice la grabación', enter: began(), t: 'La <b>grabación</b> también está en este mapa, como 16 puntos.', h: 'Ninguna lista dice qué se lee cuándo. Los vínculos muestran de qué puede tratar una parte.', at: '#deck', before: bring(() => $('#deck')), look: true },
  side(),
  { t: 'Haz clic en <b>Tipo</b>.', h: 'Los colores muestran entonces qué puntos son textos y cuáles son partes de la grabación.', at: '[data-color=medium]', done: () => S().colorBy === 'medium' },
  back,
  point(MARRIAGE, 'Es la grabación de 6:30 a 7:00.'),
  { t: 'Está unida al <b>Article 16</b> en los seis idiomas.', h: 'La herramienta comparó el propio sonido con los textos. El Article 16 trata del matrimonio.', at: '#dNear', look: true },
  { t: 'Pulsa <b>reproducir</b> y compruébalo.', h: 'Escucha “casarse y fundar una familia”. Para cada palabra que se dice, usa HRC Transcribir, otra herramienta del kit.', at: '#dMedia', look: true, free: true },
  close,
  point(WRONG, 'Es la grabación de 3:00 a 3:30.'),
  { t: () => `Tiene <b>un vínculo</b>, al Article 13 en ruso, con ${much('#dNear', 0)}.`, h: () => `El sonido y el texto necesitan ${S().net.rule['sound|text'].at.toFixed(2)} para unirse, así que apenas pasa. El Article 13 trata de moverse dentro de un país y de salir de él.`, at: '#dNear', look: true },
  { t: 'Pulsa <b>reproducir</b> y comprueba este también.', h: 'Escucha “país” y “territorio”. ¿De verdad es el Article 13?', at: '#dMedia', look: true, free: true },
  alike(WRONG),
  { t: 'Ahora el <b>Article 2</b> aparece primero.', h: 'Dice que nadie puede ser tratado de forma distinta por el país o territorio al que pertenece. Eso es lo que se está leyendo. Así que el vínculo estaba mal.', at: '#results', look: true },
  clear(),

  { part: 'Buscar por significado', enter: began(), ...search(MARRY)[0], h: 'Dilo con tus palabras y en cualquier idioma. La herramienta compara significados. Este ejemplo busca en inglés.' },
  search(MARRY)[1],
  { t: 'El <b>Article 16</b> aparece primero en los seis idiomas.', h: () => `Después las cifras bajan de ${much('#results', 5)} a ${much('#results', 6)}. Un salto así muestra más o menos dónde acaban los que encajan. Compara las cifras solo dentro de una búsqueda.`, at: '#results', look: true },
  { t: 'La grabación tiene una <b>lista propia</b>, y 6:30 va primero.', h: 'Ahí se lee el Article 16. Así puedes buscar un lugar en una grabación larga.', at: () => line('#results', MARRIAGE).e, look: true },
  ...search(BALL, 'Ahora algo que estos textos no dicen.'),
  { t: 'Siempre hay <b>un elemento más cercano</b>.', h: () => `Ningún artículo trata de fútbol. Las cifras están muy juntas, de ${much('#results', 0)} a ${much('#results', 9)}, sin salto. La herramienta no puede decirte que nada encaja. Tienes que leer.`, at: '#results', look: true },
  ...search(LETTERS, 'El Article 12 protege las cartas. ¿Saldrá primero?'),
  { t: () => `No. El <b>Article 12</b> aparece apenas en el número ${lines('#results').findIndex(l => /^Article 12,/.test(l.name)) + 1}.`, h: 'La palabra “police” trae textos sobre la detención y sobre ser una persona ante la ley. Otra vez no hay salto. Baja por la lista y prueba otras palabras.', at: '#results', look: true },
  ...search(PRIVACY),
  { t: 'Ahora el <b>Article 12</b> está primero en los seis idiomas.', h: 'Pide lo mismo de varias maneras, como preguntarías a una persona. Lo que ninguna búsqueda trae puede seguir ahí. Con <b>Mostrar los más cercanos</b>, encima de la lista, ves hasta 50 elementos.', at: '#results', look: true },

  { part: 'Etiquetar y guardar', enter: began(), ...choose(MARRIAGE)[0] },
  ...choose(MARRIAGE, 'Contiene el Article 16 y la parte de la grabación donde se lee. Ponles un nombre tuyo.').slice(1),
  { t: 'Haz clic en <b>Seleccionar para etiquetar</b>.', h: 'También puedes abrir elementos uno por uno y hacer clic allí en «Seleccionar para etiquetar».', at: '#selRes', before: bring(() => $('#selRes')), done: () => S().sel.size > 0 },
  side('El nombre va aquí.'),
  { t: 'Escribe <b>marriage</b> (matrimonio) como nombre de la etiqueta.', at: '#tagInput', before: bring(() => $('#tagInput')), text: 'marriage', any: true },
  { t: 'Haz clic en <b>Añadir</b>.', at: '#tagForm button', done: () => S().tags.size > 0 },
  { t: 'Una <b>etiqueta</b> es tu propia palabra para lo que has leído.', h: 'Márcala para ver solo sus elementos. Los grupos vienen de la herramienta y pueden cambiar cuando añades archivos. Tus etiquetas se quedan con sus elementos.', at: '#tagList', look: true, free: true },
  { t: 'Hay <b>tres maneras</b> de conservar el trabajo.', h: '«Guardar este mapa» crea un archivo que esta herramienta vuelve a abrir. Guarda los textos completos. Las dos hojas de cálculo enumeran los elementos con sus grupos y etiquetas, y cada vínculo con su número.', at: '.saves', look: true, free: true },
  back,
  ...toCase('Se ofrecen los elementos etiquetados. De la grabación también se guarda el tiempo.')
];
export const end = { t: 'Así se juntan textos y una grabación en un mismo mapa.', h: 'Ahora toma material tuyo: publicaciones, documentos, fotos, grabaciones. Mira primero lo que se leyó. Después abre cada vínculo en el que quieras apoyarte.' };
