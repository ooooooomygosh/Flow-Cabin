import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isLoose } from '../../src/shared/loose.ts';
import type { LibrarySnapshot } from '../../src/shared/types.ts';
import { createLibrary, inlineRunner, type LibraryOptions } from '../../electron/library/index.ts';
import { discFolder, fromFileName, fromFolderName, repair, splitArtists } from '../../electron/library/names.ts';
import { albumHash, group, VARIOUS } from '../../electron/library/group.ts';
import { decodeText, formatOf } from '../../electron/library/lyrics.ts';
import { readSylt, readTags, sylt, trackHash, type FileMeta } from '../../electron/library/tags.ts';
import { aiffSource } from '../../electron/library/playable.ts';
import { aiff, flac, latin, mp3, png, wide, write } from './files.ts';

/** Closed before their folder is removed, since the last save would bring it back. */
const opened: { close(): Promise<void> }[] = [];
const temp = (t: { after(f: () => Promise<void>): void }) => { const d = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'cabin-test-'))); /* by its long name, as the library calls it: Windows may give a short one */ t.after(async () => { for (const l of opened.splice(0)) await l.close(); fs.rmSync(d, { recursive: true, force: true }); }); return d; };
const until = async (ok: () => boolean) => { for (let i = 0; i < 500; i++) { if (ok()) return; await new Promise((r) => setTimeout(r, 10)); } assert.fail('waited too long'); };

test('file names', () => {
  const n = (f: string) => { const { title, artist, no, disc } = fromFileName(f); return [title, artist, no, disc]; };
  assert.deepEqual(n('/m/03. 晴天.flac'), ['晴天', undefined, 3, undefined]); assert.deepEqual(n('/m/周杰伦 - 晴天.mp3'), ['晴天', '周杰伦', undefined, undefined]);
  assert.deepEqual(n('/m/1-03 - Radiohead - Nude.m4a'), ['Nude', 'Radiohead', 3, 1]); assert.deepEqual(n('/m/99 Luftballons.mp3'), ['99 Luftballons', undefined, undefined, undefined]);
  assert.deepEqual(n('/m/7 rings.mp3'), ['7 rings', undefined, undefined, undefined]); assert.deepEqual(n('/m/01.wav'), ['01', undefined, undefined, undefined]); assert.deepEqual(n('/m/02_Your_Song.ogg'), ['Your Song', undefined, 2, undefined]);
});
test('folder names', () => {
  assert.deepEqual(fromFolderName('周杰伦 - 叶惠美 (2003) [FLAC]'), { title: '叶惠美', artist: '周杰伦', year: 2003 }); assert.deepEqual(fromFolderName('1989'), { title: '1989', year: 1989 });
  assert.equal(fromFolderName('OK Computer [无损]').title, 'OK Computer'); assert.equal(fromFolderName('[24bit] Blue').title, 'Blue'); assert.equal(fromFolderName('Abbey Road (Web of Love)').title.startsWith('Abbey Road'), true);
  assert.equal(discFolder('CD 2'), 2); assert.equal(discFolder('Disc1'), 1); assert.equal(discFolder('第二碟'), 2); assert.equal(discFolder('Discovery'), null);
});
test('names of people and broken encodings', () => {
  assert.deepEqual(splitArtists(['周杰伦/费玉清']), ['周杰伦', '费玉清']); assert.deepEqual(splitArtists(['AC/DC']), ['AC/DC']); assert.deepEqual(splitArtists(['Earth, Wind & Fire']), ['Earth, Wind & Fire']); assert.deepEqual(splitArtists(['A; B', 'b']), ['A', 'B']);
  assert.equal(repair(Buffer.from([0xd6, 0xdc, 0xbd, 0xdc, 0xc2, 0xd7]).toString('latin1')), '周杰伦'); for (const s of ['Björk', 'Sigur Rós', 'Motörhead', 'Café del Mar', '王菲', 'Beyoncé']) assert.equal(repair(s), s);
});

