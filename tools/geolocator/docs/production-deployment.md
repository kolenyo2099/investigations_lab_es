# Despliegue en producción

Publica solo un commit de Git limpio y revisado. Desde el directorio del proyecto, ejecuta:

```bash
npm run check
npm run release:check
```

Despliega solo `index.html`, `protractor.png` y `assets/`. Deja fuera `docs/` y `scripts/`. No publiques
archivos comprimidos locales, archivos del editor, scripts de desarrollo ni copias de proyectos. Define
cabeceras de caché largas e inmutables solo para recursos versionados; mantén `index.html` con caché corta o
sin caché para que dirija a los navegadores a las versiones actuales de los recursos.

El documento incluye una CSP de navegador y una política de referente. La capa de alojamiento debe enviar
además estas cabeceras en cada respuesta:

```text
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: geolocation=(), camera=(), microphone=()
Content-Security-Policy: frame-ancestors 'self'; upgrade-insecure-requests
```

Combina las directivas CSP del host con la CSP de `index.html`; no la sustituyas por una política más
estricta sin probar las teselas del mapa, el buscador de lugares (Nominatim), Overpass, la búsqueda e
imágenes de Panoramax, las teselas de terreno y edificios de Línea de visión (Mapterhorn y OpenFreeMap) y
las peticiones opcionales a Mapillary. `frame-ancestors` debe enviarse como cabecera HTTP porque los
navegadores la ignoran en una CSP de metaetiqueta. La página enlaza `../shared/toolkit.css` y las fuentes
compartidas, así que despliégala dentro de la caja de herramientas con la carpeta `shared/` al lado.

La compilación incluida de Turf requiere `unsafe-eval`, y los manejadores en línea de la interfaz requieren
`unsafe-inline`. Elimina esas excepciones solo como parte de una refactorización que sustituya la
compilación de Turf y los manejadores en línea.

Antes de publicar de forma abierta, proporciona una política de privacidad propia del operador y un contacto
de soporte. Debe indicar que las ubicaciones seleccionadas se envían a proveedores de mapas, búsqueda e
imágenes, que esos proveedores reciben la dirección IP de quien usa la página, que las imágenes se quedan en
local salvo que se guarden en un archivo de proyecto, y cómo borrar los tokens guardados localmente.
