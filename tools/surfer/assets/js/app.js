import { normalizeRawData } from './normalization.js';
import { safeMax, safeMin, escapeHtml, escapeAttr, getPostKey } from './utils.js';
import {
  filterData,
} from './analytics.js';
import {
  networkMetricsCache,
  communityDetectionCache,
  ProgressiveFileLoader,
  buildColumnarIndex,
  filterColumnarIndices,
  materializePostsByIndices,
  perfMonitor
} from './performance-utils.js';
import {
  extractMentionNetwork,
  extractCoHashtagNetwork,
  extractUserHashtagNetwork,
  extractHashtagNetwork,
  extractPhotoTagNetwork,
  extractLocationNetwork,
  extractUrlCoshareNetwork,
  extractRepostNetwork
} from './network-extraction.js';
import { generateInvestigationReport, generateCSVReport } from './report-generator.js';
import { VisualizationManager, NODE_TYPE_COLORS, communityColors } from './visualization.js';
import { calculateNetworkMetrics, detectCommunities } from './community-detection.js';
import { postEngagement, normalizeUserIdentifier, safeExternalUrl, postMatchesNode } from './post-utils.js';
import {
  rawData, filteredData, columnarDataIndex, filteredIndices,
  graphData, nodes, communities, cibDetection, networkMetrics,
  vizManager, isRestoring, idToNode, adjacency, hoveredNode,
  comparisonState, csvData, csvMapping, repeatsDropped,
  setCsvData, setCsvMapping,
  setRawData, setFilteredData, setColumnarDataIndex, setFilteredIndices,
  setGraphData, setNodes, setCommunities, setCibDetection, setNetworkMetrics,
  setVizManager, setIsRestoring, setIdToNode, setAdjacency, setHoveredNode,
  setRepeatsDropped
} from './state.js';
import {
  parseTimestamp,
  convertCSVToUnified,
  calculateStatsChunked,
  sanitizeForJSON,
  sanitizeGraphData,
  saveCheckpoint,
  clearCheckpoint,
  getCheckpoint,
  buildProjectParts,
  emergencySaveAsCSV
} from './data-loader.js';
import {
  detectCIB,
  showDetection,
  applyCibFlags
} from './cib-controller.js';
import { updateStatCards, updateCoach, renderLegend, openAccount, openNodeModal, showNodeInfo, initModalListeners, displayMetrics } from './ui-controller.js';
import { TableView } from './table-view.js';
import { TimelineView } from './timeline-view.js';
import { generateCoordinatedCluster, buildDetectionReportCard } from './synthetic-injection.js';
import { toast, confirmDialog } from './notifications.js';
import { timePrecision } from './co-action.js';
import { SIGNAL_INFO, about, canCompare, fmtWindow, networkOf, packDetection, plural, unpackDetection } from './evidence.js';
import { setVerdicts, setDataFile, markVerdictsSaved } from './verdicts.js';
// The Graph renderer lives in visualization.js, which imports the vendored
// cosmos.gl bundle (assets/js/vendor/) — no runtime CDN fetch.

// CIB Worker is now managed internally by cib-controller.js (created on demand,
// health-checked via ping/pong, and recreated if Chrome kills it).

// =========================
// Global state (imported from state.js)
// =========================

function refreshColumnarDataIndex(dataset, contextLabel = 'dataset') {
  if (!Array.isArray(dataset) || dataset.length === 0) {
    setColumnarDataIndex(null);
    setFilteredIndices(null);
    return;
  }

  perfMonitor.start('columnarIndexBuild');
  setColumnarDataIndex(buildColumnarIndex(dataset));
  setFilteredIndices(null);
  const duration = perfMonitor.end('columnarIndexBuild');

  console.log(
    `✓ Columnar index built for ${contextLabel}: ${columnarDataIndex.length} posts, ` +
    `${columnarDataIndex.authorDict.length} unique authors, ` +
    `${columnarDataIndex.hashtagDict.length} unique hashtags (${duration.toFixed(2)}ms)`
  );
}

// Hover & modal helpers / indexes (imported from state.js)

function buildAdjacency(network) {
  setAdjacency(new Map());
  if (!network || !Array.isArray(network.nodes)) return;

  const ensureEntry = (id) => {
    if (id === undefined || id === null) return null;
    const key = id;
    if (!adjacency.has(key)) {
      adjacency.set(key, new Set());
    }
    return key;
  };

  network.nodes.forEach(node => {
    ensureEntry(node?.id);
  });

  if (!Array.isArray(network.links)) return;

  network.links.forEach(link => {
    const sourceId = ensureEntry(link?.source?.id ?? link?.source);
    const targetId = ensureEntry(link?.target?.id ?? link?.target);
    if (sourceId === null || targetId === null || sourceId === targetId) return;

    adjacency.get(sourceId)?.add(targetId);
    adjacency.get(targetId)?.add(sourceId);
  });
}

// =========================
// DOM elements
// =========================
const networkTypeSelect = document.getElementById('network-type');
const nodeSizeBySelect = document.getElementById('node-size-by');
const engagementFilter = document.getElementById('engagement-filter');
const engagementValue = document.getElementById('engagement-value');
const timeWindowInput = document.getElementById('time-window');
const dateStart = document.getElementById('date-start');
const dateEnd = document.getElementById('date-end');
const searchInput = document.getElementById('search-input');
const exportBtn = document.getElementById('export-btn');
const exportCsvBtn = document.getElementById('export-csv-btn');
const exportReportBtn = document.getElementById('export-report-btn');
const detectBtn = document.getElementById('detect-btn');
const cibBtn = document.getElementById('cib-btn');
const compareMeaning = document.getElementById('compare-meaning');
const graphContainer = document.getElementById('network-canvas');

// Initialize Visualization Manager
setVizManager(new VisualizationManager(graphContainer, {
  tooltipElement: document.getElementById('node-tooltip'),
  onNodeClick: (node) => {
    showNodeInfo(node);
    openNodeModal(node);
  },
  onBackgroundClick: () => {
    // Clear search if needed, or just let search handler handle it
  },
  nodeSizeMode: document.getElementById('node-size-by')?.value || 'degree'
}));

initModalListeners();

// =========================
// Node table view (Session 4): accessible/sortable counterpart to the canvas.
// =========================
const tableView = new TableView(document.getElementById('table-view'), {
  onRowClick: (node) => {
    showNodeInfo(node);
    openNodeModal(node);
  },
});

// Resolve a node's community to a human label for the table's Community column.
function communityNameFor(node) {
  if (!communities || !communities.communities) return '—';
  const cid = communities.communities.get(node.id);
  if (cid === undefined || cid === communities.noiseClusterId || cid === 0) return '—';
  return communities.names?.get(cid) || `Comunidad ${cid}`;
}

function refreshTableView() {
  if (!vizManager) return;
  const own = new Map(); // account -> its posts, and the followers it had at the latest of them
  for (const p of filteredData) {
    const d = p?.data, name = d?.author?.uniqueId, f = d?.authorStats?.followerCount;
    if (!name) continue;
    if (!own.has(name)) own.set(name, { posts: 0, at: 0 });
    const x = own.get(name);
    x.posts++;
    if (f && d.createTime >= x.at) { x.at = d.createTime; x.followers = f; }
  }
  tableView.setNodes(vizManager.getNodes(), communityNameFor, own);
}

// Only rebuild the (potentially large) table when it is actually on screen.
function refreshTableViewIfVisible() {
  if (tableView.isVisible()) refreshTableView();
}

(function wireViewToggle() {
  const graphBtn = document.getElementById('view-graph-btn');
  const tableBtn = document.getElementById('view-table-btn');
  const tableEl = document.getElementById('table-view');
  const canvasEl = document.getElementById('network-canvas');
  if (!graphBtn || !tableBtn || !tableEl) return;

  function showTable(show) {
    tableEl.hidden = !show;
    canvasEl.style.visibility = show ? 'hidden' : 'visible';
    tableBtn.classList.toggle('on', show);
    graphBtn.classList.toggle('on', !show);
    tableBtn.setAttribute('aria-pressed', String(show));
    graphBtn.setAttribute('aria-pressed', String(!show));
    if (show) {
      refreshTableView();
      tableView.focus();
    } else if (vizManager) {
      vizManager.resize();
    }
  }
  tableBtn.addEventListener('click', () => showTable(true));
  graphBtn.addEventListener('click', () => showTable(false));
})();

// =========================
// Timeline view (Session 6): post-volume histogram + drag-to-brush filtering.
// =========================
const timelineView = new TimelineView(document.getElementById('timeline-body'), {
  onBrush: (range) => {
    if (!range) {
      // Click without drag → clear the date filter entirely.
      dateStart.value = '';
      dateEnd.value = '';
    } else {
      dateStart.value = new Date(range.startSec * 1000).toISOString().split('T')[0];
      dateEnd.value = new Date(range.endSec * 1000).toISOString().split('T')[0];
    }
    updateNetwork();
  },
});

// Build a per-post "author is suspicious" mask aligned to the columnar index.
function buildFlaggedMask() {
  if (!columnarDataIndex || !cibDetection?.suspiciousUsers) return null;
  const normalizeForCib = (id) => String(id ?? '').replace(/^u_/, '').replace(/^user_/, '');
  const suspicious = new Set();
  cibDetection.suspiciousUsers.forEach(uid => suspicious.add(normalizeForCib(uid)));
  const { authorIndices, authorDict, length } = columnarDataIndex;
  const mask = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    const ai = authorIndices[i];
    if (ai >= 0 && suspicious.has(normalizeForCib(authorDict[ai]))) mask[i] = 1;
  }
  return mask;
}

function refreshTimeline() {
  if (!columnarDataIndex || !columnarDataIndex.length) {
    timelineView.setData({ timestamps: null });
    return;
  }
  timelineView.setData({
    timestamps: columnarDataIndex.timestamps,
    flaggedMask: buildFlaggedMask(),
  });
  // Reflect the current date filter as the brush.
  const s = dateStart.value ? new Date(dateStart.value).getTime() / 1000 : null;
  const e = dateEnd.value ? (new Date(dateEnd.value).getTime() / 1000) + 86399 : null;
  if (s != null || e != null) timelineView.setBrushRange(s, e);
  else timelineView.setBrushRange(null, null);
}

