import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeText, fromName, readTags, splitArtists } from '../../src/bridge/tags.ts';

// ---- builders: tiny files made by hand ----
type B = number[];
const str = (s: string): B => [...new TextEncoder().encode(s)], raw = (s: string): B => [...s].map((c) => c.charCodeAt(0));
const be = (n: number, k = 4): B => Array.from({ length: k }, (_, i) => Math.floor(n / 2 ** (8 * (k - 1 - i))) & 255), le = (n: number, k = 4): B => be(n, k).reverse();
const safe = (n: number): B => [(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127];
const utf16 = (s: string): B => [0xff, 0xfe, ...[...Buffer.from(s, 'utf16le')]];
const JPEG: B = [0xff, 0xd8, 0xff, 0xe0, ...Array(200).fill(7)], PNG: B = [0x89, 0x50, 0x4e, 0x47, ...Array(120).fill(9)];
const f3 = (id: string, d: B): B => [...raw(id), ...be(d.length), 0, 0, ...d], f4 = (id: string, d: B, flags = 0): B => [...raw(id), ...safe(d.length), 0, flags, ...d], f2 = (id: string, d: B): B => [...raw(id), ...be(d.length, 3), ...d];
const id3 = (ver: number, body: B, flags = 0): B => [...raw('ID3'), ver, 0, flags, ...safe(body.length), ...body];
const frame = (): B => { const f: B = Array(417).fill(0); f[0] = 0xff; f[1] = 0xfb; f[2] = 0x90; f[3] = 0; return f; }; // MPEG1 layer III, 128 kbps, 44.1 kHz, stereo
const blob = (...b: B[]) => new Blob([Uint8Array.from(b.flat())]);
const comments = (o: string[]): B => [...le(4), ...raw('test'), ...le(o.length), ...o.flatMap((s) => [...le(str(s).length), ...str(s)])];
const atom = (t: string, ...d: B[]): B => { const x = d.flat(); return [...be(x.length + 8), ...raw(t), ...x]; };
const data = (v: B, kind = 1): B => atom('data', be(kind), be(0), v);

test('ID3v2.3: UTF-16 text, front cover preferred, lyrics, ReplayGain', async () => {
  const apic = (kind: number, img: B) => f3('APIC', [0, ...raw('image/jpg'), 0, kind, 0, ...img]);
  const body = [...f3('TIT2', [1, ...utf16('晚风')]), ...f3('TPE1', [1, ...utf16('周杰伦/费玉清')]), ...f3('TALB', [1, ...utf16('旧书店')]), ...f3('TRCK', [0, ...raw('3/12')]), ...f3('TPOS', [0, ...raw('2/2')]), ...f3('TYER', [0, ...raw('2021')]), ...f3('TCON', [0, ...raw('(26)')]),
    ...apic(0, PNG), ...apic(3, JPEG), ...f3('USLT', [1, ...raw('chi'), ...utf16(''), 0, 0, ...utf16('[00:01.00]第一句')]), ...f3('TXXX', [0, ...raw('replaygain_track_gain'), 0, ...raw('-6.50 dB')])];
  const t = await readTags(blob(id3(3, body), frame(), frame(), frame()));
  assert.equal(t.title, '晚风'); assert.deepEqual(t.artists, ['周杰伦', '费玉清']); assert.equal(t.album, '旧书店'); assert.equal(t.no, 3); assert.equal(t.disc, 2); assert.equal(t.year, 2021); assert.equal(t.genre, 'Ambient');
  assert.equal(t.cover?.type, 'image/jpeg'); assert.equal(t.cover?.data.length, JPEG.length); assert.equal(t.lyrics, '[00:01.00]第一句'); assert.equal(t.gain, -6.5);
  assert.ok(Math.abs(t.duration! - (3 * 417 * 8) / 128000) < .001);
});
test('ID3v2.4: UTF-8, several artists, unsynchronised picture', async () => {
  const img = [...JPEG, 0xff, 0x00, 1, 2], un = img.flatMap((c, i) => (c === 0xff && (img[i + 1] === 0 || img[i + 1] >= 0xe0) ? [c, 0] : [c]));
  const t = await readTags(blob(id3(4, [...f4('TIT2', [3, ...str('Paper Moon')]), ...f4('TPE1', [3, ...str('Elena'), 0, ...str('AC/DC')]), ...f4('TDRC', [3, ...str('2014-05-01')]), ...f4('APIC', [0, ...raw('image/jpeg'), 0, 3, 0, ...un], 2)])));
  assert.equal(t.title, 'Paper Moon'); assert.deepEqual(t.artists, ['Elena', 'AC/DC']); assert.equal(t.year, 2014); assert.deepEqual([...t.cover!.data], img);
});
test('ID3v2.4 written by old iTunes with plain sizes', async () => {
  const long = 'x'.repeat(300), bad = [...raw('TIT2'), ...be(301), 0, 0, 3, ...raw(long)];
  const t = await readTags(blob(id3(4, [...bad, ...f4('TALB', [3, ...str('Album')])]))); assert.equal(t.title, long); assert.equal(t.album, 'Album');
});
test('ID3v2.2 three-letter frames', async () => {
  const t = await readTags(blob(id3(2, [...f2('TT2', [0, ...raw('Old')]), ...f2('TP1', [0, ...raw('Band')]), ...f2('PIC', [0, ...raw('JPG'), 3, 0, ...JPEG])])));
  assert.equal(t.title, 'Old'); assert.deepEqual(t.artists, ['Band']); assert.equal(t.cover?.data.length, JPEG.length);
});
test('GBK that claims to be Latin-1 is read as Chinese, real Latin-1 stays', async () => {
  const gbk = [0xcd, 0xed, 0xb7, 0xe7, 0xb4, 0xa9, 0xb9, 0xfd]; // 晚风穿过
  assert.equal((await readTags(blob(id3(3, f3('TIT2', [0, ...gbk]))))).title, '晚风穿过');
  assert.equal((await readTags(blob(id3(3, f3('TIT2', [0, ...raw('Caf\xe9 del Mar')]))))).title, 'Café del Mar');
});
test('MP3 length comes from the Xing header', async () => {
  const f = frame(); f.splice(36, 12, ...raw('Xing'), ...be(1), ...be(1000)); const t = await readTags(blob(f, frame(), frame())); assert.ok(Math.abs(t.duration! - (1000 * 1152) / 44100) < .001);
});
test('ID3v1 fills in when there is nothing better', async () => {
  const pad = (s: string, n: number) => [...raw(s), ...Array(n - s.length).fill(0)]; const t = await readTags(blob(frame(), frame(), [...raw('TAG'), ...pad('Tail', 30), ...pad('Someone', 30), ...pad('Disc', 30), ...pad('1999', 4), ...pad('', 28), 0, 7, 8]));
  assert.equal(t.title, 'Tail'); assert.equal(t.album, 'Disc'); assert.equal(t.year, 1999); assert.equal(t.no, 7); assert.equal(t.genre, 'Jazz');
});
test('FLAC: length, comments, picture', async () => {
  const info = [...Array(10).fill(0), ...be((44100 * 16) | 0, 3), 0x70 & 0xf0, ...be(44100 * 60), ...Array(16).fill(0)], pic = [...be(3), ...be(10), ...raw('image/jpeg'), ...be(0), ...Array(16).fill(0), ...be(JPEG.length), ...JPEG];
  const c = comments(['TITLE=潮汐表', 'artist=半岛来信', 'ARTIST=南屏', 'ALBUM=海', 'TRACKNUMBER=04', 'DATE=2019', 'REPLAYGAIN_ALBUM_GAIN=-7.1 dB', 'LYRICS=词']);
  const t = await readTags(blob(raw('fLaC'), [0, ...be(34, 3)], info, [4, ...be(c.length, 3)], c, [0x86, ...be(pic.length, 3)], pic));
  assert.equal(t.title, '潮汐表'); assert.deepEqual(t.artists, ['半岛来信', '南屏']); assert.equal(t.no, 4); assert.equal(t.duration, 60); assert.equal(t.albumGain, -7.1); assert.equal(t.cover?.type, 'image/jpeg'); assert.equal(t.lyrics, '词');
});
test('MP4: moov at the end, iTunes list, cover', async () => {
  const mvhd = atom('mvhd', be(0), be(0), be(0), be(1000), be(183500)), ilst = atom('ilst', atom('\xa9nam', data(str('静物'))), atom('\xa9ART', data(str('许多多'))), atom('aART', data(str('许多多'))), atom('\xa9alb', data(str('静物集'))), atom('trkn', data([0, 0, 0, 5, 0, 9, 0, 0], 0)), atom('\xa9day', data(str('2018-01-02'))), atom('covr', data(PNG, 14)), atom('\xa9lyr', data(str('一行'))), atom('----', atom('mean', be(0), raw('com.apple.iTunes')), atom('name', be(0), raw('replaygain_track_gain')), data(raw('-3.2 dB'))));
  const t = await readTags(blob(atom('ftyp', raw('M4A '), be(0)), atom('mdat', Array(5000).fill(1)), atom('moov', mvhd, atom('udta', atom('meta', be(0), atom('hdlr', Array(25).fill(0)), ilst)))));
  assert.equal(t.title, '静物'); assert.equal(t.album, '静物集'); assert.equal(t.no, 5); assert.equal(t.year, 2018); assert.equal(t.duration, 183.5); assert.equal(t.cover?.type, 'image/png'); assert.equal(t.lyrics, '一行'); assert.equal(t.gain, -3.2);
});
test('Opus: comments and length without the pre-skip', async () => {
  const page = (seq: number, gran: number, packet: B): B => { const lace: B = []; let n = packet.length; for (; n >= 255; n -= 255) lace.push(255); lace.push(n); return [...raw('OggS'), 0, 0, ...le(gran), ...le(0), ...le(1), ...le(seq), ...le(0), lace.length, ...lace, ...packet]; };
  const head = [...raw('OpusHead'), 1, 2, ...le(312, 2), ...le(48000), 0, 0, 0], note = [...raw('OpusTags'), ...comments(['TITLE=' + '长'.repeat(200), 'ARTIST=A'])];
  const t = await readTags(blob(page(0, 0, head), page(1, 0, note), page(2, 48000 * 10 + 312, Array(100).fill(3)))); assert.equal(t.title, '长'.repeat(200)); assert.equal(t.duration, 10);
});
test('WAV length', async () => { const t = await readTags(blob(raw('RIFF'), le(0), raw('WAVE'), raw('fmt '), le(16), [1, 0, 2, 0], le(44100), le(176400), [4, 0, 16, 0], raw('data'), le(3528), Array(3528).fill(0))); assert.equal(t.duration, .02); });
test('garbage and cut-off files never throw', async () => {
  for (const b of [blob([]), blob([1, 2, 3]), blob(raw('ID3'), [4, 0, 0, 127, 127, 127, 127]), blob(raw('fLaC'), [4, 255, 255, 255, 1]), blob(raw('OggS'), Array(40).fill(255)), blob(be(8), raw('ftyp'), be(3), raw('moov')), blob(raw('RIFF'), le(9), raw('WAVE'), Array(30).fill(255))]) assert.equal(typeof (await readTags(b)), 'object');
});
test('artists, encodings and file names', () => {
  assert.deepEqual(splitArtists('AC/DC'), ['AC/DC']); assert.deepEqual(splitArtists('Simon & Garfunkel; Paul'), ['Simon & Garfunkel', 'Paul']); assert.deepEqual(splitArtists('甲、乙'), ['甲', '乙']);
  assert.equal(decodeText(Uint8Array.from([0xcd, 0xed])), '晚'); assert.equal(decodeText(Uint8Array.from([0xef, 0xbb, 0xbf, 0x61])), 'a'); assert.equal(decodeText(Uint8Array.from(utf16('词'))), '词');
  assert.deepEqual(fromName('唱片/03. 南屏 - 远山.flac'), { title: '远山', artists: ['南屏'], no: 3 }); assert.deepEqual(fromName('12 晚安.mp3'), { title: '晚安', no: 12 }); assert.deepEqual(fromName('7 Years.mp3'), { title: '7 Years', no: undefined }); assert.deepEqual(fromName('夜航.mp3'), { title: '夜航', no: undefined });
});
