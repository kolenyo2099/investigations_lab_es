// Photos of damaged hospitals in three Ukrainian towns, and a newsreel of 1956: what looks alike, where a gray copy comes
// from, what words find, and what such a search misses. What the models make of these files comes with the example
// (jepajepa/samples/known.json, made by jepajepa/tests/record.cjs). Groups, map and rankings are worked out there and then.
import { win, way, $, all, until, sleep, seen, named, give, file, toCase } from '../tool.js';

const PHOTOS = ['balakliia-1', 'balakliia-2', 'balakliia-3', 'balakliia-4', 'chernihiv-dental-1', 'chernihiv-dental-2', 'chernihiv-heart', 'chernihiv-regional', 'izium-1', 'izium-2', 'izium-3', 'izium-4'].map(n => `${n}.jpg`), FILM = 'newsreel-1956.mp4', COPY = 'posted-again.jpg', VEST = 'yellow vest', SOLDIERS = 'soldiers'; // files and searches as in record.cjs
const [VESTS, CLINIC, BACK, ORIGINAL, CLOTH] = [1, 4, 5, 7, 9].map(i => PHOTOS[i]), NOTE = 'Original de la copia en gris';
const K = () => win.kitLearn, on = (id) => $(id) && !$(id).hidden, item = (name) => K().items.find(x => x.name === name), found = () => K().view === 'search' && K().search, sure = (name) => K().search.list.find(r => K().items[r.i] === item(name)).det.boxes[0].score.toFixed(2);
const photo = (n) => file(`samples/${n}`, n, 'image/jpeg'), photos = () => Promise.all(PHOTOS.map(photo)), film = () => file(`../same-same/samples/${FILM}`, FILM, 'video/mp4');
const tiles = () => all('#main .tile').filter(seen), tile = (name, time = '') => tiles().find(e => $('.nm', e).textContent === name && ($('.tm', e)?.textContent || '').startsWith(time)), group = (name, time) => () => tile(name, time)?.closest('.grp'), much = (n) => $('.sc', tiles()[n]).textContent; // the pictures in view, by name and time, and the number under one
const ready = async () => { await until(K); give('#file', [...await photos(), await film()]); await until(() => on('#scr-review') && $('#rev-go'), 60000); $('#rev-go').click(); await until(() => $('#groups .grp'), 20000); await sleep(300); };
const bring = (e) => async () => { e()?.scrollIntoView({ block: 'center', behavior: way.quick || way.still ? 'auto' : 'smooth' }); if (!way.quick) await sleep(600); }; // goes there first when it is far away, and the ring shows once the page rests

const open = (name, t, h, time) => { const at = () => { const e = tile(name, time); return e && $('.im', e); }; return { t, h, at, before: bring(at), done: () => $('#dlg').open && $('#dlg-t').textContent === name }; }, close = { t: 'Haz clic en <b>Cerrar</b>.', at: '#dlg-x', done: () => !$('#dlg').open };
const search = (q, h) => [{ t: `Escribe <b>${q}</b>.`, h, at: '#tq', text: q, before: bring(() => $('#sform')) }, { t: 'Haz clic en <b>Buscar</b>.', at: '#s-go', done: () => found()?.q === q }], show = (view, name, h = '') => ({ t: `Haz clic en <b>${name}</b>.`, h, at: `#views [data-view=${view}]`, before: bring(() => $('#views')), done: () => K().view === view });

