/* ========== PLACES MODE FUNCTIONALITY ========== */
const osmCategories = {
  'Servicios y equipamiento': [
    'amenity', 'shop', 'office', 'craft', 'emergency', 'healthcare', 
    'public_transport', 'religion', 'education', 'social_facility'
  ],
  'Turismo y ocio': [
    'tourism', 'leisure', 'sport', 'attraction', 'accommodation'
  ],
  'Transporte': [
    'highway', 'railway', 'aeroway', 'waterway', 'route', 'public_transport'
  ],
  'Elementos físicos': [
    'natural', 'landuse', 'waterway', 'coastline', 'seamark'
  ],
  'Entorno construido': [
    'building', 'man_made', 'barrier', 'power', 'telecom'
  ],
  'Administrativo': [
    'place', 'boundary', 'admin_level', 'postal_code'
  ],
  'Historia y cultura': [
    'historic', 'archaeological_site', 'memorial', 'monument'
  ],
  'Militar y seguridad': [
    'military', 'security', 'defence'
  ],
  'Otros': [
    'entrance', 'access', 'fee', 'opening_hours', 'website', 'phone', 'email'
  ]
};

const allOsmCategories = [...new Set(Object.values(osmCategories).flat())];

// Keys that say something about a place but not what it is. They count as a kind only where a place has nothing else.
const DETAIL_KEYS = new Set(['admin_level', 'postal_code', 'access', 'fee', 'opening_hours', 'website', 'phone', 'email']);
const KINDS_LISTED = 15; // as long as nothing is typed into the field above the list
const PLACES_OPENED = 30; // so few results are listed at once, without a click on +
const WINDS = ['al N', 'al NE', 'al E', 'al SE', 'al S', 'al SO', 'al O', 'al NO'];

let activeFilters = new Set(allOsmCategories);
let allPlaces = []; // as OpenStreetMap sent them
let foundPlaces = []; // the same with their kinds, names and pins, the nearest first
// Kinds that were unticked in the list
let hiddenSummaryCategories = new Set();

function initFilters() {
  const grid = document.getElementById('filterGrid');
  if (!grid) {
    console.error('Filter grid element not found');
    return;
  }
  grid.innerHTML = '';
  
  const processedCategories = new Set();
  
  Object.entries(osmCategories).forEach(([categoryName, categories]) => {
    const categoryDiv = document.createElement('div');
    categoryDiv.className = 'filter-category';
    
    // Filter out categories that have already been processed to avoid duplicates
    const uniqueCategories = categories.filter(cat => {
      if (processedCategories.has(cat)) {
        return false;
      }
      processedCategories.add(cat);
      return true;
    });
    
    categoryDiv.innerHTML = `
      <div class="category-header">
        <label><input type="checkbox" id="category_${categoryName}" checked onchange="toggleCategorySelection('${categoryName}')" class="category-checkbox">
        <span class="category-name">${categoryName}</span></label>
        <span class="category-count">${uniqueCategories.length}</span>
        <button type="button" class="toggle-icon category-toggle" aria-expanded="false" aria-label="Mostrar las claves de ${categoryName}" onclick="toggleCategory('${categoryName}')">+</button>
      </div>
      <div class="category-items" id="items_${categoryName}" hidden>
        ${uniqueCategories.map(cat => `
          <div class="filter-item checked">
            <input type="checkbox" id="filter_${cat}" checked onchange="toggleFilter('${cat}')">
            <label for="filter_${cat}">${cat}</label>
          </div>
        `).join('')}
      </div>
    `;
    grid.appendChild(categoryDiv);
  });
  
  updateFilterCount();
}

function toggleCategory(categoryName) {
  const categoryItems = document.getElementById(`items_${categoryName}`);
  const toggle = categoryItems.previousElementSibling.querySelector('.category-toggle');
  categoryItems.hidden = !categoryItems.hidden;
  toggle.textContent = categoryItems.hidden ? '+' : '−';
  toggle.setAttribute('aria-expanded', String(!categoryItems.hidden));
}

