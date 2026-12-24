import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Hosts, cx } from '../ui/index.tsx';
import { bridge, isDesktop } from '../bridge/index.ts';
import { AlbumPage, LibraryPage, PlaylistPage, QueuePanel, library } from '../library/index.tsx';
import { Subtitle } from '../lyrics/index.tsx';
import { DaysPage } from '../days/index.tsx';
import { FocusPanel } from '../focus/index.tsx';
import { SettingsPage, settings } from '../settings/index.tsx';
import { Prints } from '../album/index.tsx';
import { SceneView } from '../scene/SceneView.tsx';
import { peek } from '../scene/look.ts';
import { player, useCurrent } from '../player/index.ts';
import { toast } from '../lib/bus.ts';
import { Dock } from './dock/Dock.tsx';
import { dock } from './dock/body.ts';
import { useCommands, useIdle } from './keys.ts';
import { back, go, isScene, nav } from './nav.ts';
import { Safe } from './Safe.tsx';
import { Strip } from './Strip.tsx';
import './app.css';

/** Scenes with writing of their own leave no room for the line of the song. */
const SILENT = new Set(['house', 'plan', 'shop', 'listen', 'days']);

export function App() {
  const s = nav.use(), scene = isScene(s.view), [full, setFull] = useState(false), away = peek.use(), quiet = scene && s.idle && !s.panel;
  useCommands(); useIdle();
  useEffect(() => bridge.library.onChange((local) => library.set({ local })), []);
  useEffect(() => bridge.window.onFullscreen(setFull), []); useEffect(() => dock.quiet(quiet), [quiet]);
  return (
    <div className={cx('app', bridge.platform, full && 'full', quiet && 'quiet', s.panel && 'beside')}>
      <Safe at={s.view}><SceneView hidden={!scene && !away.room} /></Safe>
      <Safe at={s.view}><Prints /></Safe>
      {scene && !SILENT.has(s.view) && <Sung />}
      {!scene && <main className={cx('page', away.page && 'away')} key={s.view + (s.id ?? '')}><Safe onBreak={() => { back(); toast('这一页没能打开'); }}>{s.view === 'library' && <LibraryPage />}{s.view === 'album' && <AlbumPage id={s.id!} />}{s.view === 'playlist' && <PlaylistPage id={s.id!} />}{s.view === 'journal' && <DaysPage />}{s.view === 'settings' && <SettingsPage />}</Safe></main>}
      {s.panel && <aside className="panel" key={s.panel}><Safe onBreak={() => { nav.set({ panel: null }); toast('没能打开'); }}>{s.panel === 'focus' ? <FocusPanel /> : <QueuePanel />}</Safe></aside>}
      <Safe at={s.view}><Strip /></Safe>
      <Bar />
      <Drop />
      <Hosts />
    </div>
  );
}
/** The line being sung, at the foot of the room while the hands are still: with the controls there, that place is theirs.
 *  It leaves when the music has been paused for a while. */
function Sung() { const playing = player.use((p) => p.playing), song = useCurrent()?.id, wanted = settings.use((x) => x.subtitle); return wanted && <div className={cx('sub', !playing && 'still')}><Safe at={song}><Subtitle /></Safe></div>; }
/** Something wrong with one song takes the player away for as long as that song is on. */
function Bar() { return <Safe at={useCurrent()?.id}><Dock /></Safe>; }

/** Music can be dropped anywhere. One stays where one is and may go and look. */
function Drop() {
  const [over, setOver] = useState(false), depth = useRef(0);
  useEffect(() => {
    const files = (e: Event) => (e as unknown as DragEvent).dataTransfer?.types.includes('Files'), end = () => { depth.current = 0; setOver(false); };
    const enter = (e: Event) => { if (files(e)) { depth.current++; setOver(true); } }, leave = (e: Event) => { if (files(e) && --depth.current <= 0) end(); }, hold = (e: Event) => { if (files(e)) e.preventDefault(); };
    const drop = async (e: Event) => {
      if (!files(e)) return; e.preventDefault(); end(); const f = [...(e as unknown as DragEvent).dataTransfer.files]; if (!f.length) return;
      const local = await bridge.library.addDropped(f).catch(() => null); if (local) library.set({ local }); if (!isDesktop) return; // the browser version says itself what it has found
      const { view, tab } = nav.get(); if (!local) toast('这里面没有能放的音乐'); else if (view === 'shop') return; /* they appear on the wall */ else toast('放上唱片架了', view === 'library' && tab === 'shelf' ? undefined : { label: '去看看', run: () => go('library', { tab: 'shelf' }) });
    };
    const all = [['dragenter', enter], ['dragleave', leave], ['dragover', hold], ['drop', drop]] as const; for (const [k, f] of all) addEventListener(k, f as EventListener); return () => { for (const [k, f] of all) removeEventListener(k, f as EventListener); };
  }, []);
  return over && <div className="drop"><p>松手，把音乐放上唱片架</p></div>;
}
