// Where the photos lie: an IndexedDB of their own, one record with one WebP each. The saved documents are all read at every start and
// copied into every daily backup, sixty pictures would weigh on both. Here a picture is read when it is looked at, and gone when it is removed.
import type { Photo } from './model.ts';

export interface Kept extends Photo { pic: Blob }
let opening: Promise<IDBDatabase | null> | undefined; const memory = new Map<string, Kept>(); // a private window may refuse: then they last as long as the page

const open = (): Promise<IDBDatabase | null> => (opening ??= new Promise((done) => {
  try {
    const r = indexedDB.open('flow-cabin-album', 1); r.onupgradeneeded = () => { r.result.createObjectStore('photos', { keyPath: 'id' }); };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opening = undefined; }; done(r.result); }; r.onerror = r.onblocked = () => done(null);
  } catch { done(null); }
}));
async function run<T>(mode: IDBTransactionMode, job: (o: IDBObjectStore) => IDBRequest, other: () => T): Promise<T> {
  const db = await open(); if (!db) return other();
  return new Promise((done, fail) => { const tx = db.transaction('photos', mode), r = job(tx.objectStore('photos')); tx.oncomplete = () => done(r.result as T); tx.onerror = tx.onabort = () => fail(tx.error ?? r.error); });
}
export const keep = {
  /** All of them. The pictures come as handles, their bytes stay on the disk until they are shown. */
  all: (): Promise<unknown[]> => run('readonly', (o) => o.getAll(), () => [...memory.values()]),
  put: (k: Kept): Promise<unknown> => run('readwrite', (o) => o.put(k), () => memory.set(k.id, k)),
  del: (id: string): Promise<unknown> => run('readwrite', (o) => o.delete(id), () => memory.delete(id)),
};
