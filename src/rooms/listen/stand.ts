// The words and the small letters on the wall, in window pixels, so letters are always sharp. They are laid for the place where the picture comes to rest.
// While it moves they are carried along, as long as they are going to stand there as they stand now. When a panel or another window leaves them another size or other lines,
// they go away with their wall and come back written anew: nothing changes its size before one's eyes, and no word lies over the curtain or her.
import { sideNow } from '../../app/nav.ts';
import { ANCHOR } from '../../lyrics/stage.ts';
import { area } from '../../scene/area.ts';
import type { Camera } from '../../scene/camera.ts';
import { mapNow, onMap, theStage } from '../../scene/look.ts';
import { HEAD, belowOf, besideSleeve, close, curtainOf, heightOf, holds, leftOf, lineOf, measure, restsAt, sizeAt, viewOf, type View } from './place.ts';

/** How high the small letters may stand, how long the picture has to lie still, and how much a letter may grow at once without being seen to. The words have gone before REST is over (`aside`, listen.css). */
const LABEL = 240, REST = 150, STEP = .01;

function hang(el: HTMLElement, v: View, x: number, y: number, s: number): void { // inside .pins, which already carries v
  const px = devicePixelRatio; if (Math.abs(s - 1) < 1e-4) { x = Math.round(x * px) / px; y = Math.round(y * px) / px; s = 1; } el.style.transform = `translate(${(x - v.ox) / v.k}px, ${(y - v.oy) / v.k}px) scale(${s / v.k})`;
}
/** The window, and what is open in it. */
const around = (): string => `${innerWidth} ${innerHeight} ${sideNow()}`;
/** Where the picture is going, or where it is when nobody knows better. */
function goal(): View {
  const v = mapNow(), st = theStage() as Camera | null, to = st?.scene === 'listen' ? st.rests() : null; return st && to ? restsAt(area(innerWidth, innerHeight, sideNow(), 'listen'), to, v.k / viewOf(st.part()).k) : v;
}

export function stand(w: HTMLElement, l: HTMLElement): () => void {
  let at = mapNow(), x = 0, a = 0, size = 1, em = 0, free = 0, laid = '', room = '', since = 0, aside = false, asked: [em: number, other: boolean] | null = null, timer: ReturnType<typeof setTimeout> | undefined; // as they were laid
  let last = { v: at, left: 0, s: 1 }; // as they were carried along
  /** Whether a line, or the name of the song, would break elsewhere in a row of `to` em. */
  const breaks = (to: number): boolean => {
    if (to === em) return false; if (asked?.[0] === to) return asked[1]; const rows = () => Array.from(w.querySelectorAll<HTMLElement>('.ly-live, .ly-still > div'), (e) => e.offsetHeight).join(), was = w.style.cssText, old = rows();
    w.style.width = `${x + to * size}px`; w.style.setProperty('--ly-right', '0px'); const other = w.querySelector('.ly-plain') != null || rows() !== old; w.style.cssText = was; asked = [to, other]; return other;
  };
  const put = () => {
    const v = mapNow(), to = goal(), now = performance.now(), here = around(), next = sizeAt(to) / to.k, by = besideSleeve(v), g = v.k / last.v.k; if (here !== room) { room = here; since = now; }
    if (!aside && (Math.abs(next * last.v.k / (last.s * size) - 1) > STEP || breaks(measure(to)))) { aside = true; since = now; w.classList.add('aside'); }
    if (!aside) last = { v, left: leftOf(v), s: next * v.k / size }; const s = aside ? last.s * g : last.s; hang(w, v, (aside ? v.ox + (last.left - last.v.ox) * g : last.left) - x * s, lineOf(v, HEAD, ANCHOR) - a * s, s);
    // The sleeve may slide under the small letters: they step aside with the wall until there is room for them again.
    const q = v.k / at.k, off = by.w < free * q - 6; hang(l, v, off ? v.ox + (x - at.ox) * q : leftOf(v), by.y - LABEL * q, q); l.classList.toggle('off', off);
    clearTimeout(timer); const soon = close(v, to) && (aside || laid !== room); timer = setTimeout(() => lay(soon ? goal() : mapNow()), soon ? Math.max(0, since + REST - now) : REST);
  };
  const lay = (v: View) => {
    const h = Math.round(heightOf(v, HEAD)), wide = Math.round(curtainOf(v)), below = belowOf(v); at = v; size = sizeAt(v); em = measure(v); free = besideSleeve(v).w; x = Math.round(leftOf(v)); a = h * ANCHOR; asked = null; aside = false; laid = room = around();
    w.style.cssText = `width: ${wide}px; height: ${h}px; --ly-size: ${size.toFixed(2)}px; --ly-left: ${x}px; --ly-right: ${Math.max(0, wide - x - Math.round(em * size))}px; --ly-below: ${Math.round(below.by)}px; --ly-turn: ${Math.round(below.turn)}px`; w.classList.toggle('none', !holds(v)); w.classList.remove('aside');
    l.style.cssText = `width: ${Math.round(free)}px; height: ${LABEL}px; --t: ${Math.max(16, 23 * v.k).toFixed(1)}px; --u: ${Math.max(13, 16.5 * v.k).toFixed(1)}px`; l.classList.toggle('none', free < 76); last = { v, left: leftOf(v), s: 1 }; put();
  };
  lay(mapNow()); const off = onMap(put); return () => { off(); clearTimeout(timer); };
}