// Collapse / expand the timeline strip.
(function wireTimelineCollapse() {
  const strip = document.getElementById('timeline-strip');
  const btn = document.getElementById('timeline-collapse');
  if (!strip || !btn) return;
  btn.addEventListener('click', () => {
    const collapsed = strip.classList.toggle('collapsed');
    btn.setAttribute('aria-expanded', String(!collapsed));
    btn.textContent = collapsed ? 'Mostrar' : 'Ocultar';
    if (!collapsed) requestAnimationFrame(() => timelineView.render());
  });
})();

// Persist collapsible sidebar <details class="sidebar-section"> open state.
(function wireSidebarSections() {
  document.querySelectorAll('details.sidebar-section[id]').forEach(section => {
    const key = `schuimsurfer-section-${section.id}`;
    const saved = localStorage.getItem(key);
    if (saved === 'open') section.open = true;
    else if (saved === 'closed') section.open = false;
    section.addEventListener('toggle', () => {
      localStorage.setItem(key, section.open ? 'open' : 'closed');
    });
  });
})();

// =========================
// Synthetic injection validation (Session 7): plant a known coordinated cluster,
// run detection, and report which detectors caught it.
// =========================
const synInjectBtn = document.getElementById('syn-inject-btn');
let syntheticAccountIds = [];
// Assigned to the real implementation inside wireSyntheticInjection(); a normal
// CIB run calls this so the report card refreshes when a plant is present.
let renderSyntheticReport = () => {};

function syntheticDataPresent() {
  return Array.isArray(rawData) && rawData.some(p => p?.synthetic);
}

(function wireSyntheticInjection() {
  const toggleBtn = document.getElementById('synthetic-toggle-btn');
  const optionsEl = document.getElementById('synthetic-options');
  const banner = document.getElementById('synthetic-banner');
  const countEl = document.getElementById('syn-count');
  const removeBtn = document.getElementById('syn-remove-btn');
  const reportEl = document.getElementById('synthetic-report');
  if (!toggleBtn) return;

  toggleBtn.addEventListener('click', () => {
    optionsEl.style.display = optionsEl.style.display === 'none' ? 'block' : 'none';
  });

  function updateBanner() {
    const count = (rawData || []).filter(p => p?.synthetic).length;
    banner.style.display = count > 0 ? 'block' : 'none';
    if (count > 0) countEl.textContent = count.toLocaleString('es');
  }

  function renderReport() {
    if (!cibDetection || syntheticAccountIds.length === 0) { reportEl.innerHTML = ''; return; }
    const card = buildDetectionReportCard(syntheticAccountIds, cibDetection);
    reportEl.innerHTML = `
      <div class="syn-card">
        <p>Cuentas sembradas encontradas: <b>${card.caught} de ${card.planted}</b>. Además, ${plural(card.others, 'cuenta más', 'cuentas más')}.</p>
        <ul>${card.hits.map(([s, n]) => `<li>${SIGNAL_INFO[s].name}: ${n} de ${card.planted}</li>`).join('')}</ul>
      </div>`;
  }
  // Exposed so a normal CIB run also refreshes the card when a plant is present.
  renderSyntheticReport = renderReport;

  synInjectBtn?.addEventListener('click', async () => {
    if (syntheticDataPresent()) {
      toast('Ya hay datos de prueba. Quítalos antes de sembrar un grupo nuevo.');
      return;
    }
    const size = Math.max(2, parseInt(document.getElementById('syn-size').value || '6', 10));
    const postsPerAccount = Math.max(2, parseInt(document.getElementById('syn-posts').value || '8', 10));
    const captionStrategy = document.getElementById('syn-caption').value;

    // Anchor the plant near the end of the dataset's time range when possible.
    let baseTime = 1_700_000_000;
    const ts = columnarDataIndex?.timestamps;
    if (ts && ts.length) {
      let mx = 0;
      for (let i = 0; i < ts.length; i++) if (ts[i] > mx) mx = ts[i];
      if (mx > 0) baseTime = mx - postsPerAccount * 3600;
    }

    const { posts, accountIds } = generateCoordinatedCluster({
      size, postsPerAccount, captionStrategy, baseTime, seed: (Date.now() & 0xffff) || 1,
    });
    syntheticAccountIds = accountIds;

    loading.classList.add('active');
    loadingText.textContent = `Sembrando ${posts.length} publicaciones de prueba...`;
    setRawData([...(rawData || []), ...posts]);
    refreshColumnarDataIndex(rawData, 'with synthetic plant');
    updateStatCards(await calculateStatsChunked(rawData, (m) => loadingText.textContent = m));
    await updateNetwork();
    updateBanner();
    await detectCIB().catch(() => {});
    refreshTimeline();
    renderReport();
    await showNewResult();
    loading.classList.remove('active');
  });

  removeBtn?.addEventListener('click', async () => {
    loading.classList.add('active');
    loadingText.textContent = 'Quitando los datos de prueba...';
    setRawData((rawData || []).filter(p => !p?.synthetic));
    syntheticAccountIds = [];
    refreshColumnarDataIndex(rawData, 'after synthetic removal');
    updateStatCards(await calculateStatsChunked(rawData, (m) => loadingText.textContent = m));
    await updateNetwork();
    updateBanner();
    reportEl.innerHTML = '';
    refreshTimeline();
    loading.classList.remove('active');
  });
})();

// Sync node size mode
const nodeSizeSelect = document.getElementById('node-size-by');
if (nodeSizeSelect) {
  nodeSizeSelect.addEventListener('change', (e) => {
    vizManager.config.nodeSizeMode = e.target.value;
    vizManager.refreshStyling({ updateClusters: false });
  });
}

const emptyState = document.getElementById('empty-state');
const statsDiv = document.getElementById('stats');

// =========================
// Screens: bring in -> check -> work (audit/DESIGN-GUIDE.md)
// =========================
const screenSeg = document.getElementById('screen-seg');
const fmtN = (n) => Number(n || 0).toLocaleString('es');
const fmtDay = (sec) => new Date(sec * 1000).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
let explorerBuilt = false;
let dataName = ''; // the file the posts came from, for the report

function showScreen(id) {
  for (const s of ['scr-import', 'scr-check', 'scr-work']) document.getElementById(s).hidden = s !== id;
  document.body.dataset.screen = id;
  screenSeg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.screen === id));
  if (id === 'scr-work') requestAnimationFrame(() => { vizManager?.resize(); timelineView.render(); });
}

function showWorkChrome() {
  screenSeg.hidden = false;
  document.getElementById('open-file-btn').hidden = false;
  emptyState.style.display = 'none';
  for (const b of [exportBtn, detectBtn, cibBtn, synInjectBtn, saveProjectBtn]) if (b) b.disabled = false;
  showScreen('scr-work');
}

async function openExplorer() {
  showWorkChrome();
  if (!explorerBuilt) {
    explorerBuilt = true;
    await updateNetwork();
    refreshTimeline();
  }
}

screenSeg.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-screen]');
  if (!b) return;
  if (b.dataset.screen === 'scr-work') openExplorer(); else showScreen(b.dataset.screen);
});
document.getElementById('open-explorer-btn').addEventListener('click', openExplorer);
document.getElementById('check-back-btn').addEventListener('click', () => showScreen('scr-import'));

// Called once a file has been read into rawData + columnarDataIndex.
function datasetLoaded(fileName) {
  dataName = fileName || '';
  explorerBuilt = false;
  lastFilterKey = null;
  setCibDetection(null);
  showDetection();
  renderCheck(fileName);
  screenSeg.hidden = false;
  document.getElementById('open-file-btn').hidden = false;
  showScreen('scr-check');
  document.getElementById('open-explorer-btn').focus();
}

function renderCheck(fileName) {
  const ix = columnarDataIndex;
  const n = ix ? ix.length : 0;
  let timed = 0, withUrl = 0, reposts = 0, texts = 0, minT = Infinity, maxT = -Infinity;
  for (let i = 0; i < n; i++) {
    const t = ix.timestamps[i];
    if (t > 0) { timed++; if (t < minT) minT = t; if (t > maxT) maxT = t; }
    if (ix.urlOffsets[i + 1] > ix.urlOffsets[i]) withUrl++;
    if (ix.repostIndices[i] >= 0) reposts++;
    if (ix.captionIndices[i] >= 0) texts++;
  }
  const accounts = ix ? ix.authorDict.length : 0;
  const precise = timePrecision(ix ? ix.timestamps : []);
  const range = timed ? (fmtDay(minT) === fmtDay(maxT) ? `, todas del ${fmtDay(minT)}` : `, del ${fmtDay(minT)} al ${fmtDay(maxT)}`) : '';
  document.getElementById('check-file').textContent = fileName || '';
  document.getElementById('check-title').textContent = `${fmtN(n)} publicaciones de ${fmtN(accounts)} cuentas${range}`;

  const checks = [
    precise.dateOnly
      ? [precise.dateOnly === timed ? 'bad' : 'warn', `Publicaciones con fecha pero sin hora: ${fmtN(precise.dateOnly)}. No se pueden comparar. Si puedes, usa una exportación con las horas completas.`]
      : timed === n
      ? ['ok', `Todas las publicaciones tienen hora, así que se puede comprobar si se publicó al mismo tiempo.${precise.step > 1 ? ` Las horas se registran con precisión de ${precise.step === 60 ? 'minuto' : 'media hora'}, no de segundo.` : ''}`]
      : timed
        ? ['warn', `Publicaciones con hora: ${fmtN(timed)} de ${fmtN(n)}. Las demás quedan fuera de las comprobaciones de tiempo y de la cronología.`]
        : ['bad', 'Ninguna publicación tiene una hora legible, así que no se puede comparar nada. Si es un CSV, revisa la columna de la fecha y su formato.'],
    withUrl
      ? ['ok', `Publicaciones con enlace: ${fmtN(withUrl)} (enlaces distintos: ${fmtN(ix.urlDict.length)}), así que se pueden comprobar los enlaces compartidos.`]
      : ['warn', 'Ninguna publicación contiene un enlace, así que la comprobación de enlaces compartidos no encontrará nada.'],
    reposts
      ? ['ok', `Publicaciones que son retuits o citas: ${fmtN(reposts)}, de ${plural(ix.repostDict.length, 'cuenta')}, así que se puede comprobar si se republicó lo mismo.`]
      : ['warn', 'No hay retuits ni citas. Esa comprobación necesita una exportación de X/Twitter que los incluya.'],
    texts
      ? ['ok', `Publicaciones con texto: ${fmtN(texts)} (textos distintos: ${fmtN(ix.captionDict.length)}).`]
      : ['warn', 'Ninguna publicación tiene texto.'],
  ];
  if (repeatsDropped) checks.push(['ok', `Se ${repeatsDropped === 1 ? 'omitió' : 'omitieron'} ${plural(repeatsDropped, 'copia repetida', 'copias repetidas')} de publicaciones que ya estaban en el archivo.`]);
  const label = { ok: ['✓', 'Hecho: '], warn: ['!', 'Revisar: '], bad: ['✕', 'Problema: '] };
  document.getElementById('check-list').innerHTML = checks.map(([st, t]) =>
    `<li class="ck ${st}"><span class="ic" aria-hidden="true">${label[st][0]}</span><span><span class="sr">${label[st][1]}</span>${escapeHtml(t)}</span></li>`).join('');
  document.getElementById('check-detail').innerHTML =
    `<p>Plataformas: ${escapeHtml(platformIndicator.textContent || 'desconocidas')}.</p>` +
    `<p>Hashtags distintos: ${fmtN(ix ? ix.hashtagDict.length : 0)}. Publicaciones sin hora: ${fmtN(n - timed)}.</p>`;
}

