// A whole case about the hospital in Chernihiv that Standpoint shows too: started, filled with two sources and with what
// Standpoint found, checked, written up, merged with a colleague's copy and locked again. It is a real case in the real
// storage, but under a name of its own (?learn=2), and it goes when the example starts again.
import { win, $, all, until, sleep, way, give, type, box, strip } from '../tool.js';

const HERE = '../case/?learn=2', THERE = '../standpoint/?learn=2', NAME = 'Carpeta azul', PASS = 'farol río siete nubes', ME = 'AB', OTHER = 'CD';
const QUESTION = '¿Dónde estaba quien tomó la foto y qué muestra la foto de los daños?';
const J = await (await fetch('../standpoint/samples/hospital.standpoint.json')).json(), FOUND = await (await fetch('../case/samples/hospital-findings.json')).json(); // the photo, and two of the findings that Standpoint hands over
const FROM = 'https://commons.wikimedia.org/wiki/File:Chernihiv_regional_hospital.jpg', HOW = 'Descargada de Wikimedia Commons y reducida de tamaño.', today = new Date().toISOString().slice(0, 10);
const REPORT = 'https://www.pbs.org/wgbh/frontline/interactive/ap-russia-war-crimes-ukraine/event/chernihiv-hospital-hit-by-artillery-fire-at-least-', PAPER = 'Informe del ataque, AP y Frontline';
const CHECKED = 'Superpuse la foto en la imagen satelital: los bordillos y las franjas coinciden. Revisé de nuevo las 14 marcas.', HIT = 'Hospital alcanzado por fuego de artillería', TITLE = 'El hospital regional de Chernígov';
const ONE = 'El hospital fue alcanzado por fuego de artillería el 3 de marzo de 2022', TWO = 'La foto del 11 de abril de 2022 se tomó desde el sureste, dentro de un área de 7.9 × 3.3 m';

const K = () => win.KitCase, f = (n) => K().all('finding').find(x => x.n === n), s = (n) => K().all('source').find(x => x.n === n), dlg = () => $('#dlg'), here = (q) => () => box()?.querySelector(q), view = (v) => `#nav [data-go="${v}"]`;
const photo = async (w = win) => { const b = await (await fetch(J.photo.data)).blob(); return new w.File([b], J.photo.name, { type: J.photo.type }); };
const again = async () => { const e = $('#one'); e.click = () => {}; try { $('#dlg [data-act=verify]').click(); } finally { delete e.click; } give(e, await photo()); }; // the same photo, without the window that asks for a file
const ready = () => until(() => win.KitCase && win.KitBar, 15000).then(() => K().ready);
async function empty() { await ready(); for (const c of await K().list()) await K().destroy(c.id); win.localStorage.removeItem('kit-learn-who'); }
async function upTo(n) { // the case as it is at the beginning of a part, for people who jump there
  await empty(); const k = K(); win.localStorage.setItem('kit-learn-who', ME); await k.create(NAME, PASS); await k.edit('meta', m => { m.question = QUESTION; m.who = ME; }); if (n < 3) return;
  const file = await photo(), a = await k.source({ file, collector: ME }); await k.keep(a.id, file); await k.edit(a.id, x => { x.url = FROM; x.collected = today; x.how = HOW; }); const b = await k.source({ url: REPORT, name: PAPER, collected: today, collector: ME }); if (n < 4) return;
  const h = await k.add('subject', { name: 'Hospital regional', kind: 'Place', about: '' }); await k.findings(FOUND.map(d => ({ ...d, tool: 'standpoint', source: a.id })), { subjects: [h.id], who: ME }); if (n < 5) return;
  await k.edit(f(1).id, x => { x.when = '2022-04-11'; }); await k.setStatus(f(1).id, 'checked', CHECKED, ME); await k.findings([{ title: HIT, text: '', when: '2022-03-03', source: b.id, subjects: [h.id] }], { who: ME }); if (n < 7) return;
  await k.edit('meta', m => { m.title = TITLE; m.writeup = `${ONE} [F:${f(3).id}].\n\n${TWO} [F:${f(1).id}].`; });
}
const finished = async () => { await until(() => win.kitLearn?.open); await win.kitLearn.open(new win.File([JSON.stringify(J)], 'hospital.standpoint.json')); await until(() => win.kitLearn.A && !win.kitLearn.busy, 30000); };

