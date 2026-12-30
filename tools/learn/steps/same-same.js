// A newsreel from 1956 that comes back in three posts: compared, then checked by ear and by eye. After that two cameras at one
// event, lined up by sound and corrected by eye. These two are drawn: no free recordings of that kind were found, and in a
// drawing the right answer is known (same-same/samples/make.py). Everything else is worked out by the tool, there and then.
import { $, all, until, sleep, seen, way, put, give, file, toCase } from '../tool.js';

const NEWS = 'newsreel-1956.mp4', CAPTION = 'posted-with-caption.mp4', MIRROR = 'posted-mirrored.mp4', STREET = 'street-same-voice.mp4', NEAR = 'drawn-near.mp4', FAR = 'drawn-far.mp4', POSTS = [NEWS, CAPTION, MIRROR, STREET], CAMERAS = [NEAR, FAR];
const BEFORE = 6.03, FLASH = 6.5, WHEN = '2026-05-01 17:42:10', NOTE = 'Destello frente a las casas'; // the flash is in the pictures of both cameras at 6.5 s on the clock of the near one
const names = () => all('#facts .fname').map(e => e.textContent), has = (l) => l.every(n => names().includes(n)), shown = () => !$('#scr-work').hidden && $('#info')?.children.length > 0, plays = () => $('#playb')?.textContent === 'Pausa', quiet = () => { if (plays()) $('#playb').click(); };
const about = (name) => all('.copy, #info section > .link').find(e => $('h4, p', e)?.textContent.includes(name)), on = (name, what) => () => { const e = about(name); return e && $(what, e); }; // its card among the copies, or its line among the matches
const fact = (name, k) => all('dt', about(name)).find(d => d.textContent === k)?.nextElementSibling.textContent || '', line = (name) => $('p', about(name))?.textContent.trim() || '';
const lane = (name) => all('.lane').find(l => $('.n', l)?.textContent === name), track = (name) => () => { const l = lane(name); return l && $('.track', l); }, time = () => +$('.seek').value, spotOn = (name, t) => () => { const r = track(name)().getBoundingClientRect(); return [r.left + t / $('.seek').max * r.width, r.top + r.height / 2]; };

const ready = () => until(() => $('#go').onclick, 15000), add = async (l) => { give('#file', await Promise.all(l.map(n => file(`samples/${n}`, n, 'video/mp4')))); await until(() => has(l) && !/Calculando/.test($('#facts').textContent), 15000); };
const open = async (l) => { await ready(); await add(l); $('#go').click(); await until(shown, 40000); };
const lined = async () => { await open(CAMERAS); put('.seek', FLASH); $('[data-shift]', lane(FAR)).click(); for (let i = 0; i < 3; i++) $('[data-by="0.1"]').click(); on(FAR, '[data-mark=right]')().click(); }; // as it is after the part with the two cameras
const noted = async () => { await lined(); put('#when input', WHEN); $('#when button').click(); put('#note input', NOTE); $('#note button').click(); };
const again = (b, done) => async (own) => { do { $(b)?.click(); if (!way.quick) await sleep(420); } while (!own && !done()); }; // the same button until it is right
const groups = (skip = () => false) => ({ t: 'Haz clic en <b>Grupos</b>.', h: 'En una pantalla pequeña la lista de grupos está detrás de este botón.', at: '.side-flip', before: quiet, skip: () => !seen($('.side-flip')) || seen($('#side')) || skip(), done: () => seen($('#side')) });
const flash = () => time() > FLASH - .04, both = () => /0\.30 s/.test($('.shift')?.textContent);

