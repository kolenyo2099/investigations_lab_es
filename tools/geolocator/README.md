# Geolocator

Geolocator es una mesa de trabajo de mapa y foto para comprobar dónde se tomó una imagen. El mapa
está a la izquierda y la foto a la derecha, y seis herramientas en la barra superior responden cada
una a una pregunta sobre un lugar candidato. Forma parte de la caja de herramientas del HRI Lab y es una
página estática: sin servidor propio, sin paso de compilación y sin framework.

## El ejemplo

«Aprender paso a paso» recorre una foto: [Plaza de Mayo, Buenos Aires 20181103 154644.jpg](https://commons.wikimedia.org/wiki/File:Plaza_de_Mayo,_Buenos_Aires_20181103_154644.jpg),
de Josefito123 en Wikimedia Commons, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
En esta plaza las Madres de Plaza de Mayo marchan por sus hijas e hijos desaparecidos
desde 1977. `samples/plaza-de-mayo.jpg` es la copia del Google Landmarks Dataset v2, reducida
a 800 × 600 píxeles. No tiene datos de cámara. Su nombre da la plaza, la fecha y
la hora, y eso es lo que comprueba el ejemplo.

- **Dónde.** El monumento, una farola y el mástil, marcados en la foto y en la imagen satelital
  de Esri, sitúan la cámara frente al Cabildo, entre dos líneas separadas allí unos 8 m:
  −34.60869, −58.37356, mirando hacia 76°. La foto mira la plaza desde arriba.
  No se determinó en qué piso estaba la cámara.
- **Cuándo.** La sombra de la farola apunta hacia 97°. En la fecha del nombre eso ocurre
  a las 16:18, 32 minutos después de la hora del nombre. El sol de las 15:46 la proyecta hacia 103°. Un
  píxel de la copia pequeña gira la sombra unos 3°, o 15 minutos, así que la hora encaja y el
  minuto no se puede comprobar. La misma sombra encaja con 221 días de 2018, de modo que la fecha
  se apoya solo en el nombre.

Cuatro partes más recorren las otras formas de poner a prueba o encontrar un lugar, en la misma plaza.
Lo que tienen Panoramax y OpenStreetMap cambia, así que los pasos leen los números de la página y
continúan cuando un servidor no devuelve nada.

- **Desde la calle.** El punto es la calle frente al Cabildo, en −34.60860, −58.37338.
- **Sin nombre.** Lugares a menos de 500 m de −34.6088, −58.3750, primero «monument» y luego
  «fountain». OpenStreetMap tiene la Pirámide de Mayo y las dos fuentes redondas que la foto
  muestra a ambos lados. Fecha el mástil actual el 20 de junio de 2023, así que la foto muestra
  uno anterior. Ambos estaban en el mismo punto: cuatro imágenes del archivo de Esri (World Imagery
  Wayback), tomadas el 24 de enero de 2018, el 11 de febrero de 2023, el 29 de enero de 2024 y el
  20 de enero de 2026, muestran el pie del mástil en el mismo sitio junto a la fuente redonda al
  sur, con una diferencia de alrededor de 1 m como máximo.
- **Por ángulos de calles.** Entre 40° y 50° hay tres cruces en el lado oeste de la
  plaza: 43.0° donde empieza la Avenida Julio A. Roca, 49.7° en la Avenida Roque Sáenz Peña y
  46.4° en un carril de la Avenida de Mayo. Estos números salen de las calles de las teselas de
  OpenFreeMap, en diciembre de 2026. Para el primero, Nominatim tiene el mismo trazado de las calles.
  La respuesta de un servidor Overpass puede diferir un poco.
- **Unir fotos.** De `samples/newsreel-1.jpg` a `newsreel-4.jpg` son cuatro fotogramas de «France
  Digs In for Total Algerian War», Universal Newsreel, 21 de mayo de 1956, en dominio público
  ([página de origen](https://commons.wikimedia.org/wiki/File:1956-05-21_France_Digs_in_For_Total_War_in_Algeria.ogv)).
  Se sacaron de la copia más pequeña en `../same-same/samples/newsreel-1956.mp4`, en los segundos
  10.62, 9.98, 9.74 y 8.98, a 480 × 360 píxeles cada uno. Allí la cámara gira a la izquierda, de un
  campo a unos arbustos en llamas, y no hay nadie en la imagen. Los tres pares comparten 24, 27 y 24
  puntos y encajan con 1.2, 0.8 y 0.7 píxeles. La imagen unida abarca 80.3°. Un fotograma muestra
  33.5°, probablemente entre 30.0° y 37.4°. Aquí no se sabe quién filmó la escena, dónde ni qué día.

Con `?learn` en la dirección, la página empieza vacía, no guarda nada en el navegador y entrega a
`../learn/steps/geolocator.js` lo que necesitan los pasos, como `window.kitLearn`.

## Qué hace

La página se abre en el modo **Mapa**, donde hacer clic en el mapa solo lo mueve y el panel lateral
presenta las herramientas. El buscador de lugares está arriba a la izquierda del mapa, con el selector
de fondo debajo: Mapa o Satélite (OpenStreetMap o Esri) y un botón Google que cambia a las teselas de
mapa o satélite de Google. Un lugar encontrado recibe una marca, con un botón en su etiqueta para
quitarla. La brújula gira el mapa: escribe 90 junto a Arriba y el este quedará arriba. El panel lateral
se puede ocultar con el botón junto al logotipo; vuelve a abrirse solo cuando una herramienta necesita
sus ajustes o resultados.

- **Lugares** enumera todos los elementos que OpenStreetMap tiene etiquetados en un radio alrededor de
  un punto, por tipo, a través de la API pública Overpass. Los tipos más frecuentes van primero. Una
  palabra escrita encima de la lista, como monument, deja solo los tipos y nombres que la contienen, en
  la lista y en el mapa. Cada lugar aparece con su distancia y dirección desde el punto. Los tipos
  llevan los nombres en inglés que les da OpenStreetMap.
- **Nivel de calle** abre Google Street View en el punto donde hagas clic, dentro del panel del mapa,
  mediante la Google Maps Embed API con tu propia clave (se guarda en el navegador; Google no cobra por
  esta API). Sin clave, enlaza al mismo punto en Google Maps. También enumera fotos abiertas de
  Panoramax tomadas a menos de unos 150 m, consultando a la vez api.panoramax.xyz,
  panoramax.openstreetmap.fr y panoramax.ign.fr. Mapillary también se busca si escribes tu propio token
  de cliente en Más opciones. Cuando no se puede consultar ningún servidor, la lista dice que la
  búsqueda falló, para que no se confunda con un lugar vacío.
- **Dibujar** convierte el mapa en un lienzo para la barra de dibujo: formas, líneas, flechas, trazos a
  mano alzada, texto y notas. Todo lo del mapa queda fijado a su lugar sobre el terreno, sigue visible
  en los demás modos y se selecciona, mueve, redimensiona, cambia de estilo, duplica y borra igual que
  en la foto. Una etiqueta junto a las herramientas dice dónde dibujan. Una flecha en el mapa muestra
  su longitud sobre el terreno y su rumbo; una flecha en una foto, su longitud en píxeles de la foto.
- **Sol** calcula el rumbo y la altura del sol para un lugar, fecha y hora local con SunCalc, dibuja en
  el mapa las direcciones del sol y de la sombra y enumera las horas de una fecha (o de un año) en que
  las sombras apuntan según un rumbo medido. Se puede estimar de forma aproximada la altura del sol con
  dos flechas dibujadas en la foto y usarla para acotar la búsqueda.
- **Línea de visión** da la distancia y el rumbo entre un observador y un objetivo, dibuja el perfil del
  terreno entre ambos a partir de un modelo de elevación abierto, indica si el terreno tapa la vista a
  una altura de ojos y de objetivo elegidas (con la curvatura de la Tierra y la refracción normal) y
  abre una vista 3D con MapLibre GL: terreno de Mapterhorn a escala real (exageración 1.0), edificios de
  OpenFreeMap extruidos a partir de las alturas o pisos de OpenStreetMap, y el mismo fondo de calles o
  satélite que el mapa 2D. No hace falta ningún token. Ver desde el observador sitúa la vista 3D en el
  primer punto, a la altura de los ojos, para comparar los cerros con la foto. Allí, arrastrar gira la
  vista y + y − funcionan como el objetivo de una cámara, mientras el observador no se mueve.
- **Ángulos de calles** encuentra cruces donde las calles se unen en un ángulo elegido dentro de una zona
  que dibujas, como rectángulo o con cualquier forma.

Las fotos se pueden superponer, escalar, girar (con el manejador sobre la foto seleccionada), bloquear,
pegar desde el portapapeles y anotar. Unos botones sobre la foto la agrandan o reducen, y Foto entera la
muestra completa otra vez. El trabajo (fotos, dibujos, notas, posición del mapa) se conserva en IndexedDB
del navegador a medida que avanzas y vuelve al abrir la página; Nuevo proyecto lo borra. Los proyectos
también se guardan en un solo archivo JSON y se abren desde él.

**Unir fotos** (en el panel Capas) une de dos a seis fotos superpuestas tomadas desde un mismo punto
girando la cámara en un panorama cilíndrico, todo en el navegador. OpenCV.js (incluido en el repositorio,
se carga en un worker solo al unir) busca puntos AKAZE y descarta desajustes con RANSAC; después la
herramienta ajusta el giro de la cámara y un campo de visión común entre fotos vecinas, de modo que el
ancho del panorama es el rumbo, con un número declarado de grados por píxel. Las uniones son cortes duros
sin fundido. Antes de añadir el panorama, una revisión muestra cuántos puntos coincidieron, lo bien que
encaja cada par y entre qué valores está probablemente el campo de visión (los ángulos del panorama
tienen la misma incertidumbre relativa), y se puede descargar un registro (fuentes con SHA-256, cada punto
coincidente, las rotaciones ajustadas y los ajustes). Necesita fotos que se solapen aproximadamente un
tercio. Las imágenes pequeñas con pocos puntos, como fotogramas de una película antigua, se vuelven a
examinar hasta tres veces más grandes y deben solaparse alrededor de la mitad. Cuando un par comparte muy
poco detalle para emparejarse solo (cielo, neblina, desenfoque), Editar puntos muestra ambas fotos lado a
lado: haz clic en un elemento en una y luego en el mismo en la otra, con cada punto coloreado según lo
bien que concuerda con el ajuste. Cuatro puntos a mano bastan para alinear un par; el registro dice qué
puntos se hallaron y cuáles se pusieron a mano. Cuando todos los pares dependen de puntos puestos a mano,
el campo de visión y los grados por píxel solo se conocen aproximadamente, y la revisión lo dice. El
paralaje por mover la cámara, los cambios de zoom y la distorsión del objetivo aparecen como un peor ajuste.

**Informe** (barra superior) crea un informe de geolocalización imprimible. La herramienta Coincidencia
marca un mismo elemento en todos los sitios donde aparece: cada marca recibe el número que se muestra
junto a las herramientas (una por foto, una en el mapa; volver a marcar la mueve) hasta que Siguiente
elemento o M pasan al siguiente, y hacer clic en una marca vuelve a su elemento. Añadir mapa al informe
y Añadir vista de foto al informe guardan la vista actual, con sus dibujos, como figura; la figura de mapa
se vuelve a dibujar a partir de las teselas (así funciona con el mapa girado) con flecha del norte, barra
de escala y atribución, y la figura de foto registra el SHA-256 de cada archivo. Con una foto seleccionada,
o un dibujo o marca sobre ella, el botón de foto la nombra y añade solo esa foto con sus marcas, así cada
punto de vista es una figura; Mayús+clic en más fotos, en el lienzo o en la lista Capas, para poner varias
en una figura; el texto o los dibujos seleccionados junto a las fotos también entran, y sin nada
seleccionado la figura contiene todo el panel. La página del informe lista las figuras, una leyenda de los
elementos coincidentes con sus coordenadas, la posición de la cámara (la marca C del mapa, puesta con
Cámara junto a Siguiente elemento) y campos editables para la afirmación, la conclusión, la confianza, la
metodología, los límites y el autor o la autora; Redactar desde este proyecto escribe una primera
metodología a partir de las figuras, fotos y marcas. Se imprime desde el navegador (A4 horizontal) y se
guarda con el proyecto. Una figura de mapa muestra lo que muestra el mapa, así que la que se añade en
Línea de visión, Sol o Lugares lleva esa comprobación: la línea de visión con el perfil del terreno y el
veredicto, las líneas del sol y la sombra con las horas coincidentes, o las marcas de lugares con sus
recuentos. Una foto de Panoramax abierta se puede añadir con su crédito y enlace. Los puntos de Línea de
visión y los ajustes de Sol se guardan con el proyecto; sus resultados se vuelven a calcular, y el servidor
de elevación solo se vuelve a contactar al abrir Línea de visión. Las notas adhesivas, Google Street View y
la vista 3D no aparecen en las figuras.

## Con qué se comunica la página

Las fotos, los dibujos y las notas nunca salen del navegador salvo que guardes un archivo de proyecto.
El mapa sí pide datos, y cada petición revela la zona que se está mirando:

| Servidor | Para qué |
| --- | --- |
| `tile.openstreetmap.org` | Teselas del mapa de calles |
| `server.arcgisonline.com` (Esri) y `basemaps.cartocdn.com` (CARTO) | Imágenes satelitales y sus etiquetas |
| `mt0`–`mt3.google.com` (Google) | Mapa de carreteras o imágenes satelitales de Google, solo cuando eliges uno de esos fondos. Es el punto de acceso de teselas no oficial de Google, no la Maps API, así que puede dejar de funcionar sin aviso |
| `nominatim.openstreetmap.org` | El buscador de lugares |
| `overpass-api.de`, `overpass.private.coffee`, `overpass.kumi.systems` | Lugares y Ángulos de calles, probados en ese orden, cada uno con su propio límite de 20 s |
| `api.panoramax.xyz`, `panoramax.openstreetmap.fr`, `panoramax.ign.fr` y la instancia de Panoramax que guarda cada foto | Nivel de calle |
| `www.google.com` (Maps Embed API) | Street View en el panel del mapa, solo con tu clave y solo cuando lo abres |
| `tiles.mapterhorn.com` | Teselas de elevación para el perfil y la vista 3D de Línea de visión |
| `tiles.openfreemap.org` | Formas y alturas de edificios en la vista 3D |
| `graph.mapillary.com` | Solo con tu token de Mapillary |

La Content-Security-Policy de `index.html` permite exactamente estas conexiones (la vista 3D pide las
teselas del mapa mediante `connect-src`; el mapa 2D las carga como imágenes). Las imágenes pueden cargarse
desde cualquier host HTTPS porque las fotos de Panoramax están repartidas entre servidores federados. La
capa de relieve sombreado viene de Esri (`server.arcgisonline.com`). El token de Mapillary se guarda en
`localStorage` solo para este origen; consulta `docs/security-notes.md`.

## Límites conocidos

- Los servidores públicos de Overpass suelen estar saturados. Cuando fallan los tres, la línea de estado
  nombra cada servidor y qué salió mal.
- La cobertura de Panoramax es buena en partes de Europa e irregular en otros lugares.
- La diferencia horaria en el modo Sol se estima por la longitud; hay que comprobarla, incluido el horario
  de verano.
- La altura del sol a partir de flechas en la foto supone una vista lateral desde lejos y es errónea en
  vistas pronunciadas u oblicuas.
- Ángulos de calles omite los puntos donde solo se unen dos tramos de la misma calle, porque son curvas.
  Cuando dos calles sin nombre se unen por los extremos, también las toma por una curva.
- Los dibujos del mapa son formas de pantalla fijadas a puntos lat/lng, no capas de Leaflet, así que no se
  exportan como GeoJSON. Las formas guardadas como capas de Leaflet por archivos de proyecto antiguos se
  siguen abriendo.
- El texto en el mapa mantiene su tamaño en pantalla con cualquier zoom; el texto en una foto se escala con
  la foto. Solo la longitud junto a una flecha mantiene su tamaño en ambos.
- La copia guardada en el navegador es por navegador y por dirección del sitio, y se pierde si se borran los
  datos del sitio. Guarda un archivo de proyecto para todo lo que importe.
- El perfil del terreno y el terreno 3D usan Mapterhorn en zoom 12, unos 20 m por píxel, incluso donde
  Mapterhorn tiene datos más finos (partes de Europa). Las crestas pequeñas se suavizan, y edificios y
  árboles no están de forma fiable en el modelo, así que «visible» solo significa que el terreno desnudo no
  tapa la vista. El perfil sigue una línea recta en latitud y longitud, que se aparta del círculo máximo en
  líneas de cientos de kilómetros.
- Los edificios 3D solo existen donde OpenStreetMap los ha cartografiado; sin altura ni número de pisos se
  dibujan con una altura por defecto elegida por las teselas de OpenFreeMap.
- La línea de visión en la vista 3D se apoya sobre el suelo; la comprobación a la altura de los ojos es el
  perfil.

## Ejecutar

Sirve la raíz del repositorio con cualquier servidor estático sencillo y abre `/geolocator/`. No uses un
servidor con recarga automática, que recarga la página con cada cambio de archivo.

```bash
python3 -m http.server 8000    # luego abre http://localhost:8000/geolocator/
```

La página enlaza `../shared/toolkit.css`, así que debe servirse desde dentro de la caja de herramientas.

## Comprobaciones

```bash
npm run check   # revisión de sintaxis de cada script, protecciones estáticas, pruebas de guardar/cargar proyecto y del sol
npm run test:ui # maneja la página en Chromium (dependencia de desarrollo Playwright): arrastrar, redimensionar, límites de zoom, guardar/cargar
```

`scripts/test-interactions.mjs` (`npm run test:ui`, después de `npm install`) inicia su propio servidor
estático, simula todas las peticiones externas y comprueba que fotos, notas y dibujos conservan su sitio
al arrastrarlos, redimensionarlos y girarlos, con el zoom mínimo y máximo, al cruzar el antimeridiano, al
redimensionar paneles y ventana, y al guardar y cargar. Falla con cualquier error de consola. Se deja fuera
de `npm run check` para que este siga siendo rápido y sin dependencias.

`scripts/test-project-roundtrip.js` crea un proyecto con todos los tipos de forma, incluidas formas de mapa
discontinuas y formas desplazadas más allá de los 180 grados, y lo valida. `scripts/test-sun.js` comprueba
los cálculos solares con valores conocidos, y `scripts/test-los.js` comprueba el veredicto de línea de
visión. `check-project.js` también falla si se menciona Mapbox en la página, sus scripts o su documentación.

## Estructura

```
index.html                 marcado y manejadores en línea
assets/css/styles.css      solo disposición; tokens y componentes vienen de ../shared/toolkit.css
assets/js/                 scripts clásicos; drawing-tools.js es el más grande
assets/vendor/             bibliotecas alojadas localmente (Leaflet, Geoman, Konva, Turf, SunCalc, MapLibre GL)
docs/                      notas de despliegue y seguridad
docs/dev/                  registro de auditoría y notas de agentes antiguos, no forman parte de la página desplegada
scripts/                   comprobaciones de desarrollo (no se despliegan)
```

Informa de problemas en https://github.com/kolenyo2099/geolocator.

## Con el resto del kit

La posición de la cámara, los elementos coincidentes y el centro del mapa se pueden guardar en el
[expediente](../case/README.md) del kit, y los lugares que ya están en el caso abierto se pueden mostrar en
el mapa.
