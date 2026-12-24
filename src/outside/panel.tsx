// Two slips of paper for the room by the fire: the hour with the weather, and the evenings that were kept.
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Icon, IconButton, cx, openMenu, type MenuItem } from '../ui/index.tsx';
import { ambience } from '../ambience/index.ts';
import { hourNow, scene } from '../scene/state.ts';
import { toast } from '../lib/bus.ts';
import { MOST, isOn, partOfDay, type Mix } from './mixes.ts';
import { orbY, paintDay, paintStamp } from './paint.ts';
import { Scale } from './scale.tsx';
import { body, clock } from './sky.ts';
import { applyMix, dropMix, momentNow, outside, putBack, renameMix, replaceMix, saveMix, setWeather, toggleWeather, type Weather } from './store.ts';

const WIDE = 220, HIGH = 86, AIR: [Weather, string, string][] = [['rain', '雨', '雨有多大'], ['snow', '雪', '雪有多大'], ['wind', '风', '风有多大']];
/** The hour and what falls from the sky. */
export function Sky() {
  const s = scene.use((x) => ({ hour: x.hour, rain: x.rain, snow: x.snow })), wind = ambience.use((a) => a.levels.wind ?? 0), [, tick] = useState(0), h = hourNow(s.hour), now = { rain: s.rain, snow: s.snow, wind };
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 20_000); return () => clearInterval(t); }, []);
  return (
    <div className="sky">
      <DayLine hour={h} real={s.hour == null ? null : hourNow(null)} onChange={(v) => scene.set({ hour: Math.round(Math.max(0, Math.min(23.98, v)) * 12) / 12 })} />
      <p className="when"><time className="num">{clock(h)}</time><span>{partOfDay(h)}</span>{s.hour != null && <button type="button" className="say" onClick={() => scene.set({ hour: null })}>回到现在</button>}</p>
      <div className="air">{AIR.map(([k, name, label]) => <div key={k} className={cx(now[k] > 0 && 'on')}><button type="button" className="say" aria-pressed={now[k] > 0} onClick={() => toggleWeather(k)}>{name}</button><Scale n={13} kind={k} label={label} value={now[k]} onChange={(v) => setWeather(k, v)} /></div>)}</div>
    </div>
  );
}
/** Midnight to midnight as a small print. The sun or the moon is the handle. */
function DayLine({ hour, real, onChange }: { hour: number; real: number | null; onChange: (h: number) => void }) {
  const ref = useRef<HTMLDivElement>(null), art = useRef<HTMLCanvasElement>(null), [drag, setDrag] = useState(false), b = body(hour);
  useEffect(() => paintDay(art.current!, WIDE, HIGH), []);
  const move = (e: PointerEvent) => { const r = ref.current!.getBoundingClientRect(); onChange(((e.clientX - r.left) / r.width) * 24); };
  const key = (e: KeyboardEvent) => { const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? .5 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -.5 : 0; if (!d) return; e.preventDefault(); e.stopPropagation(); onChange((hour + d + 24) % 24); };
  return (
    <div ref={ref} className={cx('day', drag && 'drag')} style={{ width: WIDE, height: HIGH }} role="slider" tabIndex={0} aria-label="一天里的时间" aria-valuemin={0} aria-valuemax={24} aria-valuenow={Math.round(hour * 100) / 100} aria-valuetext={clock(hour)} onKeyDown={key}
      onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); setDrag(true); move(e); }} onPointerMove={(e) => { if (drag) move(e); }} onPointerUp={() => setDrag(false)} onPointerCancel={() => setDrag(false)}>
      <canvas ref={art} aria-hidden="true" />
      {real != null && <i className="real" style={{ transform: `translateX(${real / 24 * WIDE}px)` }} />}
      <span className={cx('orb', b.sun ? 'sun' : 'moon')} style={{ transform: `translate(${Math.max(9, Math.min(WIDE - 9, hour / 24 * WIDE)) - 10}px, ${orbY(hour, HIGH) - 10}px)` }}><svg viewBox="0 0 20 20" aria-hidden="true">{b.sun ? <circle cx="10" cy="10" r="7.200" /> : <path d="M15.800 12.600A7.500 7.500 0 1 1 8.400 2.300a6.300 6.300 0 0 0 7.400 10.300Z" />}</svg></span>
    </div>
  );
}

