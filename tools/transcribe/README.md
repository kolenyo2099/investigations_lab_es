# HRC Transcribir

Transcribe entrevistas, audiencias y pruebas en video con Whisper de OpenAI, funcionando en el navegador. La grabación se lee en el dispositivo y nunca se envía a ningún sitio. La página se conecta con dos servidores: cdn.jsdelivr.net para la biblioteca de transcripción (transformers.js 4.3.2) y el lector de MP4 (mp4box 0.5.2), y huggingface.co para los pesos del modelo. El navegador guarda ambos en caché tras la primera ejecución, así que las siguientes funcionan sin conexión.

Sustituye a las anteriores `transcriber/` (Whisper tiny/base/small en el hilo principal) y `HRC transcribe v2/`. El selector de modelo de la herramienta antigua está en «Más opciones», en la pantalla «Revisar».

## Uso

Sirve la carpeta `tools` por HTTP y abre `/transcribe/`. Una página `file://` no puede iniciar el worker de módulo.

```
python3 -m http.server 8803 --bind 127.0.0.1
```

El flujo tiene tres pantallas. En **Archivo** sueltas una grabación o abres el ejemplo. **Revisar** muestra la duración, cómo se leerá el archivo, si se usa una GPU y si aún hay que descargar el modelo, y permite elegir el idioma y las marcas de tiempo. **Transcripción** muestra el texto a medida que llega, con marcas de tiempo en las que se puede hacer clic para reproducir la grabación desde ese punto.

El idioma hablado predeterminado es el español. El ejemplo está en inglés, así que al abrirlo la herramienta cambia sola a inglés.

Cuando la transcripción termina, una persona la repasa:

- Las palabras de las que el modelo dudó aparecen marcadas. **Siguiente a revisar** va de una línea con marca a la siguiente y la reproduce. **Reproducir línea** la vuelve a reproducir; **Más lento**, a 0,7 veces la velocidad.
- Un clic en una palabra marcada la selecciona, para teclear directamente la correcta. Todas las líneas se pueden corregir. **La línea está bien** quita las marcas de una línea que no necesita corrección.
- Intro indica que una línea está bien, pasa a la siguiente y la reproduce. Es la forma más rápida de repasar una grabación entera.
- El nombre de quien habla se pone en la línea donde empieza su intervención.

El texto se descarga como TXT, SRT y VTT. Cada archivo empieza con el modelo, la fecha, el idioma, el SHA-256 de la grabación, cuántas líneas ha corregido o confirmado una persona y cuántas conservan palabras de las que el modelo dudó.

## Modelos

| Modelo | Descarga con WebGPU (fp16, q4f16 en turbo) | Descarga en la CPU | Uso |
|---|---|---|---|
| `onnx-community/whisper-large-v3-turbo_timestamped` (predeterminado) | 564 MB | 865 MB | El más preciso en 99 idiomas; para testimonios |
| `onnx-community/whisper-small_timestamped` | 486 MB | 223 MB | Más rápido, más flojo fuera de los idiomas mayoritarios |
| `onnx-community/whisper-base_timestamped` | 146 MB | 72 MB | Equipos con poca memoria |
| `onnx-community/whisper-tiny_timestamped` | 77 MB | 40 MB | Solo borradores aproximados en inglés |

WebGPU se usa solo cuando el adaptador admite `shader-f16`, porque los pesos fp16 y q4f16 lo necesitan. Si no, todo funciona en la CPU mediante WebAssembly, en un solo núcleo. En ese caso el codificador, la parte que escucha, es el de 4 bits, y el decodificador, la parte que escribe, el de 8 bits. Antes ambos eran de 8 bits.

## Cómo se corta la grabación

Whisper oye 30 segundos cada vez. `speechPieces()`, en `audio-extractor.js`, corta la grabación en partes de 12 a 29 segundos, cada vez en los 0,3 segundos más silenciosos, que casi siempre son una pausa. Antes, las partes medían exactamente 30 segundos y se solapaban, así que las palabras se partían en dos y la biblioteca tenía que adivinar cómo encajaban.

A veces Whisper se detiene antes de tiempo u omite una oración, y nada en su texto lo muestra. Por eso la página busca tramos de 4 segundos o más con sonido pero sin palabras, y deja que el modelo vuelva a oír cada uno por separado. Si tampoco sale nada, la transcripción dice «[no se reconocieron palabras]» en ese momento.

Si el modelo entra en un bucle y escribe las mismas palabras una y otra vez, `sure.js` lo detiene y el resto de la parte se vuelve a oír.

## Cuánta seguridad tenía el modelo

