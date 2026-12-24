// Where the days stand in the sky, how bright they are, and what a month is called. No page, no canvas, no clock: tested in node.
// Every place is in pixels of the painting.
import { byAlbum, daysIn, keyOf, monthOf, seeded, summary, sums, type Day } from '../../days/model.ts';
import { minutes } from '../../lib/format.ts';
import { hexToLch, lchToHex } from '../../lib/tint.ts';
import { edges, scaleIn, type Framed } from '../../scene/aim.ts';
import { TOP, area } from '../../scene/area.ts';

export type P = [x: number, y: number];
export interface Field { l: number; t: number; r: number; /** Window pixels for one of the painting, with the controls shown. */ k: number }
/** The part of the painting the canvas of the stars covers, from its upper left corner. It lies on the page, over the glass of the player: it has to end above it. */
export const AREA: P = [1490, 580];
const PIC: P = [1672, 941], TAU = Math.PI * 2, clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t;

// ---- the free sky --------------------------------------------------------------------------------------------------
/** What has to stay whole in the picture when a panel is open, as in scene.json: her face and the cat. */
const ROOF: Framed = { size: PIC, focus: [.5, .5], face: [1147, 1340], pets: [[1306, 1571]] };
/** The part of the painted sky one can count on in a window of this size: below the strip, whether it is there or not, so nothing moves when it leaves. */
export function fieldOf(w: number, h: number, beside = false): Field {
  const a = area(w, h, beside, 'roof'), k = scaleIn(PIC, a.w, a.h), [l, r] = edges(ROOF, a.w, a.h), t = (PIC[1] - a.h / k) / 2 + (TOP - a.y) / k;
  return { l: Math.round(Math.max(l, 40) + 36), t: Math.round(Math.max(t, 14) + 34), r: Math.round(Math.min(r, EDGE + 40) - 40), k };
}
/** Her hair begins a little to the right of this. */
const EDGE = 1082;
/** The lower edge of the free sky: over the church, along the telescope, over the bench. */
const FLOOR: P[] = [[0, 440], [250, 446], [305, 430], [360, 446], [500, 430], [545, 326], [592, 304], [645, 330], [755, 402], [840, 430], [900, 446], [1010, 440], [1090, 380]];
export function floorAt(x: number): number { const i = FLOOR.findIndex((p) => p[0] >= x); if (i < 1) return i ? FLOOR.at(-1)![1] : FLOOR[0][1]; const [a, b] = [FLOOR[i - 1], FLOOR[i]]; return mix(a[1], b[1], (x - a[0]) / (b[0] - a[0])); }
/** The name of the month is written into the upper left corner. */
export const TITLE: P = [336, 132];
const inTitle = (x: number, y: number, f: Field, by = 0) => x < f.l + TITLE[0] + by && y < f.t + TITLE[1] + by;
/** The largest a slip gets, in window pixels. A small window gets a small one, or it would push the stars together. */
export const slipIn = (f: Field): P => (f.k < .80 ? [250, 104] : [312, 134]);
/** Where slips of paper rest, beside her: no star ever stands there. A sky that is too narrow lends the place of the name (`over`). */
export function restOf(f: Field): { l: number; t: number; r: number; b: number; over: boolean } { const s = slipIn(f), w = s[0] / f.k, h = s[1] / f.k, over = f.r - 8 - w < f.l + TITLE[0] + 40, l = over ? f.l : f.r - 8 - w, t = f.t + 6; return { l, t, r: l + w, b: t + h, over }; }
const inRest = (x: number, y: number, f: Field, by = 0) => { const q = restOf(f); return !q.over && x > q.l - by && y < q.b + by; };

export const toSky = (f: Field, [u, v]: P): P => { const x = mix(f.l, f.r, u); return [x, mix(f.t, floorAt(x), v)]; };
export const fromSky = (f: Field, [x, y]: P): P => [clamp((x - f.l) / (f.r - f.l)), clamp((y - f.t) / (floorAt(x) - f.t))];

// ---- the figure of a month -----------------------------------------------------------------------------------------
/** The window most people have. A figure is chosen here once, so another window shows the same one. */
const USUAL: Field = { l: 144, t: 58, r: 1082, k: .8716 };
export const APART = 42;
const kept = new Map<string, P[]>();

/** One place for every day of a month, 0…1 in both directions. The days follow a river that wanders through the sky and never crosses itself;
 *  of many rivers the month takes the one that leaves the most air. */
