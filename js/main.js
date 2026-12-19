/* NOVA app shell: sidebar, router, background effects */

import { getSettings, applyAppearance, subscribe, faviconUrl } from './store.js';
import { icon, starSvg, toast, esc } from './ui.js';
import { installCloakEngine, resolveCloak, panic } from './cloak.js';
import { mountProxy, proxyOnShow } from './browser.js';
import { mountHome, refreshHome } from './home.js';
import { mountGames } from './games-view.js';
import { mountTools } from './tools.js';
import { mountMusic } from './music.js';
import { mountSettings, settingsOnShow } from './settings.js';

const VIEWS = [
  { id: 'home', label: 'Home', icon: 'home', mount: mountHome, group: 'explore' },
  { id: 'proxy', label: 'Proxy', icon: 'globe', mount: mountProxy, group: 'explore' },
  { id: 'games', label: 'Games', icon: 'gamepad', mount: mountGames, group: 'explore' },
  { id: 'music', label: 'Music', icon: 'music', mount: mountMusic, group: 'explore' },
  { id: 'tools', label: 'Tools', icon: 'tools', mount: mountTools, group: 'explore' },
  { id: 'settings', label: 'Settings', icon: 'settings', mount: mountSettings, group: 'system' },
];

const mounted = new Set();

function updateCloakChip() {
  const chip = document.getElementById('cloak-chip');
  if (!chip) return;
  const c = resolveCloak();
  const isNone = c.id === 'none';
  const iconHtml = isNone
    ? `<span style="display:grid;place-items:center;width:18px;height:18px;color:var(--accent-2)">${starSvg(16)}</span>`
    : `<img src="${esc(c.icon)}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'dot'}))">`;
  chip.innerHTML = `${iconHtml}<span class="cc-text"><span>Tab disguise</span><b>${esc(isNone ? 'Visible (NOVA)' : c.label)}</b></span><span class="dot" title="Disguise active"></span>`;
}

function renderNav(activeId) {
  document.querySelectorAll('.nav-item[data-view]').forEach((el) => {
    el.classList.toggle('active', el.dataset.view === activeId);
  });
}

function buildShell() {
  const app = document.getElementById('app');
  const navBtn = (v) =>
    `<button class="nav-item" data-view="${v.id}" title="${v.label}">${icon(v.icon, 18)}<span>${v.label}</span></button>`;
  app.innerHTML = `<div class="shell">
    <aside class="sidebar">
      <a class="brand" href="#/home" aria-label="NOVA home">
        <span class="brand-mark">${starSvg(24)}</span>
        <span class="brand-text"><span class="brand-name">NOVA</span><span class="brand-sub">unblocked universe</span></span>
      </a>
      <div class="nav-label">Explore</div>
      <nav id="nav-explore" aria-label="Explore"></nav>
      <div class="nav-label">System</div>
      <nav id="nav-system" aria-label="System"></nav>
      <div class="side-foot">
        <button class="cloak-chip" id="cloak-chip" title="Change tab disguise"></button>
        <button class="nav-item" id="panic-btn" title="Go to the panic URL right now">${icon('alert', 18)}<span>Panic now</span></button>
      </div>
    </aside>
    <main class="main" id="main"></main>
  </div>`;
  document.getElementById('nav-explore').innerHTML = VIEWS.filter((v) => v.group === 'explore').map(navBtn).join('');
  document.getElementById('nav-system').innerHTML = VIEWS.filter((v) => v.group === 'system').map(navBtn).join('');
  document.querySelectorAll('.nav-item[data-view]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.dataset.view;
      if (location.hash === '#/' + id) refreshView(id);
      else location.hash = '#/' + id;
    });
  });
  document.getElementById('cloak-chip').addEventListener('click', () => {
    location.hash = '#/settings?section=disguise';
  });
  document.getElementById('panic-btn').addEventListener('click', () => {
    panic(getSettings().panicUrl);
  });
  updateCloakChip();
}

function refreshView(id) {
  if (id === 'home') refreshHome();
  else if (id === 'settings') settingsOnShow();
}

function parseRoute() {
  const raw = location.hash.replace(/^#\/?/, '') || 'home';
  const [pathPart, queryPart = ''] = raw.split('?');
  const id = (pathPart.split('/')[0] || 'home').toLowerCase();
  const params = new URLSearchParams(queryPart);
  return { id: VIEWS.some((v) => v.id === id) ? id : 'home', params };
}

function showRoute() {
  const { id, params } = parseRoute();
  const main = document.getElementById('main');
  let el = document.getElementById('view-' + id);
  if (!el) {
    el = document.createElement('section');
    el.className = 'view';
    el.id = 'view-' + id;
    main.appendChild(el);
    const def = VIEWS.find((v) => v.id === id);
    mounted.add(id);
    try {
      def.mount(el);
    } catch (err) {
      console.error('[nova] view mount failed:', err);
      el.innerHTML = `<div class="page-wrap"><div class="card card-pad"><h3>This page failed to load.</h3><p class="muted">Reload NOVA and try again.</p></div></div>`;
    }
  }
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v === el));
  renderNav(id);
  if (id === 'proxy') proxyOnShow(params.get('url') || '');
  else if (id === 'home') refreshHome();
  else if (id === 'settings') settingsOnShow(params.get('section') || '');
  else if (id === 'games' && mounted.has('games')) {
    // games view refreshes scores when opened
    if (typeof window.__novaGamesRefresh === 'function') window.__novaGamesRefresh();
  }
  window.scrollTo(0, 0);
}