Para cada fragmento de una palabra, Whisper elige entre unos 50 000. `sure.js` escucha y anota la probabilidad que el modelo dio a lo que después escribió. La seguridad de una palabra es la de su fragmento menos seguro. Las palabras por debajo de 50 sobre 100 se marcan, y también una línea que repite la anterior, porque un modelo en bucle está seguro de sí mismo.

La prueba: cinco grabaciones de uno a dos minutos, comparadas con la redacción correcta, en un navegador en la CPU. La tabla da las palabras erróneas por cada 100. Cuentan también las omitidas y las inventadas, así que puede superar 100.

| Grabación | tiny | base | small | large-v3-turbo |
|---|---|---|---|---|
| Inglés, el discurso del ejemplo | 9 | 6 | 4 | 2 |
| El mismo discurso con otras tres voces de fondo | 44 | 13 | 6 | 5 |
| Ucraniano, frases leídas en voz alta | 79 | 53 | 30 | 15 |
| Árabe, frases leídas en voz alta | 68 | 51 | 33 | 18 |
| Suajili, frases leídas en voz alta, algunas muy bajas | 105 | 97 | 71 | 32 |
| Palabras marcadas que estaban mal, de 100 | 83 | 76 | 69 | 67 |
| Líneas con una palabra mal que tenían marca, de 100 | 95 | 97 | 85 | 63 |

Así, las marcas encuentran la mayoría de los errores de los modelos pequeños. El modelo predeterminado comete menos, pero más de ellos no llevan marca: 15 de sus 41 líneas con una palabra mal. Por eso la página dice que el modelo también puede estar seguro y equivocarse. Antes de los cambios en el corte y en el codificador, el modelo más pequeño fallaba 122 de las 181 palabras del discurso; ahora, 16.

