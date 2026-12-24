import test from 'node:test';
import assert from 'node:assert/strict';
import { mapRecord, wordsToYrc } from '../../electron/music/lrclib.ts';
import { agree, dropCredits, isEmpty, isInstrumental, isTimed, toLrc, words } from '../../electron/music/lyric-text.ts';
import { createLyrics } from '../../electron/music/lyrics.ts';
import type { Provider } from '../../electron/music/provider.ts';
import { parseLyrics } from '../../src/lyrics/parse.ts';
import type { OnlineSource, RawLyrics, Track } from '../../src/shared/types.ts';
import { json } from './samples.ts';

const FILE = `version: '1.0'
metadata:
  title: 'Paper Boat'
lines:
- text: 'Fold it once'
  start_ms: 1000
  end_ms: 2600
  words:
  - text: 'Fold '
    start_ms: 1000
  - text: 'it '
    start_ms: 1300
    end_ms: 1500
  - text: once
    start_ms: 1500
- text: 'don''t sink'
  start_ms: 3200
  end_ms: 3300
  words:
  - text: 'don''t '
    start_ms: 3200
  - text: "sink"
    start_ms: 3250
- text: go
  words:
  - text: go
    start_ms: 5000
  start_ms: 5000
  end_ms: 6000
plain: |
  lines: not these
  - text: nor this
`;
const LRC = '[00:01.00]折一只纸船\n[00:03.20]放在水面上\n[00:05.00]看它慢慢走\n[00:07.00]走到桥那边\n[00:09.00]就不见了';
const YRC = '[1000,1600](1000,300,0)折(1300,200,0)一(1500,300,0)只纸船\n[3200,900](3200,250,0)放在(3450,250,0)水面上\n[5000,900](5000,250,0)看它(5250,250,0)慢慢走\n[7000,900](7000,250,0)走到(7250,250,0)桥那边\n[9000,900](9000,250,0)就(9250,250,0)不见了';

test('LRCLIB word data becomes YRC the page can read', () => {
  const yrc = wordsToYrc(FILE)!;
  assert.deepEqual(yrc.split('\n'), ['[1000,1600](1000,300,0)Fold (1300,200,0)it (1500,1100,0)once', "[3200,300](3200,50,0)don't (3250,250,0)sink", '[5000,1000](5000,1000,0)go']);
  const read = parseLyrics({ format: 'yrc', text: yrc, from: 'LRCLIB' }, { duration: 10 });
  assert.ok(read && read !== 'instrumental'); assert.deepEqual(read.lines.map((l) => l.text), ['Fold it once', "don't sink", 'go']); assert.equal(read.lines[0].words?.length, 3);
  assert.equal(wordsToYrc('lines:\n- text: a\n  start_ms: 1\n'), null); assert.equal(wordsToYrc(''), null);
});
test('LRCLIB records', () => {
  const base = { id: 1, trackName: '纸船', artistName: '南屏', albumName: '', duration: 200 };
  assert.equal(mapRecord({ ...base, instrumental: true })?.format, 'instrumental'); assert.equal(mapRecord({ ...base, syncedLyrics: LRC, plainLyrics: 'x' })?.format, 'lrc'); assert.equal(mapRecord({ ...base, plainLyrics: 'x' })?.format, 'plain'); assert.equal(mapRecord(base), null); assert.equal(mapRecord({ ...base, lyricsfile: FILE, syncedLyrics: LRC })?.format, 'yrc'); assert.equal(mapRecord({ ...base, lyricsfile: FILE, hasWordSync: false, syncedLyrics: LRC })?.format, 'lrc');
});
test('small clean-ups', () => {
  assert.equal(dropCredits('{"t":0,"c":[{"tx":"作词"}]}\n[00:01.00]折'), '[00:01.00]折'); assert.deepEqual(words('[ar:x]\n[00:01.00]折\n[1,2](1,2,0)一\n只(1,2)'), ['折', '一', '只']);
  assert.ok(isInstrumental('[00:00.00]纯音乐，请欣赏')); assert.ok(!isInstrumental(LRC)); assert.ok(isEmpty('[00:00.00]暂无歌词')); assert.ok(isEmpty('[ti:x]\n')); assert.ok(isTimed(LRC)); assert.ok(!isTimed('折一只'));
  assert.equal(toLrc('[1000,1600]zhe(1000,300) yi(1300,200)\n[61500,9]//'), '[00:01.00]zhe yi'); assert.equal(toLrc('[00:03.2]//'), undefined);
});
test('two texts agree only when the lines fall at the same moments', () => {
  assert.ok(agree(LRC, YRC)); assert.ok(!agree(LRC, YRC.replace(/(\d)000/g, '$15000'))); assert.ok(!agree(LRC, '[00:01.00]别的\n[00:03.00]歌词\n[00:05.00]不是\n[00:07.00]这首')); assert.ok(!agree('[00:01.00]一', '[00:01.00]一'), 'one line proves nothing');
});

