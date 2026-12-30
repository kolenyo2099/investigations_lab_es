# Censorama

Reproduce un video cubriendo a las personas que parecen heridas o muertas y dejando visible todo lo demás, para que quienes investigan puedan seguir lo que pasa en imágenes angustiantes con menos exposición. Funciona por completo en el navegador: el video se lee en el dispositivo y nunca se sube. Los modelos vienen de Hugging Face y transformers.js viene de jsDelivr; todo lo demás se sirve desde esta carpeta. Es una ayuda para mirar, no una herramienta de anonimización, y no puede guardar una copia cubierta.

## Las dos formas de cubrir

- **Solo a quienes parezcan heridos o muertos** (por defecto). Grounding DINO tiny encuentra a las personas, y un detector YOLO26 entrenado solo con personas heridas mira la imagen entera. Luego un clasificador DINOv2 juzga a cada persona encontrada, y también cada lugar donde el detector solo tuvo una leve sospecha. Se cubre a alguien si el clasificador cree que puede estar herido, o si el detector está bastante seguro por sí solo. Cada cobertura sigue la silueta de la persona (SAM 2.1 tiny), y recurre al rectángulo simple cuando la silueta es dudosa. Dos ajustes, que se pueden cambiar mientras se mira, deciden cuánta seguridad hace falta: el precavido es el predeterminado y cubre a cualquiera que pueda estar herido, y el ligero cubre solo a quienes claramente parezcan heridos. Ambos usan los mismos modelos con distintos umbrales, así que cambiar no obliga a preparar el video de nuevo.
- **A todos, salvo en algunas posturas**. Toda persona encontrada recibe una cobertura que sigue su silueta (SAM 2.1 tiny), a menos que un segundo clasificador DINOv2 esté muy seguro de una postura que hayas desmarcado. Es la opción más precavida.

Los modelos son demasiado lentos para ejecutarse en directo, así que la página analiza el video por delante de quien mira, 4 imágenes por segundo por defecto. El video se reproduce a su velocidad y empieza cuando debería poder llegar al final sin esperas. En un Apple M4 Max, un fragmento de 26 segundos tardó 50 segundos en prepararse en Chrome con las opciones predeterminadas. Las imágenes con muchas personas tardan más, sobre todo con la segunda forma de cubrir, que puede necesitar varios segundos para una sola imagen de una multitud. La página y el proceso gráfico del navegador usaron juntos unos 4 GB de memoria en esa Mac, y no se han probado computadoras con menos memoria.

## Cómo falla sin mostrar nada

Ninguno de los dos elementos `<video>` es visible nunca. Una imagen del video se dibuja junto con las coberturas de las imágenes analizadas a ambos lados y de sus vecinas, en un solo paso, y solo cuando todas ellas se han procesado. Las imágenes intermedias no se han analizado. Si una no se parece a ninguna de las analizadas a su alrededor, por ejemplo tras un corte, se muestra en su lugar la imagen analizada más cercana. Alguien que entre y salga del cuadro entre dos análisis, en un cuarto de segundo, puede llegar a verse. Saltar a otro punto, cambiar una opción de detección, un resultado inservible del modelo o cualquier otro error dejan la pantalla en negro. Además, toda la imagen empieza difuminada. Los navegadores que no pueden difuminar dentro de un canvas obtienen el mismo difuminado con los estilos de la página.

La página no abre videos en Safari, ni en ningún navegador de un iPhone o iPad, porque todos comparten su motor. Pasado medio minuto aproximadamente, ese motor sigue informando cada salto como terminado pero entrega la misma imagen antigua (visto en macOS 26.7.3), de modo que quien mira se perdería lo que pasa. Los modelos en sí dieron allí casi las mismas respuestas.

En algunas tarjetas gráficas un modelo puede además ejecutarse sin ningún error y aun así devolver disparates, que se verían igual que «aquí no hay nadie». Por eso, cada vez que se carga la página, los modelos miran primero `check.png`, un retrato de la NASA de la astronauta Eileen Collins, y la página se niega a continuar a menos que sus respuestas coincidan con las listas `check` de `hurt.json` y `posture.json`. Después de cambiar un modelo, cárgalo en la página, ejecuta `(await import("./models.js")).look("hurt")` (o `"most"`) en la consola y pon las nuevas respuestas en esa lista.

## Límites

La tabla siguiente se hizo con rectángulos simples. Con siluetas, en las 274 imágenes de una prueba anterior (127 personas heridas), 120 personas tenían al menos la mitad del cuerpo oculta, frente a 121 con rectángulos, y las imágenes con algún herido quedaron ocultas en un 31 % en lugar de un 41 %. Sus siluetas de referencia las dibujó el mismo modelo SAM, así que esta comparación no es independiente. Las siluetas dejan visible el suelo alrededor de la persona, y la sangre que haya en él.

Estas cifras salen del código de esta misma página, ejecutado en Chrome sobre imágenes que los modelos no habían visto. Se considera cubierta a una persona cuando al menos la mitad está oculta.

| Imágenes | Ajuste | Personas heridas cubiertas | Imágenes sin heridos en las que se cubrió algo | Qué parte de esas imágenes quedó oculta |
| --- | --- | --- | --- | --- |
| 322 de caídas, protestas, el huracán María y el terremoto de México de 2017 | precavido | 93 de 98 | 97 de 235 | 13 % |
| Las mismas | ligero | 91 de 98 | 38 de 235 | 5 % |
| 98 de Siria, revisadas a mano | precavido | 34 de 37 | 17 de 62 | 10 % |
| Las mismas | ligero | 31 de 37 | 7 de 62 | 4 % |

