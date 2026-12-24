// The painted record as a circle seen from the side: angles on it, and the gold line in its rim. Pure. Picture pixels.
/** Middle and half axes of the record, and the ellipse of the gold line just inside its edge. Angles run clockwise from the right, as the record turns.
 *  Between `from + span` and `from` the tone arm crosses the rim, at rest as well as in the last groove (needle.ts), so the line leaves that piece out. */
const TAU = Math.PI * 2, deg = Math.PI / 180;
export const RECORD = { x: 833, y: 602, rx: 148, ry: 33, from: 27 * deg, span: 282 * deg } as const;
const LINE = { x: 833, y: 602, rx: 143.5, ry: 31.4 } as const;
/** From this share of the radius on, the hand has the gold line itself. */
export const ON_RIM = .84;

const angle = ([x, y]: readonly [number, number]) => Math.atan2((y - RECORD.y) / RECORD.ry, (x - RECORD.x) / RECORD.rx);
/** Turn between two places of the hand, −π…π. Close to the middle the hand cannot turn anything. */
export function turned(a: readonly [number, number], b: readonly [number, number]): number {
  const r = (p: readonly [number, number]) => Math.hypot((p[0] - RECORD.x) / RECORD.rx, (p[1] - RECORD.y) / RECORD.ry); if (r(a) < .16 || r(b) < .16) return 0;
  const d = angle(b) - angle(a); return d - TAU * Math.round(d / TAU);
}
/** Which part of the song lies at this place of the rim. Under the tone arm it is the nearer end. */
export function share(p: readonly [number, number]): number {
  const a = (((angle(p) - RECORD.from) % TAU) + TAU) % TAU; return a <= RECORD.span ? a / RECORD.span : a - RECORD.span < (TAU - RECORD.span) / 2 ? 1 : 0;
}
/** A place on the gold line, and the direction away from the record there. */
export function onArc(f: number): [x: number, y: number, ox: number, oy: number] {
  const a = RECORD.from + RECORD.span * f, c = Math.cos(a), s = Math.sin(a); return [LINE.x + LINE.rx * c, LINE.y + LINE.ry * s, c, s];
}
export function arc(a: number, b: number): string {
  if (b - a < 1e-4) return ''; const [x, y] = onArc(a), [u, v] = onArc(b); return `M${x.toFixed(2)} ${y.toFixed(2)}A${LINE.rx} ${LINE.ry} 0 ${(b - a) * RECORD.span > Math.PI ? 1 : 0} 1 ${u.toFixed(2)} ${v.toFixed(2)}`;
}