function toggleCategorySelection(categoryName) {
  const categoryCheckbox = document.getElementById(`category_${categoryName}`);
  const categories = osmCategories[categoryName];
  const isChecked = categoryCheckbox.checked;
  
  categories.forEach(cat => {
    const checkbox = document.getElementById(`filter_${cat}`);
    if (checkbox) { // Only process if checkbox exists (i.e., it's unique)
      const item = checkbox.parentElement;
      
      if (isChecked) {
        activeFilters.add(cat);
        checkbox.checked = true;
        item.classList.add('checked');
      } else {
        activeFilters.delete(cat);
        checkbox.checked = false;
        item.classList.remove('checked');
      }
    }
  });
  
  updateFilterCount();
  if (allPlaces.length > 0) filterAndDrawPlaces();
}

function toggleFilter(category) {
  const checkbox = document.getElementById(`filter_${category}`);
  const item = checkbox.parentElement;
  
  if (checkbox.checked) {
    activeFilters.add(category);
    item.classList.add('checked');
  } else {
    activeFilters.delete(category);
    item.classList.remove('checked');
  }
  
  updateCategoryCheckboxState(category);
  
  updateFilterCount();
  if (allPlaces.length > 0) filterAndDrawPlaces();
}

function updateCategoryCheckboxState(category) {
  for (const [categoryName, categories] of Object.entries(osmCategories)) {
    if (categories.includes(category)) {
      const categoryCheckbox = document.getElementById(`category_${categoryName}`);
      const selectedInCategory = categories.filter(cat => activeFilters.has(cat));
      
      if (selectedInCategory.length === 0) {
        categoryCheckbox.checked = false;
        categoryCheckbox.indeterminate = false;
      } else if (selectedInCategory.length === categories.length) {
        categoryCheckbox.checked = true;
        categoryCheckbox.indeterminate = false;
      } else {
        categoryCheckbox.checked = false;
        categoryCheckbox.indeterminate = true;
      }
      break;
    }
  }
}

function selectAllFilters() {
  allOsmCategories.forEach(cat => {
    activeFilters.add(cat);
    const checkbox = document.getElementById(`filter_${cat}`);
    if (checkbox) {
      checkbox.checked = true;
      checkbox.parentElement.classList.add('checked');
    }
  });
  
  Object.keys(osmCategories).forEach(categoryName => {
    const categoryCheckbox = document.getElementById(`category_${categoryName}`);
    if (categoryCheckbox) {
      categoryCheckbox.checked = true;
      categoryCheckbox.indeterminate = false;
    }
  });
  
  updateFilterCount();
  if (allPlaces.length > 0) filterAndDrawPlaces();
}

function deselectAllFilters() {
  activeFilters.clear();
  allOsmCategories.forEach(cat => {
    const checkbox = document.getElementById(`filter_${cat}`);
    if (checkbox) {
      checkbox.checked = false;
      checkbox.parentElement.classList.remove('checked');
    }
  });
  
  Object.keys(osmCategories).forEach(categoryName => {
    const categoryCheckbox = document.getElementById(`category_${categoryName}`);
    if (categoryCheckbox) {
      categoryCheckbox.checked = false;
      categoryCheckbox.indeterminate = false;
    }
  });
  
  updateFilterCount();
  if (allPlaces.length > 0) filterAndDrawPlaces();
}

function updateFilterCount() {
  const countSpan = document.getElementById('filterCount');
  if (countSpan) countSpan.textContent = `${activeFilters.size} de las ${allOsmCategories.length}`;
}

// 'map' is the neutral start: clicking the map only moves it, so nothing is queried by accident.
let mapMode = 'map';
let currentView = '2d';
const mapCanvas = document.getElementById('mapCanvas');

let placesMarkerVisible = false;
let placesCircleVisible = false;
let placesClusterAttached = true;
let groundDetachedView = '2d';
let groundControlsWereVisible = false;
let drawDetachedView = '2d';

