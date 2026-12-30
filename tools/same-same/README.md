# Same Same

Same Same compara videos, fotos y grabaciones de sonido dentro del navegador. Responde a dos preguntas:

- **¿Qué archivos son copias de una misma grabación y qué se cambió?** Acortadas, cortadas, recortadas, en espejo, aceleradas, tapadas o con otro sonido.
- **¿Qué grabaciones se hicieron en el mismo momento?** Las alinea por su sonido, las reproduce sincronizadas y, cuando conoces la hora real en una de ellas, da la hora en las demás.

No dice si algo es real ni qué copia fue la primera. Toda coincidencia es una pista hasta que una persona la ha escuchado o mirado y ha dicho que es correcta.

## El ejemplo

Una película se publica una y otra vez: recortada a la forma de un teléfono, en espejo, con un rótulo, con otra música. El ejemplo pregunta cuáles de cuatro archivos van juntos y qué se cambió. «Aprender paso a paso» recorre todo en la propia herramienta: abrir los archivos, comprobar cada coincidencia de oído y a ojo, rechazar una, alinear dos cámaras, anotar un momento y guardar. Está en [`../learn/`](../learn/README.md), y sus números se calculan en el momento.

- **El noticiero** es «France Digs In for Total Algerian War», Universal Newsreel, 21 de mayo de 1956, de dominio público ([página de origen](https://commons.wikimedia.org/wiki/File:1956-05-21_France_Digs_in_For_Total_War_in_Algeria.ogv)). `newsreel-1956.mp4` son 22 de sus 74 segundos, reducidos de tamaño. Termina antes de la escena en la que se registra y custodia a unos hombres. La película cuenta la guerra como se contaba en Estados Unidos en 1956. Aquí no se sabe quién filmó las escenas, dónde ni qué días.
- **Las dos copias** se crearon para el ejemplo a partir de una parte en la que no se ve a nadie. `posted-with-caption.mp4` es el centro de la imagen con una barra roja arriba; `posted-mirrored.mp4` está en espejo, va 1.15 veces más rápido y tiene otra música.
- **La calle** es la Rue de Châteaudun, en París, filmada por madlag el 10 de junio de 2012, [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) ([página de origen](https://commons.wikimedia.org/wiki/File:Rue_de_Ch%C3%A2teaudun,_Paris_June_2012.ogv)). `street-same-voice.mp4` son 16 segundos, reducidos, con la voz del noticiero en lugar de su pista muda. Muestra cómo un mismo sonido en dos películas sin relación engaña a la herramienta.
- **Las dos cámaras** de un mismo suceso, `drawn-near.mp4` y `drawn-far.mp4`, son dibujos, y el ejemplo lo dice. No se encontraron grabaciones libres de un suceso hechas por varias personas. En un dibujo se conoce la respuesta correcta: la cámara lejana empieza 3.20 s después de la cercana y está 100 m más lejos del estallido.

La herramienta detecta que la calle y el noticiero comparten sonido (fuerza 37.9) y deja que una persona rechace la coincidencia. Encuentra las dos copias: de la primera queda el 42% de la imagen y se marca su barra roja. De la segunda, sin sonido en el que basarse, dice que va 1.17 veces más rápido. Las dos cámaras se alinean a 2.90 s por el sonido, y se añaden 0.3 s a ojo, con el destello. `samples/newsreel.py` corta las películas y crea las copias; `samples/make.py cameras` dibuja las dos cámaras.

## Cómo funciona

`engine.js` contiene la comparación y no necesita ni página ni biblioteca.

- **Por sonido.** El sonido se lleva a 8000 muestras por segundo y se divide en 32 bandas de 200 a 3800 Hz. De cada banda solo se conservan las subidas repentinas, 100 veces por segundo, y ninguna subida puede pesar más que una cantidad fija. Una grabación se desliza sobre la otra en todos los desplazamientos posibles. La fuerza de una coincidencia es cuánto sobresale el mejor desplazamiento sobre el promedio, en desviaciones estándar. Se informan las coincidencias a partir de 7.
- **Cortes.** Se sigue la copia a lo largo del archivo más largo. Donde el desplazamiento cambia y se mantiene cambiado, se quitó o se insertó algo.
- **Por imagen, cuando el sonido no da nada.** Cada video se reduce a un número diez veces por segundo: cuánto cambió la imagen. Dos copias comparten ese ritmo aunque estén recortadas o en espejo. Se prueban velocidades de 0.75 a 1.35. Todo lo que sobresale al menos 4, y la mejor coincidencia de cada archivo desde 3, pasa a la siguiente comprobación.
- **¿Copia u otra cámara?** `picture-worker.js` compara cuatro momentos. Los puntos encontrados en ambas imágenes (AKAZE) deben coincidir en un mismo desplazamiento y tamaño, y toda la zona común también debe parecerse. Sin esta segunda comprobación, dos cámaras en una misma sala pueden pasar por copias. Y lo que se aclara u oscurece de uno de los cuatro momentos al siguiente debe hacerlo en ambos. Sin esta tercera comprobación, dos clips que una cámara fija hizo en momentos distintos pueden pasar por copias.
- **Qué se añadió o tapó.** La copia se superpone a la imagen más completa y se ajusta su brillo. Se marcan los bloques que aún difieren o que perdieron detalle.
- **Reproducción sincronizada.** Todos los videos siguen un mismo reloj. Las pequeñas desviaciones se corrigen reproduciendo algo más rápido o más lento; las grandes, con un salto.

Los archivos se leen por partes y nunca salen del dispositivo. No hay ningún modelo de IA. OpenCV (10 MB, compartido con Geolocator) solo se carga cuando se comparan imágenes.

## Qué tan bien funciona

Medido con grabaciones de [EgoLife](https://huggingface.co/datasets/lmms-lab/EgoLife) (seis personas con cámaras puestas en una casa) y con copias alteradas hechas a partir de ellas. Estos números vienen de pruebas durante el desarrollo; las grabaciones no están en este repositorio.

| Prueba | Resultado |
| --- | --- |
| Pares de cámaras en un mismo momento, clips de 10 a 20 s | 115 de 120 encontrados, ninguno en un momento erróneo |
| Pares de clips que no se solapan | Ninguno de 702 coincidió; la fuerza máxima fue 6.1 |
| Clips de 20 s dentro de una grabación de 28 minutos | 20 de 20 encontrados |
| Música en uno de los clips, tan alta como la escena | 41 de 45 encontrados |
| Música diez veces más fuerte (10 dB) / cien veces (20 dB) | 21 de 45 / 2 de 45 |
| **La misma canción en dos clips sin relación** | **45 de 45 coincidieron, erróneamente** |
| Videos alterados / fotos alteradas | 8 de 8 / 5 de 5 reconocidos, otras cámaras nunca |
| Copias mudas de 7 y 12 s (recortadas, en espejo, a otra velocidad) de una película de 20 s | 11 de 16 reconocidas |
| Clips mudos de una cámara fija en momentos distintos, 16 pares cuyas imágenes cambian de forma parecida | Ninguno tomado por copia |

Las dos últimas filas se midieron con las dos películas del ejemplo, al aire libre, y las demás en interiores. No se han probado multitudes al aire libre. Si casi nada se mueve en un clip mudo, la tercera comprobación no tiene en qué basarse, y dos clips de una cámara fija aún pueden pasar por copias.

## Lo que no puede hacer

- Decir exactamente cuánto se tapó. La proporción es aproximada: una barra negra sobre un suelo oscuro solo cuenta en parte (se informó un 8% cuando era el 17% de la imagen), y una compresión fuerte puede añadir algunos bloques. Mira las zonas marcadas.
- Distinguir dos clips sin relación que llevan la misma canción o locución. Por eso te pide que escuches.
- Corregir la distancia. El sonido tarda unos 0.3 segundos en recorrer 100 metros. Usa *Desplazar a mano* y algo visible, como un destello.
- Reconocer una copia con zoom o movimiento dentro de la imagen, o que se haya girado.
- Llamar copia a un archivo solo de sonido. Se alinea como cualquier otra grabación.
- Leer formatos que el navegador no puede. El video HEVC de los teléfonos depende de la computadora.

## Pruebas

```
node --test tests/engine.test.mjs        # la comparación
node tests/e2e.cjs                       # toda la herramienta con la muestra; necesita Playwright y un servidor local
node ../learn/tests/learn.e2e.cjs same-same   # el ejemplo, paso a paso
```

La muestra la dibuja `samples/make.py`. Nada en ella se filmó y se conocen sus respuestas correctas, así que la segunda prueba las verifica.

`vendor/mediabunny.min.mjs` es [Mediabunny](https://mediabunny.dev) 1.66.8 (MPL-2.0).
