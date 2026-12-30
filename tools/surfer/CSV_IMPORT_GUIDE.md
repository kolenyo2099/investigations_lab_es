# Importar un CSV en Schuim Surfer

Surfer lee cualquier archivo CSV con una publicación por fila, así que puedes usar datos de herramientas distintas de Zeeschuimer, como la API de investigación de una plataforma, un rastreador o una hoja de cálculo que hayas preparado a mano. El archivo se lee en tu navegador y nunca se sube a ningún sitio.

## Preparar el archivo

La primera fila debe contener los nombres de las columnas. Las comas separan las columnas, y un valor que contenga una coma o un salto de línea debe ir entre comillas dobles, como hacen los programas de hojas de cálculo al guardar un CSV.

Se necesitan cuatro campos: el nombre de usuario del autor, el ID de la publicación, la hora de la publicación y el texto. Un número para cada cuenta, el ID del autor, es mejor que el nombre de usuario si tus datos lo tienen, porque la gente cambia de nombre. Si falta, Surfer usa el nombre de usuario.

Estos campos son opcionales y amplían lo que Surfer puede mostrar: los enlaces de la publicación, los «me gusta», los comentarios, las veces compartida o retuits, las vistas, los hashtags, las menciones, el número de seguidores, el estado de verificación, la ubicación y un enlace a la publicación original. Los hashtags y las menciones pueden ir en una sola columna separados por comas o espacios, con o sin # y @. Si no hay esa columna, Surfer los lee del texto. El estado de verificación admite yes/no, true/false o 1/0.

**Conserva la hora completa.** Surfer compara las publicaciones por minuto o segundo, así que una columna solo con la fecha no sirve para eso. Los programas de hojas de cálculo además acortan los números largos: si los ID de publicación, los ID de autor o las horas Unix aparecen como `1.77E+09`, da a esas columnas formato de texto y vuelve a exportar. Surfer ignora esas horas, y en el caso de esos ID de autor recurre al nombre de usuario.

## Importar

1. Suelta el CSV en la primera pantalla o elígelo con «Elegir un archivo».
2. Un cuadro muestra las primeras filas del archivo y la deducción de Surfer para cada campo, basada en nombres de columna habituales como `created_at`, `screen_name` o `full_text`. Corrige lo que esté mal. Los botones de «Volver a deducir para» repiten la deducción con los nombres de columna típicos de las exportaciones de X/Twitter, Instagram o TikTok.
3. Elige el formato de fecha que usa la columna de la hora: ISO 8601 (`2024-03-15T10:30:00Z`), segundos Unix, milisegundos Unix, de EE. UU. (`MM/DD/AAAA HH:mm:ss`) o europeo (`DD/MM/AAAA HH:mm:ss`). Las horas sin zona horaria se leen como UTC.
4. Elige «Leer el archivo». Surfer convierte las filas y pasa a la pantalla de revisión, que dice cuántas publicaciones tienen hora, contienen un enlace o son republicaciones.

## Qué puede y qué no puede mostrar un CSV

Para la comprobación de enlaces compartidos, Surfer necesita las direcciones completas. Si el archivo tiene una columna con ellas, elígela en «Enlaces de la publicación»; varios enlaces en una celda se separan con un espacio, una coma o un punto y coma. Si no hay esa columna, los enlaces se toman del texto. Los enlaces acortados no sirven aquí: X/Twitter da a cada cuenta su propio enlace t.co, incluso para la misma página. La columna «URL de la publicación» solo se usa para enlazar con la publicación original. Un CSV no tiene campo para retuits ni citas, así que la comprobación de cuentas que republican lo mismo solo se aplica cuando el texto empieza por «RT @nombre:»; para lo demás, usa una exportación de Zeeschuimer de X/Twitter. Las fechas de creación de las cuentas tampoco se importan desde un CSV.

Las filas que no se pueden convertir se omiten y se cuentan en la consola del navegador. Las filas repetidas se omiten y se cuentan en la pantalla de revisión. Las filas cuya hora no se puede leer se quedan en los datos, pero quedan fuera de la cronología y de las comprobaciones de tiempo, y la pantalla de revisión dice cuántas son.

## Limitaciones

El lector de CSV separa las filas por los saltos de línea antes de tratar las comillas, así que un valor entre comillas que contenga un salto de línea puede partir una publicación en dos. Si tus textos tienen saltos de línea, sustitúyelos por espacios antes de exportar. Los archivos CSV muy grandes se leen en la propia página y no en el proceso en segundo plano que se usa para las exportaciones de Zeeschuimer, así que la página puede detenerse un momento mientras se convierte un CSV de decenas de miles de filas.
