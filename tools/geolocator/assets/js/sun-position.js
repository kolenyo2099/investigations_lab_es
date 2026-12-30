/* ========== SUN POSITION (SunCalc, computed in the browser) ========== */
(function(global) {
  const RAD = Math.PI / 180;

  // SunCalc gives azimuth in radians from south, positive toward west. Convert to a compass bearing.
  function sunAt(date, lat, lng) {
    const pos = global.SunCalc.getPosition(date, lat, lng);
    return { azimuth: (pos.azimuth / RAD + 180 + 360) % 360, altitude: pos.altitude / RAD };
  }

  // A local clock time at a fixed offset from UTC, as an instant.
  function localToDate(day, time, offsetHours) {
    const [y, m, d] = day.split('-').map(Number);
    const [hh, mm] = (time || '12:00').split(':').map(Number);
    return new Date(Date.UTC(y, m - 1, d, hh, mm) - offsetHours * 3600000);
  }

  function localParts(date, offsetHours) {
    const shifted = new Date(date.getTime() + offsetHours * 3600000).toISOString();
    return { day: shifted.slice(0, 10), time: shifted.slice(11, 16) };
  }

  function angleDiff(a, b) {
    const d = Math.abs(a - b) % 360;
    return d > 180 ? 360 - d : d;
  }

  function formatOffset(offsetHours) {
    const sign = offsetHours < 0 ? '-' : '+';
    const abs = Math.abs(offsetHours);
    const h = Math.floor(abs);
    const m = Math.round((abs - h) * 60);
    return `UTC${sign}${h}${m ? ':' + String(m).padStart(2, '0') : ''}`;
  }

  // Times when the sun stands opposite a measured shadow bearing (and, optionally, at a given height).
  // Scans in 2-minute steps and merges consecutive matching samples into windows.
  function findCandidates({ lat, lng, day, offset, shadowBearing, tolerance = 3, elevation = null, wholeYear = false }) {
    const target = (shadowBearing + 180) % 360;
    const days = [];
    if (wholeYear) {
      const year = Number(day.slice(0, 4));
      for (let t = Date.UTC(year, 0, 1); new Date(t).getUTCFullYear() === year; t += 86400000) days.push(new Date(t).toISOString().slice(0, 10));
    } else {
      days.push(day);
    }
    const windows = [];
    const stepMs = 120000;
    days.forEach((d) => {
      const start = localToDate(d, '00:00', offset).getTime();
      let current = null;
      for (let t = start; t < start + 86400000; t += stepMs) {
        const date = new Date(t);
        const sun = sunAt(date, lat, lng);
        const azOff = angleDiff(sun.azimuth, target);
        const ok = sun.altitude > 0 && azOff <= tolerance && (elevation == null || Math.abs(sun.altitude - elevation) <= tolerance);
        if (ok) {
          const score = azOff + (elevation == null ? 0 : Math.abs(sun.altitude - elevation));
          if (!current) current = { day: d, start: date, end: date, best: { date, score, ...sun } };
          current.end = date;
          if (score < current.best.score) current.best = { date, score, ...sun };
        } else if (current) {
          windows.push(current);
          current = null;
        }
      }
      if (current) windows.push(current);
    });
    return windows;
  }

  global.SunMath = { sunAt, localToDate, localParts, angleDiff, findCandidates, formatOffset };
})(typeof window !== 'undefined' ? window : globalThis);

