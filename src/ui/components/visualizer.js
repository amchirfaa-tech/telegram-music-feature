// Soft audio-reactive glow behind the cover art, in the spirit of Telegram's
// voice-chat blob. Driven by the engine's analyser; paused when off screen.

import { onFrame } from '../../core/ticker.js';
import { prefersReducedMotion } from '../../core/dom.js';

const TAU = Math.PI * 2;

export function createVisualizer(canvas, { getLevels, getCenter }) {
  const ctx = canvas.getContext('2d');
  let colors = ['rgba(120,140,255,', 'rgba(255,120,200,'];
  let stop = null;
  let dpr = 1;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth;
    const hgt = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(hgt * dpr);
  }

  function blob(cx, cy, radius, amp, n, t, speed, color, alpha) {
    ctx.beginPath();
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * TAU;
      const wobble = Math.sin(a * n + t * speed) * 0.55 + Math.sin(a * (n + 2) - t * speed * 0.7) * 0.45;
      const r = radius + amp * wobble;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.closePath();
    const g = ctx.createRadialGradient(cx, cy, radius * 0.45, cx, cy, radius + amp + 30);
    g.addColorStop(0, `${color}${alpha})`);
    g.addColorStop(1, `${color}0)`);
    ctx.fillStyle = g;
    ctx.fill();
  }

  function draw(now) {
    const { level, bass, mid } = getLevels();
    const c = getCenter();
    if (!c) return;
    const t = now / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const base = c.size * 0.56;
    blob(c.x, c.y, base + 10 + level * 30, 10 + bass * 26, 5, t, 0.9, colors[1], 0.42);
    blob(c.x, c.y, base + 2 + level * 18, 7 + mid * 18, 6, t, -1.15, colors[0], 0.5);
  }

  return {
    setColors(a, b) {
      colors = [toRgbaPrefix(a), toRgbaPrefix(b)];
      if (!stop) draw(performance.now());
    },
    start() {
      resize();
      if (prefersReducedMotion()) {
        draw(0);
        return;
      }
      stop ??= onFrame(draw);
    },
    stop() {
      stop?.();
      stop = null;
    },
    /** Draw a single frame (used while paused or with reduced motion). */
    paint() {
      draw(performance.now());
    },
    resize,
  };
}

// "hsl(200 70% 50%)" → "hsla(200, 70%, 50%, "
function toRgbaPrefix(color) {
  const m = /hsl\((\d+(?:\.\d+)?)\s+(\d+)%\s+(\d+)%/.exec(color);
  if (m) return `hsla(${m[1]}, ${m[2]}%, ${m[3]}%, `;
  return 'rgba(140,150,255,';
}
