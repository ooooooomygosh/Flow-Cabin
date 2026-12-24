// What the cat can do: drawn frames in a row. A set is one sheet of drawings (public/art/pet), a frame is [set, number]. Pure.
export type Frame = readonly [set: string, n: number];
export interface Step {
  f: Frame; ms: number;
  /** Pressed down while this lasts; letting go springs up again. Hides a change of drawing. */ press?: number;
  /** Leaves the ground, as a share of the canvas, for as long as `ms`. */ hop?: number;
}
export type Act = readonly Step[];

export type Pose = 'sit' | 'phones' | 'letter' | 'loaf' | 'loafphones' | 'read' | 'curl' | 'held' | 'type' | 'flop';
export const REST: Record<Pose, Frame> = { sit: ['sit', 0], phones: ['phones', 0], letter: ['letter', 0], loaf: ['loaf', 0], loafphones: ['loafphones', 0], read: ['read', 0], curl: ['curl', 10], held: ['held', 0], type: ['type', 0], flop: ['flop', 2] };

const run = (set: string, from: number, to: number, ms: number): Step[] => { const o: Step[] = [], d = to < from ? -1 : 1; for (let i = from; i !== to + d; i += d) o.push({ f: [set, i], ms }); return o; };
const at = (set: string, n: number, ms: number, more: Partial<Step> = {}): Step => ({ f: [set, n], ms, ...more });
const eyes = (set: string, ...n: [number, number][]): Step[] => n.map(([i, ms]) => at(set, i, ms));

/** Things done from sitting, ending there. */
export const ACTS = {
  wave: [...run('wave', 1, 7, 46), at('wave', 8, 220), at('wave', 7, 90), at('wave', 8, 130), at('wave', 7, 90), at('wave', 8, 420), ...run('wave', 7, 1, 44)],
  yawn: [at('sit', 1, 260), at('yawn', 1, 60), at('yawn', 2, 190), at('yawn', 3, 70), at('yawn', 4, 70), at('yawn', 5, 780), at('yawn', 4, 80), at('yawn', 3, 80), at('yawn', 2, 130), at('yawn', 1, 60), at('sit', 2, 260), at('sit', 1, 380)],
  wash: [...run('wave', 1, 3, 60), at('wash', 1, 90), at('wash', 2, 60), ...[0, 1, 2].flatMap(() => [at('wash', 3, 170), at('wash', 4, 60), at('wash', 5, 80), at('wash', 6, 330), at('wash', 5, 90), at('wash', 4, 60)]), at('wash', 3, 220), at('wash', 2, 60), at('wash', 1, 80), ...run('wave', 3, 1, 60)],
  /** Goes on for as long as the hand does; `still` is where it stays. */
  bliss: [at('sit', 3, 70), ...run('bliss', 1, 3, 48)],
  blissOut: [...run('bliss', 3, 1, 50), at('sit', 3, 380), at('sit', 1, 70)],
  cheer: [at('sit', 3, 60, { press: .12 }), at('cheer', 0, 90), at('cheer', 1, 460, { hop: .085 }), at('cheer', 1, 120, { press: .09 }), at('cheer', 1, 380, { hop: .055 }), at('cheer', 1, 520), at('cheer', 0, 110), at('sit', 3, 420, { press: .06 }), at('sit', 1, 60)],
  bow: [at('sit', 1, 90, { press: .1 }), at('bow', 0, 150), ...run('bow', 1, 3, 90), at('bow', 4, 1300), ...run('bow', 3, 1, 90), at('bow', 0, 170), at('sit', 1, 130, { press: .07 })],
  hunt: [at('sit', 0, 60, { press: .12 }), at('hunt', 0, 1500), at('hunt', 0, 90, { press: .1 }), at('hunt', 1, 300, { hop: .07 }), at('hunt', 1, 780, { press: .03 }), at('hunt', 1, 70, { press: .1 }), at('hunt', 2, 2900), at('hunt', 2, 70, { press: .08 }), at('sit', 3, 260), at('sit', 0, 60)],
  eat: [at('sit', 0, 60, { press: .1 }), at('eat', 0, 900), at('eat', 1, 80), at('eat', 2, 80), ...Array.from({ length: 9 }, () => [at('eat', 3, 250), at('eat', 3, 130, { press: .018 })]).flat(), at('eat', 2, 80), at('eat', 0, 70, { press: .06 }), at('sit', 3, 500), at('sit', 1, 80)],
} satisfies Record<string, Act>;
export type ActId = keyof typeof ACTS;
export const BLISS: Frame = ['bliss', 4];
/** Paws at whoever has touched it. */
export const BAT: Act = [...run('wave', 1, 4, 30), at('wave', 5, 110), at('wave', 4, 45), at('wave', 3, 50, { press: .03 }), at('wave', 4, 40), at('wave', 5, 130), at('wave', 4, 45), at('wave', 3, 50, { press: .03 }), at('wave', 4, 40), at('wave', 5, 260), ...run('wave', 4, 1, 42)];

