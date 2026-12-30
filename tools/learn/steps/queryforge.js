// Learn QueryForge: who warned about the two dams above Derna, Libya, before they broke in September 2023? From the first
// words to a search that others can repeat. The outlets come from Media Cloud (CC0) and the GDELT Project.
import { win, all, $, until, seen, named, toCase, put } from '../tool.js';

const EN = 'Derna dam, Derna dams, Wadi Derna', WORDS = [EN, 'سد درنة', 'سدود درنة', 'وادي درنة'].join(', '), DAY = '2023-09-11', PROJECT = 'Presas de Derna', OTHER = 'hizbaltahriralmasry.org', OWN = 'libyaupdate.com';
const NOTE = 'A. Ashoor, 2022, revista de la Universidad de Sebha: alto riesgo de inundaciones, las presas del Wadi Derna necesitan mantenimiento regular. sebhau.edu.ly/journal/jopas/article/view/2137';
const K = () => win.kitLearn, state = () => K().state, on = (l) => l.filter(i => i.on).length, group = (n) => state().groups[n]?.items || [], line = (s) => all('#vaultBody .vitem').find(r => r.textContent.includes(s)), tick = (n) => () => all('#vaultBody .vgroup-head input')[n];
const sites = () => win.allSites().length, plan = () => win.sweepPlan(), pdf = (text) => () => { const e = all('.ledger-entry').find(e => /filetype:pdf/.test(e.textContent)); return e && all('button', e).find(b => b.textContent === text); };
const calm = () => { const e = win.document.activeElement; if (e !== win.document.body) e?.blur(); }; // the tool's own yellow frame around a field would look like the ring
const whole = (id) => () => $(id).addEventListener('mousedown', (e) => { if (win.document.activeElement !== e.target) { e.preventDefault(); e.target.focus(); } }); // wherever a date is pressed, typing begins with its first part
async function quiet(press) { // the tool runs its search, only the tab with Google does not open, so that nobody is led away. The entry in the ledger is made all the same
  const open = win.open, n = K().entries.length; win.open = () => null; try { press(); } finally { win.open = open; } await until(() => K().entries.length > n, 5000);
}
const search = (e) => ({ at: e, instead: true, run: () => quiet(() => (typeof e === 'string' ? $(e) : e()).click()) });

// What the parts before have done, for people who begin later
const ready = async () => { await until(() => K()); await K().ready; };
async function asked() { await ready(); win.openProjects(true); put('#projectName', PROJECT); named('Crear proyecto')().click(); await until(() => !$('#projectDialog').open, 5000); put('#startTerms', 'Derna dam'); named('Crear la consulta')().click(); calm(); }
async function worded() { await asked(); $('#btnClear').click(); put('#termsOr', WORDS); put('#dateUntil', DAY); }
async function looked() { await worded(); $('#opDetails').open = true; $('[data-op-id=filetype]').click(); $('#opAddBtn').click(); await quiet(() => $('#btnSearch').click()); $('#opChips .chip-x').click(); $('#opDetails').open = false; }
async function picked() { await looked(); $('#step0').open = true; $('#doorDb').click(); win.chooseCountry('LY'); await win.runDbFetch(); group(0).find(i => i.domain === OTHER).on = false; win.openVault(false); win.render(); calm(); }
async function listed() { await picked(); put('#dbPick', 'gdelt'); await win.runDbFetch(); for (const i of group(1)) i.on = /liby/.test(i.domain); win.openVault(false); $('#step3').open = true; win.addExtraSite(OWN); calm(); }
async function swept() { await listed(); $('#btnSweep').click(); put('#sweepUnit', 'months'); for (let i = 0; i < 2; i++) await quiet(() => $('#sweepNext').click()); win.closeSweep(); calm(); }

