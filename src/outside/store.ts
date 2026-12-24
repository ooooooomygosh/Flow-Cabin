// The world outside: where it is, what the sky does there, and what one hears of it. The clock and the sun need nobody; for the weather somebody is asked every twenty minutes.
import { createStore } from '../lib/store.ts';
import { persist } from '../lib/persist.ts';
import { on } from '../lib/bus.ts';
import { bridge } from '../bridge/index.ts';
import { ambience, muffle, setLevels, thunder, type SoundId } from '../ambience/index.ts';
import { player, setSleep } from '../player/index.ts';
import { here, hourNow, scene, skyAt, type SceneState } from '../scene/state.ts';
import { shown } from '../scene/look.ts';
import { rough, type SkyNow } from '../shared/sky.ts';
import { bedOf, muffle as through, rainHeard, rainSounds, together, type Levels } from './bed.ts';
import { LONG, share } from './doze.ts';
import { reviveOutside, reviveScene, toKeep, type Kept, type OutsideState } from './keep.ts';
import { hourThere, isNear, type Place } from './place.ts';
import { dayAt } from './sun.ts';
import { nextBolt } from './thunder.ts';
import { AIR, BY_HAND, FRESH, SLOW, bySeason, during, fromSky, isGrey, isKind, isWhite, over, same, turnTo, usual, weatherOf, type Air, type Kind, type Turn, type Weather } from './weather.ts';

export const outside = createStore<OutsideState>({ sky: null, last: {} });
/** Everything has been sinking since `from` and will be silent at `until`. */
export const night = createStore<{ until: number | null; from: number | null }>({ until: null, from: null });

/* what the sky does */
const spot = (p: Place) => `${rough(p.lat)},${rough(p.lon)}`;
/** With invented music and invented days the weather is invented too, and nobody is asked for anything. */
/** A page that is posed for a picture never asks the network, not even once before the pose is taken: a forgotten `mock` would send off the place of whoever takes the picture. */
const MOCK = import.meta.env?.DEV === true && typeof location !== 'undefined' && ((q) => ['mock', 'weather', 'hour', ...AIR].some((k) => q.has(k)))(new URLSearchParams(location.search));
/** A sky that is held still: pictures are being taken. */
let posed: Weather | null = MOCK ? weatherOf('cloudy', 22) : null;
/** The weather as it is supposed to be outside, whatever has been painted of it yet. */
export function weather(): Weather {
  if (posed) return posed; const s = scene.get(); if (!s.follow) return weatherOf(s.hand?.kind ?? s.kind);
  const { sky } = outside.get(), now = Date.now(), last = sky?.at === spot(here()) ? sky.now : null; return last && now - last.at < FRESH ? fromSky(last) : bySeason(now, here(), last);
}
let turn: Turn | null = null;
const airNow = (): Air => { const s = scene.get(); return Object.fromEntries(AIR.map((k) => [k, s[k]])) as unknown as Air; };
/** The word on the sign changes at once, the sky takes its time. */
function become(sec: number): void {
  const w = weather(), now = Date.now(), goal = turn?.to ?? airNow(); scene.set({ kind: w.kind, temp: w.temp });
  if (same(goal, w)) { if (sec <= 0) finish(w); return; } if (sec <= 0) { finish(w); return; } turn = turnTo(airNow(), w, now, sec); clearInterval(steps); steps = setInterval(blow, sec > 10 ? 500 : 120); blow();
}
const looks = (air: Air) => { const s = scene.get(); return { ...air, white: isWhite(air, s.white), grey: isGrey(air, s.grey) }; };
function finish(w: Air): void { turn = null; clearInterval(steps); const air = Object.fromEntries(AIR.map((k) => [k, w[k]])) as unknown as Air; scene.set(looks(air)); sound(.6); storm(); }
let steps: ReturnType<typeof setInterval> | undefined;
function blow(): void { if (!turn) return; const now = Date.now(); if (over(turn, now)) { finish(turn.to); return; } scene.set(looks(during(turn, now))); sound(1); storm(); }

