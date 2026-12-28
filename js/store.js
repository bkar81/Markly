/* Markly storage: documents, settings and fonts in IndexedDB (falls back to memory). (c) BYK. All Rights Reserved. */
window.Store = (function () {
  const DB = 'markly', VER = 1;
  let dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      if (!('indexedDB' in window)) return rej(new Error('no idb'));
      const r = indexedDB.open(DB, VER);
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains('docs')) db.createObjectStore('docs', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
        if (!db.objectStoreNames.contains('fonts')) db.createObjectStore('fonts', { keyPath: 'name' });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  const mem = { docs: new Map(), kv: new Map(), fonts: new Map() };
  async function tx(store, mode, fn) {
    try {
      const db = await open();
      return await new Promise((res, rej) => {
        const t = db.transaction(store, mode), s = t.objectStore(store);
        const out = fn(s);
        t.oncomplete = () => res(out && 'result' in out ? out.result : out);
        t.onerror = () => rej(t.error);
        t.onabort = () => rej(t.error);
      });
    } catch (e) {
      console.warn('IndexedDB unavailable, using memory', e);
      return null;
    }
  }
  return {
    async allDocs() {
      const r = await tx('docs', 'readonly', s => s.getAll());
      return (r || [...mem.docs.values()]).sort((a, b) => (a.order || 0) - (b.order || 0));
    },
    async putDoc(d) { mem.docs.set(d.id, d); await tx('docs', 'readwrite', s => s.put(d)); },
    async delDoc(id) { mem.docs.delete(id); await tx('docs', 'readwrite', s => s.delete(id)); },
    async get(k) { const r = await tx('kv', 'readonly', s => s.get(k)); return r === null || r === undefined ? mem.kv.get(k) : r; },
    async set(k, v) { mem.kv.set(k, v); await tx('kv', 'readwrite', s => s.put(v, k)); },
    async fonts() { return (await tx('fonts', 'readonly', s => s.getAll())) || [...mem.fonts.values()]; },
    async putFont(f) { mem.fonts.set(f.name, f); await tx('fonts', 'readwrite', s => s.put(f)); },
    async delFont(n) { mem.fonts.delete(n); await tx('fonts', 'readwrite', s => s.delete(n)); },
    settings: {
      key: 'markly.settings',
      load(defaults) { try { return Object.assign({}, defaults, JSON.parse(localStorage.getItem(this.key) || '{}')); } catch (e) { return Object.assign({}, defaults); } },
      save(s) { try { localStorage.setItem(this.key, JSON.stringify(s)); } catch (e) { } }
    }
  };
})();
