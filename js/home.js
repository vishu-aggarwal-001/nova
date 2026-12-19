/* NOVA home: search, shortcuts, clock, to-do list, notes */

import {
  getSettings,
  setSettings,
  DEFAULT_SHORTCUTS,
  SEARCH_ENGINES,
  loadJSON,
  saveJSON,
  buildDestination,
  searchEngineLabel,
  domainOf,
  faviconUrl,
  uid,
} from './store.js';
import { esc, icon, starSvg, toast, openModal, $ } from './ui.js';
import { openInProxy } from './browser.js';

const SC_KEY = 'nova_shortcuts_v1';
const TODO_KEY = 'nova_todos_v1';
const NOTE_KEY = 'nova_note_v1';

let root = null;
let editing = false;
let bound = false;
let noteTimer = null;

function getShortcuts() {
  const saved = loadJSON(SC_KEY, null);
  if (Array.isArray(saved)) return saved.filter((x) => x && typeof x.url === 'string' && typeof x.label === 'string');
  return DEFAULT_SHORTCUTS.map((x) => ({ ...x }));
}

function saveShortcuts(list) {
  saveJSON(SC_KEY, list);
}

function getTodos() {
  const saved = loadJSON(TODO_KEY, []);
  return Array.isArray(saved) ? saved.filter((t) => t && typeof t.text === 'string') : [];
}

function saveTodos(list) {
  saveJSON(TODO_KEY, list);
}

function getNote() {
  const v = loadJSON(NOTE_KEY, '');
  return typeof v === 'string' ? v : '';
}

function shortcutIcon(url) {
  if (!url) return starSvg(18);
  if (url.startsWith('#/games')) return icon('gamepad', 20);
  if (url.startsWith('#/')) return starSvg(18);
  const d = domainOf(url);
  if (!d) return starSvg(18);
  return `<img src="${esc(faviconUrl(d))}" alt="" loading="lazy" onerror="this.style.display='none'">`;
}

function formatClock() {
  const d = new Date();
  const h = d.getHours();
  const h12 = h % 12 || 12;
  const m = String(d.getMinutes()).padStart(2, '0');
  const ampm = h >= 12 ? 'PM' : 'AM';
  const date = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  const zone = (Intl.DateTimeFormat().resolvedOptions().timeZone || '').replace(/_/g, ' ');
  return { time: `${h12}:${m}<small>${ampm}</small>`, date, zone };
}

function updateClock() {
  if (!root) return;
  const box = root.querySelector('.widget-clock');
  if (!box) return;
  const c = formatClock();
  box.innerHTML = `<div class="widget-head"><h3>${icon('clock', 14)}Clock</h3></div>
    <div class="wc-time">${c.time}</div><div class="wc-date">${esc(c.date)}</div><div class="wc-zone">${esc(c.zone)}</div>`;
}

