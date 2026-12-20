// Tiny IndexedDB wrapper. All data stays on this iPad.
const DB_NAME = 'tailorpad';
const DB_VERSION = 1;
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('families')) {
        const s = db.createObjectStore('families', { keyPath: 'id' });
        s.createIndex('phone', 'phone', { unique: false });
      }
      if (!db.objectStoreNames.contains('orders')) {
        const s = db.createObjectStore('orders', { keyPath: 'id' });
        s.createIndex('familyId', 'familyId', { unique: false });
        s.createIndex('status', 'status', { unique: false });
      }
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'key' });
      // Photos and drawings live apart from orders so order lists stay fast.
      if (!db.objectStoreNames.contains('images')) db.createObjectStore('images', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

function tx(store, mode, fn) {
  return open().then(db => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let out;
    const r = fn(s);
    if (r && 'onsuccess' in r) r.onsuccess = () => { out = r.result; };
    t.oncomplete = () => resolve(out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}

export const db = {
  get: (store, id) => tx(store, 'readonly', s => s.get(id)),
  all: (store) => tx(store, 'readonly', s => s.getAll()),
  put: (store, obj) => tx(store, 'readwrite', s => s.put(obj)).then(() => obj),
  del: (store, id) => tx(store, 'readwrite', s => s.delete(id)),
  clear: (store) => tx(store, 'readwrite', s => s.clear()),
  async getKV(key, fallback) {
    const r = await tx('kv', 'readonly', s => s.get(key));
    return r ? r.value : fallback;
  },
  setKV: (key, value) => tx('kv', 'readwrite', s => s.put({ key, value })),
  async persist() {
    // Ask Safari not to evict our data.
    try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch (e) {}
    return false;
  },
};

// ---------- Images ----------
const imgCache = new Map();
export async function saveImage(dataUrl) {
  const id = uid('img_');
  await db.put('images', { id, data: dataUrl, at: Date.now() });
  imgCache.set(id, dataUrl);
  return id;
}
export async function loadImage(id) {
  if (!id) return null;
  if (imgCache.has(id)) return imgCache.get(id);
  const r = await db.get('images', id);
  if (r) imgCache.set(id, r.data);
  return r ? r.data : null;
}
export async function deleteImage(id) {
  if (!id) return;
  imgCache.delete(id);
  await db.del('images', id);
}
// Fill <img data-img="id"> tags inside root.
export function hydrateImages(root) {
  root.querySelectorAll('img[data-img]').forEach(async el => {
    const src = await loadImage(el.dataset.img);
    if (src) el.src = src;
  });
}

export function uid(prefix = '') {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
