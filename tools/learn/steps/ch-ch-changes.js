// Learn Ch-Ch-Changes: when was the detention center near Dabancheng, China, built? From a place and two words to two dates,
// then to the results that are wrong, and to other sources. The search was recorded with the app (ch-ch-changes/samples): the
// pictures, and how well each of them fits some words. The lists are worked out from that there and then. Esri's pictures are live.
import { win, way, all, $, sleep, until, seen, toCase, put } from '../tool.js';

const K = () => win.kitLearn, press = (e) => (typeof e === 'string' ? $(e) : e()).click(), txt = (s) => $(s)?.textContent.trim() || '';
const PLACE = '43.3845, 88.29', VILLAGE = '43.3558, 88.2821', LARGE = 'Apareció «large buildings»', PRISON = 'Apareció «prison»', SOLAR = 'Apareció «solar farm»';
const rows = () => all('#result-list button'), row = (n) => () => rows()[n - 1], number = (q) => rows().findIndex(r => r.textContent.includes(q)) + 1, strength = (n) => $('.fit-score', row(n)()).textContent;

// What there is once a step is done
const there = () => { const v = K().view(), [lat, lon] = PLACE.split(',').map(Number); return Math.abs((v.ymin + v.ymax) / 2 - lat) < .01 && Math.abs((v.xmin + v.xmax) / 2 - lon) < .01 && v.xmax - v.xmin < 1; };
const chosen = () => !!txt('#area-size') && seen($('#scan-workload')), searched = (q) => () => seen($('#results')) && !seen($('#scan-progress')) && txt('#searched-terms') === `Se buscó: ${q}.`;
const pictures = () => ['before', 'after'].every(w => $(`#image-${w}`).naturalWidth), opened = (n) => () => seen($('#inspection')) && row(n)().getAttribute('aria-current') === 'true' && (pictures() || esri());
const esri = () => $('#imagery-esri').getAttribute('aria-pressed') === 'true' && (none() || !busy() && pictures()), busy = () => $('#comparison').dataset.busy || '', none = () => /No se pudo|No se pudieron|solo tiene/.test(busy()), date = (w) => txt(`#source-${w}`).replace(/\s*↗$/, '');

// What the parts before have done, for people who begin later
const shut = () => { if (seen($('#inspection'))) press('#close-inspection'); };
async function area(years = true) { await until(K); await K().ready; put('#map-place', PLACE); press('#place-search button'); await until(there, 9000); press('#use-view'); await until(chosen, 5000); if (years) { put('#start', '2017'); put('#end', '2023'); } }
async function search(q, after) { K().quick = true; put('#before', ''); put('#after', after); press('#submit'); await until(searched(q), 20000); K().quick = false; }
const prison = async () => { await area(); await search(PRISON, 'prison'); }, large = async () => { await area(); await search(LARGE, 'large buildings'); put('#threshold', .8); };

// A slider: where its handle is at a value, and how it gets there
const along = (s, v) => { const e = $(s), r = e.getBoundingClientRect(); return [r.left + 8 + (r.width - 16) * ((v ?? +e.value) - e.min) / (e.max - e.min), r.top + r.height / 2]; };
const slider = (s, to) => ({ spot: () => along(s), to: () => along(s, to), run: async () => { const e = $(s), from = +e.value, n = way.quick || way.still ? 1 : 45; for (let i = 1; i <= n; i++) { put(e, from + (to - from) * i / n); way.move(...along(s)); await sleep(16); } } });