La mayoría de las personas heridas del primer conjunto, 88 de 98, son personas que cayeron, y sus etiquetas son aquellas en las que coincidieron dos pasadas independientes de un revisor de IA (Claude Sonnet). Ese conjunto se reservó y se usó una sola vez, después de elegir los modelos y umbrales con otras imágenes de las mismas fuentes, así que con material muy distinto los resultados pueden ser peores. En un video, además, cada persona conserva las coberturas de las imágenes de un cuarto de segundo antes y después, algo que estas pruebas con imágenes sueltas no cuentan.

No se buscan sangre, lesiones ni restos humanos por sí solos, y ninguna de las dos formas de cubrir encuentra a todo el mundo.

## El ejemplo

`../learn/?censorama` recorre la página paso a paso con 22 segundos de un noticiero real: «France Digs In for Total Algerian War», Universal Newsreel, 21 de mayo de 1956, [dominio público](https://commons.wikimedia.org/wiki/File:1956-05-21_France_Digs_in_For_Total_War_in_Algeria.ogv), el archivo `../same-same/samples/newsreel-1956.mp4`. Muestra soldados en una carretera, un incendio, humo y escombros. Nadie resulta herido. Allí los modelos no se ejecutan: `models.js` se ejecutó una vez sobre sus 87 imágenes analizadas, en un procesador en lugar de una tarjeta gráfica, y las respuestas se conservan sin cambios. La película, las coberturas y los ajustes funcionan como con cualquier otro video.

## Notas

Mientras miras puedes escribir notas sobre momentos concretos, para que nadie tenga que volver a verlos. Se conservan hasta que se cierra la pestaña, se descargan como hoja de cálculo y se pueden guardar en el [expediente](../case/README.md) del kit. No se guarda ninguna imagen con ellas.

## Archivos

- `index.html`, `styles.css`, `app.js`: la página. `models.js`: el proceso de modelos. `masks.js`: aritmética de máscaras e imágenes, comprobada con `node test_masks.mjs`.
- `example.js`, `example.json.gz`: lo que los modelos encontraron en la película del ejemplo paso a paso. Los pasos están en `../learn/steps/censorama.js`.
- `check.png`: la imagen para la comprobación descrita arriba. El retrato de la NASA es de dominio público; esta copia viene del paquete scikit-image, derecha a la izquierda y girada de lado a la derecha.
- `vendor/`: onnxruntime-web 1.31.1 (MIT, Microsoft), que ejecuta los modelos.
- transformers.js 4.3.2 (Apache-2.0, Hugging Face) se carga desde jsDelivr. El import map de `index.html` indica la versión y su suma de verificación, así que los navegadores rechazan cualquier otro archivo. No se guarda en `vendor/` porque el análisis de secretos de GitHub confunde uno de sus nombres de clase con una clave de API y rechaza el push.
- `LICENSE.txt`: la licencia de esta carpeta.

## Modelos

Los pesos están en [kolenyo/censorama-2](https://huggingface.co/kolenyo/censorama-2) en Hugging Face, y `MODELS`, al principio de `models.js`, los fija a un commit concreto. El navegador los conserva después de la primera visita. Esa página describe además las imágenes de entrenamiento y contiene los scripts de entrenamiento.

| Modelo | Para qué sirve | Tamaño | Licencia |
| --- | --- | --- | --- |
| `people`: Grounding DINO tiny, ajustado | encuentra a las personas, en las dos formas de cubrir | 141 MB | CC BY-NC 4.0 |
| `hurt/yolo.onnx`: YOLO26s, entrenado con personas heridas | busca personas heridas en la imagen entera | 38 MB | AGPL-3.0 |
| `hurt/hurt.onnx`: DINOv2 base, promedio de tres entrenamientos | juzga si alguien parece herido o muerto | 50 MB | CC BY-NC-SA 4.0 |
| `posture`: DINOv2 base | estima posturas, para la segunda forma de cubrir | 50 MB | CC BY-NC 4.0 |
| `sam2.1-tiny`: SAM 2.1 tiny, sin cambios | traza siluetas, para la segunda forma de cubrir | 34 MB | Apache-2.0 |

`hurt/hurt.json` contiene los umbrales de los dos ajustes. Para probar un modelo modificado, súbelo a ese repositorio y pon el nuevo commit en `MODELS`.

## Licencia

El detector YOLO26 está bajo AGPL-3.0, que exige que un sitio que lo sirva publique su código, así que todo lo escrito para esta carpeta también está bajo [AGPL-3.0](LICENSE.txt). La primera pantalla de la página enlaza a este código y a los modelos. Algunas de las imágenes que entrenaron los modelos de `hurt` provienen de CrisisMMD, que es para uso no comercial, así que limita el uso de los modelos a fines no comerciales.

## Cómo ejecutarlo

Sirve la carpeta superior, por ejemplo con `python3 -m http.server 8774`, y abre `/censorama/`. Necesita Chrome o Edge en una computadora, y se recomienda mucho WebGPU. Se ha probado en el motor de Chrome en una Mac, y todavía no en Firefox ni en Windows.

Pruebas, desde la carpeta de las herramientas: `node censorama/test_masks.mjs`, `node learn/tests/learn.e2e.cjs censorama` y `MODELS=1 VIDEO=<un video> node shared/tests/tools.e2e.cjs censorama`, que necesita los modelos.
