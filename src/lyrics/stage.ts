// The page of lyrics on the wall. Plain DOM driven by springs: nothing here re-renders, and a frame reads no layout.
import { mmss } from '../lib/format.ts';
import { isHeld, lyricTime, onClock, running } from './clock.ts';
import { Fill, putText } from './fill.ts';
import { moonPath } from './moon.ts';
import { ahead, footOf, held, whole, type Area } from './page.ts';
import { JUMP, Spring, cascade, flowTune, type Tune } from './spring.ts';
import { NAMES, SILENCE, TITLE, momentAt, timeline, type Moment, type Row } from './timeline.ts';
import type { Lyrics } from './types.ts';

/** Where the sung line rests, as a share of the height. */
export const ANCHOR = .43;
/** The lines around the sung one are written this much smaller. The same number as --s in lyrics.css. */
const SMALL = .7;
const BACK_AFTER = 3000, CLEAR_FOR = 2600;
const BEHIND = [1, .42, .3, .24], BROWSE = .62;
/** A line of more than two rows is set smaller, and smaller still while it does not leave room for the whole next one. */
const FITS = [.8, .66], ROWS = 2, LEADING = 1.36;
/** The empty edge above and below the letters of a row, in em: the padding in lyrics.css. */
const AIR = .34;
const R = 10;

interface View { row: Row; el: HTMLElement; main: HTMLElement; fills: Fill[]; y: Spring; h: number; mid: number; /** Where its longest row of letters ends, written large. */ right: number; air: number; at: number; lit: boolean; big: boolean; cool: number; /** How bright it shall be, and how bright it is. */ want: number; op: number; live: boolean; phase: number }
export interface StageEvents { pick(line: number): void; menu(e: MouseEvent, line: number): void; /** The name of the song has the page, or has given it to the first line. */ named?(on: boolean): void }

const make = (cls: string) => { const e = document.createElement('div'); e.className = cls; return e; };
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

export class Stage {
  private host: HTMLElement; private on: StageEvents; private data: Lyrics; private views: View[] = []; private rows: Row[]; private moment: Moment = { focus: 0, lit: [], until: -1, since: 0 };
  private focus = 0; private base = 0; private w = 0; private h = 0; private left = 0; private area: Area = { wide: 0, low: 0, turn: 0 }; private under = Infinity; private raf = 0; private nap: ReturnType<typeof setTimeout> | undefined; private last = 0; private lastT = NaN; private wasRunning = false;
  private s = 0; private sTo = 0; private tau = .045; private browsing = false; private drag: { id: number; y: number; from: number; moved: boolean; trail: [number, number][] } | null = null; private back: ReturnType<typeof setTimeout> | undefined; private clearTimer: ReturnType<typeof setTimeout> | undefined; private clear = false;
  private mark = make('ly-mark'); private hold: { t: number; until: number } | null = null; private off: (() => void)[] = []; private calm = matchMedia('(prefers-reduced-motion: reduce)'); private visible = !document.hidden; private titled: boolean | null = null; private title: HTMLElement | undefined;

  /** `title` is an element somebody else fills: it stands above the first line. */
  constructor(host: HTMLElement, data: Lyrics, on: StageEvents, title?: HTMLElement) {
    this.host = host; this.data = data; this.on = on; this.title = title; this.rows = timeline(data, !!title); this.build(); this.measure();
    this.sync(lyricTime(), performance.now() / 1000, 'still');
    const ro = new ResizeObserver(() => this.resize()); ro.observe(host); this.off.push(() => ro.disconnect());
    const fonts = () => this.restyle(); document.fonts.addEventListener('loadingdone', fonts); this.off.push(() => document.fonts.removeEventListener('loadingdone', fonts));
    this.off.push(onClock(() => { if (this.browsing && !this.back && running()) this.follow(); this.wake(); })); this.listen(); this.wake();
  }
  destroy(): void { cancelAnimationFrame(this.raf); clearTimeout(this.nap); clearTimeout(this.back); clearTimeout(this.clearTimer); for (const f of this.off) f(); this.host.replaceChildren(); }
  /** A hidden window draws nothing. */
  show(v: boolean): void { this.visible = v; if (v) { this.lastT = NaN; this.wake(); } else { cancelAnimationFrame(this.raf); this.raf = 0; clearTimeout(this.nap); this.nap = undefined; } }
  /** Size, typeface or extra rows changed: measure again and glide to the new places. */
  restyle(): void { this.measure(); this.place(performance.now() / 1000, 'settle'); this.wake(); }

