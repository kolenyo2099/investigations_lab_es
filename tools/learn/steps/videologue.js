// One camera films the same car park three times within five minutes: which cars leave? First one film, in which everybody can
// count, to find the right setting. Then the other two, one car followed through all three, and proof of what is gone. What the
// models said about these films is brought along (videologue/samples/answers.json). The tool does everything else there and then.
import { win, $, until, sleep, seen, way, put, give, drag, file, toCase } from '../tool.js';

const [F1, F2, F3] = [1, 2, 3].map(n => `car-park-${n}.mp4`), LOW = .25, GONE = [345, 100, 475, 360]; // the place by the lift in film 3, as in tests/record.cjs
const LEAVING = 'Auto azul, saliendo', EMPTY = 'Lugar vacío junto al ascensor', SILVER = 'Auto plateado claro', LEFT = 'Autos que se fueron', WHY = 'Mismo lugar en los videos 1 y 2. En el video 3 ese lugar está vacío, y está circulando un auto del mismo color y forma.', NOTE = 'Vacío durante todo el video. El auto rojo oscuro estaba aquí en los videos 1 y 2.';
const things = () => win.kitLearn?.all() || [], shown = (s) => $(s) && !$(s).hidden;
const at = (film, x, y, t) => () => things().find(k => k.film === film && !k.hand && k.seen.some(s => s.t0 <= t && t <= s.t1 && s.box[0] < x && x < s.box[2] && s.box[1] < y && y < s.box[3])); // what the tool found at this place and time
const BLUE = at(F1, 692, 165, 1), SILVER1 = at(F1, 896, 150, 1), SILVER2 = at(F2, 896, 150, 1), SILVER3 = at(F3, 565, 316, 6.5), RED2 = at(F2, 413, 287, 1), BLUE2 = at(F2, 1199, 380, 0), WALKER = [at(F2, 1199, 280, 1), at(F2, 1162, 265, 2)], PLACE = () => things().find(k => k.hand && k.film === F3);
const tile = (k, what) => () => { const e = k(); return e && $(`#t-grid [data-id="${e.id}"] ${what}`); }, pic = (k) => tile(k, '.im'), tick = (k) => tile(k, '.tick'), open = (title) => () => $('#dlg').open && !!$('#d-view') && (!title || $('#dlg-t').textContent === title);
const video = (name) => [...$('#f-video').options].find(o => o.textContent === name)?.value, spot = (x, y) => () => { const r = $('#mark-draw').getBoundingClientRect(); return [r.left + x / 1280 * r.width, r.top + y / 720 * r.height]; };
const megabytes = () => /(\d+) MB/.exec($('#dl-note')?.textContent)?.[1] || 150;

// How the tool gets to where a part begins
const ready = () => until(() => win.kitLearn), low = (v) => { $('#look [name=faces]').checked = false; put('#look [name=min]', v); }, answer = (ask, value, button) => { const own = win[ask]; win[ask] = () => value; $(button).click(); win[ask] = own; }; // the browser's own windows cannot be shown in a step, so the example answers this one question
const read = async (films) => { give('#file', await Promise.all(films.map(n => file(`samples/${n}`, n, 'video/mp4')))); await until(() => shown('#scr-review'), 60000); }, list = () => $('#rev-go').click();
const calm = async () => { await sleep(80); win.document.activeElement?.blur(); }; // the tool marks what has the focus, which somebody who clicks would not see
const fresh = async () => { await ready(); answer('confirm', true, '#wipe'); await until(() => shown('#scr-import') && !things().length, 5000); };
const first = async (v) => { await fresh(); low(v); await read([F1]); list(); }, cars = () => { if (seen($('.side-flip')) && !seen($('#side'))) $('.side-flip').click(); const i = $('#f-labels input[value=person]'); if (i?.checked) i.click(); return calm(); }; // as the parts before leave it
const all3 = async () => { await fresh(); low(LOW); await read([F1, F2, F3]); list(); await cars(); };
const right = (k) => { pic(k)().click(); $('[data-d=confirmed]').click(); }, checked = async () => { await all3(); right(BLUE2); put('#d-own', LEAVING); $('#d-own').dispatchEvent(new win.Event('change', { bubbles: true })); $('#dlg [data-close]').click(); await calm(); };
const toStart = async () => { put('#mark-at', 0); await until(() => { const v = $('#mark-view video'); return v?.readyState >= 2 && !v.seeking && v.currentTime < .01; }, 8000); };
const documented = async () => { await checked(); right(RED2); $('#dlg [data-close]').click(); $('#t-mark').click(); put('#mark-f [name=video]', video(F3)); await until(() => $('#mark-view video')?.readyState >= 2, 8000); await toStart(); await drag(spot(...GONE)(), spot(...GONE.slice(2)), $('#mark-draw')); put('#mark-f [name=label]', EMPTY); $('#mark-save').click(); await until(PLACE, 20000); $('#mark [data-close]').click(); await calm(); };

