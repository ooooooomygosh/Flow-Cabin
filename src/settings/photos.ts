// The photos of the album, for the exported file. They lie apart from the saved documents (src/album/keep.ts) and no daily copy has them:
// going back to one leaves the album alone. A file that goes to another computer has to carry them itself.
import { keep, type Kept } from '../album/keep.ts';
import { readPhoto, type Photo } from '../album/model.ts';

/** As the file has it: the picture in base64. Older versions pass over the whole list and take the rest. */
export type Packed = Photo & { pic: string };
/** In characters. A file of one piece has to fit into memory a few times over; this is about a thousand photos. One of them is about 100 KB. */
const MOST = 150_000_000, ONE = 4_000_000;

async function inText(b: Blob): Promise<string> { const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); }
/** Only what really is a picture: the file may come from anywhere. */
function picture(v: unknown): Blob | null {
  if (typeof v !== 'string' || v.length > ONE) return null; let s: string; try { s = atob(v); } catch { return null; }
  const type = s.startsWith('RIFF') && s.slice(8, 12) === 'WEBP' ? 'image/webp' : s.startsWith('\x89PNG') ? 'image/png' : s.startsWith('\xff\xd8\xff') ? 'image/jpeg' : null;
  return type && new Blob([Uint8Array.from(s, (c) => c.charCodeAt(0))], { type });
}

/** Everything in the album, the newest first. `left`: how many did not fit or could not be read; Infinity when the album itself could not. */
export async function packed(most = MOST): Promise<{ photos: Packed[]; left: number }> {
  let all: unknown[]; try { all = await keep.all(); } catch { return { photos: [], left: Infinity }; }
  const photos: Packed[] = [], own = all.flatMap((v) => { const p = readPhoto(v), pic = (v as Kept | null)?.pic; return p && pic instanceof Blob ? [{ p, pic }] : []; }).sort((a, b) => b.p.at - a.p.at); let left = 0;
  for (const { p, pic } of own) { const size = Math.ceil(pic.size / 3) * 4; if (left || size > most) { left++; continue; } try { photos.push({ ...p, pic: await inText(pic) }); most -= size; } catch { left++; } }
  return { photos, left };
}
/** Puts photos out of a file into the album. Those that are there already stay as they are, none is taken out. Answers how many could not be stored. */
export async function putIn(list: unknown): Promise<number> {
  if (!Array.isArray(list) || !list.length) return 0; const have = new Set((await keep.all().catch(() => [])).map((v) => (v as Kept).id)); let lost = 0;
  for (const v of list) { const p = readPhoto(v); if (!p || p.id.length > 40 || have.has(p.id)) continue; const pic = picture((v as Packed).pic); if (!pic) { lost++; continue; } have.add(p.id); try { await keep.put({ ...p, pic }); } catch { lost++; } }
  return lost;
}
