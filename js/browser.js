/* NOVA proxy browser: tabs, address bar, proxy iframes */

import {
  getSettings,
  loadJSON,
  saveJSON,
  buildDestination,
  domainOf,
  faviconUrl,
  faviconForUrl,
  searchEngineLabel,
  uid,
} from './store.js';
import { esc, icon, starSvg, toast, copyNotify, $ } from './ui.js';

const TABS_KEY = 'nova_proxy_tabs_v1';

const QUICK_SITES = [
  { name: 'Hacker News', url: 'https://news.ycombinator.com/' },
  { name: 'MDN Web Docs', url: 'https://developer.mozilla.org/en-US/' },
  { name: 'Example.com', url: 'https://example.com/' },
  { name: 'W3Schools', url: 'https://www.w3schools.com/' },
  { name: 'Bing', url: 'https://www.bing.com/' },
  { name: 'httpbin', url: 'https://httpbin.org/html' },
  { name: 'Neverssl', url: 'https://neverssl.com/' },
];

let state = null;
let root = null;
let panes = new Map();
let pendingUrl = null;
let bound = false;

function newTab() {
  return { id: uid(), title: 'New Tab', url: '', fav: '', history: [], index: -1, loading: false };
}

function current() {
  return state.tabs.find((t) => t.id === state.activeId) || state.tabs[0];
}

function frameUrl(url) {
  return '/api/proxy?url=' + encodeURIComponent(url);
}

function validHttp(url) {
  return typeof url === 'string' && /^https?:\/\//i.test(url);
}

function persist() {
  if (!state) return;
  saveJSON(TABS_KEY, {
    activeId: state.activeId,
    tabs: state.tabs.map((t) => ({
      id: t.id,
      title: t.title,
      url: t.url,
      fav: t.fav,
      history: t.history,
      index: t.index,
    })),
  });
}

function initState() {
  const saved = loadJSON(TABS_KEY, null);
  let tabs = [];
  if (saved && Array.isArray(saved.tabs)) {
    tabs = saved.tabs
      .filter((t) => t && typeof t === 'object' && typeof t.id === 'string')
      .slice(0, 12)
      .map((t) => {
        const url = validHttp(t.url) ? t.url : '';
        const history = Array.isArray(t.history) ? t.history.filter(validHttp).slice(-60) : [];
        let index = Number.isInteger(t.index) ? t.index : -1;
        if (url && (index < 0 || history[index] !== url)) {
          history.length = 0;
          history.push(url);
          index = 0;
        }
        return {
          id: t.id,
          title: typeof t.title === 'string' && t.title ? t.title.slice(0, 90) : url ? domainOf(url) : 'New Tab',
          url,
          fav: typeof t.fav === 'string' && t.fav ? t.fav : url ? faviconForUrl(url) : '',
          history,
          index,
          loading: !!url,
        };
      });
  }
  if (!tabs.length) tabs = [newTab()];
  state = { tabs, activeId: saved && tabs.some((t) => t.id === saved.activeId) ? saved.activeId : tabs[0].id };
}

function startPageHtml() {
  const label = searchEngineLabel();
  return `<div class="np" hidden>
    <div class="np-mark">${starSvg(34)}</div>
    <h2>NOVA</h2>
    <p class="np-sub">Search the web or open a link through the NOVA proxy.</p>
    <form class="np-form" autocomplete="off">
      ${icon('search', 17)}
      <input type="text" placeholder="Search with ${esc(label)} or enter a link" spellcheck="false" aria-label="Search or enter a link">
      <button class="btn primary" type="submit">Open</button>
    </form>
    <div class="np-links-label">Works well through NOVA</div>
    <div class="np-links">
      ${QUICK_SITES.map(
        (q) =>
          `<button class="np-link" data-url="${esc(q.url)}"><img src="${esc(faviconUrl(domainOf(q.url)))}" alt="" onerror="this.style.visibility='hidden'">${esc(q.name)}</button>`
      ).join('')}
    </div>
    <p class="np-tip">Tip: sites that need heavy JavaScript (like Google, YouTube or Discord) may refuse a proxy. If a page will not load, use the direct open button in the toolbar. Proxy links look like <span class="mono">/#/proxy?url=...</span> and can be shared.</p>
  </div>`;
}

