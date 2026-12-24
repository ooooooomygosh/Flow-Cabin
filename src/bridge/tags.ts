// Reads titles, covers, lyrics and lengths out of music files in the browser.
// Only the parts that hold tags are read, so a 60 MB FLAC costs a few hundred kilobytes.

export interface Tags {
  title?: string; artists?: string[]; albumArtist?: string; album?: string;
  no?: number; disc?: number; year?: number; genre?: string;
  /** Seconds. */
  duration?: number;
  cover?: { type: string; data: Uint8Array };
  lyrics?: string;
  gain?: number; albumGain?: number; peak?: number;
}

/** A damaged size field must not make us read the whole disk. */
const MAX_TAG = 48 * 1024 * 1024;

type Bytes = Uint8Array<ArrayBuffer>;
const read = async (f: Blob, from: number, len: number): Promise<Bytes> => new Uint8Array(await f.slice(from, Math.min(f.size, from + len)).arrayBuffer());
const u16 = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
const u24 = (b: Uint8Array, i: number) => (b[i] << 16) | (b[i + 1] << 8) | b[i + 2];
const u32 = (b: Uint8Array, i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const le32 = (b: Uint8Array, i: number) => ((b[i + 3] << 24) | (b[i + 2] << 16) | (b[i + 1] << 8) | b[i]) >>> 0;
const le16 = (b: Uint8Array, i: number) => (b[i + 1] << 8) | b[i];
const syncsafe = (b: Uint8Array, i: number) => ((b[i] & 127) << 21) | ((b[i + 1] & 127) << 14) | ((b[i + 2] & 127) << 7) | (b[i + 3] & 127);
const ascii = (b: Uint8Array, i: number, n: number) => { let s = ''; for (let k = i; k < i + n && k < b.length; k++) s += String.fromCharCode(b[k]); return s; };

const strict = (label: string, b: Uint8Array): string | null => { try { return new TextDecoder(label, { fatal: true }).decode(b); } catch { return null; } };

/** Text of unknown encoding: byte order mark, then UTF-8, then the Chinese code page many old files use. */
export function decodeText(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b.subarray(2));
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b.subarray(2));
  const plain = b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf ? b.subarray(3) : b;
  return strict('utf-8', plain) ?? strict('gb18030', plain) ?? new TextDecoder('windows-1252').decode(plain);
}

/** ID3 calls its first encoding Latin-1, but Chinese taggers wrote GBK there for twenty years. */
function latin(b: Uint8Array): string {
  if (!b.some((c) => c >= 0x80)) return ascii(b, 0, b.length);
  const utf = strict('utf-8', b); if (utf != null) return utf;
  const gbk = strict('gb18030', b);
  // "Café" is one stray high byte; Chinese text is mostly high bytes that decode to Han characters.
  if (gbk != null) { const han = (gbk.match(/\p{Script=Han}/gu) ?? []).length; const high = b.reduce((n, c) => n + (c >= 0x80 ? 1 : 0), 0); if (han >= 2 && han * 2 >= high * .8) return gbk; }
  return new TextDecoder('windows-1252').decode(b);
}
function decode(enc: number, b: Uint8Array): string {
  if (enc === 1) return b[0] === 0xfe && b[1] === 0xff ? new TextDecoder('utf-16be').decode(b.subarray(2)) : new TextDecoder('utf-16le').decode(b[0] === 0xff && b[1] === 0xfe ? b.subarray(2) : b);
  if (enc === 2) return new TextDecoder('utf-16be').decode(b);
  if (enc === 3) return new TextDecoder().decode(b);
  return latin(b);
}
/** Index just after the terminator of a string that starts at `i`. */
function endOf(b: Uint8Array, i: number, enc: number): [number, number] {
  if (enc === 1 || enc === 2) { for (let k = i; k + 1 < b.length; k += 2) if (!b[k] && !b[k + 1]) return [k, k + 2]; return [b.length, b.length]; }
  const k = b.indexOf(0, i); return k < 0 ? [b.length, b.length] : [k, k + 1];
}

