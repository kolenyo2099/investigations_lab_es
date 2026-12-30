/**
 * UI Controller
 *
 * DOM-only rendering helpers for stats, legends, coaching tips, and modals.
 */

import { escapeHtml, escapeAttr } from './utils.js';
import { graphData, networkMetrics, communities, vizManager, rawData, filteredData, nodes, cibDetection, adjacency, idToNode, comparisonState, setComparisonState } from './state.js';
import { NODE_TYPE_COLORS, communityColors, TOGETHER_COLOR, OTHERS_COLOR } from './visualization.js';
import { SIGNAL_INFO, accountIndex, countsText, contextLines, fmt, fmtWindow, pairEvidence, plural, rowsFromPosts, sameWords } from './evidence.js';
import { postEngagement, postMatchesNode, postUrl, safeExternalUrl } from './post-utils.js';
import { renderVerdict } from './verdicts.js';

export function updateStatCards(statsData) {
  if (!statsData) return;
  const posts = document.getElementById('stat-posts');
  const users = document.getElementById('stat-users');
  const hashtags = document.getElementById('stat-hashtags');
  const engagement = document.getElementById('stat-engagement');

  if (posts) posts.textContent = (statsData.posts ?? 0).toLocaleString('es');
  if (users) users.textContent = (statsData.users ?? 0).toLocaleString('es');
  if (hashtags) hashtags.textContent = (statsData.hashtags ?? 0).toLocaleString('es');
  if (engagement) engagement.textContent = (statsData.engagement ?? 0).toLocaleString('es');
}

// What the dots and lines of each network are.
const COACH = {
  mention: 'Cada línea une una cuenta con otra que sus publicaciones mencionan. Los puntos grandes se mencionan a menudo o mencionan a muchas otras.',
  repost: 'Cada línea une una cuenta con otra cuyas publicaciones repite o cita.',
  urlCoshare: 'Cada línea une una cuenta con un enlace que publicó. Haz clic en un enlace para ver quién lo publicó y cuándo.',
  coHashtag: 'Cada línea une dos hashtags usados en la misma publicación. Los hashtags que siempre aparecen juntos pueden venir de una campaña o de una broma popular.',
  userHashtag: 'Cada línea une una cuenta con un hashtag que usó. Haz clic en un hashtag para ver quién lo usa.',
  hashtag: 'Cada punto es un hashtag. Cuanto más grande, más publicaciones lo usan.',
  photoTag: 'Cada línea une una cuenta con otra que etiquetó en una foto.',
  location: 'Cada línea une una cuenta con un lugar desde el que publicó.',
  coordinationNetwork: 'Cada punto es una cuenta de un grupo, y cada línea une dos cuentas que actuaron juntas las veces suficientes para contar. Haz clic en un punto para ver con quién y con qué frecuencia.'
};
export function updateCoach() {
  const coach = document.getElementById('edu-coach'), of = communities?.count ?? 0, dens = 100 * (parseFloat(networkMetrics?.density) || 0);
  if (!coach) return;
  if (!graphData?.nodes.length) { coach.innerHTML = '<p>Pasa el cursor sobre un punto para ver un resumen y haz clic para leer sus publicaciones.</p>'; return; }
  coach.innerHTML = `<p>${COACH[document.getElementById('network-type')?.value] || ''}</p>
    ${dens ? `<p>De cada 100 conexiones que podría haber aquí, ${dens < 1 ? 'existe menos de 1' : `existen unas ${fmt(Math.round(dens))}`}. Eso es la densidad.</p>` : ''}
    <p>${of ? `${of === 1 ? 'Se encontró' : 'Se encontraron'} <b>${fmt(of)}</b> ${of === 1 ? 'comunidad' : 'comunidades'}. Los puntos de cada una están más conectados entre sí que con el resto.` : '«Buscar comunidades», en los ajustes, ordena los puntos en conjuntos que están más conectados entre sí que con el resto.'}</p>`;
}