const f = (p: string, o: Partial<FileMeta> = {}): FileMeta => ({ id: trackHash(p), path: p, mtime: 1, size: 1, title: path.basename(p, path.extname(p)), artists: [], ...o });
const titles = (g: ReturnType<typeof group>) => g.albums.map((a) => [a.title, a.artists.join('/'), a.trackCount]);
test('a compilation stays one record', () => {
  const g = group([1, 2, 3].map((n) => f(`/m/合集/${n}.mp3`, { album: '华语金曲', artists: [`歌手${n}`], no: n }))); assert.deepEqual(titles(g), [['华语金曲', VARIOUS, 3]]); assert.deepEqual(g.tracks.map((t) => t.no), [1, 2, 3]);
  const guests = group([1, 2, 3, 4].map((n) => f(`/m/x/${n}.mp3`, { album: 'X', artists: n === 4 ? ['客人', '主人'] : ['主人'], no: n }))); assert.deepEqual(titles(guests), [['X', '主人', 4]]);
});
test('two discs are one record in order, two records of one name are two', () => {
  const two = group([f('/m/A/CD2/01.flac', { album: 'A', albumArtist: 'X', no: 1 }), f('/m/A/CD1/02.flac', { album: 'A', albumArtist: 'X', no: 2 }), f('/m/A/CD1/01.flac', { album: 'A', albumArtist: 'X', no: 1 })]);
  assert.deepEqual(titles(two), [['A', 'X', 3]]); assert.deepEqual(two.tracks.map((t) => [t.disc, t.no]), [[1, 1], [1, 2], [2, 1]]);
  assert.equal(group([f('/m/X/1.flac', { album: 'Greatest Hits', artists: ['X'] }), f('/m/Y/1.flac', { album: 'Greatest Hits', artists: ['Y'] })]).albums.length, 2);
  const copies = group([1, 2].flatMap((n) => [f(`/m/flac/A/${n}.flac`, { album: 'A', albumArtist: 'X', no: n }), f(`/m/mp3/A/${n}.mp3`, { album: 'A', albumArtist: 'X', no: n })])); assert.deepEqual(titles(copies), [['A', 'X', 2], ['A', 'X', 2]]); assert.equal(new Set(copies.albums.map((a) => a.id)).size, 2);
});
test('untagged folders become records, loose songs share a sleeve', () => {
  const g = group([f('/m/周杰伦 - 叶惠美 (2003)/01.mp3', { no: 1 }), f('/m/周杰伦 - 叶惠美 (2003)/02.mp3', { no: 2 }), f('/m/一首歌.mp3')], ['/m']); assert.deepEqual(titles(g), [['叶惠美', '周杰伦', 2], ['m', '', 1]]); assert.equal(g.albums[0].year, 2003);
  const lone = g.tracks.find((t) => t.title === '一首歌')!; assert.equal(lone.albumId, g.albums[1].id); assert.equal(lone.album, undefined); assert.ok(isLoose(lone.albumId)); assert.equal(g.albums[0].id, `local:${albumHash('周杰伦', '叶惠美')}`);
  const two = group([f('/下载/a.mp3', { artists: ['甲'], cover: 'x' }), f('/桌面/b.mp3', { artists: ['乙'], no: 4 })], ['/下载/a.mp3', '/桌面/b.mp3']); assert.deepEqual(titles(two), [['零散的歌', '', 2]], 'files that were dropped one by one, wherever they lie'); assert.deepEqual(two.tracks.map((t) => [t.title, t.no]), [['a', undefined], ['b', undefined]]);
  assert.deepEqual(titles(group([f('/下载/a.mp3', { artists: ['甲'] })], ['/下载/a.mp3'])), [['零散的歌', '甲', 1]]);
});
test('forty thousand songs are sorted into records quickly', () => {
  const many = Array.from({ length: 40_000 }, (_, i) => f(`/m/${i % 400}/${i % 4000}/${i}.flac`, { album: `Album ${i % 4000}`, artists: [`Artist ${i % 400}`], no: Math.floor(i / 4000) + 1 })), at = performance.now();
  assert.equal(group(many, ['/m']).albums.length, 4000); assert.ok(performance.now() - at < 3000);
});
test('any number of loose songs fits into one sleeve', () => { assert.equal(group(Array.from({ length: 150_000 }, (_, i) => f(`/m/${i}.mp3`)), ['/m']).tracks.length, 150_000); });

