import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const MINUTE = 60_000, DAY = 86_400_000;
const KEEP_FILES = 3000, KEEP_DAYS = 90, KEEP_IN_MEMORY = 300;

interface Entry { at: number; ttl: number; value: unknown }
export interface Remember<T> {
  /** Name of the drawer; `clear` empties drawers by prefix. */
  group: string;
  key: string;
  ttl: number | ((value: T) => number);
  disk?: boolean;
  /** Use an old copy when the network fails. */
  stale?: boolean;
}

/** Memory first, then one small file per answer. Identical requests in flight share one answer. */
export function createCache(dir: string, now: () => number = Date.now) {
  const memory = new Map<string, Entry>(), flying = new Map<string, Promise<unknown>>();
  let tidied = false;
  /** Bumped by `clear`, so an answer asked for before signing out is not kept after it. */
  let era = 0;
  const name = (group: string, key: string) => `${group}-${createHash('sha1').update(key).digest('hex').slice(0, 24)}`;

  function keep(id: string, entry: Entry) {
    memory.delete(id);
    memory.set(id, entry);
    if (memory.size > KEEP_IN_MEMORY) memory.delete(memory.keys().next().value!);
  }
  async function read(id: string, disk: boolean): Promise<Entry | undefined> {
    const hit = memory.get(id);
    if (hit || !disk) return hit;
    try {
      const e = JSON.parse(await readFile(join(dir, `${id}.json`), 'utf8')) as Entry;
      if (typeof e?.at !== 'number' || typeof e.ttl !== 'number' || !('value' in e)) return undefined;
      keep(id, e);
      return e;
    } catch { return undefined; }
  }
  async function write(id: string, entry: Entry) {
    try {
      await mkdir(dir, { recursive: true });
      const file = join(dir, `${id}.json`), temp = `${file}.${process.pid}.tmp`;
      await writeFile(temp, JSON.stringify(entry));
      await rename(temp, file);
      if (!tidied) { tidied = true; await tidy(); }
    } catch { /* A full or read-only disk only costs speed. */ }
  }
  async function tidy() {
    const files = await Promise.all((await readdir(dir)).map(async (f) => ({ f, at: (await stat(join(dir, f)).catch(() => null))?.mtimeMs ?? 0 })));
    files.sort((a, b) => b.at - a.at);
    await Promise.all(files.filter((x, i) => i >= KEEP_FILES || now() - x.at > KEEP_DAYS * DAY).map((x) => rm(join(dir, x.f), { force: true })));
  }

  async function put<T>(o: Remember<T>, value: T): Promise<void> {
    const id = name(o.group, o.key), ttl = typeof o.ttl === 'function' ? o.ttl(value) : o.ttl;
    if (ttl <= 0) return;
    const entry = { at: now(), ttl, value };
    keep(id, entry);
    if (o.disk) await write(id, entry);
  }

  return {
    /** Files an answer that came without a question, for example a better one that arrived late. */
    put,
    async remember<T>(o: Remember<T>, work: () => Promise<T>): Promise<T> {
      const id = name(o.group, o.key), old = await read(id, !!o.disk);
      if (old && now() - old.at < old.ttl) return old.value as T;
      const shared = flying.get(id);
      if (shared) return shared as Promise<T>;
      const started = era;
      let task: Promise<T> | undefined;
      task = Promise.resolve().then(async () => {
        try {
          const value = await work();
          if (started === era) await put(o, value);
          return value;
        } catch (error) {
          if (o.stale && old) return old.value as T;
          throw error;
        } finally { if (flying.get(id) === task) flying.delete(id); }
      });
      flying.set(id, task);
      return task;
    },
    async clear(prefix: string): Promise<void> {
      era++;
      for (const id of [...memory.keys()]) if (id.startsWith(prefix)) memory.delete(id);
      for (const id of [...flying.keys()]) if (id.startsWith(prefix)) flying.delete(id);
      const files = await readdir(dir).catch(() => [] as string[]);
      await Promise.all(files.filter((f) => f.startsWith(prefix)).map((f) => rm(join(dir, f), { force: true })));
    },
  };
}
export type Cache = ReturnType<typeof createCache>;
