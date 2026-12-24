// The album: what is in it, the camera that fills it, and 可颂 who turns up in it by himself.
import { createStore } from '../lib/store.ts';
import { persist } from '../lib/persist.ts';
import { on, toast } from '../lib/bus.ts';
import { effect } from '../ambience/index.ts';
import { current, player } from '../player/index.ts';
import { focus } from '../focus/index.tsx';
import { been, go, isScene, nav } from '../app/nav.ts';
import { shown, theStage, wake } from '../scene/look.ts';
import { scene } from '../scene/state.ts';
import { ROOMS } from '../rooms/index.ts';
import type { SceneId } from '../stage/types.ts';
import { keep, type Kept } from './keep.ts';
import { LONGEST, catId, pick, readMoments, readPhoto, shots, spreadOf, wholeRecord, yearOf, type Moment, type Photo, type Shot } from './model.ts';

const ART = import.meta.env.BASE_URL === '/' ? '/art' : './art';
export const album = createStore<{ /** The photos have been read. */ ready: boolean; photos: Photo[]; cats: Moment[] }>({ ready: false, photos: [], cats: [] });
export const roomName = (id: SceneId): string => ROOMS[id]?.name ?? '小屋';
export const inside = (): Shot[] => { const s = album.get(); return shots(s.photos, s.cats); };

const pics = new Map<string, Blob>(), urls = new Map<string, string>();
/** Address of the picture. The same one as long as the photo is in the album. */
export function picOf(s: Shot): string {
  if (s.kind === 'cat') return `${ART}/cards/cat-${String(s.no).padStart(2, '0')}.webp`;
  let u = urls.get(s.id); const b = pics.get(s.id); if (!u && b) urls.set(s.id, (u = URL.createObjectURL(b))); return u ?? '';
}

let opened = false;
/** Reads the album. Called by whoever shows some of it first; later calls do nothing. */
export function openUp(): void {
  if (opened) return; opened = true;
  persist(album, 'album', (s) => ({ cats: s.cats }), (d) => ({ cats: readMoments(d.cats) }));
  void keep.all().catch(() => []).then((all) => {
    const got: Photo[] = []; for (const v of all) { const p = readPhoto(v), pic = (v as Kept | null)?.pic; if (p && pic instanceof Blob && !pics.has(p.id)) { pics.set(p.id, pic); got.push(p); } }
    album.set((s) => ({ ready: true, photos: [...s.photos, ...got] })); // one may have been taken while the others were read
  });
}

// ---- the camera ----------------------------------------------------------------------------------------------------
/** Prints on their way into the album, and a number that goes up with every click of the shutter. */
export const out = createStore<{ prints: { id: string; /** Still dark when it comes out. */ fresh: boolean }[]; click: number }>({ prints: [], click: 0 });
export const leave = (id: string): void => out.set((s) => ({ prints: s.prints.filter((p) => p.id !== id) }));

const blob = (c: HTMLCanvasElement, q: number) => new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', q));
/** About 100 KB: detailed rooms are pressed a little harder than quiet ones. */
async function press(c: HTMLCanvasElement): Promise<Blob | null> { let b: Blob | null = null; for (const q of [.86, .78, .68, .56]) { b = await blob(c, q); if (!b || b.size <= 112_000) break; } return b; }
let last = -Infinity, came = -Infinity; shown.subscribe((s, p) => { if (s.at && s.at !== p.at) came = performance.now(); });
/** Takes a photo of the room one is in. null when there is no room to be seen or the film is still moving. */
export async function takePhoto(): Promise<Photo | null> {
  const stage = theStage(), room = shown.get().at, now = performance.now(); if (!stage || !room || !isScene(nav.get().view) || now - last < 900) return null;
  openUp(); last = now; wake(1500); effect('switch'); if (stage.moving && now - came < 6000) stage.frame(1.2); // one room still fades into the next: on to its end, behind the shutter
   const c = stage.snap(1280), t = current(), at = Date.now(); out.set((s) => ({ click: s.click + 1 }));
  const pic = await press(c); if (!pic) { toast('这张没拍下来，再试一次'); return null; }
  const p: Photo = { id: at.toString(36), at, room, text: '', ...(t && player.get().playing ? { song: { title: t.title, artist: t.artists.join(' / ') } } : {}) };
  pics.set(p.id, pic); album.set((s) => ({ photos: [p, ...s.photos] })); effect('page', .7); out.set((s) => ({ prints: [...s.prints.slice(-1), { id: p.id, fresh: true }] }));
  keep.put({ ...p, pic }).catch(() => toast('照片没存下来，磁盘可能满了')); return p;
}

