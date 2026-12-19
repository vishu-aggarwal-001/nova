/* NOVA games view: library grid + player modal */

import { icon, esc } from './ui.js';
import { loadJSON, saveJSON } from './store.js';
import { ARCADE_A } from './games-arcade1.js';
import { ARCADE_B } from './games-arcade2.js';
import { PUZZLE_A } from './games-puzzle1.js';
import { PUZZLE_B } from './games-puzzle2.js';

export const GAMES = [...ARCADE_A, ...ARCADE_B, ...PUZZLE_A, ...PUZZLE_B];

const SCORES_KEY = 'nova_scores_v1';
const CATEGORIES = ['All', 'Arcade', 'Action', 'Puzzle', 'Board'];

let root = null;
let query = '';
let category = 'All';
let bound = false;
let closeGame = null;

function getScores() {
  const s = loadJSON(SCORES_KEY, {});
  return s && typeof s === 'object' && !Array.isArray(s) ? s : {};
}

function saveScores(map) {
  saveJSON(SCORES_KEY, map);
}

function filtered() {
  const q = query.trim().toLowerCase();
  return GAMES.filter((g) => {
    if (category !== 'All' && g.category !== category) return false;
    if (!q) return true;
    return (g.name + ' ' + g.tagline + ' ' + g.desc + ' ' + g.category).toLowerCase().includes(q);
  });
}

function renderGrid() {
  const grid = root && root.querySelector('#games-grid');
  if (!grid) return;
  const scores = getScores();
  const list = filtered();
  if (!list.length) {
    grid.innerHTML = `<p class="empty" style="grid-column:1/-1">No games match that search.</p>`;
    return;
  }
  grid.innerHTML = list
    .map((g) => {
      const best = scores[g.id] || 0;
      return `<button class="game-card" data-game="${esc(g.id)}" style="--g1:${g.color1};--g2:${g.color2}">
        <div class="game-art">${icon(g.icon, 52)}</div>
        <div class="game-meta">
          <h3>${esc(g.name)}</h3>
          <p>${esc(g.desc)}</p>
          <div class="gm-foot">
            <span class="gm-best">${best > 0 ? icon('star', 12) + ' Best ' + best : 'Not played yet'}</span>
            <span class="gm-play">Play \u2192</span>
          </div>
        </div>
      </button>`;
    })
    .join('');
}

function launchGame(game) {
  if (closeGame) closeGame();
  const scores = getScores();
  const overlay = document.createElement('div');
  overlay.className = 'game-overlay';
  overlay.innerHTML = `<div class="game-shell" role="dialog" aria-modal="true" aria-label="${esc(game.name)}">
    <div class="game-top">
      <div class="gt-ic">${icon(game.icon, 19)}</div>
      <div class="grow">
        <h3>${esc(game.name)}</h3>
        <p>${esc(game.tagline)}</p>
      </div>
      <div class="gt-stats">
        <div class="stat-pill optional"><span>${esc(game.scoreLabel || 'Score')}</span><b id="g-score">0</b></div>
        <div class="stat-pill"><span>Best</span><b id="g-best">${scores[game.id] || 0}</b></div>
        <button class="btn icon plain" id="g-restart" title="Restart" aria-label="Restart">${icon('refresh')}</button>
        <button class="btn icon plain" id="g-close" title="Close" aria-label="Close">${icon('x')}</button>
      </div>
    </div>
    <div class="game-stage" id="g-stage"></div>
    <div class="game-foot"><span class="game-msg" id="g-msg"></span><span class="dim">${esc(game.controls || '')}</span></div>
  </div>`;
  document.body.appendChild(overlay);
  document.body.dataset.modalOpen = 'true';

  const stage = overlay.querySelector('#g-stage');
  const scoreEl = overlay.querySelector('#g-score');
  const bestEl = overlay.querySelector('#g-best');
  const msgEl = overlay.querySelector('#g-msg');
  let instance = null;

  const api = {
    best: scores[game.id] || 0,
    setScore(n) {
      const value = Math.max(0, Math.round(Number(n) || 0));
      scoreEl.textContent = String(value);
      if (value > (scores[game.id] || 0)) {
        scores[game.id] = value;
        bestEl.textContent = String(value);
        saveScores(scores);
      }
    },
    gameOver(score, message) {
      if (typeof score === 'number') api.setScore(score);
      msgEl.textContent = message || 'Game over';
    },
    msg(text) {
      msgEl.textContent = text || '';
    },
  };

  const destroyInstance = () => {
    try {
      instance?.destroy?.();
    } catch {}
    instance = null;
  };

  const start = () => {
    destroyInstance();
    stage.innerHTML = '';
    msgEl.textContent = '';
    scoreEl.textContent = '0';
    try {
      instance = game.init(stage, api) || null;
    } catch (err) {
      console.error('[nova game]', game.id, err);
      msgEl.textContent = 'This game failed to start.';
    }
  };

  const onEsc = (e) => {
    if (e.key === 'Escape') close();
  };

  const close = () => {
    destroyInstance();
    window.removeEventListener('keydown', onEsc);
    overlay.remove();
    if (!document.querySelector('.modal-backdrop')) document.body.dataset.modalOpen = 'false';
    closeGame = null;
    renderGrid();
  };

  window.addEventListener('keydown', onEsc);
  overlay.querySelector('#g-restart').addEventListener('click', start);
  overlay.querySelector('#g-close').addEventListener('click', close);
  overlay.addEventListener('mousedown', (e) => {
    if (e.target === overlay) close();
  });
  closeGame = close;
  start();
}

function renderView() {
  if (!root) return;
  root.innerHTML = `<div class="page-wrap">
    <div class="page-head">
      <div>
        <div class="eyebrow">${icon('sparkles', 13)}Playables</div>
        <h1>Games</h1>
        <p>${GAMES.length} original mini games that run entirely in your browser. No downloads, no accounts, and your best scores stay on this device.</p>
      </div>
    </div>
    <div class="games-toolbar">
      <div class="gsearch">${icon('search', 15)}<input class="input" id="games-search" type="text" placeholder="Search games\u2026" spellcheck="false" aria-label="Search games" value="${esc(query)}"></div>
      <div class="chips" id="games-cats">
        ${CATEGORIES.map((c) => `<button class="chip ${category === c ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}
      </div>
    </div>
    <div class="games-grid" id="games-grid"></div>
  </div>`;
  const search = root.querySelector('#games-search');
  search.addEventListener('input', () => {
    query = search.value;
    renderGrid();
  });
  root.querySelector('#games-cats').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    category = b.dataset.cat;
    root.querySelectorAll('#games-cats .chip').forEach((c) => c.classList.toggle('active', c.dataset.cat === category));
    renderGrid();
  });
  renderGrid();
}

export function mountGames(el) {
  root = el;
  if (!bound) {
    bound = true;
    root.addEventListener('click', (e) => {
      const card = e.target.closest('.game-card[data-game]');
      if (!card) return;
      const game = GAMES.find((g) => g.id === card.dataset.game);
      if (game) launchGame(game);
    });
  }
  renderView();
  window.__novaGamesRefresh = () => renderGrid();
}