Las frases en ucraniano, árabe y suajili son de [FLEURS](https://huggingface.co/datasets/google/fleurs), CC BY 4.0. No forman parte del kit.

## Cómo evita el texto inventado

Whisper escribe frases fluidas sobre el silencio. Antes de cortar en partes un tramo de dos minutos, `gateSilence()`, en `audio-extractor.js`, mide la energía en ventanas de 30 ms, fija un umbral a partir del ruido de fondo de ese tramo (al menos -50 dBFS, 10 dB por encima de la décima parte más silenciosa y no más de 20 dB por debajo de la décima parte más fuerte) y conserva solo las partes más fuertes, con un margen de 0,3 s y unidas si las separa menos de 1 s. Las marcas de tiempo se trasladan a la grabación original. Puedes desactivarlo en «Más opciones».

El habla en voz baja no es silencio, por ejemplo cuando alguien está lejos del micrófono. El nivel del habla sube y baja en casi cada segundo; el del ruido constante, no. Por eso las partes por debajo de -50 dBFS se examinan otra vez, segundo a segundo, y se conservan cuando la mayoría de los segundos hace eso, hasta -66 dBFS. Antes se cortaban como silencio: 56 de 128 segundos de una grabación de prueba en suajili con tres pasajes muy bajos, y 82 de 84 segundos del discurso del ejemplo cuando se bajó 35 dB. Ahora son 8 y 5 segundos, que son pausas.

Es un filtro de energía, no un detector de voz entrenado, así que la música, los generadores, el ruido de multitud o los sonidos bajos intermitentes, como pasos, lo atraviesan y aún pueden producir texto inventado. En una prueba con 50 segundos de sonidos de fondo suaves entre dos pasajes hablados, el modelo más pequeño escribió allí «Oh» y «Hmm», y Whisper small «Thank you for watching!». Todas esas líneas quedaron marcadas, porque el modelo dudaba o se repetía. Toda exportación empieza con «Transcripción automática: coteja las citas con el audio.»

## El ejemplo

`../learn/?transcribe` recorre un discurso paso a paso. Una persona del Parlamento Europeo habla durante 84 segundos, en inglés, en el debate sobre la represión de las protestas en Irán, el 18 de diciembre de 2019. El modelo más pequeño escribe un borrador. La persona escucha donde el modelo dudó, usa el modelo predeterminado, corrige lo que queda, nombra a quienes hablan y guarda el resultado.

| Archivo en `samples/` | Qué es |
|---|---|
| `speech-2019-12-18.m4a` | El discurso entero y, antes, la presidencia que da la palabra. © Unión Europea, 2019, fuente: Parlamento Europeo. De la colección [VoxPopuli](https://huggingface.co/datasets/facebook/voxpopuli), CC0, donde está cortado en seis partes (`20191218-0900-PLENARY-en_20191218-20:59:25`, 0 a 5). Se unieron y se guardaron como M4A (AAC, 64 kbit/s). |
| `recorded.json` | Lo que esta herramienta escribió para el discurso con el modelo más pequeño y con el predeterminado, sin cambios, con la seguridad del modelo en cada palabra. |

El modelo más pequeño, de 40 MB, se descarga y funciona en el ejemplo. Si no se carga, el texto grabado ocupa su lugar y el ejemplo lo dice. El predeterminado serían 865 MB, así que con `?learn` la herramienta usa el texto grabado para esa grabación. El modelo necesitó 8 minutos para ella en un núcleo. Con `?learn` la herramienta siempre usa la CPU, para que todas las personas vean el mismo texto.

Lo que sale. El modelo más pequeño falla 16 de 181 palabras: «Mr. International» en lugar de «Mr President, Amnesty International», «to host him» en lugar de «to oust him», «Nazanens Agari Rakhlif on Trump-Tapcharges» en lugar de «Nazanin Zaghari-Ratcliffe on trumped-up charges». Marca estas. No marca «dissent in opposition» en lugar de «dissent and opposition», porque estaba seguro. El modelo predeterminado falla 4 de 181. Omite «Mr President» y un «the», y escribe «Zagarai Ratcliffe», las únicas palabras que marca.

La persona que habla dice que murieron más de 300 personas y que hubo más de 7000 detenidas. [Amnistía Internacional](https://www.amnesty.org/en/latest/news/2019/12/iran-thousands-arbitrarily-detained-and-at-risk-of-torture-in-chilling-post-protest-crackdown/) contó al menos 304 muertes hasta el 16 de diciembre de 2019; la [Oficina de Derechos Humanos de la ONU](https://news.un.org/en/story/2019/12/1052911), al menos 7000 detenciones hasta el 6 de diciembre.

Lo que no se sabe: el nombre completo de quien habla. La presidencia dice «Mrs Ward», y la colección solo tiene un número para esa persona. La redacción con la que se compara es la de la colección, con dos cambios: se añadieron las palabras de la presidencia, y «over 7 activists» pasó a «over 7,000», que es lo que oyeron los cuatro modelos. No se comparó con el acta oficial de la sesión.

## Memoria y archivos largos

- Los archivos MP4, M4A y MOV se separan con mp4box.js y se decodifican con WebCodecs de dos en dos minutos, así que el audio decodificado nunca está entero en memoria. La pista de audio codificada sí se lee entera, unas decenas de MB por hora.
- Todo lo demás, y los MP4 en navegadores sin WebCodecs, se decodifica entero con `decodeAudioData`. Eso ocupa el archivo más unos 230 MB por hora de audio. La pantalla «Revisar» estima la memoria necesaria y avisa a partir de una hora o 1,5 GB. Para transcribir un WAV o MP3 largo, conviértelo antes, por ejemplo `ffmpeg -i in.wav -c:a aac -b:a 64k out.m4a`.
- Si la lectura por partes falla, la herramienta pasa a decodificar el archivo entero y lo dice en el resultado.

## Limitaciones

- transformers.js no detecta el idioma hablado, así que hay que elegirlo. El predeterminado es el español, y lo dicho en otro idioma dejando el español sale ininteligible o traducido aproximadamente.
- No identifica a quienes hablan. Una persona puede poner los nombres.
- La velocidad varía mucho. Con una GPU rápida el modelo predeterminado va más rápido que el tiempo real; en la CPU tarda de cuatro a seis veces la duración de la grabación.
- La seguridad del modelo se conoce con las marcas de tiempo por frase, las predeterminadas, no con las marcas por palabra.

## Archivos

- `index.html`: la página. Usa `../shared/toolkit.css` para el aspecto.
- `transcriber-worker.js`: carga transformers.js y ejecuta Whisper en un worker de módulo.
- `sure.js`: cuánta seguridad tenía el modelo en cada palabra y dónde están las palabras en las líneas. También detiene los bucles.
- `audio-extractor.js`: decodificación por partes y entera, el filtro de silencios y el corte en las pausas.
- `audio-extractor.test.mjs`, `sure.test.mjs`: pruebas del filtro de silencios, el corte y la seguridad. Ejecútalas con `node audio-extractor.test.mjs` y `node sure.test.mjs`.
- `samples/`: el ejemplo, ver arriba.
- `sample.m4a`: el ejemplo anterior, una voz sintética de 18 segundos. La página ya no lo usa.

## Con el resto del kit

La transcripción entera, líneas sueltas o una cita seleccionada se pueden guardar en el [expediente](../case/README.md) del kit, con el momento de la grabación, el nombre de quien habla y si una persona la ha corregido o confirmado. Las correcciones no se conservan al cerrar la pestaña si no las descargas o guardas.
