# AutoBolt

Dale una foto a AutoBolt: sombrea la parte del mundo donde buscar primero y propone cinco lugares que revisar. Todo se calcula en tu navegador, en un ordenador o un teléfono.

Cada respuesta es un lugar donde buscar, no una prueba de dónde se tomó la foto.

## Cómo usarlo

1. Elige una foto, suéltala en la página o prueba uno de los ejemplos. La primera foto descarga el modelo una sola vez.
2. Lee el titular y el mapa. La zona más oscura contenía el lugar real en 5 de cada 10 fotos de prueba, la siguiente en 8 de cada 10 y la más clara en 9 de cada 10.
3. Revisa los cinco lugares en Geolocator u OpenStreetMap.
4. Añade lo que sabes: un país, una pista como el lado por el que se circula o un prefijo telefónico, o la parte de la foto que mejor muestra el lugar.
5. Guarda una ficha en imagen, las cifras (JSON) o un texto para pegar.

En *Añade lo que sabes* están además los datos de cámara del archivo, la inversión en espejo para republicaciones, la comparación con tus propias palabras y el modelo grande.

## El ejemplo

`../learn/?autobolt` recorre paso a paso la foto de una clínica dental infantil dañada: primero lo que el modelo deduce de ella y después lo que dicen los carteles de la pared. Se tomó en Chernihiv, Ucrania, el 3 de abril de 2022: [Зруйнована дитяча поліклініка у Чернігові](https://commons.wikimedia.org/wiki/File:%D0%97%D1%80%D1%83%D0%B9%D0%BD%D0%BE%D0%B2%D0%B0%D0%BD%D0%B0_%D0%B4%D0%B8%D1%82%D1%8F%D1%87%D0%B0_%D0%BF%D0%BE%D0%BB%D1%96%D0%BA%D0%BB%D1%96%D0%BD%D1%96%D0%BA%D0%B0_%D1%83_%D0%A7%D0%B5%D1%80%D0%BD%D1%96%D0%B3%D0%BE%D0%B2%D1%96.jpg) de Star61, CC BY-SA 4.0, reducida (`../jepajepa/samples/chernihiv-dental-1.jpg`). AutoBolt no aprendió con ella.

El ejemplo no necesita descargar nada. Lo que el modelo dedujo de esta foto está en `samples/known.json`, sin cambios, y solo se usa con `?learn` en la dirección. Cualquier otra foto pasa por el modelo como siempre.

## Cómo funciona

1. StreetCLIP, un modelo de imágenes, convierte el cuadrado más grande del centro de la foto en 768 números.
2. Una red pequeña los compara con 11 962 zonas nuevas, aprendidas con 190 029 fotos de lugares conocidos, y con las 5000 zonas anteriores. También aprendió cuánto fiarse de las anteriores en cada foto. Durante el entrenamiento, el conjunto de fotos de un país contaba tanto como la raíz cuadrada de su población, y el doble en los países en crisis.
3. El resultado es un reparto de peso por todo el mundo. La zona de búsqueda sombreada, los cinco lugares y los países salen de él, así que no pueden contradecirse.
4. Cuánto peso hay que sombrear se ajustó con fotos de prueba: la zona «8 de 10» es tan grande como tuvo que ser para contener el lugar real en 8 de cada 10, también en los países en crisis.

## Qué se midió

| Fotos de prueba | Cantidad | Primer país correcto | Error del primer lugar (la mitad, menos) | Uno de cinco lugares a menos de 200 km | Lugar real dentro de las zonas «5 / 8 / 9 de 10», % | Tamaño de esas zonas, millones de km² |
|---|---|---|---|---|---|---|
| **Todas las de exteriores** | 2 283 | 67% | 194 km | 76% | 62 / 90 / 97 | 0,062 / 0,78 / 5,2 |
| **Todas, con el modelo grande** | 2 283 | 66% | 190 km | 76% | 65 / 91 / 97 | 0,071 / 0,84 / 3,9 |
| Fotos de interiores | 560 | 15% | 1 992 km | 33% | 42 / 85 / 96 | 0,28 / 4,5 / 17 |
| Fotos de viajes y cotidianas | 595 | 68% | 210 km | 79% | 70 / 95 / 99 | 0,053 / 0,78 / 5,7 |
| Lo mismo, países en crisis | 278 | 41% | 481 km | 62% | 56 / 84 / 95 | 0,065 / 1,2 / 7,3 |
| Fotos tomadas en carreteras | 1 000 | 79% | 177 km | 80% | 61 / 93 / 99 | 0,08 / 0,88 / 5,3 |
| Lo mismo, países en crisis | 410 | 52% | 150 km | 70% | 58 / 84 / 93 | 0,035 / 0,47 / 3,5 |
| Asia Oriental | 208 | 81% | 112 km | 83% | 67 / 94 / 99 | 0,051 / 0,47 / 3,3 |
| Europa del Este, Balcanes y Asia Central | 193 | 61% | 350 km | 68% | 52 / 92 / 99 | 0,099 / 1,2 / 6,2 |
| América Latina y el Caribe | 214 | 70% | 264 km | 75% | 64 / 92 / 99 | 0,096 / 1,3 / 7,7 |
| Oriente Medio y África | 203 | 70% | 66 km | 84% | 67 / 94 / 99 | 0,028 / 0,4 / 2,9 |
| América del Norte | 198 | 87% | 244 km | 83% | 58 / 94 / 99 | 0,13 / 1,4 / 9,4 |
| Asia Meridional | 204 | 77% | 153 km | 77% | 63 / 90 / 97 | 0,066 / 0,87 / 5,5 |
| Sudeste Asiático y Oceanía | 196 | 83% | 187 km | 83% | 76 / 95 / 99 | 0,081 / 0,97 / 5,6 |
| Europa Occidental y Central | 179 | 69% | 153 km | 84% | 64 / 96 / 100 | 0,062 / 0,49 / 3,5 |

Las fotos provienen del conjunto de prueba de OpenStreetView-5M (en carreteras, de Mapillary) y de Flickr (MP-16 y su conjunto de prueba publicado). AutoBolt no aprendió con otras fotos de los mismos fotógrafos ni de los mismos recorridos, y las fotos de prueba de carreteras están a 1 km como mínimo de cualquier foto de entrenamiento de ese tipo. En Wikimedia Commons las personas usan otros nombres, así que allí solo pudimos excluir las fotos parecidas a una de prueba. El propio modelo de imágenes puede haber visto algunas fotos de Flickr, sin sus posiciones, porque el modelo en el que se basa aprendió con imágenes de la web. La mitad de las fotos de prueba fijó cuánto hay que sombrear; las cifras de arriba salen de la otra mitad. Los «países en crisis» son los que figuran como `CRISIS` en el código fuente, como Ucrania, Siria y Sudán.

Frente a la versión anterior, que solo conocía las 5000 zonas antiguas, con todas las fotos de prueba:

| Fotos de prueba | Cantidad | Error mediano antes | Ahora | País correcto antes | Ahora | Uno de cinco a menos de 200 km antes | Ahora |
|---|---|---|---|---|---|---|---|
| Fotos de viajes y cotidianas | 1 191 | 347 km | 224 km | 66% | 67% | 70% | 77% |
| Lo mismo, países en crisis | 557 | 2 011 km | 307 km | 18% | 47% | 29% | 64% |
| Fotos tomadas en carreteras | 2 000 | 432 km | 162 km | 67% | 80% | 58% | 81% |
| Lo mismo, países en crisis | 820 | 903 km | 235 km | 32% | 52% | 46% | 68% |
| Fotos de interiores | 1 120 | 3 252 km | 1 967 km | 7% | 16% | 15% | 34% |

Los países en crisis difieren mucho entre sí:

| País | Fotos de prueba | Primer país correcto | Error del primer lugar (la mitad, menos) | Uno de cinco lugares a menos de 200 km |
|---|---|---|---|---|
| Afganistán | 69 | 45% | 150 km | 68% |
| Bangladés | 80 | 70% | 135 km | 79% |
| Burkina Faso | 48 | 77% | 56 km | 81% |
| República Centroafricana | 37 | 3% | 688 km | 46% |
| Chad | 38 | 0% | 3 082 km | 18% |
| RD del Congo | 52 | 71% | 367 km | 73% |
| Eritrea | 4 | 0% | 3 390 km | 0% |
| Etiopía | 73 | 71% | 157 km | 81% |
| Haití | 64 | 55% | 107 km | 69% |
| Irán | 80 | 55% | 797 km | 54% |
| Irak | 61 | 59% | 112 km | 75% |
| Israel | 80 | 33% | 66 km | 93% |
| Líbano | 80 | 49% | 83 km | 81% |
| Libia | 48 | 10% | 1 803 km | 15% |
| Mali | 53 | 70% | 158 km | 79% |
| Myanmar | 80 | 63% | 171 km | 75% |
| Nigeria | 53 | 70% | 120 km | 85% |
| Palestina | 79 | 71% | 38 km | 99% |
| Somalia | 16 | 75% | 10 km | 94% |
| Sudán del Sur | 23 | 13% | 2 434 km | 9% |
| Sudán | 37 | 32% | 3 102 km | 46% |
| Siria | 41 | 54% | 68 km | 88% |
| Ucrania | 49 | 33% | 580 km | 45% |
| Venezuela | 80 | 33% | 1 897 km | 46% |
| Yemen | 52 | 21% | 2 207 km | 23% |

Probado en Chrome en un Mac, a tamaño de escritorio y de teléfono, con y sin tarjeta gráfica, y en el motor de Safari (WebKit) sin ella. No se probó en Safari, Firefox ni en un teléfono físico.

## Límites

- En cada uno de estos 17 países y territorios se tomaron menos de 100 de las fotos con las que aprendió, así que ahí espera peores resultados: Samoa Americana, Anguila, Territorio Británico del Océano Índico, Burundi, Comoras, Congo, Guinea Ecuatorial, Islas Marshall, Montserrat, Nauru, Isla Norfolk, Santa Elena, San Martín, San Pedro y Miquelón, Islas Georgia del Sur y Sandwich del Sur, Wallis y Futuna, Sahara Occidental.
- Aprendió sobre todo con fotos de viajes y fotos tomadas en carreteras. Las de interiores son mucho más difíciles. No se probaron primeros planos, vistas aéreas, escenas nocturnas ni capturas de pantalla.
- No lee carteles y no tiene idea de cuándo se tomó una foto.
- Crimea se cuenta como parte de Ucrania.

## Con qué se conecta

No se sube nada de lo que haces.

| Servicio | Cuándo | Qué puede ver |
|---|---|---|
| Hugging Face | Una vez, para el modelo (167 MB, o 347 MB el grande), y para comparar con tus palabras (96 MB) | Que usas la herramienta |
| jsDelivr | Una vez, para el programa que ejecuta el modelo (29 MB) | Lo mismo |

Con OpenStreetMap solo hay conexión cuando sigues un enlace.

## Fuentes y licencias

| Parte | Fuente | Licencia |
|---|---|---|
| Modelo de imágenes y texto (StreetCLIP) | [geolocal/StreetCLIP](https://huggingface.co/geolocal/StreetCLIP) de Haas, Alberti y Skreta | CC BY-NC 4.0 |
| Pesos de las 5000 zonas antiguas | [Daggerabuse/geoguessr-streetclip-geocells](https://huggingface.co/Daggerabuse/geoguessr-streetclip-geocells) | CC BY-NC 4.0 |
| Pesos de las 11 962 zonas nuevas | entrenados para AutoBolt sobre la salida de StreetCLIP, partiendo de las zonas antiguas | CC BY-NC 4.0 |
| Ubicación de todas las zonas | calculada a partir de [OpenStreetView-5M](https://huggingface.co/datasets/osv5m/osv5m) (Mapillary), MP-16, una parte de [YFCC100M](https://www.multimediacommons.org/) (Flickr) y [Wikimedia Commons](https://commons.wikimedia.org/) | CC BY-SA 4.0 |
| Poblaciones | [GeoNames](https://www.geonames.org/) | CC BY 4.0 |
| Fronteras, provincias y poblaciones | Natural Earth | dominio público |
| Tablas de pistas | [geo-sleuth](https://github.com/Oldcircle/geo-sleuth) | MIT |

Por tanto, AutoBolt es solo para uso no comercial. Los pesos y las ubicaciones están en archivos separados porque sus licencias son distintas. El autor de las zonas antiguas pide que no se usen para localizar a personas particulares, y nosotros también.

## Código fuente y compilación

Esta carpeta es el resultado de una compilación. El código fuente está en la rama `new-version` de [kolenyo2099/autobolt](https://github.com/kolenyo2099/autobolt/tree/new-version), y su README explica cómo compilar. Sustituye todo lo que hay aquí salvo este README. Ten en cuenta que la traducción al español se aplicó directamente sobre los archivos compilados: una nueva compilación la sobrescribiría.

## Créditos

Hecho por Guillen Torres con Claude. Las fuentes figuran arriba.
