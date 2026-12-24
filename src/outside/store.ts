// Weather, hour, sounds and saved evenings, and the glue that keeps weather and sound in step.
import { createStore } from '../lib/store.ts';
import { persist } from '../lib/persist.ts';
import { ambience, setSound, SOUNDS, type SoundId } from '../ambience/index.ts';
import { player, setSleep } from '../player/index.ts';
import { STYLES, hourNow, scene, type SceneState } from '../scene/state.ts';
import { link, type Air } from './link.ts';
import { LONG, begin, share, sink, type Doze } from './doze.ts';
import { MOST, STARTERS, nameFor, revive, snapshot, type Mix, type Moment } from './mixes.ts';

export type Weather = 'rain' | 'snow' | 'wind';
export interface OutsideState {
  mixes: Mix[];
  /** Level each sound returns to when it is switched on again. */
  last: Partial<Record<SoundId, number>>;
  /** The last rain and the last snow, for the same reason. */
  sky: { rain: number; snow: number };
  /** The evening somebody fell asleep to. It comes back with the next fire. */
  asleep: Moment | null;
}
export const outside = createStore<OutsideState>({ mixes: STARTERS, last: {}, sky: { rain: .3, snow: .45 }, asleep: null });
/** Everything is sinking since `from` and will be silent by then. */
export const night = createStore<{ until: number | null; from: number | null }>({ until: null, from: null });

const airNow = (): Air => { const s = scene.get(); return { rain: s.rain, snow: s.snow, levels: ambience.get().levels }; };
let last: Air = airNow(), busy = false;
/** Runs after any change to either store, whoever made it. */
function settle(): void {
  if (busy) return;
  const now = airNow(), out = link(last, now); busy = true;
  if (out.rain !== now.rain || out.snow !== now.snow) scene.set({ rain: out.rain, snow: out.snow });
  if (out.levels !== now.levels) for (const { id } of SOUNDS) if ((out.levels[id] ?? 0) !== (now.levels[id] ?? 0)) setSound(id, out.levels[id] ?? 0);
  const breeze = .12 + .88 * (out.levels.wind ?? 0); if (Math.abs(breeze - scene.get().wind) > .004) scene.set({ wind: breeze });
  busy = false; last = airNow();
  if (doze) return; // what sinks is not what anybody chose
  const l = ambience.get().levels, { last: keep, sky, asleep } = outside.get(), { rain, snow } = scene.get();
  if (asleep && Object.keys(l).length) outside.set({ asleep: null });
  if ((rain > .02 && rain !== sky.rain) || (snow > .02 && snow !== sky.snow)) outside.set({ sky: { rain: rain > .02 ? rain : sky.rain, snow: snow > .02 ? snow : sky.snow } });
  if (SOUNDS.some(({ id }) => l[id] && l[id] !== keep[id])) outside.set({ last: { ...keep, ...Object.fromEntries(Object.entries(l).filter(([, v]) => v > .02)) } });
}
/** Several things change at once and already belong together. */
function together(job: () => void): void { busy = true; try { job(); } finally { busy = false; last = airNow(); } }

const unit = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : d);
const one = <T,>(v: unknown, all: readonly T[], d: T): T => (all.includes(v as T) ? (v as T) : d);
function reviveScene(d: Partial<SceneState>): Partial<SceneState> {
  const s = scene.get();
  return { style: one(d.style, STYLES.map((x) => x.id), s.style), hour: typeof d.hour === 'number' && d.hour >= 0 && d.hour <= 24 ? d.hour : null, rain: unit(d.rain, s.rain), snow: unit(d.snow, s.snow), wind: unit(d.wind, s.wind), lamp: d.lamp !== false, fps: one(d.fps, [30, 60], s.fps), quality: one(d.quality, ['auto', 'high', 'low'], s.quality) };
}
/** Saved evenings and the one that was slept through are read by the same rules. */
const reviveMoment = (m: unknown): Moment | null => { const one = m && typeof m === 'object' ? revive([{ ...m, name: '' }])?.[0] : null; return one && Object.keys(one.levels).length ? snapshot(one) : null; };
export function initOutside(): void {
  persist(scene, 'scene', (s) => s, reviveScene);
  persist(outside, 'mixes', (s) => s, (d) => ({ mixes: revive(d.mixes) ?? STARTERS, last: d.last && typeof d.last === 'object' ? d.last : {}, sky: { rain: unit(d.sky?.rain, .3) || .3, snow: unit(d.sky?.snow, .45) || .45 }, asleep: reviveMoment(d.asleep) }));
  // The app was closed while everything was sinking: it did go silent.
  if (outside.get().asleep) for (const { id } of SOUNDS) setSound(id, 0);
  last = airNow(); scene.subscribe(settle); ambience.subscribe(settle);
}

