// The browser's shelf: dropped or picked files are kept in IndexedDB, so they are still there tomorrow.
import type { LibrarySnapshot, RawLyrics, Track } from '../shared/types.ts';
import { toast } from '../lib/bus.ts';
import { idb } from './idb.ts';
import { findLyrics, problem } from './lrclib.ts';
import { hash, shelve, type Loose } from './shelve.ts';
import { decodeText, fromName, readTags, type Tags } from './tags.ts';

const AUDIO = /\.(mp3|m4a|aac|flac|ogg|oga|opus|wav|weba|webm)$/i, IMAGE = /^(cover|folder|front|album|封面)\.(jpe?g|png|webp)$/i;
const LOOSE = '拖进来的音乐';

interface Song extends Loose { id: string; path: string; root: string; at: number; coverId?: string; lyrics?: string; lrc?: string }
interface Item { file: File; path: string }

const songs = new Map<string, Song>(), covers = new Map<string, string>(), session = new Map<string, File>(), urls = new Map<string, string>();
const subs = new Set<(s: LibrarySnapshot) => void>();
let snap: LibrarySnapshot = { folders: [], tracks: [], albums: [], scanning: false }, loaded: Promise<void> | undefined, queue: Promise<unknown> = Promise.resolve();

const tell = () => { for (const f of [...subs]) f(snap); };
function rebuild(more: Partial<LibrarySnapshot> = {}): LibrarySnapshot {
  const list = [...songs.values()].sort((a, b) => a.at - b.at || a.path.localeCompare(b.path, 'zh-CN', { numeric: true }));
  const shelf = shelve(list.map((s) => ({ ...s, track: { ...s.track, cover: s.coverId && covers.get(s.coverId) } })));
  return (snap = { folders: [...new Set(list.map((s) => s.root))], ...shelf, scanning: false, ...more });
}
const load = () => (loaded ??= (async () => {
  for (const c of await idb.all<{ id: string; url: string }>('covers').catch(() => [])) covers.set(c.id, c.url);
  for (const s of await idb.all<Song>('songs').catch(() => [])) songs.set(s.id, s);
  rebuild();
})());

/** Covers become small data URLs: the shelf saves them, and an object URL would be dead after a reload. */
async function keepCover(blob: Blob): Promise<string | undefined> {
  try {
    const bytes = new Uint8Array(await blob.slice(0, 65536).arrayBuffer()); let s = `${blob.size}:`; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    const id = hash(s); if (covers.has(id)) return id;
    const img = await createImageBitmap(blob), k = Math.min(1, 640 / Math.max(img.width, img.height)), c = new OffscreenCanvas(Math.max(1, Math.round(img.width * k)), Math.max(1, Math.round(img.height * k))), g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height); img.close();
    const out = await c.convertToBlob({ type: 'image/webp', quality: .86 }), url = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = no; r.readAsDataURL(out); });
    covers.set(id, url); await idb.put('covers', id, { id, url }).catch(() => {}); return id;
  } catch { return undefined; }
}
const dirOf = (p: string) => p.split('/').slice(0, -1).join('/');
const stem = (p: string) => p.replace(/\.[^./]+$/, '');
const fileOf = async (id: string) => session.get(id) ?? (await idb.get<File>('files', id).catch(() => undefined));
/** A page learns no more of a file's place than was dropped: the same one comes once with its folder and once by itself. */
async function known({ file, path }: Item): Promise<Song | undefined> {
  for (const s of songs.values()) if ((s.path === path || s.path.endsWith(`/${path}`) || path.endsWith(`/${s.path}`)) && (await fileOf(s.id))?.size === file.size) return s;
}

function songOf(id: string, path: string, at: number, t: Tags): Song {
  const name = fromName(path);
  const track: Track = { id, source: 'local', title: t.title ?? name.title, artists: t.artists ?? name.artists ?? (t.albumArtist ? [t.albumArtist] : []), album: t.album, duration: t.duration, no: t.no ?? name.no, disc: t.disc, year: t.year, genre: t.genre, gain: t.gain, albumGain: t.albumGain, peak: t.peak };
  return { id, path, root: path.includes('/') ? path.split('/')[0] : LOOSE, dir: dirOf(path), at, albumArtist: t.albumArtist, lyrics: t.lyrics, track };
}
/** Files without a length in their header are asked through a media element. */
function measure(f: Blob): Promise<number | undefined> {
  return new Promise((done) => { const a = document.createElement('audio'), u = URL.createObjectURL(f), end = (v?: number) => { clearTimeout(t); a.removeAttribute('src'); URL.revokeObjectURL(u); done(v); }, t = setTimeout(end, 4000); a.preload = 'metadata'; a.onloadedmetadata = () => end(Number.isFinite(a.duration) ? a.duration : undefined); a.onerror = () => end(); a.src = u; });
}