const clean = (s: string | undefined) => { const t = s?.replace(/\0+$/g, '').replace(/^\uFEFF/, '').trim(); return t || undefined; };
const HAN = /[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}]/u;
/** One tag field may hold several people. "AC/DC" stays whole, "周杰伦/费玉清" does not. */
export function splitArtists(s: string | string[] | undefined): string[] | undefined {
  const out: string[] = [];
  for (const one of Array.isArray(s) ? s : s ? [s] : []) for (const part of one.split(/\0|\s*[;；、]\s*|\s+\/\s+/)) {
    const bits = part.includes('/') && HAN.test(part) ? part.split('/') : [part];
    for (const x of bits) { const t = clean(x); if (t && !out.includes(t)) out.push(t); }
  }
  return out.length ? out : undefined;
}
const int = (s: string | undefined) => { const n = parseInt(s ?? '', 10); return Number.isFinite(n) && n > 0 ? n : undefined; };
const year = (s: string | undefined) => { const m = s?.match(/\d{4}/); const y = m ? +m[0] : 0; return y > 1000 && y < 2200 ? y : undefined; };
const db = (s: string | undefined) => { const n = parseFloat(s ?? ''); return Number.isFinite(n) ? n : undefined; };
const GENRES = 'Blues,Classic Rock,Country,Dance,Disco,Funk,Grunge,Hip-Hop,Jazz,Metal,New Age,Oldies,Other,Pop,R&B,Rap,Reggae,Rock,Techno,Industrial,Alternative,Ska,Death Metal,Pranks,Soundtrack,Euro-Techno,Ambient,Trip-Hop,Vocal,Jazz+Funk,Fusion,Trance,Classical,Instrumental'.split(',');
const genre = (s: string | undefined) => { const m = s?.match(/^\(?(\d{1,3})\)?$/); return m ? GENRES[+m[1]] : clean(s?.replace(/^\(\d+\)/, '').split('\0')[0]); };
/** Pictures often carry a wrong or missing type; the first bytes never lie. */
function picture(data: Uint8Array): Tags['cover'] {
  if (data.length < 64) return undefined;
  const type = data[0] === 0xff && data[1] === 0xd8 ? 'image/jpeg' : data[0] === 0x89 && data[1] === 0x50 ? 'image/png' : ascii(data, 0, 4) === 'RIFF' ? 'image/webp' : ascii(data, 0, 3) === 'GIF' ? 'image/gif' : data[0] === 0x42 && data[1] === 0x4d ? 'image/bmp' : undefined;
  return type && { type, data: data.slice() };
}

// ---- ID3v2 (MP3, and sometimes in front of FLAC or inside WAV) ----

const unsync = (b: Uint8Array): Uint8Array => { const out = new Uint8Array(b.length); let n = 0; for (let i = 0; i < b.length; i++) { out[n++] = b[i]; if (b[i] === 0xff && b[i + 1] === 0) i++; } return out.subarray(0, n); };
const OLD: Record<string, string> = { TT2: 'TIT2', TP1: 'TPE1', TP2: 'TPE2', TAL: 'TALB', TRK: 'TRCK', TPA: 'TPOS', TYE: 'TYER', TCO: 'TCON', ULT: 'USLT', PIC: 'APIC', TXX: 'TXXX', TLE: 'TLEN' };

