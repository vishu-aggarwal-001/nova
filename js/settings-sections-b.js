/* NOVA settings sections: disguise, proxy, data, about */

import { getSettings, setSettings, CLOAKS, faviconUrl } from './store.js';
import { icon, esc, toast, starSvg, copyNotify } from './ui.js';
import { setCapturingKey, openDisguisedBlank, panic } from './cloak.js';
import { openInProxy } from './browser.js';

function bindToggles(root, rerender) {
  root.querySelectorAll('[data-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.toggle;
      const s = getSettings();
      if (key.startsWith('widgets.')) {
        const w = key.split('.')[1];
        setSettings({ widgets: { ...s.widgets, [w]: !s.widgets[w] } });
      } else {
        setSettings({ [key]: !s[key] });
      }
      rerender();
    });
  });
}

export const DISGUISE = {
  id: 'disguise',
  label: 'Tab disguise',
  icon: 'eye',
  html(s) {
    return `<div class="card set-card">
      <h3>${icon('eye', 16)}Tab disguise</h3>
      <p class="set-desc">Changes the tab title and favicon so the tab looks like another site. The change applies the moment you pick one.</p>
      <div class="cloak-grid">
        ${CLOAKS.map((c) => {
          let img;
          if (c.id === 'none') img = `<span class="cc-fallback">${starSvg(14)}</span>`;
          else if (c.id === 'custom') img = `<span class="cc-fallback">${icon('edit', 13)}</span>`;
          else img = `<img src="${esc(faviconUrl(c.domain))}" alt="" onerror="this.style.visibility='hidden'">`;
          return `<button class="cloak-card ${s.cloak === c.id ? 'active' : ''}" data-cloak="${esc(c.id)}">${img}<span class="cc-name">${esc(c.label)}</span></button>`;
        }).join('')}
      </div>
      ${
        s.cloak === 'custom'
          ? `<div class="set-row stack-row" style="margin-top:12px">
              <div class="set-label"><b>Custom disguise</b><span>Set any tab title and favicon image URL. Leave the icon empty to use the NOVA mark.</span></div>
              <div class="row wrap">
                <input class="input grow" id="cc-title" type="text" maxlength="90" placeholder="Untitled document - Google Docs" value="${esc(s.customCloak.title)}" aria-label="Custom tab title" style="min-width:190px">
                <input class="input grow mono" id="cc-icon" type="text" placeholder="https://example.com/favicon.ico" value="${esc(s.customCloak.icon)}" aria-label="Custom favicon URL" spellcheck="false" style="min-width:190px">
              </div>
            </div>`
          : ''
      }
      <div class="set-row">
        <div class="set-label"><b>Live tab title</b><span class="mono" style="font-size:11px;color:var(--dim)">${esc(document.title)}</span></div>
        <div class="set-control"><span class="pill">${icon('check', 13)} Active now</span></div>
      </div>
    </div>
    <div class="card set-card">
      <h3>${icon('key', 16)}Panic controls</h3>
      <p class="set-desc">Get out fast. The panic key works on every NOVA page and NOVA also forwards it into proxied pages.</p>
      <div class="set-row">
        <div class="set-label"><b>Panic key</b><span>Press this key to jump to your panic URL. It stays off while you type in a text field.</span></div>
        <div class="set-control"><button class="keycap-btn" id="panic-key-btn" title="Click, then press a key">${esc(s.panicKey || 'None')}</button></div>
      </div>
      <div class="set-row stack-row">
        <div class="set-label"><b>Panic redirect URL</b><span>Where NOVA sends the tab when the panic key is pressed.</span></div>
        <div class="row wrap">
          <input class="input mono grow" id="panic-url" type="text" value="${esc(s.panicUrl)}" placeholder="https://google.com" spellcheck="false" style="min-width:190px">
          <button class="btn small danger" id="panic-try">Try panic</button>
        </div>
      </div>
      <div class="set-row">
        <div class="set-label"><b>Auto cover frame</b><span>On the first click or keypress, open a disguised about:blank tab with NOVA inside, and send this tab to your panic URL.</span></div>
        <div class="set-control"><button class="switch" role="switch" aria-checked="${!!s.autoCover}" aria-label="Auto cover frame" data-toggle="autoCover"></button></div>
      </div>
      <div class="set-row">
        <div class="set-label"><b>Confirm before leave</b><span>Ask the browser to show a warning when you close or reload the tab.</span></div>
        <div class="set-control"><button class="switch" role="switch" aria-checked="${!!s.confirmLeave}" aria-label="Confirm before leave" data-toggle="confirmLeave"></button></div>
      </div>
      <div class="set-row">
        <div class="set-label"><b>Open in about:blank</b><span>Re-opens NOVA in a blank tab (the address bar shows about:blank) and sends this tab to your panic URL. Allow popups for NOVA first.</span></div>
        <div class="set-control"><button class="btn" id="open-blank">${icon('external', 14)}Open in about:blank</button></div>
      </div>
    </div>`;
  },
  bind(root, rerender) {
    root.querySelectorAll('[data-cloak]').forEach((b) =>
      b.addEventListener('click', () => {
        setSettings({ cloak: b.dataset.cloak });
        rerender();
      })
    );
    const ccTitle = root.querySelector('#cc-title');
    if (ccTitle) {
      ccTitle.addEventListener('input', () => {
        setSettings({ customCloak: { ...getSettings().customCloak, title: ccTitle.value } });
      });
    }
    const ccIcon = root.querySelector('#cc-icon');
    if (ccIcon) {
      ccIcon.addEventListener('input', () => {
        setSettings({ customCloak: { ...getSettings().customCloak, icon: ccIcon.value.trim() } });
      });
    }

    const keyBtn = root.querySelector('#panic-key-btn');
    keyBtn.addEventListener('click', () => {
      if (keyBtn.classList.contains('capturing')) return;
      keyBtn.classList.add('capturing');
      keyBtn.textContent = 'Press a key\u2026';
      setCapturingKey(true);
      let done = false;
      const finish = (key) => {
        if (done) return;
        done = true;
        window.removeEventListener('keydown', onKey, true);
        document.removeEventListener('pointerdown', outside, true);
        setCapturingKey(false);
        if (key) {
          setSettings({ panicKey: String(key) });
          toast('Panic key saved', 'ok');
        }
        rerender();
      };
      const onKey = (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const k = e.key;
        const valid = k === 'Escape' || k === 'Enter' || k === 'Tab' || k === 'Backspace' || /^F\d{1,2}$/.test(k) || k.length === 1;
        if (!valid) return;
        e.preventDefault();
        e.stopPropagation();
        finish(k);
      };
      const outside = (ev) => {
        if (!keyBtn.contains(ev.target)) finish(null);
      };
      window.addEventListener('keydown', onKey, true);
      setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
    });

    const urlInput = root.querySelector('#panic-url');
    const applyUrl = (quiet) => {
      let v = (urlInput.value || '').trim();
      if (!v) v = 'https://www.google.com';
      if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(v)) v = 'https://' + v;
      try {
        const u = new URL(v);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('bad');
        setSettings({ panicUrl: u.href });
        urlInput.value = u.href;
        if (!quiet) toast('Panic URL saved', 'ok');
        return true;
      } catch {
        toast('Use a full http or https address.', 'error');
        urlInput.value = getSettings().panicUrl;
        return false;
      }
    };
    urlInput.addEventListener('change', () => applyUrl(false));
    urlInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        applyUrl(false);
      }
    });
    root.querySelector('#panic-try').addEventListener('click', () => {
      if (applyUrl(true)) panic(getSettings().panicUrl);
    });
    root.querySelector('#open-blank').addEventListener('click', () => {
      const ok = openDisguisedBlank({ panicTo: getSettings().panicUrl, leave: true });
      if (!ok) toast('Your browser blocked the new tab. Allow popups for this site, then try again.', 'error');
    });
    bindToggles(root, rerender);
  },
};

