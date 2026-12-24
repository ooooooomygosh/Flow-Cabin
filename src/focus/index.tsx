// The timer. Counts from the system clock, never from frames. Started, held and ended in one place: the row over the song.
export { focus, sayer, initFocus, reading, useReading, startFocus, startBreak, pauseFocus, resumeFocus, stopFocus, stayFocus, liveSpan, type FocusState } from './clock.ts';
