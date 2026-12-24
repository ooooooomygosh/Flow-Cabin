// 搜索: one field over whatever is there. One's own music answers with every letter, the services a moment later and always below it, and nobody is taken anywhere until something is chosen.
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon, IconButton, cx, openMenu } from '../ui/index.tsx';
import { bridge } from '../bridge/index.ts';
import { go, nav } from '../app/nav.ts';
import { player } from '../player/index.ts';
import { toast } from '../lib/bus.ts';
import { mmss } from '../lib/format.ts';
import type { Album, OnlineSource, Playlist, Track } from '../shared/types.ts';
import { Art, Mosaic, sleeveOf } from '../library/kit.tsx';
import { mosaic } from '../library/model.ts';
import { SOURCE, albumMenu, explain, failed, playRecord, playSong, queueUp, toAlbum, toArtist, toPlaylist, trackMenu, whyNot } from '../library/actions.ts';
import { playPlaylist, playlistMenu } from '../library/lists.ts';
import { library, loadAlbum, look, owned } from '../library/store.ts';
import { checkAccounts, connected, forget, loadMine, remember, remote, retry, search, sources, type Side } from '../library/remote.ts';
import { find, closeFind, openFind, write } from './open.ts';
import { news, part, type Kind, type Person } from './seek.ts';
import { answers, heardLately, warm } from './mine.ts';
import './find.css';
export { openFind } from './open.ts';

/** How it is chosen: opened or played, put next, or played where opening would be the usual thing. */
type How = 'go' | 'next' | 'play';
interface Row { id: string; kind: Kind | 'word' | 'act'; title: string; sub?: string; sleeve?: ReactNode; end?: string; /** Why it cannot be played. */ no?: string | null; /** What Enter does with it. */ does?: string; /** From the words before these. */ old?: boolean; run(how: How): void; menu?(e: MouseEvent): void; drop?(): void }
interface Block { id: string; title?: string; rows: Row[]; say?: string }

const NAME: Record<Kind, string> = { song: '歌', album: '专辑', person: '歌手', list: '歌单' }, FEW: Record<Kind, number> = { song: 6, album: 4, person: 3, list: 3 }, MANY = 60;
const WAIT = 280; // ms of quiet before the services are asked
const KEY = bridge.platform === 'mac' || (bridge.platform === 'web' && /Mac/.test(navigator.platform)) ? '⌘' : 'Ctrl ', people = (names: string[]) => names.join(' / ');

const toAccounts = () => { closeFind(); go('settings', { tab: 'accounts' }); };
const songRow = (t: Track, at = ''): Row => ({ id: `${at}song ${t.id}`, kind: 'song', title: t.title, sub: [people(t.artists), t.album !== t.title && t.album].filter(Boolean).join('　'), sleeve: <Art {...sleeveOf(t)} />, end: t.duration ? mmss(t.duration) : undefined, no: whyNot(t), does: '播放', run: (how) => { if (how === 'next') queueUp([t], 'next'); else void playSong(t); }, menu: (e) => openMenu(e, trackMenu(e, [t], { play: () => { closeFind(); void playSong(t); } })) });
const albumRow = (a: Album, at = ''): Row => ({ id: `${at}album ${a.id}`, kind: 'album', title: a.title, sub: [people(a.artists), a.year].filter(Boolean).join('　'), sleeve: <Art src={a.cover} title={a.title} artist={a.artists[0]} px={96} />, does: '打开', run: (how) => { if (how === 'go') toAlbum(a.id); else if (how === 'play') void playRecord(a); else void loadAlbum(a.id).then((x) => queueUp(x.tracks ?? [], 'next'), (e: unknown) => toast(failed(`《${a.title}》没能打开`, explain(e, a.source)))); }, menu: (e) => albumMenu(e, a) });
const personRow = (p: Person): Row => ({ id: `person ${p.name}`, kind: 'person', title: p.name, sub: [p.albums && `${p.albums} 张唱片`, p.songs && `${p.songs} 首歌`].filter(Boolean).join('　'), sleeve: <Art src={p.cover} title={p.name} px={96} />, does: '打开', run: () => toArtist(p.name) });
const listRow = (p: Playlist): Row => ({ id: `list ${p.id}`, kind: 'list', title: p.title, sub: `${p.tracks?.length ?? p.trackCount ?? 0} 首`, sleeve: <Mosaic covers={mosaic(p.tracks ?? [])} src={p.cover} title={p.title} px={96} />, does: '打开', run: (how) => { if (how === 'go') toPlaylist(p.id); else void playPlaylist(p, how); }, menu: (e) => openMenu(e, playlistMenu(p)) });
const ROW = { song: songRow, album: albumRow, person: personRow, list: listRow } as unknown as Record<Kind, (x: unknown) => Row>;

