// The poisoned turkeys of Thanksgiving 2015: from a table of posts to two groups of accounts, their posts, and a verdict. The
// posts are real (surfer/samples/thanksgiving-2015.csv), and every number is what Surfer works out from them there and then.
import { win, $, all, until, sleep, seen, put, file, give, drag, clickAt, way, toCase } from '../tool.js';

const K = () => win.kitLearn, busy = () => $('#loading').classList.contains('active'), idle = async () => { await sleep(150); await until(() => !busy(), 60000); }, screen = (id) => win.document.body.dataset.screen === id;
let minute = new Set(); // the accounts found with 1 minute
const n = (x) => Math.round(x).toLocaleString('es'), found = () => K().found, people = () => n(found().suspiciousUsers.size), chance = () => n(found().chanceAccounts);
const flip = () => $('.side-flip'), phone = () => seen(flip()), panel = (open) => { if (phone() && $('#scr-work').classList.contains('side-open') !== open) flip().click(); }; // on phones the settings are behind a button

// The tool as it is at the beginning of a part
const read = async () => { await until(() => K() && $('#file-input')); give($('#file-input'), await file('samples/thanksgiving-2015.csv', 'thanksgiving-2015.csv', 'text/csv')); await until(() => $('#csv-mapper-modal.active'), 15000); };
const explore = async () => { await read(); put('#csv-date-format', 'us'); $('#csv-import').click(); await until(() => screen('scr-check'), 15000); $('#open-explorer-btn').click(); await idle(); };
const check = async () => { await explore(); $('#cib-btn').click(); await until(found, 60000); await idle(); };

const settings = { t: 'Haz clic en <b>Ajustes y filtros</b>.', h: 'En una pantalla pequeña están detrás de este botón.', at: flip, skip: () => !phone() || $('#scr-work').classList.contains('side-open'), done: () => $('#scr-work').classList.contains('side-open') };
const look = (t, h, was = () => true) => ({ t, h, at: '#cib-btn', before: () => panel(false), done: () => found() && !busy() && was() }), again = (w, h = '') => look('Haz clic en <b>Buscar de nuevo</b>.', h, () => found().window === w);
const within = (v, t, h = '') => ({ t, h, at: '#time-window', pick: v }), modal = () => $('#node-modal').style.display === 'flex', close = { t: 'Haz clic en <b>Cerrar</b>.', at: '#modal-close', done: () => !modal() };
const account = (name, t, h) => ({ t, h, at: `#cib-results [data-account="${name}"]`, done: () => modal() && $('#modal-title').textContent === `@${name}` }), compare = (name, t, h) => ({ t, h, at: `.comparison-link[data-username="${name}"]`, done: () => !!$('#back-to-single') });

// Where a dot of the network is on the screen. Asked for in every frame, and slow to read, so the answer is kept for a moment
let dotAt = null, asked = 0;
const dot = (id) => () => {
  if (performance.now() - asked < 150) return dotAt; asked = performance.now(); const v = K().viz, i = v.nodeIndex.get(id), p = v.graph.getPointPositions(), r = $('#network-canvas').getBoundingClientRect();
  const [x, y] = v.graph.spaceToScreenPosition([p[2 * i], p[2 * i + 1]]); return dotAt = Number.isFinite(x) ? [r.left + x, r.top + y] : null;
};
const still = async () => { const v = K().viz; v.graph.pause(); v._autoFit = false; v.graph.fitView(0, .12); await sleep(200); }; // the dots keep moving for a while, and nobody can hit one that moves
const STORY = 'url_en.wikipedia.org/wiki/2015_New_York_poisoned_turkey_incident';
const chart = () => $('#timeline-body canvas'), day = (d) => () => { const r = chart().getBoundingClientRect(), x = K().time._xForSec(Date.parse(`2015-11-${d}Z`) / 1000, r.width); return [r.left + Math.max(6, x), r.top + r.height / 2]; };

const WORDS = /This tradegy is on/, post = () => all('#modal-body .post').find(p => WORDS.test(p.textContent)), others = () => /\d+/.exec(post()?.querySelector('.same')?.textContent)?.[0];
const WHY = 'La misma oración con el mismo error de tecleo que otras 7 cuentas. Los mismos 4 enlaces que @PETER_DOWNS_UP, cada uno con menos de un minuto de diferencia. No encontré una razón común que lo explique.';

