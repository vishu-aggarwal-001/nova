/* NOVA settings sections: appearance, home & search */

import { getSettings, setSettings, ACCENTS, SEARCH_ENGINES, faviconUrl, DEFAULT_SHORTCUTS } from './store.js';
import { icon, esc, toast } from './ui.js';

function toggleRow(title, sub, key, checked) {
  return `<div class="set-row">
    <div class="set-label"><b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div>
    <div class="set-control"><button class="switch" role="switch" aria-checked="${!!checked}" aria-label="${esc(title)}" data-toggle="${esc(key)}"></button></div>
  </div>`;
}

function segMini(options, active, attr) {
  return `<div class="seg-mini">${options
    .map((o) => `<button data-${attr}="${esc(o.id)}" class="${o.id === active ? 'active' : ''}">${esc(o.label)}</button>`)
    .join('')}</div>`;
}

function bindToggles(root, rerender) {
  root.querySelectorAll('[data-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.toggle;
      const s = getSettings();
      let patch;
      if (key.startsWith('widgets.')) {
        const w = key.split('.')[1];
        patch = { widgets: { ...s.widgets, [w]: !s.widgets[w] } };
      } else {
        patch = { [key]: !s[key] };
      }
      setSettings(patch);
      rerender();
    });
  });
}

export const APPEARANCE = {
  id: 'appearance',
  label: 'Appearance',
  icon: 'palette',
  html(s) {
    return `<div class="card set-card">
      <h3>${icon('palette', 16)}Theme</h3>
      <p class="set-desc">Pick how NOVA looks. The accent colour drives buttons, highlights and the aurora glow.</p>
      <div class="set-row">
        <div class="set-label"><b>Mode</b><span>Dark is the default. Light is easier in a bright room.</span></div>
        <div class="set-control">${segMini([{ id: 'dark', label: 'Dark' }, { id: 'light', label: 'Light' }], s.theme, 'set-theme')}</div>
      </div>
      <div class="set-row">
        <div class="set-label"><b>Accent colour</b><span>Pick a preset or choose any colour you like.</span></div>
        <div class="set-control">
          <div class="swatches">
            ${ACCENTS.map(
              (a) =>
                `<button class="swatch ${s.accentId === a.id ? 'active' : ''}" style="background:${a.color}" data-accent="${esc(a.color)}" data-accent-id="${esc(a.id)}" title="${esc(a.label)}" aria-label="${esc(a.label)}"></button>`
            ).join('')}
            <button class="swatch custom ${s.accentId === 'custom' ? 'active' : ''}" title="Custom colour" aria-label="Custom colour">
              <input type="color" id="accent-custom" value="${esc(s.accent)}" aria-label="Custom accent colour">
            </button>
          </div>
        </div>
      </div>
      <div class="set-row">
        <div class="set-label"><b>Background</b><span>Aurora adds soft colour glows. Grid adds a blueprint pattern.</span></div>
        <div class="set-control">${segMini([{ id: 'aurora', label: 'Aurora' }, { id: 'grid', label: 'Grid' }, { id: 'plain', label: 'Plain' }], s.background, 'set-bg')}</div>
      </div>
      <div class="set-row">
        <div class="set-label"><b>Preview</b><span>Your accent in action.</span></div>
        <div class="set-control"><span class="pill" style="background:var(--accent-soft);color:var(--accent-2);border-color:transparent">${icon('sparkles', 13)} NOVA ${esc(s.accent)}</span></div>
      </div>
    </div>
    <div class="card set-card">
      <h3>${icon('sliders', 16)}Effects</h3>
      <p class="set-desc">Small touches that change how NOVA feels.</p>
      ${toggleRow('Glass panels', 'Blur the background behind cards for a frosted look.', 'glass', s.glass)}
      ${toggleRow('Snow', 'Let snow fall across the screen. It never blocks clicks.', 'snow', s.snow)}
      ${toggleRow('Reduce motion', 'Tone down background movement for a calmer screen.', 'reduceMotion', s.reduceMotion)}
    </div>`;
  },
  bind(root, rerender) {
    const s = getSettings();
    root.querySelectorAll('[data-set-theme]').forEach((b) =>
      b.addEventListener('click', () => {
        setSettings({ theme: b.dataset.setTheme });
        rerender();
      })
    );
    root.querySelectorAll('[data-set-bg]').forEach((b) =>
      b.addEventListener('click', () => {
        setSettings({ background: b.dataset.setBg });
        rerender();
      })
    );
    root.querySelectorAll('[data-accent]').forEach((b) =>
      b.addEventListener('click', () => {
        setSettings({ accent: b.dataset.accent, accentId: b.dataset.accentId });
        rerender();
      })
    );
    const custom = root.querySelector('#accent-custom');
    if (custom) {
      custom.addEventListener('input', () => {
        setSettings({ accent: custom.value, accentId: 'custom' });
      });
      custom.addEventListener('change', rerender);
    }
    bindToggles(root, rerender);
    void s;
  },
};

