/* NOVA cloak: tab disguise, panic key, auto cover frame, about:blank mode */

import { getSettings, subscribe, CLOAKS, faviconUrl } from './store.js';

let capturing = false;
let escaping = false;

function markEscape() {
  escaping = true;
  setTimeout(() => {
    escaping = false;
  }, 5000);
}

export function isCapturingKey() {
  return capturing;
}

export function setCapturingKey(value) {
  capturing = !!value;
}

export function resolveCloak() {
  const s = getSettings();
  const preset = CLOAKS.find((c) => c.id === s.cloak) || CLOAKS[0];
  if (preset.id === 'custom') {
    const title = String(s.customCloak.title || '').trim() || 'NOVA';
    const icon = String(s.customCloak.icon || '').trim() || '/favicon.svg';
    return { id: 'custom', label: 'Custom', title, icon, domain: '' };
  }
  if (preset.id === 'none') {
    return { id: 'none', label: 'None', title: 'NOVA', icon: '/favicon.svg', domain: '' };
  }
  return {
    id: preset.id,
    label: preset.label,
    title: preset.title,
    icon: faviconUrl(preset.domain) || '/favicon.svg',
    domain: preset.domain,
  };
}

export function applyCloak() {
  const c = resolveCloak();
  document.title = c.title;
  let link = document.querySelector("link[rel~='icon']");
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  link.href = c.icon;
  let meta = document.querySelector("meta[name='description']");
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'description';
    document.head.appendChild(meta);
  }
  meta.content =
    c.id === 'none' ? 'NOVA \u2014 your unblocked universe.' : `${c.label}${c.domain ? ' \u2014 ' + c.domain : ''}`;
}

/** Go to the panic URL, in the top window when possible. */
export function panic(url) {
  const dest = url || getSettings().panicUrl || 'https://www.google.com';
  markEscape();
  try {
    if (window.top && window.top !== window) {
      window.top.location.replace(dest);
      return;
    }
  } catch {}
  try {
    location.replace(dest);
  } catch {}
}

function isTyping(target) {
  if (!target) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/**
 * Re-open NOVA in a real about:blank popup (the address bar shows about:blank)
 * and send the current tab to the panic URL.
 */
export function openDisguisedBlank({ panicTo = null, leave = true } = {}) {
  const s = getSettings();
  let win = null;
  try {
    win = window.open('about:blank', '_blank');
  } catch {
    win = null;
  }
  if (!win) return false;
  try {
    // Build the page with DOM nodes. document.open()/write() would copy the
    // opener URL into the popup, so the address bar would not show about:blank.
    const d = win.document;
    const title = document.title || 'NOVA';
    const iconLink = document.querySelector("link[rel~='icon']");
    const icon = (iconLink && iconLink.href) || location.origin + '/favicon.svg';
    const href = location.href;
    d.title = title;
    const meta = d.createElement('meta');
    meta.name = 'viewport';
    meta.content = 'width=device-width, initial-scale=1';
    d.head.appendChild(meta);
    const link = d.createElement('link');
    link.rel = 'icon';
    link.href = icon;
    d.head.appendChild(link);
    const style = d.createElement('style');
    style.textContent =
      'html,body{margin:0;height:100%;overflow:hidden;background:#fff}iframe{display:block;width:100%;height:100%;border:0}';
    d.head.appendChild(style);
    const frame = d.createElement('iframe');
    frame.name = 'nova-blank';
    frame.src = href;
    frame.allow =
      'fullscreen; autoplay; clipboard-read; clipboard-write; microphone; camera; encrypted-media; picture-in-picture; gamepad';
    d.body.appendChild(frame);
    try {
      win.opener = null;
    } catch {}
    if (leave) {
      const dest = panicTo || s.panicUrl || 'https://www.google.com';
      markEscape();
      setTimeout(() => {
        try {
          window.top.location.replace(dest);
        } catch {
          location.replace(dest);
        }
      }, 90);
    }
    return true;
  } catch {
    try {
      win.close();
    } catch {}
    return false;
  }
}

let installed = false;

export function installCloakEngine() {
  if (installed) return;
  installed = true;

  applyCloak();
  subscribe(() => applyCloak());

  // ---- Panic key ----
  window.addEventListener(
    'keydown',
    (e) => {
      if (capturing) return;
      const s = getSettings();
      if (!s.panicKey || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key !== s.panicKey) return;
      const soft = e.key === 'Escape' || /^F\d+$/.test(e.key);
      if (!soft && isTyping(e.target)) return;
      if (document.body.dataset.modalOpen === 'true') return;
      e.preventDefault();
      e.stopPropagation();
      panic(s.panicUrl);
    },
    true
  );

  // ---- Auto cover frame ----
  let covered = false;
  const coverOnce = (e) => {
    if (covered || capturing) return;
    const s = getSettings();
    if (!s.autoCover) return;
    if (window.name === 'nova-blank') return;
    if (e && e.type === 'keydown' && e.key === s.panicKey) return;
    if (document.body.dataset.modalOpen === 'true') return;
    covered = true;
    openDisguisedBlank({ leave: true });
  };
  window.addEventListener('pointerdown', coverOnce, true);
  window.addEventListener('keydown', coverOnce, true);

  // ---- Confirm before leave ----
  window.addEventListener('beforeunload', (e) => {
    if (escaping) return;
    if (window.name === 'nova-blank') return;
    if (!getSettings().confirmLeave) return;
    e.preventDefault();
    e.returnValue = '';
  });
}