  // ── Building and measuring

  private view(row: Row, el: HTMLElement, main: HTMLElement, fills: Fill[] = []): void { this.views.push({ row, el, main, fills, y: new Spring(), h: 0, mid: 0, right: 0, air: 0, at: NaN, lit: false, big: false, cool: 0, want: 0, op: -1, live: false, phase: -1 }); }
  private build(): void {
    const page = document.createDocumentFragment();
    for (const row of this.rows) {
      const el = make('ly-row'), main = make('ly-main'), fills: Fill[] = [];
      if (row.line === TITLE) { el.classList.add('ly-top'); el.append(this.title!); page.append(el); this.view(row, el, this.title!); continue; }
      if (row.line === SILENCE) { el.classList.add('ly-moon'); if (this.data.lines[this.rows[this.rows.indexOf(row) + 1]?.line]?.other) el.classList.add('ly-other'); main.innerHTML = `<svg viewBox="${-R - 1} ${-R - 1} ${2 * R + 2} ${2 * R + 2}" aria-hidden="true"><circle r="${R}"/><path/></svg>`; el.append(main); } else {
        const l = this.data.lines[row.line]; el.dataset.i = String(row.line); if (l.other) el.classList.add('ly-other');
        if (l.roman) { const r = make('ly-ro'); r.textContent = l.roman; el.append(r); }
        if (l.words) fills.push(new Fill(main, l.words)); else putText(main, l.text);
        el.append(main);
        if (l.backing) { const b = make('ly-back'); if (l.backing.words) fills.push(new Fill(b, l.backing.words)); else putText(b, l.backing.text); el.append(b); }
        if (l.translation) { const t = make('ly-tr'); putText(t, l.translation); el.append(t); }
      }
      page.append(el); this.view(row, el, main, fills);
    }
    if (this.data.credits?.length) {
      for (const [i, c] of this.data.credits.entries()) { const el = make(i ? 'ly-row ly-foot' : 'ly-row ly-foot ly-first'), row = { line: NAMES, on: Infinity, off: Infinity }; el.textContent = c.replace(/\s*[:：]\s*/, '　'); page.append(el); this.rows.push(row); this.view(row, el, el); }
    }
    this.host.classList.toggle('ly-duet', this.data.lines.some((l) => l.other)); this.host.replaceChildren(make('ly-hand'), page);
  }

