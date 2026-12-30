# Traducir

Traduce texto pegado, PDF y documentos de Word en el navegador. El texto nunca se envía a ningún sitio: un modelo de traducción funciona dentro de la página, en un web worker. Forma parte del Investigations Lab Kit.

## Cómo funciona

1. **Importar.** Pega un texto, suelta un PDF o un archivo `.docx`, abre el ejemplo o prueba la herramienta en uno de 160 idiomas. Los PDF se leen con pdf.js y los archivos de Word con mammoth, ambos en el navegador. Los PDF escaneados no tienen capa de texto y no se pueden leer; pásalos primero por el [Lector de texto](../ocr/README.md).
2. **Revisar.** La herramienta indica la longitud del texto y su escritura, y fija el idioma de origen a partir de la escritura cuando puede (árabe, cirílica, devanagari, etc.). La escritura latina la comparten muchos idiomas, así que ese idioma de origen hay que elegirlo a mano. El modelo empieza a cargarse en esta pantalla. Cuando alguno de los dos idiomas tiene pocos datos de entrenamiento, una nota avisa de que la traducción debe revisarse con alguien que lo hable.
3. **Traducción.** El original y la traducción aparecen uno al lado del otro. El original se puede editar y volver a traducir, y la traducción se puede corregir. Encima de la traducción aparece el original de la oración en la que está el cursor, sus números en cifras que cualquiera puede leer y lo que tiene de raro la oración. **Siguiente a revisar** lleva de una oración dudosa a la siguiente.

### Qué se considera raro

- **El modelo tuvo dudas.** Para cada oración, NLLB da un número de 0 a 100: la probabilidad media que asignó a lo que escribió. Las oraciones por debajo de 50 entran en la lista. El límite se fijó tras una prueba, ver más abajo. TranslateGemma no da ese número.
- **Los números no coinciden.** Cada número del original tiene que estar en la traducción, y viceversa. Cuentan las cifras de todas las escrituras y, en inglés, también los números escritos con palabras.
- **Falta un término** que la persona puso en «Nombres y términos». Un clic en una palabra encima de la traducción, o en la primera y la última palabra de un término, lo añade allí sin teclear.
- **No salió nada, o el modelo se atascó** y se repitió.

Una oración que una persona ha corregido sale de la lista por los dos primeros motivos. El modelo también puede estar seguro y equivocarse. En el ejemplo, una firma salió como «Millions of gold» con 59 sobre 100.

La prueba: 104 artículos de la Declaración Universal de Derechos Humanos en birmano, amárico, jemer, somalí, pastún meridional, criollo haitiano, suajili, hausa, uigur, árabe, ucraniano y español, cada uno traducido al inglés y comparado con la redacción oficial (chrF; 100 es el mismo texto). La seguridad de un artículo es la de su oración menos segura.

| Seguridad | menos de 40 | 40 a 49 | 50 a 59 | 60 a 69 | 70 o más |
|---|---|---|---|---|---|
| Artículos | 9 | 12 | 17 | 29 | 37 |
| Parecido con la redacción oficial, media | 40 | 38 | 51 | 60 | 82 |

De los 21 artículos por debajo de 50, casi todos tenían algo mal. Por encima, algunos todavía: «No one can be arbitrarily deprived of his king» tenía 60.

### Cómo se le da el texto a NLLB

Una oración cada vez, porque el modelo aprendió de oraciones sueltas y omite cosas en textos más largos. El navegador encuentra el final de cada oración; `text.js` vuelve a unir lo que corta de más, como después de una coma birmana, una inicial o el número de una sección.

- El número o la letra de una sección, como «3.» o «(b)», se conserva y no se traduce. Si el modelo duda de la oración, hace un segundo intento con el número, y cuenta el resultado más seguro.
- Un título, una fecha o una firma no llevan punto final, y el modelo suele inventarse algo para ellos. Por eso se les añade uno, y una línea en mayúsculas se pasa antes a minúsculas. El título de la Declaración se probó en 55 idiomas: salió bien o casi bien en 45 en lugar de 35, y en 13 en lugar de 4 de los 18 que lo escriben en mayúsculas.
- Las cifras de otras escrituras se dan como 0 a 9.
- Cuando el modelo se repite, se detiene.

TranslateGemma traduce grupos de oraciones de hasta unos 600 tokens, tal como están. Una parte que falla dos veces se deja en el resultado, marcada como «sin traducir».

## Modelos

| Modelo | Idiomas | Descarga | Funciona en | Licencia |
|---|---|---|---|---|
| `Xenova/nllb-200-distilled-600M` (predeterminado) | unos 200 | unos 912 MB (8 bits) | WASM, cualquier navegador actual | CC-BY-NC-4.0, solo uso no comercial |
| `onnx-community/translategemma-text-4b-it-ONNX` | 55 variantes de idioma | unos 3,1 GB (4 bits) | solo WebGPU | Gemma Terms of Use |

El modelo se elige en «Más opciones», en la pantalla de revisión. Ambos se descargan una vez de Hugging Face y se guardan en la caché del navegador. Si la descarga falla, la pantalla de revisión lo dice y ofrece volver a intentarlo. Si un archivo guardado está dañado, solo se borran los archivos de este modelo; las demás herramientas conservan sus modelos en la misma caché.

La traducción automática omite frases, invierte negaciones y se equivoca en nombres y números, más a menudo en idiomas con pocos datos de entrenamiento. No te apoyes en ella como prueba sin un traductor humano.