if (typeof document !== 'undefined') (function() {
  const sunLayer = L.layerGroup();
  let sunPoint = null;
  let offsetTouched = false;
  const $ = (id) => document.getElementById(id);

  function today() {
    return new Date().toISOString().slice(0, 10);
  }

  function readOffset() {
    const value = Number($('sunUtcOffset').value);
    return Number.isFinite(value) ? value : 0;
  }

  function destination(latlng, bearing, metres) {
    const p = turf.destination([latlng.lng, latlng.lat], metres / 1000, bearing > 180 ? bearing - 360 : bearing, { units: 'kilometers' });
    return [p.geometry.coordinates[1], p.geometry.coordinates[0]];
  }

  function drawSun() {
    if (!sunPoint) return;
    const day = $('sunDate').value || today();
    const time = $('sunTime').value || '12:00';
    const offset = readOffset();
    const date = SunMath.localToDate(day, time, offset);
    const latlng = sunPoint;
    const sun = SunMath.sunAt(date, latlng.lat, latlng.lng);
    const times = SunCalc.getTimes(date, latlng.lat, latlng.lng);

    sunLayer.clearLayers();
    const bounds = map.getBounds();
    const length = Math.max(50, bounds.getNorthWest().distanceTo(bounds.getSouthEast()) / 3);
    L.marker(latlng, { icon: LeafletIconAssets.createIcon('orange') }).addTo(sunLayer);
    const line = (end, words, style, wordsAt) => {
      L.polyline([latlng, end], { color: '#fff', weight: style.weight + 3, opacity: 0.7 }).addTo(sunLayer); // a light edge, so that it can be seen on dark pictures too
      const l = L.polyline([latlng, end], style).addTo(sunLayer);
      if (wordsAt) l.getCenter = () => L.latLng(wordsAt);
      l.bindTooltip(words, { permanent: true, direction: 'center', className: 'sun-label' });
    };
    line(destination(latlng, sun.azimuth, length), 'Hacia el sol', { color: '#f0a03c', weight: 4, opacity: sun.altitude > 0 ? 0.95 : 0.35 });
    if (sun.altitude > 0) {
      // The words stand at its far end, so that the line can be compared with an arrow or a shadow at the point.
      const end = destination(latlng, (sun.azimuth + 180) % 360, length * 0.6);
      line(end, 'Las sombras caen hacia aquí', { color: '#0b1f3a', weight: 3, dashArray: '8,6' }, end);
    }

    const zone = SunMath.formatOffset(offset);
    const local = (d) => (d && !Number.isNaN(d.getTime()) ? SunMath.localParts(d, offset).time : 'ninguna');
    const readout = $('sunReadout');
    readout.replaceChildren();
    if (sun.altitude > 0) {
      const ratio = 1 / Math.tan(sun.altitude * Math.PI / 180);
      readout.append(`A las ${time} (${zone}) del ${day} el sol estaba a `, bold(`${sun.altitude.toFixed(1)}°`), ' sobre el horizonte, con un rumbo de ', bold(`${Math.round(sun.azimuth)}°`),
        `. Las sombras apuntaban hacia ${Math.round((sun.azimuth + 180) % 360)}°, y un poste de 10 m proyectaba una sombra de unos ${(10 * ratio).toFixed(1)} m. Amanecer: ${local(times.sunrise)}; atardecer: ${local(times.sunset)}.`);
    } else {
      readout.append(`A las ${time} (${zone}) del ${day} el sol estaba bajo el horizonte (${sun.altitude.toFixed(1)}°), así que nada proyectaba sombra solar. Amanecer: ${local(times.sunrise)}; atardecer: ${local(times.sunset)}.`);
    }
  }

  function bold(text) {
    const b = document.createElement('b');
    b.textContent = text;
    return b;
  }

  function handleSunClick(latlng) {
    sunPoint = latlng;
    if (!map.hasLayer(sunLayer)) sunLayer.addTo(map);
    if (!offsetTouched) $('sunUtcOffset').value = String(Math.round(latlng.lng / 15));
    $('status').textContent = '';
    drawSun();
    if ($('sunCandidates').childElementCount) findSunCandidates();
    markProjectDirty();
  }

  // The check as project files keep it: the point and the fields. Results are computed again.
  window.SunState = {
    get: () => (sunPoint ? { point: [sunPoint.lat, sunPoint.lng], date: $('sunDate').value, time: $('sunTime').value, offset: readOffset(), bearing: $('shadowBearing').value } : null),
    set(state) {
      sunPoint = state ? L.latLng(state.point) : null;
      sunLayer.clearLayers();
      $('sunCandidates').replaceChildren();
      $('sunReadout').textContent = 'Haz clic en el mapa para colocar el punto.';
      if (!state) return;
      $('sunDate').value = state.date;
      $('sunTime').value = state.time;
      $('sunUtcOffset').value = String(state.offset);
      $('shadowBearing').value = state.bearing;
      offsetTouched = true;
      if (mapMode === 'sun') restoreSunMode(); else drawSun();
    }
  };

  function findSunCandidates() {
    const out = $('sunCandidates');
    out.replaceChildren();
    const bearing = Number($('shadowBearing').value);
    if (!sunPoint) {
      out.append(para('Primero haz clic en el mapa para fijar el lugar.'));
      return;
    }
    if ($('shadowBearing').value === '' || !Number.isFinite(bearing) || bearing < 0 || bearing > 360) {
      out.append(para('Escribe un rumbo de sombra entre 0 y 360 grados.'));
      return;
    }
    const tolerance = Math.max(0.5, Math.min(20, Number($('sunTolerance').value) || 3));
    const elevRaw = $('sunElevationTarget').value;
    const elevation = elevRaw === '' ? null : Number(elevRaw);
    const wholeYear = $('sunWholeYear').checked;
    const offset = readOffset();
    const day = $('sunDate').value || today();
    const windows = SunMath.findCandidates({ lat: sunPoint.lat, lng: sunPoint.lng, day, offset, shadowBearing: bearing, tolerance, elevation, wholeYear });
    const zone = SunMath.formatOffset(offset);
    const scope = wholeYear ? `durante ${day.slice(0, 4)}` : `el ${day}`;
    const height = elevation == null ? '' : ` con el sol a ${elevation}° de altura`;
    if (!windows.length) {
      out.append(para(`Ninguna hora ${scope} pone las sombras a ${bearing}°${height}, con un margen de ${tolerance}°. Revisa el rumbo, amplía la tolerancia o busca en todo el año en Más opciones.`));
      return;
    }
    out.append(para(`${windows.length} ${windows.length === 1 ? 'intervalo' : 'intervalos'} ${scope} con las sombras a ${bearing}°${height}, con un margen de ${tolerance}°. Las horas son locales, en ${zone}. Haz clic en uno para verlo en el mapa.`));
    const list = document.createElement('ol');
    windows.slice(0, 60).forEach((w) => {
      const li = document.createElement('li');
      const best = SunMath.localParts(w.best.date, offset);
      const start = SunMath.localParts(w.start, offset).time;
      const end = SunMath.localParts(w.end, offset).time;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'lnk';
      button.textContent = `${wholeYear ? best.day + ', ' : ''}${start === end ? start : `${start} a ${end}`}, mejor a las ${best.time} (sol a ${w.best.altitude.toFixed(1)}°)`;
      button.addEventListener('click', () => {
        $('sunDate').value = best.day;
        $('sunTime').value = best.time;
        drawSun();
      });
      li.append(button);
      list.append(li);
    });
    out.append(list);
    if (windows.length > 60) out.append(para(`Solo se muestran los primeros 60 de ${windows.length}. Añade la altura del sol en Más opciones para acotarlos.`));
  }

  function para(text) {
    const p = document.createElement('p');
    p.textContent = text;
    return p;
  }

  function useMeasuredElevation() {
    const angle = drawingRouter.sunMeasurement.lastAngle;
    if (!Number.isFinite(angle)) {
      showToast('Primero asigna en la foto una flecha de altura y una de sombra.', { type: 'error' });
      return;
    }
    $('sunElevationTarget').value = angle.toFixed(1);
    $('sunWholeYear').checked = true;
    findSunCandidates();
  }

  function detachSunMode() {
    if (map.hasLayer(sunLayer)) map.removeLayer(sunLayer);
  }

  function restoreSunMode() {
    if (sunPoint) {
      sunLayer.addTo(map);
      drawSun();
    }
  }

  $('sunDate').value = today();
  $('sunTime').value = '12:00';
  $('sunUtcOffset').value = '0';
  $('sunUtcOffset').addEventListener('input', () => { offsetTouched = true; drawSun(); markProjectDirty(); });
  ['sunDate', 'sunTime'].forEach((id) => $(id).addEventListener('change', () => { drawSun(); markProjectDirty(); }));
  $('shadowBearing').addEventListener('change', () => markProjectDirty());
  $('shadowBearing').addEventListener('keydown', (e) => { if (e.key === 'Enter') findSunCandidates(); });
  map.on('zoomend', () => { if (mapMode === 'sun') drawSun(); });

  window.handleSunClick = handleSunClick;
  window.findSunCandidates = findSunCandidates;
  window.useMeasuredElevation = useMeasuredElevation;
  window.detachSunMode = detachSunMode;
  window.restoreSunMode = restoreSunMode;
})();
