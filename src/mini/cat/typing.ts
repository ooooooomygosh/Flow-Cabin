// Typing along: what can be told from the number of presses alone, and what two paws, a pair of eyes and a small keyboard make of it.
// Pure: every time is handed in, in milliseconds, so that hours of work can be tested in no time.

/** Silence after which the paws rest, the tail begins to move, and it goes back to what it did before. */
export const PAUSE = 600, WAIT = 4000, LEAVE = 20_000;
/** So many presses in one go are something to be pleased with. So long without a break is enough. */
export const RUN = 200, LONG = 50 * 60_000, BREAK = 5 * 60_000;
/** Nobody there for this long: then somebody comes back. */
export const AWAY = 10 * 60_000;
const MERCY = 10 * 60_000, clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a: number, b: number, q: number) => a + (b - a) * q;

/** How somebody types, and what that means for the one who types along. */
export function createTyping() {
  let last = -Infinity, began = 0, run = 0, pace = 0, seen: number | null = null, spared = -Infinity, down = false, told = true;
  return {
    press(n: number, t: number): void {
      const gap = t - last; if (gap > BREAK) began = t; if (gap > 2500) run = 0;
      const now = 1000 * n / Math.max(gap, 33 * n); pace = gap > 1200 ? 0 : pace ? mix(pace, now, .34) : now * .7;
      if (down) { down = false; spared = t + MERCY; } run += n; last = t; told = false;
    },
    /** Whatever the user does, also with the mouse. Answers whether they have been away. */
    input(t: number): boolean { const back = seen != null && t - seen > AWAY; seen = t; return back; },
    quiet: (t: number): number => t - last,
    /** 0: single presses with weight, 1: so fast that the paws only drum. The change lies at five a second. */
    quick: (t: number): number => clamp((Math.min(pace, 1700 / Math.max(1, t - last)) - 3.8) / 2.6),
    /** Where it wants to be. */
    at(t: number): 'type' | 'flop' | null {
      const q = t - last; if (down) { if (q > BREAK) down = false; return down ? 'flop' : null; }
      if (q >= LEAVE) return null; if (q >= WAIT && last - began >= LONG && t >= spared) { down = true; return 'flop'; } return 'type';
    },
    /** Says yes once, when a long run has come to its end. */
    pleased(t: number): boolean { if (told || t - last < 1100) return false; told = true; return run >= RUN; },
    /** A hand has stroked it: all is well, and the hour begins anew. */
    soothe(t: number): void { began = t; down = false; },
    forget(): void { last = -Infinity; run = pace = 0; down = false; told = true; },
  };
}

// ── two paws ────────────────────────────────────────────────────────────────
type Mode = 'rest' | 'hop' | 'fall' | 'down' | 'lift' | 'up' | 'lay';
interface Paw { h: number; key: number; mode: Mode; t: number; ms: number; from: number; to: number }
/** Left and right as they are in the picture. `h`: height over the keys, 0…1. `key`: how far the key is down under it. `hit`: weight of a paw that came down in this step. */
export interface Paws { h: readonly [number, number]; key: readonly [number, number]; hit: number }