/** Things done lying down. */
export const LYING = {
  knead: [at('knead', 0, 200), ...Array.from({ length: 5 }, () => [at('knead', 1, 420, { press: .012 }), at('knead', 0, 110), at('knead', 2, 420, { press: .012 }), at('knead', 0, 110)]).flat(), at('knead', 0, 200), at('loaf', 3, 200), at('loaf', 1, 70)],
  /** The dog's way to say the same: its tail. */
  wag: [at('knead', 0, 160), ...Array.from({ length: 11 }, () => [at('knead', 1, 96), at('knead', 0, 48), at('knead', 2, 96), at('knead', 0, 48)]).flat(), at('knead', 0, 260), at('loaf', 3, 300), at('loaf', 1, 70)],
} satisfies Record<string, Act>;
/** A page is turned. */
export const PAGE: Act = [at('read', 1, 110), at('read', 2, 90), at('read', 3, 90), at('read', 4, 430), at('read', 3, 80), at('read', 2, 70), at('read', 1, 70)];
/** Asleep, one eye opens to see who that is. */
export const PEEK: Act = [at('curl', 11, 60), at('curl', 12, 1500), at('curl', 11, 60)];

/** At the keyboard the eyes go their own way (`createEyes` in typing.ts), and these two have none to see. */
const NO_LIDS: ReadonlySet<Pose> = new Set(['curl', 'held', 'type']);
/** Lids over the same drawing: every pose that looks at us has them at 1, 2 and 3 (half, shut, smiling). Whoever lies on the keys has them shut, and only looks up now and then. */
export const blink = (p: Pose): Act => (p === 'read' ? [at('read', 5, 120)] : p === 'flop' ? eyes('flop', [1, 90], [0, 1500], [1, 260]) : NO_LIDS.has(p) ? [] : eyes(REST[p][0], [1, 34], [2, 76], [1, 42]));
export const drowse = (p: Pose, ms = 1700): Act => (p === 'flop' ? eyes('flop', [1, ms]) : p === 'read' || NO_LIDS.has(p) ? [] : eyes(REST[p][0], [1, ms * .4], [2, ms * .35], [1, ms * .25]));
export const smile = (p: Pose, ms = 900): Act => (p === 'read' ? [at('read', 5, ms)] : NO_LIDS.has(p) ? [] : eyes(REST[p][0], [p === 'flop' ? 1 : 3, ms], [1, 40]));

