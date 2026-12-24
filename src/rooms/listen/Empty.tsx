// Nothing on the turntable: a slip in front of the empty sleeve.
import { useMemo } from 'react';
import { go } from '../../app/nav.ts';
import { dayNow } from '../../days/index.tsx';
import { addDays, type Play } from '../../days/model.ts';
import { dayAt } from '../../days/state.ts';
import { openAlbum } from '../../library/index.tsx';
import { playAlbum, playTracks } from '../../player/index.ts';
import type { Track } from '../../shared/types.ts';
import { Card } from '../../scene/pin.tsx';

/** The last song the days remember, looking back over two months. */
function lastHeard(): Track | null {
  const today = dayNow(), latest = (p: Play[]) => p.reduce<Play | null>((a, b) => (!a || b.at > a.at ? b : a), null);
  for (let i = 0; i < 60; i++) { const p = latest((i ? dayAt(addDays(today.key, -i)) : today).plays); if (p) return p.track; } return null;
}
async function again(t: Track): Promise<void> { const a = t.albumId ? await openAlbum(t.albumId) : null, i = a?.tracks?.findIndex((x) => x.id === t.id) ?? -1; if (a?.tracks?.length) void playAlbum(a, Math.max(0, i)); else void playTracks([t]); }

export function Empty() {
  const t = useMemo(lastHeard, []);
  return (
    <Card at={[446, 694]} side="below" gap={0} quiet className="slip li-empty">
      {t && <p className="clip">{t.album ?? t.title}</p>}
      {t && <button type="button" className="do" onClick={() => void again(t)}>放上次那张</button>}
      <button type="button" className={t ? 'say' : 'do'} onClick={() => go('shop')}>{t ? '另挑一张' : '挑一张放上去'}</button>
    </Card>
  );
}
