# Schuim Surfer

Schuim Surfer busca grupos de cuentas de redes sociales que actúan juntas. Abres una exportación hecha con la extensión de navegador Zeeschuimer (X/Twitter, TikTok o Instagram) o un CSV de publicaciones, y Surfer comprueba qué cuentas publican repetidamente al mismo tiempo, publican los mismos enlaces o republican lo mismo, más a menudo de lo que explica el azar. También traza quién menciona, etiqueta y amplifica a quién, para que veas qué lugar ocupan esas cuentas en la conversación general.

Surfer encuentra grupos que investigar, no pruebas de coordinación. Las comunidades de fans, las redacciones, las campañas con voluntarios y la gente que reacciona a la misma noticia de última hora actúan juntas sin que haya nada falso. Lee las publicaciones de cualquier cuenta que Surfer señale antes de sacar conclusiones, y nunca publiques un nombre basándote solo en un recuento.

## Qué pasa con tus datos

Tu archivo se lee en este navegador y nunca se sube a ningún sitio. Surfer es una página estática sin servidor propio. Solo contacta con otros servidores si le pides buscar publicaciones que digan casi lo mismo: la primera vez, el navegador descarga un modelo de lenguaje de 135 MB desde huggingface.co y el motor que lo ejecuta desde cdn.jsdelivr.net, y guarda ambos en su caché. No se envían publicaciones ni resultados a ninguno de los dos. Fuera de eso, Surfer no hace ninguna petición de red.

Los informes exportados son archivos HTML únicos, con todo dentro y sin scripts, así que se abren sin conexión y no contactan con ningún servidor.

## Primeros pasos

1. Abre la herramienta y suelta un archivo en la primera pantalla. «Apréndelo paso a paso» recorre un caso real, y «Abrir la muestra» abre un conjunto de datos inventado.
2. La segunda pantalla dice qué ha entendido Surfer: cuántas publicaciones y cuentas hay, el intervalo de fechas y qué permite comprobar el archivo. Un archivo sin enlaces no puede mostrar enlaces compartidos, y solo las exportaciones de X/Twitter contienen retuits.
3. Elige «Abrir el explorador». Aparece la red, con una cronología de publicaciones encima.
4. Elige «Buscar coordinación». El titular dice cuántas cuentas actúan juntas y cuántas lo harían por azar, y la tarjeta de debajo enumera los grupos.
5. Debajo de esa tarjeta, elige «Comparar por significado» para encontrar publicaciones que digan casi lo mismo, también con otras palabras o en otro idioma. Puedes hacerlo haya o no un grupo.
6. Haz clic en un nombre de un grupo, en un punto de la red o en una fila de la tabla para abrir la cuenta: con quién actúa y con qué frecuencia, todas sus publicaciones en orden cronológico y qué otras cuentas publicaron las mismas palabras. Elige una de las cuentas con las que actúa para verlas lado a lado, con cada vez y cada enlace que tuvieron en común.
7. Cambia «Conectar cuentas por» a «Cuentas que actúan juntas» para ver solo esas cuentas y lo que las une.

## El ejemplo

