// The hospital in Chernihiv: from the photo to the camera's spot, and on to the four buildings in 3D. Every mark and every
// corner is one of the finished example (standpoint/samples/hospital.standpoint.json), so it ends with the same numbers.
import { win, $, until, sleep, named, drag, way, toCase } from '../tool.js';

const J = await (await fetch('../standpoint/samples/hospital.standpoint.json')).json(), K = () => win.kitLearn, PIC = { id: '16062', date: '2018-08-23', fine: .31, within: 10.3, by: 'Maxar' };
const open = async (change) => { await until(() => K()?.open); await K().open(new win.File([JSON.stringify({ ...J, ...change })], 'hospital.standpoint.json')); await until(() => !K().busy && K().map, 15000); };
const from = (id, q) => { const r = $(id).getBoundingClientRect(); return [r.left + q[0], r.top + q[1]]; }, inPhoto = (p) => from('#pp', K().photo.at(p)), fromAbove = (m) => from('#mp', K().map.at(m)); // where a spot is on the screen
const button = (d) => () => $(`#does [data-do="${d}"]`), idle = () => until(() => !K().busy, 20000), ring = () => { const a = K().A?.area; return a ? `${(2 * a.long).toFixed(1)} × ${(2 * a.short).toFixed(1)} m` : ''; };
const clear = (m) => { const p = fromAbove(m), on = (e, d) => { const b = e?.getBoundingClientRect(); return !!b?.width && p[0] > b.left - d && p[0] < b.right + d && p[1] > b.top - d && p[1] < b.bottom + d; }; return on($('#mp'), -26) && !['.tl', '.br', '#cut'].some(q => on($(`#mp ${q}`), 14)); }; // whether a spot on the map can be pressed
const reach = async (m) => { if (way.quick) return; const rest = () => until(() => !K().map.map.isMoving(), 3000); await rest(); if (!clear(m)) { K().map.fit([...K().S.pins.filter(q => q.m).map(q => q.m), m], false, undefined, 1.2, K().map.view().z); await sleep(100); await rest(); } }; // in a large window the tool goes so close that the next spot can lie outside
const place = async () => { await until(() => K().map, 15000); if (K().S.sky !== PIC.id || K().S.base !== 'satellite') K().setBase('satellite', PIC); };
const sure = (v) => J.pins.map(q => ({ ...q, sure: v }));

