// Navigation: one stack per bottom tab (like Telegram's per-tab fragments),
// slide transitions for push/pop and a fade for tab switches.
//
// Screen contract (returned by a registry factory `(app, params) => screen`):
//   { el, chrome?: { nav?: boolean, mini?: boolean, status?: 'light'|'dark' },
//     onShow?(), onHide?(), destroy?(), onReselect?() }

import { Emitter } from './emitter.js';
import { prefersReducedMotion } from './dom.js';

const DURATION = 320;

export function createRouter({ host, registry, roots, app }) {
  const events = new Emitter();
  const stacks = new Map();
  let tab = null;

  const stackOf = (t = tab) => stacks.get(t) || [];
  const top = (t = tab) => {
    const st = stackOf(t);
    return st[st.length - 1] || null;
  };
  const duration = () => (prefersReducedMotion() ? 0 : DURATION);

  function make(name, params = {}) {
    const factory = registry[name];
    if (!factory) throw new Error(`Unknown screen "${name}"`);
    const screen = factory(app, params);
    screen.name = name;
    screen.params = params;
    screen.el.classList.add('screen');
    screen.el.dataset.screen = name;
    return screen;
  }

  function emit(type) {
    events.emit('change', { type, tab, screen: top() });
  }

  function destroy(screen) {
    clearTimeout(screen._hideTimer);
    screen.onHide?.();
    screen.destroy?.();
    screen.el.remove();
  }

  function switchTab(next) {
    if (!roots[next]) return;
    if (next === tab) {
      if (stackOf().length > 1) popToRoot();
      else top()?.onReselect?.();
      return;
    }
    const prev = top();
    if (prev) {
      prev.el.hidden = true;
      prev.onHide?.();
    }
    tab = next;
    if (!stacks.has(next)) {
      const root = make(roots[next]);
      stacks.set(next, [root]);
      host.append(root.el);
    }
    const current = top();
    clearTimeout(current._hideTimer);
    current.el.hidden = false;
    current.el.inert = false;
    current.el.classList.remove('screen--behind', 'screen--enter', 'screen--leave');
    if (duration()) current.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
    current.onShow?.();
    emit('tab');
  }

  function push(name, params = {}) {
    const prev = top();
    const screen = make(name, params);
    stackOf().push(screen);
    screen.el.classList.add('screen--enter');
    host.append(screen.el);
    if (prev) {
      prev.el.classList.add('screen--behind');
      prev.el.inert = true;
      clearTimeout(prev._hideTimer);
      prev._hideTimer = setTimeout(() => {
        prev.el.hidden = true;
        prev.onHide?.();
      }, duration() + 30);
    }
    void screen.el.offsetWidth; // commit the off-screen start position
    screen.el.classList.remove('screen--enter');
    screen.onShow?.();
    emit('push');
    return screen;
  }

  function pop() {
    const stack = stackOf();
    if (stack.length < 2) return false;
    const leaving = stack.pop();
    const prev = top();
    clearTimeout(prev._hideTimer);
    const wasHidden = prev.el.hidden;
    prev.el.hidden = false;
    prev.el.inert = false;
    if (wasHidden) void prev.el.offsetWidth;
    prev.el.classList.remove('screen--behind');
    if (wasHidden) prev.onShow?.();
    leaving.el.inert = true;
    leaving.el.classList.add('screen--leave');
    leaving.onHide?.();
    setTimeout(() => {
      leaving.destroy?.();
      leaving.el.remove();
    }, duration() + 30);
    emit('pop');
    return true;
  }

  /** Pops until `screen` is on top (no-op if it is not in the current stack). */
  function popTo(screen) {
    const stack = stackOf();
    const index = stack.indexOf(screen);
    if (index < 0 || index === stack.length - 1) return;
    while (stack.length > index + 2) destroy(stack.splice(stack.length - 2, 1)[0]);
    pop();
  }

  function popToRoot() {
    const stack = stackOf();
    if (stack.length > 1) popTo(stack[0]);
  }

  /** Replace the top screen without a back step (e.g. "Create playlist" → playlist). */
  function replace(name, params = {}) {
    const stack = stackOf();
    const old = stack.pop();
    const screen = make(name, params);
    stack.push(screen);
    host.append(screen.el);
    screen.onShow?.();
    if (old) {
      if (duration()) {
        screen.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
      }
      setTimeout(() => destroy(old), 210);
    }
    emit('replace');
    return screen;
  }

  function reset() {
    for (const stack of stacks.values()) stack.forEach(destroy);
    stacks.clear();
    tab = null;
  }

  function find(predicate) {
    return stackOf().find(predicate) || null;
  }

  return {
    get tab() {
      return tab;
    },
    top,
    push,
    pop,
    popTo,
    popToRoot,
    replace,
    switchTab,
    reset,
    find,
    depth: () => stackOf().length,
    on: (type, fn) => events.on(type, fn),
  };
}
