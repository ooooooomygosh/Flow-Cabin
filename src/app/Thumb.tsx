// A room as a small picture, in the light of the hour.
import { useState } from 'react';
import { hourNow, lightAt, scene } from '../scene/state.ts';
import type { SceneId, StyleId } from '../stage/types.ts';

const ART = import.meta.env.BASE_URL === '/' ? '/art' : './art';
export function Thumb({ id, style, width }: { id: SceneId; style?: StyleId; width: number }) {
  const s = scene.use((v) => ({ style: v.style, light: lightAt(hourNow(v.hour)) })), src = `${ART}/${style ?? s.style}/thumb/${id}-${s.light}.webp`, [gone, setGone] = useState<string>();
  return <div className="thumb" style={{ width, height: Math.round(width * 9 / 16) }}>{gone !== src && <img src={src} alt="" draggable={false} onError={() => setGone(src)} />}</div>;
}
