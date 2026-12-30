# Lector de texto

Lee texto impreso en fotos, capturas de pantalla y PDF escaneados, junto a la imagen, para que una persona pueda revisarlo y corregirlo. Después el texto puede pasar al Traductor, a B-RAG o a un caso.

Ejecuta [Tesseract](https://github.com/tesseract-ocr/tesseract) (Apache-2.0) mediante [tesseract.js](https://github.com/naptha/tesseract.js) 6.0.1 en el navegador. La página descarga desde jsDelivr el lector (unos 4 MB) y un archivo por idioma (de 1 a 13 MB aproximadamente, una sola vez). Los PDF se dibujan con PDF.js. Los archivos nunca se suben y no se conserva nada al cerrar la pestaña. El idioma del texto que viene elegido es el español; el ejemplo lo cambia a inglés, porque la carta está en inglés.

Texto e imagen van juntos: una franja sobre el texto muestra la línea de la imagen donde está el cursor, un clic en una palabra de la imagen la encuentra en el texto, y «Siguiente palabra marcada» lleva de una palabra dudosa a la siguiente. Se pueden leer varias partes de una página, una tras otra, y añadirlas al mismo texto, también desde la imagen girada.

Si el lector duda de más de una cuarta parte de las palabras, la herramienta lee también una copia limpiada (con el grano suavizado y el fondo igualado) y, si la imagen es pequeña, otra al doble de tamaño. Se queda con la lectura con más palabras seguras y menos dudosas, y lo indica. En la segunda página del ejemplo, la proporción de palabras correctas subió del 64 % al 84 %, y en seis capturas pequeñas del kit el número de palabras de las que el lector estaba seguro pasó de unas 400 a unas 1200. Cuesta tiempo, pero solo cuando la primera lectura es mala.

Límites: solo texto impreso; el texto borroso, curvo, inclinado o decorativo sale mal o no sale; las columnas y tablas pueden leerse en el orden equivocado; el lector puede estar seguro y equivocarse. Las palabras por debajo de 70 sobre 100 en su propia escala de confianza se marcan en la imagen. Es una pista de dónde mirar primero, no una medida de precisión.

## El ejemplo

`learn/?ocr` recorre la herramienta con un documento real: la carta que John J. Muccio, embajador de Estados Unidos en Corea, escribió a Dean Rusk, del Departamento de Estado, el 26 de julio de 1950. Informa de lo que funcionarios estadounidenses y coreanos habían decidido la tarde anterior sobre los refugiados que se acerquen a las líneas estadounidenses. The Associated Press [informó sobre ella en 2006](https://www.post-gazette.com/news/nation/2006/05/30/u-s-policy-condoned-shootings/stories/200605300135), después de que el historiador Sahr Conway-Lanz la encontrara en los Archivos Nacionales.

| Archivo en `samples/` | Qué es |
| --- | --- |
| `letter-1950-page-1.png`, `letter-1950-page-2.png` | Las dos páginas, de Wikimedia Commons: [página 1](https://commons.wikimedia.org/wiki/File:No_Gun_Ri_06a_-_Muccio_letter_26_July_-_Decision_to_shoot_refugees.png), [página 2](https://commons.wikimedia.org/wiki/File:No_Gun_Ri_06b_-_Muccio_letter_26_July_-_Decision_to_shoot_refugees.png). Autor: Embajada de Estados Unidos en Corea del Sur. Dominio público, por ser obra del gobierno estadounidense. Reducidas a 1920 píxeles de ancho y cuatro tonos de gris. No se cambió nada más. |
| `letter-1950-read.json` | Lo que la propia herramienta leyó en los cuatro recuadros del ejemplo, sin cambios (salvo el nombre del idioma, en español). Solo lo reciben quienes saltan a una parte posterior. Los demás ven cómo ocurre la lectura. |

Lo que sale: 269 palabras en la primera página, 49 de ellas marcadas como dudosas. Bajo los sellos, el lector escribe «dhan@il» por «warning» y «Hired» por «fired». También escribe «agerts» por «agents» y está seguro 91 sobre 100, así que nada marca ese error. El número de expediente en el borde, 795.00/7-2650, sale como «795 . 06 / 7 - 25». En la segunda página, la hora del toque de queda, 9 p.m., se convierte en «¢».

Lo que no se sabe: un sello tapa la palabra entre «Director» y «National Police», así que se escribe [of]. Las últimas cifras del número de expediente están casi negras. Se leen como 2650 porque el Departamento de Estado ponía la fecha detrás de la barra (7-26-50), como en [795.00/6–2650](https://history.state.gov/historicaldocuments/frus1950v07/d87) para un telegrama del 26 de junio de 1950. Las anotaciones a mano no se leen en absoluto. La carta dice lo que se decidió. Lo que ocurrió después hay que demostrarlo con otras fuentes.