export function renderLegend() {
  const legendContent = document.getElementById('legend-content');
  if (!legendContent || !vizManager) return;

  const networkTypeSelect = document.getElementById('network-type');
  if (networkTypeSelect?.value === 'coordinationNetwork') {
    legendContent.innerHTML = Object.values(SIGNAL_INFO).map(s =>
      `<div class="legend-item"><div class="legend-dot" style="background:${s.color};"></div><span>${s.name}</span></div>`).join('');
    return;
  }

  const mode = vizManager.mode, rename = document.querySelector('.legend-note');
  if (rename) rename.hidden = true;

  if (mode === 'risk') {
    legendContent.innerHTML = `
      <div class="legend-item"><div class="legend-dot" style="background:${TOGETHER_COLOR};"></div><span>Actúa junto con otras</span></div>
      <div class="legend-item"><div class="legend-dot" style="background:${OTHERS_COLOR};"></div><span>Las demás</span></div>
    `;
    return;
  }

  if (mode === 'community') {
    const stats = vizManager.currentClusterStats;
    if (!stats || stats.size === 0) {
      const kinds = new Set(vizManager.getNodes().map(n => (n.type === 'user' ? (n.verified ? 'userVerified' : 'userUnverified') : n.type)));
      const names = { userVerified: 'Cuenta verificada', userUnverified: 'Cuenta', link: 'Enlace', hashtag: 'Hashtag', location: 'Lugar' };
      legendContent.innerHTML = Object.keys(names).filter(k => kinds.has(k)).map(k => `<div class="legend-item"><div class="legend-dot" style="background:${NODE_TYPE_COLORS[k]};"></div><span>${names[k]}</span></div>`).join('') + '<p class="hint">«Buscar comunidades», en los ajustes, agrupa los puntos.</p>';
      return;
    }

    legendContent.innerHTML = '';
    if (rename) rename.hidden = false;
    const sortedCids = Array.from(stats.keys()).sort((a, b) => a - b);
    const noiseId = communities?.noiseClusterId;

    sortedCids.forEach(cid => {
      const stat = stats.get(cid);
      if (stat.isNoise || cid === noiseId) return;

      let color = communityColors[(cid - 1) % communityColors.length];
      const customName = communities?.names?.get(cid) || `Comunidad ${cid}`;

      const item = document.createElement('div');
      item.className = 'legend-item';
      item.style.display = 'flex';
      item.style.alignItems = 'center';
      item.style.marginBottom = '0.5rem';

      item.innerHTML = `
        <div class="legend-dot" style="background:${color}; flex-shrink:0;"></div>
        <input type="text" class="legend-input" value="${escapeAttr(customName)}" data-cid="${cid}" style="
          border: 1px solid transparent;
          background: transparent;
          font-size: 0.75rem;
          color: #374151;
          width: 100%;
          margin-left: 0.5rem;
          border-radius: 4px;
          padding: 2px 4px;
        " placeholder="Comunidad ${cid}">
        <span style="font-size:0.7rem; color:#9ca3af; margin-left:auto;">(${stat.size})</span>
      `;

      const input = item.querySelector('input');
      input.addEventListener('focus', () => input.style.border = '1px solid #d1d5db');
      input.addEventListener('blur', () => input.style.border = '1px solid transparent');
      input.addEventListener('change', (e) => {
        const newName = e.target.value;
        if (communities) {
          if (!communities.names) communities.names = new Map();
          communities.names.set(cid, newName);
        }
        // Reflect the rename on the canvas cluster labels too
        vizManager?.scheduleClusterLabelRefresh?.();
      });

      legendContent.appendChild(item);
    });
  }
}

// =========================
// Posts
// =========================

const SHOWN = 300; // the most posts written into one list
const when = (t) => (t > 0 ? `${new Date(t * 1000).toLocaleString('es', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', ...(t % 60 ? { second: '2-digit' } : {}), timeZone: 'UTC' })} UTC` : 'sin hora');
const inView = () => (filteredData?.length ? filteredData : rawData) || [];

/** An account's own posts in the order of time, and those that only name it. For anything else, all posts with it. */
export function postsOf(node) {
  const time = (p) => p.data?.createTime || 0, all = inView().filter(p => postMatchesNode(p, node)).sort((a, b) => time(a) - time(b));
  if (node.type !== 'user') return [all.sort((a, b) => postEngagement(b) - postEngagement(a)), []];
  const own = new Set(all.filter(p => postMatchesNode({ data: { author: p.data?.author } }, node)));
  return [[...own], all.filter(p => !own.has(p))];
}