export default [
  { part: 'Abrir los archivos', t: 'Haz clic en <b>Elegir archivos</b> y abre los cuatro videos.', h: 'Uno es parte de un noticiero de 1956 sobre la guerra de Argelia. Los otros tres se hicieron para este ejemplo, como hace la gente al volver a publicar un video. El ejemplo pone los archivos por ti.', at: '#pick', instead: true, before: ready, run: () => add(POSTS), done: () => has(POSTS) },
  { t: 'Cada archivo tiene una línea. Mira su <b>SHA-256</b>.', h: 'Es la huella digital de un archivo. Las cuatro son distintas, aunque algunas muestran el mismo video: un video que solo se volvió a guardar recibe una nueva. Así que las huellas no encuentran copias como estas.', at: '#facts', look: true },
  { t: 'Ahora mira <b>Escrito en el archivo</b>.', h: 'Los teléfonos suelen escribir la fecha, el dispositivo y el lugar dentro de un video. Muchos sitios web lo quitan. Aquí solo queda el programa que guardó el archivo por última vez.', at: '#facts td:nth-child(7)', look: true },
  { t: 'Haz clic en <b>Comparar estos archivos</b>.', h: 'Cada archivo se compara con todos los demás, primero por el sonido y luego por la imagen. La parte que mira imágenes se carga para esto, 10 MB, una vez. Tus videos se quedan en tu dispositivo.', at: '#go', slow: 'Comparando los archivos.', done: shown },

  { part: 'Comprobar la coincidencia', enter: () => open(POSTS), t: 'La herramienta puso los cuatro archivos en <b>un grupo</b>.', h: 'Las barras lisas son grabaciones; las rayadas, copias. Cada barra está donde el archivo cae en un reloj común. Eso es lo que encontró la herramienta. Una persona tiene que revisarlo.', at: '#lanes', look: true },
  { t: 'Una coincidencia se apoya solo en el <b>sonido</b>.', h: () => `${line(STREET)} En las pruebas, archivos sin relación llegaron como mucho a 6.1, así que estos dos sí comparten un sonido. No dice más que eso.`, at: () => about(STREET), look: true },
  { t: 'Activa el sonido y haz clic en <b>Escuchar ambos</b>.', h: 'Los dos archivos suenan a la vez, desde el momento que comparten.', at: on(STREET, '[data-both]'), done: plays },
  { t: 'Escucha y mira. ¿Es <b>un mismo suceso</b>?', h: 'En ambos habla la misma voz. Pero uno muestra soldados en un camino de montaña, y el otro una calle con autos y autobuses. Para este ejemplo se puso el sonido del noticiero sobre un video de París.', at: '#stage', look: true },
  { t: 'Haz clic en <b>Es errónea</b>.', h: 'Dos cámaras en un mismo suceso graban los mismos estallidos y gritos. Aquí las dos tienen al mismo locutor, añadido después. Una canción que mucha gente pone en sus videos tiene el mismo efecto.', at: on(STREET, '[data-mark=wrong]'), before: quiet, done: () => shown() && !lane(STREET) },
  { t: 'La calle <b>salió del grupo</b>.', h: 'Quedan una grabación y dos copias suyas. La coincidencia que rechazaste sigue en esta lista, con «Deshacer» al lado.', at: () => about(STREET), look: true },
  groups(),
  { t: 'Haz clic en <b>Sin vínculo: 1 archivo</b>.', h: 'Aquí esperan los archivos que no pertenecen a ningún grupo.', at: '[data-group=none]', done: () => !!$('form[data-hand]') },
  { t: 'Si sabes más, <b>alinea un archivo</b> a mano aquí.', h: 'Sin vínculo no significa que los archivos no tengan relación. La música alta, el silencio o un solapamiento corto pueden ocultarla. Si dos archivos muestran el mismo destello, por ejemplo, puedes empezar por ahí.', at: 'form[data-hand]', look: true },
  groups(),
  { t: 'Haz clic en <b>Grupo 1: 3 archivos</b>.', h: 'Volvemos al noticiero y sus copias.', at: '[data-group="0"]', done: () => !!$('#stage') },

  { part: 'Ver qué se cambió', enter: () => open(POSTS.slice(0, 3)), count: 'Copia 1 de 2', t: 'Esta es la primera <b>copia</b>, en números.', h: () => `Tiempo: ${fact(CAPTION, 'Tiempo')}. Imagen: queda el ${/\d+ ?%/.exec(fact(CAPTION, 'Imagen'))}. La copia además tiene menos píxeles y una tasa de datos menor, como suele pasar con los archivos después de subirlos.`, at: () => { const e = about(CAPTION); return e && $('dl', e); }, look: true },
  { count: 'Copia 1 de 2', t: 'Y aquí en <b>imágenes</b>.', h: 'En azul está la parte que muestra la copia: solo el centro, con forma de teléfono. En naranja, donde las dos difieren: encima se puso una barra roja con palabras.', at: on(CAPTION, '.pics'), look: true },
  { count: 'Copia 1 de 2', t: 'Haz clic en <b>Ver ambos</b>.', h: 'Comprueba por tu cuenta si es el mismo video de principio a fin. ¿El humo y la cámara se mueven igual?', at: on(CAPTION, '[data-both]'), done: plays },
  { count: 'Copia 1 de 2', t: 'Debajo de cada archivo está <b>su propio tiempo</b>.', h: () => `La copia empieza ${/primeros ([\d.]+ s)/.exec(fact(CAPTION, 'Tiempo'))?.[1]} después del inicio del noticiero. Si anotas lo que pasa en 0:02, di siempre en qué archivo.`, at: '#stage', look: true },
  { count: 'Copia 1 de 2', t: 'Si es el mismo video, haz clic en <b>Es correcta</b>.', h: 'Tu respuesta se guarda con el resultado. Sin ella, la herramienta dice «Aún sin confirmar».', at: on(CAPTION, '[data-mark=right]'), before: quiet },
  { count: 'Copia 2 de 2', t: 'La segunda copia está <b>en espejo</b> y va más rápido.', h: () => { const [a, n] = fact(MIRROR, 'Puntos que coinciden').split(' de '); return `Tiene otra música, así que su sonido no sirvió. La herramienta siguió cómo cambian las imágenes. Después comparó ${n} puntos en ellas, y ${a} coinciden.`; }, at: () => { const e = about(MIRROR); return e && $('dl', e); }, look: true },
  { count: 'Copia 2 de 2', t: 'Haz clic en <b>Ver ambos</b>.', h: 'En un video en espejo toda la escritura sale al revés. Aquí no hay ninguna en la imagen, así que mira otras cosas.', at: on(MIRROR, '[data-both]'), done: plays },
  { count: 'Copia 2 de 2', t: '¿Es el mismo video, <b>pero invertido</b>?', h: () => `Compara la pendiente de la colina y hacia dónde va el humo. La herramienta dice ${fact(MIRROR, 'Velocidad')}. Se hizo 1.15 veces más rápida, así que toma un número así como aproximado.`, at: '#stage', look: true },
  { count: 'Copia 2 de 2', t: 'Si es el mismo video, haz clic en <b>Es correcta</b>.', h: 'Con «Es errónea» el archivo saldría del grupo.', at: on(MIRROR, '[data-mark=right]'), before: quiet },
  { t: 'Haz clic en el <b>principio</b> de la barra de arriba.', h: 'Ahora, la pregunta de dónde viene el video. El archivo más completo todavía puede tener lo que perdieron las copias.', at: track(NEWS), spot: spotOn(NEWS, 1), run: () => put('.seek', 1), done: () => time() < 2 && !plays() },
  { t: 'Las copias perdieron el <b>título</b>.', h: '“France Digs In for Total Algerian War” (Francia se prepara para la guerra total en Argelia), de Universal-International News. Con estas palabras se puede encontrar el noticiero: se proyectó en mayo de 1956.', at: '#stage', look: true },
  { t: 'El archivo <b>más completo</b> no siempre es el original.', h: 'Este también se recortó: el noticiero completo dura 74 segundos. La herramienta compara archivos. Quién lo filmó, cuándo y quién lo publicó primero hay que averiguarlo de otras maneras.', at: () => { const e = about(CAPTION); return e && $('.card-h', e.closest('section')); }, look: true },

  { part: 'Alinear dos cámaras', enter: ready, t: 'Haz clic en <b>Archivos</b>.', h: 'La herramienta también alinea grabaciones que varias personas hicieron de un mismo suceso.', at: '#nav [data-go=files]', skip: () => !$('#scr-files').hidden, done: () => !$('#scr-files').hidden },
  { t: 'Haz clic en <b>Elegir archivos</b> y abre dos cámaras.', h: 'Estas dos son dibujadas. No había grabaciones libres de un suceso hechas por varias personas, y en un dibujo se sabe la respuesta correcta. Ambas muestran una plaza donde algo estalla dos veces.', at: '#pick', instead: true, run: () => add(CAMERAS), done: () => has(CAMERAS) },
  { t: () => `Haz clic en <b>${$('#go').textContent}</b>.`, h: () => `Aquí la herramienta busca estallidos, pasos y voces que estén en ambas.${names().length > 2 ? ' Lo que se comparó antes no se repite.' : ''}`, at: '#go', slow: 'Comparando los archivos.', done: shown },
  groups(() => !!about(FAR)),
  { t: 'Haz clic en <b>Grupo 2: 2 archivos</b>.', h: 'El noticiero es un grupo; las dos cámaras, otro.', at: '[data-group="1"]', skip: () => !!about(FAR), done: () => !!about(FAR) },
  { t: 'Las dos cámaras se <b>alinearon</b> por el sonido.', h: () => `${line(FAR)} La herramienta desliza un sonido sobre el otro hasta que coinciden.`, at: () => about(FAR), look: true },
  { t: 'Haz clic en <b>Escuchar ambos</b>.', h: 'Las cámaras miran casas distintas. Lo que comparten es el sonido. Escucha los estallidos y la campana.', at: on(FAR, '[data-both]'), done: plays },
  { t: 'Haz clic en el <b>altavoz</b> junto a drawn-near.mp4.', h: 'Ahora solo oyes la cámara lejana. El ojo de al lado oculta una imagen. Con muchos archivos ayuda escuchar uno a la vez.', at: () => { const l = lane(NEAR); return l && $('[data-ear]', l); }, done: () => $('[data-ear]', lane(NEAR)).ariaPressed !== 'true' },
  { t: 'Haz clic en <b>Pausa</b>.', h: 'Ya oíste que encaja. Ahora compruébalo también con los ojos.', at: '#playb', skip: () => !plays(), done: () => !plays() },
  { t: 'Haz clic en la barra justo antes del <b>primer estallido</b>.', h: 'Ocurre poco después de 0:06.', at: track(NEAR), spot: spotOn(NEAR, BEFORE), run: () => { quiet(); put('.seek', BEFORE); }, done: () => Math.abs(time() - BEFORE) < .02 && !plays() },
  { before: () => $('#stage').scrollIntoView(), t: 'Haz clic en <b>Cuadro ▸</b> hasta que drawn-near.mp4 muestre un destello.', h: 'Cada clic avanza una imagen. Un destello puede ser tan corto que solo se ve así. Mira las dos cámaras.', at: '[data-act=on]', many: true, run: again('[data-act=on]', flash), done: flash },
  { t: 'El destello apareció <b>primero en la cámara lejana</b> y luego en la cercana.', h: 'Fue un solo destello, así que no están del todo sincronizadas. La luz llega al instante, pero el sonido necesita unos 0.3 s para 100 m. Una cámara más lejana oye el estallido tarde, y la coincidencia por sonido se desvía esa cantidad.', at: '#stage', look: true },
  { t: 'Haz clic en las <b>flechas</b> junto a drawn-far.mp4.', h: 'Con ellas desplazas un archivo a mano.', at: () => { const l = lane(FAR); return l && $('[data-shift]', l); }, done: () => !!$('.shift') },
  { t: 'Haz clic en <b>+0.1 s</b> hasta que ambas muestren el destello.', h: 'Los demás archivos se quedan como están. «+1 cuadro» es para el último ajuste.', at: '[data-by="0.1"]', many: true, run: again('[data-by="0.1"]', both), done: both },
  { t: 'Ahora <b>las dos</b> muestran el destello.', h: 'Desplazada 0.30 s. Eso también dice algo sobre el lugar: la cámara lejana estaba unos 100 m más lejos del estallido que la cercana.', at: '#stage', look: true },
  { t: 'Haz clic en <b>Es correcta</b>.', h: 'Oíste los mismos sonidos y viste el mismo destello.', at: on(FAR, '[data-mark=right]'), before: quiet },

  { part: 'Anotar el momento', enter: lined, t: `Escribe <b>${WHEN}</b>.`, h: '¿Sabes cuándo ocurrió un momento? Un reloj en la imagen, un mensaje o una llamada pueden decirlo. Entonces cada archivo recibe horas reales. Esta es inventada, como la plaza.', at: '#when input', text: WHEN },
  { t: 'Haz clic en <b>Fijar</b>.', at: '#when button', done: () => !!$('#real').textContent },
  { t: 'Debajo de las barras ahora hay <b>horas reales</b>.', h: 'Solo son tan buenas como el reloj del que salen. Anota cuál fue.', at: '#lanes', look: true },
  { t: `Escribe lo que pasa aquí: <b>${NOTE}</b>.`, h: 'Solo lo que se ve o se oye, no lo que podría significar.', at: '#note input', text: NOTE, any: true },
  { t: 'Haz clic en <b>Añadir momento</b>.', at: '#note button', done: () => !!$('[data-moment]') },
  { t: 'El momento tiene su lugar en <b>cada archivo</b>.', h: () => `${$('#moments .hint')?.textContent}. Las líneas de puntos lo marcan en las barras. Un clic en su hora te lleva de vuelta.`, at: '#moments', look: true },

  { part: 'Guardarlo', enter: noted, t: 'Este botón crea una <b>hoja de imágenes</b>.', h: 'Muestra cada archivo en este momento, cada uno con su nombre, su propio tiempo y su huella digital. Eso es útil en un informe.', at: '[data-act=sheet]', look: true, free: true },
  groups(),
  { t: 'Este guarda <b>la tabla</b>.', h: 'Tiene una línea por cada archivo: huella, grupo, inicio, qué muestra una copia del archivo más completo y si una persona dijo que la coincidencia es correcta.', at: '[data-act=csv]', look: true, free: true },
  ...toCase('La herramienta ofrece lo que muestra el grupo abierto: aquí el momento y la coincidencia. Para las dos copias, abre primero el Grupo 1.')
];
export const end = { t: 'Así se comparan archivos.', h: 'Ahora toma los tuyos: un video de varios sitios web, o varios videos de un mismo suceso. Escucha y mira antes de aceptar una coincidencia, y anota lo que hiciste.' };