// ---------------------------------------------------------------- the marks: [in the photo, why there, from above, what to look for, why on the ground or higher up]
const MARKS = [
  ['la curva del bordillo junto a la entrada de autos, en el borde derecho', 'Un bordillo está en el suelo y se ve desde arriba. Por eso es un buen comienzo.', 'la misma curva del bordillo', 'La imagen pequeña de la esquina muestra lo que marcaste. Después las dos imágenes se acercan para que puedas comprobarlo.', 'Un bordillo está en el suelo. La herramienta lo pregunta porque los satélites miran en ángulo: todo lo que está en alto aparece desplazado en sus imágenes.'],
  ['el extremo derecho de la franja más lejana del paso peatonal que sigue entera', 'Las marcas viales son los mejores puntos: planas, nítidas y fáciles de ver desde arriba.', 'el mismo extremo de la misma franja', 'En una fila de cosas iguales, cuenta desde un extremo. Una marca en la franja equivocada puede pasar inadvertida.', 'La pintura de la calle está en el suelo.'],
  ['el extremo izquierdo de la misma franja', 'Debajo de la tercera jardinera de hormigón.', 'el extremo izquierdo de esa franja', 'Vista desde quien tomó la foto, la izquierda aquí es hacia abajo y a la izquierda en la imagen satelital.', 'Otra vez el suelo.'],
  ['el extremo derecho de la franja que pasa sobre la tapa de alcantarilla', 'Está cerca de la cámara; las otras están lejos. Las marcas cercanas y lejanas dicen más que las marcas juntas.', 'la duodécima franja, contando desde la anterior', 'Está a la sombra de los árboles, pero todavía se distingue.', 'En el suelo.'],
  ['el extremo izquierdo de la franja siguiente, más cerca de ti', 'Está muy a la izquierda. Las marcas deben repartirse por toda la foto.', 'el extremo izquierdo de la decimotercera franja', 'También a la sombra.', 'En el suelo.'],
  ['la esquina delantera del techo bajo de la derecha, encima del letrero con el 114', 'Ahora el edificio. La base de sus paredes está oculta tras rampas y escombros, así que toma esquinas de sus techos.', 'la misma esquina del techo, junto a la entrada de autos', 'El techo bajo delante del edificio principal, en su lado derecho.', 'La esquina de un techo está en alto. Cuánto la desplaza la imagen lo calcula la herramienta a partir de las otras marcas.'],
  ['el extremo izquierdo del mismo techo, su esquina más al fondo', 'Encima del letrero azul. Allí el techo tiene un extremo achaflanado, con dos esquinas.', 'la misma esquina del extremo achaflanado', 'Las dos esquinas están a solo dos metros una de otra.', 'Un techo otra vez.'],
  ['la otra esquina del extremo achaflanado, más cerca de ti', 'Es la que está a la derecha del letrero azul.', 'la misma esquina', 'Dos metros al lado de la anterior.', 'Un techo otra vez.'],
  ['la esquina delantera del techo central, a su derecha', 'A la izquierda de la escalera, donde empieza el siguiente techo bajo.', 'la esquina delantera derecha del techo central', 'La escalera está entre los dos techos bajos.', 'Un techo otra vez.'],
  ['la esquina de atrás, junto a la entrada de vidrio', 'El mismo techo, pero más al fondo.', 'la esquina trasera derecha del techo central', 'Cerca de la pared del edificio principal.', 'Un techo otra vez.'],
  ['la esquina delantera del techo de la izquierda, detrás del árbol', 'El tercer techo bajo. Su esquina derecha se ve entre las ramas.', 'la esquina delantera derecha del techo izquierdo', 'El tercer techo bajo, a la izquierda.', 'Un techo otra vez.'],
  ['la esquina más alta del edificio principal, arriba a la derecha', 'Las marcas en lo alto de la foto también ayudan.', 'la esquina delantera del techo principal, junto a la entrada de autos', 'El gran techo azulado.', 'También es un techo.'],
  ['la esquina superior derecha de la parte con el frontón', 'Sobresale encima de la segunda entrada, a la izquierda del centro.', 'la misma esquina en el borde delantero del techo principal', 'Donde la fachada del edificio avanza.', 'Más arriba.'],
  ['su esquina superior izquierda', 'La última marca.', 'la esquina izquierda de la misma parte', 'Unos metros más a la izquierda.', 'Más arriba.']
];
const LEVEL = { 7: 6, 8: 6, 9: 6, 10: 6, 11: 6, 14: 13 }; // the marks that are level with an earlier one
const WHY = { 7: 'Las dos son esquinas de un mismo techo plano, así que están a la misma altura. Cada vez que puedas decirlo, el anillo se achica.', 8: 'Las tres pertenecen a un mismo techo plano.', 9: 'Los techos bajos se construyeron a una misma altura: las mismas hileras de ladrillo recorren todos.', 10: 'El mismo techo bajo.', 11: 'El tercer techo bajo también tiene esa altura.', 12: 'El edificio principal es mucho más alto que los techos bajos. Si no estás seguro, dilo: eso nunca está mal.', 13: 'Es más baja que la esquina más alta y más alta que los techos bajos.', 14: 'Extremo izquierdo y derecho de un mismo borde recto.' };

