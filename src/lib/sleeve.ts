// The sleeve of a record that came without a picture: plain cloth, the title, a line, the artist. The same record gets the same one everywhere,
// in the pages (ui.css) and on the desk (drawn here).
const CLOTH = ['#5b3a34', '#2f3f52', '#6b5230', '#4a3a52', '#3b4a50', '#6a4030', '#39343c', '#7a6446'], CREAM = '#f1e7d3';
const SERIF = '"Cabin Serif","Songti SC","SimSun",serif', SANS = '-apple-system,"PingFang SC","Segoe UI Variable","Microsoft YaHei UI",sans-serif';

/** The same numbers as `hash` in src/library/model.ts, whose shelf binds its records in these cloths. */
const hash = (s: string) => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return ((a ^ (a >>> 16)) >>> 0).toString(36) + ((b ^ (b >>> 16)) >>> 0).toString(36); };
/** One of eight plain cloths, always the same one for the same title. */
export const cloth = (title: string): string => CLOTH[parseInt(hash(title).slice(0, 4), 36) % CLOTH.length];

/** Breaks a title into at most `most` lines no wider than `width`. Chinese breaks between any two characters, but no line begins with a comma. */
export function wrap(text: string, width: number, most: number, measure: (s: string) => number): string[] {
  const parts = text.trim().match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}][\p{Pe}\p{Pf}，。、！？；：…·,.!?;:]*|\s+|[^\s\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+/gu) ?? [];
  const lines: string[] = []; let line = '';
  const put = (p: string) => { if (measure((line + p).trimEnd()) <= width) { line += p; return; } if (line.trim()) lines.push(line.trimEnd()); line = p.trimStart(); };
  for (const p of parts) if (measure(p.trim()) <= width) put(p); else for (const c of p) put(c); // one word wider than the sleeve is cut where it ends
  if (line.trim()) lines.push(line.trimEnd());
  if (lines.length <= most) return lines;
  let last = lines[most - 1]; while (last && measure(`${last}…`) > width) last = [...last].slice(0, -1).join('').trimEnd();
  return [...lines.slice(0, most - 1), `${last}…`];
}

export interface Print { title: string; artist?: string }
function sheet(n: number, p: Print): CanvasRenderingContext2D { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d')!; g.fillStyle = cloth(p.title); g.fillRect(0, 0, n, n); g.fillStyle = CREAM; g.textBaseline = 'middle'; return g; }
const fit = (g: CanvasRenderingContext2D, s: string, width: number) => wrap(s, width, 1, (x) => g.measureText(x).width)[0] ?? '';

/** The front of the sleeve, laid out like `.cover .no` in ui.css. */
function front(n: number, p: Print): HTMLCanvasElement {
  const g = sheet(n, p), m = n * .09, w = n - m * 2, size = n * .115;
  g.font = `700 ${size}px ${SERIF}`; wrap(p.title, w, 4, (s) => g.measureText(s).width).forEach((s, i) => g.fillText(s, m, m + size * 1.3 * (i + .5)));
  if (p.artist) { const s = n * .062, y = n - m - s * .65; g.font = `400 ${s}px ${SANS}`; g.globalAlpha = .78; g.fillText(fit(g, p.artist, w), m, y); g.globalAlpha = .3; g.fillRect(m, y - s * .65 - n * .034, w, Math.max(1, n / 380)); }
  return g.canvas;
}
/** The round label in the middle of the record. Only the inner circle of the square is seen. */
function label(n: number, p: Print): HTMLCanvasElement {
  const g = sheet(n, p), x = n / 2; g.textAlign = 'center';
  let size = n * .115, lines: string[] = []; for (;; size *= .88) { g.font = `700 ${size}px ${SERIF}`; lines = wrap(p.title, n * .7, 2, (s) => g.measureText(s).width); if (size < n * .07 || !lines.at(-1)?.endsWith('…')) break; }
  lines.forEach((s, i) => g.fillText(s, x, n * .29 + size * 1.25 * (i - (lines.length - 1) / 2)));
  g.globalAlpha = .4; g.fillRect(n * .28, n * .66, n * .44, Math.max(1, n / 300)); g.globalAlpha = .8; g.font = `400 ${n * .06}px ${SANS}`; g.fillText(fit(g, p.artist ?? '', n * .5), x, n * .74);
  return g.canvas;
}
/** The drawn sleeve and label. Waits for the typeface, so it is never set in a stand-in. */
export async function printed(p: Print): Promise<{ label: HTMLCanvasElement; full: HTMLCanvasElement }> {
  await document.fonts.load(`700 40px "Cabin Serif"`, p.title).catch(() => {});
  return { label: label(512, p), full: front(768, p) };
}
