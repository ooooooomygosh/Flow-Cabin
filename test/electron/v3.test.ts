import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Album, SearchPage, Track } from '../../src/shared/types.ts';
import { fromDoc } from '../../src/player/keep.ts';
import { convertV3 } from '../../electron/v3/convert.ts';
import { readV3Backup, readV3Files, readV3Window } from '../../electron/v3/files.ts';
import { fit } from '../../electron/shell/bounds.ts';
import { createFinder, namesOnShelf } from '../../electron/v3/find.ts';
import { asText, diaryV3, writtenV3 } from '../../electron/v3/written.ts';

const now = new Date(2026, 11, 20, 14).getTime();
const items = [
  { id: 'a1', type: 'album', title: '叶惠美', artist: '周杰伦', year: '2003', cover: 'http://y.gtimg.cn/a.jpg', tracks: ['以父之名', '晴天'], trackDetails: [{ title: '以父之名', trackNumber: 1, lengthMillis: 342000, source: 'qq', providerId: '0039MnYb0qxYhV', mediaMid: '0039MnYb0qxYhW' }, { title: '晴天', trackNumber: 3, lengthMillis: 269000, source: 'qq', providerId: '0039MnYb0qxYhX' }], externalIds: { qqAlbumMid: '000MkMni19ClKG' }, notes: '高中', addedAt: '2026-05-01T10:00:00.000Z' },
  { id: 'a2', type: 'album', title: 'In Rainbows', artist: 'Radiohead', year: 2007, cover: 'data:image/png;base64,AAAA', tracks: ['Nude'], externalIds: { itunesCollectionId: 1 }, addedAt: '2026-06-01T10:00:00.000Z' },
  { id: 'a3', type: 'album', title: '本地', artist: '某人', cover: '/desktop-music/local/cover/0123456789abcdef', externalIds: { localAlbum: '0123456789abcdef' }, trackDetails: [{ title: '一', source: 'local', providerId: 'fedcba9876543210' }] },
  { id: 's1', type: 'song', title: '红豆', artist: '王菲', albumTitle: '唱游', trackTimeMillis: 256000, externalIds: { neteaseSongId: 299757 }, cover: 'https://evil.example/x.jpg', addedAt: '2026-07-01T10:00:00.000Z' },
  { id: 'p1', type: 'playlist', title: '夜车', tracks: ['Nude', '晴天'], trackDetails: [{ title: 'Nude', artist: 'Radiohead', source: 'netease', providerId: '22' }, { title: '晴天', artist: '周杰伦' }], externalIds: { playlist: 'netease:123' } },
  null, 5, { id: '', title: 'x' }, { id: 'broken' },
];
const art = { inline: async (b: Buffer) => `cabin://art/inline${b.length}`, local: async (id: string) => `cabin://art/${id}` };

test('records, songs and playlists of version 3', async () => {
  const { library: l, names } = await convertV3({ items }, art);
  assert.deepEqual(l.albums.map((a) => [a.id, a.source, a.title, a.cover]), [['v3:a2', 'qq', 'In Rainbows', 'cabin://art/inline3'], ['qq:album:000MkMni19ClKG', 'qq', '叶惠美', `cabin://img/?u=${encodeURIComponent('https://y.gtimg.cn/a.jpg')}`], ['local:0123456789abcdef', 'local', '本地', 'cabin://art/0123456789abcdef']]);
  assert.deepEqual([l.albums[1].year, l.albums[1].about, l.albums[1].at], [2003, '高中', Date.parse('2026-05-01T10:00:00Z')]);
  assert.deepEqual(l.tracks.map((t) => [t.id, t.title, t.album, t.duration, t.cover]), [['netease:299757', '红豆', '唱游', 256, undefined]], 'an unknown picture host is left out');
  assert.deepEqual(l.playlists.map((p) => [p.id, p.title, p.tracks.map((t) => t.id)]), [['own:v3-p1', '夜车', ['netease:22', 'v3:p1:1']]]);
  assert.deepEqual(names['v3:a2'], { title: 'In Rainbows', artist: 'Radiohead', year: 2007 }); assert.deepEqual(Object.keys(names), ['v3:a2', 'local:0123456789abcdef']);
});