function syncDrawingPanel() {
  if (typeof drawingRouter === 'undefined') return;
  if (drawingRouter && drawingRouter.konvaManager && typeof drawingRouter.konvaManager.cancelForwarding === 'function') {
    drawingRouter.konvaManager.cancelForwarding();
  }
  if (mapMode !== 'draw') {
    if (drawingRouter && drawingRouter.konvaManager) {
      // Only cancel in-progress drawings on the map overlay, not the image panel
      const mapOverlayPanel = drawingRouter.konvaManager.panels &&
        drawingRouter.konvaManager.panels.get('map-overlay');
      if (mapOverlayPanel && typeof mapOverlayPanel.cancelInProgressDrawing === 'function') {
        mapOverlayPanel.cancelInProgressDrawing();
      }
    }
    // Only reset the active panel if the user is not working in the image panel
    if (!drawingRouter.konvaManager || drawingRouter.konvaManager.activePanel !== 'image') {
      drawingRouter.setActivePanel(null);
    }
    return;
  }

  const panelByView = {
    '2d': 'map'
  };
  const panel = panelByView[currentView] || null;
  drawingRouter.setActivePanel(panel);
}

function detachPlacesMode() {
  // Cancel any pending Overpass request so it cannot fire after the mode switch
  if (overpassDebounceHandle) {
    clearTimeout(overpassDebounceHandle);
    overpassDebounceHandle = null;
  }
  if (overpassAbortController) {
    overpassAbortController.abort();
    overpassAbortController = null;
  }

  placesClusterAttached = map.hasLayer(cluster);
  if (placesClusterAttached) {
    map.removeLayer(cluster);
  }

  placesMarkerVisible = !!(pin && map.hasLayer(pin));
  if (placesMarkerVisible) {
    map.removeLayer(pin);
  }

  placesCircleVisible = !!(circle && map.hasLayer(circle));
  if (placesCircleVisible) {
    map.removeLayer(circle);
  }

}

function restorePlacesMode() {
  if (placesClusterAttached && !map.hasLayer(cluster)) {
    map.addLayer(cluster);
  }

  if (pin && placesMarkerVisible && !map.hasLayer(pin)) {
    pin.addTo(map);
  }

  if (circle && placesCircleVisible && !map.hasLayer(circle)) {
    circle.addTo(map);
  }

  placesClusterAttached = map.hasLayer(cluster);
  placesMarkerVisible = !!(pin && map.hasLayer(pin));
  placesCircleVisible = !!(circle && map.hasLayer(circle));
}

function detachDrawMode() {
  drawDetachedView = currentView;

  if (currentView === '3d') {
    toggleMapView();
  }

  if (!map.dragging._enabled) {
    map.dragging.enable();
  }

  if (typeof drawingRouter !== 'undefined') {
    drawingRouter.setActivePanel(null);
  }
}

function restoreDrawMode() {
  if (drawDetachedView !== '2d' && currentView === '2d') {
    toggleMapView();
  }

  drawDetachedView = '2d';
  syncDrawingPanel();
}

function detachModeResources(mode) {
  if (mode === 'places') {
    detachPlacesMode();
  } else if (mode === 'ground') {
    detachGroundMode();
  } else if (mode === 'sun') {
    detachSunMode();
  } else if (mode === 'los') {
    if (typeof detachLOSMode === 'function') detachLOSMode();
  } else if (mode === 'angles') {
    if (typeof detachAnglesMode === 'function') detachAnglesMode();
  } else if (mode === 'draw') {
    detachDrawMode();
  }
}

function restoreModeResources(mode) {
  if (mode === 'places') {
    restorePlacesMode();
  } else if (mode === 'ground') {
    restoreGroundMode();
  } else if (mode === 'sun') {
    restoreSunMode();
  } else if (mode === 'los') {
    if (typeof restoreLOSMode === 'function') restoreLOSMode();
  } else if (mode === 'angles') {
    if (typeof restoreAnglesMode === 'function') restoreAnglesMode();
  } else if (mode === 'draw') {
    restoreDrawMode();
  }
}