/* asking */
const EVERY = 20 * 60_000, SOON = 30_000; let due = 0, tries = 0, asking = false, newTill = 0;
/** The app has just been opened: whatever the first answer says has been so all the time, and need not come slowly. */
export const isNew = (): boolean => Date.now() < newTill;
async function ask(): Promise<void> {
  if (asking || MOCK) return; const p = here(), at = spot(p); asking = true; due = Date.now() + EVERY; let now: SkyNow | null = null;
  try { now = await bridge.sky.now({ lat: p.lat, lon: p.lon }); } catch { /* the answer of an hour ago is still good */ } asking = false; if (spot(here()) !== at) { due = 0; return; } // moved in the meantime
  if (now) { tries = 0; outside.set({ sky: { at, now } }); if (scene.get().follow) { const first = isNew(); if (first) newTill = Date.now() + 3000; become(first ? 1.2 : SLOW); } } else due = Date.now() + Math.min(EVERY, SOON * 2 ** tries++);
}
/** Nobody looks and nobody listens: then nobody asks either. */
const awake = (): boolean => document.visibilityState === 'visible' || sounds();
let beat = 0;
function look(): void {
  const now = Date.now(); if (now - beat > 90_000) { if (beat) due = Math.min(due, now + 3000); } beat = now; // the machine has slept, and the network wakes up after it
  const s = scene.get(); if (!s.follow && s.hour === null) scene.set({ hour: s.hand?.hour ?? null });
  const light = skyAt(hourNow(scene.get().hour)); if (light !== scene.get().light) { scene.set({ light }); sound(4); }
  if (posed || !s.follow) return; if (now >= due && awake()) void ask(); if (!asking && !turn) become(SLOW); // stale after six hours: the season decides, as slowly as weather does
}

/* by hand */
export function setFollow(follow: boolean): void {
  if (follow === scene.get().follow) return; posed = null;
  if (follow) { scene.set({ follow, hour: null }); due = Math.min(due, Date.now()); become(BY_HAND); }
  else { const s = scene.get(), hour = tidyHour(hourNow(s.hour)); scene.set({ follow, hour, temp: null, hand: { hour, kind: s.kind } }); become(BY_HAND); } // it begins with what is there now
  look();
}
const tidyHour = (h: number) => Math.round(Math.max(0, Math.min(23.95, h)) * 20) / 20;
export function chooseHour(h: number): void { const hour = tidyHour(h), s = scene.get(); posed = null; scene.set({ follow: false, hour, hand: { hour, kind: s.hand && !s.follow ? s.hand.kind : s.kind } }); look(); sound(2); }
export function chooseKind(kind: Kind): void { const s = scene.get(), hour = s.follow || s.hour === null ? tidyHour(hourNow(s.hour)) : s.hand?.hour ?? s.hour; posed = null; scene.set({ follow: false, hour: s.hour ?? hour, hand: { hour, kind } }); become(BY_HAND); }
/** null: back to the town of this computer's clock. Next door the weather is taken for the same until somebody has asked. */
export function moveTo(p: Place | null): void { posed = null; const from = here(), { sky } = outside.get(); scene.set({ place: p }); const to = here(); if (spot(from) === spot(to)) return; if (sky?.at === spot(from) && isNear(from, to)) outside.set({ sky: { ...sky, at: spot(to) } }); due = 0; become(BY_HAND); look(); sound(2); }

/** For pictures and tests: a sky that is held still. Never asks anybody. `weather`: one of the kinds, or 'wind'. */
export function pretend(o: { weather?: string | null; hour?: number; still?: boolean } & Partial<Air>): void {
  const windy = o.weather === 'wind', kind: Kind = isKind(o.weather) ? o.weather : (o.snow ?? 0) > .04 ? ((o.snow as number) > .4 ? 'snow' : 'flurry') : (o.rain ?? 0) > .04 ? ((o.rain as number) > .45 ? 'rain' : 'drizzle') : 'cloudy';
  const w: Weather = { ...weatherOf(kind, kind === 'snow' || kind === 'flurry' ? -3 : 22), ...(windy ? { wind: .9 } : {}) }; for (const k of AIR) if (o[k] !== undefined && Number.isFinite(o[k])) w[k] = o[k]!; if (o.snow !== undefined && o.lying === undefined) w.lying = o.snow >= .12 ? 1 : 0;
  posed = w; newTill = Date.now() + 3000; if (o.hour !== undefined && Number.isFinite(o.hour)) scene.set({ hour: o.hour }); become(0); look();
}

