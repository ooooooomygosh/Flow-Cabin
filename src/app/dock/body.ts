// The one place that knows where the glass is at this moment. Springs move it, the shader draws it (glass.ts), and what stands on it is carried along by hand:
// one step for every picture of the stage, without React. On pages, where the stage rests, it steps by itself while something moves.
import { BEAD, FOOT, LAST, LINE, OPEN, PAD, REST, ROW, Spring, THREAD, TILL, TIMES, WORDS, formOf, parts, type Form, type Need } from './shape.ts';
import { crack, slide, type Grain, type Lump } from './snow.ts';
import { set } from './write.ts';
import { onMap, wake } from '../../scene/look.ts';

type Part = 'root' | 'song' | 'words' | 'heart' | 'order' | 'keys' | 'nxt' | 'prv' | 'line' | 'from' | 'till' | 'tail' | 'side' | 'loud' | 'more' | 'say' | 'lensA' | 'lensB' | 'bead' | 'ripple' | 'tab' | 'names';
type Quad = [number, number, number, number];
/** Where the middle of what is said belongs. */
const amid = (s: { el: HTMLElement; half: number; from: boolean }) => (s.from ? s.el.getBoundingClientRect().left + s.half : middle(s.el)[0]);
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), soft = (v: number, a: number, b: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;

const calm = matchMedia('(prefers-reduced-motion: reduce)'), need: Need = { w: 1440, beside: false, open: false, more: false, wall: false, bare: false, text: 80, tail: 28, run: 0 };
let form: Form = formOf(need), high = 900, painted = false, there = false, away = false, first = true, id = 0, last = 0, heavy = false;
/** Left and right edge are pulled by themselves: the one the hand is at goes ahead. */
const cx = new Spring(form.cx, 70, 1), l = new Spring(form.l, 250, .84), r = new Spring(form.r, 250, .84), /** The left end of the song: with that of the glass, unless the hand is on it. */ sit = new Spring(form.sit, 250, .84), h = new Spring(form.h, 300, .84), off = new Spring(0, 210, .9), turn = new Spring(0, 260, 1), show = new Spring(0, 120, 1), open = new Spring(0, 230, 1), text = new Spring(form.text, 250, 1);
const hx = new Spring(0, 520, .82), hy = new Spring(ROW, 520, .82), hw = new Spring(17, 420, .8), ho = new Spring(0, 300, 1), push = new Spring(0, 700, .5), bead = new Spring(1, 620, .5);
const tx = new Spring(0, 300, .82), tw = new Spring(26, 300, .8), to = new Spring(0, 160, 1), shade = new Spring(1, 90, 1), told_ = new Spring(0, 420, 1);
/** How far the slip on the desk stands from where the picture has it. */ const aside = new Spring(0, 70, 1);
const all = [cx, l, r, sit, h, off, turn, show, open, text, hx, hy, hw, ho, push, bead, tx, tw, to, shade, told_, aside]; /** What lay behind the three dots last, for its way back. */ let width = 0, spots: number[] = [], cell = 50, turned = false, under: HTMLElement | null = null, wide = 17;
const middle = (el: HTMLElement): [number, number] => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, high - r.top - Math.min(r.height / 2, 22)]; };
/** What the glass pass reads. */
export const glass = {
  cx: 720, l: 160, r: 160, h: REST, a: [0, 0] as [number, number], b: null as [number, number] | null, neck: 0, up: 1, open: 0, hover: [0, 0, 17, 0] as Quad,
  /** Where it was pressed, how deep it gives; seconds since the ring went off there, and how strong that is. */ press: [0, 0, 0, 9] as Quad, ring: 0, wave: [0, 1, 0] as [number, number, number], bead: 1,
  /** The drop at the top, under the name of the room. */ tab: [0, 26, 0] as [number, number, number], shade: 1, hand: [-999, -999] as [number, number],
  /** Where something is written: there it lies still and a little darker. Middle and half size; how much. */ quiet: Array<number>(16).fill(0), still: [0, 0, 0, 0] as Quad,
  /** The line of the song: both ends, and how high. */ line: [0, 0, 0] as [number, number, number],
  /** Snow on its way down. */ snow: null as { lumps: Lump[]; grains: Grain[] } | null,
};
const parts_: Partial<Record<Part, HTMLElement | null>> = {};
export const hold = (name: Part) => (el: HTMLElement | null): void => { parts_[name] = el; if (el) { move(); write(); } };