function ensurePane(tab) {
  let p = panes.get(tab.id);
  if (p) return p;
  const el = document.createElement('div');
  el.className = 'pane';
  el.dataset.tab = tab.id;
  el.innerHTML = `${startPageHtml()}<iframe hidden title="NOVA proxy tab" allow="fullscreen; autoplay; clipboard-read; clipboard-write; microphone; camera; encrypted-media; picture-in-picture; gamepad"></iframe>`;
  const start = el.querySelector('.np');
  const frame = el.querySelector('iframe');
  const form = start.querySelector('.np-form');
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const input = form.querySelector('input');
    const t = state.tabs.find((x) => x.id === tab.id);
    if (t) navigate(t, input.value);
  });
  start.querySelectorAll('.np-link').forEach((b) => {
    b.addEventListener('click', () => {
      const t = state.tabs.find((x) => x.id === tab.id);
      if (t) navigate(t, b.dataset.url || '');
    });
  });
  frame.addEventListener('load', () => {
    const t = state.tabs.find((x) => x.id === tab.id);
    if (!t) return;
    if (t.loading) {
      t.loading = false;
      syncAll();
      persist();
    }
    try {
      const s = getSettings();
      if (frame.contentWindow && frame.src !== 'about:blank') {
        frame.contentWindow.postMessage({ __nova: 'cfg', panicKey: s.panicKey, panicUrl: s.panicUrl }, '*');
      }
    } catch {}
  });
  const host = $('#p-panes', root);
  host.appendChild(el);
  p = { el, start, frame, loadedUrl: null };
  panes.set(tab.id, p);
  return p;
}

function loadPane(tab, p) {
  if (tab.url) {
    p.start.hidden = true;
    p.frame.hidden = false;
    p.loadedUrl = tab.url;
    p.frame.src = frameUrl(tab.url);
  } else {
    p.frame.hidden = true;
    try {
      p.frame.src = 'about:blank';
    } catch {}
    p.loadedUrl = '';
    p.start.hidden = false;
    // Refresh the start page search label when the engine changed.
    p.start.querySelector('.np-sub').textContent = 'Search the web or open a link through the NOVA proxy.';
  }
}

function activate(id) {
  if (!state.tabs.some((t) => t.id === id)) return;
  state.activeId = id;
  const tab = current();
  const p = ensurePane(tab);
  if (p.loadedUrl !== tab.url) loadPane(tab, p);
  panes.forEach((pane, tid) => pane.el.classList.toggle('active', tid === id));
  syncAll();
  persist();
}

function navigate(tab, raw, opts = {}) {
  const dest = buildDestination(raw);
  if (!dest || !validHttp(dest)) return;
  if (opts.replace && tab.index >= 0) {
    tab.history[tab.index] = dest;
  } else {
    tab.history = tab.history.slice(0, tab.index + 1);
    tab.history.push(dest);
    tab.index = tab.history.length - 1;
    if (tab.history.length > 80) {
      tab.history.shift();
      tab.index--;
    }
  }
  tab.url = dest;
  tab.title = domainOf(dest) || 'Loading\u2026';
  tab.fav = faviconForUrl(dest);
  tab.loading = true;
  if (tab.id === state.activeId) {
    activate(tab.id);
  } else {
    const p = panes.get(tab.id);
    if (p) p.loadedUrl = null;
    syncAll();
    persist();
  }
}

function historyGo(tab, delta) {
  const idx = tab.index + delta;
  if (idx < 0 || idx >= tab.history.length) return;
  tab.index = idx;
  tab.url = tab.history[idx];
  tab.title = domainOf(tab.url) || 'Loading\u2026';
  tab.fav = faviconForUrl(tab.url);
  tab.loading = true;
  activate(tab.id);
}

function openTab(url = '', makeActive = true) {
  if (state.tabs.length >= 14) {
    toast('You have 14 tabs open. Close one first.', 'info');
    return;
  }
  const t = newTab();
  state.tabs.push(t);
  if (makeActive) state.activeId = t.id;
  if (url) {
    navigate(t, url);
  } else {
    if (makeActive) activate(t.id);
    else {
      syncAll();
      persist();
    }
  }
}

function closeTab(id) {
  const idx = state.tabs.findIndex((t) => t.id === id);
  if (idx < 0) return;
  const p = panes.get(id);
  if (p) {
    try {
      p.frame.src = 'about:blank';
    } catch {}
    p.el.remove();
    panes.delete(id);
  }
  if (state.tabs.length === 1) {
    const t = state.tabs[0];
    Object.assign(t, newTab());
    activate(t.id);
    return;
  }
  const wasActive = state.activeId === id;
  state.tabs.splice(idx, 1);
  if (wasActive) {
    const next = state.tabs[Math.min(idx, state.tabs.length - 1)];
    activate(next.id);
  } else {
    syncAll();
    persist();
  }
}

