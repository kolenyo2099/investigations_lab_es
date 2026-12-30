// Learn AutoBolt: where was this photo of a damaged clinic taken? The model is a download of 167 MB, so what it made of this one photo is recorded.
// The areas, places and countries are worked out from that there and then, and the numbers in the texts are read from the page.
import { all, $, until, seen, named, put, file, give, toCase } from '../tool.js';

const PHOTO = '../jepajepa/samples/chernihiv-dental-1.jpg', TOWN = [51.49, 31.29], LINES = 'Ukraine\nKazakhstan';
const cut = (view, alt) => `<svg viewBox="${view}" role="img" aria-label="${alt}"><image href="${PHOTO}" width="960" height="720"/></svg>`; // a part of the photo, enlarged
const ES = { Ukraine: 'Ucrania', Kazakhstan: 'Kazajistán' };
const txt = (s, r) => $(s, r)?.textContent.replace(/\s+/g, ' ').trim() || '', idle = () => seen($('.headline')) && !$('.wait') && !$('.stale'), sum = (t) => () => all('.res-side summary').find(s => s.textContent === t), opened = (t) => () => sum(t)()?.parentElement.open;
const countries = () => all('[aria-labelledby=h-countries] .bd-row').map(r => [txt('.t', r), txt('.bd-val', r)]), first = () => countries()[0] || ['', ''], share = (name) => countries().find(c => c[0] === name)?.[1] || 'menos del 1%';
const fact = (n) => txt(`.facts li:nth-child(${n}) b`), per100 = (id) => /(\d+) de 100/.exec(txt(`[aria-labelledby=${id}] .sub`))?.[1], all3 = () => /: (.*)/.exec(all('.key li').at(-1)?.textContent.replace(/\s+/g, ' '))?.[1].trim();
const far = ([a, b], [c, d]) => { const r = Math.PI / 180, h = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };
const near = () => all('.lead .s').map((s, i) => [Math.round(far(/(-?[\d.]+), (-?[\d.]+)$/.exec(s.textContent.trim()).slice(1).map(Number), TOWN) / 10) * 10, i + 1]).sort((a, b) => a[0] - b[0])[0]; // the closest of the five places to the town: how far, and which
const only = () => /^Dentro de/.test(txt('.headline')) && all('.lead').length && all('.lead').every(l => /Ucrania/.test(l.textContent)) && idle(); // the heading changes at once, the places a moment later
let was = ['', '']; const keep = () => { was = [first().join(' con '), share('Ucrania')]; }; // what stood there before a change
let begun = '', test = []; // the first country before anything was added, and how the test went for photos from Ukraine: number, first country right (table on the first page)

// What the parts before have done, for people who begin later
const open = async () => { await until(() => $('.drop input')); test = all('.about tr').map(r => [...r.cells].map(c => c.textContent)).find(r => r[0] === 'Ucrania')?.slice(1, 3) || []; give('.drop input', await file(PHOTO, 'clinic.jpg', 'image/jpeg')); await until(idle, 30000); begun = first()[0]; };
const read = async () => { await open(); named('Mostrar más países')()?.click(); await until(() => !named('Mostrar más países')(), 2000); };
const known = async () => { await read(); put('#only', 'UA'); await until(only, 9000); };

