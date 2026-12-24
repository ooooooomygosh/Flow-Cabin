// The record in the menu bar or notification area, the Dock menu, the app menu and the Windows taskbar buttons.
// Media keys are not registered here: Chromium takes them, and the system's Now Playing panel, from the page's Media Session.
// A global shortcut would take the keys away from every other player even while the cabin is silent.
import { app, Menu, nativeTheme, shell, Tray as SystemTray, type BrowserWindow, type MenuItemConstructorOptions } from 'electron';
import type { MediaCommand, NowPlaying } from '../../src/shared/types.ts';
import type { Small } from '../../src/float/shape.ts';
import { buttonIcon, trayIcon } from './icons.ts';

export interface TrayOptions { hidden: boolean; command(c: MediaCommand): void; showMain(): void; settings(): void; toggleMini(): void; miniOpen(): boolean; toggleFloat(k: Small): void; floatOpen(k: Small): boolean; quit(): void; dataDir: string; main(): BrowserWindow | null }
const mac = process.platform === 'darwin';
const cut = (s: string, n: number) => ([...s].length > n ? `${[...s].slice(0, n - 1).join('')}…` : s);

export function createTray(o: TrayOptions) {
  let tray: SystemTray | null = null, now: NowPlaying | null = null, key = '';
  const player = (): MenuItemConstructorOptions[] => [
    ...(now ? [{ label: cut(now.title, 32).replace(/&/g, '&&'), click: () => o.showMain() }, { label: cut(now.artist || '未知歌手', 32).replace(/&/g, '&&'), enabled: false }, { type: 'separator' as const }] : []),
    { label: now?.playing ? '暂停' : '播放', click: () => o.command('toggle') },
    { label: '下一首', enabled: !!now, click: () => o.command('next') },
    { label: '上一首', enabled: !!now, click: () => o.command('prev') },
    ...(now ? [{ label: '喜欢这首', click: () => o.command('heart') }] : []),
    { type: 'separator' },
    { label: now?.focus ? '正在专注' : '专注', click: () => { o.showMain(); o.command('focus'); } },
  ];
  /** What stands on the desktop: ticked when it is there. */
  const desktop = (): MenuItemConstructorOptions[] => [
    { label: '播放器小窗', type: 'checkbox', checked: o.floatOpen('player'), click: () => o.toggleFloat('player') },
    { label: '桌面歌词', type: 'checkbox', checked: o.floatOpen('words'), click: () => o.toggleFloat('words') },
    { label: '桌宠', type: 'checkbox', checked: o.miniOpen(), click: () => o.toggleMini() },
  ];
  const trayMenu = () => Menu.buildFromTemplate([...player(), { type: 'separator' }, { label: '打开小屋', click: () => o.showMain() }, ...desktop(), { type: 'separator' }, { label: '退出', click: () => o.quit() }]);

  if (!o.hidden) { tray = new SystemTray(trayIcon()); tray.setToolTip('心流小屋'); if (!mac) tray.on('click', () => o.showMain()); }
  function refresh(): void {
    // Lyrics and the focus clock change all the time; menus are rebuilt only when something in them has changed.
    const next = JSON.stringify([now?.title, now?.artist, now?.playing, !!now?.focus, o.miniOpen(), o.floatOpen('player'), o.floatOpen('words')]); if (next === key) return; key = next;
    tray?.setContextMenu(trayMenu()); tray?.setToolTip(now ? cut(`${now.title} — ${now.artist}`, 100) : '心流小屋');
    if (mac) app.dock?.setMenu(Menu.buildFromTemplate([...player(), { type: 'separator' }, ...desktop()]));
    const w = o.main(); if (process.platform !== 'win32' || !w || o.hidden) return;
    const icon = (n: Parameters<typeof buttonIcon>[0]) => buttonIcon(n, nativeTheme.shouldUseDarkColorsForSystemIntegratedUI), playing = now?.playing;
    w.setThumbarButtons(now ? [{ tooltip: '上一首', icon: icon('prev'), click: () => o.command('prev') }, { tooltip: playing ? '暂停' : '播放', icon: icon(playing ? 'pause' : 'play'), click: () => o.command('toggle') }, { tooltip: '下一首', icon: icon('next'), click: () => o.command('next') }] : []);
  }
  refresh();

  // The page answers ⌘, itself; clicking the menu sends it the same key.
  // Windows has no menu bar; on macOS the usual menus keep copy, paste, hide and close working.
  Menu.setApplicationMenu(mac ? Menu.buildFromTemplate([
    { label: app.name, submenu: [{ role: 'about', label: '关于心流小屋' }, { type: 'separator' }, { label: '设置…', accelerator: 'Command+,', click: (_i, _w, e) => { if (!e.triggeredByAccelerator) o.settings(); } }, { type: 'separator' }, { role: 'services', label: '服务' }, { type: 'separator' }, { role: 'hide', label: '隐藏心流小屋' }, { role: 'hideOthers', label: '隐藏其他' }, { role: 'unhide', label: '全部显示' }, { type: 'separator' }, { role: 'quit', label: '退出心流小屋' }] },
    { label: '编辑', submenu: [{ role: 'undo', label: '撤销' }, { role: 'redo', label: '重做' }, { type: 'separator' }, { role: 'cut', label: '剪切' }, { role: 'copy', label: '拷贝' }, { role: 'paste', label: '粘贴' }, { role: 'selectAll', label: '全选' }] },
    { label: '播放', submenu: [{ label: '播放或暂停', click: () => o.command('toggle') }, { label: '下一首', click: () => o.command('next') }, { label: '上一首', click: () => o.command('prev') }, { type: 'separator' }, { label: '喜欢这首', click: () => o.command('heart') }, { label: '专注', click: () => { o.showMain(); o.command('focus'); } }] },
    { label: '窗口', role: 'window', submenu: [{ role: 'minimize', label: '最小化' }, { role: 'zoom', label: '缩放' }, { role: 'togglefullscreen', label: '全屏' }, { label: '播放器小窗', click: () => o.toggleFloat('player') }, { label: '桌面歌词', click: () => o.toggleFloat('words') }, { label: '桌宠', click: () => o.toggleMini() }, { type: 'separator' }, { role: 'close', label: '关闭窗口' }, ...(app.isPackaged ? [] : [{ type: 'separator' as const }, { role: 'reload' as const, label: '重新载入' }, { role: 'toggleDevTools' as const, label: '开发者工具' }])] },
    { label: '帮助', role: 'help', submenu: [{ label: '项目主页', click: () => void shell.openExternal('https://github.com/ooooooomygosh/Flow-Cabin') }, { label: '打开数据文件夹', click: () => void shell.openPath(o.dataDir) }] },
  ]) : null);

  return { update(n: NowPlaying | null) { now = n; refresh(); }, refresh: () => { key = ''; refresh(); }, menu: trayMenu, destroy: () => tray?.destroy() };
}
export type Tray = ReturnType<typeof createTray>;