export function figure(month: string): P[] {
  const had = kept.get(month); if (had) return had; look(month, RIVERS);
  const out = settle(sought!.best, USUAL).map((x) => fromSky(USUAL, x)); if (kept.size > 60) kept.clear(); kept.set(month, out); return out;
}
const RIVERS = 240; let sought: { month: string; n: number; best: P[]; most: number } | null = null;
/** Looks at some more rivers for this month: all of them at once take two pictures' time. True while there are some left. */
export function look(month: string, some: number): boolean {
  if (kept.has(month)) return false; if (sought?.month !== month) sought = { month, n: 0, best: [], most: -Infinity };
  const keys = daysIn(month), step = keys.map((k) => .4 + 1.3 * seeded(`way ${k}`)() ** 1.5), so = sought, end = Math.min(RIVERS, so.n + some);
  for (; so.n < end; so.n++) { const c = so.n;
    const r = seeded(`${month} river ${c}`), a = .05 + r() * .13, f = 1 + r() * 1.7, p = r(), g = .8 + r() * 1.5, q = r(), h = 2 + r() * 2, s = r(), b = .1 + r() * .3, line: P[] = [];
    for (let i = 0; i <= 260; i++) { const t = i / 260; line.push([t + a * Math.sin(TAU * (f * t + p)), Math.sin(TAU * (g * t + q)) + b * Math.sin(TAU * (h * t + s))]); }
    const lo = [0, 1].map((i) => Math.min(...line.map((x) => x[i]))), hi = [0, 1].map((i) => Math.max(...line.map((x) => x[i])));
    const px = line.map((x) => toSky(USUAL, [(x[0] - lo[0]) / (hi[0] - lo[0]), .02 + .96 * (x[1] - lo[1]) / (hi[1] - lo[1])])), way = [0]; for (let i = 1; i < px.length; i++) way.push(way[i - 1] + Math.hypot(px[i][0] - px[i - 1][0], px[i][1] - px[i - 1][1]));
    const sum = step.slice(1).reduce((x, y) => x + y, 0); let at = 0, j = 0; const pts = keys.map((k, i): P => { if (i) at += step[i] / sum * way.at(-1)!; while (j < way.length - 2 && way[j + 1] < at) j++; const t = clamp((at - way[j]) / (way[j + 1] - way[j] || 1)), w = seeded(`off ${k}`); w(); return [mix(px[j][0], px[j + 1][0], t) + (w() - .5) * 46, mix(px[j][1], px[j + 1][1], t) + (w() - .5) * 46]; });
    const good = score(pts); if (good > so.most) { so.most = good; so.best = pts; }
  }
  return so.n < RIVERS;
}
/** Air between the stars, no crossings, nothing over the writing, and no walk straight across like a chart. */
function score(p: P[]): number {
  let s = 0; for (let i = 0; i < p.length; i++) { let near = 1e9; for (let j = 0; j < p.length; j++) if (i !== j) near = Math.min(near, Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1])); s += Math.min(near, 66); for (const no of [inTitle, inRest]) { if (no(...p[i], USUAL, 24)) s -= 90; if (i) for (const t of [.25, .5, .75]) if (no(mix(p[i - 1][0], p[i][0], t), mix(p[i - 1][1], p[i][1], t), USUAL, 12)) s -= 40; } }
  let back = 0; for (let i = 1; i < p.length; i++) { if (p[i][0] < p[i - 1][0]) back++; for (let j = i + 2; j < p.length; j++) if (cross(p[i - 1], p[i], p[j - 1], p[j])) s -= 500; }
  return s - Math.max(0, 5 - back) * 70;
}
export function cross(a: P, b: P, c: P, d: P): boolean { const o = (p: P, q: P, r: P) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b); }
/** Pushes stars apart and out of everything they must not touch. */
function settle(pts: P[], f: Field): P[] {
  const p = pts.map((x): P => [...x]), room = Math.min(APART, Math.sqrt((f.r - f.l) * 330 / p.length) * .62), o = restOf(f), neck = !o.over && o.l - f.l - TITLE[0] < 120; // a gap between name and slip that is only one star wide stays empty
  for (let n = 0; n < 90; n++) {
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) { const dx = p[j][0] - p[i][0], dy = p[j][1] - p[i][1], d = Math.hypot(dx, dy) || .01; if (d < room + 2) { const k = (room + 2 - d) / d / 2; p[i][0] -= dx * k; p[i][1] -= dy * k; p[j][0] += dx * k; p[j][1] += dy * k; } }
    for (const q of p) { q[0] = clamp(q[0], f.l, f.r); q[1] = clamp(q[1], f.t, floorAt(q[0])); if (inTitle(q[0], q[1], f, 24) || (neck && q[0] < o.l && q[1] < f.t + TITLE[1] + 24)) { const right = f.l + TITLE[0] + 24 - q[0], down = f.t + TITLE[1] + 24 - q[1]; if (right < down && !neck) q[0] += right; else q[1] += down; } if (inRest(q[0], q[1], f, 14)) { const left = q[0] - o.l + 14, down = o.b + 14 - q[1]; if (left < down) q[0] -= left; else q[1] += down; } }
  }
  for (let i = 0; i < p.length; i++) { const others = p.filter((_, j) => j !== i); if (Math.min(...others.map((q) => Math.hypot(q[0] - p[i][0], q[1] - p[i][1]))) < room * .85) p[i] = clear(p[i], others, f, room); } // squeezed into a corner: to the nearest place that is free
  return p;
}
/** The places of a month in this window, one for every day of it. */
export const places = (month: string, f: Field): P[] => settle(figure(month).map((p) => toSky(f, p)), f);