  private measure(): void {
    const look = getComputedStyle(this.host), given = (name: string, or: number) => { const n = parseFloat(look.getPropertyValue(name)); return Number.isFinite(n) ? n : or; };
    this.w = this.host.clientWidth; this.h = this.host.clientHeight; this.base = Math.round(this.h * ANCHOR); this.area = { wide: this.h, low: this.h + given('--ly-below', 0), turn: given('--ly-turn', 0) }; this.left = given('--ly-left', 60); if (!this.views.length) return;
    const font = parseFloat(look.fontSize) || 34, room = this.views.find((v) => v.fills.length)?.main.clientWidth ?? 0, fit = new Map<View, number>(), k = (v: View) => fit.get(v) ?? 1;
    for (const v of this.views) { v.el.style.removeProperty('--fit'); for (const f of v.fills) f.loosen(room); }
    // Every pass reads all heights before it writes anything.
    const set = (some: View[], n: number) => { for (const v of some) { fit.set(v, n); v.el.style.setProperty('--fit', String(n)); } }, lines = this.views.filter((v) => v.row.line >= 0), after = (i: number) => (i + 1 < lines.length ? lines[i + 1].el.offsetHeight * SMALL : 0);
    set(lines.filter((v) => v.main.offsetHeight > font * LEADING * (ROWS + .5)), FITS[0]);
    for (const n of FITS) set(lines.filter((v, i) => k(v) > n && v.el.offsetHeight + after(i) - font * AIR * (k(v) + SMALL) > this.h), n);
    const text = document.createRange(), ends = (v: View) => { // the row may just now be drawn at another size
      const box = v.el.getBoundingClientRect(), by = box.width / v.el.offsetWidth || 1; let right = 0; for (const c of v.main === v.el ? [v.el] : v.el.children) { text.selectNodeContents(c); right = Math.max(right, (text.getBoundingClientRect().right - box.left) / by); } return right; };
    for (const v of this.views) { v.h = v.el.offsetHeight; v.right = v.el.classList.contains('ly-other') ? Infinity : ends(v); v.air = v.row.line >= 0 ? font * AIR * k(v) : 0; }
    for (const [i, v] of this.views.entries()) {
      const next = this.views.slice(i + 1).find((x) => x.row.line >= 0), foot = footOf(this.area, next ? this.reach(next, SMALL) : Infinity);
      v.mid = v.row.line === NAMES ? v.h / 2 : held({ h: v.h, first: v.row.line < 0 ? v.h / 2 : v.main.offsetTop + font * k(v) * .68, next: next ? next.h * SMALL - next.air * SMALL : -v.air, base: this.base, foot });
    }
    for (const v of this.views) for (const [i, f] of v.fills.entries()) f.measure((i ? font * .6 : font) * k(v), this.w);
    this.host.style.setProperty('--lift', `${-Math.max(1, Math.round(font * .05 * devicePixelRatio) / devicePixelRatio)}px`);
  }
  /** Something lies on the wall from `y` down: rows that would run under it step back, the others stay where they are. */
  cover(y: number | null): void { this.under = y ?? Infinity; this.look(); this.wake(); }
  /** Where a row ends when it is drawn at `k`: small rows shrink towards the margin. */
  private reach(v: View, k: number): number { return this.left + (v.right - this.left) * k; }
  /** Whether the row stands on the page whole with its top at `y`. */
  private stands(v: View, y: number): boolean { const k = v.big ? 1 : SMALL; return whole(y + (v.h * (1 - k)) / 2, v.h * k, v.air * k, Math.min(this.under, footOf(this.area, this.reach(v, k)))); }
  private resize(): void {
    if (this.host.clientWidth === this.w && this.host.clientHeight === this.h) return;
    this.measure(); const now = performance.now() / 1000; this.place(now, 'still'); this.draw(now); this.wake(); // in this same frame, or the lines would trail the picture by one
  }

  // ── Placing

  /** The sung line and the one the page is held at are written large. */
  private large(v: View, i: number): boolean { return i === this.focus || (v.lit && v.row.line >= 0) || v.row.line === NAMES; }
  private targets(): number[] {
    const out: number[] = []; let at = 0; const px = devicePixelRatio;
    for (const [i, v] of this.views.entries()) {
      const k = this.large(v, i) ? 1 : SMALL, silent = v.row.line === SILENCE && i !== this.focus && !v.lit;
      out.push(silent ? at : at - (v.h * (1 - k)) / 2); at += silent ? 0 : v.h * k; // a small row is drawn around its middle
    }
    const f = this.views[this.focus], zero = this.base - out[this.focus] - f.mid;
    return out.map((y) => Math.round((y + zero) * px) / px);
  }

