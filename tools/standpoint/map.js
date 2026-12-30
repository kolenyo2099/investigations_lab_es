// The map: streets or satellite, the outlines of buildings, snapping to their corners, and the photo laid on the ground.
import { handles } from './handles.js';
import { open } from './model.js';
import { tiles } from './pictures.js';
const VENDOR = '../geolocator/assets/vendor/maplibre-gl/', empty = { type: 'FeatureCollection', features: [] };
const poly = (rings, properties = {}) => ({ type: 'Feature', properties, geometry: { type: 'Polygon', coordinates: rings.map(r => [...open(r), r[0]]) } });
const OSM = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> (colaboradores)'; // the map shows a credit once when a longer one holds it
const STYLE = () => ({ version: 8,
  sources: {
    map: { type: 'raster', tileSize: 256, maxzoom: 19, tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], attribution: OSM },
    satellite: { type: 'raster', tileSize: 256, maxzoom: 19, tiles: [tiles('now')], attribution: 'Imágenes &copy; Esri' },
    houses: { type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution: OSM + ', <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">&copy; OpenMapTiles</a>' },
    own: { type: 'geojson', data: empty }
  },
  layers: [
    { id: 'ground', type: 'background', paint: { 'background-color': '#e9ebe8' } },
    { id: 'map', type: 'raster', source: 'map' }, { id: 'satellite', type: 'raster', source: 'satellite', layout: { visibility: 'none' } },
    { id: 'own', type: 'fill', source: 'own', paint: { 'fill-color': ['coalesce', ['get', 'color'], 'rgba(0,0,0,0)'] } },
    { id: 'own-line', type: 'line', source: 'own', filter: ['!=', ['get', 'flat'], true], paint: { 'line-color': '#1747a6', 'line-width': 1.6 } },
    { id: 'houses', type: 'line', source: 'houses', 'source-layer': 'building', minzoom: 14, paint: { 'line-color': '#1747a6', 'line-width': ['interpolate', ['linear'], ['zoom'], 15, .5, 18, 1.8] } }
  ] });

