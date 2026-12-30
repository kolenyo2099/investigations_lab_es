# Investigations Lab Kit

Hojas de trabajo y herramientas abiertas fruto de diez años (2016–2026) del [Human Rights Center Investigations Lab](https://humanrights.berkeley.edu/investigations-lab/) de UC Berkeley, para quien quiera crear un laboratorio, dirigir uno o enseñar y estudiar este trabajo.

El kit sigue las etapas de una investigación (Enfocar, Encontrar, Preservar, Verificar, Analizar, Proteger), y cada etapa reúne las hojas de trabajo que usamos para enseñar el método y las herramientas que creamos para facilitar el trabajo.

## Cómo ejecutarlo

Es un sitio estático que no necesita compilación. Sirve la carpeta por HTTP (la página lee `content.json`, que los navegadores no cargan desde `file://`):

```sh
python3 -m http.server 8765
```

Después abre http://localhost:8765. También sirve cualquier alojamiento estático, incluido GitHub Pages.

## Qué hay aquí

| Ruta | Qué es |
| --- | --- |
| `index.html`, `style.css`, `app.js` | La página principal. `app.js` genera todo a partir de `content.json`. |
| `content.json` | La lista única de etapas, hojas de trabajo, herramientas e investigaciones. |
| `sheets/` | Las hojas de trabajo, como documentos Word y como páginas web generadas a partir de ellos. Después de cambiar un `.docx` o la entrada de una hoja, ejecuta `python3 sheets/build.py` (requiere [pandoc](https://pandoc.org)). |
| `tools/` | Las herramientas del navegador. Cada carpeta es autónoma y se abre por sí sola. `tools/index.html` (con `app.js`, `style.css` e `images/`) es el portal de la caja de herramientas, una sola página que enumera todas las herramientas del navegador; se copia desde el repositorio de la caja de herramientas con su `deploy/sync-to-kit.sh`. |

Las extensiones de Chrome y las aplicaciones de escritorio (Sidekick, Canary, Save to Sheets, HRC Archiver) están en sus propios repositorios. La página enlaza a ellos.

## Aprender una herramienta paso a paso

`tools/learn/` guía por una herramienta con un ejemplo real, paso a paso, dentro de la propia herramienta: un anillo amarillo muestra qué presionar, un texto breve explica por qué, y cada persona hace cada paso, deja que se haga por ella o mira. Cada herramienta con ejemplo tiene un enlace a él en la página principal, en la página de la caja de herramientas y en la parte superior de la herramienta. Cómo agregar uno se explica en [`tools/learn/README.md`](tools/learn/README.md).

## El expediente

`tools/case/` y `tools/shared/` conectan las herramientas entre sí. Una franja en la parte superior de cada herramienta tiene un botón *Guardar en el caso*; lo que se guarda va a un solo registro, cifrado con una frase de contraseña y conservado en el navegador, y vuelve como una lista de hallazgos, las fuentes, una cronología, un mapa y un informe. Cada hallazgo llega como pista y pasa a *verificado* solo cuando una persona escribe cómo lo comprobó. `tools/case/README.md` explica contra qué protege el cifrado y contra qué no.

Una herramienta participa definiendo `window.kitCase`; el comentario al principio de `tools/shared/case-bar.js` tiene los detalles. Las pruebas están en `tools/shared/tests/`.

El caso vive en el almacenamiento del navegador para la dirección web del sitio, así que cualquier otra cosa servida desde la misma dirección podría acceder a él mientras esté abierto. Para casos reales, publica el kit en una dirección propia.

## Cómo agregar algo

Agrega una entrada a `content.json` y recarga la página. No hace falta cambiar nada más.

- **Etapa:** `id`, `name`, `line` (una frase) y `protocol` (la parte correspondiente del Protocolo de Berkeley, que se muestra en la etapa).
- **Hoja de trabajo:** `id`, `stage`, `title`, `version`, `summary` y `file` (`sheets/<id>.docx`). Opcionalmente, `tools` (los id de las herramientas que la acompañan, enlazadas en ambos sentidos) y `step` (su lugar en el recorrido inicial sugerido). Después ejecuta `python3 sheets/build.py` para generar su página.
- **Herramienta:** `id`, `stage`, `kind` (`browser`, `extension` o `desktop`), `name`, `summary` y al menos uno de `launch` (ruta dentro de `tools/`), `store` (una URL de Chrome Web Store) y `source` (la URL de un repositorio). Opcionalmente, `image` (una captura de pantalla, por lo general `images/tools/<id>.jpg`, 16:10) y `needs` (lo que descarga o requiere).
- **Investigación:** `title`, `url` y `year`.
- **Lectura:** `title`, `by`, `url`, `note`, y `year` si lo tiene. Las lecturas aparecen en Libros y recursos académicos, después del Protocolo de Berkeley.

`stage` es uno de los `id` de `stages`.

## Modelos

Las herramientas del navegador ejecutan sus modelos de aprendizaje automático en tu propio dispositivo. Los archivos que cargas en ellas nunca salen de tu computadora. Los modelos pequeños vienen incluidos. Los más grandes se descargan de Hugging Face la primera vez que los usas y después se toman de la caché del navegador:

- **Jepa! Jepa!** carga SigLIP 2 base (unos 95 MB, más unos 320 MB para buscar por descripción).
- **Censorama** carga unos 260 MB de Hugging Face, fijados por commit: modelos que encuentran personas y juzgan quién parece herido, y SAM 2.1 tiny para los contornos.
- **Lector de texto** carga Tesseract (unos 4 MB) y un archivo por idioma (de 1 a 13 MB) desde jsDelivr.
- **AutoBolt**, **HRC Traducir**, **HRC Transcribir**, **B-RAG**, **EmbedScape** y **Schuim Surfer** obtienen sus modelos de Hugging Face.

## Una nota sobre las herramientas

Son prototipos. Funcionan, pero trátalos como demostraciones de lo que la tecnología actual hace posible y comprueba lo que producen.