function switchTab(id) {
  if (id === state.activeId) return;
  activate(id);
}

function syncStrip() {
  const strip = $('#ptabstrip', root);
  if (!strip) return;
  strip.innerHTML =
    state.tabs
      .map((t) => {
        const active = t.id === state.activeId;
        const letter = esc((t.title || 'N')[0].toUpperCase());
        const fav = t.fav
          ? `<img class="pt-fav" src="${esc(t.fav)}" alt="" onerror="this.style.display='none'">`
          : `<span class="pt-fav letter">${letter}</span>`;
        return `<div class="ptab ${active ? 'active' : ''}" data-tab="${esc(t.id)}" role="tab" aria-selected="${active}" title="${esc(t.title)}">${fav}<span class="pt-title">${esc(t.title || 'New Tab')}</span><button class="pt-close" data-close-tab="${esc(t.id)}" aria-label="Close tab">${icon('x', 11)}</button></div>`;
      })
      .join('') +
    `<button class="ptab add" id="p-addtab" title="New tab" aria-label="New tab">${icon('plus', 15)}</button>`;
}

function syncToolbar() {
  const tab = current();
  const addr = $('#p-addr', root);
  if (addr && document.activeElement !== addr) addr.value = tab.url || '';
  if (addr) addr.placeholder = `Search with ${searchEngineLabel()} or enter a link`;
  const back = $('#p-back', root);
  const fwd = $('#p-fwd', root);
  const reload = $('#p-reload', root);
  const share = $('#p-share', root);
  const direct = $('#p-direct', root);
  if (back) back.disabled = !(tab.index > 0);
  if (fwd) fwd.disabled = !(tab.index < tab.history.length - 1);
  if (reload) reload.disabled = !tab.url;
  if (share) share.disabled = !tab.url;
  if (direct) direct.disabled = !tab.url;
  const bar = $('#pbar', root);
  if (bar) bar.classList.toggle('loading', !!tab.loading);
}

function syncAll() {
  if (!root || !state) return;
  syncStrip();
  syncToolbar();
}

function onMessage(ev) {
  const d = ev.data;
  if (!d || typeof d !== 'object' || !d.__nova || !root || !state) return;
  let tab = null;
  for (const [tid, p] of panes) {
    if (p.frame.contentWindow === ev.source) {
      tab = state.tabs.find((t) => t.id === tid);
      break;
    }
  }
  if (!tab) return;
  if (d.__nova === 'cfg-request') {
    const s = getSettings();
    try {
      ev.source.postMessage({ __nova: 'cfg', panicKey: s.panicKey, panicUrl: s.panicUrl }, '*');
    } catch {}
  } else if (d.__nova === 'title') {
    if (d.title) {
      tab.title = String(d.title).slice(0, 90);
      tab.fav = faviconForUrl(tab.url);
      syncStrip();
      persist();
    }
  } else if (d.__nova === 'navigate') {
    const url = String(d.url || '');
    if (!validHttp(url)) return;
    if (d.newTab) openTab(url, true);
    else navigate(tab, url);
  } else if (d.__nova === 'panic') {
    location.replace(d.url || getSettings().panicUrl);
  }
}

function bindOnce() {
  if (bound) return;
  bound = true;
  window.addEventListener('message', onMessage);
  document.addEventListener('keydown', (e) => {
    if (!root || !root.classList.contains('active') || !state) return;
    const mod = e.ctrlKey || e.metaKey;
    if (!mod || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'l') {
      e.preventDefault();
      const a = $('#p-addr', root);
      if (a) {
        a.focus();
        a.select();
      }
    } else if (k === 't') {
      e.preventDefault();
      openTab('', true);
      const a = $('#p-addr', root);
      if (a) setTimeout(() => a.focus(), 40);
    }
  });
}

