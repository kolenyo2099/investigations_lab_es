// The register: one entry per tool. index.html renders this table, so a tool is
// added, renamed or retired here and nowhere else. Keep `url: './<folder>/'` as is:
// deploy/sync-to-kit.sh rewrites those links to the kit's slugs.
// files: what happens to your files; custody:true only when they never leave the device.
// takes: what a person can bring to it (keys of HAVE); empty for tools that suit any material.
// download: the first download before the tool works, as stated by the tool itself.
const SHEETS = 'https://kolenyo2099.github.io/investigations_lab_es/sheets/';
const TOOLS = [
    {
        id: 'queryforge', name: 'QueryForge', stage: 'find', takes: ['topic'], url: './queryforge/',
        summary: 'Arma búsquedas web sistemáticas en los medios de un país y lleva la cuenta de las búsquedas que ya hiciste.',
        files: 'Tu plan de búsqueda se guarda en este navegador.', custody: true,
        contacts: 'Datos de medios de Wikidata y GitHub; cada búsqueda se abre en Google en una pestaña nueva cuando la ejecutas.',
        download: 'Ninguna',
        read: [['searching', 'Buscar datos: un marco para descubrirlos'], ['sweep', 'Hacer una búsqueda de barrido sistemática']]
    },
    {
        id: 'case', name: 'Expediente', stage: 'preserve', takes: [], url: './case/',
        summary: 'Guarda lo que encuentra cada herramienta en un solo registro cifrado: las fuentes con sus huellas digitales, quién verificó qué y cómo, una cronología, un mapa y un informe que remite cada afirmación a su fuente.',
        files: 'El caso se cifra con tu frase de contraseña y se guarda en este navegador. Expórtalo para conservar una copia; una frase olvidada no se puede recuperar.', custody: true,
        contacts: 'Con nada, salvo que pidas un mapa de fondo, que muestra a OpenStreetMap la zona que miras.',
        download: 'Ninguna',
        read: [['archiving', 'Fundamentos de archivado']]
    },
    {
        id: 'keepsake', name: 'Keepsake', stage: 'preserve', takes: ['page', 'posts'], url: './keepsake/',
        summary: 'Conserva una página web como evidencia desde tu propio navegador: una imagen de arriba abajo, su código, imágenes y videos, una huella digital de cada archivo, dos sellos de tiempo independientes y un informe con lo que pide el Protocolo de Berkeley.',
        files: 'La página se copia dentro de tu navegador y tú guardas el archivo en tu computadora.', custody: true,
        contacts: 'Al sellar un archivo, y solo hasta donde aceptes: dos servicios de sellado de tiempo, que reciben la huella y nada más; Cloudflare, para las direcciones de internet de tu computadora y del sitio; y el registro público de nombres de dominio.',
        download: 'Ninguna',
        read: [['archiving', 'Fundamentos de archivado']]
    },
    {
        id: 'geolocator', name: 'Geolocator', stage: 'verify', takes: ['photo', 'video', 'place'], url: './geolocator/',
        summary: 'Comprueba dónde y cuándo se tomó una foto o un video superponiéndolo a mapas, imágenes satelitales, fotos a nivel de calle y ángulos del sol.',
        files: 'Tu imagen se queda en tu computadora; los proyectos se guardan en un archivo que tú conservas.', custody: true,
        contacts: 'Teselas de mapa de OpenStreetMap, Carto y Esri; topónimos de Nominatim; elementos del mapa de Overpass; fotos a nivel de calle de Panoramax cuando las abres; imágenes satelitales de Google si las eliges, lo que permite a Google ver la zona que miras.',
        download: 'Ninguna',
        read: [['verification', 'Verificación digital']]
    },
    {
        id: 'same-same', name: 'Same Same', stage: 'verify', takes: ['photo', 'video', 'audio'], url: './same-same/',
        summary: 'Encuentra copias de un video o una foto y ve qué se cambió, y alinea grabaciones de un mismo momento por su sonido para verlas juntas.',
        files: 'Tus archivos se quedan en tu computadora.', custody: true,
        contacts: 'Con nada.',
        download: 'Ninguna',
        read: [['verification', 'Verificación digital']]
    },
    {
        id: 'standpoint', name: 'Standpoint', stage: 'verify', takes: ['photo', 'video'], url: './standpoint/',
        summary: 'Averigua dónde estaba una cámara marcando los mismos puntos en la foto y en un mapa o imagen satelital; después mide personas, carteles, muros y distancias en la imagen, o reconstruye la escena en 3D. Cada respuesta viene con un margen. No necesita Street View.',
        files: 'Tus archivos se quedan en tu computadora.', custody: true,
        contacts: 'OpenStreetMap, OpenFreeMap y, para las imágenes satelitales y sus fechas, Esri. Pueden ver qué zona miras y los lugares que buscas. La lista de imágenes antiguas viene del servidor de Esri en Amazon.',
        download: 'Ninguna',
        read: [['verification', 'Verificación digital']]
    },
    {
        id: 'autobolt', name: 'AutoBolt', stage: 'verify', takes: ['photo'], url: './autobolt/',
        summary: 'Sombrea la parte del mundo donde probablemente se tomó una foto y te da cinco lugares para revisar en Geolocator. En nuestras fotos de prueba al aire libre, la mitad de sus primeras opciones quedaron a más de 190 km, así que te dice dónde mirar y nunca dónde se tomó la foto.',
        files: 'Tu foto se queda en tu computadora.', custody: true,
        contacts: 'Hugging Face, una vez, para el modelo StreetCLIP (licencia no comercial), y jsDelivr, una vez, para el programa que lo ejecuta.',
        download: '167 MB + 29 MB',
        read: [['verification', 'Verificación digital']]
    },
    {
        id: 'skyline', name: 'Skyline Finder', stage: 'verify', takes: ['photo'], url: './skyline/',
        summary: 'Sugiere dónde se tomó una foto con montañas comparando la línea del horizonte que trazas con el terreno alrededor de un punto que eliges. También indica cuántos lugares encajan más o menos igual de bien.',
        files: 'Tu foto se queda en tu computadora.', custody: true,
        contacts: 'Elevación de Mapterhorn, o de Amazon si Mapterhorn no responde, y teselas de mapa de Esri y OpenStreetMap para la zona que exploras. Las palabras de una búsqueda de lugares van a OpenStreetMap. Lugares de Overpass solo si los pides.',
        download: 'Ninguna',
        read: [['verification', 'Verificación digital']]
    },
    {
        id: 'kiln', name: 'Kiln', stage: 'verify', takes: ['place'], url: './kiln/',
        summary: 'Encuentra en imágenes satelitales lugares que se parecen a uno que elijas, que cambiaron entre dos fechas o que encajan con unas cuantas celdas que etiquetes.',
        files: 'No usa archivos tuyos. La zona que dibujas se envía para obtener los datos de imágenes.', custody: false,
        contacts: 'Source Cooperative y Element84 para los embeddings de Sentinel-2 de la zona que dibujas; Nominatim para buscar lugares; Esri para el mapa base.',
        download: 'Varía; se muestra antes',
        read: [['verification', 'Verificación digital']]
    },
    {
        id: 'ch-ch-changes', name: 'Ch-Ch-Changes', stage: 'verify', takes: ['place'], url: './ch-ch-changes/',
        summary: 'Encuentra dónde y cuándo cambió el terreno diciendo con tus palabras qué cambió y buscando en imágenes satelitales de una zona que elijas. En 29 de 33 zonas con un cambio conocido, el primer resultado fue correcto.',
        files: 'No usa archivos tuyos. Tus palabras se quedan en tu navegador; la zona que eliges se envía para obtener las imágenes.', custody: false,
        contacts: 'Hugging Face, una vez, para el modelo GeoRSCLIP; jsDelivr para las bibliotecas de código; Element84 Earth Search para imágenes Sentinel-2 de la zona que eliges; Open-Meteo para buscar lugares; Esri para el mapa base.',
        download: '150 MB',
        read: [['verification', 'Verificación digital']]
    },
    {
        id: 'embedscape', name: 'EmbedScape', stage: 'analyze', takes: ['text', 'posts', 'photo', 'video', 'audio'], url: './embedscape/',
        summary: 'Suelta una mezcla de publicaciones, documentos, fotos, sonido y video, y mira qué elementos tratan de lo mismo, entre distintos idiomas y medios.',
        files: 'Tus archivos se quedan en tu computadora.', custody: true,
        contacts: 'Hugging Face, una vez, para el modelo; jsDelivr y SheetJS para las bibliotecas de código.',
        download: '207 MB para texto, hasta 505 MB con fotos y sonido'
    },
    {
        id: 'jepajepa', name: 'Jepa! Jepa!', stage: 'analyze', takes: ['photo', 'video'], url: './jepajepa/',
        summary: 'Agrupa una colección de imágenes y videos por similitud visual y busca en ella con una imagen o una descripción.',
        files: 'Tus imágenes se quedan en tu computadora.', custody: true,
        contacts: 'Hugging Face para un modelo de imágenes y, la primera vez que buscas por descripción, para un modelo de texto de unos 320 MB; jsDelivr para el código que los ejecuta.',
        download: '95 MB'
    },
    {
        id: 'videologue', name: 'Videologue', stage: 'analyze', takes: ['video'], url: './videologue/',
        summary: 'Cataloga las personas, los rostros, los vehículos y otras cosas que aparecen en tus videos, reúnelos en colecciones y exporta hojas de contacto que indican el archivo de origen y el momento. Sus detectores de armas y víctimas no están validados, así que trata lo que sugieran como pistas por comprobar.',
        files: 'Tus videos se quedan en tu computadora.', custody: true,
        contacts: 'Hugging Face para los modelos, con uno más de unos 360 MB si le pides que encuentre algo que describes; jsDelivr para el código que los ejecuta.',
        download: '150 MB'
    },
    {
        id: 'ocr', name: 'Lector de texto', stage: 'analyze', takes: ['photo', 'text'], url: './ocr/',
        summary: 'Convierte escaneos, carteles y capturas de pantalla en texto que puedes corregir junto a la imagen y después traducir o buscar. Lee letra impresa, no manuscrita, y puede leer mal nombres y números.',
        files: 'Tus imágenes se quedan en tu computadora.', custody: true,
        contacts: 'jsDelivr para el lector y un archivo por cada idioma.',
        download: '4 MB + de 1 a 13 MB por idioma'
    },
    {
        id: 'brag', name: 'B-RAG', stage: 'analyze', takes: ['text'], url: './b-rag/',
        summary: 'Busca en tus propios documentos: encuentra los pasajes que responden una pregunta o todas las menciones de un nombre. La respuesta redactada es opcional; abre cada pasaje que cite antes de fiarte de ella.',
        files: 'Tus documentos se quedan en tu computadora.', custody: true,
        contacts: 'Hugging Face, una vez, para los modelos; jsDelivr para las bibliotecas de código.',
        download: '165 MB; 1,8 GB más para respuestas redactadas'
    },
    {
        id: 'transcriber', name: 'HRC Transcribir', stage: 'analyze', takes: ['audio', 'video'], url: './transcribe/',
        summary: 'Transcribe audio y video en muchos idiomas. Las transcripciones automáticas pueden contener texto inventado, así que coteja cada cita con el audio.',
        files: 'Tu grabación se queda en tu computadora.', custody: true,
        contacts: 'Hugging Face, una vez, para el modelo Whisper; jsDelivr para las bibliotecas de código.',
        download: '564 MB, u 865 MB sin tarjeta gráfica'
    },
    {
        id: 'translate', name: 'HRC Traducir', stage: 'analyze', takes: ['text'], url: './translate/',
        summary: 'Traduce texto y documentos entre más de 200 idiomas. La calidad varía mucho de un idioma a otro, así que revisa los pasajes importantes con alguien que hable el idioma.',
        files: 'Tu texto se queda en tu computadora.', custody: true,
        contacts: 'Hugging Face, una vez, para los modelos; jsDelivr para las bibliotecas de código.',
        download: '900 MB'
    },
    {
        id: 'surfer', name: 'Schuim Surfer', stage: 'analyze', takes: ['posts'], url: './surfer/',
        summary: 'Busca señales de comportamiento coordinado en datos de redes sociales recopilados con Zeeschuimer. Son señales para investigar, no pruebas.',
        files: 'Tus datos se quedan en tu computadora.', custody: true,
        contacts: 'Hugging Face, una vez, para un modelo de texto, si ejecutas la comprobación opcional de similitud de texto.',
        download: '135 MB, opcional'
    },
    {
        id: 'events', name: 'Explorador de datos de eventos', stage: 'analyze', takes: ['events'], url: './events/',
        summary: 'Explora en un mapa datos de conflictos y protestas de ACLED, UCDP, GDELT o de tu propia hoja de cálculo.',
        files: 'Tu archivo se lee en el navegador y nunca se sube a ningún servidor.', custody: true,
        contacts: 'Con nada, salvo que elijas un mapa base de Esri, cuyas teselas le muestran a Esri la zona que miras.',
        download: 'Ninguna'
    },
    {
        id: 'censorama', name: 'Censorama', stage: 'protect', takes: ['video'], url: './censorama/',
        summary: 'Mira un video con las personas que parecen heridas o muertas cubiertas, o con todas cubiertas, mientras el resto sigue visible. Puede pasar por alto a algunas personas. Requiere Chrome o Edge en una computadora.',
        files: 'Tu video se queda en tu computadora.', custody: true,
        contacts: 'Hugging Face para los modelos y jsDelivr para una biblioteca de código, en la primera visita.',
        download: 'Unos 260 MB, una sola vez',
        read: [['threat-modeling', 'Modelado de amenazas psicosociales']]
    },
    {
        id: 'hrcshare', name: 'HRC Share', stage: 'protect', takes: [], url: './hrcshare/',
        summary: 'Envía un archivo directamente de un navegador a otro, sin subirlo a un servicio en la nube. Se abre con una contraseña del laboratorio.',
        files: 'Tu archivo va directo al navegador que lo recibe, nunca a un servicio en la nube.', custody: false,
        contacts: 'Con nada en la misma red. Entre redes distintas, un servidor público de Google ayuda a que los dos navegadores se encuentren, lo que revela ambas direcciones IP a Google.',
        download: 'Ninguna'
    }
];

