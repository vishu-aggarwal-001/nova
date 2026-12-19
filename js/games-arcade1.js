/* NOVA games: Snake, Breakout, Nova Blocks, Pong */

import { mkCanvas, clamp, rr, accentColors, onKeys, paintSpace, spaceDots } from './game-utils.js';

/* ---------------- Snake ---------------- */
const snake = {
  id: 'snake',
  name: 'Nova Snake',
  tagline: 'Eat, grow, survive',
  desc: 'Classic snake with a neon glow. Grab the sparks and do not bite your own tail.',
  category: 'Arcade',
  icon: 'bolt',
  color1: '#6d4aff',
  color2: '#22d3ee',
  controls: 'Arrows or WASD to move \u00b7 swipe on touch',
  scoreLabel: 'Score',
  init(stage, api) {
    const S = 440, N = 20, CELL = S / N;
    const canvas = mkCanvas(S, S);
    const ctx = canvas.getContext('2d');
    stage.appendChild(canvas);
    const { accent, accent2 } = accentColors();
    let body = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }];
    let dir = { x: 1, y: 0 }, nextDir = { x: 1, y: 0 };
    let food = null, score = 0, eaten = 0, alive = true, speed = 150, acc = 0, last = 0, raf = 0, started = false;

    function placeFood() {
      let guard = 0;
      do {
        food = { x: Math.floor(Math.random() * N), y: Math.floor(Math.random() * N) };
        guard++;
      } while (guard < 400 && body.some((s) => s.x === food.x && s.y === food.y));
    }
    placeFood();

    function setDir(d) {
      if (!d || (!alive)) return;
      if (!started) {
        started = true;
        api.msg('');
      }
      if (d.x === -dir.x && d.y === -dir.y) return;
      if (d.x === dir.x && d.y === dir.y) return;
      nextDir = d;
    }
    const offKeys = onKeys((e) => {
      const k = e.key.toLowerCase();
      const map = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
      if (map[k]) {
        setDir({ x: map[k][0], y: map[k][1] });
        return false;
      }
    });
    let touch = null;
    const onTs = (e) => {
      touch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    };
    const onTe = (e) => {
      if (!touch) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - touch.x, dy = t.clientY - touch.y;
      touch = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 16) return;
      if (Math.abs(dx) > Math.abs(dy)) setDir({ x: dx > 0 ? 1 : -1, y: 0 });
      else setDir({ x: 0, y: dy > 0 ? 1 : -1 });
    };
    canvas.addEventListener('touchstart', onTs, { passive: true });
    canvas.addEventListener('touchend', onTe, { passive: true });

    function draw() {
      ctx.fillStyle = '#0a0e1c';
      ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = 'rgba(255,255,255,0.035)';
      ctx.lineWidth = 1;
      for (let i = 1; i < N; i++) {
        ctx.beginPath();
        ctx.moveTo(i * CELL, 0);
        ctx.lineTo(i * CELL, S);
        ctx.moveTo(0, i * CELL);
        ctx.lineTo(S, i * CELL);
        ctx.stroke();
      }
      if (food) {
        const fx = food.x * CELL + CELL / 2, fy = food.y * CELL + CELL / 2;
        ctx.shadowColor = accent2;
        ctx.shadowBlur = 18;
        ctx.fillStyle = accent2;
        ctx.beginPath();
        ctx.arc(fx, fy, CELL * 0.32, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      for (let i = body.length - 1; i >= 0; i--) {
        const s = body[i];
        const t = i / Math.max(1, body.length - 1);
        ctx.fillStyle = i === 0 ? accent2 : accent;
        ctx.globalAlpha = 1 - t * 0.45;
        rr(ctx, s.x * CELL + 2, s.y * CELL + 2, CELL - 4, CELL - 4, i === 0 ? 7 : 5);
        ctx.fill();
        if (i === 0) {
          ctx.globalAlpha = 0.95;
          ctx.fillStyle = '#04121a';
          const ex = dir.x * 2.2, ey = dir.y * 2.2;
          ctx.beginPath();
          ctx.arc(s.x * CELL + CELL * 0.36 + ex, s.y * CELL + CELL * 0.4 + ey, 1.7, 0, Math.PI * 2);
          ctx.arc(s.x * CELL + CELL * 0.64 + ex, s.y * CELL + CELL * 0.4 + ey, 1.7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }

    function step() {
      if (!alive) return;
      if (!started) return;
      dir = nextDir;
      const head = { x: body[0].x + dir.x, y: body[0].y + dir.y };
      const hitWall = head.x < 0 || head.y < 0 || head.x >= N || head.y >= N;
      const hitSelf = body.some((s, i) => i < body.length - 1 && s.x === head.x && s.y === head.y);
      if (hitWall || hitSelf) {
        alive = false;
        api.gameOver(score, 'Game over \u2014 press Restart to try again.');
        draw();
        return;
      }
      body.unshift(head);
      if (food && head.x === food.x && head.y === food.y) {
        score += 10;
        eaten++;
        api.setScore(score);
        placeFood();
        speed = Math.max(68, 150 - eaten * 4);
      } else {
        body.pop();
      }
    }

    function frame(t) {
      if (!alive) return;
      if (!last) last = t;
      acc += Math.min(120, t - last);
      last = t;
      while (acc >= speed) {
        acc -= speed;
        step();
        if (!alive) return;
      }
      draw();
      raf = requestAnimationFrame(frame);
    }

    draw();
    api.msg('Press an arrow key to start');
    raf = requestAnimationFrame(frame);
    return {
      destroy() {
        alive = false;
        cancelAnimationFrame(raf);
        offKeys();
        canvas.removeEventListener('touchstart', onTs);
        canvas.removeEventListener('touchend', onTe);
      },
    };
  },
};

/* ---------------- Breakout ---------------- */
const breakout = {
  id: 'breakout',
  name: 'Nova Breakout',
  tagline: 'Smash every brick',
  desc: 'Bounce the orb, clear the wall and keep it off the floor. Three lives per run.',
  category: 'Arcade',
  icon: 'bricks',
  color1: '#f43f5e',
  color2: '#f59e0b',
  controls: 'Mouse, touch or \u2190 \u2192 to move \u00b7 Space or click to launch',
  scoreLabel: 'Score',
  init(stage, api) {
    const W = 500, H = 560;
    const canvas = mkCanvas(W, H);
    const ctx = canvas.getContext('2d');
    stage.appendChild(canvas);
    const { accent, accent2 } = accentColors();
    const paddle = { w: 88, h: 13, x: W / 2 - 44, y: H - 38, speed: 560 };
    const ball = { x: W / 2, y: paddle.y - 12, r: 7, vx: 0, vy: 0, stuck: true };
    const COLS = 7, ROWS = 5, BW = 56, BH = 22, GAP = 8, OX = (W - (COLS * BW + (COLS - 1) * GAP)) / 2, OY = 74;
    const colors = ['#f43f5e', '#fb923c', '#fbbf24', '#34d399', '#22d3ee'];
    let bricks = [];
    let lives = 3, score = 0, alive = true, raf = 0, last = 0, keys = { left: false, right: false };
    function resetBricks() {
      bricks = [];
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) bricks.push({ x: OX + c * (BW + GAP), y: OY + r * (BH + GAP), r, c, alive: true });
    }
    resetBricks();
    function resetBall() {
      ball.stuck = true;
      ball.x = paddle.x + paddle.w / 2;
      ball.y = paddle.y - 12;
      ball.vx = 0;
      ball.vy = 0;
    }
    function launch() {
      if (!alive || !ball.stuck) return;
      ball.stuck = false;
      const ang = (Math.random() * 0.6 - 0.3) + (-Math.PI / 2);
      const sp = 320;
      ball.vx = Math.cos(ang) * sp;
      ball.vy = Math.sin(ang) * sp;
      api.msg('');
    }
    const offKeys = onKeys((e) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') { keys.left = true; return false; }
      if (k === 'arrowright' || k === 'd') { keys.right = true; return false; }
      if (k === ' ' || k === 'spacebar') { launch(); return false; }
    });
    const offUp = (e) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') keys.left = false;
      if (k === 'arrowright' || k === 'd') keys.right = false;
    };
    window.addEventListener('keyup', offUp);
    function pointerX(e) {
      const rect = canvas.getBoundingClientRect();
      const cx = (e.touches ? e.touches[0].clientX : e.clientX);
      return ((cx - rect.left) / rect.width) * W;
    }
    const onMove = (e) => {
      paddle.x = clamp(pointerX(e) - paddle.w / 2, 0, W - paddle.w);
    };
    const onDown = (e) => {
      if (e.cancelable) e.preventDefault();
      if (ball.stuck) launch();
      if (e.touches) onMove(e);
    };
    canvas.addEventListener('mousemove', onMove);
    canvas.addEventListener('mousedown', onDown);
    canvas.addEventListener('touchstart', onDown, { passive: false });
    canvas.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); onMove(e); }, { passive: false });

    function draw() {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#0c1022');
      g.addColorStop(1, '#070a15');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      for (const b of bricks) {
        if (!b.alive) continue;
        ctx.fillStyle = colors[b.r % colors.length];
        ctx.globalAlpha = 0.92;
        rr(ctx, b.x, b.y, BW, BH, 6);
        ctx.fill();
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = '#ffffff';
        rr(ctx, b.x + 3, b.y + 3, BW - 6, 5, 3);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = accent;
      ctx.shadowColor = accent;
      ctx.shadowBlur = 14;
      rr(ctx, paddle.x, paddle.y, paddle.w, paddle.h, 7);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = accent2;
      ctx.shadowColor = accent2;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      // lives
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('Lives: ' + lives, 16, 30);
      ctx.textAlign = 'right';
      ctx.fillText(bricks.filter((b) => b.alive).length + ' bricks left', W - 16, 30);
    }

    function update(dt) {
      if (!alive) return;
      if (keys.left) paddle.x -= paddle.speed * dt;
      if (keys.right) paddle.x += paddle.speed * dt;
      paddle.x = clamp(paddle.x, 0, W - paddle.w);
      if (ball.stuck) {
        ball.x = paddle.x + paddle.w / 2;
        ball.y = paddle.y - 12;
        return;
      }
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      if (ball.x < ball.r) { ball.x = ball.r; ball.vx = Math.abs(ball.vx); }
      if (ball.x > W - ball.r) { ball.x = W - ball.r; ball.vx = -Math.abs(ball.vx); }
      if (ball.y < ball.r) { ball.y = ball.r; ball.vy = Math.abs(ball.vy); }
      // paddle
      if (ball.vy > 0 && ball.y + ball.r >= paddle.y && ball.y - ball.r <= paddle.y + paddle.h && ball.x >= paddle.x - 4 && ball.x <= paddle.x + paddle.w + 4) {
        const hit = clamp((ball.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2), -1, 1);
        const sp = Math.min(620, Math.hypot(ball.vx, ball.vy) * 1.035);
        const ang = hit * 1.02;
        ball.vx = Math.sin(ang) * sp;
        ball.vy = -Math.cos(ang) * sp;
        ball.y = paddle.y - ball.r - 0.5;
      }
      // bricks
      for (const b of bricks) {
        if (!b.alive) continue;
        if (ball.x + ball.r > b.x && ball.x - ball.r < b.x + BW && ball.y + ball.r > b.y && ball.y - ball.r < b.y + BH) {
          b.alive = false;
          score += 10;
          api.setScore(score);
          const overlapX = Math.min(ball.x + ball.r - b.x, b.x + BW - (ball.x - ball.r));
          const overlapY = Math.min(ball.y + ball.r - b.y, b.y + BH - (ball.y - ball.r));
          if (overlapX < overlapY) ball.vx = -ball.vx;
          else ball.vy = -ball.vy;
          break;
        }
      }
      if (ball.y - ball.r > H) {
        lives--;
        if (lives <= 0) {
          alive = false;
          api.gameOver(score, 'Game over \u2014 the orb got past you.');
          return;
        }
        resetBall();
        api.msg(lives + (lives === 1 ? ' life left \u2014 press Space to launch' : ' lives left \u2014 press Space to launch'));
      }
      if (bricks.every((b) => !b.alive)) {
        alive = false;
        api.gameOver(score + 50, 'Wall cleared! Bonus +50.');
      }
    }

    function frame(t) {
      if (!alive) { draw(); return; }
      if (!last) last = t;
      const dt = Math.min(0.033, (t - last) / 1000);
      last = t;
      update(dt);
      draw();
      if (alive) raf = requestAnimationFrame(frame);
    }

    api.msg('Press Space or click to launch');
    draw();
    raf = requestAnimationFrame(frame);
    return {
      destroy() {
        alive = false;
        cancelAnimationFrame(raf);
        offKeys();
        window.removeEventListener('keyup', offUp);
        canvas.removeEventListener('mousemove', onMove);
        canvas.removeEventListener('mousedown', onDown);
        canvas.removeEventListener('touchstart', onDown);
      },
    };
  },
};

