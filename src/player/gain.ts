// Loudness and hand-over arithmetic.
import { recordId } from '../shared/loose.ts';
import type { Track } from '../shared/types.ts';

export const fromDb = (db: number) => 10 ** (db / 20);
/** The slider is felt, not measured: squaring makes half way sound like half. */
export const volumeGain = (v: number, muted: boolean) => (muted ? 0 : Math.max(0, Math.min(1, v)) ** 2);

/**
 * ReplayGain as a factor. Album gain keeps the quiet song on a record quiet; the track's own gain is for mixed queues.
 * Untagged files are left alone. A boost never pushes the peak over full scale, and an unknown peak counts as full scale.
 */
export function levelGain(t: Track, album: boolean): number {
  const db = album ? t.albumGain ?? t.gain : t.gain ?? t.albumGain;
  if (db == null || !Number.isFinite(db)) return 1;
  const peak = t.peak != null && Number.isFinite(t.peak) && t.peak > 0 ? t.peak : 1;
  return Math.min(fromDb(Math.max(-24, Math.min(24, db))), Math.max(1 / peak, 0.05));
}

/** Names the record a track belongs to. Falls back to the printed album when there is no id. */
export const recordOf = (t: Track): string => recordId(t) ?? (t.album ? `${t.source}|${t.album}|${t.artists[0] ?? ''}` : t.id);
/** b follows a on the same record. */
export function continues(a: Track, b: Track): boolean {
  if (a.id === b.id || recordOf(a) !== recordOf(b)) return false;
  if (a.no == null || b.no == null) return true;
  const da = a.disc ?? 1, db = b.disc ?? 1;
  return da === db ? b.no === a.no + 1 : db === da + 1 && b.no === 1;
}
/** Seconds of crossfade between two tracks, 0 for back to back. A song never spends more than a third of itself in a fade. */
export function crossSeconds(a: Track, b: Track, setting: number, lenA: number, lenB: number): number {
  if (!(setting > 0) || a.id === b.id || continues(a, b)) return 0;
  const cap = Math.min(...[lenA, lenB].filter((n) => n > 0)) / 3;
  const x = Math.min(setting, 15, Number.isFinite(cap) ? cap : setting);
  return x < 0.3 ? 0 : x;
}

/** sin/cos tables: the two squares always add up to one. `from` scales a fade that starts below full level. */
export function powerCurve(rise: boolean, from = 1, n = 129): Float32Array<ArrayBuffer> {
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const a = (i / (n - 1)) * (Math.PI / 2); c[i] = from * (rise ? Math.sin(a) : Math.cos(a)); }
  c[rise ? 0 : n - 1] = 0; if (rise) c[n - 1] = from;
  return c;
}
