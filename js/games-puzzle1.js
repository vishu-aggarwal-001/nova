/* NOVA games: 2048, Minesweeper, Memory */

import { onKeys, randInt } from './game-utils.js';

/* ---------------- 2048 ---------------- */
const g2048 = {
  id: '2048',
  name: 'Nova 2048',
  tagline: 'Double it up',
  desc: 'Slide the tiles and merge matching numbers. Reach 2048, then chase a bigger score.',
  category: 'Puzzle',
  icon: 'grid',
  color1: '#f59e0b',
  color2: '#f43f5e',
  controls: 'Arrow keys or WASD \u00b7 swipe on touch',
  scoreLabel: 'Score',
  init(stage, api) {
    const wrap = document.createElement('div');
    wrap.className = 'gdom';
    wrap.innerHTML = `<div class="g2048"></div>`;
    stage.appendChild(wrap);
    const boardEl = wrap.querySelector('.g2048');
    let grid = Array(16).fill(0);
    let score = 0;
    let alive = true;
    let won = false;

    function addRandom() {
      const empty = [];
      grid.forEach((v, i) => {
        if (!v) empty.push(i);
      });
      if (!empty.length) return;
      grid[empty[Math.floor(Math.random() * empty.length)]] = Math.random() < 0.9 ? 2 : 4;
    }
    function render() {
      boardEl.innerHTML = grid
        .map((v) => `<div class="tile ${v > 2048 ? 'big' : ''}" data-v="${v > 2048 ? '' : v}">${v || ''}</div>`)
        .join('');
    }
    function slideLine(line) {
      const arr = line.filter((v) => v);
      const out = [];
      let gained = 0;
      for (let i = 0; i < arr.length; i++) {
        if (arr[i] === arr[i + 1]) {
          const v = arr[i] * 2;
          out.push(v);
          gained += v;
          i++;
        } else out.push(arr[i]);
      }
      while (out.length < 4) out.push(0);
      return { out, gained };
    }
    function canMove() {
      if (grid.includes(0)) return true;
      for (let r = 0; r < 4; r++)
        for (let c = 0; c < 4; c++) {
          const v = grid[r * 4 + c];
          if (c < 3 && grid[r * 4 + c + 1] === v) return true;
          if (r < 3 && grid[(r + 1) * 4 + c] === v) return true;
        }
      return false;
    }
    function move(dir) {
      if (!alive) return;
      const before = grid.join(',');
      let gained = 0;
      for (let i = 0; i < 4; i++) {
        let idx;
        if (dir === 0) idx = [i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 3];
        else if (dir === 1) idx = [i * 4 + 3, i * 4 + 2, i * 4 + 1, i * 4];
        else if (dir === 2) idx = [i, i + 4, i + 8, i + 12];
        else idx = [i + 12, i + 8, i + 4, i];
        const { out, gained: g } = slideLine(idx.map((k) => grid[k]));
        gained += g;
        idx.forEach((k, j) => {
          grid[k] = out[j];
        });
      }
      if (grid.join(',') === before) return;
      score += gained;
      api.setScore(score);
      addRandom();
      render();
      if (!won && grid.includes(2048)) {
        won = true;
        api.msg('2048 reached! Keep going for a higher score.');
      }
      if (!canMove()) {
        alive = false;
        api.gameOver(score, 'No moves left. Press Restart to play again.');
      }
    }

    const offKeys = onKeys((e) => {
      const k = e.key.toLowerCase();
      const map = { arrowleft: 0, a: 0, arrowright: 1, d: 1, arrowup: 2, w: 2, arrowdown: 3, s: 3 };
      if (k in map) {
        move(map[k]);
        return false;
      }
    });
    let touchStart = null;
    const onTs = (e) => {
      touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    };
    const onTe = (e) => {
      if (!touchStart) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - touchStart.x;
      const dy = t.clientY - touchStart.y;
      touchStart = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 0) : dy > 0 ? 3 : 2);
    };
    boardEl.addEventListener('touchstart', onTs, { passive: true });
    boardEl.addEventListener('touchend', onTe, { passive: true });

    addRandom();
    addRandom();
    render();
    return {
      destroy() {
        alive = false;
        offKeys();
        boardEl.removeEventListener('touchstart', onTs);
        boardEl.removeEventListener('touchend', onTe);
      },
    };
  },
};

