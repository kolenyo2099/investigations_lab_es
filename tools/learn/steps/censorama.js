// A newsreel from 1956 about the war in Algeria. Nobody is hurt in it, so it shows both sides of the tool: who stays visible, and what is
// covered by mistake. What the models found in this film was saved once and comes with the example (censorama/example.js).
import { $, all, win, until, sleep, seen, put, give, file, toCase } from '../tool.js';

const FILM = 'newsreel-1956.mp4', SMOKE = 16.34, FIRE = 12.02, DEBRIS = 20.02; // in the middle of a picture, there are 25 a second
const NOTE1 = 'Cuatro soldados caminan entre el humo. Nadie está herido.', NOTE2 = 'Fuego y humo en un campo. Sin personas.';
const video = () => $('#src'), ready = () => win.kitLearn?.ready(), number = () => +($('#headline b')?.textContent || 0), notes = () => all('#notes li'), phone = () => seen($('.side-flip')), box = (id) => () => $(id).closest('label');
const stop = () => { if ($('#play').textContent === 'Pausar') $('#play').click(); };
const go = async (t) => { stop(); if (Math.abs(video().currentTime - t) > .001) put('#seek', t); await sleep(60); await until(ready, 20000); }, at = (t) => () => Math.abs(video().currentTime - t) < .02 && ready();
const pick = (s) => { const e = $(s); if (!e.checked) e.click(); }, tick = (s, on) => { if ($(s).checked !== on) $(s).click(); };
const along = (id, v) => () => { const e = $(id), r = e.getBoundingClientRect(); return [r.left + 8 + (r.width - 16) * (v - e.min) / (e.max - e.min), r.top + r.height / 2]; }; // the place of a value on a slider
const film = () => $('.stage').scrollIntoView({ block: 'center' }), STAND = '#poses input[value=standing]', CLEAR = '#care input[value=lighter]', CAREFUL = '#care input[value=careful]', MOST = '#who input[value=most]';

const all87 = () => $('#prog').value === 1 && !$('#watchBtn').disabled;
const add = async () => { give('#file', await file(`../same-same/samples/${FILM}`, FILM, 'video/mp4')); await until(() => !$('#scr-check').hidden, 8000); };
const opened = async () => { await until(() => win.kitLearn); await add(); await until(all87, 60000); $('#watchBtn').click(); await until(ready, 30000); }; // the parts begin as the ones before leave the tool
const calm = async () => { await opened(); tick('#mute', true); tick('#blurAll', false); await go(SMOKE); };
const everyone = async () => { await calm(); $('#changeWho').click(); pick(MOST); await sleep(100); await until(all87, 60000); $('#watchBtn').click(); await until(ready, 30000); };
const note = async (t, text) => { await go(t); put('#noteText', text); $('#noteForm button').click(); }, noted = async () => { await calm(); await note(FIRE, NOTE2); await note(SMOKE, NOTE1); };
const panel = (open) => ({ t: `Haz clic en <b>${open ? 'Ajustes de visualización' : 'Ocultar ajustes de visualización'}</b>.`, h: open ? 'En una pantalla pequeña, los ajustes están detrás de este botón.' : 'Luego vuelves a ver la imagen.', at: '.side-flip', skip: () => !phone() || seen($('.side')) === open, done: () => seen($('.side')) === open });

