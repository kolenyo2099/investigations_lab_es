# Las fotos de Skyline Finder

## `manzanar.jpg`, para «Aprender paso a paso»

[Manzanar monument - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Manzanar_monument_-_panoramio.jpg)
de Jason Hickey en Wikimedia Commons, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
Es la copia del Google Landmarks Dataset v2, reducida a 800 × 533 píxeles. No contiene
datos de la cámara.

El monumento está en el cementerio de Manzanar, en California, donde Estados Unidos recluyó a personas
de ascendencia japonesa de 1942 a 1945. Detrás se alza la Sierra Nevada, con el monte Williamson
cerca del centro.

El ejemplo traza 35 puntos y busca 5 km alrededor del Manzanar National Historic Site, hacia
el oeste, con un margen de 90°. Encuentra:

- **El lugar.** 36.72450, −118.16500, mirando hacia 240° con un objetivo de 68 mm. El horizonte desde allí
  se desvía de los puntos 1.3 píxeles de media; el del siguiente lugar, 2.6.
- **Cuánto se desvía.** El monumento está en 36.72535, −118.16277, 220 m al noreste. La
  cámara estaba unos 30 m delante, así que el mejor lugar queda a unos 250 m del verdadero.

Estos números vienen de las Terrain Tiles de los servidores de Amazon, porque Mapterhorn no estaba
accesible cuando se preparó el ejemplo. Con Mapterhorn pueden variar un poco.

No se sabe cuándo se tomó la foto. Tampoco se pudo abrir la página en Wikimedia Commons, así que
el nombre del autor y la licencia vienen de la lista del conjunto de datos.

## `../sample-tancama.jpg`, la muestra con el horizonte trazado

Nadie anotó quién tomó esta foto, de dónde viene ni bajo qué licencia. Si lo sabes,
añádelo aquí.

## «En nuestra prueba con horizontes inventados»

La página dice con qué frecuencia acierta el mejor lugar. Eso sale de una prueba: 50 horizontes, calculados
a partir del terreno en puntos conocidos de diez zonas montañosas, con 25 puntos cada uno que se desvían de la cresta
unos 1.5 píxeles en una foto de 1000 píxeles de ancho. Cada uno se buscó dos veces en 5 km, una con
la dirección, con un margen de 45°, y otra sin ella.

| Otros lugares que encajan casi igual (hasta 1.25 veces el error del mejor) | Búsquedas | El mejor lugar quedó a menos de 1 km del punto real |
| --- | --- | --- |
| Ninguno | 32 | 29 |
| Uno o más | 68 | 16 |

Los horizontes y la búsqueda usaron los mismos datos de terreno. En una foto real, la bruma, los árboles o un borde
recortado lo hacen más difícil.
