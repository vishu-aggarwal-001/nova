/* NOVA settings view shell */

import { getSettings } from './store.js';
import { icon, esc } from './ui.js';
import { APPEARANCE, HOME } from './settings-sections-a.js';
import { DISGUISE, PROXY, DATA, ABOUT } from './settings-sections-b.js';

const SECTIONS = [APPEARANCE, HOME, DISGUISE, PROXY, DATA, ABOUT];

let root = null;
let current = 'appearance';

function activeSection() {
  return SECTIONS.find((s) => s.id === current) || SECTIONS[0];
}

function render() {
  if (!root) return;
  const sec = activeSection();
  root.innerHTML = `<div class="settings-wrap">
    <div class="page-head">
      <div>
        <div class="eyebrow">${icon('settings', 13)}Settings</div>
        <h1>Settings</h1>
        <p>Make NOVA yours. Every change saves on this device the moment you make it.</p>
      </div>
    </div>
    <div class="seg-tabs" id="set-tabs">
      ${SECTIONS.map(
        (x) => `<button class="chip ${x.id === current ? 'active' : ''}" data-section="${esc(x.id)}">${icon(x.icon, 13)}${esc(x.label)}</button>`
      ).join('')}
    </div>
    <div class="set-section" id="set-section">${sec.html(getSettings())}</div>
  </div>`;

  root.querySelector('#set-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-section]');
    if (!b) return;
    current = b.dataset.section;
    render();
  });

  // Bind inside the section container so re-renders keep tabs working.
  const sectionEl = root.querySelector('#set-section');
  try {
    sec.bind(sectionEl, render, sectionEl);
  } catch (err) {
    console.error('[nova settings]', err);
  }
}

export function mountSettings(el) {
  root = el;
  render();
}

export function settingsOnShow(sectionId) {
  if (sectionId && SECTIONS.some((x) => x.id === sectionId)) current = sectionId;
  render();
}
