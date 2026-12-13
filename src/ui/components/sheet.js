// Bottom sheet (Telegram BottomSheet): modal, focus-trapped, Escape / back /
// backdrop / swipe-down to close, restores focus to the opener.

import { h, cx, trapFocus, focusables, getScale, prefersReducedMotion } from '../../core/dom.js';
import { iconButton } from './common.js';

const stack = [];
let counter = 0;

export function openSheet({ title, subtitle, body, footer, className, onClose, closeLabel = 'Close' } = {}) {
  const root = document.getElementById('overlay-root');
  const opener = document.activeElement;
  const titleId = `sheet-title-${++counter}`;
  let closed = false;
  let releaseFocus = () => {};

  const api = {
    close,
    el: null,
    setTitle(text) {
      const t = panel.querySelector('.sheet__title');
      if (t) t.textContent = text;
    },
  };

  const content = typeof body === 'function' ? body(api) : body;
  const foot = typeof footer === 'function' ? footer(api) : footer;

  const header = title
    ? h(
        'div',
        { class: 'sheet__header' },
        h('div', { class: 'sheet__titles' }, h('h2', { class: 'sheet__title', id: titleId }, title), subtitle ? h('p', { class: 'sheet__subtitle' }, subtitle) : null),
        iconButton('close', closeLabel, () => close('button'), { className: 'sheet__close' }),
      )
    : null;

  const panel = h(
    'div',
    { class: cx('sheet', className), role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': title ? titleId : null, tabindex: '-1' },
    h('div', { class: 'sheet__grabber', 'aria-hidden': 'true' }),
    header,
    h('div', { class: 'sheet__body' }, content),
    foot ? h('div', { class: 'sheet__footer' }, foot) : null,
  );
  api.el = panel;

  const backdrop = h('div', { class: 'sheet-backdrop', onclick: () => close('backdrop') });
  const layer = h('div', { class: 'sheet-layer' }, backdrop, panel);
  root.append(layer);
  root.closest('.app')?.classList.add('has-sheet');
  requestAnimationFrame(() => requestAnimationFrame(() => layer.classList.add('is-open')));
  releaseFocus = trapFocus(panel);
  stack.push(api);

  setTimeout(() => {
    if (closed) return;
    const auto = panel.querySelector('[autofocus]') || focusables(panel.querySelector('.sheet__body') || panel)[0];
    (auto || panel).focus({ preventScroll: true });
  }, 80);

  // Swipe down on the grabber/header to dismiss.
  const handle = header || panel.querySelector('.sheet__grabber');
  let startY = null;
  let dy = 0;
  panel.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.sheet__grabber, .sheet__header') || e.target.closest('button')) return;
    startY = e.clientY;
    dy = 0;
    panel.setPointerCapture(e.pointerId);
    panel.style.transition = 'none';
  });
  panel.addEventListener('pointermove', (e) => {
    if (startY == null) return;
    dy = Math.max(0, (e.clientY - startY) / getScale());
    panel.style.transform = `translateY(${dy}px)`;
  });
  const end = () => {
    if (startY == null) return;
    startY = null;
    panel.style.transition = '';
    panel.style.transform = '';
    if (dy > 90) close('swipe');
  };
  panel.addEventListener('pointerup', end);
  panel.addEventListener('pointercancel', end);
  void handle;

  function close(reason = 'api') {
    if (closed) return;
    closed = true;
    layer.classList.remove('is-open');
    layer.classList.add('is-closing');
    releaseFocus();
    const i = stack.indexOf(api);
    if (i >= 0) stack.splice(i, 1);
    if (!stack.length) root.closest('.app')?.classList.remove('has-sheet');
    setTimeout(() => layer.remove(), prefersReducedMotion() ? 0 : 280);
    if (opener && document.contains(opener) && !opener.closest('[inert]')) opener.focus({ preventScroll: true });
    onClose?.(reason);
  }

  return api;
}

export function closeTopSheet() {
  const top = stack[stack.length - 1];
  if (!top) return false;
  top.close('back');
  return true;
}

export const hasOpenSheet = () => stack.length > 0;

export function closeAllSheets() {
  while (stack.length) stack[stack.length - 1].close('reset');
}
