// How she moves: she writes, breathes and blinks, and her hair drifts (hair.ts). Nothing else, by the owner's word: a head that turns, looks up or smiles, hands that do other things, look uncanny on a painted face.
// The body comes after the pen, every part in its own time: the nib, then the fingers, then the wrist, the forearm, and hardly the elbow. Pure numbers, no drawing.
import { clamp, drift, elbow, mix, pull, reach, spring, type Spring } from './solve.ts';
import { Ink, PAGE, ROWS, STEP, createText, lineY, on, touch, type Page, type Rnd, type Step } from './write.ts';

/** What the room asks of her. */
export interface Mood { writing: boolean; /** A session is on: she works steadily. */ busy: boolean; sleepy: boolean }
/** Everything is how far a part is from where it lies in the painting, in picture pixels and radians: nought is the painting itself. */
export interface Pose {
  /** Chest, and the shoulders a moment later, 0…1. */ breath: number; rise: number; leanX: number;
  yaw: number; pitch: number; roll: number; headX: number; headY: number;
  /** Iris in the eye. */ eyeX: number; eyeY: number; /** How far the lids are open, 0…1. */ open: number;
  nibX: number; nibY: number; lift: number; tilt: number;
  handX: number; handY: number; turn: number; wristX: number; wristY: number; cuff: number; foreX: number; foreY: number; elbowX: number; elbowY: number;
}
const zero = (): Pose => ({ breath: 0, rise: 0, leanX: 0, yaw: 0, pitch: 0, roll: 0, headX: 0, headY: 0, eyeX: 0, eyeY: 0, open: 1, nibX: 0, nibY: 0, lift: 0, tilt: 0, handX: 0, handY: 0, turn: 0, wristX: 0, wristY: 0, cuff: 0, foreX: 0, foreY: 0, elbowX: 0, elbowY: 0 });

/** The writing hand as it is painted: the nib, the hollow the pen lies in, the heel it stands on, and the page. The one style has it a little elsewhere than the other. */
export interface Hand { nib: readonly [number, number]; web: readonly [number, number]; heel: readonly [number, number]; page: Page }
export const NIB = [928.5, 777.5] as const, HAND: Hand = { nib: NIB, web: [875, 682], heel: [842, 770], page: PAGE };
const SHOULDER = [985, 420, 0], POLE = [420, 960, -120], WRIST = [800, 720, 300], UPPER = 397, LOWER = 262, ELBOW = elbow(SHOULDER, WRIST, UPPER, LOWER, POLE, [0, 0, 0]), CUFF = 8;

/** Where her eyes rest while she writes: the iris, off its place in the painting. */
const EYE = [-.6, 2.5];

/** How fast she gets on along a line, in pixels a second: in a session, and when nobody works. */
const PACE = [9.4, 6.8];