export const HOME = {
  id: 'home',
  label: 'Home & search',
  icon: 'home',
  html(s) {
    return `<div class="card set-card">
      <h3>${icon('search', 16)}Search engine</h3>
      <p class="set-desc">Used when you type a search instead of a link \u2014 in the home search bar and in the NOVA browser address bar.</p>
      <div class="engine-grid">
        ${SEARCH_ENGINES.map(
          (e) =>
            `<button class="engine-opt ${s.searchEngine === e.id ? 'active' : ''}" data-engine="${esc(e.id)}"><b>${esc(e.label)}</b><span>${esc(e.hint)}</span>${s.searchEngine === e.id ? icon('check', 14) : ''}</button>`
        ).join('')}
      </div>
      <div class="set-row stack-row" style="margin-top:6px">
        <div class="set-label"><b>Custom search URL</b><span>Used when the engine is set to Custom. Put %s where the query goes.</span></div>
        <div class="row">
          <input class="input mono grow" id="custom-tpl" type="text" placeholder="https://example.com/search?q=%s" value="${esc(s.customSearchTemplate || '')}" spellcheck="false">
          <button class="btn small" id="custom-tpl-save">Save URL</button>
        </div>
      </div>
    </div>
    <div class="card set-card">
      <h3>${icon('home', 16)}Home page</h3>
      <p class="set-desc">Control what the home page shows and where searches and shortcuts open.</p>
      ${toggleRow('Open searches in the NOVA proxy', 'Turn off to open search results directly in a normal browser tab.', 'proxySearch', s.proxySearch)}
      ${toggleRow('Open shortcuts in the NOVA proxy', 'Turn off to open shortcuts directly instead of the NOVA proxy browser.', 'proxyShortcuts', s.proxyShortcuts)}
      ${toggleRow('Show shortcuts', 'Show the shortcut grid on the home page.', 'showShortcuts', s.showShortcuts)}
      <div class="set-row">
        <div class="set-label"><b>Shortcut list</b><span>Add, remove or reorder entries from the home page with the Edit button.</span></div>
        <div class="set-control"><button class="btn small" id="edit-shortcuts">${icon('edit', 13)}Edit on Home</button></div>
      </div>
    </div>
    <div class="card set-card">
      <h3>${icon('grid', 16)}Home widgets</h3>
      <p class="set-desc">Optional cards under your shortcuts. They all save on this device.</p>
      ${toggleRow('Clock', 'A big local time and date card.', 'widgets.clock', s.widgets.clock)}
      ${toggleRow('To-do list', 'A quick task list for the day.', 'widgets.todo', s.widgets.todo)}
      ${toggleRow('Notes', 'A scratch pad that saves as you type.', 'widgets.note', s.widgets.note)}
    </div>`;
  },
  bind(root, rerender) {
    root.querySelectorAll('[data-engine]').forEach((b) =>
      b.addEventListener('click', () => {
        setSettings({ searchEngine: b.dataset.engine });
        rerender();
      })
    );
    const tpl = root.querySelector('#custom-tpl');
    const saveTpl = () => {
      const v = (tpl.value || '').trim();
      if (v && !v.includes('%s')) {
        toast('The custom URL needs %s where the query goes.', 'error');
        return;
      }
      setSettings({ customSearchTemplate: v, searchEngine: v ? 'custom' : getSettings().searchEngine });
      toast('Custom search URL saved', 'ok');
      rerender();
    };
    root.querySelector('#custom-tpl-save').addEventListener('click', saveTpl);
    tpl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveTpl();
      }
    });
    root.querySelector('#edit-shortcuts').addEventListener('click', () => {
      location.hash = '#/home';
    });
    bindToggles(root, rerender);
    void faviconUrl;
    void DEFAULT_SHORTCUTS;
  },
};
