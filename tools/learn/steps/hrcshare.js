// A photo goes to a colleague and a finished project comes back. The colleague is a second frame with the same page, which the example
// uses in their place: beside the tool where there is room, out of sight on a phone. HRC Share itself opens with a password. Here
// hrcshare/practice.js takes the place of the locked part: it passes real files between the two frames and can reach nothing else.
import { frame, win, $, until, sleep, way, give, type, put } from '../tool.js';

const J = await (await fetch('../standpoint/samples/hospital.standpoint.json')).text(), P = JSON.parse(J).photo;
const other = Object.assign(document.createElement('iframe'), { title: 'El navegador de tu colega', inert: true }); frame.parentElement.classList.add('two'); frame.parentElement.append(other);
const theirs = (q) => other.contentWindow.document.querySelector(q), side = () => other.getBoundingClientRect().width > 100, theirCode = (q) => theirs(q).textContent.trim();
const photo = async () => { const b = await (await fetch(P.data)).blob(); return new win.File([b], P.name, { type: P.type }); };
const press = async (q, ms = 1100) => { await sleep(way.quick ? 0 : ms); theirs(q).scrollIntoView({ block: 'center' }); if (!way.quick) await sleep(350); theirs(q).click(); }, fill = async (q, v) => { await sleep(way.quick ? 0 : 900); theirs(q).scrollIntoView({ block: 'center' }); put(theirs(q), v); };
const isOpen = (q) => q('#scrStart') && !q('#scrStart').hidden; // the stand-in for the locked part is there
const noClipboard = () => Object.defineProperty(win.navigator, 'clipboard', { configurable: true, value: { writeText: async () => {} } }); // what people have copied themselves stays as it is
let reply = '', invite = '', same = '';

async function fresh() { // the colleague has just opened the page
  reply = invite = same = ''; await until(() => isOpen($), 15000); noClipboard();
  await new Promise(ok => { other.onload = ok; other.src = `../hrcshare/?learn&${Date.now()}`; }); await until(() => isOpen(theirs), 15000); other.contentWindow.showSaveFilePicker &&= () => Promise.reject(new Error('No se pregunta dónde guardarlo'));
}
async function answer() { reply = ''; await fill('#offerIn', $('#offerOut').value); await press('#readOffer'); await until(() => !theirs('#scrRecv').hidden); await press('#acceptOffer', 1500); await until(() => theirs('#answerOut').value, 20000); await sleep(way.quick ? 0 : 900); reply = theirs('#answerOut').value; }
async function offer() { invite = ''; const w = other.contentWindow; theirs('#brand').click(); theirs('[name=lane][value=hardened]').click(); const d = new w.DataTransfer(); d.items.add(new w.File([J], `${P.name.replace(/\.\w+$/, '').replace(/[^\p{L}\p{N}]+/gu, '-')}.standpoint.json`, { type: 'application/json' })); theirs('#fileInput').files = d.files; theirs('#fileInput').dispatchEvent(new w.Event('change', { bubbles: true })); await until(() => theirs('#offerOut').value, 20000); invite = theirs('#offerOut').value; }
async function connect() { await fill('#answerIn', $('#answerOut').value); await press('#acceptAnswer'); }
async function arrived() { const b = await (await fetch(theirs('#downloadLink').href)).arrayBuffer(), h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join(''); same = h === P.sha256 ? h : ''; }
const choose = async () => { give($('#fileInput'), await photo()); }, ready = () => !$('#scrSend').hidden && !!$('#offerOut').value;
async function upTo(n) { // the beginning of a part, for people who jump there
  await fresh(); if (n === 4) return; $('#moreOpts').open = true; $('[name=lane][value=hardened]').click(); await choose(); await until(ready, 20000); if (n < 3) return;
  const q = way.quick; way.quick = true; try { await answer(); } finally { way.quick = q; } put('#answerIn', reply); $('#acceptAnswer').click(); await until(() => !$('#senderVerify').hidden && /Conectad/.test($('#status').textContent), 20000);
}
const log = (e) => console.warn('La otra persona:', e);

