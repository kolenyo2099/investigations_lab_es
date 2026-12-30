# Ch-Ch-Changes

Ch-Ch-Changes descubre dónde y cuándo cambió el terreno. Di qué cambió con tus propias palabras (en inglés, porque el modelo solo entiende inglés), por ejemplo «desert» antes y «solar farm» después, elige una zona y la app busca ese cambio en imágenes anuales del satélite Sentinel-2. La búsqueda se ejecuta en tu navegador, en un ordenador o un teléfono.

Cada resultado es un lugar que revisar, no un hallazgo.

## Cómo usarlo

1. Busca un lugar y pulsa **Usar lo que muestra el mapa** (como máximo los 15 km centrales) o dibuja un recuadro.
2. Pulsa un cambio predefinido, como *Nueva planta solar*, o escribe tus propias palabras en inglés. Si no sabes qué había antes, deja esa casilla vacía, porque suponer mal puede ocultar un cambio real.
3. Elige los años y un mes con pocas nubes. La app toma una imagen por año, siempre de ese mes.
4. Pulsa **Buscar en esta zona**. La primera búsqueda descarga además el modelo, unos 150 MB, que el navegador conserva.
5. Abre un resultado para comparar sus dos imágenes, probar otras fechas, ver las imágenes más nítidas de Esri o abrir el lugar en otros mapas.
6. Guarda un informe con cifras e imágenes, una tabla (CSV) o un archivo de mapa (GeoJSON).

En *Más opciones* están la intensidad mínima que mostrar y otras tres formas de ordenar los resultados. Las búsquedas se guardan en el navegador, y una que detuviste se puede continuar.

## El ejemplo