// One sentence stating what the screen shows, with real numbers.
export function renderHeadline() {
  const el = document.getElementById('headline');
  if (!el) return;
  const posts = filteredData?.length || 0;
  // Once there is a result, reading it is the next step and running the check again is not.
  const run = document.getElementById('cib-btn');
  run.textContent = cibDetection ? 'Buscar de nuevo' : 'Buscar coordinación';
  run.classList.toggle('pri', !cibDetection);
  const det = cibDetection;
  if (det?.groups.length) {
    el.innerHTML = `<b>${plural(det.suspiciousUsers.size, 'cuenta')}</b> de ${plural(det.groups.length, 'grupo')} actuaron juntas con más frecuencia de la que explica el azar. El azar por sí solo daría ${about(det.chanceAccounts)}. Lee sus publicaciones antes de sacar conclusiones.`;
  } else if (det) {
    const tip = !canCompare(det) ? 'Las publicaciones no tienen horas utilizables, así que no se pueden comparar.'
      : det.signals.sync.accounts ? `${plural(det.signals.sync.accounts, 'cuenta')} publicaron al menos dos veces en un margen de ${fmtWindow(det.window)} entre sí; el azar por sí solo daría ${about(det.signals.sync.chanceAccounts)}.${det.window > 10 ? ' Un margen de tiempo más corto puede distinguir más.' : ''}`
      : `Ninguna publicó dos veces en un margen de ${fmtWindow(det.window)} respecto de otra, ni compartió dos enlaces o republicaciones. Un margen de tiempo más largo abarca más.`;
    el.innerHTML = `<b>Ninguna cuenta</b> destaca por encima del azar en ${plural(posts, 'publicación', 'publicaciones')}. ${tip}`;
  } else {
    el.innerHTML = `Publicaciones a la vista: <b>${fmtN(posts)}</b>. Elige «Buscar coordinación» para encontrar cuentas que publican repetidamente al mismo tiempo, publican los mismos enlaces o republican lo mismo.`;
  }
}
window.addEventListener('surfer:cib-results', renderHeadline);

// Drag and drop anywhere on the first screen, plus the bundled sample.
(function wireDropAndSample() {
  const drop = document.getElementById('drop-zone');
  ['dragenter', 'dragover'].forEach(t => document.addEventListener(t, (e) => {
    if (document.body.dataset.screen !== 'scr-import' || !e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault(); drop.classList.add('over');
  }));
  ['dragleave', 'drop'].forEach(t => document.addEventListener(t, () => drop.classList.remove('over')));
  document.addEventListener('drop', (e) => {
    if (document.body.dataset.screen !== 'scr-import') return;
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    e.preventDefault();
    handleFile(file);
  });
  document.getElementById('sample-btn').addEventListener('click', async () => {
    try {
      const res = await fetch('assets/samples/sample-x-export.ndjson');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await handleFile(new File([await res.blob()], 'sample-x-export.ndjson'));
    } catch (err) {
      toast('No se pudo abrir la muestra: ' + err.message, { type: 'error' });
    }
  });
})();
const nodeInfo = document.getElementById('node-info');
const nodeDetails = document.getElementById('node-details');
const closeInfo = document.getElementById('close-info');
const loading = document.getElementById('loading');
const loadingText = document.getElementById('loading-text');
const metricsPanel = document.getElementById('metrics-panel');
const metricsList = document.getElementById('metrics-list');
const cibResults = document.getElementById('cib-results');
const tooltipEl = document.getElementById('node-tooltip');
const modalEl = document.getElementById('node-modal');
const modalClose = document.getElementById('modal-close');
const modalTitle = document.getElementById('modal-title');
const modalBody = document.getElementById('modal-body');
const modalContentWrapper = document.getElementById('modal-content-wrapper');
const platformIndicator = document.getElementById('platform-indicator');
const renderingIndicator = document.getElementById('rendering-indicator');

const statElements = {
  posts: document.getElementById('stat-posts'),
  users: document.getElementById('stat-users'),
  hashtags: document.getElementById('stat-hashtags'),
  engagement: document.getElementById('stat-engagement'),
  nodes: document.getElementById('stat-nodes'),
  edges: document.getElementById('stat-edges'),
  density: document.getElementById('stat-density'),
  communities: document.getElementById('stat-communities'),
  suspicious: document.getElementById('stat-suspicious'),
};

// =========================
// UI constants (communityColors imported from visualization.js)
// =========================


// =========================
// File upload (OPTIMIZED: Progressive loading)
// =========================

// CSV column mapping state (imported from state.js)

/**
 * Decide whether a file is actually a saved project by inspecting its CONTENT
 * rather than relying on the filename. Saved projects are produced by
 * `buildProjectParts()` and are either:
 *   - gzip-compressed (magic bytes 1f 8b), or
 *   - plain JSON that begins with `{"version":"…","metadata":{…},"data":{…}`.
 * Sniffing the bytes means renamed project files (e.g. "my-investigation.json"
 * or "case.json.gz") still load as projects instead of being misparsed.
 */
async function isProjectFileByContent(file) {
  try {
    const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    if (head[0] === 0x1f && head[1] === 0x8b) return true; // gzip → always a project

    const text = await file.slice(0, 512).text();
    const compact = text.replace(/\s/g, '');
    return compact.startsWith('{"version":') &&
      compact.includes('"metadata":') &&
      compact.includes('"data":');
  } catch {
    return false;
  }
}

// Detect file type and route accordingly
document.querySelectorAll('[data-file-input]').forEach(input => input.addEventListener('change', (e) => {
  const file = e.target.files[0];
  e.target.value = ''; // so re-selecting the same file fires the change event again
  if (file) handleFile(file);
}));

async function handleFile(file) {

  const fileName = file.name.toLowerCase();
  const isCSV = fileName.endsWith('.csv');
  // Fast path by name (default save names); otherwise sniff content so that
  // renamed/compressed project files still load (see isProjectFileByContent).
  const isJSON = fileName.endsWith('.json');
  const isGz = fileName.endsWith('.gz');
  const looksLikeProjectByName = fileName.includes('schuimsurfer-project') && (isJSON || isGz);
  const isProjectFile = looksLikeProjectByName || isGz ||
    ((isJSON || isGz) ? await isProjectFileByContent(file) : false);
  const isNDJSON = fileName.endsWith('.ndjson') || isJSON;

  try {
    if (isProjectFile) {
      // Load saved project
      await loadProject(file);
    } else if (isCSV) {
      await handleCSVUpload(file);
    } else if (isNDJSON) {
      await handleNDJSONUpload(file);
    } else {
      toast('Surfer lee archivos .ndjson, .json, .csv y proyectos guardados .json.gz. Este archivo no es de ninguno de esos tipos.', { type: 'error' });
    }
  } catch (err) {
    toast('No se pudo leer el archivo: ' + err.message, { type: 'error' });
  }
}

const PLATFORM_NAMES = { tiktok: 'TikTok', instagram: 'Instagram', twitter: 'X/Twitter', csv: 'CSV', unknown: 'sin reconocer' };
function platformSummary(counts) {
  return Object.entries(counts || {})
    .sort((a, b) => b[1] - a[1])
    .map(([p, n]) => `${n.toLocaleString('es')} ${PLATFORM_NAMES[p] || p}`)
    .join(', ');
}

function importInWorker(file, onProgress) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./import-worker.js', import.meta.url), { type: 'module' });
    const posts = [];
    worker.onmessage = ({ data: m }) => {
      if (m.type === 'progress') onProgress(m.percent, m.message);
      else if (m.type === 'posts') { for (const p of m.posts) posts.push(p); }
      else if (m.type === 'done') { worker.terminate(); resolve({ posts, index: m.index, platformCounts: m.platformCounts, repeats: m.repeats }); }
      else if (m.type === 'error') { worker.terminate(); reject(new Error(m.error)); }
    };
    worker.onerror = (e) => { worker.terminate(); reject(new Error(e.message || 'Falló el proceso de importación.')); };
    worker.postMessage({ file });
  });
}