  private place(now: number, mode: 'flow' | 'jump' | 'settle' | 'still'): void {
    if (!this.views.length) return;
    const to = this.targets(), margin = this.h * .25, inside = (y: number, h: number) => y + h > -margin && y < this.h + margin;
    if (mode === 'still' || this.calm.matches) for (const [i, v] of this.views.entries()) v.y.jump(to[i]);
    else {
      const from = this.views.map((v) => v.y.step(now)), d = to[this.focus] - from[this.focus];
      let tune: Tune = JUMP, wave: number[] | null = null;
      if (mode !== 'settle' && Math.abs(d) > this.h * 1.4) { // far away: arrive from close by instead of flying past everything
        const start = Math.sign(-d) * 56; for (const [i, v] of this.views.entries()) { v.y.jump(to[i] + start); from[i] = to[i] + start; }
        this.host.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' }); mode = 'jump';
      }
      const seen = this.views.map((v, i) => inside(from[i], v.h) || inside(to[i], v.h));
      if (mode === 'flow') { const a = this.views[this.focus].row, b = this.rows.find((r, i) => i > this.focus && r.on > a.on); tune = flowTune(b && Number.isFinite(b.on - a.on) ? b.on - a.on : .8); wave = cascade(this.views.length - this.focus + 2, 2); }
      // The wave starts two lines above the sung one, so that one is never kept waiting.
      for (const [i, v] of this.views.entries()) if (seen[i]) v.y.to(to[i], now, tune, wave ? wave[Math.max(0, i - this.focus + 2)] : 0); else v.y.jump(to[i]);
    }
    this.look();
  }

  /** Size and brightness of every line. Transitions in CSS do the moving. */
  private look(): void {
    const named = this.rows[this.focus]?.line === TITLE, put = (v: View, op: number) => { v.want = op; }, coming: View[] = []; let past = 0;
    for (const [i, v] of this.views.entries()) { const big = this.large(v, i); if (big !== v.big) { v.big = big; v.el.classList.toggle('ly-big', big); } }
    for (const [i, v] of this.views.entries()) {
      const silent = v.row.line === SILENCE, on = this.stands(v, v.y.goal + this.sTo);
      if (v.lit) put(v, on || !this.browsing ? 1 : 0); else if (silent || !on) put(v, 0); else if (v.row.line === NAMES) put(v, .5); else if (this.clear) put(v, BROWSE); else if (i >= this.focus) coming.push(v); else put(v, 1);
    }
    for (const [i, v] of coming.entries()) put(v, (v === this.views[this.focus] ? .6 : ahead(i + 1, coming.length)) * (named ? .84 : 1));
    if (!this.clear) for (let i = this.focus - 1; i >= 0; i--) { const v = this.views[i]; if (v.row.line === SILENCE) continue; past++; if (!v.lit && v.want) v.want = BEHIND[Math.min(past, BEHIND.length - 1)]; }
    for (const v of this.views) if (v.want !== v.op && (v.op > 0 || v.lit || !v.want)) this.dress(v); // what has to go leaves before it would be cut; what comes in waits for draw()
    if (named !== this.titled) { this.titled = named; this.on.named?.(named); }
  }
  private dress(v: View): void { v.op = v.want; v.el.style.opacity = v.op ? `max(${v.op}, var(--ly-least))` : '0'; v.el.classList.toggle('ly-gone', !v.op); }

  private sync(t: number, now: number, mode: 'flow' | 'jump' | 'still' | 'settle'): void {
    const m = (this.moment = momentAt(this.rows, t)), lit = new Set(m.lit); let grown = false;
    for (const [i, v] of this.views.entries()) if (lit.has(i) !== v.lit) {
      v.lit = lit.has(i); v.el.classList.toggle('ly-on', v.lit); v.cool = v.lit ? 0 : now + .5; if (i !== m.focus) grown = true;
      if (v.lit) { v.el.classList.add('ly-warm'); for (const f of v.fills) f.paint(t, !this.calm.matches); } else for (const f of v.fills) f.clear();
    }
    if (this.browsing) { this.look(); return; }
    if (m.focus === this.focus && mode === 'flow') { if (grown) this.place(now, 'flow'); else this.look(); return; }
    this.focus = m.focus; this.place(now, mode);
  }

