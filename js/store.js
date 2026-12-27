// Tout reste sur l'appareil, dans IndexedDB.
export class Store {
  constructor(name) { this.name = name; }
  async open() {
    this.db = await new Promise((ok, ko) => { const q = indexedDB.open(this.name, 1); q.onupgradeneeded = () => { q.result.createObjectStore('rides', { keyPath: 'id' }); q.result.createObjectStore('kv'); }; q.onsuccess = () => ok(q.result); q.onerror = () => ko(q.error); });
    return this;
  }
  run(store, mode, fn) { return new Promise((ok, ko) => { const t = this.db.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => ko(t.error); }); }
  rides() { return this.run('rides', 'readonly', s => s.getAll()); }
  putRides(rs) { return this.run('rides', 'readwrite', s => { for (const r of rs) s.put(r); }); }
  delRide(id) { return this.run('rides', 'readwrite', s => s.delete(id)); }
  get(k) { return this.run('kv', 'readonly', s => s.get(k)); }
  set(k, v) { return this.run('kv', 'readwrite', s => s.put(v, k)); }
}