export default [
  { part: 'Elegir el archivo', enter: fresh, t: 'Envías una foto a <b>un colega</b>.', h: () => `El ejemplo hace de la otra persona${side() ? ', a la derecha' : ''}, que tiene abierta la misma página. Aquí ambos navegadores están en esta página, así que nada sale de tu dispositivo. La herramienta real envía el archivo directamente a la otra persona. Ningún servidor guarda una copia.`, at: '#dropZone', ring: false, look: true },
  { t: 'HRC Share se abre con <b>una contraseña</b>.', h: 'Te la da la persona con la que trabajas en el Investigations Lab. La otra persona también necesita una. Este ejemplo prescinde de ella, porque solo puede enviarse a sí mismo.', at: '#dropZone', ring: false, look: true },
  { t: 'Ahora lo que <b>no protege</b>.', h: 'Ambas personas conocen la dirección de internet de la otra. Así que la transferencia es privada, pero no anónima. Quien tenga que ocultar dónde está debe usar OnionShare.', at: '#scrStart .note', look: true },
  { t: 'Haz clic en <b>Más opciones</b>.', h: 'Dos cosas que decidir antes de elegir el archivo.', at: '#moreOpts summary', done: () => $('#moreOpts').open },
  { t: 'Aquí se deja en <b>Solo la misma red</b>.', h: 'Funciona cuando ambas personas usan el mismo wifi, red de oficina o VPN. Entre dos casas necesitas «Entre redes distintas». Entonces un servidor de Google ve las dos direcciones, pero no el archivo. «Probar esta red» indica si es probable que funcione.', at: () => $('[name=net][value=lan]').closest('label'), look: true },
  { t: 'Elige <b>Comparar antes un código de verificación</b>.', h: 'Alguien que tenga una contraseña y pueda cambiar tus mensajes podría interponerse. Con esta opción te darías cuenta.', at: () => $('[name=lane][value=hardened]').closest('label'), done: () => $('[name=lane][value=hardened]').checked },
  { t: 'Haz clic en <b>Elegir archivo para enviar</b>.', h: 'El ejemplo pone la foto del hospital de Chernígov. Las aplicaciones de mensajería suelen reducir las fotos y quitar lo que guardan dentro, como la fecha. Aquí cada byte se queda como está.', at: '#pick', instead: true, run: choose, slow: 'Escribiendo el código de invitación.', done: ready },

  { part: 'Intercambiar los códigos', enter: () => upTo(2), t: 'Haz clic en <b>Copiar código de invitación</b>.', h: 'El código dice cómo llegar a tu navegador, y el nombre y tamaño del archivo. Envíalo por un canal en el que confíes, como una mensajería cifrada. Aquí lo entrega el ejemplo.', at: '#copyOffer' },
  { t: 'La otra persona <b>lo pega</b> y recibe un código de respuesta.', h: 'Su página muestra primero el nombre y el tamaño del archivo. Todavía puede decir que no.', at: '#offerOut', wait: true, before() { answer().catch(log); }, slow: 'El navegador de la otra persona está escribiendo la respuesta.', done: () => !!reply },
  { t: 'Haz clic en el campo vacío. El ejemplo <b>pega la respuesta</b>.', h: 'La otra persona te la devolvió por la mensajería.', at: '#answerIn', instead: true, run: () => type('#answerIn', reply), done: () => !!$('#answerIn').value && $('#answerIn').value === reply },
  { t: 'Haz clic en <b>Conectar y enviar</b>.', h: 'Todavía no se envía nada; solo se establece la conexión.', at: '#acceptAnswer', slow: 'Los dos navegadores se están buscando.', done: () => !$('#senderVerify').hidden && /Conectad/.test($('#status').textContent) },

  { part: 'Comparar y enviar', enter: () => upTo(3), t: 'Comparen los <b>seis dígitos</b> en una llamada.', h: () => `La otra persona lee <b>${theirCode('#receiverAuthCode')}</b>. Si alguien se hubiera interpuesto, los dígitos serían distintos. En ese caso, para y vuelve a empezar por otro canal.`, at: '#senderAuthCode', look: true },
  { t: 'Haz clic en <b>Los códigos coinciden, enviar el archivo</b>.', at: '#confirmSenderAuth', done: () => $('#confirmSenderAuth').disabled },
  { t: 'La otra persona <b>confirma</b> también.', h: 'El archivo se envía cuando ambas personas confirmaron.', at: '#scrSend, #scrXfer', wait: true, before() { press('#confirmReceiverAuth', 1600).then(() => until(() => !theirs('#downloadLink').hidden, 60000)).then(arrived).catch(log); }, slow: 'La foto va en camino.', done: () => !!same },
  { t: 'Llegó, <b>byte por byte</b>.', h: () => `La foto tiene la misma huella digital en los dos lados (${same.slice(0, 12)}…). Así todavía puedes demostrar que es la original. Mantén la página abierta hasta que la otra persona diga que el archivo está allí.`, at: '#progress', look: true },

  { part: 'Recibir un archivo', async enter() { await upTo(4); await offer(); }, skip: () => !$('#scrStart').hidden, t: 'Haz clic en <b>Iniciar otra transferencia</b>.', h: 'Ahora al revés. La otra persona averiguó en Standpoint dónde se tomó la foto y te envía el proyecto.', at: '#again', before() { invite = ''; }, done: () => !$('#scrStart').hidden },
  { t: 'Haz clic en el campo. El ejemplo <b>pega el código de invitación</b>.', h: 'La otra persona eligió el archivo y te envió el código. El archivo es lo que calculó en Standpoint: dónde se tomó la foto.', at: '#offerIn', instead: true, async before() { if (!invite) await offer().catch(log); }, run: () => type('#offerIn', invite), done: () => !!invite && $('#offerIn').value === invite },
  { t: 'Haz clic en <b>Leer la invitación</b>.', h: 'Tu navegador lee el código. Todavía no contacta a nadie.', at: '#readOffer', done: () => !$('#scrRecv').hidden },
  { t: '¿Es este <b>el archivo que esperas</b>?', h: 'Mira el nombre y el tamaño. Pregunta a la otra persona si algo te parece raro.', at: '#recvName', also: ['#recvChecks'], look: true },
  { t: () => `Haz clic en <b>${$('#acceptOffer').textContent}</b>.`, h: () => win.showSaveFilePicker ? 'Tu navegador preguntaría ahora dónde guardar el archivo. El ejemplo se lo salta, así que el archivo espera en la página hasta que lo guardes.' : 'El archivo esperará en la página hasta que lo guardes.', at: '#acceptOffer', before() { if (win.showSaveFilePicker) win.showSaveFilePicker = () => Promise.reject(new Error('No se pregunta dónde guardarlo')); }, slow: 'Escribiendo el código de respuesta.', done: () => !$('#replyBlock').hidden },
  { t: 'Haz clic en <b>Copiar código de respuesta</b>.', h: 'Vuelve por el mismo camino por el que llegó la invitación. Aquí lo entrega el ejemplo.', at: '#copyAnswer' },
  { t: 'La otra persona lo pega y <b>se conecta</b>.', at: '#replyBlock', wait: true, before() { connect().catch(log); }, slow: 'Los dos navegadores se están buscando.', done: () => !$('#receiverVerify').hidden && /\d/.test(theirCode('#senderAuthCode')) },
  { t: 'Comparen los dígitos. Después haz clic en <b>Los códigos coinciden, aceptar el archivo</b>.', h: () => `La otra persona lee <b>${theirCode('#senderAuthCode')}</b>.`, at: '#confirmReceiverAuth', done: () => $('#confirmReceiverAuth').disabled },
  { t: 'La otra persona <b>confirma</b> también.', at: '#scrRecv, #scrXfer', wait: true, before() { press('#confirmSenderAuth', 1400).catch(log); }, slow: 'El archivo va en camino.', done: () => !$('#downloadLink').hidden },
  { t: 'El archivo está aquí. <b>Guárdalo</b> si quieres.', h: 'Ahora es un archivo común, ya sin cifrar. Ábrelo con el mismo cuidado que cualquier descarga. Este se abre en Standpoint, donde puedes repetir el trabajo.', at: '#downloadLink', look: true, free: true }
];
export const end = { t: 'Ahora puedes enviar y recibir archivos sin un servidor.', h: 'HRC Share pide primero una contraseña. Te la da el Investigations Lab. En el Expediente, «Enviar el caso a un colega» lleva allí el caso completo, ya cifrado. Di su frase de contraseña en una llamada.' };
