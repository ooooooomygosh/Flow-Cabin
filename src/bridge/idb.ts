// A small IndexedDB wrapper for the browser build. Private windows may refuse storage: then memory has to do.
const STORES = ['docs', 'backups', 'files', 'songs', 'covers', 'lyrics'] as const;
export type StoreName = (typeof STORES)[number];

let opening: Promise<IDBDatabase | null> | undefined;
const memory = new Map<StoreName, Map<string, unknown>>(STORES.map((s) => [s, new Map()]));

function open(): Promise<IDBDatabase | null> {
  return (opening ??= new Promise((done) => {
    try {
      const r = indexedDB.open('flow-cabin', 1);
      r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
      r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opening = undefined; }; done(r.result); };
      r.onerror = () => done(null); r.onblocked = () => done(null);
    } catch { done(null); }
  }));
}
async function run<T>(s: StoreName, mode: IDBTransactionMode, job: (o: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = (await open())!;
  return new Promise((done, fail) => { const tx = db.transaction(s, mode), r = job(tx.objectStore(s)); tx.oncomplete = () => done(r.result as T); tx.onerror = tx.onabort = () => fail(tx.error ?? r.error); });
}
export const idb = {
  async get<T>(s: StoreName, k: string): Promise<T | undefined> { return (await open()) ? run(s, 'readonly', (o) => o.get(k)) : (memory.get(s)!.get(k) as T | undefined); },
  async all<T>(s: StoreName): Promise<T[]> { return (await open()) ? run(s, 'readonly', (o) => o.getAll()) : ([...memory.get(s)!.values()] as T[]); },
  async keys(s: StoreName): Promise<string[]> { return (await open()) ? run(s, 'readonly', (o) => o.getAllKeys()) : [...memory.get(s)!.keys()]; },
  async put(s: StoreName, k: string, v: unknown): Promise<void> { if (await open()) await run(s, 'readwrite', (o) => o.put(v, k)); else memory.get(s)!.set(k, v); },
  async del(s: StoreName, k: string): Promise<void> { if (await open()) await run(s, 'readwrite', (o) => o.delete(k)); else memory.get(s)!.delete(k); },
};
