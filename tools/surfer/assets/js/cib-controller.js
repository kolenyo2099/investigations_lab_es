/**
 * Coordination check: starts the worker, keeps the result, and shows it.
 */
import { filteredData, cibDetection, nodes, vizManager, setCibDetection } from './state.js';
import { saveCheckpoint, clearCheckpoint } from './data-loader.js';
import { openAccount, renderLegend, renderPostHTML } from './ui-controller.js';
import { createWorkerManager } from './worker-utils.js';
import { toast } from './notifications.js';
import { escapeAttr, escapeHtml } from './utils.js';
import { normalizeUserIdentifier } from './post-utils.js';
import { SIGNALS } from './co-action.js';
import { SIGNAL_INFO, accountIndex, contextLines, fmt, fmtWindow, plural, readLine, rowsFromPosts, setLine, signalLine, unpackDetection } from './evidence.js';

const TIMEOUT_MS = 15 * 60 * 1000; // without a sign of life; reading many posts by meaning can take longer than that in all
const manager = createWorkerManager('assets/js/cib-worker.js');
let running = null;
const $ = (id) => document.getElementById(id);

/** Resolves when the result is on screen, or with 'cancelled'. A second call joins the running check. */
export function detectCIB() {
  if (!filteredData?.length) return Promise.resolve();
  return (running ||= run().finally(() => { running = null; }));
}

async function run() {
  const loading = $('loading'), text = $('loading-text'), cancel = $('cancel-cib-btn');
  loading.classList.add('active');
  text.textContent = 'Iniciando la comprobación';
  let worker, onMessage, onCancel, timer;
  try {
    worker = await manager.ensureWorker();
    saveCheckpoint('CIB Detection', 0, { stage: 'Iniciando la comprobación' }, { includeData: true });
    const result = await new Promise((resolve, reject) => {
      // A browser can stop a worker in a background tab without saying so.
      const wait = () => { clearTimeout(timer); timer = setTimeout(() => { manager.markUnhealthy(); reject(new Error('No hubo respuesta durante 15 minutos. Prueba con menos fechas o un margen de tiempo más corto.')); }, TIMEOUT_MS); };
      wait();
      onMessage = ({ data: m }) => {
        wait();
        if (m.type === 'progress') text.textContent = m.message;
        else if (m.type === 'complete') resolve(m.result);
        else if (m.type === 'error') reject(new Error(m.error));
      };
      onCancel = () => { manager.terminate(); resolve(null); };
      worker.addEventListener('message', onMessage);
      cancel.style.display = 'inline-block';
      cancel.addEventListener('click', onCancel);
      worker.postMessage({ type: 'detect', rows: rowsFromPosts(filteredData), window: Number($('time-window').value), meaning: $('compare-meaning').checked });
    });
    clearCheckpoint().catch(() => {});
    if (!result) return 'cancelled';
    if (result.said?.failed) manager.terminate(); // so that another try begins from nothing
    setCibDetection(unpackDetection(result));
    showDetection();
  } catch (err) {
    clearCheckpoint().catch(() => {});
    toast('La comprobación no pudo terminar. ' + err.message, { type: 'error' });
    throw err;
  } finally {
    clearTimeout(timer);
    worker?.removeEventListener('message', onMessage);
    cancel.removeEventListener('click', onCancel);
    cancel.style.display = 'none';
    loading.classList.remove('active');
  }
}

/** Put the current result on screen: card, headline, network colours, exports. */
export function showDetection() {
  const has = !!cibDetection;
  $('export-report-btn').disabled = !has;
  $('export-csv-btn').disabled = !cibDetection?.suspiciousUsers.size;
  const option = document.querySelector('#network-type option[value="coordinationNetwork"]');
  if (option) option.disabled = !cibDetection?.suspiciousUsers.size;
  $('stat-suspicious').textContent = has ? fmt(cibDetection.suspiciousUsers.size) : '0';
  if (has) { displayCIBResults(cibDetection); displaySayings(cibDetection.said); } else $('cib-panel').style.display = $('said-panel').style.display = 'none';
  applyCibFlags();
  if (has && vizManager) {
    vizManager.setMode('risk');
    $('viz-mode').value = 'risk';
    vizManager.refreshStyling();
    renderLegend();
  } else if (vizManager?.mode === 'risk') {
    vizManager.setMode('community');
    $('viz-mode').value = 'community';
    renderLegend();
  }
  window.dispatchEvent(new Event('surfer:cib-results'));
}

/** Mark the current network's dots with the latest result. */
export function applyCibFlags() {
  const byName = new Map();
  accountIndex(cibDetection).forEach((x, id) => byName.set(normalizeUserIdentifier(id), { ...x, id }));
  (nodes || []).forEach(node => {
    node.together = node.type === 'user' ? byName.get(normalizeUserIdentifier(node.id)) || null : null;
    node.suspicious = !!node.together;
  });
}