/** The nearest place to `want` that is clear of all `taken`. For what is not a day. */
export function clear(want: P, taken: P[], f: Field, by = 40): P {
  let best: P = want, most = -1; const free = ([x, y]: P) => x < f.l || x > f.r || y < f.t || y > floorAt(x) - 6 || inTitle(x, y, f, 20) || inRest(x, y, f, 20) ? -1 : Math.min(1e4, ...taken.map((t) => Math.hypot(t[0] - x, t[1] - y)));
  for (let i = 0; i < 4000; i++) { const a = i * 2.39996, d = 5.2 * Math.sqrt(i), p: P = [want[0] + Math.cos(a) * d * 1.5, want[1] + Math.sin(a) * d], room = free(p); if (room >= by) return p; if (room > most) { most = room; best = p; } }
  return best;
}

// ---- one star ------------------------------------------------------------------------------------------------------
/** 0…1 by what was heard and worked. The first hours count the most, and in a full month the long days still stand out: `most` is the longest of it. */
export function bright(d: Day, most = 0): number { const n = amount(d); return n > 0 ? clamp((1 - Math.exp(-n / 3600 / 2.3)) * (most > n ? .4 + .6 * (n / most) : 1), .1, 1) : 0; }
/** How large the dab of paint is, in pixels of the painting: half an hour is a speck, six hours are the largest star there is. */
export function radius(d: Day): number { const h = amount(d) / 3600, at: P[] = [[0, 1.6], [.5, 1.8], [1, 2.4], [3, 3.4], [6, 4.8]], i = at.findIndex((p) => p[0] >= h); if (i < 1) return i ? 4.8 : 1.6; const [a, b] = [at[i - 1], at[i]]; return mix(a[1], b[1], (h - a[0]) / (b[0] - a[0])); }
/** Seconds of music and work together. */
export const amount = (d: Day): number => { const s = sums(d); return s.heard + 1.15 * s.focus; };
/** The colour of the record, as far as a star can have one: ivory, warm gold, pale rose and what lies between them. */
export function warmth(hex: string): string {
  const [, c, h] = /^#[0-9a-f]{6}$/i.test(hex) ? hexToLch(hex) : [0, 0, 0], much = clamp(c / .1), side = (to: number) => Math.max(0, Math.cos((h - to) * Math.PI / 180)) ** 2, gold = side(76) * much, rose = side(8) * much, k = Math.max(1, gold + rose);
  const lab = ([[.955, .02, 88, 1 - (gold + rose) / k], [.885, .1, 80, gold / k], [.86, .078, 20, rose / k]] as const).map(([L, C, a, w]) => [L * w, C * Math.cos(a * Math.PI / 180) * w, C * Math.sin(a * Math.PI / 180) * w]), sum = (i: number) => lab[0][i] + lab[1][i] + lab[2][i];
  return lchToHex(sum(0), Math.hypot(sum(1), sum(2)), Math.atan2(sum(2), sum(1)) * 180 / Math.PI);
}
export const GOLD = '#dfc08a';
export const colourOf = (d: Day): string => { const top = byAlbum(d.plays)[0]; return top ? warmth(top.tint) : d.focus.length ? GOLD : '#efe6d4'; };

/** How dark the sky is, 0 by day … 1 at night. In the evening it comes slowly, in the morning it goes. */
export const darkness = (h: number): number => (h >= 7.5 && h < 16.25 ? 0 : h >= 16.25 && h < 18.75 ? .12 + .8 * (h - 16.25) / 2.5 : h >= 6.25 && h < 7.5 ? .12 + .8 * (7.5 - h) / 1.25 : 1);
/** The bright ones come out first. */
export const seen = (b: number, dark: number): number => (dark >= 1 ? 1 : dark <= 0 ? 0 : clamp((dark - (1 - b) * .72) / .3) * (.35 + .55 * dark));

/** The days of other months are the dust of this sky: one loose band, like the milky way, that turns once a year. x is 0…1 of a turn. */
export function speck(key: string, b: number): { x: number; y: number; r: number; a: number } {
  const w = seeded(`dust ${key}`); w(); const x = w(), n = (w() + w() + w() + w() - 2) / 2, y = 232 + 104 * Math.sin(TAU * x + .7) + n * 150;
  return { x, y, r: 1 + .4 * clamp(b * .7 + w() * .3), a: .4 + .15 * w() };
}