/** Slips of paper and labels that lie where the glass wants to go. It pushes them ahead of itself: how far depends on nothing but where the glass is, so they can never lie over it. */
let papers: { el: HTMLElement; l: number; r: number; low: number; k: number; up: number; by: number; ours: boolean }[] = [], stale = false, roves = 0; const AHEAD = 8, SIDE = 40;
function measure(): void {
  stale = false; papers = []; // how far one is pushed is written on it, in pixels of the picture: that stays true when the view has changed its scale
  for (const el of document.querySelectorAll<HTMLElement>('.pins .card, .pins .shop-label')) { const q = el.getBoundingClientRect(), k = el.closest<HTMLElement>('.pins')!.getBoundingClientRect().width / 1672, [x, y] = el.style.translate.split(' ').map((v) => parseFloat(v) * k || 0), by = x || 0, up = -(y || 0); if (q.width) papers.push({ el, l: q.left - by, r: q.right - by, low: q.bottom + up, k, up, by, ours: el.classList.contains('desk-slip') }); }
}
/** Open, the glass and the slip on the desk have the same two edges. A panel opened from the glass pushes the picture aside, but not the glass under the hand: then the slip stays with it, and both go to their new place once the hand has left. */
function tie(): void { const p = papers.find((q) => q.ours), s = need.slip, d = p && s && need.open ? s.x + s.w / 2 - (p.l + p.r) / 2 : 0; if (need.open) aside.set(Math.abs(d) < 1 ? 0 : d); else aside.to = 0; }
function shove(): void {
  if (!papers.length) return; const g = glass, x0 = g.a[0], x1 = g.b ? g.b[1] : g.a[1], top = high - FOOT - g.h - AHEAD; let any = false;
  for (const p of papers) { const by = p.ours ? aside.x : 0, near = Math.min(soft(x1 - p.l - by, -SIDE, 0), soft(p.r + by - x0, -SIDE, 0)), up = Math.max(0, p.low - top) * near * g.up; if (Math.abs(up - p.up) + Math.abs(by - p.by) > .04 || !up !== !p.up || !by !== !p.by) { p.up = up; p.by = by; p.el.style.translate = up || by ? `${(by / p.k).toFixed(2)}px ${(-up / p.k).toFixed(2)}px` : ''; } if (up || by) any = true; }
  if (!any && !need.open) papers = [];
}
/** A slip that comes or goes while the glass is open, a picture that slides aside, or a label on its way to another place: that one is followed until it lies still. */
const comes = new MutationObserver(() => { stale = true; go(); }); onMap(() => { if (papers.length || need.open) { stale = true; go(); } });
for (const t of ['transitionrun', 'transitionend'] as const) document.addEventListener(t, (e) => { if (e.propertyName !== 'top' || !(e.target as Element).closest?.('.pins')) return; roves = t === 'transitionrun' ? performance.now() + 500 : 0; if (need.open) { stale = true; go(); } });

const go = () => { if (painted) wake(900); else if (!id) { last = 0; id = requestAnimationFrame(tick); } };
const tick = (now: number) => { id = 0; if (painted) return; const more = step(last ? Math.min(.05, (now - last) / 1000) : .016); last = now; if (more) id = requestAnimationFrame(tick); };