/** Mounted once near the root. It stays a moment after it was closed, to fade. */
export function Find() {
  const open = find.use((s) => s.open), [there, stay] = useState(open);
  useEffect(() => { if (open) { stay(true); return; } const t = setTimeout(() => stay(false), 160); return () => clearTimeout(t); }, [open]);
  useEffect(() => warm(), []); useEffect(() => nav.subscribe((s, p) => { if (s.view !== p.view || s.id !== p.id) closeFind(); }), []);
  return (open || there) && createPortal(<Sheet open={open} />, document.body);
}

function Sheet({ open }: { open: boolean }) {
  const { q, asked } = find.use(), field = useRef<HTMLInputElement>(null), list = useRef<HTMLDivElement>(null), words = q.trim().replace(/\s+/g, ' ');
  const [chosen, choose] = useState<{ q: string; id: string } | null>(null), [wide, widen] = useState<{ q: string; kinds: Kind[] }>({ q: '', kinds: [] });
  const accounts = remote.use((r) => r.accounts), on = connected(accounts), mine = library.use(), theirs = remote.use((r) => r.mine);

  // The cursor is in the field before the first picture of it is drawn.
  useLayoutEffect(() => { field.current!.focus({ preventScroll: true }); field.current!.select(); }, [asked]);
  useEffect(() => { if (!sources().length) return; if (!accounts) void checkAccounts(); for (const s of on) void loadMine(s); }, [on.join()]); // eslint-disable-line
  useEffect(() => { if (!words) { search(''); return; } if (!on.length) return; const t = setTimeout(() => search(words), WAIT); return () => clearTimeout(t); }, [words, on.join()]); // eslint-disable-line

  const own = useMemo<Block[]>(() => (words ? answers(words, MANY).map((g) => {
    const few = wide.q === words && wide.kinds.includes(g.kind) ? MANY : g.aside ? 3 : FEW[g.kind], left = Math.min(g.total, MANY) - few;
    return { id: g.kind, title: NAME[g.kind], rows: [...g.list.slice(0, few).map(ROW[g.kind]), ...(left > 0 ? [{ id: `more ${g.kind}`, kind: 'act' as const, title: `还有 ${g.total - few} ${{ song: '首', album: '张', person: '位', list: '个' }[g.kind]}`, run: () => widen((w) => ({ q: words, kinds: [...(w.q === words ? w.kinds : []), g.kind] })) }] : [])] };
  }) : []), [words, wide, mine, theirs]); // eslint-disable-line
  const net = useNet(words, on, own), start = useStart(!words);
  const link: Row | null = sources().length && accounts && !on.length ? { id: 'link', kind: 'act', title: '连上 QQ 音乐或网易云，能找到更多', run: toAccounts } : null;
  const none = !!words && !own.length && !net.some((b) => b.rows.length), blocks: Block[] = words ? [...(none && !on.length ? [{ id: 'none', rows: [], say: `没有找到“${words}”` }] : []), ...own, ...net, ...(link ? [{ id: 'link', rows: [link] }] : [])] : start;

  const rows = blocks.flatMap((b) => b.rows), at = chosen?.q === words ? rows.findIndex((r) => r.id === chosen.id) : -1, now = at >= 0 ? rows[at] : words ? rows.find((r) => r.kind !== 'act' && !r.no && !r.old) : undefined;
  const pick = (r: Row, how: How) => { if (r.kind === 'act' || r.kind === 'word') { r.run(how); return; } if (r.no && how !== 'go') return; if (words) remember(words); if (how !== 'next') closeFind(); r.run(how); };
  const move = (by: number) => { const i = now ? rows.indexOf(now) : by > 0 ? -1 : rows.length, to = rows[Math.max(0, Math.min(rows.length - 1, i + by))]; if (!to) return; choose({ q: words, id: to.id }); requestAnimationFrame(() => list.current?.querySelector('.now')?.scrollIntoView({ block: 'nearest' })); };
  useEffect(() => { list.current?.scrollTo(0, 0); }, [words]);

  const key = useRef<(e: KeyboardEvent) => void>(null); key.current = (e) => {
    if (e.isComposing || e.keyCode === 229 || document.querySelector('.menu')) return; const mod = e.metaKey || e.ctrlKey, eat = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.key === 'Escape') { eat(); closeFind(); return; }
    if (mod && /^[fk]$/i.test(e.key)) { eat(); openFind(); return; }
    const by = { ArrowDown: 1, ArrowUp: -1, PageDown: 6, PageUp: -6 }[e.key]; if (by && !mod) { eat(); move(by); return; }
    if (e.key === 'Enter') { eat(); if (e.repeat) return; if (now) pick(now, mod ? 'next' : 'go'); else if (words && on.length) search(words, true); return; }
    if (e.key === 'Tab') { eat(); return; } // everything here is reached with the arrows
    if (!mod) { if (e.target !== field.current) field.current?.focus({ preventScroll: true }); e.stopPropagation(); } // the letters belong to the field and not to the room behind it
  };
  useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => key.current!(e); addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true); }, [open]);

  return (
    <div className={cx('dialog fi', !open && 'out')} onPointerDown={(e) => { if (e.target === e.currentTarget) closeFind(); }}>
      <div role="dialog" aria-modal="true" aria-label="搜索" onPointerDown={(e) => { if (e.target !== field.current) e.preventDefault(); }}>
        <div className="fi-field"><Icon name="search" size={19} />
          <input ref={field} value={q} onChange={(e) => write(e.target.value)} placeholder="歌名、专辑、歌手，打拼音也行" spellCheck={false} autoComplete="off" role="combobox" aria-label="找什么" aria-expanded={rows.length > 0} aria-controls="fi-list" aria-activedescendant={now && `fi ${now.id}`} />
          {q && <IconButton icon="close" label="清空" size={16} tip={false} onClick={() => openFind('')} />}
        </div>
        <div ref={list} className="fi-list scroll" id="fi-list" role="listbox" aria-label="找到的">
          {blocks.map((b) => <section key={b.id} role="group" aria-label={b.title}>{b.title && <h3>{b.title}</h3>}{b.rows.map((r) => <Line key={r.id} r={r} q={words} now={r === now} over={() => choose({ q: words, id: r.id })} pick={pick} />)}{b.say && <p role="status">{b.say}</p>}</section>)}
        </div>
        {now && now.kind !== 'act' && now.kind !== 'word' && <footer aria-hidden="true"><span>↑↓ 选</span><span>回车 {now.does}</span>{now.kind !== 'person' && <span>{KEY}回车 下一首放</span>}<span>Esc 关上</span></footer>}
      </div>
    </div>
  );
}

