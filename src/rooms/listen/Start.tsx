// With nothing on the turntable a slip of paper lies in front of it: 放歌, and which record that will be. As soon as one is on, the player and the turntable are enough.
import { useMemo } from 'react';
import { useCurrent } from '../../player/index.ts';
import { Card } from '../../scene/pin.tsx';
import { lastHeard, putSomethingOn } from './start.ts';

export function Start() {
  const on = !!useCurrent(), last = useMemo(() => (on ? null : lastHeard()), [on]);
  if (on) return null;
  return (
    <Card at={[846, 756]} side="below" gap={0} className="slip li-start">
      <button type="button" className="do" onClick={() => void putSomethingOn()}>放歌</button>
      {last && <p className="clip">{last.album ?? last.title}</p>}
    </Card>
  );
}
