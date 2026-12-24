// 窗外. The sign at the end of the strip says what it is like out there. It opens a column beside the room, as 接下来 does: the town, the day, the weather and the eight sounds.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Button, IconButton, Slider, Switch, cx } from '../ui/index.tsx';
import { bridge } from '../bridge/index.ts';
import { back, nav } from '../app/nav.ts';
import { ambience } from '../ambience/index.ts';
import { player } from '../player/index.ts';
import { here, hourNow, scene } from '../scene/state.ts';
import { shown } from '../scene/look.ts';
import { useMoon } from '../rooms/listen/sleep.ts';
import type { Town } from '../shared/sky.ts';
import { together } from './bed.ts';
import { minutesLeft } from './doze.ts';
import { Arc, Glyph, bow } from './drawn.tsx';
import { citiesLike, hourThere, isNear, placeOf, zoneHere, type Place } from './place.ts';
import { canDoze, chooseHour, chooseKind, letGo, levelOf, moveTo, night, outside, own, setFollow, setLevel, startDoze, stopDoze } from './store.ts';
import { dayAt } from './sun.ts';
import { KINDS, inWords, nameOf } from './weather.ts';
import { SLIDERS } from './words.ts';

/** For the window in the painting, and whoever else wants to look out. */
export const openWindow = (): void => { if (nav.get().view === 'settings') back(); nav.set({ panel: 'outside' }); };
const close = (): void => nav.set({ panel: null });
const clock = (h: number): string => { const m = Math.round((((h % 24) + 24) % 24) * 60) % 1440; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
/** The hands of the clock and the sun move on while one looks. */
function useMinutes(): void { const [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 20_000); return () => clearInterval(t); }, []); }

/** 22° 多云, with a small drawing. It stands on the painting and has no box. */
export function Sign() {
  const s = scene.use((x) => ({ kind: x.kind, temp: x.temp, follow: x.follow, light: x.light, hour: x.hour, place: x.place })), open = nav.use((n) => n.panel === 'outside'); useMinutes();
  const p = here(), d = dayAt(Date.now(), p), there = (at: number | null) => at && hourThere(p.zone, at), dark = !bow(hourNow(s.hour), there(d.rise), there(d.set), d.up).sun;
  return <button type="button" className={cx('sign', open && 'on')} aria-expanded={open} aria-label={`窗外，${p.name && `${p.name}，`}${s.temp === null ? '' : `${s.temp}度，`}${nameOf(s.kind)}`} onClick={open ? close : openWindow}><Glyph kind={s.kind} night={dark} size={19} />{s.temp !== null && <span className="num">{s.temp}°</span>}<span>{nameOf(s.kind)}</span></button>;
}

export function Outside() {
  const ref = useRef<HTMLDivElement>(null), s = scene.use((x) => ({ kind: x.kind, temp: x.temp, follow: x.follow, hour: x.hour, place: x.place, wind: x.wind })), [seeking, seek] = useState(false); useMinutes();
  useEffect(() => { const el = ref.current!; el.focus({ preventScroll: true }); return () => { if (el.contains(document.activeElement) || document.activeElement === document.body) document.querySelector<HTMLElement>('.sign')?.focus({ preventScroll: true }); }; }, []);
  const p = here(), now = Date.now(), h = hourNow(s.hour), d = dayAt(now, p), there = (at: number | null) => (at === null ? null : hourThere(p.zone, at)), rise = there(d.rise), set = there(d.set);
  return (
    <div className="outside" ref={ref} tabIndex={-1}>
      {seeking ? <Towns onDone={() => { seek(false); ref.current?.focus({ preventScroll: true }); }} /> : (
        <header><button type="button" className="town" aria-label={p.name ? `${p.name}，换一座城市` : undefined} onClick={() => seek(true)}>{p.name || '选一座城市'}</button><p>{inWords(s)}{s.follow && s.temp === null && <small>还没问到，先按季节来</small>}</p>{s.temp !== null && <b className="num">{s.temp}°</b>}<IconButton icon="close" label="收起" size={18} onClick={close} /></header>
      )}
      <Arc hour={h} real={s.follow ? null : hourNow(null)} rise={rise} set={set} up={d.up} at={now} say={`${clock(h)}${rise === null || set === null ? '' : `，日出 ${clock(rise)}，日落 ${clock(set)}`}`} onChange={s.follow ? undefined : chooseHour} />
      <p className="times num"><span>{rise === null ? (d.up ? '太阳不落' : '太阳不升') : `日出 ${clock(rise)}`}</span><time>{clock(h)}</time><span>{set !== null && `日落 ${clock(set)}`}</span></p>
      <label className="follow"><span>跟着当地</span><Switch on={s.follow} onChange={setFollow} label="跟着当地的时间和天气" /></label>
      {!s.follow && <Kinds kind={s.kind} />}
      <Sounds />
      <Doze />
    </div>
  );
}