export const PROXY = {
  id: 'proxy',
  label: 'Proxy',
  icon: 'shield',
  html(s) {
    const example = `${location.origin}${location.pathname}#/proxy?url=${encodeURIComponent('https://example.com/')}`;
    return `<div class="card set-card">
      <h3>${icon('shield', 16)}NOVA proxy</h3>
      <p class="set-desc">The built-in gateway runs on this server. It fetches pages for you, rewrites links, and removes frame blockers so sites open inside NOVA tabs.</p>
      <div class="set-row">
        <div class="set-label"><b>Gateway status</b><span class="status-dot" id="proxy-status"><i></i>Checking\u2026</span></div>
        <div class="set-control"><button class="btn small primary" id="proxy-test">${icon('external', 13)}Test with example.com</button></div>
      </div>
      <div class="set-row stack-row">
        <div class="set-label"><b>Shareable proxy link</b><span>Open any site by placing its address after <span class="mono">?url=</span>. This example opens example.com in the proxy browser.</span></div>
        <div class="row">
          <input class="input mono grow" id="proxy-link" type="text" readonly value="${esc(example)}" aria-label="Example proxy link">
          <button class="btn small" id="proxy-link-copy">${icon('copy', 13)}Copy</button>
        </div>
      </div>
      <div class="set-row">
        <div class="set-label"><b>Search and shortcuts</b><span>${s.proxySearch ? 'Searches open in the NOVA proxy.' : 'Searches open directly.'} ${s.proxyShortcuts ? 'Shortcuts open in the NOVA proxy.' : 'Shortcuts open directly.'}</span></div>
        <div class="set-control"><button class="btn small" id="proxy-go-home">${icon('home', 13)}Home settings</button></div>
      </div>
    </div>
    <div class="card set-card">
      <h3>${icon('info', 16)}How the proxy works</h3>
      <p class="set-desc">Good to know before you browse.</p>
      <div class="about-grid">
        <div class="about-feat">${icon('check', 15)}<div><b>Link rewriting</b><span>Links, images, styles, fonts and forms are rewritten to stay inside the proxy.</span></div></div>
        <div class="about-feat">${icon('check', 15)}<div><b>No frame blocking</b><span>Frame-blocking headers are removed so pages open in a NOVA tab.</span></div></div>
        <div class="about-feat">${icon('check', 15)}<div><b>Session cookies</b><span>A small in-memory cookie jar keeps you signed in on simple sites.</span></div></div>
        <div class="about-feat">${icon('check', 15)}<div><b>Private address guard</b><span>The proxy refuses local and private network addresses.</span></div></div>
        <div class="about-feat">${icon('alert', 15)}<div><b>Heavy web apps</b><span>Sites built around complex JavaScript (Google, YouTube, Discord) may refuse to load. Use the direct button in the toolbar for those.</span></div></div>
        <div class="about-feat">${icon('shield', 15)}<div><b>One origin</b><span>The proxy link works because everything loads through this NOVA server.</span></div></div>
      </div>
    </div>`;
  },
  bind(root) {
    root.querySelector('#proxy-link-copy').addEventListener('click', () => {
      const input = root.querySelector('#proxy-link');
      const m = input.value.match(/\?url=(.+)$/);
      const url = m ? decodeURIComponent(m[1]) : 'https://example.com/';
      copyNotify(`${location.origin}${location.pathname}#/proxy?url=${encodeURIComponent(url)}`, 'Proxy link copied');
    });
    root.querySelector('#proxy-test').addEventListener('click', () => openInProxy('https://example.com/'));
    root.querySelector('#proxy-go-home').addEventListener('click', () => {
      location.hash = '#/settings?section=home';
    });
    fetch('/api/health', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('bad status'))))
      .then((j) => {
        const el = root.querySelector('#proxy-status');
        if (el) {
          el.classList.remove('bad');
          el.innerHTML = `<i></i>Online \u00b7 NOVA ${esc(j.version || '1.0')}`;
        }
      })
      .catch(() => {
        const el = root.querySelector('#proxy-status');
        if (el) {
          el.classList.add('bad');
          el.innerHTML = '<i></i>Offline \u2014 the NOVA server is not answering';
        }
      });
  },
};

