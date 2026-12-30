/* ========== MAP SETUP ========== */
const map = L.map('map', {
  center: [19.4326, -99.1332],
  zoom: 13,
  // Added below, after the place search, so the search box sits at the top.
  zoomControl: false,
  scrollWheelZoom: true,
  doubleClickZoom: true,
  boxZoom: true,
  keyboard: true,
  maxZoom: 20,
  minZoom: 2,
  // The view cannot be dragged past the edges of the Mercator world (latitude 85.05). Beyond them
  // there is no map, and notes or shapes dropped there would snap back to the edge on the next
  // redraw. Longitude stays unlimited so the view can still pan across the antimeridian.
  maxBounds: [[-85.0511, -Infinity], [85.0511, Infinity]],
  maxBoundsViscosity: 1,
  rotate: true,
  bearing: 0,
  touchRotate: true,
  rotateControl: { position: 'topright' } // it shows up once the map is turned, and must not push the search box down
});

// Geoman drawing controls. CSS shows them only in the Draw and Road angles modes.
map.pm.setLang('es');
map.pm.addControls({
  position: 'topright',
  drawCircle: false,
  drawMarker: false,
  drawCircleMarker: false,
  drawPolyline: false,
  drawText: false,
  // Undo and project files only track created shapes, so erase, cut and rotate stay hidden.
  removalMode: false,
  cutPolygon: false,
  rotateMode: false
});

L.Control.RotationControl = L.Control.extend({
  onAdd: function(map) {
    const container = L.DomUtil.create('div', 'leaflet-bar leaflet-control compass');
    container.innerHTML = `
      <svg width="44" height="44" viewBox="0 0 50 50" aria-hidden="true">
        <circle cx="25" cy="25" r="23" fill="none" stroke="currentColor" stroke-width="1.5"/>
        <path d="M25 6 L25 44 M25 6 L21 11 M25 6 L29 11" stroke="#c8102e" stroke-width="2.5" fill="none"/>
        <text x="25" y="20" text-anchor="middle" font-size="9" font-weight="700" fill="currentColor">N</text>
      </svg>
      <label class="compass-val" title="La dirección que queda arriba en el mapa. Para una foto que mira al este, escribe 90: izquierda y derecha quedan como en la foto.">Arriba <input type="number" min="0" max="360" step="5" value="0" inputmode="numeric" aria-label="Dirección de la parte superior del mapa, en grados">°</label>
      <span class="compass-btns">
        <button type="button" data-step="-5" title="Girar el mapa 5 grados a la izquierda" aria-label="Girar el mapa 5 grados a la izquierda">&#x21B6;</button>
        <button type="button" data-step="0" title="Orientar el mapa al norte" aria-label="Orientar el mapa al norte">N</button>
        <button type="button" data-step="5" title="Girar el mapa 5 grados a la derecha" aria-label="Girar el mapa 5 grados a la derecha">&#x21B7;</button>
      </span>`;
    const svg = container.querySelector('svg');
    const top = container.querySelector('input');
    top.addEventListener('input', () => { if (top.value !== '' && Number.isFinite(+top.value)) map.setBearing(-top.value); });
    top.addEventListener('blur', updateCompass);
    container.querySelectorAll('button').forEach((btn) => {
      L.DomEvent.on(btn, 'click', (e) => {
        L.DomEvent.stop(e);
        const step = Number(btn.dataset.step);
        map.setBearing(step === 0 ? 0 : (map.getBearing() || 0) + step);
      });
    });
    function updateCompass() {
      const bearing = map.getBearing() || 0;
      svg.style.transform = `rotate(${bearing}deg)`;
      if (document.activeElement !== top) top.value = (360 - Math.round(bearing)) % 360; // not while somebody types
    }
    map.on('rotate', updateCompass);
    updateCompass();
    L.DomEvent.disableClickPropagation(container);
    return container;
  }
});

new L.Control.RotationControl({ position: 'bottomleft' }).addTo(map);

let currentLayer = 'street';
const streetLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  crossOrigin: 'anonymous', // so report figures can reuse the cached tiles
  attribution: '&copy; colaboradores de OpenStreetMap',
  // Scale the zoom 19 tiles up at zoom 20 instead of showing a blank map.
  maxNativeZoom: 19,
  maxZoom: 20
}).addTo(map);

const satelliteLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
  crossOrigin: 'anonymous', // so report figures can reuse the cached tiles
  attribution: '&copy; Esri',
  maxNativeZoom: 19,
  maxZoom: 20
});

// Google's imagery is often sharper and more recent than Esri's in the places
// investigators look. It is an unofficial tile endpoint (not the Maps API), so it
// can stop working without notice, and Google sees the area being viewed.
const googleSatelliteLayer = L.tileLayer('https://mt{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}', {
  crossOrigin: 'anonymous', // so report figures can reuse the cached tiles
  attribution: 'Imágenes &copy; Google',
  subdomains: '0123',
  maxZoom: 21
});

