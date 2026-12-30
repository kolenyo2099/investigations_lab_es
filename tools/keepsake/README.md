# Keepsake

Keepsake conserva una página web como evidencia. Un botón en la barra de marcadores se ejecuta dentro de la página que estás mirando, así que ve lo mismo que tú, también en sitios que rechazan a los servicios de archivado. Toma una imagen de la página completa, copia su texto, código, imágenes y videos, anota quién la conservó, cuándo y cómo, y lo sella todo con huellas y dos sellos de tiempo independientes.

No hay nada que instalar, y la copia se queda en tu computadora.

## Cómo se usa

1. Arrastra el botón **Keepsake** a la barra de marcadores. Solo se hace una vez.
2. Abre la página y déjala como quieres conservarla: cierra los avisos de cookies y las ventanas de inicio de sesión, abre los comentarios, despliega el texto cortado. Si es un video, abre su propia publicación o página y ponlo en marcha.
3. Pulsa el botón. Elige la página entera o solo lo que está en pantalla, y permite que el navegador vea la pestaña. Keepsake recorre entonces la página, la fotografía y copia sus archivos. Si un video no se puede copiar, ofrece grabarlo.
4. Pulsa **Abrir en Keepsake**, revisa la copia y añade tu nombre, por qué importa la página y lo que sepas sobre cuándo, dónde y quién creó el contenido.
5. Pulsa **Sellar y guardar el archivo**. Si tienes un [caso](../case/README.md) abierto, también puedes guardarlo en el caso.

Arrastra un archivo a la herramienta para comprobarlo más adelante. Un PDF, una captura de pantalla o una página que hayas guardado se pueden sellar del mismo modo, también desde un teléfono.

## Qué contiene un archivo

| Fichero | Qué es |
|---|---|
| `report.html` | El formulario de recopilación del Protocolo de Berkeley (anexo IV), rellenado |
| `screenshot-1.png`, … | La página de arriba abajo, con su dirección y la hora encima |
| `original/source.html.txt` | El HTML tal como lo envió el sitio |
| `original/dom.html.txt` | El HTML tal como lo tenía el navegador, sin tocar |
| `original/scrolled.html.txt` | Partes de una lista larga que la página volvió a quitar al desplazarse |
| `files/` | Imágenes, videos, sonido y hojas de estilo, exactamente como los envió el sitio, y grabaciones de video en streaming |
| `added/` | Lo que añadiste tú |
| `text.txt` | Las palabras de la página |
| `page.html` | Una copia para consultar, sin scripts y sin conexión a internet |
| `record.json` | Todo lo que dice el informe, para programas |
| `hashes.txt` | La huella SHA-256 de cada fichero anterior salvo el informe, que muestra la huella de esta lista |
| `seal/` | Los sellos de tiempo (RFC 3161) y cómo comprobar el archivo a mano |

## Qué piden las normas

