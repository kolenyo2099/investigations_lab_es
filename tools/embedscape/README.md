# EmbedScape

EmbedScape toma un montón de material variado (publicaciones, documentos, fotos, grabaciones, videos), vincula los elementos que tratan de lo mismo y dibuja la red. Funciona entre idiomas y entre formatos. Úsalo para orientarte en una colección: qué cosas van juntas, qué queda aislado y dónde se encuentran una foto, una publicación y una grabación. Para buscar solo en imágenes y videos, fotograma a fotograma, usa Jepa! Jepa! (`../jepajepa/`).

## El ejemplo

La Declaración Universal de Derechos Humanos dice lo mismo en todos los idiomas, así que cualquiera puede comprobar qué hace EmbedScape con ella. «Apréndelo paso a paso» toma sus 30 artículos en los seis idiomas oficiales de las Naciones Unidas y una lectura en español. Recorre todo dentro de la propia herramienta: revisar lo que se leyó, el número de vínculos y lo que daría el azar, grupos, puntos sueltos, dónde engañan los vínculos, qué se dice en una grabación, búsqueda por significado, etiquetas y guardado. Está en [`../learn/`](../learn/README.md).

| Archivo en `samples/` | Qué es | Fuente |
|---|---|---|
| `declaration.csv` | 180 filas: cada artículo en inglés, francés, español, ruso, árabe y chino, con un nombre, el idioma y un enlace a la página de la oficina de derechos humanos de la ONU en ese idioma | [UDHR in Unicode](https://unicode.org/udhr/), tal como la distribuye [NLTK](https://github.com/nltk/nltk_data) (`udhr2`) |
| `declaration-spanish.mp3` | La Declaración leída en voz alta en español por Karen Savage, 2006, desde el principio hasta el final del artículo 19, 7 minutos y 56 segundos | [LibriVox](https://librivox.org/the-universal-declaration-of-human-rights-by-the-united-nations/) |
| `declaration.json` | Lo que el modelo hizo con estos dos archivos y con las cuatro búsquedas del ejemplo | `tests/record.cjs` |

**Licencia.** Ambos son de dominio público, según las colecciones de las que proceden.

**Qué se cambió.** Los párrafos numerados de un artículo se unieron en un solo texto. En el artículo 29 en árabe la fuente había perdido la palabra لا («no»), y se restituyó. La grabación termina después del artículo 19 y se guardó más ligera (un canal, 24 kbit/s). Empieza con el título y el preámbulo, que no están en la tabla.

**Qué sale.** 520 vínculos, cuando el azar por sí solo daría unos 50, y 20 grupos. Doce grupos contienen un solo artículo cada uno, once de ellos en los seis idiomas. Los otros ocho contienen dos o tres artículos sobre temas afines: la esclavitud, la tortura y la detención arbitraria están juntas en uno. Dos textos no tienen vínculos, el artículo 6 en ruso y el 15 en árabe, aunque sus traducciones están en la tabla. De los 65 vínculos entre la grabación y los textos, 57 llevan a un artículo que se lee en esos 30 segundos, seis van del preámbulo al artículo 28 y dos están mal. El ejemplo muestra uno de los dos: la parte que empieza en 3:00 está vinculada al artículo 13, cuando se está leyendo el artículo 2. Las búsquedas «who may marry» y «privacy of letters and calls» traen primero el artículo correcto en los seis idiomas. Con «the police read my letters» aparece en cuarto lugar.

**Lo que no se sabe.** El momento en que se lee cada artículo se tomó de una transcripción hecha por una máquina, no de una lista hecha por una persona.

**Lo que trae consigo.** El modelo es una descarga de 396 MB para texto y audio. Para que nadie lo necesite para el ejemplo, `declaration.json` guarda los números que dio para estos textos, estas 16 partes de la grabación y estas cuatro búsquedas. `tests/record.cjs` genera el archivo ejecutando la propia herramienta; nada en él está editado. La página solo lo usa con `?learn`, y solo para exactamente el mismo texto o el mismo archivo. Todo lo demás pasa por el modelo como siempre. Los vínculos, los grupos, el mapa y los resultados se calculan cada vez en el navegador.

Las 208 noticias breves, el segundo ejemplo de la página de inicio, son inventadas.

## Qué lee

Suelta archivos o una carpeta entera, en cualquier combinación. En la pantalla Revisar se pueden añadir más archivos.

| Material | Qué se convierte en punto |
|---|---|
| CSV, TSV, Excel (todas las hojas), NDJSON de Zeeschuimer (Twitter/X, TikTok, Instagram) | cada fila con texto; las columnas de texto, nombre y enlace se adivinan y se pueden cambiar |
| Texto sin formato, Markdown, PDF | cada pasaje de hasta unos 1.200 caracteres |
| Páginas de PDF escaneadas | cada página, leída como imagen |
| Fotos (JPEG, PNG, WebP, GIF, AVIF, BMP) | cada foto |
| Audio | cada 30 segundos; las partes sin ningún sonido quedan fuera y se nombran |
| Video | cada 20 segundos de imagen (cuatro fotogramas), y cada 30 segundos de su audio |

Los textos que se repiten palabra por palabra, y los archivos de foto idénticos, se convierten en un solo punto que enumera sus copias, para que las copias no puedan pasar por un grupo. La pantalla Revisar dice qué se leyó, qué quedó fuera y por qué.

## Cómo funciona

1. **Vectores.** [EmbeddingGemma 2](https://huggingface.co/google/embeddinggemma-2) (Google DeepMind, Apache 2.0; `onnx-community/embeddinggemma-2-ONNX` en el commit `daa72c5`, 4 bits) convierte cada texto, imagen, fragmento de audio y parte de video en 256 números en un espacio común. Solo se descargan las partes que necesita la colección.
2. **Se quita la forma.** Estos modelos ponen las fotos cerca de las fotos y el árabe cerca del árabe, traten de lo que traten. EmbedScape resta a cada vector el promedio de su tipo, y en los textos el promedio de su idioma (una estimación aproximada a partir del sistema de escritura y las palabras frecuentes).
3. **Vínculos.** Dos elementos se vinculan cuando cada uno está entre los diez más cercanos al otro *de ese tipo*, y están más cerca de lo que llegan a estar los pares por azar. El azar se mide, no se supone: la herramienta hace copias de la colección con la misma dispersión pero sin estructura, y toma la similitud a partir de la cual esas copias dan como mucho la décima parte de vínculos que la colección real. Cada combinación de tipos tiene su propio límite. Si la colección se divide en partes separadas, el azar se mide dentro de las partes.
4. **Grupos.** Se buscan comunidades (Louvain) 20 veces, cada vez sobre un 80 % de los elementos al azar. Los vínculos cuyos dos extremos se mantuvieron juntos en al menos el 80 % de las repeticiones forman los grupos. El número de grupos nunca se elige, y un elemento puede no estar en ninguno.
5. **Dibujo.** UMAP distribuye los vínculos, completados con los vecinos más cercanos de cada elemento. La página dice qué proporción de los vecinos más cercanos de cada elemento mantiene el dibujo a su lado. Las líneas son la evidencia; las distancias, no.
6. **La búsqueda** ordena cada tipo por separado, porque un texto siempre puntúa más alto frente a un texto que frente a una foto de lo mismo. El modelo además puntúa más alto los textos en el mismo idioma, traten de lo que traten. Lo que añade cada idioma se midió en la Declaración de Derechos Humanos, cuyos artículos dicen lo mismo en todos los idiomas, y se resta (`voices.js`, para 22 idiomas, generado por `tests/voices.mjs`). «Buscar similares» hace lo mismo.

Un tipo con menos de 10 elementos no se puede comparar con el azar. Sus elementos se muestran y se pueden buscar, pero no reciben vínculos.

El método está en `graph.js`, con pruebas: `node --test tools/embedscape/tests/graph.test.mjs`.

## Qué se probó

La calidad se midió con los mismos archivos del modelo fuera del navegador, con datos públicos con respuestas conocidas: fotos con pies en inglés, árabe y español ([XM3600](https://huggingface.co/datasets/floschne/xm3600)), voz con su transcripción ([SIB-Fleurs](https://huggingface.co/datasets/WueNLP/sib-fleurs)) y oraciones de noticias clasificadas por tema ([SIB-200](https://huggingface.co/datasets/Davlan/sib200)). Son muestras pequeñas, y los ajustes se eligieron con ellas, así que cabe esperar resultados algo peores con otro material.

| Prueba | Resultado |
|---|---|
| Colecciones sin estructura (56 conjuntos inventados para partes separadas; pruebas de vínculos y grupos) | sin partes separadas, sin vínculos, sin grupos |
| Foto y su pie, en una mezcla de 340 elementos | vinculados en 100 de 120 casos; en 10 de 120 sin el paso 2 |
| Voz y su oración escrita, misma mezcla | vinculados en 126 de 154 |
| Voz y texto en el propio navegador (12 grabaciones cortas, 36 textos) | 17 vínculos, todos correctos |
| Todos los vínculos entre tipos, misma mezcla | 226 de 292 unen un par exacto; otros unen, por ejemplo, una foto y el pie de una parecida |
| Noticias en cinco idiomas, sin traducciones | del 86 al 88 % de los vínculos unen el mismo tema; del 39 al 41 % sin el paso 2, cuando casi todos los vínculos se quedaban dentro de un idioma |
| La muestra incluida (208 oraciones, 4 temas, 4 idiomas) | 8 grupos, cada uno sobre un tema y en los cuatro idiomas |
| 60 búsquedas en seis idiomas de un artículo de la Declaración de Derechos Humanos, con los idiomas del paso 6 medidos sobre otros artículos | el 78 % de sus seis traducciones está entre las diez más cercanas, 53 % sin el paso 6; la primera es correcta en el 72 % y el 75 % |
| Elementos similares para cada uno de sus 180 textos, medido del mismo modo | el 96 % de las cinco traducciones está entre las diez más cercanas, 11 % sin el paso 6 |
| 32 búsquedas en la muestra incluida | las diez más cercanas tratan todas del tema, en 3,5 de sus 4 idiomas de media, 2,0 sin el paso 6 |
| Estimación del idioma de 660 artículos de la Declaración en 22 idiomas | todos correctos, pero el persa cuenta como escritura árabe y el ucraniano como escritura cirílica |

## Límites

- **Un vínculo es una similitud, no un hallazgo.** No significa que dos elementos compartan fuente ni que uno trate del otro. Hasta aproximadamente un vínculo de cada diez puede deberse al azar, según el recuento de la propia herramienta.
- **La falta de vínculos no prueba nada.** En una colección muy variada la mayoría de los elementos queda sin vínculos. En la prueba de noticias en cinco idiomas salieron 24 vínculos de 204 oraciones.
- **La tarjeta gráfica importa.** Las fotos, el audio y el video la usan a través de WebGPU (Chrome o Edge recientes). Sin ella, Chrome y Edge usan hasta cuatro hilos del procesador. En una máquina de prueba con cuatro núcleos, las 208 oraciones de la muestra tardaron entonces 34 segundos; una foto, unos 4 segundos; un fragmento de audio, unos 3, y una parte de video, unos 30. Los navegadores que no permiten los hilos usan uno y tardan de dos a tres veces más. Los resultados son los mismos. Sin tarjeta gráfica, además, las imágenes se leen con menos detalle. No se disponía de una tarjeta gráfica real para las pruebas: con un sustituto por software, los textos se leyeron, pero las fotos y el audio fueron demasiado lentos para terminar.
- La voz se compara por lo que oye el modelo, sin transcripción. Para las palabras en sí usa Transcribir (HRC) y añade aquí la transcripción.
- Cada elemento se compara con todos los demás. Eso llevó unos 10 segundos con 4.000 elementos y crece con el cuadrado del número.
- La estimación del idioma es aproximada. Los idiomas poco representados cuentan junto con los demás textos, así que sus elementos pueden seguir agrupándose por idioma.

## Privacidad y red

Los archivos se leen en el navegador y nunca se suben. La herramienta contacta con jsDelivr para el código del programa (PapaParse 5.4.1, deck.gl 9.4.1, transformers.js 4.3.2, pdf.js 6.2.108 al abrir un PDF, mp4box 0.5.2 para el audio de los archivos MP4), con cdn.sheetjs.com para SheetJS 0.20.3 al abrir un archivo Excel, y con Hugging Face para el modelo: 207 MB para texto, 109 MB más para fotos o video y 189 MB más para audio, una sola vez. Sin tarjeta gráfica, dos archivos pequeños que describen la estructura del modelo vienen de `sjenit/embeddinggemma-2-ONNX-wasm` en el commit `ab555af`, porque los navegadores no pueden ejecutar en el procesador dos de las operaciones originales. Los pesos son los originales.

Un mapa guardado contiene los textos completos y copias pequeñas de las imágenes, pero no los archivos, así que desde él no se puede reproducir audio ni video. Trátalo como el material de origen.

## Mapas antiguos

Un mapa guardado con la versión anterior, solo de texto, se abre con sus textos y etiquetas, y hay que volver a crearlo: no se pueden comparar vectores de dos modelos.

## Archivos

`index.html` (tres pantallas), `app.js` (lectura, comprobaciones, mapa, búsqueda, etiquetas, guardado), `voices.js` (lo que cada idioma añade a una puntuación), `engine/` y `model.js` (el modelo; `engine/sw.js` permite que un marco oculto use varios hilos, y no guarda nada), `graph.js` (el método), `network.js` (ejecuta el método y el dibujo fuera de la página), `style.css`, `sample-multilingual.csv`, `samples/` (el ejemplo), `tests/` (el método; `record.cjs` y `voices.mjs` generan `samples/declaration.json` y `voices.js`). El audio se decodifica con `../transcribe/audio-extractor.js`, y UMAP está en `../jepajepa/vendor/`.

## Con el resto del kit

Los elementos y los vínculos se descargan como hojas de cálculo. Los elementos abiertos, seleccionados o etiquetados, o los que hay en la lista junto al mapa, se pueden guardar en el [expediente](../case/README.md) del kit, con su momento o página.