const mark = (q, i) => {
  const [photo, why, above, look, high] = MARKS[i], n = q.n, count = `Marca ${n} de ${MARKS.length}`, mine = () => K().S.pins.find(o => o.n === n), to = (d) => ({ at: button(d), done: () => K().asked !== n || d === 'at:own' && K().up === n, count });
  return [
    { count, t: `Haz clic en este punto de la foto: <b>${photo}</b>.`, h: why, at: '#pp', also: ['#pp .br'], spot: () => inPhoto(q.p), before: place, run: () => K().onPhoto(...q.p, q.z), done: () => !!mine()?.p },
    { count, t: `Ahora desde arriba: <b>${above}</b>.`, h: look, at: '#mp', also: ['#mp .br'], before: () => reach(q.m), spot: () => fromAbove(q.m), run: () => { K().onMap(q.m, false); mine().mz = q.mz; }, done: () => !!mine()?.m },
    q.hidden ? { t: 'No está en el suelo. Haz clic en <b>No, más arriba</b>.', h: high, ...to('at:own') } : { t: 'Haz clic en <b>Sí, en el suelo</b>.', h: high, ...to('at:ground'), after: idle },
    q.hidden && n > 6 && { skip: () => K().asked !== n, ...(LEVEL[n] ? { t: `Haz clic en <b>Igual que la marca ${LEVEL[n]}</b>${n > 7 && n < 12 ? ' (con sus vecinas)' : ''}.`, ...to(`at:${LEVEL[n]}`) } : { t: 'Haz clic en <b>No, o no lo sé</b>.', ...to('at:own'), done: () => K().asked !== n }), h: WHY[n], after: idle }
  ].filter(Boolean);
};
const pause = { // what to notice after a mark
  4: { t: () => `Una primera respuesta: la cámara estaba en algún punto dentro de ${ring()}.`, h: 'A partir de la cuarta marca, la herramienta vuelve a calcular la cámara cada vez. El recuadro punteado de la foto muestra dónde ayudaría más otra marca, pero en otro sitio también está bien. La imagen satelital giró para quedar como la foto.', at: '.say', look: true },
  6: { t: () => `Con seis marcas aparece el <b>anillo rojo</b>: ${ring()}.`, h: 'La cámara estaba en algún punto dentro. Mira cómo se achica con cada buena marca. Ya sabes cómo se hace: haz las demás también, o presiona «Reproducir» y observa.', at: '#mp', look: true, before: () => sleep(way.quick ? 0 : 700) },
  10: { t: () => `Ahora la herramienta está conforme: ${ring()}, confianza <b>media</b>.`, h: 'Muestra el resultado en cuanto hay ocho marcas y el anillo es lo bastante corto. Cuatro marcas más lo achican un poco y se comprueban entre sí.', at: '.say', look: true }
};

// ---------------------------------------------------------------- the buildings: [name, what to go around, its top edge, what to drag, why it is a building of its own]
const HOUSES = [
  ['Edificio principal', 'el gran techo azulado, que tiene forma de T', 'el largo borde superior del edificio principal', 'Tiene diez esquinas. Las paredes que se ven junto a un techo no forman parte de él.'],
  ['Ala derecha', 'el techo bajo de la derecha, junto a la entrada de autos', 'el borde superior del ala derecha baja', 'Es mucho más baja que el edificio principal, así que cuenta como un edificio aparte.'],
  ['Ala central', 'el techo bajo del medio', 'el borde superior del ala central baja', 'La escalera está entre ella y el ala derecha.'],
  ['Ala izquierda', 'el techo bajo de la izquierda', 'el borde superior del ala izquierda baja, detrás del árbol', 'La última. Bastan cuatro esquinas.']
];
const house = (b, i) => {
  const [name, what, edge, why] = HOUSES[i], count = `Edificio ${i + 1} de 4: ${name.toLowerCase()}`, d = () => K().draft, tops = Object.entries(b.tops), near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const square = (k) => { const h = $(`#pp .h[data-id="top${k}"]`)?.getBoundingClientRect(); return h && [h.left + h.width / 2, h.top + h.height / 2]; };
  return [
    { count, t: 'Haz clic en <b>Añadir un edificio</b>.', h: i ? 'La siguiente parte del hospital.' : 'Cada parte del hospital con altura propia se delinea por separado. Son cuatro.', at: button('build'), done: () => !!d() },
    { count, t: () => `Haz clic en las esquinas de <b>${what}</b>, una tras otra: ${d()?.ring.length || 0} de ${b.ring.length}.`, h: i ? why : `${why} El ejemplo mueve el mapa para que la veas entera.`, at: '#mp', also: ['#mp .br'], many: true, async before() { K().map.fit(b.ring, way.quick); if (!way.quick) await sleep(700); }, spot: () => d().ring.length < b.ring.length && fromAbove(b.ring[d().ring.length]), done: () => d()?.ring.length >= b.ring.length,
      async run(own) { do { const q = b.ring[d().ring.length]; if (!own) await way.point(fromAbove(q)); K().onMap(q, false); d().mz = b.mz; } while (!own && d().ring.length < b.ring.length); } },
    { count, t: 'Haz clic en <b>Eso es todo</b>.', h: 'El contorno se cierra. Hacer clic en la primera esquina hace lo mismo.', at: button('shut'), done: () => !!d()?.shut },
    { count, t: `Haz clic en <b>${edge}</b> en la foto.`, h: 'Dónde está el edificio en el suelo se sabe desde arriba. Su altura sale de dónde está su borde superior en la foto.', at: '#pp', also: ['#pp .br'], spot: () => inPhoto(b.spot), run: () => K().onPhoto(...b.spot, 1), done: () => !!d()?.spot },
    ...tops.map(([k, p], j) => ({ count, t: j ? 'Arrastra también la <b>otra esquina</b> a su lugar.' : 'Arrastra el <b>cuadrado amarillo</b> hasta la esquina del techo.', h: j ? 'El edificio se mueve con ella.' : i ? 'En la foto se ve exactamente dónde está la esquina.' : 'Las líneas amarillas muestran el edificio como lo vería la cámara. Están un poco desviadas, porque un contorno desde arriba nunca es del todo exacto.', at: '#pp', also: ['#pp .br'],
      async before() { const { left, top } = $('#pp').getBoundingClientRect(), h = square(k), q = K().photo.to(h[0] - left, h[1] - top); if (!way.quick) { K().photo.show([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], Math.max(1.2, Math.min(4, 80 / near(p, q)))); await sleep(600); } }, spot: () => square(k), to: () => inPhoto(p), // so close that one can see how far off it is
      run() { return drag(this.spot(), this.to, $('#pp')); }, done: () => { const q = d()?.tops?.[k]; return q && near(inPhoto(q), inPhoto(p)) < 9; }, after() { d().tops = { ...d().tops, [k]: p }; K().photo.fit(); K().refresh(); } })),
    { count, t: 'Haz clic en <b>Sí, verlo en 3D</b>.', h: () => { const t = K().tall(d()); return `Las líneas amarillas ya siguen el edificio. ${t ? `Su parte más alta está a ${t.h.toFixed(1)} m del suelo, entre ${t.r[0].toFixed(1)} y ${t.r[2].toFixed(1)} m.` : ''}`; }, at: button('kept'), done: () => K().S.built.some(o => o.n === b.n) && !d(), after() { if (i) K().S.built.find(o => o.n === b.n).name = name; K().refresh(); } },
    !i && { count, t: 'Ponle un nombre: <b>Edificio principal</b>.', h: 'La foto ahora cubre sus paredes. Los nombres de los demás se escriben por ti.', at: `[data-house="${b.n}"]`, text: name }
  ].filter(Boolean);
};