/** `row`: the line she begins with. The others are full, the one after it is the oldest. */
export function createMotion(rnd: Rnd = Math.random, row = 1, hand: Hand = HAND) {
  const { nib: N, web: WEB, heel: HEEL, page } = hand, LEAN = Math.atan2(WEB[1] - N[1], WEB[0] - N[0]), text = createText(rnd, row, page), ink = new Ink(), pose = zero(), queue: Step[] = []; for (let i = 1; i <= ROWS; i++) { ink.turn((row + i) % ROWS); if (i < ROWS) for (const s of text.past(ink.row)) ink.lay(s); }
  let t = rnd() * 900, cur: Step | null = null, u = 0, seen = 0, slow = 1;
  // the nib on the page, without its lift
  let x = page.from, y = lineY(row, page.from, page), lift = 3, fx = x, fy = y, fl = lift;
  // the heel of the hand: it stands, and now and then it goes
  let hx = x - 10 - N[0], hy = lineY(row, x - 10, page) - N[1], gx0 = hx, gy0 = hy, gx1 = hx, gy1 = hy, gt = 1, gs = .3, big = 0;
  const creep = spring(), air = spring(), swing = spring(), pen = spring(), wx = spring(hx), wy = spring(hy), wr = spring(), ax = spring(hx * .6), ay = spring(hy * .6), ex = spring(), ey = spring(), bx = spring();
  // the head, twice sprung: it goes along the line with her eyes, by a hair's breadth
  const pre: Spring[] = [spring(), spring(), spring()], turn: Spring[] = [spring(), spring(), spring()], lids = spring(1);
  // the eyes: they rest on a place and jump to the next
  let sx = 0, sy = 0, s0x = 0, s0y = 0, s1x = 0, s1y = 0, st = 1, ss = .05, fix = x, fixAt = 0;
  let blinkAt = 1.4 + rnd() * 2.5, blink = -1, twice = false, second = false, bt = rnd(), bs = 4.6, bd = 1; const chest = spring(), rise = spring(), E = [0, 0, 0], Wr = [0, 0, 0];

  const glide = (px: number, py: number, sec: number, high: number) => { gx0 = hx; gy0 = hy; gx1 = px - N[0]; gy1 = py - N[1]; gt = 0; gs = sec; big = high; };
  const jump = (a: number, b: number) => { if (Math.abs(a - s1x) + Math.abs(b - s1y) < .12) return; s0x = sx; s0y = sy; s1x = a; s1y = b; st = 0; ss = .034 + .0075 * Math.hypot(a - sx, b - sy); };
  const begin = (s: Step) => {
    fx = x; fy = y; fl = lift; u = 0; seen = 0;
    if (s.do === 'hop' && s.hand) glide(s.hand[0], s.hand[1], s.sec * 1.16, .5); else if (s.do === 'home') { ink.turn(s.row); glide(s.hand[0], s.hand[1], s.sec * 1.08, 1); fix = s.x - 6; fixAt = t + .5; if (blink < 0 && rnd() < .4) blink = 0; }
    if (s.do === 'stroke') ink.down(s.s.x[0], s.s.y[0]);
  };
  /** The part of a step that lies `u` seconds in. */
  const go = (s: Step) => {
    const k = s.sec > 0 ? clamp(u / s.sec) : 1;
    if (s.do === 'stroke') { const p = on(s.s, k), i = Math.floor(p), n = s.s.n - 1; for (let j = seen + 1; j <= i; j++) ink.to(s.s.x[j], s.s.y[j], touch(j / n)); seen = Math.max(seen, i); const f = p - i, j = Math.min(n, i + 1); x = mix(s.s.x[i], s.s.x[j], f); y = mix(s.s.y[i], s.s.y[j], f); ink.to(x, y, touch(p / n)); lift = 0; if (k >= 1) ink.up(); return; }
    if (s.do === 'hop' || s.do === 'home') { const e = reach(k), b = 16 * k * k * (1 - k) * (1 - k); x = mix(fx, s.x, e); y = mix(fy, s.y, e); lift = fl * (1 - reach(k * 1.05)) + s.lift * b; return; }
    if (s.do === 'rest') { lift = mix(fl, s.lift, reach(u / Math.max(.09, Math.min(.2, s.sec)))); return; }
    // a pause: the nib comes away from the paper and waits there; the hand stays where it lies
    lift = mix(fl, 2.4, reach(u / .3)); x = fx; y = fy;
  };
  /** What she writes takes the oldest line away: as much of that one has gone as this one is full, never faster than an eighth in a second, and a good second before she needs the paper it is bare. While she rests, nothing goes. */
  const ebb = (s: Step, sec: number) => { if (s.do === 'think') return; const l = ink.next, left = ((s.do === 'home' ? page.from : x) - page.to - STEP * 2.5) / mix(PACE[0], PACE[1], slow); l.left = Math.max(0, l.left - sec * Math.min(l.left / Math.max(.2, left), 1 / 8)); };
  const next = (m: Mood): Step => {
    if (!queue.length) { if (m.writing) queue.push(...text.next(slow)); else queue.push({ do: 'think', sec: 2 }); }
    return queue.shift()!;
  };

  return {
    pose, ink, /** The nib is on the paper. */ get down() { return cur?.do === 'stroke'; },
    step(dt: number, m: Mood): Pose {
      if (dt <= 0) return pose; t += dt; slow += (m.busy ? 0 : 1) - slow > 0 ? Math.min(dt * .3, 1 - slow) : -Math.min(dt * .3, slow * (m.busy ? 1 : 0));
      // ── the pen ──
      for (let left = dt, n = 0; left > 1e-6 && n < 40; n++) {
        if (!cur) begin(cur = next(m)); const c: Step = cur;
        const take = Math.min(left, Math.max(0, c.sec - u)); u += take; left -= take; go(c); ebb(c, take); if (u >= c.sec - 1e-9) cur = null; else break;
      }
      // ── the hand ── it stands while the fingers write, creeps after them a little, and goes on when they have reached far enough
      gt = Math.min(1, gt + dt / gs); { const e = reach(gt); hx = mix(gx0, gx1, e); hy = mix(gy0, gy1, e); } const arc = 16 * gt * gt * (1 - gt) * (1 - gt);
      pull(creep, clamp((x - N[0] - hx) * .2, -3.4, 3.4), 5.5, 1, dt); pull(air, (big > .9 && gt < 1 ? .62 : .10) * lift + arc * (big > .9 ? 1.2 : 1.1), 24, 1, dt);
      const HX = hx + creep.x, HY = hy - air.x, ox = x - N[0] - HX; pull(swing, clamp(-ox * .0024, -.09, .09), 11, .9, dt);
      { // the pen lies in the hollow of the hand: when the nib goes one way its far end goes the other
        const wbx = HX + WEB[0] - (WEB[1] - HEEL[1]) * swing.x, wby = HY + WEB[1] + (WEB[0] - HEEL[0]) * swing.x; let a = Math.atan2(wby - (y - lift), wbx - x) - LEAN; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; pull(pen, clamp(a * .9, -.3, .3), 46, .92, dt);
      }
      // wrist, forearm, elbow: each one later than the last. The cuff sits on the wrist: it may hang back a little, no further
      pull(wx, HX, 15, .82, dt); pull(wy, HY, 17, .85, dt); const cx = HX - CUFF * Math.tanh((HX - wx.x) / CUFF), cy = HY - CUFF * .6 * Math.tanh((HY - wy.x) / (CUFF * .6)); pull(wr, swing.x * .7 + (HX - wx.x) * .0022, 12, .8, dt); Wr[0] = WRIST[0] + cx; Wr[1] = WRIST[1] + cy; Wr[2] = WRIST[2] + cy * 2.6; elbow(SHOULDER, Wr, UPPER, LOWER, POLE, E); pull(ax, wx.x * .66 + (E[0] - ELBOW[0]) * .34, 9, .86, dt); pull(ay, wy.x * .6 + (E[1] - ELBOW[1]) * .3, 9, .9, dt); pull(ex, E[0] - ELBOW[0], 6, .9, dt); pull(ey, (E[1] - ELBOW[1]) * .6, 6, .9, dt);
      pull(bx, wx.x * .026, 2.4, 1, dt);
      // ── the eyes ──
      { const home = cur?.do === 'home', to = home ? (cur as Step & { do: 'home' }).x - 6 : x - 3; if (t > fixAt && (Math.abs(to - fix) > 9.5 || home || t > fixAt + 1.6)) { fix = to + (rnd() - .5) * 3; fixAt = t + .28 + rnd() * .35; } }
      jump(EYE[0] + (fix - N[0]) * .034, EYE[1] + (y - N[1]) * .035); st = Math.min(1, st + dt / ss); { const e = reach(st); sx = mix(s0x, s1x, e); sy = mix(s0y, s1y, e); }
      // ── the head ──
      const goal = [(fix - N[0]) * .0001, (y - N[1]) * .0003, 0]; for (let i = 0; i < 3; i++) { pull(pre[i], goal[i] + drift(t * (.13 + i * .027), 20 + i) * .0028, 4.5, 1, dt); pull(turn[i], pre[i].x, 6, 1, dt); }
      // lids: a blink closes quickly and opens slower; tired eyes are lower and slower
      blinkAt -= dt; if (blink < 0 && blinkAt <= 0) { blink = 0; twice = !second && rnd() < .14; second = false; blinkAt = 2.1 + rnd() * rnd() * 7.5; } let shut = 0;
      if (blink >= 0) { blink += dt; const q = m.sleepy ? 1.9 : 1, c = .078 * q, d = .034 * q, o = .165 * q; shut = blink < c ? reach(blink / c) : blink < c + d ? 1 : 1 - reach((blink - c - d) / o); if (blink > c + d + o) { blink = -1; shut = 0; if (twice) { twice = false; second = true; blinkAt = .06; } } }
      pull(lids, m.sleepy ? .56 : .64, 3, 1, dt);
      // ── breath ── no two alike; the chest first, then the shoulders
      bt += dt / bs; if (bt >= 1) { bt -= 1; bs = (m.sleepy ? 5.6 : 4.3) + rnd() * 1.3; bd = .72 + rnd() * .4; if (rnd() < .06) { bs *= 1.25; bd = 1.45; } } const deep = bd * (bt < .40 ? reach(bt / .40) : bt < .94 ? 1 - reach((bt - .40) / .54) : 0); pull(chest, deep, 14, 1, dt); pull(rise, chest.x, 5.2, .9, dt);

      const p = pose; p.breath = chest.x; p.rise = rise.x; p.leanX = bx.x; p.yaw = turn[0].x; p.pitch = turn[1].x; p.roll = turn[2].x; p.headX = bx.x * .4 + turn[0].x * 40; p.headY = -rise.x * .5 + turn[1].x * 46;
      p.eyeX = sx; p.eyeY = sy; p.open = lids.x * (1 - shut); p.nibX = x - N[0]; p.nibY = y - lift - N[1]; p.lift = lift; p.tilt = pen.x; p.handX = HX; p.handY = HY; p.turn = swing.x; p.wristX = cx; p.wristY = cy; p.cuff = wr.x; p.foreX = ax.x; p.foreY = ay.x; p.elbowX = ex.x; p.elbowY = ey.x; return p;
    },
  };
}
export type Motion = ReturnType<typeof createMotion>;
/** The painting itself. */
export const still = zero;
