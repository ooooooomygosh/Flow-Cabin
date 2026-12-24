// Colours of the sky through the day as a small print shows them, and where sun and moon stand.
type Rgb = [number, number, number];
const hex = (n: number): Rgb => [n >> 16, (n >> 8) & 255, n & 255];
/** hour, high sky, middle, near the horizon */
const KEYS: [number, number, number, number][] = [
  [0, 0x0b1130, 0x1b2a5c, 0x3b4a86], [4.2, 0x0f1738, 0x232f66, 0x4a5490], [5.4, 0x24346e, 0x6d74b4, 0xf0a9a0], [7.5, 0x5b9fdc, 0xa6d2ee, 0xfde3c4], [13, 0x2f7fd6, 0x6fb8ee, 0xc6e8f6],
  [16.4, 0x4f8fd2, 0xa9c8e4, 0xffe0a8], [18.3, 0x3a4a9c, 0xe8787c, 0xffc068], [19.8, 0x141c4c, 0x4a4488, 0xb06a90], [21.5, 0x0b1130, 0x1b2a5c, 0x3b4a86], [24, 0x0b1130, 0x1b2a5c, 0x3b4a86],
];
export interface Sky { high: string; mid: string; low: string; night: number }
/** Printed on paper: every tone is pulled a little towards the sheet. */
const SHEET: Rgb = [240, 229, 208], SOFT = .13;
export function skyAt(h: number): Sky {
  const x = Math.max(0, Math.min(24, h)); let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] <= x) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = (x - a[0]) / (b[0] - a[0]);
  const mix = (k: 1 | 2 | 3) => { const p = hex(a[k]), q = hex(b[k]); return `rgb(${p.map((v, c) => Math.round((v + (q[c] - v) * t) * (1 - SOFT) + SHEET[c] * SOFT)).join(' ')})`; };
  return { high: mix(1), mid: mix(2), low: mix(3), night: x < 5 || x > 20 ? 1 : 0 };
}

/** The sun is up from 5 to 19, like the light in the room. Which body is up and how high, 0 on the horizon … 1 overhead. */
export function body(h: number): { sun: boolean; up: number } {
  const sun = h >= 5 && h < 19, t = sun ? (h - 5) / 14 : ((h + 5) % 24) / 10; return { sun, up: Math.sin(Math.PI * t) };
}
export const clock = (h: number) => { const m = Math.round(h * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
