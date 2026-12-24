import { useEffect, useState, type ReactNode } from 'react';
import { Button, IconButton, Slider, Switch, cx } from '../ui/index.tsx';
import { effect } from '../ambience/index.ts';
import { bounds, dayNow, dayOf, place, useRev, type FocusSpan } from '../days/index.tsx';
import { minutes, mmss } from '../lib/format.ts';
import { go, nav } from '../app/nav.ts';
import { startLine } from '../plan/state.ts';
import { onward } from '../rooms/brew/state.ts';
import { CHOICE, breakLength } from './machine.ts';
import { focus, pauseFocus, resumeFocus, startBreak, stayFocus, stopFocus, useReading } from './clock.ts';
import { Dial } from './Dial.tsx';
import { NoteField } from './Note.tsx';
import './focus.css';

export function FocusPanel() {
  const [prefs, setPrefs] = useState(false);
  return (
    <section className="fp" aria-label="专注">
      <header>{prefs && <IconButton icon="back" size={18} label="回到计时" onClick={() => setPrefs(false)} />}<h2>{prefs ? '休息时长和铃声' : '专注'}</h2><IconButton icon="close" size={18} label="收起" onClick={() => nav.set({ panel: null })} /></header>
      <div className="fp-body scroll">{prefs ? <Prefs /> : <Timer onPrefs={() => setPrefs(true)} />}</div>
      <Today />
    </section>
  );
}

/** At the desk the flip clock tells the time and the slip beside it starts and ends: there the dial only sets how long, and while the clock runs its needle goes without figures. */
function Timer({ onPrefs }: { onPrefs: () => void }) {
  const desk = nav.use((n) => n.view === 'desk');
  const s = focus.use((f) => ({ mode: f.mode, paused: f.pausedAt != null, rangAt: f.rangAt, stay: f.stay, autoBreak: f.autoBreak, round: f.round, every: f.every, breakMin: f.breakMin, longMin: f.longMin, fresh: !f.endedAt && f.mode === 'idle', length: f.length, countUp: f.countUp, focusMin: f.focusMin })), r = useReading();
  const over = s.mode === 'focus' && s.rangAt != null, waiting = over && s.autoBreak && !s.stay && !s.paused;
  // The round about to end counts too, so the button already says how long the coming break is.
  const earned = s.mode === 'focus' && (s.length == null ? r.elapsed >= 900 : r.elapsed >= s.length) ? 1 : 0, next = breakLength(s.round + earned, s);
  const caption = s.paused ? '停在这里' : s.mode === 'break' ? '休息' : waiting ? `${Math.max(0, Math.ceil((s.rangAt! + CHOICE - Date.now()) / 1000))} 秒后休息` : over ? '到点了，还在走' : s.mode === 'idle' ? (s.fresh ? '拖动唱针定时间' : s.countUp ? '正着数' : '') : '';
  const pauseWord = <>休息一下<em>{minutes(next.minutes)}</em></>;
  return (
    <>
      <Dial caption={caption} bare={desk && s.mode !== 'idle'} />
      {!desk && <><NoteField id="fp-offers" rows={4} forget />
      <div className="fp-keys">
        {s.mode === 'idle' && <><Button kind="main" onClick={startLine}>开始</Button><Button kind="quiet" onClick={() => startBreak()}>{pauseWord}</Button></>}
        {s.mode === 'focus' && (s.paused ? <Button kind="main" onClick={resumeFocus}>继续</Button> : over ? <Button kind="main" onClick={() => startBreak()}>{pauseWord}</Button> : <Button onClick={pauseFocus}>暂停</Button>)}
        {s.mode === 'focus' && !s.paused && !over && s.length == null && <Button kind="quiet" onClick={() => startBreak()}>休息一下</Button>}
        {waiting && <Button kind="quiet" onClick={stayFocus}>再做一会儿</Button>}
        {s.mode === 'focus' && over && !waiting && !s.paused && <Button kind="quiet" onClick={pauseFocus}>暂停</Button>}
        {s.mode === 'focus' && <Button kind="quiet" onClick={stopFocus}>结束</Button>}
        {s.mode === 'break' && <><Button kind="main" onClick={onward().run}>{onward().text}</Button><Button kind="quiet" onClick={stopFocus}>歇够了</Button></>}
      </div></>}
      <div className={cx('fp-more', s.mode !== 'idle' && !desk && 'off')}><Button kind="quiet" onClick={onPrefs}>休息时长和铃声</Button></div>
    </>
  );
}

