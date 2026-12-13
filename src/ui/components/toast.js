// Telegram "Bulletin": a compact dark notice at the bottom with an optional
// action (Undo, Open…) and an optional upload progress ring.

import { h } from '../../core/dom.js';
import { icon } from '../icons.js';

let current = null;

export function toast({ text, title, iconName, leading, action, duration = 3400, progress = null } = {}) {
  const root = document.getElementById('toast-root');
  if (!root) return null;
  current?.close(true);

  const ring = progress != null ? h('span', { class: 'bulletin__ring', style: { '--p': progress } }) : null;
  const textEl = h('span', { class: 'bulletin__text' }, title ? h('strong', { class: 'bulletin__title' }, title) : null, h('span', { class: 'bulletin__body' }, text));
  const actionEl = action
    ? h('button', { type: 'button', class: 'bulletin__action ripple', onclick: () => { action.onClick?.(); close(); } }, action.label)
    : null;
  const el = h(
    'div',
    { class: 'bulletin', role: 'status' },
    ring || leading || (iconName ? h('span', { class: 'bulletin__icon', 'aria-hidden': 'true' }, icon(iconName, 24)) : null),
    textEl,
    actionEl,
  );
  root.append(el);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('is-visible')));

  let timer = 0;
  const arm = (ms) => {
    clearTimeout(timer);
    if (ms) timer = setTimeout(() => close(), ms);
  };
  arm(progress != null ? 0 : duration);
  el.addEventListener('pointerenter', () => clearTimeout(timer));
  el.addEventListener('pointerleave', () => arm(progress != null ? 0 : 1800));

  function close(immediate = false) {
    clearTimeout(timer);
    if (current === api) current = null;
    if (immediate) {
      el.remove();
      return;
    }
    el.classList.remove('is-visible');
    setTimeout(() => el.remove(), 260);
  }

  const api = {
    close,
    update({ text: nextText, title: nextTitle, progress: p, done = false, iconName: nextIcon } = {}) {
      if (nextText != null) textEl.querySelector('.bulletin__body').textContent = nextText;
      if (nextTitle != null) {
        const t = textEl.querySelector('.bulletin__title');
        if (t) t.textContent = nextTitle;
      }
      if (p != null && ring) ring.style.setProperty('--p', p);
      if (done) {
        if (ring && nextIcon) ring.replaceWith(h('span', { class: 'bulletin__icon', 'aria-hidden': 'true' }, icon(nextIcon, 24)));
        arm(2600);
      }
    },
  };
  current = api;
  return api;
}
