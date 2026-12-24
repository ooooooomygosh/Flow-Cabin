// The cabinet on a photo of the attic: labels, ajar fronts and the edges of the cards, as they lie when no pointer is there.
import { LABEL, boxOf } from './cabinet.ts';

/** Where the camera stands in front of a drawer, as `clip-path` in days.css. */
const CUT: Record<number, [number, number][]> = { 20: [[-30, -40], [140, -40], [140, 120], [92, 120], [92, 69], [27, 69], [27, 77], [-30, 77]], 19: [[-30, -40], [130, -40], [130, 77], [78, 77], [78, 120], [-30, 120]] };
/** `g` stands in pixels of the painting. What is drawn comes from the elements themselves, so the light is the one on screen. */
export function snapCabinet(g: CanvasRenderingContext2D, group: HTMLElement | null): void {
  if (!group?.classList.contains('lit')) return; const all = [...group.querySelectorAll<HTMLElement>('.at-drawer')], here = (e: HTMLElement) => e.classList.contains('here'), k = g.getTransform().a;
  for (const e of [...all.filter((x) => !here(x)), ...all.filter(here)]) {
    const no = Number(e.querySelector<HTMLElement>('[data-no]')?.dataset.no), wood = e.querySelector<HTMLCanvasElement>('.wood'), paper = e.querySelector<HTMLCanvasElement>('s canvas'), name = e.querySelector<HTMLElement>('s b'); if (!no || !wood?.width || !paper?.width || !name) continue;
    const [x, y, w, h] = boxOf(no), full = e.classList.contains('full'), of = (v: string) => e.style.getPropertyValue(v), gap = !full ? 0 : here(e) ? 9 : parseFloat(of('--gap')) || 4, near = !full ? 1 : here(e) ? 1.03 : 1.006;
    g.save(); g.translate(x, y); if (CUT[no]) { g.beginPath(); for (const [a, b] of CUT[no]) g.lineTo(a, b); g.closePath(); g.clip(); }
    if (full) {
      g.save(); g.beginPath(); g.rect(1, 1, w - 2, h - 2); g.clip(); g.fillStyle = '#0d0705'; g.fillRect(0, 0, w, h); g.translate(parseFloat(of('--lies')) || 0, 0); g.fillStyle = of('--sheet') || '#f3e8d2'; g.fillRect(7, 1.2, w - 14, 60);
      const im = e.querySelector('img'), iw = w - 17.2; if (im?.complete && im.naturalWidth) { g.filter = `brightness(${of('--lit') || 1})`; g.drawImage(im, 8.6, 3.2, iw, iw * im.naturalHeight / im.naturalWidth); g.filter = 'none'; } g.restore();
    }
    g.translate(w / 2, h * .4 + gap); g.scale(near, near); g.translate(-w / 2, -h * .4);
    if (full) { g.save(); g.shadowColor = 'rgba(0, 0, 0, .45)'; g.shadowBlur = 5 * k; g.shadowOffsetY = 3 * k; g.drawImage(wood, 0, 0, w, h); g.restore(); }
    const [lx, ly, lw, lh] = LABEL, s = getComputedStyle(name); g.save(); g.shadowColor = 'rgba(20, 8, 2, .5)'; g.shadowBlur = k; g.shadowOffsetY = k; g.drawImage(paper, lx, ly, lw, lh); g.restore();
    g.font = `700 18px ${s.fontFamily}`; g.fillStyle = s.color; g.textAlign = 'center'; g.textBaseline = 'middle'; [...(name.textContent ?? '')].forEach((c, i, t) => g.fillText(c, lx + lw / 2, ly + lh / 2 + .5 + (i - (t.length - 1) / 2) * 19)); g.restore();
  }
}
