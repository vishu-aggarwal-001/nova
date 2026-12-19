/* NOVA games: Connect Four, Tic-Tac-Toe */

import { randInt } from './game-utils.js';

/* ---------------- Connect Four ---------------- */
const connect4 = {
  id: 'connect4',
  name: 'Nova Connect 4',
  tagline: 'Four in a row',
  desc: 'Drop discs against NOVA\u2019s AI. Line up four of your colour before it blocks you.',
  category: 'Board',
  icon: 'target',
  color1: '#ef4444',
  color2: '#f59e0b',
  controls: 'Click or tap a column to drop your disc',
  scoreLabel: 'Score',
  init(stage, api) {
    const ROWS = 6, COLS = 7;
    const wrap = document.createElement('div');
    wrap.className = 'gdom';
    wrap.innerHTML = `<div class="c4-wrap"><div class="c4-board">${Array.from({ length: COLS }, (_, c) =>
      `<button class="c4-col" data-col="${c}" aria-label="Drop in column ${c + 1}">${Array.from({ length: ROWS }, (_, r) => `<span class="c4-cell" data-r="${r}" data-c="${c}"></span>`).join('')}</button>`
    ).join('')}</div></div>`;
    stage.appendChild(wrap);
    const boardEl = wrap.querySelector('.c4-board');
    const board = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
    const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];
    let over = false, busy = false, timers = [];

    function render(win = []) {
      const winSet = new Set(win.map(([r, c]) => r + ',' + c));
      boardEl.querySelectorAll('.c4-cell').forEach((cell) => {
        const r = Number(cell.dataset.r), c = Number(cell.dataset.c);
        const v = board[r][c];
        cell.className = 'c4-cell' + (v === 1 ? ' p1' : v === 2 ? ' p2' : '') + (winSet.has(r + ',' + c) ? ' win' : '');
      });
    }
    function nextRow(col) {
      for (let r = ROWS - 1; r >= 0; r--) if (board[r][col] === 0) return r;
      return -1;
    }
    function drop(col, player) {
      const r = nextRow(col);
      if (r < 0) return -1;
      board[r][col] = player;
      return r;
    }
    function findWin(player) {
      for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++) {
          if (board[r][c] !== player) continue;
          for (const [dr, dc] of DIRS) {
            const cells = [];
            let ok = true;
            for (let k = 0; k < 4; k++) {
              const nr = r + dr * k, nc = c + dc * k;
              if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || board[nr][nc] !== player) {
                ok = false;
                break;
              }
              cells.push([nr, nc]);
            }
            if (ok) return cells;
          }
        }
      return null;
    }
    function isFull() {
      for (let c = 0; c < COLS; c++) if (board[0][c] === 0) return false;
      return true;
    }
    function windows() {
      const out = [];
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) for (const [dr, dc] of DIRS) {
        const line = [];
        let ok = true;
        for (let k = 0; k < 4; k++) {
          const nr = r + dr * k, nc = c + dc * k;
          if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) { ok = false; break; }
          line.push([nr, nc]);
        }
        if (ok) out.push(line);
      }
      return out;
    }
    const WINDOWS = windows();
    function evaluate(me) {
      const opp = me === 2 ? 1 : 2;
      let score = 0;
      for (const line of WINDOWS) {
        let a = 0, b = 0;
        for (const [r, c] of line) {
          if (board[r][c] === me) a++;
          else if (board[r][c] === opp) b++;
        }
        if (a && b) continue;
        if (a === 3) score += 12;
        else if (a === 2) score += 3;
        if (b === 3) score -= 16;
        else if (b === 2) score -= 3;
      }
      return score;
    }
    function bestMove() {
      const cols = [];
      for (let c = 0; c < COLS; c++) if (nextRow(c) >= 0) cols.push(c);
      let best = cols[0], bestScore = -Infinity;
      for (const c of cols) {
        const r = nextRow(c);
        board[r][c] = 2;
        let sc;
        if (findWin(2)) sc = 100000;
        else {
          board[r][c] = 1;
          sc = findWin(1) ? -50000 : evaluate(2);
          board[r][c] = 2;
        }
        board[r][c] = 0;
        sc += (3 - Math.abs(3 - c)) * 3 + Math.random();
        if (sc > bestScore) {
          bestScore = sc;
          best = c;
        }
      }
      return best;
    }
    function aiTurn() {
      if (over) return;
      const c = bestMove();
      const r = drop(c, 2);
      if (r < 0) {
        busy = false;
        return;
      }
      const win = findWin(2);
      render(win || []);
      if (win) {
        over = true;
        api.gameOver(0, 'NOVA wins this round. Press Restart for a rematch.');
        return;
      }
      if (isFull()) {
        over = true;
        api.gameOver(50, 'Draw game \u2014 the board is full.');
        return;
      }
      busy = false;
      api.msg('Your turn \u2014 pick a column');
    }

    const onClick = (e) => {
      const colEl = e.target.closest('.c4-col');
      if (!colEl || over || busy) return;
      const col = Number(colEl.dataset.col);
      const r = drop(col, 1);
      if (r < 0) return;
      const win = findWin(1);
      render(win || []);
      if (win) {
        over = true;
        api.gameOver(100, 'You win! Four in a row.');
        return;
      }
      if (isFull()) {
        over = true;
        api.gameOver(50, 'Draw game \u2014 the board is full.');
        return;
      }
      busy = true;
      api.msg('NOVA is thinking\u2026');
      timers.push(setTimeout(aiTurn, 340));
    };
    boardEl.addEventListener('click', onClick);
    api.msg('Your turn \u2014 pick a column');
    return {
      destroy() {
        over = true;
        timers.forEach(clearTimeout);
        boardEl.removeEventListener('click', onClick);
      },
    };
  },
};

