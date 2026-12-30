# Standpoint

Standpoint cruza una foto, o un fotograma de un video, con un mapa o una imagen satelital dentro del navegador. No necesita Street View. Marca los mismos puntos en los dos y responde:

- **¿Dónde estaba la cámara y hacia dónde apuntaba?**
- **¿Qué tamaño tienen las cosas de la imagen?** Personas, carteles, paredes y la distancia entre dos puntos del suelo.
- **¿Obtiene una segunda persona la misma respuesta?** Puede repetirlo sin ver la primera.
- **¿Cómo se ve la escena en 3D?** Un paso adicional después de la respuesta, para quien lo quiera: la foto sobre el suelo y sobre las paredes de los edificios, para girarla y mirarla desde todos los lados.

Cada respuesta viene con un rango. La cámara solo se calcula a partir de las marcas; nadie puede colocarla a mano. Un buen ajuste sigue siendo una pista, no una prueba: lugares parecidos también pueden encajar.

Está pensada para personas que nunca han hecho esto. La página pide una cosa a la vez, con palabras sencillas, y muestra solo los botones útiles en ese momento.

## El ejemplo

El hospital regional de Chernígov, Ucrania, fue [alcanzado por fuego de artillería el 3 de marzo de 2022](https://www.pbs.org/wgbh/frontline/interactive/ap-russia-war-crimes-ukraine/event/chernihiv-hospital-hit-by-artillery-fire-at-least-). El ejemplo pregunta dónde estaba la persona que tomó [esta foto](https://commons.wikimedia.org/wiki/File:Chernihiv_regional_hospital.jpg) el 11 de abril de 2022. «Aprender paso a paso» recorre todo lo que se hizo, en la propia herramienta: encontrar el lugar, las 14 marcas, leer y comprobar la respuesta, los cuatro edificios en 3D, medir y guardar. Está en [`../learn/`](../learn/README.md) y usa las marcas del ejemplo terminado, así que acaba con las mismas cifras. «Probar por tu cuenta» abre la foto en el lugar correcto; «Ver terminado» la abre con 14 marcas, y «Escena 3D» muestra entonces el hospital como cuatro edificios. La foto es de Star61, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), reducida. También está en la imagen de esta herramienta en `images/tools/`, bajo la misma licencia.

Las marcas están sobre la imagen de Esri del 23 de agosto de 2018 (0.31 m por píxel), tomada de una versión fija de su archivo, para que el ejemplo se mantenga igual. Cinco están en el suelo. Nueve están en el edificio, cuya base ocultan escombros, arbustos y un muro; ocho de ellas comparten altura con otras. La cámara estaba dentro de 7.9 × 3.3 m, lo que cuenta como media: ± 9.5% de los 42 m hasta las marcas. No se sabe dónde estaba realmente quien tomó la foto, así que esto no es una prueba de la herramienta. Se pueden comprobar tres cosas. Cada marca se dejó fuera por turnos y se buscó con las demás: la mitad se encontró con un margen de 0.58 m, la más alejada con 2.01 m. La lente calculada solo a partir de las franjas del paso de peatones, sin ningún mapa, es de 25.5 mm (de 24.8 a 26.4), en el extremo inferior del rango del ejemplo terminado (de 25 a 32 mm). Y las alturas: el techo del ala baja, una planta sobre un sótano elevado, sale a 6.5 m (de 5.9 a 7.4); la esquina superior del edificio principal, tres plantas y un ático sobre un sótano así, a 16.9 m (de 15.7 a 18.5). Para la escena 3D el edificio se volvió a contornear por separado, y seis esquinas de sus techos se colocaron en la foto, lo que movió los contornos de 0.2 a 0.4 m: el edificio principal sale a 16.6 m (de 15.4 a 18.4), las tres alas bajas a 6.5 a 6.6 m (de 5.8 a 7.6). Las marcas y los contornos se pusieron durante el desarrollo, no por una persona independiente.

## Cómo funciona

`solver.js` contiene los cálculos y no necesita ni página ni biblioteca.

- **Una pregunta a la vez.** La línea sobre las imágenes dice qué hacer ahora: encontrar el lugar, marcar un punto en la foto, marcar el mismo punto desde arriba, decir si está en el suelo y, si no, si está a la altura de otra marca. Un clic mientras hay abierta una pregunta sobre una marca corrige esa marca y no empieza otra. A partir de la cuarta marca un recuadro muestra la parte de la foto, una de nueve, donde otra debería reducir más el área. Se omiten las partes en las que no se encontró nada o que ya tienen tres marcas, y donde la diferencia es pequeña, va primero una parte sin marcas. El recuadro nunca muestra dónde va una marca, porque eso lo tiene que ver una persona, y un punto fuera de él cuenta igual. Cuando una marca no encaja con las demás, la página dice cuál y pide volver a mirarla. Con ocho marcas y una respuesta al menos media, o cuando alguien pulsa «Ver el resultado», aparecen las cifras y pasa a comprobar, medir y guardar. Mientras la respuesta cuente como baja, la página dice qué falta para llegar a media, sobre todo cuán corta tiene que ser el área. `guide()` en `app.js` contiene todo esto.
- **Orientarse.** Nadie tiene que acercar. Cuando un punto está marcado en las dos imágenes, aunque sea aproximadamente, las dos se deslizan hasta él, y un clic en el punto correcto corrige la marca. La marca se dibuja con el centro abierto, para que el punto siga a la vista. Después de la respuesta las dos vuelven a mostrarlo todo, o regresan a donde alguien las había movido y ampliado. En cuanto la dirección de la cámara se conoce con un margen de 90°, la imagen satelital se gira como la foto. Si alguien ya la giró a mano, se queda como está, salvo que esté claramente girada al revés. En un teléfono la foto deja sitio a la imagen satelital mientras se busca allí un punto; un pequeño recorte muestra el punto. Una marca solo se puede arrastrar una vez seleccionada, así que nadie mueve una mientras mueve la imagen. Un clic cerca de la esquina de un edificio en el mapa toma esa esquina; en una imagen satelital solo un clic justo encima lo hace. Mientras se busca un punto en un mapa muy alejado, las demás marcas son puntitos, para que sus números no lo tapen.
- **Volver a mirar.** Antes de guardar, la página sugiere dos comprobaciones: la foto puesta sobre el mapa, y repasar las marcas una por una, primero la que peor encaja con las demás, indicando a qué distancia la sitúan. Una marca de la que alguien no está seguro cuenta como tres veces menos exacta y se señala como tal. Si la foto no coincide con el mapa, la respuesta cuenta como baja hasta que se cambie una marca.
- **Una cámara.** Una cámara son 13 números: su posición, su dirección, el zoom, el centro y la distorsión de la lente, la pendiente del terreno y la altura de la calle respecto a la base de los edificios. Cada imagen satelital en la que se marcó añade dos, por la distancia a la que está del mapa o de la otra imagen. Cuando en ella se marcan techos, añade dos más: cuánto se desplazan los techos allí, hacia el este y hacia el norte, por cada metro de altura. Las marcas que están a la misma altura añaden uno, su altura. El algoritmo prueba posiciones alrededor de las marcas con diez lentes y después mejora las mejores paso a paso (Levenberg-Marquardt).
- **Lo desconocido sigue desconocido.** El zoom, el recorte, la lente, la pendiente y la acera nunca se preguntan ni los adivina la IA. Cada uno puede variar dentro de los límites escritos en `problem()`.
- **300 cálculos.** Cada marca y todo lo supuesto se mueve según su error probable, se deja fuera una marca por si está mal y se vuelve a calcular la cámara. El área del mapa y cada rango contienen el 95% de esas respuestas. Errores probables: 2 píxeles para un clic en una imagen de 1920 × 1080 y más en las más grandes, 0.5 m para una esquina de un contorno del mapa, 0.75 m para un punto puesto a mano y más si se está alejado o en una imagen poco nítida, 3 cm para un tamaño conocido.
- **¿Un mapa deficiente o una marca errónea?** Ninguna de las dos cosas se sabe de antemano. Así que se calculan todos los casos: los errores del mapa como arriba, el doble y el cuádruple, y, con seis marcas o más, cada marca por turnos como si estuviera en el punto equivocado. Los 300 cálculos se reparten según lo bien que las marcas apoyan cada caso. Si más del 60% corresponde a que una marca está mal, o una de dos, la página muestra su número. Con cuatro marcas nada mostraría que una está mal. A partir de cinco la herramienta admite una marca errónea, y el área suele alargarse al principio; ver «Dónde ayuda una marca más». Por eso el área aparece en el mapa con la sexta marca, o cuando alguien pide el resultado.
- **Imágenes satelitales.** Los puntos se pueden marcar solo en la imagen, o junto con esquinas del mapa; entonces también se calcula el desplazamiento entre ambos. Solo con la imagen, el lugar hallado está tan desplazado como lo esté la imagen. Lo que Esri declara al respecto aparece junto a las coordenadas; [explica la cifra](https://github.com/Esri/wayback) como la distancia a la ubicación real dentro de la que se mantienen las cosas de la imagen. Eso no vale para todo: una terraza al borde de un acantilado está hasta 4 m separada en tres imágenes declaradas con 0.1 a 0.15 m. También se muestran la fecha y el tamaño de un píxel, tal como Esri los da para el zoom en pantalla. Donde falta la versión más nítida, se muestra la siguiente menos nítida, y las marcas en ella cuentan como menos exactas. De 44 lugares urbanizados en 19 países con poco o ningún Street View, 25 tenían de 0.3 a 0.5 m por píxel, 14 de 0.5 a 0.6 m y 5 de 1.0 a 1.2 m; 37 de las imágenes se tomaron en 2024 o después.
- **Imágenes antiguas.** Pulsa la fecha sobre el mapa. Esri conserva todas las versiones de su mapa desde 2014 en un [archivo](https://livingatlas.arcgis.com/wayback/). El día en que salió una versión dice poco sobre el día en que se tomaron sus imágenes, así que la lista muestra cada imagen de este lugar una vez, por el día en que se tomó, e indica la más cercana a la fecha del archivo de la foto. Esri encuentra la mayoría de estos días en segundos y unos pocos solo al cabo de un minuto; lo que ya se sabe se puede usar de inmediato. Cada marca recuerda la imagen en la que se puso. Dos imágenes del mismo lugar pueden estar a metros de distancia. Por eso las marcas pueden repartirse entre varias, y los desplazamientos entre ellas se calculan junto con la cámara.
- **Techos.** Un satélite casi nunca mira en vertical, así que en sus imágenes los techos quedan al lado de sus propias paredes: cuanto más altos, más lejos, y todos en la misma dirección. Ese desplazamiento se calcula junto con la cámara. Una marca que no está en el suelo puede estar a cualquier altura, desde un escalón hasta una torre: se espera a 8 m, con un margen de 16, y nunca bajo el suelo. Esto permite usar una foto en la que escombros, autos o arbustos ocultan la base de todas las paredes.
- **Misma altura.** Las esquinas de un mismo techo plano están al mismo nivel. La página lo pregunta en cuanto una segunda marca no está en el suelo, y muestra la foto entera para compararlas. Las marcas al mismo nivel comparten una altura. Esto hace la respuesta mucho más exacta, ver la tabla.
- **Qué tan seguro.** La mitad del largo del área se compara con la distancia a las marcas: la de la del medio, o el promedio de las dos del medio. Hasta un 15% cuenta como media. Más cuenta como baja, igual que menos de seis marcas, marcas que no concuerdan y una foto que no coincide a simple vista. Alta requiere un 5% o menos y una segunda persona cuya respuesta esté también dentro del 5%. Los límites vienen de [Blender Visual Investigation](https://blendervisualinvestigation.com/knowledge-base/docs/techniques/foundation-preparation/scale-estimation/), que los fija para el tamaño de una escena; aquí se usan para la posición de la cámara. Como aconseja su [guía de ajuste de cámara](https://blendervisualinvestigation.com/knowledge-base/docs/techniques/foundation-preparation/camera-matching/), la respuesta también se prueba con lo que no se usó para ella: cada marca se deja fuera por turnos y se busca con las demás.
- **Foto sobre el mapa.** Al pulsar un botón, la foto se extiende sobre el suelo vista desde arriba. Donde el mapa no tiene contornos con los que comparar, deberían coincidir bordillos, caminos y marcas viales.
- **Medir.** Se sigue una línea de visión a través de la foto hasta la calle, y desde allí hacia arriba. Arrastra una marca hacia arriba por el borde de una pared y la pared obtiene una altura; un edificio del mapa se convierte en un bloque sencillo.
- **La escena en 3D.** Alguien hace clic en las esquinas de un edificio vistas desde arriba, o en el propio edificio donde el mapa lo muestra, y después en su borde superior en la foto. Se sigue la línea de visión por ese punto hasta la pared, lo que da la altura. Entonces unas líneas amarillas muestran en la foto dónde estaría el edificio, y la pregunta es si lo siguen. Si no, sus esquinas se pueden arrastrar en la foto. Una esquina lleva el edificio hacia un lado, una segunda también más cerca o más lejos, y cada una se queda donde se puso. Eso importa sobre todo donde no se marcó ningún techo en la imagen satelital, pues entonces nada dice cuánto se desplazan allí los techos. La foto se extiende sobre el suelo y sobre todas las paredes que la cámara podía ver; lo que no muestra queda en gris, y no se inventa nada. Los techos y los alrededores vienen de la imagen satelital, con su fecha, ya que puede ser más antigua que lo que muestra la foto. «Desde la cámara» siempre se parece a la foto, porque la foto se proyectó sobre la escena desde ese punto, así que la página dice que no demuestra nada. Algo que está delante, como un árbol, un auto o una persona, aparece pintado plano sobre lo que hay detrás, y lo mismo el cielo donde una pared ya no está. Cada edificio tiene una altura, una distancia y un rango para ambas, y la tabla dice cómo se hizo su contorno. Eso sigue el consejo de Blender Visual Investigation de [dar cada dimensión como un rango, con aquello en lo que se basa](https://blendervisualinvestigation.com/knowledge-base/docs/techniques/foundation-preparation/uncertainty-and-error-ranges/).
- **Segunda revisión.** La primera respuesta está oculta, también en el proyecto guardado, hasta que la segunda persona haya terminado. Entonces se muestran las dos una al lado de la otra.

`model.js` dibuja los contornos de los edificios sobre la foto, calcula qué parte de la foto corresponde a cada pared y escribe el archivo 3D para Blender y otros programas: un `.glb` en metros, con la cámara, los edificios y la foto puesta sobre ellos. La imagen satelital solo se muestra en la página y en las imágenes de ella, con sus créditos; no está en el archivo. `scene.js` muestra la escena en 3D sin ninguna biblioteca. `photo.js`, `map.js` y `handles.js` son los dos paneles, `app.js` el resto de la página.

Los archivos nunca salen del dispositivo. El mapa consulta OpenStreetMap, Nominatim, OpenFreeMap y, para las imágenes satelitales y sus fechas, Esri. Ellos pueden ver qué zona se mira. A Esri se le consulta cuando alguien quiere ver el lugar desde arriba, y a su archivo cuando alguien pulsa la fecha o abre el ejemplo. La lista de versiones está en un servidor de Amazon, que no se entera del lugar. MapLibre se comparte con Geolocator.

## Qué tan bien funciona

**Calles inventadas**, 100 por fila, marcadas con los errores de arriba salvo que la fila diga otra cosa. El «desfase» es el valor central.

| Prueba | Desfase de la cámara | 9 de 10 por debajo de | Largo del área | Punto real dentro |
| --- | --- | --- | --- | --- |
| 8 esquinas del mapa, a 6 a 70 m | 1.5 m | 4.5 m | 18 m | 100% |
| 12 esquinas | 1.1 m | 2.8 m | 9 m | 98% |
| 6 esquinas | 1.7 m | 8.0 m | 47 m | 100% |
| 8 puntos en una imagen satelital, cada uno desviado unos 0.8 m | 2.5 m | 6.9 m | 27 m | 100% |
| 12 puntos así | 1.8 m | 4.7 m | 15 m | 99% |
| 8 puntos en una imagen satelital, cada uno desviado unos 1.2 m | 3.8 m | 10.6 m | 34 m | 99% |
| 8 puntos en una imagen poco nítida (1.2 m por píxel), cada uno desviado unos 1.6 m | 5.2 m | 14.7 m | 41 m | 99% |
| 12 puntos así | 4.4 m | 10.9 m | 28 m | 99% |
| 8 esquinas de techos en una imagen satelital, nada en el suelo | 7.0 m | 39.3 m | 88 m | 100% |
| 12 esquinas así | 4.8 m | 12.4 m | 37 m | 100% |
| 8 puntos en una imagen satelital, cerca de la mitad en techos | 3.1 m | 13.3 m | 45 m | 100% |
| 12 puntos así | 2.4 m | 6.4 m | 18 m | 98% |
| La mitad en el mapa, la mitad en una imagen desplazada unos 5 m | 3.2 m | 10.6 m | 43 m | 100% |
| 8 puntos, la mitad en cada una de dos imágenes satelitales separadas unos 5 m | 2.6 m | 7.3 m | 30 m | 100% |
| 12 puntos así | 1.6 m | 3.8 m | 13 m | 100% |
| 8 esquinas, pero los contornos están desviados 1 m | 3.2 m | 8.2 m | 28 m | 97% |
| Con zoom, a 60 a 700 m | 4.2 m | 19.6 m | 87 m | 99% |
| Desde 8 a 30 m de altura | 1.8 m | 4.2 m | 24 m | 100% |
| Hasta un 60% del ancho recortado | 3.1 m | 12.6 m | 39 m | 100% |
| Terreno empinado, pendientes de cerca del 10% | 1.5 m | 5.5 m | 19 m | 100% |
| Imagen de 640 × 360 | 2.0 m | 5.6 m | 27 m | 98% |

En las filas con techos cada punto estaba desviado unos 0.8 m, los techos tenían de 3 a 8 m de alto, cada uno a su altura, y el satélite miraba de 5 a 30° de lado.

**Esquinas del mismo techo.** Lugares inventados con uno o dos techos planos, seis marcas en ellos y cuatro en el suelo (valores centrales), cada una desviada unos 0.6 m en una imagen satelital que miraba hasta 19° de lado.

| Techos | Alturas | Lugares | Área | Desfase de la cámara | 9 de 10 por debajo de | Punto real dentro | Altura y lente reales dentro de sus rangos |
| --- | --- | --- | --- | --- | --- | --- | --- |
| de 3 a 12 m de alto | cada marca la suya | 120 | 37.9 × 7.8 m | 3.4 m | 25.0 m | 100% | 97% y 100% |
| de 3 a 12 m de alto | misma altura | 120 | 16.9 × 5.8 m | 1.8 m | 4.4 m | 100% | 99% y 99% |
| de 12 a 30 m de alto | cada marca la suya | 80 | 40.3 × 8.9 m | 3.3 m | 18.9 m | 100% | 92% y 94% |
| de 12 a 30 m de alto | misma altura | 80 | 17.3 × 6.3 m | 2.1 m | 5.6 m | 100% | 100% y 100% |

**Dónde ayuda una marca más.** 32 lugares inventados por fila, casi la mitad de los puntos en techos. En cada parte de la foto se marcó un punto más, y se comparó el largo del área con el de antes (valores centrales):

| Marcas hasta entonces | En la parte que indica la página | En cualquier parte | En la parte que indicaría en último lugar |
| --- | --- | --- | --- |
| 4 | 115% | 126% | 122% |
| 5 | 66% | 72% | 96% |
| 6 | 51% | 79% | 87% |
| 7 | 42% | 73% | 90% |

**Cuánto vale «media».** 493 calles inventadas con marcas cerca y lejos de la cámara, cada una desviada unos 0.8 m en una imagen satelital, tras seis, siete, ocho, nueve y diez marcas: 2465 respuestas.

| Mitad del largo del área respecto a la distancia a las marcas | Respuestas | Punto real fuera del área | Desfase de la cámara, 95 de 100 por debajo de | Error en la distancia a la marca central, 95 de 100 por debajo de |
| --- | --- | --- | --- | --- |
| Hasta un 15%, media | 193 | 2 | 3.5 m | 9% |
| De 15 a 30%, baja | 604 | 6 | 4.5 m | 14% |
| Más del 30%, baja | 1619 | 13 | 21.6 m | 65% |

En las otras 49 las marcas no concordaban. Ninguna llegó al 5% o menos.

| Tamaños conocidos dados | Altura de una persona | Distancia entre dos puntos | Valor real dentro del rango |
| --- | --- | --- | --- |
| Ninguno | ± 90 cm | ± 53% | 99 a 100% |
| Uno | ± 28 cm | ± 31% | 96 a 99% |
| Dos | ± 22 cm | ± 24% | 95 a 98% |

Paredes levantadas: ± 13% con 8 esquinas del mapa (valor real dentro del rango: 100%) y ± 17% con 8 puntos desviados 0.8 m (98%). Donde el mapa o las marcas estaban desviados de 1.2 a 1.6 m, el valor real estaba en el rango en el 90 a 96%.

**Edificios en la escena 3D.** Lugares inventados con edificios a 14 a 60 m, de 3 a 12 m de alto, y hasta 30 m en las filas con imagen satelital. Cada esquina de un contorno estaba desviada unos 0.4 m en el mapa y 0.6 m en una imagen satelital que miraba hasta 19° de lado. Había diez marcas en el suelo, u ocho y cuatro en techos.

| Contorneado en | Esquinas colocadas en la foto | Edificios | Error de altura | 95 de 100 por debajo de | Rango | Altura real dentro del rango | Líneas amarillas junto a la esquina que más fallan, respecto al ancho de la foto |
| --- | --- | --- | --- | --- | --- | --- | --- |
| El mapa | ninguna | 309 | 2% | 8% | ± 9% | 99% | 1.0% |
| El mapa | dos | 309 | 1% | 5% | ± 8% | 100% | 0.2% |
| Una imagen satelital, con marcas en techos | ninguna | 485 | 3% | 13% | ± 18% | 99% | 1.8% |
| Una imagen satelital, con marcas en techos | dos | 487 | 3% | 12% | ± 17% | 99% | 0.2% |
| Una imagen satelital, todas las marcas en el suelo | ninguna | 485 | 5% | 16% | ± 23% | 99% | 3.0% |
| Una imagen satelital, todas las marcas en el suelo | dos | 486 | 4% | 13% | ± 21% | 99% | 0.2% |

**Una marca errónea**, 100 calles inventadas por fila.

| Marcado | Error de | Señaló la correcta | Señaló otra | Aviso general | Sin aviso | **Sin aviso y el punto real fuera del área** |
| --- | --- | --- | --- | --- | --- | --- |
| 8 esquinas | 3 m | 8 | 3 | 37 | 52 | **1** |
| 8 esquinas | 6 m | 50 | 2 | 29 | 19 | **0** |
| 8 esquinas | 12 m | 74 | 1 | 18 | 7 | **0** |
| 12 esquinas | 6 m | 70 | 1 | 1 | 28 | **0** |
| 6 esquinas | 12 m | 56 | 11 | 27 | 6 | **0** |
| 8 puntos, cada uno desviado 1.2 m | 6 m | 13 | 3 | 64 | 20 | **1** |
| 8 puntos, cada uno desviado 1.2 m | 12 m | 54 | 5 | 37 | 4 | **0** |
| 12 puntos, cada uno desviado 1.2 m | 6 m | 20 | 5 | 28 | 47 | **2** |

**Qué tan seguro, a prueba.** 600 lugares inventados con 8 o 12 puntos en una imagen satelital, cada uno desviado unos 0.8 m. En un tercio de ellos un punto estaba desviado de 6 a 20 m, en otro tercio dos puntos, ambos con el mismo salto, como cuando se marcan dos esquinas en la casa equivocada.

| Puntos | Erróneos | Lugares | Señaló uno de ellos | Contó como media | Punto real fuera del área | **Media y el punto real fuera** |
| --- | --- | --- | --- | --- | --- | --- |
| 8 | ninguno | 100 | | 11 | 0 | **0** |
| 8 | 1 | 100 | 76 | 4 | 1 | **0** |
| 8 | 2 | 100 | 53 | 1 | 6 | **0** |
| 12 | ninguno | 100 | | 60 | 0 | **0** |
| 12 | 1 | 100 | 72 | 16 | 2 | **0** |
| 12 | 2 | 100 | 60 | 0 | 4 | **0** |

En la primera tabla, con todas las marcas correctas, aun así se señaló una en 0 a 5 de cada 100 calles, y en 6 a 10 donde el mapa, o los puntos puestos a mano sobre él, estaban desviados 1.5 m. Las fotos invertidas recibieron un aviso en las 237 calles.

**Lugares reales, marcados solo en la imagen satelital.** Seis fotos tomadas desde un auto en los alrededores de Toronto en agosto y septiembre de 2025, de [Boreas](https://github.com/utiasASRL/pyboreas), que registró su posición con centímetros de precisión. Se cruzaron en la propia herramienta con la imagen de Esri del 16 de mayo de 2025 (0.5 m por píxel, desplazada hasta 8.5 m según Esri). Las marcas son extremos de líneas discontinuas de carril, barras de pasos de peatones, líneas de parada, bordillos y grietas. Se pusieron antes de mirar las posiciones registradas, pero durante el desarrollo, no por una persona independiente.

| Marcas | Su distancia | Desfase de la cámara | Desfase dentro de la imagen | Área |
| --- | --- | --- | --- | --- |
| 11 | de 11 a 54 m | 3.5 m | 0.3 m | 22.2 × 3.8 m |
| 10 | de 7 a 35 m | 4.7 m | 1.4 m | 9.1 × 3.1 m |
| 10 | de 6 a 19 m | 2.7 m | 2.0 m | 11.1 × 5.2 m |
| 9 | de 12 a 34 m | 4.3 m | 1.0 m | 16.9 × 5.2 m |
| 7, ninguna cerca | de 25 a 31 m | 2.1 m | 2.5 m | 51 × 38 m, mostrada como «aún no basta para saberlo» |
| 5, todas lejos | de 47 a 62 m | 34 m | 33 m | 73 × 29 m, mostrada como «aún no basta para saberlo» |

La mayor parte del error venía de la imagen: estaba desplazada 3.8 m de las posiciones reales, y el área del mapa no incluye eso. El «desfase dentro de la imagen» descarta ese desplazamiento, medido con las otras fotos. El punto real quedó entonces dentro del área todas las veces, y la dirección y la lente reales dentro de sus rangos.

**Lejos de carreteras, marcados solo en la imagen satelital.** Cinco fotos de un robot caminante en cuatro lugares de Suiza en octubre y noviembre de 2024, de [GrandTour](https://huggingface.co/datasets/leggedrobotics/grand_tour_dataset), que registró su posición con centímetros de precisión. Se enderezaron a la vista de un teléfono, de 66° de ancho, y se cruzaron en la herramienta con las imágenes de Esri de abril de 2024 a marzo de 2025 (0.2 m por píxel). Todas las marcas se pusieron antes de mirar las posiciones registradas, pero no por una persona independiente.

| Lugar | Marcas | Desfase de la cámara | Área | Punto registrado |
| --- | --- | --- | --- | --- |
| Terraza de un edificio grande | 10 | 3.1 m | 21.4 × 4.5 m | dentro |
| Terreno de grava en un pueblo de entrenamiento para rescatistas | 12 | 3.7 m | 10.2 × 2.7 m | **justo fuera** |
| Sendero de montaña, encima de una casa | 10 | 1.3 m | 45.9 × 9.7 m, mostrada como «aún no basta para saberlo» | dentro |
| El mismo sendero, 10 m más adelante | 11 | 4.7 m | 33.3 × 7.4 m, mostrada como «aún no basta para saberlo» | dentro |
| Escalones bajo una cumbre | 9 | 6.9 m | 60.2 × 15.1 m, mostrada como «aún no basta para saberlo» | dentro |

La lente real estaba dentro de su rango en los mismos cuatro. En las dos fotos del sendero la herramienta señaló primero una marca que estaba mal: una estaba en una terraza junto a la esquina a la que correspondía y se movió; la otra era la base de una pared que el techo oculta desde arriba y se quitó. Antes de eso la cámara estaba desviada 4.6 y 1.7 m, también dentro del área. Se dejaron fuera fotos de bosques, un prado y una estación de maniobras, porque se reconocía demasiado poco en las dos imágenes.

**Lo mismo con imágenes antiguas.** Dos de estas fotos se volvieron a marcar en imágenes más antiguas del archivo de Esri, esta vez conociendo las posiciones registradas.

| Lugar | Imagen tomada | Marcas | Desfase de la cámara | Área | Punto registrado |
| --- | --- | --- | --- | --- | --- |
| Terraza de un edificio grande | 18 de mayo de 2022 | 12 | 4.8 m | 13.3 × 3.5 m | **justo fuera** |
| Escalones bajo una cumbre | 10 de septiembre de 2021 | 12 | 5.5 m | 27.3 × 8.2 m | dentro |

Bajo la cumbre las marcas, algunas en otros puntos, encajaban con un margen de 0.7 m, frente a 4.6 m en la imagen de agosto de 2024. La lente real estaba en su rango las dos veces.

**Un pueblo sin Street View.** Una foto tomada desde un auto en el estado Shan, Myanmar, en diciembre de 2022, de [OpenStreetView-5M](https://huggingface.co/datasets/osv5m/osv5m), se cruzó con la imagen de Esri de febrero de 2023 (0.55 m por píxel). Casi nada del suelo se veía en ambas, así que las marcas son nueve esquinas de techos y las bases de dos paredes, a 28 a 125 m. El área fue de 27.4 × 9.1 m. La posición guardada con una foto así es demasiado aproximada para juzgarlo: aquí está 23 m más atrás en la carretera, y en otras dos fotos del mismo conductor está al lado de la carretera. Así que los bordes de la carretera, que no se habían marcado, sirvieron de comprobación: al añadirlos, la cámara sale a 6 m del mejor punto, dentro del área. Las marcas y la comprobación también se hicieron durante el desarrollo. Para encontrar una foto así se revisaron 155 de 24 países; la mayoría muestran caminos de tierra, carreteras vacías o árboles, con demasiado poco que marcar.

**Calles reales, marcadas en esquinas del mapa.** Cinco imágenes de [KITTI](https://www.cvlibs.net/datasets/kitti/), donde el auto también registró su posición con centímetros de precisión, cruzadas en la herramienta con los contornos que carga de OpenStreetMap. Estas esquinas también se marcaron durante el desarrollo. Ninguna imagen de ninguno de los dos conjuntos está en este repositorio.

| Esquinas marcadas | Desfase de la cámara | Área |
| --- | --- | --- |
| 10 | 0.7 m | 20.4 × 5.2 m |
| 9 | 0.7 m | 24.5 × 7.9 m |
| 8 | 0.6 m | 8.5 × 6.7 m |
| 7 | 0.8 m | 24.3 × 8.8 m |
| 4, todas en una parte de la imagen | 8.3 m | 138 × 27 m, mostrada como «aún no basta para saberlo» |

El punto, la dirección, la altura y la lente registrados estaban dentro de los rangos todas las veces. Después la herramienta recibió elecciones al azar de las esquinas en las cuatro primeras:

| Esquinas elegidas | Elecciones | Punto real dentro | Desfase de la cámara | 1 de 10 por encima de |
| --- | --- | --- | --- | --- |
| 4 | 138 | 90% | 4.8 m | 81 m |
| 5 | 138 | 99% | 1.8 m | 42 m |
| 6 | 136 | 99% | 1.1 m | 19 m |
| 7 u 8 | 224 | 100% | 0.8 m | 2 m |

Y en 348 intentos, una esquina se movió a la esquina de un edificio equivocado a 3 a 19 m. La herramienta señaló la correcta en el 59%, otra en el 7% y dio un aviso general en el 6%. No hubo aviso en el 27%, y en uno de esos intentos el punto real quedó fuera del área.

En una de estas calles los autos estacionados ocultaban la base de casi todas las paredes. Una persona medida con láser en 1.72 m salió como 1.79 m (de 1.59 a 1.99) una vez dada la altura de la persona a su lado, como 1.87 m (de 0.82 a 4.35) con la altura de un auto 4 m más allá, y como 1.67 m (de 0.01 a 7.04) sin ningún dato.

**Probado por principiantes.** Cuatro veces se pidió a un probador que no conocía la herramienta que averiguara dónde estaba quien tomó la foto del ejemplo, sin más guía que la página. Los probadores eran modelos de IA que hacían de estudiantes, veían solo la pantalla y hacían clic en ella, hasta 90 veces. Así que esto muestra dónde la página es poco clara, no lo bien que lo hacen las personas. La página se cambió después de cada ronda y la siguiente usó la versión nueva. Un quinto probador reconstruyó el hospital en 3D a partir del ejemplo terminado sin sus edificios: tres bloques en 73 pasos, de 16.4, 6.6 y 6.5 m de alto, donde el ejemplo tiene 16.6, 6.6 y 6.5 m. Después se cambiaron la redacción, algunos fallos con nombres y vistas, y el color de las paredes que la foto no muestra. Estas pruebas se hicieron con la versión en inglés.

| Ronda | Acciones | De ellas para mover, ampliar y girar las imágenes | Marcas | Área | Confianza | Mejor punto, distancia al del ejemplo terminado |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 90 | 41 | 9 | 20.7 × 5.5 m | baja | 1.7 m |
| 2 | 88 | 42 | 9 | 31.9 × 7.7 m | baja | 2.1 m |
| 3 | 90 | 31 | 9 | 12.6 × 3.7 m, y 34.4 × 6.9 m una vez marcadas dos como «no lo sé» | baja | unos 2 m |
| 4 | 88 | 41 | 7 | 16.3 × 5.3 m, y 31.1 × 10.1 m una vez marcadas dos como «no lo sé» | baja | menos de 1 m |

Las cuatro llegaron a una respuesta y guardaron la lámina resumen, y las cuatro respuestas contaron como bajas. El ejemplo terminado necesitó 14 marcas para llegar a media.

Sin probar: imágenes de teléfono y de CCTV, y personas que nunca hayan visto la herramienta.

## Lo que no puede hacer

- Dar una altura útil sin un tamaño conocido. Usa algo cercano a lo que mides.
- Detectar todas las marcas erróneas. Ve las tablas y marca ocho o más. Cuando dos marcas están mal de la misma forma, una de ellas se señala poco más de la mitad de las veces.
- Distinguir lugares que se ven iguales.
- Encontrar puntos donde no los hay. En caminos rurales con solo grava, árboles y campos no se pudo marcar nada en las dos imágenes, y lo mismo vale para bosques y prados. La bruma, las sombras profundas y los árboles sobre la carretera también ocultan puntos.
- Ver qué cambió entre la foto y la imagen satelital. La pintura, los bordillos y los caminos se rehacen; elige una imagen cercana al día de la foto.
- Decir a qué altura estaba la cámara sobre sus propios pies en una pendiente. La altura se cuenta desde el nivel del suelo que se marcó: en el sendero de montaña dio 4 y 6 m para un robot de cerca de un metro de alto.
- Corregir el mapa o la imagen. Los contornos pueden estar desactualizados o desplazados, y una imagen satelital, o una parte de ella, puede estar metros desviada.
- Manejar lentes de ojo de pez, panorámicas y calles que se curvan hacia arriba o hacia abajo.
- Mostrar en 3D lo que la foto no muestra. Todo allí sale de una foto y unos clics: la parte trasera de los edificios queda en gris, cada edificio es un bloque de techo plano, y lo que está delante de una pared aparece pintado sobre ella.
- Llegar a los centímetros. Eso requiere un modelo 3D del lugar hecho con muchas fotos o un escaneo. Un estudio se acercó [a 9 cm de media](https://pmc.ncbi.nlm.nih.gov/articles/PMC13139784/) así.

## Por qué está hecha así

- Una altura, distancia o velocidad calculada [debe venir con un margen de error](https://pmc.ncbi.nlm.nih.gov/articles/PMC13285715/) (revisión del campo de Interpol, 2022 a 2025).
- Un modelo puede [concordar perfectamente consigo mismo y aun así estar metros desviado](https://arxiv.org/abs/2607.24852). Por eso la página muestra el área y no llama «preciso» a un buen ajuste.
- En imágenes recortadas y estiradas, las estimaciones de zoom con IA estaban [desviadas del 15 al 22%](https://arxiv.org/abs/2611.36291) (valores centrales de dos métodos en tres conjuntos de imágenes). Por eso el zoom queda abierto.
- No se usan contornos de edificios trazados por máquinas a partir de imágenes satelitales. Al compararlos con las esquinas marcadas, la esquina trazada más cercana estaba casi siempre a 2 a 6 m, y hasta 24 m.
- La segunda revisión oculta la primera respuesta, para que no pueda influir en la segunda persona.
- Medir a partir de una sola imagen sigue la [metrología de una sola vista](https://www.microsoft.com/en-us/research/publication/single-view-metrology-4/).

## Pruebas

```
node --test tests/*.test.mjs             # los cálculos y la lista de imágenes antiguas
node tests/e2e.cjs                       # la herramienta entera; necesita Playwright y un servidor local
```

La segunda prueba usa un sustituto de los servidores de mapas y del archivo de Esri, también para un lugar sin un solo edificio en el mapa y con solo una imagen satelital poco nítida; los lugares reales de arriba se cruzaron con los reales. Indica nombres de partes para ejecutar solo esas, como `node tests/e2e.cjs satellite phone`. Ambas usan además una calle que no existe, dibujada por `tests/street/make.py`. Sus respuestas reales se conocen, así que las pruebas comprueban contra ellas.