export function parseId3(b: Uint8Array): Tags {
  const ver = b[3], flags = b[5], t: Tags = {}, text: Record<string, string[]> = {}, extra: Record<string, string> = {};
  let body = b.subarray(10, 10 + syncsafe(b, 6)); if (flags & 0x80 && ver < 4) body = unsync(body);
  let i = 0, front = false; const head = ver === 2 ? 6 : 10;
  if (flags & 0x40 && ver > 2) i = ver === 4 ? syncsafe(body, 0) : u32(body, 0) + 4;
  const named = (k: number) => k >= body.length || !body[k] || /^[A-Z][A-Z0-9]{2}/.test(ascii(body, k, 3));
  while (i + head <= body.length && body[i]) {
    const raw = ascii(body, i, ver === 2 ? 3 : 4); if (!/^[A-Z][A-Z0-9 ]+$/.test(raw)) break;
    let size = ver === 2 ? u24(body, i + 3) : ver === 4 ? syncsafe(body, i + 4) : u32(body, i + 4);
    // Old iTunes wrote plain sizes into v2.4 tags: trust whichever lands on another frame.
    if (ver === 4 && size > 127 && !named(i + 10 + size) && named(i + 10 + u32(body, i + 4))) size = u32(body, i + 4);
    const f2 = ver === 2 ? 0 : body[i + 9]; let d = body.subarray(i + head, i + head + size); i += head + size;
    if (!size || (ver === 4 ? f2 & 0x0c : f2 & 0xc0)) continue; // compressed or encrypted
    if (ver === 4) { if (f2 & 0x01) d = d.subarray(4); if (f2 & 0x02 || flags & 0x80) d = unsync(d); }
    const id = OLD[raw] ?? raw, enc = d[0];
    if (id === 'TXXX') { const [e, n] = endOf(d, 1, enc); extra[decode(enc, d.subarray(1, e)).toLowerCase()] = decode(enc, d.subarray(n)).replace(/\0+$/, ''); }
    else if (id[0] === 'T') text[id] = [...(text[id] ?? []), ...decode(enc, d.subarray(1)).replace(/\0+$/, '').split('\0')];
    else if (id === 'USLT') { const [, n] = endOf(d, 4, enc); const s = clean(decode(enc, d.subarray(n))); if (s && (!t.lyrics || (/\[\d+:\d+/.test(s) && !/\[\d+:\d+/.test(t.lyrics)))) t.lyrics = s; }
    else if (id === 'APIC') {
      let p = ver === 2 ? 4 : endOf(d, 1, 0)[1]; const kind = d[p++]; p = endOf(d, p, enc)[1];
      if (!t.cover || (kind === 3 && !front)) { const pic = picture(d.subarray(p)); if (pic) { t.cover = pic; front = kind === 3; } }
    }
  }
  t.title = clean(text.TIT2?.[0]); t.artists = splitArtists(text.TPE1); t.albumArtist = clean(text.TPE2?.join(' / ')); t.album = clean(text.TALB?.[0]);
  t.no = int(text.TRCK?.[0]); t.disc = int(text.TPOS?.[0]); t.year = year((text.TDRC ?? text.TYER ?? text.TDRL ?? text.TDOR)?.[0]); t.genre = genre(text.TCON?.[0]);
  const ms = int(text.TLEN?.[0]); if (ms && ms > 1000) t.duration = ms / 1000;
  replay(t, (k) => extra[k]); return t;
}
function replay(t: Tags, get: (k: string) => string | undefined): void { t.gain = db(get('replaygain_track_gain')); t.albumGain = db(get('replaygain_album_gain')); t.peak = db(get('replaygain_track_peak')); }

const RATE = [[11025, 12000, 8000], [], [22050, 24000, 16000], [44100, 48000, 32000]];
const KBPS1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], KBPS2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
interface Frame { size: number; rate: number; kbps: number; samples: number; side: number }
function mp3Frame(b: Uint8Array, i: number): Frame | null {
  if (b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) return null;
  const v = (b[i + 1] >> 3) & 3, layer = (b[i + 1] >> 1) & 3, br = b[i + 2] >> 4, sr = (b[i + 2] >> 2) & 3;
  if (v === 1 || layer !== 1 || !br || br === 15 || sr === 3) return null; // layer III only
  const rate = RATE[v][sr], kbps = (v === 3 ? KBPS1 : KBPS2)[br], samples = v === 3 ? 1152 : 576, mono = b[i + 3] >> 6 === 3;
  return { rate, kbps, samples, size: Math.floor((samples / 8) * kbps * 1000 / rate) + ((b[i + 2] >> 1) & 1), side: v === 3 ? (mono ? 17 : 32) : mono ? 9 : 17 };
}
/** Exact from the Xing or VBRI header, otherwise from the bit rate. */
async function mp3Length(f: Blob, from: number): Promise<number | undefined> {
  const b = await read(f, from, 131072);
  for (let i = 0; i + 4 < b.length; i++) {
    const h = mp3Frame(b, i); if (!h || (i + h.size + 4 < b.length && !mp3Frame(b, i + h.size))) continue;
    const x = i + 4 + h.side, tag = ascii(b, x, 4);
    if ((tag === 'Xing' || tag === 'Info') && b[x + 7] & 1) return (u32(b, x + 8) * h.samples) / h.rate;
    if (ascii(b, i + 36, 4) === 'VBRI') return (u32(b, i + 50) * h.samples) / h.rate;
    return ((f.size - from - i) * 8) / (h.kbps * 1000);
  }
  return undefined;
}
async function id3v1(f: Blob): Promise<Tags> {
  const b = await read(f, Math.max(0, f.size - 128), 128); if (ascii(b, 0, 3) !== 'TAG') return {};
  const s = (i: number, n: number) => { const c = b.subarray(i, i + n), e = c.indexOf(0); return clean(latin(e < 0 ? c : c.subarray(0, e))); };
  return { title: s(3, 30), artists: splitArtists(s(33, 30)), album: s(63, 30), year: year(s(93, 4)), no: b[125] === 0 && b[126] ? b[126] : undefined, genre: GENRES[b[127]] };
}

// ---- Vorbis comments (FLAC, Ogg, Opus) ----

function vorbis(b: Uint8Array): Tags {
  const map: Record<string, string[]> = {}, utf = new TextDecoder(); let i = 4 + le32(b, 0); const n = le32(b, i); i += 4;
  for (let k = 0; k < n && i + 4 <= b.length; k++) { const len = le32(b, i); i += 4; const s = utf.decode(b.subarray(i, i + len)); i += len; const e = s.indexOf('='); if (e > 0) (map[s.slice(0, e).toUpperCase()] ??= []).push(s.slice(e + 1)); }
  const one = (...keys: string[]) => { for (const k of keys) { const v = clean(map[k]?.[0]); if (v) return v; } return undefined; };
  const t: Tags = { title: one('TITLE'), artists: splitArtists(map.ARTIST ?? map.ARTISTS), albumArtist: one('ALBUMARTIST', 'ALBUM ARTIST'), album: one('ALBUM'), no: int(one('TRACKNUMBER', 'TRACK')), disc: int(one('DISCNUMBER', 'DISC')), year: year(one('DATE', 'YEAR', 'ORIGINALDATE')), genre: genre(one('GENRE')), lyrics: one('LYRICS', 'SYNCEDLYRICS', 'UNSYNCEDLYRICS') };
  replay(t, (k) => one(k.toUpperCase()));
  const pic = map.METADATA_BLOCK_PICTURE?.[0]; if (pic) try { t.cover = flacPicture(Uint8Array.from(atob(pic.trim()), (c) => c.charCodeAt(0)))?.cover; } catch { /* not base64 after all */ }
  return t;
}
function flacPicture(b: Uint8Array): { kind: number; cover: Tags['cover'] } | null {
  let i = 8 + u32(b, 4); if (i > b.length) return null; i += 4 + u32(b, i) + 16; const n = u32(b, i); const cover = picture(b.subarray(i + 4, i + 4 + n)); return cover ? { kind: u32(b, 0), cover } : null;
}
async function flac(f: Blob, at: number): Promise<Tags> {
  let i = at + 4, t: Tags = {}, duration: number | undefined, cover: Tags['cover'], front = false;
  for (let guard = 0; guard < 128 && i + 4 <= f.size; guard++) {
    const h = await read(f, i, 4), kind = h[0] & 127, len = u24(h, 1); i += 4;
    if (kind === 0) { const b = await read(f, i, 34); const rate = u24(b, 10) >> 4; const total = (b[13] & 15) * 2 ** 32 + u32(b, 14); if (rate && total) duration = total / rate; }
    else if (kind === 4) t = vorbis(await read(f, i, len));
    else if (kind === 6 && !front) { const p = flacPicture(await read(f, i, len)); if (p && (!cover || p.kind === 3)) { cover = p.cover; front = p.kind === 3; } }
    i += len; if (h[0] & 128) break;
  }
  return { ...t, duration, cover: cover ?? t.cover };
}

async function ogg(f: Blob): Promise<Tags> {
  // Join the first pages until the comment packet (the second one) is complete.
  let b: Uint8Array = await read(f, 0, 262144), done = false, packets: Uint8Array[] = [], parts: Uint8Array[] = [];
  const walk = () => { let i = 0; done = false; packets = []; parts = []; while (i + 27 < b.length && ascii(b, i, 4) === 'OggS' && packets.length < 2) { const n = b[i + 26]; let p = i + 27 + n; if (p > b.length) return; for (let k = 0; k < n; k++) { const len = b[i + 27 + k]; if (p + len > b.length) return; parts.push(b.subarray(p, p + len)); p += len; if (len < 255) { const all = new Uint8Array(parts.reduce((s, x) => s + x.length, 0)); let o = 0; for (const x of parts) { all.set(x, o); o += x.length; } packets.push(all); parts = []; if (packets.length === 2) break; } } i = p; } done = packets.length >= 2; };
  walk(); if (!done && f.size > b.length) { b = await read(f, 0, 16 * 1024 * 1024); walk(); }
  const [id, note] = packets; if (!id) return {};
  const opus = ascii(id, 0, 8) === 'OpusHead', isFlac = ascii(id, 1, 4) === 'FLAC', rate = opus ? 48000 : isFlac ? u24(id, 27) >> 4 : le32(id, 12), skip = opus ? le16(id, 10) : 0;
  const t = note ? vorbis(note.subarray(opus ? 8 : isFlac ? 4 : 7)) : {};
  const tail = await read(f, Math.max(0, f.size - 65536), 65536);
  for (let i = tail.length - 14; i >= 0; i--) if (ascii(tail, i, 4) === 'OggS') { const g = le32(tail, i + 6) + le32(tail, i + 10) * 2 ** 32; if (rate && g > skip) t.duration = (g - skip) / rate; break; }
  return t;
}

// ---- MP4 (m4a) ----

interface Atom { type: string; from: number; to: number }
function atoms(b: Uint8Array, from: number, to: number): Atom[] {
  const out: Atom[] = [];
  for (let i = from; i + 8 <= to;) { let n = u32(b, i), h = 8; if (n === 1) { n = u32(b, i + 8) * 2 ** 32 + u32(b, i + 12); h = 16; } if (n === 0) n = to - i; if (n < h || i + n > to) break; out.push({ type: ascii(b, i + 4, 4), from: i + h, to: i + n }); i += n; }
  return out;
}
export function parseMoov(b: Uint8Array): Tags {
  const t: Tags = {}, top = atoms(b, 0, b.length), extra: Record<string, string> = {}, text: Record<string, string> = {};
  const mvhd = top.find((a) => a.type === 'mvhd');
  if (mvhd) { const p = mvhd.from, long = b[p] === 1, scale = u32(b, p + (long ? 20 : 12)), len = long ? u32(b, p + 24) * 2 ** 32 + u32(b, p + 28) : u32(b, p + 16); if (scale && len) t.duration = len / scale; }
  const into = (list: Atom[], type: string, skip = 0) => { const a = list.find((x) => x.type === type); return a ? atoms(b, a.from + skip, a.to) : []; };
  // `meta` is a full box in iTunes files and a plain one in QuickTime files.
  const udta = into(top, 'udta'), meta = into(udta, 'meta', 4), list = into(meta.length ? meta : into(udta, 'meta'), 'ilst');
  for (const a of list) {
    const inner = atoms(b, a.from, a.to), data = inner.find((x) => x.type === 'data'); if (!data) continue; const v = b.subarray(data.from + 8, data.to);
    if (a.type === 'covr') t.cover ??= picture(v);
    else if (a.type === 'trkn') t.no = u16(v, 2) || undefined; else if (a.type === 'disk') t.disc = u16(v, 2) || undefined;
    else if (a.type === 'gnre') t.genre = GENRES[u16(v, 0) - 1];
    else if (a.type === '----') { const n = inner.find((x) => x.type === 'name'); if (n) extra[new TextDecoder().decode(b.subarray(n.from + 4, n.to)).toLowerCase()] = new TextDecoder().decode(v); }
    else text[a.type] = new TextDecoder().decode(v);
  }
  t.title = clean(text['\xa9nam']); t.artists = splitArtists(text['\xa9ART']); t.albumArtist = clean(text.aART); t.album = clean(text['\xa9alb']); t.year = year(text['\xa9day']); t.genre ??= clean(text['\xa9gen']); t.lyrics = clean(text['\xa9lyr']) ?? clean(extra.lyrics);
  replay(t, (k) => extra[k]); return t;
}
async function mp4(f: Blob): Promise<Tags> {
  for (let i = 0, guard = 0; i + 8 <= f.size && guard < 4096; guard++) {
    const h = await read(f, i, 16); let n = u32(h, 0), head = 8; if (n === 1) { n = u32(h, 8) * 2 ** 32 + u32(h, 12); head = 16; } if (n === 0) n = f.size - i; if (n < head) break;
    if (ascii(h, 4, 4) === 'moov') return n > MAX_TAG ? {} : parseMoov(await read(f, i + head, n - head));
    i += n;
  }
  return {};
}

async function wav(f: Blob): Promise<Tags> {
  let t: Tags = {}, rate = 0, length: number | undefined; const info: Record<string, string> = {};
  for (let i = 12, guard = 0; i + 8 <= f.size && guard < 256; guard++) {
    const h = await read(f, i, 8), id = ascii(h, 0, 4), n = le32(h, 4); i += 8;
    if (id === 'fmt ') rate = le32(await read(f, i, 16), 8);
    else if (id === 'data' && rate) length = Math.min(n, f.size - i) / rate;
    else if (id.toLowerCase() === 'id3 ' && n < MAX_TAG) { const b = await read(f, i, n); if (ascii(b, 0, 3) === 'ID3') t = parseId3(b); }
    else if (id === 'LIST' && n < 65536) { const b = await read(f, i, n); if (ascii(b, 0, 4) === 'INFO') for (let k = 4; k + 8 <= b.length;) { const m = le32(b, k + 4); info[ascii(b, k, 4)] = decodeText(b.subarray(k + 8, k + 8 + m)).replace(/\0+$/, ''); k += 8 + m + (m & 1); } }
    i += n + (n & 1);
  }
  return { ...t, title: t.title ?? clean(info.INAM), artists: t.artists ?? splitArtists(info.IART), album: t.album ?? clean(info.IPRD), duration: length ?? t.duration };
}

/** Never rejects: a file we cannot read simply has no tags. */
export async function readTags(f: Blob): Promise<Tags> {
  try {
    const h = await read(f, 0, 16), magic = ascii(h, 0, 4); let t: Tags = {}, at = 0;
    if (magic.startsWith('ID3')) { const n = 10 + syncsafe(h, 6) + (h[5] & 0x10 ? 10 : 0); if (n <= MAX_TAG) t = parseId3(await read(f, 0, n)); at = n; }
    const next = at ? ascii(await read(f, at, 4), 0, 4) : magic;
    if (next === 'fLaC') return merge(await flac(f, at), t);
    if (magic === 'OggS') return await ogg(f);
    if (ascii(h, 4, 4) === 'ftyp') return await mp4(f);
    if (magic === 'RIFF') return await wav(f);
    const length = await mp3Length(f, at), old = t.title && t.artists ? {} : await id3v1(f);
    return { ...merge(t, old), duration: length ?? t.duration };
  } catch { return {}; }
}
function merge(a: Tags, b: Tags): Tags { const out = { ...b } as Record<string, unknown>; for (const [k, v] of Object.entries(a)) if (v !== undefined) out[k] = v; return out as Tags; }

/** What a file name says when the tags say nothing: "03. 歌手 - 歌名.mp3". */
export function fromName(path: string): { title: string; artists?: string[]; no?: number } {
  let s = path.split('/').at(-1)!.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/_/g, ' ').trim();
  const m = s.match(/^(?:(\d{1,3})\s*[.、．)-]\s*|(\d{2,3})\s+)(?=\S)/); const no = m ? int(m[1] ?? m[2]) : undefined; if (m && s.length > m[0].length) s = s.slice(m[0].length);
  const p = s.split(/\s+[-–—]\s+/); return p.length >= 2 && p[0] && p[1] ? { title: p.slice(1).join(' - '), artists: splitArtists(p[0]), no } : { title: s || path, no };
}
