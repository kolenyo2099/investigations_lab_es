# Paquetes front-end alojados localmente

La aplicación ya no descarga de CDN los paquetes críticos de JavaScript y CSS. Los siguientes recursos están incluidos en `assets/vendor/` para que las herramientas de dibujo y las funciones de mapa sigan funcionando aunque se bloqueen los CDN externos.

| Biblioteca | Ruta local | URL de descarga original |
| --- | --- | --- |
| Leaflet 1.9.4 (CSS/JS) | `assets/vendor/leaflet/leaflet.css`, `assets/vendor/leaflet/leaflet.js` | https://unpkg.com/leaflet@1.9.4/dist/ |
| Iconos de marcadores y controles de Leaflet | Incrustados como URI de datos base64 en `assets/vendor/leaflet/leaflet.css`, `assets/vendor/leaflet/leaflet.js` y `assets/js/icons.js` | https://unpkg.com/leaflet@1.9.4/dist/images/ |
| Leaflet Rotate 0.2.8 | `assets/vendor/leaflet-rotate/leaflet-rotate-src.js` | https://unpkg.com/leaflet-rotate@0.2.8/dist/ |
| Leaflet Geoman Free 2.14.2 | `assets/vendor/leaflet-geoman/leaflet-geoman.css`, `assets/vendor/leaflet-geoman/leaflet-geoman.min.js` | https://unpkg.com/@geoman-io/leaflet-geoman-free@2.14.2/dist/ |
| Turf.js 6.x | `assets/vendor/turf/turf.min.js` | https://unpkg.com/@turf/turf@6/ |
| Leaflet Control Geocoder | `assets/vendor/leaflet-control-geocoder/Control.Geocoder.css`, `assets/vendor/leaflet-control-geocoder/Control.Geocoder.js` | https://unpkg.com/leaflet-control-geocoder/dist/ |
| Leaflet MarkerCluster 1.5.3 | `assets/vendor/leaflet-markercluster/*` | https://unpkg.com/leaflet.markercluster@1.5.3/dist/ |
| MapLibre GL JS 6.17.0 (BSD-3-Clause) | `assets/vendor/maplibre-gl/maplibre-gl.mjs`, `maplibre-gl-worker.mjs`, `maplibre-gl.css`, `LICENSE.txt` | https://cdn.jsdelivr.net/npm/maplibre-gl@6.17.0/dist/ |
| Konva 9.x | `assets/vendor/konva/konva.min.js` | https://unpkg.com/konva@9/ |
| OpenCV.js 4.10.0 (Apache-2.0), SHA-256 `e9aa9515…ea724` | `assets/vendor/opencv/opencv.js`, `LICENSE` | https://docs.opencv.org/4.10.0/opencv.js |
| SunCalc 1.9.0 (BSD-2-Clause) | `assets/vendor/suncalc/suncalc.js`, `LICENSE` | https://unpkg.com/suncalc@1.9.0/suncalc.js |

MapLibre GL es un módulo ES que se importa de su copia local solo al abrir la vista 3D; inicia su worker desde `maplibre-gl-worker.mjs`, en la misma carpeta. OpenCV.js (10 MB, con WebAssembly incrustado) lo carga solo `assets/js/stitch-worker.js`, cuando alguien une fotos. Ningún script se carga de un servidor de terceros.

## Datos abiertos que usa Línea de visión

| Datos | Servidor | Notas |
| --- | --- | --- |
| Terreno (terrain-RGB, codificación terrarium, WebP de 512 px) | `https://tiles.mapterhorn.com/{z}/{x}/{y}.webp` | Sin clave, CORS abierto. Se usa en zoom 12 para el terreno 3D y el perfil. Atribución: Mapterhorn. Alternativa si desaparece: AWS Terrain Tiles, `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png` (misma codificación, 256 px). |
| Edificios (esquema OpenMapTiles, capa `building`, `render_height`) | `https://tiles.openfreemap.org/planet` | Sin clave, CORS abierto. Atribución: OpenFreeMap, colaboradores de OpenStreetMap. |
| Relieve sombreado en el mapa 2D | `server.arcgisonline.com` World_Hillshade | Sin clave, el mismo host que las imágenes satelitales. |

## Gráficos de los marcadores

El marcador azul por defecto de Leaflet, su variante de alta densidad, el sprite de sombra y los iconos del control de capas se guardan en línea como URI de datos base64, así no hay que versionar PNG binarios en el repositorio. Las marcas de colores propias de los modos Lugares y Línea de visión están en `assets/js/icons.js`, que ofrece funciones para crear instancias de `L.icon` totalmente locales, sin pedir recursos externos.
