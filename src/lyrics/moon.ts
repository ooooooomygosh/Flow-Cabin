// The sign of time passing while nobody sings: a small moon that is new when the silence begins and full when the voice comes back. Pure.

/** The bright part of the moon at `p` (0 new, 1 full) as an SVG path around 0 0. */
export function moonPath(p: number, r: number): string {
  const k = Math.cos(Math.max(0, Math.min(1, p)) * Math.PI), rx = Math.abs(k) * r; // the edge of the shadow is half an ellipse
  return `M0 ${-r}A${r} ${r} 0 0 1 0 ${r}A${rx.toFixed(2)} ${r} 0 0 ${k > 0 ? 0 : 1} 0 ${-r}Z`;
}
