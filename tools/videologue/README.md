# Videologue

Una herramienta en el navegador para investigadores que necesitan saber qué aparece en un conjunto de videos. Recorre cada video imagen por imagen, encuentra personas, rostros, vehículos, banderas y otras cosas, y crea un catálogo en el que cada entrada muestra la cosa, el archivo del que proviene y el momento en que aparece. Después puedes:

- **Revisar lo encontrado.** Filtrar por video o por tipo, abrir una entrada para ver el fotograma completo y el video a su alrededor, marcar una etiqueta como correcta o errónea, o ponerle tu propia etiqueta.
- **Añadir lo que se le escapó.** Detener un video, dibujar un recuadro y decir qué es. La entrada funciona como cualquier otra, incluidos los parecidos y las exportaciones, y queda marcada como añadida a mano. También puedes añadir videos sin buscar en ellos y catalogarlos por completo a mano.
- **Corregir la agrupación.** Fusionar entradas que muestran la misma cosa en un video, o abrir una entrada y separar una aparición que no le corresponde. Cada aparición conserva su propio fotograma y recuadro, así que una fusión se puede deshacer.
- **Buscar otra vez.** Buscar otra cosa en un video que ya está en el catálogo. Los nuevos resultados se añaden y nada de lo que hiciste cambia.
- **Seguir sujetos.** Indicar que entradas de cualquiera de tus videos muestran la misma persona, vehículo, lugar o símbolo. La página del sujeto muestra dónde aparece en cada video y qué otros sujetos están en pantalla al mismo tiempo, y puede listar parecidos que quizá le pertenezcan.
- **Encontrar parecidos.** Elegir una entrada y ordenar todo el catálogo, en todos los videos, según cuánto se le parece.
- **Crear colecciones.** Reunir entradas de cualquier video, ordenarlas y escribir notas sobre cada una.
- **Crear hojas de contactos.** Exportar una colección como páginas A4 (PNG, 300 puntos por pulgada) o como página web para imprimir o guardar como PDF. Cada imagen lleva su archivo de origen, su momento y si una persona la ha revisado.
- **Llevarte el material.** Descargar un ZIP con las imágenes, los fotogramas completos y una tabla (`items.csv`), o un archivo `.videologue` que se abre con esta herramienta en otra computadora.

Los videos se leen en el navegador y nunca se suben a ningún sitio. El catálogo se guarda en el almacenamiento propio del navegador (IndexedDB) hasta que lo elimines. Los videos en sí no se guardan.

Las etiquetas de los modelos se guardan en inglés, tal como los modelos las dan (también en los archivos de colección); la herramienta las muestra en español.

## Qué significan los resultados, y qué no

- **Las etiquetas son sugerencias.** Los modelos ponen nombres equivocados y se saltan cosas, sobre todo cuando son pequeñas, borrosas, están parcialmente ocultas o en la oscuridad.
- **Que no se encuentre nada no significa que no haya nada.** La herramienta mira una imagen cada medio segundo salvo que lo cambies, así que puede escapársele todo lo que dure menos.
- **Las puntuaciones no son probabilidades.** Solo ordenan las suposiciones de un mismo modelo.
- **Una entrada no siempre es una cosa.** La herramienta sigue cada cosa por su posición en la imagen y puede saltar de una persona a otra cuando se cruzan. También agrupa apariciones posteriores que se parecen. Lo contrario ocurre más a menudo: una persona listada varias veces. La agrupación está ajustada para preferir ese error, porque un duplicado se ve y una segunda persona oculta no.
- **Los rostros se encuentran, no se reconocen.** Nada aquí identifica a nadie. Un sujeto es la decisión propia de una persona de que varias imágenes muestran la misma cosa, y vale tanto como esa decisión. «En pantalla al mismo tiempo» compara los momentos de los avistamientos y no dice nada sobre si las personas se conocen.
- **Buscar otra vez puede listar algo dos veces.** Un resultado cuenta como ya conocido solo si es el mismo tipo de cosa, en el mismo lugar y en los mismos momentos. Si no, se lista, porque un duplicado se ve y una segunda persona oculta no. Los intervalos más cortos encuentran avistamientos nuevos y separados de las mismas cosas.
- **Una marca puede perderse en una fusión.** Si no todas las entradas fusionadas estaban marcadas igual, el resultado cuenta como sin revisar. Si alguna era una pista sin validar, el resultado también lo es.
- **Los tiempos se cuentan desde el inicio del archivo.** No dicen nada sobre cuándo ocurrieron los hechos.

