// Tiny DOM toolkit: hyperscript, keyed list reconciliation with FLIP,
// focus management, long-press and Material-style ripples.
// All user-provided text goes through textContent, never innerHTML.

const SVG_NS = 'http://www.w3.org/2000/svg';
const SVG_TAGS = new Set(['svg', 'path', 'circle', 'rect', 'g', 'line', 'polyline', 'polygon', 'ellipse', 'text', 'defs', 'linearGradient', 'radialGradient', 'stop', 'clipPath']);

export function cx(...args) {
  return args.flat(Infinity).filter(Boolean).join(' ');
}

function append(el, children) {
  for (const child of children) {
    if (child == null || child === false || child === true) continue;
    if (Array.isArray(child)) append(el, child);
    else el.append(child instanceof Node ? child : String(child));
  }
}

export function h(tag, props, ...children) {
  const el = SVG_TAGS.has(tag) ? document.createElementNS(SVG_NS, tag) : document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value == null || value === false) continue;
      if (key === 'class' || key === 'className') {
        const cls = Array.isArray(value) ? cx(value) : value;
        if (cls) el.setAttribute('class', cls);
      } else if (key === 'style') {
        if (typeof value === 'string') el.style.cssText = value;
        else for (const [prop, v] of Object.entries(value)) {
          if (v == null) continue;
          if (prop.startsWith('--')) el.style.setProperty(prop, v);
          else el.style[prop] = v;
        }
      } else if (key === 'dataset') {
        for (const [k, v] of Object.entries(value)) if (v != null) el.dataset[k] = v;
      } else if (key === 'ref') {
        value(el);
      } else if (key === 'html') {
        el.innerHTML = value; // trusted, static markup only (icons)
      } else if (key.startsWith('on') && typeof value === 'function') {
        el.addEventListener(key.slice(2).toLowerCase(), value);
      } else if (key === 'value' && 'value' in el) {
        el.value = value;
      } else if (key === 'checked' && 'checked' in el) {
        el.checked = Boolean(value);
      } else if (value === true) {
        el.setAttribute(key, '');
      } else {
        el.setAttribute(key, String(value));
      }
    }
  }
  append(el, children);
  return el;
}

export function fromMarkup(markup) {
  const t = document.createElement('template');
  t.innerHTML = markup.trim();
  return t.content.firstElementChild;
}

export function clear(el) {
  while (el.firstChild) el.firstChild.remove();
  return el;
}

export function on(target, type, fn, opts) {
  target.addEventListener(type, fn, opts);
  return () => target.removeEventListener(type, fn, opts);
}

export function appRoot() {
  return document.getElementById('app');
}

/** Screen pixels per layout pixel (the desktop device frame is CSS-scaled). */
export function getScale(el = appRoot()) {
  if (!el || !el.offsetWidth) return 1;
  return el.getBoundingClientRect().width / el.offsetWidth || 1;
}

/** Rect of `el` in the unscaled coordinate space of `rel` (default: the app root). */
export function localRect(el, rel = appRoot()) {
  const s = getScale(rel);
  const r = el.getBoundingClientRect();
  const o = rel.getBoundingClientRect();
  return { x: (r.left - o.left) / s, y: (r.top - o.top) / s, width: r.width / s, height: r.height / s };
}

export const prefersReducedMotion = () =>
  document.documentElement.dataset.motion === 'reduce' ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Scroll `scroller` (and nothing else) so `el` is visible. Element.scrollIntoView
 * would also scroll every scrollable ancestor, including the device frame.
 */
export function revealIn(scroller, el, { block = 'nearest', behavior = 'smooth' } = {}) {
  if (!scroller || !el) return;
  const s = getScale(scroller);
  const top = (el.getBoundingClientRect().top - scroller.getBoundingClientRect().top) / s + scroller.scrollTop;
  const height = el.getBoundingClientRect().height / s;
  const view = scroller.clientHeight;
  let target = scroller.scrollTop;
  if (block === 'center') target = top - (view - height) / 2;
  else if (top < scroller.scrollTop) target = top - 8;
  else if (top + height > scroller.scrollTop + view) target = top + height - view + 8;
  if (Math.abs(target - scroller.scrollTop) < 1) return;
  scroller.scrollTo({ top: Math.max(0, target), behavior: prefersReducedMotion() ? 'auto' : behavior });
}

export const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function focusables(container) {
  return [...container.querySelectorAll(FOCUSABLE)].filter((n) => !n.closest('[inert]') && n.getClientRects().length);
}

