// localStorage persistence for the library (metadata only — audio blobs of
// device imports live in IndexedDB, see idb.js).

import { STORAGE_KEY, SCHEMA } from '../domain/constants.js';

const TRANSIENT = new Set(['player']);

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return data && data.schema === SCHEMA ? data : null;
  } catch {
    return null;
  }
}

export function saveState(state) {
  try {
    const out = {};
    for (const [k, v] of Object.entries(state)) if (!TRANSIENT.has(k)) out[k] = v;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(out));
  } catch (err) {
    console.warn('[persist] could not save state', err);
  }
}

export function clearState() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function persistOnChange(store, wait = 400) {
  let timer = 0;
  return store.subscribe((state, prev) => {
    if (state === prev) return;
    clearTimeout(timer);
    timer = setTimeout(() => saveState(store.get()), wait);
  });
}
