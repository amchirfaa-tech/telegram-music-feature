// Small helpers shared by screens.

import { h } from '../../core/dom.js';
import { avatar } from '../components/common.js';

/** Collects unsubscribe/cleanup functions and runs them once on dispose. */
export function scope() {
  const offs = [];
  return {
    add(...fns) {
      for (const fn of fns) if (typeof fn === 'function') offs.push(fn);
    },
    dispose() {
      while (offs.length) {
        try {
          offs.pop()();
        } catch (err) {
          console.error(err);
        }
      }
    },
  };
}

export function avatarStack(users, size = 22, max = 3) {
  return h(
    'span',
    { class: 'avatar-stack', style: { '--stack': `${size}px` }, 'aria-hidden': 'true' },
    users.slice(0, max).map((u) => avatar(u, size)),
  );
}

export const liveDot = () => h('span', { class: 'live-dot', 'aria-hidden': 'true' });

/** Replace a container's content (accepts nested arrays and nulls). */
export function fill(el, ...children) {
  el.replaceChildren(h('div', { class: 'page__inner' }, ...children));
  return el;
}

export function textLink(label, onClick, ariaLabel) {
  return h('button', { type: 'button', class: 'text-link', onclick: onClick, 'aria-label': ariaLabel }, label);
}

/** Shows the app bar title once the hero has scrolled away. */
export function revealTitleOnScroll(scroller, bar, threshold = 140) {
  const update = () => bar.classList.toggle('is-scrolled', scroller.scrollTop > threshold);
  scroller.addEventListener('scroll', update, { passive: true });
  update();
}
