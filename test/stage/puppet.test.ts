import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { HAND, NIB, createMotion, still, type Mood, type Pose } from '../../src/stage/puppet/motion.ts';
import { COUNT, CHAINS } from '../../src/stage/puppet/hair.ts';
import { SIZE, createRig, type RigArt } from '../../src/stage/puppet/rig.ts';
import { elbow, follow, pull, reach, spring } from '../../src/stage/puppet/solve.ts';
import { GLYPHS, PAGE, ROOM, ROWS, dice, lineY, put, type Ink } from '../../src/stage/puppet/write.ts';

const calmly: Mood = { writing: true, busy: true, sleepy: false };
/** `sec` seconds at 60 pictures a second. */
function run(sec: number, seen: (p: Pose, m: ReturnType<typeof createMotion>, i: number) => void, mood: Partial<Mood> | ((t: number) => Partial<Mood>) = {}, seed = 5) {
  const m = createMotion(dice(seed), 1); for (let i = 0; i < sec * 60; i++) seen(m.step(1 / 60, { ...calmly, ...(typeof mood === 'function' ? mood(i / 60) : mood) }), m, i); return m;
}

test('a spring does the same in one long step as in many short ones', () => {
  for (const z of [.4, .82, 1]) { const a = spring(), b = spring(); a.v = b.v = 3; pull(a, 7, 9, z, .4); for (let i = 0; i < 40; i++) pull(b, 7, 9, z, .01); assert.ok(Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.v - b.v) < 1e-8); }
});
test('a reach starts and ends without a jerk', () => { assert.equal(reach(0), 0); assert.equal(reach(1), 1); assert.ok(reach(.01) < 1e-4 && 1 - reach(.99) < 1e-4); });
test('the bones of the arm keep their length wherever the hand goes', () => {
  const s = [985, 420, 0], out = [0, 0, 0]; for (let i = 0; i < 40; i++) { const w = [760 + i * 3, 690 + (i % 7) * 8, 300]; elbow(s, w, 397, 262, [420, 960, -120], out); assert.ok(Math.abs(Math.hypot(out[0] - s[0], out[1] - s[1], out[2] - s[2]) - 397) < .01); assert.ok(Math.abs(Math.hypot(out[0] - w[0], out[1] - w[1], out[2] - w[2]) - 262) < .01); }
});
test('the skin moves as a whole when all its handles do', () => {
  const h = [[0, 0], [100, 10], [40, 90], [150, 120]] as const, xs = [20, 77, 130, 0], ys = [30, 60, 5, 0], w = follow(h, xs, ys, 0, 4);
  for (let p = 0; p < 4; p++) { let sum = 0, x = 0, y = 0; for (let j = 0; j < 4; j++) { const k = w[p * 4 + j]; sum += k; x += k * h[j][0]; y += k * h[j][1]; } assert.ok(Math.abs(sum - 1) < 1e-4 && Math.abs(x - xs[p]) < .01 && Math.abs(y - ys[p]) < .01); } assert.ok(Math.abs(w[12] - 1) < 1e-4, 'a point on a handle is the handle');
});