export function mountProxy(rootEl) {
  root = rootEl;
  bindOnce();
  initState();
  panes = new Map();
  root.innerHTML = `<div class="proxy-view">
    <div class="tabstrip" id="ptabstrip" role="tablist" aria-label="Proxy tabs"></div>
    <div class="browser-bar" id="pbar">
      <div class="bb-nav">
        <button class="btn icon plain" id="p-back" title="Back" aria-label="Back">${icon('chevronLeft')}</button>
        <button class="btn icon plain" id="p-fwd" title="Forward" aria-label="Forward">${icon('chevronRight')}</button>
        <button class="btn icon plain" id="p-reload" title="Reload" aria-label="Reload">${icon('refresh')}</button>
        <button class="btn icon plain bb-optional" id="p-home" title="New tab page" aria-label="New tab page">${icon('home')}</button>
      </div>
      <form class="abs-form" id="p-form" autocomplete="off">
        <span class="abs-ic" title="Loading through the NOVA proxy">${icon('shield')}</span>
        <input id="p-addr" type="text" spellcheck="false" autocomplete="off" placeholder="Search or enter a link" aria-label="Address bar">
        <button class="btn primary abs-go" type="submit">Go</button>
      </form>
      <button class="btn icon plain bb-optional" id="p-share" title="Copy NOVA proxy link" aria-label="Copy NOVA proxy link">${icon('share')}</button>
      <button class="btn icon plain bb-optional" id="p-direct" title="Open this page without NOVA" aria-label="Open direct">${icon('external')}</button>
      <div class="loadbar"></div>
    </div>
    <div class="pane-wrap" id="p-panes"></div>
  </div>`;

  const strip = $('#ptabstrip', root);
  strip.addEventListener('click', (e) => {
    const closeBtn = e.target.closest('[data-close-tab]');
    if (closeBtn) {
      e.stopPropagation();
      closeTab(closeBtn.dataset.closeTab);
      return;
    }
    if (e.target.closest('#p-addtab')) {
      openTab('', true);
      const a = $('#p-addr', root);
      if (a) setTimeout(() => a.focus(), 40);
      return;
    }
    const tabEl = e.target.closest('[data-tab]');
    if (tabEl) switchTab(tabEl.dataset.tab);
  });
  strip.addEventListener('auxclick', (e) => {
    if (e.button !== 1) return;
    const tabEl = e.target.closest('[data-tab]');
    if (tabEl) {
      e.preventDefault();
      closeTab(tabEl.dataset.tab);
    }
  });

  $('#p-back', root).addEventListener('click', () => historyGo(current(), -1));
  $('#p-fwd', root).addEventListener('click', () => historyGo(current(), 1));
  $('#p-reload', root).addEventListener('click', () => {
    const tab = current();
    if (!tab.url) return;
    const p = ensurePane(tab);
    p.loadedUrl = null;
    tab.loading = true;
    activate(tab.id);
  });
  $('#p-home', root).addEventListener('click', () => {
    const tab = current();
    Object.assign(tab, { url: '', title: 'New Tab', fav: '', history: [], index: -1, loading: false });
    const p = ensurePane(tab);
    p.loadedUrl = null;
    activate(tab.id);
  });
  $('#p-form', root).addEventListener('submit', (e) => {
    e.preventDefault();
    const addr = $('#p-addr', root);
    const val = (addr && addr.value) || '';
    if (!val.trim()) return;
    navigate(current(), val);
    if (addr) addr.blur();
  });
  $('#p-addr', root).addEventListener('focus', (e) => e.target.select());
  $('#p-share', root).addEventListener('click', () => {
    const tab = current();
    if (!tab.url) return;
    const link = `${location.origin}/#/proxy?url=${encodeURIComponent(tab.url)}`;
    copyNotify(link, 'NOVA proxy link copied');
  });
  $('#p-direct', root).addEventListener('click', () => {
    const tab = current();
    if (tab.url) window.open(tab.url, '_blank', 'noopener');
  });

  activate(state.activeId);
}

/** Called by the router when the proxy view becomes visible. */
export function proxyOnShow(paramUrl) {
  if (!root || !state) return;
  const target = paramUrl || pendingUrl;
  pendingUrl = null;
  if (target && validHttp(target)) {
    const tab = current();
    if (tab && !tab.url && tab.history.length === 0) navigate(tab, target);
    else openTab(target, true);
  } else {
    syncAll();
  }
}

/** Open a URL in the NOVA proxy browser and switch to it. */
export function openInProxy(url) {
  if (!validHttp(url)) return;
  pendingUrl = url;
  if (location.hash.startsWith('#/proxy')) proxyOnShow();
  else location.hash = '#/proxy';
}