## El ejemplo

[`../learn/?videologue`](../learn/) recorre paso a paso tres videos cortos y una pregunta: ¿qué autos se van de este estacionamiento? `samples/car-park-1.mp4` a `car-park-3.mp4` duran 7 segundos cada uno y no tienen sonido. El segundo empieza 3 minutos y 13 segundos después del primero, y el tercero 1 minuto y 38 segundos después.

**Material.** Los videos son de [MEVA](https://mevadata.org/) (Multiview Extended Video with Activities), que Kitware Inc. grabó para IARPA con el fin de probar programas que leen video de vigilancia, licencia [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Las personas que aparecen son unos 100 actores que [aceptaron ser filmados](https://arxiv.org/abs/2012.00914). Se recortaron de una [selección de diez minutos de grabaciones de MEVA](https://huggingface.co/datasets/Jordan8717/agentic-vbench-meva-activity-ledgers) (`meva_activity_montage.mp4`, desde los segundos 60.4, 433.3 y 591.6), se redujeron (de 1920 a 1280 píxeles de ancho) y se guardaron de nuevo. En ellos no se puede leer ningún rostro ni ninguna matrícula. Una cámara gira de una vista a otra y vuelve a este estacionamiento.

**Qué resulta.** Contado a ojo, el video 1 muestra diez autos y un elevador naranja, el video 2 los mismos diez autos, uno de ellos saliendo de la imagen, y cuatro personas, y el video 3 siete autos.

| Puntuación mínima | Video 1 | Video 2 | Video 3 |
|---|---|---|---|
| 0.40, como al inicio | 7 de 10 autos | 8 de 10 autos, 16 entradas para las cuatro personas | 6 de 7 autos |
| 0.25, como en el ejemplo | 10 de 10 autos | 10 de 10 autos, 19 entradas para las cuatro personas | 7 de 7 autos |

Los autos que faltan con 0.40 son oscuros y puntúan entre 0.26 y 0.32 en el video 1. Con 0.25 la herramienta aún pierde el rojo oscuro en el video 2, de los 3.5 a los 6 segundos, aunque no se mueve. Comparado con el auto plateado claro del video 1, el mismo auto en el mismo lugar en el video 2 puntúa 0.91, otro auto plateado junto a él de 0.76 a 0.81, y el mismo auto visto de lado en el video 3 solo 0.63. Así que un auto distinto aparece antes que el correcto. Por eso el ejemplo deja que elija una persona.

**Qué no se sabe.** Son imágenes claras y estables de una cámara en un mismo día. 0.25 es adecuado para ellas y no dice nada sobre otro material. Que el auto que circula en el video 3 sea aquel cuyo lugar está vacío se decidió a ojo. La grabación completa lo respalda: el auto está allí hasta que la cámara gira, y está retrocediendo cuando vuelve.

**Lo que trae el ejemplo.** `samples/answers.json` contiene lo que el detector más grande (D-FINE M) y el modelo que compara imágenes dijeron sobre estos tres videos, para que nadie tenga que descargar 150 MB para el ejemplo. `node videologue/tests/record.cjs` genera el archivo ejecutando la herramienta con sus modelos reales, en el procesador en lugar de la tarjeta gráfica, y después comprueba que los videos den el mismo catálogo solo con las respuestas, para siete valores de la puntuación mínima. La página lee el archivo solo con `?learn` en la dirección, y lo usa solo para estos tres archivos, que reconoce por su SHA-256. Todo lo demás se calcula mientras corre el ejemplo. Con `?learn` el catálogo se guarda aparte, en una base de datos llamada `videologue-learn`.

## Armas y víctimas: pistas sin validar

Estos detectores no se han validado con material de investigaciones. Están desactivados por defecto, sus resultados llevan la marca de «pista sin validar» en el catálogo, la tabla y las hojas de contactos, y la marca permanece hasta que una persona revise la entrada.

En diciembre de 2026 hicimos una prueba aproximada con 749 fotografías del conjunto de validación Open Images V7: 249 etiquetadas como si mostraran un arma de fuego u otra arma, 250 con personas sin ninguna y 250 sin lo uno ni lo otro. Solo pregunta si el detector señaló algo en alguna parte de la imagen, no si el recuadro estaba en el lugar correcto. Algunas imágenes sin etiqueta pueden mostrar un arma.

| Detector, con la puntuación usada | Imágenes con armas detectadas | Falsas alarmas, personas | Falsas alarmas, sin personas |
|---|---|---|---|
| Posibles armas de fuego: D-FINE M, clase "Gun", 0.20 | 67% | 4.8% | 0.4% |
| Modelo anterior del laboratorio (`war-c2yrn_detector.tflite`), cualquier etiqueta de arma, 0.50 | 31% | 3.2% | 5.6% |
| El mismo modelo, etiqueta "victim", 0.50 | no medido | 5.2% | 1.6% |
| Ya no se usa: `weapon_detector.tflite`, 0.50 | 63% | 20.0% | 24.8% |

Cabe esperar peores resultados con material real. Son fotografías nítidas, y las pruebas publicadas muestran que los detectores de armas pierden gran parte de su precisión con material con el que no se entrenaron: en el [benchmark CCTV-Gun](https://arxiv.org/html/2303.10703v3), modelos que alcanzaban una precisión media de 43 a 57 en un conjunto de CCTV cayeron a entre 4 y 12 cuando se entrenaron con otros conjuntos. No se sabe con qué frecuencia la etiqueta "victim" pasa por alto víctimas reales. Los datos de entrenamiento del modelo del laboratorio no están documentados aquí; su lista de etiquetas mezcla varios esquemas de nombres ("Pistol" y "pistol", "Long guns" y "long gun"), lo que sugiere conjuntos de datos combinados.

Las opciones YOLO26 y RF-DETR de la versión anterior se eliminaron porque sus etiquetas eran erróneas. Los archivos eran modelos COCO generales, pero la página renombraba sus primeras clases con nombres de armas, así que una persona corriente se habría señalado como "pistol" o "handgun" y casi todo lo demás como "victim". **Cualquier resultado obtenido con esas dos opciones debe descartarse.**

## Modelos y servidores contactados

| Qué | Modelo | Licencia | Descarga | Cuándo |
|---|---|---|---|---|
| Cosas | [D-FINE](https://github.com/Peterande/D-FINE) M, Objects365 (`onnx-community/dfine_m_obj365-ONNX` en `f78e6984`) con WebGPU, o S en 8 bits (`dfine_s_obj365-ONNX` en `a61e4cdf`) sin él | código Apache-2.0; ver abajo | 79 u 11 MB | primer video |
| Parecidos | [DINOv2 small with registers](https://huggingface.co/facebook/dinov2-with-registers-small) (`onnx-community/dinov2-with-registers-small` en `ec7abea1`) | Apache-2.0 | 44 o 24 MB | primer video |
| Rostros | [YuNet](https://huggingface.co/opencv/face_detection_yunet) 2023mar, en `models/yunet/` | MIT | 0.2 MB, desde este sitio | si se elige |
| Cosas que describas | [Grounding DINO tiny](https://huggingface.co/IDEA-Research/grounding-dino-tiny) (`onnx-community/grounding-dino-tiny-ONNX` en `ff690b0a`) | Apache-2.0 | 360 o 204 MB | si se elige |
| Modelo anterior de armas y víctimas | `exported_model 2/war-c2yrn_detector.tflite`, ejecutado con MediaPipe Tasks Vision 1.5.0 | Del propio laboratorio; MediaPipe es Apache-2.0 | 11 MB desde este sitio, 14 MB desde jsDelivr | si se elige |

Los modelos vienen de Hugging Face, y transformers.js 4.3.2 y su entorno de ejecución (unos 27 MB) de jsDelivr. Se descargan cuando se busca en un video por primera vez, no al abrir la página, así que un catálogo se puede leer, ordenar y ampliar a mano sin conexión. El navegador los guarda en caché. No se contacta ningún otro servidor.

Los pesos de D-FINE se entrenaron con [Objects365](https://www.objects365.org/download.html), cuyos términos solo permiten uso académico, y los autores de D-FINE advierten que no debe suponerse que estos pesos estén autorizados para uso comercial.

Dos cosas que conviene saber antes de cambiar un modelo:

- **No uses los archivos fp16 de D-FINE con WebGPU.** Se ejecutan sin error y no encuentran nada. Los archivos fp32 sí funcionan.
- **SigLIP 2, que usa la herramienta de búsqueda en imágenes y video, no sirve aquí para distinguir personas.** En nuestro video de prueba, los recortes de personas distintas puntuaron de 0.92 a 0.98 y los de la misma persona de 0.96 a 0.98. DINOv2 dio de 0.32 a 0.78 y de 0.48 a 0.82, lo que deja margen para un umbral.

## Cómo funciona

- `index.html` contiene el marcado y el diseño; los colores, la tipografía y los componentes vienen de `../shared/toolkit.css`.
- `app.js` lee los videos, ejecuta los modelos, guarda el catálogo y dibuja las vistas y las exportaciones.
- `core.js` contiene las partes que no necesitan página: seguir recuadros, detectar cortes, fusionar y separar entradas, comparar una nueva búsqueda con el catálogo, leer la salida de YuNet, los tiempos, la tabla y el archivo ZIP.
- `tests/core.test.mjs` comprueba `core.js`: `node --test tools/videologue/tests/core.test.mjs` desde la raíz del repositorio.
- `samples/` contiene los videos del ejemplo y lo que los modelos dijeron sobre ellos, generado con `tests/record.cjs`. Los pasos están en `../learn/steps/videologue.js`.

## Cómo ejecutarlo

Sirve la raíz del repositorio con cualquier servidor estático y abre `/tools/videologue/`:

```
python3 -m http.server 8000
```

Necesita una versión reciente de Chrome, Edge, Firefox o Safari, y solo se ha probado en Chromium. Con WebGPU, un video de 12 segundos tardó unos 6 segundos con las opciones predeterminadas en la Mac de desarrollo. Sin él, cuenta con unos segundos por cada imagen, y unos 12 segundos más por cada cosa que describas.

## Límites conocidos

- El navegador debe poder reproducir el video. Convierte antes otros formatos a MP4 (H.264).
- El SHA-256 de un video se registra solo para archivos de hasta 512 MB, porque el navegador tiene que mantener el archivo entero para calcularlo.
- La lectura se ejecuta en el hilo principal de la página, así que la página puede ir lenta mientras trabaja, sobre todo sin WebGPU.
- Un ZIP admite como máximo 4 GB.
- Cada aparición conserva su propio fotograma, así que los videos largos con muchas repeticiones ocupan más almacenamiento del navegador que antes.
- Los catálogos anteriores a diciembre de 2026 se abren tal como están, pero solo la mejor aparición de cada entrada tiene fotograma. Las demás no se pueden abrir ni separar, y al buscar otra vez pueden listarse por segunda vez.
- Los archivos de colección son ahora de la versión 2. Esta versión también abre los de la versión 1, pero las copias antiguas de la herramienta no pueden abrir los nuevos.
- `*.onnx` y `*.tflite` están en el `.gitignore` del repositorio. `models/yunet/onnx/model.onnx` y `exported_model 2/war-c2yrn_detector.tflite` son necesarios, así que añádelos con `git add -f`.
- Estos archivos antiguos se conservan pero no se usan: `weapon_detector.tflite`, `exported_model copy/`, `models/yolo26/`, `models/rf-detr-seg/` y los archivos `float_ckpt` y `metadata.json` de `exported_model 2/`.

## Con el resto del kit

La entrada abierta, las marcadas, la colección o el sujeto abiertos, o todo lo que está a la vista se puede guardar en el [expediente](../case/README.md) del kit, con la imagen, el momento en el video, tu nota y el nombre del sujeto.
