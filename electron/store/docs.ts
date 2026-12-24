// Saved documents: one JSON file per key. Every write is complete or did not happen.
import fs from 'node:fs';
import path from 'node:path';
import { codeOf, discard, readText, rename, sweep, writeBeside, writeWhole } from './files.ts';

export type Docs = Record<string, unknown>;
const KEY = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
export const goodKey = (k: unknown): k is string => typeof k === 'string' && KEY.test(k) && !/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(k);

interface Slot { version: number; text: string; writing?: Promise<void>; onDisk: number }
/** What a person should hear of: read later and not saved until then, taken from a backup, or gone. */
export type Mishap = 'held' | 'rescued' | 'lost';
export interface DocsMore { /** One document out of the backups, for when its own two files are damaged. */ rescue?(key: string): unknown; tell?(what: Mishap, key: string): void }

export function createDocs(dir: string, log: (m: string) => void = () => {}, more: DocsMore = {}) {
  const slots = new Map<string, Slot>(); let frozen = false, count = 0;
  /** Documents the disk would not hand over. What is in them is newer than any copy, so nothing is written over them. */
  const held = new Set<string>();
  const fileOf = (key: string) => path.join(dir, `${key}.json`);
  const listeners = new Set<(key: string, value: unknown) => void>();
  sweep(dir);

  /** The file under its final name, with the previous version kept beside it. Both renames are atomic. */
  function swap(key: string, tmp: string): void {
    const file = fileOf(key);
    try { try { rename(file, `${file}.bak`); } catch (e) { if (codeOf(e) !== 'ENOENT') throw e; } rename(tmp, file); } catch (e) { discard(tmp); throw e; }
  }
  const tmpName = (key: string) => `${fileOf(key)}.${process.pid}-${++count}.tmp`;
  function writeSync(key: string, s: Slot): void { const tmp = tmpName(key); writeBeside(tmp, s.text); swap(key, tmp); s.onDisk = s.version; }
  async function write(key: string, s: Slot): Promise<void> {
    while (s.onDisk !== s.version && slots.get(key) === s) {
      const version = s.version, tmp = tmpName(key);
      try { await fs.promises.mkdir(dir, { recursive: true }); const h = await fs.promises.open(tmp, 'w'); try { await h.writeFile(s.text); await h.sync(); } finally { await h.close(); } } catch (e) { discard(tmp); throw e; }
      // A synchronous flush may have written something newer while this one was on its way.
      if (s.onDisk >= version || slots.get(key) !== s) { discard(tmp); continue; }
      swap(key, tmp); s.onDisk = version;
    }
  }

  const parse = (text: string | undefined): unknown => { try { return text === undefined ? undefined : JSON.parse(text) as unknown; } catch { return undefined; } };
  function read(key: string): unknown {
    const file = fileOf(key), older = () => { try { return readText(`${file}.bak`); } catch { return undefined; } }; let text: string | undefined;
    try { text = held.has(key) ? fs.readFileSync(file, 'utf8') : readText(file); } catch (e) {
      if (!held.has(key)) { held.add(key); log(`document ${key} cannot be read now (${codeOf(e)}), so it is not saved either`); more.tell?.('held', key); }
      return parse(older());
    }
    const now = parse(text); if (now !== undefined) return now;
    const copy = older(); let value = parse(copy); if (text === undefined && copy === undefined) return undefined;
    const spare = value === undefined; if (spare) value = more.rescue?.(key);
    // Without the file itself, the power went out between the two renames. That is what the copy is for.
    if (text !== undefined || spare) log(`document ${key} was unreadable, ${value === undefined ? 'no earlier copy' : spare ? 'a backup is used' : 'the earlier copy is used'}`);
    for (const [bad, f] of [[text !== undefined, file], [spare && copy !== undefined, `${file}.bak`]] as const) if (bad) try { rename(f, `${f}.corrupt`); } catch { /* keep going */ }
    if (value !== undefined) try { writeWhole(file, JSON.stringify(value)); } catch { /* read-only disk */ }
    if (spare) more.tell?.(value === undefined ? 'lost' : 'rescued', key);
    return value;
  }
  /** Every document there is, also one of which only the earlier copy is left. */
  function names(): Set<string> { let l: string[] = []; try { l = fs.readdirSync(dir); } catch { /* first start */ } return new Set(l.map((n) => /^(.+)\.json(\.bak)?$/.exec(n)?.[1]).filter(goodKey)); }

  const docs = {
    /** For the page. After a restore this is the moment it may save again. */
    load(): Docs { frozen = false; held.clear(); return docs.all(); },
    all(): Docs {
      const out: Docs = {};
      for (const key of names()) { const s = slots.get(key), v = s ? JSON.parse(s.text) as unknown : read(key); if (v !== undefined) out[key] = v; }
      return out;
    },
    get(key: string): unknown { const s = slots.get(key); return s ? JSON.parse(s.text) : goodKey(key) ? read(key) : undefined; },
    /** Resolves when the value is safely on disk. A save that arrives meanwhile simply replaces it. */
    save(key: string, text: string): Promise<void> {
      if (!goodKey(key)) return Promise.reject(new Error(`bad document name: ${key}`));
      if (frozen || held.has(key)) return Promise.resolve();
      const value = JSON.parse(text) as unknown;
      let s = slots.get(key); if (!s) slots.set(key, (s = { version: 0, text, onDisk: 0 }));
      s.version++; s.text = text;
      for (const l of listeners) l(key, value);
      const slot = s; return (slot.writing ??= write(key, slot).finally(() => { slot.writing = undefined; }));
    },
    saveSync(key: string, text: string): void {
      if (!goodKey(key) || frozen || held.has(key)) return;
      const value = JSON.parse(text) as unknown;
      let s = slots.get(key); if (!s) slots.set(key, (s = { version: 0, text, onDisk: 0 }));
      s.version++; s.text = text; writeSync(key, s);
      for (const l of listeners) l(key, value);
    },
    /** Everything still on its way, now. For quitting. */
    flushSync(): void { for (const [key, s] of slots) if (s.onDisk !== s.version) try { writeSync(key, s); } catch (e) { log(`flush ${key}: ${(e as Error).message}`); } },
    /**
     * Replaces everything, or nothing when it fails. The page still holds the old values, so afterwards it may not save until
     * it has loaded again.
     */
    async replace(next: Docs): Promise<void> {
      for (let w; (w = [...slots.values()].flatMap((s) => s.writing ?? [])).length;) await Promise.allSettled(w);
      // From here on nothing waits for anything, so no save can come in between.
      const ready: [key: string, tmp: string][] = [], undo: (() => void)[] = [], away: string[] = [], gone = [...names()].filter((key) => !(key in next));
      try {
        for (const [key, value] of Object.entries(next)) if (goodKey(key)) { const tmp = tmpName(key); writeBeside(tmp, JSON.stringify(value)); ready.push([key, tmp]); }
        for (const [key, tmp] of ready) {
          const file = fileOf(key);
          if (fs.existsSync(file)) { rename(file, `${file}.bak`); undo.push(() => rename(`${file}.bak`, file)); } else undo.push(() => fs.rmSync(file, { force: true }));
          rename(tmp, file);
        }
        for (const key of gone) for (const file of [`${fileOf(key)}.bak`, fileOf(key)]) if (fs.existsSync(file)) { const tmp = tmpName(key); rename(file, tmp); away.push(tmp); undo.push(() => rename(tmp, file)); }
      } catch (e) {
        for (const back of undo.reverse()) try { back(); } catch (x) { log(`restore, going back: ${(x as Error).message}`); }
        for (const [, tmp] of ready) discard(tmp);
        throw e;
      }
      for (const tmp of away) discard(tmp);
      slots.clear(); held.clear(); frozen = true;
      for (const key of [...Object.keys(next), ...gone]) for (const l of listeners) l(key, next[key]);
    },
    keys(): string[] { try { return fs.readdirSync(dir).map((n) => /^(.+)\.json$/.exec(n)?.[1]).filter(goodKey); } catch { return []; } },
    onSave(cb: (key: string, value: unknown) => void): void { listeners.add(cb); },
  };
  return docs;
}
export type DocStore = ReturnType<typeof createDocs>;