/** One press, one paw. The other one lifts, so that it is up when the next press comes; the hand is never waited for. */
export function createPaws(rand: () => number = Math.random) {
  const p: [Paw, Paw] = [0, 1].map((): Paw => ({ h: 0, key: 0, mode: 'rest', t: 0, ms: 0, from: 0, to: 0 })) as [Paw, Paw]; let last = 1, due = false, since = Infinity, fell = Infinity, going = false;
  const go = (i: number, mode: Mode, ms: number, to = 0) => { const a = p[i]; a.mode = mode; a.t = 0; a.ms = ms; a.from = a.h; a.to = to; };
  const strike = (i: number, hurry: boolean) => { const a = p[i]; last = i; fell = 0; if (a.h < .3 && !hurry) go(i, 'hop', 30, .52); else { a.h = Math.max(a.h, .4); go(i, 'fall', 20 + 24 * a.h); } };
  return {
    /** Presses that come while a paw is on its way down are the same stroke. */
    press(): void { going = since < 900; since = 0; due = true; },
    /** It has just sat down: both paws are in the air. */
    arrive(): void { since = 0; for (const i of [0, 1]) { p[i].h = 1; p[i].key = 0; go(i, 'up', 0, 1); } },
    settle(): void { due = false; for (const i of [0, 1]) { p[i].h = p[i].key = 0; p[i].mode = 'rest'; } },
    /** Both paws off the keys, the keyboard goes. */
    raise(): void { due = false; since = -1e9; for (const i of [0, 1]) if (p[i].mode !== 'up' || p[i].h < .95) go(i, 'lift', 110, 1); },
    /** One paw reaches out, for whoever wants to be touched. */
    reach(i: number): void { go(i, 'lift', 120, 1); since = 0; },
    get up(): boolean { return p[0].h > .9 && p[1].h > .9; },
    get still(): boolean { return !due && p.every((a) => a.mode === 'rest' && a.key < .01); },
    /** `quick` as above. `ready`: the keys are there to be hit. */
    step(ms: number, quick: number, ready = true): Paws {
      since += ms; fell += ms; let hit = 0;
      if (due && ready) {
        const falling = p.some((a) => a.mode === 'fall' || a.mode === 'hop');
        if (falling) due = false; else if (fell > 55) { due = false; const other = 1 - last, i = p[other].h < .3 && p[last].h > .3 ? last : rand() < .13 ? last : other; strike(i, quick > .4 || going && p[i].h < .3); }
      }
      for (const i of [0, 1]) {
        const a = p[i]; a.t += ms; const q = a.ms ? clamp(a.t / a.ms) : 1;
        if (a.mode === 'hop') { a.h = mix(a.from, a.to, q); if (q >= 1) go(i, 'fall', 30); }
        else if (a.mode === 'fall') { a.h = a.from * (1 - q ** 1.6); if (q >= 1) { a.h = 0; a.key = 1; hit = mix(1, .36, quick); go(i, 'down', mix(95, 45, quick)); const b = p[1 - i]; if (going && (b.mode === 'rest' || b.mode === 'down')) go(1 - i, 'down', mix(60, 8, quick), 1); /* lies a moment longer and then lifts */ } }
        else if (a.mode === 'lift') { const e = 1 - (1 - q) ** 3; a.h = mix(a.from, a.to, e); if (q >= 1) go(i, 'up', 0, a.to); }
        else if (a.mode === 'up') { a.h = a.to + (1 - quick) * .028 * Math.sin(a.t / 190); if (since > PAUSE) go(i, 'lay', 240); }
        else if (a.mode === 'lay') { a.h = a.from * (1 - q * q * (3 - 2 * q)); if (q >= 1) { a.h = 0; a.mode = 'rest'; } }
        else if (a.mode === 'down' && q >= 1) { if (a.to) go(i, 'lift', mix(170, 58, quick), mix(1, .56, quick) * mix(.9, 1, rand())); else if (a.t > 160) a.mode = 'rest'; }
        const deep = a.h > .05 ? 0 : a.mode === 'down' ? (a.t < mix(80, 40, quick) ? 1 : .3) : 0; a.key += (deep - a.key) * (1 - Math.exp(-ms / (deep > a.key ? 8 : 34)));
      }
      return { h: [p[0].h, p[1].h], key: [p[0].key, p[1].key], hit };
    },
  };
}