const LIST = () => $(seen($('.side-flip')) ? '#t-grid' : '#t-head'); // on a phone the pictures are not on the same screen as the line above them
const filters = (skip = () => false) => ({ t: 'Haz clic en <b>Filtros y opciones</b>.', h: 'En una pantalla pequeña los ajustes están detrás de este botón.', at: '.side-flip', skip: () => !seen($('.side-flip')) || seen($('#side')) || skip(), done: () => seen($('#side')) });
const whole = (name) => name.replaceAll('-', '‑') /* a file name on one line */, film = (name, h, more) => Object.defineProperty({ t: `En «Video», elige <b>${whole(name)}</b>.`, h, at: '#f-video', ...more }, 'pick', { get: () => /^Todos/.test(name) ? '' : video(name) }), view = (name, id, h) => ({ t: `Haz clic en <b>${name}</b>.`, h, at: `#views [data-view=${id}]`, done: () => $(`#views [data-view=${id}]`).ariaPressed === 'true' });
const found = (h) => ({ t: 'Haz clic en <b>Ver lo encontrado</b>.', h, at: '#rev-go', done: () => shown('#scr-work') }), choose = (k, count, h) => ({ count, t: 'Marca <b>esta imagen</b>.', h, at: tick(k), done: () => $('input', tick(k)()).checked });

