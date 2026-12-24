// A print with its white border: small on a page, larger when it comes out of the camera, large when it is held up.
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from '../ui/index.tsx';
import { LONGEST, clockOf, dateOf, lineOf, type Shot } from './model.ts';
import { picOf, roomName, write } from './state.ts';

export const nameOf = (s: Shot): string => (s.kind === 'photo' ? roomName(s.room) : '可颂');
export const wordsOn = (s: Shot): string => lineOf(s, nameOf(s));
export const smallOn = (s: Shot): string => `${dateOf(s.at)}　${s.kind === 'cat' ? '可颂' : `${clockOf(s.at)}${s.song || s.text ? `　${roomName(s.room)}` : ''}`}`; // the line above says the room when it has nothing else to say

/** The line under the picture. One writes straight onto the border; what the camera would have put there shows until then. */
export function Line({ shot, onWriting }: { shot: Shot; onWriting?: (on: boolean) => void }) {
  const [text, set] = useState(shot.text), now = useRef(text), who = useRef(shot); now.current = text; who.current = shot;
  useEffect(() => set(shot.text), [shot.text]); useEffect(() => () => write(who.current, now.current), []); // also when the print is put away in mid-sentence. One Line belongs to one print: give it a key
  const key = (e: KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.blur(); } };
  return <input value={text} maxLength={LONGEST} spellCheck={false} aria-label="写在照片上" placeholder={lineOf({ ...shot, text: '' }, nameOf(shot))} onChange={(e) => set(e.target.value)} onKeyDown={key} onFocus={() => onWriting?.(true)} onBlur={() => { write(shot, text); onWriting?.(false); }} />;
}
/** `width` is that of the picture, in pixels. `shape` is width by height. */
export function Print({ shot, width, shape = 1.6, className, style, foot, over, onPick }: { shot: Shot; width: number; shape?: number; className?: string; style?: CSSProperties; foot: ReactNode; /** Lies on the picture. */ over?: ReactNode; onPick?: (el: HTMLElement) => void }) {
  const pic = <><img src={picOf(shot) || undefined} alt={wordsOn(shot)} draggable={false} decoding="async" />{over}</>, size = { width, height: Math.round(width / shape) };
  return <figure className={cx('al-print', className)} style={style} data-shot={shot.id} onClick={onPick && ((e) => { if (!(e.target as HTMLElement).closest('input, button')) onPick(e.currentTarget); })}>{onPick ? <button type="button" className="pic" style={size} aria-label={`看这张：${wordsOn(shot)}`} onClick={(e) => onPick(e.currentTarget.closest('figure')!)}>{pic}</button> : <div className="pic" style={size}>{pic}</div>}<figcaption>{foot}</figcaption></figure>;
}