export default [
  // ---------------------------------------------------------------- 1
  { part: 'Abrir la foto', enter: () => until(() => $('.facts')), t: 'Mira <b>cuántas veces</b> acertó la herramienta.', h: () => `En las pruebas, el primer país fue el correcto en ${fact(2)} de las fotos, y en la mitad de ellas el primer lugar estaba a más de ${fact(3)}. Así que la herramienta dice por dónde empezar, no dónde fue. La prueba completa está abajo, en «Cómo funciona».`, at: '.facts', look: true },
  { t: 'Haz clic en <b>Elegir una foto</b> y abre la foto.', h: 'Muestra una clínica dental infantil dañada. El ejemplo pone el archivo. Con tu propia foto, la herramienta primero descarga su modelo, una vez, 167 MB. Lo que el modelo sacó de esta foto viene con el ejemplo.', at: '.drop .btn.pri', instead: true, run: open, done: idle },

  // ---------------------------------------------------------------- 2
  { part: 'Leer la respuesta', enter: open, t: () => `La herramienta pone <b>${first()[0]}</b> en primer lugar.`, h: () => `El modelo reparte el 100% por el mundo, y ${first()[1]} está allí. Se guía por el aspecto de las cosas. El porcentaje no dice qué tan seguro puedes estar.`, at: '.headline', look: true },
  { t: 'Busca en las <b>zonas azules</b>.', h: () => `La más oscura contenía el lugar real en 5 de cada 10 fotos de prueba, y las tres juntas en 9 de cada 10. Aquí las tres abarcan ${all3()}. Cuanto más grandes son, menos le dice la foto al modelo.`, at: '.amap', look: true },
  { t: 'Estos son cinco <b>lugares que revisar primero</b>.', h: () => `En ${per100('h-places')} de 100 fotos de prueba, el lugar real estaba a menos de 200 km de uno de los cinco. El porcentaje cuenta todo lo que está a menos de 150 km de un lugar.`, at: '.leads', look: true },
  { t: 'Haz clic en el <b>2</b>.', h: 'El mapa va a ese lugar. Recorre los cinco así.', at: () => all('.lead .n')[1], done: () => all('.lead')[1].classList.contains('on') },
  { t: 'Haz clic en <b>Zona</b>.', h: 'Vuelves a ver toda la zona de búsqueda. + y − acercan y alejan, igual que la rueda o dos dedos.', at: named('Zona') },
  { t: 'Haz clic en <b>Mostrar más países</b>.', h: () => `El primer país fue el correcto en ${per100('h-countries')} de 100 fotos de prueba. En las demás está más abajo o no aparece.`, at: named('Mostrar más países'), skip: () => !named('Mostrar más países')(), done: () => !named('Mostrar más países')() },

  // ---------------------------------------------------------------- 3
  { part: 'Mirar una parte', enter: read, t: 'Haz clic en <b>Mirar una parte de la foto</b>.', h: 'El modelo vio el cuadrado del centro de la foto. Aquí haces que mire otra parte.', at: sum('Mirar una parte de la foto'), done: opened('Mirar una parte de la foto') },
  { t: 'Haz clic en <b>Recuadro</b>.', h: '<b>Tres partes</b> es para panorámicas. El modelo mira entonces el centro y los dos lados.', at: named('Recuadro'), before: keep, done: () => $('.roi-box') && idle() },
  { t: 'Haz clic en la parte con <b>el letrero</b>.', h: 'También puedes arrastrar un recuadro sobre la foto, pero estas ocho partes son más rápidas.', at: 'button[title="Arriba"]', done: () => $('.roi-box')?.style.left === '33%' && $('.roi-box').style.top === '0%' && idle() },
  { t: () => `Solo con el letrero pone <b>${first()[0]}</b> primero, con ${first()[1]}.`, h: () => `Con el centro de la foto era ${was[0]}. Otra parte puede dar otra respuesta. El modelo se guía por el aspecto del letrero. Leerlo te toca a ti, y viene ahora.`, at: '.headline', look: true },
  { t: 'Haz clic en <b>El centro</b>.', h: 'La herramienta se probó con el centro, así que lo de «5 de 10» vale para eso. <b>Invertir en espejo</b> es para copias en las que el texto se lee al revés.', at: named('El centro'), done: () => !$('.roi-box') && idle() },

  // ---------------------------------------------------------------- 4
  { part: 'Leer los letreros', enter: read, t: 'Mira las <b>letras</b> del letrero.', h: `${cut('250 100 530 88', 'El letrero: ДИТЯЧА СТОМАТПОЛІКЛІНІКА')}Hay una І, que el ruso no usa, y una И, que el bielorruso no usa. De las lenguas nacionales, solo el ucraniano y el kazajo tienen las dos.`, at: '.stage', look: true },
  { t: 'Haz clic en <b>Comparar la foto con tus palabras</b>.', h: 'Así que las letras apuntan a dos países. Aquí puedes preguntarle al modelo por ellos.', at: sum('Comparar la foto con tus palabras'), done: opened('Comparar la foto con tus palabras') },
  { t: 'Escribe <b>Ukraine</b> y <b>Kazakhstan</b> (en inglés, como los entiende el modelo), cada uno en una línea.', h: 'Hacen falta dos líneas o más. El modelo dice cuál encaja mejor, no si alguna es correcta.', at: '.res-side textarea', text: LINES },
  { t: 'Haz clic en <b>Comparar</b>.', h: 'Con tu propia foto esto descarga otros 96 MB, una sola vez.', at: named('Comparar'), done: () => $('.res-side .bd-row') },
  { t: () => `Aquí <b>${txt('.res-side .bd-row .t')}</b> obtiene ${txt('.res-side .bd-row .bd-val')}.`, h: () => `Tus líneas se reparten el 100% entre ellas, aunque ninguna encaje. En la lista de países, ${LINES.split('\n').map(c => `${ES[c]} tiene ${share(ES[c])}`).join(' y ')}. Nadie ha probado con qué frecuencia esta forma de preguntar acierta.`, at: () => $('.res-side textarea').closest('.stack'), look: true },
  { t: 'Ahora mira el <b>cartel azul</b>.', h: `${cut('314 221.5 90 34', 'El cartel: ЧЕРНІГІВСЬКОЇ МІСЬКОЇ РАДИ')}La última línea significa «del concejo municipal de Chernígov». Chernígov es una ciudad del norte de Ucrania. En este kit, el Lector de texto y HRC Traducir ayudan con palabras así.`, at: '.stage', look: true },
  { t: 'Haz clic en <b>Una pista visible</b>.', h: 'Es para algo de la foto que apunta a un país, cuando no estás seguro de ello.', at: sum('Una pista visible'), done: opened('Una pista visible') },
  { t: 'Escribe <b>Ucrania</b>.', h: 'También puedes consultar un prefijo telefónico, una placa o el lado de la calle por el que se conduce.', at: '.res-side input[type=search]', text: 'Ucrania' },
  { t: 'Haz clic en <b>Buscar</b>.', h: '', at: named('Buscar'), done: () => $('.match .btn') },
  { t: 'Haz clic en <b>Usar</b>.', h: 'Todos los demás países cuentan entonces una décima parte. Siguen en la lista, porque una pista se puede leer mal.', at: '.match .btn', before: keep, done: () => $('.ev') && share('Ucrania') !== was[1] && idle() },
  { t: () => `Ucrania tiene ahora <b>${share('Ucrania')}</b>.`, h: () => `Tenía ${was[1]} antes de la pista. Los lugares y las zonas azules también cambiaron. Sin la marca junto a la pista, todo queda como antes.`, at: '.headline', look: true },
  { t: 'Elige <b>Ucrania</b> en esta lista.', h: 'El cartel nombra la ciudad, así que no hace falta conservar los otros países. Ahora quedan fuera.', at: '#only', pick: 'UA', done: () => only() },
  { t: 'Ahora los cinco lugares están <b>en Ucrania</b>.', h: () => `Chernígov está a ${near()[0]} km del más cercano, el lugar ${near()[1]}. El modelo te da una región. El nombre de la ciudad salió del cartel.`, at: '.leads', look: true },
  { t: () => begun === 'Ucrania' ? 'El modelo tenía <b>Ucrania primero</b> desde el principio.' : `Al principio el modelo tenía <b>${begun}</b> primero.`, h: () => `El primer país fue el correcto en el ${per100('h-countries')}% de todas las fotos de prueba, y en ${test[1]} de las ${test[0]} de Ucrania. La primera página tiene esto para cada país en crisis, en «Cómo funciona». Consulta el que te salga.`, at: '[aria-labelledby=h-countries]', look: true, skip: () => !test[1] },

  // ---------------------------------------------------------------- 5
  { part: 'Comprobarlo', enter: known, t: 'Haz clic en <b>Datos del archivo</b>.', h: 'Una foto recién salida de un teléfono suele guardar la hora, y a veces el lugar.', at: sum('Datos del archivo'), done: opened('Datos del archivo') },
  { t: 'Este archivo no tiene <b>datos de cámara</b>.', h: 'Viene de la web, y los sitios web quitan esos datos. Si un archivo indica un lugar, la herramienta primero lo oculta, para que leas el resultado sin él. Ese lugar puede estar mal o haber sido cambiado.', at: () => sum('Datos del archivo')()?.parentElement, look: true },
  { t: '<b>Abrir en Geolocator</b> sigue desde un lugar.', h: 'Allí comparas la foto con imágenes satelitales y sombras. Aquí buscarías la clínica en Chernígov. Solo eso demuestra dónde se tomó la foto.', at: '.lead .links a', look: true },
  { t: 'Haz clic en <b>Modelo en este dispositivo</b>.', h: 'Allí puedes elegir un modelo más grande. El texto dice cómo les fue a los dos en la prueba. También puedes quitar el modelo de este navegador.', at: sum('Modelo en este dispositivo'), done: opened('Modelo en este dispositivo') },

  // ---------------------------------------------------------------- 6
  { part: 'Guardarlo', enter: known, t: 'Guarda lo que tienes <b>aquí</b>.', h: 'La lámina resumen muestra la foto, el mapa y las cifras. El texto es para tus notas y el archivo JSON para otros programas. Cada uno dice qué ajustaste y cómo se probó la herramienta.', at: '.exp-btns', look: true, free: true },
  ...toCase('Ofrece los cinco lugares, cada uno con su parte del peso. Los tres primeros están marcados.')
];

export const end = { t: 'El modelo dio una región. El cartel dio la ciudad.', h: 'Pruébalo con una foto cuyo lugar conozcas y mira cuánto se desvía. Después úsalo con una que no conozcas, y primero busca en ella algo escrito.' };
