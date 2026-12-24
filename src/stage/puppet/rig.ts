// The figure as cut-out parts on soft meshes. Every part is painted, every corner of its mesh follows the bones by weights that are worked out once; then a frame is one run over
// one array and one drawing call. In the resting pose every corner lies exactly where it lies in the painting.
import type { Box, Plate } from '../types.ts';
import { clamp, follow, mix, smooth } from './solve.ts';
import { CHAINS, createDraught, createHair, hang } from './hair.ts';
import { HAND as OWN, type Hand, type Pose } from './motion.ts';

type At = [x: number, y: number, w: number, h: number];
type Line = [number, number][];
/** A painted part: its place on the sheet and on the picture, its mesh, and which cells of it hold anything. */
export interface Part { at: At; box: Box; nx: number; ny: number; on: string }
export interface Eye { /** Edge of the upper lid, crease above it: closed, and open on the page. `m`: points in front of the inner and behind the outer corner. */ U: [Line, Line]; C: [Line, Line]; L: Line; m: [number, number]; iris: [x: number, y: number, r: number] }
export interface RigArt {
  sheet: [number, number]; lights: Plate[]; parts: Record<string, Part>; strips: Record<string, { at: At; up: number; dn: number }>;
  eyes: { L: Eye; R: Eye }; lines: Record<'cable' | 'strand', { at: At; line: Line; half: number }>; bits: Record<'iris' | 'white' | 'lid' | 'glint', At>;
  /** Where this painting has the writing hand, when it is not where the first one has it. */ hand?: Hand;
  /** How much further her lids are open while she looks down, where this painting draws them lower than the first one does. */ wake?: number;
}

/** What lies where, from the back to the front. The first ones belong to the room, and what is written comes between them and the figure. */
const UNDER = ['page'], ORDER = ['shadeS', 'shadeH', 'neck', 'torso', 'hairB', 'face', 'eyes', 'hairF', 'phones', 'strand', 'cable', 'rest', 'sleeve', 'hand', 'pen', 'index', 'cuff'];
/** Corner: x, y on the picture, u, v on the sheet, opacity. */ export const SIZE = 5;

// ── what follows what ──
const PIVOT = [1255, 424] as const, HEAD = { x: 1178, y: 205, rx: 196, ry: 220, z: 122, mid: 1200, low: 318 };
/** How far a point of the head lies in front of the axis it turns about. */
const depth = (x: number, y: number): number => { const r = ((x - HEAD.x) / HEAD.rx) ** 2 + ((y - HEAD.y) / HEAD.ry) ** 2, nose = 15 * Math.exp(-(((x - 1147) / 15) ** 2 + ((y - 326) / 20) ** 2)); return HEAD.z * Math.max(0, 1 - r) ** 1.15 + nose; };
/** Handles of the sleeve and what carries each: the body, the elbow, the forearm, the wrist. `lies`: how much of a way upwards it stays behind, because the wool lies on the desk there. */
const SLEEVE: [x: number, y: number, body: number, elbow: number, fore: number, wrist: number, lies?: number][] = [
  [985, 372, 1, 0, 0, 0], [952, 372, 1, 0, 0, 0], [1012, 470, 1, 0, 0, 0], [1010, 575, .92, .08, 0, 0], [905, 440, .8, .2, 0, 0], [965, 520, .8, .12, .08, 0], [840, 512, .5, .5, 0, 0], [770, 585, .15, .65, .2, 0], [890, 590, .3, .3, .3, .1],
  [700, 640, 0, .85, .15, 0], [672, 712, 0, 1, 0, 0], [690, 766, 0, .8, .2, 0, .9], [758, 642, 0, .3, .5, .2], [728, 700, 0, .45, .45, .1], [742, 768, 0, .25, .4, .35, .5],
  [776, 690, 0, 0, .1, .9], [803, 666, 0, 0, .1, .9], [838, 664, 0, 0, .1, .9], [778, 750, 0, 0, 0, 1], [790, 775, 0, 0, 0, 1], [762, 770, 0, 0, .1, .9], [874, 690, 0, 0, .15, .85], [868, 750, 0, 0, .1, .9],
  [905, 645, .05, .15, .35, .45], [950, 690, .15, .22, .38, .25], [988, 645, .55, .2, .2, .05], [990, 745, .3, .25, .35, .1, 1], [930, 752, .05, .2, .4, .35, .95],
];
/** Handles of the hand, and how much each goes with the pen instead of the heel: the little finger hardly, thumb and first finger wholly. */
const GRIP: [x: number, y: number, pen: number][] = [[765, 690, 0], [790, 740, 0], [812, 748, 0], [848, 773, 0], [872, 772, .16], [815, 700, 0], [836, 670, .06], [845, 722, .12], [862, 742, .30], [885, 757, .55], [903, 764, .88], [872, 700, .52], [893, 722, .82], [908, 748, 1], [875, 676, .36], [905, 688, .72], [923, 706, .9], [918, 738, 1]];

