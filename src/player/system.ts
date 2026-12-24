// The world outside the window: media keys and the system's now-playing card, the shell, and the loudspeakers.
import { bridge } from '../bridge/index.ts';
import { names } from '../lib/format.ts';
import type { Store } from '../lib/store.ts';
import type { Track } from '../shared/types.ts';
import type { PlayerState } from './index.ts';

interface Commands { play(): void; pause(): void; next(): void; prev(): void; seek(s: number): void; position(): number }

/** The system refuses covers from custom addresses, so they are drawn into a plain picture first. In ordinary memory: reading one back from
 *  the graphics card would hold the page until everything the room has queued there is done. */
async function picture(src: string): Promise<string | null> {
  try {
    const img = new Image(); img.crossOrigin = 'anonymous'; img.decoding = 'async'; img.src = src; await img.decode();
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d', { willReadFrequently: true }); if (!g) return null;
    const w = img.naturalWidth || 512, h = img.naturalHeight || 512, s = Math.min(w, h); g.drawImage(img, (w - s) / 2, (h - s) / 2, s, s, 0, 0, 512, 512);
    const b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.88)); return b && URL.createObjectURL(b);
  } catch { return null; }
}

export function connectSystem(store: Store<PlayerState>, cmd: Commands): void {
  const session = navigator.mediaSession as MediaSession | undefined; let shown: Track | undefined, art: string | null = null, job = 0;
  const trackOf = (s: PlayerState): Track | undefined => s.queue[s.index];
  const place = () => {
    const s = store.get(), len = s.duration; if (!session?.setPositionState) return;
    try { if (len > 0) session.setPositionState({ duration: len, playbackRate: 1, position: Math.max(0, Math.min(len, cmd.position())) }); else session.setPositionState(); } catch { /* the browser is stricter than the file */ }
  };
  const card = (t: Track) => { if (session) session.metadata = new MediaMetadata({ title: t.title, artist: names(t.artists), album: t.album ?? '', artwork: art ? [{ src: art, sizes: '512x512', type: 'image/jpeg' }] : [] }); };
  const shell = (s: PlayerState) => { const t = trackOf(s); bridge.media.nowPlaying(t ? { title: t.title, artist: names(t.artists), album: t.album, cover: t.cover, playing: s.playing } : null); };
  const actions: [MediaSessionAction, (d: MediaSessionActionDetails) => void][] = [
    ['play', cmd.play], ['pause', cmd.pause], ['stop', cmd.pause], ['nexttrack', cmd.next], ['previoustrack', cmd.prev],
    ['seekbackward', (d) => cmd.seek(cmd.position() - (d.seekOffset ?? 10))], ['seekforward', (d) => cmd.seek(cmd.position() + (d.seekOffset ?? 10))], ['seekto', (d) => { if (d.seekTime != null) cmd.seek(d.seekTime); }],
  ];
  if (session) for (const [name, run] of actions) try { session.setActionHandler(name, run); } catch { /* not known here */ }

  const update = (s: PlayerState, prev: PlayerState | null) => {
    const t = trackOf(s), fresh = t?.id !== shown?.id || t?.cover !== shown?.cover;
    if (fresh) {
      shown = t; const id = ++job, old = art; art = null; if (old) setTimeout(() => URL.revokeObjectURL(old), 10_000);
      if (t) { card(t); if (t.cover) void picture(t.cover).then((u) => { if (id !== job) { if (u) URL.revokeObjectURL(u); return; } art = u; if (u) card(t); }); } else if (session) session.metadata = null;
    }
    if (fresh || s.playing !== prev?.playing) { if (session) session.playbackState = !t ? 'none' : s.playing ? 'playing' : 'paused'; shell(s); place(); }
    // Position runs by itself in the system. Tell it only when our time is not where it would be.
    else if (s.duration !== prev?.duration || Math.abs(s.time - (prev?.time ?? 0)) > 1.5) place();
  };
  update(store.get(), null); store.subscribe(update);
}

/** Calls back when the loudspeaker or headphones in use have been taken away, so the music does not go on through the laptop. */
export function watchOutputs(lost: () => void): void {
  const md = navigator.mediaDevices as MediaDevices | undefined; if (!md?.enumerateDevices) return;
  const look = async () => { const all = (await md.enumerateDevices().catch(() => [])).filter((d) => d.kind === 'audiooutput'), def = all.find((d) => d.deviceId === 'default'); return { groups: new Set(all.filter((d) => d.deviceId !== 'default').map((d) => d.groupId).filter(Boolean)), used: def?.groupId ?? '' }; };
  let before = look();
  md.addEventListener('devicechange', () => { const old = before; before = look(); void Promise.all([old, before]).then(([a, b]) => { if (a.used && a.used !== b.used && a.groups.has(a.used) && !b.groups.has(a.used)) lost(); }); });
}
