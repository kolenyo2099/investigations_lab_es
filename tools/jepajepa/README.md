# Jepa! Jepa!, búsqueda de imágenes y video

Una herramienta de navegador para quienes investigan y necesitan ordenar y buscar en un gran montón de fotos y videos. Añades imágenes, videos o una carpeta entera, y la herramienta los mantiene como una sola colección.

- **Busca** desde la barra superior, con palabras («un camión blanco en un camino de tierra») o con una imagen que elijas, pegues o sueltes en la barra. Cada imagen y fotograma se ordena según cuánto se ajusta. Los resultados se pueden listar por video en orden temporal, y un detector de objetos puede revisar los primeros y dibujar recuadros. Busca cada palabra por separado, así que las palabras de un recuadro se indican: un recuadro de «person» no dice nada del chaleco. El detector solo entiende inglés.
- **Grupos** junta las imágenes parecidas, una fila por grupo, para ojear unos miles rápidamente.
- **Todas las imágenes** muestra todo en el orden en que se añadió, y **Mapa** dispone la colección por parecido.
- **Selección** contiene las imágenes que marcaste con estrella o en las que escribiste una nota.

Los fotogramas seguidos de un video se apilan como una sola imagen, con un contador, mientras al modelo le parezcan casi iguales (0,93 o más en su escala) y sigan mostrando la misma escena. Para la escena, cada fotograma se superpone al anterior como una pequeña imagen en gris. El modelo solo no puede distinguirlo, porque todas las escenas de una vieja película en blanco y negro le parecen iguales. No se oculta nada: el visor recorre cada fotograma, y el apilado se puede desactivar.

Al abrir una imagen se ven los fotogramas alrededor de ese momento y las imágenes más parecidas de otras partes. Tras buscar con una imagen, esa imagen queda junto al resultado para comparar los detalles. Las flechas recorren la vista actual y K selecciona una imagen. Un momento se puede ver en su video mientras el archivo esté abierto en esta visita; después, vuelve a añadir el video y no se lee por segunda vez.

Los archivos se leen en el navegador y nunca se suben. La colección se guarda en el almacenamiento privado del navegador (OPFS) y se puede descargar como un archivo `.jjcollection` y abrir en otra computadora.

## El ejemplo

Doce fotos de hospitales dañados en tres ciudades ucranianas y un noticiero de 1956. «Apréndelo paso a paso» recorre todo dentro de la propia herramienta: añadir fotos y una película, qué valor tiene un grupo, el mapa, encontrar el original de una copia en gris, qué se le escapa a una búsqueda con una imagen, buscar con palabras, comprobar los recuadros del detector de objetos, encontrar un momento en la película, la selección y el guardado. Está en [`../learn/`](../learn/README.md).

