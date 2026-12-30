# Kiln

Kiln busca en imágenes de satélite por parecido. Muéstrale un lugar y encontrará otros que se le parecen, compara la misma zona en dos años para ver dónde cambió el terreno, o etiqueta algunos cuadrados y deja que aprenda qué buscar. Todo se calcula en tu navegador, en una computadora o en un teléfono.

Cada resultado es un lugar que revisar, no un hallazgo.

## Cómo se usa

1. Di qué quieres hacer: **buscar lugares parecidos**, **ver qué cambió** o **enseñar a Kiln con etiquetas**.
2. Busca un lugar y pulsa **Usar lo que muestra el mapa** (como máximo 40 km de lado) o dibuja un recuadro. Kiln indica cuánto va a descargar antes de descargar nada.
3. Según la tarea, haz clic en el cuadrado que muestre lo que buscas, elige los dos momentos que comparar o etiqueta cuadrados.
4. Abre un resultado para verlo más grande, mira la escena exacta de Sentinel-2 en el Copernicus Browser o pulsa **Más como este también** para añadirlo a tus ejemplos.
5. Guarda un informe con cifras e imágenes, una tabla (CSV), un archivo de mapa (GeoJSON) o la propia búsqueda.

En *Más opciones* están la puntuación mínima que se muestra, un cuadrado a lo largo de todos los años, los lugares que cambiaron de la misma forma, una prueba más justa para las etiquetas y la exportación de todos los cuadrados cargados.

## Cómo funciona