test('hearts, listening and focus of version 3', async () => {
  const song = { index: 1, title: '晴天', artist: '周杰伦' }, album = { id: 'a1', title: '叶惠美', artist: '周杰伦' }, gone = { index: 0, title: '没了的歌', artist: '谁' };
  const data = { items, likes: [{ id: 'a1', ...song, at: now }, { id: 'a1', index: 0, title: '晴天', artist: '周杰伦', at: now - 5 }, { id: 'zz', ...gone, at: now - 9 }],
    plays: [{ id: 1, start: now, end: now + 100e3, durationMs: 100e3, track: song, album }, { id: 2, start: now + 130e3, end: now + 260e3, durationMs: 130e3, track: song, album }, { id: 3, start: now + 900e3, end: now + 910e3, durationMs: 10e3, track: song, album }, { start: 'x' }],
    focus: [{ id: 'f', start: now, end: now + 1500e3, durationMs: 1500e3, completed: true, taskText: '写论文' }, { start: now + 2e6, end: now + 2.3e6, completed: false }, { start: 1 }] };
  const out = await convertV3(data, art), month = out.months['2026-12'], day = month.days['2026-12-20'];
  assert.deepEqual(out.library.tracks.map((t) => t.title), ['晴天', '没了的歌', '红豆']); assert.equal(out.library.tracks[0].id, 'qq:0039MnYb0qxYhX'); assert.match(out.library.tracks[1].id, /^v3:[0-9a-f]{16}$/);
  assert.deepEqual(day.p, [[now, 230, 'qq:0039MnYb0qxYhX']], 'a song cut by a pause is one play again, ten seconds are none');
  assert.deepEqual(day.f, [{ at: now, sec: 1500, note: '写论文', planned: null, finished: true }, { at: now + 2e6, sec: 300, note: '', planned: null, finished: false }]);
  const twice = await convertV3(data, art, { 'days-2026-12': month }); assert.deepEqual(twice.months['2026-12'], month, 'importing again adds nothing');
});

test('the song that was on in version 3 is on again, with what waited behind it', async () => {
  const on = async (deck: unknown, queue?: unknown) => { const { player } = await convertV3({ items, deck, queue }, art), d = fromDoc(player); return player && [d.queue.tracks.map((t) => t.title).join(), d.queue.index, d.time, d.state.from]; }, record = { kind: 'album', id: 'qq:album:000MkMni19ClKG', title: '叶惠美' };
  assert.deepEqual(await on({ id: 'a1', index: 1, position: 130.4, duration: 269, playing: true }), ['以父之名,晴天', 1, 130.4, record]);
  assert.deepEqual(await on({ id: 'a1', index: 0, position: 5 }, { ids: ['a2', 'track:0:p1', 'gone', 'track:9:p1', null, 's1'], repeat: 'off' }), ['以父之名,Nude,晴天,Nude,红豆', 0, 5, record]);
  assert.deepEqual(await on({ id: 'p1', index: 1, position: 0 }), ['Nude,晴天', 1, 0, { kind: 'playlist', id: 'own:v3-p1', title: '夜车' }]); assert.deepEqual(await on({ id: 's1', index: 0, position: 9 }, 'x'), ['红豆', 0, 9, null]);
  for (const nothing of [undefined, null, 'x', {}, { id: 'zz', index: 0 }, { id: 'a1', index: 7 }]) assert.equal(await on(nothing, { ids: ['a1'] }), undefined);
});