export default [
  { part: 'Probar con un video', enter: fresh, t: 'Haz clic en <b>Cambiar lo que busca</b>.', h: 'Tres videos cortos muestran el mismo estacionamiento en un lapso de cinco minutos. ¿Qué autos se van? La herramienta hace una lista de lo que hay en un video. Primero elige qué debe estar en la lista.', at: '#look-go' },
  { t: 'Desmarca <b>Rostros</b>.', h: 'La pregunta es sobre autos y sobre personas cerca de ellos. Lo que no necesitas alarga la lista. Puedes volver a buscar otra cosa más tarde.', at: () => $('#look [name=faces]').closest('label'), done: () => !$('#look [name=faces]').checked },
  { t: 'También sirven tus propias palabras: <b>Algo que describas</b>.', h: 'Para lo que no está en estas listas, puedes escribir hasta cinco descripciones cortas en inglés, como “watchtower” (torre de vigilancia) o “yellow bus” (autobús amarillo). Eso requiere un modelo más, y cada descripción hace más lenta la búsqueda.', at: () => $('#look [name=described]').closest('label'), look: true },
  { t: 'Deja desactivado <b>armas y víctimas</b>, salvo que lo necesites.', h: 'Estos dos se equivocan a menudo, y nadie los ha probado con material de investigaciones. Lo que encuentran queda marcado como pista hasta que una persona lo revise.', at: '.leads', look: true },
  { t: 'Haz clic en <b>Elegir videos</b> y abre el primer video.', h: () => `Empieza con un video en el que puedas contar tú los autos. La herramienta descargaría ahora sus modelos, de unos ${megabytes()} MB, una vez. El ejemplo trae lo que el más grande dijo sobre estos videos, así que no se descarga nada.`, at: '#pick', instead: true, run: () => read([F1]), slow: 'Leyendo el video.', done: () => shown('#scr-review') },
  { t: () => `<b>${$('#rev h2').textContent}.</b>`, h: 'La herramienta miró una imagen cada medio segundo. Lo que dure menos puede perderse. Lee también la nota de abajo: aunque algo no esté en la lista, puede estar en el video.', at: '#rev', look: true },
  found('Se abre la lista.'),

  { part: 'Encontrar lo que se le escapó', enter: () => first(.4), t: 'Haz clic en la imagen del <b>auto azul</b>.', h: 'Cada imagen es una cosa del video. Debajo ves cómo la llama la herramienta, el momento en el video y el archivo. “SUV” es la palabra para un auto alto.', at: pic(BLUE), done: open() },
  { t: 'Cuenta los autos. A la herramienta <b>se le escaparon tres</b>.', h: () => `Aquí hay diez autos, pero solo ${things().length} están en la lista. Faltan los oscuros: el del borde izquierdo, el rojo oscuro junto al ascensor naranja y el de la derecha del ascensor.`, at: '#d-view', look: true },
  { t: 'Cada hallazgo tiene una <b>puntuación</b>.', h: 'Indica en qué suposiciones confía más el modelo. No es una probabilidad. Todo lo que estaba por debajo de 0.40 se dejó fuera. Quizá los autos oscuros quedaron justo debajo. Puedes probarlo.', at: () => [...$('#dlg-b').querySelectorAll('dt')].find(d => d.textContent === 'Puntuación')?.nextElementSibling, look: true },
  { t: 'Haz clic en <b>Cerrar</b>.', at: '#dlg [data-close]', done: () => !$('#dlg').open },
  filters(),
  { t: 'Haz clic en <b>Videos y almacenamiento</b>.', h: 'Aquí está cada video que se leyó y lo que la herramienta buscó en él.', at: '#side .fsec summary', done: () => $('#side .fsec').open },
  { t: 'Haz clic en <b>Buscar otra vez</b>.', h: 'Lo que revisaste, nombraste o reuniste queda como está.', at: '#vids [data-again]', done: () => shown('#again') },
  { t: 'Haz clic en <b>Cómo se leen los videos</b>.', at: '#look .fmt-d summary', done: () => $('#look .fmt-d').open },
  { t: 'Pon <b>Puntuación mínima</b> en 0.25.', h: 'Haz clic en el punto de la línea. Un número más bajo conserva más suposiciones, y más equivocadas.', at: '#look [name=min]', spot: () => { const r = $('#look [name=min]').getBoundingClientRect(); return [r.left + 8 + (LOW - .2) / .7 * (r.width - 16), r.top + r.height / 2]; }, run: () => put('#look [name=min]', LOW), done: () => +$('#look [name=min]').value === LOW },
  { t: 'Haz clic en <b>Buscar con estas opciones</b>.', at: '#again-go', slow: 'Buscando de nuevo en el video.', done: () => shown('#scr-review') },
  found(() => `${/dio (\d+) cosas? nuevas?/.exec($('#rev .checks').textContent)?.[1]} cosas nuevas. Las otras ya estaban y no se repiten en la lista.`),
  { t: 'Ahora <b>los diez autos</b> están en la lista.', h: 'Así que 0.25 está bien para esta cámara y esta luz. En otro lugar puede que no. Prueba tus ajustes con un video del que sepas la respuesta y después consérvalos para los demás.', at: LIST, look: true },

  { part: 'Añadir los otros videos', enter: () => first(LOW), t: 'Haz clic en <b>Añadir videos</b>.', at: '#hdr-add', done: () => shown('#scr-import') },
  { t: 'Haz clic en <b>Elegir videos</b> y abre los otros dos.', h: 'El segundo video empieza unos tres minutos después del primero. El tercero empieza cerca de un minuto y medio después de ese. Tus opciones no han cambiado.', at: '#pick', instead: true, run: () => read([F2, F3]), slow: 'Leyendo los videos.', done: () => shown('#scr-review') },
  found(() => { const [a, b] = [...$('#rev .checks').textContent.matchAll(/dio (\d+)/g)].map(m => m[1]); return `El video 2 dio ${a} cosas y el video 3 dio ${b}. ¿Por qué tantas en el video 2? Mira a las personas.`; }),
  { count: 'Imagen 1 de 2', t: 'Una persona, <b>muchas entradas</b>. Marca esta.', h: 'Esta persona cruza el estacionamiento. De una imagen a la siguiente se mueve tanto que la herramienta la toma por alguien nuevo. Así que nunca cuentes entradas para contar personas.', at: tick(WALKER[0]), done: () => $('input', tick(WALKER[0])()).checked },
  { count: 'Imagen 2 de 2', t: 'Marca a la misma persona <b>aquí</b>.', h: 'Mira la gorra, el abrigo y hacia dónde va.', at: tick(WALKER[1]), done: () => $('input', tick(WALKER[1])()).checked },
  { t: 'Haz clic en <b>Fusionar en una entrada</b>.', h: 'Tu navegador pregunta si estás segura o seguro. El ejemplo dice que sí. Si fusionaste dos personas distintas, abre la entrada y vuelve a separar una.', at: '#picked [data-act=merge]', instead: true, run: () => answer('confirm', true, '#picked [data-act=merge]'), done: () => /Fusionado/.test($('#picked').textContent) },
  filters(),
  { t: 'Desmarca <b>persona</b>.', h: 'La pregunta es sobre autos. Lo que ocultes aquí se queda en el catálogo.', at: () => $('#f-labels input[value=person]')?.closest('label'), done: () => $('#f-labels input[value=person]')?.checked === false },
  film(F3, 'Ahora ves solo lo que hay en el último video.'),
  { t: () => `Quedan <b>${$('#t-grid').children.length} autos</b>. En el video 1 había diez.`, h: 'Faltan el auto azul, el rojo oscuro y el oscuro que estaba en el borde izquierdo. Eso es lo que dice la lista. Las partes siguientes lo comprueban en los videos.', at: LIST, look: true },

  film(F2, '¿Adónde fue el auto azul?', { part: 'Ver salir un auto', enter: all3 }),
  { t: 'Haz clic en la imagen del <b>auto azul</b>.', h: 'Dejó su lugar y ahora está en el borde derecho.', at: pic(BLUE2), done: open() },
  { t: 'Haz clic en <b>Ver este momento en el video</b>.', at: '[data-d=play]', done: () => $('#d-view video')?.readyState >= 2 },
  { t: 'El auto azul <b>sale</b> de la imagen.', h: 'Una lista dice que algo está ahí. Lo que pasa solo lo ves en el video. Los momentos se cuentan desde el inicio de un archivo, así que anota siempre qué archivo.', at: '#d-view', look: true, free: true },
  { t: 'Haz clic en <b>La etiqueta es correcta</b>.', h: 'Es un auto. Desde ahora la entrada dice que una persona lo revisó, también en todo lo que exportes. Para varios a la vez, márcalos en la lista y haz clic en <b>Marcar como correcta</b>.', at: '[data-d=confirmed]', done: () => $('[data-d=confirmed]').ariaPressed === 'true' },
  { t: `Escribe <b>${LEAVING}</b>.`, h: 'Tu propia etiqueta reemplaza la palabra de la herramienta. Úsala cuando esa palabra esté mal o diga muy poco.', at: '#d-own', text: LEAVING, any: true },
  { t: 'Haz clic en <b>Cerrar</b>.', at: '#dlg [data-close]', done: () => !$('#dlg').open },

  film('Todos (3 videos)', 'Ahora un auto a través de los tres videos.', { part: 'Seguir un auto', enter: checked, skip: () => $('#f-video').value === '' }),
  { t: 'Haz clic en la imagen de <b>este auto plateado</b>.', h: 'En el video 1 está entre otros dos autos plateados.', at: pic(SILVER1), done: open() },
  { t: 'Haz clic en <b>Buscar cosas parecidas</b>.', h: 'La herramienta compara esta imagen con todas las demás del catálogo.', at: '[data-d=like]', done: () => !!$('#unlike') },
  { t: 'Las más parecidas van primero. <b>¿Son correctas?</b>', h: 'Primero aparece el propio auto, luego el del mismo lugar en el video 2. Las tres siguientes muestran el auto de al lado, uno distinto. Solo después viene el auto que circula en el video 3.', at: LIST, look: true },
  choose(SILVER1, 'Imagen 1 de 3', 'Tú dices qué imágenes muestran el mismo auto. La herramienta solo las ordena.'),
  choose(SILVER2, 'Imagen 2 de 3', 'El mismo auto en el mismo lugar, tres minutos después.'),
  choose(SILVER3, 'Imagen 3 de 3', 'En el video 3 el lugar de este auto está vacío. El que circula aquí tiene el mismo color y la misma forma. Así que lo más probable es que sea el mismo, aunque otros autos quedaran antes en la lista.'),
  { t: 'Haz clic en <b>Mismo sujeto</b>.', h: `Un sujeto es una persona o una cosa que sigues a través de tus videos. Tu navegador pide un nombre. El ejemplo escribe “${SILVER}”.`, at: '#picked [data-act=subject]', instead: true, run: () => answer('prompt', SILVER, '#picked [data-act=subject]'), done: () => /Ahora forma parte/.test($('#picked').textContent) },
  view('Sujetos', 'subjects', 'Aquí está todo lo que sabes sobre él.'),
  { t: 'Escribe <b>por qué</b> es el mismo auto.', h: 'Otras personas tienen que poder seguirte. También podrías escribir lo que habla en contra: aquí no se puede leer ninguna placa.', at: '#s-about', text: WHY, any: true },
  { t: 'Las barras muestran <b>dónde aparece</b>.', h: 'Tres videos, tres barras. Un clic en una barra abre ese momento. Un hueco solo significa que nadie lo ha encontrado ahí, no que el auto no estuviera. <b>Buscar más parecidas</b> sigue buscando.', at: () => $('.lane')?.closest('.card'), look: true, free: true },

  { part: 'Mostrar lo que ya no está', enter: checked, ...view('Cosas encontradas', 'things', 'Ahora, el auto rojo oscuro.'), before: () => { if ($('#dlg').open) $('#dlg [data-close]').click(); }, skip: () => $('#views [data-view=things]').ariaPressed === 'true' },
  { t: 'Haz clic en la imagen del <b>auto rojo oscuro</b>.', h: 'En el video 2 sigue frente al ascensor naranja. Para el video 3 la lista no tiene entrada.', at: pic(RED2), done: open() },
  { t: 'La herramienta <b>perdió este auto</b> por un rato.', h: 'Se vio, luego no, luego se vio otra vez. Pero está quieto durante todo el video. Así que una entrada ausente no prueba nada, tampoco en el video 3. Tienes que mirar tú el video.', at: '#dlg .seen', look: true },
  { t: 'Haz clic en <b>La etiqueta es correcta</b>.', h: 'Es un SUV, y tú ya lo miraste. La hoja de contactos lo dirá.', at: '[data-d=confirmed]', done: () => $('[data-d=confirmed]').ariaPressed === 'true' },
  { t: 'Haz clic en <b>Cerrar</b>.', at: '#dlg [data-close]', done: () => !$('#dlg').open },
  { t: 'Haz clic en <b>Añadir algo que se le escapó</b>.', h: 'Aquí puedes mirar un video y añadir lo que sea importante. No necesitas ningún modelo para eso.', at: '#t-mark', done: () => $('#mark').open },
  { t: `En «Video», elige <b>${whole(F3)}</b>.`, h: 'Este es el último video.', at: '#mark-f [name=video]', get pick() { return video(F3); } },
  { t: 'El lugar frente al ascensor naranja está <b>vacío</b>.', h: '¿Se queda así? Mueve la línea bajo el video, o haz clic en Reproducir.', at: '#mark-draw', also: ['#mark-play'], look: true, free: true },
  { t: 'Dibuja un recuadro alrededor del <b>lugar vacío</b>.', h: 'Mantén pulsado y arrastra de un anillo al otro. El ascensor tiene que quedar dentro, para que todos puedan volver a encontrar el lugar.', at: '#mark-draw', before: toStart, spot: spot(...GONE), to: spot(...GONE.slice(2)), run: () => drag(spot(...GONE)(), spot(...GONE.slice(2)), $('#mark-draw')), done: () => !$('#mark-save').disabled },
  { t: `Escribe <b>${EMPTY}</b>.`, h: 'Di lo que se ve, no lo que crees que pasó.', at: '#mark-f [name=label]', text: EMPTY, any: true },
  { t: 'Haz clic en <b>Añadir al catálogo</b>.', h: 'Pasa a ser una entrada como las demás, marcada como añadida a mano. Con «Visible hasta aquí» también podrías registrar cuánto tiempo sigue así.', at: '#mark-save', slow: 'Guardando.', done: () => /ya está en tu catálogo/.test($('#mark-msg').textContent) },
  { t: 'Haz clic en <b>Cerrar</b>.', at: '#mark [data-close]', done: () => !$('#mark').open },

  { part: 'Reunir y guardar', enter: documented, ...choose(RED2, 'Imagen 1 de 3', 'Una colección reúne lo que importa para una pregunta. La primera imagen: el auto rojo oscuro, todavía ahí en el video 2.') },
  choose(BLUE2, 'Imagen 2 de 3', 'El auto azul, saliendo.'),
  choose(PLACE, 'Imagen 3 de 3', 'El lugar vacío en el video 3.'),
  { t: 'Haz clic en <b>Añadir a la colección</b>.', h: `Tu navegador pide un nombre. El ejemplo escribe “${LEFT}”.`, at: '#picked [data-act=add]', instead: true, run: () => answer('prompt', LEFT, '#picked [data-act=add]'), done: () => /Añadido a/.test($('#picked').textContent) },
  view('Colecciones', 'collections', ''),
  { t: 'Escribe una <b>nota</b> sobre el lugar vacío.', h: '¿Qué comprobaste y cómo? Con «Antes» y «Después» cambias el orden.', at: () => [...$('#cview').querySelectorAll('.tile')].find(e => e.dataset.id === PLACE()?.id)?.querySelector('textarea'), text: NOTE, any: true },
  { t: 'Haz clic en <b>Crear hoja de contactos</b>.', h: 'Una página para imprimir o enviar, con todas las imágenes de la colección.', at: '[data-c-act=sheet]', done: () => $('#sheet').open },
  { t: 'En «Imágenes», elige <b>El fotograma entero, con la cosa recuadrada</b>.', h: 'Un auto solo podría estar en cualquier parte. La imagen entera muestra dónde.', at: '#sheet-f [name=pic]', pick: 'frame' },
  { t: 'En «Imágenes por fila», elige <b>2</b>.', h: 'Con pocas imágenes hay espacio para hacerlas grandes.', at: '#sheet-f [name=cols]', pick: '2' },
  { t: 'Cada imagen tiene su <b>archivo, momento y revisión</b>.', h: 'Debajo está tu nota. «Descargar imágenes» guarda la página como imagen; «Descargar página para imprimir», como archivo para la impresora. Ahora no necesitas guardar nada.', at: '#sheet-prev', also: ['#sheet-f'], look: true, free: true },
  { t: 'Haz clic en <b>Cerrar</b>.', at: '#sheet [data-close]', done: () => !$('#sheet').open },
  { t: 'Llévate el resto <b>contigo</b>.', h: '«Descargar imágenes y tabla» guarda cada imagen, con archivo, momento y nota en una tabla. «Descargar archivo de colección» es para quien siga trabajando en Videologue. Hasta que lo elimines, el catálogo se queda en este navegador.', at: '#cview .side-acts', look: true, free: true },
  ...toCase('Las imágenes de esta colección están marcadas, con tus notas.')
];
export const end = { t: 'Sabes qué autos se fueron, y puedes demostrarlo.', h: 'El azul y el rojo oscuro están revisados. El auto oscuro del borde izquierdo sigue pendiente: haz lo mismo con él. Después prueba con videos tuyos, primero uno y luego una carpeta entera.' };
