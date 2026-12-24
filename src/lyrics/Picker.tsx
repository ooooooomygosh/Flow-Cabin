// Another version of the words: search, a file from disk, or back to what was found by itself.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Icon, cx } from '../ui/index.tsx';
import { bridge } from '../bridge/index.ts';
import { toast } from '../lib/bus.ts';
import { names } from '../lib/format.ts';
import { player, useCurrent } from '../player/index.ts';
import type { LyricCandidate, RawLyrics, Track } from '../shared/types.ts';
import { decodeFile, parseLyrics, sniff } from './parse.ts';
import { chooseLyrics, chosenLyrics, lyrics, resetLyrics, useChosen } from './state.ts';

interface Found { raw: LyricCandidate; text: string[]; kind: string; diff: number | null }
/** Brackets such as (Live) or feat. only get in the way of a search. */
const plainTitle = (s: string) => s.replace(/[（(【[].*?[)）】\]]/g, ' ').replace(/\s(?:feat|ft)\.?\s.*$/i, '').replace(/\s+/g, ' ').trim() || s;
const queryFor = (t: Track | undefined) => (t ? [plainTitle(t.title), t.artists[0]].filter(Boolean).join(' ') : '');

/** Drop what cannot be read, and move versions of another length to the end without otherwise reordering. */
function sift(all: LyricCandidate[], length: number): Found[] {
  const seen = new Set<string>(), out: Found[] = [];
  for (const raw of all) {
    const p = parseLyrics(raw, { duration: raw.duration, title: raw.title, artists: raw.artist ? [raw.artist] : [] }); if (!p) continue;
    const text = p === 'instrumental' ? '' : p.lines.filter((l) => l.text).map((l) => l.text), key = p === 'instrumental' ? `${raw.from}~` : `${raw.from}${p.kind}${(text as string[]).join('')}`;
    if (seen.has(key)) continue; seen.add(key);
    out.push({ raw, text: p === 'instrumental' ? ['纯音乐，没有词'] : p.lines.map((l) => l.text), kind: p === 'instrumental' ? '' : { word: '逐字', line: '', plain: '没有时间' }[p.kind], diff: length && raw.duration ? Math.round(raw.duration - length) : null });
  }
  return out.map((x, i) => ({ x, i, far: x.diff != null && Math.abs(x.diff) > 8 ? 1 : 0 })).sort((a, b) => a.far - b.far || a.i - b.i).map((r) => r.x);
}
/** Only a version of clearly another length says so. */
const lengthNote = (d: number | null) => (d == null || Math.abs(d) <= 8 ? '' : `${d > 0 ? '长' : '短'} ${Math.abs(d) >= 90 ? `${Math.round(Math.abs(d) / 60)} 分钟` : `${Math.abs(d)} 秒`}`);

export function LyricPicker({ onClose }: { onClose: () => void }) {
  const [at, setAt] = useState(0), list = useRef<HTMLOListElement>(null), read = useRef<HTMLDivElement>(null);
  const now = useCurrent(), t = useRef(now).current, own = useChosen(t?.id ?? null), [q, setQ] = useState(() => queryFor(t));
  const [state, setState] = useState<{ status: 'wait' | 'done' | 'failed'; all: LyricCandidate[] }>({ status: 'wait', all: [] }), turn = useRef(0), file = useRef<HTMLInputElement>(null);
  const length = t?.duration || player.get().duration || 0, found = useMemo(() => sift(state.all, length), [state.all, length]);
  const search = async (query: string) => {
    const mine = ++turn.current; if (!t || !query.trim()) { setState({ status: 'done', all: [] }); return; }
    setState({ status: 'wait', all: [] });
    try { const all = await bridge.music.lyricCandidates(t, query.trim()); if (mine === turn.current) setState({ status: 'done', all }); } catch { if (mine === turn.current) setState({ status: 'failed', all: [] }); }
  };
  useEffect(() => { void search(q); return () => { turn.current++; }; }, []); // eslint-disable-line
  useEffect(() => setAt(0), [found]); useEffect(() => { if (read.current) read.current.scrollTop = 0; }, [at, found]);
  // Another song started while the window was open: what is on the list no longer fits.
  useEffect(() => { if (now?.id !== t?.id) onClose(); }, [now?.id]); // eslint-disable-line

  const use = async (raw: RawLyrics) => {
    if (!t) return; const before = chosenLyrics(t.id);
    try { await chooseLyrics(t.id, raw); } catch { toast('这份里没有读到歌词，换一份试试'); return; }
    onClose(); toast('歌词换好了', { label: '换回去', run: () => { if (before) void chooseLyrics(t.id, before); else resetLyrics(t.id); } });
  };
  const open = async (f: File | undefined) => { if (!f) return; if (f.size > 4e6) { toast('这个文件太大，不像歌词，换一个试试'); return; } const text = decodeFile(new Uint8Array(await f.arrayBuffer())); await use({ format: sniff(text), text, from: '自己的文件' }); };

  const key = (e: KeyboardEvent) => { const n = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: found.length - 1 }[e.key]; if (n == null || !found.length) return; e.preventDefault(); e.stopPropagation(); const to = Math.max(0, Math.min(found.length - 1, n)); setAt(to); list.current?.querySelectorAll('button')[to]?.focus(); };
  const note = state.status === 'wait' ? '正在找' : state.status === 'failed' ? '没连上找歌词的地方，看看网络' : !found.length ? '没有找到，只留歌名再试试' : '', shown = found[Math.min(at, found.length - 1)];

  return (
    <div className="ly-pick" role="dialog" aria-label={lyrics.get().status === 'ok' ? '换一份歌词' : '找歌词'}>
      <h2>{lyrics.get().status === 'ok' ? '换一份' : '找歌词'}</h2>
      <form onSubmit={(e) => { e.preventDefault(); void search(q); }}><Icon name="search" size={16} /><input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && e.nativeEvent.isComposing) e.preventDefault(); if (e.key === 'ArrowDown') key(e); }} placeholder="歌名或歌手" aria-label="歌名或歌手" spellCheck={false} /></form>
      {note ? <div className="ly-note" role="status"><p>{note}</p>{state.status === 'failed' && <button type="button" className="say" onClick={() => void search(q)}>再试一次</button>}</div> : <>
        <ol ref={list} className="scroll" onKeyDown={key}>{found.map((f, i) => (
          <li key={i}><button type="button" className={cx(i === at && 'on')} tabIndex={i === at ? 0 : -1} onPointerMove={() => { if (i !== at) setAt(i); }} onFocus={() => setAt(i)} onClick={() => void use(f.raw)}>
            <b className="clip">{f.raw.title || t?.title}</b><span className="clip">{[f.raw.artist || names(t?.artists), lengthNote(f.diff) || f.raw.from].filter(Boolean).join('　')}</span>
          </button></li>))}</ol>
        <div ref={read} className="ly-read scroll">{shown?.text.map((l, i) => <p key={i}>{l}</p>)}</div></>}
      <footer>
        <button type="button" className="say" onClick={() => file.current?.click()} disabled={!t}>用自己的文件</button>
        {own && t && <button type="button" className="say" onClick={() => { resetLyrics(t.id); onClose(); }}>换回原来的</button>}
        {!note && shown && <span className="num">{[shown.kind, shown.raw.from].filter(Boolean).join('　')}</span>}
        <input ref={file} type="file" hidden accept=".lrc,.ttml,.xml,.qrc,.yrc,.txt" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ''; }} />
      </footer>
    </div>
  );
}