export async function mapPane(box, on, view, plain) { // on: { click(lnglat, exact), start(), moved(h), done(h, went), draw(), rest(), turned(degrees), found(), waits(), trouble(text) }; plain: a drawn street without a background map
  const gl = await import(new URL(VENDOR + 'maplibre-gl.mjs', import.meta.url).href); if (!document.getElementById('gl-css')) { const l = document.createElement('link'); l.id = 'gl-css'; l.rel = 'stylesheet'; l.href = new URL(VENDOR + 'maplibre-gl.css', import.meta.url).href; document.head.append(l); }
  const style = STYLE(); if (plain) { for (const s of ['map', 'satellite', 'houses']) delete style.sources[s]; style.layers = style.layers.filter(l => !['map', 'satellite', 'houses'].includes(l.id)); }
  const svg = box.querySelector('svg'), map = new gl.Map({ locale: { 'AttributionControl.ToggleAttribution': 'Mostrar u ocultar créditos', 'Map.Title': 'Mapa' }, container: box.querySelector('.gl'), style, center: view.c, zoom: view.z, maxZoom: 21, maxPitch: 0, renderWorldCopies: false, attributionControl: false, canvasContextAttributes: { preserveDrawingBuffer: true, antialias: true } });
  map.addControl(new gl.AttributionControl({ compact: box.clientWidth < 900 })); map.addControl(new gl.ScaleControl({ maxWidth: 90 }), 'bottom-left'); box.parentElement.addEventListener('pointerdown', (e) => { if (!e.target.closest('button,a,label,input,summary')) setTimeout(() => box.querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show'), 300); }); /* the credits make way once someone is at work in one of the pictures, and stay behind their button. Not when a button is pressed: it would move away under the finger */ map.dragRotate.disable(); map.touchPitch.disable(); map.keyboard.disableRotation(); map.doubleClickZoom.disable();
  const at = (q) => { const p = map.project(q); return [p.x, p.y]; }, to = (x, y) => map.unproject([x, y]).toArray(), from = (e) => { const r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  let blocks = [], spots = [], reach = 1, shown = true; // reach: how far a corner of an outline draws a click to itself. On a satellite picture only a click right on it counts, everything else stays where it was clicked
  // Every tile reaches a little into the next one, and outlines are cut off where it ends. So a house can come twice, and only corners inside the tile's own square are real.
  const inside = ([x, y], t) => { const n = 2 ** t.z, a = (x + 180) / 360 * n - t.x, b = (1 - Math.asinh(Math.tan(y * Math.PI / 180)) / Math.PI) / 2 * n - t.y; return a >= 0 && a <= 1 && b >= 0 && b <= 1; };
  const seen = new Map(), add = (rings, more = {}, tile) => {
    const l = [180, 90, -180, -90]; for (const [x, y] of rings[0]) { l[0] = Math.min(l[0], x); l[1] = Math.min(l[1], y); l[2] = Math.max(l[2], x); l[3] = Math.max(l[3], y); } const k = l.map(v => v.toFixed(6)).join() + rings[0].length; if (seen.has(k)) return 0;
    const spots = rings.flatMap(open).filter(q => !tile || inside(q, tile)); if (!spots.length) return 0; seen.set(k, { rings, ...more, spots }); return 1;
  };
  const keep = () => { blocks = [...seen.values()]; spots = blocks.flatMap(b => b.spots); on.found(); };
  const read = new Set(), gather = () => { // the outlines loaded so far are kept, so that looking elsewhere on the map does not lose them; every tile is read once
    if (plain || map.getZoom() < 14 || !map.getSource('houses')) return; let n = 0; const now = new Set();
    for (const f of map.querySourceFeatures('houses', { sourceLayer: 'building' })) { const t = f.tile, k = `${t.z}/${t.x}/${t.y}`; if (t.z < 14 || read.has(k)) continue; now.add(k); if (f.properties.render_min_height > 0) continue; const g = f.geometry; for (const r of g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []) n += add(r, {}, t); }
    now.forEach(k => read.add(k)); if (n) keep();
  };
  const snap = (x, y, touch) => { if (!shown) return null; const r = (touch ? 24 : 14) * reach, c = [[-r, -r], [r, -r], [r, r], [-r, r]].map(([a, b]) => to(x + a, y + b)), side = (f, i) => f(...c.map(q => q[i])), w = side(Math.min, 0), e = side(Math.max, 0), s = side(Math.min, 1), n = side(Math.max, 1); let best = null, d = r; for (const q of spots) if (q[0] > w && q[0] < e && q[1] > s && q[1] < n) { const p = at(q), k = Math.hypot(p[0] - x, p[1] - y); if (k < d) { d = k; best = q; } } return best; };
  const tap = (x, y, e) => { const h = !on.waits() && H.hit(x, y); if (h) return on.done(h, false); const q = snap(x, y, e.pointerType === 'touch'); on.click(q || to(x, y), !!q); };
  const H = handles(svg, { from, start: on.start, moved: on.moved, done: on.done, beside: tap, waits: on.waits });
  svg.addEventListener('pointerdown', (e) => { const g = e.target.closest?.('.h'); if (!g || e.button) return; const h = H.near(...from(e), e.pointerType === 'mouse' ? 15 : 26) || H.now(g.dataset.id); e.preventDefault(); e.stopPropagation(); if (h.move && !h.fixed) H.hold(h, e); }); // or by its number
  svg.addEventListener('wheel', (e) => { e.preventDefault(); last = null; map.zoomTo(map.getZoom() - e.deltaY * (e.deltaMode ? .06 : .002), { around: map.unproject(from(e)), animate: false }); }, { passive: false });
  map.on('click', (e) => { if (e.originalEvent.target.closest?.('.h')) return; tap(e.point.x, e.point.y, e.originalEvent); });
  const ring = svg.querySelector('.snap'); map.on('mousemove', (e) => { const q = snap(e.point.x, e.point.y); ring.style.display = q ? '' : 'none'; if (q) { const [x, y] = at(q); ring.setAttribute('transform', `translate(${x} ${y})`); } }); map.on('mouseout', () => { ring.style.display = 'none'; });
  map.on('render', on.draw); map.on('rotate', () => on.turned(map.getBearing())); map.on('idle', () => { gather(); on.rest(); }); map.on('moveend', on.rest); map.on('sourcedata', (e) => { if (e.sourceId === 'houses' && e.isSourceLoaded) gather(); });
  let told = false; map.on('error', (e) => { if (e.sourceId === 'satellite') map.setPaintProperty('satellite', 'raster-opacity', 1); /* no picture this fine: drawing again makes the map ask for the next coarser one */ if (e.sourceId === 'houses' && !told) { told = true; on.trouble('No se pudieron cargar los contornos de los edificios. Aún puedes marcar puntos a mano, en el mapa o en la imagen satelital.'); } });
  await new Promise(ok => map.once('styledata', ok));
  let last = null, size = ''; const room = () => `${box.clientWidth} ${box.clientHeight}`; // last: what an overview showed, as long as nobody has moved the map since
  const go = (c, z, still, bearing = map.getBearing()) => { last = null; size = room(); map.resize(); map[still || Math.abs(z - map.getZoom()) > 4 || !map.getBounds().contains(c) ? 'jumpTo' : 'easeTo']({ center: c, zoom: z, bearing, duration: 600 }); }; // over a longer way the map jumps: gliding would ask the servers for hundreds of pictures nobody looks at. If the pane changes its size on the way, the map lands beside the place, so the page is brought up to date first
  const fit = (l, still, bearing = map.getBearing(), wide = 1, most = 20, gap = 36) => { // all of it in view, as large as it goes, whichever way the map is turned, and no mark under a button. wide: how much more is shown around it, and then a small pane may hide some; most: how far it zooms in; gap: room for the numbers of the marks
    if (!box.clientWidth) { last = [l, bearing, wide, most, gap]; return; } // out of sight, on another screen: once it is back
    const r = box.getBoundingClientRect(), side = (s) => box.querySelector(s).getBoundingClientRect(), top = side('.tl').bottom - r.top + gap, bottom = r.bottom - side('.br').top + gap, k = Math.min(1, (wide > 1 && r.height < 240 ? .3 : gap < 36 ? .68 : .55) * r.height / (top + bottom)), a = bearing * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), q = l.map(q => gl.MercatorCoordinate.fromLngLat(q)).map(m => [m.x * c + m.y * s, m.y * c - m.x * s]);
    const [x0, y0, x1, y1] = [Math.min, Math.max].flatMap(f => [0, 1].map(i => f(...q.map(v => v[i])))), h = r.height - (top + bottom) * k, z = Math.min(most, Math.log2(Math.min((r.width - 90 * k) / (x1 - x0 || 1e-12), h / (y1 - y0 || 1e-12)) / 512 / wide)), x = (x0 + x1) / 2, y = (y0 + y1) / 2 + (r.height / 2 - top * k - h / 2) / 512 / 2 ** z; go(new gl.MercatorCoordinate(x * c - y * s, x * s + y * c).toLngLat().toArray(), z, still, bearing); last = [l, bearing, wide, most, gap];
  };
  for (const t of ['movestart', 'wheel']) map.on(t, (e) => { if (e.originalEvent) last = null; }); /* the start of a movement does not always tell that it comes from the wheel */ map.on('resize', () => { if (size === (size = room())) return; if (last) fit(last[0], true, ...last.slice(1)); }); // an overview stays one when the pane changes its size, as it does on a phone
  let laid = null, sky = 'now'; const lay = (url, [w, s, e, n] = []) => { if (laid) { map.removeLayer('laid'); map.removeSource('laid'); URL.revokeObjectURL(laid); } laid = url; if (url) { map.addSource('laid', { type: 'image', url, coordinates: [[w, n], [e, n], [e, s], [w, s]] }); map.addLayer({ id: 'laid', type: 'raster', source: 'laid', paint: { 'raster-opacity': .85, 'raster-fade-duration': 0 } }, 'own-line'); } }; // the photo as seen from above
  const frame = () => new Promise(ok => { map.once('render', () => ok(map.getCanvas())); map.triggerRepaint(); });
  return {
    map, svg, at, to, snap, lay, sync: H.sync, focus: H.focus, get blocks() { return blocks; }, view: () => ({ c: map.getCenter().toArray(), z: map.getZoom(), turn: map.getBearing() }), turn: (b) => { if (last) last[1] = b; map.easeTo({ bearing: b, duration: 500 }); }, zoom: (d) => { last = null; map.zoomTo(map.getZoom() + d); }, bare: () => { if (plain || map.getZoom() < 16 || !map.isSourceLoaded('houses')) return false; const b = map.getBounds(); return !spots.some(q => b.contains(q)); }, // close enough to see buildings, and none is drawn
    own(l, extra = []) { map.getSource('own').setData({ type: 'FeatureCollection', features: [...extra.map(b => poly(b.rings, { color: b.color, flat: true })), ...l.map(b => poly(b.rings, { color: b.color }))] }); for (const b of l) add(b.rings, b); keep(); }, // outlines that come with a sample or a saved project
    base(id, pic) { if (plain) return; reach = id === 'satellite' ? .4 : 1; if (pic !== sky) map.getSource('satellite').setTiles([tiles(sky = pic)]); for (const k of ['map', 'satellite']) map.setLayoutProperty(k, 'visibility', k === id ? 'visible' : 'none'); map.setPaintProperty('houses', 'line-color', id === 'satellite' ? 'rgba(255,255,255,.7)' : '#1747a6'); }, // on a satellite picture they stay in the background: yellow is for what matters now
    lines(v) { if (v === shown) return; shown = v; for (const l of plain ? ['own-line'] : ['own-line', 'houses']) map.setLayoutProperty(l, 'visibility', v ? 'visible' : 'none'); }, // outlines that are not shown draw no click to themselves either
    go, fit, mine: () => last ? null : { c: map.getCenter().toArray(), z: map.getZoom() }, // how someone left the map, unless it still shows an overview
    async over(a, b) { // the ground between two spots as a picture, north up: { img, box: [west, south, east, north] }
      last = null; map.resize(); map.jumpTo({ ...map.cameraForBounds([a, b], { bearing: 0, padding: 0 }), bearing: 0 }); await Promise.race([new Promise(ok => map.once('idle', ok)), new Promise(ok => setTimeout(ok, 5000))]);
      const src = await frame(), c = document.createElement('canvas'), l = map.getBounds(); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); return { img: c, box: [l.getWest(), l.getSouth(), l.getEast(), l.getNorth()] };
    }, frame, away: () => map.remove()
  };
}