function render() {
  if (!root) return;
  const s = getSettings();
  const shortcuts = getShortcuts();
  const todos = getTodos();
  const note = getNote();
  const clock = formatClock();
  const hasWidgets = s.widgets.clock || s.widgets.todo || s.widgets.note;

  root.innerHTML = `<div class="home-wrap">
    <section class="home-hero">
      <div class="hero-mark">${starSvg(40)}</div>
      <h1 class="hero-title">NOVA</h1>
      <p class="hero-tag">Your unblocked universe \u2014 search, explore and play without limits.</p>
      <form class="home-search" id="home-search" autocomplete="off">
        <span class="hs-icon">${icon('search', 19)}</span>
        <input id="home-q" type="text" placeholder="Search with ${esc(searchEngineLabel(s))} or paste a link" spellcheck="false" aria-label="Search the web">
        <button type="button" class="hs-engine" id="home-engine" title="Change search engine">${esc(searchEngineLabel(s))}</button>
        <button class="btn primary" type="submit">${icon('search', 15)}Search</button>
      </form>
      <p class="home-hint">${s.proxySearch ? `${icon('shield', 13)} Searches open in the NOVA proxy browser` : 'Searches open directly in a new tab'} <span class="dim">\u00b7</span> ${s.proxyShortcuts ? 'Shortcuts open in NOVA' : 'Shortcuts open directly'}</p>
    </section>

    <section class="home-section">
      <div class="section-head">
        <h2>Shortcuts</h2>
        ${s.showShortcuts ? `<button class="btn small ghost" id="sc-edit">${editing ? 'Done' : icon('edit', 13) + 'Edit'}</button>` : ''}
      </div>
      ${
        s.showShortcuts
          ? `<div class="shortcut-grid ${editing ? 'editing' : ''}" id="sc-grid">
              ${shortcuts
                .map(
                  (sc, i) =>
                    `<button class="shortcut" data-url="${esc(sc.url)}" data-index="${i}" title="${esc(sc.label)}">
                      <span class="sc-icon">${shortcutIcon(sc.url)}</span>
                      <span class="sc-name">${esc(sc.label)}</span>
                      ${editing ? `<span class="sc-x" data-del="${i}" role="button" aria-label="Remove ${esc(sc.label)}">${icon('x', 11)}</span>` : ''}
                    </button>`
                )
                .join('')}
              ${editing ? `<button class="shortcut add-tile" id="sc-add"><span class="sc-icon">${icon('plus', 20)}</span><span class="sc-name">Add</span></button>` : ''}
              ${!editing && !shortcuts.length ? `<p class="empty" style="grid-column:1/-1">No shortcuts yet. Click Edit to add one.</p>` : ''}
            </div>`
          : `<p class="muted" style="font-size:12.5px;margin:0">Shortcuts are hidden. Turn them on in Settings \u2192 Home &amp; search.</p>`
      }
    </section>

    ${
      hasWidgets
        ? `<section class="home-widgets">
            ${
              s.widgets.clock
                ? `<div class="card widget widget-clock">
                    <div class="widget-head"><h3>${icon('clock', 14)}Clock</h3></div>
                    <div class="wc-time">${clock.time}</div>
                    <div class="wc-date">${esc(clock.date)}</div>
                    <div class="wc-zone">${esc(clock.zone)}</div>
                  </div>`
                : ''
            }
            ${
              s.widgets.todo
                ? `<div class="card widget">
                    <div class="widget-head"><h3>${icon('list', 14)}To-do</h3><span class="dim" style="font-size:10.5px">${todos.filter((t) => !t.done).length} left</span></div>
                    <form class="todo-form" id="todo-form" autocomplete="off">
                      <input class="input" id="todo-input" type="text" maxlength="120" placeholder="Add a task\u2026" aria-label="New task">
                      <button class="btn small primary" type="submit" aria-label="Add task">${icon('plus', 14)}</button>
                    </form>
                    <ul class="todo-list">
                      ${todos.length ? todos.map((t, i) => `
                        <li class="todo-item ${t.done ? 'done' : ''}">
                          <button class="td-check" data-todo-toggle="${i}" aria-label="Toggle task">${icon('check', 11)}</button>
                          <span class="td-text" data-todo-toggle="${i}">${esc(t.text)}</span>
                          <button class="td-del" data-todo-del="${i}" aria-label="Delete task">${icon('x', 13)}</button>
                        </li>`).join('') : '<li class="empty" style="padding:14px 6px">Nothing to do. Add a task above.</li>'}
                    </ul>
                  </div>`
                : ''
            }
            ${
              s.widgets.note
                ? `<div class="card widget widget-note">
                    <div class="widget-head"><h3>${icon('note', 14)}Notes</h3><span class="note-saved" id="note-saved">Saved</span></div>
                    <textarea id="note-input" placeholder="Jot something down\u2026 It stays on this device." spellcheck="false" aria-label="Notes">${esc(note)}</textarea>
                  </div>`
                : ''
            }
          </section>`
        : ''
    }
  </div>`;
}

function openShortcut(url) {
  if (!url) return;
  if (url.startsWith('#/')) {
    location.hash = url;
    return;
  }
  if (!/^https?:\/\//i.test(url)) return;
  const s = getSettings();
  if (s.proxyShortcuts) openInProxy(url);
  else window.open(url, '_blank', 'noopener');
}

function handleSearch(raw) {
  const q = String(raw || '').trim();
  if (!q) return;
  const s = getSettings();
  const dest = buildDestination(q, s);
  if (!dest) return;
  if (/^https?:\/\//i.test(q) || /^\/\//.test(q) || /^[a-z0-9-]+(\.[a-z0-9-]+)+([/:#?].*)?$/i.test(q)) {
    openInProxy(dest);
    return;
  }
  if (s.proxySearch) openInProxy(dest);
  else window.open(dest, '_blank', 'noopener');
}

function engineModal() {
  const s = getSettings();
  const m = openModal({
    title: 'Search engine',
    subtitle: 'Used when you type a search instead of a link.',
    body: `<div class="engine-grid">
        ${SEARCH_ENGINES.map(
          (e) =>
            `<button class="engine-opt ${s.searchEngine === e.id ? 'active' : ''}" data-engine="${esc(e.id)}"><b>${esc(e.label)}</b><span>${esc(e.hint)}</span>${s.searchEngine === e.id ? icon('check', 14) : ''}</button>`
        ).join('')}
      </div>
      <div class="field" style="margin-top:12px">
        <label class="label" for="custom-engine-url">Custom search URL (use %s for the query)</label>
        <input class="input mono" id="custom-engine-url" type="text" placeholder="https://example.com/search?q=%s" value="${esc(s.customSearchTemplate || '')}" spellcheck="false">
      </div>`,
    foot: `<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="engine-save">Save</button>`,
    onMount(card, close) {
      card.querySelectorAll('[data-engine]').forEach((b) =>
        b.addEventListener('click', () => {
          card.querySelectorAll('[data-engine]').forEach((x) => x.classList.remove('active'));
          card.dataset.engine = b.dataset.engine;
          b.classList.add('active');
        })
      );
      card.dataset.engine = s.searchEngine;
      card.querySelector('#engine-save').addEventListener('click', () => {
        const id = card.dataset.engine || s.searchEngine;
        const tpl = card.querySelector('#custom-engine-url').value.trim();
        if (id === 'custom' && !tpl.includes('%s')) {
          toast('The custom URL needs %s where the query goes.', 'error');
          return;
        }
        setSettings({ searchEngine: id, customSearchTemplate: tpl });
        m.close();
        render();
        toast('Search engine saved', 'ok');
      });
    },
  });
}

function addShortcutModal() {
  const m = openModal({
    title: 'Add shortcut',
    body: `<div class="field"><label class="label" for="sc-name">Name</label><input class="input" id="sc-name" type="text" maxlength="24" placeholder="Wikipedia" autocomplete="off"></div>
      <div class="field"><label class="label" for="sc-url">Address</label><input class="input" id="sc-url" type="text" placeholder="https://wikipedia.org" autocomplete="off" spellcheck="false"></div>
      <p class="dim" style="font-size:11.5px;margin:0">Links can also be a NOVA page, like <span class="mono">#/games</span>.</p>`,
    foot: `<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="sc-save">Add shortcut</button>`,
    onMount(card, close) {
      const nameEl = card.querySelector('#sc-name');
      const urlEl = card.querySelector('#sc-url');
      nameEl.focus();
      const save = () => {
        const list = getShortcuts();
        if (list.length >= 24) {
          toast('You can have up to 24 shortcuts.', 'error');
          return;
        }
        const label = nameEl.value.trim();
        let url = urlEl.value.trim();
        if (!label || !url) {
          toast('Add a name and an address.', 'error');
          return;
        }
        if (!url.startsWith('#/') && !/^https?:\/\//i.test(url)) url = 'https://' + url.replace(/^\/+/, '');
        if (url.startsWith('#/')) {
          if (!/^#\/[a-z]+/i.test(url)) {
            toast('That NOVA page link is not valid.', 'error');
            return;
          }
        } else {
          try {
            new URL(url);
          } catch {
            toast('That address is not valid.', 'error');
            return;
          }
        }
        list.push({ label: label.slice(0, 24), url });
        saveShortcuts(list);
        close();
        render();
        toast('Shortcut added', 'ok');
      };
      card.querySelector('#sc-save').addEventListener('click', save);
      card.querySelectorAll('input').forEach((inp) =>
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            save();
          }
        })
      );
      setTimeout(() => nameEl.focus(), 30);
    },
  });
  return m;
}