test('lyrics files in every encoding', () => {
  const line = '[00:12.30]故事的小黄花'; const gbk = Buffer.concat([Buffer.from('[00:12.30]'), Buffer.from([0xb9, 0xca, 0xca, 0xc2])]);
  assert.equal(decodeText(Buffer.from(`\ufeff${line}`)), line); assert.equal(decodeText(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(line, 'utf16le')])), line); assert.equal(decodeText(gbk), '[00:12.30]故事');
  assert.equal(formatOf(line), 'lrc'); assert.equal(formatOf('<?xml version="1.0"?>\n<tt xmlns="x">'), 'ttml'); assert.equal(formatOf('只有字'), 'plain');
  const row = (s: string, at: number) => { const t = Buffer.alloc(4); t.writeUInt32BE(at); return Buffer.concat([Buffer.from(s), Buffer.from([0]), t]); };
  assert.equal(sylt(Buffer.concat([Buffer.from([3]), Buffer.from('eng'), Buffer.from([2, 1, 0]), row('一 ', 1000), row('二', 1500), row('\n三', 62_340)])), '[00:01.00]一 二\n[01:02.34]三');
});

test('AIFF is turned round into WAV, from any position', async (t) => {
  const dir = temp(t), samples = Array.from({ length: 5000 }, (_, i) => (i * 7) % 30000 - 15000); write(dir, { 'a.aiff': aiff(samples, { rate: 48000 }), 'b.aif': aiff(samples, { code: 'sowt' }), 'c.aiff': 'FORMxxxxAIFF' });
  const read = async (name: string, a: number, b: number) => Buffer.from(await new Response((await aiffSource(path.join(dir, name)))!.read(a, b)).arrayBuffer());
  const src = (await aiffSource(path.join(dir, 'a.aiff')))!, all = await read('a.aiff', 0, src.size - 1);
  assert.equal(src.size, 44 + 10_000); assert.equal(all.length, src.size); assert.equal(all.readUInt32LE(24), 48000); assert.deepEqual(samples.map((_, i) => all.readInt16LE(44 + i * 2)), samples);
  for (const [a, b] of [[0, 1], [10, 60], [44, 44], [45, 46], [101, 7777], [src.size - 3, src.size - 1]]) assert.deepEqual(await read('a.aiff', a, b), all.subarray(a, b + 1), `${a}-${b}`);
  assert.deepEqual((await read('b.aif', 44, 10_043)), all.subarray(44)); assert.equal(await aiffSource(path.join(dir, 'c.aiff')), null);
});

