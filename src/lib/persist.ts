// Saved documents. `boot()` loads them all once, then each store registers the part it wants to keep.
import type { Store } from './store.ts';
import { bridge } from '../bridge/index.ts';
import { toast } from './bus.ts';
import { mend } from './mend.ts';

const SOON = 400, AGAIN = 10_000;
let docs: Record<string, unknown> = {}, first = false;
const pending = new Map<string, () => void>();
/** Documents whose last save failed. The listener hears about it once, until all of them are safe again. */
const failing = new Set<string>();

export async function boot(): Promise<void> { docs = mend(await bridge.store.load()); first = !Object.keys(docs).length; }
export function saved<T>(key: string): T | undefined { return docs[key] as T | undefined; }
/** Nothing had been saved when the app started: somebody is here for the first time. */
export const isFirstStart = (): boolean => first;

function complain(key: string, e: unknown): void {
  const news = !failing.size, x = e as { code?: unknown; name?: unknown } | null; failing.add(key);
  if (news) toast(x?.code === 'ENOSPC' || x?.code === 'EDQUOT' || x?.name === 'QuotaExceededError' ? '磁盘满了，刚才的改动还没存下来' : '刚才的改动没存下来，过一会儿再试');
}

/**
 * Merge the saved document into the store and write the picked part back 400 ms after each change. A save that fails is tried again.
 * One that cannot be read costs its own store and not the start. It is put away under another name, since the next change writes over it.
 */
export function persist<T extends object, P extends object>(store: Store<T>, key: string, pick: (s: T) => P, revive?: (doc: P) => Partial<T>): void {
  const doc = docs[key] as P | undefined;
  if (doc && typeof doc === 'object') try { store.set(revive ? revive(doc) : (doc as unknown as Partial<T>)); } catch (e) { console.error(`document ${key} makes no sense`, e); void bridge.store.save(`${key}-odd`, doc).catch(() => {}); }
  let last: string | undefined = JSON.stringify(pick(store.get()));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = undefined; pending.delete(key);
    const value = pick(store.get()), text = JSON.stringify(value);
    if (text === last) return;
    last = text; docs[key] = value;
    bridge.store.save(key, value).then(() => { failing.delete(key); }, (e: unknown) => {
      if (last !== text) return; // a newer value is on its way already
      last = undefined; wait(AGAIN); complain(key, e);
    });
  };
  const wait = (ms: number) => { if (!timer) { timer = setTimeout(flush, ms); pending.set(key, flush); } };
  store.subscribe(() => wait(SOON));
}
/** Write everything that is still waiting. Called when the window hides or closes. */
export function flushAll(): void { for (const f of [...pending.values()]) f(); }