// Handle NDJSON file upload
async function handleNDJSONUpload(file) {
  loading.classList.add('active');
  loadingText.textContent = 'Cargando los datos...';

  perfMonitor.start('fileLoad');

  try {
    // Parsing, normalization and indexing run in a worker so large files
    // (tested with 50,000 posts) never freeze the tab.
    const { posts, index, platformCounts, repeats } = await importInWorker(file, (pct, message) => {
      loadingText.textContent = `${message}`;
    });
    perfMonitor.end('fileLoad');
    if (!posts.length) throw new Error('No se encontraron publicaciones en este archivo.');
    setRawData(posts);
    setRepeatsDropped(repeats);
    setVerdicts([]); setDataFile(file);
    setColumnarDataIndex(index);
    setFilteredIndices(null);
    platformIndicator.textContent = platformSummary(platformCounts);

    // set date bounds from data (avoid spread operator for large datasets)
    loadingText.textContent = 'Calculando el intervalo de fechas...';
    let minTimestamp = Infinity;
    let maxTimestamp = -Infinity;

    for (let i = 0; i < rawData.length; i++) {
      const timestamp = rawData[i]?.data?.createTime;
      if (timestamp) {
        if (timestamp < minTimestamp) minTimestamp = timestamp;
        if (timestamp > maxTimestamp) maxTimestamp = timestamp;
      }

      // Yield control more frequently for massive datasets
      if (i % 5000 === 0 && i > 0) {
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    }

    if (minTimestamp !== Infinity) {
      const minDate = new Date(minTimestamp * 1000);
      const maxDate = new Date(maxTimestamp * 1000);
      dateStart.value = minDate.toISOString().split('T')[0];
      dateEnd.value = maxDate.toISOString().split('T')[0];
    }

    loadingText.textContent = 'Calculando estadísticas...';
    const statSummary = await calculateStatsChunked(rawData, (message) => {
      loadingText.textContent = message;
    });
    updateStatCards(statSummary);

    datasetLoaded(file.name);
  } catch (err) {
    toast('No se pudo leer el archivo: ' + err.message, { type: 'error' });
  } finally {
    loading.classList.remove('active');
  }
}

// Handle CSV file upload
let csvFileName = '';
async function handleCSVUpload(file) {
  csvFileName = file.name;
  loading.classList.add('active');
  loadingText.textContent = 'Cargando el archivo CSV...';

  try {
    const loader = new ProgressiveFileLoader(
      (progress, message) => { loadingText.textContent = message; },
      null
    );

    setCsvData(await loader.loadCSV(file));
    loading.classList.remove('active');

    // Show column mapper modal
    showCSVMapper(csvData);
  } catch (err) {
    toast('Error al analizar el CSV: ' + err.message, { type: 'error' });
    loading.classList.remove('active');
  }
}

// Show CSV column mapper modal
function showCSVMapper(data) {
  const modal = document.getElementById('csv-mapper-modal');
  const preview = document.getElementById('csv-preview');
  const mappingGrid = document.getElementById('csv-mapping-grid');

  // Show preview (first 3 rows)
  const previewRows = data.rows.slice(0, 3);
  let previewHTML = '<table><thead><tr>';
  data.headers.forEach(h => {
    previewHTML += `<th>${escapeHtml(h)}</th>`;
  });
  previewHTML += '</tr></thead><tbody>';
  previewRows.forEach(row => {
    previewHTML += '<tr>';
    row.forEach(cell => {
      const displayCell = cell.length > 50 ? cell.substring(0, 50) + '...' : cell;
      previewHTML += `<td>${escapeHtml(displayCell)}</td>`;
    });
    previewHTML += '</tr>';
  });
  previewHTML += '</tbody></table>';
  preview.innerHTML = previewHTML;

  // Generate mapping controls
  const fieldDefinitions = [
    { key: 'authorId', label: 'ID del autor', desc: 'Un número de la cuenta. Si no hay, se usa el nombre de usuario' },
    { key: 'authorUsername', label: 'Usuario del autor *', desc: 'Nombre visible o alias' },
    { key: 'postId', label: 'ID de la publicación *', desc: 'Identificador único de la publicación' },
    { key: 'timestamp', label: 'Fecha y hora *', desc: 'Momento en que se publicó' },
    { key: 'text', label: 'Texto de la publicación *', desc: 'Contenido principal' },
    { key: 'links', label: 'Enlaces de la publicación', desc: 'Direcciones completas. Sin columna, se leen del texto' },
    { key: 'likes', label: 'Me gusta', desc: 'Número de «me gusta»' },
    { key: 'comments', label: 'Comentarios', desc: 'Número de comentarios' },
    { key: 'shares', label: 'Compartidos/retuits', desc: 'Número de veces compartida' },
    { key: 'views', label: 'Vistas/reproducciones', desc: 'Número de vistas' },
    { key: 'hashtags', label: 'Hashtags', desc: 'Separados por comas. Sin columna, se leen del texto' },
    { key: 'mentions', label: 'Menciones', desc: 'Separadas por comas. Sin columna, se leen del texto' },
    { key: 'followers', label: 'Seguidores', desc: 'Número de seguidores del autor' },
    { key: 'verified', label: 'Verificación', desc: 'Si la cuenta está verificada (yes/no, true/false, 1/0)' },
    { key: 'location', label: 'Ubicación', desc: 'Ubicación geográfica' },
    { key: 'url', label: 'URL de la publicación', desc: 'Enlace a la publicación original' }
  ];

  let mappingHTML = '';
  fieldDefinitions.forEach(field => {
    mappingHTML += `
      <label class="fld"><span>${field.label}</span>
        <select id="csv-map-${field.key}" data-field="${field.key}" class="csv-mapping-select" title="${escapeAttr(field.desc)}">
          <option value="">(ninguna)</option>
          ${data.headers.map(h => `<option value="${escapeAttr(h)}">${escapeHtml(h)}</option>`).join('')}
        </select>
        <span class="hint">${field.desc}</span>
      </label>`;
  });
  mappingGrid.innerHTML = mappingHTML;

  // Auto-detect mappings
  autoDetectMappings(data.headers);

  modal.classList.add('active');
}

// Auto-detect column mappings
function autoDetectMappings(headers) {
  const patterns = {
    authorId: ['user_id', 'author_id', 'userid', 'authorid', 'user.id', 'from_id'],
    authorUsername: ['username', 'user', 'author', 'screen_name', 'handle', 'user.username', 'from_user'],
    postId: ['post_id', 'postid', 'tweet_id', 'tweetid', 'id', 'status_id', 'message_id'],
    timestamp: ['timestamp', 'created_at', 'date', 'time', 'createtime', 'posted_at', 'created'],
    text: ['text', 'content', 'caption', 'description', 'desc', 'message', 'body', 'full_text'],
    links: ['links', 'urls', 'expanded_url', 'expanded_urls', 'outlinks'],
    likes: ['likes', 'like_count', 'likecount', 'favorites', 'favorite_count', 'digg_count'],
    comments: ['comments', 'comment_count', 'commentcount', 'replies', 'reply_count'],
    shares: ['shares', 'share_count', 'sharecount', 'retweets', 'retweet_count'],
    views: ['views', 'view_count', 'viewcount', 'plays', 'play_count', 'playcount', 'impressions'],
    hashtags: ['hashtags', 'tags', 'hashtag', 'tag'],
    mentions: ['mentions', 'mention', 'user_mentions'],
    followers: ['followers', 'follower_count', 'followercount', 'followers_count'],
    verified: ['verified', 'is_verified', 'isverified'],
    location: ['location', 'place', 'geo', 'country', 'city'],
    url: ['url', 'link', 'permalink', 'post_url']
  };

  // Exact column names first, then partial matches; a column is used once.
  document.querySelectorAll('.csv-mapping-select').forEach(sel => { sel.value = ''; });
  const used = new Set();
  const lower = headers.map(h => h.toLowerCase());
  for (const exact of [true, false]) {
    Object.entries(patterns).forEach(([field, pats]) => {
      const select = document.getElementById(`csv-map-${field}`);
      if (!select || select.value) return;
      const i = lower.findIndex((h, idx) => !used.has(idx) && pats.some(p => exact ? h === p : (h.includes(p) || p.includes(h))));
      if (i >= 0) { select.value = headers[i]; used.add(i); }
    });
  }
}

// Helper to set a specific mapping (for presets)
function setMapping(field, value) {
  const select = document.getElementById(`csv-map-${field}`);
  if (select && csvData.headers.includes(value)) {
    select.value = value;
  }
}

// CSV Import button handler
document.getElementById('csv-import')?.addEventListener('click', async () => {
  // Collect mappings
  const collectedMapping = {};
  document.querySelectorAll('.csv-mapping-select').forEach(select => {
    const field = select.dataset.field;
    const column = select.value;
    if (column) {
      collectedMapping[field] = column;
    }
  });
  setCsvMapping(collectedMapping);

  // Validate required fields
  const required = { authorUsername: 'Usuario del autor', postId: 'ID de la publicación', timestamp: 'Fecha y hora', text: 'Texto de la publicación' };
  const missing = Object.keys(required).filter(f => !csvMapping[f]);
  if (missing.length > 0) {
    toast('Elige una columna para: ' + missing.map(f => required[f]).join(', '), { type: 'error' });
    return;
  }

  // Close mapper
  document.getElementById('csv-mapper-modal').classList.remove('active');

  // Convert CSV to unified format
  loading.classList.add('active');
  loadingText.textContent = 'Convirtiendo los datos CSV...';

  try {
    const dateFormat = document.getElementById('csv-date-format').value;

    // Pass progress callback to show conversion progress
    setRawData(await convertCSVToUnified(csvData, csvMapping, dateFormat, (message) => {
      loadingText.textContent = message;
    }));
    setRepeatsDropped(csvData.rows.length - rawData.length);
    refreshColumnarDataIndex(rawData, 'CSV import');

    if (rawData.length === 0) {
      throw new Error('No se convirtió ningún dato. Revisa la correspondencia de columnas.');
    }

    loadingText.textContent = 'Procesando los datos...';

    // Set platform indicator
    platformIndicator.textContent = `${rawData.length.toLocaleString('es')} publicaciones de un CSV`;
    console.log(`Loaded ${rawData.length} posts from CSV`);

    // Set date bounds from data (avoid spread operator with large arrays)
    loadingText.textContent = 'Calculando el intervalo de fechas...';
    let minTimestamp = Infinity;
    let maxTimestamp = -Infinity;

    // Iterate without creating intermediate arrays
    for (let i = 0; i < rawData.length; i++) {
      const timestamp = rawData[i]?.data?.createTime;
      if (timestamp) {
        if (timestamp < minTimestamp) minTimestamp = timestamp;
        if (timestamp > maxTimestamp) maxTimestamp = timestamp;
      }

      // Yield control more frequently for massive datasets
      if (i % 5000 === 0 && i > 0) {
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    }

    if (minTimestamp !== Infinity) {
      const minDate = new Date(minTimestamp * 1000);
      const maxDate = new Date(maxTimestamp * 1000);
      dateStart.value = minDate.toISOString().split('T')[0];
      dateEnd.value = maxDate.toISOString().split('T')[0];
    }

    // Continue with normal flow (calculate stats without creating large intermediate arrays)
    loadingText.textContent = 'Calculando estadísticas...';
    const statSummary = await calculateStatsChunked(rawData, (message) => {
      loadingText.textContent = message;
    });
    updateStatCards(statSummary);

    datasetLoaded(csvFileName);
  } catch (err) {
    toast('Error al convertir el CSV: ' + err.message, { type: 'error' });
    console.error('CSV conversion error:', err);
  } finally {
    loading.classList.remove('active');
  }
});

// CSV Cancel button handler
document.getElementById('csv-cancel')?.addEventListener('click', () => {
  document.getElementById('csv-mapper-modal').classList.remove('active');
  setCsvData(null);
  setCsvMapping({});
});

// CSV Close button handler
document.getElementById('csv-mapper-close')?.addEventListener('click', () => {
  document.getElementById('csv-mapper-modal').classList.remove('active');
  setCsvData(null);
  setCsvMapping({});
});

// CSV Preset button handlers
document.getElementById('preset-auto')?.addEventListener('click', () => {
  if (csvData?.headers) {
    autoDetectMappings(csvData.headers);
  }
});

document.getElementById('preset-twitter')?.addEventListener('click', () => {
  // Twitter Academic API / Standard Export mappings
  setMapping('authorId', 'author_id');
  setMapping('authorUsername', 'username');
  setMapping('postId', 'id');
  setMapping('timestamp', 'created_at');
  setMapping('text', 'text');
  setMapping('likes', 'like_count');
  setMapping('comments', 'reply_count');
  setMapping('shares', 'retweet_count');
  setMapping('views', 'impression_count');
  setMapping('followers', 'followers_count');
  setMapping('verified', 'verified');
});

document.getElementById('preset-instagram')?.addEventListener('click', () => {
  // Common Instagram export field names
  setMapping('authorId', 'owner_id');
  setMapping('authorUsername', 'owner_username');
  setMapping('postId', 'id');
  setMapping('timestamp', 'taken_at');
  setMapping('text', 'caption');
  setMapping('likes', 'like_count');
  setMapping('comments', 'comment_count');
  setMapping('views', 'view_count');
  setMapping('location', 'location_name');
});

document.getElementById('preset-tiktok')?.addEventListener('click', () => {
  // TikTok export field names
  setMapping('authorId', 'author_id');
  setMapping('authorUsername', 'author_username');
  setMapping('postId', 'id');
  setMapping('timestamp', 'create_time');
  setMapping('text', 'desc');
  setMapping('likes', 'digg_count');
  setMapping('comments', 'comment_count');
  setMapping('shares', 'share_count');
  setMapping('views', 'play_count');
  setMapping('followers', 'follower_count');
});

// =========================
// Checkpoint System (Crash Recovery) - IndexedDB-based
// =========================

/**
 * Resume operation from checkpoint
 * Currently only supports CIB Detection recovery
 */
async function resumeFromCheckpoint(checkpoint) {
  if (!checkpoint || !checkpoint.recoveryData) {
    throw new Error('La copia de recuperación no tiene datos');
  }

  if (checkpoint.operation !== 'CIB Detection') {
    throw new Error(`No se puede recuperar esta operación: ${checkpoint.operation}`);
  }

  // Validate that we have the necessary data
  // Restore DATA if present (Fixed: actually restore the data)
  if (checkpoint.data && checkpoint.data.length > 0) {
    console.log('Restoring data from checkpoint...');
    setRawData(checkpoint.data);
    setFilteredData(checkpoint.filteredData || rawData);

    // Rebuild columnar index so filters + CIB payload work correctly
    refreshColumnarDataIndex(rawData, 'checkpoint restore');

    // Update UI to reflect loaded data
    if (statElements.posts) statElements.posts.textContent = rawData.length;
    platformIndicator.textContent = `${rawData.length.toLocaleString('es')} publicaciones de la sesión anterior`;
  }

  // Validate that we have the necessary data
  if (!rawData || rawData.length === 0) {
    throw new Error(`No se pudieron restaurar los datos. La copia de recuperación no contenía datos válidos.`);
  }

  if (rawData.length !== checkpoint.dataSize) {
    console.warn(`Data size mismatch: Checkpoint says ${checkpoint.dataSize}, stored ${rawData.length}. Proceeding anyway.`);
  }

  // Ensure filteredData exists
  if (!filteredData) setFilteredData(rawData);

  console.log('Data validation passed');
  console.log(`Resuming from ${checkpoint.progress}% (stage: ${checkpoint.recoveryData.completedStage})`);

  // Rebuild the network graph before CIB detection can run.
  // detectCIB guards on graphData being present; without this it returns
  // silently and the checkpoint is never cleared.
  console.log('Rebuilding network from checkpoint data...');
  await updateNetwork();

  if (!graphData || graphData.nodes.length === 0) {
    throw new Error('No se pudo reconstruir la red. No se puede reanudar la comprobación sin una red válida.');
  }

  explorerBuilt = true;
  showWorkChrome();

  // Resume CIB detection from checkpoint
  console.log('Restarting CIB detection process using worker...');
  await detectCIB();
}


// Check for incomplete work on page load
window.addEventListener('DOMContentLoaded', () => {
  setTimeout(async () => {
    const checkpoint = await getCheckpoint();
    if (checkpoint && !rawData?.length) { // with a file open, what is stored belongs to the check that is running now
      const minutes = Math.round((Date.now() - checkpoint.timestamp) / 1000 / 60);
      const hours = Math.floor(minutes / 60);
      const remainingMinutes = minutes % 60;
      const timeAgo = hours > 0 ? `hace ${hours} h ${remainingMinutes} min` : `hace ${minutes} min`;
      const operation = checkpoint.operation === 'CIB Detection' ? 'comprobación de coordinación' : checkpoint.operation;

      const hasRecoveryData =
        checkpoint.operation === 'CIB Detection' &&
        Array.isArray(checkpoint.data) &&
        checkpoint.data.length > 0;

      let message;
      if (hasRecoveryData) {
        message = `RECUPERACIÓN DISPONIBLE\n\n` +
          `Hay una operación sin terminar: «${operation}»\n` +
          `Progreso: ${checkpoint.progress} %\n` +
          `Cuándo: ${timeAgo}\n` +
          `Publicaciones: ${checkpoint.dataSize}\n` +
          `Etapa: ${checkpoint.recoveryData.completedStage || 'Desconocida'}\n\n` +
          `¡Hay datos de recuperación!\n\n` +
          `¿Qué quieres hacer?\n` +
          `• «Reanudar» continúa desde la copia de recuperación\n` +
          `• «Empezar de cero» borra la copia`;
      } else {
        message = `COPIA DE RECUPERACIÓN ENCONTRADA\n\n` +
          `Hay una operación sin terminar: «${operation}»\n` +
          `Progreso: ${checkpoint.progress} %\n` +
          `Cuándo: ${timeAgo}\n\n` +
          `No hay datos de recuperación para esta copia.\n` +
          `Elige «Borrar» para empezar de cero.`;
      }

      if (hasRecoveryData) {
        // Auto-resume if the checkpoint is very recent (likely a tab discard/reload
        // rather than an old abandoned session). For older checkpoints, ask the user.
        const isRecent = minutes < 10;
        if (isRecent) {
          console.log('Auto-resuming from recent checkpoint...');
          if (loadingText) loadingText.textContent = 'Reanudando la sesión anterior...';
          if (loading) loading.classList.add('active');
          try {
            await resumeFromCheckpoint(checkpoint);
          } catch (error) {
            console.error('Failed to resume from checkpoint:', error);
            toast(`Falló la recuperación: ${error.message}\n\nSe borrará la copia de recuperación. Tendrás que empezar de nuevo.`, { type: 'error' });
            await clearCheckpoint();
          }
        } else {
          // Offer recovery for older checkpoints
          if (await confirmDialog(message, { title: '¿Reanudar la sesión anterior?', confirmLabel: 'Reanudar', cancelLabel: 'Empezar de cero' })) {
            console.log('Attempting to resume from checkpoint...');
            try {
              await resumeFromCheckpoint(checkpoint);
            } catch (error) {
              console.error('Failed to resume from checkpoint:', error);
              toast(`Falló la recuperación: ${error.message}\n\nSe borrará la copia de recuperación. Tendrás que empezar de nuevo.`, { type: 'error' });
              await clearCheckpoint();
            }
          } else {
            // User chose to start fresh
            await clearCheckpoint();
            console.log('✓ Checkpoint cleared, ready to start fresh');
          }
        }
      } else {
        // No recovery data, just clear
        if (await confirmDialog(message, { title: '¿Borrar la sesión anterior?', confirmLabel: 'Borrar', cancelLabel: 'Conservar' })) {
          await clearCheckpoint();
          console.log('✓ Checkpoint cleared');
        }
      }
    }
  }, 1000); // Delay to avoid interfering with page load
});

// Periodically reduce memory footprint by clearing unused data
function reduceMemoryFootprint() {
  // Clear cosmograph hover state
  if (vizManager) {
    vizManager.handlePointOut();
  }

  // Suggest garbage collection (if available)
  if (window.gc) {
    console.log('Suggesting garbage collection...');
    window.gc();
  }
}

// Monitor memory usage and log warnings
if (performance.memory) {
  setInterval(() => {
    const used = performance.memory.usedJSHeapSize;
    const limit = performance.memory.jsHeapSizeLimit;
    const usedMB = (used / 1024 / 1024).toFixed(2);
    const limitMB = (limit / 1024 / 1024).toFixed(2);
    const percentage = ((used / limit) * 100).toFixed(1);

    if (percentage > 80) {
      console.warn(`High memory usage: ${usedMB} MB / ${limitMB} MB (${percentage}%)`);
      console.warn('   Consider saving your project and refreshing the page.');
      reduceMemoryFootprint();
    }
  }, 30000); // Check every 30 seconds
}

// Warn user if they leave tab during long operation
let tabHiddenDuringOperation = false;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    // Tab was hidden — flush a checkpoint immediately so the latest state is
    // on disk if the browser decides to discard this tab.
    getCheckpoint().then((checkpoint) => {
      if (checkpoint) {
        console.warn('Tab hidden during operation. Browser may throttle or kill this tab.');
        console.warn('   Keep this tab visible to prevent crashes.');
        tabHiddenDuringOperation = true;
        // Force a checkpoint flush so we have the most recent data on disk
        saveCheckpoint(checkpoint.operation, checkpoint.progress, checkpoint.recoveryData, { includeData: false })
          .catch(() => { /* ignore flush errors */ });
      }
    }).catch(() => { });
  } else {
    // Tab became visible again
    if (tabHiddenDuringOperation) {
      getCheckpoint().then((checkpoint) => {
        if (checkpoint) {
          console.log('✓ Tab visible again, operation continuing...');
        }
      }).catch(() => { });
      tabHiddenDuringOperation = false;
    }
  }
});