/* ---------------- Minesweeper ---------------- */
const mines = {
  id: 'minesweeper',
  name: 'Nova Minesweeper',
  tagline: 'Flag carefully',
  desc: 'Ten by ten field with fourteen mines. Right-click or use Flag mode to mark danger spots.',
  category: 'Puzzle',
  icon: 'flag',
  color1: '#64748b',
  color2: '#ef4444',
  controls: 'Click to reveal \u00b7 right-click to flag \u00b7 Flag mode for touch',
  scoreLabel: 'Score',
  init(stage, api) {
    const N = 10, MINES = 14, TOTAL = N * N;
    const wrap = document.createElement('div');
    wrap.className = 'gdom';
    wrap.innerHTML = `<div class="mine-wrap">
      <div class="mine-bar">
        <span class="pill" id="mine-count">14 mines</span>
        <button class="btn small ghost" id="mine-flag">Flag mode: Off</button>
      </div>
      <div class="mine-grid" style="grid-template-columns:repeat(${N},1fr)"></div>
    </div>`;
    stage.appendChild(wrap);
    const gridEl = wrap.querySelector('.mine-grid');
    const countEl = wrap.querySelector('#mine-count');
    const flagBtn = wrap.querySelector('#mine-flag');
    gridEl.innerHTML = Array.from({ length: TOTAL }, (_, i) => `<button class="mine-cell" data-i="${i}" aria-label="Cell ${i + 1}"></button>`).join('');

    const mine = Array(TOTAL).fill(false);
    const revealed = Array(TOTAL).fill(false);
    const flagged = Array(TOTAL).fill(false);
    let started = false, over = false, revealedCount = 0, flags = 0, flagMode = false, clicks = 0, startTime = 0;

    const neighbours = (i) => {
      const r = Math.floor(i / N), c = i % N, out = [];
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < N && nc >= 0 && nc < N) out.push(nr * N + nc);
      }
      return out;
    };
    const countAt = (i) => neighbours(i).filter((n) => mine[n]).length;

    function placeMines(safe) {
      const blocked = new Set([safe, ...neighbours(safe)]);
      let placed = 0;
      while (placed < MINES) {
        const k = randInt(0, TOTAL - 1);
        if (mine[k] || blocked.has(k)) continue;
        mine[k] = true;
        placed++;
      }
    }
    function updateCount() {
      countEl.textContent = `${MINES - flags} mine${MINES - flags === 1 ? '' : 's'} left`;
    }
    function paint(i) {
      const el = gridEl.children[i];
      if (!el) return;
      el.className = 'mine-cell';
      el.textContent = '';
      if (flagged[i] && !revealed[i]) {
        el.classList.add('flag');
        el.textContent = 'F';
        return;
      }
      if (!revealed[i]) return;
      el.classList.add('revealed');
      if (mine[i]) {
        el.classList.add('mine');
        el.textContent = '*';
      } else {
        const n = countAt(i);
        if (n > 0) {
          el.classList.add('n' + n);
          el.textContent = String(n);
        }
      }
    }
    function boom() {
      over = true;
      for (let i = 0; i < TOTAL; i++) {
        if (mine[i]) revealed[i] = true;
        paint(i);
      }
      api.gameOver(0, 'Boom! You hit a mine. Press Restart to try again.');
    }
    function checkWin() {
      if (revealedCount === TOTAL - MINES) {
        over = true;
        const secs = Math.max(0.1, (Date.now() - startTime) / 1000);
        const final = Math.max(50, Math.round(1000 - secs * 8 - clicks * 4));
        api.gameOver(final, `Board cleared in ${secs.toFixed(1)}s!`);
      }
    }
    function reveal(start) {
      if (over || revealed[start] || flagged[start]) return;
      clicks++;
      if (!started) {
        started = true;
        startTime = Date.now();
        placeMines(start);
      }
      const stack = [start];
      while (stack.length) {
        const k = stack.pop();
        if (revealed[k] || flagged[k]) continue;
        revealed[k] = true;
        revealedCount++;
        paint(k);
        if (mine[k]) {
          boom();
          return;
        }
        if (countAt(k) === 0) {
          for (const n of neighbours(k)) if (!revealed[n] && !flagged[n]) stack.push(n);
        }
      }
      updateCount();
      checkWin();
    }
    function toggleFlag(i) {
      if (over || revealed[i]) return;
      flagged[i] = !flagged[i];
      flags += flagged[i] ? 1 : -1;
      paint(i);
      updateCount();
    }

    const onClick = (e) => {
      const cell = e.target.closest('.mine-cell');
      if (!cell) return;
      const i = Number(cell.dataset.i);
      if (flagMode) toggleFlag(i);
      else reveal(i);
    };
    const onCtx = (e) => {
      e.preventDefault();
      const cell = e.target.closest('.mine-cell');
      if (cell) toggleFlag(Number(cell.dataset.i));
    };
    const onFlagBtn = () => {
      flagMode = !flagMode;
      flagBtn.textContent = 'Flag mode: ' + (flagMode ? 'On' : 'Off');
      flagBtn.classList.toggle('primary', flagMode);
    };
    gridEl.addEventListener('click', onClick);
    gridEl.addEventListener('contextmenu', onCtx);
    flagBtn.addEventListener('click', onFlagBtn);

    api.msg('Find every safe square');
    return {
      destroy() {
        over = true;
        gridEl.removeEventListener('click', onClick);
        gridEl.removeEventListener('contextmenu', onCtx);
        flagBtn.removeEventListener('click', onFlagBtn);
      },
    };
  },
};