const MAP_MODES = {
  map: { button: 'mapModeBtn', panel: 'mapControls', status: '' },
  places: { button: 'placesMode', panel: 'placesControls', status: 'Haz clic en el mapa para buscar alrededor de un punto.' },
  ground: { button: 'groundMode', panel: 'groundControls', status: 'Haz clic en el mapa para buscar fotos a pie de calle.' },
  draw: { button: 'drawMode', panel: 'drawControls', status: 'Elige una herramienta bajo la foto y dibuja en el mapa.' },
  sun: { button: 'sunMode', panel: 'sunControls', status: 'Haz clic en el mapa para colocar el punto para el sol.' },
  los: { button: 'losMode', panel: 'losControls', status: '' },
  angles: { button: 'anglesMode', panel: 'anglesControls', status: 'Dibuja una zona con el botón de rectángulo o de polígono del mapa.' }
};

const PANEL_MODES = ['places', 'ground', 'sun', 'los', 'angles'];
const SIDE_PANEL_KEY = 'geolocator_sidePanelHidden';

// Hide or show the side panel. The map and the photo panel take the space, so their
// canvases are resized once the layout has changed.
function setSidePanel(open) {
  const work = document.querySelector('.work');
  if (work.classList.contains('side-collapsed') === !open) return;
  work.classList.toggle('side-collapsed', !open);
  const toggle = document.getElementById('panelToggle');
  toggle.setAttribute('aria-expanded', String(open));
  document.getElementById('panelToggleLabel').textContent = open ? 'Ocultar panel' : 'Mostrar panel';
  document.getElementById('panelToggleIcon').setAttribute('d', open ? 'M10 3L5 8l5 5' : 'M6 3l5 5-5 5');
  document.getElementById('panelRail').hidden = open;
  if (!LEARN) try { localStorage.setItem(SIDE_PANEL_KEY, open ? '0' : '1'); } catch (e) { /* storage blocked: the choice lasts this visit */ }
  map.invalidateSize();
  window.dispatchEvent(new Event('resize'));
}

function toggleSidePanel() {
  setSidePanel(document.querySelector('.work').classList.contains('side-collapsed'));
}

document.body.dataset.mode = mapMode;
if (!LEARN) try { if (localStorage.getItem(SIDE_PANEL_KEY) === '1') setSidePanel(false); } catch (e) { /* storage blocked */ }

function setMapMode(mode) {
  if (mode === mapMode || !MAP_MODES[mode]) return;

  detachModeResources(mapMode);
  mapMode = mode;

  Object.entries(MAP_MODES).forEach(([key, def]) => {
    const button = document.getElementById(def.button);
    button.classList.toggle('on', key === mode);
    button.setAttribute('aria-pressed', String(key === mode));
    document.getElementById(def.panel).hidden = key !== mode;
  });
  document.getElementById('status').textContent = MAP_MODES[mode].status;
  document.body.dataset.mode = mode;
  // Tools whose settings and results live in the side panel bring it back; Map and Draw leave it as it is.
  if (PANEL_MODES.includes(mode)) setSidePanel(true);

  map.dragging.enable();
  const view3DCanvas = document.getElementById('view3DCanvas');
  if (view3DCanvas) view3DCanvas.classList.remove('active');

  if (mode === 'draw' && currentView === '3d') {
    view3DCanvas.classList.add('active');
    setup3DViewCanvas();
  } else if (mode !== 'los' && currentView === '3d') {
    toggleMapView();
  }
  if (mode === 'los') {
    updateLOSStatus();
  }

  restoreModeResources(mode);
  syncDrawingPanel();
  if (typeof updateDrawTarget === 'function') updateDrawTarget();
}

function toggleMapView() {
  const map2D = document.getElementById('map');
  const mapCanvas2D = document.getElementById('mapCanvas');
  const view3D = document.getElementById('view3DContainer');
  const view3DCanvasEl = document.getElementById('view3DCanvas');
  const toggleBtn = document.getElementById('viewToggleBtn');
  const infoBar = document.getElementById('viewInfoBar');
  
  if (currentView === '2d') {
    currentView = '3d';
    view3D.classList.add('active');
    if (mapMode === 'draw') {
      view3DCanvasEl.classList.add('active');
      setup3DViewCanvas();
    }
    
    map2D.style.display = 'none';
    mapCanvas2D.style.display = 'none';
    map.dragging.enable();
    
    toggleBtn.hidden = false;
    infoBar.classList.add('visible');
    
    if (window.map3D && currentView === '3d') {
      setTimeout(() => {
        window.map3D.resize();
        setup3DViewCanvas();
      }, 100);
    }
  } else {
    currentView = '2d';
    map2D.style.display = 'block';
    mapCanvas2D.style.display = 'block';
    view3D.classList.remove('active');
    view3DCanvasEl.classList.remove('active');
    toggleBtn.hidden = true;
    infoBar.classList.remove('visible');

    if (mapMode === 'draw') {
      map.dragging.disable();
    }

    setTimeout(() => {
      map.invalidateSize();
    }, 100);
  }

  syncDrawingPanel();
}