/** Minus and plus walk along the lengths people really use. */
function Stepper({ label, value, steps, text, onChange }: { label: string; value: number; steps: number[]; text: string; onChange: (v: number) => void }) {
  const less = steps.filter((x) => x < value).at(-1), more = steps.find((x) => x > value);
  return <div className="fp-step"><IconButton icon="minus" size={16} label={`${label}：少一点`} tip={false} disabled={less == null} onClick={() => less != null && onChange(less)} /><span className="num">{text}</span><IconButton icon="plus" size={16} label={`${label}：多一点`} tip={false} disabled={more == null} onClick={() => more != null && onChange(more)} /></div>;
}
const Row = ({ name, children }: { name: string; children: ReactNode }) => <div className="fp-row"><span>{name}</span>{children}</div>;
function Prefs() {
  const s = focus.use((f) => ({ breakMin: f.breakMin, longMin: f.longMin, every: f.every, autoBreak: f.autoBreak, countUp: f.countUp, chime: f.chime }));
  const ring = (v: number) => { if (v > 0) effect('chime', v); };
  return (
    <div className="fp-prefs">
      <Row name="每次休息"><Stepper label="每次休息" value={s.breakMin} steps={[1, 2, 3, 4, 5, 8, 10, 15, 20, 30]} text={`${s.breakMin} 分钟`} onChange={(breakMin) => focus.set({ breakMin })} /></Row>
      <Row name="几段之后长休"><Stepper label="几段之后长休" value={s.every} steps={[0, 2, 3, 4, 5, 6, 8]} text={s.every ? `${s.every} 段` : '从不'} onChange={(every) => focus.set({ every })} /></Row>
      {s.every > 0 && <Row name="长休"><Stepper label="长休" value={s.longMin} steps={[5, 10, 15, 20, 25, 30, 45, 60, 90]} text={`${s.longMin} 分钟`} onChange={(longMin) => focus.set({ longMin })} /></Row>}
      <Row name="到点半分钟后自动休息"><Switch label="到点半分钟后自动休息" on={s.autoBreak} onChange={(autoBreak) => focus.set({ autoBreak })} /></Row>
      <Row name="不定时长，正着数"><Switch label="不定时长，正着数" on={s.countUp} onChange={(countUp) => focus.set({ countUp })} /></Row>
      <Row name="到点的铃"><Slider always label="到点的铃" value={s.chime} step={.1} text={(v) => (v < .02 ? '不响' : v < .35 ? '很轻' : v < .75 ? '刚好' : '响亮')} onInput={(chime) => focus.set({ chime })} onChange={ring} /><IconButton icon="bell" size={18} label={s.chime ? '听一下' : '不响'} disabled={!s.chime} onClick={() => ring(s.chime)} /></Row>
    </div>
  );
}

const clock = (t: number) => { const d = new Date(t); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
/** Today unrolled: one groove from four to four, with every session cut in gold. */
function Today() {
  useRev(); const r = useReading(), running = focus.use((f) => f.mode === 'focus'), [over, setOver] = useState<FocusSpan | null>(null), [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) setNow(Date.now()); }, 30_000); return () => clearInterval(t); }, []);
  const at = running ? Date.now() : Math.max(now, Date.now() - 30_000), key = dayOf(at), day = dayNow(at), sum = day.focus.reduce((n, f) => n + f.sec, 0), [start] = bounds(key), pos = (t: number) => Math.max(0, Math.min(1, place(key, t))) * 100;
  const shown = over && day.focus.find((f) => f.at === over.at);
  return (
    <footer className="fp-today" onClick={() => go('journal', { tab: key })} role="button" tabIndex={0} aria-label={`今天专注 ${minutes(sum / 60)}，打开今天的唱片`} onKeyDown={(e) => { if (e.key === 'Enter') go('journal', { tab: key }); }}>
      <p><span className="clip">{shown ? `${clock(shown.at)}　${shown.note || '专注'}` : '今天'}</span><b className="num">{shown ? minutes(shown.sec / 60) : sum >= 60 ? minutes(sum / 60) : running ? mmss(r.elapsed) : ''}</b></p>
      <div className="fp-strip" onPointerLeave={() => setOver(null)}>
        <s style={{ width: `${pos(at)}%` }} />
        {day.focus.flatMap((f) => (f.parts ?? [[f.at, f.sec] as [number, number]]).map(([a, sec]) => <i key={`${f.at} ${a}`} className={cx(shown === f && 'on')} style={{ left: `${pos(a)}%`, width: `${Math.max(.5, pos(a + sec * 1000) - pos(a))}%` }} onPointerEnter={() => setOver(f)} />))}
        <u style={{ left: `${pos(at)}%` }} />
      </div>
      <ol aria-hidden="true">{[0, 6, 12, 18, 24].map((h) => <li key={h} className="num" style={{ left: `${pos(new Date(start).setHours(4 + h))}%` }}>{(4 + h) % 24}</li>)}</ol>
    </footer>
  );
}
