// The mantelpiece and the fire: five things and a hearth that are their own switches. A label lies under the one that is meant.
import { useEffect, useRef, useState } from 'react';
import { ambience, type SoundId } from '../../ambience/index.ts';
import { cx } from '../../ui/index.tsx';
import { Pin } from '../../scene/pin.tsx';
import { theStage, wake } from '../../scene/look.ts';
import { Marks, NAMES, heard, setLevel, toggleSound, useKnob } from '../../outside/index.tsx';
import type { Box } from '../../stage/types.ts';

/** What stands here; the weather has its place at the window. */
type Mine = Exclude<SoundId, 'rain' | 'storm' | 'wind'>;
export const TOYS: { toy: string; id: Mine; box: Box; mid: number }[] = [
  { toy: 'shell', id: 'waves', box: [484, 126, 132, 92], mid: 551 }, { toy: 'engine', id: 'train', box: [630, 110, 140, 108], mid: 700 }, { toy: 'bird', id: 'birds', box: [780, 120, 110, 98], mid: 834 }, { toy: 'lantern', id: 'crickets', box: [892, 52, 112, 166], mid: 948 }, { toy: 'pot', id: 'cafe', box: [1020, 104, 142, 114], mid: 1084 },
];
/** Louder is livelier, but the first breath of it already moves. */
export const life = (id: SoundId): number => { const v = heard(id); return v > 0 ? .4 + .6 * v : 0; };

/** Left to right along the shelf, the fire last. One place for the Tab key, arrows inside. */
export function Shelf() {
  const [over, setOver] = useState<Mine | null>(null), [first, setFirst] = useState<Mine>('waves'), row = useRef<HTMLDivElement>(null), all = [...TOYS.map((t) => t.id), 'fire' as Mine];
  const side = (id: Mine) => (d: 1 | -1) => { const to = all[(all.indexOf(id) + d + all.length) % all.length]; row.current!.querySelector<HTMLElement>(`[data-sound=${to}]`)?.focus(); };
  useEffect(() => { theStage()?.over(TOYS.find((t) => t.id === over)?.toy ?? null); wake(700); }, [over]);
  useEffect(() => () => theStage()?.over(null), []);
  const common = (id: Mine) => ({ id, tab: first === id, over: over === id, onOver: (v: boolean) => setOver((o) => (v ? id : o === id ? null : o)), onFocus: () => setFirst(id), side: side(id) });
  return (
    <div ref={row} role="group" aria-label="壁炉上">
      {TOYS.map((t) => <Knob key={t.id} {...common(t.id)} box={t.box} label={[t.mid - 98, 222]} />)}
      <Knob {...common('fire')} box={[600, 372, 372, 246]} label={[692, 298]} />
    </div>
  );
}
function Knob({ id, box, label: [x, y], tab, over, onOver, onFocus, side }: { id: Mine; box: Box; label: [number, number]; tab: boolean; over: boolean; onOver: (v: boolean) => void; onFocus: () => void; side: (d: 1 | -1) => void }) {
  const v = ambience.use((a) => (a.muted ? 0 : a.levels[id] ?? 0)), name = id === 'fire' ? '炉火声' : NAMES[id] /* the fire one sees always burns */, click = () => (id === 'fire' ? toggleSound(id) : hop(id));
  const knob = useKnob({ value: () => ambience.get().levels[id] ?? 0, set: (n) => { setLevel(id, n); wake(900); }, click, side });
  return (
    <>
      <Pin box={box} className="knob"><div data-sound={id} role="slider" tabIndex={tab ? 0 : -1} aria-label={name} aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} aria-valuetext={v ? String(Math.round(v * 100)) : '关着'} {...knob}
        onPointerEnter={() => onOver(true)} onPointerLeave={() => onOver(false)} onFocus={() => { onFocus(); onOver(true); }} onBlur={() => onOver(false)} /></Pin>
      <Pin box={[x, y, 196, 40]} className={cx('still tagged', over && 'on')}><p className="slip"><b>{name}</b>{v > 0 ? <Marks kind={id} value={v} n={8} /> : <span>关着</span>}</p></Pin>
    </>
  );
}
function hop(id: Mine): void { toggleSound(id); const on = life(id), { toy } = TOYS.find((t) => t.id === id)!; theStage()?.toy(toy, toy === 'lantern' ? 0 : on, on > 0); wake(2500); }