const cluster = L.markerClusterGroup({
  spiderfyOnMaxZoom: true,
  showCoverageOnHover: false,
  zoomToBoundsOnClick: true
});
map.addLayer(cluster);

let pin = null, circle = null;
const rSlider = document.getElementById('radiusSlider');
const rLabel = document.getElementById('radiusLabel');
const status = document.getElementById('status');
const summaryPanel = document.getElementById('summaryPanel');
const OVERPASS_DEBOUNCE_MS = 250;
let overpassDebounceHandle = null;
let overpassAbortController = null;
let overpassRequestCounter = 0;

function syncRadiusLabel() { rLabel.textContent = rSlider.value; }
syncRadiusLabel();

function scheduleOverpassQuery({ immediate = false } = {}) {
  if (!pin) return;

  if (overpassDebounceHandle) {
    clearTimeout(overpassDebounceHandle);
    overpassDebounceHandle = null;
  }

  if (immediate) {
    queryOverpass();
    return;
  }

  overpassDebounceHandle = setTimeout(() => {
    overpassDebounceHandle = null;
    queryOverpass();
  }, OVERPASS_DEBOUNCE_MS);
}

let placesFindTimer = 0;
document.getElementById('placesFind').addEventListener('input', () => {
  clearTimeout(placesFindTimer);
  placesFindTimer = setTimeout(updateSummary, 150);
});

rSlider.addEventListener('input', () => {
  syncRadiusLabel();
  if (circle) circle.setRadius(+rSlider.value);
  if (pin) scheduleOverpassQuery();
});

map.on('click', e => {
  if (mapMode === 'places') {
    cluster.clearLayers();
    if (pin) map.removeLayer(pin);
    if (circle) map.removeLayer(circle);

    pin = L.marker(e.latlng, {
      icon: LeafletIconAssets.createIcon('red')
    }).addTo(map);

    circle = L.circle(e.latlng, {
      radius: +rSlider.value,
      color: '#003262',
      weight: 2,
      fillOpacity: 0.08
    }).addTo(map);

    scheduleOverpassQuery({ immediate: true });
  } else if (mapMode === 'ground') {
    handleGroundClick(e.latlng);
  } else if (mapMode === 'sun') {
    handleSunClick(e.latlng);
  } else if (mapMode === 'los') {
    handleLOSClick(e.latlng);
  }
});

function buildQuery(lat, lon, r) {
  const activeList = Array.from(activeFilters);
  let parts = [];
  
  activeList.forEach(k => {
    parts.push(`node(around:${r},${lat},${lon})["${k}"];`);
    parts.push(`way(around:${r},${lat},${lon})["${k}"];`);
    parts.push(`rel(around:${r},${lat},${lon})["${k}"];`);
  });
  
  return `[out:json][timeout:25];(${parts.join('')});out center tags;`;
}

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter'
];
const OVERPASS_MIRROR_TIMEOUT_MS = 20000;