/** What the services say, one block for each in the order they answered, so that nothing that stands there is pushed down by a later one. */
function useNet(words: string, on: OnlineSource[], own: Block[]): Block[] {
  const { q, sides } = remote.use((r) => ({ q: r.q, sides: r.sides })), came = useRef<{ q: string; list: OnlineSource[] }>({ q: '', list: [] });
  return useMemo(() => {
    if (!words || !on.length) return []; if (came.current.q !== q) came.current = { q, list: [] };
    const done = (s: Side | undefined) => !!s && s.album.state !== 'loading' && s.track.state !== 'loading', old = q !== words, line = came.current.list; for (const s of on) if (!old && done(sides[s]) && !line.includes(s)) line.push(s);
    const seen = new Set(own.flatMap((b) => b.rows.map((r) => r.id))), had = new Map<string, boolean>(), records = new Map<string, boolean>(), out: Block[] = [], waits = old || line.length < on.length;
    for (const s of [...line, ...on.filter((x) => !line.includes(x))]) {
      const side = sides[s]; if (!side) continue; const stale = old || !done(side);
      const songs = news(side.track.list.filter((t) => !seen.has(`song ${t.id}`)), had, 6), albums = news(side.album.list.filter((a) => !seen.has(`album ${a.id}`)), records, 4);
      const rows: Row[] = [...songs.map((t) => songRow(t, 'net ')), ...albums.map((a) => ({ ...albumRow(a, 'net '), sub: [`专辑　${people(a.artists)}`, a.year].filter(Boolean).join('　') }))].map((r) => ({ ...r, old: stale }));
      const bad = !stale && (side.track.state === 'error' ? side.track.error : side.album.state === 'error' && !rows.length ? side.album.error : null); if (bad) rows.push((side.track.code ?? side.album.code) === 'login' ? { id: `door ${s}`, kind: 'act', title: '去登录', sub: bad, run: toAccounts } : { id: `again ${s}`, kind: 'act', title: '再试一次', sub: bad, run: () => retry(s) });
      if (rows.length) out.push({ id: `net ${s}`, title: SOURCE[s], rows });
    }
    if (waits) out.push({ id: 'wait', rows: [], say: '正在网上找' }); else if (!out.length) out.push({ id: 'wait', rows: [], say: own.length ? '网上没有更多了' : `没有找到“${words}”` });
    return out;
  }, [words, on.join(), own, q, sides]); // eslint-disable-line
}

