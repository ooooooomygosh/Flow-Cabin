import { test } from 'node:test';
import assert from 'node:assert/strict';
import { match, titleParts } from '../../src/bridge/match.ts';
import { findLyrics, searchLyrics } from '../../src/bridge/lrclib.ts';
import type { Track } from '../../src/shared/types.ts';

const track: Track = { id: 'local:1', source: 'local', title: '远山 (Remastered 2011)', artists: ['南屏'], album: '远山淡影', duration: 201 };
const row = (o: object) => ({ trackName: '远山', artistName: '南屏', albumName: '远山淡影', duration: 200, syncedLyrics: '[00:01.00]a', plainLyrics: 'a', instrumental: false, ...o });
const server = (routes: { get?: unknown; search?: unknown; status?: number }) => { const seen: string[] = []; return { seen, fetch: async (u: string) => { seen.push(u); const b = u.includes('/api/get') ? routes.get : routes.search; return new Response(b === undefined ? 'null' : JSON.stringify(b), { status: routes.status ?? (b === undefined ? 404 : 200) }); } }; };

test('versions of a title', () => {
  assert.equal(titleParts('Song (feat. X) [2011 Remaster]').core, 'song'); assert.equal(titleParts('Ｓｏｎｇ').core, 'song'); assert.equal(titleParts('(Reprise)').core, 'reprise');
  assert.ok(titleParts('Song - Live at Home').tags.has('live'));
});
test('strict: title, singer and length must all agree', () => {
  const ok = { title: '远山', artist: '南屏', duration: 200 };
  assert.ok(match(track, ok).sure); assert.ok(!match(track, { ...ok, title: '远山 (Live)' }).sure); assert.ok(!match(track, { ...ok, artist: '别人' }).sure); assert.ok(!match(track, { ...ok, duration: 240 }).sure); assert.ok(!match(track, { ...ok, duration: undefined }).sure); assert.ok(!match(track, { ...ok, title: '远山如黛' }).sure);
});
test('exact hit is enough', async () => { const s = server({ get: row({}) }); const r = await findLyrics(track, s.fetch); assert.equal(r?.format, 'lrc'); assert.equal(r?.from, 'LRCLIB'); assert.equal(s.seen.length, 1); assert.match(s.seen[0], /duration=201/); });
test('falls back to search and refuses the wrong recording', async () => {
  const s = server({ search: [row({ duration: 320 }), row({ artistName: '翻唱的人' }), row({ syncedLyrics: null, plainLyrics: 'plain' }), row({ syncedLyrics: '[00:02.00]b' })] }); assert.equal((await findLyrics(track, s.fetch))?.text, '[00:02.00]b');
  assert.equal(await findLyrics(track, server({ search: [row({ duration: 320 })] }).fetch), null);
});
test('nothing is asked when the file does not say enough', async () => { const s = server({}); assert.equal(await findLyrics({ ...track, artists: [] }, s.fetch), null); assert.equal(await findLyrics({ ...track, duration: undefined }, s.fetch), null); assert.equal(s.seen.length, 0); });
test('trouble is reported, not remembered as "no lyrics"', async () => {
  await assert.rejects(findLyrics(track, server({ status: 429 }).fetch), { code: 'busy' }); await assert.rejects(searchLyrics(track, '', async () => { throw new TypeError('net'); }), { code: 'offline' });
});
test('candidates: best first, no duplicates, no empties', async () => {
  const r = await searchLyrics(track, '远山', server({ search: [row({ trackName: '别的', syncedLyrics: 'x' }), row({}), row({}), row({ syncedLyrics: null, plainLyrics: null })] }).fetch); assert.deepEqual(r.map((c) => c.title), ['远山', '别的']); assert.equal(r[0].artist, '南屏');
});
