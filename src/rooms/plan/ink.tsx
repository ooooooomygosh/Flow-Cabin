// Marks drawn with a pen. Each is one or two strokes, none of them quite straight.
import { cx } from '../../ui/index.tsx';
import './ink.css';

/** The box one ticks: the tick is drawn when it is `on`, and leaves the box at the top as a quick hand does. */
export const Box = () => (
  <svg viewBox="-2 -5 32 32" width="32" height="32" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path className="edge" strokeWidth="1.7" d="M2.6 2.4C8.4 1.7 15.6 2.3 21.6 1.9C22.3 8 21.5 14.6 22 21.4C15.8 22.2 9 21.3 2.7 21.9C1.9 15.4 3 8.8 2.2 1.6" />
    <path className="tick" pathLength="1" strokeWidth="2.7" d="M6.4 11.4C8.6 13 10.2 15 11.6 17.4C14.6 9.8 19.4 2.6 26.4-2.6" />
  </svg>
);
const RINGS = ['M9.6 1.7C4.9 1.5 1.6 4.8 1.7 9.1C1.8 13.5 5 16.5 9.2 16.3C13.5 16.2 16.5 13 16.3 8.8C16.1 4.6 13 1.6 8.6 1.9', 'M8.2 1.8C4 2.1 1.4 5.4 1.8 9.6C2.1 13.8 5.4 16.6 9.6 16.2C13.7 15.9 16.6 12.6 16.2 8.4C15.9 4.6 12.9 1.8 9 1.6', 'M10.4 1.9C6 1 2.2 3.9 1.8 8.2C1.4 12.4 4.3 16 8.6 16.3C12.8 16.6 16.2 13.6 16.4 9.4C16.5 5.4 13.8 2.2 9.8 1.7'];
/** One round of focus. `fill` 0…1 is how much of it is done. `fresh`: it has just been done, and the pen fills it. */
export const Round = ({ n, fill, faint, fresh }: { n: number; fill: number; faint?: boolean; fresh?: boolean }) => (
  <svg className={cx('pl-round', faint && 'faint')} viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">
    {fresh ? <path className="hatch" pathLength="1" fill="none" strokeWidth="3.3" strokeLinecap="round" strokeLinejoin="round" d="M6.9 5.5L11.3 5.2L5.3 8.1L12.9 7.7L5.1 10.5L12.8 10.2L6.5 12.9L11.5 12.6" /> : <circle cx="9" cy="9" r="5.6" fill="currentColor" style={{ transform: `scale(${Math.sqrt(fill)})` }} />}<path d={RINGS[n % 3]} fill="none" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);
/** The rounds of a thing beside its title, small. More than `most` are a number. */
export const Dots = ({ did, want = 0, fresh, most = 5 }: { did: number; want?: number; fresh?: boolean; most?: number }) => {
  const all = Math.max(did, want); if (!all) return null; const say = want ? `要 ${want} 段，做了 ${did} 段` : `做了 ${did} 段`;
  return all > most ? <span className="pl-dots num" aria-label={say}>{want ? `${did}/${want}` : `${did} 段`}</span> : <span className="pl-dots" role="img" aria-label={say}>{Array.from({ length: all }, (_, n) => <Round key={n} n={n} fill={n < did ? 1 : 0} fresh={fresh && n === did - 1} />)}</span>;
};
/** Today, ringed on the calendar. */
export const Ringed = () => <svg className="pl-ring" viewBox="0 0 54 46" width="54" height="46" fill="none" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><path pathLength="1" d="M36.4 5.2C24 .9 8.2 5.2 4.6 17.2C.8 30.2 13.2 42.6 28 42.2C41.6 41.8 51.2 32.6 49.8 20.8C48.4 9.2 35 2.4 20.8 6.6" /></svg>;
export const Turn = ({ back }: { back?: boolean }) => <svg viewBox="0 0 14 24" width="14" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={back ? 'M10.4 4.4C7.6 6.8 5 9.4 3.2 12.2C5.2 14.8 7.8 17.4 10.6 19.6' : 'M3.6 4.4C6.4 6.8 9 9.4 10.8 12.2C8.8 14.8 6.2 17.4 3.4 19.6'} /></svg>;
/** A quick line under what one means. */
export const Under = () => <svg className="pl-under" viewBox="0 0 200 9" preserveAspectRatio="none" fill="none" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path pathLength="1" vectorEffect="non-scaling-stroke" d="M2 5.4C40 2.6 84 3 120 3.8S176 5 198 2.8" /></svg>;
