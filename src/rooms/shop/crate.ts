// The painted sleeves in the first crate, back to front. They are the pages of the wall: whoever goes through them with the pointer goes through the records. No React, no page.

/** Upper edge, left and right end of each painted sleeve, in picture pixels, measured in both styles. The next one begins where this one stops. */
const INK = [[746, 88, 369], [752, 83, 369], [760, 76, 366], [765.5, 77, 363], [774, 67, 364], [780, 66, 361], [792, 59, 358], [799, 51, 356], [806.5, 44, 352]] as const;
const SOFT = [[746, 88, 369], [752, 83, 369], [760, 77, 366], [765, 77, 363], [774, 69, 364], [779, 62, 361], [794, 60, 359], [800, 52, 356], [808, 44, 352]] as const;
/** Where the front board of the crate begins. */
export const BOARD = 843;
/** What lies under the pointer while the crate is gone through. */
export const AREA = { x: 40, y: 742, w: 332, h: BOARD - 742 } as const;

export interface Leaf { /** 0 is the last sleeve, far at the back. */ n: number; x: number; y: number; w: number; h: number }
export function leaves(style: string): Leaf[] { const a = style === 'soft' ? SOFT : INK; return a.map(([y, l, r], n) => ({ n, x: l, y, w: r - l, h: (a[n + 1]?.[0] ?? BOARD) - y })); }

/** The first page stands in front. Each sleeve holds a few pages, and moving along it goes from one to the next. */
export function under(x: number, y: number, pages: number, style: string): { leaf: Leaf; page: number } {
  const all = leaves(style); let n = all.length - 1; while (n > 0 && all[n].y > y) n--;
  const leaf = all[n], deep = all.length - 1 - n, a = (deep * pages) / all.length, b = ((deep + 1) * pages) / all.length, along = Math.max(0, Math.min(.999, (x - leaf.x) / leaf.w));
  return { leaf, page: Math.min(pages - 1, Math.floor(a + (b - a) * along)) };
}
