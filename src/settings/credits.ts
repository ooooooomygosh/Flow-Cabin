// Whose work the cabin stands on. Built-in albums bring their own credit from public/music/index.json;
// the full notices for the online sources are in electron/music/NOTICE.txt.
export const HOME = 'https://github.com/ooooooomygosh/Flow-Cabin';
export const LICENCE = `${HOME}/blob/main/LICENSE`;
export const CREDITS: { name: string; items: { name: string; by: string; url?: string }[] }[] = [
  { name: '画', items: [{ name: '小屋、她、可颂和麻薯', by: '为这间小屋画的，用了 AI 绘画工具' }] },
  { name: '字体', items: [{ name: '思源宋体', by: 'Adobe · OFL 1.1', url: 'https://github.com/adobe-fonts/source-han-serif' }] },
  { name: '环境声', items: [
    { name: '窗上的雨 · 虫鸣 · 炉火', by: 'Piotrek Żyła · 公有领域', url: 'https://archive.org/details/aporee_51783_60423' },
    { name: '大雨', by: 'alas23/sala · 公有领域', url: 'https://archive.org/details/aporee_61123_70270' },
    { name: '雪风', by: 'Angus Carlyle · 公有领域', url: 'https://archive.org/details/aporee_65561_75722' },
    { name: '海浪', by: 'Josue Amador · 公有领域', url: 'https://archive.org/details/aporee_61695_70974' },
    { name: '鸟鸣', by: 'Curtis James · 公有领域', url: 'https://archive.org/details/aporee_53172_60759' },
    { name: '咖啡馆', by: 'Marble Toast · CC0 1.0', url: 'https://commons.wikimedia.org/wiki/File:Cafe_ambiance.ogg' },
    { name: '车厢', by: 'kaoss012 · 公有领域', url: 'https://archive.org/details/aporee_61409_70629' },
  ] },
  { name: '代码', items: [
    { name: 'React', by: 'MIT', url: 'https://github.com/facebook/react' },
    { name: 'Electron', by: 'MIT', url: 'https://github.com/electron/electron' },
    { name: 'music-metadata', by: 'MIT', url: 'https://github.com/Borewit/music-metadata' },
  ] },
  { name: '在线音乐', items: [
    { name: 'Simple Music', by: 'GPL-3.0', url: 'https://github.com/Yyyangshenghao/simple-music' },
    { name: 'NeteaseCloudMusicApi', by: 'MIT', url: 'https://github.com/Binaryify/NeteaseCloudMusicApi' },
    { name: 'LDDC', by: 'GPL-3.0', url: 'https://github.com/chenmozhijin/LDDC' },
    { name: 'QQMusicDecoder', by: 'GPL-3.0', url: 'https://github.com/WXRIW/QQMusicDecoder' },
  ] },
  { name: '歌词', items: [
    { name: 'LRCLIB', by: '公开歌词库', url: 'https://lrclib.net' },
    { name: 'AMLL TTML DB', by: 'CC0 1.0', url: 'https://github.com/amll-dev/amll-ttml-db' },
  ] },
];
