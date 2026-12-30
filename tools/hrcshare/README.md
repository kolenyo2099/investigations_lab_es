# Transferencia de archivos (HRC Share)

Envía un archivo directamente de un navegador a otro mediante WebRTC. Las dos personas intercambian a mano un código de invitación y un código de respuesta, así que no hay servidor de señalización, ni repetidor, ni cuenta. Se abre con una contraseña, para que personas desconocidas no puedan usarlo en nombre del Lab.

## La contraseña

- La parte que conecta dos navegadores no está en este repositorio en forma legible. Está cifrada en `locked.json`, y la contraseña la descifra en el navegador de quien visita la página (AES-GCM; la clave se deriva de la contraseña con PBKDF2 y 1 000 000 de rondas de SHA-256). Ningún servidor comprueba la contraseña, y la página no tiene ninguna comprobación que se pueda saltar. `lock.js` describe el archivo.
- Cualquiera puede descargar `locked.json` y probar contraseñas, así que tienen que ser largas. `passwords.html` propone seis palabras al azar (en inglés), unos 61 bits.
- Las dos personas necesitan una contraseña. Los códigos de invitación y de respuesta se sellan con un secreto que cambia en cada `locked.json`. Las páginas abiertas con un archivo anterior, y las versiones anteriores de esta herramienta, no pueden leerlos.
- Nadie registra quién la usa, y una contraseña se puede pasar a otras personas.

### Cambiar las contraseñas

Abre `passwords.html` de esta carpeta en el sitio, escribe una contraseña que funcione, añade o elimina contraseñas, guarda `locked.json` y súbelo a esta carpeta en GitHub. La página enlaza al lugar correcto. Las contraseñas eliminadas dejan de funcionar cuando el archivo está publicado. No hace falta que nadie conozca las que se conservan: cada una tiene su propio par de claves, y el archivo nuevo se escribe para su mitad pública.

### Cambiar la parte cifrada

Una vez abierto, HRC Share la muestra en «Cómo funciona», al final del código fuente. Cópiala a un archivo fuera de este repositorio, cámbiala allí y escribe un `locked.json` nuevo para las mismas contraseñas, que no necesitas conocer:

```
node --input-type=module -e "
import { make } from './lock.js'; import { readFileSync as read, writeFileSync as write } from 'node:fs';
const old = JSON.parse(read('locked.json')), code = read('/path/to/connect.js', 'utf8');
write('locked.json', JSON.stringify(await make({ code, old, keep: old.keys }), null, 1) + '\n');"
```

`practice.js` tiene las mismas funciones.

## Con qué se comunica

- **Solo la misma red** (opción predeterminada): con nada fuera de la página. Los navegadores solo ofrecen sus direcciones locales, así que los dos dispositivos deben compartir red o VPN.
- **Entre redes distintas** (en Más opciones): con el servidor STUN público de Google, `stun.l.google.com:19302`, que ve ambas direcciones IP pero nunca el archivo. El botón «Probar esta red» contacta con el mismo servidor.

El modo de red y la verificación que elige quien envía viajan dentro del código de invitación, así que quien recibe los sigue automáticamente. El código de invitación también lleva el nombre y el tamaño del archivo, para que quien recibe los revise antes de aceptar.

## Ejemplo

[Aprender paso a paso](../learn/README.md) está abierto a todo el mundo. Envía la foto del hospital de Chernihiv de [Standpoint](../standpoint/README.md) a una segunda copia de esta página en la misma ventana del navegador, que hace el papel de colega, y recibe de vuelta un proyecto terminado de Standpoint. Los archivos, los dígitos y la huella son reales; la conexión no: `practice.js` ocupa el lugar de la parte cifrada y pasa todo dentro del navegador. No puede llegar a otro dispositivo, así que no sirve para saltarse la contraseña.

## Modelo de amenazas, en resumen

- El contenido de los archivos va cifrado en tránsito con WebRTC (DTLS) y nunca se almacena en un servidor.
- Los códigos son la base de la confianza. Alguien que tenga una contraseña y pueda alterar los dos códigos puede colocarse en medio. La opción de comparar un código de verificación muestra a las dos personas seis dígitos una vez conectadas. Cada lado añade un número aleatorio, y quien recibe tiene que comprometerse con el suyo antes de ver el de quien envía, así que alguien en medio tiene una posibilidad entre un millón. Solo sirve si comparan los dígitos por un canal que quien ataca no pueda modificar. No se envía ni se acepta nada antes de que ambas partes los confirmen.
- Es privado, no anónimo: cada parte conoce la dirección IP de la otra. Recomienda OnionShare a quien necesite ocultar su ubicación.
- El archivo recibido es un archivo normal, sin cifrar.

## Límites

- Un archivo, un destinatario, sin reanudación y sin repetidor TURN, así que algunas redes estrictas no pueden conectarse.
- Chrome y Edge escriben el archivo entrante directamente en el disco (File System Access API). Firefox y Safari mantienen todo el archivo en la memoria, y con archivos de más de unos 500 MB la pestaña puede bloquearse; la página avisa antes de aceptar.

## Publicación

Sirve cualquier alojamiento estático. WebRTC, el bloqueo y el selector para guardar necesitan HTTPS o `localhost`. No hacen falta cabeceras COOP/COEP.

## Con el resto del kit

Un caso sellado se puede enviar desde el [expediente](../case/README.md) directamente a esta herramienta. Espera hasta que se escriba la contraseña. Una transferencia que se interrumpe empieza de nuevo desde el principio; no se reanuda.

## Pruebas

`node --test tests/lock.test.mjs` prueba el bloqueo y `node tests/share.e2e.cjs` las páginas en Chrome, con contraseñas propias. `CONNECT=<file>` prueba además la parte real, entre dos navegadores.
