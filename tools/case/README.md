# Expediente

Un solo registro de lo que encuentra cada herramienta del kit. Una **fuente** es un archivo (identificado por su SHA-256) o un enlace, con su procedencia. Un **hallazgo** apunta a algo dentro de una fuente: un momento de un video, un pasaje, un lugar, una cuenta, una búsqueda. Un **sujeto** es una persona, un vehículo, un lugar u objeto al que se refieren los hallazgos. Cada hallazgo empieza como **pista**; una persona lo marca como **verificado** o **descartado** y debe escribir cómo o por qué.

La página muestra lo que sigue pendiente, una cronología, un mapa, los lugares candidatos uno junto a otro y un informe que se coteja con los hallazgos que cita. El reporte que guarda enlaza cada afirmación con un hallazgo y cada hallazgo con su fuente.

## Ejemplo

[Aprender paso a paso](../learn/README.md) guía por un caso pequeño sobre el hospital regional de Chernígov, en Ucrania, atacado el 3 de marzo de 2022: la pregunta, dos fuentes (una foto del 11 de abril de 2022 y un informe publicado sobre el ataque), dos hallazgos de [Standpoint](../standpoint/README.md), uno verificado y otro escrito a mano, la cronología, el mapa, el informe, la combinación de la copia de un colega y el bloqueo. Es un caso real y cifrado, en un almacenamiento propio (`?learn=2`), de modo que los casos de cada persona no se tocan. Se elimina cuando el ejemplo vuelve a empezar. `samples/hospital-findings.json` contiene los dos hallazgos tal como los entrega Standpoint, para quienes saltan a una parte posterior.

## Archivos

- `../shared/case-core.js` almacena y cifra. `../shared/case-bar.js` dibuja los controles que muestran todas las herramientas y pasa archivos entre ellas. `../shared/kit-context.js` carga los dos.
- `core.js` contiene las funciones puras (fechas, citas, tablas, metadatos de fotos, el reporte). `app.js` es la página.
- `countries.json` es el mapa de contornos del Explorador de datos de eventos (Natural Earth, dominio público).

Una herramienta participa definiendo `window.kitCase = { offer, file, receive }`; el comentario al principio de `case-bar.js` describe cada uno. AutoBolt, Kiln y Ch-Ch-Changes existen en este repositorio solo como paquetes compilados, así que `case-bar.js` lee sus resultados de la página o de la exportación GeoJSON de Kiln. Si cambia su estructura, esos adaptadores también deben cambiar.

## Desde la extensión Sidekick

Sidekick guarda lo que leyó como un `.sidekick.zip`: el texto, la página, una captura de pantalla y `sidekick.json`, que los enumera con su SHA-256 y los hallazgos. Elígelo con **Agregar archivos**. Los archivos se comparan con su SHA-256, pasan a ser fuentes con una copia en el caso, y los hallazgos entran como pistas. El zip en sí no está cifrado, así que elimínalo una vez que esté en el caso.

## Qué hace el cifrado y qué no

Cada caso tiene su propia clave AES-256-GCM aleatoria, envuelta por una clave derivada de la frase de contraseña (PBKDF2-SHA-256, 600.000 iteraciones). Los hallazgos, las fuentes, los sujetos, el informe y las copias de archivos se sellan con ella. El archivo `.kitcase` contiene las mismas filas selladas, así que es tan seguro como la frase de contraseña.

No cubre:

- **El nombre del caso**, sus fechas y cuántos registros y bytes contiene. Se pueden leer sin la frase de contraseña.
- **Un caso abierto.** Su clave está en el almacenamiento de sesión de la pestaña, que un navegador puede escribir en disco mientras la pestaña esté abierta. Cualquiera que esté frente a la computadora, y cualquier script que se ejecute en la misma dirección web, puede leerlo. Todo lo que está bajo `kolenyo2099.github.io` comparte una misma dirección. Para trabajo sensible, publica el kit en una dirección propia.
- **Lo que las propias herramientas almacenan.** Videologue, B-RAG, QueryForge, Geolocator y otras guardan sus propios datos sin cifrar en el navegador, como indica cada una.
- **Una frase de contraseña débil**, una computadora comprometida, ni un reporte, hoja de cálculo o imagen una vez guardados fuera del caso.

El historial de decisiones es un registro de trabajo, no una prueba: alguien que tenga la frase de contraseña podría alterarlo.

## Pruebas

    node --test tools/case/tests/core.test.mjs tools/shared/tests/case-core.test.mjs
    cd tools && python3 -m http.server 8790      # después, en otra terminal, con Playwright instalado
    node tools/shared/tests/case.e2e.cjs