// Tries each public Overpass server in turn, each with its own time limit, and
// returns the parsed JSON from the first that answers with a complete result.
// Throws an Error whose message names every server and what went wrong with it.
async function overpassFetch(query, outerSignal) {
  const failures = [];
  for (const endpoint of OVERPASS_ENDPOINTS) {
    if (outerSignal && outerSignal.aborted) throw new DOMException('Superseded', 'AbortError');
    const host = new URL(endpoint).host;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), OVERPASS_MIRROR_TIMEOUT_MS);
    const onOuterAbort = () => controller.abort();
    if (outerSignal) outerSignal.addEventListener('abort', onOuterAbort, { once: true });
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        body: new URLSearchParams({ data: query }),
        signal: controller.signal
      });
      if (!res.ok) {
        failures.push(`${host} answered ${res.status}${res.status === 429 || res.status >= 502 ? ' (busy)' : ''}`);
        continue;
      }
      const data = await res.json();
      if (!data || !Array.isArray(data.elements)) {
        failures.push(`${host} envió una respuesta ilegible`);
        continue;
      }
      if (data.remark && /runtime error|timed out|out of memory/i.test(data.remark)) {
        failures.push(`${host} detuvo la consulta antes de tiempo (${data.remark.slice(0, 120)})`);
        continue;
      }
      return data;
    } catch (error) {
      if (outerSignal && outerSignal.aborted) throw new DOMException('Superseded', 'AbortError');
      failures.push(error.name === 'AbortError' ? `${host} no respondió en ${OVERPASS_MIRROR_TIMEOUT_MS / 1000} segundos` : `no se pudo contactar con ${host}`);
    } finally {
      clearTimeout(timer);
      if (outerSignal) outerSignal.removeEventListener('abort', onOuterAbort);
    }
  }
  throw new Error(`Ningún servidor Overpass dio una respuesta completa: ${failures.join('; ')}. Estos servidores públicos suelen estar saturados; espera un minuto y vuelve a intentarlo.`);
}

async function queryOverpass() {
  if (!pin) return;

  if (overpassAbortController) {
    overpassAbortController.abort();
  }

  overpassAbortController = new AbortController();
  const requestController = overpassAbortController;
  const requestId = ++overpassRequestCounter;

  const {lat, lng} = pin.getLatLng();
  const radius = rSlider.value;
  status.textContent = 'Consultando OpenStreetMap a través de Overpass. Puede tardar hasta un minuto si los servidores están saturados.';
  summaryPanel.hidden = true;

  try {
    const data = await overpassFetch(buildQuery(lat.toFixed(6), lng.toFixed(6), radius), requestController.signal);
    if (requestId !== overpassRequestCounter) return;
    allPlaces = data.elements;
    status.textContent = `OpenStreetMap tiene ${allPlaces.length} ${allPlaces.length === 1 ? 'elemento etiquetado' : 'elementos etiquetados'} a menos de ${radius} m del punto.`;
    filterAndDrawPlaces();
  } catch (err) {
    if (requestId !== overpassRequestCounter || err.name === 'AbortError') return;
    console.error('Error querying Overpass API:', err);
    status.textContent = err.message;
    allPlaces = [];
  } finally {
    if (requestId === overpassRequestCounter) {
      overpassAbortController = null;
    }
  }
}

function filterAndDrawPlaces() {
  const from = pin.getLatLng();
  foundPlaces = allPlaces.map(el => describePlace(el, from)).filter(place => place.kinds.length).sort((a, b) => a.away - b.away);
  updateSummary();
  summaryPanel.hidden = false;
}

// What a feature is, from the keys that were asked for. A tag that only says "yes", such as building: yes, counts
// where there is nothing better, so that a monument is not lost among the plain buildings.
function describePlace(el, from) {
  const tags = el.tags || {};
  const rank = key => (DETAIL_KEYS.has(key) ? 2 : tags[key] === 'yes' ? 1 : 0);
  const keys = allOsmCategories.filter(key => tags[key] && activeFilters.has(key));
  const best = Math.min(...keys.map(rank));
  const at = el.type === 'node' ? el : el.center || {};
  const spot = Number.isFinite(at.lat) && Number.isFinite(at.lon) ? L.latLng(at.lat, at.lon) : null;
  return {
    tags,
    spot,
    kinds: keys.filter(key => rank(key) === best).map(key => `${key}: ${tags[key]}`),
    name: tags.name || tags['name:en'] || tags.ref || '(Sin nombre)',
    words: plainWords(Object.keys(tags).filter(key => /^(alt_|old_|official_)?name(:|$)/.test(key)).map(key => tags[key]).join(' | ')),
    away: spot ? map.distance(from, spot) : Infinity,
    marker: null
  };
}