export default [
  // ------------------------------------------------------------------ 1
  { part: 'Hacer una pregunta', enter: ready, before: async () => { await ready(); calm(); }, t: '¿Quién advirtió sobre las presas río arriba de Derna?', h: 'La noche del 10 al 11 de septiembre de 2023 se rompieron dos presas río arriba de la ciudad libia de Derna. Murieron miles de personas. Este ejemplo construye una búsqueda de lo que se escribió sobre las presas antes de esa noche.', at: '#startForm', look: true },
  { t: 'Elige <b>Nuevo proyecto…</b> en <b>Proyecto</b>.', h: 'Cada búsqueda queda anotada en el proyecto al que pertenece. Un proyecto por pregunta las mantiene separadas.', at: '#startProject', pick: '__new', done: () => $('#projectDialog').open },
  { t: `Escribe un nombre para el proyecto, como <b>${PROJECT}</b>.`, h: '', at: '#projectName', text: PROJECT, any: true, after: calm },
  { t: 'Haz clic en <b>Crear proyecto</b>.', h: 'Desde ahora tus búsquedas se anotan allí, con día y hora. En la parte superior de la página puedes cambiar a otro proyecto.', at: named('Crear proyecto'), done: () => !$('#projectDialog').open },
  { t: 'En <b>¿Qué buscas?</b>, escribe <b>Derna dam</b> (presa de Derna, en inglés).', h: 'Empieza con las palabras que se te ocurren primero.', at: '#startTerms', text: 'Derna dam', after: calm },
  { t: 'Haz clic en <b>Crear la consulta</b>.', h: 'Una consulta es lo que le preguntas a un buscador. Si ya tienes una lista para Google, <b>Búsqueda simple</b> la toma tal cual.', at: named('Crear la consulta'), done: () => seen($('#termsAnd')), after: calm },
  { t: 'Lee lo que se le preguntaría a Google.', h: 'A Google se le pide tomar las palabras exactamente como están escritas. A esta consulta se le escapan las páginas sobre «the dams of Derna», porque dice «dam». Y también las páginas en árabe.', at: '#queryCard', look: true },

  // ------------------------------------------------------------------ 2
  { part: 'Encontrar todas las palabras', enter: asked, t: 'Haz clic en <b>Borrar todo</b>.', h: 'En su lugar, escribirás lo mismo de varias formas.', at: '#btnClear', done: () => !$('#termsAnd').value },
  { t: `En <b>Términos de los que basta uno</b>, escribe <b>${EN}</b>.`, h: 'Un wadi es un valle cuyo río suele estar seco. Las dos presas estaban en el Wadi Derna, y algunos textos solo nombran el valle. Los campos de arriba son para palabras que deben estar todas y para una frase exacta.', at: '#termsOr', text: EN },
  { t: 'Agrega los mismos tres en árabe. <b>Hazlo por mí</b> los escribe.', h: 'La mayor parte de lo que se escribe en Libia está en árabe. Pregunta a alguien que hable el idioma qué palabras usa la gente. Una traducción automática es solo un comienzo.', at: '#termsOr', text: WORDS, any: () => /[\u0600-\u06ff]/.test($('#termsOr').value) },
  { t: 'Mira la consulta otra vez.', h: 'OR significa que basta una de ellas. Las palabras entre comillas tienen que ir juntas. Reúne tus propias palabras de la misma forma: singular y plural, otras grafías, nombres antiguos, todos los idiomas.', at: '#queryCard', look: true, before: calm },
  { t: 'En <b>Publicado entre</b>, pon la segunda fecha en <b>11 de septiembre de 2023</b>.', h: 'Desde la inundación, miles de páginas usan las mismas palabras y aparecen primero. «Before» excluye ese día y todo lo posterior.', at: '#dateUntil', before: whole('#dateUntil'), text: '09112023', run: () => put('#dateUntil', DAY), done: () => $('#dateUntil').value === DAY, after: calm },
  { t: 'No confíes solo en la fecha.', h: 'Google a menudo adivina cuándo se publicó una página, y una página modificada después puede tener la fecha equivocada. Busca la fecha en la propia página. Un archivo como Wayback Machine muestra versiones anteriores.', at: '#queryCard', look: true },

  // ------------------------------------------------------------------ 3
  { part: 'Buscar documentos', enter: worded, t: 'Haz clic en <b>Acótala más</b>.', h: 'Una advertencia puede estar en un estudio o en el informe de una autoridad mucho antes de llegar a las noticias. Muchos de estos son archivos PDF.', at: '#opDetails summary', done: () => $('#opDetails').open },
  { t: 'Haz clic en <b>Tipo de archivo</b>.', h: 'Los otros filtros piden una palabra en el titular, en la dirección o en el texto, o excluyen las páginas con cierta palabra.', at: '[data-op-id=filetype]', done: () => seen($('#opPanelSelect')) },
  { t: 'Haz clic en <b>Añadir filtro</b>.', h: 'PDF ya está elegido. La lista de al lado también tiene hojas de cálculo, presentaciones y mapas.', at: '#opAddBtn', done: () => state().operators.length },
  { t: 'Haz clic en <b>Buscar en Google</b>.', h: 'Con tu propia consulta, Google se abre en una pestaña nueva. Aquí se queda cerrado, para que no salgas del ejemplo. La búsqueda se anota igualmente en el <b>Registro de búsquedas</b>.', ...search('#btnSearch') },
  { t: 'Haz clic en la × junto a <b>filetype:pdf</b>.', h: 'El filtro no hace falta para la siguiente búsqueda, que va por las noticias.', at: '#opChips .chip-x', done: () => !state().operators.length },

  // ------------------------------------------------------------------ 4
  { part: 'Elegir los medios', enter: looked, t: 'Haz clic en <b>Buscar dentro de una lista de sitios</b>.', h: 'En toda la web, los sitios grandes aparecen primero y un periódico local pequeño se pierde. Así que la siguiente búsqueda consulta los medios de noticias del país, y solo esos.', at: '#step0 summary', done: () => $('#step0').open },
  { t: 'Haz clic en <b>Explorar bases de fuentes</b>.', h: 'También puedes traer una lista tuya, como hoja de Google o como texto pegado.', at: '#doorDb', done: () => !$('#panelDb').hidden },
  { t: 'En <b>País</b>, escribe <b>Libia</b>.', h: 'La primera base de datos es <b>Media Cloud</b>, un proyecto de investigación que ordena sitios de noticias por país.', at: '#countryPick', text: 'Libia' },
  { t: 'Haz clic en <b>Libia</b> en la lista.', h: 'El número junto a un país indica cuántos sitios tiene allí la base de datos.', at: '#countryList [data-iso=LY]', also: ['#countryPick'], run: () => win.chooseCountry('LY'), done: () => state().country === 'LY', after: calm },
  { t: 'Haz clic en <b>Obtener fuentes</b>.', h: '', at: '#dbFetch', done: () => state().vaultOpen, after: calm },
  { t: () => `Media Cloud tiene <b>${group(0).length} sitios</b> de Libia.`, h: '<b>declarada</b> significa que lo dicen quienes hicieron la lista. Cada dirección es un enlace, para que puedas mirar las que no conoces. Algunas pueden haber desaparecido o pertenecer ahora a otra persona.', at: () => all('#vaultBody .vgroup')[0], look: true },
  { t: `Quita <b>${OTHER}</b>.`, h: 'Haz clic en la casilla de delante. En árabe, la dirección se lee «Partido de la Liberación egipcio». No suena a un medio de noticias libio. Toda lista tiene errores, así que léela línea por línea.', at: () => line(OTHER)?.querySelector('input'), done: () => !group(0).find(i => i.domain === OTHER).on },
  { t: 'Haz clic en <b>Cerrar</b>.', h: '', at: '#vaultCloseBtn', done: () => !state().vaultOpen },
  { t: () => `Ahora se consultan ${sites()} sitios y nada más.`, h: '«site:» seguido de una dirección significa: solo páginas de allí. Desplázate en el cuadro gris para verlos todos. <b>Copiar consulta</b> se la lleva, por ejemplo a un correo.', at: '#queryCard', look: true, free: true },

  // ------------------------------------------------------------------ 5
  { part: 'Revisar una segunda lista', enter: picked, t: 'En <b>Base de datos</b>, elige <b>GDELT</b>.', h: 'Dos listas saben más que una. GDELT recopila noticias de todo el mundo. Una computadora adivinó el país de cada sitio a partir de lo que escribe.', at: '#dbPick', pick: 'gdelt' },
  { t: 'Haz clic en <b>Obtener fuentes</b>.', h: 'La base de datos <b>Wikidata</b> también tiene universidades y autoridades. Se consulta en línea. Entonces se entera del país y del tipo de fuente, pero nunca de tus palabras.', at: '#dbFetch', done: () => group(1).length, after: calm },
  { t: () => `<b>${group(1).length}</b> sitios más, marcados como <b>inferida</b>.`, h: 'Inferida significa adivinada. Recorre los nombres: burgershereandthere.com difícilmente sea un periódico libio. Escribió sobre Libia en algún momento, y la computadora lo puso ahí.', at: () => all('#vaultBody .vgroup')[1], look: true },
  { t: 'Haz clic en la casilla junto al nombre de este grupo.', h: 'Eso los quita todos. Después eliges los buenos.', at: tick(1), done: () => !on(group(1)) },
  { t: 'En el campo <b>Filtrar fuentes</b>, escribe <b>liby</b>.', h: 'Ahora solo ves direcciones que contienen Libia, en inglés o en francés.', at: '#vaultFilter', text: 'liby', after: calm },
  { t: 'Haz clic otra vez en la casilla junto al nombre del grupo.', h: 'Ahora solo cuenta para lo que ves. Así se pierde un medio libio sin Libia en su dirección. En tu propia búsqueda, lee la lista completa.', at: tick(1), done: () => on(group(1)) },
  { t: () => `Haz clic en <b>Cerrar</b>.`, h: () => `Están incluidos ${on(group(1))} de los ${group(1).length}.`, at: '#vaultCloseBtn', done: () => !state().vaultOpen },
  { t: 'Haz clic en <b>Añadir sitios sueltos a mano</b>.', h: 'La lista de GDELT termina en 2021. Los medios más nuevos, o que nadie puso en una lista, los agregas tú.', at: '#step3 summary', done: () => $('#step3').open },
  { t: `Escribe <b>${OWN}</b>.`, h: 'The Libya Update nació en 2021 en Bengasi, la mayor ciudad del este del país, donde también está Derna. También puedes pegar un enlace entero. La herramienta se queda con la parte que necesita.', at: '#domainInput', text: OWN, after: calm },
  { t: 'Haz clic en <b>Añadir sitio</b>.', h: '', at: '#domainAddBtn', done: () => state().extraSites.length },
  { t: () => `Google no puede con ${sites()} sitios a la vez.`, h: () => { const l = win.buildBatches(), n = win.googleWords(win.baseQuery()); return `Lee las primeras 32 palabras e ignora el resto. Tus palabras usan ${n}, y cada sitio usa 1. Así que la herramienta hace ${l.length} búsquedas, llamadas pasadas: la primera con ${l[0].sites.length} sitios y la segunda con ${l[1]?.sites.length}.`; }, at: '#lenWarn', look: true },
  { t: 'Haz clic en <b>Pasada siguiente</b>.', h: 'Esta es la segunda búsqueda: las mismas palabras y el resto de los sitios. Solo las dos juntas están completas.', at: '#bNext', done: () => state().batchIndex === 1 },

  // ------------------------------------------------------------------ 6
  { part: 'Recorrer los meses', enter: listed, t: 'Haz clic en <b>Barrer fechas</b>.', h: 'Una búsqueda de un año entero pone primero las páginas más conocidas, y nadie lee hasta el final. Un barrido pregunta por un periodo corto tras otro.', at: '#btnSweep', done: () => $('#sweepBackdrop').classList.contains('visible'), after: calm },
  { t: 'Revisa el periodo.', h: 'El último día viene de tu consulta: es el anterior al 11 de septiembre. El primero es un año antes. Cámbialo si tu pregunta llega más atrás.', at: '.sweep-inputs', look: true },
  { t: 'En <b>Tamaño de ventana</b>, elige <b>meses</b>.', h: () => `En semanas serían ${plan().total} búsquedas. Elige el tamaño de modo que puedas leer hasta el final lo que encuentra cada búsqueda.`, at: '#sweepUnit', pick: 'months' },
  { t: () => `Este es el plan: <b>${plan().total} búsquedas</b>.`, h: () => `${plan().windows.length} meses y ${plan().passes} pasadas por cada uno. Los números pequeños son las pasadas. Un mes recibe su marca cuando se han ejecutado todas.`, at: '#sweepList', look: true },
  { t: 'Haz clic en <b>Abrir la siguiente búsqueda</b>.', h: 'Aquí también Google se queda cerrado. El primer número se pone azul y la búsqueda entra en el registro.', ...search('#sweepNext') },
  { t: 'Haz clic en el <b>2</b> de la primera línea.', h: 'Puedes hacer las búsquedas en cualquier orden. Lee lo que encuentra cada una antes de abrir la siguiente. La herramienta recuerda lo hecho, así que puedes seguir mañana.', ...search(() => all('.sweep-cell')[1]) },
  { t: '¿Y si un barrido no encuentra nada?', h: 'Entonces Google no muestra ninguna página así. Eso no significa que nadie advirtiera. Los periódicos cierran y sus sitios desaparecen, y mucho se dice solo en Facebook, en la televisión o en una carta.', at: () => all('.sweep-row')[0], look: true },
  { t: 'Haz clic en <b>Cerrar</b>.', h: '', at: '#sweepClose', done: () => !$('#sweepBackdrop').classList.contains('visible') },

  // ------------------------------------------------------------------ 7
  { part: 'Anotarlo y guardarlo', enter: swept, t: 'Haz clic en <b>Registro de búsquedas</b>.', h: 'Contiene todas las búsquedas de este proyecto, las más recientes primero, y cada consulta que guardas para después con <b>Guardar consulta</b>.', at: '#ledgerOpen', done: () => $('#ledgerBackdrop').classList.contains('visible'), after: calm },
  { t: 'Lee la entrada más reciente.', h: 'Ves las palabras, la pasada, el mes y el número de sitios. El número con letras es una huella de la entrada. Dejaría de coincidir si alguien cambiara la entrada después.', at: '.ledger-entry', look: true },
  { t: '¿Quieres ver lo que encuentra Google?', h: 'Esta es la búsqueda de archivos PDF. Haz clic en <b>Repetir</b> y Google se abre en una pestaña nueva. Sus resultados cambian de un día a otro. Vuelve después a esta pestaña, o sigue sin hacerlo.', at: pdf('Repetir'), look: true, free: true },
  { t: 'Haz clic en <b>Añadir nota</b>.', h: 'Anota lo que encontró una búsqueda mientras todavía lo ves.', at: pdf('Añadir nota'), done: () => seen($('.ledger-note-input')) },
  { t: 'Escribe lo que encontraste y dónde.', h: 'Este estudio es real. Salió en 2022, y periodistas lo citaron después de la inundación.', at: '.ledger-note-input', text: NOTE, any: true, after: calm },
  { t: 'Haz clic en <b>Sellar nota</b>.', h: 'La nota también recibe una huella. Las notas posteriores se agregan debajo.', at: named('Sellar nota'), done: () => K().entries.at(-1).event === 'annotation' },
  { t: 'Para una búsqueda sin resultados está <b>Sin resultados</b>.', h: 'Haz clic solo cuando hayas leído los resultados. Muestra lo que ya cubriste, para que nadie tenga que volver a buscar allí.', at: named('Sin resultados'), look: true },
  { t: 'Haz clic en <b>Exportación, verificación y conservación</b>.', h: 'La conservación indica cuánto tiempo se guardan las entradas. También se pueden borrar solas después de 30 o 90 días, o de un año.', at: '#ledgerCard details summary', done: () => $('#ledgerCard details').open },
  { t: 'Haz clic en <b>Verificar la cadena</b>.', h: 'La herramienta vuelve a calcular cada huella y la compara.', at: '#ledgerVerify', done: () => /verificada/.test($('#ledgerStatus').textContent) },
  { t: 'No se cambió nada.', h: 'La última huella representa todo el registro. Anótala en tus notas o envíasela a alguien. Así se podrá comprobar después que el registro sigue siendo el mismo.', at: '#ledgerStatus', look: true },
  { t: 'Llévate el registro.', h: '<b>CSV</b> es una tabla, para la parte de tu informe que dice cómo buscaste. <b>JSONL</b> conserva además lo necesario para comprobar las huellas. Si se borran los datos de este navegador, el registro desaparece.', at: '#ledgerCard details .ledger-toolbar', look: true, free: true },
  { t: 'Haz clic en <b>Listo</b>.', h: '', at: '#ledgerDone', done: () => !$('#ledgerBackdrop').classList.contains('visible') },
  ...toCase('Se ofrecen tus búsquedas, las más recientes primero, con sus notas.')
];

export const end = { t: 'Otras personas pueden repetir y comprobar esta búsqueda.', h: 'Con tu propia pregunta: reúne las palabras en todos los idiomas, lee la lista de sitios línea por línea y anota lo que encontró cada búsqueda, incluso si no encontró nada. Una página que encuentres es una pista. Guarda una copia y comprueba quién la escribió y cuándo.' };
