// Skyline Finder: the monument at Manzanar in California, with the mountains behind it. Where did the photographer stand? The
// points on the ridge were read from the photo, one on every top, in every dip and at every bend. The places the example shows
// are what the tool works out from them and from the terrain, there and then. The check is done in Geolocator.
import { win, way, sleep, until, seen, all, $, named, toCase, put, file, give, clickAt, drag } from '../tool.js';

const K = () => win.kitLearn, NAME = 'Manzanar monument.jpg', SITE = [36.727872, -118.155195]; // the middle of the memorial, as OpenStreetMap has it
const RIDGE = [[4, 142], [14, 134], [29, 129], [46, 141], [75, 128], [101, 135], [128, 123], [155, 117], [183, 120], [211, 119], [246, 110], [282, 102], [302, 93], [327, 102], [366, 88], [377, 79], [398, 79], [418, 68], [449, 88], [473, 91], [498, 94], [538, 112], [562, 122], [587, 132], [607, 131], [620, 125], [630, 130], [639, 127], [657, 137], [673, 134], [694, 133], [718, 143], [748, 143], [765, 153], [796, 148]];
const MONUMENT = [36.725347, -118.162773], CAMERA = [36.725478, -118.162479], TOP = [36.656046, -118.311204]; // where they are on the satellite picture and on the map
const text = (id) => $(`#${id}`)?.textContent || '', choose = (id, v) => put(`#${id}`, v), big = () => $('#photoBox').classList.contains('big');

// Points on the photo
const press = (p) => drag(K().onPhoto(p), () => K().onPhoto(p), $('#photo'), 30), has = (n) => () => K().points().length >= n;
const point = (n, t, h) => ({ count: `Punto ${n} de ${RIDGE.length}`, t, h, at: '#photo', spot: () => K().onPhoto(RIDGE[FIRST[n - 1]]), run: () => press(RIDGE[FIRST[n - 1]]), done: has(n) });
const FIRST = [0, 2, 3, 4], WRONG = [101, 103], stray = () => { const p = K().points().at(-1); return [p.x, p.y]; }, LEFT = [84, 150], CLOSE = 3.4;
async function rest() { // the others, one after the other, with the photo moving along
  if (!way.quick && !way.still) for (let n = 6; n < RIDGE.length; n++) { K().trace(RIDGE.slice(0, n)); K().look([Math.min(716, Math.max(LEFT[0], RIDGE[n - 1][0])), LEFT[1]], CLOSE); await sleep(80); }
  K().trace(RIDGE); K().look([716, LEFT[1]], CLOSE);
}

// Places
const hit = () => all('#goList button').filter(seen).find(b => /Historic Site/.test(b.textContent));
const best = () => K().tried()[0], px = (r) => r.rms.toFixed(1), near = () => K().leads().filter(r => r.rms <= best().rms * 1.25).length, failed = () => /No se cargaron/.test(text('caveatText'));
const none = () => $('#step3').hidden, over = () => !$('#run').disabled && (!none() || /No se cargaron/.test(text('status'))); // no result yet, or none at all because no height came
const pale = () => K().tried().filter(r => { const p = K().map.latLngToContainerPoint([r.lat, r.lon]), s = K().map.getSize(); return p.x > 60 && p.x < s.x - 60 && p.y > 60 && p.y < s.y - (s.x > 450 ? 60 : 30) && !(p.x < 210 && p.y > s.y - 160); }).at(-1); // the one that fits worst of those that can be pressed
const search = async () => { $('#run').click(); await until(over, 90000); take(); };
const openPhoto = async () => { give('#file', await file('samples/manzanar.jpg', NAME, 'image/jpeg')); await until(() => K().photo()); };
let lost, found = { lat: 36.7245, lon: -118.165, heading: 240, focal: 68, old: true }; // whether the place search was of no use, and the best place. Until there is a new one: what came out when the example was made
const take = () => { if (!none()) found = best(); }, given = (steps) => steps.map(s => ({ ...s, skip: none })); // steps that need a result

