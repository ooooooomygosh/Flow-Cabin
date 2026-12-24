// The mantelpiece and the fire: five things and a hearth that are their own switches. A label lies under the one that is meant.
import { useEffect, useRef, useState } from 'react';
import { ambience, type SoundId } from '../../ambience/index.ts';
import { Icon, cx } from '../../ui/index.tsx';
import { Pin } from '../../scene/pin.tsx';
import { theStage, wake } from '../../scene/look.ts';
import { Marks, NAMES, heard, light, outside, setLevel, toggleSound, useKnob } from '../../outside/index.tsx';
import type { Box } from '../../stage/types.ts';
import { addLog } from './hearth.ts';
import { cover } from './state.ts';

export const TOYS: { toy: string; id: SoundId; box: Box; mid: number }[] = [
  { toy: 'shell', id: 'waves', box: [484, 126, 132, 92], mid: 551 }, { toy: 'engine', id: 'train', box: [630, 110, 140, 108], mid: 700 }, { toy: 'bird', id: 'birds', box: [780, 120, 110, 98], mid: 834 }, { toy: 'lantern', id: 'crickets', box: [892, 52, 112, 166], mid: 948 }, { toy: 'pot', id: 'cafe', box: [1020, 104, 142, 114], mid: 1084 },
];
/** Louder is livelier, but the first breath of it already moves. */
export const life = (id: SoundId): number => { const v = heard(id); return v > 0 ? .4 + .6 * v : 0; };

/** Left to right along the shelf, the fire last. One place for the Tab key, arrows inside. */
export function Shelf() {
  const [over, setOver] = useState<SoundId | null>(null), [first, setFirst] = useState<SoundId>('waves'), row = useRef<HTMLDivElement>(null), all = [...TOYS.map((t) => t.id), 'fire' as SoundId];
  const side = (id: SoundId) => (d: 1 | -1) => { const to = all[(all.indexOf(id) + d + all.length) % all.length]; row.current!.querySelector<HTMLElement>(`[data-sound=${to}]`)?.focus(); };
  useEffect(() => { theStage()?.over(TOYS.find((t) => t.id === over)?.toy ?? null); wake(700); }, [over]);
  useEffect(() => () => theStage()?.over(null), []);
  const common = (id: SoundId) => ({ id, tab: first === id, over: over === id, onOver: (v: boolean) => setOver((o) => (v ? id : o === id ? null : o)), onFocus: () => setFirst(id), side: side(id) });
  return (
    <div ref={row} role="group" aria-label="壁炉上">
      {TOYS.map((t) => <Knob key={t.id} {...common(t.id)} box={t.box} label={[t.mid - 98, 222]} />)}
      <Knob {...common('fire')} box={[600, 372, 372, 246]} label={[692, 298]} />
    </div>
  );
}
function Knob({ id, box, label: [x, y], tab, over, onOver, onFocus, side }: { id: SoundId; box: Box; label: [number, number]; tab: boolean; over: boolean; onOver: (v: boolean) => void; onFocus: () => void; side: (d: 1 | -1) => void }) {
  const v = ambience.use((a) => (a.muted ? 0 : a.levels[id] ?? 0)), name = NAMES[id]!, click = () => { if (id !== 'fire') hop(id); else if (heard('fire') > 0) addLog(); else { cover(false); light(); } };
  const knob = useKnob({ value: () => ambience.get().levels[id] ?? 0, set: (n) => { setLevel(id, n); wake(900); }, click, side });
  return (
    <>
      <Pin box={box} className="knob"><div data-sound={id} role="slider" tabIndex={tab ? 0 : -1} aria-label={name} aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} aria-valuetext={v ? String(Math.round(v * 100)) : '关着'} {...knob}
        onPointerEnter={() => onOver(true)} onPointerLeave={() => onOver(false)} onFocus={() => { onFocus(); onOver(true); }} onBlur={() => onOver(false)} /></Pin>
      <Pin box={[x, y, 196, 40]} className={cx('still tagged', over && 'on')}><p className="slip"><b>{name}</b><Marks kind={id} value={v} n={8} /></p></Pin>
    </>
  );
}
function hop(id: SoundId): void { toggleSound(id); const on = life(id), { toy } = TOYS.find((t) => t.id === id)!; theStage()?.toy(toy, toy === 'lantern' ? 0 : on, on > 0); wake(2500); }

/** A tag on a string: how loud all of it is together, and silence for everything at once. Only there when there is something to hear. */
export function Tag() {
  const a = ambience.use((s) => ({ master: s.master, muted: s.muted, any: Object.keys(s.levels).length > 0 })), asleep = outside.use((s) => !!s.asleep), v = a.muted ? 0 : a.master;
  const knob = useKnob({ value: () => (ambience.get().muted ? 0 : ambience.get().master), set: (n) => ambience.set({ master: Math.round(n * 100) / 100, muted: n <= 0 }), click: () => ambience.set((s) => (s.master <= 0 ? { master: .7, muted: false } : { muted: !s.muted })) });
  if (!a.any && !(a.muted && !asleep)) return null;
  return (
    <Pin box={[481, 268, 104, 80]} quiet className="hung"><svg width="104" height="34" viewBox="6 0 104 34" aria-hidden="true"><path d="M58 3 54.500 31M58 3 61.500 31" /><circle cx="58" cy="3" r="2.600" /></svg>
      <div className="slip" role="slider" tabIndex={0} aria-label="屋里所有声音" aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} aria-valuetext={a.muted ? '静着' : String(Math.round(v * 100))} {...knob}><Icon name={v > 0 ? 'volume' : 'mute'} size={22} /><Marks kind="loud" value={v} n={6} /></div></Pin>
  );
}