// Google's road map, from the same unofficial endpoint: its place names, businesses and house
// numbers often differ from OpenStreetMap's, which helps when matching signs in a photo.
const googleMapLayer = L.tileLayer('https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}', {
  crossOrigin: 'anonymous', // so report figures can reuse the cached tiles
  attribution: 'Datos del mapa &copy; Google',
  subdomains: '0123',
  maxZoom: 21
});

const labelsOverlay = L.tileLayer('https://{s}.basemaps.cartocdn.com/light_only_labels/{z}/{x}/{y}.png', {
  crossOrigin: 'anonymous', // so report figures can reuse the cached tiles
  attribution: '&copy; colaboradores de OpenStreetMap, &copy; CARTO',
  subdomains: 'abcd',
  maxZoom: 20,
  opacity: 0.9
});

// Nominatim, with results rendered as plain text rather than the library's HTML template. It turns requests
// down when there are too many; the library then searches for ever, so this says what happened.
const nominatim = L.Control.Geocoder.nominatim({ htmlTemplate: null });
async function findPlace(query, context) {
  try {
    return await Promise.race([nominatim.geocode(query, context), new Promise((_, reject) => setTimeout(reject, 15000))]);
  } catch {
    geocoder._errorElement.textContent = 'El buscador de lugares no respondió. Inténtalo en un minuto o mueve el mapa hasta allí.';
    return [];
  }
}
const NOT_FOUND = 'Nominatim no encontró nada con ese nombre.';
const geocoder = L.Control.geocoder({
  geocoder: { geocode: findPlace },
  defaultMarkGeocode: false,
  position: 'topleft',
  collapsed: false,
  placeholder: 'Buscar un lugar',
  iconLabel: 'Iniciar una búsqueda nueva',
  errorMessage: NOT_FOUND
}).on('markgeocode', function(e) {
  const latlng = e.geocode.center;
  map.setView(latlng, 15);
  const label = document.createElement('div');
  label.textContent = e.geocode.name;
  // It stands right on the thing people want to look at, so it can go.
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'btn sm';
  remove.textContent = 'Quitar esta marca';
  const content = document.createElement('div');
  content.className = 'found-place';
  content.append(label, remove);
  const pin = L.marker(latlng, { icon: LeafletIconAssets.createIcon('red') }).addTo(map).bindPopup(content, { autoPanPaddingTopLeft: [10, 100] }).openPopup(); // below the search box and the buttons
  remove.addEventListener('click', () => { pin.remove(); map.panTo(latlng); });
}).addTo(map);
// The library searches from its magnifying glass on touch screens only, and Leaflet takes every current browser for one.
let lastSearch = 0;
geocoder.on('startgeocode', () => { lastSearch = performance.now(); geocoder._errorElement.textContent = NOT_FOUND; });
geocoder.getContainer().querySelector('.leaflet-control-geocoder-icon').addEventListener('click', () => { if (performance.now() - lastSearch > 1000) geocoder._geocode(); });
// Map background, under the place search at the top left, in one row: what to show (map or
// satellite) and, as a separate switch, whose tiles (open sources or Google). The four
// backgrounds are the four combinations. setMapLayer (below) switches it.
const BACKGROUNDS = {
  street: { satellite: false, google: false, title: 'OpenStreetMap' },
  satellite: { satellite: true, google: false, title: 'Esri World Imagery, con etiquetas de CARTO. La fecha de captura varía según la zona.' },
  googlemap: { satellite: false, google: true, title: 'Mapa de carreteras de Google, con sus propios nombres de lugares y comercios' },
  google: { satellite: true, google: true, title: 'Imágenes satelitales de Google, a menudo más nítidas o recientes' }
};
const backgroundFor = (satellite, google) => Object.keys(BACKGROUNDS).find((key) => BACKGROUNDS[key].satellite === satellite && BACKGROUNDS[key].google === google);
L.Control.Basemap = L.Control.extend({
  onAdd() {
    const container = L.DomUtil.create('div', 'leaflet-control basemap');
    container.setAttribute('role', 'group');
    container.setAttribute('aria-label', 'Fondo del mapa');
    const kind = L.DomUtil.create('div', 'seg', container);
    [['layerMap', false, 'Mapa'], ['layerSatellite', true, 'Satélite']].forEach(([id, satellite, label]) => {
      const button = L.DomUtil.create('button', '', kind);
      button.type = 'button';
      button.id = id;
      button.textContent = label;
      L.DomEvent.on(button, 'click', (e) => { L.DomEvent.stop(e); setMapLayer(backgroundFor(satellite, BACKGROUNDS[currentLayer].google)); });
    });
    const google = L.DomUtil.create('button', 'btn sm basemap-google', container);
    google.type = 'button';
    google.id = 'layerGoogle';
    google.textContent = 'Google';
    google.title = 'Usar teselas de Google en lugar de OpenStreetMap y Esri. Google ve la zona que miras, y esta fuente no oficial puede dejar de funcionar sin aviso.';
    L.DomEvent.on(google, 'click', (e) => { L.DomEvent.stop(e); setMapLayer(backgroundFor(BACKGROUNDS[currentLayer].satellite, !BACKGROUNDS[currentLayer].google)); });
    L.DomEvent.disableClickPropagation(container);
    return container;
  }
});
new L.Control.Basemap({ position: 'topleft' }).addTo(map);
setMapLayer('street');
L.control.zoom({ position: 'topleft' }).addTo(map);