const POST = { a: [1307, 845], b: [1318, 317] }, STRIPE = { a: [832, 879], b: [1206, 903.5] }; // the lamp post in front of the hospital, and one stripe of the crossing
const measure = (kind, name, { a, b }, [first, then], [t, h]) => [
  { t: `Haz clic en <b>${kind === 'height' ? 'Una altura' : 'Una distancia'}</b>.`, h, at: button(`add:${kind}`), done: () => K().adding?.kind === kind },
  { t: `Haz clic en <b>${first}</b>.`, h: 'Lo que se mide tiene que tocar el suelo allí.', at: '#pp', also: ['#pp .br'], spot: () => inPhoto(a), run: () => K().onPhoto(...a, 1), done: () => !!K().adding?.a },
  { t: `Haz clic en <b>${then}</b>.`, at: '#pp', also: ['#pp .br'], spot: () => inPhoto(b), run: () => K().onPhoto(...b, 1), done: () => !K().adding && K().S.things.some(o => o.kind === kind), after() { K().S.things.at(-1).name = name; K().refresh(); } },
  { t, h: () => { const s = $('#say')?.childNodes[0]?.textContent.trim(), r = /Entre .+? m\b/.exec($('#say')?.textContent)?.[0]; return `${s || ''} ${r ? `${r}.` : ''} Cada respuesta viene con un margen así. Se reduce mucho si conoces la altura de algo en la foto y la escribes abajo.`; }, at: '.say', look: true }
];