const GROUPS_SHOWN = 10;
function displayCIBResults(det) {
  const row = ({ value, hint, off }, name) =>
    `<li class="sig${off ? ' off' : ''}"><span class="sig-n">${name}${hint ? `<span class="hint">${hint}</span>` : ''}</span><span class="sig-v">${value}</span></li>`;
  let html = `<ul class="sig-list">${SIGNALS.map(s => row(signalLine(det, s), SIGNAL_INFO[s].name)).join('')}</ul>`;

  if (det.groups.length) {
    const group = (g, i) => {
      const names = g.users.map(u => det.names.get(u) || u).map(n => `<button type="button" class="lnk" data-account="${escapeAttr(n)}">@${escapeHtml(n)}</button>`), more = names.length - 12;
      const facts = [`${plural(g.posts, 'publicación', 'publicaciones')} en total`, ...contextLines(g)];
      const shared = [g.links && plural(g.links, 'enlace compartido', 'enlaces compartidos'), g.reposts && plural(g.reposts, 'republicación compartida', 'republicaciones compartidas')].filter(Boolean);
      return `<li><details${i === 0 ? ' open' : ''}><summary><b>Grupo ${i + 1}</b>: ${plural(g.users.length, 'cuenta')}, juntas ${[plural(g.times, 'vez', 'veces'), ...shared].join(', ')}</summary>
        <p class="names">${names.slice(0, 12).join(' ')}${more > 0 ? ` <span hidden>${names.slice(12).join(' ')}</span> <button type="button" class="lnk more">y ${fmt(more)} más</button>` : ''}</p>
        <p class="hint">${facts.join('. ')}.</p></details></li>`;
    };
    html += `<h4 class="eyebrow">Grupos</h4><ul class="sig-groups">${det.groups.slice(0, GROUPS_SHOWN).map(group).join('')}</ul>`;
    if (det.groups.length > GROUPS_SHOWN) html += `<p class="hint">Hay ${fmt(det.groups.length - GROUPS_SHOWN)} más en la red y en el informe.</p>`;
    html += '<div class="sig-foot"><button type="button" class="btn sm" id="view-coord-network-btn">Ver estas cuentas como red</button></div>';
  }
  const by = det.rounds ? `El azar se mide desplazando al azar cada publicación hasta ${fmtWindow(det.shift)} y volviendo a contar, ${det.rounds} veces.` : '';
  html += `<p class="hint">Las coincidencias se cuentan en un margen de ${fmtWindow(det.window)}. ${by}</p>`;

  $('cib-results').innerHTML = html;
  $('cib-panel').style.display = 'block';
  $('cib-results').onclick = ({ target: b }) => { if (b.dataset?.account) openAccount(b.dataset.account); else if (b.classList.contains('more')) { b.previousElementSibling.hidden = false; b.remove(); } };
  $('view-coord-network-btn')?.addEventListener('click', () => {
    const sel = $('network-type');
    sel.value = 'coordinationNetwork';
    sel.dispatchEvent(new Event('change'));
  });
}

const SETS_SHOWN = 20, POSTS_SHOWN = 100, TITLE = 140;
/** Posts that say nearly the same, or why there are none to show. It never says nothing. */
function displaySayings(said) {
  const ask = (label) => `<div><button type="button" class="btn" id="compare-now">${label}</button></div>`;
  let html;
  if (!said) html = `<p>Surfer todavía no las ha buscado. Un modelo de lenguaje puede leer todas las publicaciones a la vista y encontrarlas por ti. La primera vez, el navegador tiene que descargarlo: son 135 MB. Tus publicaciones no salen de tu dispositivo.</p>${ask('Comparar por significado')}`;
  else if (said.failed) html = `<p>${said.why ? `No se pudieron comparar las publicaciones. El navegador respondió: ${escapeHtml(said.why)}` : 'No se pudo cargar el modelo de lenguaje, así que las publicaciones no se compararon. Viene de huggingface.co y cdn.jsdelivr.net, y un bloqueador de anuncios, una VPN o una red restrictiva pueden impedirlo. Todo lo demás de esta página está completo.'}</p>${ask('Reintentar')}`;
  else if (!said.posts) html = '<p>No había nada que comparar, porque ninguna publicación a la vista tiene cinco o más palabras propias.</p>';
  else {
    const set = (x, k) => {
      const text = filteredData[x.i]?.data?.desc || '', more = x.posts.length - POSTS_SHOWN;
      return `<li><details${k ? '' : ' open'}><summary><b>“<bdi>${escapeHtml(text.slice(0, TITLE))}${text.length > TITLE ? '…' : ''}</bdi>”</b> ${setLine(x)}</summary>
        <div class="posts">${x.posts.slice(0, POSTS_SHOWN).map(i => renderPostHTML(filteredData[i], true)).join('')}</div>${more > 0 ? `<p class="hint">Se muestran las primeras ${POSTS_SHOWN} de ${fmt(x.posts.length)}.</p>` : ''}</details></li>`;
    };
    html = `<p>${said.sets.length ? `<b>${plural(said.accounts, 'cuenta')}</b> escribieron casi lo mismo que otra, en ${plural(said.sets.length, 'conjunto')} de publicaciones.` : '<b>No hay dos cuentas</b> que hayan escrito casi lo mismo.'} Surfer leyó ${readLine(said)}.${said.sets.length ? ' El modelo de lenguaje que las comparó comete errores, así que lee las publicaciones antes de darlo por bueno.' : ''}</p>
      ${said.sets.length ? `<ul class="sig-groups">${said.sets.slice(0, SETS_SHOWN).map(set).join('')}</ul>` : ''}${said.sets.length > SETS_SHOWN ? `<p class="hint">Hay ${fmt(said.sets.length - SETS_SHOWN)} conjuntos más en el informe.</p>` : ''}`;
  }
  $('said-results').innerHTML = html;
  $('said-panel').style.display = 'block';
  $('said-results').onclick = async ({ target: b }) => {
    if (b.dataset?.account) return openAccount(b.dataset.account);
    if (b.id !== 'compare-now') return;
    $('compare-meaning').checked = true;
    $('cib-btn').click();
    if (await detectCIB().catch(() => {}) === 'cancelled') $('compare-meaning').checked = false; else $('said-h').focus({ preventScroll: true }); // joins the check that the click began
  };
}
