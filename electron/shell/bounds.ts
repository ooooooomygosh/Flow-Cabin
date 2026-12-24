// Where a window may stand. Pure: monitors come and go, windows must stay reachable.
export interface Rect { x: number; y: number; width: number; height: number }
export interface Limits { width: number; height: number; minWidth: number; minHeight: number; maxWidth?: number; maxHeight?: number }

/** How far a window may hang over the edges of a screen: at the sides and above in parts of its own size, below in pixels. */
export interface Hang { side: number; top: number; bottom: number }

const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(n, b));
const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
const isRect = (r: unknown): r is Rect => !!r && typeof r === 'object' && ['x', 'y', 'width', 'height'].every((k) => Number.isFinite((r as Record<string, unknown>)[k]));

/**
 * Fits saved bounds onto the monitors there are now. `areas` are work areas, the main one first.
 * Without usable bounds the window goes to the middle of the main monitor, or to `corner`. Nothing hangs over an edge unless `h` says so.
 */
export function fit(saved: unknown, areas: Rect[], l: Limits, corner?: { right: number; bottom: number }, h: Hang = { side: 0, top: 0, bottom: 0 }): Rect {
  const main = areas[0] ?? { x: 0, y: 0, width: 1440, height: 900 };
  const best = isRect(saved) ? [...areas].sort((a, b) => overlap(saved, b) - overlap(saved, a))[0] : undefined;
  // A strip at the edge is not enough to take hold of a window.
  const seen = best && isRect(saved) && overlap(saved, best) >= Math.min(saved.width * saved.height * .2, 120 * 60), area = seen ? best : main;
  const width = Math.round(clamp(isRect(saved) ? saved.width : l.width, Math.min(l.minWidth, area.width), Math.min(l.maxWidth ?? Infinity, area.width)));
  const height = Math.round(clamp(isRect(saved) ? saved.height : l.height, Math.min(l.minHeight, area.height), Math.min(l.maxHeight ?? Infinity, area.height)));
  const at = seen && isRect(saved) ? { x: saved.x, y: saved.y } : corner ? { x: area.x + area.width - width - corner.right, y: area.y + area.height - height - corner.bottom } : { x: area.x + (area.width - width) / 2, y: area.y + (area.height - height) / 2 };
  return { x: Math.round(clamp(at.x, area.x - width * h.side, area.x + area.width - width * (1 - h.side))), y: Math.round(clamp(at.y, area.y - height * h.top, area.y + area.height - height + h.bottom)), width, height };
}
