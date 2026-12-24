// Lyrics: finding, parsing, following and drawing them.
export type { LyricLine, LyricWord, Lyrics } from './types.ts';
export { chooseLyrics, findLyrics, initLyrics, lyrics, nudgeLyrics, picking, reloadLyrics, resetLyrics, type LyricsState } from './state.ts';
/** The line being sung right now, null in a gap or before the first line. The hook re-renders only when the line changes. */
export { useActive as useActiveLine, watchLine } from './clock.ts';
/** While the record is turned by hand the words show the place it stands at. null lets go. */
export { holdLyrics } from './clock.ts';
/** For a window of its own, which has no player: where its time comes from, and the parts of the view without the name of the song. */
export { hearFrom, lyricTime, onClock, running, type Source } from './clock.ts';
export { Flow, Plain } from './View.tsx';
export { Fill, putText } from './fill.ts';
/** The large scrolling view. Fills its parent, which gives it size, margins and colours (lyrics.css). */
export { LyricsView } from './View.tsx';
/** One quiet line at the foot of the other rooms, with word fill when available. */
export { Subtitle } from './Subtitle.tsx';
/** One line with the light in it, for a place that has none of its own. */
export { Sung } from './Sung.tsx';
/** Size, font, translation, offset, another version: the words for a slip of paper. */
export { LyricsTools } from './Tools.tsx';
/** Another version of the words: what lies on the slip while `picking` is open. */
export { LyricPicker } from './Picker.tsx';

/** Development only: put made-up lyrics on the page. See dev.ts. */
export const demo = import.meta.env.DEV ? async (...a: Parameters<typeof import('./dev.ts').demo>) => (await import('./dev.ts')).demo(...a) : undefined;
export const demoSearch = import.meta.env.DEV ? async (...a: Parameters<typeof import('./dev.ts').demoSearch>) => (await import('./dev.ts')).demoSearch(...a) : undefined;