/** @param {boolean} [open] whether the name opens the window of the account; not inside that window itself */
export function renderPostHTML(p, open = false) {
  const d = p?.data || {}, name = d.author?.uniqueId, text = d.desc || '', url = safeExternalUrl(postUrl(p)), eng = postEngagement(p), place = d._instagram?.location?.name;
  const links = (d.urls || []).map(u => u?.url).filter(u => u && !text.includes(u)), same = sameWords(inView(), p);
  return `<div class="post"><div class="post-h">${open && name ? `<button type="button" class="lnk" data-account="${escapeAttr(name)}">@${escapeHtml(name)}</button>` : `<b>${name ? `@${escapeHtml(name)}` : '(usuario desconocido)'}</b>`} <span class="hint">${when(d.createTime)}${eng ? ` · interacciones: ${fmt(eng)}` : ''}${place ? ` · ${escapeHtml(place)}` : ''}</span>${url ? ` <a href="${escapeAttr(url)}" target="_blank" rel="noopener">ver publicación</a>` : ''}</div>
    <div>${escapeHtml(text.slice(0, 600))}${text.length > 600 ? '…' : ''}</div>
    ${links.length ? `<div class="hint">Enlace: ${links.map(escapeHtml).join(', ')}</div>` : ''}
    ${same.length ? `<div class="hint same">Las mismas palabras en ${plural(same.length, 'otra cuenta', 'otras cuentas')}: ${same.slice(0, 6).map(n => `@${escapeHtml(n)}`).join(', ')}${same.length > 6 ? ` y ${fmt(same.length - 6)} más` : ''}</div>` : ''}
  </div>`;
}
const postList = (posts, none = 'No hay publicaciones con los filtros actuales.') => (posts.length
  ? `<div class="posts">${posts.slice(0, SHOWN).map(renderPostHTML).join('')}</div>${posts.length > SHOWN ? `<p class="hint">Se muestran las primeras ${SHOWN} de ${fmt(posts.length)}.</p>` : ''}` : `<p class="hint">${none}</p>`);

// =========================
// Account window
// =========================

/** The account in the current network or, if it is not part of that, what its posts say about it. */
function accountNode(name) {
  const known = [name, `u_${name}`, `@${name}`].map(id => idToNode.get(id)).find(Boolean) || nodes.find(n => n.label === name || n.label === `@${name}`);
  if (known) return known;
  const d = inView().find(p => p.data?.author?.uniqueId === name)?.data, id = String(d?.author.id ?? name), x = accountIndex(cibDetection).get(id);
  return { id, label: name, type: 'user', followers: d?.authorStats?.followerCount || 0, verified: !!d?.author.verified, together: x ? { ...x, id } : null };
}
export const openAccount = (name) => openNodeModal(accountNode(name));

/** Two accounts side by side: first what they posted together, then everything. */
function openComparisonView(node, name) {
  const other = accountNode(name), pair = node.together.partners.find(p => p.name === name), within = fmtWindow(cibDetection.window), at = (id) => document.getElementById(id), MOST = 100;
  setComparisonState({ primaryNode: node, comparisonNode: other });
  at('modal-content-wrapper').style.width = 'min(1200px, 95vw)';
  at('modal-title').innerHTML = `@${escapeHtml(node.label)} y @${escapeHtml(name)} <button type="button" class="btn sm" id="back-to-single">Volver</button>`;
  at('back-to-single').onclick = () => openNodeModal(node);

  const e = pairEvidence(rowsFromPosts(inView()), node.together.id, pair.id, cibDetection);
  const line = (r) => `<div><b>@${escapeHtml(r.name)}</b> ${escapeHtml(r.text.slice(0, 300))}</div>`;
  const list = (title, items, head) => (items.length ? `<div><h3>${title} (${fmt(items.length)})</h3><div class="posts">${items.slice(0, MOST).map(x => `<div class="post">${head(x)}${x.posts.slice(0, 8).map(line).join('')}</div>`).join('')}</div>${items.length > MOST ? `<p class="hint">Se muestran los primeros ${MOST}.</p>` : ''}</div>` : '');
  const shared = (x) => `<div class="hint">${when(x.start)}</div><div class="post-l">${escapeHtml(x.item)}</div>`;
  const column = (n) => { const [own] = postsOf(n); return `<div><h3>Todas las publicaciones de @${escapeHtml(n.label)} (${fmt(own.length)})</h3>${postList(own)}</div>`; };
  at('modal-body').innerHTML = `<p><b>Estas dos cuentas: ${countsText(pair)}</b>, en un margen de ${within} entre sí.</p>
    <div class="two">${list('Ambas publicaron el mismo enlace', e.links, shared)}${list('Ambas republicaron lo mismo', e.reposts, shared)}${list(`Ambas publicaron en un margen de ${within}`, e.moments, (x) => `<div class="hint">${when(x.start)}</div>`)}</div>
    <div class="two">${column(node)}${column(other)}</div>`;
  at('modal-content-wrapper').scrollTop = 0;
}