const STAGES = { frame: [1, 'Enfocar'], find: [2, 'Encontrar'], preserve: [3, 'Preservar'], verify: [4, 'Verificar'], analyze: [5, 'Analizar'], protect: [6, 'Proteger'] };
const HAVE = { page: 'Una página web', photo: 'Una foto', video: 'Un video', audio: 'Una grabación', text: 'Documentos o texto', posts: 'Publicaciones en redes', events: 'Una lista de eventos', place: 'Un lugar', topic: 'Un tema' };
const SHIELD = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.2 2.5 3.2v4.2c0 3.4 2.3 6.1 5.5 7.4 3.2-1.3 5.5-4 5.5-7.4V3.2Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="m5.4 8.1 1.8 1.8 3.4-3.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const rows = document.getElementById('rows');
const filter = document.getElementById('filter');

function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
}

function row(tool) {
    const [n, label] = STAGES[tool.stage];
    const tr = el('tr');
    tr.dataset.stage = tool.stage;
    const th = el('th', 'tname', tool.name);
    th.scope = 'row';
    const stage = el('td', 'tstage');
    stage.append(el('span', 'num', String(n)), ' ' + label);

    const what = el('td', 'twhat');
    what.append(el('p', null, tool.summary));
    const files = el('p', tool.custody ? 'tfiles mk-custody' : 'tfiles');
    if (tool.custody) files.insertAdjacentHTML('afterbegin', SHIELD);
    files.append(el('span', null, tool.files));
    what.append(files);
    what.dataset.tool = tool.url.split('/')[1];
    if (tool.read) {
        const read = el('p', 'tread', 'Lee antes: ');
        tool.read.forEach(([id, title], i) => {
            if (i) read.append(', ');
            const a = el('a', null, title);
            a.href = `${SHEETS}${id}.html`;
            read.append(a);
        });
        what.append(read);
    }

    const open = el('a', 'btn pri lg', 'Abrir');
    open.href = tool.url;
    open.setAttribute('aria-label', `Abrir ${tool.name}`);
    const go = el('td', 'topen');
    go.append(open);
    const contacts = el('td', 'tcontacts', tool.contacts), dl = el('td', /\d/.test(tool.download) ? 'tdl mono' : 'tdl', tool.download);
    contacts.dataset.h = 'Se conecta con'; dl.dataset.h = 'Primera descarga';
    tr.append(th, stage, what, contacts, dl, go);
    return tr;
}