/** Before a letter is typed: what was looked for and what was heard last. Somebody new sees what is on the shelf. */
function useStart(wanted: boolean): Block[] {
  const recent = look.use((l) => l.recent), song = player.use((s) => s.queue[s.index]?.id), mine = library.use((s) => s.shelf);
  return useMemo(() => {
    if (!wanted) return []; const heard = heardLately(6, song);
    const words: Row[] = recent.slice(0, 4).map((w) => ({ id: `word ${w}`, kind: 'word', title: w, run: () => openFind(w), drop: () => forget(w) }));
    return [...(words.length ? [{ id: 'words', title: '最近找过', rows: words }] : []), ...(heard.length ? [{ id: 'heard', title: '刚听过', rows: heard.map((t) => songRow(t)) }] : !words.length || recent.length < 3 ? [{ id: 'shelf', title: '唱片架上', rows: owned().slice(0, 6).map((a) => albumRow(a)) }] : [])];
  }, [wanted, recent, song, mine]);
}

/** The letters that answered stand out from the rest of the name. */
function Marked({ text, q }: { text: string; q: string }) { const p = q ? part(text, q) : null; return p ? <Fragment>{text.slice(0, p[0])}<mark>{text.slice(...p)}</mark>{text.slice(p[1])}</Fragment> : text; }

function Line({ r, q, now, over, pick }: { r: Row; q: string; now: boolean; over: () => void; pick: (r: Row, how: How) => void }) {
  const real = r.kind !== 'act' && r.kind !== 'word', spins = r.kind === 'album' || r.kind === 'list', only = (f: () => void) => (e: MouseEvent) => { e.stopPropagation(); f(); };
  return (
    <div id={`fi ${r.id}`} role="option" aria-selected={now} aria-disabled={!!r.no || undefined} className={cx('fi-row', r.kind, now && 'now', !!r.no && 'no', r.old && 'old')} onPointerMove={(e) => { if (!now && (e.movementX || e.movementY)) over(); }} onClick={(e) => pick(r, e.metaKey || e.ctrlKey ? 'next' : 'go')} onContextMenu={r.menu}>
      {r.kind === 'word' && <Icon name="search" size={14} />}{r.sleeve && <span className="fi-art">{r.sleeve}{!r.no && (spins || r.kind === 'song') && <button type="button" tabIndex={-1} aria-label={`放《${r.title}》`} onClick={only(() => pick(r, 'play'))}><Icon name="play" size={15} /></button>}</span>}
      <span className="fi-name"><b className="clip"><Marked text={r.title} q={real ? q : ''} /></b>{r.sub && <i className="clip"><Marked text={r.sub} q="" /></i>}</span>
      {real && !r.no && r.kind !== 'person' && <button type="button" tabIndex={-1} className="fi-next" onClick={only(() => pick(r, 'next'))}>下一首放</button>}
      {r.no ? <em>{r.no}</em> : r.end ? <em className="num">{r.end}</em> : real && <em>{r.does}</em>}
      {r.drop && <IconButton icon="close" label="不记它" size={13} tip={false} onClick={only(r.drop)} />}
    </div>
  );
}