«Aprender paso a paso» busca el momento en que se construyó un centro de detención cerca de Dabancheng, en Xinjiang, China. En octubre de 2018 la BBC informó de [un enorme recinto amurallado](https://bbc.in/2ytNBMY) allí, en un terreno que en julio de 2015 era arena vacía. En 2021, a la agencia Associated Press [le mostraron el lugar por dentro](https://religionnews.com/2021/07/22/room-for-10000-inside-chinas-largest-detention-center/).

La zona tiene 48 cuadrados y los años van de 2017 a 2023. Con las palabras *large buildings* (edificios grandes), los cuatro primeros resultados son partes del recinto. Con *prison* (prisión), el tercero es el pueblo y el cuarto una aldea donde no se construyó nada, y el ejemplo lo usa para mostrar cómo detectar resultados falsos.

La búsqueda se grabó con la propia app el 28 de diciembre de 2026, para que nadie tenga que descargar el modelo para aprender. `samples/pictures.bin` contiene las imágenes (contiene datos modificados de Copernicus Sentinel, de 2017 a 2023) y `samples/search.json` indica cómo de bien encaja cada una con 24 palabras. La lista se calcula a partir de ahí en el navegador, igual que tras una búsqueda real. Las palabras que no se grabaron inician una búsqueda real. El ejemplo guarda sus búsquedas aparte de las tuyas.

## Cómo funciona

La zona se divide en cuadrados de hasta 1,28 km. Para cada cuadrado y año, la app lee una imagen de 144 por 144 píxeles, a unos 9 metros por píxel, del archivo público de Sentinel-2, y omite las imágenes en las que más del 8% es nube, sombra o nieve, o en las que falta una parte.

Un modelo GeoRSCLIP comprimido (ViT-B/32) compara cada imagen con tus palabras, entera y en nueve partes. Después la app sigue ambas descripciones a lo largo de los años con las fórmulas de [ChangeScan](https://arxiv.org/abs/2612.13564), trasladadas desde el código de los autores y contrastadas con él.

La app pone primero los cuadrados en los que el conjunto de los años encaja mejor con tus palabras. Para cada momento posible, compara todas las imágenes anteriores con todas las posteriores: las palabras de *Antes* deben estar y desvanecerse, y las de *Después* deben aparecer y mantenerse. Así, una imagen rara no pasa por un cambio. Los dos órdenes propios de ChangeScan están en *Más opciones*, igual que el ajuste de solo dos imágenes. Cuando incluso el mejor resultado encaja mal con tus palabras, la app advierte de que la búsqueda probablemente no encontró nada.

## Qué se midió

Probamos los cambios predefinidos en 33 zonas de 12,7 por 12,7 km en 13 países, donde se sabe que uno de estos cambios ocurrió entre 2018 y 2023. Un cuadrado cuenta como correcto cuando cambió al menos una décima parte.

| Búsqueda | Zonas | Correctos por azar | Correctos entre los diez primeros | Primer resultado correcto | Cambios reales en la lista |
|---|---|---|---|---|---|
| Nueva planta solar | 8 | 7% | 43% | 8 de 8 | 62% |
| De bosque a cultivos | 10 | 19% | 64% | 9 de 10 | 68% |
| Casas nuevas | 9 | 22% | 37% | 6 de 9 | 33% |
| Nuevo embalse | 6 | 28% | 97% | 6 de 6 | 69% |
| Todas | 33 | 19% | 57% | 29 de 33 | 57% |

- **Fechas.** El año del cambio estaba entre las dos fechas en el 59% de los resultados correctos, y se desviaba como mucho un año en el 80%.
- **Cambios que no ocurrieron.** En 99 búsquedas de un cambio que no había ocurrido en esa zona, la lista estaba vacía o venía con la advertencia en 70. La advertencia nunca apareció cuando el cambio era real.
- **Órdenes propios de ChangeScan.** Daban un 50% y un 55% de correctos entre los diez primeros, y el primer resultado era correcto en 20 y 25 de las 33 zonas.

Las palabras, el orden y los umbrales de la advertencia se eligieron sobre estas mismas zonas, así que en otras espera algo menos. No se han medido otras palabras. La comprobación se hizo antes de que la app empezara a omitir toda imagen con una parte ausente; hasta entonces podía faltar hasta un 8%. Las plantas solares se eligieron al azar en Estados Unidos, los bosques en diez regiones donde se tala mucho y las casas alrededor de grandes ciudades; los embalses están detrás de presas que se sabe que se cerraron en esos años, porque hay pocas. Lo que cambió allí procede de la US Large-Scale Solar Photovoltaic Database, de Hansen Global Forest Change y de la cobertura anual del suelo de Impact Observatory y Esri.

## Límites

- Las imágenes de 10 metros muestran campos, bosques, agua, grandes instalaciones y barrios. Una casa, una carretera o un campamento pequeño suelen ser demasiado pequeños.
- Con una imagen por año se sabe entre qué dos fechas cambió algo, no qué día.
- La bruma, la luz y las estaciones aún pueden parecer un cambio.
- Una zona de más de 144 cuadrados se busca por partes y necesita un navegador que pueda usar la tarjeta gráfica. En un ordenador rápido, 180 cuadrados con tres imágenes cada uno tardaron medio minuto, pero un ordenador o una conexión más lentos pueden necesitar muchas veces más.
- Sin tarjeta gráfica la búsqueda funciona, pero tarda de diez minutos a una hora, o más en una zona grande.
- Las imágenes más nítidas de Esri llevan la fecha en que se tomaron. Si el servicio de fechas de Esri no responde en 15 segundos, la app solo sabe cuándo se publicó la imagen y dice, por ejemplo, «antes del 27 feb 2017».

## Con qué se conecta

Tus palabras y resultados se quedan en tu navegador. Estos servicios ven dónde miras:

| Servicio | Cuándo | Qué puede ver |
|---|---|---|
| Element 84 Earth Search y su almacenamiento de imágenes | Al buscar | La zona, los años y el mes |
| Esri (ArcGIS Online) | El mapa y las *imágenes más nítidas* | Los lugares en pantalla |
| Open-Meteo | Al buscar un nombre de lugar | El nombre |
| Hugging Face y jsDelivr | La primera búsqueda | Que se descargan el modelo y su código |

Con Google Maps, el Copernicus Browser y los demás mapas de *Abrir en* solo hay conexión cuando sigues sus enlaces.

## Código fuente y compilación

Esta carpeta es el resultado de una compilación. El código fuente es un proyecto de Vite y TypeScript en el repositorio privado kolenyo2099/ch-ch-changes, que incluye también la comprobación de precisión. Sustituye `index.html`, `assets/` y `samples/` por los de `npm run build:lab`. Ten en cuenta que la traducción al español se aplicó directamente sobre los archivos compilados: una nueva compilación la sobrescribiría.

## Créditos

ChangeScan de Christopoulos y colaboradores (MIT), GeoRSCLIP de Zhang y colaboradores, datos de Copernicus Sentinel-2 a través de Element 84 Earth Search, Esri World Imagery y su archivo Wayback, los datos de referencia citados arriba, Open-Meteo y GeoNames para los nombres de lugares, MapLibre GL JS, geotiff.js, transformers.js y ONNX Runtime Web. Hecho por Guillen Torres con Claude.