/** Out of the glass one part comes off or the row turns over, never both: whichever is over is over first. */
function aim(): void {
  form = formOf(need); cx.to = form.cx; l.to = form.l; r.to = form.r; sit.to = form.sit; text.to = form.text; off.to = form.off ? 1 : 0; turn.to = form.turn ? 1 : 0; open.to = need.open ? 1 : 0; open.k = need.open ? 230 : 330; fall(); if (form.off || form.turn) { width = form.off || width; ({ spots, cell, turn: turned } = form); }
  if (first) { for (const s of [cx, l, r, sit, h, text]) s.set(s.to); if (parts_.root) first = false; } go();
}
/** Whoever travels on the line gets down before the glass over it does. */
const fall = () => { h.to = need.open || open.x < .6 ? form.h : Math.max(form.h, h.to); };
let saying: { el: HTMLElement; half: number; x: number; from: boolean } | null = null, soon: ReturnType<typeof setTimeout> | undefined, rung = -9999;
export const dock = {
  /** What the player needs just now. */
  want(n: Partial<Need> & { hand?: number }): void {
    const was = need.open; const { hand, ...rest } = n; Object.assign(need, rest); if (hand != null && need.open !== was) { const side = hand < form.cx ? l : r, other = side === l ? r : l; side.k = 330; other.k = 200; sit.k = l.k; }
    aim(); if (need.open === was) return; stale = true; const pins = document.querySelector('.pins'); comes.disconnect(); if (need.open && pins) comes.observe(pins, { childList: true, subtree: true });
    if (need.open && heavy) { heavy = false; if (!calm.matches) glass.snow = crack(l.x, r.x, Math.random); }
  },
  size(w: number, tall: number): void { const now = need.w !== w || high !== tall; need.w = w; high = tall; aim(); if (now) { for (const s of [cx, l, r, sit]) s.set(s.to); stale = true; } move(); write(); go(); },
  /** Every picture of the stage draws the glass (and steps it) from now on, or nobody does: then it steps by itself. Only the stage knows, and says so. */
  on(draws: boolean): void { if (painted === draws) return; painted = draws; glass.snow = null; stale = true; move(); write(); go(); }, get painted(): boolean { return painted; },
  /** The controls leave: the glass sinks into the picture. */
  quiet(v: boolean): void { away = v; shade.to = v ? 0 : 1; show.to = v || !there ? 0 : 1; show.k = v ? 60 : 170; go(); },
  /** The player is there, or a song has broken it: then no empty glass stays behind, and what it had pushed aside goes back. */
  here(v: boolean): void { there = v; if (v) { show.to = away ? 0 : 1; if (first) show.set(show.to); go(); return; } under = null; ho.to = push.to = told_.to = 0; bead.to = 1; clearTimeout(soon); saying = null; show.to = 0; show.k = 170; dock.want({ open: false, more: false }); },
  /** The bead lies under this one, wherever it moves while the glass changes its form. */
  hover(el: HTMLElement, w = 17): void { under = el; wide = w; const [x, y] = middle(el); if (ho.x < .05) { hx.set(x); hy.set(y); hw.set(w * .7); } hx.to = x; hy.to = y; hw.to = w; ho.to = 1; go(); }, unhover(): void { under = null; ho.to = 0; go(); },
  get open(): boolean { return need.open; },
  /** The name of a thing, over its middle (or, with `from`, over where it begins), once the hand has stayed a moment; at once if one is there already. Without a name it leaves. The empty glass is too low for that: there it takes the place of the second line. */
  say(el: HTMLElement | null, words = '', now = false, from = false): void {
    clearTimeout(soon); const at = parts_.say, tell = (v: boolean) => parts_.root?.toggleAttribute('data-told', v); if (!el || !at) { told_.to = 0; tell(false); go(); return; }
    const put = () => { at.textContent = words; at.style.maxWidth = `${Math.floor(form.l + form.r - PAD * 2)}px`; saying = { el, half: at.offsetWidth / 2, x: 0, from }; saying.x = amid(saying); told_.to = 1; tell(true); go(); }; if (now || told_.x > .2) put(); else soon = setTimeout(put, 320);
  },
  press(x: number, y: number): void { glass.press[0] = x; glass.press[1] = y; glass.press[3] = 9; push.to = 1; go(); }, release(): void { if (!push.to) return; push.to = 0; go(); },
  /** A flat ring runs outwards from here. `strength` 0…1. */
  ring(strength: number, x = glass.cx, y = high - ROW): void { rung = performance.now(); if (calm.matches) return; glass.press[0] = x; glass.press[1] = y; glass.press[3] = 0; glass.ring = strength; go(); },
  /** Milliseconds since the last ring. */
  get since(): number { return performance.now() - rung; },
  bead(down: boolean): void { bead.to = down ? .80 : 1; go(); },
  hand(x: number, y: number): void { glass.hand[0] = x; glass.hand[1] = y; },
  /** Another song: +1 the next one, −1 the one before. */
  wave(way: 1 | -1): void { if (calm.matches) return; glass.wave[1] = way; glass.wave[0] = way > 0 ? -.16 : 1.16; glass.wave[2] = 1; go(); },
  /** The drop at the top: middle and half width of the name it lies under, or null when no room is meant. */
  tab(at: { x: number; w: number } | null): void { if (!at) to.to = 0; else { if (to.x < .05) { tx.set(at.x); tw.set(at.w); } tx.to = at.x; tw.to = at.w; to.to = 1; } go(); },
  /** Snow lies on it. */
  snow(v: boolean): void { heavy = v; },
  step,
};

