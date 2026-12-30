// An invented page on which a council says more than it may like later: what the button copied, what only a person can add,
// the sealed archive, and the same archive after somebody changed one word in it.
import { win, $, give, seen, toCase } from '../tool.js';
import { unzip, zip } from '../../keepsake/core.js';

let theirs = null; const tick = (name) => ({ at: () => $(`[name=${name}]`).closest('label'), done: () => !$(`[name=${name}]`).checked });
async function changed() { // the archive that was just sealed, with one word changed in the text of the page
  const files = await unzip(win.kitCase.file()), text = await files.get('text.txt').text(); files.set('text.txt', new Blob([text.replace('told about this in November', 'told about this in March')]));
  return new win.File([await zip([...files])], 'footbridge, sent back.zip', { type: 'application/zip' });
}

export default [
  { part: 'Copiar la página', t: 'Este es el <b>botón</b> que conserva una página.', h: 'Lo arrastras una vez a tu barra de marcadores. Después lo presionas en cualquier página que quieras conservar, y la copia desde tu propio navegador, tal como la ves.', at: '#button', look: true },
  { t: 'Haz clic en <b>Abrir la muestra</b>.', h: 'Aquí ya se presionó el botón por ti, en una página inventada sobre un puente cerrado. El concejo escribe allí que le habían avisado de la madera blanda en noviembre. Una frase así puede desaparecer mañana.', at: '#sample', done: () => seen($('#copy-of')) },
  { t: 'Esta es la <b>página completa</b>, de arriba abajo.', h: 'La franja de arriba muestra la dirección y la hora. Puedes desplazarte y leerla. La frase sobre noviembre está debajo del dibujo del puente.', at: '.pic', look: true, free: true },
  { t: 'Esto es <b>lo que se copió</b>.', h: 'El código de la página está dos veces: como lo envió el sitio y como lo tenía tu navegador. Si algo no se pudo copiar, una marca amarilla lo indica aquí y dice qué puedes hacer.', at: '#copy-of .checks', look: true },

  { part: 'Completar el registro', t: 'Escribe <b>tu nombre</b>.', h: 'Alguien podría querer preguntarle a quien hizo la copia, quizá años después. Las iniciales o un número de empleado también sirven, siempre que tu organización sepa de quién se trata.', at: '[name=collector]', text: 'A. Collector', any: true },
  { t: 'Escribe <b>por qué</b> conservas esta página.', h: 'El Protocolo de Berkeley lo pide, para que otras personas puedan seguir tu decisión más adelante.', at: '[name=why]', text: 'El concejo dice que le avisaron de la madera blanda en noviembre.', any: true },
  { t: 'Abre <b>Lo que sabes sobre el contenido</b>.', h: 'La herramienta sabe cuándo copiaste la página. Cuándo se escribió, dónde y quién lo hizo es algo que solo una persona puede juzgar.', at: '#form summary', done: () => $('#form details').open },
  { t: 'Indica <b>cuándo se hizo</b>.', h: 'La propia página lo dice debajo del título: se escribió el 14 de marzo y se modificó el 16 de marzo.', at: '[name=when]', text: '14 de marzo de 2026, modificada el 16 de marzo', any: true },
  { t: 'Quita la marca de <b>La dirección de internet de esta computadora</b>.', h: 'El protocolo pide esta dirección. También puede revelar dónde estás, así que omítela siempre que eso pueda poner a alguien en peligro. Para practicar nadie la necesita.', ...tick('ip') },
  { t: 'Quita también la marca de <b>Quién administra el sitio</b>.', h: 'Este sitio es inventado, así que no hay a quién consultar. Con una página real, déjala marcada.', ...tick('whois') },

  { part: 'Sellarla', t: 'Haz clic en <b>Sellar y guardar el archivo</b>.', h: 'Cada archivo recibe una huella digital, y dos relojes independientes firman la lista de todas las huellas. Nunca ven la página.', at: '#seal', slow: 'Consultando a los dos relojes.', done: () => seen($('#done')) },
  { t: 'El archivo está <b>sellado</b>.', h: 'Si a partir de ahora se cambia un archivo, su huella ya no coincide. Con una página tuya, el archivo ZIP estaría ahora en tu carpeta de descargas. El ejemplo omite eso.', at: '#done .checks', look: true },
  { t: 'El archivo contiene un <b>informe</b>.', h: 'Sigue el formulario del Protocolo de Berkeley: quién recopiló qué, cuándo, desde dónde y con qué herramientas, con todas las huellas. «Leer el informe» lo abre en una pestaña nueva.', at: '#read', look: true, free: true },
  ...toCase('Ofrece el archivo, con la dirección de la página, la hora y la huella digital.'),

  { part: 'Comprobar un archivo', t: 'Haz clic en <b>Conservar otra página</b>.', h: 'Supón que alguien te envía este archivo dentro de un año. ¿Sigue igual que cuando se selló?', at: '#again', before: async () => { theirs = await changed(); }, done: () => seen($('#start')) },
  { t: 'Haz clic en <b>Elegir archivos</b>.', h: 'El ejemplo le entrega a la herramienta el archivo que volvió.', at: '#pick', instead: true, run: () => give('#file', theirs), done: () => seen($('#checked')) },
  { t: 'Alguien <b>cambió un archivo</b>, y la comprobación dice cuál.', h: 'En el texto de la página, «November» pasó a ser «March». La imagen y el código conservan sus huellas y muestran lo que la página decía en realidad.', at: '#checked .checks', look: true }
];
export const end = { t: 'Así se conserva, se sella y se comprueba una página.', h: 'Ahora arrastra el botón a tu barra de marcadores y pruébalo en una página tuya. Guarda el ZIP tal como está y trabaja con una copia.' };
