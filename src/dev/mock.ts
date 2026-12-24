// Development only: `?mock` fills the cabin with made-up records so every page can be looked at without files or accounts.
import type { Album, Track } from '../shared/types.ts';
import { library } from '../library/index.tsx';
import { bridge } from '../bridge/index.ts';

const PAL = [['#20303c', '#d98e5f', '#f0dcb8'], ['#7b2d2b', '#e0b15f', '#f2e6d0'], ['#e6d9c0', '#2d3b36', '#b8573d'], ['#2b2440', '#d47a92', '#f4cfa4'], ['#a9bcc6', '#233142', '#e9b872'], ['#d3a15a', '#4a2620', '#f7ead0'], ['#101418', '#8aa3b8', '#e8e2d4'], ['#c9563c', '#f1d7ac', '#26221f'], ['#55606e', '#dcd3c2', '#c08552'], ['#efe7d6', '#c7432f', '#1f1d1b']];
const NAMES: [string, string, number][] = [['晚风穿过旧书店', '林间放映室', 2021], ['潮汐表', '半岛来信', 2019], ['二十四节气', '南屏', 2023], ['雨夜电车', '末班', 2018], ['第七个冬天', '沈听澜', 2024], ['山野来函', '鹿与野火', 2020], ['慢慢走回家', '陈小满', 2022], ['蓝色厨房', 'The Low Tide', 2017], ['一百零八扇窗', '乌有乡', 2015], ['午后三点的猫', '可颂乐队', 2025], ['唱片背面', '周末练习室', 2016], ['灯塔看守人', '北纬三十', 2019], ['旧信与新雪', '顾青', 2024], ['城市植物志', '绿皮车', 2021], ['Paper Moon Motel', 'Elena Marsh', 2014], ['Slow Weather', 'Harbour Lights', 2020], ['长夜漫谈', '电台 1987', 1987], ['野餐计划', '橘子汽水', 2023], ['静物', '许多多', 2018], ['海边的理发店', '半岛来信', 2022], ['冬眠指南', '林间放映室', 2024], ['Letters Unsent', 'Elena Marsh', 2011], ['夏天的最后一班船', '末班', 2020], ['远山淡影', '南屏', 2016]];
const SONGS = ['开灯', '靠窗的位置', '写给明天的信', '热水壶', '楼下便利店', '云从山后来', '借一把伞', '钟表匠', '回声', '晚安', '未寄出', '第三个路口'];
function rnd(s: number) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function art(i: number): string {
  const [a, b, c] = PAL[i % PAL.length], r = rnd(i * 97 + 13); let s = ''; const k = i % 6;
  if (k === 0) s = `<circle cx="${180 + r() * 240}" cy="${170 + r() * 120}" r="${70 + r() * 70}" fill="${b}"/><path d="M0 420 Q150 ${330 + r() * 60} 300 410 T600 390 V600 H0Z" fill="${c}"/><path d="M0 500 Q200 430 600 510 V600 H0Z" fill="${b}" opacity=".7"/>`;
  if (k === 1) for (let j = 0; j < 9; j++) s += `<rect x="${60 + j * 54}" y="${120 + r() * 160}" width="34" height="${200 + r() * 180}" fill="${j % 3 ? b : c}"/>`;
  if (k === 2) s = `<rect x="110" y="90" width="380" height="420" fill="${b}"/><rect x="140" y="120" width="320" height="250" fill="${c}"/><circle cx="${240 + r() * 120}" cy="270" r="60" fill="${a}"/>`;
  if (k === 3) for (let j = 0; j < 7; j++) s += `<circle cx="300" cy="300" r="${250 - j * 34}" fill="${[a, b, c][j % 3]}"/>`;
  if (k === 4) s = `<path d="M0 600 L300 ${140 + r() * 80} L600 600Z" fill="${b}"/><path d="M300 600 L460 300 L600 520 V600Z" fill="${c}"/><circle cx="450" cy="150" r="44" fill="${c}"/>`;
  if (k === 5) for (let j = 0; j < 26; j++) s += `<rect x="${r() * 560}" y="${r() * 560}" width="${20 + r() * 90}" height="${6 + r() * 22}" fill="${j % 2 ? b : c}" transform="rotate(${-20 + r() * 40} 300 300)"/>`;
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="${a}"/>${s}</svg>`)}`;
}
export const albums: Album[] = NAMES.map(([title, artist, year], i) => {
  const id = `local:mock-${i}`, cover = i === 17 ? undefined : art(i), n = 8 + (i % 5);
  const tracks: Track[] = Array.from({ length: n }, (_, j) => ({ id: `${id}/${j + 1}`, source: 'local', title: SONGS[(i * 3 + j) % SONGS.length], artists: [artist], album: title, albumId: id, cover, duration: 24, no: j + 1, disc: 1, year, url: `/test/fixtures/audio/${'abc'[j % 3]}.m4a` }));
  return { id, source: 'local', title, artists: [artist], cover, year, trackCount: n, tracks };
});
export const LRC = `[00:00.50]窗外的雨下了一整夜\n[00:03.80]我把灯调暗一点\n[00:06.90]唱针落下的那一瞬间\n[00:10.20]世界就安静了\n[00:13.60]你说慢慢来没有关系\n[00:16.90]反正夜还很长\n[00:20.10]反正歌还没唱完`;

/** Replaces the parts of the bridge that need a disk, then fills the stores. */
export async function install(): Promise<void> {
  bridge.library.get = async () => ({ folders: ['/Users/me/Music/唱片'], tracks: albums.flatMap((a) => a.tracks!), albums, scanning: false });
  bridge.sky.now = async () => null; bridge.sky.places = async () => [];
  bridge.music.album = async (id) => { const a = albums.find((x) => x.id === id); if (!a) throw Object.assign(new Error('gone'), { code: 'gone' }); return a; };
  bridge.music.resolve = async (t) => ({ url: t.url! });
  bridge.music.lyrics = async () => ({ format: 'lrc', text: LRC, from: '同名文件' });
  library.set({ shelf: albums.slice(0, 14).map((a, i) => ({ ...a, tracks: undefined, at: Date.now() - i * 864e5 })), hearts: albums.slice(0, 9).map((a, i) => ({ ...a.tracks![i % 5], at: Date.now() - i * 36e5 })), playlists: [{ id: 'own:1', title: '写论文的晚上', at: Date.now(), tracks: albums.slice(3, 8).map((a) => a.tracks![0]) }, { id: 'own:2', title: '下雨', at: Date.now() - 9e8, tracks: albums.slice(8, 12).map((a) => a.tracks![2]) }] });
}
