// Kit context strip: tells the user where a tool sits in the Investigations Lab method.
// Include with <script src="../shared/kit-context.js" data-tool="<id>" defer></script>.
// Styles are set through the CSSOM so it works under a strict style-src CSP and in tools
// that do not load toolkit.css.
(() => {
  const KIT = 'https://kolenyo2099.github.io/investigations_lab_es/';
  const STAGES = ['Enfocar', 'Encontrar', 'Preservar', 'Verificar', 'Analizar', 'Proteger'];
  const VER = ['verification', 'Verificación digital'];
  // id: [stage number, worksheet [id, title] or null]
  const TOOLS = {
    queryforge: [2, ['searching', 'Buscar datos: un marco para descubrirlos']], keepsake: [3, ['archiving', 'Fundamentos de archivado']],
    geolocator: [4, VER], 'same-same': [4, VER], standpoint: [4, VER], autobolt: [4, VER], kiln: [4, VER], skyline: [4, VER], 'ch-ch-changes': [4, VER],
    embedscape: [5, null], jepajepa: [5, null], videologue: [5, null], 'b-rag': [5, null], transcriber: [5, null],
    translate: [5, null], surfer: [5, null], events: [5, null],
    ocr: [5, null], case: [0, ['archiving', 'Fundamentos de archivado']],
    censorama: [6, ['threat-modeling', 'Modelado de amenazas psicosociales']], hrcshare: [6, null]
  };
  const me = document.currentScript;
  const entry = TOOLS[me && me.dataset.tool];
  const learning = new URLSearchParams(location.search).has('learn'); // this is the tool in that example
  if (!entry || document.querySelector('.kit-context')) return;
  const [n, sheet] = entry;

  const strip = document.createElement('div');
  strip.className = 'kit-context';
  strip.setAttribute('role', 'note');
  strip.setAttribute('aria-label', 'Lugar en el método del Investigations Lab');
  strip.style.cssText = 'flex:none;display:flex;flex-wrap:wrap;align-items:center;gap:2px 10px;' +
    'padding:5px 16px;min-height:32px;background:#fff;color:#4b5563;border-bottom:1px solid #cdd3db;' +
    'font-size:14px;line-height:1.45;font-weight:400;text-align:left;position:relative;z-index:1';

  const part = (...kids) => { const s = document.createElement('span'); s.append(...kids); return s; };
  const link = (href, text) => {
    const a = document.createElement('a');
    a.href = href; a.textContent = text; if (learning) a.target = '_top';
    a.style.cssText = 'color:#1747a6;text-decoration:underline;text-underline-offset:2px';
    return a;
  };
  const narrow = matchMedia('(max-width: 640px)');
  const seps = [];
  const sep = () => { const s = part('·'); s.setAttribute('aria-hidden', 'true'); seps.push(s); return s; };
  const wide = [], small = [];
  // Phones get one line: the stage, the way back to the other tools, and the case button.
  const fit = () => {
    [...seps, ...wide].forEach(s => { s.style.display = narrow.matches ? 'none' : ''; });
    small.forEach(s => { s.style.display = narrow.matches ? '' : 'none'; });
    strip.classList.toggle('narrow', narrow.matches);
    strip.style.display = learning && narrow.matches && !strip.dataset.shown ? 'none' : 'flex'; // on a phone the example needs the room, and shows the strip when it is about it
  };

  const num = document.createElement('b');
  num.textContent = n;
  num.style.cssText = 'color:#c8102e;font-weight:700';
  const stage = n ? part('Etapa ', num, ` de 6: ${STAGES[n - 1]}`) : part('Se usa en todas las etapas');
  stage.style.color = '#0f1720';
  stage.style.fontWeight = '600';
  const kids = [stage];
  const all = () => link(new URL('../', me.src).href, 'Todas las herramientas');
  if (sheet) { const m = part('Método: ', link(`${KIT}sheets/${sheet[0]}.html`, `hoja «${sheet[1]}»`)); wide.push(m); kids.push(sep(), m); }
  if (!learning && location.protocol !== 'file:') import(new URL('../learn/examples.js', me.src).href).then(({ EXAMPLES }) => { // an example that people do step by step, if there is one
    const folder = location.pathname.replace(/[^/]*$/, '').split('/').at(-2); if (!EXAMPLES.some(e => e.id === folder)) return;
    const l = link(new URL(`../learn/?${folder}`, me.src).href, 'Aprender paso a paso'), p = part(l); l.target = '_blank'; l.title = 'Abre un ejemplo en una pestaña nueva. Lo que tienes abierto aquí no cambia'; stage.after(sep(), p); wide.push(p); fit();
  }).catch(() => {});
  if (learning) strip.addEventListener('click', (e) => { const a = e.target.closest('a[href$="/case/"]'); if (a) { e.preventDefault(); e.stopImmediatePropagation(); window.open(`${a.href}?learn`, '_blank'); } }, true); // the practice case, not one's own
  const kit = part('Parte del ', link(KIT, 'Investigations Lab Kit')), back = part(all()), backSmall = part(all());
  wide.push(back, kit); small.push(backSmall);
  kids.push(sep(), kit, sep(), back, backSmall);
  strip.append(...kids);
  fit();
  narrow.addEventListener('change', fit);

  const place = () => {
    if (document.body.classList.contains('embed')) return; // Event Data Explorer's article embeds
    const bar = document.querySelector('header.bar');
    if (bar) return void bar.after(strip);
    // Apps that render their header later (AutoBolt is React): wait for it briefly.
    const mo = new MutationObserver(() => {
      const b = document.querySelector('header.bar');
      if (b) { mo.disconnect(); b.after(strip); }
    });
    mo.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => {
      mo.disconnect();
      if (!strip.isConnected) (document.querySelector('.app') || document.body).prepend(strip);
    }, 3000);
  };
  if (learning) document.documentElement.classList.add('learning');
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', place);
  else place();

  // On phones the results come first and the settings wait behind a button (styles in toolkit.css).
  const flips = () => document.querySelectorAll('.app .exp:not(.own-phone)').forEach(exp => {
    const side = exp.querySelector(':scope > aside'), main = exp.querySelector(':scope > main');
    if (!side || !main || exp.classList.contains('has-flip')) return;
    const name = side.dataset.phone || 'Ajustes', b = document.createElement('button');
    b.type = 'button'; b.className = 'btn side-flip';
    const show = (on) => { exp.classList.toggle('side-open', on); b.setAttribute('aria-expanded', on); b.textContent = on ? `Ocultar ${name[0].toLowerCase()}${name.slice(1)}` : name; };
    b.onclick = () => show(!exp.classList.contains('side-open'));
    show(false); exp.classList.add('has-flip'); exp.prepend(b);
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', flips); else flips();

  // The case file, shared by every tool: case-core.js stores it, case-bar.js puts its controls in this strip.
  const load = (file) => new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = new URL(file, me.src).href; s.onload = res; s.onerror = rej;
    document.head.append(s);
  });
  if (location.protocol !== 'file:' && (learning || window.top === window)) load('case-core.js').then(() => load('case-bar.js')).catch(() => console.warn('The case controls did not load.'));
})();
