// Learn Kiln: where did the people settle who fled from Myanmar to Bangladesh in 2017? From two months of satellite data to a list of places, and to a fair test in an area that Kiln has not seen.
import { win, all, $, sleep, until, seen, named, box, toCase, put, clickAt } from '../tool.js';

const K = () => win.kitLearn, map = () => K().map, view = () => K().view(), press = (e) => (typeof e === 'string' ? $(e) : e()).click(), txt = (s) => $(s)?.textContent.trim() || '';
const HILLS = [21.17, 92.17], SOUTH = [20.91, 92.24], CAMP = [21.208, 92.146], JAMTOLI = [21.162, 92.142], BROWN = [21.196, 92.115], SEA = [21.104, 92.095];
const YES = [CAMP, [21.196, 92.152], [21.185, 92.146], [21.185, 92.158], JAMTOLI], NO = [BROWN, [21.231, 92.125], [21.150, 92.198], SEA, [21.219, 92.239], [21.254, 92.174]];
const picture = (name, alt) => `<img src="../kiln/samples/${name}.jpg" alt="${alt}">`;

// The squares: where one is in the window, which one a line of the list is about, and at which place it stands
const spot = (q) => () => { const r = map().getCanvas().getBoundingClientRect(), p = map().project([q[1], q[0]]); return [r.left + p.x, r.top + p.y]; };
const is = (i, q) => { const b = K().store.chipMetas[i].bbox; return b.xmin < q[1] && q[1] < b.xmax && b.ymin < q[0] && q[0] < b.ymax; };
const place = (q) => view().ranked.findIndex(r => is(r.chipIndex, q)) + 1, score = (n) => { const v = view(); return v.format(v.ranked[n - 1].score); }, over = () => view().ranked.filter(r => r.score >= view().cutoff).length;
const row = (n) => () => all('#results-list .result-row')[n - 1], opened = (n) => () => seen($('.detail .modal-card')) && $('#results-list .result-row.selected') === row(n)() && !map().isMoving(), shut = () => $('.detail .modal-close')?.click();
const ready = (q) => () => !map().isMoving() && K().store.chipMetas.some((_, i) => is(i, q));
const small = () => map().getContainer().clientHeight < 400, near = (q) => { const { clientWidth: w, clientHeight: h } = map().getContainer(), { x, y } = map().project([q[1], q[0]]); return x > 48 && x < w - 48 && y > 48 && y < h - 48; };
const close = (q) => async () => { if (small() || !near(q)) map().easeTo({ center: [q[1], q[0]], ...(small() && { zoom: 11.6 }), duration: 500 }); await until(ready(q), 9000); }; // on a phone the squares are tiny until one goes closer, and on a narrow map some lie outside
const marked = () => (txt('#probe-counts').match(/\d+/g) || [0, 0]).map(Number), loaded = (name) => all('.region-row').find(r => r.textContent.includes(name));