/* lightning */
const flashes = new Set<(power: number) => void>(); let bolt: ReturnType<typeof setTimeout> | undefined;
/** Called when it lightens and somebody may see it. The painting shows it, unless the system asks for less movement. Thunder is for the ears alone. */
export const onFlash = (f: (power: number) => void): (() => void) => { flashes.add(f); return () => { flashes.delete(f); }; };
function storm(): void {
  if (scene.get().thunder < .5) { clearTimeout(bolt); bolt = undefined; return; } if (bolt) return; const b = nextBolt(Math.random);
  bolt = setTimeout(() => { bolt = undefined; strike(b.power, b.late); storm(); }, b.in * 1000);
}
export function strike(power = 1, late = 3): void { if (document.visibilityState === 'visible') for (const f of flashes) f(power); setTimeout(() => { if (sounds() && ambience.get().hand.rain !== 0) thunder(power * share0()); }, late * 1000); }

/* what one hears */
/** Somebody sat down to work. `slept`: the half hour is over, and it stays quiet until something begins anew. `alone`: the sounds that were turned up while nothing else was there. */
let work = false, slept = false, was = false, over4: ReturnType<typeof setTimeout> | undefined, lingers = false; const alone = new Set<SoundId>();
const plays = (): boolean => { const p = player.get(); return p.playing || p.loading; };
const sounds = (): boolean => !slept && (work || plays() || lingers);
/** The quiet sound of the place begins, by itself with the music or with the first piece of work. Nothing is heard before. */
export function startBed(): void { work = true; slept = false; sound(3); }
const share0 = (): number => { const { from, until } = night.get(); return from && until ? share(from, until, Date.now()) : 1; };

/** What the place sounds like by itself right now, whether one hears it or not. */
export function own(): Levels {
  const s = scene.get(), room = shown.get().at ?? 'desk', h = hourNow(s.hour), p = here(), now = Date.now(), d = dayAt(now, p), light = skyAt(h);
  const rise = d.rise === null ? 6.5 : hourThere(p.zone, d.rise), early = light !== 'night' && h < 11 && h - rise < 3, warm = (s.temp ?? usual(now, p)) >= 15; return bedOf({ room, light, early, warm, air: s });
}
function sound(fade: number): void {
  const on = sounds(), hand = ambience.get().hand, k = share0(); if (on && !was) { alone.clear(); fade = Math.max(fade, 3); } was = on;
  setLevels(on ? together(own(), hand, k) : slept ? {} : together({}, Object.fromEntries([...alone].map((id) => [id, hand[id] ?? 0])), k), fade);
}
/** What one hears of a sound right now. In a hushed house everything is at rest, in the picture too. */
export const heard = (id: SoundId): number => { const a = ambience.get(); return a.muted || a.master <= 0 ? 0 : a.levels[id] ?? 0; };
/** What the slider of a sound says. Rain is two recordings and one slider. */
export const levelOf = (l: Levels, id: SoundId): number => (id === 'rain' ? rainHeard(l.rain, l.storm) : l[id] ?? 0);
const tidy = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 100) / 100;
/** By hand, and from then on this sound is as loud as it was set, wherever one goes. */
export function setLevel(id: SoundId, v: number): void {
  const a = ambience.get(), to: Levels = id === 'rain' ? rainSounds(tidy(v)) : { [id]: tidy(v) }; if (!sounds()) { slept = false; for (const k in to) alone.add(k as SoundId); } if (v > .02) outside.set((s) => ({ last: { ...s.last, [id]: tidy(v) } }));
  ambience.set({ hand: { ...a.hand, ...to }, ...(a.muted && v > 0 ? { muted: false } : {}) }); sound(.25);
}
/** The place decides again: about one sound, or about all of them. */
export function letGo(id?: SoundId): void { ambience.set((s) => { if (!id) return { hand: {} }; const hand = { ...s.hand }; delete hand[id]; if (id === 'rain') delete hand.storm; return { hand }; }); if (!id) alone.clear(); sound(1.5); }
export function toggleSound(id: SoundId): void {
  const a = ambience.get(), v = levelOf(a.levels, id); if (a.muted && v > 0) { ambience.set({ muted: false }); return; } // it is on, only hushed: a click should make it heard
  setLevel(id, v > 0 ? 0 : outside.get().last[id] ?? .5);
}

