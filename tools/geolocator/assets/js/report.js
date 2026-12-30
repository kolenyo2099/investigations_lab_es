/* ========== REPORT ==========
   Figures taken from the map and the photo panel, a key built from the Match pins, and a page
   that prints. A figure is a picture made when it is added; it does not follow later changes.
   The page is built with textContent only, because project files are untrusted. */
(function () {
  const $ = (id) => document.getElementById(id);
  const MAP_SCALE = 2; // figure pixels per screen pixel, so drawings stay sharp in print
  const MAX_FIGURES = 40;
  const TEXT_FIELDS = ['title', 'claim', 'conclusion', 'confidence', 'methodology', 'limits', 'author'];
  const CONFIDENCE = ['Confirmed', 'Probable', 'Possible', 'Not established'];
  const CONFIDENCE_ES = { Confirmed: 'Confirmada', Probable: 'Probable', Possible: 'Posible', 'Not established': 'No establecida' };
  const blank = () => ({ title: '', claim: '', conclusion: '', confidence: '', methodology: '', limits: '', author: '', exhibits: [], features: Object.create(null) });
  let report = blank();

  function el(tag, props, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children.filter(Boolean));
    return node;
  }

  function changed() {
    if (typeof markProjectDirty === 'function') markProjectDirty();
  }

  function editable(tag, object, key, placeholder, className = '') {
    const node = el(tag, { className: `edit ${className}`, textContent: object[key] || '' });
    try { node.contentEditable = 'plaintext-only'; } catch (error) { node.contentEditable = 'true'; }
    node.dataset.placeholder = placeholder;
    node.setAttribute('aria-label', placeholder);
    node.addEventListener('input', () => {
      object[key] = node.innerText.trim();
      // A cleared field can keep a stray <br>, which would hide the placeholder.
      if (!object[key]) node.textContent = '';
      changed();
    });
    return node;
  }

  const degrees = (latlng) => `${latlng.lat.toFixed(6)}, ${latlng.lng.toFixed(6)}`;

  /* ----- What can be saved to the case: the camera position, the matched features, the view ----- */

  window.kitCase = {
    offer() {
      const photos = imageLayers.filter((layer) => !/protractor|transportador/i.test(layer.name));
      const source = photos.length ? { name: photos[0].name } : null;
      const placed = pins().filter((pin) => pin.latlng);
      const camera = placed.find((pin) => pin.label.toUpperCase() === 'C');
      const spot = (latlng) => { const w = latlng.wrap(); return { lat: +w.lat.toFixed(6), lng: +w.lng.toFixed(6) }; };
      const features = placed.filter((pin) => pin !== camera);
      const text = [report.conclusion || report.claim, report.confidence && `Confianza según el informe: ${(CONFIDENCE_ES[report.confidence] || report.confidence).toLowerCase()}.`, features.length && `${features.length} ${features.length === 1 ? 'elemento coincidente marcado' : 'elementos coincidentes marcados'}.`].filter(Boolean).join(' ');
      const name = photos.length ? `Dónde se tomó ${photos[0].name}` : 'Lugar en el mapa';
      return [
        camera && { key: `geolocator:camera:${photos[0]?.name || ''}`, title: name, text, kind: 'place', place: spot(camera.latlng), source },
        { title: camera ? 'Centro del mapa tal como se veía' : name, text: camera ? '' : [text, 'El lugar es el centro del mapa tal como se veía.'].filter(Boolean).join(' '), kind: 'place', place: spot(map.getCenter()), source, pick: !camera },
        ...features.map((pin) => ({ title: `Elemento coincidente ${pin.label}`, text: [report.features[pin.label]?.name, report.features[pin.label]?.text, pin.photos.length && `También marcado en ${pin.photos.join(', ')}.`].filter((part) => typeof part === 'string' && part).join(' '), kind: 'place', place: spot(pin.latlng), source, pick: false }))
      ].filter(Boolean);
    }
  };

  /* ----- Match pins, read from both drawing panels ----- */

  function pins() {
    const found = new Map();
    [['image', 'photo'], ['map-overlay', 'map']].forEach(([key, where]) => {
      const panel = drawingRouter.konvaManager.getPanel(key);
      if (!panel) return;
      panel.orderedShapes().filter((shape) => shape.getAttr('pin')).forEach((shape) => {
        const label = shape.text();
        const pin = found.get(label) || { label, colour: shape.fill(), photos: [], latlng: null };
        if (where === 'photo') {
          const layer = imageLayers.find((candidate) => candidate.id === shape.getAttr('anchorLayerId'));
          pin.photos.push(layer ? layer.name : 'fuera de las fotos');
        }
        // The feature is under the middle of the pin (older project files hold only its corner).
        else {
          const middle = shape.getAttr('geoGeometry')?.[1];
          pin.latlng = middle ? L.latLng(middle) : map.containerPointToLatLng(L.point(shape.x() + shape.width() / 2, shape.y() + shape.height() / 2));
        }
        found.set(label, pin);
      });
    });
    return [...found.values()].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  }

  /* ----- Figures ----- */

  function loadTile(url) {
    return new Promise((resolve) => {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = url;
    });
  }

  // The drawings of one panel as a canvas, without the selection handles.
  function drawingsCanvas(panel, options) {
    panel.transformer.hide();
    const canvas = panel.stage.toCanvas(options);
    panel.transformer.show();
    return canvas;
  }

  // What Leaflet itself shows on the map (the sightline, sun lines, place pins, search circles,
  // junctions), drawn from each layer's coordinates and style.
  function drawLeafletLayers(c) {
    const at = (latlng) => map.latLngToContainerPoint(latlng);
    const paint = (o) => {
      if (o.fill) { c.globalAlpha = o.fillOpacity; c.fillStyle = o.fillColor || o.color; c.fill(); }
      if (o.stroke && o.weight) {
        c.globalAlpha = o.opacity; c.strokeStyle = o.color; c.lineWidth = o.weight;
        c.setLineDash(o.dashArray ? String(o.dashArray).split(/[\s,]+/).map(Number) : []);
        c.stroke();
      }
      c.globalAlpha = 1;
      c.setLineDash([]);
    };
    const labels = [];
    c.font = 'bold 11px Inter, Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    map.eachLayer((layer) => {
      if (layer instanceof L.CircleMarker) { // also L.Circle, whose _radius is already in pixels
        const p = at(layer.getLatLng());
        c.beginPath();
        c.arc(p.x, p.y, layer._radius, 0, Math.PI * 2);
        paint(layer.options);
      } else if (layer instanceof L.Polyline) {
        const latlngs = layer.getLatLngs();
        const rings = !Array.isArray(latlngs[0]) ? [latlngs] : Array.isArray(latlngs[0][0]) ? latlngs.flat() : latlngs;
        c.beginPath();
        rings.forEach((ring) => {
          ring.forEach((latlng, i) => { const p = at(latlng); if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); });
          if (layer instanceof L.Polygon) c.closePath();
        });
        paint(layer.options);
      } else if (layer instanceof L.Marker && layer._icon) {
        const p = at(layer.getLatLng());
        if (layer._icon.tagName === 'IMG') {
          const o = layer.options.icon.options;
          const [w, h] = o.iconSize || [25, 41];
          const [ax, ay] = o.iconAnchor || [12, 41];
          if (layer._icon.complete) c.drawImage(layer._icon, p.x - ax, p.y - ay, w, h);
        } else { // a cluster of places: a disc with its count
          c.beginPath();
          c.arc(p.x, p.y, 15, 0, Math.PI * 2);
          c.fillStyle = 'rgba(0,50,98,0.85)';
          c.fill();
          c.fillStyle = '#fff';
          c.fillText(layer._icon.textContent.trim(), p.x, p.y);
        }
      }
      const tip = layer.getTooltip && layer.getTooltip();
      if (tip && tip.options.permanent && layer.getCenter) labels.push([at(layer.getCenter()), String(tip.getContent())]);
    });
    labels.forEach(([p, text]) => {
      const w = c.measureText(text).width + 10;
      c.fillStyle = 'rgba(255,255,255,0.85)';
      c.fillRect(p.x - w / 2, p.y - 9, w, 18);
      c.fillStyle = '#111';
      c.fillText(text, p.x, p.y);
    });
  }

  // The facts of the check the map is showing, so a figure taken in Line of sight, Sun or Places
  // carries its numbers. Read from what the side panel already says.
  async function checkFacts(day) {
    const said = (id) => $(id).textContent.trim();
    if (mapMode === 'los' && losPointA && losPointB) {
      if (!said('losVerdict') || /^Reading/.test(said('losVerdict'))) throw new Error('El terreno aún se está leyendo. Inténtalo en un momento.');
      const svg = $('losProfileChart').cloneNode(true);
      svg.setAttribute('width', 960);
      svg.setAttribute('height', 300);
      const styles = getComputedStyle(document.documentElement);
      const markup = new XMLSerializer().serializeToString(svg).replace(/var\((--[\w-]+)\)/g, (match, name) => styles.getPropertyValue(name).trim() || '#888');
      return {
        caption: 'Línea de visión del observador (verde) al objetivo (azul), con el terreno entre ambos',
        detail: `Observador ${degrees(losPointA)}; objetivo ${degrees(losPointB)}. ${said('losStatus')} Altura de los ojos: ${$('losObserverHeight').value} m; altura del objetivo: ${$('losTargetHeight').value} m. ${said('losVerdict')} ${said('losGround')} El perfil va del observador, a la izquierda, al objetivo; la línea discontinua es la línea de visión. Usa el modelo de elevación Mapterhorn, de unos 20 m por píxel, sin edificios ni árboles, y tiene en cuenta la curvatura de la Tierra y la refracción normal.`,
        source: `Modelo de elevación Mapterhorn (tiles.mapterhorn.com), consultado el ${day}`,
        chart: await loadTile(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`)
      };
    }
    const sun = mapMode === 'sun' && window.SunState && SunState.get();
    if (sun) {
      const times = [...$('sunCandidates').querySelectorAll('p, li')].slice(0, 13).map((node) => node.textContent.replace(' Haz clic en uno para verlo en el mapa.', '').trim());
      return {
        caption: 'Dirección del sol (naranja) y de la sombra (oscura, discontinua) en el punto',
        detail: [`Punto ${degrees(L.latLng(sun.point))}. ${said('sunReadout')} Comprueba que la diferencia con UTC sea correcta para el lugar y la fecha, incluido el horario de verano.`, ...times].join('\n'),
        source: 'Posición del sol calculada en el navegador con SunCalc'
      };
    }
    if (mapMode === 'places' && pin && !$('summaryPanel').hidden) {
      return {
        caption: 'Elementos que OpenStreetMap tiene alrededor del punto',
        detail: `Lugares: ${said('totalPlaces')}, de ${said('totalCategories')} tipos, a menos de ${$('radiusSlider').value} m de ${degrees(pin.getLatLng())}.${placesNote()} Los discos numerados representan ese número de lugares muy próximos. OpenStreetMap solo es tan completo como la cartografía local.`,
        source: `Colaboradores de OpenStreetMap, mediante la API Overpass, consultado el ${day}`
      };
    }
    return null;
  }

  // A street-level photo open in the map panel (Panoramax or Mapillary), copied with its credit.
  async function captureStreet() {
    if ($('photoView').hidden) throw new Error('Primero abre una foto a pie de calle.');
    const image = await loadTile($('photoViewImage').src);
    if (!image) throw new Error('El servidor que guarda esta foto no permite copiarla en el informe. Haz una captura de pantalla y pégala en el panel de fotos.');
    const k = Math.min(1, 2400 / image.naturalWidth);
    const canvas = el('canvas', { width: Math.round(image.naturalWidth * k), height: Math.round(image.naturalHeight * k) });
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const credit = `${$('photoViewCaption').firstChild.textContent.trim()} ${$('photoViewCaption').querySelector('a').href}`;
    return { src: canvas.toDataURL('image/jpeg', 0.9), caption: 'Foto a pie de calle tomada cerca', detail: credit, source: credit };
  }

  // Draws the tiles again from the map's own maths instead of copying the page, so it works when
  // the map is turned: each tile is placed by where three of its corners fall on screen.
  async function captureMap() {
    const k = MAP_SCALE;
    const size = map.getSize();
    const canvas = el('canvas', { width: size.x * k, height: size.y * k });
    const c = canvas.getContext('2d');
    c.fillStyle = '#e8e8e8';
    c.fillRect(0, 0, canvas.width, canvas.height);

    const [label, layers] = {
      street: ['Mapa de calles de OpenStreetMap', [streetLayer]],
      satellite: ['Esri World Imagery', [satelliteLayer, labelsOverlay]],
      google: ['Imágenes satelitales de Google', [googleSatelliteLayer]],
      googlemap: ['Mapa de carreteras de Google Maps', [googleMapLayer]]
    }[currentLayer];
    let drawn = 0;
    for (const layer of layers) {
      const z = layer._tileZoom;
      if (z == null) continue;
      const n = 2 ** z;
      const corners = [[0, 0], [size.x, 0], [0, size.y], [size.x, size.y]].map((p) => map.project(map.containerPointToLatLng(p), z).divideBy(256));
      const range = (axis) => [Math.floor(Math.min(...corners.map((p) => p[axis]))), Math.floor(Math.max(...corners.map((p) => p[axis])))];
      const [x0, x1] = range('x');
      const [y0, y1] = range('y');
      // Unrounded, unlike latLngToContainerPoint, so neighbouring tiles meet without gaps.
      const at = (x, y) => map.layerPointToContainerPoint(map.project(map.unproject([x * 256, y * 256], z)).subtract(map.getPixelOrigin()));
      const jobs = [];
      for (let x = x0; x <= x1; x++) {
        for (let y = Math.max(0, y0); y <= Math.min(n - 1, y1); y++) {
          const origin = at(x, y), right = at(x + 1, y), down = at(x, y + 1);
          jobs.push(loadTile(layer.getTileUrl({ x: ((x % n) + n) % n, y, z })).then((image) => ({ image, origin, right, down })));
        }
      }
      c.globalAlpha = layer.options.opacity == null ? 1 : layer.options.opacity;
      (await Promise.all(jobs)).forEach(({ image, origin, right, down }) => {
        if (!image) return;
        c.setTransform((right.x - origin.x) / 256 * k, (right.y - origin.y) / 256 * k, (down.x - origin.x) / 256 * k, (down.y - origin.y) / 256 * k, origin.x * k, origin.y * k);
        c.drawImage(image, 0, 0, 256.5, 256.5);
        drawn++;
      });
    }
    if (!drawn) throw new Error('No se pudieron leer las teselas del mapa, así que no se añadió la figura. Revisa la conexión e inténtalo de nuevo.');
    c.globalAlpha = 1;
    c.setTransform(k, 0, 0, k, 0, 0);
    drawLeafletLayers(c);
    c.setTransform(1, 0, 0, 1, 0, 0);
    const panel = drawingRouter.konvaManager.getPanel('map-overlay');
    if (panel) c.drawImage(drawingsCanvas(panel, { pixelRatio: k }), 0, 0);

    // North arrow, scale bar and attribution, each on a pale plate so they read on any imagery.
    const bearing = (typeof map.getBearing === 'function' && map.getBearing()) || 0;
    c.setTransform(k, 0, 0, k, 0, 0);
    const plate = (x, y, w, h) => { c.fillStyle = 'rgba(255,255,255,0.85)'; c.fillRect(x, y, w, h); c.fillStyle = c.strokeStyle = '#111'; };
    plate(8, 8, 34, 44);
    c.save();
    c.translate(25, 32);
    c.rotate(bearing * Math.PI / 180);
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(0, 14); c.lineTo(0, -12); c.moveTo(-5, -6); c.lineTo(0, -13); c.lineTo(5, -6);
    c.stroke();
    c.restore();
    c.textAlign = 'center';
    c.fillText('N', 25, 15);

    const centre = L.point(size.x / 2, size.y / 2);
    const metresPerPixel = map.distance(map.containerPointToLatLng(centre), map.containerPointToLatLng(centre.add([100, 0]))) / 100;
    const target = metresPerPixel * 120;
    const power = 10 ** Math.floor(Math.log10(target));
    const length = [5, 2, 1].map((step) => step * power).find((value) => value <= target);
    const barWidth = length / metresPerPixel;
    plate(8, size.y - 30, barWidth + 62, 22);
    c.fillRect(14, size.y - 21, barWidth, 3);
    c.textAlign = 'left';
    c.fillText(length >= 1000 ? `${length / 1000} km` : `${length} m`, barWidth + 20, size.y - 19);

    const credit = layers.map((layer) => layer.options.attribution).join(', ').replace(/&copy;/g, '©');
    c.font = '10px Inter, Arial, sans-serif';
    const creditWidth = c.measureText(credit).width + 10;
    plate(size.x - creditWidth, size.y - 16, creditWidth, 16);
    c.fillText(credit, size.x - creditWidth + 5, size.y - 8);

    const mapCentre = map.wrapLatLng(map.getCenter());
    const day = new Date().toISOString().slice(0, 10);
    const check = await checkFacts(day);
    let figure = canvas;
    if (check && check.chart) {
      // The terrain profile goes under the map, in the same figure.
      figure = el('canvas', { width: canvas.width, height: canvas.height + 170 * k });
      const f = figure.getContext('2d');
      f.fillStyle = '#fff';
      f.fillRect(0, 0, figure.width, figure.height);
      f.drawImage(canvas, 0, 0);
      f.drawImage(check.chart, 0, canvas.height + 24 * k, canvas.width, 140 * k);
      f.fillStyle = '#111';
      f.font = `bold ${11 * k}px Inter, Arial, sans-serif`;
      f.textBaseline = 'middle';
      f.fillText('Observador', 6 * k, canvas.height + 12 * k);
      f.textAlign = 'right';
      f.fillText('Objetivo', canvas.width - 6 * k, canvas.height + 12 * k);
    }
    return {
      src: figure.toDataURL('image/jpeg', 0.9),
      caption: check ? check.caption : '',
      detail: `${check ? `${check.detail}\n` : ''}${label}. Centro ${degrees(mapCentre)}, zoom ${map.getZoom()}${bearing ? `, ${(360 - Math.round(bearing)) % 360}° arriba` : ', norte arriba'}. Teselas consultadas el ${day}; las imágenes pueden ser anteriores.`,
      source: `${label} (${credit}), fetched ${day}${check ? `\n${check.source}` : ''}`
    };
  }

  async function sha256(dataUrl) {
    const bytes = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), (ch) => ch.charCodeAt(0));
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  }

  // The photos and their drawings as shown, cropped to the photos and drawn again at up to four
  // times the screen size so the figure is sharper than the panel.
  // What the photo figure button takes. With something selected: the photos selected (Shift adds
  // more) or under the selected drawings, plus selected drawings that are not on a photo, such as
  // text beside it. With nothing selected: every photo shown and every drawing in the panel.
  function figureSelection() {
    const panel = drawingRouter.konvaManager.getPanel('image');
    const onPhoto = (shape) => imageLayers.some((layer) => layer.id === shape.getAttr('anchorLayerId'));
    const ids = new Set(selectedLayerId == null ? [] : [selectedLayerId, ...alsoSelectedLayerIds]);
    const loose = [];
    const sel = drawingRouter.selection();
    if (sel && sel.panel.key === 'image') sel.shapes.forEach((shape) => (onPhoto(shape) ? ids.add(shape.getAttr('anchorLayerId')) : loose.push(shape)));
    if (ids.size || loose.length) return { photos: imageLayers.filter((layer) => ids.has(layer.id) && layer.visible), loose, chosen: true };
    return { photos: imageLayers.filter((layer) => layer.visible), loose: panel ? panel.orderedShapes().filter((shape) => shape.visible() && !onPhoto(shape)) : [], chosen: false };
  }

  function syncPhotoFigureButton() {
    const button = $('photoFigureBtn');
    if (!button) return;
    const { photos, loose, chosen } = figureSelection();
    // The label stays short: a long name is cut in the middle (keeping its end, often a number or
    // extension) and given in full in the tooltip; several photos are counted.
    const short = (name) => (name.length > 24 ? `${name.slice(0, 14)}…${name.slice(-8)}` : name);
    button.textContent = !chosen ? 'Añadir vista de foto al informe'
      : loose.length ? 'Añadir selección al informe'
      : photos.length > 1 ? `Añadir ${photos.length} fotos al informe` : `Añadir ${short(photos[0].name)} al informe`;
    const parts = [...photos.map((layer) => layer.name), ...(loose.length ? [`${loose.length} ${loose.length > 1 ? 'dibujos' : 'dibujo'} junto a las fotos`] : [])];
    button.title = chosen
      ? `Añade al informe, en una sola figura, ${parts.join(', ')}, con los dibujos y marcas de las fotos, con el encuadre actual. Haz Mayús+clic en fotos o dibujos para añadir o quitar más; haz clic en una parte vacía del panel para añadirlo todo.`
      : 'Añade al informe, en una sola figura, todas las fotos visibles y todos los dibujos, con el encuadre actual. Para añadir solo algunos, selecciónalos antes (Mayús+clic para varios).';
  }

  async function capturePhoto({ photos: shown, loose } = figureSelection()) {
    if (!shown.length && !loose.length) throw new Error('No hay nada que añadir. Primero añade una foto a la derecha.');
    const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    const grow = (x, y) => {
      box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x);
      box.y0 = Math.min(box.y0, y); box.y1 = Math.max(box.y1, y);
    };
    const placed = shown.map((layer) => {
      const w = layer.image.width * layer.scale, h = layer.image.height * layer.scale;
      const cx = layer.x + w / 2, cy = layer.y + h / 2;
      const turn = (layer.rotation || 0) * Math.PI / 180;
      [[-w, -h], [w, -h], [-w, h], [w, h]].forEach(([dx, dy]) => grow(
        (cx + (dx * Math.cos(turn) - dy * Math.sin(turn)) / 2) * imageZoom + imagePanX,
        (cy + (dx * Math.sin(turn) + dy * Math.cos(turn)) / 2) * imageZoom + imagePanY));
      return { layer, w, h, cx, cy, turn };
    });
    // Drawings beside the photos widen the figure to take them in, with their arrow measurements.
    const extras = loose.flatMap((shape) => [shape, shape._measurementLabel].filter((node) => node && !node.isDestroyed?.()));
    extras.forEach((node) => {
      const r = node.getClientRect();
      grow(r.x - 6, r.y - 6);
      grow(r.x + r.width + 6, r.y + r.height + 6);
    });
    const x0 = Math.max(0, Math.floor(box.x0)), y0 = Math.max(0, Math.floor(box.y0));
    const width = Math.min(imageCanvas.width, Math.ceil(box.x1)) - x0;
    const height = Math.min(imageCanvas.height, Math.ceil(box.y1)) - y0;
    if (width < 2 || height < 2) throw new Error('Lo que elegiste está fuera de la vista. Haz doble clic en el panel de fotos para recuperarlo e inténtalo de nuevo.');

    const k = Math.max(1, Math.min(4, 2400 / width));
    const canvas = el('canvas', { width: Math.round(width * k), height: Math.round(height * k) });
    const c = canvas.getContext('2d');
    c.fillStyle = '#fff';
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.setTransform(imageZoom * k, 0, 0, imageZoom * k, (imagePanX - x0) * k, (imagePanY - y0) * k);
    placed.forEach(({ layer, w, h, cx, cy, turn }) => {
      c.save();
      c.translate(cx, cy);
      c.rotate(turn);
      c.globalAlpha = layer.opacity;
      c.drawImage(layer.image, -w / 2, -h / 2, w, h);
      c.restore();
    });
    c.setTransform(1, 0, 0, 1, 0, 0);
    // Photos not chosen, with their drawings, are hidden for a moment, the way Hide in the Layers
    // list does it, and so are drawings beside the photos that were not chosen, so the figure
    // holds only what was chosen.
    const panel = drawingRouter.konvaManager.getPanel('image');
    const others = imageLayers.filter((layer) => layer.visible && !shown.includes(layer));
    const strays = panel ? panel.orderedShapes()
      .filter((shape) => shape.visible() && !loose.includes(shape) && !imageLayers.some((layer) => layer.id === shape.getAttr('anchorLayerId')))
      .flatMap((shape) => [shape, shape._measurementLabel].filter(Boolean)) : [];
    const setShown = (visible) => {
      others.forEach((layer) => { layer.visible = visible; syncDrawingsWithLayer(layer.id); });
      strays.forEach((node) => node.visible(visible));
    };
    setShown(false);
    try {
      if (panel) c.drawImage(drawingsCanvas(panel, { x: x0, y: y0, width, height, pixelRatio: k }), 0, 0);
    } finally {
      setShown(true);
    }

    const files = [];
    for (const { layer } of placed) {
      files.push(layer.image.src.startsWith('data:') ? `${layer.name} (SHA-256 ${await sha256(layer.image.src)})` : layer.name);
    }
    return {
      src: canvas.toDataURL('image/jpeg', 0.9),
      caption: '',
      detail: [
        shown.length ? `${shown.length > 1 ? 'Fotos' : 'Foto'}: ${shown.map((layer) => layer.name).join(', ')}.` : '',
        loose.length ? (shown.length ? 'Con dibujos o texto añadidos junto a las fotos en Geolocator.' : 'Dibujos o texto creados en Geolocator, sin foto.') : ''
      ].filter(Boolean).join(' '),
      source: files.join('; ')
    };
  }

  const told = []; // the messages that say where a figure went. They are gone once the report is open

  async function addExhibit(kind) {
    try {
      if (report.exhibits.length >= MAX_FIGURES) throw new Error(`Un informe admite como máximo ${MAX_FIGURES} figuras. Quita una primero.`);
      // The 3D view opens by itself in Line of sight; the figure is of the 2D map under it.
      if (kind === 'map' && mapMode === 'los' && currentView === '3d') {
        toggleMapView();
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
      if (kind === 'map' && currentView !== '2d') throw new Error('Las figuras se toman del mapa 2D. Vuelve primero al mapa.');
      report.exhibits.push(await { map: captureMap, photo: capturePhoto, street: captureStreet }[kind]());
      changed();
      render();
      told.push(showToast(`Añadida al informe como figura ${report.exhibits.length}. Abre Informe, en la barra superior, para ponerle un pie.`, { type: 'success' }));
    } catch (error) {
      console.error('Report figure failed:', error);
      showToast(error.message, { type: 'error', duration: 8000 });
    }
  }

  /* ----- The page ----- */

  function figure(exhibit, index) {
    const move = (by) => {
      const to = index + by;
      if (to < 0 || to >= report.exhibits.length) return;
      report.exhibits.splice(to, 0, report.exhibits.splice(index, 1)[0]);
      changed();
      render();
    };
    const remove = async () => {
      if (!await confirmAction(`¿Quitar la figura ${index + 1} del informe? No se podrá recuperar.`, 'Quitar')) return;
      report.exhibits.splice(index, 1);
      changed();
      render();
    };
    const button = (text, onclick, disabled = false) => el('button', { className: 'btn sm', type: 'button', textContent: text, onclick, disabled });
    return el('figure', {},
      el('img', { src: exhibit.src, alt: exhibit.caption || `Figura ${index + 1}` }),
      el('figcaption', {}, el('b', { textContent: `Figure ${index + 1}. ` }), editable('span', exhibit, 'caption', 'Di qué muestra esta figura')),
      el('p', { className: 'meta', textContent: exhibit.detail }),
      el('div', { className: 'row no-print' },
        button('Subir', () => move(-1), index === 0),
        button('Bajar', () => move(1), index === report.exhibits.length - 1),
        button('Quitar', remove)));
  }

  function keyRow(pin) {
    const feature = report.features[pin.label] || (report.features[pin.label] = { name: '', text: '' });
    const badge = el('span', { className: 'pin-badge', textContent: pin.label });
    badge.style.background = pin.colour;
    const where = [...pin.photos, ...(pin.latlng ? ['map'] : [])].join(', ');
    return el('tr', {},
      el('td', {}, badge),
      el('td', {}, editable('div', feature, 'name', 'Nombre del elemento')),
      el('td', {}, editable('div', feature, 'text', 'Qué se ve en la foto y cómo coincide con el mapa')),
      el('td', { className: 'meta' }, where, pin.latlng ? el('div', { textContent: degrees(map.wrapLatLng(pin.latlng)) }) : null));
  }

  function render() {
    const page = $('reportPage');
    if (!page) return;
    const list = pins().filter((pin) => pin.label.toUpperCase() !== 'C');
    const camera = pins().find((pin) => pin.label.toUpperCase() === 'C' && pin.latlng);

    const confidence = el('select', { className: 'confidence', onchange: () => { report.confidence = confidence.value; confidence.dataset.set = confidence.value; changed(); } },
      el('option', { value: '', textContent: 'Confianza: elige' }),
      ...CONFIDENCE.map((value) => el('option', { value, textContent: `Confianza: ${CONFIDENCE_ES[value].toLowerCase()}` })));
    confidence.value = CONFIDENCE.includes(report.confidence) ? report.confidence : '';
    confidence.dataset.set = confidence.value;
    confidence.setAttribute('aria-label', 'Confianza en la conclusión');

    const draft = el('button', { className: 'btn sm no-print', type: 'button', textContent: 'Redactar desde este proyecto', title: 'Escribe una primera versión a partir de las figuras, fotos y marcas de coincidencia, para que la edites', onclick: draftMethodology });
    const sources = [...new Set(report.exhibits.flatMap((exhibit) => exhibit.source.split('\n')).filter(Boolean))];
    page.replaceChildren(
      editable('h1', report, 'title', 'Título del informe'),
      editable('p', report, 'claim', 'Qué se verifica: la foto o el video, de dónde salió y qué se afirma sobre dónde se tomó', 'lead'),
      el('section', { className: 'report-verdict' },
        el('h2', { textContent: 'Conclusión' }),
        confidence,
        editable('p', report, 'conclusion', 'Dónde se tomó y las razones principales'),
        camera
          ? el('p', {}, el('b', { textContent: 'Posición de la cámara: ' }), `${degrees(map.wrapLatLng(camera.latlng))} (latitud, longitud, WGS 84)`)
          : el('p', { className: 'hint no-print', textContent: 'Para indicar aquí la posición de la cámara, elige la herramienta Coincidencia, pulsa Cámara a su lado y, en modo Dibujar, haz clic en el mapa donde estaba la cámara.' })),
      el('section', {},
        el('h2', { textContent: 'Metodología' }),
        editable('p', report, 'methodology', 'Cómo se puso a prueba la ubicación: qué se comparó, con qué imágenes y datos, y qué comprobaciones se hicieron'),
        draft),
      el('section', { className: 'report-figures' },
        ...(report.exhibits.length
          ? report.exhibits.map(figure)
          : [el('p', { className: 'hint no-print', textContent: 'Todavía no hay figuras. Vuelve a la mesa de trabajo, prepara el mapa o la foto como deba verse la figura y usa Añadir mapa al informe o Añadir vista de foto al informe.' })])),
      el('section', {},
        el('h2', { textContent: 'Elementos coincidentes' }),
        list.length
          ? el('table', { className: 'report-key' },
            el('thead', {}, el('tr', {}, ...['', 'Elemento', 'Qué coincide', 'Marcado en'].map((text) => el('th', { textContent: text })))),
            el('tbody', {}, ...list.map(keyRow)))
          : el('p', { className: 'hint no-print', textContent: 'Todavía no hay marcas de coincidencia. Con la herramienta Coincidencia, el círculo numerado al final de las herramientas de dibujo, haz clic en un elemento en cada foto donde aparezca y en el mapa (en modo Dibujar). Aquí se listará cada elemento.' })),
      el('section', {},
        el('h2', { textContent: 'Límites' }),
        editable('p', report, 'limits', 'Lo que esto no establece y qué podría cambiar la conclusión')),
      el('section', {},
        el('h2', { textContent: 'Fuentes' }),
        sources.length ? el('ul', {}, ...sources.map((text) => el('li', { textContent: text }))) : null,
        editable('p', report, 'author', 'Preparado por'),
        el('p', { className: 'meta', textContent: `Preparado con Geolocator (Investigations Lab). Impreso el ${new Date().toISOString().slice(0, 10)}.` })));
  }

  // A first version of the methodology, from what the project holds. Only what can be read from
  // the figures and pins is stated; the rest is for the author to add.
  async function draftMethodology() {
    if (report.methodology && !await confirmAction('¿Sustituir el texto de metodología por un borrador nuevo de este proyecto?', 'Sustituir')) return;
    const sources = report.exhibits.map((exhibit) => exhibit.source).join('\n');
    const has = (text) => sources.includes(text);
    const list = (items) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} y ${items.at(-1)}` : items[0] || '');
    const photos = imageLayers.filter((layer) => !/protractor|transportador/i.test(layer.name)).map((layer) => layer.name);
    const backgrounds = ['Mapa de calles de OpenStreetMap', 'Esri World Imagery', 'Mapa de carreteras de Google Maps', 'Imágenes satelitales de Google'].filter(has);
    const features = pins().filter((pin) => pin.label.toUpperCase() !== 'C');
    const both = features.filter((pin) => pin.photos.length && pin.latlng);
    const dates = [...new Set(sources.match(/(?:consultad[oa]s? el|fetched) \d{4}-\d\d-\d\d/g) || [])].map((text) => text.slice(-10));
    const parts = [];
    if (photos.length || backgrounds.length) {
      parts.push(`${photos.length ? `${photos.length > 1 ? 'Las fotos' : 'La foto'} ${list(photos)} ${photos.length > 1 ? 'se compararon' : 'se comparó'}` : 'El material se comparó'} con ${backgrounds.length ? list(backgrounds) : 'imágenes de mapas'} en Geolocator.`);
    }
    if (features.length) {
      parts.push(`Se ${features.length > 1 ? 'identificaron' : 'identificó'} ${features.length} ${features.length > 1 ? 'elementos visibles' : 'elemento visible'} en ${photos.length > 1 ? 'las fotos' : 'la foto'}${both.length ? `, ${both.length} de ellos también en el mapa` : ''}. Cada uno lleva el mismo número en las figuras y aparece en Elementos coincidentes con su posición.`);
    }
    if (has('Mapterhorn')) parts.push('La línea de visión entre la posición de la cámara y el objetivo se comprobó con el modelo de elevación Mapterhorn (unos 20 m por píxel). Representa el terreno desnudo, sin edificios ni árboles, y tiene en cuenta la curvatura de la Tierra y la refracción normal.');
    if (has('SunCalc')) parts.push('La posición del sol y la dirección de las sombras se calcularon con SunCalc para el lugar, la fecha y la hora indicados en la figura, para compararlas con las sombras del material.');
    if (has('Overpass')) parts.push('Los elementos cartografiados en OpenStreetMap alrededor del lugar se listaron mediante la API Overpass. OpenStreetMap solo es tan completo como la cartografía local.');
    if (has('Panoramax')) parts.push('Se compararon con el material fotos a pie de calle publicadas en Panoramax cerca del lugar; cada una se acredita en su figura.');
    if (dates.length) parts.push(`Las teselas y los datos del mapa se obtuvieron el ${list(dates)}. La fecha de captura de las imágenes satelitales varía según la zona y no siempre se conoce.`);
    if (!parts.length) {
      showToast('Todavía no hay nada con qué redactar. Añade primero figuras o marcas de coincidencia.', { type: 'error' });
      return;
    }
    report.methodology = parts.join('\n\n');
    changed();
    render();
  }

  function openReport() {
    render();
    told.splice(0).forEach((toast) => toast.remove());
    $('reportView').hidden = false;
    document.body.classList.add('report-open');
  }

  function closeReport() {
    $('reportView').hidden = true;
    document.body.classList.remove('report-open');
  }

  // From a project file or the copy kept in the browser: only the known fields, as text.
  function set(data) {
    const text = (value) => (typeof value === 'string' ? value : '');
    report = blank();
    if (data && typeof data === 'object') {
      TEXT_FIELDS.forEach((key) => { report[key] = text(data[key]); });
      report.exhibits = (Array.isArray(data.exhibits) ? data.exhibits : [])
        .filter((item) => item && /^data:image\/jpeg;base64,/.test(item.src))
        .slice(0, MAX_FIGURES)
        .map((item) => ({ src: item.src, caption: text(item.caption), detail: text(item.detail), source: text(item.source) }));
      Object.entries(data.features && typeof data.features === 'object' ? data.features : {}).forEach(([key, item]) => {
        if (item) report.features[key] = { name: text(item.name), text: text(item.text) };
      });
    }
    render();
  }

  window.addExhibit = addExhibit;
  window.syncPhotoFigureButton = syncPhotoFigureButton;
  window.openReport = openReport;
  window.closeReport = closeReport;
  window.GeolocatorReport = { get: () => report, set };
})();
