// 歌手: a name, and the records that belong to it.
import { useMemo, useRef } from 'react';
import { Invite, Nothing, openFrom, Sleeves } from './ShelfTab.tsx';
import { TrackTable } from './TrackTable.tsx';
import { Art, Rail, link, sleeveOf, useRestore, useWidth, useWindow } from './kit.tsx';
import { fit, flow, fold, matcher, type Artist } from './model.ts';
import { tintOf } from '../lib/tint.ts';
import { albumMenu, toArtist } from './actions.ts';
import { toFind } from '../rooms/shop/door.ts';
import { sources } from './remote.ts';

/** The label over the first record, the names under the rail, and the way down to the next artists. */
const GAP = 22, HEAD = 44, PAD = 6, CAP = 42, WANT = 150;

export function ArtistsTab({ artists, q }: { artists: Artist[]; q: string }) {
  const hits = useMemo(() => { if (!q.trim()) return artists; const hit = matcher(q); return artists.filter((a) => hit(a, () => [a.name])); }, [artists, q]);
  const one = q ? hits.find((a) => fold(a.name) === fold(q.trim())) ?? (hits.length === 1 ? hits[0] : null) : null;
  if (!artists.length) return <Invite tall />;
  if (one) return <OneArtist a={one} />;
  if (!hits.length) return <Nothing q={q} what="架上没有" />;
  return <List artists={hits} name={`artists-${q}`} />;
}

function List({ artists, name }: { artists: Artist[]; name: string }) {
  const host = useRef<HTMLDivElement>(null), width = useWidth(host), { cols, size } = fit(width || 1360, WANT, GAP), cell = size + CAP + GAP;
  const rows = useMemo(() => flow(artists.map((a) => a.albums.length), cols), [artists, cols]), edge = useMemo(() => { const e = [0]; for (const r of rows) e.push(e[e.length - 1] + HEAD + r[0].lines * cell + PAD); return e; }, [rows, cell]);
  const [a, b] = useWindow(host, rows.length, edge, 2); useRestore(name, width > 0);
  return (
    <div className="lib-people" ref={host} style={{ height: edge[edge.length - 1] }}>
      {width > 0 && rows.slice(a, b).map((r, k) => <div key={a + k} className="line" style={{ top: edge[a + k], height: edge[a + k + 1] - edge[a + k] - PAD }}>{r.map((g) => { const p = artists[g.i], loose = p.albums.length ? null : p.tracks[0]; return (
        <section key={p.name} style={{ left: g.col * (size + GAP), width: g.span * (size + GAP) - GAP }}>
          <header style={{ height: HEAD }}><h2 className="slip clip" title={p.name} {...link(() => toArtist(p.name))}>{p.name}</h2></header>
          {Array.from({ length: g.lines }, (_, n) => <Rail key={n} style={{ top: HEAD + n * cell + size }} />)}
          <div className="recs" style={{ gridTemplateColumns: `repeat(${g.span}, ${size}px)`, gap: GAP }}>
            {p.albums.map((x) => <div key={x.id} className="rec" style={{ height: size + CAP }} onPointerEnter={() => void tintOf(x.cover)} onClick={(e) => openFrom(e.currentTarget, x)} onContextMenu={(e) => albumMenu(e, x)}><Art src={x.cover} title={x.title} artist={p.name} tint={x.tint} style={{ width: size, height: size }} /><b className="clip" title={x.title}>{x.title}</b></div>)}
            {loose && <div className="rec" style={{ height: size + CAP }} onClick={() => toArtist(p.name)}><Art {...sleeveOf(loose)} px={384} style={{ width: size, height: size }} /><b className="clip">{p.tracks.length} 首歌</b></div>}
          </div>
        </section>
      ); })}</div>)}
    </div>
  );
}

function OneArtist({ a }: { a: Artist }) {
  return (
    <div className="lib-in lib-one">
      <header><h1 className="slip">{a.name}</h1>{sources().length > 0 && <button type="button" className="slip say" onClick={() => toFind(a.name, 'online')}>在网上找更多</button>}</header>
      {a.albums.length > 0 && <Sleeves items={a.albums} name={`artist-${a.name}`} focus />}
      {a.tracks.length > 0 && <><div className="lib-sheet"><h2>{a.tracks.length} 首歌</h2><TrackTable tracks={a.tracks} name={`artist-songs-${a.name}`} from={{ kind: 'tracks', title: a.name }} keep={false} /></div></>}
    </div>
  );
}
