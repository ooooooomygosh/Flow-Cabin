// 添加音乐: the folders the music comes from, and the one place where they are added, moved and taken away. Files dropped on the window end up here as well.
import { useState } from 'react';
import { Button, Dialog, Icon, IconButton } from '../ui/index.tsx';
import { go } from '../app/nav.ts';
import { bridge, isDesktop } from '../bridge/index.ts';
import { toast } from '../lib/bus.ts';
import type { LibrarySnapshot } from '../shared/types.ts';
import { connected, remote, sources } from './remote.ts';
import { addFolder } from './arrive.ts';
import { library, rescan } from './store.ts';

const tail = (p: string) => p.split(/[\\/]/).filter(Boolean).at(-1) ?? p;
/** What went wrong, in the words of whoever knows, with a plain fallback. */
const why = (e: unknown, plain: string) => { const m = (e as Error)?.message; return m && /[\u4e00-\u9fff]/.test(m) ? m : plain; };

export function Folders({ close }: { close: () => void }) {
  const s = library.use((l) => l.local), [ask, setAsk] = useState<string | null>(null), [busy, setBusy] = useState(false), p = s.progress, net = remote.use((r) => sources().length > 0 && !connected(r.accounts).length);
  const run = async (job: () => Promise<LibrarySnapshot | null>, fail: string) => { if (busy) return; setBusy(true); try { const local = await job(); if (local) library.set({ local }); } catch (e) { toast(why(e, fail)); } setBusy(false); };
  const act = async (job: () => Promise<void>) => { if (busy) return; setBusy(true); await job(); setBusy(false); }; // these say themselves what came of it
  if (ask) return (
    <Dialog key="ask" title={`移除“${tail(ask)}”`} width={420} onClose={() => setAsk(null)}><p>{isDesktop ? '这里面的歌会从唱片架上拿走。文件还在原处，不会删。' : '这里面的歌会从浏览器里删掉。电脑上的原文件不受影响。'}</p>
      <div className="lib-answer"><Button kind="quiet" onClick={() => setAsk(null)}>算了</Button><Button kind="main" onClick={() => { const f = ask; setAsk(null); void run(() => bridge.library.removeFolder(f), '没能移除，过一会儿再试'); }}>移除</Button></div></Dialog>
  );
  return (
    <Dialog key="all" title="添加音乐" width={520} onClose={close}>
      <p>把歌或者文件夹拖进窗口就行，在哪一页都可以。也可以在这里选。</p>
      <div className="lib-answer"><Button kind="main" icon="folder" disabled={busy || s.scanning} onClick={() => void act(addFolder)}>选文件夹</Button>{s.folders.length > 0 && <Button kind="quiet" icon="refresh" disabled={busy || s.scanning} onClick={() => void act(rescan)}>重新读一遍</Button>}{s.scanning ? <span className="num" role="status">{p?.total ? `正在读 ${p.done} / ${p.total}` : '正在找音乐文件'}</span> : s.tracks.length > 0 && <span className="num">现在有 {s.tracks.length} 首</span>}</div>
      {s.folders.length > 0 && <ul className="lib-folders">{s.folders.map((f) => { const away = s.missing?.includes(f); return <li key={f}><Icon name="folder" size={18} /><span className="two"><b className="clip">{tail(f)}</b>{f !== tail(f) && <span className="clip" title={f}>{f}</span>}</span>{away && <><i>没有接上</i>{bridge.library.moveFolder && <Button kind="quiet" disabled={busy || s.scanning} onClick={() => void run(() => bridge.library.moveFolder!(f), '没能换过去，过一会儿再试')}>搬到哪里了</Button>}</>}<IconButton icon="close" label={`移除“${tail(f)}”`} size={15} disabled={busy} onClick={() => setAsk(f)} /></li>; })}</ul>}
      {net && <p className="lib-net">在 QQ 音乐或网易云里有收藏？<button type="button" onClick={() => go('settings', { tab: 'accounts' })}>连上它们</button></p>}
    </Dialog>
  );
}
