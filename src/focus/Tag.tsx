// The tag with the time: it hangs from the upper edge wherever one goes while something runs, always at the same spot. In a place it only comes when the glass has left,
// and at the desk not at all, because the clock stands there. While something is held the glass stays, and says so itself. A click leads back to where one sat.
import { useEffect, useState } from 'react';
import { been, go, isPlace, nav, seen } from '../app/nav.ts';
import { NAMES } from '../app/places.ts';
import { mmss } from '../lib/format.ts';
import { cx } from '../ui/index.tsx';
import { pane } from '../scene/look.ts';
import { focus, useReading } from './clock.ts';
import { waits } from './machine.ts';
import { told } from './told.ts';
import './focus.css';

export function Tag() {
  const f = focus.use((s) => ({ mode: s.mode, pausedAt: s.pausedAt, rangAt: s.rangAt, stay: s.stay })), r = useReading(), rested = told.use((t) => t.what === 'rested' && !t.seen), view = nav.use((s) => s.view), away = nav.use((s) => s.idle && !s.panel), place = been.use((b) => b.place), here = isPlace(view);
  const rung = waits(f), { still } = pane.use(), text = f.mode === 'idle' ? (rested && !here ? '歇好了' : null) : rung ? '到点了' : f.pausedAt != null ? '停着' : mmss(r.left == null ? r.elapsed : Math.abs(r.left)), on = !!text && (!here || (away && !rung && f.pausedAt == null && (view !== 'desk' || still /* its clock does not go there */)));
  const [last, keep] = useState(text); useEffect(() => { if (text) keep(text); }, [text]); // while it goes up it still says what it said
  return <button type="button" className={cx('time-tag num', on && 'on', !seen(view) && 'ink', f.mode === 'break' && 'rests')} tabIndex={on && !here ? 0 : -1} aria-hidden={!on} aria-label={`${text ?? ''}，回到${NAMES[place]}`} data-tip={`回到${NAMES[place]}`} onClick={() => go(place)}>{text ?? last}</button>;
}