export function trapFocus(container) {
  function onKey(e) {
    if (e.key !== 'Tab') return;
    const items = focusables(container);
    if (!items.length) {
      e.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
  container.addEventListener('keydown', onKey);
  return () => container.removeEventListener('keydown', onKey);
}

let liveRegion = null;
export function announce(text) {
  liveRegion ??= document.getElementById('sr-live');
  if (!liveRegion) return;
  liveRegion.textContent = '';
  setTimeout(() => {
    liveRegion.textContent = text;
  }, 40);
}

/** Long-press (touch) + right-click (desktop) → cb(event). Suppresses the click that follows. */
export function longPress(el, cb, { ms = 420 } = {}) {
  let timer = 0;
  let sx = 0;
  let sy = 0;
  let fired = false;
  const cancel = () => {
    clearTimeout(timer);
    timer = 0;
  };
  const down = (e) => {
    if (e.button > 0) return;
    fired = false;
    sx = e.clientX;
    sy = e.clientY;
    cancel();
    timer = setTimeout(() => {
      if (fired) return;
      fired = true;
      navigator.vibrate?.(8);
      cb(e);
    }, ms);
  };
  const move = (e) => {
    if (timer && Math.hypot(e.clientX - sx, e.clientY - sy) > 8) cancel();
  };
  const click = (e) => {
    if (fired) {
      e.preventDefault();
      e.stopPropagation();
      fired = false;
    }
  };
  const context = (e) => {
    e.preventDefault();
    if (fired) return;
    cancel();
    fired = true;
    cb(e);
    setTimeout(() => (fired = false), 400);
  };
  const off = [
    on(el, 'pointerdown', down),
    on(el, 'pointermove', move),
    on(el, 'pointerup', cancel),
    on(el, 'pointercancel', cancel),
    on(el, 'pointerleave', cancel),
    on(el, 'click', click, true),
    on(el, 'contextmenu', context),
  ];
  return () => off.forEach((fn) => fn());
}

/**
 * Keyed reconciliation: reuses nodes by key, moves them into order, removes
 * stale ones and (optionally) animates moved nodes with FLIP.
 * Returns the list of newly created elements.
 */
export function reconcile(container, items, { key, create, update, animate = false }) {
  const existing = new Map();
  for (const child of [...container.children]) {
    if (child.dataset.key != null) existing.set(child.dataset.key, child);
  }
  const scale = animate ? getScale(container) : 1;
  const before = animate ? new Map([...existing].map(([k, el]) => [k, el.getBoundingClientRect().top])) : null;
  const keys = items.map((item, i) => String(key(item, i)));
  const wanted = new Set(keys);
  for (const [k, el] of existing) {
    if (!wanted.has(k)) {
      el.remove();
      existing.delete(k);
    }
  }
  const created = [];
  let cursor = container.firstElementChild;
  keys.forEach((k, i) => {
    let el = existing.get(k);
    if (!el) {
      el = create(items[i], i);
      el.dataset.key = k;
      created.push(el);
    } else if (update) {
      update(el, items[i], i);
    }
    if (el === cursor) cursor = cursor.nextElementSibling;
    else container.insertBefore(el, cursor);
  });
  if (animate && before && !prefersReducedMotion()) {
    for (const [k, top] of before) {
      const el = existing.get(k);
      if (!el || !el.isConnected) continue;
      const dy = (top - el.getBoundingClientRect().top) / scale;
      if (Math.abs(dy) > 1) {
        el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], {
          duration: 300,
          easing: 'cubic-bezier(.23,1,.32,1)',
        });
      }
    }
  }
  return created;
}

/** Material ripple on any element with the `.ripple` class. */
export function installRipple(root) {
  root.addEventListener('pointerdown', (e) => {
    const host = e.target.closest('.ripple');
    if (!host || host.disabled || host.getAttribute('aria-disabled') === 'true' || prefersReducedMotion()) return;
    const rect = host.getBoundingClientRect();
    const scale = rect.width / (host.offsetWidth || rect.width) || 1;
    const size = Math.max(host.offsetWidth, host.offsetHeight) * 2.1;
    const wave = document.createElement('span');
    wave.className = 'ripple__wave';
    wave.style.cssText = `width:${size}px;height:${size}px;left:${(e.clientX - rect.left) / scale - size / 2}px;top:${(e.clientY - rect.top) / scale - size / 2}px`;
    host.append(wave);
    wave.addEventListener('animationend', () => wave.remove());
  });
}

export function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}