export function openNodeModal(node) {
  fillNodeModal(node);
  renderVerdict(node, document.getElementById('modal-body'));
}
/** Whom an account acts together with, and how often. Counts only. */
function togetherHTML(node) {
  const x = node.together;
  if (!x) return '';
  const g = cibDetection.groups[x.group], also = contextLines(g), shown = x.partners.slice(0, 50);
  return `<div class="together">
    <h3>Actúa junto con ${plural(x.partners.length, 'cuenta')}</h3>
    <p class="hint">Grupo ${x.group + 1}, ${plural(g.users.length, 'cuenta')}. Contado en un margen de ${fmtWindow(cibDetection.window)}. Elige una cuenta para comparar las dos.</p>
    <table><thead><tr><th>Cuenta</th><th>Veces juntas</th><th>Mismos enlaces</th><th>Mismas republicaciones</th></tr></thead><tbody>
      ${shown.map(p => `<tr><td><a href="#" class="comparison-link" data-username="${escapeAttr(p.name)}">@${escapeHtml(p.name)}</a></td><td>${fmt(p.sync)}</td><td>${fmt(p.links)}</td><td>${fmt(p.reposts)}</td></tr>`).join('')}
    </tbody></table>
    ${x.partners.length > shown.length ? `<p class="hint">Hay ${fmt(x.partners.length - shown.length)} más en el informe.</p>` : ''}
    ${also.length ? `<p class="hint">En este grupo: ${also.join('; ')}.</p>` : ''}
  </div>`;
}

const TYPES = { hashtag: 'Hashtag', link: 'Enlace', location: 'Lugar' };
function fillNodeModal(node) {
  const at = (id) => document.getElementById(id), account = node.type === 'user', [posts, named] = postsOf(node), near = [...(adjacency.get(node.id) || [])], followers = posts.findLast(p => p.data.authorStats?.followerCount)?.data.authorStats.followerCount || node.followers;
  setComparisonState(null);
  at('modal-content-wrapper').style.width = 'min(780px, 92vw)';
  at('modal-title').textContent = `${account ? '@' : node.type === 'hashtag' ? '#' : ''}${String(node.label || node.id)}`;

  const facts = [
    !account && ['Tipo', TYPES[node.type] || node.type],
    ['Publicaciones', fmt(posts.length)],
    account && ['Seguidores', followers ? fmt(followers) : 'no figura en los datos'],
    near.length > 0 && ['Conexiones', node.degree > near.length ? `${fmt(node.degree)}, con ${plural(near.length, 'punto distinto', 'puntos distintos')}` : fmt(near.length)],
    account && node.verified && ['Verificada', 'Sí'],
    node.type === 'location' && ['Coordenadas', `${node.lat?.toFixed(4) || '?'}, ${node.lng?.toFixed(4) || '?'}`]
  ].filter(Boolean);
  at('modal-body').innerHTML = `
    <dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${escapeHtml(v)}</dd></div>`).join('')}</dl>
    ${togetherHTML(node)}
    <div><h3>${account ? 'Sus publicaciones' : 'Publicaciones'} (${fmt(posts.length)})</h3>${postList(posts)}</div>
    ${named.length ? `<div><h3>Publicaciones que la mencionan (${fmt(named.length)})</h3>${postList(named)}</div>` : ''}
    ${near.length ? `<div><h3>Conectado con (${fmt(near.length)})</h3><p class="near">${near.slice(0, 30).map(id => `<code>${escapeHtml(idToNode.get(id)?.label || id)}</code>`).join(' ')}${near.length > 30 ? ` y ${fmt(near.length - 30)} más` : ''}</p></div>` : ''}
    ${node.together ? '<p class="note">Busca primero una explicación corriente. Una redacción con varias cuentas, una aplicación que publica en todas, los fans, los voluntarios de una campaña o la gente que repite una broma o un titular también actúan juntos.</p>' : ''}`;
  at('modal-body').querySelectorAll('.comparison-link').forEach(a => a.addEventListener('click', (e) => { e.preventDefault(); openComparisonView(node, a.dataset.username); }));
  at('modal-content-wrapper').scrollTop = 0;
  at('node-modal').style.display = 'flex';
}

export function showNodeInfo(node) {
  const nodeDetails = document.getElementById('node-details');
  const nodeInfo = document.getElementById('node-info');

  let html = `<div class="info-row"><span class="info-label">Nombre:</span> <span class="info-value">${escapeHtml(node.label)}</span></div>`;
  html += `<div class="info-row"><span class="info-label">Tipo:</span> <span class="info-value">${node.type === 'user' ? 'Cuenta' : TYPES[node.type] || escapeHtml(node.type)}</span></div>`;
  if (node.degree !== undefined) html += `<div class="info-row"><span class="info-label">Conexiones:</span> <span class="info-value">${node.degree}</span></div>`;
  if (node.followers !== undefined) html += `<div class="info-row"><span class="info-label">Seguidores:</span> <span class="info-value">${(node.followers || 0).toLocaleString()}</span></div>`;
  if (node.count !== undefined) html += `<div class="info-row"><span class="info-label">Usado en:</span> <span class="info-value">${plural(node.count, 'publicación', 'publicaciones')}</span></div>`;
  if (node.suspicious) {
    const x = node.together;
    html += `<div class="info-row"><span class="info-label">Actúa junto con:</span> <span class="info-value">${plural(x.partners.length, 'cuenta')}</span></div>`;
    html += `<div class="info-row"><span class="info-label">Máximo con una cuenta:</span> <span class="info-value">${countsText(x)}</span></div>`;
  }
  if (communities && communities.communities.has(node.id)) {
    const cid = communities.communities.get(node.id);
    const isNoise = cid === communities.noiseClusterId;
    const clusterLabel = isNoise ? 'Ruido' : `#${cid}`;
    html += `<div class="info-row"><span class="info-label">Comunidad:</span> <span class="info-value">${clusterLabel}</span></div>`;
  }
  if (node.verified) html += `<div class="info-row" style="color:#2563eb; font-weight: 600;">✓ Verificada</div>`;
  if (nodeDetails) nodeDetails.innerHTML = html;
  if (nodeInfo) nodeInfo.style.display = 'block';
}