export default [
  { part: 'Abrir la película', t: 'Primero lee lo que la herramienta <b>no puede hacer</b>.', h: 'Puede pasar por alto a alguien herido, y no busca sangre ni lesiones por sí solas. Así que ves menos, pero no nada.', at: '.imp-side .note', look: true },
  { t: 'Haz clic en <b>Elegir un video</b>.', h: 'El ejemplo abre parte de un noticiero de 1956 sobre la guerra de Argelia, de 21 segundos. Muestra soldados en un camino, fuego, humo y escombros. Nadie resulta herido.', at: '#pick', instead: true, before: () => until(() => win.kitLearn), run: add, done: () => !$('#scr-check').hidden },
  { t: 'La herramienta recorre <b>toda la película</b> antes de que la veas.', h: 'Con un video tuyo, esto requiere Chrome o Edge en una computadora y unos 260 MB de modelos, que se cargan una vez. Un minuto de película puede tardar un minuto o más. En este ejemplo, lo que encontraron los modelos ya está ahí.', at: '#checks', look: true },
  { t: 'Aquí eliges <b>a quién se cubre</b>.', h: 'Al principio son solo las personas que parecen heridas o muertas. Las demás quedan visibles, para que puedas seguir lo que ocurre. Empezamos así.', at: '#who', look: true },
  { before: () => until(all87, 60000), t: 'Haz clic en <b>Empezar a mirar</b>.', at: '#watchBtn', done: () => !$('#scr-work').hidden },

  { part: 'Primero mirarla difuminada', enter: opened, before: () => until(ready, 20000), t: 'La película se abre <b>difuminada</b>.', h: 'Ves lo que ocurre, pero sin detalles. El difuminado también oculta a alguien que los modelos hayan pasado por alto. Déjalo hasta que sepas qué viene.', at: '.stage', look: true },
  panel(true),
  { t: 'Haz clic en <b>Silenciar el sonido</b>.', h: 'Los sonidos pueden ser más difíciles de soportar que las imágenes. Empieza sin ellos. En esta película oirías a un locutor.', at: box('#mute'), done: () => $('#mute').checked },
  { t: 'Mira también <b>Ver en escala de grises</b>.', h: 'Quita los colores, también el rojo de la sangre. Esta película no tiene, así que aquí no cambia nada.', at: box('#gray'), look: true, free: true },
  panel(false),
  { t: 'Haz clic en <b>Reproducir</b>.', h: 'Mira toda la película una vez así. Dura 21 segundos.', at: '#play', done: () => !video().paused || video().ended },
  { t: '¿Cuándo ves <b>personas</b> y cuándo <b>fuego o humo</b>?', h: 'Recuerda los momentos que quieres mirar de cerca. Puedes detenerte con Pausar cuando quieras.', at: '.stage', also: ['#play', '#seek'], look: true, free: true },
  { t: 'Haz clic en la línea en <b>0:16</b>.', h: 'Así saltas a un momento. Aquí hay personas que atraviesan el humo.', at: '#seek', before: () => { stop(); film(); }, spot: along('#seek', SMOKE), run: () => go(SMOKE), done: at(SMOKE) },
  panel(true),
  { t: 'Quita la marca de <b>Difuminar toda la imagen</b>.', h: 'Ahora ya sabes qué viene. Quita el difuminado solo donde necesites ver más. La tecla B hace lo mismo.', at: box('#blurAll'), done: () => !$('#blurAll').checked && ready() },
  panel(false),
  { t: 'Los soldados <b>no están cubiertos</b>.', h: 'Los modelos no vieron aquí a nadie herido, y es correcto. Ves por dónde caminan y qué llevan. Sus caras también se ven, así que esto no sirve para anonimizar a nadie.', at: '.stage', look: true },

  { part: 'Ver dónde se equivoca', enter: calm, before: async () => { await go(FIRE); film(); }, t: 'Aquí cubre <b>fuego</b>. No hay nadie en esta imagen.', h: 'El ajuste precavido cubre todo lo que pudiera ser alguien herido. Se equivoca con bastante frecuencia: en unas dos de cada cinco imágenes de prueba sin nadie herido, cubrió algo.', at: '.stage', look: true },
  panel(true),
  { t: 'Haz clic en <b>Cubrir solo a quienes claramente parezcan heridos</b>.', at: () => $(CLEAR).closest('label'), done: () => $(CLEAR).checked && ready() },
  panel(false),
  { before: () => until(ready, 20000), t: 'La cobertura <b>desapareció</b>.', h: 'Ahora ves más, pero tiene un precio. En las pruebas, este ajuste cubrió a 122 de 135 personas heridas; el precavido, a 127.', at: '.stage', look: true },
  panel(true),
  { t: 'Vuelve a <b>Cubrir a cualquiera que pueda estar herido</b>.', h: 'Empieza con este cada película que no conozcas.', at: () => $(CAREFUL).closest('label'), done: () => $(CAREFUL).checked && ready() },

  { part: 'Cubrir a todos', enter: calm, t: 'También puedes cubrir a <b>todas las personas</b>. Abre los ajustes para eso.', h: 'Hazlo cuando pasar por alto a alguien te haga daño, o cuando no puedas saber qué hay en la película.', at: () => phone() && !seen($('.side')) ? $('.side-flip') : $('#changeWho'), look: true },
  panel(true),
  { t: 'Haz clic en <b>Cambiar a quién se cubre</b>.', at: '#changeWho', done: () => !$('#scr-check').hidden },
  { t: 'Haz clic en <b>A todos, salvo en algunas posturas</b>.', h: 'La herramienta recorre la película de nuevo, porque ahora busca a todas las personas.', at: () => $(MOST).closest('label'), done: () => $(MOST).checked },
  { before: () => until(all87, 60000), t: 'Haz clic en <b>Empezar a mirar</b>.', at: '#watchBtn', done: () => !$('#scr-work').hidden },
  { before: async () => { await go(SMOKE); film(); }, t: 'Los soldados <b>siguen visibles</b>.', h: 'Al principio quedan fuera las personas de pie y caminando, si los modelos están muy seguros de ello. Eso se puede cambiar.', at: '.stage', look: true },
  panel(true),
  { t: 'Marca <b>De pie o caminando</b>.', at: () => $(STAND).closest('label'), done: () => $(STAND).checked && ready() },
  panel(false),
  { before: () => until(ready, 20000), t: 'Ahora están <b>cubiertos</b>.', h: () => `Las coberturas siguen la silueta de las personas. La herramienta cuenta ${number()}, pero tómalo como una guía aproximada: puede contar a alguien dos veces o pasar a alguien por alto.`, at: '.stage', look: true },
  { before: async () => { await go(DEBRIS); film(); }, t: 'Y aquí cubre <b>escombros</b>.', h: 'Tampoco hay nadie en esta imagen. Esta forma de cubrir es la más segura, y oculta más cosas que no son personas.', at: '.stage', look: true },

  { part: 'Escribir notas', enter: calm, before: async () => { await go(SMOKE); }, t: `Escribe lo que pasa aquí: <b>${NOTE1}</b>`, h: 'Con notas, otra persona sabe qué viene o no necesita ver la película. Escribe qué se ve, cuántas personas y si hay alguien herido.', at: '#noteText', text: NOTE1, any: true },
  { t: 'Haz clic en <b>Añadir la nota</b>.', at: '#noteForm button', done: () => notes().length > 0 },
  { t: 'Haz clic en la línea en <b>0:12</b>.', h: 'Los momentos sin personas también merecen una nota.', at: '#seek', before: film, spot: along('#seek', FIRE), run: () => go(FIRE), done: at(FIRE) },
  { t: `Escribe: <b>${NOTE2}</b>`, h: 'No se distingue qué se está quemando, así que la nota no lo adivina.', at: '#noteText', text: NOTE2, any: true },
  { t: 'Haz clic en <b>Añadir la nota</b>.', at: '#noteForm button', done: () => notes().length > 1 },
  { t: 'Haz clic en el momento <b>0:16</b> de tus notas.', h: 'Te lleva de vuelta a esa imagen. Compara la nota con lo que ves.', at: () => all('#notes li button').find(b => b.textContent === '0:16'), done: at(SMOKE) },

  { part: 'Guardarlo', enter: noted, t: 'Este botón guarda las notas como <b>una tabla</b>.', h: 'Tiene el nombre de la película, el momento y tus palabras. Excel puede abrirla. Las notas desaparecen al cerrar la página, así que guárdalas antes.', at: '#notesCsv', look: true, free: true },
  { t: 'La película <b>no se puede guardar</b> con sus coberturas.', h: 'Esta herramienta es solo para mirar. Si quieres publicar una película, hay que cubrir las caras con otra herramienta, y una persona tiene que revisar cada momento.', at: '.stage', look: true },
  ...toCase('Cada nota se ofrece con su momento y su película. No va ninguna imagen.')
];
export const end = { t: 'Ya sabes qué hay en esta película y dónde se equivocó la herramienta.', h: 'Ahora prueba con una película tuya que ya conozcas. Así verás qué se pasa por alto en imágenes así. Y haz pausas: una cobertura hace más llevadera una película dura, pero no inofensiva.' };
