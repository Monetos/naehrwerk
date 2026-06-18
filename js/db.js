/* ============================================================
   db.js — schlanker IndexedDB-Wrapper (kein CDN/Paket)
   Stores (§5):
     meta      keyPath 'key'      { key, value }
     entries   keyPath 'id'       + Index 'date'
     favorites keyPath 'id'
     weights   keyPath 'date'     (ein Wert pro Tag, überschreibbar)
     products  keyPath 'barcode'  (Open-Food-Facts-Cache)
   Fällt bei fehlendem IndexedDB auf In-Memory + Warnhinweis zurück.
   ============================================================ */

const DB_NAME = 'naehrwerk';
const DB_VERSION = 1;

export const state = { inMemory: false, reason: '' };

/* ---------- low-level IndexedDB backend ---------- */
function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined' || !indexedDB) return reject(new Error('IndexedDB n/a'));
    let req;
    try { req = indexedDB.open(DB_NAME, DB_VERSION); }
    catch (e) { return reject(e); }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('entries')) {
        const s = db.createObjectStore('entries', { keyPath: 'id' });
        s.createIndex('date', 'date', { unique: false });
      }
      if (!db.objectStoreNames.contains('favorites')) db.createObjectStore('favorites', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('weights')) db.createObjectStore('weights', { keyPath: 'date' });
      if (!db.objectStoreNames.contains('products')) db.createObjectStore('products', { keyPath: 'barcode' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('open error'));
    req.onblocked = () => reject(new Error('blocked'));
  });
}

function reqP(r) {
  return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}

function idbBackend(db) {
  const tx = (store, mode) => db.transaction(store, mode).objectStore(store);
  return {
    async get(store, key) { return reqP(tx(store).get(key)); },
    async put(store, val) { return reqP(tx(store, 'readwrite').put(val)); },
    async del(store, key) { return reqP(tx(store, 'readwrite').delete(key)); },
    async all(store) { return reqP(tx(store).getAll()); },
    async byIndex(store, index, lower, upper) {
      const range = (lower != null && upper != null) ? IDBKeyRange.bound(lower, upper)
        : (lower != null ? IDBKeyRange.lowerBound(lower) : null);
      return reqP(tx(store).index(index).getAll(range));
    },
    async clear(store) { return reqP(tx(store, 'readwrite').clear()); }
  };
}

/* ---------- in-memory fallback (gleiche API) ---------- */
function memBackend() {
  const m = { meta: new Map(), entries: new Map(), favorites: new Map(), weights: new Map(), products: new Map() };
  const keyOf = { meta: 'key', entries: 'id', favorites: 'id', weights: 'date', products: 'barcode' };
  return {
    async get(store, key) { return m[store].get(key) || undefined; },
    async put(store, val) { m[store].set(val[keyOf[store]], val); return val[keyOf[store]]; },
    async del(store, key) { m[store].delete(key); },
    async all(store) { return [...m[store].values()]; },
    async byIndex(store, index, lower, upper) {
      return [...m[store].values()].filter((v) => {
        const x = v[index];
        if (lower != null && upper != null) return x >= lower && x <= upper;
        if (lower != null) return x >= lower;
        return true;
      });
    },
    async clear(store) { m[store].clear(); }
  };
}

/* ---------- init ---------- */
let backend = null;
export const ready = (async () => {
  try {
    const db = await openDB();
    backend = idbBackend(db);
    // Test-Schreibvorgang, um Storage-Blockaden (z. B. private Modi) zu erkennen
    await backend.put('meta', { key: '__probe', value: 1 });
    await backend.del('meta', '__probe');
  } catch (e) {
    backend = memBackend();
    state.inMemory = true;
    state.reason = (e && e.message) || String(e);
  }
  return state;
})();

async function be() { if (!backend) await ready; return backend; }
const safe = async (fn, fallback) => { try { return await fn(); } catch (e) { return fallback; } };

/* ============================================================
   High-level API
   ============================================================ */

/* meta */
export async function getMeta(key, fallback = null) {
  const b = await be();
  return safe(async () => { const r = await b.get('meta', key); return r ? r.value : fallback; }, fallback);
}
export async function setMeta(key, value) {
  const b = await be();
  return safe(() => b.put('meta', { key, value }), false);
}
export async function delMeta(key) { const b = await be(); return safe(() => b.del('meta', key)); }

/* entries */
export async function addEntry(obj) {
  const b = await be();
  return safe(() => b.put('entries', obj), false);
}
export async function getEntriesByDate(date) {
  const b = await be();
  const list = await safe(() => b.byIndex('entries', 'date', date, date), []);
  return (list || []).sort((a, z) => (a.ts || 0) - (z.ts || 0));
}
export async function getEntriesRange(from, to) {
  const b = await be();
  const list = await safe(() => b.byIndex('entries', 'date', from, to), []);
  return (list || []).sort((a, z) => (a.date < z.date ? -1 : a.date > z.date ? 1 : (a.ts || 0) - (z.ts || 0)));
}
export async function allEntries() { const b = await be(); return safe(() => b.all('entries'), []); }
export async function deleteEntry(id) { const b = await be(); return safe(() => b.del('entries', id), false); }

/* favorites */
export async function getFavorites() {
  const b = await be();
  const list = await safe(() => b.all('favorites'), []);
  return (list || []).sort((a, z) => (a.ts || 0) - (z.ts || 0));
}
export async function putFavorite(f) { const b = await be(); return safe(() => b.put('favorites', f), false); }
export async function deleteFavorite(id) { const b = await be(); return safe(() => b.del('favorites', id), false); }

/* weights (ein Wert pro Tag, überschreibbar) */
export async function putWeight(w) { const b = await be(); return safe(() => b.put('weights', w), false); }
export async function getWeights() {
  const b = await be();
  const list = await safe(() => b.all('weights'), []);
  return (list || []).sort((a, z) => (a.date < z.date ? -1 : 1));
}
export async function deleteWeight(date) { const b = await be(); return safe(() => b.del('weights', date), false); }

/* products (OFF-Cache) */
export async function getProduct(barcode) { const b = await be(); return safe(() => b.get('products', barcode), undefined); }
export async function putProduct(p) { const b = await be(); return safe(() => b.put('products', p), false); }

/* Wartung */
export async function clearAll() {
  const b = await be();
  for (const s of ['meta', 'entries', 'favorites', 'weights', 'products']) await safe(() => b.clear(s));
}
