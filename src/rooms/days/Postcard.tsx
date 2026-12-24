// A card out of a drawer. Picture side up; a click turns it over: stamp, postmark, what was heard in those days, and room for one line.
import { useEffect, useRef, useState } from 'react';
import { Cover, Icon, cx } from '../../ui/index.tsx';
import { effect } from '../../ambience/index.ts';
import { minutes, names } from '../../lib/format.ts';
import { go } from '../../app/nav.ts';
import { Over, put, useRise, useSight } from '../../album/Over.tsx';
import { heldAt } from '../../album/place.ts';
import { MOST_WORDS, attic, cards, lineKey, told, writeLine } from './state.ts';
import { TERMS, said, type Span } from './terms.ts';

const ART = import.meta.env.BASE_URL === '/' ? '/art' : './art';
export const faceOf = (no: number) => `${ART}/cards/term-${String(no).padStart(2, '0')}.webp`;
/** Long sums are told in hours. */
const long = (sec: number) => (sec >= 36_000 ? `${Math.round(sec / 3600)} 小时` : minutes(sec / 60));

export function Postcard({ no, inside }: { no: number; inside: Span[][] }) {
  const { back, year, came } = attic.use(), t = TERMS[no - 1], spans = inside[no - 1], span = spans.find((s) => s.year === year) ?? spans[0], r = heldAt(useSight(), 1040 / 585, { most: 1040, edge: 14, foot: 50, under: 50 }), ref = useRef<HTMLDivElement>(null);
  const full = inside.flatMap((s, i) => (s.length ? [i + 1] : [])), i = full.indexOf(no), before = full[i - 1], after = full[i + 1];
  const drawer = () => document.querySelector(`.at-drawer [data-no="${no}"]`)?.getBoundingClientRect() ?? null; useRise(ref, () => (came === 'drawer' ? lifted(drawer()) : null), null, 560);
  const step = (d: 1 | -1) => { const n = d > 0 ? after : before; if (!n) return; effect('page', .6); attic.set({ card: n, year: null, came: d > 0 ? 'next' : 'prev' }); };
  const shut = () => attic.set({ card: null, back: false, year: null }), away = () => { const a = ref.current, b = lifted(drawer()), c = a?.getBoundingClientRect(); if (!a || !b || !c) { shut(); return; } effect('page', .5); a.animate([{ transform: 'none', opacity: 1 }, { opacity: 1, offset: .75 }, { transform: `translate(${b.left + b.width / 2 - c.left - c.width / 2}px, ${b.top + b.height / 2 - c.top - c.height / 2}px) scale(${b.width / c.width})`, opacity: 0 }], { duration: 340, easing: 'cubic-bezier(.4, 0, .4, 1)', fill: 'forwards' }).onfinish = shut; };
  const turn = () => { effect('page', .6); attic.set({ back: !back }); };
  if (!span) return null;
  return (
    <Over label={`${t.name}的明信片`} dim onClose={away} onStep={step}>
      <div ref={ref} className="at-card" style={put(r)}>
        <div key={`${no}`} className={cx('at-in', came === 'next' && 'next', came === 'prev' && 'prev')}>
          <div className={cx('at-both', back && 'back')}>
            <button type="button" className="at-face" onClick={turn} tabIndex={back ? -1 : 0} aria-label={`${t.name}，翻过来`}><img src={faceOf(no)} alt="" draggable={false} style={{ height: r.pic.h }} /><span><b>{t.name}</b><em>{t.says}</em></span></button>
            <div className="at-back" inert={!back} onClick={(e) => { if (!(e.target as HTMLElement).closest('button, textarea')) turn(); }}><Back key={lineKey(span)} span={span} spans={spans} w={r.w} /></div>
          </div>
        </div>
      </div>
      <nav className="al-under at-under" style={{ left: r.x, top: r.y + r.h + 12, width: r.w }}><button type="button" disabled={!before} onClick={() => step(-1)}>{before && <><Icon name="chevron" size={16} />{TERMS[before - 1].name}</>}</button><button type="button" disabled={!after} onClick={() => step(1)}>{after && <>{TERMS[after - 1].name}<Icon name="chevron" size={16} /></>}</button></nav>
    </Over>
  );
}
/** Where the card stands when it looks out of the drawer. */
function lifted(d: DOMRect | null): DOMRect | null { return d && new DOMRect(d.left + d.width * .06, d.top - d.width * .42, d.width * .88, d.width * .55); }

