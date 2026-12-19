/* NOVA store: settings, defaults, theme engine, URL helpers */

export const CLOAKS = [
  { id: 'none', label: 'None (NOVA)', title: 'NOVA', domain: '' },
  { id: 'google-docs', label: 'Google Docs', title: 'Untitled document - Google Docs', domain: 'docs.google.com' },
  { id: 'google-classroom', label: 'Google Classroom', title: 'Classes', domain: 'classroom.google.com' },
  { id: 'github', label: 'GitHub', title: 'GitHub', domain: 'github.com' },
  { id: 'khan-academy', label: 'Khan Academy', title: 'Khan Academy | Free Online Courses', domain: 'khanacademy.org' },
  { id: 'canvas', label: 'Canvas', title: 'Dashboard', domain: 'canvas.instructure.com' },
  { id: 'wikipedia', label: 'Wikipedia', title: 'Wikipedia, the free encyclopedia', domain: 'wikipedia.org' },
  { id: 'notion', label: 'Notion', title: 'Notion \u2013 The all-in-one workspace', domain: 'notion.so' },
  { id: 'coursera', label: 'Coursera', title: 'Dashboard | Coursera', domain: 'coursera.org' },
  { id: 'schoology', label: 'Schoology', title: 'Schoology', domain: 'schoology.com' },
  { id: 'mcgraw-hill', label: 'McGraw Hill', title: 'McGraw Hill', domain: 'mheducation.com' },
  { id: 'desmos', label: 'Desmos', title: 'Desmos | Graphing Calculator', domain: 'desmos.com' },
  { id: 'bbc-bitesize', label: 'BBC Bitesize', title: 'Home - BBC Bitesize', domain: 'bbc.co.uk' },
  { id: 'newsela', label: 'Newsela', title: 'Newsela | Learning & Teaching Platform', domain: 'newsela.com' },
  { id: 'gmail', label: 'Gmail', title: 'Inbox - Gmail', domain: 'mail.google.com' },
  { id: 'custom', label: 'Custom', title: 'NOVA', domain: '' },
];

export const SEARCH_ENGINES = [
  { id: 'duckduckgo', label: 'DuckDuckGo', hint: 'Private search', template: 'https://duckduckgo.com/?q=%s' },
  { id: 'brave', label: 'Brave', hint: 'Independent index', template: 'https://search.brave.com/search?q=%s' },
  { id: 'google', label: 'Google', hint: 'Most results', template: 'https://www.google.com/search?q=%s' },
  { id: 'bing', label: 'Bing', hint: 'Microsoft', template: 'https://www.bing.com/search?q=%s' },
  { id: 'startpage', label: 'Startpage', hint: 'Google results, no tracking', template: 'https://www.startpage.com/sp/search?query=%s' },
  { id: 'ecosia', label: 'Ecosia', hint: 'Plants trees', template: 'https://www.ecosia.org/search?q=%s' },
  { id: 'wikipedia', label: 'Wikipedia', hint: 'Encyclopedia only', template: 'https://en.wikipedia.org/w/index.php?search=%s' },
  { id: 'custom', label: 'Custom', hint: 'Your own URL with %s', template: '' },
];

export const ACCENTS = [
  { id: 'nova', label: 'Nova Violet', color: '#7c5cff' },
  { id: 'ocean', label: 'Ocean Blue', color: '#3b82f6' },
  { id: 'cyan', label: 'Ion Cyan', color: '#06b6d4' },
  { id: 'mint', label: 'Mint', color: '#10b981' },
  { id: 'amber', label: 'Amber', color: '#f59e0b' },
  { id: 'rose', label: 'Rose', color: '#f43f5e' },
  { id: 'fuchsia', label: 'Fuchsia', color: '#d946ef' },
  { id: 'sunset', label: 'Sunset', color: '#f97316' },
];

export const DEFAULT_SHORTCUTS = [
  { label: 'Games', url: '#/games' },
  { label: 'Wikipedia', url: 'https://en.wikipedia.org' },
  { label: 'Hacker News', url: 'https://news.ycombinator.com' },
  { label: 'MDN', url: 'https://developer.mozilla.org' },
  { label: 'YouTube', url: 'https://www.youtube.com' },
  { label: 'GitHub', url: 'https://github.com' },
  { label: 'DuckDuckGo', url: 'https://duckduckgo.com' },
  { label: 'Reddit', url: 'https://www.reddit.com' },
  { label: 'Twitch', url: 'https://www.twitch.tv' },
  { label: 'Discord', url: 'https://discord.com' },
];

export const DEFAULT_SETTINGS = {
  theme: 'dark',
  accent: '#7c5cff',
  accentId: 'nova',
  glass: true,
  background: 'aurora',
  snow: false,
  cloak: 'google-docs',
  customCloak: { title: 'Untitled document - Google Docs', icon: '' },
  panicKey: '`',
  panicUrl: 'https://www.google.com',
  autoCover: false,
  confirmLeave: false,
  searchEngine: 'bing',
  proxySearch: true,
  proxyShortcuts: false,
  showShortcuts: true,
  widgets: { clock: true, todo: true, note: true },
  reduceMotion: false,
};

const KEY = 'nova_settings_v1';
const listeners = new Set();