const track = (source: Track['source'], more: Partial<Track> = {}): Track => ({ id: `${source}:${source === 'netease' ? '11' : '001aaaaaaaaaa1'}`, source, title: '纸船', artists: ['南屏'], duration: 200, ...more });
const lrc: RawLyrics = { format: 'lrc', text: LRC, from: '网易云' }, qrc: RawLyrics = { format: 'qrc', text: YRC.replace(/\((\d+),(\d+),0\)([^(\n]+)/g, '$3($1,$2)'), from: 'QQ 音乐' };
interface World { qq?: RawLyrics | null | Error; netease?: RawLyrics | null | Error; hits?: Partial<Record<OnlineSource, Track[]>>; lrclib?: unknown[] | Error; ttml?: string[] }
function world(w: World) {
  const asked: string[] = [], provider = (s: OnlineSource) => ({ source: s, search: async (_k: string, q: string) => { asked.push(`${s} search ${q}`); return { albums: [], tracks: w.hits?.[s] ?? [], more: false }; }, lyrics: async (id: string) => { asked.push(`${s} words ${id}`); const l = w[s]; if (l instanceof Error) throw l; return l ?? null; } }) as unknown as Provider;
  const finder = createLyrics({ providers: { qq: provider('qq'), netease: provider('netease') }, fetch: async (url) => {
    const u = new URL(url); if (u.hostname === 'lrclib.net') { asked.push('lrclib'); if (w.lrclib instanceof Error) throw w.lrclib; return json(w.lrclib ?? []); }
    assert.equal(u.hostname, 'raw.githubusercontent.com'); const file = u.pathname.split('/').slice(-2).join('/'); asked.push(file); return w.ttml?.includes(file) ? new Response('<tt xmlns="x"><body/></tt>') : new Response('404', { status: 404 });
  } });
  return { finder, asked };
}
test("a source's own word timing ends the search", async () => {
  const { finder, asked } = world({ qq: qrc }), r = await finder.find(track('qq')); assert.equal(r.lyrics?.format, 'qrc'); assert.ok(r.sure); assert.deepEqual(asked, ['qq words 001aaaaaaaaaa1']);
});
test('the community library is asked by song number', async () => {
  const a = world({ netease: lrc, ttml: ['ncm-lyrics/11.ttml'] }); assert.equal((await a.finder.find(track('netease'))).lyrics?.from, 'AMLL');
  const b = world({ qq: { ...lrc }, ttml: ['qq-lyrics/97001.ttml'] }); assert.equal((await b.finder.find(track('qq', { ref: { song: 97001 } }))).lyrics?.from, 'AMLL');
});
test('better timing from elsewhere is used only when its lines agree', async () => {
  const hits = { qq: [track('qq', { duration: 201 })] };
  assert.equal((await world({ netease: lrc, qq: qrc, hits }).finder.find(track('netease'))).lyrics?.from, 'QQ 音乐');
  const other: RawLyrics = { ...qrc, text: qrc.text.replace(/纸船|水面/g, '山海').replace(/\[(\d+)/g, (_, n: string) => `[${Number(n) + 4000}`) };
  assert.equal((await world({ netease: lrc, qq: other, hits }).finder.find(track('netease'))).lyrics?.from, '网易云');
});
test('a local file is matched strictly', async () => {
  const live = [track('qq', { title: '纸船 (Live)' }), track('qq', { duration: 260 }), track('qq', { artists: ['别人'] })];
  const none = world({ qq: qrc, netease: lrc, hits: { qq: live, netease: live.map((t) => ({ ...t, source: 'netease', id: 'netease:11' })) } }), r = await none.finder.find(track('local'));
  assert.equal(r.lyrics, null); assert.ok(r.sure); assert.ok(!none.asked.some((a) => a.includes('words')), 'no words are fetched for a wrong match');
  assert.equal((await world({ qq: qrc, hits: { qq: [...live, track('qq')] } }).finder.find(track('local'))).lyrics?.format, 'qrc');
  const byNumber = world({ netease: lrc, hits: { netease: [track('netease')] }, ttml: ['ncm-lyrics/11.ttml'] }); assert.equal((await byNumber.finder.find(track('local'))).lyrics?.format, 'ttml');
  assert.equal((await world({ lrclib: [{ id: 1, trackName: '纸船', artistName: '南屏', duration: 200, syncedLyrics: LRC }] }).finder.find(track('local'))).lyrics?.from, 'LRCLIB');
});
test('instrumental is an answer', async () => {
  const quiet: RawLyrics = { format: 'instrumental', text: '', from: 'QQ 音乐' }, { finder, asked } = world({ qq: quiet }); assert.equal((await finder.find(track('qq'))).lyrics?.format, 'instrumental'); assert.equal(asked.length, 1);
});
test('a source that cannot be reached leaves the answer open', async () => {
  const down = new Error('down'), r = await world({ qq: down, lrclib: down }).finder.find(track('qq')); assert.equal(r.lyrics, null); assert.equal(r.sure, false); assert.ok(r.trouble);
  const half = await world({ netease: lrc, lrclib: down }).finder.find(track('netease')); assert.equal(half.lyrics?.format, 'lrc'); assert.equal(half.sure, false);
});
test('lines in hand do not wait for servers that stay silent', async () => {
  const never = () => new Promise<Response>(() => {}), provider = (s: OnlineSource, l: RawLyrics | null) => ({ source: s, search: async () => ({ albums: [], tracks: s === 'netease' ? [track('netease')] : [], more: false }), lyrics: async () => l }) as unknown as Provider, find = (t: Track, fetch: () => Promise<Response>) => createLyrics({ providers: { qq: provider('qq', null), netease: provider('netease', lrc) }, fetch, patience: 20 }).find(t);
  for (const t of [track('netease'), track('local')]) { const r = await find(t, never); assert.equal(r.lyrics?.from, '网易云'); assert.equal(r.sure, false, 'they are asked again soon'); }
  const slow = await find(track('netease'), () => new Promise((r) => { setTimeout(() => r(new Response('<tt xmlns="x"><body/></tt>')), 60); })); assert.equal(slow.lyrics?.from, '网易云'); const late = await slow.later; assert.equal(late?.lyrics?.from, 'AMLL'); assert.ok(late?.sure);
  const quick = await find(track('netease'), async () => new Response('[]')); assert.ok(quick.sure); assert.equal(quick.later, undefined);
});
test('candidates: likely ones first, no doubles, one dead source is no loss', async () => {
  const w = { qq: qrc, netease: lrc, hits: { qq: [track('qq', { title: '纸船 (Live)', id: 'qq:001aaaaaaaaaa9' }), track('qq')], netease: [track('netease')] }, lrclib: [{ id: 1, trackName: '木船', artistName: '别人', duration: 90, plainLyrics: '别的歌' }, { id: 2, trackName: '纸船', artistName: '南屏', duration: 200, instrumental: true }] };
  const list = await world(w).finder.candidates(track('local'), ''); assert.deepEqual(list.map((c) => c.from), ['QQ 音乐', '网易云', 'LRCLIB']); assert.equal(list[0].title, '纸船'); assert.equal(list[0].duration, 200);
  assert.equal((await world({ ...w, lrclib: new Error('down') }).finder.candidates(track('local'), '纸船 南屏')).length, 2);
  await assert.rejects(world({ lrclib: new TypeError('fetch failed') }).finder.candidates(track('local'), '纸船'), { code: 'offline' }); assert.deepEqual(await world({}).finder.candidates(track('local'), 'x'), []);
});
