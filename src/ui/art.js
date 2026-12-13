// Procedural cover art. Every album, single and playlist gets a distinctive,
// deterministic SVG cover (no stock images, no licensing questions).
// Device imports with embedded artwork use the real picture instead.

import { mulberry32, hashString } from '../core/random.js';
import { blobUrl } from '../core/idb.js';

const cache = new Map();
const hsl = (h, s, l, a = 1) => `hsl(${Math.round(((h % 360) + 360) % 360)} ${s}% ${l}%${a < 1 ? ` / ${a}` : ''})`;

function wave(y, amp, freq, phase, width = 300, step = 10) {
  let d = '';
  for (let x = -10; x <= width + 10; x += step) {
    const yy = y + Math.sin((x / width) * Math.PI * 2 * freq + phase) * amp;
    d += `${x === -10 ? 'M' : 'L'}${x.toFixed(1)} ${yy.toFixed(1)} `;
  }
  return d;
}

const STYLES = {
  sun(r, [h1, h2]) {
    const bands = [0, 1, 2, 3].map((i) => `<rect x="0" y="${180 + i * 17}" width="300" height="${3 + i * 2.2}" fill="${hsl(h2, 78, 60)}"/>`).join('');
    return `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hsl(h1, 92, 70)}"/><stop offset="1" stop-color="${hsl(h2, 78, 58)}"/></linearGradient>
      <linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hsl(48, 100, 88)}"/><stop offset="1" stop-color="${hsl(h1 + 8, 100, 66)}"/></linearGradient></defs>
      <rect width="300" height="300" fill="url(#g)"/><circle cx="${150 + (r() - 0.5) * 30}" cy="170" r="86" fill="url(#s)"/>${bands}
      <path d="M0 238 C 60 214 110 232 160 244 S 260 236 300 224 V300 H0z" fill="${hsl(h2, 52, 38)}"/>
      <path d="M0 264 C 70 248 140 262 200 270 S 270 262 300 256 V300 H0z" fill="${hsl(h2 - 12, 48, 24)}"/>`;
  },

  horizon(r, [h1, h2]) {
    const stripes = [116, 130, 142, 152, 160].map((y, i) => `<rect x="60" y="${y}" width="180" height="${2.5 + i * 1.4}" fill="${hsl(h1, 62, 24)}"/>`).join('');
    const vertical = Array.from({ length: 13 }, (_, i) => {
      const k = i - 6;
      return `<path d="M${150 + k * 14} 168 L${150 + k * 70} 300"/>`;
    }).join('');
    const horizontal = Array.from({ length: 7 }, (_, i) => {
      const y = 168 + 132 * Math.pow((i + 1) / 7, 1.8);
      return `<path d="M0 ${y.toFixed(1)} H300"/>`;
    }).join('');
    const stars = Array.from({ length: 22 }, () => `<circle cx="${(r() * 300).toFixed(0)}" cy="${(r() * 110).toFixed(0)}" r="${(0.6 + r() * 1.3).toFixed(1)}" fill="#fff" opacity="${(0.4 + r() * 0.5).toFixed(2)}"/>`).join('');
    return `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hsl(h1, 62, 10)}"/><stop offset="1" stop-color="${hsl(h1, 62, 24)}"/></linearGradient>
      <linearGradient id="sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hsl(48, 100, 66)}"/><stop offset="1" stop-color="${hsl(h2, 92, 60)}"/></linearGradient>
      <clipPath id="c"><rect width="300" height="168"/></clipPath></defs>
      <rect width="300" height="300" fill="url(#sky)"/>${stars}
      <g clip-path="url(#c)"><circle cx="150" cy="150" r="78" fill="url(#sun)"/>${stripes}</g>
      <rect y="168" width="300" height="132" fill="${hsl(h1, 70, 9)}"/>
      <g stroke="${hsl(h2, 95, 62)}" stroke-width="1.6" opacity=".85" fill="none">${vertical}${horizontal}</g>
      <path d="M0 168 H300" stroke="${hsl(h2, 100, 72)}" stroke-width="2.4"/>`;
  },

  waves(r, [h1, h2]) {
    const lines = Array.from({ length: 7 }, (_, i) => {
      const color = hsl(h1 + (h2 - h1) * (i / 6), 78, 48 + i * 4);
      return `<path d="${wave(52 + i * 34, 10 + r() * 16, 1.2 + r() * 1.6, r() * 6)}" stroke="${color}" stroke-width="${8 + r() * 6}" fill="none" stroke-linecap="round"/>`;
    }).join('');
    return `<rect width="300" height="300" fill="${hsl(h1, 55, 15)}"/>${lines}<circle cx="232" cy="64" r="22" fill="${hsl(h2, 90, 75)}" opacity=".9"/>`;
  },

  rings(r, [h1, h2]) {
    const cx = 110 + r() * 80;
    const cy = 120 + r() * 70;
    const colors = [hsl(h2, 90, 62), hsl(h1, 72, 36), hsl(42, 95, 84), hsl(h1 + 12, 82, 50)];
    const rings = Array.from({ length: 8 }, (_, i) => `<circle cx="${cx.toFixed(0)}" cy="${cy.toFixed(0)}" r="${180 - i * 22}" fill="${colors[i % colors.length]}"/>`).join('');
    const dots = Array.from({ length: 16 }, (_, i) => `<circle cx="${226 + (i % 4) * 16}" cy="${226 + Math.floor(i / 4) * 16}" r="3.2" fill="#fff" opacity=".75"/>`).join('');
    return `<rect width="300" height="300" fill="${hsl(h1, 70, 52)}"/>${rings}${dots}`;
  },

  tide(r, [h1, h2]) {
    const layers = [0, 1, 2]
      .map((i) => `<path d="${wave(178 + i * 34, 12 + i * 3, 1.4 + i * 0.4, r() * 6)} V300 H-10z" fill="${hsl(h2 + i * 8, 52, 46 - i * 10)}" opacity="${0.85 + i * 0.05}"/>`)
      .join('');
    return `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hsl(h1, 58, 16)}"/><stop offset="1" stop-color="${hsl(h2, 52, 34)}"/></linearGradient></defs>
      <rect width="300" height="300" fill="url(#g)"/><circle cx="212" cy="88" r="34" fill="${hsl(48, 80, 92)}" opacity=".92"/>${layers}`;
  },

  grid(r, [h1, h2]) {
    const palette = [hsl(h1, 78, 62), hsl(h2, 58, 44), hsl(44, 92, 66), hsl(h1, 70, 84)];
    let tiles = '';
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const px = x * 75;
        const py = y * 75;
        const fill = palette[Math.floor(r() * palette.length)];
        const corner = Math.floor(r() * 4);
        // Quarter circle anchored in one corner of the tile, sweeping clockwise.
        const cxs = [px, px + 75, px + 75, px][corner];
        const cys = [py, py, py + 75, py + 75][corner];
        const a = (corner * Math.PI) / 2;
        const sx = (cxs + 75 * Math.cos(a)).toFixed(1);
        const sy = (cys + 75 * Math.sin(a)).toFixed(1);
        const ex = (cxs + 75 * Math.cos(a + Math.PI / 2)).toFixed(1);
        const ey = (cys + 75 * Math.sin(a + Math.PI / 2)).toFixed(1);
        tiles += r() < 0.18
          ? `<circle cx="${px + 37.5}" cy="${py + 37.5}" r="26" fill="${fill}"/>`
          : `<path d="M${cxs} ${cys} L${sx} ${sy} A75 75 0 0 1 ${ex} ${ey} Z" fill="${fill}"/>`;
      }
    }
    return `<rect width="300" height="300" fill="${hsl(h1, 70, 93)}"/>${tiles}<path d="M150 214s-30-18-30-40a16 16 0 0 1 30-8 16 16 0 0 1 30 8c0 22-30 40-30 40z" fill="#fff" opacity=".92"/>`;
  },

  bars(r, [h1, h2]) {
    const bars = Array.from({ length: 13 }, (_, i) => {
      const height = 50 + r() * 170;
      return `<rect x="${18 + i * 21}" y="${(262 - height).toFixed(0)}" width="14" height="${height.toFixed(0)}" rx="7" fill="url(#b)"/>`;
    }).join('');
    return `<defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hsl(h2, 95, 68)}"/><stop offset="1" stop-color="${hsl(h1, 85, 52)}"/></linearGradient></defs>
      <rect width="300" height="300" fill="${hsl(h1, 45, 8)}"/>${bars}<rect x="14" y="270" width="272" height="3" rx="1.5" fill="${hsl(h2, 100, 74)}"/>`;
  },

  blob(r, [h1, h2]) {
    const blobs = Array.from({ length: 3 }, (_, i) => {
      const cx = 40 + r() * 220;
      const cy = 40 + r() * 220;
      return `<circle cx="${cx.toFixed(0)}" cy="${cy.toFixed(0)}" r="${(90 + r() * 70).toFixed(0)}" fill="url(#r${i})"/>`;
    }).join('');
    const defs = [0, 1, 2]
      .map((i) => `<radialGradient id="r${i}"><stop offset="0" stop-color="${hsl([h2, h1 + 40, h2 + 30][i], 92, 66)}"/><stop offset="1" stop-color="${hsl([h2, h1 + 40, h2 + 30][i], 92, 66, 0)}"/></radialGradient>`)
      .join('');
    const ringR = 26 + r() * 30;
    return `<defs>${defs}</defs><rect width="300" height="300" fill="${hsl(h1, 62, 40)}"/>${blobs}
      <circle cx="${(90 + r() * 120).toFixed(0)}" cy="${(90 + r() * 120).toFixed(0)}" r="${ringR.toFixed(0)}" fill="none" stroke="#fff" stroke-width="5" opacity=".7"/>`;
  },

  emoji(r, [h1, h2], spec) {
    return `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${hsl(h1, 82, 64)}"/><stop offset="1" stop-color="${hsl(h2, 74, 48)}"/></linearGradient>
      <radialGradient id="l" cx=".25" cy=".2" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
      <rect width="300" height="300" fill="url(#g)"/><rect width="300" height="300" fill="url(#l)"/>
      <text x="150" y="160" font-size="128" text-anchor="middle" dominant-baseline="middle" font-family="'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif">${spec.emoji || '🎵'}</text>`;
  },
};