function setMapLayer(layer) {
  // L2: guard each removal — removeLayer on a non-member is a no-op in Leaflet
  // but noisy if anyone ever turns on debug logging.
  [streetLayer, satelliteLayer, googleSatelliteLayer, googleMapLayer].forEach(l => {
    if (map.hasLayer(l)) map.removeLayer(l);
  });
  if (map.hasLayer(labelsOverlay)) map.removeLayer(labelsOverlay);
  
  if (layer === 'street') {
    map.addLayer(streetLayer);
  } else if (layer === 'satellite') {
    map.addLayer(satelliteLayer);
    labelsOverlay.addTo(map);
  } else if (layer === 'google') {
    map.addLayer(googleSatelliteLayer);
  } else if (layer === 'googlemap') {
    map.addLayer(googleMapLayer);
  }
  
  currentLayer = layer;
  
  const { satellite, google, title } = BACKGROUNDS[layer];
  [['layerMap', !satellite], ['layerSatellite', satellite], ['layerGoogle', google]].forEach(([id, on]) => {
    const button = document.getElementById(id);
    button.classList.toggle('on', on);
    button.setAttribute('aria-pressed', String(on));
  });
  document.getElementById('layerMap').title = BACKGROUNDS[backgroundFor(false, google)].title;
  document.getElementById('layerSatellite').title = BACKGROUNDS[backgroundFor(true, google)].title;
  // Defined in line-of-sight.js, which loads after this script; the first call, below, comes before it.
  if (typeof applyElevationOverlayStyles === 'function') applyElevationOverlayStyles();
}

// AutoBolt and other tools link here as #lat,lng. Any other hash is ignored.
let hashLeadMarker = null;
function showHashLead() {
  const match = /^#(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(window.location.hash);
  if (!match) return;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return;
  if (hashLeadMarker) map.removeLayer(hashLeadMarker);
  map.setView([lat, lng], 14);
  hashLeadMarker = L.marker([lat, lng], { icon: LeafletIconAssets.createIcon('violet'), title: 'Pista de otra herramienta' })
    .addTo(map)
    .bindPopup('Pista de otra herramienta')
    .openPopup();
}
window.addEventListener('hashchange', showHashLead);
showHashLead();

// Every place saved in the open case, so candidates can be compared here. Off until asked for.
const casePlaces = { layer: L.layerGroup(), on: false, control: null };
function drawCasePlaces() {
  const list = window.KitCase?.current ? KitCase.all('finding').filter((finding) => finding.place) : [];
  casePlaces.layer.clearLayers();
  if (!list.length) {
    casePlaces.control?.remove();
    casePlaces.control = null;
    return;
  }
  if (!casePlaces.control) {
    casePlaces.control = L.control({ position: 'bottomleft' });
    casePlaces.control.onAdd = () => {
      const button = L.DomUtil.create('button', 'btn sm');
      button.type = 'button';
      L.DomEvent.disableClickPropagation(button);
      button.addEventListener('click', () => {
        casePlaces.on = !casePlaces.on;
        drawCasePlaces();
        if (casePlaces.on) map.fitBounds(L.latLngBounds(casePlaces.points).pad(0.3), { maxZoom: 15 });
      });
      return button;
    };
    casePlaces.control.addTo(map);
  }
  casePlaces.points = list.map((finding) => [finding.place.lat, finding.place.lng]);
  const button = casePlaces.control.getContainer();
  button.textContent = casePlaces.on ? 'Ocultar lugares del caso' : `Ver lugares del caso (${list.length})`;
  button.setAttribute('aria-pressed', String(casePlaces.on));
  if (!casePlaces.on) return void casePlaces.layer.remove();
  const colours = { checked: '#0a7b5e', lead: '#d97a00', dismissed: '#98a2a9' };
  const words = { checked: 'Verificado', lead: 'Pista sin verificar', dismissed: 'Descartado' };
  list.forEach((finding) => {
    const popup = document.createElement('div');
    const title = document.createElement('b');
    title.textContent = `F${finding.n} ${finding.title}`;
    const status = document.createElement('p');
    status.textContent = [words[finding.status], finding.how].filter(Boolean).join('. ');
    popup.append(title, status);
    L.circleMarker([finding.place.lat, finding.place.lng], { radius: 8, color: '#0f1720', weight: 1.5, fillColor: colours[finding.status], fillOpacity: 0.9 }).bindPopup(popup).addTo(casePlaces.layer);
  });
  casePlaces.layer.addTo(map);
}
window.addEventListener('kit-case', drawCasePlaces);