/** The way from one pose to another. What has drawings in between uses them, everything else is a small press and a new drawing. */
const swap = (from: Pose, to: Pose): Act => [{ f: REST[from], ms: 80, press: .11 }, { f: REST[to], ms: 40 }];
const LIE = [...run('lie', 1, 3, 62), at('lie', 4, 130), at('lie', 5, 70)], CURL = [at('curl', 0, 380), at('curl', 1, 90), at('curl', 2, 110), at('curl', 3, 620), at('curl', 4, 70), at('curl', 5, 70), at('curl', 6, 900), ...run('curl', 7, 9, 80)];
const back = (a: Step[], pace = 1): Step[] => [...a].reverse().map((s) => ({ ...s, ms: Math.min(s.ms, 130) * pace }));
/** The head sinks onto the keys, comes to lie, and gives a little. */
const FLOP = [at('flop', 3, 120), at('flop', 4, 110), at('flop', 5, 420), at('flop', 6, 80), at('flop', 7, 70, { press: .02 }), at('flop', 0, 90, { press: .06 }), at('flop', 0, 1100), at('flop', 1, 900)];
/** To the keyboard in no time: whoever types does not wait. The keyboard itself comes in `createDesk`. */
function hurry(from: Pose): Act {
  if (from === 'type') return []; if (from === 'flop') return [at('flop', 0, 60, { press: .03 }), at('flop', 7, 34, { press: -.08 }), at('flop', 6, 34), at('flop', 5, 60), at('flop', 4, 34), at('flop', 3, 34)];
  if (from === 'curl') return [at('curl', 12, 170, { press: -.12 }), at('curl', 4, 40), at('curl', 3, 44, { press: .08 }), at('lie', 5, 40), at('lie', 4, 40)]; // with a start
  if (from === 'held') return [at('held', 0, 30), at('lie', 4, 130, { press: .2 })];
  if (from === 'phones' || from === 'loafphones') return [at(from, 0, 46, { press: .14 })]; // they stay on its ears
  return from === 'loaf' || from === 'read' ? [at('lie', 4, 40, { press: .05 })] : [at('lie', 1, 26), at('lie', 2, 34, { press: .06 })];
}
export function way(from: Pose, to: Pose): Act {
  if (from === to) return [];
  if (to === 'type') return hurry(from); if (to === 'flop') return [...(from === 'type' ? [] : hurry(from)), ...FLOP];
  if (to === 'held') return [];
  if (from === 'type' && (to === 'phones' || to === 'loafphones')) return [at('loafphones', 0, 190, { press: .09 }), ...(to === 'phones' ? swap('loafphones', to) : [])];
  if (from === 'type' || from === 'flop') return [...hurry(from), ...([at('lie', 4, 90), ...(to === 'loaf' ? [at('lie', 5, 70)] : way('loaf', to))] as Step[])];
  if (from === 'held') return [at('held', 0, 30), at('lie', 4, 210, { press: .2 }), ...(to === 'loaf' ? [] : back(LIE.slice(0, 3))), ...way(to === 'loaf' ? 'loaf' : 'sit', to)];
  if (from === 'curl') return [...PEEK.slice(0, 1), at('curl', 12, 500), ...back(CURL), ...way('loaf', to)];
  if (to === 'curl') return [...way(from, 'loaf'), ...CURL];
  const low = (p: Pose) => p === 'loaf' || p === 'loafphones' || p === 'read';
  if (low(from) !== low(to)) { const a: Pose = low(from) ? 'loaf' : 'sit', b: Pose = low(from) ? 'sit' : 'loaf'; return [...(from === a ? [] : swap(from, a)), ...(a === 'sit' ? LIE : back(LIE)), ...(to === b ? [] : swap(b, to))]; }
  return swap(from, to);
}
/** A drawing that is held for long is not a photograph: it wriggles before it jumps, shakes what it has caught, kicks at it, and a stretch has a middle. `ms`: how long it has been shown. */
export function living([set, n]: Frame, ms: number): { sway: number; turn: number; tall: number } {
  const s = ms / 1000, o = { sway: 0, turn: 0, tall: 0 };
  if (set === 'hunt' && n === 0) o.sway = .052 * Math.sin(s * 18) * Math.sin(Math.min(1, s / 1.5) * Math.PI) ** .5;
  else if (set === 'hunt' && n === 1) o.turn = .03 * Math.sin(s * 27) * Math.max(0, 1 - s / .9);
  else if (set === 'hunt') { const k = Math.sin(s * Math.PI / 1.45) ** 2; o.turn = .05 * Math.sin(s * 4.33); o.sway = .05 * Math.sin(s * 19) * k; }
  else if (set === 'cheer' && n === 1) o.sway = .034 * Math.sin(s * 12.500);
  else if (set === 'bow' && n === 4) { const k = Math.sin(Math.min(1, s / 1.3) * Math.PI); o.sway = .06 * k + .005 * Math.sin(s * 40) * k * k; o.tall = -.035 * k; }
  return o;
}
/** Every set a row of steps needs. */
export const needs = (a: Act): string[] => [...new Set(a.map((s) => s.f[0]))];
