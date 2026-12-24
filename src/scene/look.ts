// What is on the stage right now, for everybody who lays something on the painting.
import { createStore } from '../lib/store.ts';
import type { Stage } from '../stage/stage.ts';
import type { SceneArt, SceneId, StyleId } from '../stage/types.ts';

export interface Shown { /** The scene on screen, not only wanted. null until the first one is there. */ at: SceneId | null; style: StyleId; art: SceneArt | null }
export const shown = createStore<Shown>({ at: null, style: 'ink', art: null });

/** A page steps aside for a moment so that one sees the room behind it change. `room`: it is still there while the page comes back. */
export const peek = createStore<{ page: boolean; room: boolean }>({ page: false, room: false });

/** Whether the stage can draw the glass of the player. Where it cannot, the page does it, as it does over pages. */
export const pane = createStore<{ drawn: boolean }>({ drawn: true });

let stage: Stage | null = null;
/** The stage itself, once there is one: spots, toys, drawn actions. */
export const theStage = (): Stage | null => stage;
export const setStage = (s: Stage | null): void => { stage = s; };

/** Picture → window: x' = ox + x·k. */
export interface Map2 { k: number; ox: number; oy: number }
let map: Map2 = { k: 1, ox: 0, oy: 0 }; const subs = new Set<(m: Map2) => void>();
export const mapNow = (): Map2 => map;
export const setMap = (m: Map2): void => { map = m; for (const f of subs) f(m); };
/** Called with every change of the picture's place, which may be every frame: write styles, do not render. */
export const onMap = (f: (m: Map2) => void): (() => void) => { subs.add(f); return () => { subs.delete(f); }; };

/** What a room draws over its painting itself. It comes onto a photo of the room: `g` stands in pixels of the painting. */
const drawn = new Set<(g: CanvasRenderingContext2D) => void>();
export const onSnap = (f: (g: CanvasRenderingContext2D) => void): (() => void) => { drawn.add(f); return () => { drawn.delete(f); }; };
export const drawnHere = (g: CanvasRenderingContext2D): void => { for (const f of drawn) { g.save(); f(g); g.restore(); } };

/** Ask for full pace for a while: something in the picture is being moved by hand. */
let waker: (ms: number) => void = () => {};
export const wake = (ms = 1500): void => waker(ms);
export const setWaker = (f: (ms: number) => void): void => { waker = f; };