// Emergency checkpoint flush before the browser unloads the page
window.addEventListener('beforeunload', () => {
  getCheckpoint().then((checkpoint) => {
    if (checkpoint) {
      saveCheckpoint(checkpoint.operation, checkpoint.progress, checkpoint.recoveryData, { includeData: false })
        .catch(() => { });
    }
  }).catch(() => { });
});

// =========================
// Project Save/Load
// =========================


async function saveProject() {
  try {
    loading.classList.add('active');
    loadingText.textContent = 'Preparando el archivo del proyecto...';

    // Serialize as an array of JSON string parts (slices the big arrays so no
    // single string approaches the engine's max-string-length).
    const { parts, metadata } = buildProjectParts({
      networkType: networkTypeSelect.value,
      nodeSizeBy: nodeSizeBySelect.value,
      engagementFilter: engagementFilter.value,
      engagementValue: engagementValue.value,
      timeWindow: timeWindowInput.value,
      compareMeaning: compareMeaning.checked,
      repeatsDropped,
      dateStart: dateStart.value,
      dateEnd: dateEnd.value,
      vizMode: vizManager ? vizManager.mode : 'community',
      platform: platformIndicator.textContent || 'Desconocida',
      dataName
    });

    loadingText.textContent = 'Serializando los datos...';
    // Blob from parts: bytes are concatenated without ever building one giant JS
    // string, so the string-length ceiling that broke large saves disappears.
    const jsonBlob = new Blob(parts, { type: 'application/json' });

    // gzip the JSON when the platform supports it (all current browsers do).
    // Old uncompressed .json projects keep loading; gzip detection is by magic
    // bytes on load, not by filename.
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
    let blob = jsonBlob;
    let filename = `schuimsurfer-project-${timestamp}.json`;

    if (typeof CompressionStream !== 'undefined') {
      loadingText.textContent = 'Comprimiendo el proyecto...';
      const compressedStream = jsonBlob.stream().pipeThrough(new CompressionStream('gzip'));
      blob = await new Response(compressedStream).blob();
      filename = `schuimsurfer-project-${timestamp}.json.gz`;
      markVerdictsSaved();
    }

    loadingText.textContent = 'Creando la descarga...';
    const url = URL.createObjectURL(blob);

    // Create download link
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    console.log(`✓ Project saved: ${filename}`);
    console.log(`  - Data: ${metadata.datasetSize} posts`);
    console.log(`  - CIB Analysis: ${metadata.hasCibAnalysis ? 'Yes' : 'No'}`);
    console.log(`  - Uncompressed: ${(jsonBlob.size / 1024 / 1024).toFixed(2)} MB · Download: ${(blob.size / 1024 / 1024).toFixed(2)} MB`);

    loading.classList.remove('active');

    // Show success message
    const originalText = loadingText.textContent;
    loadingText.textContent = `✓ Proyecto guardado: ${filename}`;
    loading.classList.add('active');
    setTimeout(() => {
      loading.classList.remove('active');
    }, 2000);

  } catch (error) {
    console.error('Failed to save project:', error);
    console.error('Error details:', error.stack);

    // Try emergency fallback - save raw data as CSV
    try {
      loadingText.textContent = 'No se pudo guardar el JSON; probando una exportación CSV de emergencia...';
      console.warn('Attempting emergency CSV export of raw data...');

      await emergencySaveAsCSV();

      toast('No se pudo guardar el proyecto completo por un error de serialización.\n\n' +
        'Se guardó una copia de emergencia en CSV (solo los datos sin procesar).\n\n' +
        'Error: ' + error.message + '\n\n' +
        'Consulta la consola para más detalles.');
    } catch (csvError) {
      console.error('Emergency CSV save also failed:', csvError);
      toast('Error grave: no se pudo guardar el proyecto en ningún formato.\n\n' +
        'Error principal: ' + error.message + '\n' +
        'Error del CSV de emergencia: ' + csvError.message + '\n\n' +
        'Tus datos siguen en la memoria. No cierres esta pestaña.\n' +
        'Prueba estos pasos:\n' +
        '1. Abre la consola del navegador (F12)\n' +
        '2. Copia este comando: copy(JSON.stringify(rawData))\n' +
        '3. Pega el resultado en un archivo de texto como copia de seguridad');
    }

    loading.classList.remove('active');
  }
}