test('the files of version 3 are found, and only read', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cabin-test-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); assert.equal(readV3Files(dir), null);
  fs.mkdirSync(path.join(dir, 'local-music/covers'), { recursive: true }); fs.writeFileSync(path.join(dir, 'collection.json'), JSON.stringify({ version: 2, items })); fs.writeFileSync(path.join(dir, 'local-music.json'), JSON.stringify({ folders: [dir, 'relative', 3] })); fs.writeFileSync(path.join(dir, 'local-music/covers/0123456789abcdef.jpg'), 'jpg');
  const v = readV3Files(dir)!; assert.equal(v.items.length, items.length); assert.deepEqual(v.folders, [dir]); assert.equal(v.cover('0123456789abcdef')?.toString(), 'jpg'); assert.equal(v.cover('../../collection'), null); assert.equal(v.storage, null);
  fs.writeFileSync(path.join(dir, 'collection.json'), '{broken'); assert.deepEqual(readV3Files(dir)!.items, []);
  // From before version 3, or when its own file is damaged: the way it kept them first.
  fs.mkdirSync(path.join(dir, 'local')); const rooms = { 'albumCircleRooms/else/items': [['b', { title: '别处的', artist: '谁' }], ['a', { title: '第二次' }]], 'albumCircleRooms/local-room/items': [['a', { title: '叶惠美', artist: '周杰伦', createdAt: now }], ['x', null], 5], 'users/me': [['c', { title: '不是唱片' }]] };
  fs.writeFileSync(path.join(dir, 'local', 'collection.json'), JSON.stringify({ collections: rooms })); assert.deepEqual(readV3Files(dir)!.items, [{ id: 'a', title: '叶惠美', artist: '周杰伦', createdAt: now, addedAt: new Date(now).toISOString() }, { id: 'b', title: '别处的', artist: '谁', addedAt: undefined }]);
});
test('the window opens where version 3 was closed', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cabin-test-')), file = path.join(dir, 'window.json'), side = { x: 1920, y: 0, width: 2560, height: 1400 }, at = () => fit(readV3Window(dir).main, [{ x: 0, y: 25, width: 1512, height: 919 }, side], { width: 1360, height: 850, minWidth: 1000, minHeight: 660 }); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  assert.deepEqual(readV3Window(dir), {}); const usual = at(), there = { x: 2000, y: 80, width: 1500, height: 1000 }; fs.writeFileSync(file, JSON.stringify({ ...there, maximized: true, displayAdapted: true, desktopSink: false }));
  assert.deepEqual(readV3Window(dir), { main: there, maximized: true }); assert.deepEqual(at(), there); for (const odd of ['{', '5', '{"desktopSink":true}', '{"x":"a"}']) { fs.writeFileSync(file, odd); assert.deepEqual(at(), usual); }
});
test('a backup file of version 3 is recognised', () => {
  const file = (o: object) => Buffer.from(JSON.stringify(o)), log = [{ start: now }];
  assert.deepEqual(readV3Backup(file({ kind: 'FlowCabinBackup', version: 5, items: [1], focus: { notes: 'x' }, memory: { focusSessions: { version: 1, sessions: log }, playbackSessions: [2], journalEntries: [3], letters: [4] } })), { items: [1], focus: log, plays: [2], journal: [3], letters: [4], desk: [{ notes: 'x' }] });
  assert.equal(readV3Backup(file({ app: 'flow-cabin' })), null); assert.equal(readV3Backup(Buffer.from([0x1f, 0x8b])), null); assert.equal(readV3Backup(Buffer.from('x')), null);
});

