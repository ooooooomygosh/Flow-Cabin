// The colour of every sleeve, read once in the background and remembered, for spines and the rainbow order.
import { useEffect } from 'react';
import { persist } from '../lib/persist.ts';
import { cloth } from '../lib/sleeve.ts';
import { createStore } from '../lib/store.ts';
import { hexToLch, peekTint, tintOf } from '../lib/tint.ts';
import type { Album } from '../shared/types.ts';
import { hash } from './model.ts';

export interface Tone { paint: string; hue: number | null; light: number }
/** Cover address (hashed) → paint and hue. */
const tones = createStore<{ by: Record<string, [string, number | null]> }>({ by: {} });
export const initTones = (): void => persist(tones, 'library-tones', (s) => s, (d) => ({ by: d.by && typeof d.by === 'object' ? d.by : {} }));

const keys = new Map<string, string>();
const key = (src: string) => { let k = keys.get(src); if (!k) { if (keys.size > 20000) keys.clear(); keys.set(src, (k = hash(src))); } return k; };

const made = new Map<string, Tone>();
const tone = (paint: string, hue: number | null): Tone => { const k = `${paint}${hue}`; let t = made.get(k); if (!t) made.set(k, (t = { paint, hue, light: hexToLch(paint)[0] })); return t; };
/** undefined until the cover has been read. */
export function toneOf(a: Album & { tint?: string }): Tone | undefined {
  if (!a.cover) { const c = cloth(a.title), [, C, h] = hexToLch(c); return tone(c, C > .02 ? Math.round(h) : null); }
  const hit = tones.get().by[key(a.cover)]; if (hit) return tone(hit[0], hit[1]);
  const t = peekTint(a.cover); if (t) return tone(t.paint, t.hue ?? null);
  if (a.tint && /^#[0-9a-f]{6}$/i.test(a.tint)) { const [, C, h] = hexToLch(a.tint); return tone(a.tint, C > .025 ? Math.round(h) : null); }
  return undefined;
}

let queue: string[] = [], running = 0, found: Record<string, [string, number | null]> = {}, timer: ReturnType<typeof setTimeout> | undefined;
function flush(): void { timer = undefined; const add = found; found = {}; if (Object.keys(add).length) tones.set((s) => ({ by: { ...s.by, ...add } })); }
function pump(): void {
  while (running < 4 && queue.length) {
    const src = queue.shift()!; running++;
    void tintOf(src).then((t) => { if (peekTint(src)) { found[key(src)] = [t.paint, t.hue ?? null]; timer ??= setTimeout(flush, 350); } }).finally(() => { running--; if (queue.length) pump(); else if (!running && timer) { clearTimeout(timer); flush(); } });
  }
}
/** Reads the missing colours while `on`. Returns a value that changes whenever new colours arrive. */
export function useTones(albums: Album[], on: boolean): object {
  const by = tones.use((s) => s.by);
  useEffect(() => { if (!on) return; const have = tones.get().by; queue = albums.flatMap((a) => (a.cover && !have[key(a.cover)] ? [a.cover] : [])); pump(); return () => { queue = []; }; }, [albums, on]);
  return by;
}
