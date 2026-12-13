// IndexedDB blob store for audio files and cover pictures imported from the
// device, so imported songs survive a reload of the prototype.

const DB_NAME = 'tg-music-prototype';
const STORE = 'blobs';
let dbPromise = null;
const urlCache = new Map();

function open() {
  if (!('indexedDB' in window)) return Promise.reject(new Error('IndexedDB unavailable'));
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function run(mode, fn) {
  return open().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(req?.result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export const putBlob = (key, blob) => run('readwrite', (s) => s.put(blob, key));
export const getBlob = (key) => run('readonly', (s) => s.get(key));
export const deleteBlob = (key) => run('readwrite', (s) => s.delete(key));

export async function clearBlobs() {
  for (const url of urlCache.values()) URL.revokeObjectURL(url);
  urlCache.clear();
  try {
    await run('readwrite', (s) => s.clear());
  } catch {
    /* ignore */
  }
}

/** Object URL for a stored blob (cached for the session). */
export async function blobUrl(key) {
  if (urlCache.has(key)) return urlCache.get(key);
  const blob = await getBlob(key).catch(() => null);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  urlCache.set(key, url);
  return url;
}

export function rememberUrl(key, blob) {
  if (urlCache.has(key)) return urlCache.get(key);
  const url = URL.createObjectURL(blob);
  urlCache.set(key, url);
  return url;
}