export default [
  { part: 'Encontrar el lugar', t: 'Haz clic en <b>Elegir archivo</b> y abre la foto.', h: 'Muestra el hospital regional de Chernígov, Ucrania, alcanzado por fuego de artillería el 3 de marzo de 2022. La foto se tomó el 11 de abril de 2022. ¿Dónde estaba quien la tomó? El ejemplo pone el archivo por ti.', at: '#pick', instead: true, run: () => open({ pins: [], built: [], view: null, base: 'map', sky: 'now' }), done: () => K()?.map && !$('#find').hidden },
  { t: 'Escribe <b>51.5074, 31.3392</b>.', h: 'Necesitas saber más o menos dónde se tomó la foto. Aquí su descripción nombra el hospital. Sirven el nombre de un lugar, una dirección o coordenadas.', at: '#find input', text: '51.5074, 31.3392' },
  { t: 'Haz clic en <b>Buscar</b>.', at: '#find button', done: () => K().map.view().z > 16 && Math.abs(K().map.view().c[1] - 51.5074) < .01 },
  { t: 'Este es el lugar. Haz clic en <b>Sí, verlo desde arriba</b>.', h: 'Una imagen satelital muestra lo que un mapa omite: bordillos, marcas viales, la forma de cada techo.', at: button('above'), done: () => K().S.base === 'satellite' },
  { t: 'Haz clic en la <b>fecha</b> sobre la imagen satelital.', h: 'Dice cuándo se tomó la imagen. Esri, que la publica, también conserva otras: más nítidas y más gruesas, más antiguas y más nuevas.', at: '#when', done: () => !$('#found').hidden },
  { t: 'Elige <b>23 ago 2018</b>.', h: 'Menos metros por píxel significa más nitidez, y aquí esta es la más nítida. Se tomó antes del ataque, pero los bordillos, el paso peatonal y los techos están donde estaban.', at: named(/^23 ago\.? 2018/, '#found button'), slow: 'El archivo de Esri tarda un momento en responder.', done: () => $('#found').hidden && /23 ago.*2018/.test($('#when').textContent), after: place },

  { part: 'Marcar los mismos puntos', enter: () => open({ pins: [], built: [], view: { c: J.origin, z: 18 } }), t: 'Ahora lo esencial: encuentra los <b>mismos puntos</b> en las dos imágenes.', h: 'Cada punto que marcas en la foto y desde arriba acota dónde estaba la cámara. Los buenos son pequeños, nítidos y están en el suelo. El hospital necesitó catorce.', at: '.panes', look: true, before: place },
  ...J.pins.flatMap((q, i) => [...mark(q, i), pause[q.n] && { count: `Después de la marca ${q.n}`, ...pause[q.n] }].filter(Boolean)),

  { part: 'Leer la respuesta', enter: () => open({ built: [] }), t: () => `La cámara estaba dentro del <b>anillo rojo</b>: ${ring()}.`, h: 'Las dos líneas rojas muestran lo que abarca la foto. La herramienta hizo el cálculo 300 veces, cada vez con las marcas un poco movidas. Los puntitos son las respuestas, y el anillo contiene 95 de cada 100.', at: '#mp', look: true, before: idle },
  { t: 'Abajo están las <b>cifras</b>, cada una con su margen.', h: 'El mejor punto en coordenadas, la dirección hacia la que miraba la cámara, a qué altura se sostenía y su lente. La imagen satelital en conjunto puede tener hasta 10 m de error, así que las coordenadas también.', at: '#out .nums', look: true },
  { t: '¿Qué tan seguro es? <b>Media</b>.', h: 'Baja, media y alta comparan el tamaño del anillo con la distancia a las marcas. Para alta, el anillo tiene que ser aún más pequeño y una segunda persona tiene que obtener la misma respuesta sin ver la tuya.', at: '#sure', look: true },

  { part: 'Comprobarlo dos veces', enter: () => open({ built: [] }), t: 'Haz clic en <b>Comprobar a ojo</b>.', h: 'Un buen ajuste aún no es una prueba, así que míralo tú mismo.', at: button('lay'), before: idle, done: () => K().lays !== null },
  { t: 'La foto ahora está <b>sobre la imagen satelital</b>.', h: 'Mira el paso peatonal y los bordillos: continúan de una imagen a la otra. Las paredes aparecen estiradas hacia fuera, porque están en pie. Acerca o mueve la vista si quieres.', at: '#mp', look: true, free: true },
  { t: 'Haz clic en <b>Quitar la foto</b>.', h: 'Sin ella ves lo que hay debajo. Alternar entre las dos revela incluso desplazamientos pequeños.', at: button('flip'), done: () => K().lays === false },
  { t: 'Los bordillos y las franjas coinciden. Haz clic en <b>Sí</b>.', h: 'Menos de un metro de error está bien cerca de la cámara. Con «No», la herramienta te guía marca por marca para encontrar la equivocada.', at: button('laid:yes'), done: () => K().lays === null },
  { t: 'Haz clic en <b>Revisar marcas</b>.', h: 'La segunda comprobación: vuelve a mirar cada marca de cerca, en las dos imágenes.', at: button('round'), done: () => !!K().round },
  { t: () => `¿Es el mismo punto en las dos imágenes? Haz clic en <b>Sí</b>${K().round ? `: marca ${K().round}` : ''}.`, h: 'Primero aparece la que peor encaja. Con «No lo sé» una marca cuenta menos y el anillo puede crecer, lo que es más honesto que adivinar.', at: button('next'), many: true, done: () => !K().round && !K().S.pins.some(q => q.sure === null), after: idle,
    async run() { while (K().round) { const n = K().round; if (!way.quick) await sleep(650); button('next')()?.click(); await until(() => K().round !== n, 3000); } } },
  { t: 'Las dos comprobaciones están hechas.', h: 'Si alguien más tiene tiempo: «Segunda persona», más abajo, oculta tu respuesta y le deja marcar los puntos de nuevo.', at: '.say', look: true },

  { part: 'Reconstruirlo en 3D', enter: () => open({ built: [], pins: sure(true), eye: true }), t: 'Haz clic en <b>Escena 3D</b>.', h: 'Se sabe dónde estaba la cámara, así que la foto puede volver a colocarse en el lugar.', at: button('scene'), before: idle, done: () => K().mode === 'scene' },
  { t: 'La foto está sobre el suelo. Todavía faltan los <b>edificios</b>.', h: 'Arrastra para girar; usa la rueda o dos dedos para acercar. Lo gris es lo que la foto no muestra. No se inventa nada.', at: '#mp', look: true, free: true, before: () => sleep(way.quick ? 0 : 2600) },
  ...J.built.flatMap(house),
  { t: 'Ese es el <b>hospital</b>. Arrastra para girarlo.', h: 'Las cuatro partes, a la altura que muestra la foto. Los árboles y las personas quedan pintados sobre lo que tienen detrás, y el cielo aparece en las paredes que ya no están. En <b>Guardar</b> también hay una imagen de esta vista.', at: '#mp', look: true, free: true },
  { t: 'Haz clic en <b>Desde la cámara</b>.', h: 'Esta es la vista desde el punto calculado.', at: '#eye', done: () => K().three.own },
  { t: 'Se parece a la foto. Eso <b>no prueba nada</b>.', h: 'La foto se colocó en la escena exactamente desde aquí, así que desde aquí siempre encaja. Lo que cuenta son las marcas y las dos comprobaciones.', at: '#mp', look: true, free: true, before: () => sleep(way.quick ? 0 : 1900), after: () => K().three.over() },
  { t: 'Abajo están las <b>alturas</b>, con sus márgenes.', h: 'El edificio principal mide unos 16.6 m de alto, las tres alas unos 6.5 m. Los nombres se pueden cambiar, y «Cambiar» vuelve a abrir un contorno.', at: '#out .sec:has([data-house])', look: true },

  { part: 'Medir algo', enter: () => open({}), t: 'Haz clic en <b>Medir</b>.', h: 'Todo lo que está de pie o apoyado en el suelo se puede medir en la foto.', at: button('measure'), done: () => K().mode === 'measure', async before() { if (K().mode === 'scene') button('marks')()?.click(); await idle(); } },
  ...measure('distance', 'Ancho del paso peatonal', STRIPE, ['un extremo de una franja del paso peatonal', 'su otro extremo'], ['Así de <b>ancho es el paso peatonal</b>.', 'Primero una distancia en el suelo.']),
  ...measure('height', 'Poste de luz', POST, ['la base del poste de luz', 'su parte más alta, donde empieza el brazo de la lámpara'], ['Así de <b>alto es el poste de luz</b>.', 'Ahora algo que está en pie.']),

  { part: 'Guardarlo', enter: () => open({}), t: 'Haz clic en <b>Guardar</b>.', h: 'Hasta ahora nada ha salido de tu dispositivo, y nada se conserva si no lo guardas.', at: button('save'), async before() { if (K().mode !== 'match') button('marks')()?.click(); await idle(); }, done: () => /quieres guardar/.test($('#say').textContent) },
  { t: 'Elige lo que necesites. Cada opción es un archivo.', h: '<b>Lámina resumen</b>: todo en una página, para un informe. <b>Tabla</b>: cada cifra con su margen. <b>Modelo 3D</b>: se abre en Blender. <b>Proyecto</b>: foto y marcas, para continuar después o para entregarlo.', at: '#does', look: true, free: true },
  ...toCase('Primero va el punto de la cámara y luego lo que se midió, cada cosa con su margen.')
];
export const end = { t: 'Así se hizo lo del hospital.', h: 'Ahora toma una foto tuya, o un video: allí primero eliges un fotograma. Busca ocho puntos que se vean en las dos imágenes, en el suelo si es posible, cercanos y lejanos, a la izquierda y a la derecha. La herramienta te dice cada vez el siguiente paso.' };