/* ---------------- Nova Blocks (Tetris) ---------------- */
const blocks = {
  id: 'blocks',
  name: 'Nova Blocks',
  tagline: 'Stack, clear, repeat',
  desc: 'Falling blocks with a next preview. Clear lines to level up and speed up.',
  category: 'Puzzle',
  icon: 'grid',
  color1: '#7c5cff',
  color2: '#d946ef',
  controls: '\u2190 \u2192 move \u00b7 \u2191 rotate \u00b7 \u2193 soft drop \u00b7 Space hard drop',
  scoreLabel: 'Score',
  init(stage, api) {
    const CELL = 28, COLS = 10, ROWS = 20, W = COLS * CELL + 84, H = ROWS * CELL;
    const canvas = mkCanvas(W, H);
    const ctx = canvas.getContext('2d');
    stage.appendChild(canvas);
    const SHAPES = [
      { c: '#22d3ee', m: [[1, 1, 1, 1]] },
      { c: '#fbbf24', m: [[1, 1], [1, 1]] },
      { c: '#a78bfa', m: [[0, 1, 0], [1, 1, 1]] },
      { c: '#34d399', m: [[0, 1, 1], [1, 1, 0]] },
      { c: '#fb7185', m: [[1, 1, 0], [0, 1, 1]] },
      { c: '#60a5fa', m: [[1, 0, 0], [1, 1, 1]] },
      { c: '#f472b6', m: [[0, 0, 1], [1, 1, 1]] },
    ];
    let board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    let bag = [], cur = null, next = null, score = 0, lines = 0, alive = true, dropAcc = 0, dropEvery = 720, raf = 0, last = 0, paused = false;

    function shuffled() {
      const a = SHAPES.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    }
    function nextPiece() {
      if (!bag.length) bag = shuffled();
      const s = bag.pop();
      return { m: s.m.map((r) => r.slice()), c: s.c, x: Math.floor((COLS - s.m[0].length) / 2), y: 0 };
    }
    function collide(piece, ox = 0, oy = 0, m = piece.m) {
      for (let r = 0; r < m.length; r++) for (let c = 0; c < m[r].length; c++) {
        if (!m[r][c]) continue;
        const x = piece.x + c + ox, y = piece.y + r + oy;
        if (x < 0 || x >= COLS || y >= ROWS) return true;
        if (y >= 0 && board[y][x]) return true;
      }
      return false;
    }
    function rotate(m) {
      return m[0].map((_, i) => m.map((r) => r[i]).reverse());
    }
    function spawn() {
      cur = next || nextPiece();
      next = nextPiece();
      cur.x = Math.floor((COLS - cur.m[0].length) / 2);
      cur.y = -1;
      if (collide(cur, 0, 1) && collide(cur)) {
        alive = false;
        api.gameOver(score, 'Game over \u2014 the stack reached the top.');
      }
    }
    function lock() {
      for (let r = 0; r < cur.m.length; r++) for (let c = 0; c < cur.m[r].length; c++) {
        if (cur.m[r][c]) {
          const y = cur.y + r, x = cur.x + c;
          if (y >= 0) board[y][x] = cur.c;
        }
      }
      let cleared = 0;
      for (let r = ROWS - 1; r >= 0; r--) {
        if (board[r].every((v) => v)) {
          board.splice(r, 1);
          board.unshift(Array(COLS).fill(null));
          cleared++;
          r++;
        }
      }
      if (cleared) {
        lines += cleared;
        score += [0, 100, 300, 500, 800][cleared];
        api.setScore(score);
        dropEvery = Math.max(120, 720 - Math.floor(lines / 4) * 70);
      }
      spawn();
    }
    function move(dx) {
      if (!alive || !cur || paused) return;
      if (!collide(cur, dx, 0)) cur.x += dx;
    }
    function softDrop() {
      if (!alive || !cur || paused) return;
      if (!collide(cur, 0, 1)) { cur.y++; score += 1; api.setScore(score); }
      else lock();
      dropAcc = 0;
    }
    function hardDrop() {
      if (!alive || !cur || paused) return;
      let d = 0;
      while (!collide(cur, 0, 1)) { cur.y++; d++; }
      score += d * 2;
      api.setScore(score);
      lock();
      dropAcc = 0;
    }
    function tryRotate() {
      if (!alive || !cur || paused) return;
      const m = rotate(cur.m);
      for (const kick of [0, -1, 1, -2, 2]) {
        if (!collide(cur, kick, 0, m)) {
          cur.m = m;
          cur.x += kick;
          return;
        }
      }
    }
    const offKeys = onKeys((e) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') { move(-1); return false; }
      if (k === 'arrowright' || k === 'd') { move(1); return false; }
      if (k === 'arrowdown' || k === 's') { softDrop(); return false; }
      if (k === 'arrowup' || k === 'w' || k === 'x') { tryRotate(); return false; }
      if (k === ' ') { hardDrop(); return false; }
      if (k === 'p') { paused = !paused; api.msg(paused ? 'Paused \u2014 press P to continue' : ''); }
    });

    function cell(x, y, color, size = CELL) {
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.92;
      rr(ctx, x + 1, y + 1, size - 2, size - 2, 5);
      ctx.fill();
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#ffffff';
      rr(ctx, x + 4, y + 4, size - 8, 5, 2.5);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    function draw() {
      ctx.fillStyle = '#0a0e1c';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(255,255,255,0.045)';
      for (let r = 0; r <= ROWS; r++) { ctx.beginPath(); ctx.moveTo(0, r * CELL); ctx.lineTo(COLS * CELL, r * CELL); ctx.stroke(); }
      for (let c = 0; c <= COLS; c++) { ctx.beginPath(); ctx.moveTo(c * CELL, 0); ctx.lineTo(c * CELL, H); ctx.stroke(); }
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (board[r][c]) cell(c * CELL, r * CELL, board[r][c]);
      if (cur) for (let r = 0; r < cur.m.length; r++) for (let c = 0; c < cur.m[r].length; c++) if (cur.m[r][c] && cur.y + r >= 0) cell((cur.x + c) * CELL, (cur.y + r) * CELL, cur.c);
      // side panel
      ctx.fillStyle = '#0d1224';
      ctx.fillRect(COLS * CELL + 1, 0, 84, H);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('NEXT', COLS * CELL + 42, 30);
      if (next) {
        const sz = 15;
        const mw = next.m[0].length * sz, mh = next.m.length * sz;
        const ox = COLS * CELL + 42 - mw / 2, oy = 48;
        for (let r = 0; r < next.m.length; r++) for (let c = 0; c < next.m[r].length; c++) if (next.m[r][c]) cell(ox + c * sz, oy + r * sz, next.c, sz);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillText('LINES', COLS * CELL + 42, 170);
      ctx.fillStyle = '#eef1fb';
      ctx.font = '800 20px system-ui, sans-serif';
      ctx.fillText(String(lines), COLS * CELL + 42, 198);
      if (paused) {
        ctx.fillStyle = 'rgba(5,7,15,0.72)';
        ctx.fillRect(0, 0, COLS * CELL, H);
        ctx.fillStyle = '#fff';
        ctx.font = '800 22px system-ui, sans-serif';
        ctx.fillText('PAUSED', (COLS * CELL) / 2, H / 2);
      }
    }

    function frame(t) {
      if (!alive) return;
      if (!last) last = t;
      const dt = Math.min(100, t - last);
      last = t;
      if (!paused) {
        dropAcc += dt;
        while (dropAcc >= dropEvery) {
          dropAcc -= dropEvery;
          if (cur && !collide(cur, 0, 1)) cur.y++;
          else if (cur) lock();
          if (!alive) { draw(); return; }
        }
      }
      draw();
      raf = requestAnimationFrame(frame);
    }

    spawn();
    draw();
    raf = requestAnimationFrame(frame);
    return {
      destroy() {
        alive = false;
        cancelAnimationFrame(raf);
        offKeys();
      },
    };
  },
};

/* ---------------- Pong ---------------- */
const pong = {
  id: 'pong',
  name: 'Nova Pong',
  tagline: 'First to seven',
  desc: 'The arcade classic against a quick AI paddle. The ball speeds up with every hit.',
  category: 'Arcade',
  icon: 'target',
  color1: '#10b981',
  color2: '#22d3ee',
  controls: 'Mouse, touch or \u2191 \u2193 (W / S) to move',
  scoreLabel: 'Points',
  init(stage, api) {
    const W = 660, H = 400, PH = 84, PW = 12, WIN = 7;
    const canvas = mkCanvas(W, H);
    const ctx = canvas.getContext('2d');
    stage.appendChild(canvas);
    const { accent, accent2 } = accentColors();
    const player = { x: 24, y: H / 2 - PH / 2, score: 0 };
    const ai = { x: W - 24 - PW, y: H / 2 - PH / 2, score: 0 };
    const ball = { x: W / 2, y: H / 2, r: 8, vx: 0, vy: 0, serve: 0.9 };
    let alive = true, raf = 0, last = 0, keys = { up: false, down: false };
    const dots = spaceDots(W, H, 46);

    function serve(dir) {
      ball.x = W / 2;
      ball.y = H / 2;
      ball.vx = 0;
      ball.vy = 0;
      ball.serve = 0.85;
      ball.dir = dir;
    }
    serve(Math.random() < 0.5 ? -1 : 1);

    const offKeys = onKeys((e) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowup' || k === 'w') { keys.up = true; return false; }
      if (k === 'arrowdown' || k === 's') { keys.down = true; return false; }
    });
    const offUp = (e) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowup' || k === 'w') keys.up = false;
      if (k === 'arrowdown' || k === 's') keys.down = false;
    };
    window.addEventListener('keyup', offUp);
    const onMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      const cy = (e.touches ? e.touches[0].clientY : e.clientY);
      const y = ((cy - rect.top) / rect.height) * H;
      player.y = clamp(y - PH / 2, 0, H - PH);
    };
    canvas.addEventListener('mousemove', onMove);
    canvas.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); onMove(e); }, { passive: false });

    function resetPoint(who) {
      if (who === 'player') { player.score++; api.setScore(player.score); }
      else ai.score++;
      if (player.score >= WIN) {
        alive = false;
        api.gameOver(player.score, 'You win! ' + player.score + ' \u2013 ' + ai.score);
        return;
      }
      if (ai.score >= WIN) {
        alive = false;
        api.gameOver(player.score, 'NOVA wins ' + ai.score + ' \u2013 ' + player.score + '. Press Restart for a rematch.');
        return;
      }
      serve(who === 'player' ? 1 : -1);
    }

    function update(dt) {
      if (keys.up) player.y -= 420 * dt;
      if (keys.down) player.y += 420 * dt;
      player.y = clamp(player.y, 0, H - PH);
      // AI paddle
      const aiTarget = ball.y - PH / 2 + (Math.random() - 0.5) * 26;
      const aiSpeed = 300;
      if (ball.vx > 0) {
        if (ai.y + PH / 2 < aiTarget + 6) ai.y += aiSpeed * dt;
        else if (ai.y + PH / 2 > aiTarget - 6) ai.y -= aiSpeed * dt;
      } else {
        const home = H / 2 - PH / 2;
        if (Math.abs(ai.y - home) > 6) ai.y += Math.sign(home - ai.y) * 140 * dt;
      }
      ai.y = clamp(ai.y, 0, H - PH);
      if (ball.serve > 0) {
        ball.serve -= dt;
        if (ball.serve <= 0) {
          ball.vx = 300 * ball.dir;
          ball.vy = (Math.random() * 2 - 1) * 150;
        }
        return;
      }
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      if (ball.y < ball.r) { ball.y = ball.r; ball.vy = Math.abs(ball.vy); }
      if (ball.y > H - ball.r) { ball.y = H - ball.r; ball.vy = -Math.abs(ball.vy); }
      // paddles
      const hitPaddle = (p, isLeft) => {
        const nearX = isLeft ? ball.x - ball.r <= p.x + PW && ball.x + ball.r >= p.x : ball.x + ball.r >= p.x && ball.x - ball.r <= p.x + PW;
        return nearX && ball.y + ball.r >= p.y && ball.y - ball.r <= p.y + PH;
      };
      if (ball.vx < 0 && hitPaddle(player, true)) {
        const rel = clamp((ball.y - (player.y + PH / 2)) / (PH / 2), -1, 1);
        const sp = Math.min(700, Math.abs(ball.vx) * 1.06 + 12);
        const ang = rel * 0.9;
        ball.vx = Math.cos(ang) * sp;
        ball.vy = Math.sin(ang) * sp;
        ball.x = player.x + PW + ball.r + 0.5;
      }
      if (ball.vx > 0 && hitPaddle(ai, false)) {
        const rel = clamp((ball.y - (ai.y + PH / 2)) / (PH / 2), -1, 1);
        const sp = Math.min(700, Math.abs(ball.vx) * 1.06 + 12);
        const ang = rel * 0.9;
        ball.vx = -Math.cos(ang) * sp;
        ball.vy = Math.sin(ang) * sp;
        ball.x = ai.x - ball.r - 0.5;
      }
      if (ball.x < -20) resetPoint('ai');
      else if (ball.x > W + 20) resetPoint('player');
    }

    function draw() {
      paintSpace(ctx, W, H, dots);
      // centre line
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.setLineDash([8, 10]);
      ctx.beginPath();
      ctx.moveTo(W / 2, 14);
      ctx.lineTo(W / 2, H - 14);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '800 42px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillText(String(player.score), W / 2 - 70, 62);
      ctx.fillText(String(ai.score), W / 2 + 70, 62);
      ctx.fillStyle = accent;
      ctx.shadowColor = accent;
      ctx.shadowBlur = 16;
      rr(ctx, player.x, player.y, PW, PH, 6);
      ctx.fill();
      ctx.fillStyle = '#fb7185';
      ctx.shadowColor = '#fb7185';
      rr(ctx, ai.x, ai.y, PW, PH, 6);
      ctx.fill();
      ctx.fillStyle = accent2;
      ctx.shadowColor = accent2;
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    function frame(t) {
      if (!alive) { draw(); return; }
      if (!last) last = t;
      const dt = Math.min(0.033, (t - last) / 1000);
      last = t;
      update(dt);
      draw();
      if (alive) raf = requestAnimationFrame(frame);
    }

    api.msg('First to 7 points wins');
    draw();
    raf = requestAnimationFrame(frame);
    return {
      destroy() {
        alive = false;
        cancelAnimationFrame(raf);
        offKeys();
        window.removeEventListener('keyup', offUp);
        canvas.removeEventListener('mousemove', onMove);
      },
    };
  },
};

export const ARCADE_A = [snake, breakout, blocks, pong];
