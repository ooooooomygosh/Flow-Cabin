// The small mechanics the figure is moved with: springs, ways from one place to the next, noise that never comes round again, an elbow, and a skin that follows a few handles.
export const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
export const smooth = (x: number, a: number, b: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** The way a hand goes from standing to standing (least jerk): speed and acceleration are nought at both ends. */
export const reach = (t: number): number => { t = clamp(t); return t * t * t * (10 + t * (6 * t - 15)); };

/** Something heavy on a damped spring. */
export interface Spring { x: number; v: number }
export const spring = (x = 0): Spring => ({ x, v: 0 });
/** Moves it on towards `goal`: `w` how stiff (radians a second), `z` how damped (1 does not overshoot). Solved exactly, so one long frame does the same as four short ones and nothing ever blows up. */
export function pull(s: Spring, goal: number, w: number, z: number, dt: number): number {
  const d = s.x - goal, e = Math.exp(-z * w * dt);
  if (z < .9995) { const wd = w * Math.sqrt(1 - z * z), b = (s.v + z * w * d) / wd, c = Math.cos(wd * dt), n = Math.sin(wd * dt); s.x = goal + e * (d * c + b * n); s.v = e * ((b * wd - z * w * d) * c - (d * wd + z * w * b) * n); }
  else { const b = s.v + w * d, k = Math.exp(-w * dt); s.x = goal + (d + b * dt) * k; s.v = (b - w * (d + b * dt)) * k; }
  return s.x;
}

/** Smooth noise along time, about −1…1. Two octaves whose lengths have no common measure, so nobody sees it come round. */
export function drift(t: number, seed: number): number {
  const h = (n: number) => { const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; }, one = (x: number) => { const i = Math.floor(x), f = x - i; return mix(h(i), h(i + 1), f * f * f * (10 + f * (6 * f - 15))); };
  return one(t) * .7 + one(t * 2.147 + 37.3) * .3;
}

/** Shoulder, elbow, wrist in space (z towards us): where the elbow goes when the wrist is at `w`. Two bones of fixed length, and the elbow keeps to the side `pole` points to. Writes into `out`. */
export function elbow(s: readonly number[], w: readonly number[], upper: number, lower: number, pole: readonly number[], out: number[]): number[] {
  let x = w[0] - s[0], y = w[1] - s[1], z = w[2] - s[2]; const d = Math.sqrt(x * x + y * y + z * z) || 1, l = clamp(d, Math.abs(upper - lower) + .01, upper + lower - .01); x /= d; y /= d; z /= d;
  const a = (upper * upper - lower * lower + l * l) / (2 * l), h = Math.sqrt(Math.max(0, upper * upper - a * a)), p = (pole[0] - s[0]) * x + (pole[1] - s[1]) * y + (pole[2] - s[2]) * z;
  let u = pole[0] - s[0] - p * x, v = pole[1] - s[1] - p * y, q = pole[2] - s[2] - p * z; const n = Math.sqrt(u * u + v * v + q * q) || 1; u /= n; v /= n; q /= n;
  out[0] = s[0] + x * a + u * h; out[1] = s[1] + y * a + v * h; out[2] = s[2] + z * a + q * h; return out;
}

/** How much every point of a skin follows every handle: a thin plate held at the handles, so a turn or a shift of all of them turns or shifts the skin as a whole and nothing kinks in between.
 *  Rows are points, columns are handles; every row adds up to 1. */
export function follow(handles: readonly (readonly [number, number])[], xs: ArrayLike<number>, ys: ArrayLike<number>, from: number, to: number): Float32Array {
  const n = handles.length, m = n + 3, U = (r2: number) => (r2 < 1e-9 ? 0 : .5 * r2 * Math.log(r2)), K = 100, A: number[][] = Array.from({ length: m }, () => new Array<number>(m * 2).fill(0));
  for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) A[i][j] = U(((handles[i][0] - handles[j][0]) / K) ** 2 + ((handles[i][1] - handles[j][1]) / K) ** 2); A[i][n] = A[n][i] = 1; A[i][n + 1] = A[n + 1][i] = handles[i][0] / K; A[i][n + 2] = A[n + 2][i] = handles[i][1] / K; }
  for (let i = 0; i < m; i++) A[i][m + i] = 1;
  for (let c = 0; c < m; c++) { let p = c; for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; [A[c], A[p]] = [A[p], A[c]]; const q = A[c][c]; for (let k = 0; k < 2 * m; k++) A[c][k] /= q; for (let r = 0; r < m; r++) if (r !== c) { const f = A[r][c]; if (f) for (let k = 0; k < 2 * m; k++) A[r][k] -= f * A[c][k]; } }
  const out = new Float32Array((to - from) * n), b = new Array<number>(m);
  for (let p = from; p < to; p++) { const x = xs[p], y = ys[p]; for (let i = 0; i < n; i++) b[i] = U(((x - handles[i][0]) / K) ** 2 + ((y - handles[i][1]) / K) ** 2); b[n] = 1; b[n + 1] = x / K; b[n + 2] = y / K; for (let j = 0; j < n; j++) { let s = 0; for (let i = 0; i < m; i++) s += b[i] * A[i][m + j]; out[(p - from) * n + j] = s; } }
  return out;
}