// "historic: Monument_x" and "historic monument x" are the same, and so are "Pirámide" and "piramide"
function plainWords(text) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[\s_:]+/g, ' ').trim();
}

function placeMarker(place) {
  const { tags, spot } = place;
  const tagList = Object.entries(tags)
    .filter(([k, v]) => k !== 'name' && k !== 'name:en' && !place.kinds.includes(`${k}: ${v}`))
    .slice(0, 10)
    .map(([k, v]) => `<span class="popup-tag">${escapeHtml(k)}: ${escapeHtml(v)}</span>`)
    .join('');
  const popupHtml = `
    <div class="popup-title">${escapeHtml(place.name)}</div>
    <div class="popup-category">${escapeHtml(place.kinds.join(', '))}</div>
    ${tagList ? `<div class="popup-tags">${tagList}</div>` : ''}
    <a href="https://www.google.com/maps?q=${spot.lat},${spot.lng}" target="_blank" rel="noopener noreferrer" class="popup-link">
      Abrir en Google Maps
    </a>
  `;
  return L.marker(spot, { icon: LeafletIconAssets.createIcon(getMarkerColorKey(place.kinds[0])) }).bindPopup(popupHtml, {
    maxWidth: 250, maxHeight: Math.max(110, map.getSize().y - 250), autoPanPaddingTopLeft: [50, 95] // beside and below the buttons on the map
  });
}

function getMarkerColorKey(category) {
  const colors = {
    'amenity': 'blue',
    'shop': 'green',
    'tourism': 'orange',
    'leisure': 'yellow',
    'historic': 'violet'
  };
  
  for (const [key, color] of Object.entries(colors)) {
    if (category.startsWith(key)) return color;
  }
  
  return 'grey';
}

// The list below the search. With a word in the field it holds the kinds that contain the word, and the places
// whose name does. Without one it holds the most frequent kinds.
function updateSummary() {
  const kinds = new Set(foundPlaces.flatMap(place => place.kinds));
  document.getElementById('totalPlaces').textContent = foundPlaces.length;
  document.getElementById('totalCategories').textContent = kinds.size;

  const typed = document.getElementById('placesFind').value.trim();
  const word = plainWords(typed);
  const fits = new Set([...kinds].filter(kind => plainWords(kind).includes(word)));
  const listed = new Map();
  let matches = 0;
  foundPlaces.forEach(place => {
    place.listed = place.kinds.filter(kind => fits.has(kind));
    if (!place.listed.length && place.words.includes(word)) place.listed = place.kinds.slice(0, 1);
    if (place.listed.length) matches++;
    place.listed.forEach(kind => (listed.get(kind) || listed.set(kind, []).get(kind)).push(place));
  });

  const rows = [...listed].sort((a, b) => b[1].length - a[1].length).slice(0, word ? undefined : KINDS_LISTED);
  const categoryList = document.getElementById('categoryList');
  categoryList.replaceChildren(...rows.map(([kind, places], index) => kindRow(kind, places, `cat-${index}`, word && matches <= PLACES_OPENED)));
  if (!foundPlaces.length) categoryList.innerHTML = '<p class="hint">Aquí no hay elementos cartografiados de los tipos seleccionados. OpenStreetMap suele ser escaso fuera de las ciudades, así que un resultado vacío no significa que el lugar esté vacío.</p>';

  document.getElementById('placesFound').textContent = word
    ? matches ? `${matches} ${matches === 1 ? 'lugar coincide' : 'lugares coinciden'} con «${typed}».` : `Aquí nada coincide con «${typed}». Los nombres de los tipos están en inglés; por ejemplo, place_of_worship para una mezquita o una iglesia.`
    : kinds.size > rows.length ? `Se muestran los ${rows.length} tipos más frecuentes de ${kinds.size}. Escribe una palabra para encontrar los demás.` : '';
  drawPlaces();
}