test('every character has its strokes on the line and in its place', () => {
  const r = dice(3); for (const g of GLYPHS) { assert.ok(g.length >= 1 && g.length <= 6); for (const s of put(g, 910, 1, r)) { assert.ok(s.sec > .08 && s.sec < .25, `${s.sec}`); for (let i = 0; i < s.n; i++) assert.ok(Math.abs(s.x[i] - 910) < 7.5 && Math.abs(s.y[i] - lineY(1, 910)) < 5.5, `${s.x[i]} ${s.y[i]}`); } }
});
test('the ink is what the nib has touched, and it stays', () => {
  let strokes = 0, was = false, rows = 0, last = -1; const copy = Array.from({ length: ROWS }, () => new Float32Array(0));
  run(150, (p, m) => {
    const { ink } = m, x = NIB[0] + p.nibX, y = NIB[1] + p.nibY; if (ink.row !== last) { rows++; last = ink.row; copy[last] = new Float32Array(0); }
    if (m.down) { assert.ok(Math.hypot(ink.x - x, ink.y - y) <= .6, `the nib is ${Math.hypot(ink.x - x, ink.y - y)} from its ink`); assert.equal(p.lift, 0); if (!was) strokes++; } was = m.down;
    // what was there keeps its place, on all lines
    ink.lines.forEach((l, n) => { const at = n * ROOM * 8, c = copy[n]; assert.ok(l.n * 8 >= c.length); for (let i = 0; i < c.length; i += 97) assert.equal(ink.v[at + i], c[i]); if (n === last || !c.length) copy[n] = ink.v.slice(at, at + l.n * 8); });
    assert.ok(ink.x > PAGE.to - 12 && ink.x < PAGE.from + 8, `${ink.x}`);
  }); assert.ok(strokes > 250, `${strokes} strokes`); assert.ok(rows > ROWS * 2, `${rows} lines`);
});
/** Ink on the page, in full lines. */
const FULL = 740, black = (i: Ink): number => i.lines.reduce((s, l) => s + l.n * l.left, 0) / FULL;
test('nobody ever sees the page empty itself: a line goes while another comes, too slowly to notice', () => {
  for (const [mood, seed] of [[{}, 5], [{ busy: false }, 6], [{}, 7], [(t: number) => ({ busy: t % 90 < 40, writing: t % 50 < 37 }), 8]] as const) {
    let was = NaN, row = -1, rest = 1, lines = 0; const left = new Array<number>(ROWS).fill(1);
    run(400, (_p, { ink }) => {
      const now = black(ink); assert.ok(now > 2.3 && now < 4, `${now} lines of ink`); if (was) assert.ok(Math.abs(now - was) < .04, `the ink jumps by ${now - was}`); was = now;
      if (ink.row !== row) { if (row >= 0) { assert.equal(ink.row, (row + 1) % ROWS); assert.ok(rest < .03, `${rest} of the old line is there when she comes to write on it`); lines++; } row = ink.row; left[row] = 1; }
      ink.lines.forEach((l, n) => { assert.ok(l.left <= left[n] && left[n] - l.left <= .126 / 60, `line ${n} pales by ${left[n] - l.left}`); if (l !== ink.next) assert.equal(l.left, 1, 'only the oldest line goes'); left[n] = l.left; }); rest = ink.next.left;
    }, mood, seed); assert.ok(lines > 14, `${lines} lines`);
  }
});
test('while she does not write no line goes, and none comes back', () => {
  let from = 0, kept: number[] = [], still = 0; run(240, (_p, { ink }, i) => { const t = (i / 60) % 24; if (t < 12) { from = 0; return; } /* she ends her word first */ if (t < 15.5) return; const now = ink.lines.flatMap((l) => [l.n, l.left]); if (from++) { assert.deepEqual(now, kept); still++; } kept = now; }, (t) => ({ writing: t % 24 < 12 })); assert.ok(still > 60 * 60, `${still}`);
});
test('a full line has room in its ribbon, on a fast screen too', () => { for (const hz of [30, 60, 144, 240]) { const m = createMotion(dice(9), 1); let most = 0; for (let i = 0; i < 120 * hz; i++) { m.step(1 / hz, calmly); most = Math.max(most, ...m.ink.lines.map((l) => l.n)); } assert.ok(most > 600 && most < ROOM * .8, `${most} at ${hz}`); } });
test('from the last line up to the first her hand goes as calmly as from any other to the next', () => {
  const fast = new Array<number>(ROWS).fill(0), jerk = new Array<number>(ROWS).fill(0); let row = -1, home = 0, x = 0, y = 0, v = 0, w = 0;
  run(400, (p, { ink }) => { if (ink.row !== row) { row = ink.row; home = 80; } const a = p.handX - x, b = p.handY - y; if (home-- > 0 && x) { fast[row] = Math.max(fast[row], Math.hypot(a, b)); jerk[row] = Math.max(jerk[row], Math.hypot(a - v, b - w)); } x = p.handX; y = p.handY; v = a; w = b; });
  assert.ok(fast[0] <= Math.max(...fast.slice(1)) && jerk[0] <= Math.max(...jerk.slice(1)), `${fast} ${jerk}`);
});
test('nothing about her jumps: whatever she does, speed changes gently', () => {
  // the most a part may change its speed from one picture to the next, in pixels (radians for the head) a frame
  const most: [keyof Pose, number][] = [['handX', 1.6], ['handY', 1.6], /* the cuff sits on the wrist and has to come along */ ['wristX', 1], ['wristY', 1], ['foreX', .16], ['foreY', .16], ['elbowX', .08], ['elbowY', .08], ['headX', .05], ['headY', .05], ['yaw', .0011], ['pitch', .0011], ['roll', .0011], ['breath', .004], ['rise', .003], ['leanX', .01], ['tilt', .012], ['turn', .003]];
  for (const mood of [{}, { busy: false }, (t: number) => ({ writing: t % 40 < 20 })] as const) {
    const a: Record<string, number> = {}, v: Record<string, number> = {}, worst: Record<string, number> = {};
    run(120, (p, _m, i) => { for (const [n] of most) { const s = p[n] - (a[n] ?? p[n]); if (i > 90) worst[n] = Math.max(worst[n] ?? 0, Math.abs(s - v[n])); v[n] = s; a[n] = p[n]; } }, mood);
    for (const [n, k] of most) assert.ok(worst[n] <= k, `${n} changes by ${worst[n]} (${k})`);
  }
});
test('her eyes are open while she writes, look at the page, and blink', () => {
  let open = 0, all = 0, blinks = 0, shut = false; run(120, (p) => { all++; if (p.open > .6) open++; const s = p.open < .1; if (s && !shut) blinks++; shut = s; });
  /* a blink is a good quarter of a second, some thirteen a minute */ assert.ok(open / all > .92, `${open / all}`); assert.ok(blinks > 18 && blinks < 60, `${blinks} in two minutes`);
});
const figure = (style: string): RigArt => JSON.parse(readFileSync(new URL(`../../public/art/${style}/desk/rig.json`, import.meta.url), 'utf8'));
for (const style of ['ink', 'soft']) {
  test(`${style}: at rest every part lies where it was painted`, () => {
    const rig = createRig(figure(style)); rig.step(still(), 1 / 60);
    for (const n of ['torso', 'rest', 'sleeve', 'cuff', 'hand', 'index', 'pen', 'neck', 'face', 'phones']) { const s = rig.spans[n]; assert.ok(s.to > s.from, n); for (let i = s.from; i < s.to; i++) assert.ok(Math.hypot(rig.v[i * SIZE] - rig.rest.x[i], rig.v[i * SIZE + 1] - rig.rest.y[i]) < .01, `${n} ${i}`); }
  });
  test(`${style}: her hair drifts so that one sees it, softly, and only its ends`, () => {
    const art = figure(style), rig = createRig(art), m = createMotion(dice(4), 1, art.hand ?? HAND), lo = new Float32Array(COUNT).fill(99), hi = new Float32Array(COUNT).fill(-99), was = new Float32Array(COUNT), v = new Float32Array(COUNT); let jump = 0, fast = 0;
    for (let i = 0; i < 50 * 60; i++) { rig.step(m.step(1 / 60, calmly), 1 / 60); for (let k = 0; k < COUNT; k++) { const x = rig.hair[k * 2], d = x - was[k]; was[k] = x; if (i > 120) { lo[k] = Math.min(lo[k], x); hi[k] = Math.max(hi[k], x); jump = Math.max(jump, Math.abs(d - v[k])); fast = Math.max(fast, Math.abs(d)); } v[k] = d; } }
    let k = 0; for (const c of CHAINS) { const way = c.nodes.map(() => { const w = hi[k] - lo[k]; k++; return w; }); assert.ok(way[0] < 1.6, `${c.name} at its root ${way[0]}`); assert.ok(way.at(-1)! > 3 && way.at(-1)! < 14, `${c.name} at its end ${way.at(-1)}`); } assert.ok(jump < .012 && fast < .2, `${jump} ${fast}`);
  });
}
test('her head stays with the page: writing or not, whoever looks at it sees a painting that breathes', () => {
  for (const mood of [{}, { busy: false }, { writing: false }]) run(300, (p) => { assert.ok(Math.abs(p.yaw) < .022 && Math.abs(p.pitch) < .02 && Math.abs(p.roll) < .006, `${p.yaw} ${p.pitch} ${p.roll}`); assert.ok(Math.abs(p.headX) < 3 && Math.abs(p.headY) < 1.8, `${p.headX} ${p.headY}`); }, mood);
});
test('who does not write holds the pen still over the page', () => {
  let x = 0, y = 0; run(40, (p, m, i) => { if (i > 12 * 60) { assert.equal(m.down, false); assert.ok(Math.hypot(p.nibX - x, p.nibY - y) < .05); } x = p.nibX; y = p.nibY; }, (t) => ({ writing: t < 4 }));
});
