// What lies on the painting of the attic: 24 labelled drawers, the card that comes out of one, and the open album.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { cx } from '../../ui/index.tsx';
import { effect } from '../../ambience/index.ts';
import { useRev } from '../../days/index.tsx';
import { hourNow, lightAt, scene } from '../../scene/state.ts';
import { onMap, onSnap } from '../../scene/look.ts';
import { Pin } from '../../scene/pin.tsx';
import type { Light } from '../../stage/types.ts';
import { Book, Prints, book } from '../../album/index.tsx';
import { GLOBE, hang } from './globe.ts';
import { snapCabinet } from './snap.ts';
import { attic, drawers, keepCards } from './state.ts';
import { LABEL, boxOf, cabinet, type Cabinet } from './cabinet.ts';
import { TERMS, said, termOn, type Span } from './terms.ts';
import { dayOf, seeded } from '../../days/model.ts';
import { Postcard, faceOf } from './Postcard.tsx';
import './days.css';

/** The light as the stage has it. */
const useLight = (): Light => scene.use((s) => { const l = lightAt(hourNow(s.hour)); return !s.lamp && l !== 'day' ? 'dim' : l; });

export function View() {
  useState(keepCards); const light = useLight(), style = scene.use((s) => s.style), rev = useRev(), today = dayOf(Date.now()), [look, setLook] = useState<Cabinet | null>(null), open = book.use((b) => b.open), card = attic.use((a) => a.card);
  useEffect(() => { let on = true; cabinet(style, light).then((c) => { if (on) setLook(c); }, () => {}); return () => { on = false; }; }, [style, light]);
  const inside = useMemo(() => drawers(), [rev, today]), here = termOn(today).no, [at, setAt] = useState(here), [knock, setKnock] = useState({ no: 0, n: 0 }), group = useRef<HTMLDivElement>(null);
  useEffect(() => onMap((m) => group.current?.style.setProperty('--px', `${(1 / m.k).toFixed(3)}px`)), []); // one pixel of the window, on the painting: writing never gets smaller than one can read
  useEffect(() => onSnap((g) => snapCabinet(g, group.current)), []);
  const pull = (no: number) => { setAt(no); if (!inside[no - 1].length) { effect('switch', .45); setKnock((k) => ({ no, n: k.n + 1 })); return; } effect('switch', .6); setTimeout(() => effect('page', .7), 160); attic.set({ card: no, back: false, year: null, came: 'drawer' }); };
  const key = (e: KeyboardEvent) => { const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 6, ArrowUp: -6 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const n = at + d; if (n < 1 || n > 24) return; setAt(n); group.current!.querySelector<HTMLElement>(`[data-no="${n}"]`)?.focus(); };
  return (
    <>
      <div ref={group} role="group" aria-label="二十四节气" onKeyDown={key} className={cx('at-cabinet', look && 'lit')}>
        {TERMS.map((t) => <Drawer key={t.no} no={t.no} look={look} spans={inside[t.no - 1]} here={t.no === here} out={card === t.no} knock={knock.no === t.no ? knock.n : 0} tab={t.no === at} still={card != null || open} onPick={() => pull(t.no)} />)}
      </div>
      <Globe />
      {card != null && <Postcard no={card} inside={inside} />}
      <Book />
      <Prints />
    </>
  );
}
function Globe() {
  const ref = useRef<HTMLCanvasElement>(null), light = useLight(), style = scene.use((s) => s.style), now = useRef({ style, light }); now.current = { style, light };
  useEffect(() => hang(ref.current!, () => now.current), []); return <Pin box={GLOBE} className="at-globe"><canvas ref={ref} /></Pin>;
}
/** A drawer with something in it does not shut to the last: the edge of its card shows. Under the pointer it comes forward and the card says from when it is. */
function Drawer({ no, look, spans, here, out, knock, tab, still, onPick }: { no: number; look: Cabinet | null; spans: Span[]; here: boolean; out: boolean; knock: number; tab: boolean; /** Something else is held up in front of the cabinet. */ still: boolean; onPick: () => void }) {
  const body = useRef<HTMLSpanElement>(null), front = useRef<HTMLCanvasElement>(null), label = useRef<HTMLCanvasElement>(null), box = boxOf(no), name = TERMS[no - 1].name, full = spans.length > 0, ajar = useMemo(() => { const r = seeded(`drawer ${no}`); return { '--gap': `${(4 + r() * 1.2).toFixed(1)}px`, '--lies': `${(r() * 4 - 2).toFixed(1)}px` }; }, [no]);
  useLayoutEffect(() => { if (!look) return; for (const [ref, src] of [[front, look.front(no)], [label, look.label(no)]] as const) { const c = ref.current!; c.width = src.width; c.height = src.height; c.getContext('2d')!.drawImage(src, 0, 0); } }, [look, no]);
  const sheet = useMemo(() => { const s = look?.lit(no); return s && { '--sheet': s.paper, '--lit': s.light.toFixed(2) }; }, [look, no]);
  useEffect(() => { if (knock) body.current?.animate([{}, { translate: '-1.6px .6px', offset: .2 }, { translate: '1.4px 0', offset: .45 }, { translate: '-.8px .3px', offset: .7 }, {}], { duration: 260, easing: 'ease-out' }); }, [knock]);
  return (
    <Pin box={box} className={cx('at-drawer', full ? 'full' : 'empty', here && 'here', out && 'out', still && 'still', no >= 19 && no <= 20 && `cut${no}`)} style={{ ...ajar, ...sheet } as CSSProperties}>
      <button type="button" data-no={no} tabIndex={tab ? 0 : -1} aria-label={`${name}，${here ? '就是这几天' : full ? said(spans[0].from) : '还没到'}`} onClick={onPick}>
        <i className="hole">{full ? <em><span>{here ? '这几天' : said(spans[0].from)}</span><img src={faceOf(no)} alt="" draggable={false} decoding="async" /></em> : <span>还没到</span>}</i>
        <span ref={body} className="front"><canvas ref={front} className="wood" /><s style={{ left: LABEL[0], top: LABEL[1], width: LABEL[2], height: LABEL[3] }}><canvas ref={label} /><b>{name}</b></s></span>
      </button>
    </Pin>
  );
}
