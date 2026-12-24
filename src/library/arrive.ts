// Music comes to the shelf: a folder that was chosen, or files dropped anywhere on the window. Whoever brought it is told what has arrived and can hear it at once.
import { bridge } from '../bridge/index.ts';
import { toast } from '../lib/bus.ts';
import { go } from '../app/nav.ts';
import { playTracks } from '../player/index.ts';
import type { LibrarySnapshot } from '../shared/types.ts';
import { whatCame } from './model.ts';
import { opener, playRecord } from './actions.ts';
import { library } from './store.ts';

/** A scan sends many shelves; what came is known when it has ended. */
const settled = () => new Promise<void>((done) => { if (!library.get().local.scanning) { done(); return; } const off = library.subscribe((s) => { if (!s.local.scanning) { off(); done(); } }); });

/** `nothing`: what to say when all of it was here before. The browser version keeps the files itself and has said by then whatever went wrong. */
async function bring(ask: () => Promise<LibrarySnapshot | null>, nothing: string): Promise<'came' | 'none'> {
  const had = new Set(library.get().local.tracks.map((t) => t.id)), local = await ask(); if (!local) return 'none';
  library.set({ local }); await settled(); const came = whatCame(had, library.get().local);
  if (!came) { if (bridge.platform !== 'web') toast(nothing); return 'came'; }
  const { songs, record } = came; toast(came.text, { label: '去听', run: () => { if (record) void playRecord(record); else void playTracks(songs, Math.max(0, opener(songs)), { kind: 'tracks', title: '刚放上的' }); go('listen'); } });
  return 'came';
}
export async function addFolder(): Promise<void> { try { await bring(() => bridge.library.addFolder(), '这个文件夹里没找到新的音乐'); } catch { toast('这个文件夹打不开，看看它还在不在、让不让读'); } }
export async function addFiles(files: File[]): Promise<void> { const r = await bring(() => bridge.library.addDropped(files), '这些歌已经在架上了').catch(() => 'none'); if (r === 'none' && bridge.platform !== 'web') toast('这里面没有能放的音乐'); }