function load() {
  let raw = {};
  try {
    raw = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch {
    raw = {};
  }
  const merged = { ...DEFAULT_SETTINGS, ...raw };
  merged.customCloak = { ...DEFAULT_SETTINGS.customCloak, ...(raw.customCloak || {}) };
  merged.widgets = { ...DEFAULT_SETTINGS.widgets, ...(raw.widgets || {}) };
  if (!CLOAKS.some((c) => c.id === merged.cloak)) merged.cloak = DEFAULT_SETTINGS.cloak;
  return merged;
}

let settings = load();

export function getSettings() {
  return settings;
}

export function setSettings(patch) {
  settings = { ...settings, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {}
  applyAppearance();
  listeners.forEach((fn) => {
    try {
      fn(settings);
    } catch (e) {
      console.error(e);
    }
  });
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function replaceSettings(next) {
  const clean = { ...DEFAULT_SETTINGS, ...(next || {}) };
  clean.customCloak = { ...DEFAULT_SETTINGS.customCloak, ...((next && next.customCloak) || {}) };
  clean.widgets = { ...DEFAULT_SETTINGS.widgets, ...((next && next.widgets) || {}) };
  settings = clean;
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {}
  applyAppearance();
  listeners.forEach((fn) => fn(settings));
}

export function resetSettings() {
  settings = { ...DEFAULT_SETTINGS, customCloak: { ...DEFAULT_SETTINGS.customCloak }, widgets: { ...DEFAULT_SETTINGS.widgets } };
  try {
    localStorage.removeItem(KEY);
  } catch {}
  applyAppearance();
  listeners.forEach((fn) => fn(settings));
}

/* ---------- small storage helpers ---------- */

export function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

/* ---------- colour helpers ---------- */

function hexToRgb(hex) {
  let h = String(hex || '').replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(h)) return { r: 124, g: 92, b: 255 };
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return { h: h * 360, s: s * 100, l: l * 100 };
}

function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const to = (x) => Math.round(255 * x).toString(16).padStart(2, '0');
  return '#' + to(f(0)) + to(f(8)) + to(f(4));
}

export function normalizeHex(input, fallback = '#7c5cff') {
  let h = String(input || '').trim();
  if (!h.startsWith('#')) h = '#' + h;
  if (h.length === 4) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
  return /^#[0-9a-f]{6}$/i.test(h) ? h.toLowerCase() : fallback;
}

export function applyAppearance() {
  const root = document.documentElement;
  const s = settings;
  const accent = normalizeHex(s.accent);
  const rgb = hexToRgb(accent);
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
  const accent2 = hslToHex(hsl.h - 52, Math.min(92, Math.max(58, hsl.s)), Math.min(68, Math.max(54, hsl.l)));
  root.style.setProperty('--accent', accent);
  root.style.setProperty('--accent-2', accent2);
  root.style.setProperty('--accent-glow', `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.34)`);
  root.style.setProperty('--accent-soft', `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.14)`);
  root.dataset.theme = s.theme === 'light' ? 'light' : 'dark';
  root.dataset.bg = ['aurora', 'grid', 'plain'].includes(s.background) ? s.background : 'aurora';
  root.dataset.glass = s.glass ? 'on' : 'off';
  document.body.classList.toggle('snow-on', !!s.snow);
  document.documentElement.style.scrollBehavior = s.reduceMotion ? 'auto' : '';
}

/* ---------- URL helpers ---------- */

export function engineTemplate(s = settings) {
  if (s.searchEngine === 'custom') {
    const t = String(s.customSearchTemplate || '').trim();
    return t.includes('%s') ? t : 'https://duckduckgo.com/?q=%s';
  }
  const e = SEARCH_ENGINES.find((x) => x.id === s.searchEngine) || SEARCH_ENGINES[0];
  return e.template || 'https://duckduckgo.com/?q=%s';
}

export function searchUrlFor(query, s = settings) {
  return engineTemplate(s).replace('%s', encodeURIComponent(query));
}

/** Turn whatever the user typed into a full http(s) URL (or a search URL). */
export function buildDestination(raw, s = settings) {
  const t = String(raw || '').trim();
  if (!t) return '';
  if (/^https?:\/\//i.test(t)) return t;
  if (/^\/\//.test(t)) return 'https:' + t;
  if (/^(localhost|127\.0\.0\.1)(:\d+)?(\/.*)?$/i.test(t)) return 'http://' + t;
  const domainLike = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+(:\d+)?([/?#].*)?$/i.test(t);
  if (domainLike) return 'https://' + t;
  return searchUrlFor(t, s);
}

export function domainOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

export function faviconUrl(domain) {
  if (!domain) return '';
  return 'https://www.google.com/s2/favicons?domain=' + encodeURIComponent(domain) + '&sz=64';
}

export function faviconForUrl(url) {
  return faviconUrl(domainOf(url));
}

export function displayUrl(url) {
  return String(url || '').replace(/^https?:\/\//i, '').replace(/\/$/, '');
}

export function searchEngineLabel(s = settings) {
  const e = SEARCH_ENGINES.find((x) => x.id === s.searchEngine);
  return e ? e.label : 'Search';
}

export function uid() {
  return Math.random().toString(36).slice(2, 10);
}