// What the parts before have done, for people who begin later
async function go(q) { put('#coord-input', q.join(', ')); press('#coord-go'); await until(there(q), 20000); press('#area-view-btn'); await sleep(300); await until(chosen, 20000); }
const there = ([lat, lon]) => () => { const c = map().getCenter(); return Math.abs(c.lat - lat) < .01 && Math.abs(c.lng - lon) < .01 && !map().isMoving(); }, chosen = () => !map().isMoving() && (seen($('#change-baseline-select')) ? $('#change-baseline-select').options.length > 1 : $('#period-select').options.length > 1 && seen($('#period-select')));
const compared = () => view()?.kind === 'change' && seen(row(1)()) && !map().isMoving(), costs = () => /^Descargar/.test(txt('#change-compute-btn')) && !$('#change-compute-btn').disabled;
async function compare() { await until(K); press('#mode-change-btn'); await go(HILLS); put('#change-baseline-select', '2017/01'); put('#change-compare-select', '2018/01'); press('#change-compute-btn'); await until(costs, 20000); press('#change-compute-btn'); await until(compared, 20000); }
async function chose() { await compare(); press(row(1)); await until(opened(1), 20000); }
async function one() { await compare(); press('#mode-similarity-btn'); press(() => loaded('enero de 2017').querySelector('button')); await until(() => !loaded('enero de 2017'), 20000); }
async function taught() { await one(); press('#mode-probe-btn'); for (const q of YES) { await until(ready(q), 20000); clickAt(spot(q)()); } press('#probe-negative-btn'); for (const q of NO) { await until(ready(q), 20000); clickAt(spot(q)()); } press('#probe-train-btn'); await until(() => view()?.kind === 'concept', 20000); }
async function tested() { await taught(); await go(SOUTH); put('#period-select', '2018/01'); press('#load-btn'); await until(() => loaded('Zona 2') && !$('#probe-train-btn').disabled, 20000); press('#probe-train-btn'); await until(() => view()?.kind === 'concept', 20000); if (!$('#probe-exclude-training-chk').checked) press('#probe-exclude-training-chk'); await until(() => seen(row(1)()), 20000); }

const label = (q, i, l, yes, t, h) => ({ count: `${yes ? 'Campamento' : 'Otra cosa'} ${i + 1} de ${l.length}`, t, h, at: '#map', spot: spot(q), run: () => clickAt(spot(q)()), before: close(q), done: () => marked()[yes ? 0 : 1] > i });