/* ---------- starfield + snow background ---------- */

function initBackdrop() {
  const starsCanvas = document.getElementById('stars');
  const snowCanvas = document.getElementById('snow');
  const sctx = starsCanvas.getContext('2d');
  const nctx = snowCanvas.getContext('2d');
  let w = 0, h = 0, dpr = 1;
  let stars = [];
  let flakes = [];
  let last = 0;

  function resize() {
    w = window.innerWidth;
    h = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const c of [starsCanvas, snowCanvas]) {
      c.width = Math.floor(w * dpr);
      c.height = Math.floor(h * dpr);
      c.style.width = w + 'px';
      c.style.height = h + 'px';
    }
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    nctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildStars();
    buildFlakes();
  }

  function buildStars() {
    const count = Math.round(Math.min(150, Math.max(50, (w * h) / 16000)));
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: Math.random() * 1.3 + 0.3,
      p: Math.random() * Math.PI * 2,
      sp: 0.4 + Math.random() * 1.1,
      a: 0.25 + Math.random() * 0.55,
      hue: Math.random() < 0.25 ? 'accent' : 'white',
    }));
  }

  function buildFlakes() {
    const count = Math.round(Math.min(160, Math.max(40, w / 9)));
    flakes = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 1 + Math.random() * 2.6,
      vy: 18 + Math.random() * 42,
      drift: (Math.random() - 0.5) * 28,
      p: Math.random() * Math.PI * 2,
      a: 0.45 + Math.random() * 0.45,
    }));
  }

  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function drawStars(t) {
    sctx.clearRect(0, 0, w, h);
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent-2').trim() || '#22d3ee';
    const light = document.documentElement.dataset.theme === 'light';
    for (const st of stars) {
      const tw = 0.65 + 0.35 * Math.sin(st.p + t * 0.001 * st.sp);
      sctx.beginPath();
      sctx.globalAlpha = st.a * tw * (light ? 0.4 : 1);
      sctx.fillStyle = st.hue === 'accent' ? accent : light ? '#5b6480' : '#ffffff';
      sctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      sctx.fill();
    }
    sctx.globalAlpha = 1;
  }

  function drawSnow(t) {
    const light = document.documentElement.dataset.theme === 'light';
    sctx.clearRect(0, 0, w, h);
    nctx.clearRect(0, 0, w, h);
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent-2').trim() || '#22d3ee';
    for (const st of stars) {
      sctx.beginPath();
      sctx.globalAlpha = st.a * (light ? 0.4 : 1);
      sctx.fillStyle = st.hue === 'accent' ? accent : light ? '#5b6480' : '#ffffff';
      sctx.arc(st.x, st.y, st.r, 0.8, 0, Math.PI * 2);
      sctx.fill();
    }
    sctx.globalAlpha = 1;
    for (const f of flakes) {
      nctx.beginPath();
      nctx.globalAlpha = f.a;
      nctx.fillStyle = light ? '#7c8ac2' : '#ffffff';
      nctx.arc(f.x + Math.sin(t * 0.001 + f.p) * 9, f.y, f.r, 0, Math.PI * 2);
      nctx.fill();
    }
    nctx.globalAlpha = 1;
  }

  function stepSnow(dt, t) {
    for (const f of flakes) {
      f.y += (f.vy * dt) / 1000;
      f.x += (f.drift * dt) / 1000;
      if (f.y > h + 8) {
        f.y = -8;
        f.x = Math.random() * w;
      }
      if (f.x < -12) f.x = w + 10;
      if (f.x > w + 12) f.x = -10;
    }
    drawSnow(t);
  }

  function loop(t) {
    const dt = Math.min(64, t - last || 16);
    last = t;
    if (getSettings().snow) stepSnow(dt, t);
    else drawStars(t);
    requestAnimationFrame(loop);
  }

  window.addEventListener('resize', resize, { passive: true });
  resize();

  if (reduce) {
    drawStars(0);
    // still redraw on theme/accent change
    subscribe(() => {
      if (!getSettings().snow) drawStars(0);
      else drawSnow(0);
    });
  } else {
    requestAnimationFrame(loop);
  }
}

/* ---------- boot ---------- */

applyAppearance();
installCloakEngine();
buildShell();
initBackdrop();
subscribe(() => updateCloakChip());
window.addEventListener('hashchange', showRoute);
showRoute();