function Back({ span, spans, w }: { span: Span; spans: Span[]; w: number }) {
  const t = TERMS[span.no - 1], [is] = useState(() => told(span)), line = cards.use((c) => c.lines[lineKey(span)] ?? ''), [text, set] = useState(line), now = useRef(text); now.current = text;
  useEffect(() => () => writeLine(span, now.current), []); // eslint-disable-line
  return (
    <div className={cx('at-post', w < 560 && 'slim')} style={{ fontSize: Math.max(11.5, Math.min(15, w / 56)) }}>
      <section>
        <h2>{t.name}</h2><p className="num">{span.year} 年 {said(span.from)} 到 {said(span.to)}</p>
        <textarea value={text} maxLength={MOST_WORDS} spellCheck={false} placeholder="写一句" aria-label={`${t.name}，写一句`} onChange={(e) => set(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.blur(); } }} onBlur={() => writeLine(span, text)} />
        <footer><button type="button" className="say" onClick={() => go('journal', { tab: is.month })}>翻到那些天</button>{spans.length > 1 && spans.slice(0, 4).map((s) => <button key={s.year} type="button" className="say num" aria-checked={s === span} role="radio" onClick={() => attic.set({ year: s.year })}>{s.year}</button>)}</footer>
      </section>
      <section>
        <Stamp no={span.no} name={t.name} day={span.from} year={span.year} />
        {(is.heard >= 60 || is.focus >= 60) && <p className="sum">{is.heard >= 60 && <>听了 {long(is.heard)}</>}{is.heard >= 60 && is.focus >= 60 && <br />}{is.focus >= 60 && <>专注 {long(is.focus)}</>}</p>}
        <ul>{[0, 1, 2].map((i) => { const a = is.albums[i]; return <li key={i}>{a && <><Cover src={a.cover} title={a.title} artist={a.artists[0]} tint={a.tint} /><button type="button" className="clip" disabled={!a.id} onClick={() => a.id && go('album', { id: a.id })}>{a.title}</button><span className="clip">{names(a.artists)}</span></>}</li>; })}</ul>
      </section>
    </div>
  );
}

/** A small stamp cut out of the picture, with the postmark of the day the term began. */
const EDGE = (() => { const w = 92, h = 112, r = 2.5, nx = 11, ny = 13, sx = w / nx, sy = h / ny; let d = 'M0 0'; const run = (n: number, dx: number, dy: number) => { for (let i = 0; i < n; i++) { const g = Math.hypot(dx, dy), a = (g / 2 - r) / g, x = dx, y = dy; d += `l${x * a} ${y * a}a${r} ${r} 0 0 0 ${x / g * r * 2} ${y / g * r * 2}l${x * a} ${y * a}`; } }; run(nx, sx, 0); run(ny, 0, sy); run(nx, -sx, 0); run(ny, 0, -sy); return `${d}Z`; })();
function Stamp({ no, name, day, year }: { no: number; name: string; day: string; year: number }) {
  const w = 82 * 1040 / 585, eye = Math.max(0, Math.min(1, (TERMS[no - 1].eye * w - 41) / (w - 82 + .001)));
  return (
    <svg className="at-stamp" viewBox="-52 -4 148 120" aria-hidden="true">
      <path d={EDGE} fill="#fbf5e8" /><path d={EDGE} fill="none" stroke="rgba(60, 40, 24, .28)" strokeWidth=".7" />
      <svg x="7" y="7" width="78" height="82" viewBox="0 0 78 82" preserveAspectRatio="none"><image href={faceOf(no)} x={-eye * (w - 78)} y="0" width={w} height="82" preserveAspectRatio="xMidYMid slice" /></svg>
      <text x="8" y="103" fontSize="11.5" fontWeight="700">{name}</text><text x="84" y="103" fontSize="8.500" textAnchor="end">心流小屋</text>
      <g className="mark" transform="rotate(-11 -13 62)" fill="none" stroke="currentColor"><circle cx="-13" cy="62" r="34" strokeWidth="1.5" /><circle cx="-13" cy="62" r="23.5" strokeWidth=".9" /><path id={`arc${no}`} d="M-38.500 62a25.500 25.500 0 0 1 51 0" stroke="none" />
        <g fill="currentColor" stroke="none" fontWeight="700" textAnchor="middle"><text x="-13" y="66.500" fontSize="13">{Number(day.slice(5, 7))}.{Number(day.slice(8))}</text><text fontSize="7.800" letterSpacing="2"><textPath href={`#arc${no}`} startOffset="50%">{name}</textPath></text><text x="-13" y="93" fontSize="7">{year}</text></g></g>
    </svg>
  );
}