const [save, keep, kept] = toCase();
export default [
  // ------------------------------------------------------------------ 1
  { part: 'Ver qué cambió', t: 'Haz clic en <b>Ver qué cambió</b>.', h: 'La pregunta: ¿dónde se asentaron las personas que huyeron de Myanmar a Bangladés en 2017? ACNUR cuenta más de 742 000 desde el 25 de agosto de ese año. Kiln compara el mismo terreno antes y después.', at: '#mode-change-btn', before: () => until(K), done: () => seen($('#change-section')) },
  { t: 'Escribe <b>21.17, 92.17</b>.', h: 'Estas colinas del distrito de Cox’s Bazar están cerca de la frontera. También puedes escribir el nombre de un lugar. El nombre va entonces a OpenStreetMap, que lo busca. Las coordenadas se quedan aquí.', at: '#coord-input', text: '21.17, 92.17' },
  { t: 'Haz clic en <b>Ir</b>.', h: 'El mapa muestra imágenes más recientes, sin fecha. Te ayudan a orientarte. Lo que Kiln compara viene de los satélites Sentinel-2.', at: '#coord-go', done: there(HILLS) },
  { t: 'Haz clic en <b>Usar lo que muestra el mapa</b>.', h: 'Kiln trabaja con cuadrados de 1,28 km. Toma todo lo que ves ahora, como máximo 40 km de lado a lado. Con <b>Mejor dibujar un recuadro</b> puedes elegir una zona más pequeña.', at: '#area-view-btn', done: chosen },
  { t: 'Pon <b>Antes</b> en <b>enero de 2017</b>.', h: 'Es siete meses antes de que empezara el éxodo. Este ejemplo trae diez meses. Para tu propia zona, Kiln muestra todos los que hay, en la mayoría de los lugares desde 2017.', at: '#change-baseline-select', pick: '2017/01' },
  { t: 'Pon <b>Después</b> en <b>enero de 2018</b>.', h: 'Toma el mismo mes en los dos años. Si no, verías también las estaciones: campos cosechados, ríos secos, hojas caídas.', at: '#change-compare-select', pick: '2018/01' },
  { t: 'Haz clic en <b>Comparar</b>.', h: 'Kiln dice primero cuánto tendría que descargar.', at: '#change-compute-btn', done: costs },
  { t: () => `Haz clic en <b>${txt('#change-compute-btn')}</b>.`, h: 'El ejemplo necesita solo una pequeña parte de los datos. Un mes de una zona tuya suele ocupar entre 15 y 130 MB.', at: '#change-compute-btn', slow: 'Cargando los cuadrados de los dos meses.', done: compared },
  { t: 'Mira el mapa.', h: () => `Cada cuadrado de color cambió al menos ${txt('#change-threshold-value').replace('×', '')} veces más de lo habitual aquí. El rojo fue el que más cambió. La mayoría de los cuadrados de color están juntos, en un grupo.`, at: '#map', look: true },

  // ------------------------------------------------------------------ 2
  { part: 'Revisar la lista', enter: compare, before: shut, t: 'Mira cuántos cuadrados se compararon.', h: 'Si hay datos de un año aún anterior, Kiln compara también con ese. Así una sola imagen nublada no pasa por un cambio. Aquí los datos empiezan en 2017, así que tienes que mirar con más atención.', at: '#change-status', look: true },
  { t: 'Lee la primera línea.', h: () => `${score(1)} significa que este cuadrado cambió ${score(1).replace('×', '')} veces más que el del medio de los ${view().ranked.length}. Dice cuánto cambió, no qué. Así que abre los cuadrados y míralos.`, at: row(1), look: true },
  { t: 'Haz clic en el número <b>1</b>.', h: 'El mapa va hasta allí y se abre una ventanita.', at: row(1), done: opened(1) },
  { t: 'Compara antes y después.', h: `${picture('camp', 'El cuadrado el 9 de enero de 2017, bosque, y el 19 de enero de 2018, cubierto de refugios')}En enero de 2017 hay bosque; un año después, refugios y caminos. En la herramienta, <b>Ver antes</b> y <b>Ver después</b> abren imágenes así en el Copernicus Browser, para cada cuadrado.`, at: '.detail .actions', look: true, free: true },
  { t: 'Haz clic en el número <b>8</b>.', h: () => `Su número, ${score(8)}, también es alto.`, at: row(8), done: opened(8) },
  { t: 'Un cambio, pero no un campamento.', h: `${picture('forest', 'El cuadrado el 9 de enero de 2017, bosque verde, y el 19 de enero de 2018, bosque en parte marrón')}El bosque ahora está en parte marrón y no se ven refugios. En enero de 2018, Mongabay informó que se talaban los bosques alrededor de los campamentos para obtener leña. Si eso pasó aquí, esta imagen no puede decirlo.`, at: '.detail .modal-rows', look: true },
  { t: 'Haz clic en el número <b>9</b>.', h: 'Está solo, en el borde del mapa.', at: row(9), done: opened(9) },
  { t: 'Aquí no pasó nada.', h: `${picture('sea', 'El cuadrado el 9 de enero de 2017 y el 19 de enero de 2018, mar abierto las dos veces')}Esto es el mar. Su color nunca es exactamente el mismo, y Kiln lo toma como un cambio. Toda lista tiene falsos positivos así. Por eso miras cada cuadrado antes de contarlo.`, at: '.detail .modal-rows', look: true, after: shut },

  // ------------------------------------------------------------------ 3
  { part: 'Buscar el mismo tipo de cambio', enter: compare, before: shut, t: 'Haz clic otra vez en el número <b>1</b>.', h: 'Sabes lo que pasó allí: el bosque se volvió campamento. Kiln puede buscar otros cuadrados que cambiaron del mismo modo.', at: row(1), done: opened(1), after: shut },
  { t: 'Haz clic en <b>Más opciones</b>.', h: 'Allí también hay un control deslizante que indica cuánto tiene que cambiar un cuadrado para mostrarse.', at: '#change-analog-block summary', skip: () => $('#change-analog-block details').open, done: () => $('#change-analog-block details').open },
  { t: 'Haz clic en <b>Buscar el mismo tipo de cambio</b>.', h: 'Ahora ya no importa cuánto cambió un cuadrado, sino en qué dirección.', at: '#change-analog-btn', done: () => seen($('#change-analog-back-btn')) && seen(row(1)()) },
  { t: 'La lista tiene un orden nuevo.', h: () => `El 100 % es tu ejemplo. Los cinco primeros son campamentos. El mar cayó del puesto 9 al ${place(SEA)}, y el bosque marrón del puesto 8 al ${place(BROWN)}.`, at: '#results-list', look: true },
  { t: 'Haz clic en el número <b>3</b>.', h: 'Está apartado del grupo grande.', at: row(3), done: opened(3) },
  { t: 'Compara con otra fuente.', h: 'En OpenStreetMap este lugar se llama Camp 15, o Jamtoli. Está 5 km al sur de tu ejemplo. Una segunda fuente que no depende de la primera hace más sólido un hallazgo.', at: '.detail .modal-rows', look: true, free: true, after: shut },

  // ------------------------------------------------------------------ 4
  { part: 'Buscar lugares parecidos', enter: chose, before: shut, t: 'Haz clic en <b>Buscar lugares parecidos</b>.', h: 'Ya sabes cómo se ve un campamento desde arriba. ¿Dónde más se ve así el terreno? Para esta pregunta basta un mes.', at: '#mode-similarity-btn', done: () => seen($('#similarity-panel')) },
  { t: 'Haz clic en <b>Quitar</b> junto a <b>enero de 2017</b>.', h: 'Los dos meses siguen cargados y Kiln buscaría en ambos. Quieres saber dónde había campamentos en enero de 2018.', at: () => loaded('enero de 2017')?.querySelector('button'), skip: () => !loaded('enero de 2017'), done: () => !loaded('enero de 2017') },
  { t: 'Haz clic en el cuadrado del campamento.', h: 'Es el que antes era el número 1. Kiln convierte cada cuadrado en 256 números que describen cómo se ve el terreno, y compara esos números.', at: '#map', spot: spot(CAMP), before: close(CAMP), run: () => clickAt(spot(CAMP)()), done: () => view()?.kind === 'similarity' && seen(row(1)()) },
  { t: 'Lee la lista.', h: () => `Los seis primeros son campamentos. El número 1 vuelve a ser Jamtoli. Los porcentajes solo sirven para ordenar: ${score(1)} no significa que Kiln esté ${score(1)} seguro.`, at: '#results-list', look: true },
  { t: 'Baja hasta el número <b>14</b>.', h: () => `Todavía ${score(14)}, pero es una aldea con campos de cultivo. A partir del número 7, un campamento ocupa solo parte del cuadrado, o no hay ninguno. Ningún número te dice dónde parar. Sigue hasta que la mayoría de los cuadrados muestre otra cosa.`, at: row(14), look: true, free: true, after: shut },
  { t: 'Haz clic en <b>Más opciones</b>.', h: '¿Cuándo apareció el campamento? Kiln puede comparar tu cuadrado consigo mismo, en cada mes.', at: '#similarity-section summary', skip: () => $('#similarity-section details').open, done: () => $('#similarity-section details').open },
  { t: () => `Haz clic en <b>${txt('#probe-all-periods-btn')}</b>.`, h: 'El ejemplo tiene diez meses. Una zona tuya tiene cien o más, y eso puede ser varios GB. Un clic en un punto de la línea carga solo ese mes.', at: '#probe-all-periods-btn', slow: 'Cargando un mes tras otro.', done: () => /^Comprobados los/.test(txt('#temporal-status')) },
  { t: 'Ver cuándo llegó.', h: `${picture('years', 'El cuadrado el 28 de julio de 2017 bajo nubes, el 26 de septiembre de 2017 con los primeros refugios y el 10 de noviembre de 2017 cubierto de refugios')}Cuanto más alto el punto, más se parecía el cuadrado a enero de 2018. En julio de 2017 cae por debajo de cero, por las nubes. Así que averigua por qué salta una línea antes de escribir sobre ella.`, at: () => $(small() ? '#timeline-chart-container' : '#temporal-section'), look: true },
  { t: 'Haz clic en el número <b>1</b>.', h: 'Un solo ejemplo es poco. Dale a Kiln un segundo.', at: row(1), done: opened(1) },
  { t: 'Haz clic en <b>Más como este también</b>.', h: 'Kiln busca entonces lo que ambos cuadrados tienen en común. En una prueba con campos de golf, la mitad de las 20 mejores coincidencias eran correctas con un ejemplo, y el 78 % con cinco.', at: named('Más como este también', '.detail button'), done: () => /lo que tienen en común/.test(txt('#reference-info')) && seen(row(1)()) },

  // ------------------------------------------------------------------ 5
  { part: 'Enseñar a Kiln con etiquetas', enter: one, before: shut, t: 'Haz clic en <b>Enseñar a Kiln con etiquetas</b>.', h: 'Los ejemplos dicen lo que buscas. Con etiquetas también puedes decir lo que no buscas. Eso ayuda cuando otras cosas se parecen.', at: '#mode-probe-btn', done: () => seen($('#probe-section')) },
  label(YES[0], 0, YES, true, 'Haz clic en el primer campamento.', '<b>Lo muestra</b> ya está elegido, así que cada cuadrado en el que hagas clic ahora cuenta como campamento.'),
  label(YES[1], 1, YES, true, 'Haz clic en el siguiente campamento.', 'Refugios de un borde al otro.'),
  label(YES[2], 2, YES, true, 'Haz clic en el siguiente.', 'Elige cuadrados un poco distintos. Así Kiln aprende lo que tienen en común.'),
  label(YES[3], 3, YES, true, 'Haz clic en el cuadrado de su derecha.', 'Aquí el campamento cubre solo la mitad izquierda. Esos cuadrados también son de los campamentos.'),
  label(YES[4], 4, YES, true, 'Haz clic en Jamtoli, más al sur.', 'Ya lo encontraste antes en la lista.'),
  { t: 'Haz clic en <b>No lo muestra</b>.', h: 'Ahora muéstrale a Kiln lo que no es un campamento. Elige lo que podría confundir y lo que abunda aquí.', at: '#probe-negative-btn', done: () => $('#probe-negative-btn').classList.contains('active') },
  label(NO[0], 0, NO, false, 'Haz clic en el bosque que se volvió marrón.', 'Estaba arriba en la primera lista y no es un campamento.'),
  label(NO[1], 1, NO, false, 'Haz clic en una aldea.', 'Casas, caminos y campos se parecen un poco a un campamento.'),
  label(NO[2], 2, NO, false, 'Haz clic en el río.', 'Agua y orillas desnudas.'),
  label(NO[3], 3, NO, false, 'Haz clic en el mar.', 'Este fue el falso positivo de la primera lista.'),
  label(NO[4], 4, NO, false, 'Haz clic en las colinas del este.', 'Bosque sin ninguna casa.'),
  label(NO[5], 5, NO, false, 'Haz clic en los campos del norte.', 'Kiln recomienda unos diez cuadrados de cada tipo. Para este ejemplo bastan once en total.'),
  { t: 'Haz clic en <b>Aprender y buscar</b>.', h: 'Tarda un momento y ocurre en tu navegador.', at: '#probe-train-btn', done: () => view()?.kind === 'concept' && seen(row(1)()) },
  { t: 'Ver lo que aprendió Kiln.', h: () => `Otros ${over()} cuadrados llegan al 50 %. Están dentro y alrededor de los campamentos. Pero preguntaste por las mismas colinas de las que Kiln aprendió, y eso es demasiado fácil.`, at: '#map', look: true, before: () => map().fitBounds([[92.09, 21.10], [92.25, 21.26]], { padding: 16, duration: 500 }) },
  { count: 'Una prueba justa', t: 'Escribe <b>20.91, 92.24</b>.', h: 'Toma una zona que Kiln no haya visto, 30 km más al sur.', at: '#coord-input', text: '20.91, 92.24' },
  { count: 'Una prueba justa', t: 'Haz clic en <b>Ir</b>.', at: '#coord-go', done: there(SOUTH) },
  { count: 'Una prueba justa', t: 'Haz clic en <b>Usar lo que muestra el mapa</b>.', at: '#area-view-btn', after: async () => { await sleep(300); await until(chosen, 9000); } },
  { count: 'Una prueba justa', t: 'Pon <b>Mes</b> en <b>enero de 2018</b>.', h: 'Toma el mes del que Kiln aprendió.', at: '#period-select', pick: '2018/01' },
  { count: 'Una prueba justa', t: 'Haz clic en <b>Cargar</b>.', at: '#load-btn', slow: 'Cargando los cuadrados.', done: () => loaded('Zona 2') && !$('#probe-train-btn').disabled && !seen($('#progress-wrap')) },
  { count: 'Una prueba justa', t: 'Haz clic otra vez en <b>Aprender y buscar</b>.', h: 'Tus etiquetas siguen ahí. Kiln ahora califica los cuadrados de las dos zonas.', at: '#probe-train-btn', done: () => view()?.kind === 'concept' && seen(row(1)()) },
  { count: 'Una prueba justa', t: 'Haz clic en <b>Más opciones</b>.', at: '#probe-section details.more summary', skip: () => $('#probe-section details.more').open, done: () => $('#probe-section details.more').open },
  { count: 'Una prueba justa', t: 'Marca <b>Mostrar solo zonas que no etiqueté (una prueba más justa)</b>.', at: () => $('#probe-exclude-training-chk').closest('.check-row'), run: () => press('#probe-exclude-training-chk'), done: () => $('#probe-exclude-training-chk').checked && !view().ranked.some(r => is(r.chipIndex, JAMTOLI)) },
  { t: () => `${over()} cuadrados de ${view().ranked.length} llegan al 50 %.`, h: 'Un campamento toca los cinco primeros. Están en Nayapara y Leda, donde OpenStreetMap también muestra campamentos. El número 6 es un falso positivo. Así que esto funciona aquí, para campamentos grandes. En otros países, ponlo a prueba otra vez.', at: '#results-list', look: true, free: true },

  // ------------------------------------------------------------------ 6
  { part: 'Guardar lo que encontraste', enter: tested, before: shut, t: 'Haz clic en <b>Informe</b>.', h: 'Obtienes una página con la lista, las imágenes y cómo se hizo, para leer e imprimir. <b>Tabla</b> es para una hoja de cálculo.', at: '#export-report-btn' },
  { t: 'Haz clic en <b>Archivo de mapa (GeoJSON)</b>.', h: 'Google Earth y QGIS pueden abrirlo, y el caso toma de él sus lugares.', at: '#export-geojson-btn' },
  { t: 'Haz clic en <b>Más opciones</b>.', at: '#export-section summary', skip: () => $('#export-section details').open, done: () => $('#export-section details').open },
  { t: 'Guarda también la búsqueda.', h: '<b>Guardar esta búsqueda</b> anota la zona, el mes y tus etiquetas. Con <b>Abrir una búsqueda guardada</b> sigues después, u otra persona comprueba lo que hiciste.', at: () => $('#export-session-btn').closest('.actions'), look: true, free: true },
  save, { t: 'Quita la marca del <b>número 6</b>.', h: 'Se ofrecen los lugares de tu lista. El número 6 es el pueblo de Teknaf y no un campamento. Guarda solo lo que hayas mirado tú.', at: () => all('input[type=checkbox]', box())[5]?.closest('label'), done: () => !all('input[type=checkbox]', box())[5].checked },
  keep, kept
];
export const end = { t: 'Encontraste dónde se asentaron las personas y lo comprobaste.', h: 'Con tu propia zona: compara el mismo mes de dos años, mira cada uno de los primeros resultados y busca una segunda fuente antes de escribir. Un cuadrado mide 1,28 km de lado, así que un sitio pequeño no destaca.' };