function storedSizeKb() {
  let total = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith('nova_') || k === 'nova_settings_v1')) total += (localStorage.getItem(k) || '').length + k.length;
    }
  } catch {}
  return Math.max(0.1, total / 1024).toFixed(1);
}

function wipeAll() {
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('nova_')) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
    sessionStorage.clear();
  } catch {}
}

export const DATA = {
  id: 'data',
  label: 'Data',
  icon: 'database',
  html() {
    return `<div class="card set-card">
      <h3>${icon('database', 16)}Your data</h3>
      <p class="set-desc">Settings, shortcuts, widgets, scores and tabs live in this browser only. NOVA has no accounts and sends none of it to a server.</p>
      <div class="set-row">
        <div class="set-label"><b>Stored on this device</b><span>${storedSizeKb()} KB used by NOVA settings, shortcuts, notes, scores and proxy tabs.</span></div>
        <div class="set-control"><span class="pill">${icon('lock', 13)}Local only</span></div>
      </div>
      <div class="set-row">
        <div class="set-label"><b>Export backup</b><span>Download a JSON file with all NOVA data on this device.</span></div>
        <div class="set-control"><button class="btn" id="data-export">${icon('download', 14)}Export</button></div>
      </div>
      <div class="set-row">
        <div class="set-label"><b>Import backup</b><span>Load a NOVA backup file. The page reloads after a successful import.</span></div>
        <div class="set-control">
          <input type="file" id="data-import" accept="application/json,.json" hidden>
          <button class="btn" id="data-import-btn">${icon('upload', 14)}Import</button>
        </div>
      </div>
      <div class="set-row">
        <div class="set-label"><b>Reset everything</b><span>Hold the button for one second to wipe NOVA data on this device and reload.</span></div>
        <div class="set-control">
          <button class="btn danger hold" id="reset-hold"><span class="hold-fill"></span>${icon('trash', 14)}<span>Hold to reset</span></button>
        </div>
      </div>
    </div>`;
  },
  bind(root) {
    root.querySelector('#data-export').addEventListener('click', () => {
      const out = { app: 'NOVA', version: 1, exportedAt: new Date().toISOString(), data: {} };
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith('nova_')) out.data[k] = localStorage.getItem(k);
        }
      } catch {}
      const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'nova-backup.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      toast('Backup downloaded', 'ok');
    });
    const fileInput = root.querySelector('#data-import');
    root.querySelector('#data-import-btn').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => {
      const f = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          const data = parsed && parsed.data;
          if (!data || typeof data !== 'object') throw new Error('bad backup');
          let count = 0;
          for (const [k, v] of Object.entries(data)) {
            if (k.startsWith('nova_') && typeof v === 'string') {
              localStorage.setItem(k, v);
              count++;
            }
          }
          if (!count) throw new Error('empty backup');
          toast('Backup imported. Reloading\u2026', 'ok');
          setTimeout(() => location.reload(), 700);
        } catch {
          toast('That file is not a valid NOVA backup.', 'error');
        }
      };
      reader.onerror = () => toast('Could not read that file.', 'error');
      reader.readAsText(f);
    });

    const holdBtn = root.querySelector('#reset-hold');
    let holdTimer = null;
    let done = false;
    const cancel = () => {
      clearTimeout(holdTimer);
      holdBtn.classList.remove('holding');
    };
    holdBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (done) return;
      holdBtn.classList.add('holding');
      holdTimer = setTimeout(() => {
        done = true;
        holdBtn.classList.remove('holding');
        wipeAll();
        toast('NOVA data cleared. Reloading\u2026', 'ok');
        setTimeout(() => location.reload(), 600);
      }, 1000);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => holdBtn.addEventListener(ev, cancel));
    holdBtn.addEventListener('contextmenu', (e) => e.preventDefault());
  },
};