async function add(items: Item[]): Promise<LibrarySnapshot | null> {
  await load();
  const audio = items.filter((i) => AUDIO.test(i.path) && i.file.size > 0), lrc = items.filter((i) => /\.lrc$/i.test(i.path)), art = new Map(items.filter((i) => IMAGE.test(i.file.name)).map((i) => [dirOf(i.path), i.file]));
  if (!audio.length && !lrc.length) { toast(items.length ? '这里面没有能放的音乐文件' : '没有读到文件，再试一次'); return null; }
  void navigator.storage?.persist?.().catch(() => {});
  let done = 0, last = 0, full = false, fresh = 0; const at = Date.now(), total = audio.length;
  const step = (force = false) => { const now = performance.now(); if (!force && now - last < 220) return; last = now; rebuild({ scanning: true, progress: { done, total } }); tell(); };
  if (total) step(true);
  const next = async () => {
    for (let i = audio.shift(); i; i = audio.shift()) {
      const { file } = i, had = await known(i), path = had && had.path.length > i.path.length ? had.path : i.path, id = had?.id ?? `local:${hash(`${path}|${file.size}`)}`, t = await readTags(file), s = songOf(id, path, had?.at ?? at, t);
      s.track.duration ??= await measure(file);
      const pic = t.cover ? new Blob([t.cover.data as BlobPart], { type: t.cover.type }) : art.get(s.dir) ?? art.get(dirOf(s.dir)); s.coverId = pic ? await keepCover(pic) : had?.coverId;
      s.lrc = had?.lrc; if (!had) fresh++;
      session.set(id, file); songs.set(id, s);
      // The file goes in first: a saved title without its sound would be a lie after a reload.
      if (!full) try { await idb.put('files', id, file); await idb.put('songs', id, s); session.delete(id); } catch { full = true; }
      done++; step();
    }
  };
  await Promise.all([next(), next(), next()]);
  let words = 0;
  for (const l of lrc) {
    const text = decodeText(new Uint8Array(await l.file.arrayBuffer())), key = stem(l.path), base = key.split('/').at(-1);
    const hit = [...songs.values()].filter((s) => stem(s.path) === key), any = hit.length ? hit : [...songs.values()].filter((s) => stem(s.path).split('/').at(-1) === base);
    for (const s of any) { s.lrc = text; words++; if (!session.has(s.id)) await idb.put('songs', s.id, s).catch(() => {}); }
  }
  rebuild(); tell();
  if (full) setTimeout(() => toast('浏览器放不下了，这些歌只在这次打开时能听'), fresh ? 6500 : 0); // first what has come, then what will not stay
  else if (total) { if (!fresh) toast('这些歌已经在架上了'); } // what has come is said by the shelf, which can play it
  else toast(words ? `配上了 ${words} 首的歌词` : '没有找到和歌词同名的歌，先把歌放上来');
  return total || words ? snap : null;
}
/** One job at a time: two quick drops must not race. */
const inLine = <T,>(job: () => Promise<T>): Promise<T> => { const p = queue.then(job, job); queue = p.catch(() => {}); return p; };

// A dropped folder arrives as one unreadable File. Its real content hangs off the drop event, which React's handler does not pass on.
let dropped: { at: number; entries: FileSystemEntry[] } | null = null;
export function watchDrops(): void { addEventListener('drop', (e) => { dropped = { at: Date.now(), entries: [...(e.dataTransfer?.items ?? [])].map((i) => i.webkitGetAsEntry?.()).filter((x) => !!x) }; }, true); }
async function walk(entry: FileSystemEntry, out: Item[]): Promise<void> {
  if (entry.name.startsWith('.')) return;
  if (entry.isFile) { const file = await new Promise<File | null>((ok) => (entry as FileSystemFileEntry).file(ok, () => ok(null))); if (file) out.push({ file, path: entry.fullPath.slice(1) }); return; }
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  for (;;) { const some = await new Promise<FileSystemEntry[]>((ok) => reader.readEntries(ok, () => ok([]))); if (!some.length) break; for (const e of some) await walk(e, out); }
}
const plain = (files: File[]): Item[] => files.map((file) => ({ file, path: file.webkitRelativePath || file.name }));

