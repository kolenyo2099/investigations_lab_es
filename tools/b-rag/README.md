# B-RAG

B-RAG busca en tus propios documentos sin salir del navegador. Añades archivos PDF, DOCX, TXT, Markdown o HTML, y después:

- **Hacer una pregunta** encuentra los pasajes que le corresponden, en cualquiera de unos 100 idiomas. Si quieres, un pequeño modelo de lenguaje redacta una respuesta a partir de esos pasajes y cita cada uno.
- **Buscar cada mención** enumera y cuenta cada lugar donde aparece una palabra, un nombre o un número, documento por documento.

## El ejemplo

En 1942, Estados Unidos sacó de sus casas a unas 120.000 personas de ascendencia japonesa y las retuvo en campos. El ejemplo busca en seis documentos oficiales sobre ello. «Apréndelo paso a paso» recorre todo dentro de la propia herramienta: añadir los documentos, revisar cómo se leyeron, preguntar con tus palabras y en otro idioma, leer un pasaje dentro de su documento, encontrar cada mención de un nombre en todas sus grafías, dejar un documento fuera, qué hacer cuando no se encuentra nada y cuánto vale una respuesta redactada. Está en [`../learn/`](../learn/README.md).

| Archivo en `samples/` | Qué es | Original impreso |
|---|---|---|
| `1942-executive-order-9066.txt` | Orden del presidente Roosevelt, 19 de febrero de 1942, completa | [National Archives](https://www.archives.gov/milestone-documents/executive-order-9066), 7 Fed. Reg. 1407 |
| `1944-korematsu-v-united-states.txt` | Sentencia de la Corte Suprema, 18 de diciembre de 1944, las cinco opiniones, sin notas al pie | [Library of Congress](https://www.loc.gov/item/usrep323214/), 323 U.S. 214 |
| `1949-acheson-v-murakami.txt` | Sentencia de un tribunal de apelaciones, 26 de agosto de 1949, partes A y B de la opinión, sin notas al pie | 176 F.2d 953, texto del [Caselaw Access Project](https://static.case.law/f2d/176/cases/0953-01.json) |
| `1976-proclamation-4417.txt` | Proclamación del presidente Ford, “An American Promise”, 19 de febrero de 1976, completa | [American Presidency Project](https://www.presidency.ucsb.edu/documents/proclamation-4417-american-promise) |
| `1988-civil-liberties-act.txt` | Ley pública 100-383, secciones 1 y 2 y título I, tal como figuran en el United States Code, título 50, secciones 4201, 4202 y 4211 a 4220 | [Cornell Law School](https://www.law.cornell.edu/uscode/text/50/4211), 102 Stat. 903 |
| `2022-day-of-remembrance.txt` | Proclamación 10341 del presidente Biden, 18 de febrero de 2022, completa | [Federal Register](https://www.govinfo.gov/content/pkg/FR-2022-02-24/pdf/2022-04103.pdf), 87 FR 10677 |

Los textos de ejemplo están en inglés, tal como se publicaron.

**Licencia.** Las obras del Gobierno de Estados Unidos son de dominio público. El Caselaw Access Project ofrece sus textos de las dos sentencias libremente bajo CC0.

**Qué tan exactos son los textos.** Son transcripciones y lecturas automáticas, tomadas de colecciones públicas y no de las páginas impresas. La orden se comparó en cinco copias, la proclamación de 1976 en dos y la sentencia de 1944 palabra por palabra con una segunda lectura, lo que dio lugar a unas 35 correcciones. La sentencia de 1949 existe aquí en una sola lectura. Una fracción que no se pudo leer figura en ella como “1[?] square miles”. Para citar, vale el original impreso.

**Qué sale.** “What did prisoners earn in a month?” encuentra “the prison wage of $12 a month to the unskilled and $16 to those skilled”, donde la palabra “earn” no aparece. “DeWitt” aparece 12 veces en un documento; con “De Witt”, 15 veces en dos. Los documentos dan cuatro cifras de las personas expulsadas: 112.000 (1944), 110.000 (1949), más de cien mil (1976) y unas 120.000 (2022). La herramienta no puede decir cuál es la correcta. Cuando se le preguntó cuántas personas fueron expulsadas, el modelo de respuesta escribió una sola oración, casi palabra por palabra de la proclamación de 1976. Omitió la cifra de 2022, que estaba en un pasaje que había recibido.

**Lo que trae consigo.** El modelo de búsqueda es una descarga de 165 MB y el de respuesta, de 1,8 GB. Para que nadie los necesite para el ejemplo, `samples/papers.json` guarda lo que los dos modelos hicieron con estos textos y preguntas. `tests/record.cjs` lo genera ejecutando la propia herramienta; nada en él está editado, y la página lo indica donde muestra la respuesta. La página solo lo usa con `?learn` y solo para exactamente el mismo texto. Cualquier otro texto o pregunta pasa por los modelos como siempre. El ejemplo tiene su propia biblioteca (`lmp_rag_learn`) y no toca la tuya.

El segundo ejemplo de la página de inicio, un informe de campo sobre un distrito inundado, es inventado.

## Cómo se preparan los documentos

`prep.js` contiene este paso, y `node --test tests/core.test.mjs` lo comprueba.

- **PDF.** Las líneas se reconstruyen a partir de las posiciones del texto de pdf.js. Se eliminan los encabezados, pies y números de página que se repiten entre páginas, incluidas la fecha, el título y la URL que un navegador imprime en las páginas web guardadas. Las palabras cortadas con guion al final de línea se vuelven a unir, y los párrafos salen de los espacios verticales entre líneas. Las líneas con una letra más grande se convierten en títulos de sección, y un párrafo puede continuar tras un salto de página.
- **Word, HTML, texto y Markdown.** Los párrafos, títulos, elementos de lista y celdas de tabla se mantienen separados en lugar de juntarse. Las líneas cortas sin puntuación que abren un párrafo cuentan como títulos.
- **Tablas.** Cada fila se mantiene entera, y los nombres de las columnas acompañan a cada pasaje que contiene filas de esa tabla. Funciona con Word, HTML y Markdown, no con PDF.
- **Pasajes.** Los pasajes tienen por defecto unos 1.000 caracteres. Terminan en límites de oración (`Intl.Segmenter`, así que funciona en cualquier idioma), empiezan de nuevo en cada título y repiten la última oración o dos del pasaje anterior.
- **Qué se vectoriza.** Cada pasaje se vectoriza con el nombre del documento, el título de la sección y los nombres de columna por delante, para que se pueda encontrar un pasaje que nunca nombra su tema.
- **Duplicados.** Se omite un archivo cuyo contenido ya está en la biblioteca.

## Cómo se encuentran los pasajes

Cada pregunta se puntúa frente a cada pasaje de dos maneras: similitud de vectores y coincidencia de palabras clave (BM25). Las dos clasificaciones se combinan por fusión de rangos recíprocos. La coincidencia de palabras clave capta nombres, números, matrículas y códigos de caso exactos, que los modelos pequeños suelen difuminar.

Un pasaje solo se muestra y se entrega al modelo si supera una prueba de relevancia: o su similitud alcanza el umbral (0,40, ajustable en Más opciones), o contiene la mayoría de las palabras distintivas de la pregunta, ponderadas según lo poco comunes que sean en la biblioteca. Las palabras presentes en más de la mitad de los pasajes no cuentan como distintivas, las que no aparecen en ninguno cuentan como ausentes, y una pregunta necesita al menos dos palabras distintivas para esta segunda vía. Si ningún pasaje la supera, la herramienta lo dice, muestra los más cercanos y no consulta al modelo.

El modelo recibe además hasta 300 caracteres del texto que rodea cada pasaje. Puedes dejar documentos fuera de la búsqueda en Biblioteca.

Las bibliotecas creadas con el modelo de búsqueda anterior se convierten a partir del texto ya guardado, la primera vez que buscas. Los archivos que se borran y se vuelven a añadir obtienen además recuentos exactos y nombres de columna.

### Qué tan bien los encuentra

`tests/quality.mjs` hace 80 preguntas públicas (XQuAD, 240 pasajes cortos de enciclopedia) en cada una de cuatro configuraciones, con el mismo código que la página. Medido el 27 de diciembre de 2026:

| Preguntas, pasajes | Pasaje correcto entre los entregados al modelo | Preguntas sobre otro tema que aun así obtuvieron pasajes |
|---|---|---|
| inglés, inglés | 79 de 80 (antes: 79) | 4 de 80 (antes: 17) |
| español, español | 80 (80) | 8 (62) |
| árabe, árabe | 77 (78) | 4 (52) |
| inglés, árabe | 62 (12) | 4 (0) |

«Antes» es multilingual-e5-small con un umbral de 0,80. En la última configuración, el pasaje correcto está entre los cinco más similares en 78 de 80 preguntas, así que bajar el umbral ayuda cuando preguntas en un idioma distinto al de los documentos.

Los archivos reales son más desordenados que esta prueba. De 32 preguntas sobre los seis documentos del ejemplo, en palabras corrientes, 16 trajeron el pasaje correcto. En 14 nada contó como relevante, pero en 12 de ellas el pasaje correcto estaba entre los más cercanos, que la página muestra entonces. De 16 preguntas sobre otros temas, ninguna obtuvo pasajes.

## Cómo se comprueban las respuestas

`check.js` compara cada oración de una respuesta con los pasajes que cita: números, nombres (palabras con mayúscula dentro de una oración) y citas textuales. Enumera lo que no está, las oraciones que no citan nada y las citas de pasajes que el modelo nunca recibió. Solo compara palabras. No puede saber si una oración significa lo mismo que su pasaje, si la respuesta está completa ni si el documento tiene razón. Los nombres no se comparan cuando el pasaje está en otro sistema de escritura, ni en textos donde la mayoría de las palabras llevan mayúscula, como en alemán.

## Cómo se cuentan las menciones

Las mayúsculas, las tildes, los guiones y demás puntuación no importan. Las oraciones repetidas entre pasajes cuentan una vez, y los títulos también cuentan. Los encabezados y pies de página repetidos, los números de página y las páginas escaneadas no forman parte del texto, así que no se cuentan. Hay que indicar las grafías: encuentra las palabras que escribes, no otros nombres de la misma persona.

## Qué pasa con tus archivos

Los archivos se leen en el navegador y nunca se suben. Los pasajes y sus vectores se guardan en la base IndexedDB de este navegador (`lmp_rag_db`), sin cifrar, hasta que elijas «Borrar todos los datos locales» en la pantalla Revisar. La página contacta con dos servidores: jsDelivr, para las bibliotecas de código, y Hugging Face, para los archivos de los modelos. El navegador guarda ambos en caché tras la primera descarga.

## Modelos

| Función | Modelo | Licencia | Descarga | Revisión |
|---|---|---|---|---|
| Búsqueda | `hotchpotch/bekko-embedding-v1-a8m`, unos 100 idiomas | MIT | 130 MB, más 34 MB de su lista de palabras | `c721113` |
| Respuestas (por defecto) | `onnx-community/granite-4.0-1b-ONNX-web` (IBM Granite 4.0 1B instruct, 12 idiomas) | Apache 2.0 | 1,78 GB (q4, en WebGPU o WASM) | `d65b1a4` |
| Respuestas (opcional) | Modelo integrado de Chrome (Gemini Nano) a través de la Prompt API | Condiciones de Chrome | Lo gestiona Chrome | No visible para la página |

Bibliotecas: transformers.js 4.3.2, pdf.js 4.10.38 y mammoth 1.8.0, todas desde jsDelivr con versiones exactas. Las revisiones de los modelos están fijadas en `app.js`.

El archivo q4f16 de esta revisión es más pequeño (1,25 GB), pero en WebGPU solo produce signos de exclamación, así que la herramienta usa q4.

El modelo integrado de Chrome solo se ofrece cuando `LanguageModel` lo declara disponible, y solo como alternativa más rápida. La página no puede saber qué versión del modelo ejecuta Chrome, y cada respuesta dice qué modelo la escribió.

## Límites

- Los modelos pequeños pueden equivocarse aun citando una fuente. Abre cada pasaje citado antes de fiarte de él.
- Los PDF escaneados no tienen capa de texto. Sus páginas se señalan en la pantalla Revisar; haz OCR antes. Las tablas de los PDF pierden los nombres de columna.
- Cada búsqueda recorre todos los pasajes y toda la biblioteca está en memoria. Va bien con algunos miles de pasajes y se vuelve lento a partir de unos 20.000.
- Una respuesta se apoya en unos pocos pasajes, así que puede dejar cosas fuera. Usa Buscar cada mención para contar o enumerar.
- Sin WebGPU, Granite se ejecuta en el procesador mediante WASM y tarda mucho más en responder.

## Ejecutarlo en local

Sirve la raíz del repositorio, porque la página carga `../shared/toolkit.css`:

```bash
cd "apps production v1"
python3 -m http.server 8000
# abre http://localhost:8000/b-rag/
```

## Con el resto del kit

Cada búsqueda de una visita se puede descargar con sus pasajes, su respuesta y lo que halló la comprobación. La lista solo se guarda en memoria. Los pasajes, con sus páginas, se pueden guardar en el [expediente](../case/README.md) del kit. Los PDF escaneados necesitan antes el [Lector de texto](../ocr/README.md).

## Pruebas

    node --test tests/core.test.mjs      # lectura, búsqueda, recuento, comprobación
    node tests/b-rag.e2e.cjs             # en un navegador real; ver el inicio del archivo
    node tests/quality.mjs               # la tabla de arriba; ver el inicio del archivo
    node tests/record.cjs                # genera samples/papers.json para el ejemplo; ver el inicio del archivo