// ---- words ---------------------------------------------------------------------------------------------------------
export const MONTHS = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];
export const monthName = (m: string): string => MONTHS[Number(m.slice(5, 7)) - 1];
/** 二〇二五年, and only when it is not this one. */
export const yearName = (m: string, today: string): string => (m.slice(0, 4) === today.slice(0, 4) ? '' : [...m.slice(0, 4)].map((d) => '〇一二三四五六七八九'[Number(d)]).join('') + '年');
const long = (sec: number) => (sec >= 36_000 ? `${Math.round(sec / 3600)} 小时` : minutes(sec / 60));
/** 听了 31 小时 · 专注 14 小时 */
export function told(heard: number, focus: number): string { return [heard >= 60 && `听了 ${long(heard)}`, focus >= 60 && `专注 ${long(focus)}`].filter(Boolean).join(' · '); }

const wide = (s: string) => [...s].reduce((n, c) => n + (c.charCodeAt(0) < 0x2e80 ? .55 : 1), 0);
/** Without the brackets and additions that shops put behind a title. */
export function short(title: string): string {
  let s = title.replace(/[（(［[【].*?[）)］\]】]/g, ' ').replace(/\s+[-–—]\s+(ep|single|live|remaster\w*|deluxe.*|.*(version|edition|版))\s*$/i, '').replace(/[《》「」]/g, '').replace(/\s+/g, ' ').trim() || title.trim();
  if (wide(s) > 13) { const cut = s.split(/\s*[：:，,|｜/、；;]\s*|\s+[-–—]\s+/)[0]; if (wide(cut) >= 2) s = cut; }
  if (wide(s) > 13) { let out = ''; for (const c of s) { if (wide(out + c) > 12) break; out += c; } s = out.replace(/\s+\S*$/, (x) => (/^[\x20-\x7e]+$/.test(x) ? '' : x)).trimEnd() + '…'; }
  return s;
}
/** What a month is called: its record, or whoever filled it with more than one. A month without music belongs to the desk. */
export function constellation(days: Day[]): string {
  const s = summary(days); if (!s.top || s.heard < 300) return s.focus >= 1800 ? '书桌' : '';
  const by = new Map<string, { sec: number; records: number }>(); for (const a of s.albums) { const n = a.artists[0]; if (!n) continue; const x = by.get(n) ?? { sec: 0, records: 0 }; x.sec += a.sec; x.records++; by.set(n, x); }
  const [who, x] = [...by].sort((a, b) => b[1].sec - a[1].sec)[0] ?? []; return short(x && x.records > 1 && x.sec > s.top.sec * 1.2 ? who! : s.top.title);
}

// ---- wishes --------------------------------------------------------------------------------------------------------
export interface Wish { /** The moment it was made. */ id: number; day: string; text: string; /** Where the falling star was caught, 0…1 of the sky. */ at: P }
export const yearOn = (day: string): string => { const [y, m, d] = day.split('-').map(Number); return keyOf(y + 1, m - 1, d); };
/** Made a year ago today: this is the evening it was promised for. */
export const cameRound = (list: Wish[], today: string): Wish | undefined => list.find((w) => yearOn(w.day) === today);
/** A wish shows its words on its own day, and from a year later on. */
export const canRead = (w: Wish, today: string): boolean => today === w.day || today >= yearOn(w.day);
/** It stands over the month it was made in and comes back a year later. */
export const wishesIn = (list: Wish[], month: string): Wish[] => list.filter((w) => monthOf(w.day) === month || monthOf(yearOn(w.day)) === month);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export interface Kept { list: Wish[]; /** Falling stars still to come, one for each finished session. */ owed: number; /** The hour of the scene before one waited for the dark. undefined: nobody waited. */ waited?: number | null }
/** Keeps every wish that can be read, whatever else has been damaged. */
export function reviveKept(doc: unknown): Kept {
  const o = (doc && typeof doc === 'object' ? doc : {}) as Record<string, unknown>, ids = new Set<number>(), list: Wish[] = [];
  for (const e of Array.isArray(o.list) ? o.list : []) { const w = e as Partial<Wish> | null; if (!w || typeof w !== 'object' || !num(w.id) || ids.has(w.id) || typeof w.text !== 'string' || !w.text.trim() || typeof w.day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(w.day)) continue; ids.add(w.id); const at = Array.isArray(w.at) && num(w.at[0]) && num(w.at[1]) ? w.at : [.5, .3]; list.push({ id: w.id, day: w.day, text: w.text, at: [clamp(at[0]), clamp(at[1])] }); }
  return { list, owed: num(o.owed) ? clamp(Math.floor(o.owed), 0, 3) : 0, waited: o.waited === null || (num(o.waited) && o.waited >= 0 && o.waited < 24) ? (o.waited as number | null) : undefined };
}
