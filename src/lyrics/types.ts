// Shapes shared by the parser, the clock and the views. Times are seconds.

export interface LyricWord { text: string; start: number; end: number }
export interface LyricLine {
  start: number; end: number; text: string;
  /** Present when the source times every word. */
  words?: LyricWord[];
  translation?: string; roman?: string;
  /** Second singer: aligned to the other side. */
  other?: boolean;
  /** Backing vocals drawn small under the line. */
  backing?: { text: string; words?: LyricWord[] };
}
export interface Lyrics {
  kind: 'word' | 'line' | 'plain'; lines: LyricLine[]; from: string;
  /** Writers and players, taken out of the lines and shown after the last one. */
  credits?: string[];
}