// The pins of what is listed, or could be listed with a word in the field. One that has several kinds stays while one of them is ticked.
function drawPlaces() {
  cluster.clearLayers();
  cluster.addLayers(foundPlaces.filter(place => place.spot && place.listed.some(kind => !hiddenSummaryCategories.has(kind))).map(place => (place.marker ||= placeMarker(place))));
}

// Built with DOM APIs and addEventListener, so text from OpenStreetMap (kinds, names of places) can never
// break out of an onclick attribute or bring in a script.
function kindRow(kind, places, categoryId, open) {
  const div = document.createElement('div');
  div.className = 'category-item';

  const header = document.createElement('div');
  header.className = 'category-header';

  const label = document.createElement('label');
  label.title = 'Mostrar u ocultar las marcas de este tipo';

  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.checked = !hiddenSummaryCategories.has(kind);
  checkbox.addEventListener('change', () => {
    hiddenSummaryCategories[checkbox.checked ? 'delete' : 'add'](kind);
    drawPlaces();
  });
  label.appendChild(checkbox);

  const nameSpan = document.createElement('span');
  nameSpan.className = 'name';
  nameSpan.textContent = kind;
  label.appendChild(nameSpan);
  header.appendChild(label);

  const countSpan = document.createElement('span');
  countSpan.className = 'count';
  countSpan.textContent = String(places.length);
  header.appendChild(countSpan);

  const toggleIcon = document.createElement('button');
  toggleIcon.type = 'button';
  toggleIcon.className = 'toggle-icon';
  toggleIcon.id = `icon-${categoryId}`;
  toggleIcon.setAttribute('aria-label', `Listar los lugares de tipo ${kind}`);
  header.appendChild(toggleIcon);
  div.appendChild(header);

  const placesDiv = document.createElement('div');
  placesDiv.className = 'category-places';
  placesDiv.id = categoryId;
  div.appendChild(placesDiv);

  const show = (on) => {
    if (on && !placesDiv.childElementCount) placesDiv.append(...places.map(placeRow)); // only once it is opened: there can be thousands
    placesDiv.classList.toggle('expanded', on);
    toggleIcon.textContent = on ? '−' : '+';
    toggleIcon.setAttribute('aria-expanded', String(on));
  };
  toggleIcon.addEventListener('click', () => show(!placesDiv.classList.contains('expanded')));
  show(!!open);
  return div;
}

// The name, and how far from the point it is in which direction: most fountains and lamps have no name
function placeRow(place) {
  const item = document.createElement('button');
  item.type = 'button';
  item.className = 'place-item';
  item.textContent = place.name;
  if (place.spot) {
    const from = pin.getLatLng();
    const wind = Math.atan2((place.spot.lng - from.lng) * Math.cos(from.lat * Math.PI / 180), place.spot.lat - from.lat) / (Math.PI / 4);
    const far = document.createElement('span');
    far.textContent = `${place.away >= 1000 ? `${(place.away / 1000).toFixed(1)} km` : `${Math.round(place.away)} m`} ${WINDS[Math.round(wind) & 7]}`;
    item.append(far);
    item.title = `${place.spot.lat.toFixed(6)}, ${place.spot.lng.toFixed(6)}`;
    item.addEventListener('click', () => centerMapOnPlace(place));
  }
  return item;
}

function centerMapOnPlace({ spot, marker }) {
  status.textContent = ''; // on a small map the message would cover the place
  map.setView(spot, Math.max(map.getZoom(), 18), { animate: false });
  if (marker && cluster.hasLayer(marker)) cluster.zoomToShowLayer(marker, () => marker.openPopup()); // it may still be inside a numbered disc
  document.querySelector('.map-panel').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); // on a phone the map is below the list
}

// For the report: which of the places the map shows
function placesNote() {
  const typed = document.getElementById('placesFind').value.trim();
  const hidden = [...hiddenSummaryCategories].filter(kind => foundPlaces.some(place => place.listed.includes(kind)));
  return `${typed ? ` El mapa muestra solo los que coinciden con «${typed}»: ${foundPlaces.filter(place => place.listed.length).length}.` : ''}${hidden.length ? ` Fuera del mapa: ${hidden.join(', ')}.` : ''}`;
}