// In Geolocator
const pin = () => [found.lat, found.lon], bearing = () => text('losStatus').match(/(\d+)°/)?.[1], verdict = () => text('losVerdict').match(/^(Visible|Tapado)/)?.[1];
const away = (a, b) => { const d = K().map.distance(a, b), deg = Math.atan2((b[1] - a[1]) * Math.cos(a[0] * Math.PI / 180), b[0] - a[0]) * 180 / Math.PI; return `${d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`} ${['al norte', 'al noreste', 'al este', 'al sureste', 'al sur', 'al suroeste', 'al oeste', 'al noroeste'][Math.round((deg + 360) / 45) % 8]}`; };
function show(spots, most, animate = false) { // into the part of the map that no button covers
  const { map } = K(), low = map.getSize().y < 450; map.fitBounds(spots, { paddingTopLeft: low ? [125, 100] : [45, 110], paddingBottomRight: low ? [40, 95] : [45, 130], maxZoom: most, animate });
}
const sight = (at) => win.handleLOSClick(win.L.latLng(at)); // exactly there: on a map this small one pixel beside the top is 100 m
const angle = () => win.map3D.getVerticalFieldOfView(); let wide; // how much of the scene the 3D view takes in

// For people who start at a later part: what was done before it
async function begin(part) {
  await until(() => K()); await openPhoto(); if (part < 3) return;
  K().trace(RIDGE); if (part < 4) return;
  choose('radius', '5'); K().setCenter(SITE, true); choose('facing', '270'); choose('tol', '90'); if (part < 5) return;
  await search();
}

export default [
  // ---------------------------------------------------------------- 1
  { part: 'Abrir la foto', enter: () => until(() => K()), t: 'Haz clic en <b>Elegir una foto</b> y abre la foto.', h: 'Su pie de foto dice «Manzanar monument» (monumento de Manzanar). En Manzanar, California, Estados Unidos retuvo a personas de ascendencia japonesa de 1942 a 1945. ¿Se tomó allí la foto? El ejemplo pone el archivo por ti.', at: '#pick', instead: true, run: openPhoto, done: () => K().photo() },
  { t: 'Mira la línea donde las montañas se encuentran con el cielo.', h: 'Esta línea es lo que la herramienta compara. Tiene muchas cumbres y hondonadas, y nada se interpone delante. Un horizonte plano, o uno detrás de árboles y casas, encaja en demasiados lugares.', at: '#photoBox', look: true },

  // ---------------------------------------------------------------- 2
  { part: 'Trazar el horizonte', enter: () => begin(2), t: 'Haz clic en <b>Ampliar</b>.', h: 'La foto tiene más espacio, así que los puntos se pueden colocar con más exactitud.', at: '#bigBtn', done: big },
  { t: 'Haz clic en <b>+</b> tres veces.', h: 'La rueda del mouse hace lo mismo, y en un teléfono, dos dedos.', at: '#zIn', many: true, run: async () => { for (let i = 0; i < 3; i++) { $('#zIn').click(); await sleep(250); } }, done: () => K().zoom() > 3 },
  { ...point(1, 'Haz clic en la cresta en el borde izquierdo de la foto.', 'Haz clic donde termina la roca o la nieve y empieza el cielo. El ejemplo mueve la foto por ti. En tu propia foto, arrástrala.'), before: () => K().look(LEFT, CLOSE) },
  point(2, 'Haz clic en la primera cumbre.', 'Pon un punto en cada cumbre, en cada hondonada y donde la línea cambie de dirección.'),
  point(3, 'Haz clic en la hondonada de al lado.', ''),
  point(4, 'Haz clic en la siguiente cumbre.', ''),
  { t: 'Este punto quedó colgando en el cielo. Arrástralo hasta la cresta.', h: 'Todos los puntos se pueden mover, y un doble clic sobre un punto lo quita.', at: '#photo', before: () => { K().trace([...FIRST.map(i => RIDGE[i]), WRONG]); }, spot: () => K().onPhoto(stray()), to: () => K().onPhoto(RIDGE[5]), run: () => drag(K().onPhoto(stray()), () => K().onPhoto(RIDGE[5]), $('#photo')), done: () => Math.hypot(stray()[0] - RIDGE[5][0], stray()[1] - RIDGE[5][1]) < 7 },
  { t: 'Los demás puntos se colocan por ti.', h: 'En tu propia foto, sigue así hasta el otro extremo. Traza solo lo que está lejos y omite lo que tapen árboles, casas o nubes.', at: '#photo', look: true, before: rest },
  { t: 'Haz clic en <b>Ajustar</b>.', h: 'Vuelve a mostrar la foto completa.', at: '#zFit' },
  { t: 'Haz clic en <b>Volver al mapa</b>.', h: 'Revisa primero la línea amarilla. Tiene que seguir la cresta de un extremo al otro. La herramienta necesita al menos ocho puntos, pero un tramo largo con muchos puntos da un resultado más seguro.', at: '#bigBtn', done: () => !big() },

  // ---------------------------------------------------------------- 3
  { part: 'Indicar dónde buscar', enter: () => begin(3), t: 'Escribe <b>Manzanar, California</b>.', h: 'El pie de foto nombra este lugar. Las montañas dirán si encaja. Solo estas palabras van a OpenStreetMap, no la foto. Sin un nombre, empieza por la región que sospeches.', at: '#goTo', text: 'Manzanar, California' },
  { t: 'Haz clic en <b>Buscar</b>.', h: '', at: '#goForm button', done: () => !$('#goList').hidden || /muestra|conoce|no respondió/.test(text('goNote')), slow: 'El buscador de lugares tarda en responder.', most: 16000 },
  { t: 'Haz clic en <b>Manzanar National Historic Site</b>.', h: 'Es el memorial, en los terrenos del campo. El otro lugar con este nombre está 7 km más al este.', at: hit, skip: () => !hit(), done: () => K().center() },
  { t: 'El punto blanco es el centro de la búsqueda.', h: () => `${lost ? 'El buscador de lugares no ayudó, así que el ejemplo lo fijó por ti. ' : ''}La herramienta probará lugares por todo el cuadrado discontinuo. Un clic en el mapa mueve el centro.`, at: '.mapbox', look: true, before: () => { if (lost = !K().center() || K().map.distance(K().center(), SITE) > 1000) K().setCenter(SITE, true); } },
  { t: 'Elige <b>5 km</b>.', h: 'Un pie de foto nombra una zona, no el punto exacto. Así que dale algo de margen a la búsqueda.', at: '#radius', pick: '5' },
  { t: 'Mira las sombras en el suelo.', h: 'Los postes de la derecha proyectan sus sombras hacia la derecha. Así que el sol estaba a la izquierda.', at: '#photoBox', look: true, before: () => K().look([600, 400], 2.2), after: () => win.fitView() },
  { t: 'Elige <b>Oeste</b>.', h: 'En California el sol va del este al oeste pasando por el sur. Con el sol en el sur y a tu izquierda, miras al oeste.', at: '#facing', pick: '270' },
  { t: 'Elige <b>90°</b>.', h: 'No se sabe la hora. Por la mañana las mismas sombras indicarían sur; por la tarde, norte. Así que permite toda esa mitad, marcada en amarillo en el mapa. Una dirección demasiado estrecha puede descartar el lugar verdadero.', at: '#tol', pick: '90' },
  { t: 'Hay más formas de averiguar la dirección.', h: 'Esta lista las nombra: una carretera o una cumbre que conozcas, los datos de la propia foto, la persona que la tomó. Si nada ayuda, elige <b>No lo sé</b>. La búsqueda tarda más entonces.', at: 'details.how', look: true, free: true },
  { t: 'Deja vacía la distancia focal.', h: 'Este archivo no dice qué objetivo se usó. La herramienta lo calcula junto con el lugar.', at: '#focal', look: true },
  { t: 'Si nada encaja, mira en <b>Más opciones</b>.', h: 'Allí puedes probar hasta 441 lugares en el cuadrado en vez de 121. O solo lugares de un tipo que OpenStreetMap conoce, como miradores o ruinas.', at: () => $('#gridN').closest('details'), look: true, free: true },

  // ---------------------------------------------------------------- 4
  { part: 'Buscar y leer', enter: () => begin(4), t: 'Haz clic en <b>Buscar lugares que coincidan</b>.', h: 'La herramienta carga las alturas del terreno, calcula el horizonte de cada lugar y lo compara con el tuyo.', at: '#run', done: over, slow: 'Se están cargando y comparando las alturas. Puede tardar medio minuto.', most: 120000, after: take },
  { t: 'No se cargaron las alturas.', h: 'Sin ellas no hay nada que comparar. Revisa tu conexión y vuelve a elegir esta parte. Si continúas ahora, verás cómo se comprueba un lugar.', at: '#status', look: true, skip: () => !none() },
  ...given([
  { t: () => failed() ? 'No se cargó parte del terreno.' : 'Lee el resultado.', h: () => failed() ? 'Así que estos lugares pueden estar mal. Revisa tu conexión y vuelve a buscar. Los demás pasos muestran de todos modos cómo funciona la herramienta.' : `La herramienta probó ${K().tried().length} lugares. Desde el mejor, las montañas se desvían de tus puntos en ${px(best())} píxeles de media, en una foto de 800 píxeles de ancho.`, at: '#headline', look: true },
  { t: 'Lee qué tan seguro es.', h: () => near() > 1 ? `${near()} lugares encajan casi igual de bien. Así que el horizonte por sí solo no puede distinguirlos, y hay que comprobar cada uno.` : 'Esto importa más que los píxeles. Si diez lugares encajaran igual, el horizonte por sí solo no podría distinguirlos.', at: '#caveat', look: true },
  { t: 'La línea blanca es el horizonte desde ese lugar.', h: () => `Sale solo de las alturas del terreno. Los puntos amarillos son los tuyos. ${best().rms < 3 ? 'Ambos siguen las mismas cumbres y hondonadas.' : 'Donde se separan, el lugar no encaja.'}`, at: '#photoBox', look: true, before: () => K().look([300, 120], 2) },
  { t: 'Haz clic en un punto claro del mapa.', h: 'Cada punto es un lugar que se probó. Los oscuros encajan bien; los claros, mal.', at: '#map', before: () => { K().map.fitBounds(win.square(), { animate: false }); }, spot: () => { const r = pale(); return r && K().onMap([r.lat, r.lon]); }, run: () => { const r = pale(); clickAt(K().onMap([r.lat, r.lon])); }, done: () => K().place() !== best() },
  { t: 'Desde allí la línea no encaja.', h: () => `Se desvía ${px(K().place())} píxeles de media. Busca cumbres demasiado altas, demasiado bajas o muy corridas a un lado.`, at: '#photoBox', look: true, before: () => K().look([300, 120], 2), after: () => win.fitView() },
  { t: 'Haz clic otra vez en el primer lugar de la lista.', h: 'La lista tiene los mejores lugares, pero solo uno por zona. Los que están muy juntos cuentan como uno.', at: '#results button', done: () => K().place() === best() },
  { t: 'Mira dónde están los puntos oscuros.', h: () => K().tried().every(r => r.rms > 1.6 * best().rms || K().map.distance([r.lat, r.lon], [best().lat, best().lon]) < 2000) ? 'Están muy juntos, y los lugares de alrededor encajan cada vez peor. Es buena señal. Puntos oscuros por todo el cuadrado serían mala señal.' : 'Están en más de una zona. Así que el horizonte por sí solo no puede decir cuál es el correcto, y hay que comprobar un lugar de cada zona.', at: '.mapbox', look: true },

  // ---------------------------------------------------------------- 5
  { part: 'Guardar las pistas', enter: () => begin(5), t: 'Mira lo que puedes llevarte.', h: '<b>Descargar los lugares probados</b> da una tabla con cada lugar, qué tan bien encaja y la dirección. Con ella otras personas pueden ver qué se probó y qué se descartó.', at: '#csv', look: true, free: true },
  ...toCase('Primero va el lugar que seleccionaste y después los otros buenos.'),
  { t: 'Haz clic en <b>Abrir el lugar en Geolocator</b>.', h: 'Un horizonte que encaja es una pista, no una prueba. En Geolocator puedes mirar el lugar desde arriba. Se abre en una pestaña nueva. En este ejemplo se abre aquí.', at: '#toGeo', instead: true, run: () => {} },
  ]),

  // ---------------------------------------------------------------- 6
  { part: 'Comprobar el lugar', enter: () => until(() => K()), page: '../geolocator/?learn', before: async () => { await until(() => K()); win.location.replace(new URL(`#${pin().map(v => v.toFixed(5))}`, win.location.href)); }, t: 'Haz clic en <b>Elegir fotos</b> y abre la foto otra vez.', h: () => `Esto es Geolocator. El pin violeta marca el mejor lugar${found.old ? ', tal como salió cuando se hizo este ejemplo' : ''}.`, at: '.no-image .btn', instead: true, run: async () => { give('#imageUpload', await file('../skyline/samples/manzanar.jpg', NAME, 'image/jpeg')); await until(() => K().photos.length); }, done: () => K().photos.length },
  { t: 'Haz clic en <b>Satélite</b>.', h: () => `${K().map.getZoom() > 16 ? 'El mapa nombra un monumento cerca del pin, el Manzanar Cemetery Monument. ' : ''}Ahora mira el lugar desde arriba.`, at: '#layerSatellite', before: () => { K().map.closePopup(); show([pin(), MONUMENT], 17); } },
  { t: 'Busca el monumento.', h: () => `Es el punto blanco en medio del cuadrado claro, con una cerca alrededor. El pin está ${away(MONUMENT, pin())} de él. ${K().map.distance(pin(), MONUMENT) < 1000 ? 'Así que el horizonte llevó cerca, y la imagen satelital da el punto exacto.' : 'Así que el mejor lugar no era el correcto.'}`, at: '.map-panel', look: true, before: () => show([CAMERA], 18, true) },
  { t: 'Haz clic en <b>Línea de visión</b>.', h: 'Calcula si un punto se ve desde otro o si hay una colina en medio.', at: '#losMode', done: () => K().mode === 'los' },
  { t: 'Haz clic en el suelo delante del monumento.', h: 'En la foto las montañas están detrás del monumento. Así que la cámara estaba al otro lado.', at: '#map', before: () => show([CAMERA], 18), spot: () => K().onMap(CAMERA), run: () => sight(CAMERA), done: () => /objetivo/.test(text('losStatus')) },
  { t: 'Haz clic en la cumbre más alta.', h: 'Es el monte Williamson, de 4383 m de altura. En el mapa su nombre aparece al acercar.', at: '#map', before: () => show([CAMERA, TOP]), spot: () => K().onMap(TOP), run: () => sight(TOP), done: () => K().los },
  { t: 'Compara la dirección.', h: () => `Desde allí la cumbre queda hacia ${bearing()}°. Skyline Finder encontró que la cámara miraba hacia ${Math.round(found.heading)}°, y en la foto la cumbre está cerca del centro.`, at: '#losStatus', look: true },
  { t: () => verdict() ? 'Lee si la cumbre se ve.' : 'No se cargó el terreno.', h: () => ({ Visible: 'En el dibujo, la línea discontinua va de la cámara a la cumbre. Pasa por encima del suelo en todo el trayecto, así que ninguna colina intermedia tapa la cumbre.', Tapado: 'Lee los metros. Unos pocos metros, cerca del objetivo, solo significan que el punto no estaba exactamente en la cima. Una colina que sobresale mucho de la línea descartaría el lugar.' })[verdict()] || 'Su servidor no respondió. En tu propio trabajo, inténtalo más tarde. El ejemplo sigue sin él.', at: '#losVerdict', look: true, before: () => until(() => text('losVerdict'), 15000) },
  { t: 'Haz clic en <b>Ver desde el observador</b>.', h: 'La vista 3D se sitúa entonces donde estaba la cámara, a la altura de los ojos.', at: '#viewEyeBtn', skip: () => !verdict(), done: () => /ambos/.test(text('viewEyeBtn')) },
  { t: 'Haz clic en <b>+</b> en la vista 3D dos veces.', h: () => `Aquí funciona como el objetivo de una cámara. Esta foto se tomó con un objetivo más largo que el de la mayoría de los teléfonos, de unos ${Math.round(found.focal)} mm.`, at: '.maplibregl-ctrl-zoom-in', many: true, skip: () => !verdict(), before: () => { wide = angle(); }, run: async () => { for (let i = 0; i < 2; i++) { $('.maplibregl-ctrl-zoom-in').click(); await sleep(400); } }, done: () => angle() < .6 * wide },
  { t: 'Compara las montañas con la foto.', h: 'Recorre la cresta de izquierda a derecha. Las cumbres y hondonadas deberían aparecer en el mismo orden. La vista se hace con alturas y una imagen satelital, así que la luz y la nieve difieren.', at: '#imageViewer', also: ['#map3DContainer'], skip: () => !verdict(), look: true, free: true, before: () => $('#imageViewer').scrollIntoView({ block: 'end' }) }, // on a phone the 3D view is then right above the photo
];

export const end = { t: 'Así un horizonte lleva a un lugar.', h: 'Ahora toma una foto tuya con colinas o montañas a lo lejos. Cuando un lugar haya pasado la comprobación, marca su pista como verificada en el Expediente y di cómo.' };