  /** Put every visible line where it belongs at this moment. True while something still moves. */
  private draw(now: number): boolean {
    let moving = false;
    for (const v of this.views) {
      const y = v.y.step(now) + this.s, live = y + v.h > -20 && y < this.area.low + 20; if (v.y.moving) moving = true;
      if (live !== v.live) { v.live = live; v.el.classList.toggle('ly-live', live); }
      if (live && !(Math.abs(y - v.at) < .02)) { v.at = y; v.el.style.translate = `0 ${y.toFixed(2)}px`; }
      if (v.want !== v.op && this.stands(v, y)) this.dress(v);
    }
    return moving;
  }

  // ── The loop

  wake(): void { if (!this.visible || this.raf) return; clearTimeout(this.nap); this.nap = undefined; this.raf = requestAnimationFrame(this.tick); }
  private time(now: number): number {
    const t = lyricTime(); if (!this.hold) return t;
    if (now > this.hold.until || Math.abs(t - this.hold.t) < .6) { this.hold = null; return t; } return this.hold.t;
  }
  private tick = (): void => {
    this.raf = 0; const now = performance.now() / 1000, dt = Math.min(.1, now - this.last), t = this.time(now), run = running();
    const expected = this.lastT + (this.wasRunning ? now - this.last : 0), sought = Math.abs(t - expected) > .35;
    this.last = now; this.lastT = t; this.wasRunning = run;
    if (sought && this.browsing && !this.drag) this.fold();
    if (sought || t >= this.moment.until || t < this.moment.since) this.sync(t, now, isHeld() ? 'settle' : sought ? 'jump' : 'flow');
    if (this.s !== this.sTo) { this.s = this.drag ? this.sTo : this.s + (this.sTo - this.s) * (1 - Math.exp(-dt / this.tau)); if (Math.abs(this.s - this.sTo) < .1) this.s = this.sTo; this.look(); }

    let busy = this.draw(now) || this.s !== this.sTo, until = this.moment.until - t;
    for (const v of this.views) {
      if (v.lit) { if (v.row.line === SILENCE) { if (this.moon(v, t)) busy ||= run; else until = Math.min(until, .08); } else for (const f of v.fills) if (f.paint(t, !this.calm.matches) && run) busy = true; }
      else if (v.cool) { if (now >= v.cool) { v.cool = 0; v.el.classList.remove('ly-warm'); for (const f of v.fills) f.reset(); } else busy = true; }
    }
    if (busy) this.raf = requestAnimationFrame(this.tick);
    else if (run && until < Infinity) this.nap = setTimeout(() => this.wake(), clamp(until * 1000 - 4, 4, 30000));
  };

  /** The moon of a silence. It comes and goes gently and needs every frame only for that. */
  private moon(v: View, t: number): boolean {
    const { on, off } = v.row, a = t - on, left = off - t, p = clamp(a / Math.max(1, off - on - .5), 0, 1);
    if (Math.abs(p - v.phase) > .003 || p === 1) { v.phase = p; v.main.querySelector('path')!.setAttribute('d', moonPath(p, R)); }
    v.main.style.opacity = clamp(Math.min(a / .8 + (on === 0 ? 1 : 0), left / .4), 0, 1).toFixed(3); return a < .8 || left < .4;
  }

  // ── Hands

  private setClear(on: boolean): void { if (on === this.clear) return; this.clear = on; this.host.classList.toggle('ly-clear', on); if (!on) this.mark.remove(); this.look(); this.wake(); }
  private stir(): void { this.setClear(true); clearTimeout(this.clearTimer); this.clearTimer = setTimeout(() => { if (!this.browsing) this.setClear(false); }, CLEAR_FOR); }
  /** The page is in the reader's hands until three seconds after the last movement. While paused it stays. */
  private browse(): void {
    this.browsing = true; this.host.classList.add('ly-browse'); this.stir(); clearTimeout(this.back);
    this.back = setTimeout(() => { this.back = undefined; if (this.drag) this.browse(); else if (running()) this.follow(); }, BACK_AFTER);
  }
  private scroll(by: number, tau: number): void {
    const v = this.views, last = v.findLastIndex((x) => x.row.line >= 0), up = v[0].y.goal - this.base + v[0].mid, down = v[last].y.goal - this.base + v[last].mid;
    this.tau = tau; this.sTo = clamp(this.sTo + by, -down, -up); this.browse(); this.wake();
  }
  private fold(): void { for (const v of this.views) v.y.slide(this.s); this.s = this.sTo = 0; this.browsing = false; this.host.classList.remove('ly-browse'); clearTimeout(this.back); this.back = undefined; }
  private follow(): void { this.fold(); this.setClear(false); this.moment.until = -1; const now = performance.now() / 1000; this.focus = momentAt(this.rows, this.time(now)).focus; this.sync(this.time(now), now, 'jump'); this.wake(); }