El [Protocolo de Berkeley](https://www.ohchr.org/en/publications/policy-and-methodological-publications/berkeley-protocol-digital-open-source) (2022) enumera en el párrafo 155 qué hay que recopilar de una página web. Keepsake cubre cada punto: la dirección, el código fuente HTML, una imagen de la página completa con fecha y hora, los contenidos multimedia incrustados, los metadatos incrustados, datos de contexto como los comentarios abiertos, datos sobre la recopilación (quién recopiló, cuenta, direcciones de internet, horas, comprobación del reloj) y un valor hash calculado en el momento de la recopilación.

Las [Directrices de Leiden](https://leiden-guidelines.com) (2022) describen cómo han valorado los tribunales internacionales fotos, videos, audio y otras pruebas digitales. No tratan las páginas web ni las publicaciones en redes sociales. Muestran que los tribunales quieren conocer la fecha, el lugar, la autoría y la cadena de custodia. Las tres primeras solo puede averiguarlas quien investiga, así que el registro tiene espacio para ellas.

Ninguna de las dos normas certifica herramientas, y ninguna herramienta puede prometer que un tribunal acepte una página. El almacenamiento también depende de ti: el protocolo aconseja conservar varias copias en lugares distintos y comprobar las huellas con regularidad.

## Cómo funciona

- **El botón** es un marcador que lleva todo `capture.js`, así que los sitios con reglas estrictas no pueden bloquearlo como script externo. Toma las funciones del navegador que necesita de un marco vacío propio, porque una página puede sustituir las suyas.
- **La imagen** se compone a partir de la pestaña tal como la muestra el navegador. Las imágenes de una pestaña muy cargada pueden llegar tarde o perderse, así que una pequeña marca en la esquina tiene que verse, y luego dejar de verse, antes de dar por buena una pantalla. Cada pantalla se alinea con elementos que estaban en la anterior.
- **Las listas largas**, como las publicaciones de una cuenta, quitan lo que queda fuera de la pantalla. Keepsake conserva cada parte que se quita, y la copia para consultar la devuelve a su sitio.
- **Los archivos** se vuelven a pedir con el acceso de quien visita la página, sobre todo desde la caché del navegador. Si un sitio lo rechaza, la opción «Página web, un solo archivo» del navegador puede cubrir los huecos: arrástrala sobre la copia y Keepsake saca de ella las imágenes que faltan. Esos son los archivos originales. Las hojas de estilo que contiene las ha vuelto a escribir el navegador.
- **El video** suele llegar al reproductor en partes pequeñas, pero muchos sitios también le dicen al reproductor, o escriben en el código de la página, dónde está el archivo completo. Keepsake conserva ese archivo solo si dura lo mismo que el video de la página y muestra la misma imagen en dos o más de tres momentos. Si el sitio tiene una versión más nítida sin sonido, Keepsake también la conserva.
- **La grabación** es para sitios que no ofrecen el archivo completo, como YouTube. El video se graba desde el reproductor mientras se reproduce, con su sonido. Una grabación no es el archivo original, y el informe lo dice.
- **La entrega** va de la página directamente a la herramienta. Si un sitio corta esa conexión, el botón guarda un fichero `.keepsake`, que abres en la herramienta.
- **El sello** envía solo la huella de `hashes.txt` a dos servicios de hora, DigiCert (a través de `rfc3161.ai.moda`) y Sigstore. Si dejas las casillas marcadas, se pregunta a Cloudflare por las direcciones de internet de tu computadora y del sitio, y a `rdap.org` por el titular del dominio.

## En qué se ha probado

Páginas públicas de NASA y NASASpaceflight.com el 28 de diciembre de 2026, en Chrome 159. «Con sesión» significa que la prueba usó una cuenta.

| Página | Publicaciones conservadas | Imágenes copiadas |
|---|---|---|
| X, perfil, con sesión | 98, en 60 pantallas | 135 de 136 |
| X, una publicación y sus respuestas, con sesión | 15 de 15 | 25 de 25 |
| Instagram, perfil, con sesión | 120 de 120 | 140 de 140 |
| Instagram, un video, con sesión | | 29 de 29 |
| Facebook, página, con sesión | 35 de 36 | 215 de 215 |
| LinkedIn, página, con sesión | sin contar | 43 de 43 |
| YouTube, un video, con sesión | | 269 de 269 |
| TikTok, perfil | 78 de 78 | 104 de 104 |
| TikTok, un video | | 12 de 12 |
| Threads, perfil | 19 de 19 | 34 de 34 |
| Bluesky, perfil | 116 de 116 | 57 de 112 |

Bluesky no deja que una página lea sus imágenes. En otra ejecución, el botón copió 44 de 82, y 79 de 82 con el archivo único del navegador.

Un video en cada uno de estos sitios, sin cuenta:

| Sitio | Duración | Tiempo que tardó | Qué se conservó |
|---|---|---|---|
| TikTok | 144 segundos | 3,7 segundos | El archivo, 1280 × 720, y uno más nítido sin sonido, 1920 × 1080 |
| Facebook | 143 segundos | 2,6 segundos | El archivo, 1280 × 720, y uno más nítido sin sonido, 1920 × 1080 |
| X, una publicación mostrada en otro sitio | 48 segundos | 2,4 segundos | El archivo, 3840 × 2160 |
| Instagram | 40 segundos | 1,0 segundo | El archivo, 720 × 1280 |
| YouTube | 19 segundos | 19,5 segundos | Una grabación, 320 × 240 |

La grabación también se probó con videos de 144 segundos (TikTok), 61 (YouTube), 48 (X) y 40 (Instagram), y todas salieron completas. En X, con sesión, se probó la búsqueda del archivo, pero todavía no el botón completo. Threads ofrece sus videos como archivos normales, y el de la página se copió. No se probó ningún video de Bluesky ni de LinkedIn.

La fotografía se probó sin cuenta, en un Chrome que la permite por sí solo: X, Instagram, Facebook, Threads, YouTube, Bluesky, Mastodon, Wikipedia, BBC News y GitHub. Las pruebas de `tests/` comparan 3069 puntos de una página cuyas pantallas llegan tarde o se pierden, y el sonido y la imagen de una grabación que se atasca (menos de 0,15 segundos de desfase). También comprueban que un video copiado es el archivo del sitio hasta el último byte, y no otro video de la misma duración.

En el motor de Safari funciona todo salvo grabar un video y tomar la fotografía, que añades como PDF. No se han probado Reddit, Firefox ni Edge.

## Límites

- La fotografía y la grabación de un video necesitan Chrome, Edge o Brave en una computadora.
- De una página sin final se conservan hasta 60 pantallas, y no se copia un archivo de más de 1 GB.
- Lo que no está abierto no se conserva: texto plegado, más comentarios, la siguiente imagen de una serie.
- No se puede conservar un video con protección anticopia. De los demás, se conservan hasta cinco videos de una página que hayas puesto en marcha.
- En una página que visitas con una cuenta, el archivo muestra esa cuenta, y el código puede contener claves de tu visita. Usa una cuenta de investigación y cierra la sesión antes de compartir el archivo.
- El sitio puede ver que se carga la página, que algunos de sus archivos se vuelven a cargar y que se miran las versiones de un video antes de copiar una.
- Los sellos de tiempo demuestran que el archivo ya existía en ese momento. No demuestran que la página fuera auténtica: alguien podría cambiar una página en su propio navegador antes de conservarla. Por eso el informe nombra a una persona que puede explicar cómo se hizo.

## El ejemplo

«Aprender paso a paso» y la muestra usan un aviso inventado, en inglés, sobre un puente peatonal cerrado (`samples/bridge.html`), conservado con el propio botón. Las fechas, el lugar y las personas no son reales, pero los sellos de tiempo sí.

## Archivos

- `capture.js` es el botón. Se ejecuta dentro de páginas ajenas, así que no usa `innerHTML`, ni scripts externos, ni atributos de estilo. Los comentarios deben ir en líneas propias, porque `app.js` quita esas líneas al crear el marcador.
- `core.js` lee la copia, crea y lee archivos ZIP y sellos de tiempo, y genera la copia para consultar, el informe y la comprobación. `app.js` es la página.

## Pruebas

    node --test tools/keepsake/tests/core.test.mjs
    cd tools && python3 -m http.server 8790      # después, en otra terminal, con Playwright instalado
    BASE=http://localhost:8790 node keepsake/tests/e2e.cjs
    BASE=http://localhost:8790 node keepsake/tests/picture.cjs
    BASE=http://localhost:8790 node keepsake/tests/video.cjs

`ONLINE=1` permite que la primera consulte los servicios de hora reales, y `SAMPLE=1` vuelve a crear la muestra. Quien puso el botón en sus marcadores conserva la versión que tenía, así que cambia el número del formato en `capture.js` y `core.js` cuando una copia antigua ya no se pueda leer.