let copy = null;
async function colleague() { // the other person: a second browser store in a hidden frame, which opens the case, works on it and sends it back
  const mine = await K().exportFile(), e = document.createElement('iframe'); e.hidden = true; e.src = '../case/?learn=3'; document.body.append(e); await new Promise(ok => { e.onload = ok; }); const w = e.contentWindow;
  try {
    await until(() => w.KitCase, 15000); const k = w.KitCase; await k.ready; for (const c of await k.list()) await k.destroy(c.id); await k.importFile(new w.File([await mine.arrayBuffer()], mine.name), PASS);
    await k.setStatus(k.all('finding').find(x => x.n === 2).id, 'checked', 'Tres plantas y un ático sobre un sótano elevado. La altura encaja.', OTHER);
    await k.findings([{ title: 'Ventanas rotas en todos los pisos', text: 'Visto en la foto, en la fachada del edificio principal.', kind: 'note', source: k.all('source')[0].id, subjects: k.all('subject').map(x => x.id) }], { who: OTHER });
    const back = await k.exportFile(); copy = new win.File([await back.arrayBuffer()], back.name.replace(/\.kitcase$/, `-${OTHER}.kitcase`)); await k.destroy(k.current.id);
  } finally { e.remove(); }
}
const close = { t: 'Haz clic en <b>Cerrar</b>.', at: '#dlg [data-act=close]', done: () => !dlg().open }, save = (h) => ({ t: 'Haz clic en <b>Guardar cambios</b>.', h, at: '#dlg form:not([data-form=status]) .btn.pri' });
const cite = (n, h) => ({ t: `Haz clic en <b>F${n}</b> debajo de «Citar un hallazgo».`, h, at: `[data-cite="${n}"]`, done: () => $('#wtext').value.includes(`[F${n}]`) });

