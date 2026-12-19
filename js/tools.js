/* NOVA tools: hashes, UUID, Base64, URL, colours, JSON, passwords, text */

import { esc, icon, copyNotify, toast, $ } from './ui.js';

let root = null;

function hex(buf) {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function uuidv4() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b).map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

/* ---------- colour helpers ---------- */
function parseHex(hexStr) {
  let h = String(hexStr || '').trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(h)) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}
function toHex(r, g, b) {
  const t = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return '#' + t(r) + t(g) + t(b);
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
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}
function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return { r: Math.round(f(0) * 255), g: Math.round(f(8) * 255), b: Math.round(f(4) * 255) };
}

function b64encode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin);
}
function b64decode(str) {
  const bin = atob(str.replace(/\s+/g, ''));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function card(iconName, title, desc, body) {
  return `<div class="card tool-card">
    <div class="tool-head"><div class="th-ic">${icon(iconName, 18)}</div><div><h3>${esc(title)}</h3><p>${esc(desc)}</p></div></div>
    ${body}
  </div>`;
}

function outBox(id, label = 'Copy') {
  return `<div class="tool-out"><div class="out-box" id="${id}">\u2014</div><button class="btn icon small plain copy-btn" data-copy="#${id}" title="${label}" aria-label="${label}">${icon('copy', 13)}</button></div>`;
}

function render() {
  root.innerHTML = `<div class="page-wrap">
    <div class="page-head">
      <div>
        <div class="eyebrow">${icon('sliders', 13)}Developer kit</div>
        <h1>Tools</h1>
        <p>Handy utilities for developers, creators and curious people. Everything runs in your browser \u2014 nothing you type is uploaded.</p>
      </div>
    </div>
    <div class="tools-grid">
      ${card(
        'lock',
        'Hash generator',
        'Type text and get SHA-1, SHA-256, SHA-384 and SHA-512 hashes live.',
        `<textarea class="textarea" id="hash-in" rows="3" placeholder="Type or paste text to hash\u2026" spellcheck="false"></textarea>
        <div class="hash-row"><span class="hr-label">SHA-1</span>${outBox('out-sha1', 'Copy SHA-1')}</div>
        <div class="hash-row"><span class="hr-label">SHA-256</span>${outBox('out-sha256', 'Copy SHA-256')}</div>
        <div class="hash-row"><span class="hr-label">SHA-384</span>${outBox('out-sha384', 'Copy SHA-384')}</div>
        <div class="hash-row"><span class="hr-label">SHA-512</span>${outBox('out-sha512', 'Copy SHA-512')}</div>`
      )}
      ${card(
        'key',
        'UUID generator',
        'Make up to 50 version 4 UUIDs at once, in the format you need.',
        `<div class="row wrap">
          <input class="input" id="uuid-count" type="number" min="1" max="50" value="5" style="width:86px" aria-label="How many UUIDs">
          <select class="select" id="uuid-format" style="width:160px" aria-label="UUID format">
            <option value="lower">Lowercase</option>
            <option value="upper">Uppercase</option>
            <option value="braces">With braces</option>
            <option value="nodash">No dashes</option>
          </select>
          <button class="btn primary" id="uuid-go">Generate</button>
        </div>
        ${outBox('out-uuid', 'Copy UUIDs')}`
      )}
      ${card(
        'shield',
        'Base64 encoder',
        'Encode text to Base64 or decode Base64 back to text. Unicode safe.',
        `<textarea class="textarea" id="b64-in" rows="3" placeholder="Type text or paste Base64\u2026" spellcheck="false"></textarea>
        <div class="row wrap"><button class="btn primary" id="b64-enc">Encode</button><button class="btn" id="b64-dec">Decode</button></div>
        ${outBox('out-b64', 'Copy result')}`
      )}
      ${card(
        'globe',
        'URL encoder',
        'Encode or decode text for use inside web addresses.',
        `<textarea class="textarea" id="url-in" rows="3" placeholder="Type text or a percent-encoded string\u2026" spellcheck="false"></textarea>
        <div class="row wrap"><button class="btn primary" id="url-enc">Encode</button><button class="btn" id="url-dec">Decode</button></div>
        ${outBox('out-url', 'Copy result')}`
      )}
      ${card(
        'palette',
        'Colour converter',
        'Convert between HEX, RGB and HSL. Edit any field and the rest follow.',
        `<div class="swatch-row">
          <div class="swatch-big" id="col-swatch" style="background:#7c5cff"></div>
          <div class="color-fields">
            <div><label for="col-hex">HEX</label><input class="input" id="col-hex" value="#7c5cff" spellcheck="false"></div>
            <div><label for="col-rgb">RGB</label><input class="input" id="col-rgb" value="124, 92, 255" spellcheck="false"></div>
            <div><label for="col-hsl">HSL</label><input class="input" id="col-hsl" value="252, 100%, 68%" spellcheck="false"></div>
          </div>
        </div>
        <div class="row wrap"><input type="color" id="col-pick" value="#7c5cff" aria-label="Pick a colour" style="width:46px;height:36px;border:0;background:transparent;padding:0"><span class="dim" style="font-size:11.5px">Tap the swatch to open the colour picker.</span></div>`
      )}
      ${card(
        'note',
        'JSON studio',
        'Format messy JSON or minify it down to one compact line.',
        `<textarea class="textarea" id="json-in" rows="4" placeholder='{"hello":"nova","tools":8}' spellcheck="false"></textarea>
        <div class="row wrap"><button class="btn primary" id="json-fmt">Format</button><button class="btn" id="json-min">Minify</button><span class="dim" id="json-status" style="font-size:11.5px"></span></div>
        ${outBox('out-json', 'Copy JSON')}`
      )}
      ${card(
        'key',
        'Password generator',
        'Strong random passwords built with your browser\u2019s secure random generator.',
        `<div class="range-row"><span class="label" style="margin:0;min-width:46px">Length</span><input type="range" id="pw-len" min="8" max="64" value="20" aria-label="Password length"><span class="range-val" id="pw-lenval">20</span></div>
        <div class="check-row">
          <label class="check-pill"><input type="checkbox" id="pw-upper" checked> A-Z</label>
          <label class="check-pill"><input type="checkbox" id="pw-lower" checked> a-z</label>
          <label class="check-pill"><input type="checkbox" id="pw-num" checked> 0-9</label>
          <label class="check-pill"><input type="checkbox" id="pw-sym" checked> !@#$</label>
        </div>
        <div class="row"><button class="btn primary" id="pw-go">Generate</button><div class="meter grow"><i id="pw-meter" style="width:0%"></i></div><span class="dim" id="pw-strength" style="font-size:11px;min-width:48px;text-align:right"></span></div>
        ${outBox('out-pw', 'Copy password')}`
      )}
      ${card(
        'edit',
        'Text studio',
        'Change letter case and count words, characters and lines.',
        `<textarea class="textarea" id="case-in" rows="3" placeholder="Type or paste text\u2026" spellcheck="false"></textarea>
        <div class="row wrap">
          <button class="btn small" data-case="upper">UPPER</button>
          <button class="btn small" data-case="lower">lower</button>
          <button class="btn small" data-case="title">Title Case</button>
          <button class="btn small" data-case="sentence">Sentence case</button>
        </div>
        ${outBox('out-case', 'Copy text')}
        <div class="row wrap dim" style="gap:16px;font-size:11.5px">
          <span><b class="mono" id="cnt-words">0</b> words</span>
          <span><b class="mono" id="cnt-chars">0</b> characters</span>
          <span><b class="mono" id="cnt-lines">0</b> lines</span>
        </div>`
      )}
    </div>
  </div>`;

  const q = (sel) => root.querySelector(sel);
  const setOut = (sel, text) => {
    const el = q(sel);
    if (el) el.textContent = text || '\u2014';
  };

  /* ---- hashes ---- */
  let hashToken = 0;
  const hashIn = q('#hash-in');
  const hashRows = [['SHA-1', '#out-sha1'], ['SHA-256', '#out-sha256'], ['SHA-384', '#out-sha384'], ['SHA-512', '#out-sha512']];
  async function updateHashes() {
    const token = ++hashToken;
    const text = hashIn.value;
    if (!text) {
      hashRows.forEach(([, sel]) => setOut(sel, '\u2014'));
      return;
    }
    const data = new TextEncoder().encode(text);
    for (const [alg, sel] of hashRows) {
      try {
        const digest = await crypto.subtle.digest(alg, data);
        if (token === hashToken) setOut(sel, hex(digest));
      } catch {
        if (token === hashToken) setOut(sel, 'Not available in this browser');
      }
    }
  }
  hashIn.addEventListener('input', updateHashes);

  /* ---- UUID ---- */
  const genUuids = () => {
    const count = clamp(parseInt(q('#uuid-count').value, 10) || 1, 1, 50);
    q('#uuid-count').value = count;
    const fmt = q('#uuid-format').value;
    const list = [];
    for (let i = 0; i < count; i++) {
      let u = uuidv4();
      if (fmt === 'upper') u = u.toUpperCase();
      else if (fmt === 'braces') u = '{' + u + '}';
      else if (fmt === 'nodash') u = u.replace(/-/g, '');
      list.push(u);
    }
    setOut('#out-uuid', list.join('\n'));
  };
  q('#uuid-go').addEventListener('click', genUuids);
  q('#uuid-format').addEventListener('change', genUuids);
  genUuids();

  /* ---- Base64 ---- */
  const runB64 = (decode) => {
    const text = q('#b64-in').value;
    if (!text.trim()) return setOut('#out-b64', '\u2014');
    try {
      if (decode) {
        setOut('#out-b64', b64decode(text));
      } else {
        setOut('#out-b64', b64encode(text));
      }
    } catch {
      setOut('#out-b64', 'That is not valid Base64.');
      toast('That is not valid Base64.', 'error');
    }
  };
  q('#b64-enc').addEventListener('click', () => runB64(false));
  q('#b64-dec').addEventListener('click', () => runB64(true));

  /* ---- URL ---- */
  const runUrl = (decode) => {
    const text = q('#url-in').value;
    if (!text) return setOut('#out-url', '\u2014');
    try {
      setOut('#out-url', decode ? decodeURIComponent(text.replace(/\+/g, ' ')) : encodeURIComponent(text));
    } catch {
      setOut('#out-url', 'That text has a broken percent code.');
      toast('That text has a broken percent code.', 'error');
    }
  };
  q('#url-enc').addEventListener('click', () => runUrl(false));
  q('#url-dec').addEventListener('click', () => runUrl(true));

  /* ---- Colour converter ---- */
  let colSource = null;
  function setColor(rgb, source) {
    const hx = toHex(rgb.r, rgb.g, rgb.b);
    const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    q('#col-swatch').style.background = hx;
    q('#col-pick').value = hx;
    if (source !== 'hex') q('#col-hex').value = hx;
    if (source !== 'rgb') q('#col-rgb').value = `${rgb.r}, ${rgb.g}, ${rgb.b}`;
    if (source !== 'hsl') q('#col-hsl').value = `${hsl.h}, ${hsl.s}%, ${hsl.l}%`;
  }
  q('#col-pick').addEventListener('input', (e) => {
    const rgb = parseHex(e.target.value);
    if (rgb) setColor(rgb, 'pick');
  });
  q('#col-hex').addEventListener('input', (e) => {
    const rgb = parseHex(e.target.value);
    if (rgb) setColor(rgb, 'hex');
  });
  q('#col-rgb').addEventListener('input', (e) => {
    const m = e.target.value.match(/\d+(\.\d+)?/g);
    if (m && m.length >= 3) {
      const rgb = { r: clamp(Math.round(+m[0]), 0, 255), g: clamp(Math.round(+m[1]), 0, 255), b: clamp(Math.round(+m[2]), 0, 255) };
      setColor(rgb, 'rgb');
    }
  });
  q('#col-hsl').addEventListener('input', (e) => {
    const m = e.target.value.match(/-?\d+(\.\d+)?/g);
    if (m && m.length >= 3) {
      const rgb = hslToRgb(+m[0], clamp(+m[1], 0, 100), clamp(+m[2], 0, 100));
      setColor(rgb, 'hsl');
    }
  });
  setColor({ r: 124, g: 92, b: 255 }, 'pick');

  /* ---- JSON ---- */
  const runJson = (minify) => {
    const text = q('#json-in').value.trim();
    const status = q('#json-status');
    if (!text) {
      setOut('#out-json', '\u2014');
      status.textContent = '';
      return;
    }
    try {
      const obj = JSON.parse(text);
      setOut('#out-json', minify ? JSON.stringify(obj) : JSON.stringify(obj, null, 2));
      status.textContent = 'Valid JSON';
    } catch (err) {
      status.textContent = 'Invalid JSON';
      setOut('#out-json', String(err.message || 'Could not parse that JSON.'));
    }
  };
  q('#json-fmt').addEventListener('click', () => runJson(false));
  q('#json-min').addEventListener('click', () => runJson(true));

  /* ---- Password ---- */
  function genPassword() {
    const len = Number(q('#pw-len').value);
    q('#pw-lenval').textContent = String(len);
    let pool = '';
    if (q('#pw-upper').checked) pool += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    if (q('#pw-lower').checked) pool += 'abcdefghijklmnopqrstuvwxyz';
    if (q('#pw-num').checked) pool += '0123456789';
    if (q('#pw-sym').checked) pool += '!@#$%^&*()-_=+[]{};:,.?';
    if (!pool) {
      setOut('#out-pw', 'Pick at least one character set.');
      q('#pw-meter').style.width = '0%';
      q('#pw-strength').textContent = '';
      return;
    }
    const bytes = crypto.getRandomValues(new Uint32Array(len));
    let pw = '';
    for (let i = 0; i < len; i++) pw += pool[bytes[i] % pool.length];
    setOut('#out-pw', pw);
    const bits = len * Math.log2(pool.length);
    const pct = clamp(Math.round((bits / 128) * 100), 8, 100);
    q('#pw-meter').style.width = pct + '%';
    q('#pw-strength').textContent = bits < 45 ? 'Weak' : bits < 65 ? 'Fair' : bits < 90 ? 'Good' : 'Strong';
  }
  q('#pw-go').addEventListener('click', genPassword);
  ['#pw-len', '#pw-upper', '#pw-lower', '#pw-num', '#pw-sym'].forEach((sel) => {
    q(sel).addEventListener('input', genPassword);
  });
  genPassword();

  /* ---- Text studio ---- */
  const caseIn = q('#case-in');
  function updateCounts() {
    const t = caseIn.value;
    q('#cnt-words').textContent = String(t.trim() ? t.trim().split(/\s+/).length : 0);
    q('#cnt-chars').textContent = String(t.length);
    q('#cnt-lines').textContent = String(t ? t.split(/\n/).length : 0);
  }
  function toTitle(t) {
    return t.toLowerCase().replace(/\b([a-z])/g, (m, c) => c.toUpperCase());
  }
  function toSentence(t) {
    return t.toLowerCase().replace(/(^\s*[a-z])|([.!?]\s+[a-z])/g, (m) => m.toUpperCase());
  }
  caseIn.addEventListener('input', updateCounts);
  root.querySelectorAll('[data-case]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const t = caseIn.value;
      const mode = btn.dataset.case;
      let out = t;
      if (mode === 'upper') out = t.toUpperCase();
      else if (mode === 'lower') out = t.toLowerCase();
      else if (mode === 'title') out = toTitle(t);
      else if (mode === 'sentence') out = toSentence(t);
      setOut('#out-case', out || '\u2014');
    });
  });
  updateCounts();
}

export function mountTools(el) {
  root = el;
  render();
  root.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-copy]');
    if (!btn) return;
    const target = root.querySelector(btn.dataset.copy);
    if (!target) return;
    const value = 'value' in target && target.tagName !== 'DIV' ? target.value : target.textContent;
    if (!value || value.trim() === '\u2014') {
      toast('Nothing to copy yet.', 'info');
      return;
    }
    copyNotify(value, 'Copied to clipboard');
  });
}