/* ---------------- Memory ---------------- */
const memory = {
  id: 'memory',
  name: 'Nova Memory',
  tagline: 'Match every pair',
  desc: 'Flip the cards two at a time and find all eight pairs in as few moves as you can.',
  category: 'Puzzle',
  icon: 'brain',
  color1: '#06b6d4',
  color2: '#6366f1',
  controls: 'Click or tap a card to flip it',
  scoreLabel: 'Score',
  init(stage, api) {
    const SYMBOLS = ['\u2605', '\u25c6', '\u25cf', '\u25b2', '\u25a0', '\u2665', '\u2726', '\u271a'];
    const wrap = document.createElement('div');
    wrap.className = 'gdom';
    wrap.innerHTML = `<div class="mem-wrap"><div class="mem-grid"></div></div>`;
    stage.appendChild(wrap);
    const gridEl = wrap.querySelector('.mem-grid');
    const deck = [];
    SYMBOLS.forEach((sym, id) => {
      deck.push({ id, sym });
      deck.push({ id, sym });
    });
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    gridEl.innerHTML = deck.map((c, i) => `<button class="mem-card" data-i="${i}" aria-label="Card ${i + 1}"><span class="mc-glyph"></span></button>`).join('');
    let first = -1, second = -1, lock = false, matched = 0, moves = 0, over = false, startTime = Date.now();

    function cardEl(i) {
      return gridEl.children[i];
    }
    function show(i) {
      const el = cardEl(i);
      el.classList.add('up');
      el.querySelector('.mc-glyph').textContent = deck[i].sym;
    }
    function hide(i) {
      const el = cardEl(i);
      el.classList.remove('up');
      el.querySelector('.mc-glyph').textContent = '';
    }
    function finishCheck() {
      if (matched === 8) {
        over = true;
        const secs = (Date.now() - startTime) / 1000;
        const final = Math.max(100, Math.round(1000 - moves * 22 - secs * 3));
        api.gameOver(final, `All matched in ${moves} moves!`);
      }
    }
    const onClick = (e) => {
      const card = e.target.closest('.mem-card');
      if (!card || lock || over) return;
      const i = Number(card.dataset.i);
      if (card.classList.contains('up') || card.classList.contains('done')) return;
      show(i);
      if (first < 0) {
        first = i;
        return;
      }
      second = i;
      moves++;
      lock = true;
      if (deck[first].id === deck[second].id) {
        setTimeout(() => {
          cardEl(first).classList.add('done');
          cardEl(second).classList.add('done');
          matched++;
          first = -1;
          second = -1;
          lock = false;
          api.msg(`${matched} of 8 pairs \u00b7 ${moves} moves`);
          finishCheck();
        }, 420);
      } else {
        api.msg(`${matched} of 8 pairs \u00b7 ${moves} moves`);
        setTimeout(() => {
          hide(first);
          hide(second);
          first = -1;
          second = -1;
          lock = false;
        }, 760);
      }
    };
    gridEl.addEventListener('click', onClick);
    api.msg('0 of 8 pairs \u00b7 0 moves');
    return {
      destroy() {
        over = true;
        gridEl.removeEventListener('click', onClick);
      },
    };
  },
};

export const PUZZLE_A = [g2048, mines, memory];