test('a record that only had a name is looked up by it', async () => {
  const page = (o: Partial<SearchPage>): SearchPage => ({ albums: [], tracks: [], more: false, ...o }), al = (id: string, title: string, artist: string, year?: number): Album => ({ id, source: 'qq', title, artists: [artist], year }), tr = (id: string, title: string, artist: string, duration = 240): Track => ({ id, source: 'qq', title, artists: [artist], duration });
  const asked: string[] = []; let answer: (s: string, k: string) => SearchPage = () => page({}), local = { albums: [] as Album[], tracks: [] as Track[] };
  const find = createFinder({ names: () => ({ 'v3:a2': { title: 'In Rainbows', artist: 'Radiohead', year: 2007 } }), local: () => local, search: async (s, k, q) => { asked.push(`${s} ${k} ${q}`); return answer(s, k); }, album: async (id) => ({ ...al(id, 'In Rainbows', 'Radiohead'), tracks: [tr('qq:1', 'Nude', 'Radiohead')] }) });
  assert.ok(find.knows('v3:a2') && find.knows('v3:whatever') && !find.knows('qq:album:1')); await assert.rejects(find.album('v3:a2'), { code: 'gone' }); await assert.rejects(find.album('v3:none'), { code: 'gone' });
  answer = (s) => { if (s === 'qq') throw Object.assign(new Error('x'), { code: 'busy' }); return page({ albums: [al('netease:album:1', 'In Rainbows', '别人'), al('netease:album:2', 'In Rainbows (Deluxe)', 'Radiohead', 2008), al('netease:album:3', 'In Rainbows', 'Radiohead', 2007)] }); };
  const a = await find.album('v3:a2'); assert.deepEqual([a.id, a.tracks![0].albumId, a.tracks![0].id], ['v3:a2', 'v3:a2', 'qq:1']); const n = asked.length; await find.album('v3:a2'); assert.equal(asked.length, n, 'remembered');
  answer = (s) => page({ tracks: s === 'qq' ? [tr('qq:8', 'Nude', '翻唱的人'), tr('qq:9', 'Nude (Live)', 'Radiohead', 400), { ...tr('qq:7', 'Nude', 'Radiohead', 255), playable: false }, tr('qq:6', 'Nude', 'Radiohead', 254)] : [] });
  const want: Track = { id: 'v3:a2:0', source: 'qq', title: 'Nude', artists: ['Radiohead'], duration: 255 }; assert.equal((await find.track(want)).id, 'qq:6'); const own = tr('qq:1', 'x', 'y'); assert.equal(await find.track(own), own);
  answer = () => { throw Object.assign(new Error('x'), { code: 'offline' }); }; await assert.rejects(find.track({ ...want, id: 'v3:other', title: 'Other' }), { code: 'offline' });
  local = { albums: [], tracks: [{ ...tr('local:1', 'Other', 'Radiohead'), source: 'local' }] }; assert.equal((await find.track({ ...want, id: 'v3:other', title: 'Other', duration: undefined })).id, 'local:1');
});