  private lineOf(e: Event): View | undefined { const el = (e.target as Element | null)?.closest?.<HTMLElement>('.ly-row[data-i]'); return el ? this.views.find((v) => v.el === el) : undefined; }
  private point(e: Event): void {
    const v = this.lineOf(e); if (!v) { this.mark.remove(); return; }
    if (this.mark.parentNode !== v.el) { this.mark.textContent = mmss(this.data.lines[v.row.line].start); v.el.append(this.mark); }
  }
  private listen(): void {
    const h = this.host, on = <K extends keyof HTMLElementEventMap>(k: K, f: (e: HTMLElementEventMap[K]) => void) => { h.addEventListener(k, f, { passive: true }); this.off.push(() => h.removeEventListener(k, f)); };
    on('wheel', (e) => { if (e.ctrlKey || !e.deltaY) return; this.scroll(-e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? this.h : 1), .045); });
    on('pointerover', (e) => this.point(e));
    on('pointerdown', (e) => { if (e.button) return; this.sTo = this.s; this.drag = { id: e.pointerId, y: e.clientY, from: this.s, moved: false, trail: [] }; });
    on('pointermove', (e) => {
      const d = this.drag; if (this.browsing) this.browse(); else if (this.lineOf(e) || d) this.stir(); this.point(e); if (!d || d.id !== e.pointerId) return;
      if (!d.moved) { if (Math.abs(e.clientY - d.y) < 6) return; d.moved = true; d.y = e.clientY; h.setPointerCapture(e.pointerId); h.classList.add('ly-grab'); }
      d.trail.push([e.timeStamp, e.clientY]); if (d.trail.length > 12) d.trail.shift(); this.sTo = d.from; this.scroll(e.clientY - d.y, .045);
    });
    const up = (e: PointerEvent) => {
      const d = this.drag; if (!d || d.id !== e.pointerId) return; this.drag = null; h.classList.remove('ly-grab');
      if (!d.moved) { if (e.type === 'pointerup') { const v = this.lineOf(e); if (v) this.pick(v.row.line); } return; }
      const recent = d.trail.filter(([at]) => e.timeStamp - at < 90), a = recent[0], b = recent.at(-1); // keep gliding after a flick
      this.scroll(a && b && b[0] > a[0] ? ((b[1] - a[1]) / (b[0] - a[0])) * 325 : 0, .325);
    };
    on('pointerup', up); on('pointercancel', up); on('pointerleave', () => { this.mark.remove(); if (!this.browsing) { clearTimeout(this.clearTimer); this.clearTimer = setTimeout(() => this.setClear(false), 260); } });
    const menu = (e: MouseEvent) => { const v = this.lineOf(e); if (v) this.on.menu(e, v.row.line); }; h.addEventListener('contextmenu', menu); this.off.push(() => h.removeEventListener('contextmenu', menu));
  }
  private pick(line: number): void {
    this.hold = { t: this.data.lines[line].start + .01, until: performance.now() / 1000 + .5 }; if (this.browsing) this.fold(); this.on.pick(line); this.lastT = NaN; this.moment.until = -1;
    const now = performance.now() / 1000; this.sync(this.hold.t, now, 'jump'); this.lastT = this.hold.t; this.last = now; this.wake();
  }
}