| Archivo en `samples/` | Foto en Wikimedia Commons | Tomada | Autoría | Licencia |
|---|---|---|---|---|
| `chernihiv-heart.jpg` | [Chernihiv cardiology hospital 1](https://commons.wikimedia.org/wiki/File:Chernihiv_cardiology_hospital_1.jpg) | 10 de abril de 2022 | Star61 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `chernihiv-regional.jpg` | [Chernihiv regional hospital](https://commons.wikimedia.org/wiki/File:Chernihiv_regional_hospital.jpg) | 11 de abril de 2022 | Star61 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `chernihiv-dental-1.jpg` | [Зруйнована дитяча поліклініка у Чернігові](https://commons.wikimedia.org/wiki/File:%D0%97%D1%80%D1%83%D0%B9%D0%BD%D0%BE%D0%B2%D0%B0%D0%BD%D0%B0_%D0%B4%D0%B8%D1%82%D1%8F%D1%87%D0%B0_%D0%BF%D0%BE%D0%BB%D1%96%D0%BA%D0%BB%D1%96%D0%BD%D1%96%D0%BA%D0%B0_%D1%83_%D0%A7%D0%B5%D1%80%D0%BD%D1%96%D0%B3%D0%BE%D0%B2%D1%96.jpg) | 3 de abril de 2022 | Star61 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `chernihiv-dental-2.jpg` | [Зруйнована дитяча стоматполіклініка](https://commons.wikimedia.org/wiki/File:%D0%97%D1%80%D1%83%D0%B9%D0%BD%D0%BE%D0%B2%D0%B0%D0%BD%D0%B0_%D0%B4%D0%B8%D1%82%D1%8F%D1%87%D0%B0_%D1%81%D1%82%D0%BE%D0%BC%D0%B0%D1%82%D0%BF%D0%BE%D0%BB%D1%96%D0%BA%D0%BB%D1%96%D0%BD%D1%96%D0%BA%D0%B0.jpg) | 3 de abril de 2022 | Star61 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `balakliia-1.jpg` | [Balakliia Central District Hospital after fighting (2022-11-12) 01](https://commons.wikimedia.org/wiki/File:Balakliia_Central_District_Hospital_after_fighting_%282022-11-12%29_01.jpg) | 12 de noviembre de 2022 | Kharkiv Regional State Administration | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `balakliia-2.jpg` | [Balakliia Central District Hospital after fighting (2022-11-12) 02](https://commons.wikimedia.org/wiki/File:Balakliia_Central_District_Hospital_after_fighting_%282022-11-12%29_02.jpg) | 12 de noviembre de 2022 | Kharkiv Regional State Administration | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `balakliia-3.jpg` | [Balakliia Central District Hospital after fighting (2022-11-12) 03](https://commons.wikimedia.org/wiki/File:Balakliia_Central_District_Hospital_after_fighting_%282022-11-12%29_03.jpg) | 12 de noviembre de 2022 | Kharkiv Regional State Administration | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `balakliia-4.jpg` | [Balakliia Central District Hospital after fighting (2022-11-12) 10](https://commons.wikimedia.org/wiki/File:Balakliia_Central_District_Hospital_after_fighting_%282022-11-12%29_10.jpg) | 12 de noviembre de 2022 | Kharkiv Regional State Administration | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `izium-1.jpg` | [Izium Central City Hospital after Russian shelling (2023-06-04) 01](https://commons.wikimedia.org/wiki/File:Izium_Central_City_Hospital_after_Russian_shelling_%282023-06-04%29_01.jpg) | 4 de junio de 2023 | Дмитро Зубков (Dmytro Zubkov) / Kharkiv Regional State Administration | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `izium-2.jpg` | [Izium Central City Hospital after Russian shelling (2023-06-04) 02](https://commons.wikimedia.org/wiki/File:Izium_Central_City_Hospital_after_Russian_shelling_%282023-06-04%29_02.jpg) | 4 de junio de 2023 | Дмитро Зубков (Dmytro Zubkov) / Kharkiv Regional State Administration | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `izium-3.jpg` | [Izium Central City Hospital after Russian shelling (2023-06-04) 03](https://commons.wikimedia.org/wiki/File:Izium_Central_City_Hospital_after_Russian_shelling_%282023-06-04%29_03.jpg) | 4 de junio de 2023 | Дмитро Зубков (Dmytro Zubkov) / Kharkiv Regional State Administration | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `izium-4.jpg` | [Izium Central City Hospital after Russian shelling (2023-07-11) 01](https://commons.wikimedia.org/wiki/File:Izium_Central_City_Hospital_after_Russian_shelling_%282023-07-11%29_01.jpg) | 11 de julio de 2023 | Kharkiv Regional State Administration | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

**La película** es [«France Digs In for Total Algerian War»](https://commons.wikimedia.org/wiki/File:1956-05-21_France_Digs_in_For_Total_War_in_Algeria.ogv), Universal Newsreel, 21 de mayo de 1956, de dominio público. El ejemplo toma los 22 segundos que ya están en [`../same-same/samples/`](../same-same/README.md).

**Qué se cambió.** Las fotos se redujeron de tamaño. `posted-again.jpg` se hizo para este ejemplo a partir de la foto del hospital regional: una parte de ella, en gris, de 360 píxeles de ancho y guardada con baja calidad, como quedan las imágenes después de compartirse. Tiene la misma licencia que la foto.

**Lo que sale.** Al principio, cuatro grupos: las doce fotos en uno y la película en los otros tres. Con seis grupos, las cuatro fotos de Balakliia quedan solas, y otro grupo mezcla Chernihiv con Izium. La búsqueda con la copia en gris pone primero el original, con 0,84. La siguiente imagen, de otro hospital, tiene 0,83. La búsqueda con la entrada de la clínica dental pone el otro lado del mismo edificio apenas en noveno lugar. «Yellow vest» pone primero las dos fotos con chalecos amarillos (0,039 y 0,031), y luego soldados de la película en blanco y negro (0,030). El detector de objetos dibujó un recuadro en 14 de las 20 mejores imágenes, y solo esas dos muestran un chaleco amarillo. A una tela amarilla le dio 0,80, tanto como a un chaleco de verdad. «Soldiers» pone primero las dos escenas con soldados, y luego el título de la película, que solo habla de guerra.

**Lo que no se sabe.** Los lugares, fechas y causas son los que indican los autores de las fotos. Aquí no se comprobaron. Que dos fotos muestran los dos lados de una misma clínica dental se deduce de los datos de sus archivos, que indican el mismo lugar con 76 segundos de diferencia, y de sus descripciones. La herramienta no lo descubre.

**Qué viene incluido.** Los modelos son descargas de 95, 318 y 205 MB. Para que nadie las necesite en el ejemplo, `samples/known.json` contiene lo que obtuvieron de estas fotos, esta película, la copia en gris y las dos búsquedas, y los recuadros del detector. `tests/record.cjs` lo genera ejecutando la propia herramienta; no se edita nada, y la herramienta lo indica después de añadir los archivos. La página lo usa solo con `?learn`, y solo para exactamente el mismo archivo o las mismas palabras. Todo lo demás pasa por los modelos como de costumbre. Grupos, mapa y clasificaciones se calculan cada vez en el navegador. El ejemplo guarda su colección en una carpeta propia (`jepajepa-learn`), que se vacía en cada inicio, y no toca la tuya.

## Qué significan los resultados y qué no

- Un **grupo** significa que el modelo ve las imágenes visualmente similares: misma escena, ángulo, colores o composición. No es un hallazgo. Imágenes de lo mismo pueden caer en grupos distintos, y el número de grupos lo decides tú.
- Una **búsqueda** siempre devuelve una clasificación de toda la colección. El número de similitud solo compara elementos dentro de esa búsqueda; no es un nivel de confianza ni una probabilidad.
- **Que no haya coincidencia no significa que no exista.** Al modelo se le pueden escapar cosas pequeñas, recortadas, invertidas, regrabadas, tapadas con texto o vistas desde otro ángulo, y el video solo se muestrea cada cierto número de segundos. Al detector de objetos también se le escapan cosas. Revisa el material antes de concluir que algo no está.

La interfaz dice todo esto donde aparecen los resultados.

## Modelos y servidores contactados

| Qué | Modelo | Licencia | Descarga | Cuándo |
|---|---|---|---|---|
| Imágenes | [SigLIP 2 base, patch 16, 224 px](https://huggingface.co/google/siglip2-base-patch16-224), torre de visión, 8 bits (`onnx-community/siglip2-base-patch16-224-ONNX` en el commit `ba1f3b08`) | Apache-2.0 | unos 95 MB | la primera vez que se añaden archivos |
| Descripciones | La torre de texto del mismo modelo, 8 bits, más su tokenizador | Apache-2.0 | unos 318 MB | primera búsqueda por descripción |
| Detector | [Grounding DINO tiny](https://huggingface.co/IDEA-Research/grounding-dino-tiny) (`onnx-community/grounding-dino-tiny-ONNX` en el commit `ff690b0a`), fp16 en WebGPU u 8 bits en el procesador | Apache-2.0 | unos 361 MB o 205 MB | primera revisión con el detector de objetos |

Los modelos vienen de Hugging Face; la biblioteca transformers.js y el archivo WebAssembly de ONNX Runtime (unos 27 MB) vienen de la CDN jsDelivr. El navegador guarda todo en caché, así que después del primer uso la herramienta funciona sin conexión. No se contacta ningún otro servidor; las fuentes tipográficas se sirven desde `../shared/fonts/`.

SigLIP 2 sustituyó a CLIP ViT-B/32 porque relaciona mucho mejor las descripciones con las imágenes y su torre de texto es multilingüe. El costo es el tamaño: su torre de texto incluye un vocabulario de 256 000 palabras, por eso solo se descarga cuando buscas por descripción por primera vez. El antiguo modo I-JEPA se eliminó: sus 634 MB de pesos eran el archivo más grande del repositorio, no tenía búsqueda por texto y era el que peor encontraba la misma escena.

## Cómo funciona

- `index.html` contiene la estructura y el CSS de disposición propio de la herramienta; los colores, la tipografía y los componentes vienen de `../shared/toolkit.css`.
- `app.js` lee los archivos, ejecuta el modelo con [transformers.js](https://github.com/huggingface/transformers.js) 4.3.2 (cargado desde jsDelivr en esa versión exacta), guarda la colección y dibuja las vistas. Usa WebGPU cuando el navegador lo tiene y, si no, el procesador.
- `worker.js` agrupa la colección (k-means esférico con semilla fija) y dispone el mapa con [UMAP](https://github.com/PAIR-code/umap-js) 1.4.0 (incluido en `vendor/`), fuera del hilo principal. La misma colección da siempre los mismos grupos y el mismo mapa.
- Cada imagen se convierte en un vector de 768 números, guardado como enteros de 8 bits. En el procesador, el modelo lee una imagen cada vez, así que una imagen siempre obtiene los mismos números. En una tarjeta gráfica lee ocho a la vez, que es más rápido. En un modelo de 8 bits, las imágenes leídas juntas pueden cambiar un poco los números unas de otras: con cuatro a la vez en el procesador, la misma imagen solo llegó a 0,98–0,99 consigo misma. Las búsquedas comparan la consulta con todos los elementos de la colección; no hay índice aproximado, así que no se omite nada.
- Los videos se muestrean a intervalos fijos (un fotograma por segundo por defecto, máximo 600 por video; cámbialo en «Cómo se lee el video»). Cada fotograma muestreado es un elemento propio con su momento.
- Las imágenes y fotogramas a tamaño completo se guardan en el almacenamiento del navegador para que se abran a tamaño completo y el detector pueda revisarlos. Un archivo de colección solo contiene miniaturas y vectores.

## Cómo ejecutarlo

Sirve la raíz del repositorio con cualquier servidor estático y abre `/jepajepa/`:

```
python3 -m http.server 8000
```

Necesita una versión reciente de Chrome, Edge, Firefox o Safari. WebGPU hace que añadir archivos sea varias veces más rápido, pero no es obligatorio.

## Límites conocidos

- Añadir archivos se ejecuta en el hilo principal de la página, así que puede sentirse lenta mientras se lee una carpeta grande, sobre todo sin WebGPU.
- Una búsqueda con una imagen compara imágenes completas. Una pequeña parte de una foto, o un edificio visto desde el otro lado, puede quedar muy abajo en la clasificación.
- El mapa dispone como máximo 4000 elementos repartidos uniformemente; las demás vistas incluyen todos. Las imágenes del mapa se separan y se reparten para llenar el espacio, así que las distancias son aproximadas.
- Quitar un elemento no reduce el archivo de miniaturas hasta que se borra la colección.
- En las colecciones hechas con la versión anterior (CLIP o I-JEPA) no se puede buscar con el modelo nuevo. La herramienta ofrece eliminarlas; hay que volver a añadir los archivos.

## Con el resto del kit

Cualquier imagen se puede añadir a la selección con una nota. La selección tiene su propia vista, se descarga como página y es lo que se guarda en el [expediente](../case/README.md) del kit.