rows.replaceChildren(...TOOLS.map(row));

// The tools with an example that people do step by step (learn/examples.js) get a line for it.
if (location.protocol !== 'file:') import('./learn/examples.js').then(({ EXAMPLES }) => EXAMPLES.forEach(e => {
    const what = rows.querySelector(`[data-tool="${e.id}"]`), p = el('p', 'tread', 'Aprende: '), a = el('a', null, 'paso a paso, con un ejemplo');
    a.href = `./learn/?${e.id}`; a.title = e.what; p.append(a); what?.append(p);
})).catch(() => {});

// Two ways in: what you have, and the stage of the method. Both narrow the same table.
const pick = { have: '', stage: '' };
const draw = () => {
    let n = 0;
    rows.querySelectorAll('tr').forEach((tr, i) => {
        const t = TOOLS[i], on = (!pick.have || t.takes.includes(pick.have)) && (!pick.stage || t.stage === pick.stage);
        tr.hidden = !on; n += on;
    });
    document.querySelectorAll('.filter button').forEach(b => b.setAttribute('aria-pressed', String(pick[b.dataset.k] === b.value)));
    const some = pick.have || pick.stage;
    document.getElementById('shown').textContent = !some ? `Las ${TOOLS.length} herramientas` : n ? `${n} de ${TOOLS.length} herramientas` : 'Ninguna herramienta cumple ambas opciones. Elige «Cualquier cosa» o «Todas las etapas» para ampliarlas.';
    document.querySelector('.tbox').hidden = !n;
};
const chip = (k, value, ...kids) => {
    const b = el('button');
    b.type = 'button'; b.value = value; b.dataset.k = k; b.append(...kids);
    b.onclick = () => { pick[k] = value; draw(); };
    return b;
};
document.getElementById('have').replaceChildren(chip('have', '', 'Cualquier cosa'), ...Object.entries(HAVE).map(([k, t]) => chip('have', k, t)));
filter.replaceChildren(chip('stage', '', 'Todas las etapas'), ...Object.keys(STAGES).filter(s => TOOLS.some(t => t.stage === s)).map(s => chip('stage', s, el('span', 'num', String(STAGES[s][0])), ' ' + STAGES[s][1])));
draw();