function onClick(e) {
  if (!root) return;
  const del = e.target.closest('[data-del]');
  if (del) {
    e.preventDefault();
    e.stopPropagation();
    const idx = Number(del.dataset.del);
    const list = getShortcuts();
    if (idx >= 0 && idx < list.length) {
      list.splice(idx, 1);
      saveShortcuts(list);
      render();
    }
    return;
  }
  const edit = e.target.closest('#sc-edit');
  if (edit) {
    editing = !editing;
    render();
    return;
  }
  if (e.target.closest('#sc-add')) {
    addShortcutModal();
    return;
  }
  if (e.target.closest('#home-engine')) {
    engineModal();
    return;
  }
  const tog = e.target.closest('[data-todo-toggle]');
  if (tog) {
    const idx = Number(tog.dataset.todoToggle);
    const list = getTodos();
    if (list[idx]) {
      list[idx].done = !list[idx].done;
      saveTodos(list);
      render();
    }
    return;
  }
  const td = e.target.closest('[data-todo-del]');
  if (td) {
    const idx = Number(td.dataset.todoDel);
    const list = getTodos();
    list.splice(idx, 1);
    saveTodos(list);
    render();
    return;
  }
  const sc = e.target.closest('.shortcut[data-url]');
  if (sc) {
    if (editing) return;
    openShortcut(sc.dataset.url);
  }
}

function onSubmit(e) {
  if (!root) return;
  if (e.target.id === 'home-search') {
    e.preventDefault();
    const input = e.target.querySelector('#home-q');
    handleSearch(input && input.value);
    if (input) input.value = '';
  } else if (e.target.id === 'todo-form') {
    e.preventDefault();
    const input = e.target.querySelector('#todo-input');
    const text = (input && input.value || '').trim();
    if (!text) return;
    const list = getTodos();
    list.unshift({ id: uid(), text: text.slice(0, 120), done: false });
    saveTodos(list.slice(0, 60));
    render();
  }
}

function onInput(e) {
  if (e.target && e.target.id === 'note-input') {
    clearTimeout(noteTimer);
    const saved = root.querySelector('#note-saved');
    if (saved) saved.textContent = 'Saving\u2026';
    noteTimer = setTimeout(() => {
      saveJSON(NOTE_KEY, e.target.value.slice(0, 5000));
      if (saved) saved.textContent = 'Saved';
    }, 350);
  }
}

export function mountHome(el) {
  root = el;
  if (!bound) {
    bound = true;
    root.addEventListener('click', onClick);
    root.addEventListener('submit', onSubmit);
    root.addEventListener('input', onInput);
    setInterval(updateClock, 1000);
    // keep the clock current when the tab wakes up
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) updateClock();
    });
  }
  render();
}

export function refreshHome() {
  render();
}