function step(dt: number): boolean {
  fall(); let busy = false; for (const s of all) if (calm.matches) { if (s.x !== s.to) { s.set(s.to); busy = true; } } else if (s.step(dt)) busy = true;
  const g = glass; if (g.wave[2]) { g.wave[0] += g.wave[1] * dt / .78; if (g.wave[0] < -.2 || g.wave[0] > 1.2) g.wave[2] = 0; else busy = true; } if (g.press[3] < 1) { g.press[3] += dt; busy = true; } if (g.snow) { busy = true; if (!slide(g.snow, dt, g.l, g.r, g.h + FOOT)) g.snow = null; }
  if (need.open && performance.now() < roves) stale = true; if (stale) { measure(); busy = true; } if (need.slip || aside.to) tie(); if (busy && under) { const [x, y] = middle(under); hx.to = x; hy.to = y; hw.to = wide; } if (busy && saying && told_.to) saying.x = amid(saying); if (busy) { move(); write(); } return busy;
}
function move(): void {
  const g = glass, m = off.x, p = parts(cx.x, l.x, r.x, width, clamp(m, 0, 1.03)); g.cx = cx.x; g.l = l.x; g.r = r.x; g.h = h.x; g.a = p.a; g.b = p.b; g.neck = p.neck; g.up = clamp(show.x); g.open = clamp(open.x); g.hover[0] = hx.x; g.hover[1] = high - hy.x; g.hover[2] = hw.x + clamp(Math.abs(hx.v) * .012, 0, 9); g.hover[3] = clamp(ho.x) * g.up;
  g.press[2] = push.x; g.bead = bead.x; g.tab[0] = tx.x; g.tab[1] = tw.x + clamp(Math.abs(tx.v) * .018, 0, 26); g.tab[2] = clamp(to.x) * (painted ? clamp(shade.x) : 1); g.shade = clamp(shade.x);
  // The line goes up first and then out over the button, and comes back the same way. Never does it stand higher than the glass over it allows.
  const o = need.bare ? 0 : g.open, up = Math.min(soft(o, 0, .72), clamp((g.h - REST) / (OPEN - REST))), over = clamp(turn.x), more = spots.length - 3, out = soft(o, .22, 1), rest = g.r - need.tail - LAST - TILL; g.line[0] = g.cx + mix(BEAD + THREAD, -g.l + PAD, out); g.line[1] = mix(g.cx + rest, g.a[1] - PAD + 5, out); /* the line keeps a little room for its traveller at that end */ g.line[2] = high - mix(ROW, LINE, up);
  const q = (i: number, x0: number, x1: number, y: number, hh: number, k: number) => { g.quiet.splice(i * 4, 4, (x0 + x1) / 2, high - y, Math.max(0, (x1 - x0) / 2), hh); g.still[i] = k; };
  q(0, g.cx - sit.x + WORDS - 4, g.cx + (more > 0 ? mix(-sit.x + WORDS + text.x, spots[more - 1] + cell, turned ? over : 0) : -sit.x + WORDS + text.x) + 4, ROW, 17, text.x > 8 ? 1 : 0); q(1, g.cx + rest + TILL - 5, g.cx + g.r - 12, ROW, 9, 1 - soft(o, 0, .5)); q(2, g.a[0] + PAD, g.a[1] - PAD, TIMES, 6, need.bare ? 0 : soft(o, .3, .9));
  if (turned && more >= 0) q(3, g.cx + spots[more] + 8, g.cx + spots[more + 2] + cell - 8, WORD, 7, over); else q(3, g.b ? g.b[0] + 12 : 0, g.b ? g.b[1] - 12 : 0, WORD + LIFT, 8, g.b ? soft(m, .4, 1) : 0);
}
/** What lies behind the three dots, each with its word under it: how high that word stands when the row has turned over, and how much higher all of it in the part that comes off. */
const WORD = 26, LIFT = 23;
function put(name: Part, x: number | null, a: number, extra = ''): void { const el = parts_[name]; if (el) set(el, `${x == null ? '' : `translate3d(${x.toFixed(1)}px,0,0)`}${extra}`, a); }
function write(): void {
  const g = glass, o = g.open, up = g.up, late = up * soft(o, .28, .92), times = Math.min(late, up * soft(g.h, 74, 96)), full = need.bare ? 0 : 1, over = clamp(turn.x), stays = 1 - soft(over, 0, .55), rise = (1 - o) * 5, left = g.a[0] - g.cx, right = g.a[1] - g.cx; if (parts_.root) set(parts_.root, `translate3d(${g.cx.toFixed(2)}px,0,0)`, 1);
  const off_ = ` translateY(${((1 - stays) * -5).toFixed(1)}px)`; // the row that turns over goes up and away, the other comes from below
  const room_ = 1 - soft(g.l - sit.x, 4, 28); // heart and 「上一首」 come when the song has made room for them
  put('song', -sit.x, up); put('words', null, need.bare ? 1 : stays, need.bare ? '' : off_); put('order', -g.l + 8, late); put('heart', WORDS + text.x + 2, (form.heart ? stays : 0) * soft(o, .28, .92) * room_, off_); put('keys', null, up); { const a = soft(o, .3, .95) * full; put('prv', (1 - o) * 14, a * room_); put('nxt', (1 - o) * -14, a); } put('tail', g.r - LAST, up * (1 - soft(o, 0, .4)));
  const [x0, x1, y] = g.line; put('line', x0 - g.cx, up * full, ` translateY(${(y - high).toFixed(1)}px)`); const line = parts_.line; if (line) { const w = `${Math.max(40, x1 - x0).toFixed(0)}px`; if (line.style.width !== w) line.style.width = w; }
  const say = saying && told_.x > .003 ? clamp(saying.x - g.cx, left + PAD + saying.half, right - PAD - saying.half) : 0, room = (x: number) => (saying ? 1 - clamp(told_.x) * (1 - soft(Math.abs(say - x) - saying.half, 14, 34)) : 1), /* a time makes way for the word that comes to stand there */ end = left + PAD + 14, far = right - PAD - 14;
  put('from', left + PAD, times * full * room(end), ` translateY(${rise.toFixed(1)}px)`); put('till', right - PAD, times * full * room(far), ` translateY(${rise.toFixed(1)}px)`); if (need.bare) put('say', left + WORDS, up * clamp(told_.x)); else put('say', say, times * clamp(told_.x), ` translateX(-50%) translateY(${((1 - clamp(told_.x)) * 3).toFixed(1)}px)`);
  put('side', right, late, ` translateY(${rise.toFixed(1)}px)`); put('loud', null, stays, off_); shove();
  // The end of the glass passes over them as the other part comes off: there they are, and they are gone before it has come back.
  const kids = parts_.more?.children, end_ = g.b ? g.b[1] - g.cx : 0; if (kids) for (let i = 0; i < kids.length; i++) { const x = spots[i] ?? 0, a = spots[i] == null ? 0 : turned ? soft(over, .45, 1) * late : up * soft(end_ - x - cell / 2, 2, 27); set(kids[i] as HTMLElement, `translate3d(${x}px,${turned ? ((1 - a) * 6).toFixed(1) : -LIFT}px,0)`, a); }
  const lie = (name: Part, x: number, w: number, a: number, extra = '') => { const el = parts_[name]; if (!el) return; const v = `${(w * 2).toFixed(1)}px`; if (el.style.width !== v) el.style.width = v; put(name, x - w, a, extra); }; lie('tab', g.tab[0], g.tab[1], g.tab[2]); // seen on pages, and where a room has something of its own hanging under the names
  if (!painted) { const lay = (el: HTMLElement | null | undefined, x: number, w: number, h: number, on: boolean) => { if (!el) return; el.style.opacity = on ? up.toFixed(3) : '0'; el.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`; el.style.width = `${w.toFixed(1)}px`; el.style.height = `${h.toFixed(1)}px`; }; lay(parts_.lensA, left, g.a[1] - g.a[0], g.h, true); lay(parts_.lensB, g.b ? g.b[0] - g.cx : 0, g.b ? g.b[1] - g.b[0] : 0, g.h, !!g.b);
    lie('bead', g.hover[0] - g.cx, g.hover[2], g.hover[3], ` translateY(${(-(high - g.hover[1]) + 17).toFixed(1)}px)`); const t = clamp(g.press[3] / .5); put('ripple', g.press[0] - g.a[0], t < 1 ? g.ring * (1 - t) ** .8 : 0, ` translateY(${(g.press[1] - high + FOOT).toFixed(1)}px) scale(${((12 + 250 * (1 - (1 - t) ** 2)) / 262).toFixed(3)})`); }
  put('names', null, g.shade);
}
if (import.meta.env.DEV) Object.assign(window, { dock, glass });