const STAMP = [84, 62] as const;
/** Every kept evening is a stamp. The one that is outside right now is marked, the empty place keeps this one. */
export function Evenings() {
  const mixes = outside.use((s) => s.mixes), [edit, setEdit] = useState<string | null>(null), grid = useRef<HTMLUListElement>(null); scene.use((s) => ({ h: s.hour, r: s.rain, n: s.snow })); ambience.use((s) => s.levels); const now = momentNow(), kept = mixes.some((m) => isOn(m, now));
  const menu = (m: Mix): MenuItem[] => [{ label: '改名', icon: 'edit', run: () => setEdit(m.id) }, { label: '换成现在的样子', icon: 'refresh', disabled: isOn(m, now), run: () => replaceMix(m.id) }, { label: '', line: true }, { label: '拿掉', icon: 'trash', warn: true, run: () => { const at = dropMix(m.id); toast(`拿掉了「${m.name}」`, { label: '放回来', run: () => putBack(m, at) }); } }];
  const arrows = (e: KeyboardEvent) => { const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 3, ArrowUp: -3 }[e.key]; if (!d || e.target instanceof HTMLInputElement) return; const all = [...grid.current!.querySelectorAll<HTMLElement>('.stamp:not(:disabled)')], i = all.indexOf(document.activeElement as HTMLElement); e.preventDefault(); e.stopPropagation(); all[Math.max(0, Math.min(all.length - 1, i + d))]?.focus(); };
  return (
    <ul className="evenings" ref={grid} aria-label="存下的晚上" onKeyDown={arrows}>
      {mixes.map((m) => <li key={m.id} className={cx(isOn(m, now) && 'on')} onContextMenu={(e) => openMenu(e, menu(m))}>
        <button type="button" className="stamp" aria-label={m.name} aria-pressed={isOn(m, now)} onClick={() => applyMix(m)}><Print m={m} /></button>
        {edit === m.id ? <NameInput name={m.name} onDone={(v) => { setEdit(null); if (v) renameMix(m.id, v); }} /> : <span className="name clip" title={m.name.length > 6 ? m.name : undefined} onDoubleClick={() => setEdit(m.id)}>{m.name}</span>}
        <IconButton icon="more" label={`${m.name}：改名、换成现在的样子或拿掉`} tip={false} size={14} onClick={(e) => openMenu(e, menu(m))} />
      </li>)}
      {mixes.length < MOST && <li className="empty"><button type="button" className="stamp" disabled={kept} aria-label="存下现在" onClick={() => setEdit(saveMix())}><Icon name="plus" size={16} /></button><span className="name">存下现在</span></li>}
    </ul>
  );
}
function Print({ m }: { m: Mix }) {
  const ref = useRef<HTMLCanvasElement>(null), hour = Math.floor(hourNow(null) * 2) / 2; // an evening that follows the clock has the light of this half hour
  useEffect(() => paintStamp(ref.current!, ...STAMP, m, hour), [m, m.hour == null && hour]);
  return <canvas ref={ref} aria-hidden="true" />;
}
function NameInput({ name, onDone }: { name: string; onDone: (v: string | null) => void }) {
  const done = useRef(false), end = (v: string | null) => { if (done.current) return; done.current = true; onDone(v?.trim() || null); };
  return <input defaultValue={name} maxLength={12} autoFocus spellCheck={false} aria-label="给这个晚上起个名字" onFocus={(e) => e.currentTarget.select()} onBlur={(e) => end(e.currentTarget.value)} onKeyDown={(e) => { if (e.nativeEvent.isComposing) return; if (e.key === 'Enter') end(e.currentTarget.value); if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(null); } }} />;
}