/* going to sleep */
/** `mine`: the timer of the music is this one's. `timed`: there has been one, and if it is missing somebody has taken it back. */
let mine = false, timed = false, sinks: ReturnType<typeof setInterval> | undefined;
/** Is there anything that could go out? */
export const canDoze = (): boolean => Object.keys(ambience.get().levels).length > 0 || player.get().playing;
/** Sounds, fire and music sink together. The timer of the music counts if there is one, otherwise it is set: half an hour. */
export function startDoze(): void {
  if (night.get().until || !canDoze()) return; const now = Date.now(), t = player.get().sleep; mine = typeof t !== 'number'; if (mine && player.get().playing) setSleep(LONG); timed = player.get().sleep !== null;
  night.set({ until: typeof t === 'number' ? t : now + LONG * 60_000, from: now }); clearInterval(sinks); sinks = setInterval(sink, 2000);
}
function sink(): void {
  const { until } = night.get(), now = Date.now(), { playing, sleep: t } = player.get(); if (!until) return; timed ||= t !== null;
  if (typeof t === 'number' && Math.abs(t - until) > 1500) night.set({ until: t, from: now }); // the timer was set anew
  else if (playing && t === null && now < until - 3000) { if (timed) { stopDoze(); return; } timed = true; setSleep((until - now) / 60_000); } // music that began later goes to sleep with the rest
  if (now >= night.get().until!) { clearInterval(sinks); slept = true; work = false; lingers = false; setLevels({}, 1); night.set({ until: null, from: null }); was = false; } else sound(2);
}
/** Not yet: everything comes back as it was. */
export function stopDoze(): void { if (!night.get().until) return; clearInterval(sinks); night.set({ until: null, from: null }); if (mine && player.get().sleep !== null) setSleep(null); sound(1.5); }

/* the start */
export function initOutside(): void {
  persist(scene, 'scene', toKeep as (s: SceneState) => Partial<Kept>, (d) => reviveScene(d)); persist(outside, 'outside', (s) => s, reviveOutside);
  newTill = Date.now() + (weather().temp !== null ? 6000 : 25_000); become(0); look(); setInterval(look, 1000); addEventListener('online', () => { due = 0; tries = 0; });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') look(); });
  let sat = shown.get().at; const place = (sec: number) => muffle(through(shown.get().at ?? 'desk'), sec); place(0);
  shown.subscribe((s) => { if (s.at === sat || !s.at) return; sat = s.at; place(2); sound(2); });
  player.subscribe((s, p) => {
    const now = s.playing || s.loading, before = p.playing || p.loading; if (now === before) return; clearTimeout(over4);
    if (now) { slept = false; lingers = false; sound(3); } else { lingers = true; over4 = setTimeout(() => { lingers = false; sound(2.5); }, 4000); } // between two songs nothing should stop
  });
  on('focus:start', startBed); on('break:start', () => { work = true; }); const rest = () => { work = false; if (plays()) return; clearTimeout(over4); lingers = true; over4 = setTimeout(() => { lingers = false; sound(2.5); }, 4000); }; on('focus:end', rest); on('break:end', rest);
}
