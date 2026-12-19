/* NOVA games: Star Defender, Sky Jumper, Rocket Runner */

import { mkCanvas, clamp, rand, randInt, rr, accentColors, onKeys, paintSpace, spaceDots } from './game-utils.js';

/* ---------------- Star Defender ---------------- */
const defender = {
  id: 'defender',
  name: 'Star Defender',
  tagline: 'Hold the line',
  desc: 'Enemy waves march down from the stars. Dodge their fire, clear a wave to score a bonus.',
  category: 'Action',
  icon: 'rocket',
  color1: '#3b82f6',
  color2: '#8b5cf6',
  controls: '\u2190 \u2192 or A / D to move \u00b7 Space to fire',
  scoreLabel: 'Score',
  init(stage, api) {
    const W = 480, H = 560;
    const canvas = mkCanvas(W, H);
    const ctx = canvas.getContext('2d');
    stage.appendChild(canvas);
    const { accent, accent2 } = accentColors();
    const dots = spaceDots(W, H, 60);
    const COLS = 7, ROWS = 4, EW = 32, EH = 22, GAPX = 16, GAPY = 14;
    const player = { x: W / 2 - 20, y: H - 52, w: 40, h: 16, cd: 0 };
    const keys = { left: false, right: false, fire: false };
    let bullets = [], bombs = [], enemies = [], enemyDir = 1, stepT = 0, stepEvery = 560, lives = 3, wave = 1, score = 0, invuln = 0, alive = true, raf = 0, last = 0;

    function makeWave() {
      enemies = [];
      for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++)
          enemies.push({
            x: (W - (COLS * EW + (COLS - 1) * GAPX)) / 2 + c * (EW + GAPX),
            y: 48 + r * (EH + GAPY),
            row: r,
            alive: true,
            hue: ['#22d3ee', '#a78bfa', '#fb7185', '#fbbf24'][r % 4],
          });
      enemyDir = 1;
      stepEvery = Math.max(230, 600 - wave * 45);
      bombs = [];
    }
    makeWave();

    const offKeys = onKeys((e) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') { keys.left = true; return false; }
      if (k === 'arrowright' || k === 'd') { keys.right = true; return false; }
      if (k === ' ' || k === 'arrowup' || k === 'w') { keys.fire = true; return false; }
    });
    const offUp = (e) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') keys.left = false;
      if (k === 'arrowright' || k === 'd') keys.right = false;
      if (k === ' ' || k === 'arrowup' || k === 'w') keys.fire = false;
    };
    window.addEventListener('keyup', offUp);

    const aliveEnemies = () => enemies.filter((e) => e.alive);

    function stepEnemies() {
      const list = aliveEnemies();
      if (!list.length) return;
      let edge = false;
      for (const e of list) {
        e.x += enemyDir * 11;
        if (e.x < 8 || e.x + EW > W - 8) edge = true;
      }
      if (edge) {
        enemyDir *= -1;
        for (const e of list) e.y += 18;
      }
      // enemy fire
      const chance = 0.24 + wave * 0.05;
      if (Math.random() < chance) {
        const shooter = list[randInt(0, list.length - 1)];
        bombs.push({ x: shooter.x + EW / 2, y: shooter.y + EH });
      }
      if (list.some((e) => e.y + EH >= player.y - 6)) {
        alive = false;
        api.gameOver(score, 'The wave broke through. Press Restart to defend again.');
      }
    }

    function update(dt) {
      if (keys.left) player.x -= 310 * dt;
      if (keys.right) player.x += 310 * dt;
      player.x = clamp(player.x, 8, W - 8 - player.w);
      player.cd -= dt;
      if (keys.fire && player.cd <= 0) {
        bullets.push({ x: player.x + player.w / 2, y: player.y - 4 });
        player.cd = 0.27;
      }
      if (invuln > 0) invuln -= dt;
      bullets.forEach((b) => { b.y -= 560 * dt; });
      bullets = bullets.filter((b) => b.y > -10);
      bombs.forEach((b) => { b.y += 200 * dt; });
      bombs = bombs.filter((b) => b.y < H + 10);
      stepT += dt * 1000;
      if (stepT >= stepEvery) {
        stepT -= stepEvery;
        stepEnemies();
      }
      if (!alive) return;
      // bullet hits
      for (const b of bullets) {
        for (const e of enemies) {
          if (!e.alive) continue;
          if (b.x > e.x && b.x < e.x + EW && b.y > e.y && b.y < e.y + EH) {
            e.alive = false;
            b.dead = true;
            score += 10 + (ROWS - 1 - e.row) * 5;
            api.setScore(score);
            break;
          }
        }
      }
      bullets = bullets.filter((b) => !b.dead);
      // bomb hits
      if (invuln <= 0) {
        for (const b of bombs) {
          if (b.x > player.x && b.x < player.x + player.w && b.y > player.y && b.y < player.y + player.h + 6) {
            b.dead = true;
            lives--;
            invuln = 1.6;
            if (lives <= 0) {
              alive = false;
              api.gameOver(score, 'Ship destroyed. Press Restart to try again.');
              return;
            }
            api.msg(lives + (lives === 1 ? ' ship left' : ' ships left'));
            break;
          }
        }
        bombs = bombs.filter((b) => !b.dead);
      }
      if (!aliveEnemies().length) {
        wave++;
        score += 60;
        api.setScore(score);
        api.msg('Wave ' + wave + ' \u2014 bonus +60');
        makeWave();
      }
    }

    function draw() {
      paintSpace(ctx, W, H, dots);
      // enemies
      for (const e of enemies) {
        if (!e.alive) continue;
        ctx.fillStyle = e.hue;
        ctx.shadowColor = e.hue;
        ctx.shadowBlur = 10;
        rr(ctx, e.x, e.y, EW, EH, 7);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#06101a';
        ctx.beginPath();
        ctx.arc(e.x + EW * 0.32, e.y + EH * 0.45, 3.2, 0, Math.PI * 2);
        ctx.arc(e.x + EW * 0.68, e.y + EH * 0.45, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.fillRect(e.x + 8, e.y + EH - 5, EW - 16, 2);
      }
      // bullets
      ctx.fillStyle = accent2;
      ctx.shadowColor = accent2;
      ctx.shadowBlur = 10;
      for (const b of bullets) {
        rr(ctx, b.x - 2, b.y - 9, 4, 12, 2);
        ctx.fill();
      }
      // bombs
      ctx.fillStyle = '#fb7185';
      ctx.shadowColor = '#fb7185';
      for (const b of bombs) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      // player
      if (invuln <= 0 || Math.floor(invuln * 10) % 2 === 0) {
        ctx.fillStyle = accent;
        ctx.shadowColor = accent;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.moveTo(player.x + player.w / 2, player.y - 4);
        ctx.lineTo(player.x + player.w, player.y + player.h);
        ctx.lineTo(player.x + player.w * 0.68, player.y + player.h);
        ctx.lineTo(player.x + player.w * 0.5, player.y + player.h - 5);
        ctx.lineTo(player.x + player.w * 0.32, player.y + player.h);
        ctx.lineTo(player.x, player.y + player.h);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(player.x + player.w / 2, player.y + 6, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('Ships: ' + lives, 14, 26);
      ctx.textAlign = 'right';
      ctx.fillText('Wave ' + wave, W - 14, 26);
    }

    function frame(t) {
      if (!last) last = t;
      const dt = Math.min(0.033, (t - last) / 1000);
      last = t;
      if (alive) update(dt);
      draw();
      if (alive) raf = requestAnimationFrame(frame);
    }

    api.msg('Wave 1 \u2014 good luck');
    draw();
    raf = requestAnimationFrame(frame);
    return {
      destroy() {
        alive = false;
        cancelAnimationFrame(raf);
        offKeys();
        window.removeEventListener('keyup', offUp);
      },
    };
  },
};

/* ---------------- Sky Jumper ---------------- */
const jumper = {
  id: 'jumper',
  name: 'Sky Jumper',
  tagline: 'Climb forever',
  desc: 'Bounce from platform to platform as high as you can. Some platforms move, some crumble.',
  category: 'Arcade',
  icon: 'arrowRight',
  color1: '#10b981',
  color2: '#84cc16',
  controls: '\u2190 \u2192 or A / D to steer \u00b7 drag on touch',
  scoreLabel: 'Score',
  init(stage, api) {
    const W = 400, H = 620, GRAV = 1500, JUMP = -660;
    const canvas = mkCanvas(W, H);
    const ctx = canvas.getContext('2d');
    stage.appendChild(canvas);
    const { accent, accent2 } = accentColors();
    const dots = spaceDots(W, H, 40);
    const baseY = 580;
    const player = { x: W / 2, y: baseY - 18, w: 36, h: 36, vx: 0, vy: 0 };
    let platforms = [{ x: W / 2 - 64, y: baseY, w: 128, h: 14, type: 'normal' }];
    let camera = 0, highest = baseY, score = 0, alive = true, raf = 0, last = 0, keys = { left: false, right: false }, touchTx = null;

    function addPlatform(y) {
      const w = randInt(60, 88);
      const x = rand(8, W - 8 - w);
      const r = Math.random();
      const type = r < 0.13 ? 'break' : r < 0.36 ? 'moving' : 'normal';
      const p = { x, y, w, h: 12, type, phase: Math.random() * 6.28, amp: rand(24, 56), speed: rand(0.9, 1.9) };
      p.minX = Math.max(6, x - p.amp);
      p.maxX = Math.min(W - 6 - w, x + p.amp);
      platforms.push(p);
    }
    function extendUp() {
      let top = Math.min(...platforms.map((p) => p.y));
      while (top > camera - 140) {
        top -= rand(66, 116);
        addPlatform(top);
      }
    }
    extendUp();

    const offKeys = onKeys((e) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') { keys.left = true; return false; }
      if (k === 'arrowright' || k === 'd') { keys.right = true; return false; }
    });
    const offUp = (e) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') keys.left = false;
      if (k === 'arrowright' || k === 'd') keys.right = false;
    };
    window.addEventListener('keyup', offUp);
    const onPointer = (e) => {
      const rect = canvas.getBoundingClientRect();
      const cx = e.touches ? e.touches[0].clientX : e.clientX;
      touchTx = ((cx - rect.left) / rect.width) * W;
    };
    canvas.addEventListener('pointermove', onPointer);
    canvas.addEventListener('pointerdown', onPointer);

    function update(dt, t) {
      // steer
      let target = 0;
      if (keys.left) target -= 1;
      if (keys.right) target += 1;
      if (!target && touchTx != null) target = clamp((touchTx - player.x) / 60, -1, 1);
      player.vx += (target * 440 - player.vx) * Math.min(1, dt * 14);
      player.x += player.vx * dt;
      if (player.x < -player.w / 2) player.x = W + player.w / 2;
      if (player.x > W + player.w / 2) player.x = -player.w / 2;
      // moving platforms
      for (const p of platforms) {
        if (p.type === 'moving') {
          const mid = (p.minX + p.maxX) / 2, half = (p.maxX - p.minX) / 2;
          p.x = mid + Math.sin(t * 0.001 * p.speed + p.phase) * half;
        }
      }
      const prevBottom = player.y + player.h / 2;
      player.vy += GRAV * dt;
      player.y += player.vy * dt;
      const bottom = player.y + player.h / 2;
      if (player.vy > 0) {
        for (const p of platforms) {
          if (prevBottom <= p.y + 2 && bottom >= p.y && player.x + player.w * 0.38 > p.x && player.x - player.w * 0.38 < p.x + p.w) {
            player.y = p.y - player.h / 2;
            player.vy = p.type === 'break' ? JUMP * 0.82 : JUMP;
            if (p.type === 'break') {
              platforms = platforms.filter((x) => x !== p);
            }
            break;
          }
        }
      }
      if (player.y < camera + 250) camera = player.y - 250;
      if (player.y < highest) {
        highest = player.y;
        const s = Math.max(0, Math.floor((baseY - highest) / 10));
        if (s > score) {
          score = s;
          api.setScore(score);
        }
      }
      platforms = platforms.filter((p) => p.y < camera + H + 90);
      extendUp();
      if (player.y - 60 > camera + H) {
        alive = false;
        api.gameOver(score, 'You fell! Press Restart to jump again.');
      }
    }

    function draw(t) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#0c1028');
      g.addColorStop(0.6, '#141238');
      g.addColorStop(1, '#0a1a2a');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // parallax dots
      ctx.fillStyle = '#cfe0ff';
      for (const d of dots) {
        const y = ((d.y - camera * 0.25) % H + H) % H;
        ctx.globalAlpha = d.a * 0.8;
        ctx.beginPath();
        ctx.arc(d.x, y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      for (const p of platforms) {
        const sy = p.y - camera;
        if (sy < -30 || sy > H + 30) continue;
        if (p.type === 'break') {
          ctx.fillStyle = '#f59e0b';
          rr(ctx, p.x, sy, p.w, p.h, 5);
          ctx.fill();
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.fillRect(p.x + p.w * 0.35, sy, 2, p.h);
          ctx.fillRect(p.x + p.w * 0.68, sy + 2, 2, p.h - 4);
        } else if (p.type === 'moving') {
          ctx.fillStyle = accent;
          ctx.shadowColor = accent;
          ctx.shadowBlur = 12;
          rr(ctx, p.x, sy, p.w, p.h, 5);
          ctx.fill();
          ctx.shadowBlur = 0;
        } else {
          ctx.fillStyle = accent2;
          rr(ctx, p.x, sy, p.w, p.h, 5);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          rr(ctx, p.x + 5, sy + 2, p.w - 10, 3, 2);
          ctx.fill();
        }
      }
      // player
      const py = player.y - camera;
      ctx.save();
      ctx.translate(player.x, py);
      ctx.fillStyle = '#f8fafc';
      ctx.shadowColor = accent2;
      ctx.shadowBlur = 14;
      rr(ctx, -player.w / 2, -player.h / 2, player.w, player.h, 10);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#0b1020';
      ctx.beginPath();
      ctx.arc(-6, -3, 3.2, 0, Math.PI * 2);
      ctx.arc(7, -3, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0b1020';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 4, 5, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      ctx.restore();
    }

    function frame(t) {
      if (!last) last = t;
      const dt = Math.min(0.033, (t - last) / 1000);
      last = t;
      if (alive) update(dt, t);
      draw(t);
      if (alive) raf = requestAnimationFrame(frame);
    }

    api.msg('Climb as high as you can');
    draw(0);
    raf = requestAnimationFrame(frame);
    return {
      destroy() {
        alive = false;
        cancelAnimationFrame(raf);
        offKeys();
        window.removeEventListener('keyup', offUp);
        canvas.removeEventListener('pointermove', onPointer);
        canvas.removeEventListener('pointerdown', onPointer);
      },
    };
  },
};

/* ---------------- Rocket Runner ---------------- */
const runner = {
  id: 'runner',
  name: 'Rocket Runner',
  tagline: 'Thread the gates',
  desc: 'Tap to thrust the rocket through neon gates. One bump ends the flight.',
  category: 'Action',
  icon: 'rocket',
  color1: '#f97316',
  color2: '#ec4899',
  controls: 'Space, \u2191, click or tap to thrust',
  scoreLabel: 'Gates',
  init(stage, api) {
    const W = 420, H = 600, GRAV = 1550, FLAP = -430, GAP = 168, PIPE_W = 62, SPACING = 228, GROUND = 46;
    const canvas = mkCanvas(W, H);
    const ctx = canvas.getContext('2d');
    stage.appendChild(canvas);
    const { accent, accent2 } = accentColors();
    const dots = spaceDots(W, H, 36);
    const rocket = { x: 116, y: 270, r: 15, vy: 0 };
    let pipes = [], score = 0, speed = 178, started = false, alive = true, raf = 0, last = 0, t0 = 0;

    function addPipe(x) {
      const gapY = rand(GAP / 2 + 56, H - GAP / 2 - GROUND - 40);
      pipes.push({ x, gapY, scored: false });
    }
    addPipe(W + 120);
    addPipe(W + 120 + SPACING);

    function flap() {
      if (!alive) return;
      started = true;
      rocket.vy = FLAP;
      api.msg('');
    }
    const offKeys = onKeys((e) => {
      const k = e.key.toLowerCase();
      if (k === ' ' || k === 'arrowup' || k === 'w') {
        flap();
        return false;
      }
    });
    const onDown = (e) => {
      if (e.cancelable) e.preventDefault();
      flap();
    };
    canvas.addEventListener('mousedown', onDown);
    canvas.addEventListener('touchstart', onDown, { passive: false });

    function hits(px, py) {
      if (py + rocket.r * 0.72 > H - GROUND || py - rocket.r * 0.72 < 0) return true;
      const rx = rocket.x, rw = rocket.r * 0.78, rh = rocket.r * 0.72;
      for (const p of pipes) {
        if (rx + rw < p.x || rx - rw > p.x + PIPE_W) continue;
        const top = p.gapY - GAP / 2, bot = p.gapY + GAP / 2;
        if (py - rh < top || py + rh > bot) return true;
      }
      return false;
    }

    function update(dt) {
      if (started) rocket.vy += GRAV * dt;
      rocket.y += rocket.vy * dt;
      const dx = started ? speed * dt : 0;
      for (const p of pipes) p.x -= dx;
      if (!started) rocket.y = 270 + Math.sin(performance.now() * 0.003) * 8;
      if (pipes.length && pipes[pipes.length - 1].x < W - SPACING) addPipe(pipes[pipes.length - 1].x + SPACING);
      pipes = pipes.filter((p) => p.x + PIPE_W > -10);
      for (const p of pipes) {
        if (!p.scored && p.x + PIPE_W < rocket.x - 4) {
          p.scored = true;
          score++;
          api.setScore(score);
          speed = Math.min(280, speed + 4);
        }
      }
      if (started && hits(rocket.x, rocket.y)) {
        alive = false;
        api.gameOver(score, 'Crash! Press Restart to fly again.');
      }
      if (!started && rocket.y > H - GROUND - rocket.r) rocket.y = H - GROUND - rocket.r;
    }

    function drawPipe(x, gapY) {
      const top = gapY - GAP / 2, bot = gapY + GAP / 2;
      const g = ctx.createLinearGradient(x, 0, x + PIPE_W, 0);
      g.addColorStop(0, accent2);
      g.addColorStop(1, accent);
      ctx.fillStyle = g;
      ctx.shadowColor = accent2;
      ctx.shadowBlur = 12;
      rr(ctx, x, -20, PIPE_W, top + 20, 10);
      ctx.fill();
      rr(ctx, x, bot, PIPE_W, H - bot, 10);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(x + 8, 0, 5, top);
      ctx.fillRect(x + 8, bot, 5, H - bot);
      // caps
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      rr(ctx, x - 5, top - 14, PIPE_W + 10, 17, 6);
      ctx.fill();
      rr(ctx, x - 5, bot - 3, PIPE_W + 10, 17, 6);
      ctx.fill();
    }

    function draw() {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#0b1030');
      g.addColorStop(0.55, '#23164d');
      g.addColorStop(1, '#3b1440');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      for (const d of dots) {
        ctx.globalAlpha = d.a * 0.7;
        ctx.fillStyle = '#dbeafe';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      for (const p of pipes) drawPipe(p.x, p.gapY);
      // ground
      ctx.fillStyle = '#0a0d1c';
      ctx.fillRect(0, H - GROUND, W, GROUND);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      for (let x = (t0 * -speed) % 40; x < W; x += 40) ctx.fillRect(x, H - GROUND, 20, 3);
      // rocket
      const ang = clamp(rocket.vy / 700, -0.5, 0.95);
      ctx.save();
      ctx.translate(rocket.x, rocket.y);
      ctx.rotate(ang);
      if (started && alive) {
        ctx.fillStyle = '#fb923c';
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.moveTo(-rocket.r - 2, -6);
        ctx.lineTo(-rocket.r - 16 - Math.random() * 10, 0);
        ctx.lineTo(-rocket.r - 2, 6);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = '#f8fafc';
      ctx.shadowColor = accent2;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.moveTo(rocket.r + 6, 0);
      ctx.quadraticCurveTo(0, -rocket.r - 4, -rocket.r, -rocket.r * 0.75);
      ctx.lineTo(-rocket.r, rocket.r * 0.75);
      ctx.quadraticCurveTo(0, rocket.r + 4, rocket.r + 6, 0);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(2, 0, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(-rocket.r, -rocket.r * 0.75);
      ctx.lineTo(-rocket.r - 8, -rocket.r * 1.15);
      ctx.lineTo(-rocket.r * 0.8, -rocket.r * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-rocket.r, rocket.r * 0.75);
      ctx.lineTo(-rocket.r - 8, rocket.r * 1.15);
      ctx.lineTo(-rocket.r * 0.8, rocket.r * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      if (!started) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.font = '700 15px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Tap or press Space to launch', W / 2, H / 2 + 70);
      }
    }

    function frame(t) {
      if (!last) last = t;
      const dt = Math.min(0.033, (t - last) / 1000);
      last = t;
      t0 = t;
      if (alive) update(dt);
      draw();
      if (alive) raf = requestAnimationFrame(frame);
    }

    api.msg('Press Space or tap to fly');
    draw();
    raf = requestAnimationFrame(frame);
    return {
      destroy() {
        alive = false;
        cancelAnimationFrame(raf);
        offKeys();
        canvas.removeEventListener('mousedown', onDown);
        canvas.removeEventListener('touchstart', onDown);
      },
    };
  },
};

export const ARCADE_B = [defender, jumper, runner];