// ---- writing on them, taking them out ------------------------------------------------------------------------------
export function write(s: Shot, text: string): void {
  const t = text.trim().slice(0, LONGEST); if (t === s.text) return;
  if (s.kind === 'cat') { album.set((a) => ({ cats: a.cats.map((m) => (catId(m) === s.id ? { ...m, text: t || undefined } : m)) })); return; }
  album.set((a) => ({ photos: a.photos.map((p) => (p.id === s.id ? { ...p, text: t } : p)) })); const p = album.get().photos.find((x) => x.id === s.id), pic = pics.get(s.id); if (p && pic) keep.put({ ...p, pic }).catch(() => toast('刚才写的没存下来'));
}
/** Out of the album and off the disk. Until the word at the foot of the window is gone it can be put back. */
export function remove(s: Shot): void {
  if (s.kind === 'cat') { const mark = (gone?: true) => album.set((a) => ({ cats: a.cats.map((m) => (catId(m) === s.id ? { ...m, gone } : m)) })); mark(true); toast('拿掉了', { label: '放回去', run: () => mark() }); return; }
  const p = album.get().photos.find((x) => x.id === s.id), pic = pics.get(s.id), u = urls.get(s.id); if (!p || !pic) return;
  album.set((a) => ({ photos: a.photos.filter((x) => x.id !== s.id) })); leave(s.id); pics.delete(s.id); urls.delete(s.id); if (u) setTimeout(() => URL.revokeObjectURL(u), 1000);
  void keep.del(s.id).catch(() => {}); toast('拿掉了', { label: '放回去', run: () => { pics.set(p.id, pic); album.set((a) => ({ photos: [...a.photos, p] })); keep.put({ ...p, pic }).catch(() => toast('照片没存下来，磁盘可能满了')); } });
}

// ---- the open album ------------------------------------------------------------------------------------------------
export const book = createStore<{ open: boolean; /** The year on its spine; null is the one that is running. */ year: number | null; spread: number; /** The print held up. */ held: string | null }>({ open: false, year: null, spread: 0, held: null });
/** Opens the album in the attic, at one print if `id` is given. */
export function openAlbum(id: string | null = null): void { out.set({ prints: [] }); const all = inside(), s = all.find((x) => x.id === id), year = s && yearOf(s.at) !== yearOf(Date.now()) ? yearOf(s.at) : null; book.set({ open: true, year, held: s ? id : null, spread: s ? spreadOf(all.filter((x) => yearOf(x.at) === yearOf(s.at)).indexOf(s)) : 0 }); if (nav.get().view !== 'days') go('days'); }

// ---- 可颂 -----------------------------------------------------------------------------------------------------------
/** Something came to an end that was worth staying for. Now and then there is a picture of the cat afterwards; nobody says why. */
export function afterwards(): void {
  setTimeout(() => {
    openUp(); if (focus.get().mode === 'focus') return; // never into a session
    const room = shown.get().at ?? been.get().last, no = pick(album.get().cats, room, Date.now(), Math.random(), undefined, scene.get().white); if (no == null) return;
    const m: Moment = { no, at: Date.now() }; album.set((s) => ({ cats: [...s.cats, m] })); if (!document.hidden && shown.get().at && isScene(nav.get().view)) out.set((s) => ({ prints: [...s.prints.slice(-1), { id: catId(m), fresh: false }] }));
  }, 1800);
}
let watching = false;
/** Listens for what is finished: a session, a break, a whole record. A journey tells it by itself (afterwards()). */
export function watch(): void {
  if (watching) return; watching = true; openUp(); const done = new Set<string>(); let sat = Infinity;
  on('focus:end', (e) => { if (e.finished && e.seconds >= 600) afterwards(); }); on('break:start', () => { sat = Date.now(); }); on('break:end', () => { if (Date.now() - sat >= 120_000) afterwards(); sat = Infinity; });
  on('track:end', (e) => { if (!e.finished) return; done.add(e.track.id); if (wholeRecord(done, player.get().queue, e.track)) { done.clear(); afterwards(); } });
  nav.subscribe((s, p) => { if (s.view !== p.view && isScene(s.view) && s.view !== 'days' && book.get().open) book.set({ open: false, held: null }); }); // walked into another room: it is closed when one comes back
}