/**
 * Incremental auto-save during long operations
 * Saves project at key milestones to prevent data loss
 */
let lastAutoSaveTime = 0;
const AUTO_SAVE_INTERVAL = 5 * 60 * 1000; // 5 minutes

async function incrementalAutoSave(force = false) {
  const now = Date.now();

  // Skip if saved recently (unless forced)
  if (!force && (now - lastAutoSaveTime) < AUTO_SAVE_INTERVAL) {
    console.log(`Skipping auto-save (last saved ${Math.round((now - lastAutoSaveTime) / 1000)}s ago)`);
    return;
  }

  try {
    console.log('Performing incremental auto-save...');
    const previousLoadingState = loading.classList.contains('active');
    const previousText = loadingText.textContent;

    // Save in background without disrupting UI
    await saveProject();

    // Restore previous UI state
    if (previousLoadingState) {
      loading.classList.add('active');
      loadingText.textContent = previousText;
    }

    lastAutoSaveTime = now;
    console.log('✓ Incremental auto-save completed');
  } catch (error) {
    console.warn('Incremental auto-save failed:', error.message);
    // Don't throw - let the operation continue
  }
}


async function loadProject(file) {
  setIsRestoring(true);
  try {
    loading.classList.add('active');
    loadingText.textContent = 'Cargando el archivo del proyecto...';

    // Read the project file. Saved projects are gzipped (magic bytes 1f 8b);
    // older saves are plain JSON. Detect by content, not filename, so renamed
    // and pre-compression files both load.
    loadingText.textContent = 'Leyendo el archivo del proyecto...';
    const header = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    const isGzip = header[0] === 0x1f && header[1] === 0x8b;

    let text;
    if (isGzip) {
      loadingText.textContent = 'Descomprimiendo el proyecto...';
      const stream = file.stream().pipeThrough(new DecompressionStream('gzip'));
      text = await new Response(stream).text();
    } else {
      text = await file.text();
    }

    loadingText.textContent = 'Analizando los datos del proyecto...';
    const projectData = JSON.parse(text);

    // Validate project file
    if (!projectData.version || !projectData.metadata || !projectData.data) {
      throw new Error('El formato del archivo de proyecto no es válido');
    }

    console.log(`Loading project from ${projectData.metadata.timestamp}`);
    console.log(`  - Version: ${projectData.version}`);
    console.log(`  - Dataset size: ${projectData.metadata.datasetSize} posts`);
    console.log(`  - Has CIB analysis: ${projectData.metadata.hasCibAnalysis}`);

    // Restore data
    loadingText.textContent = 'Restaurando los datos...';
    setRawData(projectData.data.rawData);
    setVerdicts(projectData.verdicts);
    setFilteredData(projectData.data.filteredData);
    setFilteredIndices(
      projectData.data.filteredIndices
        ? new Uint32Array(projectData.data.filteredIndices)
        : null
    );
    refreshColumnarDataIndex(rawData, 'project restore');

    // Restore analysis results
    loadingText.textContent = 'Restaurando el análisis...';
    setGraphData(projectData.analysis.graphData);
    setNetworkMetrics(projectData.analysis.networkMetrics);
    setCommunities(projectData.analysis.communities);
    if (communities) {
      // Restore communities map (nodeId -> clusterId)
      if (Array.isArray(communities.communities)) {
        communities.communities = new Map(communities.communities);
      } else if (typeof communities.communities === 'object' && communities.communities !== null) {
        // Fallback if saved as object
        communities.communities = new Map(Object.entries(communities.communities));
      }

      // Restore names map
      if (Array.isArray(communities.names)) {
        communities.names = new Map(communities.names);
      } else if (typeof communities.names === 'object' && communities.names !== null) {
        // Fallback if saved as object
        communities.names = new Map(Object.entries(communities.names));
      } else {
        communities.names = new Map();
      }
    }
    vizManager.nodeSizeStats = projectData.analysis.nodeSizeStats;

    // Results of the older, score-based check cannot be compared with the current one.
    setCibDetection(unpackDetection(projectData.analysis.cibDetection));
    if (projectData.analysis.cibDetection && !cibDetection) toast('Este proyecto se guardó con una versión anterior de la comprobación. Sus publicaciones y veredictos están aquí; elige «Buscar coordinación» para volver a contar.');

    // Restore UI state
    loadingText.textContent = 'Restaurando la interfaz...';
    if (projectData.uiState) {
      networkTypeSelect.value = projectData.uiState.networkType;
      nodeSizeBySelect.value = projectData.uiState.nodeSizeBy;
      engagementFilter.value = projectData.uiState.engagementFilter;
      showEngagement();
      timeWindowInput.value = cibDetection?.window || projectData.uiState.timeWindow;
      // Projects saved with the older five-minute default start from the new one.
      if (!timeWindowInput.value || projectData.uiState.cibThreshold !== undefined) timeWindowInput.value = '60';
      compareMeaning.checked = !!projectData.uiState.compareMeaning;
      setRepeatsDropped(projectData.uiState.repeatsDropped || 0);
      dataName = projectData.uiState.dataName || '';
      dateStart.value = projectData.uiState.dateStart;
      dateEnd.value = projectData.uiState.dateEnd;
    }

    // Set platform indicator
    platformIndicator.textContent = projectData.metadata.platform;

    // Update stats
    loadingText.textContent = 'Calculando estadísticas...';
    const statSummary = await calculateStatsChunked(rawData, (message) => {
      loadingText.textContent = message;
    });
    updateStatCards(statSummary);

    // Display metrics if available
    if (networkMetrics) {
      displayMetrics(networkMetrics);
    }

    // Initialize globals with restored data
    if (graphData) {
      console.log('Restoring graph state...');

      // Rebuild adjacency from restored graph
      buildAdjacency(graphData);
      setIdToNode(new Map(graphData.nodes.map(n => [n.id, n])));

      // Update VizManager directly with restored data
      vizManager.updateData(graphData, communities);

      // Sync globals
      setNodes(vizManager.getNodes());
      setIdToNode(vizManager.getIdToNode());

      // Display metrics
      if (networkMetrics) displayMetrics(networkMetrics);
    }

    showDetection();

    // Restore Viz Mode
    const savedMode = projectData.uiState?.vizMode || 'community';
    const vizModeSelect = document.getElementById('viz-mode');
    if (vizModeSelect) {
      vizModeSelect.value = savedMode;
      vizManager.setMode(savedMode);
    }
    renderLegend();

    // Show UI
    setIsRestoring(false); // Restoration complete
    refreshTimeline();
    explorerBuilt = true;
    showWorkChrome();

    loading.classList.remove('active');
    updateCoach();

    console.log('✓ Project loaded successfully');

  } catch (error) {
    console.error('Failed to load project:', error);
    toast('No se pudo cargar el proyecto: ' + error.message, { type: 'error' });
    loading.classList.remove('active');
  }
}

