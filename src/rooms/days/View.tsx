// What lies on the painting of the attic: what the things are, in writing, 24 labelled drawers, the card that comes out of one, and the open album.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from '../../ui/index.tsx';
import { effect } from '../../ambience/index.ts';
import { dayNow, useRev } from '../../days/index.tsx';
import { nav } from '../../app/nav.ts';
import { focus } from '../../focus/index.tsx';
import { waits } from '../../focus/machine.ts';
import { dayTitle, minutes } from '../../lib/format.ts';
import { hourNow, roomLight, scene } from '../../scene/state.ts';
import { onMap, onSnap } from '../../scene/look.ts';
import { Card, Pin } from '../../scene/pin.tsx';
import type { Light } from '../../stage/types.ts';
import { Book, Prints, book } from '../../album/index.tsx';
import { toAlbum, toDay, toDays } from './index.tsx';
import { snapCabinet } from './snap.ts';
import { attic, drawers, keepCards, untouched } from './state.ts';
import { LABEL, boxOf, cabinet, type Cabinet } from './cabinet.ts';
import { TERMS, said, termOn, type Span } from './terms.ts';
import { dayOf, seeded, sums } from '../../days/model.ts';
import { doneOf } from './lately.ts';
import { Postcard, faceOf } from './Postcard.tsx';
import './days.css';

/** The light as the stage has it. */
const useLight = (): Light => scene.use((s) => roomLight(hourNow(s.hour)));

