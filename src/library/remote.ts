// Looking beyond the shelf. Each source searches, pages and fails on its own; an answer to an older question is dropped.
import { bridge } from '../bridge/index.ts';
import { toast } from '../lib/bus.ts';
import { createStore } from '../lib/store.ts';
import type { Account, Album, MusicErrorCode, OnlineSource, Playlist, SearchKind, SearchPage, Track } from '../shared/types.ts';
import { explain, SOURCE } from './actions.ts';
import { codeOf, know, look } from './store.ts';

export interface Part<T> { list: T[]; page: number; more: boolean; state: 'loading' | 'ok' | 'error'; error?: string; code?: MusicErrorCode }
export interface Side { album: Part<Album>; track: Part<Track> }
export interface Mine { state: 'loading' | 'ok' | 'error'; at: number; albums: Album[]; playlists: Playlist[]; error?: string }
export interface RemoteState { q: string; /** null until the shell has answered. */ accounts: Account[] | null; sides: Partial<Record<OnlineSource, Side>>; mine: Partial<Record<OnlineSource, Mine>>; signing: OnlineSource | null; /** Album blocks that are unfolded. */ open?: Record<string, boolean> }
export const remote = createStore<RemoteState>({ q: '', accounts: null, sides: {}, mine: {}, signing: null });
export const sources = (): OnlineSource[] => bridge.music.sources;

const pages = new Map<string, SearchPage>(), KINDS: SearchKind[] = ['album', 'track']; let token = 0;
async function fetchPage(source: OnlineSource, kind: SearchKind, q: string, page: number): Promise<SearchPage> {
  const k = `${source}\n${kind}\n${page}\n${q}`, hit = pages.get(k); if (hit) return hit;
  const r = await bridge.music.search(source, kind, q, page); pages.set(k, r); if (pages.size > 80) pages.delete(pages.keys().next().value!); know(r.albums); return r;
}
const put = (s: OnlineSource, kind: SearchKind, f: (p: Part<Album> & Part<Track>) => Partial<Part<Album> | Part<Track>>) => remote.set((r) => { const side = r.sides[s]; return side ? { sides: { ...r.sides, [s]: { ...side, [kind]: { ...side[kind], ...f(side[kind] as never) } } } } : {}; });
const fresh = <T extends { id: string }>(have: T[], add: T[]): T[] => { const ids = new Set(have.map((x) => x.id)); return [...have, ...add.filter((x) => !ids.has(x.id) && ids.add(x.id))]; };

async function ask(source: OnlineSource, kind: SearchKind, q: string, page: number, my: number): Promise<void> {
  try {
    const r = await fetchPage(source, kind, q, page); if (my !== token) return;
    put(source, kind, (p) => ({ list: fresh<never>(page ? (p.list as never[]) : [], (kind === 'album' ? r.albums : r.tracks) as never[]), page, more: r.more, state: 'ok', error: undefined, code: undefined }));
  } catch (e) { if (my === token) put(source, kind, (p) => ({ list: page ? p.list : [], page, more: false, state: 'error', error: explain(e, source), code: codeOf(e) })); }
}
/** Start a new search on every source. The same words again change nothing. */
export function search(words: string, force = false): void {
  const q = words.trim().replace(/\s+/g, ' '); if (q === remote.get().q && !force) return; const my = ++token;
  if (!q) { remote.set({ q, sides: {} }); return; }
  const part = { list: [], page: 0, more: false, state: 'loading' as const };
  // What is already on screen stays, dimmed, until the new answer is there.
  remote.set((r) => ({ q, sides: Object.fromEntries(sources().map((s) => [s, { album: { ...part, list: r.sides[s]?.album.list ?? [] }, track: { ...part, list: r.sides[s]?.track.list ?? [] } }])) }));
  for (const s of sources()) for (const k of KINDS) void ask(s, k, q, 0, my);
}
export function more(source: OnlineSource, kind: SearchKind): void { const r = remote.get(), p = r.sides[source]?.[kind]; if (!p || p.state !== 'ok' || !p.more) return; put(source, kind, () => ({ state: 'loading' })); void ask(source, kind, r.q, p.page + 1, token); }
export function retry(source: OnlineSource): void { const r = remote.get(), side = r.sides[source]; if (!side) return; for (const k of KINDS) if (side[k].state === 'error') { const page = side[k].page; put(source, k, () => ({ state: 'loading', error: undefined })); void ask(source, k, r.q, page, token); } }

/** Words worth keeping: pressed enter, or something was opened from the results. */
export function remember(words: string): void { const q = words.trim(); if (q) look.set((l) => ({ recent: [q, ...l.recent.filter((x) => x !== q)].slice(0, 12) })); }
export const forget = (words?: string): void => look.set((l) => ({ recent: words == null ? [] : l.recent.filter((x) => x !== words) }));

// ---- accounts ------------------------------------------------------------------------------------------------------
export async function checkAccounts(): Promise<void> { if (!sources().length) { remote.set({ accounts: [] }); return; } try { remote.set({ accounts: await bridge.music.accounts() }); } catch { remote.set((r) => ({ accounts: r.accounts ?? [] })); } }
export const signedIn = (s: OnlineSource, a: Account[] | null): boolean => !!a?.some((x) => x.source === s && x.signedIn && !x.expired);
export async function signIn(source: OnlineSource): Promise<void> {
  if (remote.get().signing) return; remote.set({ signing: source });
  try { const a = await bridge.music.login(source); remote.set((r) => ({ accounts: [...(r.accounts ?? []).filter((x) => x.source !== source), a], mine: { ...r.mine, [source]: undefined } })); if (a.signedIn) { for (const k of [...pages.keys()]) if (k.startsWith(source)) pages.delete(k); const q = remote.get().q; if (q) search(q, true); void loadMine(source); } }
  catch (e) { toast(`${SOURCE[source]}没有登录上：${explain(e, source)}`); } finally { remote.set({ signing: null }); }
}
/** The person's own lists on a source. Kept for five minutes. */
export async function loadMine(source: OnlineSource, force = false): Promise<void> {
  const had = remote.get().mine[source]; if (had && (had.state === 'loading' || (!force && had.state === 'ok' && Date.now() - had.at < 3e5))) return;
  const set = (m: Mine) => remote.set((r) => ({ mine: { ...r.mine, [source]: m } })); set({ state: 'loading', at: 0, albums: had?.albums ?? [], playlists: had?.playlists ?? [] });
  try { const m = await bridge.music.mine(source); know([...m.albums, ...m.playlists]); set({ state: 'ok', at: Date.now(), ...m }); } catch (e) { set({ state: 'error', at: 0, albums: had?.albums ?? [], playlists: had?.playlists ?? [], error: explain(e, source) }); }
}

const others = new Map<string, Promise<Album[]>>();
/** What else a source has by the first artist of an album. Empty when it cannot say. */
export function moreBy(a: Album): Promise<Album[]> {
  const name = a.artists[0]; if (!name || (a.source !== 'qq' && a.source !== 'netease') || !sources().includes(a.source)) return Promise.resolve([]);
  const k = `${a.source}\n${name}`; let p = others.get(k);
  if (!p) { p = fetchPage(a.source, 'album', name, 0).then((r) => r.albums, () => { others.delete(k); return []; }); others.set(k, p); } return p;
}
