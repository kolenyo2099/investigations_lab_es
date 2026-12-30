# Explorador de datos de eventos de Investigations Lab

Una herramienta de una sola página del Human Rights Investigations Lab de UC Berkeley para explorar datos de eventos de conflictos y derechos humanos. Cargas una hoja de cálculo de eventos, compruebas cómo se leyeron sus columnas y filtras los eventos en un mapa, un mapa de calor, una cronología, clasificaciones y una tabla. Puedes corregir o añadir eventos en una hoja, guardar el trabajo como proyecto y convertir una selección en una cronología con mapa que se puede insertar en un artículo como un solo archivo HTML autónomo.

## Formatos de entrada

- UCDP GED, como descarga CSV a nivel de evento o exportación de la API `gedevents`
- ACLED, exportaciones a nivel de evento y agregados semanales
- Exportaciones de eventos de GDELT, con o sin fila de encabezado
- Exportaciones de GTD (Global Terrorism Database) y AWSD (Aid Worker Security Database)
- CSV con etiquetas HXL de HDX
- Cualquier otro CSV o TSV con fecha y coordenadas, en el que eliges las columnas
- Archivos de proyecto (`.json`) guardados desde el explorador, y mapas o cronologías con mapa exportados desde él (`.html`)

## Dónde van los datos y con qué se comunica la página

Los archivos que cargas se leen en tu navegador y nunca se suben. Los proyectos se guardan en IndexedDB del navegador y las preferencias en localStorage, y puedes descargar un proyecto como archivo JSON.

La página carga su código (`vendor/`) y sus fuentes (`fonts/`) de su propia carpeta, y su mapa base de contornos está integrado. El único servidor externo con el que se comunica es el de Esri, y solo si eliges uno de los mapas base de Esri: entonces las teselas llegan de `server.arcgisonline.com`, que ve qué zona estás mirando. Un gráfico exportado que use un mapa base de Esri hace que el navegador de cada persona lectora también contacte con Esri; uno que use el mapa de contornos no contacta con nada.

Un gráfico exportado contiene todos los eventos que muestra. Revisa las condiciones de redistribución de tu fuente de datos antes de publicar uno; las de ACLED, por ejemplo, restringen la redistribución.

## Datos de ejemplo

El ejemplo integrado es una exportación de UCDP GED con 1031 eventos en la RD del Congo en 2025, y la cronología con mapa de ejemplo usa sus 15 eventos más letales. Los datos de UCDP tienen licencia CC BY 4.0 (https://ucdp.uu.se/downloads/). UCDP pide a quienes usan GED que citen:

- Shawn Davies, Therése Pettersson and Magnus Öberg (2026), Organized violence 1989–2025, and violent political protests, Journal of Peace Research. https://doi.org/10.1093/jopres/xjag046
- Ralph Sundberg and Erik Melander (2013), Introducing the UCDP Georeferenced Event Dataset, Journal of Peace Research 50(4).

## El ejemplo

«Aprender paso a paso» en la página de inicio (`../learn/?events`) le hace una pregunta a esta tabla: ¿quién atacó a civiles en la RD del Congo en julio de 2025? Los pasos están en `../learn/steps/events.js`. Usan las filas de `index.html` sin cambios, y nada del ejemplo se guarda en el navegador. Todas las cifras son las mejores estimaciones de UCDP.

Lo que resulta:

- La tabla tiene 1031 eventos y 9172 muertes (estimación baja 8305, alta 29.659). Enero tiene 163 de los eventos y 4517 de las muertes.
- En 15 filas las estimaciones baja, mejor y alta se contradicen. La página lo avisa antes de abrir la tabla y en los detalles de cada uno de esos eventos.
- 18 eventos solo se conocen a nivel de todo el país (nivel de precisión 6). UCDP los sitúa en un punto en el centro del país, 0.0, 25.0. La página los enumera al pulsar su marca.
- Un evento con 298 muertes (588023, llanura de Ruzizi, territorio de Uvira) tiene la latitud 3.1 en lugar de -3.1, así que su marca está unos 690 km demasiado al norte. El error está en el propio archivo de UCDP. En el ejemplo, la persona corrige su copia.
- En julio hay 39 ataques contra civiles («violencia unilateral») con 550 muertes. Por muertes, la AFC va primero (380), la alianza a la que pertenece el M23. Por número de ataques, IS va primero (16 frente a 14), el nombre que UCDP da a la ADF.
- El mayor de ellos, 148 muertes en la aldea de Kiseguru (589988), suma 319 con los otros seis eventos de la AFC en el territorio de Rutshuru del 9 al 21 de julio. Esa es la [cifra que dio la Oficina de Derechos Humanos de la ONU](https://www.aljazeera.com/news/2025/8/6/m23-rebels-killed-319-civilians-in-east-dr-congo-in-july-un-says) para cuatro aldeas en esos días. Así que esta fila es probablemente lo que quedó de un total, y no un solo ataque.

Lo que no se sabe: cómo dividió UCDP la cifra de la ONU, porque el archivo no lo dice. Quién atacó es lo que UCDP tomó de sus fuentes. Las personas heridas, desaparecidas y desplazadas no están en la tabla, ni tampoco lo que nadie pudo denunciar. El ejemplo explica **Comparar con**, pero no lo usa: no se encontró una segunda tabla de estos eventos con licencia abierta.

## Código y fuentes incluidos

Leaflet 1.9.4 (BSD 2-Clause), Leaflet.heat 0.2.0 (BSD 2-Clause), Papa Parse 5.4.1 (MIT) y topojson-client 3.1.0 (ISC) están en `vendor/` con sus archivos de licencia. Public Sans y Red Hat Mono están en `fonts/` bajo la SIL Open Font License 1.1.

## Cómo ejecutarlo

No hay paso de compilación. Sirve la carpeta con cualquier servidor web estático y abre `index.html`, por ejemplo:

```
python3 -m http.server 8765 --bind 127.0.0.1
```

Después abre http://127.0.0.1:8765/. Exportar una página web del explorador o un gráfico autónomo requiere servir la página por HTTP, porque incluye en el archivo el código de `vendor/` y las fuentes.

## Con el resto del kit

El evento abierto, o hasta 200 eventos que coincidan con los filtros, se pueden guardar en el [expediente](../case/README.md) del kit con fecha, lugar y fuentes citadas.