const night = new Date(2026, 11, 20, 22, 5).getTime(), morning = new Date(2026, 11, 20, 9).getTime(), autumn = new Date(2026, 9, 9, 12).getTime();
const wrote = {
  items: [{ id: 'a1', type: 'album', title: '叶惠美', artist: '周杰伦', tags: ['夏天', ' ', '单车'], notes: '高中\n每天听' }, { id: 'a2', title: 'In Rainbows', artist: 'Radiohead' }],
  journal: [{ id: 'j1', body: '今天下雨。\r\n猫睡着了。', tags: ['雨'], createdAt: night }, { id: 'j2', body: '早上又写了一段。', createdAt: morning }, { id: 'j3', body: '删掉的那页', createdAt: night, deletedAt: night }, { id: 'j4', purgedAt: night }, { id: 'j5', body: ' ', createdAt: night }, null],
  letters: [{ direction: 'out', subject: '给小屋', lines: ['谢谢你陪我。', '冬天见。'], at: night }, { direction: 'in', lines: ['路上小心。'], at: morning }, { direction: 'in', lines: ['扔掉的信'], at: morning, trashed: true }],
  desk: [{ notes: '随手记的一句话', tasks: [{ id: 't1', text: '改完引言', done: false, createdAt: now, subtasks: [{ text: '第一段', done: true }, { text: '第二段', done: false }] }, { id: 't2', text: '订火车票', done: true, createdAt: now }] }],
};
test('what a person wrote in version 3 can be read again, once', () => {
  const w = writtenV3(wrote), text = asText(w);
  assert.deepEqual(Object.keys(w), ['日记', '信', '随手记', '还没做完的事', '做完的事', '唱片上的标签和笔记']); assert.deepEqual(w['日记'].map((e) => e[1]), ['2026 年 12 月 20 日 09:00\n早上又写了一段。', '2026 年 12 月 20 日 22:05\n今天下雨。\n猫睡着了。\n标签：雨']);
  assert.deepEqual(w['信'].map((e) => e[1]), ['2026 年 12 月 20 日 09:00 小屋写来的\n路上小心。', '2026 年 12 月 20 日 22:05 写给小屋的\n给小屋\n谢谢你陪我。\n冬天见。']);
  assert.deepEqual([w['还没做完的事'][0][1], w['做完的事'][0][1], w['唱片上的标签和笔记'].map((e) => e[1])], ['· 改完引言\n  · 第一段（做完了）\n  · 第二段', '· 订火车票', ['《叶惠美》周杰伦\n标签：夏天、单车\n高中\n每天听']]);
  assert.match(text, /随手记\n—+\n\n随手记的一句话\n/); assert.doesNotMatch(text, /删掉的那页|扔掉的信|undefined/);
  assert.deepEqual(writtenV3(wrote, w), w, 'the folder and a backup file say the same thing once'); assert.deepEqual(Object.keys(writtenV3({ desk: 'x', letters: [5], journal: {} })), []);
  for (const odd of [{ 日记: null, 信: [null], 随手记: [5, [1]] }, [null, 1], { 日记: 'x' }]) assert.equal(asText(odd as never).trim(), '', 'nonsense is no text and no trouble'); assert.match(asText({ 日记: [null, [1, '还在']] } as never), /^日记\n—+\n\n还在\n$/);
  const more = writtenV3({ journal: [{ body: '后来的', createdAt: night + 1 }] }, w); assert.equal(more['日记'].length, 3); assert.deepEqual(more['信'], w['信'], 'what was there stays');
});
test('the diary goes to its days', () => {
  const d = diaryV3(wrote); assert.deepEqual(d, { '2026-12-20': '早上又写了一段。\n\n今天下雨。\n猫睡着了。' }); assert.deepEqual(diaryV3(wrote, d), d, 'none twice');
  assert.deepEqual(diaryV3({ journal: [{ body: '早上', createdAt: night }] }, d)['2026-12-20'].split('\n\n').at(-1), '早上', 'a part of another entry is an entry of its own');
});
test('focus from before the log, and the sentence beside a task', async () => {
  const both = { start: now, end: now + 1500e3 }, desk = [{ tasks: [{ id: 't2', text: '订火车票' }], sessions: [{ ...both, taskId: 't2', completed: true }, { start: autumn, end: autumn + 1500e3, taskId: 't2', completed: true }] }];
  const out = await convertV3({ focus: [{ ...both, durationMs: 1500e3, completed: true, taskText: '写论文', note: '终于顺了' }], desk }, art);
  assert.deepEqual(out.months['2026-12'].days['2026-12-20'].f.map((f) => f.note), ['写论文：终于顺了'], 'the older list has it as well, it counts once'); assert.deepEqual(out.months['2026-10'].days['2026-10-09'].f, [{ at: autumn, sec: 1500, note: '订火车票', planned: null, finished: true }]);
  const old = readV3Backup(Buffer.from(JSON.stringify({ kind: 'AlbumCircleCollection', version: 2, items: [], focus: desk[0] })))!; assert.equal((await convertV3(old, art)).months['2026-10'].days['2026-10-09'].f.length, 1, 'a file of version 2 has only that list');
});
test('a record finds its name on the shelf when the list of names is gone', () => {
  assert.deepEqual(namesOnShelf({ shelf: [{ id: 'v3:a2', title: 'In Rainbows', artists: ['Radiohead'], year: 2007 }, { id: 'v3:x' }, { id: 5 }, null] })['v3:a2'], { title: 'In Rainbows', artist: 'Radiohead', year: 2007 });
  for (const odd of [undefined, null, 5, {}, { shelf: 'x' }]) assert.deepEqual(namesOnShelf(odd), {});
});