/** What one hears of a sound right now. In a hushed house everything is at rest, in the picture too. */
export const heard = (id: SoundId): number => { const a = ambience.get(); return a.muted || a.master <= 0 ? 0 : a.levels[id] ?? 0; };
/** A level set by hand is meant to be heard. */
export function setLevel(id: SoundId, v: number): void { const a = ambience.get(); if (a.muted && v > 0) ambience.set({ muted: false }); setSound(id, tidy(v)); }
const tidy = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 100) / 100;
export function setWeather(k: Weather, v: number): void { if (k === 'wind') setLevel('wind', v); else scene.set({ [k]: tidy(v) }); }
export function toggleWeather(k: Weather): void { if (k === 'wind') toggleSound('wind'); else setWeather(k, scene.get()[k] > 0 ? 0 : outside.get().sky[k]); }

export function toggleSound(id: SoundId): void {
  const a = ambience.get(), v = a.levels[id] ?? 0;
  if (a.muted && v > 0) { ambience.set({ muted: false }); return; } // it is on, only hushed: a click should make it heard
  if (a.muted) ambience.set({ muted: false });
  setSound(id, v > 0 ? 0 : outside.get().last[id] ?? .5);
}
export const momentNow = (): Moment => { const s = scene.get(); return { hour: s.hour, rain: s.rain, snow: s.snow, levels: ambience.get().levels }; };
export function applyMix(m: Moment): void {
  together(() => { scene.set({ hour: m.hour, rain: m.rain, snow: m.snow, wind: .12 + .88 * (m.levels.wind ?? 0) }); for (const { id } of SOUNDS) if ((ambience.get().levels[id] ?? 0) !== (m.levels[id] ?? 0)) setSound(id, m.levels[id] ?? 0); if (ambience.get().muted) ambience.set({ muted: false }); });
}
const edit = (fn: (l: Mix[]) => Mix[]) => outside.set((s) => ({ mixes: fn(s.mixes) }));
export function saveMix(): string {
  const all = outside.get().mixes, id = `m${Date.now().toString(36)}`, m = momentNow(); if (all.length >= MOST) return '';
  edit((l) => [...l, { ...snapshot(m), id, name: nameFor(m, hourNow(null), l.map((x) => x.name)) }]); return id;
}
export const renameMix = (id: string, name: string) => edit((l) => l.map((m) => (m.id === id ? { ...m, name: name.slice(0, 12) } : m)));
export const replaceMix = (id: string) => edit((l) => l.map((m) => (m.id === id ? { ...m, ...snapshot(momentNow()) } : m)));
/** Returns where it was, so it can be put back. */
export function dropMix(id: string): number { const at = outside.get().mixes.findIndex((m) => m.id === id); edit((l) => l.filter((m) => m.id !== id)); return at; }
export const putBack = (m: Mix, at: number) => edit((l) => (l.length >= MOST ? l : [...l.slice(0, at), m, ...l.slice(at)]));

// ── going to sleep ───────────────────────────────────────────────────────
let doze: Doze | null = null, own = false, beat: ReturnType<typeof setInterval> | undefined;
const silent = () => !Object.keys(ambience.get().levels).length;
/** Is there anything that could go out? */
export const canDoze = (): boolean => !silent() || player.get().playing;
/** Fire and sounds sink together with the music's own timer. Without one it is set: twenty minutes. */
export function startDoze(): void {
  if (doze || !canDoze()) return; const now = Date.now(), t = player.get().sleep; own = typeof t !== 'number'; if (own) setSleep(LONG);
  const until = typeof t === 'number' ? t : now + LONG * 60_000; if (!silent()) outside.set({ asleep: snapshot(momentNow()) });
  doze = begin(ambience.get().levels, now, until); night.set({ until, from: now }); beat = setInterval(sinkNow, 4000);
}
function sinkNow(): void {
  if (!doze) return; const now = Date.now(), t = player.get().sleep;
  if (typeof t === 'number' && Math.abs(t - doze.until) > 1500) { doze = { ...begin(ambience.get().levels, now, t) }; night.set({ until: t }); } // the timer was set anew
  else if (t !== doze.until && t == null && now < doze.until - 3000) { stopDoze(); return; } // the timer was taken back
  doze = sink(doze, ambience.get().levels, now); for (const [id, v] of Object.entries(doze.put)) setSound(id as SoundId, v < .004 ? 0 : v);
  if (share(doze, now) <= 0) { clearInterval(beat); doze = null; night.set({ until: null, from: null }); }
}
/** Not yet: everything comes back as it was. */
export function stopDoze(): void {
  if (!doze) return; const back = outside.get().asleep; clearInterval(beat); doze = null; night.set({ until: null, from: null }); if (own && player.get().sleep != null) setSleep(null);
  if (back) { together(() => bring(back)); outside.set({ asleep: null }); }
}
const bring = (m: Moment) => { scene.set({ rain: m.rain, snow: m.snow, wind: .12 + .88 * (m.levels.wind ?? 0) }); for (const { id } of SOUNDS) setSound(id, m.levels[id] ?? 0); };
/** The next evening the fire is lit again, and with it everything that was there. */
export function light(): void {
  const m = outside.get().asleep; if (m && !doze && silent()) { if (ambience.get().muted) ambience.set({ muted: false }); together(() => bring({ ...m, levels: { ...m.levels, fire: m.levels.fire ?? outside.get().last.fire ?? .5 } })); outside.set({ asleep: null }); }
  else toggleSound('fire');
}
