# QueryForge

QueryForge construye búsquedas precisas en Google para investigaciones. Describes lo que buscas respondiendo preguntas sencillas (términos que deben aparecer todos, términos intercambiables, una frase exacta, un periodo), y arma la consulta de Google, la explica en palabras sencillas y puede limitarla a una lista de sitios: tu propia lista, o los medios, universidades o sitios gubernamentales de un país.

Dos funciones permiten defender una búsqueda en una nota de metodología:

- **Barrido de fechas.** Un periodo largo se divide en ventanas de días, semanas o meses, y la consulta se ejecuta una vez por ventana. Una lista larga de sitios también se divide en pasadas, porque Google solo lee las primeras 32 palabras de una consulta. El progreso se sigue por pasada y por ventana, y el barrido solo se da por completo cuando todas las pasadas se han ejecutado en todas las ventanas. Empieza con el periodo de la consulta. Las fechas cambiadas en el barrido se mantienen hasta que cambien las de la consulta.
- **Registro de búsquedas.** Cada consulta que guardas o ejecutas queda anotada, por proyecto, en un registro encadenado con hashes en este navegador. Se puede verificar y exportar como JSONL o CSV.

## Cómo ejecutarlo

Es un solo archivo estático, `index.html`, más `data/`. Sirve la carpeta por HTTP (abrir el archivo directamente bloquea la carga de los datos locales), por ejemplo desde la carpeta `tools`:

    python3 -m http.server 8000

y abre `http://localhost:8000/queryforge/`. Enlaza `../shared/toolkit.css` para el aspecto del kit.

## El ejemplo

«Apréndelo paso a paso», en la pantalla de inicio, abre [la guía](../learn/README.md) con una pregunta sobre un hecho documentado: ¿quién advirtió sobre las dos presas situadas sobre Derna, en Libia, antes de que se rompieran en la noche del 10 al 11 de septiembre de 2023? Los pasos están en `../learn/steps/queryforge.js`. Construyen la búsqueda desde cero, en unos 60 pasos.

Lo que sale:

- Seis términos, tres en inglés y tres en árabe. Usan 12 de las 32 palabras que lee Google.
- Una búsqueda de archivos PDF en toda la web, anteriores al 11 de septiembre de 2023.
- 28 sitios: 16 de los 17 que Media Cloud tiene para Libia, 11 de los 64 que añade GDELT y uno escrito a mano. Requieren 2 pasadas.
- Un barrido de los 12 meses anteriores a la inundación, que da 24 búsquedas. En el ejemplo se ejecutan dos, sin abrir Google, y quedan en el registro con una nota.

Lo que se sabe: el estudio de la nota es real. A. Ashoor, «Estimation of the surface runoff depth of Wadi Derna Basin», Sebha University Journal of Pure & Applied Sciences 21(2), 2022, [doi.org/10.51984/JOPAS.V21I2.2137](https://doi.org/10.51984/JOPAS.V21I2.2137). Pide un mantenimiento periódico de las presas, y periodistas lo citaron después de la inundación.

Lo que no se sabe: qué muestra Google para estas búsquedas, porque cambia de un día a otro y de un lugar a otro. Queda abierto si algún medio de Libia advirtió antes de la inundación. No se encontró ninguno mientras se preparaba el ejemplo, lo que no significa que no exista. Que hizbaltahriralmasry.org pertenece a un partido de Egipto se deduce solo de su dirección.

## Qué sale del navegador

Los términos, proyectos, el registro y el trabajo en curso (guardados en `localStorage` e IndexedDB) nunca salen del navegador. QueryForge solo se comunica con otros servidores cuando se le pide:

- **query.wikidata.org**, cuando eliges la base de datos Wikidata: el tipo de fuente y el país, nunca tus términos de búsqueda.
- **raw.githubusercontent.com**, cuando eliges los registros oficiales: la lista mundial de universidades de Hipo y la lista de dominios .gov de EE. UU. de CISA.
- **El enlace que pegues**, cuando cargas tu propia hoja publicada.
- **google.com**, cuando abres una consulta, porque allí se ejecuta la búsqueda.

## Datos y sus límites

- `data/mediacloud-*`: medios de Media Cloud por país, la base predeterminada. Se regenera con `build-mediacloud.sh`, que copia la salida de un proceso aparte (`../mediacloud_explorer`, fuera de este repositorio). Media Cloud publica [sus colecciones por país](https://doi.org/10.5281/zenodo.18189311) con licencia CC0 1.0. La lista de aquí es una exportación anterior de las mismas colecciones.
- Todas las listas tienen errores. En la de Media Cloud, tres sitios libios (libyaherald.com, libyaobserver.ly, libyatimes.net) estaban archivados en Liberia. Se corrigen aquí y en `build-mediacloud.sh`. De los 9811 sitios cuya dirección termina en las letras de un país, 119 están archivados en otro. Algunos casos son correctos, como un periódico en el exilio. Otros no: 1tv.ru, el primer canal de la televisión rusa, figura en Albania.
- `data/gdelt-*`: la lista de medios de GDELT de 2015 a 2021. Los países se infieren de la cobertura, así que aparecen sitios de otros lugares que escriben sobre un país, y algunos dominios ya no existen (`check-gdelt-sources.py` los enumera). Se regenera con `build-gdelt.sh`. Los datos de GDELT se pueden usar y distribuir libremente si se menciona al [GDELT Project](https://www.gdeltproject.org/about.html) con un enlace.
- La tabla de países dentro de `index.html` la genera `build-countries.sh` a partir de Wikidata. La página muestra los nombres en español mediante `Intl.DisplayNames` y permite buscar también por el nombre en inglés.

Google fecha las páginas según su propio índice, así que los límites de las ventanas son aproximados; comprueba la fecha en la página antes de fiarte. Una lista de fuentes es tan completa como su base de datos, y la nota de cobertura bajo la lista dice en qué tipo de evidencia se basa cada fuente.

## Compatibilidad del almacenamiento

Los proyectos y el registro viven en la base de datos IndexedDB `query-forge-search-ledger`, la misma que usaba el antiguo `query-forge-v4.html`, así que los proyectos y entradas existentes se cargan sin cambios. El trabajo en curso se guarda como `qf-session`; una sesión dejada por la antigua página v5 (`qf-session-v5`) se recupera una vez.

Con `?learn` en la dirección, que es lo que usa el ejemplo, no se lee ni se escribe nada de esto. El registro es entonces una base de datos propia, `query-forge-search-ledger-learn`, y empieza vacío cada vez.

## Con el resto del kit

Cada búsqueda del registro se puede guardar, con sus notas, en el [expediente](../case/README.md) del kit. *Sin resultados* sella una nota de que una búsqueda se revisó hasta el final sin resultado, lo que también forma parte de la constancia.
