// Stations on the land outside. A station stands at a point of the way the land has gone, so it comes, stops and leaves exactly as the snow
// under it does. Pure: the picture is drawn by platform.ts.
/** Pixels of the painting per unit of way: the pace of the nearest strip. */
export const PX = 430;
/** The platform: its width, where the sign stands on it, where that sign comes to rest in the painting, and the glass one sees it through. */
export const WIDE = 1500, SIGN = 600, REST = 620, GLASS = [124, 1188] as const;
/** The train answers slowly: this much of the difference in a second (src/stage: pace). What it still rolls once nobody drives it. */
const ANSWER = .45; export const tail = (pace: number): number => pace / ANSWER;

export interface Sign { line: string; name: string; prev?: string; next?: string }
export interface Berth extends Sign { /** The way at which the sign stands where it should. */ at: number; /** A lamp that waits for the train. */ waits: boolean; /** When the train had stopped there, on the clock of the caller. */ since: number | null }
export const edge = (b: { at: number }, way: number): number => REST - SIGN + PX * (b.at - way);
export const inView = (b: { at: number }, way: number): boolean => { const x = edge(b, way); return x < GLASS[1] + 40 && x + WIDE > GLASS[0] - 40; };
/** From here on a platform would have to be seen on the right. */
const NEAR = (GLASS[1] + 40 - (REST - SIGN)) / PX;
const same = (a: Sign, b: Sign) => a.line === b.line && a.name === b.name;

/** Way covered in the next `sec` seconds, and the pace after that, when the train is driven like this. */
export function ahead(pace: number, wish: (t: number) => number, sec: number): { way: number; pace: number } {
  let way = 0, left = Math.max(0, sec), t = 0; while (left > 1e-6) { const d = Math.min(.1, left); pace += (wish(t + d / 2) - pace) * (1 - Math.exp(-ANSWER * d)); way += pace * d; t += d; left -= d; } return { way, pace };
}
/** So hard has one to drive or brake for what is still to go beyond the roll. */
export const brake = (need: number): number => (need > 0 ? Math.min(.6, need / 1.1) : Math.max(-.3, need / 1.1));

export interface Now {
  way: number; pace: number; clock: number;
  /** The train is to stand here. */ stand: Sign | null;
  /** On the way: the station that comes, in how many seconds, and whether one gets off there. */ coming: { sign: Sign; sec: number; last: boolean } | null;
  /** The timetable's pace so many seconds from now. */ plan: (t: number) => number;
  /** Nobody has been looking: whatever should be there is there. */ jump: boolean;
}
export function drive(old: readonly Berth[], n: Now): { berths: Berth[]; wish: number } {
  let berths = old.filter((b) => edge(b, n.way) + WIDE > GLASS[0] - 40); const roll = tail(n.pace);
  if (n.stand) {
    const s = n.stand; let b = berths.find((q) => same(q, s) && q.at - n.way > -.2);
    if (n.jump) { b = { ...s, at: n.way + roll, waits: false, since: n.clock - 1e4 }; berths = [b]; }
    else if (!b) { b = { ...s, at: n.way + Math.max(NEAR, roll, ...berths.map((q) => q.at + WIDE / PX + .05 - n.way)), waits: true, since: null }; berths = [...berths, b]; }
    if (b.since == null && Math.abs(b.at - n.way) < .03 && Math.abs(n.pace) < .03) { const at = { ...b, since: n.clock }; berths = berths.map((q) => (q === b ? at : q)); b = at; }
    return { berths, wish: brake(b.at - n.way - roll) };
  }
  const c = n.coming; if (!c) return { berths, wish: n.plan(0) };
  if (n.jump) berths = []; let b = berths.find((q) => same(q, c.sign) && q.at > n.way);
  if (!b && c.sec < 60) { const w = ahead(n.pace, n.plan, c.sec), to = w.way + (c.last ? tail(w.pace) : 0); if (to < NEAR && to > .3) { b = { ...c.sign, at: n.way + to, waits: c.last, since: null }; berths = [...berths, b]; } }
  if (!b || !c.last) return { berths, wish: n.plan(0) };
  // the timetable says how, the platform says where
  let rest = 0; for (let t = .1; t < c.sec; t += .2) rest += n.plan(t) * .2; const need = b.at - n.way - roll; return { berths, wish: rest > .1 ? Math.min(1, n.plan(0) * Math.max(0, Math.min(1.5, need / rest))) : brake(need) };
}
/** An old lamp: it blinks before it burns. Milliseconds since it was switched on, or null while it is off. */
export function burning(b: Berth, clock: number): number { if (!b.waits) return 1; if (b.since == null) return 0; const t = clock - b.since; return t < 70 ? .65 : t < 150 ? .12 : Math.min(1, .3 + .7 * ((t - 150) / 420)); }