export function artSvg(spec) {
  const style = STYLES[spec.style] ? spec.style : 'blob';
  const rnd = mulberry32(hashString(String(spec.seed ?? style)));
  const hues = spec.hues || [210, 260];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">${STYLES[style](rnd, hues, spec)}</svg>`;
}

/** Synchronous data URL for generated art; null for real pictures (use artSrc). */
export function artUrl(spec) {
  if (!spec || spec.style === 'image') return null;
  const key = `${spec.style}|${spec.seed}|${spec.hues}|${spec.emoji || ''}`;
  let url = cache.get(key);
  if (!url) {
    url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(artSvg(spec))}`;
    cache.set(key, url);
  }
  return url;
}

/** Resolves any art spec (generated or a stored picture) to an image URL. */
export async function artSrc(spec) {
  if (spec?.style === 'image') {
    const url = await blobUrl(spec.key);
    return url || artUrl({ style: 'blob', seed: spec.seed, hues: spec.hues });
  }
  return artUrl(spec);
}

/** Stage colours derived from an art spec. */
export function artPalette(spec) {
  const [h1, h2] = spec?.hues || [220, 260];
  return {
    base: hsl(h1, 46, 14),
    c1: hsl(h1, 72, 46),
    c2: hsl(h2, 76, 52),
    c3: hsl((h1 + h2) / 2 + 30, 70, 40),
    glow: hsl(h2, 90, 66),
  };
}