«Apréndelo paso a paso», en la primera pantalla, recorre un archivo real: 6463 publicaciones en Twitter de la semana de Acción de Gracias de 2015, del 23 al 29 de noviembre, de 150 cuentas que Twitter vinculó a la Internet Research Agency, de Rusia. La tarde del 26 de noviembre, decenas de estas cuentas dijeron que unos pavos de «Koch Farms», vendidos por Walmart, habían envenenado a personas en Nueva York. El Departamento de Agricultura de Estados Unidos y las autoridades sanitarias de Nueva York no encontraron ningún caso así, según escribió [Food Processing](https://www.foodprocessing.com/home/news/11313975/before-meddling-in-us-elections-the-russians-picked-on-food) en 2018 a partir de una investigación del Wall Street Journal.

**De dónde vienen las publicaciones.** [FiveThirtyEight publicó](https://github.com/fivethirtyeight/russian-troll-tweets) en 2018 cerca de 3 millones de publicaciones de 2848 cuentas de este tipo. Las recopilaron Darren Linvill y Patrick Warren, de Clemson University. Las cuentas figuran en las listas que Twitter entregó al Congreso de Estados Unidos en noviembre de 2017 y junio de 2018. Ese repositorio no tiene archivo de licencia. El [repositorio de datos](https://github.com/fivethirtyeight/data) de FiveThirtyEight incluye el conjunto de datos e indica que sus conjuntos de datos están bajo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) salvo que se diga lo contrario.

**Qué contiene el archivo.** Todas las publicaciones en inglés que las cuentas escribieron ellas mismas esa semana. Se omitieron las republicaciones, porque la fuente no dice de quién era la publicación repetida; las cuentas que los investigadores clasifican como troles de derecha o de izquierda (1364 publicaciones de 60 cuentas), porque muchas de sus publicaciones insultan a personas; 283 publicaciones con palabrotas; y 47 publicaciones sobre religión, color de piel, origen o sexualidad de cuentas que no son de noticias.

**Qué se cambió.** Los nombres de otras personas se sustituyeron por «@…». Los enlaces cortos t.co se quitaron de los textos, y las direcciones que había detrás están en la columna `links`. Se eliminaron los caracteres que la fuente había estropeado.

**Qué resulta.** En un margen de un minuto, 62 cuentas en dos grupos actúan juntas, y por azar saldrían unas 12. Dos son cuentas de noticias que publicaron con menos de un minuto de diferencia 334 veces, sobre todo los mismos titulares. Cada una de las otras 60 publicó al menos cuatro enlaces distintos con menos de un minuto de diferencia respecto de alguna de las demás. Las 60 están entre las 107 cuentas que los investigadores habían puesto en una misma clase, «Fearmonger» (alarmistas); las otras 47 de esa clase no están en ningún grupo. Con cinco minutos son 59 cuentas, 57 de ellas las mismas, y unas 13 por azar. Con 30 minutos son 75, y unas 39 por azar. En los tres días anteriores a la historia solo actúan juntas las dos cuentas de noticias.

**Qué no se sabe.** Cómo reconoció Twitter las cuentas no se puede comprobar con el archivo. Y todas las cuentas que contiene están en la lista de Twitter, así que no puede mostrar con qué frecuencia Surfer señala una cuenta corriente.

## Cómo cuenta

Surfer examina tres cosas que dos cuentas pueden hacer con poco tiempo de diferencia, un minuto si no lo cambias. El método sigue el Coordination Network Toolkit y CooRTweet.

- **Publicaron al mismo tiempo.** Cada ocasión distinta cuenta una vez. Después de una, ambas cuentas deben haber dejado atrás un margen de tiempo completo antes de que cuente otra, así que dos hilos publicados a la par son una ocasión, no muchas.
- **Publicaron los mismos enlaces.** Cada enlace distinto cuenta una vez por par. Se ignoran los códigos de seguimiento del enlace. Los enlaces dentro de un retuit simple no se cuentan aquí, porque el retuit ya se cuenta.
- **Republicaron lo mismo.** Cada publicación distinta cuenta una vez por par. Dos cuentas que citan publicaciones distintas de una misma persona no han republicado lo mismo. Requiere una exportación de X/Twitter.

**Una vez nunca basta.** Un par debe hacer lo mismo al menos dos veces. Las cuentas que lo hicieron una sola vez se cuentan en la tarjeta y en el informe, pero no están en ningún grupo.

**La comprobación del azar.** En un día de mucha actividad, personas que no se conocen de nada publican una y otra vez en el mismo minuto. Por eso Surfer desplaza cada publicación una cantidad aleatoria, de hasta una hora hacia adelante o hacia atrás, y vuelve a contar, 20 veces. Así se conserva cuánto publica cada cuenta, cuándo está despierta y cómo crece una noticia a lo largo del día, y solo se elimina la coincidencia exacta. Para cada una de las tres cosas, las repeticiones necesarias son entonces el número más pequeño, dos o más, con el que el azar explica como mucho 1 de cada 10 pares. Si ningún número lo consigue, Surfer dice que nadie destaca por encima del azar y no enumera ningún grupo. Nunca tienes que fijar un umbral.

**Los grupos** son cuentas conectadas por esos pares. Una cuenta puede estar en un grupo sin formar par con todas las demás.

### Qué se añade sobre cada grupo

Surfer también cuenta, dentro de cada grupo, cuántas cuentas se crearon con menos de un día de diferencia, tienen nombres de usuario parecidos, escribieron textos parecidos o publicaron en ráfagas. Nada de esto incluye una cuenta en un grupo. Las cuentas corrientes comparten estos rasgos a todas horas, y cualquiera puede pedir a un modelo de lenguaje que reformule cada publicación.

Una redacción parecida significa que dos textos tienen en común al menos el 30 % de sus secuencias de cinco palabras. Se omiten las republicaciones, porque repiten las palabras de otra persona. Si se compararon todas las publicaciones por significado, como se describe a continuación, Surfer dice además cuántas cuentas del grupo escribieron casi lo mismo que otra del grupo.

### Publicaciones que dicen casi lo mismo

«Comparar por significado», en la tarjeta que está bajo los grupos, hace que un modelo de lenguaje lea todas las publicaciones a la vista. Surfer enumera entonces las publicaciones de cuentas distintas que dicen casi lo mismo, con las mismas palabras, con otras o en otro idioma. La casilla «Buscar también publicaciones que dicen casi lo mismo», en los ajustes, hace lo mismo en cada comprobación. La lista no cambia quién está en un grupo. La gente que reacciona a la misma noticia o se desea felices fiestas también dice casi lo mismo.

**Qué se lee.** Lo que cada publicación dice por sí misma: sin enlaces, sin los nombres de otras cuentas y sin los hashtags anteriores y posteriores al texto, porque hacen que todas las publicaciones sobre un tema se parezcan. De una publicación larga se leen los primeros 500 caracteres. Se omiten las republicaciones, y también las publicaciones con menos de cinco palabras propias. La tarjeta dice cuántas publicaciones se leyeron y cuántas se omitieron.

**Qué es un conjunto.** El modelo convierte cada texto en 384 números, y dos textos cuentan como casi iguales cuando estos números coinciden en 0,85 o más, donde 1 es idéntico. Cada texto se compara con todos los demás. El texto con más textos parecidos pasa a ser el centro del primer conjunto, junto con todos los que coinciden con él; luego el siguiente, y así sucesivamente. Una publicación está como mucho en un conjunto, y un conjunto tiene publicaciones de al menos dos cuentas.

**Qué tal funciona.** El modelo es `Xenova/paraphrase-multilingual-MiniLM-L12-v2`, fijado en una revisión concreta, y abarca unos 50 idiomas. En una prueba con los 30 artículos de la Declaración Universal de Derechos Humanos en seis idiomas, 172 de los 180 textos quedaron en un conjunto con su propio artículo en otros idiomas, uno en un conjunto equivocado y siete en ninguno. En el ejemplo descrito arriba, reúne publicaciones de 119 cuentas en 781 conjuntos. La mayoría de esas publicaciones repiten una frase con otra palabra o hashtag delante. Se sacaron al azar y se leyeron 40 pares con menos de la mitad de las palabras en común: 32 decían lo mismo, 6 en parte y 2 decían otra cosa, como «Happy Thanksgiving and God bless» y «Happy Thanksgiving That's one hell of a Thanksgiving». En 870 pares de frases en inglés, árabe y español que habían puntuado personas ([STS17](https://huggingface.co/datasets/mteb/sts17-crosslingual-sts)), ese límite encontró el 62 % de los pares con el mismo significado y emparejó por error el 1 % de los distintos. En diciembre de 2026 se compararon modelos compactos más nuevos y no se adoptaron: con un 1 % de emparejamientos erróneos, este modelo encontró el 63 %, Granite Embedding 97M R2 el 47 % y multilingual E5 small el 41 %. EmbeddingGemma 2 encontró el 74 %, una diferencia dentro del margen de error, a cambio de una descarga mayor y una lectura más lenta.

### No hay puntuación

Las versiones anteriores daban a cada cuenta una puntuación de 0 a 100 y señalaban cuentas por indicios débiles, como nombres parecidos combinados con textos parecidos. En pruebas con multitudes inventadas en las que nadie se coordinaba, esa versión señaló entre el 16 % y el 78 % de las cuentas. Los proyectos guardados con ella todavía se abren, con sus publicaciones y veredictos, pero los resultados antiguos se descartan y hay que volver a hacer la comprobación.

## Ajustes

«Margen de tiempo entre sí» fija la ventana de tiempo para las tres comprobaciones. Un minuto sirve para la mayoría de los datos. En torno a noticias de última hora, o en archivos muy grandes, 10 o 30 segundos distinguen mejor, porque coinciden menos cuentas sin relación. Las ventanas más largas detectan grupos que publican con minutos de diferencia, pero ahí el azar también explica más.

## Probar la comprobación

«Probar la comprobación» siembra en tus datos un grupo inventado de cuentas, hace la comprobación e informa de cuántas encontró y cuántas cuentas más. Las publicaciones sembradas quedan marcadas y se pueden quitar con un clic. No se puede exportar nada mientras estén en los datos.

## Guardar y exportar

- **Guardar el proyecto** escribe un archivo comprimido .json.gz con los datos, los resultados y tus ajustes. Ábrelo en la primera pantalla para continuar. Surfer también guarda una copia de recuperación en el navegador mientras dura una comprobación larga, y ofrece reanudarla tras un fallo.
- **Descargar el informe** escribe un único archivo HTML de recuentos: qué se comparó, con qué frecuencia ocurrió y con cuál ocurriría por azar y, para cada grupo, sus cuentas, una cronología de sus publicaciones, cada vez que publicaron juntas, los enlaces y publicaciones que compartieron y las publicaciones mismas con enlaces a los originales. Explica cómo se contó cada cifra. No da puntuaciones, interpretaciones ni consejos; los únicos juicios que contiene son los veredictos que escribiste. Las horas están en UTC. También puedes descargarlo si no se encontró ningún grupo.
- **Descargar las cuentas** escribe un CSV con una fila por cuenta de un grupo: su grupo, publicaciones, primera y última publicación, con cuántas cuentas está vinculada, sus recuentos más altos con una sola otra cuenta y tu veredicto. Los nombres de las columnas están en inglés.
- **Descargar la red** escribe la red actual en JSON.

## Formatos de archivo

**Exportaciones de Zeeschuimer** (.ndjson, una publicación por línea, o .json) de X/Twitter, TikTok e Instagram. Surfer reconoce la plataforma en cada publicación.

**Archivos CSV** con una publicación por fila. Surfer deduce qué columna contiene el autor, la hora, el texto y los demás campos, y te muestra sus deducciones para que las corrijas. Consulta [CSV_IMPORT_GUIDE.md](CSV_IMPORT_GUIDE.md).

**Proyectos guardados** (.json.gz o .json) creados con Surfer.

## Conjuntos de datos grandes

La lectura, el análisis y la indexación de un archivo se hacen en un proceso en segundo plano, igual que la comprobación de coordinación, la detección de comunidades y las medidas de la red, así que la página sigue respondiendo y muestra el progreso. En una prueba con una exportación inventada de X de 50.000 publicaciones de unas 8700 cuentas, la lectura tardó cerca de un segundo, y la comprobación unos 2 segundos con una ventana de un minuto y 6 con una de cinco. La página se detuvo hasta 0,8 segundos mientras guardaba una copia de recuperación. Leer lo que dicen las publicaciones es más lento. En el portátil usado para las pruebas tardó unos 50 segundos con las 5512 publicaciones del ejemplo, unos 70 textos distintos por segundo; las publicaciones con las mismas palabras se leen una sola vez. Así que 10.000 textos distintos tardan de dos a tres minutos, y 50.000 unos doce, más unos dos para compararlos entre sí. Surfer muestra cuánto falta, puedes cancelar, y cuando vuelves a mirar con otros ajustes no lee dos veces las mismas publicaciones. Mantén la página en primer plano mientras lee, porque el navegador puede ralentizar o detener las páginas en segundo plano. Los archivos muy densos con ventanas largas pueden contener más pares de los que el navegador puede guardar; en ese caso Surfer pide una ventana más corta o menos fechas.

## Limitaciones

- Surfer solo ve lo que hay en el archivo. Una exportación de Zeeschuimer es lo que el navegador haya cargado, no una muestra de la plataforma.
- Las comprobaciones de enlaces y republicaciones necesitan que los datos contengan enlaces y republicaciones. Las exportaciones de TikTok e Instagram rara vez tienen republicaciones.
- El modelo de lenguaje comete errores, sobre todo con frases cortas que empiezan igual. También puede pasar por alto publicaciones que una persona juntaría. Solo se lee el texto de una publicación, no sus imágenes ni videos.
- Las publicaciones con fecha pero sin hora no se comparan en el tiempo. Si las horas se registran solo con precisión de minuto, las ventanas de menos de un minuto significan «en el mismo minuto».
- Una ventana más corta no detecta un grupo que se turna, por ejemplo publicando con un desfase constante de diez minutos.
- Los grupos pequeños o poco unidos pueden pasar desapercibidos. En multitudes inventadas de 1000 cuentas a lo largo de dos semanas, con una ventana de un minuto, un grupo de 8 que publicó junto 6 veces se encontró en 40 de 40 ejecuciones, y un grupo de 5 que lo hizo 3 veces en 29 de 40. Durante una avalancha de noticias inventada, el grupo de 8 se encontró en 25 de 40 ejecuciones, y en 34 de 40 con una ventana de 30 segundos.
- Pueden aparecer algunas cuentas sin relación. Sin nadie coordinándose, 4 de 40 ejecuciones señalaron alguna cuenta, y 7 de 40 durante una avalancha, normalmente un solo par. Cuando hay un grupo real, a su lado aparecieron en promedio de una a cuatro cuentas sin relación, como pequeños grupos aparte.
- Las cifras de los dos últimos puntos vienen de datos inventados. En las publicaciones reales del ejemplo, la comprobación encontró 60 de las 107 cuentas de una clase. No se encontró un grupo de 6 sembrado en el mismo archivo, que publicó junto 8 veces, ni uno de 12 que lo hizo 20 veces: en una tarde tan agitada, el azar junta muchas cuentas, así que la comprobación exige más repeticiones a todas. Si buscas un grupo pequeño, elige los días en que estuvo activo y el resto estaba tranquilo.
- Con cuentas de las que no se sabe que actúen juntas, las publicaciones de 100 senadores de Estados Unidos ([FiveThirtyEight](https://github.com/fivethirtyeight/data/tree/master/twitter-ratio), CC BY 4.0) en 42 semanas de 2017, cada semana comprobada por separado con un minuto, tres semanas señalaron un par y ninguna un grupo mayor. No se pudieron comparar sus enlaces, porque ese archivo solo contiene los acortados.

## Para desarrolladores

No hay paso de compilación: sirve la carpeta con cualquier servidor estático y abre `index.html`. `node --test tests/surfer.test.mjs` ejecuta las pruebas, incluida la comprobación sobre la muestra inventada y sobre las publicaciones del ejemplo. `node tests/e2e.cjs` prueba la comparación por significado en la propia página, con un pequeño sustituto del modelo de lenguaje o, con `ONLINE=1`, el primer caso con el real. Los pasos del ejemplo están en `../learn/steps/surfer.js`. Con `?learn` en la dirección, Surfer no guarda copia de recuperación y entrega sus partes al ejemplo como `window.kitLearn`.

Archivos principales en `assets/js/`: `app.js` conecta la página; `import-worker.js` lee los archivos; `co-action.js` contiene todo el método, el recuento y la comprobación del azar, y `cib-worker.js` lo ejecuta fuera de la página; `evidence.js` convierte un resultado en las cifras que muestran la pantalla, el informe, el CSV y el expediente; `cib-algorithms.js` normaliza enlaces y compara nombres, redacciones y significados; `graph-worker.js` ejecuta la detección de comunidades y las medidas de la red de `graph-algorithms.js`; `visualization.js` dibuja la red con cosmos.gl 2.5.0, incluido en `vendor/`; `report-generator.js` escribe los informes HTML y CSV. `transformers.min.js` es una copia incluida de `@xenova/transformers` 2.17.2. La página usa la hoja de estilos compartida de la caja de herramientas, `../shared/toolkit.css`.

## Con el resto del kit

La ventana de cada cuenta tiene un espacio para el veredicto de una persona (parece coordinada, no se puede saber, descartada) y el motivo. Los veredictos se guardan en el archivo del proyecto y aparecen en el informe y en el CSV. Se pueden guardar en el [expediente](../case/README.md) del kit; una cuenta descartada con un motivo llega allí como desestimada.
