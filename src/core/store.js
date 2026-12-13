// Minimal immutable store. One source of truth for the whole prototype:
// screens subscribe to the slices they render and re-render only those.

export function createStore(initial) {
  let state = initial;
  const subscribers = new Set();

  const store = {
    get: () => state,

    set(updater, meta) {
      const prev = state;
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (next === prev || next == null) return;
      state = next;
      for (const fn of [...subscribers]) {
        try {
          fn(state, prev, meta);
        } catch (err) {
          console.error('[store] subscriber failed', err);
        }
      }
    },

    subscribe(fn) {
      subscribers.add(fn);
      return () => subscribers.delete(fn);
    },

    /** Calls fn(value, previous) whenever selector(state) changes. */
    watch(selector, fn, equals = Object.is) {
      let current = selector(state);
      return store.subscribe((s) => {
        const value = selector(s);
        if (equals(value, current)) return;
        const previous = current;
        current = value;
        fn(value, previous);
      });
    },
  };

  return store;
}

export const shallowEqual = (a, b) => {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => Object.is(a[k], b[k]));
};

export const arrayEqual = (a, b) =>
  a === b || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => Object.is(v, b[i])));