export default [
  { part: 'Cargarlo', t: 'Haz clic en <b>Qué se descarga y qué se conserva</b>.', h: 'Lee esto primero si nadie más debe ver tus imágenes.', at: named(/^Qué se descarga/, 'summary'), done: () => $('.fmt-d').open },
  { t: 'La herramienta necesita un <b>modelo de imágenes</b> de 95 MB, una vez.', h: 'El ejemplo trae lo que el modelo sacó de sus archivos, así que aquí no se descarga el modelo. Las copias de tus imágenes se quedan en este navegador hasta que borres la colección.', at: '.fmt-d', look: true },
  { t: 'Haz clic en <b>Elegir archivos</b> y abre las fotos.', h: '12 fotos de hospitales dañados en tres ciudades de Ucrania: Chernígov, Balakliia e Izium. Esta página nombra a quienes las tomaron, en «Quién hizo estas imágenes». «Elegir carpeta» toma todo lo que hay en una carpeta.', at: '#pick', instead: true, run: async () => give('#file', await photos()), done: () => on('#scr-review') },
  { t: 'Se añadieron <b>12 imágenes</b>.', h: 'Mira aquí primero. Aquí se nombran los archivos que no se pueden leer y los que ya están en la colección.', at: '#rev .ck', look: true },
  { t: 'Para el modelo, cada imagen es una <b>lista de números</b>.', h: 'Números parecidos significan que dos imágenes se le parecen. No sabe de lugares, nombres ni fechas.', at: '#rev .note', look: true },
  { t: 'Haz clic en <b>Añadir más archivos</b> y abre la película.', h: 'Un noticiero de 1956 sobre la guerra de Argelia. No tiene nada que ver con los hospitales. ¿La herramienta la mantendrá aparte?', at: '#rev-add', instead: true, run: async () => give('#file', await film()), done: () => on('#scr-review') && K().items.length > PHOTOS.length, slow: 'Se está leyendo la película.' },
  { t: 'La película se convirtió en <b>21 imágenes</b>, una por segundo.', h: 'Lo que dura menos de un segundo se puede perder. En la página de inicio, en «Cómo se lee el video», puedes pedir que se tomen más imágenes.', at: () => all('#rev .ck').find(e => e.textContent.includes(FILM)), look: true },
  { t: 'Haz clic en <b>Abrir la colección</b>.', at: '#rev-go', done: () => !!$('#groups .grp') },

  { part: 'Mirar los grupos', enter: ready, t: () => `La herramienta formó <b>${K().k} grupos</b> de imágenes parecidas.`, h: 'Nadie le dijo qué va junto. El grupo más grande va primero.', at: '#cl-head', look: true },
  { t: 'Haz clic en <b>Ver todas</b>.', h: 'Un grupo muestra una fila hasta que lo abres.', at: '#groups [data-more]', done: () => $('#groups [data-more]')?.getAttribute('aria-expanded') === 'true' },
  { t: 'Las <b>12 fotos</b> están en este grupo, y nada más.', h: 'La película está en los otros tres grupos, aunque nadie le dijo a la herramienta que es una película.', at: '#groups .grp', look: true },
  { t: 'Este grupo reúne <b>soldados</b> de dos escenas de la película.', h: 'Así que la herramienta junta escenas que están lejos una de otra en una película. «3 iguales» es una pila: tres imágenes seguidas que casi no difieren.', at: group(FILM, '0:16'), before: bring(group(FILM, '0:16')), look: true },
  { t: 'Haz clic en <b>+</b> hasta que haya <b>6 grupos</b>.', h: 'Tú eliges el número de grupos. Ningún número es el correcto.', at: '#k-more', many: true, before: bring(() => $('#k-more')), run: async () => { while (K().k < 6) { $('#k-more').click(); await sleep(500); } }, done: () => K().k === 6 && !!$('#groups .grp') },
  { t: 'Ahora las cuatro fotos de <b>Balakliia</b> tienen su propio grupo.', h: 'En ellas se parecen los ladrillos y la luz. Otro grupo mezcla Chernígov e Izium. La herramienta ordena por aspecto, no por lugar. Un grupo no es un hallazgo.', at: group(VESTS), before: bring(group(VESTS)), look: true },
  { ...show('map', 'Mapa'), done: () => K().view === 'map' && !!K().spot(0) },
  { t: 'Lo que se parece queda <b>cerca</b>.', h: 'El color de un marco es su grupo. Las distancias son aproximadas. Usa el mapa para una vista general y después abre las imágenes.', at: '.mapbox', look: true, free: true },

  { part: '¿De dónde es?', enter: ready, t: 'Haz clic en <b>Buscar con una imagen</b> y abre la copia en gris.', h: 'Así puede llegarte una imagen: pequeña, gris y recortada. ¿Tienes la original? La copia se hizo para este ejemplo a partir de una de las fotos.', at: '#qpick', before: bring(() => $('#sform')), instead: true, run: async () => give('#qfile', await photo(COPY)), done: () => found()?.kind === 'image' },
  { t: 'La <b>original</b> aparece primero, pero la siguiente está cerca.', h: () => `Tiene ${much(0)}. La siguiente muestra otro hospital y tiene ${much(1)}. El número dice cuánto se parecen dos imágenes. No dice que muestren lo mismo.`, at: () => tiles()[0], look: true },
  open(ORIGINAL, 'Haz clic en la <b>primera imagen</b>.', ''),
  { t: 'Compara los <b>detalles</b> por tu cuenta.', h: 'Aquí tienes las dos, la foto y la copia. Mira las ventanas, el farol y la rampa. La foto también muestra lo que la copia deja fuera: la calle y la otra mitad del edificio.', at: '#dlg-q', look: true },
  close,
  open(CLINIC, 'Haz clic en la foto de la <b>clínica dental</b>.', 'El letrero dice «clínica dental infantil». Otra foto muestra este edificio desde el otro lado.'),
  { t: 'Haz clic en <b>Buscar todas las parecidas</b>.', at: '#dlg-sim', done: () => !$('#dlg').open && found()?.q === CLINIC },
  { t: () => `El otro lado del edificio es apenas el <b>número ${tiles().indexOf(tile(BACK)) + 1}</b>.`, h: 'Los datos de ambos archivos nombran el mismo lugar, con 76 segundos de diferencia. Pero la herramienta compara el aspecto, y los dos lados tienen poco en común.', at: () => tile(BACK), before: bring(() => tile(BACK)), look: true },
  { t: 'Haz clic en <b>Qué se puede escapar</b>.', at: '[data-limits]', before: bring(() => $('[data-limits]')), done: () => K().search.limits },
  { t: 'Lee esto antes de escribir que <b>algo no está</b>.', h: 'Para demostrar que dos fotos son de un mismo lugar, compara mapas, letreros y datos de los archivos. Geolocator y Standpoint, otras herramientas del kit, ayudan con eso.', at: '#res-search .note', look: true },

  { ...search(VEST, 'Di lo que hay que ver. Para las palabras, la herramienta descarga un segundo modelo, una vez, de 318 MB. El ejemplo trae su resultado. Las búsquedas van en inglés.')[0], part: 'Buscar con palabras', enter: ready },
  search(VEST)[1],
  { t: 'Las dos fotos con un <b>chaleco amarillo</b> aparecen primero.', h: () => `La tercera es de la película, con ${much(2)} frente a ${much(1)}. Es en blanco y negro, así que no hay amarillo. Siempre hay una siguiente, aunque nada encaje.`, at: '#res-search .grid', look: true },
  { t: () => `Haz clic en <b>${$('[data-detect]').textContent}</b>.`, h: 'Busca el chaleco en cada imagen y lo rodea con un recuadro. Es un tercer modelo, de 205 MB. El ejemplo trae sus recuadros.', at: '[data-detect]', done: () => !!K().search.detected },
  { t: () => `Dibujó un recuadro en <b>${K().search.list.filter(r => r.det?.boxes.length).length} de ${K().search.detected.length}</b> imágenes.`, h: '¿Puede ser? Bajo cada imagen se ve a qué corresponde su recuadro. Ábrelas y mira.', at: '#res-search .note', look: true },
  open(VESTS, 'Haz clic en la <b>segunda imagen</b>.', 'Cuenta los chalecos amarillos antes de seguir leyendo.'),
  { t: 'Hay <b>dos</b>: uno en la puerta y otro a la izquierda, con una carretilla.', h: 'Cosas tan pequeñas se pasan por alto fácilmente. Para esto sirve el detector.', at: '#dlg-view', look: true },
  close,
  open(CLOTH, 'Haz clic en la foto con la <b>tela amarilla</b>.', 'También tiene un recuadro.'),
  { t: 'El detector tomó una <b>tela</b> por un chaleco.', h: () => `Le dio a la tela ${sure(CLOTH)} de 1, y al chaleco de la puerta ${sure(VESTS)}. El número no distingue lo correcto de lo equivocado. Abre cada recuadro antes de contarlo. Donde no hay recuadro, puede haber algo de todos modos.`, at: '#dlg-view .bx', look: true },
  close,

  { ...search(SOLDIERS, 'Las palabras también encuentran momentos en una película.')[0], part: 'Encontrar un momento', enter: ready },
  search(SOLDIERS)[1],
  { t: 'Primero aparecen dos escenas con <b>soldados</b> y después el título.', h: 'El título no muestra soldados, solo palabras sobre una guerra. Lo que está escrito en una imagen también cuenta.', at: '#res-search .grid', look: true },
  { t: 'En <b>Orden</b>, elige <b>Por video, en orden temporal</b>.', at: '[data-order]', pick: 'v', done: () => K().search.byVideo },
  { t: 'Haz clic en <b>Apilar fotogramas repetidos</b>.', h: 'Una pila muestra solo una de sus imágenes. Sin la marca se ven todas.', at: () => $('#stacked').closest('label'), before: bring(() => $('#stacked').closest('label')), done: () => !$('#stacked').checked },
  { t: 'Ahora la película va de <b>principio a fin</b>.', h: 'En 0:10 hay fuego. La pila de 0:08 a 0:10 solo mostraba un campo.', at: () => tile(FILM, '0:10'), before: bring(() => tile(FILM, '0:10')), look: true },
  open(FILM, 'Haz clic en la imagen de <b>0:16</b>.', '', '0:16'),
  { t: 'Mira qué vino <b>antes y después</b>.', h: 'Humo, luego soldados, luego escombros. Una sola imagen te dice menos. Haz clic en cualquiera para ir allí.', at: '#dlg-same', look: true, free: true },
  { t: 'Haz clic en <b>Ver desde aquí</b>.', h: 'La película empieza un segundo antes. El navegador conserva solo las imágenes. Para verla otro día, vuelve a añadir la película.', at: '#dlg-watch', done: () => !$('#dlg-vid').hidden },
  { t: 'Este es el momento en la <b>propia película</b>.', h: 'Una imagen que encontró una búsqueda es un indicio. Mira la escena antes de escribir sobre ella.', at: '#dlg-vid', look: true, free: true },
  close,

  { ...show('all', 'Todas las imágenes', 'Muestra todo en el orden en que se añadió.'), part: 'Seleccionar y guardar', enter: ready },
  open(ORIGINAL, 'Haz clic en la foto del <b>hospital regional</b>.', 'Es la original de la copia en gris.'),
  { t: 'Haz clic en <b>Seleccionar</b>.', h: `Esto la pone en tu selección. La estrella de cada imagen hace lo mismo${matchMedia('(pointer: coarse)').matches ? '' : ', y también la tecla K'}.`, at: '#dlg-keep', done: () => item(ORIGINAL).pick },
  { t: `Escribe <b>${NOTE}</b> como nota.`, h: 'Di por qué la seleccionas. Más adelante no te acordarás.', at: '#dlg-note', text: NOTE, any: true },
  close,
  show('list', 'Selección'),
  { t: 'La <b>selección</b> reúne imágenes y notas.', h: '«Descargar como página» crea un archivo que se abre en cualquier navegador. Solo lleva imágenes pequeñas, así que conserva también los archivos originales.', at: '#res-list', look: true, free: true },
  { t: 'Haz clic en <b>Colección</b>.', at: '#menu summary', before: bring(() => $('#menu')), done: () => $('#menu').open },
  { t: 'Esto es para <b>toda la colección</b>.', h: 'Descárgala para seguir con ella en otra computadora, o como página con los grupos. Se queda en este navegador hasta que la borres. Hazlo si otras personas usan esta computadora.', at: '.menu', look: true, after: () => { $('#menu').open = false; } },
  ...toCase('Se ofrece tu selección, con tus notas.')
];
export const end = { t: 'Así se abre camino en un montón de imágenes.', h: 'Ahora toma imágenes tuyas. Revisa los grupos por encima, busca de más de una forma y abre cada imagen en la que quieras apoyarte.' };