export const ABOUT = {
  id: 'about',
  label: 'About',
  icon: 'info',
  html() {
    const feats = [
      ['shield', 'NOVA Proxy', 'Built-in rewriting gateway with a shareable proxy link, history and multiple tabs.'],
      ['eye', 'Tab disguise', 'Fifteen presets plus a custom title and favicon. Changes apply instantly.'],
      ['key', 'Panic key', 'One key sends the tab to your panic URL \u2014 on every page and inside proxied sites.'],
      ['sparkles', 'Auto cover frame', 'Opens a disguised about:blank tab and sends the old tab to your panic URL.'],
      ['gamepad', '12 original games', 'Arcade, puzzle and board games with best scores saved on this device.'],
      ['music', 'NOVA Radio', 'Four live generated stations plus a local audio library.'],
      ['tools', '8 handy tools', 'Hashes, UUID, Base64, URL, colour, JSON, passwords and text studio.'],
      ['lock', 'Local-first privacy', 'No accounts. Settings, notes and scores stay in this browser.'],
    ];
    return `<div class="card set-card">
      <div class="row" style="gap:14px;margin-bottom:12px">
        <div class="hero-mark" style="width:52px;height:52px;border-radius:16px;margin:0;animation:none">${starSvg(30)}</div>
        <div>
          <h3 style="margin:0;font-size:20px;letter-spacing:3px" class="grad-text">NOVA</h3>
          <p class="dim" style="margin:2px 0 0;font-size:12px">Version 1.0.0 \u00b7 Your unblocked universe</p>
        </div>
      </div>
      <p class="set-desc" style="margin-bottom:14px">NOVA is a complete rebuild of the Fern experience: a proxy browser, tab disguises, panic controls, original games, live radio, utilities and deep settings \u2014 in one fast, self-contained app. Inspired by Fern, and made better.</p>
      <div class="about-grid">
        ${feats.map(([ic, title, text]) => `<div class="about-feat">${icon(ic, 15)}<div><b>${esc(title)}</b><span>${esc(text)}</span></div></div>`).join('')}
      </div>
    </div>
    <div class="card set-card">
      <h3>${icon('info', 16)}Credits</h3>
      <p class="set-desc" style="margin-bottom:0">Built from scratch as NOVA. Interface ideas inspired by Fern. Icons drawn for NOVA. Fonts are your system fonts, so NOVA loads fast and works offline. Games, music and tools are original and run fully in your browser.</p>
    </div>`;
  },
  bind() {},
};