// =========================
// CIB Advanced Parameters (imported from cib-controller.js)
// =========================

// =========================
// CIB detection (OPTIMIZED: Spatial indexing for synchronized posts)
// =========================

// Optimization: Synchronized posting detection moved to Web Worker

/**
 * Resume CIB Detection from checkpoint
 * This function continues CIB analysis from where it left off
 */
// Resume CIB Detection legacy code removed

// Network extraction functions moved to network-extraction.js

// =========================
// Metrics & communities (OPTIMIZED: Cached calculations)
// =========================
// =========================
// Update network (OPTIMIZED: Progressive visualization + cache invalidation)
// =========================
// =========================
let lastFilterKey = null;
const showNewResult = () => (networkTypeSelect.value === 'coordinationNetwork' ? updateNetwork() : null); // this network is the result
function updateNetwork() {
  return new Promise((resolve) => {
    loading.classList.add('active');
    loadingText.textContent = 'Creando la red...';

    // Clear caches when filters change (data has changed)
    networkMetricsCache.clear();
    communityDetectionCache.clear();

    perfMonitor.start('updateNetwork');

    setTimeout(async () => {
      // Skip updates during project restoration
      if (isRestoring) {
        loading.classList.remove('active');
        resolve();
        return;
      }

      const minEngagement = parseInt(engagementFilter.value, 10);
      const startDateValue = dateStart.value ? new Date(dateStart.value).getTime() / 1000 : undefined;
      const endDateValue = dateEnd.value ? (new Date(dateEnd.value).getTime() / 1000) + 86399 : undefined;

      let filtered;
      if (columnarDataIndex && columnarDataIndex.length === rawData.length) {
        setFilteredIndices(filterColumnarIndices(columnarDataIndex, {
          minEngagement,
          startDate: startDateValue,
          endDate: endDateValue,
        }));
        filtered = materializePostsByIndices(rawData, filteredIndices);
      } else {
        filtered = filterData(rawData, {
          minEngagement,
          startDate: startDateValue,
          endDate: endDateValue,
          onDebug(post, details) {
            console.log(`Filter Debug - Post ${post.item_id}:`, details);
          },
        });
        setFilteredIndices(null);
      }

      setFilteredData(filtered);
      console.log(`Filtered: ${filteredData.length} posts out of ${rawData.length} (${rawData.length - filteredData.length} filtered out). MinEngagement: ${minEngagement}, DateRange: ${dateStart.value || 'none'} - ${dateEnd.value || 'none'}`);
      const networkType = networkTypeSelect.value;

      // Coordination results belong to the posts in view, not to the network
      // type: keep them when only the network type changes.
      const filterKey = [minEngagement, startDateValue, endDateValue, rawData.length].join('|');
      if (lastFilterKey !== null && filterKey !== lastFilterKey) {
        setCibDetection(null);
        showDetection();
      }
      lastFilterKey = filterKey;

      const progressCallback = (message) => {
        loadingText.textContent = message;
      };

      let network;
      switch (networkType) {
        case 'mention': network = await extractMentionNetwork(filtered, progressCallback); break;
        case 'coHashtag': network = await extractCoHashtagNetwork(filtered, progressCallback); break;
        case 'userHashtag': network = await extractUserHashtagNetwork(filtered, progressCallback); break;
        case 'hashtag': network = await extractHashtagNetwork(filtered, progressCallback); break;
        case 'photoTag': network = await extractPhotoTagNetwork(filtered, progressCallback); break;
        case 'location': network = await extractLocationNetwork(filtered, progressCallback); break;
        case 'urlCoshare': network = await extractUrlCoshareNetwork(filtered, progressCallback); break;
        case 'repost': network = await extractRepostNetwork(filtered, progressCallback); break;
        case 'coordinationNetwork':
          network = networkOf(cibDetection, filtered);
          break;
        default: network = { nodes: [], links: [] };
      }

      // Store full network for analysis and visualization
      const fullNetwork = network;
      setGraphData(network);

      setCommunities(null);

      // Calculate metrics on full network
      setNetworkMetrics(await calculateNetworkMetrics(fullNetwork, progressCallback));
      displayMetrics(networkMetrics);

      // Show full network stats
      if (statElements.nodes) statElements.nodes.textContent = fullNetwork.nodes.length.toLocaleString('es');
      if (statElements.edges) statElements.edges.textContent = fullNetwork.links.length.toLocaleString('es');
      if (statElements.density) statElements.density.textContent = networkMetrics ? networkMetrics.density : '0';
      if (statElements.communities) statElements.communities.textContent = '0';
      if (statElements.suspicious) statElements.suspicious.textContent = cibDetection ? fmtN(cibDetection.suspiciousUsers.size) : '0';

      // Check if network is empty
      if (fullNetwork.nodes.length === 0 || (fullNetwork.links.length === 0 && networkType !== 'hashtag')) { // hashtags on their own have no lines
        loading.classList.remove('active');
        const what = { mention: 'menciones', coHashtag: 'hashtags usados juntos', hashtag: 'hashtags', userHashtag: 'hashtags',
          photoTag: 'etiquetas en fotos', location: 'lugares', urlCoshare: 'enlaces compartidos por más de una cuenta',
          repost: 'retuits ni citas (solo vienen de X/Twitter)', coordinationNetwork: 'cuentas que actúen juntas' }[networkType] || 'conexiones';
        document.getElementById('net-sub').textContent = networkType === 'coordinationNetwork' && !cibDetection ? 'Esta red muestra el resultado de la comprobación. Primero elige «Buscar coordinación».' : `En las publicaciones a la vista no hay ${what}. Elige otra forma de conectar las cuentas.`;
        vizManager.updateData({ nodes: [], links: [] }, null);
        renderLegend();
        renderHeadline();
        perfMonitor.end('updateNetwork');
        resolve();
        return;
      }

      document.getElementById('net-sub').textContent = networkType === 'hashtag' ? 'Aquí no hay líneas entre los hashtags. Elige «Tabla» para ver cuántas veces se usó cada uno.' : 'Pasa el cursor sobre un punto para ver un resumen; haz clic para leer sus publicaciones.';
      // Build adjacency using rendered network (graphData)
      buildAdjacency(graphData);
      setIdToNode(new Map(graphData.nodes.map(n => [n.id, n])));

      perfMonitor.end('updateNetwork');
      perfMonitor.logMemory();

      // For coordination network, keep CIB risk mode so suspicious nodes stay red;
      // also ensure the viz mode selector reflects the current state.
      if (networkType === 'coordinationNetwork' && cibDetection) {
        vizManager.setMode('risk');
        const vizModeSelect = document.getElementById('viz-mode');
        if (vizModeSelect) vizModeSelect.value = 'risk';
      }

      vizManager.updateData(graphData, communities);
      // Sync globals used by other parts of the app
      setNodes(vizManager.getNodes());
      setIdToNode(vizManager.getIdToNode());
      if (cibDetection) { applyCibFlags(); vizManager.refreshStyling(); }
      loading.classList.remove('active');
      updateCoach();
      renderLegend();
      refreshTableViewIfVisible();
      renderHeadline();
      resolve(); // Resolve when done
    }, 100);
  });
}


// =========================
function postMatchesNodeWrapper(post, node) {
  // Thin wrapper so existing calls still work; delegates to pure utility.
  return postMatchesNode(post, node);
}


// =========================
// Communities button
// =========================
cibBtn.addEventListener('click', () => detectCIB().then(() => { refreshTimeline(); renderSyntheticReport(); return showNewResult(); }).catch(() => {}));

detectBtn.addEventListener('click', async () => {
  if (!graphData || graphData.nodes.length === 0) return;
  loading.classList.add('active');
  loadingText.textContent = 'Detectando comunidades...';

  const progressCallback = (msg) => {
    loadingText.textContent = msg;
  };

  setTimeout(async () => {
    setCommunities(await detectCommunities(graphData, progressCallback));
    if (communities && statElements.communities) statElements.communities.textContent = communities.count;

    // Calculate and display network metrics (including modularity)
    if (!networkMetrics) {
      loadingText.textContent = 'Calculando las medidas de la red...';
      setNetworkMetrics(await calculateNetworkMetrics(graphData, progressCallback));
    }
    displayMetrics(networkMetrics);

    // Update Visualizer with new communities WITHOUT destroying the graph
    vizManager.communities = communities;
    vizManager.currentClusterStats = vizManager.computeClusterStats();
    vizManager.refreshStyling();

    // Initialize community names map if needed
    if (communities && !communities.names) {
      communities.names = new Map();
    }

    // Switch to Community Mode
    vizManager.setMode('community');
    const vizModeSelect = document.getElementById('viz-mode');
    if (vizModeSelect) vizModeSelect.value = 'community';

    // Allow visualizer time to update stats before rendering legend
    setTimeout(() => {
      renderLegend();
      refreshTableViewIfVisible();
      loading.classList.remove('active');
      updateCoach();
    }, 100);
  }, 100);
});