Un modelo abierto, Clay v1.5 de LGND AI, ha convertido cada cuadrado de 1,28 km de imágenes mensuales de Sentinel-2 en 256 números (un embedding). Son públicos en [Source Cooperative](https://source.coop/clay/lgnd-embeddings). En el navegador no se ejecuta ningún modelo.

- **Lugares parecidos** ordena los cuadrados por similitud del coseno con tu ejemplo, o con el promedio de varios.
- **Cambio** es la distancia del coseno entre los meses, expresada como múltiplo de lo habitual en la zona. De forma predeterminada, cada cuadrado se compara con dos años anteriores y se queda con la diferencia menor, para que una imagen nublada o rara no pase por un cambio.
- **Etiquetas** entrena una regresión logística en un web worker.

### Descargas pequeñas

Un mes de una tesela contiene hasta 200 000 cuadrados por parte, y sus embeddings ocupan entre 100 y 190 MB. Los cuadrados se guardan en orden geográfico, así que una zona necesita solo unas pocas páginas de alrededor de 1 MB. Los archivos no tienen índice de páginas, por lo que Kiln estima dónde están esas páginas, encuentra sus encabezados y comprueba ocho puntos a lo largo de la columna para asegurarse de no haber caído en una vecina. Si algo no cuadra, se lee la columna entera.

Más o menos la mitad de los archivos (51 de 90 en una muestra) están escritos en páginas lo bastante pequeñas para esto. Los demás tienen una sola página de unos 98 MB y se leen enteros. Las descargas típicas son de 15 a 35 MB y de unos 126 MB.

## Qué se midió

Todos los alrededores de Phoenix, Arizona, en abril de 2024, 2931 cuadrados, frente a lugares de OpenStreetMap. Proporción de las 20 mejores coincidencias que son del mismo tipo:

| Tipo | Por azar | 1 ejemplo | 3 ejemplos | 5 ejemplos |
|---|---|---|---|---|
| Campo de golf | 10% | 50% | 65% | 78% |
| Cantera | 1,4% | 15% | 23% | 25% |
| Vertedero | 0,5% | 9% | 7% | 6% |
| Aeródromo | 0,6% | 5% | 5% | 4% |

Centrar y blanquear los embeddings no ayudó de forma consistente, así que se mantuvo la similitud del coseno simple.

Para el cambio, se intercambiaron 60 cuadrados por otros en 2024 y al 10% de los cuadrados se le puso una imagen rara en 2023. De las 50 puntuaciones más altas, el 16% eran cambios introducidos a propósito con un año anterior y el 96% con dos. Es una prueba artificial: Kiln no se ha medido con cambios reales y fechados.

Sin probar: Safari, Firefox, un teléfono físico u otras regiones para las puntuaciones. El lector rápido se comparó número por número con lecturas completas en siete archivos de siete teselas.

## El ejemplo

«Aprender paso a paso», en la página de inicio (`../learn/?kiln`), pregunta dónde se asentaron las personas que huyeron de Myanmar a Bangladés en 2017. Los pasos están en `../learn/steps/kiln.js`. Con `?learn` en su dirección, Kiln lee diez meses de `samples/` en lugar de la red: los cuadrados de dos zonas pequeñas del distrito de Cox’s Bazar, tomados sin cambios de los archivos públicos.

Lo que se obtiene:

- **Ver qué cambió**, de enero de 2017 a enero de 2018, 191 cuadrados: los cinco que más cambiaron son campamentos, con entre 7,2 y 11,2 veces el cambio habitual. El número 8 (5,9 veces) es un bosque que se ha vuelto en parte marrón. El número 9 (5,9 veces) es mar abierto, donde no pasó nada.
- **Buscar el mismo tipo de cambio** pone primero cinco cuadrados con campamentos. El bosque marrón baja al puesto 19 y el mar al puesto 118.
- **Buscar lugares parecidos** con un cuadrado de un campamento: los seis primeros son campamentos, y a partir del número 7 el campamento ocupa solo una parte del cuadrado o no hay ninguno. El número 14, con el 86%, es un pueblo con campos de cultivo.
- **Enseñar a Kiln con etiquetas**, 5 cuadrados de campamentos y 6 de otras cosas: en una zona más al sur, de la que no había aprendido, 6 de 200 cuadrados llegan al 50%. Los cinco primeros tocan los campamentos de Nayapara y Leda. El sexto es la ciudad de Teknaf.

Es un solo caso y no una medición. Lo que muestra cada cuadrado se juzgó a ojo en las escenas de Sentinel-2 correspondientes. Los campamentos también se buscaron en OpenStreetMap. Quién taló el bosque, y por qué, no se puede ver desde el espacio: para eso el ejemplo cita a [Mongabay](https://news.mongabay.com/2018/01/bangladeshi-forests-stripped-bare-as-rohingya-refugees-battle-to-survive/), y al [ACNUR](https://www.unhcr.org/asia/emergencies/rohingya-emergency) para el número de personas.

Los embeddings de `samples/` son de LGND AI, CC BY 4.0. Las imágenes que hay allí contienen datos modificados de Copernicus Sentinel de 2017 y 2018.

## Límites

- Un edificio, un campamento pequeño o una franja quemada estrecha suelen ser demasiado pequeños para destacar en un cuadrado de 1,28 km.
- La mayoría de las teselas empiezan en 2017, algunas más tarde, y puede faltar algún mes.
- Las nubes, la bruma y las estaciones aún pueden parecer un cambio.
- Las miniaturas son imágenes actuales de Esri sin fecha, no la escena que se comparó.

## Con qué se conecta

Nada de lo que haces se sube. Estos servicios ven dónde miras:

| Servicio | Cuándo | Qué puede ver |
|---|---|---|
| Source Cooperative | Al elegir y cargar una zona | La zona y los meses |
| Esri (ArcGIS Online) | Mapa e imágenes de resultados | Los lugares en pantalla |
| OpenStreetMap Nominatim | Al buscar el nombre de un lugar | El nombre |
| Element 84 Earth Search | Al abrir *La escena completa de Sentinel-2* | La escena |

Con el Copernicus Browser y Google Maps solo hay conexión cuando sigues sus enlaces.

## Código fuente y compilación

Esta carpeta es el resultado de la compilación. El código fuente es un proyecto de Vite y TypeScript en el repositorio privado kolenyo2099/kiln, y su README explica la compilación. Reemplaza todo lo que hay aquí excepto este README.

La traducción al español se aplicó directamente sobre los archivos compilados: si vuelves a compilar, se sobrescribirá.

## Créditos

Clay v1.5 de Clay Foundation y LGND AI, datos en Source Cooperative sobre la cuadrícula MajorTOM, MapLibre GL JS, hyparquet, Esri World Imagery, OpenStreetMap, Element 84. Hecho por Guillen Torres con Claude.
