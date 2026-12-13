// Floating member bubbles for collaborative playlists.
//
// Each member's avatar drifts gently in the side lanes around the cover art
// (never over the title or controls). Members who are listening right now get
// a live ring that breathes with the music; reactions float up from bubbles.
// Reduced motion: bubbles stay still and reactions simply fade.

import { h, cx, prefersReducedMotion } from '../../core/dom.js';
import { onFrame } from '../../core/ticker.js';
import { hashString, mulberry32 } from '../../core/random.js';
import { avatar } from './common.js';

const SIZES = [46, 38, 42, 34, 40, 36];

export function createBubbles({ layer, getBounds, getLevel, onTap, origin }) {
  const items = new Map();
  let stopFrame = null;
  let bounds = null;
  let tip = null;

  function anchorsFor(count) {
    const b = bounds;
    if (!b) return [];
    const laneLeft = [18, Math.max(30, b.artLeft - 18)];
    const laneRight = [Math.min(b.width - 30, b.artRight + 18), b.width - 18];
    const top = b.top;
    const bottom = b.bottom;
    const out = [];
    const perSide = Math.ceil(count / 2);
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? 'L' : 'R';
      const k = Math.floor(i / 2);
      const lane = side === 'L' ? laneLeft : laneRight;
      const t = perSide === 1 ? 0.35 : k / (perSide - 1);
      const y = top + (bottom - top) * (side === 'L' ? t : Math.min(1, t * 0.92 + 0.08));
      const x = (lane[0] + lane[1]) / 2 + (side === 'L' ? -1 : 1) * ((k % 2) * 8 - 4);
      out.push({ x, y });
    }
    return out;
  }

  function layout() {
    bounds = getBounds();
    const list = [...items.values()];
    const anchors = anchorsFor(list.length);
    list.forEach((item, i) => {
      item.anchor = anchors[i] || { x: bounds.width / 2, y: bounds.top };
      const lane = Math.max(28, (bounds.artLeft - 36) * 0.9);
      item.size = Math.min(SIZES[i % SIZES.length], lane);
      item.el.style.setProperty('--bubble', `${item.size}px`);
      if (!item.pos) item.pos = { ...item.anchor };
      if (prefersReducedMotion()) place(item, item.anchor.x, item.anchor.y, 1);
    });
  }

  function place(item, x, y, scale) {
    item.el.style.transform = `translate3d(${(x - item.size / 2).toFixed(1)}px, ${(y - item.size / 2).toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
  }

  function frame(now) {
    const t = now / 1000;
    const level = getLevel?.() ?? 0;
    for (const item of items.values()) {
      const p = item.phase;
      const tx = item.anchor.x + 7 * Math.sin(t * p.w1 + p.a) + 3.5 * Math.sin(t * p.w2 + p.b);
      const ty = item.anchor.y + 9 * Math.sin(t * p.w3 + p.c) + 3 * Math.sin(t * p.w4 + p.d);
      const k = item.entering ? 0.09 : 0.06;
      item.pos.x += (tx - item.pos.x) * k;
      item.pos.y += (ty - item.pos.y) * k;
      item.scale += ((item.live ? 1 + level * 0.16 : 1) - item.scale) * 0.25;
      if (item.entering && Math.hypot(tx - item.pos.x, ty - item.pos.y) < 2) item.entering = false;
      place(item, item.pos.x, item.pos.y, item.scale);
    }
  }

  function showTip(item) {
    tip?.remove();
    tip = h('div', { class: 'bubble__tip', role: 'status' }, item.tipText());
    layer.append(tip);
    const x = Math.max(70, Math.min(bounds.width - 70, item.pos.x));
    tip.style.transform = `translate(${x}px, ${item.pos.y - item.size / 2 - 10}px) translate(-50%, -100%)`;
    const current = tip;
    setTimeout(() => {
      current.classList.add('is-leaving');
      setTimeout(() => current.remove(), 200);
    }, 2200);
  }

  return {
    /** members: [{ user, live, tip: () => string }] */
    setMembers(members) {
      bounds = getBounds();
      const wanted = new Set(members.map((m) => m.user.id));
      for (const [id, item] of items) {
        if (!wanted.has(id)) {
          item.el.classList.add('is-leaving');
          setTimeout(() => item.el.remove(), 260);
          items.delete(id);
        }
      }
      let added = false;
      for (const m of members) {
        let item = items.get(m.user.id);
        if (!item) {
          const rnd = mulberry32(hashString(m.user.id));
          const el = h(
            'button',
            {
              type: 'button',
              class: 'bubble',
              role: 'listitem',
              'aria-label': m.label,
              onclick: () => {
                showTip(item);
                onTap?.(m.user);
              },
            },
            h('span', { class: 'bubble__ring', 'aria-hidden': 'true' }),
            avatar(m.user, 46),
          );
          item = {
            el,
            user: m.user,
            live: false,
            scale: 1,
            pos: null,
            entering: false,
            phase: { w1: 0.35 + rnd() * 0.3, w2: 0.6 + rnd() * 0.4, w3: 0.3 + rnd() * 0.3, w4: 0.7 + rnd() * 0.4, a: rnd() * 6, b: rnd() * 6, c: rnd() * 6, d: rnd() * 6 },
          };
          if (origin && items.size && !prefersReducedMotion()) {
            const o = origin();
            if (o) {
              item.pos = { x: o.x, y: o.y };
              item.entering = true;
              el.classList.add('is-entering');
              setTimeout(() => el.classList.remove('is-entering'), 700);
            }
          }
          items.set(m.user.id, item);
          layer.append(el);
          added = true;
        }
        item.live = m.live;
        item.tipText = m.tip;
        item.el.setAttribute('aria-label', m.label);
        item.el.classList.toggle('is-live', m.live);
      }
      if (added || members.length !== items.size) layout();
      else layout();
    },

    react(userId, emoji) {
      const item = items.get(userId);
      if (!item || !bounds) return;
      float(emoji, item.pos?.x ?? item.anchor.x, (item.pos?.y ?? item.anchor.y) - item.size / 2);
    },

    burst(emoji, x, y) {
      for (let i = 0; i < 4; i++) setTimeout(() => float(emoji, x + (Math.random() - 0.5) * 50, y), i * 90);
    },

    relayout: layout,

    start() {
      if (stopFrame || prefersReducedMotion()) {
        layout();
        return;
      }
      layout();
      stopFrame = onFrame(frame);
    },

    stop() {
      stopFrame?.();
      stopFrame = null;
    },

    get size() {
      return items.size;
    },
  };

  function float(emoji, x, y) {
    const el = h('span', { class: 'reaction-float', 'aria-hidden': 'true' }, emoji);
    layer.append(el);
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    if (prefersReducedMotion()) {
      el.animate([{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }], { duration: 1400 }).onfinish = () => el.remove();
      return;
    }
    const drift = (Math.random() - 0.5) * 60;
    el.animate(
      [
        { transform: 'translate(-50%, 0) scale(.4)', opacity: 0 },
        { transform: `translate(calc(-50% + ${drift * 0.3}px), -26px) scale(1.25)`, opacity: 1, offset: 0.2 },
        { transform: `translate(calc(-50% + ${drift}px), -110px) scale(1)`, opacity: 0 },
      ],
      { duration: 1900, easing: 'cubic-bezier(.2,.7,.3,1)' },
    ).onfinish = () => el.remove();
  }
}

export const bubbleClass = (live) => cx('bubble', live && 'is-live');