/** Left and right along the row, as everywhere. */
function Kinds({ kind }: { kind: string }) {
  const along = (e: KeyboardEvent<HTMLElement>) => { const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!step) return; e.preventDefault(); e.stopPropagation(); const i = (KINDS.findIndex((k) => k.id === kind) + step + KINDS.length) % KINDS.length; chooseKind(KINDS[i].id); (e.currentTarget.children[i] as HTMLElement).focus(); };
  return <div className="kinds" role="radiogroup" aria-label="天气" onKeyDown={along}>{KINDS.map((k) => <button key={k.id} type="button" role="radio" aria-checked={k.id === kind} tabIndex={k.id === kind ? 0 : -1} onClick={() => chooseKind(k.id)}>{k.name}</button>)}</div>;
}

/** What the place sounds like, whether it sounds yet or not: one sees what will come with the music. A touch makes it heard. */
function Sounds() {
  const { hand, muted, levels } = ambience.use((a) => ({ hand: a.hand, muted: a.muted, levels: a.levels })); scene.use((s) => ({ r: Math.round(s.rain * 20), w: Math.round(s.wind * 20), l: s.light, h: s.hour })); shown.use((s) => s.at); outside.use((s) => s.last);
  const wants = together(own(), hand), silent = muted || !Object.keys(levels).length;
  return (
    <div className="sounds">
      <div className={cx('rows', silent && 'silent')}>{SLIDERS.map(({ id, name }) => <div key={id}><span>{name}</span><Slider value={levelOf(wants, id)} step={.05} always label={name} text={(v) => (v < .01 ? '关着' : `${Math.round(v * 100)}`)} onInput={(v) => setLevel(id, v < .03 ? 0 : v)} /></div>)}</div>
      <button type="button" className={cx('say', !Object.keys(hand).length && 'none')} onClick={() => letGo()}>照这里原来的样子</button>{/* its room is kept: what lies under it does not move away from a hand that has just moved a slider */}
    </div>
  );
}
/** The music may be going to stop already, by the moon in the player: then that is what stands here, and the sounds can go with it. */
function Doze() {
  const { until } = night.use(), moon = useMoon(), timed = player.use((p) => typeof p.sleep === 'number'); ambience.use((a) => a.levels); player.use((p) => p.playing); const [, tick] = useState(0); useEffect(() => { if (!until) return; const t = setInterval(() => tick((n) => n + 1), 5000); return () => clearInterval(t); }, [until]);
  return <footer>{until ? <><span className="num">还有 {minutesLeft(until, Date.now())} 分钟，都安静下来</span><button type="button" className="say" onClick={stopDoze}>先不睡</button></> : <>{moon != null && <span className="num">音乐 {moon} 分钟后停</span>}{timed ? canDoze() && <button type="button" className="say" onClick={startDoze}>声音也一起停</button> : <Button disabled={!canDoze()} onClick={startDoze}>30 分钟后{moon != null && '都'}停</Button>}</>}</footer>;
}

/** One field, and under it the towns that fit. The large ones are known without asking anybody. */
function Towns({ onDone }: { onDone: () => void }) {
  const [q, setQ] = useState(''), [far, setFar] = useState<{ q: string; list: Town[] | null } | null>(null), [i, setI] = useState(0), home = placeOf(zoneHere()), word = q.trim();
  useEffect(() => { if (!word || (word.length < 2 && !/[^\x00-\xff]/.test(word))) { setFar(null); return; } let off = false; const t = setTimeout(() => void bridge.sky.places(word).catch(() => null).then((list) => { if (!off) setFar({ q: word, list }); }), 350); return () => { off = true; clearTimeout(t); }; }, [word]);
  const near = citiesLike(word), more = far?.q === word ? (far.list ?? []).filter((t) => !near.some((n) => isNear(n, t))) : [];
  const rows: { place: Place | null; name: string; area: string }[] = word ? [...near.map((c) => ({ place: c, name: c.name, area: '' })), ...more.map((t) => ({ place: { name: t.name, lat: t.lat, lon: t.lon, zone: t.zone }, name: t.name, area: t.area }))].slice(0, 6) : scene.get().place ? [{ place: null, name: home.name, area: '这台电脑的时区' }] : [];
  const at = Math.min(i, rows.length - 1), take = (n: number) => { const r = rows[n]; if (!r) return; moveTo(r.place); onDone(); };
  const key = (e: KeyboardEvent) => { if (e.nativeEvent.isComposing) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onDone(); } else if (e.key === 'Enter') take(at); else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setI((at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % Math.max(1, rows.length)); } };
  const say = !word ? '' : rows.length ? '' : far?.q !== word ? '' : far.list === null ? '没连上网，只认得大城市' : '没找到这个地方';
  return (
    <div className="towns" onKeyDown={key}>
      <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setI(0); }} placeholder="换一座城市" aria-label="城市" spellCheck={false} maxLength={40} role="combobox" aria-expanded={rows.length > 0} aria-controls="outside-towns" aria-activedescendant={rows.length ? `outside-town-${at}` : undefined} /><button type="button" className="say" onClick={onDone}>算了</button>
      <ul id="outside-towns" role="listbox" aria-label="城市">{rows.map((r, n) => <li key={`${r.name} ${r.area} ${n}`} id={`outside-town-${n}`} role="option" aria-selected={n === at} className={cx(n === at && 'now')} onPointerMove={() => setI(n)} onClick={() => take(n)}><span className="clip">{r.name}</span><small className="clip">{r.area}</small></li>)}</ul>{say && <p>{say}</p>}
    </div>
  );
}
