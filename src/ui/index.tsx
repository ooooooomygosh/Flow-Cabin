// Shared controls. Pages use these instead of drawing their own.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon, type IconName } from './icons.tsx';
import { on, type Events } from '../lib/bus.ts';
import { cloth } from '../lib/sleeve.ts';
export { Icon, type IconName } from './icons.tsx';

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');

/** Icon button. `label` is both the tooltip and the accessible name. */
export function IconButton({ icon, label, on: active, size = 20, className, onClick, disabled, style, tip = true }: { icon: IconName; label: string; on?: boolean; size?: number; className?: string; onClick?: (e: MouseEvent<HTMLButtonElement>) => void; disabled?: boolean; style?: CSSProperties; tip?: boolean }) {
  const [at, setAt] = useState<DOMRect | null>(null); const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hide = () => { clearTimeout(timer.current); setAt(null); };
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <>
      <button type="button" className={cx('ib', active && 'on', className)} style={style} aria-label={label} aria-pressed={active} disabled={disabled}
        onClick={(e) => { hide(); onClick?.(e); }} onPointerEnter={(e) => { const r = e.currentTarget.getBoundingClientRect(); if (tip) timer.current = setTimeout(() => setAt(r), 450); }} onPointerLeave={hide}>
        <Icon name={icon} size={size} />
      </button>
      {at && <Tip at={at}>{label}</Tip>}
    </>
  );
}
function Tip({ at, children }: { at: DOMRect; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null); const [p, setP] = useState<CSSProperties>({ visibility: 'hidden' });
  useLayoutEffect(() => { const r = ref.current!.getBoundingClientRect(); const up = at.top > 46; setP({ left: Math.max(6, Math.min(innerWidth - r.width - 6, at.left + at.width / 2 - r.width / 2)), top: up ? at.top - r.height - 8 : at.bottom + 8 }); }, [at]);
  return createPortal(<div ref={ref} className="tip" style={p}>{children}</div>, document.body);
}

export function Button({ children, icon, kind, onClick, disabled, title }: { children: ReactNode; icon?: IconName; kind?: 'main' | 'quiet' | 'warn'; onClick?: (e: MouseEvent<HTMLButtonElement>) => void; disabled?: boolean; title?: string }) {
  return <button type="button" className={cx('btn', kind)} onClick={onClick} disabled={disabled} title={title}>{icon && <Icon name={icon} size={16} />}{children}</button>;
}