const go = (q, h = '') => ({ t: 'Haz clic en <b>Buscar en esta zona</b>.', h, at: '#submit', done: searched(q) }), close = { t: 'Haz clic en <b>Cerrar</b>.', at: '#close-inspection', done: () => !seen($('#inspection')) };
const [save, keep, kept] = toCase('Se ofrecen las dos imágenes abiertas, con sus fechas y el lugar.');
export default [
  // ------------------------------------------------------------------ 1
  { part: 'Elegir la zona', before: async () => { await until(K); await K().ready; }, t: `Escribe <b>${PLACE}</b>.`, h: 'En octubre de 2018 la BBC informó sobre un enorme recinto amurallado cerca de Dabancheng, un pueblo de Xinjiang, China. En julio de 2015 un satélite solo había visto arena allí. ¿Cuándo se construyó?', at: '#map-place', text: PLACE },
  { t: 'Haz clic en <b>Ir</b>.', h: 'También puedes escribir el nombre de un lugar. El nombre va entonces a Open-Meteo, que lo busca. El mapa es de Esri, así que Esri puede ver qué lugares miras.', at: '#place-search button', done: there },
  { t: 'Al sur del pin hay filas de <b>grandes edificios</b>.', h: 'El mapa muestra la imagen nítida más reciente que tiene Esri, sin fecha. No puede decir cuándo llegaron los edificios. Para eso necesitas imágenes de varios años.', at: '#map', look: true, free: true },
  { t: 'Haz clic en <b>Usar lo que muestra el mapa</b>.', h: 'La app toma el centro del mapa, como máximo 15 km de lado a lado. Con <b>Mejor dibujar un recuadro</b> puedes elegir una zona más pequeña. Este ejemplo toma siempre la misma, porque su búsqueda quedó grabada.', at: '#use-view', done: chosen },

  // ------------------------------------------------------------------ 2
  { part: 'Decir qué cambió', enter: () => area(false), t: 'Haz clic en <b>Más palabras para buscar</b>.', h: '¿Qué había antes? Puedes escribir tus propias palabras. Si te falta una, esta lista ayuda. Viene de ChangeScan, el método que hay detrás de la app. Las palabras van en inglés.', at: '.vocabulary summary', skip: () => $('.vocabulary').open, done: () => $('.vocabulary').open },
  { t: 'Escribe <b>desert</b> (desierto).', h: 'La lista se acorta mientras escribes, y queda elegida la palabra que encaja.', at: '#filter-terms', text: 'desert' },
  { t: 'Haz clic en <b>Usar esta palabra</b>.', h: 'Va al campo <b>Antes</b>, como indica <b>Ponerla en</b>.', at: '#use-term', done: () => $('#before').value === 'desert' },
  { t: 'Escribe <b>prison</b> (prisión).', h: 'Esa es tu palabra para lo que vino <b>después</b>. Escribe en inglés, porque el modelo aprendió de imágenes con descripciones en inglés.', at: '#after', text: 'prison' },
  { t: 'Pon <b>Desde</b> en <b>2017</b>.', h: 'Las imágenes vienen de los satélites Sentinel-2, y la app las tiene desde 2017. No son nítidas: un auto es más pequeño que un punto en ellas.', at: '#start', pick: '2017' },
  { t: 'Pon <b>Hasta</b> en <b>2023</b>.', h: 'Toma también años posteriores al cambio. Así la app puede ver si duró.', at: '#end', pick: '2023' },
  { t: 'Deja el mes en <b>ago</b>.', h: 'La app toma una imagen por año, siempre de este mes. Así el verano y el invierno no parecen un cambio. Funciona mejor un mes con pocas nubes.', at: '#month', look: true },
  { t: 'Mira lo que la app va a hacer.', h: 'Una búsqueda tuya tarda unos minutos, o hasta una hora si el navegador no puede usar la tarjeta gráfica. La primera vez, la app además descarga su modelo, de unos 150 MB.', at: '#scan-workload', look: true },
  go('desert → prison', 'El modelo compara cada imagen con tus dos palabras. Esta búsqueda se grabó con la app, así que solo esperas unos segundos.'),

  // ------------------------------------------------------------------ 3
  { part: 'Hacer una pregunta mejor', enter: async () => { await area(); K().quick = true; put('#before', 'desert'); put('#after', 'prison'); press('#submit'); await until(searched('desert → prison'), 20000); K().quick = false; }, t: 'Lee primero el <b>aviso</b>.', h: () => `Hasta la mejor casilla encaja mal con estas palabras. La app aun así enumera ${rows().length} casillas, y la primera tiene intensidad ${strength(1)}. La intensidad solo compara entre sí las casillas de una misma búsqueda.`, at: '#weak-note', look: true },
  { t: 'Vacía el campo <b>Antes</b>.', h: 'La primera imagen es de agosto de 2017. Quizá para entonces el desierto ya no estaba. Una suposición equivocada puede ocultar un cambio real, así que deja este campo vacío cuando no tengas certeza.', at: '#before', text: '', run: () => put('#before', '') },
  go(PRISON, 'La app guarda las imágenes en el navegador. Buscar otras palabras en la misma zona tarda entonces solo segundos, también en tu propio trabajo.'),
  { t: 'Esta vez <b>no hay aviso</b>.', h: () => `Se enumeran ${rows().length} casillas. Cada línea tiene dos imágenes, los meses entre los que puede haber cambiado algo, el centro de la casilla y su intensidad.`, at: '#result-list', look: true },

  // ------------------------------------------------------------------ 4
  { part: 'Comparar las imágenes', enter: prison, before: shut, t: 'Haz clic en el <b>primer resultado</b>.', h: 'El mapa va a esta casilla y se abren sus dos imágenes.', at: row(1), done: opened(1) },
  { t: 'Arrastra la línea hacia la <b>izquierda</b>.', h: 'A la izquierda de la línea ves agosto de 2017; a la derecha, agosto de 2018.', at: '#comparison', ...slider('#swipe', 8), done: () => +$('#swipe').value <= 18 },
  { t: 'En el norte ahora hay <b>filas de edificios</b>.', h: 'El año anterior había terreno baldío y una obra en el borde. Así que las filas se construyeron entre estas dos fechas. Una imagen al año no puede decirlo con más exactitud.', at: '#comparison', look: true, free: true },
  { t: 'Pon <b>Posterior</b> en <b>2023-08-26</b>.', h: '¿Duró? Puedes comparar dos cualesquiera de los siete años.', at: '#observation-after', pick: '6' },
  { t: 'Cinco años después, <b>siguen ahí</b>.', h: 'Un campo cosechado o la sombra de una nube desaparecen en la imagen siguiente. La oración bajo las imágenes dice qué ve el modelo en las dos fechas que elegiste.', at: '#comparison', look: true, free: true },
  close,

  // ------------------------------------------------------------------ 5
  { part: 'Encontrar los falsos positivos', enter: prison, before: shut, t: () => `Haz clic en el número <b>${number(VILLAGE)}</b>.`, h: () => `Su intensidad es ${strength(number(VILLAGE))}. ¿Qué se construyó aquí?`, at: () => row(number(VILLAGE))(), done: () => opened(number(VILLAGE))() },
  { t: 'Un pueblo y sus campos, y <b>nada nuevo</b>.', h: 'Las cifras del modelo suben y bajan un poco de una imagen a otra, aunque el suelo siga igual. Así que abre cada resultado y mira antes de contarlo.', at: '#comparison', look: true, free: true },
  close,
  { t: 'Escribe <b>large buildings</b> (grandes edificios).', h: '¿Es “prison” una buena palabra? Un satélite ve formas, no para qué sirve un edificio. Así que describe lo que se puede ver desde arriba.', at: '#after', text: 'large buildings' },
  go(LARGE),
  { t: 'Los <b>cuatro primeros</b> son ahora partes del recinto.', h: 'Con “prison”, el tercero era el pueblo y el cuarto la aldea. Así que prueba varias palabras para lo mismo y compara las listas.', at: '#result-list', look: true },
  { t: 'Haz clic en <b>Más opciones</b>.', h: 'Aquí también puedes cambiar el orden. El que ves sigue cada casilla a través de todos los años.', at: '#result-options summary', skip: () => $('#result-options').open, done: () => $('#result-options').open },
  { t: 'Mueve <b>Intensidad mínima que mostrar</b> a <b>0.80</b>.', h: 'Así solo quedan en la lista las casillas más claras.', at: '#threshold', ...slider('#threshold', .8), done: () => Math.abs($('#threshold').value - .8) < .06 },
  { t: () => `Quedan <b>${rows().length} casillas</b>.`, h: 'Un límite más alto deja menos por revisar, pero se pierden más cambios reales. Si tienes tiempo, mira también los más débiles.', at: '#result-list', look: true },
  { t: 'Haz clic en <b>Nueva planta solar</b>.', h: 'Ahora una prueba. Busca algo que no tengas motivo para esperar aquí.', at: '#presets button', done: () => $('#after').value === 'solar farm' },
  go(SOLAR),
  { t: 'El <b>aviso</b> volvió.', h: 'Nada en la lista muestra paneles solares. En 99 búsquedas de cosas que no habían pasado, la app avisó o no encontró nada en 70. Así que una lista sin aviso también puede estar equivocada.', at: '#weak-note', look: true },

  // ------------------------------------------------------------------ 6
  { part: 'Comprobar con otras fuentes', enter: async () => { await large(); await search(SOLAR, 'solar farm'); }, t: 'Abre <b>Búsquedas guardadas</b>.', h: 'La app guarda tus búsquedas en este navegador. Una que detuviste se puede continuar aquí.', at: '#saved summary', skip: () => $('#saved').open, done: () => $('#saved').open },
  { t: 'Haz clic en <b>Apareció «large buildings»</b>.', at: () => all('#saved-list .open').find(b => b.textContent.startsWith('Apareció «large')), done: searched(LARGE) },
  { t: 'Haz clic en el <b>primer resultado</b>.', h: 'Esta casilla está al suroeste del pin.', at: row(1), done: opened(1) },
  { t: 'Un <b>segundo complejo</b>, un año después.', h: 'Arrastra la línea para comparar. En agosto de 2018 el terreno de la derecha estaba vacío. En agosto de 2019 hay filas de edificios.', at: '#comparison', look: true, free: true },
  { t: 'Haz clic en <b>Imágenes más nítidas (Esri)</b>.', h: 'Vienen de otros satélites, y la búsqueda no las usó. Así que son una segunda fuente. Esri tiene una imagen nueva de un lugar cada uno o dos años.', at: '#imagery-esri', slow: 'Esri está buscando sus imágenes de este lugar.', most: 60000, done: esri },
  { t: () => none() ? 'Esri no respondió.' : `Compara <b>${date('before')}</b> con <b>${date('after')}</b>.`, h: () => none() ? 'Sigue adelante e inténtalo de nuevo más tarde.' : date('after') === '2019-09-29' ? 'En septiembre de 2019 hay un muro alrededor del recinto, y todavía se está construyendo. En la imagen anterior no hay nada.' : 'Arrastra la línea. El muro alrededor del recinto solo se ve en imágenes nítidas.', at: '#comparison', look: true, free: true },
  { t: 'Compara también con un <b>reportaje</b>.', h: 'En julio de 2021 Associated Press escribió que un centro de detención, calle abajo del grande, “went up over 2019” (se levantó a lo largo de 2019). Para qué sirve un edificio no lo puede decir ninguna imagen de satélite. Las personas sí.', at: '.source-dates', look: true },
  { t: 'Haz clic en <b>Abrir en</b>.', h: 'Obtienes el mismo lugar en otros nueve mapas.', at: '#open-in summary', done: () => $('#open-in').open },
  { t: 'Sigue mirando <b>en otros sitios</b>.', h: 'Google Earth también tiene imágenes nítidas más antiguas. Mapillary y otros mapas pueden tener fotos desde la calle. Cada uno se abre en una pestaña nueva.', at: '#open-in-list', look: true, free: true, after: () => { $('#open-in').open = false; } },
  close,

  // ------------------------------------------------------------------ 7
  { part: 'Guardar lo que encontraste', enter: large, before: shut, t: 'Tres archivos, para distintos usos.', h: '<b>Informe</b> tiene las cifras y las dos imágenes de cada resultado, para leer o imprimir. <b>Tabla</b> es para una hoja de cálculo. <b>Archivo de mapa</b> es para QGIS y otros programas de mapas.', at: '#save-results', look: true, free: true },
  { t: 'Haz clic otra vez en el <b>primer resultado</b>.', h: 'El caso toma las dos imágenes que están abiertas.', at: row(1), done: opened(1) },
  { t: 'Haz clic en <b>Imágenes buscadas</b>.', h: 'Así las imágenes corresponden a las fechas de la lista.', at: '#imagery-sentinel', skip: () => !esri(), done: () => !busy() && $('#imagery-sentinel').getAttribute('aria-pressed') === 'true' && pictures() },
  save, keep, kept
];

export const end = { t: 'Ahora sabes dónde mirar y entre qué fechas.', h: 'Toma una zona tuya. Pregunta con dos o tres palabras distintas, abre cada resultado y busca una segunda fuente antes de escribir que se construyó algo.' };
