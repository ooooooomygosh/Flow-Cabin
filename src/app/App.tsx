import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Hosts, cx } from '../ui/index.tsx';
import { bridge } from '../bridge/index.ts';
import { AlbumPage, LibraryPage, PlaylistPage, QueuePanel, addFiles, library } from '../library/index.tsx';
import { Subtitle } from '../lyrics/index.tsx';
import { DaysPage } from '../days/index.tsx';
import { Find } from '../find/index.tsx';
import { Tag } from '../focus/Tag.tsx';
import { SettingsPage, settings } from '../settings/index.tsx';
import { Prints } from '../album/index.tsx';
import { Outside } from '../outside/index.tsx';
import { SceneView } from '../scene/SceneView.tsx';
import { player, useCurrent } from '../player/index.ts';
import { toast } from '../lib/bus.ts';
import { Dock } from './dock/Dock.tsx';
import { dock } from './dock/body.ts';
import { useCommands, useIdle } from './keys.ts';
import { useStays } from '../focus/told.ts';
import { back, isPlace, isScene, nav, seen, sideNow } from './nav.ts';
import { Safe } from './Safe.tsx';
import { Strip } from './Strip.tsx';
import './app.css';

export function App() {
  const s = nav.use(), scene = isScene(s.view), stays = useStays() && isPlace(s.view) && !s.arriving, [full, setFull] = useState(false), quiet = scene && (s.idle || !!s.arriving) && !s.panel;
  useCommands(); useIdle();
  useEffect(() => bridge.library.onChange((local) => library.set({ local })), []);
  useEffect(() => bridge.window.onFullscreen(setFull), []); useEffect(() => dock.quiet(quiet, stays), [quiet, stays]);
  return (
    <div className={cx('app', bridge.platform, full && 'full', quiet && 'quiet', s.arriving && 'arriving', sideNow(s) > 0 && 'beside', s.view === 'settings' && 'wide')}>
      <Safe at={s.view}><SceneView hidden={!seen(s.view)} /></Safe>
      <Safe at={s.view}><Prints /></Safe>
      {isPlace(s.view) && <Sung />}
      {s.view === 'journal' && <Safe onBreak={() => { back(); toast('这一页没能打开'); }}><DaysPage /></Safe>}
      {!seen(s.view) && <main className="page" key={s.view + (s.id ?? '')}><Safe onBreak={() => { back(); toast('这一页没能打开'); }}>{s.view === 'library' && <LibraryPage />}{s.view === 'album' && <AlbumPage id={s.id!} />}{s.view === 'playlist' && <PlaylistPage id={s.id!} />}</Safe></main>}
      {s.view === 'settings' && <><div className="room-again" onClick={back} /><aside className="panel" aria-label="设置"><Safe onBreak={() => { back(); toast('这一页没能打开'); }}><SettingsPage /></Safe></aside></>}
      {s.panel && <aside className="panel" key={s.panel} aria-label={s.panel === 'outside' ? '窗外' : '接下来'}><Safe onBreak={() => { nav.set({ panel: null }); toast('没能打开'); }}>{s.panel === 'outside' ? <Outside /> : <QueuePanel />}</Safe></aside>}
      <Safe at={s.view}><Strip /></Safe>
      <Safe at={s.view}><Tag /></Safe>
      <Bar />
      <Drop />
      <Safe at={s.view}><Find /></Safe>
      <Hosts />
    </div>
  );
}
/** The line being sung, at the foot of the room while the hands are still: with the controls there, that place is theirs.
 *  It leaves when the music has been paused for a while. */
function Sung() { const playing = player.use((p) => p.playing), song = useCurrent()?.id, wanted = settings.use((x) => x.subtitle); return wanted && <div className={cx('sub', !playing && 'still')}><Safe at={song}><Subtitle /></Safe></div>; }
/** Something wrong with one song takes the player away for as long as that song is on. */
function Bar() { return <Safe at={useCurrent()?.id}><Dock /></Safe>; }

/** Music can be dropped anywhere. One stays where one is and may go and listen. */
function Drop() {
  const [over, setOver] = useState(false), depth = useRef(0);
  useEffect(() => {
    const files = (e: Event) => (e as unknown as DragEvent).dataTransfer?.types.includes('Files'), end = () => { depth.current = 0; setOver(false); };
    const enter = (e: Event) => { if (files(e)) { depth.current++; setOver(true); } }, leave = (e: Event) => { if (files(e) && --depth.current <= 0) end(); }, hold = (e: Event) => { if (files(e)) e.preventDefault(); };
    const drop = async (e: Event) => {
      if (!files(e)) return; e.preventDefault(); end(); const f = [...(e as unknown as DragEvent).dataTransfer.files]; if (!f.length) return;
      await addFiles(f);
    };
    const all = [['dragenter', enter], ['dragleave', leave], ['dragover', hold], ['drop', drop]] as const; for (const [k, f] of all) addEventListener(k, f as EventListener); return () => { for (const [k, f] of all) removeEventListener(k, f as EventListener); };
  }, []);
  return over && <div className="drop"><p>松手，把音乐放上唱片架</p></div>;
}