El idioma de destino predeterminado es el español (en el ejemplo paso a paso es el inglés, porque sus traducciones grabadas son a ese idioma).

## El ejemplo

`../learn/?translate` recorre una ley paso a paso: la Ley del Servicio Militar Popular de Myanmar, del 4 de noviembre de 2010. Los militares empezaron a reclutar con ella en febrero de 2024 ([ONU](https://news.un.org/en/story/2024/02/1146802), [PBS](https://www.pbs.org/newshour/world/myanmar-says-newly-activated-conscription-law-will-draft-5000-people-a-month-some-think-of-fleeing)). Primero, el ejemplo prueba la herramienta en birmano con un texto cuya redacción en inglés se conoce.

| Archivo en `samples/` | Qué es |
|---|---|
| `military-service-law-2010.docx` | El comienzo, partes de las secciones 1 a 4 y 24, y la firma de la ley en birmano. «…» marca donde se ha omitido algo. De la [Wikipedia en birmano](https://my.wikipedia.org/?curid=47710), versión del 1 de noviembre de 2023, CC BY-SA 4.0, abreviado y guardado como documento de Word. |
| `udhr.json` | Artículos 5, 9, 13, 17 y 20 de la Declaración Universal de Derechos Humanos en 160 idiomas. Los textos son los de la [Oficina de Derechos Humanos de la ONU](https://www.ohchr.org/en/human-rights/universal-declaration/universal-declaration-human-rights/about-universal-declaration-human-rights-translation-project), que no garantiza todas las traducciones, tomados de la [colección del Consorcio Unicode](https://github.com/unicode-org/udhr). |
| `recorded.json` | Lo que esta herramienta y NLLB escribieron para los dos textos, sin cambios, con la seguridad del modelo. |

El modelo pesa 900 MB, así que el ejemplo no lo descarga. Con `?learn`, `replay.js` ocupa el lugar de `worker.js` y envía las oraciones grabadas, más rápido de lo que las escribió el modelo (tardó un minuto con los artículos y tres con la ley). El ejemplo guarda sus ajustes aparte de los de la persona y los borra cada vez.

Lo que sale: de las 8 oraciones de la Declaración, 3 están por debajo de 50, y 2 de ellas dicen algo distinto del original. De las 20 oraciones de la ley, 8 están por debajo de 50. El número y la fecha de la ley se convierten en una oración sobre la India y otra sobre la Biblia, y el título de un capítulo se vuelve un versículo bíblico. Las edades y los años de las secciones están bien. El modelo escribe «civil service» en lugar de servicio militar en el título y en otras cuatro oraciones. Está lo bastante seguro de la mayoría como para que nada te avise, hasta que se pone el término en «Nombres y términos». La primera línea, «Unión de Myanmar», se convierte en «The Federal Republic of Myanmar» con 51 sobre 100. Nada lo marca, así que el ejemplo lo señala como algo que solo notaría alguien que hable el idioma.

Lo que no se sabe: la traducción de las secciones se comparó con informaciones en inglés sobre la ley ([resumen](https://en.wikipedia.org/wiki/People%27s_Military_Service_Law)), pero no la ha revisado nadie que lea birmano. El final del título del capítulo queda abierto, igual que el rango y el cargo bajo la firma.

## Privacidad

- El texto y los documentos se quedan en el navegador.
- La página se conecta con jsDelivr (transformers.js 4.3.2, pdf.js 6.2.108, mammoth 1.12.1, todas con versión exacta) y Hugging Face (pesos de los modelos).
- El historial de traducciones está **desactivado** de forma predeterminada. Cuando la persona lo activa, las traducciones se guardan sin cifrar en el `localStorage` del navegador (clave `hrc_translate_history`, las últimas 50). Al desactivarlo, o con «Borrar historial», se eliminan. El modelo elegido también se recuerda.

## Archivos

- `index.html`: las tres pantallas. Los estilos vienen de `../shared/toolkit.css` más `styles.css`.
- `app.js`: lectura de archivos, detección de escritura, pantallas, lo que tiene de raro cada oración e historial.
- `text.js`: oraciones, números y títulos, para la página y el worker.
- `worker.js`: carga el modelo con transformers.js y traduce por partes.
- `replay.js`: sustituye a `worker.js` en el ejemplo paso a paso.
- `languages.json`, `gemma-languages.json`: códigos de idioma de cada modelo.
- `samples/`: ver arriba.

## Ejecutar en local

El worker es un módulo ES, así que la página debe servirse por HTTP. Desde la raíz del repositorio:

```bash
python3 -m http.server 8000
```

Después abre http://localhost:8000/translate/.

## Limitaciones conocidas

- La nota de pocos recursos usa una división aproximada: los idiomas de NLLB fuera de unos 40 bien dotados de datos, y una docena de idiomas de TranslateGemma, se consideran de pocos recursos.
- Los PDF de varias columnas salen en el orden de lectura de pdf.js, que puede mezclar las columnas.
- La detección de idioma solo mira la escritura, no el idioma.

## Licencia

El código de esta carpeta tiene licencia MIT. Los modelos conservan sus propias licencias, indicadas arriba.

## Con el resto del kit

Una traducción se puede corregir directamente y marcar como revisada por alguien que habla el idioma; la descarga en paralelo dice ambas cosas. Nombres y términos: no se le puede pedir al modelo que siga un glosario, así que la herramienta busca cada término después y dice cuáles faltan. La coincidencia es de texto literal, así que una forma flexionada cuenta como ausente. La lista se guarda en el [expediente](../case/README.md) abierto o, si no, hasta que se cierra la pestaña.