/* ---------------- Tic-Tac-Toe ---------------- */
const ttt = {
  id: 'tictactoe',
  name: 'Nova Tic-Tac-Toe',
  tagline: 'Three in a row',
  desc: 'Take on NOVA in the oldest board game in the book. NOVA is sharp, but not perfect.',
  category: 'Board',
  icon: 'grid',
  color1: '#8b5cf6',
  color2: '#22d3ee',
  controls: 'Click or tap an empty square',
  scoreLabel: 'Score',
  init(stage, api) {
    const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
    const wrap = document.createElement('div');
    wrap.className = 'gdom';
    wrap.innerHTML = `<div class="ttt-wrap"><div class="ttt-board">${Array.from({ length: 9 }, (_, i) => `<button class="ttt-cell" data-i="${i}" aria-label="Square ${i + 1}"></button>`).join('')}</div></div>`;
    stage.appendChild(wrap);
    const boardEl = wrap.querySelector('.ttt-board');
    const board = Array(9).fill('');
    let over = false, busy = false, timers = [];

    function winner(b) {
      for (const line of LINES) {
        const [a, c, d] = line;
        if (b[a] && b[a] === b[c] && b[a] === b[d]) return { who: b[a], line };
      }
      return b.every((v) => v) ? { who: 'draw', line: [] } : null;
    }
    function render(line = []) {
      boardEl.querySelectorAll('.ttt-cell').forEach((cell) => {
        const i = Number(cell.dataset.i);
        cell.textContent = board[i];
        cell.className = 'ttt-cell' + (board[i] ? ' ' + board[i].toLowerCase() : '') + (line.includes(i) ? ' win' : '');
      });
    }
    function minimax(b, player) {
      const res = winner(b);
      if (res) {
        if (res.who === 'O') return { score: 10, index: -1 };
        if (res.who === 'X') return { score: -10, index: -1 };
        return { score: 0, index: -1 };
      }
      let bestScore = player === 'O' ? -Infinity : Infinity;
      let bestIndex = -1;
      for (let i = 0; i < 9; i++) {
        if (b[i]) continue;
        b[i] = player;
        const { score } = minimax(b, player === 'O' ? 'X' : 'O');
        b[i] = '';
        if (player === 'O' ? score > bestScore : score < bestScore) {
          bestScore = score;
          bestIndex = i;
        }
      }
      return { score: bestScore, index: bestIndex };
    }
    function finish(res) {
      over = true;
      render(res.line || []);
      if (res.who === 'X') api.gameOver(100, 'You win! Three in a row.');
      else if (res.who === 'O') api.gameOver(0, 'NOVA wins this one. Press Restart for a rematch.');
      else api.gameOver(40, 'Draw game \u2014 well played.');
    }
    function aiTurn() {
      if (over) return;
      const empty = [];
      for (let i = 0; i < 9; i++) if (!board[i]) empty.push(i);
      if (!empty.length) return;
      let pick;
      if (Math.random() < 0.15) pick = empty[randInt(0, empty.length - 1)];
      else pick = minimax(board.slice(), 'O').index;
      if (pick < 0 || board[pick]) pick = empty[0];
      board[pick] = 'O';
      const res = winner(board);
      if (res) {
        finish(res);
        return;
      }
      busy = false;
      render();
      api.msg('Your turn');
    }

    const onClick = (e) => {
      const cell = e.target.closest('.ttt-cell');
      if (!cell || over || busy) return;
      const i = Number(cell.dataset.i);
      if (board[i]) return;
      board[i] = 'X';
      const res = winner(board);
      if (res) {
        finish(res);
        return;
      }
      busy = true;
      render();
      api.msg('NOVA is thinking\u2026');
      timers.push(setTimeout(aiTurn, 260));
    };
    boardEl.addEventListener('click', onClick);
    api.msg('Your turn \u2014 you are X');
    return {
      destroy() {
        over = true;
        timers.forEach(clearTimeout);
        boardEl.removeEventListener('click', onClick);
      },
    };
  },
};

export const PUZZLE_B = [connect4, ttt];