export function initModalListeners() {
  const modalEl = document.getElementById('node-modal');
  const modalClose = document.getElementById('modal-close');
  const closeInfo = document.getElementById('close-info');

  if (modalClose) modalClose.addEventListener('click', () => { if (modalEl) modalEl.style.display = 'none'; });
  if (modalEl) modalEl.addEventListener('click', (e) => { if (e.target === modalEl) modalEl.style.display = 'none'; });
  if (closeInfo) closeInfo.addEventListener('click', () => { const nodeInfo = document.getElementById('node-info'); if (nodeInfo) nodeInfo.style.display = 'none'; });
}

export function displayMetrics(metrics) {
  const metricsPanel = document.getElementById('metrics-panel');
  const metricsList = document.getElementById('metrics-list');
  if (!metricsPanel || !metricsList) return;

  if (!metrics) {
    metricsPanel.style.display = 'none';
    return;
  }

  const items = [
    { label: 'Nodos', value: metrics.nodes ?? 0 },
    { label: 'Aristas', value: metrics.edges ?? 0 },
    { label: 'Densidad', value: typeof metrics.density === 'number' ? metrics.density.toFixed(4) : '0' },
    { label: 'Grado medio', value: typeof metrics.avgDegree === 'number' ? metrics.avgDegree.toFixed(2) : '0' },
    { label: 'Grado máximo', value: metrics.maxDegree ?? 0 },
    { label: 'Agrupamiento medio', value: typeof metrics.avgClustering === 'number' ? metrics.avgClustering.toFixed(3) : '0' }
  ];

  // Add modularity if communities are detected
  if (communities && communities.modularity !== undefined) {
    const modularityValue = communities.modularity.toFixed(3);
    const modularityClass = communities.modularity > 0.3 ? 'good-modularity' : '';
    items.push({
      label: 'Modularidad',
      value: modularityValue,
      className: modularityClass
    });
  }

  metricsList.innerHTML = items.map(item =>
    `<li><span class="metric-name">${escapeHtml(item.label)}</span><span class="metric-value ${escapeHtml(item.className || '')}">${escapeHtml(String(item.value))}</span></li>`
  ).join('');

  metricsPanel.style.display = 'block';
}
