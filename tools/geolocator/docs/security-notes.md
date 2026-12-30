# Notas de seguridad: almacenamiento de credenciales

Esta aplicación funciona **100 % en el cliente** y guarda las credenciales de API que indiques (las de abajo)
en el `localStorage` del navegador, limitado al origen (dominio) donde se aloja. Nunca salen del navegador
salvo en llamadas directas a las API correspondientes.

## Claves guardadas

| Proveedor | Clave(s) de localStorage | Uso |
|----------|---------------------|---------|
| Mapillary | `geolocator_mapillaryToken` | Búsqueda adicional opcional a pie de calle; se envía como cabecera `Authorization`, nunca en la URL |

## Modelo de riesgo
- Cualquiera con **acceso al perfil del navegador** (o a una copia de seguridad) en este origen puede leer
  estos valores en DevTools → Application → Local Storage. Considera que **no son secretos para quien
  controla el perfil**.

## Recomendaciones
- No escribas credenciales en equipos **compartidos o públicos**.
- Usa claves **restringidas por dominio** cuando el proveedor lo permita.
- Para borrar todo: en DevTools → Application → Local Storage, haz clic derecho en el origen y elige Clear.

Las claves antiguas de Google Street View, los tokens de Mapbox y las credenciales OAuth de Mapillary se
eliminan automáticamente al iniciar la aplicación. Google Street View es ahora solo un enlace que abre
Google Maps en una pestaña nueva, así que no hace falta ninguna clave de Google.

La página también guarda `geolocator_seenIntro` para recordar que se ocultó la introducción.

Esto es intencional en una herramienta estática sin servidor; la contrapartida se documenta aquí en lugar de
asumirse en silencio.