const judge = () => { K().account('RADEKESOFIA'); if (!$('.verdict input:checked')) { $('.verdict input[value=coordinated]').click(); put('.verdict textarea', WHY); } $('#modal-close').click(); }; // for those who left out part 4: without a verdict there is nothing to save to a case

export default [
  { part: 'Abrir el archivo', t: 'Haz clic en <b>Elegir un archivo</b> y abre la tabla.', h: '6463 publicaciones en Twitter de la semana de Acción de Gracias de 2015. Twitter informó después al Congreso de Estados Unidos que la Agencia de Investigación de Internet de Rusia manejaba estas cuentas. ¿Cuáles actuaron juntas? El ejemplo pone el archivo por ti.', at: () => $('#file-input').closest('label'), instead: true, run: read, done: () => seen($('#csv-mapper-modal')) },
  { t: 'Mira las primeras filas: <b>una fila por cada publicación</b>.', h: 'Quién la escribió, cuándo, qué dice y sus enlaces. Desplaza la tabla hacia un lado para verlo todo. Dos cuentas tienen el mismo titular en el mismo minuto. Recuérdalo.', at: '#csv-preview', look: true, free: true },
  { t: 'Surfer deduce qué <b>columna</b> contiene qué. Compáralo con las filas.', h: 'Los campos con asterisco son obligatorios. «Author ID» está vacío: este archivo no tiene un número por cuenta, así que se usan los nombres. Vale la pena mirar «Links in the post», porque Surfer compara los enlaces.', at: '#csv-mapping-grid', look: true, free: true },
  { t: 'En «Formato de fecha y hora», elige <b>EE. UU. (MM/DD/AAAA HH:mm:ss)</b>.', h: 'Las filas dicen 11/23/2015. No hay mes 23, así que el mes va primero. Con el formato equivocado, los días quedan mal o faltan.', at: '#csv-date-format', pick: 'us', before: () => $('#csv-date-format').scrollIntoView({ block: 'center' }) },
  { t: 'Haz clic en <b>Leer el archivo</b>.', at: '#csv-import', done: () => screen('scr-check') && !busy() },
  { t: 'Surfer dice lo que <b>entendió</b>.', h: 'Compara las publicaciones, cuentas y días con lo que sabes de tu archivo. Aquí las horas son exactas solo al minuto. No hay republicaciones, porque el ejemplo las deja fuera.', at: '#scr-check .rev > div', look: true },
  { t: 'Haz clic en <b>Abrir el explorador</b>.', at: '#open-explorer-btn', done: () => screen('scr-work') && !busy() },

  { part: 'Echar un vistazo', enter: explore, t: '<b>Publicaciones a lo largo del tiempo</b>: cada barra es cerca de una hora.', h: 'Debajo del gráfico ves cuándo se publicó más. Las 00:35 UTC son las 19:35 en Nueva York, la noche de Acción de Gracias. ¿De qué trataban todas esas publicaciones?', at: '#timeline-strip', look: true, before: () => panel(false) },
  settings,
  { t: 'En «Conectar cuentas por», elige <b>Enlaces compartidos</b>.', h: 'Al principio la red muestra quién nombra a quién, pero estas publicaciones casi no nombran a nadie. Así que conecta cada cuenta con los enlaces que publicó.', at: '#network-type', pick: 'urlCoshare', after: idle },
  { t: 'Cada <b>punto</b> es una cuenta o un enlace.', h: 'Una cuenta rodeada de un anillo de enlaces propios publica lo que nadie más publica. En un lugar, decenas de cuentas se amontonan alrededor de los mismos pocos enlaces. «Buscar comunidades», en los ajustes, colorea esos grupos.', at: '.graph-area', look: true, free: true, before: async () => { panel(false); if (!way.quick) await sleep(2500); } },
  { t: 'Haz clic en el <b>punto verde</b> del montón.', h: 'Es un enlace que muchas de ellas publicaron.', at: '#network-canvas', before: still, spot: dot(STORY), run: () => K().viz.config.onNodeClick(K().viz.nodes[K().viz.nodeIndex.get(STORY)]), done: modal },
  { t: 'Todas las <b>publicaciones con este enlace</b>. Lee algunas.', h: 'Dicen que pavos de «Koch Farms», vendidos por Walmart, intoxicaron a gente en Nueva York. El departamento de agricultura de Estados Unidos y las autoridades de salud de Nueva York no encontraron ningún caso así, informó la revista Food Processing en 2018.', at: '#modal-body .posts', look: true, free: true },
  close,

  { part: 'Buscar coordinación', enter: explore, ...look('Haz clic en <b>Buscar coordinación</b>.', 'Para cada par de cuentas, Surfer cuenta cuántas veces publicaron ambas con menos de un minuto de diferencia, y cuántas publicaron el mismo enlace en menos de un minuto. Después mueve todas las publicaciones hasta una hora al azar y vuelve a contar, 20 veces.') },
  { t: () => `<b>${people()} cuentas</b> en ${found().groups.length} grupos actuaron juntas. Por azar serían cerca de ${chance()}.`, h: 'Así que algunas de estas cuentas pueden estar aquí por azar, y la cifra no dice cuáles. Un grupo es donde empieza tu lectura. No prueba nada.', at: '#headline', look: true },
  { t: () => `${n(found().signals.sync.accounts)} cuentas publicaron <b>al mismo tiempo</b>, ${n(found().signals.links.accounts)} publicaron <b>los mismos enlaces</b>.`, h: () => `Al menos ${found().signals.sync.need} veces, y al menos ${found().signals.links.need} enlaces distintos. Surfer fija estos límites por sí mismo, tan altos que el azar explica como mucho 1 de cada 10 pares.`, at: '.sig-list', look: true },
  { t: 'Abajo están los <b>grupos</b>.', h: 'Las cuentas unidas por esos pares forman un grupo. No todas las cuentas de un grupo actuaron juntas con todas las demás.', at: '.sig-groups', look: true },
  { t: 'Más abajo, Surfer puede buscar <b>publicaciones que dicen casi lo mismo</b>.', h: 'Un modelo de lenguaje lee entonces todas las publicaciones a la vista, también las de cuentas sin grupo. Requiere una descarga de 135 MB, así que aquí se omite. Con estas publicaciones tarda cerca de un minuto.', at: '#said-panel', look: true, before: () => $('#said-panel').scrollIntoView({ block: 'center' }) },
  { t: 'En tus propios datos hay <b>una diferencia</b>.', h: () => `Allí la mayoría de las cuentas serán de personas comunes. Aquí las ${n(found().accounts)} están en la lista de Twitter, también las ${n(found().accounts - found().suspiciousUsers.size)} sin grupo. Así que este archivo no puede mostrar con qué frecuencia Surfer nombra por error a una cuenta común.`, at: '#stats', look: true },

  { part: 'Leer las publicaciones', enter: check, ...account('SCREAMYMONKEY', 'Haz clic en <b>@SCREAMYMONKEY</b>.', 'Las cifras no pueden decir por qué unas cuentas actúan juntas. Las publicaciones pueden ayudar. Empieza por el grupo de dos.') },
  compare('SPECIALAFFAIR', 'Actuó junto con una cuenta. Haz clic en <b>@SPECIALAFFAIR</b>.', 'Así se ponen las dos lado a lado.'),
  { t: 'Ambas publicaron <b>los mismos titulares</b> en el mismo minuto.', h: 'Eso puede tener una razón común: una redacción con dos cuentas, o una aplicación que publica en ambas. Busca primero una razón así y pregunta quién maneja las cuentas.', at: '#modal-body .posts', look: true, free: true },
  close,
  { t: 'Ahora el grande. Haz clic en <b>Grupo 2</b>.', h: 'Sesenta cuentas. Muestra doce nombres, y «y 48 más» muestra las demás.', at: '.sig-groups li:nth-child(2) summary', done: () => $('.sig-groups li:nth-child(2) details').open },
  account('RADEKESOFIA', 'Haz clic en <b>@RADEKESOFIA</b>.', 'Nadie puede leer todo de una vez. Toma una cuenta tras otra.'),
  { t: () => `Actuó junto con <b>${all('.comparison-link').length} cuentas</b>.`, h: 'La tabla dice cuántas veces publicaron ambas con menos de un minuto de diferencia, y cuántos enlaces publicaron ambas en menos de un minuto.', at: '#modal-body .together', look: true },
  { t: 'Ahora lee <b>sus publicaciones</b>. Desplázate por la lista.', h: 'Primero versos de canciones. Desde las 23:16, solo pavos envenenados, hasta cuatro publicaciones por minuto. A las 23:19 la familia está bien. A las 00:45 dice «In hospital» (en el hospital), y siguen 16 publicaciones más en 40 minutos.', at: '#modal-body .posts', look: true, free: true },
  { t: 'Busca la publicación <b>«This tradegy is on»</b>.', h: () => `«Tradegy» es un error de tecleo (por «tragedy»). La línea de abajo dice que otras ${others()} cuentas publicaron las mismas palabras, con el mismo error. La gente repite un chiste o un titular. ¿Lo explicaría eso?`, at: post, look: true, before: () => post().scrollIntoView({ block: 'center' }) },
  compare('PETER_DOWNS_UP', 'Compárala con otra cuenta. Haz clic en <b>@PETER_DOWNS_UP</b>.', ''),
  { t: 'Ambas publicaron <b>los mismos 4 enlaces</b>, cada vez con menos de un minuto de diferencia.', h: 'Un foro de cocina, una imagen y dos listas de Wikipedia sobre intoxicaciones alimentarias. Lo que escriben alrededor de los enlaces difiere. La siguiente lista tiene cada vez que ambas publicaron en menos de un minuto.', at: '#modal-body .posts', look: true, free: true },
  { t: 'Haz clic en <b>Volver</b>.', at: '#back-to-single', done: () => modal() && !$('#back-to-single') },
  { t: 'Ahora tu veredicto. Elige <b>Parece coordinada</b>.', h: 'Surfer cuenta; tú juzgas. «No se puede saber» y «Descartada» también son buenas respuestas, si dices por qué.', at: () => $('.verdict input[value=coordinated]').closest('label'), done: () => $('.verdict input[value=coordinated]').checked },
  { t: 'Escribe <b>por qué</b>.', h: 'Di lo que leíste, para que otra persona pueda comprobarlo.', at: '.verdict textarea', text: WHY, any: true },
  close,
  { t: 'Haz clic en <b>Mostrar estas cuentas como red</b>.', at: '#view-coord-network-btn', done: () => $('#network-type').value === 'coordinationNetwork' && !busy() },
  { t: 'Cada <b>punto</b> es una cuenta; cada línea, dos que actuaron juntas.', h: 'Los colores de las líneas están en la leyenda. El par de los titulares queda apartado de las sesenta. Haz clic en un punto para leer las publicaciones de una cuenta. En los ajustes eliges qué significan el color y el tamaño de un punto.', at: '.graph-area', look: true, before: () => sleep(way.quick ? 0 : 2200) },
  { t: 'Haz clic en <b>Tabla</b>.', at: '#view-table-btn', before: () => $('#view-table-btn').scrollIntoView({ block: 'center' }), done: () => seen($('#table-view')) },
  { t: 'Las mismas cuentas como <b>lista</b>.', h: 'Arriba están las que actuaron juntas con más frecuencia. El encabezado de una columna ordena por ella, y una fila abre la cuenta. Así puedes recorrerlas todas y anotar un veredicto para cada una.', at: '#table-view', look: true },

  { part: 'Cambiar los ajustes', enter: check, ...settings },
  { ...within('300', 'En «Margen de tiempo entre sí», elige <b>5 minutos</b>.', '¿Se sostiene el hallazgo con otro ajuste?'), before: () => { minute = found().suspiciousUsers; } },
  again(300),
  { t: () => `<b>${people()} cuentas</b>, y cerca de ${chance()} por azar.`, h: () => `${[...found().suspiciousUsers].filter(u => minute.has(u)).length} de ellas estaban también con 1 minuto. Así que el hallazgo no depende de este único ajuste.`, at: '#headline', look: true },
  settings,
  within('1800', 'Ahora elige <b>30 minutos</b>.'),
  again(1800),
  { t: () => `<b>${people()} cuentas</b>, pero cerca de ${chance()} por azar.`, h: 'Es más de la mitad. En 30 minutos coinciden muchas cuentas que no tienen nada que ver entre sí. Más cuentas no hacen un hallazgo mejor.', at: '#headline', look: true },
  settings,
  within('60', 'Elige otra vez <b>1 minuto</b>.'),
  { t: 'Abajo están los <b>filtros</b>.', h: 'Con un mínimo de interacciones solo cuentan las publicaciones con al menos esos me gusta, comentarios y compartidos. El campo de búsqueda muestra dónde está una cuenta o un hashtag en la red. Los días también se pueden elegir en el gráfico, como en el siguiente paso.', at: () => $('#date-start').closest('.fsec'), look: true },
  { t: 'Arrastra sobre los <b>tres primeros días</b> en el gráfico.', h: 'Así quedan solo las publicaciones del 23 al 25 de noviembre, antes de que empezara la historia.', at: chart, before: () => panel(false), spot: day('23T02:00'), to: day('25T18:00'), run() { return drag(this.spot(), this.to, chart()); }, done: () => $('#date-end').value === '2015-11-25' && !busy() },
  look('Haz clic en <b>Buscar coordinación</b>.', 'Ahora hay otras publicaciones a la vista, así que el resultado anterior desapareció.'),
  { t: () => `En estos días solo <b>${people()} cuentas</b> actúan juntas: el par de los titulares.`, h: 'Las sesenta no aparecen en absoluto. Que un grupo aparezca depende de los días que tenga tu archivo. «No se encontró nada» nunca significa que nadie haya actuado junto.', at: '#headline', look: true },
  { t: 'Haz clic <b>una vez</b> en el gráfico.', h: 'Así vuelven todos los días.', at: chart, before: () => chart().scrollIntoView({ block: 'center' }), spot: day('27T00:30'), run: () => clickAt(day('27T00:30')(), chart()), done: () => !$('#date-start').value && !busy() },

  { part: 'Probar la comprobación', enter: explore, ...settings },
  { t: 'Haz clic en <b>Probar la comprobación</b>.', h: '¿Qué tan pequeño puede ser un grupo para que Surfer aún lo encuentre en este archivo? Pruébalo con un grupo que conozcas.', at: '#synthetic-panel summary', done: () => $('#synthetic-panel').open },
  { t: 'Haz clic en <b>Sembrar el grupo y comprobar</b>.', h: 'Seis cuentas inventadas entran en los datos. Publican juntas 8 veces.', at: '#syn-inject-btn', done: () => !busy() && !!$('#synthetic-report').textContent.trim() },
  { t: () => `Cuentas sembradas encontradas: <b>${$('#synthetic-report b')?.textContent}</b>.`, h: () => (/^0 /.test($('#synthetic-report b')?.textContent) ? 'En un archivo con tanta actividad, 8 veces juntas puede ser azar. Así que un grupo pequeño puede estar en tu archivo sin que se encuentre. Sube los números en los campos de arriba para ver dónde está el límite.' : 'Así que un grupo de este tamaño se encontraría en este archivo. Baja los números en los campos de arriba para ver dónde está el límite.'), at: '#synthetic-report', look: true },
  { t: 'Haz clic en <b>Quitarlas</b>.', h: 'Las publicaciones inventadas no deben entrar en tus resultados. Surfer no exporta nada hasta que desaparecen.', at: '#syn-remove-btn', done: () => !busy() && !seen($('#syn-remove-btn')) },

  { part: 'Guardarlo', enter: explore, ...look('Haz clic una vez más en <b>Buscar coordinación</b>.', 'Para que lo que guardes se cuente solo a partir de las publicaciones reales.'), before: () => { panel(false); judge(); } },
  settings,
  { t: 'Haz clic en <b>Guardar y exportar</b>.', h: 'Hasta ahora nada ha salido de tu dispositivo, y nada se conserva si no lo guardas.', at: '#section-export summary', done: () => $('#section-export').open },
  { t: 'Elige lo que necesites. Cada opción es un <b>archivo</b>.', h: '<b>Proyecto</b>: todo, para continuar después. <b>Informe</b>: los recuentos, cómo se hicieron y las publicaciones que los respaldan. <b>Cuentas</b>: una tabla con tus veredictos. <b>Red</b>: para otros programas.', at: '#section-export .side-stack', look: true, free: true },
  ...toCase('Se ofrecen las cuentas a las que diste un veredicto, cada una con tu razón y sus recuentos.')
];
export const end = { t: 'Así se encontraron los dos grupos.', h: 'Ahora toma datos tuyos. Recopila todas las publicaciones sobre un tema, de todo el mundo y no solo de las cuentas que sospechas. Solo así puedes ver qué es lo común en ese tema.' };