interface Span { from: number; to: number }
export function createRig(art: RigArt) {
  const { nib: NIB, heel: HEEL } = art.hand ?? OWN, HAND = GRIP.map(([x, y, k]) => [x + k * (NIB[0] - OWN.nib[0]), y + k * (NIB[1] - OWN.nib[1]), k] as const), P = art.parts, count = (p: Part) => (p.nx + 1) * (p.ny + 1), EYE = 33, ROWS = 4, strips = (e: Eye) => (e.U[0].length + e.C[0].length) * 2 * 2 + e.L.length * 2, room = (n: string) => (n === 'eyes' ? 2 * (EYE * (ROWS + 1) * 4) + strips(art.eyes.L) + strips(art.eyes.R) : n === 'cable' || n === 'strand' ? art.lines[n].line.length * 2 : P[n] ? count(P[n]) : 0);
  const names = [...UNDER, ...ORDER], total = names.reduce((a, n) => a + room(n), 0), v = new Float32Array(total * SIZE), rx = new Float32Array(total), ry = new Float32Array(total), spans: Record<string, Span> = {}, index: number[] = []; let n = 0, first = 0;
  const [SW, SH] = art.sheet, uvs = (at: At, u: number, w: number): [number, number] => [(at[0] + u * at[2]) / SW, (at[1] + w * at[3]) / SH];
  const quads = (cols: number, rows: number, base: number, on?: string) => { for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { if (on && on[j * cols + i] !== '1') continue; const a = base + j * (cols + 1) + i, b = a + cols + 1; index.push(a, a + 1, b, b, a + 1, b + 1); } };
  const corner = (x: number, y: number, uv: [number, number]) => { rx[n] = x; ry[n] = y; const i = n * SIZE; v[i] = x; v[i + 1] = y; v[i + 2] = uv[0]; v[i + 3] = uv[1]; v[i + 4] = 1; n++; };
  /** Two corners for every point of a line, one on either side of it. */
  const band = (at: At, points: number): number => { const base = n; for (let i = 0; i < points; i++) for (const k of [0, 1]) corner(0, 0, uvs(at, i / (points - 1), k)); for (let i = 0; i < points - 1; i++) { const a = base + i * 2; index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } return base; };
  /** The same, on a sheet where the line runs downwards. */
  const cord = (at: At, points: number): number => { const base = n; for (let i = 0; i < points; i++) for (const k of [0, 1]) corner(0, 0, uvs(at, k, i / (points - 1))); for (let i = 0; i < points - 1; i++) { const a = base + i * 2; index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } return base; };
  const eyes: Record<'L' | 'R', { white: number; iris: number; lid: number; glint: number; low: number; crease: number[]; lash: number[] }> = {} as never, cords: Record<string, number> = {};
  for (const name of names) {
    const from = n; if (name === ORDER[0]) first = index.length;
    if (name === 'eyes') for (const e of ['L', 'R'] as const) {
      const sheet = (at: At): number => { const base = n; for (let j = 0; j <= ROWS; j++) for (let i = 0; i < EYE; i++) corner(0, 0, uvs(at, i / (EYE - 1), j / ROWS)); quads(EYE - 1, ROWS, base); return base; }, E = art.eyes[e], S = art.strips;
      eyes[e] = { white: sheet(art.bits.white), iris: sheet(art.bits.iris), lid: sheet(art.bits.lid), glint: sheet(art.bits.glint), low: band(S[`low${e}`].at, E.L.length), crease: [0, 1].map((k) => band(S[`crease${e}${k}`].at, E.C[k].length)), lash: [0, 1].map((k) => band(S[`lash${e}${k}`].at, E.U[k].length)) };
    } else if (name === 'cable' || name === 'strand') cords[name] = cord(art.lines[name].at, art.lines[name].line.length);
    else if (P[name]) { const p = P[name], [bx, by, bw, bh] = p.box; for (let j = 0; j <= p.ny; j++) for (let i = 0; i <= p.nx; i++) corner(bx + (bw * i) / p.nx, by + (bh * j) / p.ny, uvs(p.at, i / p.nx, j / p.ny)); quads(p.nx, p.ny, from, p.on); }
    spans[name] = { from, to: n };
  }

  // the body: lean, breath sideways, breath upwards, shoulders
  const B = new Float32Array(total * 4); for (let i = 0; i < total; i++) { const x = rx[i], y = ry[i], up = 1 - smooth(y, 455, 742); B[i * 4] = up; B[i * 4 + 1] = clamp((x - 1235) / 330, -1.1, 1.1) * 1.5 * Math.exp(-(((y - 530) / 120) ** 2)); B[i * 4 + 2] = 1.55 * (1 - smooth(y, 520, 735)); B[i * 4 + 3] = 1.35 * (1 - smooth(y, 385, 520)); }
  const Z = new Float32Array(total); for (let i = 0; i < total; i++) Z[i] = depth(rx[i], ry[i]);
  const neck = new Float32Array(P.neck ? count(P.neck) : 0); for (let i = 0; i < neck.length; i++) neck[i] = 1 - smooth(ry[spans.neck.from + i], 345, 432);
  const sleeve = follow(SLEEVE.map((h) => [h[0], h[1]] as const), rx, ry, spans.sleeve.from, spans.sleeve.to), cuff = follow(SLEEVE.map((h) => [h[0], h[1]] as const), rx, ry, spans.cuff.from, spans.cuff.to), hand = follow(HAND.map((h) => [h[0], h[1]] as const), rx, ry, spans.hand.from, spans.hand.to), finger = follow(HAND.map((h) => [h[0], h[1]] as const), rx, ry, spans.index.from, spans.index.to), sd = new Float32Array(SLEEVE.length * 2), hd = new Float32Array(HAND.length * 2);

  // hair: which weights of which chains a corner follows. Only what counts is kept
  const hairAt: number[] = [], hairNode: number[] = [], hairW: number[] = []; {
    const w = new Array<number>(6), start = CHAINS.map((_, c) => CHAINS.slice(0, c).reduce((a, k) => a + k.nodes.length, 0));
    const place = (c: number, y: number): number => { const N = CHAINS[c].nodes, top = N[0].y - (N[1].y - N[0].y); if (y <= top) return -1; let i = -1, a = top; while (i < N.length - 1 && y > N[i + 1].y) { a = N[i + 1].y; i++; } return i >= N.length - 1 ? N.length - 1 : i + (y - a) / (N[i + 1].y - a); };
    for (const part of ['hairB', 'hairF']) for (let i = spans[part].from; i < spans[part].to; i++) {
      const x = rx[i], y = ry[i], out = 1 - smooth(x, 978, 1034), rightSide = smooth(x, 1262, 1300), face = smooth(x, 1078, 1090) * (1 - smooth(x, 1256, 1276)) * (1 - smooth(y, 318, 326)) * smooth(y, 178, 215), l = 1 - smooth(x, 1109, 1117), f = smooth(x, 1160, 1172), low = smooth(y, 300, 352) * (1 - rightSide);
      w[0] = low * (1 - out * (1 - smooth(y, 330, 420))); w[1] = out * (1 - smooth(y, 400, 470)) * smooth(y, 120, 200); w[2] = rightSide * smooth(y, 235, 290); const strands = part === 'hairF' ? face * (1 - w[0]) : 0; w[3] = strands * (1 - l) * (1 - f); w[4] = strands * f; w[5] = strands * l;
      for (let c = 0; c < CHAINS.length; c++) { if (w[c] < .004) continue; const N = CHAINS[c].nodes, k = hang(place(c, y), N.length, []); for (let j = 0; j < N.length; j++) if (Math.abs(k[j] * w[c]) > .002) { hairAt.push(i); hairNode.push(start[c] + j); hairW.push(k[j] * w[c]); } }
    }
  }
  const HA = Uint16Array.from(hairAt), HN = Uint8Array.from(hairNode), HW = Float32Array.from(hairW), hair = createHair(), draught = createDraught(Math.random() * 400);

  // ── numbers of one frame ──
  let lx = 0, ly = 0, br = 0, sh = 0, cy = 1, sy = 0, cp = 1, sp = 0, cr = 1, sr = 0, px = 0, py = 0; const o = [0, 0], q = [0, 0], cable = [{ x: 0, y: 0, vx: 0, vy: 0 }];
  const bodyAt = (x: number, y: number, to: number[]) => { const up = 1 - smooth(y, 455, 742); to[0] = lx * up + br * clamp((x - 1235) / 330, -1.1, 1.1) * 1.5 * Math.exp(-(((y - 530) / 120) ** 2)); to[1] = ly * up - br * 1.55 * (1 - smooth(y, 520, 735)) - sh * 1.35 * (1 - smooth(y, 385, 520)); };
  /** Where a point of the head goes: turned about the axis down through it, then about the one through the ears, tilted at the neck, and carried by the shoulders. */
  const headTo = (x: number, y: number, z: number, to: number[]) => { const X = HEAD.mid + (x - HEAD.mid) * cy + z * sy, z2 = z * cy - (x - HEAD.mid) * sy, Y = HEAD.low + (y - HEAD.low) * cp + z2 * sp, a = X - PIVOT[0], b = Y - PIVOT[1]; to[0] = PIVOT[0] + a * cr - b * sr + px; to[1] = PIVOT[1] + a * sr + b * cr + py; };
  const headWay = (x: number, y: number, to: number[]) => { headTo(x, y, depth(x, y), to); to[0] -= x; to[1] -= y; };
  const set = (i: number, x: number, y: number) => { v[i * SIZE] = x; v[i * SIZE + 1] = y; };
  const each = (s: Span, k: Float32Array, d: Float32Array, m: number) => { for (let i = s.from, r = 0; i < s.to; i++, r += m) { let x = rx[i], y = ry[i]; for (let j = 0; j < m; j++) { const w = k[r + j]; x += w * d[j * 2]; y += w * d[j * 2 + 1]; } set(i, x, y); } };
  const lineX = new Float32Array(64), lineY = new Float32Array(64);
  /** Lays a band along the line in `lineX`, `lineY`. */
  const lay = (base: number, m: number, up: number, dn: number, alpha: number, side = 1) => { for (let i = 0; i < m; i++) { const a = Math.max(0, i - 1), b = Math.min(m - 1, i + 1); let nx = -(lineY[b] - lineY[a]), ny = lineX[b] - lineX[a]; const l = Math.sqrt(nx * nx + ny * ny) || 1; nx *= side / l; ny *= side / l; const j = base + i * 2, x = lineX[i], y = lineY[i]; put(j, x - nx * up, y - ny * up, alpha); put(j + 1, x + nx * dn, y + ny * dn, alpha); } };
  /** The lid runs on past the corner of the eye; so far along it the eye itself is open. */
  const ends = { L: 0, R: 0 }; for (const e of ['L', 'R'] as const) { const E = art.eyes[e], c = E.L[2 + EYE - 1], U = E.U[1], m0 = E.m[0]; let best = 1e9; for (let i = 0; i <= (EYE - 1) * 4; i++) { const a = i / 4, j = m0 + Math.floor(a), f = a % 1, d = Math.hypot(mix(U[j][0], U[Math.min(U.length - 1, j + 1)][0], f) - c[0], mix(U[j][1], U[Math.min(U.length - 1, j + 1)][1], f) - c[1]); if (d < best) { best = d; ends[e] = a; } } }
  let faceZ = 0; const put = (i: number, x: number, y: number, a: number) => { headTo(x, y, faceZ || depth(x, y), q); const k = i * SIZE; v[k] = q[0]; v[k + 1] = q[1]; v[k + 4] = a; };

  function eye(e: 'L' | 'R', p: Pose): void {
    const E = art.eyes[e], I = eyes[e], S = art.strips, m0 = E.m[0], o = clamp(p.open), open = o + (art.wake ?? 0) * smooth(o, .2, .6) * (1 - o), shut = 1 - open, side = e === 'L' ? -1 : 1, [U0, U1] = E.U, m = U0.length;
    // the upper lid on its way between two drawings; the lower one comes up to meet it at the very end
    const ux = (i: number) => mix(U1[i][0], U0[i][0], shut), uy = (i: number) => mix(U1[i][1], U0[i][1], shut), meet = smooth(shut, .55, 1);
    const cx = E.iris[0] + p.eyeX, cy = E.iris[1] + (e === 'L' ? 1.6 : 1.2) + p.eyeY + shut * 1.5, r = E.iris[2] * .97, at = art.bits.iris, ga = art.bits.glint, la = art.bits.lid, gx = cx + 3.1 - p.eyeX * .45, gy = cy - 2.6 - p.eyeY * .4, gr = 2.5;
    for (let i = 0; i < EYE; i++) {
      const g = m0 + (i / (EYE - 1)) * ends[e], g0 = Math.floor(g), gf = g - g0, ax = mix(ux(g0), ux(g0 + 1), gf), ay = mix(uy(g0), uy(g0 + 1), gf), L = E.L[2 + i], bx = mix(L[0], mix(U0[g0][0], U0[g0 + 1][0], gf), meet), by = mix(L[1], mix(U0[g0][1], U0[g0 + 1][1], gf), meet) - shut * .7;
      for (let j = 0; j <= ROWS; j++) {
        const k = j / ROWS, x = mix(ax, bx, k), y = Math.max(ay, mix(ay, by, k)), c = j * EYE + i; put(I.white + c, x, y, 1); put(I.iris + c, x, y, 1); put(I.lid + c, x, y, 1); put(I.glint + c, x, y, 1);
        let w = (I.iris + c) * SIZE; v[w + 2] = (at[0] + at[2] * (.5 + clamp((x - cx) / r / 6, -.5, .5))) / SW; v[w + 3] = (at[1] + at[3] * (.5 + clamp((y - cy) / r / 6, -.5, .5))) / SH;
        w = (I.lid + c) * SIZE; v[w + 3] = (la[1] + .5 + (la[3] - 1) * clamp((y - ay) / 7.5)) / SH; w = (I.glint + c) * SIZE; v[w + 2] = (ga[0] + ga[2] * (.5 + clamp((x - gx) / gr / 6, -.5, .5))) / SW; v[w + 3] = (ga[1] + ga[3] * (.5 + clamp((y - gy) / gr / 6, -.5, .5))) / SH;
      }
    }
    const lash = (k: 0 | 1, a: number) => { for (let i = 0; i < m; i++) { lineX[i] = ux(i); lineY[i] = uy(i); } const s = S[`lash${e}${k}`]; lay(I.lash[k], m, s.up, s.dn, Math.min(1, a * 2) /* one drawing is there in full before the other goes, or the lid would be glass in between */, side); }, closed = smooth(shut, .46, .80); lash(0, closed); lash(1, 1 - closed);
    const [C0, C1] = E.C, cm = C0.length; for (let i = 0; i < cm; i++) { lineX[i] = mix(C1[i][0], C0[i][0], shut); lineY[i] = mix(C1[i][1], C0[i][1], shut); } const cs = S[`crease${e}0`]; lay(I.crease[0], cm, cs.up, cs.dn, shut, side); lay(I.crease[1], cm, cs.up, cs.dn, open, side);
    const lo = E.L.length; for (let i = 0; i < lo; i++) { const g = m0 + (clamp(i - 2, 0, EYE - 1) / (EYE - 1)) * ends[e], g0 = Math.floor(g), gf = g - g0; lineX[i] = mix(E.L[i][0], mix(U0[g0][0], U0[g0 + 1][0], gf), meet); lineY[i] = mix(E.L[i][1], mix(U0[g0][1], U0[g0 + 1][1], gf), meet) - shut * .7; } lay(I.low, lo, S[`low${e}`].up, S[`low${e}`].dn, 1 - smooth(shut, .5, .85), side);
  }

  return {
    v, index: Uint16Array.from(index), corners: total, /** The room's own part of it, then the figure: ranges of the index. */ under: [0, first] as const, figure: [first, index.length - first] as const, spans, rest: { x: rx, y: ry }, /** How far every weight of the hair is from where the head alone would have it. */ hair: hair.way,
    step(p: Pose, dt: number): Float32Array {
      lx = p.leanX; ly = 0; br = p.breath; sh = p.rise; cy = Math.cos(p.yaw); sy = Math.sin(p.yaw); cp = Math.cos(p.pitch); sp = Math.sin(p.pitch); cr = Math.cos(p.roll); sr = Math.sin(p.roll); px = py = 0; bodyAt(PIVOT[0], PIVOT[1], o); px = o[0] + p.headX; py = o[1] + p.headY;
      // torso, and the arm that rests: the same field, so that they never part
      for (const name of BODY) { const s = spans[name]; for (let i = s.from; i < s.to; i++) { const k = i * 4; set(i, rx[i] + lx * B[k] + br * B[k + 1], ry[i] + ly * B[k] - br * B[k + 2] - sh * B[k + 3]); } }
      { const s = spans.neck; for (let i = s.from; i < s.to; i++) { const w = neck[i - s.from], k = i * 4, bx = lx * B[k] + br * B[k + 1], by = ly * B[k] - br * B[k + 2] - sh * B[k + 3]; headTo(rx[i], ry[i], Z[i] * .35, o); set(i, rx[i] + mix(bx, o[0] - rx[i], w), ry[i] + mix(by, o[1] - ry[i], w)); } }
      for (const name of SKULL) { const s = spans[name]; for (let i = s.from; i < s.to; i++) { headTo(rx[i], ry[i], Z[i], o); set(i, o[0], o[1]); } }
      draught.step(dt); const way = hair.step(dt, headWay, bodyAt, draught.at); for (let i = 0; i < HA.length; i++) { const k = HA[i] * SIZE, j = HN[i] * 2, w = HW[i]; v[k] += way[j] * w; v[k + 1] += way[j + 1] * w; }
      eye('L', p); eye('R', p);
      // the writing arm
      const wc = Math.cos(p.cuff) - 1, ws = Math.sin(p.cuff); for (let j = 0; j < SLEEVE.length; j++) { const h = SLEEVE[j], ax = h[0] - 812, ay = h[1] - 725; bodyAt(h[0], h[1], o); sd[j * 2] = h[2] * o[0] + h[3] * p.elbowX + h[4] * p.foreX + h[5] * (p.wristX + ax * wc - ay * ws); const Y = h[2] * o[1] + h[3] * p.elbowY + h[4] * p.foreY + h[5] * (p.wristY + ax * ws + ay * wc); sd[j * 2 + 1] = h[6] && Y < 0 ? Y * (1 - h[6]) : Y; }
      each(spans.sleeve, sleeve, sd, SLEEVE.length); each(spans.cuff, cuff, sd, SLEEVE.length);
      const tc = Math.cos(p.turn) - 1, ts = Math.sin(p.turn), nc = Math.cos(p.tilt) - 1, ns = Math.sin(p.tilt); for (let j = 0; j < HAND.length; j++) { const h = HAND[j], ax = h[0] - HEEL[0], ay = h[1] - HEEL[1], bx = h[0] - NIB[0], by = h[1] - NIB[1], k = h[2]; hd[j * 2] = (1 - k) * (p.handX + ax * tc - ay * ts) + k * (p.nibX + bx * nc - by * ns); hd[j * 2 + 1] = (1 - k) * (p.handY + ax * ts + ay * tc) + k * (p.nibY + bx * ns + by * nc); }
      each(spans.hand, hand, hd, HAND.length); each(spans.index, finger, hd, HAND.length);
      { const s = spans.pen; for (let i = s.from; i < s.to; i++) { const bx = rx[i] - NIB[0], by = ry[i] - NIB[1]; set(i, rx[i] + p.nibX + bx * nc - by * ns, ry[i] + p.nibY + bx * ns + by * nc); } }
      // shadows lie on desk and page: they go with the arm, and away from it when it is lifted
      { const s = spans.shadeH, a = clamp(1 - Math.max(0, p.lift - 2) * .035); for (let i = s.from; i < s.to; i++) { const reach = smooth(rx[i], 880, 950); set(i, rx[i] + mix(p.handX, p.nibX, reach * .5) + p.lift * .5, ry[i] + Math.max(p.handY, p.handY * .5 + p.nibY * .5) + p.lift * .28); v[i * SIZE + 4] = a; } }
      { const s = spans.shadeS; for (let i = s.from; i < s.to; i++) { /* right under the wool, wherever that lies */ const x = rx[i], k = x < 742 ? 11 : 14, m = k === 11 ? 14 : 19, w = clamp((x - SLEEVE[k][0]) / (SLEEVE[m][0] - SLEEVE[k][0])); set(i, x + mix(sd[k * 2], sd[m * 2], w), ry[i] + mix(sd[k * 2 + 1], sd[m * 2 + 1], w) + p.lift * .2); } }
      // cable and strand hang between the head and what lies below
      for (const name of ['strand', 'cable'] as const) {
        const L = art.lines[name].line, m = L.length, c = cable[0], base = cords[name]; if (name === 'cable') { headWay(L[0][0], L[0][1], o); const ax = o[0] * .8, ay = o[1] * .5; c.vx += ((ax - c.x) * 42 - c.vx * 4.6) * Math.min(dt, .04); c.x += c.vx * Math.min(dt, .04); c.vy += ((ay - c.y) * 60 - c.vy * 7) * Math.min(dt, .04); c.y += c.vy * Math.min(dt, .04); }
        for (let i = 0; i < m; i++) { const s = i / (m - 1), [x, y] = L[i]; headTo(x, y, depth(L[0][0], L[0][1]), o); bodyAt(x, y, q); const h = name === 'strand' ? (1 - s) * (1 - s * .35) : (1 - s) ** 3, mid = name === 'cable' ? Math.sin(Math.PI * Math.min(1, s * 1.15)) ** 2 * .75 : 0; lineX[i] = x + (o[0] - x) * h + q[0] * (1 - h) * (1 - mid) + c.x * mid; lineY[i] = y + (o[1] - y) * h + q[1] * (1 - h); }
        const half = art.lines[name].half; for (let i = 0; i < m; i++) { const a = Math.max(0, i - 1), b = Math.min(m - 1, i + 1); let nx = -(lineY[b] - lineY[a]), ny = lineX[b] - lineX[a]; const l = Math.sqrt(nx * nx + ny * ny) || 1; nx *= half / l; ny *= half / l; set(base + i * 2, lineX[i] - nx, lineY[i] - ny); set(base + i * 2 + 1, lineX[i] + nx, lineY[i] + ny); }
      }
      return v;
    },
  };
}
const BODY = ['torso', 'rest'] as const, SKULL = ['hairB', 'hairF', 'face', 'phones'] as const;
export type Rig = ReturnType<typeof createRig>;
