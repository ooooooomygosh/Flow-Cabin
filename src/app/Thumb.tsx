// A room as a small picture, in the light outside, under snow or without it.
import { useState } from 'react';
import { hourNow, skyAt, scene } from '../scene/state.ts';
import type { SceneId, StyleId } from '../stage/types.ts';

const ART = import.meta.env.BASE_URL === '/' ? '/art' : './art';
export function Thumb({ id, style, width }: { id: SceneId; style?: StyleId; width: number }) {
  const s = scene.use((v) => ({ style: v.style, light: skyAt(hourNow(v.hour)), white: v.white })), src = `${ART}/${style ?? s.style}/thumb/${s.white ? '' : 'green/'}${id}-${s.light}.webp`, [gone, setGone] = useState<string>();
  return <div className="thumb" style={{ width, height: Math.round(width * 9 / 16) }}>{gone !== src && <img src={src} alt="" draggable={false} onError={() => setGone(src)} />}</div>;
}
