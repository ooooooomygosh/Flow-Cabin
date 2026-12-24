// What a file name and messy tags can still tell us.
import path from 'node:path';

const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;

/** Old Chinese files carry GBK bytes that were read as Latin-1 (ÖÜ½ÜÂ×). Put them back, leave Björk alone. */
export function repair(value: string): string {
  if (!/[\x80-\xff]{2}/.test(value) || /[^\x00-\xff]/.test(value)) return value;
  // In GBK the second byte of a pair may be ASCII, but a lone high byte inside a Latin word never decodes to a common character.
  let text: string;
  try { text = new TextDecoder('gb18030', { fatal: true }).decode(Uint8Array.from(value, (c) => c.charCodeAt(0))); } catch { return value; }
  const wide = [...text].filter((c) => c > '\x7f');
  return wide.length && wide.every((c) => /[\u4e00-\u9fa5\u3000-\u303f\uff00-\uffef\u2010-\u2026\u00b7\u3040-\u30ff]/.test(c)) ? text : value;
}
export function clean(value: unknown, max = 300): string {
  return typeof value === 'string' || typeof value === 'number' ? repair(String(value)).replace(/[\x00-\x1f\x7f\ufeff]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

/** One tag, several people. AC/DC and "Earth, Wind & Fire" stay whole. */
export function splitArtists(values: (string | undefined)[]): string[] {
  const out: string[] = [];
  for (const v of values) {
    const s = clean(v); if (!s) continue;
    for (const part of s.split(CJK.test(s) ? /\s*[;；、\\/／|]\s*|\s+(?:feat|ft)\.?\s+/i : /\s*[;；\\|]\s*|\s+\/\s+|\s+(?:feat|ft)\.\s+/i)) {
      const p = part.trim(); if (p && !out.some((x) => x.toLowerCase() === p.toLowerCase())) out.push(p);
    }
  }
  return out;
}

export interface Named { title: string; artist?: string; no?: number; disc?: number }
/** "1-03 - 歌手 - 歌名", "03. 歌名", "歌手 - 歌名", "歌名". */
export function fromFileName(file: string): Named {
  let s = path.basename(file, path.extname(file)).replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  const whole = s; let no: number | undefined, disc: number | undefined;
  const m = /^(?:(?:cd|disc)?\s*(\d)[-.](\d{2,3})|\[?(\d{1,3})\]?)(?:\s*[-–—.、)]\s*|\s+)(?=\S)/i.exec(s);
  // "99 Luftballons" and "7 rings" are titles: a bare number needs punctuation or a leading zero.
  if (m && (m[2] || /[-–—.、)\]]/.test(m[0]) || /^\[?0/.test(m[0]) || m[3]?.length === 2 && Number(m[3]) <= 30)) {
    if (m[2]) { disc = Number(m[1]); no = Number(m[2]); } else no = Number(m[3]);
    s = s.slice(m[0].length).trim();
  }
  const parts = s.split(/\s+[-–—]\s+/).map((x) => x.trim()).filter(Boolean);
  if (parts.length >= 2) return { artist: parts[0], title: parts.slice(1).join(' - '), no, disc };
  return { title: s || whole, no, disc };
}

/** "周杰伦 - 叶惠美 (2003) [FLAC]" */
export function fromFolderName(name: string): { title: string; artist?: string; year?: number } {
  let s = name.replace(/_/g, ' ').trim();
  s = s.replace(/[\[【(（{][^\])】）}]*(?<![a-z\d])(?:flac|mp3|wav|m4a|ape|aac|alac|\d{3}\s*k(?:bps)?|\d{2}\s*bit|hi-?res|cd|web|无损)(?![a-z])[^\])】）}]*[\])】）}]/gi, '').trim();
  const y = /(?:^|[\s(（\[【.-])((?:19|20)\d{2})(?=$|[\s)）\]】.-])/.exec(s), year = y ? Number(y[1]) : undefined;
  if (y) { const t = (s.slice(0, y.index) + ' ' + s.slice(y.index + y[0].length)).replace(/[(（\[【]\s*[)）\]】]/g, ' ').replace(/[)）\]】]\s*$/, '').replace(/^\s*[)）\]】.\-–—]+\s*|\s*[-–—.(（\[【]+\s*$/g, '').replace(/\s+/g, ' ').trim(); if (t) s = t; }
  const parts = s.split(/\s+[-–—]\s+/).map((x) => x.trim()).filter(Boolean);
  return parts.length >= 2 ? { artist: parts[0], title: parts.slice(1).join(' - '), year } : { title: s || name, year };
}

/** "CD 2", "Disc1", "第二碟": a part of the album in the folder above. */
export function discFolder(name: string): number | null {
  const m = /^(?:cd|disc|disk|碟|盘)\s*[-_.]?\s*(\d{1,2})\b/i.exec(name.trim()) ?? /^第\s*(\d{1,2}|[一二三四五六七八九十])\s*[碟盘张]/.exec(name.trim());
  return m ? Number(m[1]) || '一二三四五六七八九十'.indexOf(m[1]) + 1 : null;
}
