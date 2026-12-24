// Page timers slow down to once a second when the window is covered. The player's come from a worker, which is left alone.
export interface Clock { now(): number; after(ms: number, fn: () => void): () => void; every(ms: number, fn: () => void): () => void }

export function createClock(): Clock {
  const jobs = new Map<number, { fn: () => void; again: boolean; ms: number; plain?: ReturnType<typeof setTimeout> }>();
  let serial = 0, worker: Worker | null = null;
  const run = (id: number) => { const j = jobs.get(id); if (!j) return; if (!j.again) jobs.delete(id); j.fn(); };
  const plain = (id: number) => { const j = jobs.get(id)!; j.plain = j.again ? setInterval(() => run(id), j.ms) : setTimeout(() => run(id), j.ms); };
  // Hired with the first job: a window that only looks on never starts one.
  let asked = false;
  const hire = () => {
    asked = true;
    try {
      worker = new Worker(new URL('./clock.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<number>) => run(e.data);
      worker.onerror = () => { worker = null; for (const id of [...jobs.keys()]) if (jobs.get(id)!.plain === undefined) plain(id); };
    } catch { worker = null; }
  };
  const add = (ms: number, fn: () => void, again: boolean) => {
    if (!asked) hire();
    const id = ++serial; jobs.set(id, { fn, again, ms: Math.max(0, ms) });
    if (worker) worker.postMessage({ id, ms: Math.max(0, ms), again }); else plain(id);
    return () => { const j = jobs.get(id); if (!j) return; jobs.delete(id); if (j.plain !== undefined) clearTimeout(j.plain); else worker?.postMessage({ id }); };
  };
  return { now: () => Date.now(), after: (ms, fn) => add(ms, fn, false), every: (ms, fn) => add(ms, fn, true) };
}
