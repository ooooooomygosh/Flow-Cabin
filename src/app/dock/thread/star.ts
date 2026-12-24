// The roof: every song is a constellation of its own. Ahead lie its stars, faint, and a travelling one joins them as it goes.
import { drift, sky, type Point } from './cord.ts';
import { TAU, ease, hold, mix, type Hand, type Look } from './hand.ts';

const TONE = '233, 236, 248'; let points: Point[] = [], key = ''; const stars = (l: Look): Point[] => { if (key !== l.id) { key = l.id; points = sky(l.id); } return points; };
const high = (l: Look): number => mix(4.4, 7.2, l.wide), px = (l: Look, u: number): number => l.x0 + (l.x1 - l.x0) * u;
/** How far its path is off the line at x. */
const off = (l: Look, x: number): number => { const s = stars(l), u = (x - l.x0) / Math.max(1, l.x1 - l.x0); for (let i = 1; i < s.length; i++) if (u <= s[i].u) { const a = s[i - 1], b = s[i]; return (a.y + (b.y - a.y) * hold((u - a.u) / (b.u - a.u))) * high(l); } return 0; };
/** Light as an eye sees it from a point: a short breath of it across, never drawn points. */
function gleam(g: CanvasRenderingContext2D, x: number, y: number, r: number, a: number, turn: number): void { g.save(); g.translate(x, y); g.rotate(turn); g.lineCap = 'butt'; g.lineWidth = .7; for (const w of [1, .62]) { const f = g.createLinearGradient(-r * w, 0, r * w, 0); f.addColorStop(0, 'rgba(255, 246, 226, 0)'); f.addColorStop(.5, `rgba(255, 246, 226, ${a * w})`); f.addColorStop(1, 'rgba(255, 246, 226, 0)'); g.strokeStyle = f; g.beginPath(); g.moveTo(-r * w, 0); g.lineTo(r * w, 0); g.stroke(); g.rotate(Math.PI / 2); } g.restore(); }

export const star: Hand = {
  stuff: { pace: 2.4, rest: 4.5, bed: 90, round: .08 }, low: 0, lead: 2, body: [-6, 6, 7], air: 6,
  still(l) {
    const { g, p } = l, s = stars(l), h = high(l), big = mix(.85, 1.1, l.wide); g.lineCap = 'round';
    // the way ahead: a row of dots, so that one sees where the song ends
    for (let i = 1; i < s.length; i++) { const a = s[i - 1], b = s[i], ax = px(l, a.u), bx = px(l, b.u), m = Math.floor((bx - ax - 5) / 4.6); for (let j = 1; j <= m; j++) { const f = j / (m + 1), x = ax + (bx - ax) * f; if (x < p) continue; const y = l.at(x) + (a.y + (b.y - a.y) * f) * h, n = l.near(x); g.fillStyle = 'rgba(12, 10, 20, .3)'; g.beginPath(); g.arc(x, y + .4, .75 + .35 * n, 0, TAU); g.fill(); g.fillStyle = `rgba(${TONE}, ${.72 + .28 * n})`; g.beginPath(); g.arc(x, y, .52 + .4 * n, 0, TAU); g.fill(); } }
    const way = (down: number) => { g.beginPath(); for (let i = 1; i < s.length; i++) { const a = s[i - 1], b = s[i], ax = px(l, a.u), bx = px(l, b.u); if (ax >= p) break; const gap = Math.min(.4, 3 / (bx - ax)), e = Math.min(1 - gap, (p - ax) / (bx - ax)); if (e <= gap) continue; const n = Math.ceil((bx - ax) / 9); for (let j = 0; j <= n; j++) { const f = gap + (e - gap) * j / n, x = ax + (bx - ax) * f, y = l.at(x) + (a.y + (b.y - a.y) * f) * h + down; if (j) g.lineTo(x, y); else g.moveTo(x, y); } } g.stroke(); };
    g.strokeStyle = 'rgba(12, 10, 20, .34)'; g.lineWidth = 1.3; way(.6); g.strokeStyle = `rgba(${TONE}, .82)`; g.lineWidth = .8; way(0);
    for (const a of s) { const x = px(l, a.u), y = l.at(x) + a.y * h, done = x <= p, r = (.85 + a.r * .75) * big * (done ? 1 : .9); g.fillStyle = 'rgba(12, 10, 20, .4)'; g.beginPath(); g.arc(x, y + .5, r + .4, 0, TAU); g.fill(); g.fillStyle = `rgba(${done ? '255, 250, 238' : TONE}, ${done ? 1 : .74})`; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  },
  live(l) {
    const { g, p, x0, k } = l, y = l.at(p) + off(l, p), on = ease(l.go), tail = Math.min(p - x0, (14 + 22 * on) * k + Math.min(60, Math.abs(l.speed) * .12)), tw = l.calm ? 1 : 1 + (drift(l.t * 1.9, 3) * .16 + l.beat * .14) * on;
    if (!l.calm && on > .1) for (const [i, a] of stars(l).entries()) { const x = px(l, a.u), f = Math.max(0, drift(l.t * .5 + i * 17, 5) - .4) * 1.5 * on; if (x > p - 5 || f <= .02) continue; gleam(g, x, l.at(x) + a.y * high(l), 4 + a.r * 3, f, .25); } // one after another they answer
    if (tail > 2) { const f = g.createLinearGradient(p - tail, 0, p, 0); f.addColorStop(0, 'rgba(255, 246, 226, 0)'); f.addColorStop(1, `rgba(255, 246, 226, ${.4 + .5 * on})`); g.strokeStyle = f; g.lineWidth = 1.25; g.lineCap = 'butt'; g.beginPath(); for (let x = p - tail, i = 0; x < p; x += 2, i++) { const q = l.at(x) + off(l, x); if (i) g.lineTo(x, q); else g.moveTo(x, q); } g.lineTo(p, y); g.stroke(); }
    gleam(g, p, y, (7 + 2.5 * on) * k * tw, .9, -.3); g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(p, y, (1.75 + .3 * on) * k * (.7 + .3 * tw), 0, TAU); g.fill();
  },
  hears: true, path: off, next: (l) => (l.go > .05 ? 70 : Infinity), glow: (l) => ({ k: .24 + .18 * l.go, rgb: [.95, .95, 1], y: off(l, l.p) }),
};
