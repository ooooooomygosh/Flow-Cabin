// A printed ticket: the journey on the left, the stub with the station on the right. Everything is in em, so one drawing serves the hand and the trunk.
import type { CSSProperties, Ref } from 'react';
import { cx } from '../../ui/index.tsx';
import { HOME, LINES, lineOf } from './lines.ts';
import type { Ticket } from './tickets.ts';
import { Vignette } from './Vignette.tsx';

const two = (n: number) => String(n).padStart(2, '0'), clock = (t: number) => { const d = new Date(t); return `${two(d.getHours())}:${two(d.getMinutes())}`; };
export const dated = (t: number) => { const d = new Date(t); return `${d.getFullYear()}.${two(d.getMonth() + 1)}.${two(d.getDate())}`; };
export function TicketPaper({ t, punched = true, className, style, ref }: { t: Ticket; punched?: boolean; className?: string; style?: CSSProperties; ref?: Ref<HTMLDivElement> }) {
  const line = lineOf(t.line);
  return (
    <div ref={ref} className={cx('tk', punched && 'punched', className)} data-tint={LINES.indexOf(line) % 6} style={style}><div className="tk-paper">
      <div className="tk-main">
        <p className="tk-top"><b>{line.name}</b><span className="num">{dated(t.from)}</span></p>
        <p className="tk-way"><b>{HOME}</b><svg viewBox="0 0 40 8" aria-hidden="true"><path d="M0 4h36M32 1l4.500 3L32 7" fill="none" stroke="currentColor" strokeWidth="1" /></svg><b>{t.to}</b></p>
        <p className="tk-note">{t.note}</p>
        <p className="tk-foot num"><span>{clock(t.from)} 开</span><span>{clock(t.till)} 到</span><b>{t.min} 分钟</b></p>
        <Vignette line={t.line} />
      </div>
      <div className="tk-stub"><b className={cx([...t.to].length > 2 && 'long')}>{t.to}</b><i className="num">{String(t.no).padStart(4, '0')}</i></div>
    </div></div>
  );
}
