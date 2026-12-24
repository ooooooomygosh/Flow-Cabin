// One short line on a scrap of paper beside a thing, gone again by itself.
import { useEffect } from 'react';
import { Card } from '../../scene/pin.tsx';

export function Whisper({ at, text, side = 'above', onGone }: { at: [number, number]; text: string; side?: 'above' | 'below' | 'left' | 'right'; onGone: () => void }) {
  useEffect(() => { const t = setTimeout(onGone, 3600), off = () => onGone(); addEventListener('pointerdown', off, true); return () => { clearTimeout(t); removeEventListener('pointerdown', off, true); }; }, [text]);
  return <Card key={text} at={at} side={side} gap={8} className="slip whisper"><p role="status">{text}</p></Card>;
}