/** Opens the browser's picker. Resolves to null when nothing was chosen. */
export function pick(o: { accept?: string; folder?: boolean }): Promise<File[] | null> {
  return new Promise((done) => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = o.accept ?? ''; i.multiple = !!o.folder; if (o.folder && 'webkitdirectory' in i) i.webkitdirectory = true; i.style.display = 'none';
    const end = (v: File[] | null) => { i.remove(); done(v); };
    i.onchange = () => end(i.files?.length ? [...i.files] : null); i.oncancel = () => end(null); document.body.append(i); i.click();
  });
}

const timed = (s: string) => /\[\d{1,3}:\d{1,2}/.test(s);
export const webLibrary = {
  async get() { await load(); return snap; },
  async addFolder() { const f = await pick({ folder: true }); return f && inLine(() => add(plain(f))); },
  addDropped(files: File[]) {
    const from = dropped && Date.now() - dropped.at < 1000 ? dropped.entries : []; dropped = null;
    return inLine(async () => { if (!from.length) return add(plain(files)); const out: Item[] = []; for (const e of from) await walk(e, out); return add(out); });
  },
  removeFolder(root: string) { return inLine(async () => { await load(); for (const s of [...songs.values()]) if (s.root === root) { songs.delete(s.id); session.delete(s.id); const u = urls.get(s.id); if (u) { URL.revokeObjectURL(u); urls.delete(s.id); } await idb.del('songs', s.id).catch(() => {}); await idb.del('files', s.id).catch(() => {}); } const used = new Set([...songs.values()].map((s) => s.coverId)); for (const id of [...covers.keys()]) if (!used.has(id)) { covers.delete(id); await idb.del('covers', id).catch(() => {}); } rebuild(); tell(); return snap; }); },
  /** Reads the tags of every kept file again. */
  rescan() {
    return inLine(async () => {
      await load(); const all = [...songs.values()]; let done = 0, last = 0;
      for (const s of all) {
        const f = await fileOf(s.id);
        if (f) { const t = await readTags(f), n = songOf(s.id, s.path, s.at, t); n.lrc = s.lrc; n.track.duration ??= s.track.duration; n.coverId = t.cover ? await keepCover(new Blob([t.cover.data as BlobPart], { type: t.cover.type })) : s.coverId; songs.set(s.id, n); if (!session.has(s.id)) await idb.put('songs', s.id, n).catch(() => {}); }
        else { songs.delete(s.id); await idb.del('songs', s.id).catch(() => {}); }
        done++; if (performance.now() - last > 220) { last = performance.now(); rebuild({ scanning: true, progress: { done, total: all.length } }); tell(); }
      }
      rebuild(); tell(); return snap;
    });
  },
  onChange(cb: (s: LibrarySnapshot) => void) { subs.add(cb); return () => { subs.delete(cb); }; },
  async url(t: Track): Promise<string> {
    await load(); const have = urls.get(t.id); if (have) return have;
    const f = await fileOf(t.id); if (!f) throw problem('gone', '这个文件已经不在了');
    const u = URL.createObjectURL(f); urls.set(t.id, u); return u;
  },
  async lyrics(t: Track): Promise<RawLyrics | null> {
    await load(); const s = songs.get(t.id);
    if (s?.lrc?.trim()) return { format: timed(s.lrc) ? 'lrc' : 'plain', text: s.lrc, from: '同名文件' };
    if (s?.lyrics && timed(s.lyrics)) return { format: 'lrc', text: s.lyrics, from: '内嵌' };
    const inside: RawLyrics | null = s?.lyrics ? { format: 'plain', text: s.lyrics, from: '内嵌' } : null;
    const kept = await idb.get<{ at: number; raw: RawLyrics | null }>('lyrics', t.id).catch(() => undefined);
    let found = kept?.raw ?? null;
    if (!kept || (!kept.raw && Date.now() - kept.at > 3 * 864e5)) { found = navigator.onLine === false ? null : await findLyrics(t).then((raw) => { void idb.put('lyrics', t.id, { at: Date.now(), raw }).catch(() => {}); return raw; }, () => null); }
    // Timed words from outside beat untimed ones from inside; otherwise the file knows best.
    return found && (found.format !== 'plain' || !inside) && !(found.format === 'instrumental' && inside) ? found : inside;
  },
};