async function open(dir: string, o: Partial<LibraryOptions> = {}) {
  let last: LibrarySnapshot | null = null, idle = true, scans = 0;
  const lib = await createLibrary({ dir, runner: inlineRunner, watch: false, changed: (p, text) => { if (idle && p.scanning) scans++; idle = !p.scanning; if (text) last = JSON.parse(text) as LibrarySnapshot; }, ...o }); opened.push(lib);
  return { lib, last: () => last!, done: async (n: number) => until(() => scans >= n && idle), scans: () => scans };
}
test('a folder becomes a library, and only what changed is read again', async (t) => {
  const dir = temp(t), music = path.join(dir, 'music'), cover = png(4), gbk = (s: number[]) => latin(Buffer.from(s));
  write(music, {
    '叶惠美/01.flac': flac({ TITLE: '以父之名', ARTIST: '周杰伦', ALBUM: '叶惠美', TRACKNUMBER: '1/11', DATE: '2003-07-31', REPLAYGAIN_TRACK_GAIN: '-9.31 dB', REPLAYGAIN_ALBUM_GAIN: '-8.5 dB', REPLAYGAIN_TRACK_PEAK: '0.98', LYRICS: '[00:01.00]微凉的晨露\n[00:05.00]沾湿黑礼服' }, { seconds: 342, picture: cover }),
    '叶惠美/03.flac': flac({ TITLE: '晴天', ARTIST: '周杰伦', ALBUM: '叶惠美', TRACKNUMBER: '3' }, { seconds: 269, picture: cover }), '叶惠美/03.lrc': '[00:29.00]故事的小黄花',
    '合辑/a.mp3': mp3([['TIT2', gbk([0xba, 0xec, 0xb6, 0xb9])], ['TPE1', gbk([0xcd, 0xf5, 0xb7, 0xc6])], ['TALB', wide('合辑')], ['TRCK', latin('1')], ['USLT', Buffer.concat([Buffer.from([1]), Buffer.from('chi'), Buffer.from([0xff, 0xfe, 0, 0]), Buffer.from([0xff, 0xfe]), Buffer.from('还没好好地感受 雪花绽放的气候 我们一起颤抖', 'utf16le')])]]),
    '合辑/b.mp3': mp3([['TIT2', wide('后来')], ['TPE1', wide('刘若英')], ['TALB', wide('合辑')], ['TRCK', latin('2')]]), '合辑/cover.png': png(2000),
    '散.wav': 'not audio', '.Trashes/x.mp3': 'x', '封面.txt': 'x', '空.mp3': '',
  });
  const large: number[] = [], a = await open(path.join(dir, 'v4'), { shrink: (b) => { large.push(b.length); return png(1200); } });
  assert.equal(await a.lib.add([music, path.join(dir, 'nothing')]), true); assert.equal((JSON.parse(a.lib.snapshot()) as LibrarySnapshot).scanning, true, 'answers before it has read anything');
  await a.done(1); const s = a.last(); assert.deepEqual(s.folders, [music]); assert.equal(s.scanning, false); assert.equal(s.tracks.length, 5);
  const jay = s.albums.find((x) => x.title === '叶惠美')!, mix = s.albums.find((x) => x.title === '合辑')!; assert.deepEqual([jay.artists, jay.year, jay.released, mix.artists], [['周杰伦'], 2003, '2003-07-31', [VARIOUS]]);
  const [one, three] = s.tracks.filter((x) => x.albumId === jay.id); assert.deepEqual([one.title, one.duration, one.gain, one.albumGain, one.peak, one.no, three.no], ['以父之名', 342, -9.31, -8.5, .98, 1, 3]);
  assert.equal(one.cover, three.cover); assert.equal(one.cover, jay.cover); const hash = jay.cover!.slice(12); assert.deepEqual(await a.lib.art(hash), cover);
  assert.equal(s.tracks.find((x) => x.title === '红豆')?.artists[0], '王菲', 'GBK tags are repaired'); await until(() => large.length === 1); await until(() => fs.readdirSync(path.join(dir, 'v4', 'art')).every((n) => /^[a-f0-9]{40}$/.test(n)));
  assert.equal((await a.lib.art(mix.cover!.slice(12)))!.length, png(1200).length, 'the large folder picture was made smaller once'); assert.equal(await a.lib.art('../../x'), null);

  assert.deepEqual(await a.lib.lyrics(three.id), { format: 'lrc', text: '[00:29.00]故事的小黄花', from: '同名文件' }); assert.equal((await a.lib.lyrics(one.id))?.from, '内嵌'); assert.equal((await a.lib.lyrics(one.id))?.format, 'lrc');
  const uslt = await a.lib.lyrics(s.tracks.find((x) => x.title === '红豆')!.id); assert.deepEqual([uslt?.format, uslt?.text.slice(0, 7)], ['plain', '还没好好地感受']); assert.equal(await a.lib.lyrics(s.tracks.find((x) => x.title === '后来')!.id), null);
  assert.equal(a.lib.mediaUrl(one), `cabin://media/${one.id.slice(6)}`); assert.equal(a.lib.mediaUrl({ id: 'qq:x' }), null); assert.equal((await a.lib.media(one.id.slice(6)))!.type, 'audio/flac'); assert.equal(await a.lib.media('nope'), null);
  await a.lib.close();

  const read: string[] = [], b = await open(path.join(dir, 'v4'), { runner: (job, on) => inlineRunner(job, (e) => { if (e.type === 'files') read.push(...e.files.map((x) => path.basename(x.path))); on(e); }) });
  assert.equal((JSON.parse(b.lib.snapshot()) as LibrarySnapshot).tracks.length, 5, 'there at once after a restart');
  fs.renameSync(path.join(music, '叶惠美/03.flac'), path.join(music, '叶惠美/03 晴天.flac')); fs.rmSync(path.join(music, '合辑/b.mp3')); b.lib.scan(); await b.done(1);
  assert.deepEqual(read, ['03 晴天.flac'], 'only the renamed file was opened'); assert.equal(b.last().tracks.length, 4); assert.equal(b.last().tracks.find((x) => x.title === '晴天')!.id, three.id, 'a renamed song keeps its heart');

  fs.renameSync(music, `${music}-away`); b.lib.scan(); await b.done(2); assert.equal(b.last().tracks.length, 4, 'an unplugged drive does not empty the shelf'); fs.renameSync(`${music}-away`, music);
  await b.lib.add([path.join(music, '合辑')]); await b.done(3); assert.deepEqual(b.last().folders, [music], 'a folder inside a known one adds nothing'); b.lib.remove(music); assert.deepEqual([b.last().tracks.length, b.last().folders.length], [0, 0]);
});
test('every file is closed again, also one that is no song at all', async (t) => {
  const dir = temp(t), music = path.join(dir, 'music'), open = () => (process.platform === 'win32' ? 0 : fs.readdirSync('/dev/fd').length); write(music, { 'a.flac': flac({ TITLE: 'A' }), 'x.mp3': 'x', 'y.wav': 'not audio', 'z.m4a': 'z'.repeat(31), 'w.ogg': 'w'.repeat(32), 'v.flac': 'v'.repeat(5000) });
  for (const n of fs.readdirSync(music)) { const f = path.join(music, n); await readTags(f, fs.statSync(f)); await readSylt(f); } // what the library loads once is loaded now
  const before = open(); for (const n of fs.readdirSync(music)) { const f = path.join(music, n); assert.ok((await readTags(f, fs.statSync(f))).meta.title); await readSylt(f); } assert.equal(open(), before);
  fs.renameSync(music, `${music}-2`); // on Windows a single open file would forbid it
});
test('single songs can be dropped, vanish when deleted, and folders are watched', async (t) => {
  const dir = temp(t), song = path.join(dir, 'm', 'a.flac'); write(dir, { 'm/a.flac': flac({ TITLE: 'A' }), 'm/b.flac': flac({ TITLE: 'B' }), 'w/c.flac': flac({ TITLE: 'C' }) });
  const a = await open(path.join(dir, 'v4'), { watch: true }); assert.equal(await a.lib.add([path.join(dir, 'x.txt')]), false); await a.lib.add([song]); await a.done(1); assert.deepEqual(a.last().tracks.map((x) => x.title), ['A']);
  await a.lib.add([path.join(dir, 'w')]); await a.done(2); assert.equal(a.last().tracks.length, 2); await new Promise((r) => setTimeout(r, 300)); write(dir, { 'w/d.flac': flac({ TITLE: 'D' }) });
  await until(() => a.last().tracks.length === 3); fs.rmSync(song); a.lib.scan(); await until(() => a.last().tracks.length === 2 && !a.last().scanning); assert.deepEqual(a.last().tracks.map((x) => x.title).sort(), ['C', 'D']);
  const n = a.scans(); write(dir, { 'w/c.lrc': '[00:01.00]一句' }); await until(() => a.scans() > n); // words laid beside a song are looked for at once
});
test('whoever drops songs is told which they are, new ones and those the shelf has had for long', async (t) => {
  const dir = temp(t), at = (n: string) => path.join(dir, n); write(at('m'), songs(3)); const a = await open(at('v4')), one = at('m/第一张/1.flac'); await a.lib.add([one]); assert.deepEqual(await a.lib.songsIn([one]), [idOf(a.last(), '歌1')], 'it waits for the scan');
  await a.lib.add([at('m')]); assert.equal((await a.lib.songsIn([at('m')])).length, 3); const n = a.scans(); await a.lib.add([one]); assert.deepEqual(await a.lib.songsIn([one, at('nowhere')]), [idOf(a.last(), '歌1')]); assert.ok(a.scans() <= n + 1);
});
test('a scanner that dies is started again, but not for ever', async (t) => {
  const dir = temp(t); write(dir, { 'm/a.flac': flac({ TITLE: 'A' }) }); let starts = 0; const said: string[] = [];
  const a = await open(path.join(dir, 'v4'), { log: (m) => said.push(m), runner: (job, on) => { starts++; setTimeout(() => on({ type: 'failed', job: job.job, message: 'gone' }), 5); return { stop() {} }; } });
  await a.lib.add([path.join(dir, 'm')]); await until(() => said.length === 3 && !(JSON.parse(a.lib.snapshot()) as LibrarySnapshot).scanning); assert.equal(starts, 3);
});
test('records with a name that looks hidden are read, what the system hides is not', async (t) => {
  const dir = temp(t), m = path.join(dir, 'm'), real = ['...And Justice for All/One.flac', '...Baby One More Time.flac', '$uicideboy$/Paris.flac', '.38 Special/Hold On Loosely.flac', '$ave Dat Money.flac', 'My First.app/x.flac', 'Best of.Bundle/y.flac'];
  const not = ['._One.flac', '.Trashes/501/a.flac', '.Trash-1000/files/a.flac', '$RECYCLE.BIN/a.flac', '@eaDir/a.flac', '#recycle/a.flac', '.git/a.flac', 'Sounds.app/Contents/Resources/a.flac', '照片.photoslibrary/a.flac'];
  write(m, { ...Object.fromEntries([...real, ...not].map((n) => [n, flac({ TITLE: n })])), 'Sounds.app/Contents/Info.plist': '<plist/>' });
  const a = await open(path.join(dir, 'v4')); await a.lib.add([m]); await a.done(1); assert.deepEqual(a.last().tracks.map((x) => x.title).sort(), [...real].sort());
});