/** 0…1 slider. `onInput` while dragging, `onChange` on release. `onDrag` says where the thumb is held, null once it is let go. `mark` draws a second quiet bar (buffered). `tip` shows `text` of the place under the pointer. */
export function Slider({ value, mark, onInput, onChange, onDrag, label, always, step = .02, className, style, text, tip }: { value: number; mark?: number; onInput?: (v: number) => void; onChange?: (v: number) => void; onDrag?: (v: number | null) => void; label: string; always?: boolean; step?: number; className?: string; style?: CSSProperties; text?: (v: number) => string; tip?: boolean }) {
  const [drag, setDrag] = useState<number | null>(null); const ref = useRef<HTMLDivElement>(null), note = useRef<HTMLElement>(null); const v = Math.max(0, Math.min(1, drag ?? value ?? 0));
  const at = (e: PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
  const hold = (n: number | null) => { setDrag(n); onDrag?.(n); };
  const point = (e: PointerEvent) => { const el = note.current; if (!el || !text) return; el.textContent = text(at(e)); const half = el.offsetWidth / 2 + 6; el.style.left = `${Math.max(half, Math.min(innerWidth - half, e.clientX)) - ref.current!.getBoundingClientRect().left}px`; }; // written straight to the page: it follows every move
  const key = (e: KeyboardEvent) => { const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? step : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -step : 0; if (!d) return; e.preventDefault(); e.stopPropagation(); const n = Math.max(0, Math.min(1, value + d)); onInput?.(n); onChange?.(n); };
  return (
    <div ref={ref} className={cx('sl', drag != null && 'drag', always && 'always', className)} style={style} role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} aria-valuetext={text?.(v)} onKeyDown={key}
      onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); const n = at(e); hold(n); onInput?.(n); point(e); }} onPointerMove={(e) => { point(e); if (drag == null) return; const n = at(e); hold(n); onInput?.(n); }}
      onPointerUp={(e) => { if (drag == null) return; onChange?.(at(e)); hold(null); }} onPointerCancel={() => hold(null)}>
      <i />{mark != null && <u style={{ transform: `scaleX(${Math.min(1, mark)})` }} />}<b style={{ transform: `scaleX(${v})` }} /><s style={{ transform: `translateX(${(v - 1) * 100}%)` }} />{tip && <em ref={note} className="num" aria-hidden="true" />}
    </div>
  );
}
export function Switch({ on: v, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) { return <button type="button" role="switch" className="sw" aria-checked={v} aria-label={label} onClick={() => onChange(!v)} />; }
export function Tabs<T extends string>({ value, items, onChange }: { value: T; items: { id: T; label: ReactNode }[]; onChange: (v: T) => void }) { return <div className="tabs" role="tablist">{items.map((i) => <button key={i.id} type="button" role="tab" aria-selected={i.id === value} onClick={() => onChange(i.id)}>{i.label}</button>)}</div>; }

/** Cover art. A record without a picture gets the cloth sleeve it has on the shelf, printed with title and artist; a small one shows the first letter. Give the album's title, so that every song of it looks the same. */
export function Cover({ src, title, artist, size, className, style, tint }: { src?: string; title?: string; artist?: string; size?: number; className?: string; style?: CSSProperties; tint?: string }) {
  const [seen, setSeen] = useState<{ src: string; s: 'ok' | 'no' } | null>(null), state = !src ? 'no' : seen?.src === src ? seen.s : 'wait'; // the result belongs to one address: a cached picture may load before any effect runs
  return (
    <div className={cx('cover', className)} style={{ width: size, background: tint, ...style }}>
      {src && state !== 'no' && <img src={src} alt="" className={state} crossOrigin="anonymous" draggable={false} decoding="async" loading="lazy" onLoad={() => setSeen({ src, s: 'ok' })} onError={() => setSeen({ src, s: 'no' })} />}
      {state === 'no' && (title ? <div className="no" style={{ background: cloth(title) }} aria-hidden="true"><b>{title}</b>{artist && <i>{artist}</i>}<s>{[...title][0]}</s></div> : <div className="no bare"><Icon name="disc" size={Math.max(14, Math.min(40, (size ?? 80) * .42))} /></div>)}
    </div>
  );
}

export interface MenuItem { label: string; icon?: IconName; run?: () => void; warn?: boolean; disabled?: boolean; line?: boolean; checked?: boolean }
/** Context or drop-down menu opened with `openMenu(event, items)`. */
let showMenu: ((m: { x: number; y: number; items: MenuItem[] } | null) => void) | null = null;
export function openMenu(e: { clientX: number; clientY: number; preventDefault(): void; stopPropagation(): void; currentTarget?: unknown }, items: MenuItem[]): void { e.preventDefault(); e.stopPropagation(); let x = e.clientX, y = e.clientY; if (!x && !y && e.currentTarget instanceof Element) { const r = e.currentTarget.getBoundingClientRect(); x = r.left; y = r.bottom; } showMenu?.({ x, y, items }); }
/** The menu of a button hangs under it, wherever on the button the hand was. */
export function menuUnder(e: MouseEvent<HTMLElement>, menu: MenuItem[] | ((at: Parameters<typeof openMenu>[0]) => void)): void { const el = e.currentTarget, r = el.getBoundingClientRect(), at = { clientX: r.left, clientY: r.bottom + 6, currentTarget: el, preventDefault: () => e.preventDefault(), stopPropagation: () => e.stopPropagation() }; if (typeof menu === 'function') menu(at); else openMenu(at, menu); }
/** The press that only puts the menu away does nothing else: whatever lies there was not meant. */
function swallow(e: Event): void {
  e.stopPropagation(); const eat = (c: Event) => { c.preventDefault(); c.stopPropagation(); done(); }, late = () => setTimeout(done), done = () => { removeEventListener('click', eat, true); removeEventListener('pointerup', late, true); removeEventListener('pointercancel', late, true); };
  addEventListener('click', eat, true); addEventListener('pointerup', late, true); addEventListener('pointercancel', late, true);
}
function MenuHost() {
  const [m, setM] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null); const ref = useRef<HTMLDivElement>(null); const [p, setP] = useState<CSSProperties>({});
  useEffect(() => { showMenu = setM; return () => { showMenu = null; }; }, []);
  useLayoutEffect(() => { if (!m || !ref.current) return; const r = ref.current.getBoundingClientRect(); setP({ left: Math.min(m.x, innerWidth - r.width - 8), top: m.y + r.height > innerHeight - 8 ? Math.max(8, m.y - r.height) : m.y }); ref.current.querySelector('button')?.focus({ preventScroll: true }); }, [m]);
  useEffect(() => { if (!m) return; const off = (e: Event) => { if (e.type === 'keydown') { const k = (e as globalThis.KeyboardEvent).key; if (k === 'Escape') { e.stopPropagation(); setM(null); } if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); const b = [...ref.current!.querySelectorAll('button:not(:disabled)')] as HTMLElement[]; const i = b.indexOf(document.activeElement as HTMLElement); b[(i + (k === 'ArrowDown' ? 1 : -1) + b.length) % b.length]?.focus(); } return; } if (e.target instanceof Node && ref.current?.contains(e.target)) return; setM(null); if (e.type === 'pointerdown' && !(e as globalThis.PointerEvent).button) swallow(e); }; addEventListener('pointerdown', off, true); addEventListener('keydown', off, true); addEventListener('blur', off); addEventListener('wheel', off, { capture: true, passive: true }); return () => { removeEventListener('pointerdown', off, true); removeEventListener('keydown', off, true); removeEventListener('blur', off); removeEventListener('wheel', off, true); }; }, [m]);
  if (!m) return null;
  return createPortal(<div ref={ref} className="menu scroll" role="menu" style={p}>{m.items.map((i, k) => i.line ? <hr key={k} /> : <button key={k} type="button" role="menuitem" disabled={i.disabled} className={cx(i.warn && 'warn')} onClick={() => { setM(null); i.run?.(); }}>{i.icon ? <Icon name={i.icon} size={16} /> : i.checked != null && <Icon name="check" size={16} style={{ opacity: i.checked ? 1 : 0 }} />}<span className="clip">{i.label}</span></button>)}</div>, document.body);
}
/** It lies in the top layer: also over a dialog and the veil of the search. */
function ToastHost() {
  const [t, setT] = useState<(Events['toast'] & { k: number }) | null>(null);
  useEffect(() => { let n = 0; let timer: ReturnType<typeof setTimeout>; const off = on('toast', (e) => { clearTimeout(timer); setT({ ...e, k: ++n }); timer = setTimeout(() => setT(null), e.action ? 6000 : 3200); }); return () => { off(); clearTimeout(timer); }; }, []);
  return t && <div key={t.k} className="toast" role="status" popover="manual" ref={(el) => { if (el && !el.matches(':popover-open')) el.showPopover(); }}><span>{t.text}</span>{t.action && <button type="button" onClick={() => { t.action!.run(); setT(null); }}>{t.action.label}</button>}</div>;
}
/** Mount once near the root. */
export function Hosts() { return <><MenuHost /><ToastHost /></>; }

export function Dialog({ title, onClose, children, width }: { title: string; onClose: () => void; children: ReactNode; width?: number }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const back = document.activeElement as HTMLElement | null; const f = box.current?.querySelector<HTMLElement>('input,textarea,.body button'); (f ?? box.current)?.focus(); const k = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }; addEventListener('keydown', k, true); return () => { removeEventListener('keydown', k, true); back?.focus?.(); }; }, []); // eslint-disable-line
  return createPortal(<div className="dialog" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><div ref={box} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} style={{ width: width && `min(${width}px, 92vw)` }}><header><h2>{title}</h2><IconButton icon="close" label="关闭" onClick={onClose} tip={false} /></header><div className="body scroll">{children}</div></div></div>, document.body);
}
