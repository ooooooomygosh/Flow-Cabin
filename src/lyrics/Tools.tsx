// How the words are shown and when: written on a slip of paper. The slip itself belongs to the room.
import { useEffect, useRef, type ReactNode } from 'react';
import { cx } from '../ui/index.tsx';
import { OFFSET_MAX, findLyrics, lyrics, nudgeLyrics, setOffset } from './state.ts';
import './lyrics.css';

const SIZES = [.7, .8, .9, 1, 1.15, 1.3, 1.5, 1.75];
const step = (v: number, d: 1 | -1) => (d > 0 ? SIZES.find((x) => x > v + .01) : SIZES.findLast((x) => x < v - .01));

export function LyricsTools() {
  const s = lyrics.use((l) => ({ status: l.status, data: l.data, offset: l.offset, size: l.size, font: l.font, translation: l.translation, roman: l.roman }));
  const lines = s.status === 'ok' ? s.data?.lines : undefined, timed = !!lines && s.data!.kind !== 'plain', smaller = step(s.size, -1), larger = step(s.size, 1), off = s.offset, tr = lines?.some((l) => l.translation), ro = lines?.some((l) => l.roman);
  return (
    <div className="ly-tools">
      {lines && <>
        <Row name="大小"><Say label="字小一点" disabled={!smaller} onPress={() => smaller && lyrics.set({ size: smaller })}>小一点</Say><Say label="字大一点" disabled={!larger} onPress={() => larger && lyrics.set({ size: larger })}>大一点</Say></Row>
        <Row name="字体"><Say on={s.font === 'serif'} onPress={() => lyrics.set({ font: 'serif' })}><span style={{ fontFamily: 'var(--serif)', fontWeight: 700 }}>宋体</span></Say><Say on={s.font === 'sans'} onPress={() => lyrics.set({ font: 'sans' })}>黑体</Say></Row>
        {(tr || ro) && <Row name="附上">{tr && <Say on={s.translation} onPress={() => lyrics.set({ translation: !s.translation })}>翻译</Say>}{ro && <Say on={s.roman} onPress={() => lyrics.set({ roman: !s.roman })}>读音</Say>}</Row>}
        {timed && <Row name="快慢"><Say label="歌词晚一点" repeat disabled={off <= -OFFSET_MAX} onPress={() => nudgeLyrics(-.1)}>晚一点</Say><Say label="歌词早一点" repeat disabled={off >= OFFSET_MAX} onPress={() => nudgeLyrics(.1)}>早一点</Say>
          <button type="button" className="say num ly-off" disabled={!off} onClick={() => setOffset(0)} aria-label="归零">{off ? `${off > 0 ? '早' : '晚'} ${Math.abs(off).toFixed(1)} 秒` : '正好'}</button></Row>}
      </>}
      <footer><button type="button" className="say" onClick={findLyrics}>{lines ? '换一份歌词' : '找找歌词'}</button>{lines && s.data!.from && <span className="clip">{s.data!.from}</span>}</footer>
    </div>
  );
}
const Row = ({ name, children }: { name: string; children: ReactNode }) => <div role="group" aria-label={name}><b>{name}</b>{children}</div>;

/** A word that does something. Holding it down repeats when `repeat` is set. */
function Say({ label, on, onPress, disabled, repeat, children }: { label?: string; on?: boolean; onPress: () => void; disabled?: boolean; repeat?: boolean; children: ReactNode }) {
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined), held = useRef<ReturnType<typeof setInterval>>(undefined), many = useRef(false), act = useRef(onPress); act.current = onPress;
  const release = () => { clearTimeout(wait.current); clearInterval(held.current); }; useEffect(() => release, []); useEffect(() => { if (disabled) release(); }, [disabled]);
  return <button type="button" className={cx('say', on && 'on')} aria-label={label} aria-pressed={on} disabled={disabled} onClick={() => { if (many.current) many.current = false; else onPress(); }}
    onPointerDown={(e) => { many.current = false; if (repeat && !e.button) wait.current = setTimeout(() => { many.current = true; held.current = setInterval(() => act.current(), 90); }, 420); }} onPointerUp={release} onPointerCancel={release} onPointerLeave={release}>{children}</button>;
}
