/* Shared helpers for NOVA's built-in games */

export function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const rand = (a, b) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));

export function rr(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function accentColors() {
  const cs = getComputedStyle(document.documentElement);
  return {
    accent: cs.getPropertyValue('--accent').trim() || '#7c5cff',
    accent2: cs.getPropertyValue('--accent-2').trim() || '#22d3ee',
  };
}

/** Listen for keys on window; handler returns false to prevent default. */
export function onKeys(handler) {
  const fn = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (handler(e) === false) e.preventDefault();
  };
  window.addEventListener('keydown', fn);
  return () => window.removeEventListener('keydown', fn);
}

/** Draw a soft starfield on a canvas (used by several games). */
export function paintSpace(ctx, w, h, seedStars) {
  ctx.fillStyle = '#080b18';
  ctx.fillRect(0, 0, w, h);
  for (const s of seedStars) {
    ctx.globalAlpha = s.a;
    ctx.fillStyle = '#cfe0ff';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function spaceDots(w, h, n) {
  return Array.from({ length: n }, () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    r: Math.random() * 1.3 + 0.4,
    a: 0.25 + Math.random() * 0.6,
  }));
}