const songs = (n: number, more = '') => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${more}第一张/${i + 1}.flac`, flac({ TITLE: `歌${i + 1}`, ALBUM: '第一张', ARTIST: '甲', TRACKNUMBER: String(i + 1) }, { seconds: 100 + i })]));
const idOf = (s: LibrarySnapshot, title: string) => s.tracks.find((x) => x.title === title)?.id;
const missing = (s: LibrarySnapshot) => (s as LibrarySnapshot & { missing?: string[] }).missing;
test('a page can ask for a small copy of a sleeve, which is made once', async (t) => {
  const dir = temp(t), music = path.join(dir, 'm'); write(music, { '雪/a.mp3': mp3([['TIT2', wide('雪')], ['TALB', wide('雪')]]), '雪/cover.png': png(1000) });
  const asked: (number | undefined)[] = [], a = await open(path.join(dir, 'v4'), { shrink: (_b, side) => { asked.push(side); return png(20); } });
  await a.lib.add([music]); await a.done(1); const hash = a.last().albums[0].cover!.slice(12), art = path.join(dir, 'v4', 'art');
  const both = await Promise.all([a.lib.art(hash, 384), a.lib.art(hash, 96)]); assert.deepEqual(both.map((b) => b!.length), [png(20).length, png(20).length]);
  await until(() => fs.existsSync(path.join(art, `${hash}-384`)) && fs.existsSync(path.join(art, `${hash}-96`))); await a.lib.art(hash, 384); assert.deepEqual(asked.filter((n) => n).sort(), [384, 96]);
  assert.equal((await a.lib.art(hash))!.length, png(1000).length); assert.equal((await a.lib.art(hash, 7))!.length, png(1000).length, 'no other sizes');
});
test('the folders outlive a damaged index', async (t) => {
  const dir = temp(t), m = path.join(dir, 'm'); write(m, songs(2)); let kept: string[] = []; const said: string[] = [];
  const a = await open(path.join(dir, 'v4'), { keepRoots: (r) => { kept = r; } }); await a.lib.add([m]); await a.done(1); const id = idOf(a.last(), '歌1'); await a.lib.close(); assert.deepEqual(kept, [m]);
  for (const n of ['index.json', 'index.json.bak']) fs.writeFileSync(path.join(dir, 'v4', n), '{"version":1,"roots":["/U');
  const b = await open(path.join(dir, 'v4'), { roots: kept, log: (x) => said.push(x) }); assert.deepEqual(b.lib.folders, [m]); assert.match(said[0], /index was unreadable/); b.lib.scan(); await b.done(1); assert.equal(idOf(b.last(), '歌1'), id); b.lib.scan(); await b.done(2); await b.lib.close();
  // One damaged file is no loss at all, and a library from before the folders had a document of their own hands them over.
  fs.writeFileSync(path.join(dir, 'v4', 'index.json'), ''); let told: string[] | undefined; const c = await open(path.join(dir, 'v4'), { keepRoots: (r) => { told = r; } }); assert.deepEqual([c.lib.folders, told], [[m], [m]]);
});
test('an index with nonsense inside is built again and does not stop the start', async (t) => {
  const dir = temp(t), m = path.join(dir, 'm'); write(m, songs(2)); const good = { version: 1, roots: [m], files: [], art: {} };
  for (const odd of [{ roots: [null, 7] }, { files: [null] }, { files: [{ id: 'a', path: '/x/a.mp3' }] }, { left: [null] }, { fresh: 5 }, { arrived: { a: 1 } }]) {
    const at = path.join(dir, `v4-${Object.keys(odd)[0]}-${JSON.stringify(odd).length}`); write(at, { 'index.json': JSON.stringify({ ...good, ...odd }) }); const a = await open(at, { roots: [m] }); a.lib.scan(); await a.done(1); assert.equal(a.last().tracks.length, 2, JSON.stringify(odd)); await a.lib.close();
  }
});
test('on a disk without room the songs come, and their covers with the next scan that has some', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, async (t) => {
  const dir = temp(t), m = path.join(dir, 'm'), home = path.join(dir, 'v4'); write(m, { 'a.flac': flac({ TITLE: '晴天', ARTIST: '周杰伦', ALBUM: '叶惠美' }, { picture: png(4) }) }); fs.mkdirSync(home); fs.chmodSync(home, 0o555);
  const a = await open(home); await a.lib.add([m]); await a.done(1); assert.deepEqual([a.last().tracks.length, a.last().tracks[0].cover], [1, undefined]); const { id } = a.last().tracks[0];
  fs.chmodSync(home, 0o755); a.lib.scan(); await a.done(2); assert.match(a.last().tracks[0].cover!, /^cabin:/); assert.equal(a.last().tracks[0].id, id); await a.lib.close();
});
test('a folder that is not there is kept and named', async (t) => {
  const dir = temp(t), m = path.join(dir, 'm'), away = path.join(dir, '外接盘/音乐'); write(m, songs(1)); const a = await open(path.join(dir, 'v4'));
  assert.equal(await a.lib.add([away]), false, 'by hand only what exists'); assert.equal(await a.lib.add([m, away], true), true); await a.done(1); assert.deepEqual([a.last().folders, missing(a.last()), a.last().tracks.length], [[m, away], [away], 1]);
  write(away, { '乙.flac': flac({ TITLE: '乙' }) }); a.lib.scan(); await a.done(2); assert.deepEqual([missing(a.last()), a.last().tracks.length], [undefined, 2]);
});
test('songs keep their hearts when the folder is renamed or moved', async (t) => {
  const dir = temp(t), at = (n: string) => path.join(dir, n), v4 = at('v4'), a = await open(v4); write(at('a'), songs(3)); await a.lib.add([at('a')]); await a.done(1); const one = idOf(a.last(), '歌1')!, album = a.last().albums[0].id;
  // Renamed, and the new place added: the old folder has nothing left to wait for.
  fs.renameSync(at('a'), at('b')); await a.lib.add([at('b')]); await a.done(2); assert.deepEqual([a.last().folders, a.last().tracks.length, idOf(a.last(), '歌1'), a.last().albums[0].id], [[at('b')], 3, one, album]); assert.equal(a.lib.file(one)?.path, at('b/第一张/1.flac'));
  // First taken off the list, then added again somewhere else, with a restart between the two.
  fs.renameSync(at('b'), at('c')); a.lib.remove(at('b')); assert.equal(a.last().tracks.length, 0); await a.lib.close(); const b = await open(v4); await b.lib.add([at('c')]); await b.done(1); assert.equal(idOf(b.last(), '歌1'), one);
  // Copied: other times on the files, the same place in the folder. Both are here for a while, then the first one goes.
  fs.cpSync(at('c'), at('d'), { recursive: true }); await b.lib.add([at('d')]); await b.done(2); assert.equal(b.last().tracks.length, 6); b.lib.remove(at('c')); await b.done(3); assert.deepEqual([b.last().tracks.length, idOf(b.last(), '歌1')], [3, one]);
  // Said by hand where it went.
  fs.renameSync(at('d'), at('e')); assert.equal(await b.lib.move(at('d'), at('nowhere')), false); assert.deepEqual(b.last().folders, [at('d')]); assert.equal(await b.lib.move(at('d'), at('e')), true); await until(() => b.last().tracks.length === 3 && !b.last().scanning); assert.deepEqual([b.last().folders, idOf(b.last(), '歌1')], [[at('e')], one]);
});
test('a copy on another disk is not mistaken for a move, and a playlist keeps its own copy', async (t) => {
  const dir = temp(t), at = (n: string) => path.join(dir, n), used = new Set<string>(), a = await open(at('v4'), { used: () => used }); write(at('a'), songs(2)); await a.lib.add([at('a')]); await a.done(1); const first = idOf(a.last(), '歌1')!;
  fs.cpSync(at('a'), at('b'), { recursive: true }); await a.lib.add([at('b')]); await a.done(2); const second = a.last().tracks.find((x) => x.title === '歌1' && x.id !== first)!.id;
  used.add(second.slice(6)); a.lib.remove(at('a')); await a.done(3); assert.equal(idOf(a.last(), '歌1'), second, 'the one in the playlist stays'); assert.equal(a.lib.file(first)?.path, at('b/第一张/1.flac'), 'and the other still plays');
  // A single folder that moved inside the library, with a second song of the same size: nothing is guessed.
  write(at('b'), { '两首/x.flac': flac({ TITLE: 'X' }), '两首/y.flac': flac({ TITLE: 'Y' }) }); a.lib.scan(); await a.done(4); const x = idOf(a.last(), 'X'); fs.utimesSync(at('b/两首/x.flac'), 5, 5); fs.utimesSync(at('b/两首/y.flac'), 5, 5); a.lib.scan(); await a.done(5);
  fs.renameSync(at('b/两首'), at('b/另一处')); a.lib.scan(); await a.done(6); assert.notEqual(idOf(a.last(), 'X'), idOf(a.last(), 'Y')); assert.equal(a.last().tracks.length, 4); assert.ok(x);
});
test('a move is still understood when quitting cut the scan short', async (t) => {
  const dir = temp(t), at = (n: string) => path.join(dir, n), a = await open(at('v4')); write(at('a'), songs(2)); await a.lib.add([at('a')]); await a.done(1); const one = idOf(a.last(), '歌1'); await a.lib.close(); fs.renameSync(at('a'), at('b'));
  const b = await open(at('v4'), { runner: (job, on) => inlineRunner(job, (e) => { if (e.type !== 'end') on(e); }) }); await b.lib.add([at('b')]); await until(() => (JSON.parse(b.lib.snapshot()) as LibrarySnapshot).tracks.length === 4 || !!b.last()?.tracks.length); await new Promise((r) => setTimeout(r, 100)); b.lib.closeSync();
  const c = await open(at('v4')); c.lib.scan(); await c.done(1); assert.deepEqual([c.last().folders, c.last().tracks.length, idOf(c.last(), '歌1')], [[at('b')], 2, one]);
});
