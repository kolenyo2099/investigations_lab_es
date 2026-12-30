# Aprender paso a paso

`learn/?standpoint` abre la herramienta real dentro de un marco, con una guía al lado que lleva por un ejemplo de principio a fin. Un anillo amarillo muestra qué pulsar y un texto corto dice por qué. Cada persona hace los pasos por sí misma, pide que se los hagan o pulsa «Reproducir» y mira. Mientras la guía avanza, solo reacciona aquello de lo que trata el paso, así que nadie se pierde. Cada parte se puede abrir por separado: `learn/?standpoint#5` empieza por la quinta. `learn/` sin herramienta lista todos los ejemplos.

No hay nada filmado: los pasos usan la herramienta como lo haría una persona, así que lo que muestran es lo que la herramienta hace hoy. Cuando un modelo supondría una descarga grande, el ejemplo trae lo que ese modelo sacó de su material, sin cambios, y el paso lo dice. El material de ejemplo (documentos, grabaciones, datos) y algunas búsquedas siguen en inglés, porque los resultados grabados dependen del texto exacto.

| Archivo | Qué es |
| --- | --- |
| `examples.js` | Las herramientas que tienen un ejemplo. La página del laboratorio, la página de inicio del kit y la franja sobre cada herramienta toman de aquí sus enlaces. |
| `steps/<tool>.js` | Los pasos de un ejemplo. El archivo solo se carga cuando se abre ese ejemplo. |
| `guide.js` | Muestra los pasos, detecta cuándo uno está hecho y mantiene quieto todo lo demás. El comentario del principio describe qué puede contener un paso. |
| `tool.js` | Funciones de ayuda para los pasos: encontrar un botón por su texto, rellenar un campo, dar un archivo a la herramienta, hacer clic y arrastrar. |
| `tests/learn.e2e.cjs` | Recorre un ejemplo en Chrome, en computadora y en teléfono, con clics, toques y escritura reales. |

Un ejemplo que pasa por varias herramientas cambia la página del marco con `page` en un paso, como hace `steps/case.js`. El ejemplo de HRC Share necesita dos personas, así que pone un segundo marco junto al primero y lo usa en lugar de la otra persona.

Lo que guardan los ejemplos va a un caso de práctica. `?learn` da a las herramientas un almacenamiento de casos propio, aparte de los casos de cada persona, y `?learn=2` uno más. `toCase()` en `tool.js` devuelve los pasos con los que termina la mayoría de los ejemplos.

## Añadir un ejemplo

1. Escribe `steps/<tool>.js` y añade una línea a `examples.js`. `<tool>` es la carpeta de la herramienta.
2. Si la herramienta guarda algo en el navegador, tiene que mantener aparte lo del ejemplo. `?learn` en su dirección le indica que se ejecuta aquí.
3. Si los clics sobre un mapa o una imagen tienen que ser exactos, haz que la herramienta entregue lo que los pasos necesitan cuando vea `?learn`, como hacen las últimas líneas de `standpoint/app.js`.
4. Ejecuta la prueba en los dos dispositivos, para cada parte y una vez desde el primer paso hasta el último. Un paso puede depender de cómo dejó la herramienta la parte anterior, y solo la ejecución completa lo muestra:

```sh
cd tools && python3 -m http.server 8790 &
BASE=http://localhost:8790 node learn/tests/learn.e2e.cjs standpoint 1 c        # el ejemplo completo en una computadora, con clics reales
BASE=http://localhost:8790 ONE=1 node learn/tests/learn.e2e.cjs standpoint 5 p  # solo la parte 5, en un teléfono, con toques reales
BASE=http://localhost:8790 node learn/tests/learn.e2e.cjs standpoint 1 c own    # con «Hazlo por mí»
BASE=http://localhost:8790 node learn/tests/learn.e2e.cjs standpoint 1 c odd    # pulsaciones erróneas, volver atrás, reproducir, pausar, saltar, mirar alrededor
```

Lo que hace bueno un ejemplo: material real que se pueda mostrar abiertamente, con su fuente; todo lo que la herramienta puede hacer, desde el primer archivo hasta el resultado guardado; una acción por paso, en una frase sencilla; y la razón de hacerlo en vez de elogios a la herramienta.