// =========================
// Controls wiring
// =========================
networkTypeSelect.addEventListener('change', updateNetwork);
nodeSizeBySelect.addEventListener('change', () => {
  // Clear cached stats when sizing mode changes
  vizManager.nodeSizeStats = null;
  if (nodes.length > 0) vizManager.refreshStyling({ updateClusters: false });
});
// 'input' only updates the label while dragging; the expensive network rebuild
// happens once on release ('change') instead of dozens of times per drag.
const showEngagement = () => { engagementValue.textContent = `${fmtN(engagementFilter.value)} o más`; };
engagementFilter.addEventListener('input', showEngagement);
engagementFilter.addEventListener('change', () => {
  updateNetwork();
});
function syncTimelineBrushFromDates() {
  const s = dateStart.value ? new Date(dateStart.value).getTime() / 1000 : null;
  const e = dateEnd.value ? (new Date(dateEnd.value).getTime() / 1000) + 86399 : null;
  timelineView.setBrushRange(s == null && e == null ? null : s, e);
}
dateStart.addEventListener('change', () => { updateNetwork(); syncTimelineBrushFromDates(); });
dateEnd.addEventListener('change', () => { updateNetwork(); syncTimelineBrushFromDates(); });

exportBtn.addEventListener('click', () => {
  if (!graphData) return;
  const exportData = {
    ...graphData,
    metrics: networkMetrics,
    communities: communities ? {
      count: communities.count,
      noiseClusterId: communities.noiseClusterId,
      minClusterSize: communities.minClusterSize,
      assignments: Array.from(communities.communities.entries()),
      names: communities.names ? Array.from(communities.names.entries()) : []
    } : null,
    cibDetection: packDetection(cibDetection),
    uiState: {
      networkType: networkTypeSelect.value,
      nodeSizeBy: nodeSizeBySelect.value,
      engagementFilter: engagementFilter.value,
      engagementValue: engagementValue.textContent,
      timeWindow: timeWindowInput.value,
      dateStart: dateStart.value,
      dateEnd: dateEnd.value,
      vizMode: document.getElementById('viz-mode')?.value || 'community'
    }
  };
  const dataStr = JSON.stringify(exportData, null, 2);
  const blob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = `network_analysis_${Date.now()}.json`; link.click();
  URL.revokeObjectURL(url);
});

// Export CIB Detection Results as CSV


// Planted test posts would change every count, so nothing is exported while they are in the data.
function plantedPresent() {
  if (!syntheticDataPresent()) return false;
  toast('Quita las publicaciones de prueba antes de exportar.', { type: 'error' });
  return true;
}

exportCsvBtn.addEventListener('click', () => {
  if (!cibDetection || plantedPresent()) return;
  const csvContent = generateCSVReport(cibDetection, filteredData);

  // Download
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `surfer-accounts-${Date.now()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
});

// Export Investigation Report as HTML
exportReportBtn.addEventListener('click', () => {
  if (!cibDetection || plantedPresent()) return;
  const html = generateInvestigationReport(cibDetection, filteredData, {
    file: dataName, platform: platformIndicator.textContent.replace('· ', '').trim(), duplicates: repeatsDropped,
    minEngagement: parseInt(engagementFilter.value, 10) || 0, made: new Date(),
  });

  // Download
  const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `surfer-report-${Date.now()}.html`;
  link.click();
  URL.revokeObjectURL(url);
});

// Save Project button handler
const saveProjectBtn = document.getElementById('save-project-btn');
if (saveProjectBtn) {
  saveProjectBtn.addEventListener('click', async () => {
    if (!rawData || rawData.length === 0) {
      toast('No hay datos cargados. Carga primero un conjunto de datos.', { type: 'error' });
      return;
    }
    await saveProject();
  });
}

if (searchInput) {
  searchInput.addEventListener('input', (e) => {
    const term = e.target.value.trim().toLowerCase();
    if (!term || !nodes.length) {
      vizManager.clearHighlight();
      graphContainer.classList.remove('hovering');
      if (vizManager?.hideTooltip) vizManager.hideTooltip();
      return;
    }

    const matches = nodes
      .filter(n => (n.label || '').toLowerCase().includes(term) || String(n.id).toLowerCase().includes(term))
      .map(n => vizManager.nodeIndex.get(n.id))
      .filter(index => index !== undefined);

    console.log(`Search: Found ${matches.length} nodes matching "${term}"`);

    if (!matches.length) {
      vizManager.clearHighlight();
      return;
    }

    if (vizManager.graph) {
      vizManager.graph.selectPointsByIndices(matches);
      vizManager.graph.fitViewByPointIndices(matches, 400, 0.2);
    }

    const firstIndex = matches[0];
    const firstNode = nodes[firstIndex];
    if (firstNode) {
      setHoveredNode(firstNode);
      // cosmosHoverIndex was removed
      graphContainer.classList.add('hovering');
      showNodeInfo(firstNode);
    }
  });
}
else {
  console.error('Search input element not found! Check if #search-input exists in HTML.');
}

// OPTIMIZED: Only resize canvas, don't reinitialize everything

let resizeTimeout;
window.addEventListener('resize', () => {
  // Debounce resize to avoid excessive redraws
  clearTimeout(resizeTimeout);
  resizeTimeout = setTimeout(() => vizManager.resize(), 100);
});

// Help Modal functionality
const helpBtn = document.getElementById('help-btn');
const helpModal = document.getElementById('help-modal');
const helpClose = document.getElementById('help-close');
const helpBody = document.getElementById('help-body');

// Simple markdown to HTML converter (basic features)
function markdownToHtml(md) {
  const escapeMarkdownHtml = (value) => String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const escapeAttrValue = (value) => String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const safeHelpUrl = (value) => {
    try {
      const url = new URL(String(value ?? ''), window.location.href);
      if (url.protocol === 'http:' || url.protocol === 'https:' || url.protocol === 'mailto:') {
        return url.toString();
      }
    } catch (_) {
      // Invalid or unsupported URL
    }
    return '#';
  };

  let html = escapeMarkdownHtml(md);

  // Headers
  html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
  html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
  html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');
  html = html.replace(/^#### (.*$)/gim, '<h4>$1</h4>');

  // Bold
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');

  // Italic  
  html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');

  // Code inline
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

  // Links
  html = html.replace(/\[([^\]]+)\]\(([^\)]+)\)/g, (_, text, url) => {
    const safeUrl = escapeAttrValue(safeHelpUrl(url));
    return `<a href="${safeUrl}" target="_blank" rel="noopener noreferrer">${text}</a>`;
  });

  // Horizontal rules
  html = html.replace(/^---$/gim, '<hr>');

  // Lists (basic)
  html = html.replace(/^\- (.*$)/gim, '<li>$1</li>');
  html = html.replace(/^(\d+)\. (.*$)/gim, '<li>$2</li>');

  // Wrap consecutive <li> in <ul>
  html = html.replace(/(<li>.*<\/li>\n?)+/g, function (match) {
    return '<ul>' + match + '</ul>';
  });

  // Paragraphs
  html = html.split('\n\n').map(para => {
    para = para.trim();
    if (!para) return '';
    if (para.startsWith('<h') || para.startsWith('<ul') || para.startsWith('<hr') || para.startsWith('<pre')) {
      return para;
    }
    return '<p>' + para + '</p>';
  }).join('\n');

  // Code blocks
  html = html.replace(/```(\w+)?\n([\s\S]*?)```/g, '<pre><code>$2</code></pre>');

  return html;
}

// Load README content
async function loadReadme() {
  try {
    const response = await fetch('README.md');
    const markdown = await response.text();
    const html = markdownToHtml(markdown);
    helpBody.innerHTML = html;
  } catch (error) {
    console.error('Failed to load README:', error);
    helpBody.innerHTML = '<p>No se pudo cargar la guía. Es el archivo README.md de la carpeta surfer.</p>';
  }
}

// Open modal
if (!window.__helpModalInitialized && helpBtn && helpModal && helpClose && helpBody) {
  window.__helpModalInitialized = true;

  helpBtn.addEventListener('click', () => {
    helpModal.classList.add('active');
    if (!helpBody.dataset.loaded) { helpBody.dataset.loaded = '1'; loadReadme(); }
  });

  // Close modal
  helpClose.addEventListener('click', () => {
    helpModal.classList.remove('active');
  });

  // Close on overlay click
  helpModal.addEventListener('click', () => {
    helpModal.classList.remove('active');
  });

  // Prevent closing when clicking content
  document.querySelector('.help-content')?.addEventListener('click', (e) => {
    e.stopPropagation();
  });

  // Close on Escape key (help modal and node modal)
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (helpModal.classList.contains('active')) {
      helpModal.classList.remove('active');
      return;
    }
    const nodeModal = document.getElementById('node-modal');
    if (nodeModal && nodeModal.style.display !== 'none' && nodeModal.style.display !== '') {
      nodeModal.style.display = 'none';
    }
  });
}

// =========================
// Visualization Mode & Legend Logic
// =========================
const vizModeSelect = document.getElementById('viz-mode');
const legendContent = document.getElementById('legend-content');

if (vizModeSelect) {
  vizModeSelect.addEventListener('change', (e) => {
    const mode = e.target.value;
    vizManager.setMode(mode);
    renderLegend();
  });
}

// For the step by step example (../learn/steps/surfer.js): where a dot and a date are on the screen, and what was found.
if (new URLSearchParams(location.search).has('learn')) window.kitLearn = { viz: vizManager, time: timelineView, account: openAccount, get found() { return cibDetection; }, get posts() { return filteredData; } };
