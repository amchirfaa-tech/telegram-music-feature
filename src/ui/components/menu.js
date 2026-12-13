// Telegram-style popup menu anchored to a button or a long-press point.

import { h, cx, getScale } from '../../core/dom.js';
import { icon } from '../icons.js';

let current = null;

export function closeMenu() {
  if (!current) return false;
  current.close();
  return true;
}

/**
 * @param {Element|{x:number,y:number}} anchor element or client coordinates
 * @param {Array<{icon?, label, onClick?, danger?, disabled?}|'-'>} items
 */
export function openMenu(anchor, items, { align = 'end', label = 'Options' } = {}) {
  closeMenu();
  const root = document.getElementById('overlay-root');
  const opener = anchor instanceof Element ? anchor : document.activeElement;
  const buttons = [];
  const menu = h(
    'div',
    { class: 'popup-menu', role: 'menu', 'aria-label': label },
    items.filter(Boolean).map((item) => {
      if (item === '-') return h('div', { class: 'popup-menu__sep', role: 'separator' });
      const btn = h(
        'button',
        {
          type: 'button',
          class: cx('popup-menu__item ripple', item.danger && 'is-danger'),
          role: 'menuitem',
          disabled: item.disabled || null,
          onclick: () => {
            close();
            item.onClick?.();
          },
        },
        item.icon ? icon(item.icon, 22) : null,
        h('span', null, item.label),
      );
      buttons.push(btn);
      return btn;
    }),
  );
  const layer = h('div', { class: 'popup-layer', onpointerdown: (e) => e.target === layer && close() }, menu);
  root.append(layer);

  const scale = getScale(root);
  const base = root.getBoundingClientRect();
  const rw = root.offsetWidth;
  const rh = root.offsetHeight;
  const mw = menu.offsetWidth;
  const mh = menu.offsetHeight;
  let x;
  let y;
  let originY = 'top';
  if (anchor instanceof Element) {
    const a = anchor.getBoundingClientRect();
    x = align === 'end' ? (a.right - base.left) / scale - mw : (a.left - base.left) / scale;
    y = (a.bottom - base.top) / scale + 4;
    if (y + mh > rh - 12) {
      y = (a.top - base.top) / scale - mh - 4;
      originY = 'bottom';
    }
  } else {
    x = (anchor.x - base.left) / scale - mw / 2;
    y = (anchor.y - base.top) / scale + 6;
    if (y + mh > rh - 12) {
      y = (anchor.y - base.top) / scale - mh - 6;
      originY = 'bottom';
    }
  }
  x = Math.max(8, Math.min(x, rw - mw - 8));
  y = Math.max(8, Math.min(y, rh - mh - 8));
  menu.style.left = `${x}px`;
  menu.style.top = `${y}px`;
  menu.style.transformOrigin = `${align === 'end' ? 'right' : 'left'} ${originY}`;
  requestAnimationFrame(() => menu.classList.add('is-open'));
  buttons[0]?.focus({ preventScroll: true });

  menu.addEventListener('keydown', (e) => {
    const i = buttons.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      buttons[(i + 1) % buttons.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      buttons[(i - 1 + buttons.length) % buttons.length]?.focus();
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      close();
    }
  });

  function close() {
    if (current !== api) return;
    current = null;
    layer.remove();
    if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
  }
  const api = { close };
  current = api;
  return api;
}
