// What it looks like outside and which hand has painted it. src/outside writes the weather here, the stage and the rooms read it.
import { createStore } from '../lib/store.ts';
import type { Light, StyleId } from '../stage/types.ts';
import { hourThere, momentOf, placeOf, zoneHere, type Place } from '../outside/place.ts';
import { goldAt, heightOf, lightOn } from '../outside/sun.ts';
import type { Air, Kind } from '../outside/weather.ts';

/** `rain`, `snow`, `wind`, `cloud`, `fog`, `thunder` and `lying` (snow on the ground) are 0…1 each and move slowly. */
export interface SceneState extends Air {
  /** Two sets of paintings of the same rooms. */
  style: StyleId;
  /** null follows the clock of the place. A number stands still: chosen by hand (`follow` off), or the roof waiting for the stars. */
  hour: number | null;
  /** The weather in one word, and the temperature when it is known. */
  kind: Kind; temp: number | null;
  /** Everything outside is as it really is there. */
  follow: boolean;
  /** Where that is. null: the main city of this computer's time zone. */
  place: Place | null;
  /** What was chosen by hand the last time, for when `follow` is off. */
  hand: { hour: number; kind: Kind } | null;
  /** The paintings under snow. The others are green. */
  white: boolean;
  /** A sky so grey that the lamps are lit by day. */
  grey: boolean;
  /** Light of this moment. Everybody may ask `lightAt` themselves; this is here so that whoever listens to the store hears of the evening. */
  light: Light;
  /** The lamp of the room one is in. */
  lamp: boolean;
  fps: 30 | 60;
  /** Render resolution. auto lowers itself when frames take too long. */
  quality: 'auto' | 'high' | 'low';
}
export const scene = createStore<SceneState>({ style: 'ink', hour: null, rain: 0, snow: 0, wind: .15, cloud: 0, fog: 0, thunder: 0, lying: 0, kind: 'clear', temp: null, follow: true, place: null, hand: null, white: false, grey: false, light: 'day', lamp: true, fps: 60, quality: 'auto' });
export const STYLES: { id: StyleId; name: string }[] = [{ id: 'ink', name: '线描' }, { id: 'soft', name: '柔彩' }];

let home: Place | null = null;
/** The place whose sun and weather these are. */
export const here = (): Place => { const p = scene.get().place; if (p) return p; const zone = zoneHere(); return home?.zone === zone ? home : (home = placeOf(zone)); };
/** The hour there, 0 … 24. */
export const hourNow = (h: number | null): number => h ?? hourThere(here().zone, Date.now());

/** An hour that stands still while everything else goes on was wanted for its light (the roof waits for the dark, a picture is taken for a test). Then it gets the light everybody expects of it, wherever the sun may be. */
const wanted = (h: number): boolean => { const s = scene.get(); return s.hour === h && (s.follow || s.hand?.hour !== h); };
const plain = (h: number): Light => (h >= 7.5 && h < 16.25 ? 'day' : (h >= 16.25 && h < 18.75) || (h >= 6.25 && h < 7.5) ? 'dusk' : 'night');
let asked: { p: Place; minute: number; light: Light } | null = null;
/** The light outside at an hour of today, by the sun of the place. Asked for with every frame by some, so the last answer is kept for its minute. */
export function skyAt(h: number): Light {
  if (wanted(h)) return plain(h); const p = here(), at = momentOf(p.zone, Date.now(), h), minute = Math.floor(at / 60_000); if (asked?.p !== p || asked.minute !== minute) asked = { p, minute, light: lightOn(at, p) }; return asked.light;
}
/** The light in the rooms at that hour. On a grey day somebody has put the lamps on, and there it looks as it does in the evening. */
export function lightAt(h: number): Light { const l = skyAt(h); return l === 'day' && scene.get().grey ? 'dusk' : l; }
/** The same with the lamp put out, which can be done from the evening on. By day it is part of the picture. */
export function roomLight(h: number): Light { return !scene.get().lamp && skyAt(h) !== 'day' ? 'dim' : lightAt(h); }
/** How dark the sky is at an hour of today: 0 by day, 1 when the last light is gone. The stars of the roof come out with it. */
export function darkAt(h: number): number {
  const l = skyAt(h); if (l === 'day') return 0; if (l === 'night') return 1;
  const k = wanted(h) ? (h > 12 ? (h - 16.25) / 2.5 : (7.5 - h) / 1.25) : (8 - heightOf(momentOf(here().zone, Date.now(), h), here())) / 14; return .12 + .8 * Math.max(0, Math.min(1, k));
}
/** The low sun of a clear afternoon, 0…1. */
export const goldNow = (h: number): number => (wanted(h) ? Math.max(0, 1 - Math.min(Math.abs(h - 15.6), Math.abs(h - 8.2)) / .7) : goldAt(momentOf(here().zone, Date.now(), h), here()));
