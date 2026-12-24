// Looking beyond the shelf, and who is signed in there. Each source searches and fails on its own; an answer to an older question is dropped.
import { bridge } from '../bridge/index.ts';
import { toast } from '../lib/bus.ts';
import { createStore } from '../lib/store.ts';
import type { Account, Album, MusicErrorCode, OnlineSource, Playlist, SearchKind, SearchPage, Track } from '../shared/types.ts';
import { codeOf, know, look } from './store.ts';
import { SOURCE, explain, failed } from './words.ts';

export interface Part<T> { list: T[]; state: 'loading' | 'ok' | 'error'; error?: string; code?: MusicErrorCode }
export interface Side { album: Part<Album>; track: Part<Track> }
export interface Mine { state: 'loading' | 'ok' | 'error'; at: number; albums: Album[]; playlists: Playlist[]; error?: string }
export interface RemoteState { q: string; /** null until the shell has answered. */ accounts: Account[] | null; sides: Partial<Record<OnlineSource, Side>>; mine: Partial<Record<OnlineSource, Mine>>; /** Whose sign-in window stands open. */ signing: OnlineSource | null }
export const remote = createStore<RemoteState>({ q: '', accounts: null, sides: {}, mine: {}, signing: null });
export const sources = (): OnlineSource[] => bridge.music.sources;

const pages = new Map<string, SearchPage>(), others = new Map<string, Promise<Album[]>>(), KINDS: SearchKind[] = ['album', 'track']; let token = 0;
/** Goes up whenever somebody signs in or out: what was asked before belongs to the one who was there then. */
let era = 0;
async function fetchPage(source: OnlineSource, kind: SearchKind, q: string): Promise<SearchPage> {
  const k = `${source}\n${kind}\n${q}`, hit = pages.get(k), my = era; if (hit) return hit;
  const r = await bridge.music.search(source, kind, q, 0); if (my === era) pages.set(k, r); if (pages.size > 80) pages.delete(pages.keys().next().value!); know(r.albums); return r;
}
const put = (s: OnlineSource, kind: SearchKind, f: (p: Part<Album> & Part<Track>) => Partial<Part<Album> | Part<Track>>) => remote.set((r) => { const side = r.sides[s]; return side ? { sides: { ...r.sides, [s]: { ...side, [kind]: { ...side[kind], ...f(side[kind] as never) } } } } : {}; });
const each = <T extends { id: string }>(list: T[]): T[] => { const ids = new Set<string>(); return list.filter((x) => !ids.has(x.id) && ids.add(x.id)); };

async function ask(source: OnlineSource, kind: SearchKind, q: string, my: number): Promise<void> {
  try { const r = await fetchPage(source, kind, q); if (my === token) put(source, kind, () => ({ list: each<never>((kind === 'album' ? r.albums : r.tracks) as never[]), state: 'ok', error: undefined, code: undefined })); }
  catch (e) { if (my === token) put(source, kind, () => ({ list: [], state: 'error', error: explain(e, source), code: codeOf(e) })); }
}
/** Start a new search on every service one is signed in to. The same words again change nothing. */
export function search(words: string, force = false): void {
  const q = words.trim().replace(/\s+/g, ' '); if (q === remote.get().q && !force) return; const my = ++token;
  if (!q) { remote.set({ q, sides: {} }); return; }
  const part = { state: 'loading' as const };
  // What is already on screen stays, dimmed, until the new answer is there.
  remote.set((r) => ({ q, sides: Object.fromEntries(connected().map((s) => [s, { album: { ...part, list: r.sides[s]?.album.list ?? [] }, track: { ...part, list: r.sides[s]?.track.list ?? [] } }])) }));
  for (const s of connected()) for (const k of KINDS) void ask(s, k, q, my);
}
export function retry(source: OnlineSource): void { const r = remote.get(), side = r.sides[source]; if (!side) return; for (const k of KINDS) if (side[k].state === 'error') { put(source, k, () => ({ state: 'loading', error: undefined })); void ask(source, k, r.q, token); } }

/** Words worth keeping: pressed enter, or something was opened from the results. */
export function remember(words: string): void { const q = words.trim(); if (q) look.set((l) => ({ recent: [q, ...l.recent.filter((x) => x !== q)].slice(0, 12) })); }
export const forget = (words?: string): void => look.set((l) => ({ recent: words == null ? [] : l.recent.filter((x) => x !== words) }));

// ---- accounts ------------------------------------------------------------------------------------------------------
/** false when the shell could not tell. */
export async function checkAccounts(): Promise<boolean> {
  const my = era; try { const accounts = sources().length ? await bridge.music.accounts() : []; if (my === era) remote.set({ accounts }); return true; } catch { remote.set((r) => ({ accounts: r.accounts ?? [] })); return false; }
}
const signedIn = (s: OnlineSource, a: Account[] | null): boolean => !!a?.some((x) => x.source === s && x.signedIn && !x.expired);
/** The services that will answer with something one can hear. */
export const connected = (a = remote.get().accounts): OnlineSource[] => sources().filter((s) => signedIn(s, a));
/** What the service answered to an account that came or went. The search forgets its words, so that they are asked anew by whoever looks. */
function settle(a: Account): void {
  const was = signedIn(a.source, remote.get().accounts); era++; remote.set((r) => ({ accounts: [...(r.accounts ?? []).filter((x) => x.source !== a.source), a] })); if (!was && !a.signedIn) return;
  token++; for (const m of [pages, others]) for (const k of [...m.keys()]) if (k.startsWith(`${a.source}\n`)) m.delete(k);
  remote.set((r) => ({ mine: { ...r.mine, [a.source]: undefined }, q: '', sides: {} }));
}
export async function signIn(source: OnlineSource): Promise<void> {
  if (remote.get().signing) return; remote.set({ signing: source });
  try { const a = await bridge.music.login(source); settle(a); if (a.signedIn) { toast(`${SOURCE[source]}登录好了`); void loadMine(source); } }
  catch (e) { toast(failed('没能登录', explain(e, source))); } finally { remote.set({ signing: null }); }
}
export async function signOut(source: OnlineSource): Promise<void> { try { settle(await bridge.music.logout(source)); } catch (e) { toast(failed('没能退出', explain(e, source))); } }
/** The person's own lists on a source. Kept for five minutes. */
export async function loadMine(source: OnlineSource, force = false): Promise<void> {
  const had = remote.get().mine[source]; if (had && (had.state === 'loading' || (!force && had.state === 'ok' && Date.now() - had.at < 3e5))) return;
  const old = { at: 0, albums: had?.albums ?? [], playlists: had?.playlists ?? [] }, wait: Mine = { state: 'loading', ...old }, set = (m: Mine) => remote.set((r) => ({ mine: { ...r.mine, [source]: m } })), done = (m: Mine) => { if (remote.get().mine[source] === wait) set(m); }; set(wait); // signed out meanwhile, nobody waits for it
  try { const m = await bridge.music.mine(source); know([...m.albums, ...m.playlists]); done({ state: 'ok', at: Date.now(), ...m }); } catch (e) { done({ state: 'error', ...old, error: explain(e, source) }); }
}

/** What else a source has by the first artist of an album. Empty when it cannot say. */
export function moreBy(a: Album): Promise<Album[]> {
  const name = a.artists[0]; if (!name || (a.source !== 'qq' && a.source !== 'netease') || !sources().includes(a.source)) return Promise.resolve([]);
  const k = `${a.source}\n${name}`; let p = others.get(k);
  if (!p) { p = fetchPage(a.source, 'album', name).then((r) => r.albums, () => { others.delete(k); return []; }); others.set(k, p); } return p;
}
