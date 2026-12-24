// One timed line of text: builds its words and moves the light through them.
import { atomize, phrases, pieces, type Atom } from './atoms.ts';
import { hasHangul, hasKana, isCJK, isRTL } from './script.ts';
import type { LyricWord } from './types.ts';

const el = (cls: string, tag = 'span') => { const e = document.createElement(tag); e.className = cls; return e; };
/** Width of the soft edge, in em. Must match --f in lyrics.css. */
const EDGE = .5;
/** Side padding of a word box in em, so that the mask does not shave off overhanging strokes. Matches .ly-w. */
const PAD = .08;
/** A word held this long is lifted higher and turns brighter. */
const HELD = 1;

export function langOf(text: string): string | undefined { return hasKana(text) ? 'ja' : hasHangul(text) ? 'ko' : undefined; }

/** Full-width opening brackets carry half an em of air: let them hang so the text lines up. */
const hang = (host: HTMLElement, text: string) => host.classList.toggle('ly-hang', /^[「『（《〈【〔]/.test(text));

/** Untimed text. Chinese and Japanese phrases stay whole when they fit on a row. */
export function putText(host: HTMLElement, text: string): void {
  const lang = langOf(text); if (lang) host.lang = lang; if (isRTL(text)) host.dir = 'rtl'; hang(host, text);
  const parts = isCJK(text) && text.includes(' ') ? phrases(pieces(text).map((p) => ({ text: p.trimEnd(), space: p.endsWith(' ') }))) : null;
  if (!parts || parts.length < 2) { host.textContent = text; return; }
  for (const [i, p] of parts.entries()) { const s = el('ly-ph'); s.textContent = p.map((a, k) => a.text + (a.space && k < p.length - 1 ? ' ' : '')).join(''); if (i) host.append(' '); host.append(s); }
}

interface Cell extends Atom { el: HTMLElement; left: number; width: number; row: number; at: number; up: boolean; held: boolean }
interface Knot { t: number; x: number }
interface Run { cells: Cell[]; knots: Knot[] }

export class Fill {
  readonly start: number; readonly end: number;
  private cells: Cell[] = []; private runs: Run[] = []; private edge = 0; private rtl: boolean; private host: HTMLElement; private ready = false;

  constructor(host: HTMLElement, words: LyricWord[]) {
    this.host = host; const atoms = atomize(words), text = words.map((w) => w.text).join('');
    this.rtl = isRTL(text); if (this.rtl) host.dir = 'rtl'; const lang = langOf(text); if (lang) host.lang = lang; hang(host, text);
    this.start = atoms[0]?.start ?? 0; this.end = atoms.at(-1)?.end ?? 0;
    const split = phrases(atoms), many = split.length > 1;
    for (const [i, ph] of split.entries()) {
      const box = many ? el('ly-ph') : host; if (many) { if (i) host.append(' '); host.append(box); }
      let group: HTMLElement | null = null;
      for (const [k, a] of ph.entries()) {
        const w = el('ly-w'); w.textContent = a.text; this.cells.push({ ...a, el: w, left: 0, width: 0, row: 0, at: NaN, up: false, held: false });
        // Syllables of one word share a box that does not break.
        if (a.glue && group) group.append(w); else if (ph[k + 1]?.glue) { group = el('ly-glue'); group.append(w); box.append(group); } else { group = null; box.append(w); }
        if (a.space && k < ph.length - 1) box.append(' ');
      }
    }
  }

  /** Read positions. Call when the layout is clean; writes nothing. */
  measure(font: number, width: number): void {
    this.edge = font * EDGE; const pad = font * PAD; this.runs = []; let run: Run | null = null, prev: Cell | null = null;
    for (const c of this.cells) { const e = c.el; c.width = e.offsetWidth; c.left = this.rtl ? width - e.offsetLeft - c.width : e.offsetLeft; c.row = e.offsetTop; c.at = NaN; }
    const half = this.edge / 2;
    for (const c of this.cells) {
      const l = c.left + pad, r = c.left + c.width - pad;
      // A pause or a new row lifts the light off and sets it down again; otherwise it runs straight on.
      if (!run || !prev || prev.row !== c.row || c.start - prev.end > .09 || l < prev.left) { if (run && prev) run.knots.push({ t: prev.end, x: prev.left + prev.width - pad + half }); run = { cells: [], knots: [{ t: c.start, x: l - half }] }; this.runs.push(run); }
      else run.knots.push({ t: Math.max(c.start, run.knots[run.knots.length - 1].t + .001), x: l });
      run.cells.push(c); prev = c; void r;
    }
    if (run && prev) run.knots.push({ t: Math.max(prev.end, run.knots[run.knots.length - 1].t + .001), x: prev.left + prev.width - pad + half });
    this.ready = true;
  }

  /** Light up to time `t`. Writes only what moved. `lift` in px. Returns true while there is more to come. */
  paint(t: number, lift: boolean): boolean {
    if (!this.ready) return false;
    const half = this.edge / 2;
    for (const run of this.runs) {
      const k = run.knots; let x: number;
      if (t <= k[0].t) x = -1e6; else if (t >= k[k.length - 1].t) x = 1e6;
      else { let i = 1; while (k[i].t < t) i++; const a = k[i - 1], b = k[i]; x = a.x + ((b.x - a.x) * (t - a.t)) / (b.t - a.t); }
      for (const c of run.cells) {
        const at = Math.max(-half, Math.min(c.width + half, x - c.left));
        if (!(Math.abs(at - c.at) < .2) || (at !== c.at && (at === -half || at === c.width + half))) { c.at = at; const px = (at - c.width - half).toFixed(1); c.el.style.maskPosition = this.rtl ? `right ${px}px top 0` : `${px}px 0`; }
        const up = lift && t >= c.start; if (up !== c.up) { c.up = up; c.el.classList.toggle('ly-up', up); if (up) c.el.style.setProperty('--d', `${Math.round(Math.max(700, Math.min(2400, (c.end - c.start) * 1000)))}ms`); }
        const held = up && t < c.end && c.end - c.start >= HELD && (isCJK(c.text) || c.text.length <= 8); if (held !== c.held) { c.held = held; c.el.classList.toggle('ly-held', held); }
      }
    }
    return t < this.end + .05;
  }
  /** Back to plain text. */
  clear(): void { for (const c of this.cells) { if (c.up) c.el.classList.remove('ly-up'); if (c.held) c.el.classList.remove('ly-held'); c.up = c.held = false; } }
  /** Forget the light, after the line has faded. */
  reset(): void { for (const c of this.cells) { c.at = NaN; c.el.style.maskPosition = ''; } }
  /** Boxes wider than the page may break after all. */
  loosen(width: number): boolean { let any = false; for (const g of this.host.querySelectorAll<HTMLElement>('.ly-glue:not(.ly-loose)')) if (g.offsetWidth > width) { g.classList.add('ly-loose'); any = true; } return any; }
}