// ── the eyes ────────────────────────────────────────────────────────────────
/** The cells of the sheet `type`: see art/scripts/typebuild.py. */
export const OPEN = 0, HALF = 1, SHUT = 2, HAPPY = 3, DOWN = 4, EARS = 5, PHONES = 6, LEFT = 7, RIGHT = 12, BODY = 17, KEYS = 18;
/** Eyes go from the keys to the screen and back, and never without a lid in between. */
export function createEyes(rand: () => number = Math.random) {
  let base = OPEN, turn = 0, blink = 1800, glad = false, queue: [cell: number, ms: number][] = [];
  const to = (c: number) => { if (c !== base) { base = c; queue = [[HALF, 46]]; } };
  return {
    smile(ms: number): void { queue = [[HALF, 40], [HAPPY, ms], [HALF, 46]]; base = OPEN; turn = ms + 500; },
    /** Closed with pleasure for as long as the hand is there. */
    bliss(on: boolean): void { if (on !== glad) { glad = on; queue = [[HALF, 46]]; base = OPEN; turn = 700; } },
    /** Up from the keys, for so long. */
    ahead(ms: number): void { if (queue.length < 2) to(OPEN); turn = Math.max(turn, ms); },
    get still(): boolean { return !queue.length; },
    step(ms: number, busy: boolean, quick: number): number {
      if ((turn -= ms) <= 0) { if (busy && base === OPEN) { to(DOWN); turn = mix(1500, 3200, rand()) * mix(1, 1.6, quick); } else { to(OPEN); turn = busy ? mix(700, 1500, rand()) * mix(1, .5, quick) : 400; } }
      if (glad && !queue.length) return HAPPY; if ((blink -= ms) <= 0 && !queue.length) { queue = [[HALF, 34], [SHUT, 72], [HALF, 42]]; blink = mix(1900, 5200, rand()); }
      while (queue.length && queue[0][1] <= 0) queue.shift(); if (!queue.length) return base; queue[0][1] -= ms; return queue[0][0];
    },
  };
}

// ── all of it ───────────────────────────────────────────────────────────────
/** What is to be seen: which cell for each part, and how far a paw is from the height at which it was drawn. */
export interface Desk { left: number; right: number; rest: readonly [number, number]; key: readonly [number, number]; eyes: number; head: number; /** 0 away … 1 there. */ board: number; hit: number; /** How much it leans in, 0…1. */ lean: number }
/** The heights at which a leg was drawn: on the keys, and the five cells of each side. */
const DRAWN = [0, .17, .35, .57, .78, 1];
export function leg(h: number, first: number): [cell: number, rest: number] { let k = 0; for (let i = 1; i < DRAWN.length; i++) if (Math.abs(h - DRAWN[i]) < Math.abs(h - DRAWN[k])) k = i; return [k ? first + k - 1 : 0, h - DRAWN[k]]; }

export function createDesk(rand: () => number = Math.random) {
  const paws = createPaws(rand), eyes = createEyes(rand); let board = 0, way = 0, lean = 0, back = false;
  return {
    paws, eyes,
    arrive(): void { if (way > 0) return; way = 1; paws.arrive(); },
    /** It is there already, and the paws lie on it. */
    settle(): void { way = board = 1; paws.settle(); },
    /** Taken away from it. */
    clear(): void { way = board = lean = 0; paws.settle(); },
    /** Pushes the keyboard away. It is gone when `there` says so. */
    leave(): void { if (way > 0) { way = -1; paws.raise(); } },
    get there(): boolean { return board > 0 || way > 0; },
    get coming(): boolean { return way > 0 && board < 1; },
    get still(): boolean { return paws.still && eyes.still && lean < .01 && (way > 0 ? board >= 1 : board <= 0); },
    step(ms: number, quick: number, quiet: number, music: boolean): Desk {
      const busy = quiet < PAUSE && way > 0; if (way > 0) board = Math.min(1, board + ms / 90); else if (way < 0 && paws.up) { board = Math.max(0, board - ms / 130); if (!board) way = 0; }
      lean += ((busy ? quick : 0) - lean) * (1 - Math.exp(-ms / (busy ? 420 : 260))); if (lean > .55) back = true; else if (lean < .3) back = false;
      const p = paws.step(ms, quick, way > 0 && board > .35), [left, a] = leg(p.h[0], LEFT), [right, b] = leg(p.h[1], RIGHT);
      return { left, right, rest: [a, b], key: p.key, hit: p.hit, eyes: eyes.step(ms, busy, quick), head: music ? PHONES : back ? EARS : OPEN, board, lean };
    },
  };
}