export function View() {
  useState(keepCards); const light = useLight(), style = scene.use((s) => s.style), rev = useRev(), today = dayOf(Date.now()), [look, setLook] = useState<Cabinet | null>(null), open = book.use((b) => b.open), card = attic.use((a) => a.card), paper = nav.use((s) => s.view !== 'days'); // a sheet lies over all of it, or the settings are open beside it
  useEffect(() => { let on = true; cabinet(style, light).then((c) => { if (on) setLook(c); }, () => {}); return () => { on = false; }; }, [style, light]);
  const inside = useMemo(() => drawers(), [rev, today]), here = termOn(today).no, full = inside.flatMap((s, i) => (s.length ? [i + 1] : [])), [last, setAt] = useState(here), at = full.includes(last) ? last : full[0], group = useRef<HTMLDivElement>(null);
  useEffect(() => onMap((m) => group.current?.style.setProperty('--px', `${(1 / m.k).toFixed(3)}px`)), []); // one pixel of the window, on the painting: writing never gets smaller than one can read
  useEffect(() => onSnap((g) => snapCabinet(g, group.current)), []);
  const pull = (no: number) => { setAt(no); effect('switch', .6); setTimeout(() => effect('page', .7), 160); attic.set({ card: no, back: false, year: null, came: 'drawer' }); };
  const key = (e: KeyboardEvent) => { const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const n = full[(full.indexOf(at) + d + full.length) % full.length]; setAt(n); group.current!.querySelector<HTMLElement>(`[data-no="${n}"]`)?.focus(); };
  return (
    <>
      <div ref={group} role="group" aria-label="二十四节气" onKeyDown={key} className={cx('at-cabinet', look && 'lit')}>
        {TERMS.map((t) => <Drawer key={t.no} no={t.no} look={look} spans={inside[t.no - 1]} here={t.no === here} out={card === t.no} tab={t.no === at} still={card != null || open || paper} onPick={() => pull(t.no)} />)}
      </div>
      {!open && card == null && !paper && <>
        <Today />
        <Word at={[1090, 832]} onClick={toAlbum}>相册</Word>
        {full.length > 0 && <Word at={[368, 306]} onClick={() => pull(at)}>二十四节气</Word>}
      </>}
      {card != null && !paper && <Postcard no={card} inside={inside} />}
      <Book />
      <Prints />
    </>
  );
}
/** What one comes up here for, on the left page of the open book: how long one worked today, what was done, what was heard. It opens the day, and beside the date is the way to the others. */
function Today() {
  const [, tick] = useState(0); useRev(); focus.use((f) => `${f.mode} ${f.startedAt} ${f.pausedAt} ${f.rangAt}`); useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 15_000); return () => clearInterval(t); }, []);
  const day = dayNow(), { heard, focus: worked } = sums(day), f = focus.get(), runs = f.mode === 'focus' && !waits(f) ? f.startedAt : null, list = doneOf(day), fresh = untouched();
  const big = worked >= 60 ? `专注 ${minutes(worked / 60)}` : runs ? '刚坐下' : heard >= 60 ? '' : fresh ? '做完的、听过的，都会记在这里' : '今天还空着';
  return (
    <Card at={[618, 852]} side="above" gap={0} quiet className="slip at-today">
      <button type="button" onClick={toDay} aria-label={`看看今天，${big || `听了 ${minutes(heard / 60)}`}`}>
        <small>{dayTitle(day.key)}</small>
        <span>{big && <b>{big}</b>}{heard >= 60 && (big ? <em>听了 {minutes(heard / 60)}</em> : <b>听了 {minutes(heard / 60)}</b>)}</span>
        {list.length > 0 && <ul>{list.map((x) => <li key={x.at}><i className="clip">{x.note}</i><em className="num">{x.at === runs ? (f.pausedAt == null ? '正在做' : '停着') : minutes(x.sec / 60)}</em></li>)}</ul>}
      </button>
      {!fresh && <button type="button" className="say" aria-label="翻看别的日子" onClick={toDays}>别的日子</button>}
    </Card>
  );
}
/** A word on paper beside the thing it opens. It leaves with the controls. */
function Word({ at, onClick, children }: { at: [number, number]; onClick: () => void; children: ReactNode }) { return <Card at={at} side="above" gap={0} quiet className="slip at-word"><button type="button" onClick={onClick}>{children}</button></Card>; }
/** A drawer with something in it does not shut to the last: the edge of its card shows. Under the pointer it comes forward and the card says from when it is. */
function Drawer({ no, look, spans, here, out, tab, still, onPick }: { no: number; look: Cabinet | null; spans: Span[]; here: boolean; out: boolean; tab: boolean; /** Something else is held up in front of the cabinet. */ still: boolean; onPick: () => void }) {
  const front = useRef<HTMLCanvasElement>(null), label = useRef<HTMLCanvasElement>(null), box = boxOf(no), name = TERMS[no - 1].name, full = spans.length > 0, ajar = useMemo(() => { const r = seeded(`drawer ${no}`); return { '--gap': `${(4 + r() * 1.2).toFixed(1)}px`, '--lies': `${(r() * 4 - 2).toFixed(1)}px` }; }, [no]);
  useLayoutEffect(() => { if (!look) return; for (const [ref, src] of [[front, look.front(no)], [label, look.label(no)]] as const) { const c = ref.current!; c.width = src.width; c.height = src.height; c.getContext('2d')!.drawImage(src, 0, 0); } }, [look, no]);
  const sheet = useMemo(() => { const s = look?.lit(no); return s && { '--sheet': s.paper, '--lit': s.light.toFixed(2) }; }, [look, no]);
  return (
    <Pin box={box} className={cx('at-drawer', full ? 'full' : 'empty', here && 'here', out && 'out', still && 'still', no >= 19 && no <= 20 && `cut${no}`)} style={{ ...ajar, ...sheet } as CSSProperties}>
      <button type="button" data-no={no} tabIndex={tab ? 0 : -1} aria-label={`${name}，${here ? '就是这几天' : full ? said(spans[0].from) : '还空着'}`} disabled={!full} onClick={onPick}>
        {full && <i className="hole"><em><span>{here ? '这几天' : said(spans[0].from)}</span><img src={faceOf(no)} alt="" draggable={false} decoding="async" /></em></i>}
        <span className="front"><canvas ref={front} className="wood" /><s style={{ left: LABEL[0], top: LABEL[1], width: LABEL[2], height: LABEL[3] }}><canvas ref={label} /><b>{name}</b></s></span>
      </button>
    </Pin>
  );
}