export const url = HERE;
export default [
  { part: 'Empezar un caso', enter: empty, t: 'Haz clic en <b>Empezar un caso</b>.', h: 'Un caso reúne todo sobre una investigación: las fuentes, los hallazgos y lo que escribes. Este trata del hospital de Chernígov, Ucrania. Se guarda aparte de tus propios casos.', at: '#view [data-act=gate]', done: () => box()?.open },
  { t: `Ponle al caso el nombre <b>${NAME}</b>.`, h: 'Cualquiera que use este navegador puede leer el nombre. Así que elige uno que no diga nada sobre el caso.', at: here('input[name=n]'), text: NAME },
  { t: `Escribe la frase de contraseña <b>${PASS}</b>.`, h: 'Unas pocas palabras al azar son difíciles de adivinar y fáciles de recordar. Nadie puede recuperarlas por ti.', at: here('input[name=p]'), text: PASS },
  { t: 'Escríbela <b>otra vez</b>.', h: 'Para que un error al teclear no te deje fuera.', at: here('input[name=q]'), text: PASS },
  { t: 'Haz clic en <b>Empezar el caso</b>.', h: 'Todo lo que contiene se cifra con estas palabras y se queda en este navegador.', at: here('form .pri'), slow: 'Convirtiendo las palabras en una clave. Es lento a propósito, para que adivinarla también lo sea.', done: () => K().current?.label === NAME && !box()?.open },
  { t: 'Anota <b>lo que quieres averiguar</b>.', h: 'Hazlo antes de recopilar nada. Te ayuda a no buscar solo lo que encaja.', at: '[data-form=meta] [name=question]', text: QUESTION, any: true },
  { t: `Escribe tus iniciales: <b>${ME}</b>.`, h: 'Cada decisión queda registrada con ellas y con la hora.', at: '[data-form=meta] [name=who]', text: ME },
  { t: 'Haz clic en <b>Guardar</b>.', at: '[data-form=meta] .btn.pri', done: () => !!K().meta().question },

  { part: 'Registrar las fuentes', enter: () => upTo(2), t: 'Haz clic en <b>Fuentes</b>.', h: 'Primero el material, después el trabajo sobre él.', at: view('sources') },
  { t: 'Haz clic en <b>Agregar archivos</b> y elige la foto.', h: 'Muestra el hospital dañado el 11 de abril de 2022. El ejemplo pone el archivo por ti.', at: '#view [data-act=add-files]', instead: true, async run() { give($('#add'), await photo()); }, done: () => dlg().open && s(1)?.copy },
  { t: 'Esta es la <b>huella digital</b> del archivo.', h: 'Si cambia un solo byte del archivo, estos 64 caracteres cambian. Así puedes demostrar más adelante que sigue siendo el archivo que recopilaste. En el caso hay una copia cifrada.', at: '#dlg .kv', look: true },
  { t: 'Escribe <b>de dónde salió</b>.', h: 'La página, no solo la imagen. El ejemplo escribe la dirección.', at: '#dlg [name=url]', text: FROM },
  { t: `Escribe <b>cuándo</b> la recopilaste: <b>${today}</b>.`, h: 'Lo que hay en internet cambia y desaparece.', at: '#dlg [name=collected]', text: today },
  { t: 'Escribe <b>cómo</b> la obtuviste.', h: 'Para que otra persona pueda hacer lo mismo y comparar.', at: '#dlg [name=how]', text: HOW, any: true },
  { ...save('Desde ahora cualquiera puede ver de dónde viene la foto.'), done: () => !!s(1).how },
  { t: 'Haz clic en <b>Comparar con un archivo</b>.', h: 'Semanas después alguien te da «la misma» foto. ¿De verdad es la misma? El ejemplo entrega el archivo otra vez.', at: '#dlg [data-act=verify]', instead: true, run: again, done: () => !!s(1).verified },
  { t: '<b>Idéntico</b>: no cambió ni un byte.', h: 'Aquí queda anotada la hora de la comparación. Los botones de abajo muestran, guardan o quitan la copia del caso, o abren la foto en otras herramientas del kit.', at: '#dlg .kv', look: true },
  { ...close },
  { t: 'Haz clic en <b>Agregar un enlace</b>.', h: 'La página pide una dirección. El ejemplo da el informe del ataque de la agencia de noticias AP y de Frontline.', at: '#view [data-act=add-link]', instead: true, run() { win.prompt = () => REPORT; $('#view [data-act=add-link]').click(); }, done: () => dlg().open && !!s(2) },
  { t: 'Ponle un <b>nombre</b> que diga qué es.', at: '#dlg [name=name]', text: PAPER, any: true },
  { t: 'Un enlace puede romperse. <b>Conserva</b> la página.', h: 'Keepsake copia la página desde tu propio navegador, y la copia se queda contigo. Los botones de abajo se lo piden a un archivo público. En ese caso, el archivo se entera de que alguien se interesa por la página.', at: () => $('#dlg a[href*="keepsake"]')?.parentElement.parentElement, look: true },
  { ...save(), done: () => s(2).name !== REPORT },
  { ...close },
  { t: 'Dos fuentes: un <b>archivo</b> y un <b>enlace</b>.', h: 'De la foto hay una huella digital y una copia. Del enlace solo está la dirección, hasta que alguien guarde la página. <b>Guardar la lista de fuentes (.csv)</b> crea una tabla con ellas.', at: '#view .card', look: true },

  { part: 'Guardar desde una herramienta', page: THERE, async enter() { await upTo(3); await finished(); }, async before() { if (!win.kitLearn?.A) await finished(); strip().dataset.shown = 1; strip().style.display = 'flex'; }, t: 'Ahora <b>Standpoint</b>, con el hospital terminado.', h: 'Todas las herramientas del kit tienen esta línea arriba. Muestra qué caso está abierto.', at: strip, look: true },
  { t: 'Haz clic en <b>Guardar en el caso</b>.', at: () => all('.kit-context button').find(b => b.textContent === 'Guardar en el caso'), done: () => box()?.open },
  { t: 'Haz clic en <b>Desmarcar todos</b>.', h: 'Standpoint ofrece todo lo que encontró. Toma solo lo que necesitas para tu pregunta.', at: () => [...box().querySelectorAll('.lnk')].find(b => b.textContent === 'Desmarcar todos'), done: () => ![...box().querySelectorAll('.list input')].some(i => i.checked) },
  { t: 'Marca el primero: <b>dónde estaba la cámara</b>.', at: () => box().querySelectorAll('.list .row')[0], done: () => box().querySelectorAll('.list input')[0].checked },
  { t: 'Marca el segundo: <b>la altura del edificio principal</b>.', at: () => box().querySelectorAll('.list .row')[1], done: () => box().querySelectorAll('.list input')[1].checked },
  { t: 'Haz clic en <b>A quién o a qué se refiere</b>.', at: () => [...box().querySelectorAll('summary')].find(x => /se refiere/.test(x.textContent)), done: () => [...box().querySelectorAll('details')].some(d => d.open && /se refiere/.test(d.textContent)) },
  { t: 'Escribe <b>Hospital regional</b>.', h: 'Así el caso reúne en un solo lugar todo sobre el hospital, lo haya encontrado la herramienta que sea.', at: () => box().querySelector('input[placeholder*="camioneta"]'), text: 'Hospital regional' },
  { t: 'Haz clic en <b>Guardar 2 hallazgos</b>.', h: 'No tienes que indicar a qué fuente pertenecen. El caso reconoce la foto por su huella digital.', at: here('footer .pri'), slow: 'Calculando la huella digital de la foto.', done: () => K().all('finding').length === 2 && !box().open },

  { part: 'Verificar los hallazgos', page: HERE, enter: () => upTo(4), t: 'Haz clic en <b>Ver</b> junto a las pistas que nadie ha verificado.', h: 'De vuelta en el caso. «Por hacer» muestra lo que falta. Todo lo que encuentra una herramienta es una pista hasta que una persona lo verifica.', at: '.todo [data-go=findings]' },
  { t: 'Abre <b>F1</b>, donde estaba la cámara.', at: () => $(`.fr[data-f="${f(1)?.id}"]`), done: () => dlg().open },
  { t: 'Esto es lo que calculó Standpoint, con su <b>margen</b>.', h: 'También dice qué herramienta lo encontró y a partir de qué. Puedes corregir el texto, la fecha y el lugar.', at: '#dlg [name=text]', look: true },
  { t: 'Agrega la <b>fecha</b> de lo que muestra: <b>2022-04-11</b>.', h: 'El día en que se tomó la foto. Así el hallazgo aparece en la cronología.', at: '#dlg [name=when]', text: '2022-04-11' },
  { ...save(), done: () => f(1).when === '2022-04-11' },
  { t: 'Escribe <b>cómo lo verificaste</b>.', h: 'Estas son las dos comprobaciones de Standpoint. Quien dude del hallazgo tiene que poder repetirlas.', at: '#dlg [name=how]', text: CHECKED, any: true },
  { t: 'Haz clic en <b>Marcar como verificado</b>.', h: 'Sin una razón, el caso se niega. «Descartar» elimina un hallazgo como válido, también con una razón. Se queda en el caso, para que nadie tenga que revisarlo dos veces.', at: '#dlg [value=checked]', done: () => f(1).status === 'checked' },
  { t: '<b>Qué se decidió</b>, quién y cuándo.', h: 'Nada se sobrescribe. Una decisión posterior se agrega debajo.', at: '#dlg .hist', look: true },
  { ...close },
  { t: 'Haz clic en <b>Escribir un hallazgo</b>.', h: 'No todo sale de una herramienta. El informe dice cuándo fue alcanzado el hospital.', at: '#view [data-act=new-finding]', done: () => dlg().open && !!f(3) },
  { t: `Escribe <b>${HIT}</b>.`, h: 'Un hallazgo, un hecho. Así cada uno se puede verificar por separado.', at: '#dlg [name=title]', text: HIT, any: true },
  { t: 'Escribe la fecha: <b>2022-03-03</b>.', at: '#dlg [name=when]', text: '2022-03-03' },
  { t: 'Elige la fuente: <b>el informe</b>.', h: 'Un hallazgo sin fuente no se puede verificar. El caso los muestra en «Por hacer».', at: '#dlg [name=source]', get pick() { return s(2)?.id; } },
  { t: 'Marca <b>Hospital regional</b>.', at: () => $('#dlg [name=subj]')?.closest('label'), done: () => $('#dlg [name=subj]').checked },
  { ...save('Por ahora queda como pista. Lo que informan otros también es una pista hasta que lo verifiques.'), done: () => f(3).source === s(2).id },
  { ...close },
  { t: 'En una lista larga se puede <b>buscar</b> y filtrar.', h: 'Por estado, herramienta, fuente o a quién se refiere. <b>Guardar como hoja de cálculo (.csv)</b>, abajo, escribe todos los hallazgos en una tabla.', at: '#view .filters', look: true, free: true },

  { part: 'Verlo en conjunto', enter: () => upTo(5), t: 'Haz clic en <b>Sujetos</b>.', at: view('subjects') },
  { t: 'Todo sobre el <b>hospital</b>, de dos fuentes.', h: 'Útil para una persona o un vehículo que aparece en varios videos. Que sea el mismo es juicio tuyo. Ninguna herramienta lo decide.', at: '#view .card', look: true },
  { t: 'Haz clic en <b>Cronología</b>.', at: view('time') },
  { t: 'El ataque y, <b>39 días después</b>, la foto.', h: 'Aquí solo aparecen los hallazgos con fecha. La foto muestra el edificio el 11 de abril, no el día del ataque. <b>Abrir en el Explorador de datos de eventos</b> pone en una cronología sobre el mapa los que además tienen lugar.', at: '#view .card', look: true },
  { t: 'Haz clic en <b>Mapa</b>.', at: view('map') },
  { t: 'Marca <b>Mapa de calles de fondo</b>.', h: 'Sin esto no se contacta a nadie. Con esto, el servidor de OpenStreetMap ve qué zona miras. En algunos casos eso ya es demasiado.', at: () => $('#tiles')?.closest('label'), done: () => $('#tiles').checked },
  { t: 'Verde: este lugar está <b>verificado</b>.', h: 'Naranja es una pista; gris, algo descartado. Si hay varios lugares posibles para una foto, una tabla debajo muestra lo que habla a favor y en contra de cada uno. <b>Guardar lugares (.geojson)</b> sirve para programas de mapas.', at: '#map', look: true, free: true },

  { part: 'Redactarlo', enter: () => upTo(6), t: 'Haz clic en <b>Informe</b>.', at: view('write') },
  { t: 'Escribe un <b>título</b>.', at: '#wtitle', text: TITLE, any: true },
  { t: `Escribe una oración: <b>${ONE}</b>`, at: '#wtext', text: ONE, any: true },
  cite(3, 'La oración ahora apunta al hallazgo, y el hallazgo apunta a su fuente.'),
  { t: 'El caso dice <b>en qué se apoya</b> el texto.', h: 'Notó que nadie ha verificado F3. También señala los párrafos sin ningún hallazgo y los hallazgos descartados.', at: () => $('#cks')?.closest('.card'), look: true, before: () => sleep(way.quick ? 0 : 200) },
  { t: `En un párrafo nuevo: <b>${TWO}</b>`, h: 'Con el margen, no solo el mejor punto.', at: '#wtext', text: `${ONE} [F3]\n\n${TWO}`, run: () => type('#wtext', `${$('#wtext').value.trim()}\n\n${TWO}`), any: () => /\[F3\][^\n]*\n\s*\S.{8,}/.test($('#wtext').value) },
  cite(1, 'F1 está verificado, así que no se dice nada sobre él.'),
  { t: '<b>Guarda el reporte</b> cuando esté listo.', h: 'Es una sola página web que se abre en cualquier navegador. Cada afirmación enlaza con su hallazgo, y cada hallazgo con su fuente. Tú eliges si muestra pistas, imágenes y nombres. No está cifrado.', at: '[data-form=report]', look: true, free: true, after: () => sleep(way.quick ? 750 : 300) },

  { part: 'Compartirlo y bloquearlo', enter: () => upTo(7), t: 'Haz clic en <b>Resumen</b>.', at: view('overview') },
  { t: '<b>Guarda el caso en un archivo</b>, a menudo.', h: 'El caso existe solo en este navegador. El archivo se cifra con las mismas palabras. Otra persona puede abrirlo: envía el archivo por un lado y las palabras por otro.', at: () => $('#saved')?.closest('.card'), look: true },
  { t: 'Haz clic en <b>Combinar la copia de un colega</b>.', h: 'Otra persona, representada por el ejemplo, trabajó en una copia y la devolvió.', at: '#view [data-act=merge]', instead: true, async before() { copy = null; await colleague(); }, run: () => give($('#open'), copy), slow: 'Abriendo el archivo.', done: () => dlg().open && !!$('#openf') },
  { t: 'Escribe la <b>frase de contraseña</b> del caso.', at: '#openf [name=p]', text: PASS },
  { t: 'Haz clic en <b>Abrir</b>.', at: '#openf .btn.pri', slow: 'Calculando la clave.', done: () => !dlg().open && K().all('finding').length === 4 },
  { t: 'Ahora las dos copias trabajan en <b>un solo caso</b>.', h: `La otra persona agregó un hallazgo y verificó la altura del edificio. Cuenta la versión más reciente de cada hallazgo, y se ve que ${OTHER} decidió.`, at: '#view .headline', look: true },
  { t: 'Haz clic en <b>Bloquear el caso</b>.', h: 'Hazlo siempre que te alejes de la computadora. También se bloquea al cerrar la pestaña y tras 30 minutos sin uso.', at: '#lock', done: () => !K().current },
  { t: 'Haz clic en <b>Abrir tu caso</b>.', at: '#view [data-act=gate]', done: () => box()?.open },
  { t: 'Escribe la <b>frase de contraseña</b>.', at: here('input[name=p]'), text: PASS },
  { t: 'Haz clic en <b>Abrir</b>.', at: here('form .pri'), slow: 'Calculando la clave.', done: () => !!K().current && !box().open }
];
export const end = { t: 'Eso es un caso completo, desde la pregunta hasta el informe.', h: 'Empieza el tuyo con la pregunta. En cada herramienta, «Guardar en el caso» trae aquí lo que encontraste. Guarda el caso en un archivo al final de cada día.' };
