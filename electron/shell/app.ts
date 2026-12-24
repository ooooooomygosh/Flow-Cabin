// Puts the desktop app together. Every part lives in its own file; this one only connects them.
import { SMALLS, type Small } from '../../src/float/shape.ts';
import { app, dialog, nativeImage, nativeTheme, net, Notification, powerMonitor, protocol, session, shell, type WebContents, type WebFrameMain } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { MediaCommand, NowPlaying, Track } from '../../src/shared/types.ts';
import { createMusic } from '../music/index.ts';
import { createLibrary } from '../library/index.ts';
import { processRunner } from '../library/runner.ts';
import { ART_SIZE } from '../library/scan.ts';
import { createBackups, bundle, readBundle, type Bundle } from '../store/backups.ts';
import { createDocs, type Mishap } from '../store/docs.ts';
import { readText, writeWhole } from '../store/files.ts';
import { createUpdater } from '../update/index.ts';
import { convertV3, type V3Data, type V3Names } from '../v3/convert.ts';
import { readV3Backup, readV3Files, readV3Window } from '../v3/files.ts';
import { createFinder, namesOnShelf } from '../v3/find.ts';
import { forgetReader, readV3Page } from '../v3/page.ts';
import { asText, diaryV3, writtenV3, type Diary, type Written } from '../v3/written.ts';
import { createImageCache } from './images.ts';
import { Json, serveIpc, type Caller, type Method } from './ipc.ts';
import { createKeys, helpers } from './keys.ts';
import { createSky } from './sky.ts';
import { createLog } from './log.ts';
import { createAwake } from './power.ts';
import { createHandler, distDir, ORIGIN, SCHEME } from './protocol.ts';
import { backupTrouble, createSayer, diskTrouble } from './say.ts';
import { runSmoke } from './smoke.ts';
import { createState } from './state.ts';
import { createTray, type Tray } from './tray.ts';
import { createWindows, openExternal } from './windows.ts';

/** CABIN_SMOKE=1 runs the whole app with a throw-away data folder, without showing, sounding or fetching anything. */
const smoke = process.env.CABIN_SMOKE === '1';
if (smoke) {
  app.dock?.hide(); if (process.platform === 'darwin') app.setActivationPolicy('prohibited');
  for (const [k, v] of [['mute-audio'], ['use-mock-keychain'], ['use-fake-device-for-media-stream'], ['host-resolver-rules', 'MAP * ~NOTFOUND']] as [string, string?][]) if (v) app.commandLine.appendSwitch(k, v); else app.commandLine.appendSwitch(k);
}
// The name also names the keychain entry that protects saved sign-ins, and the folder is the one every version has used.
app.setName('心流小屋'); app.setAppUserModelId('com.albumcircle.desktop');
app.setPath('userData', smoke ? process.env.CABIN_SMOKE_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'cabin-smoke-')) : path.join(app.getPath('appData'), 'Album Circle'));

const data = app.getPath('userData'), home = path.join(data, 'v4'), log = createLog(path.join(home, 'shell', 'log.txt'), smoke);
process.on('uncaughtException', (e) => log(`uncaught: ${e.stack ?? e}`)); process.on('unhandledRejection', (e) => log(`unhandled: ${(e as Error)?.stack ?? String(e)}`));
protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true, codeCache: true } }]);
// The name above would end up in every request's User-Agent, where only plain letters are allowed. Sites see an ordinary Chrome.
app.userAgentFallback = app.userAgentFallback.replace(/\s\S*(?:心流小屋|Electron)\/\S+/g, '').replace(/[^\x20-\x7e]+/g, '');
// Registered before anything opens: the reader of version 3 closes its hidden window long before the main one exists.
app.on('window-all-closed', () => { /* the tray keeps the cabin open */ });

/** With `npm run dev` running, CABIN_DEV=1 shows its page in the real shell. */
const origin = !app.isPackaged && process.env.CABIN_DEV ? 'http://127.0.0.1:5188' : ORIGIN;
let quitting = false, showMain = () => {};

/** The lock is a file, and on a full disk nobody gets one. Only a cabin that is open already is a reason to leave. */
const taken = () => ['SingletonLock', 'lockfile'].some((n) => { try { fs.lstatSync(path.join(data, n)); return true; } catch (e) { return (e as NodeJS.ErrnoException).code !== 'ENOENT'; } });
if (!app.requestSingleInstanceLock() && taken()) app.quit();
else { app.on('second-instance', () => showMain()); void app.whenReady().then(start).catch((e: Error) => { log(`start: ${e.stack}`); if (smoke) app.exit(1); else { dialog.showErrorBox('心流小屋没能打开', '数据没有动过。重新打开再试一次，还不行就重启电脑。'); app.exit(1); } }); }

/** The music folders have a document of their own, so they survive whatever happens to the library's index. */
const rootsOf = (doc: unknown): string[] | undefined => { const l = (doc as { roots?: unknown } | null | undefined)?.roots; return Array.isArray(l) ? l.filter((r): r is string => typeof r === 'string') : undefined; };
const MISHAP: Record<Mishap, string> = { held: '有些数据暂时读不出来，这次的改动不会存，重新打开小屋再试', rescued: '有份存档坏了，换成了备份里的', lost: '有份存档坏了，备份里也没有，坏的那份还留在数据文件夹里' };

/** Until the window is there nothing may throw: a cabin that cannot keep a copy still opens. */
async function start(): Promise<void> {
  const toPage = (to: WebContents, name: string, value: unknown) => { if (!to.isDestroyed()) to.send('cabin:event', name, value instanceof Json ? value.text : JSON.stringify(value)); };
  let page = (): WebContents | undefined => undefined; // the parts below report to the page before there is one
  const toMain = (name: string, value: unknown) => { const c = page(); if (c) toPage(c, name, value); };
  const sayer = createSayer((s) => toMain('say', s), smoke ? 0 : undefined);

  const docs = createDocs(home, log, { rescue: (key) => backups.latest(key), tell: (what) => sayer.say({ text: MISHAP[what] }, what) }), state = createState(path.join(home, 'shell', 'state.json')), backups = createBackups({ dir: path.join(home, 'backups'), docs, version: app.getVersion() });
  /** The page says it when its own saves fail. A copy that could not be made is told here. */
  const copy = (work: () => unknown) => { try { work(); } catch (e) { log(`backup: ${(e as Error).message}`); sayer.say({ text: backupTrouble(e) }, 'backup'); } };
  const setting = (k: 'closeToTray' | 'keepAwake', or: boolean): boolean => { const v = (docs.get('settings') as Record<string, unknown> | undefined)?.[k]; return typeof v === 'boolean' ? v : or; };
  const isNew = !docs.keys().length;
  if (!isNew && state.get().version !== app.getVersion()) copy(() => backups.make('upgrade'));
  state.set({ ...(!state.get().version && readV3Window(data)), version: app.getVersion() });

  const keep = (key: string, value: unknown) => docs.save(key, JSON.stringify(value)).catch((e: Error) => log(`${key}: ${e.message}`));
  const ids = (l: unknown): string[] => (Array.isArray(l) ? l.map((t) => String((t as Track | null)?.id ?? '')) : []);
  const library = await createLibrary({
    dir: path.join(home, 'library'), runner: processRunner(log), log,
    roots: rootsOf(docs.get('folders')), keepRoots: (roots) => void keep('folders', { roots }),
    used: () => { const l = docs.get('library') as { hearts?: unknown; playlists?: unknown } | undefined; return new Set([...ids(l?.hearts), ...(Array.isArray(l?.playlists) ? l.playlists : []).flatMap((p) => ids(p?.tracks))].map((i) => i.replace(/^local:/, ''))); },
    changed: (p, text) => (text ? toMain('library', new Json(text)) : toMain('scan', p)),
    shrink(raw, side = ART_SIZE) { const img = nativeImage.createFromBuffer(raw); if (img.isEmpty()) return null; const { width, height } = img.getSize(), k = Math.min(1, side / Math.max(width, height)); return (k < 1 ? img.resize({ width: Math.round(width * k), height: Math.round(height * k), quality: 'best' }) : img).toJPEG(88); },
  });
  const keepArt = async (b: Buffer | null) => (b ? `cabin://art/${await library.keepArt(b)}` : undefined);
  /**
   * Turns version 3 data into documents beside the ones that are here. What the page finds in `v3-import` it adds to its library,
   * except the second time (`again`): by then the person may have taken some of it off the shelf.
   */
  async function absorb(old: V3Data, cover: (id: string) => Buffer | null = () => null, again = false): Promise<Record<string, unknown>> {
    const have = docs.all(), out = await convertV3(old, { inline: keepArt, local: (id) => keepArt(cover(id)) }, have), look = have['library-look'];
    log(`v3: ${out.library.albums.length} albums, ${out.library.tracks.length} songs, ${out.library.playlists.length} playlists, ${Object.keys(out.months).length} months`);
    const diary = diaryV3(old, have.diary as Diary | undefined), written = writtenV3(old, have['v3-written'] as Written | undefined);
    return {
      ...(out.player && !have.player && { player: out.player }), ...(!again && { 'v3-import': out.library, ...(look !== undefined && { 'library-look': { ...look as object, v3: false } }) }), 'v3-names': { ...names(), ...out.names },
      ...Object.fromEntries(Object.entries(out.months).map(([m, d]) => [`days-${m}`, d])), ...(Object.keys(diary).length && { diary }), ...(Object.keys(written).length && { 'v3-written': written }),
    };
  }
  /** What records of version 3 were called. */
  let called: Record<string, V3Names> | undefined; docs.onSave((key) => { if (key === 'v3-names' || key === 'library') called = undefined; });
  const names = () => (called ??= { ...namesOnShelf(docs.get('library')), ...state.get().names, ...docs.get('v3-names') as Record<string, V3Names> | undefined });

  const letterbox = path.join(data, '旧版写下的文字.txt');
  /** Everything written in version 3 as a text file that opens anywhere. Told when there is something new in it. */
  function putWritten(): void {
    const w = docs.get('v3-written') as Written | undefined; if (!w || typeof w !== 'object') return; const text = asText(w); if (!text.trim()) return;
    try { if (readText(letterbox) === text) return; writeWhole(letterbox, text); } catch (e) { log(`v3 text: ${(e as Error).message}`); return; }
    const kinds = [...new Set(Object.keys(w).map((h) => (h.endsWith('的事') ? '要做的事' : h.startsWith('唱片') ? '标签' : h)))];
    sayer.say({ text: `旧版写的${kinds.join('、')}，都收在一份文字里了`, action: { label: '打开看看', call: 'app.showWritten' } });
  }

  /** Reads version 3 once. Its files stay as they are, so the old version still opens with everything in place. */
  async function fromV3(): Promise<void> {
    // Without the shell's own notes the names tell that somebody has moved already: what was taken off the shelf since then stays off.
    forgetReader(data); const was = state.get().v3 ?? (docs.get('v3-names') ? { files: true, page: true } : {}); if (was.files && was.page && was.text) return;
    const old = readV3Files(data); if (!old) { state.set({ v3: { files: true, page: true, text: true } }); return; }
    // Whoever moved before the diary and the letters came along gets those now.
    const again = Boolean(was.files && was.page), tries = (again && was.text === undefined ? 0 : was.tries ?? 0) + 1;
    // On disk before anything else is, so that a start that ends half way is taken up again by the next one.
    state.set({ v3: { files: false, page: false, text: false, ...was, tries } }); state.write();
    let kept: Omit<V3Data, 'items'> = {}, done = !old.storage;
    if (old.storage) try { kept = await readV3Page(data, old.storage); done = true; } catch (e) { log(`v3 page: ${(e as Error).message}`); if (was.files) { giveUp(e); return; } done = tries >= 3 && !diskTrouble(e); }
    const next = await absorb({ items: old.items, ...kept }, old.cover, again);
    for (const [k, v] of Object.entries(next)) await docs.save(k, JSON.stringify(v));
    if (!was.files) { copy(() => backups.make('v3', next)); if (old.folders.length) await library.add(old.folders, true); }
    state.set({ v3: { files: true, page: done || again, text: done, tries } }); state.write();
  }
  /** After three starts the rest is left where it is, unless the disk was the reason. */
  const giveUp = (e: unknown) => { const v = state.get().v3 ?? {}, end = (v.tries ?? 0) >= 3 && !diskTrouble(e); state.set({ v3: { ...v, files: v.files || end, page: v.page || end, text: end } }); };

  if (state.get().names) await docs.save('v3-names', JSON.stringify(names())).then(() => state.set({ names: undefined }), (e: Error) => log(`v3 names: ${e.message}`));
  await fromV3().catch((e: Error) => { log(`v3: ${e.stack}`); giveUp(e); });
  putWritten();

  const music = createMusic({ userData: data, partitionSession: (name) => session.fromPartition(name), localLyrics: (id) => library.lyrics(id), mediaUrl: (t) => library.mediaUrl(t) });
  const finder = createFinder({ names, search: (s, kind, q) => music.api.search(s, kind, q, 0), album: (id) => music.api.album(id), local: () => JSON.parse(library.snapshot()) as { albums: never[]; tracks: never[] } });

  nativeTheme.themeSource = 'dark'; // the cabin is always lit by a lamp, so its dialogs and menus are dark too
  // The page and everything it may load.
  const ses = session.fromPartition('persist:cabin'), outside = session.fromPartition('cabin-pictures', { cache: false });
  const images = createImageCache({ dir: path.join(home, 'covers'), fetch: (url, init) => outside.fetch(url, init) });
  ses.protocol.handle(SCHEME, createHandler({ dist: distDir(app.getAppPath()), library: () => library, images, stream: (r) => music.handleStream(r), log }));
  const harmless = new Set(['clipboard-sanitized-write', 'fullscreen', 'persistent-storage']); // copying a day's picture, keeping the photos (src/settings/start.ts); nothing else is ever asked for
  // The check for sound only opens the list of outputs, without which headphones that are pulled out look like nothing has happened.
  // Listening through the microphone is a request, and that is refused.
  const outputs = (what: string, by: string, d: Electron.MediaAccessPermissionRequest | Electron.PermissionCheckHandlerHandlerDetails) => what === 'media' && 'mediaType' in d && d.mediaType === 'audio' && by.replace(/\/$/, '') === origin;
  ses.setPermissionRequestHandler((_c, what, reply) => reply(harmless.has(what))); ses.setPermissionCheckHandler((_c, what, by, d) => harmless.has(what) || outputs(what, by, d)); ses.setDevicePermissionHandler(() => false);
  ses.on('will-download', (e, item) => { if (smoke || !/^(blob:|data:)/.test(item.getURL())) { e.preventDefault(); return; } item.setSaveDialogOptions({ defaultPath: path.join(app.getPath('downloads'), item.getFilename()) }); });

  // The animals type along, as long as there is somebody to see it and nobody has told them not to (`typeAlong` in src/mini/shape.ts).
  const keys = createKeys({
    helpers: () => helpers({ platform: process.platform, native: app.isPackaged ? path.join(process.resourcesPath, 'native') : path.join(app.getAppPath(), process.platform === 'win32' ? 'electron' : 'dist-electron', 'native'), parent: process.pid }),
    send: (p) => { const w = windows.mini(); if (w) toPage(w.webContents, 'keys', p); }, log,
  });
  let petSeen = false, asleep = false; const typeAlong = () => keys.want(petSeen && !asleep && (docs.get('pets') as { typeAlong?: unknown } | undefined)?.typeAlong !== false);
  powerMonitor.on('suspend', () => { asleep = true; typeAlong(); }); powerMonitor.on('resume', () => { asleep = false; typeAlong(); });

  let tray: Tray | undefined;
  const windows = createWindows({ session: ses, origin, state, hidden: smoke, closeToTray: () => setting('closeToTray', true), quitting: () => quitting, quit: () => app.quit(), miniChanged: () => tray?.refresh(), floatChanged: () => tray?.refresh(), miniSeen: (v) => { petSeen = v; typeAlong(); }, emit: toPage, log });
  page = () => windows.main()?.webContents; showMain = windows.showMain; app.on('activate', () => showMain());

  let now: NowPlaying | null = null; const awake = createAwake(), restful = () => awake(!smoke && setting('keepAwake', false) && !!now && (now.playing || !!now.focus));
  const command = (c: MediaCommand) => { if (c === 'show') showMain(); else if (c === 'mini') windows.showMini(!windows.miniOpen()); else toMain('command', c); };
  tray = createTray({ hidden: smoke, command, showMain: () => showMain(), settings: () => { showMain(); page()?.sendInputEvent({ type: 'keyDown', keyCode: ',', modifiers: ['meta'] }); }, toggleMini: () => windows.showMini(!windows.miniOpen()), miniOpen: windows.miniOpen, toggleFloat: (k) => windows.showFloat(k, !windows.floatOpen(k)), floatOpen: windows.floatOpen, quit: () => app.quit(), dataDir: data, main: windows.main });
  docs.onSave((key) => { if (key === 'settings') restful(); else if (key === 'pets') typeAlong(); });

  const updater = createUpdater({ version: app.getVersion(), dir: path.join(data, 'updates'), packaged: app.isPackaged && !smoke, bundle: path.resolve(process.execPath, '..', '..', '..'), portable: Boolean(process.env.PORTABLE_EXECUTABLE_DIR), fetch: (url, init) => net.fetch(url, init), changed: (s) => toMain('update', s), openExternal, quit: () => app.quit(), log });

  // Native dialogs. The smoke test answers them itself.
  const ask = {
    async open(o: Electron.OpenDialogOptions): Promise<string[]> { if (smoke) return o.properties?.includes('openDirectory') && process.env.CABIN_SMOKE_MUSIC ? [process.env.CABIN_SMOKE_MUSIC] : []; const w = windows.main(), r = w ? await dialog.showOpenDialog(w, o) : await dialog.showOpenDialog(o); return r.canceled ? [] : r.filePaths; },
    async save(o: Electron.SaveDialogOptions): Promise<string | null> { if (smoke) return null; const w = windows.main(), r = w ? await dialog.showSaveDialog(w, o) : await dialog.showSaveDialog(o); return r.canceled ? null : r.filePath; },
  };
  /** After a restore the page starts over with what is on disk now. */
  let again: NodeJS.Timeout | undefined;
  /** With photos to put away first the page does it by itself when they are in, and this is only in case it never comes to that. */
  const startOver = (ms = 200) => { sayer.down(); putWritten(); clearTimeout(again); again = setTimeout(() => windows.main()?.webContents.reload(), ms); };
  /** Takes over a whole backup. The music folders of now and of then are both kept: nobody goes back to lose songs. */
  const bring = async (b: Bundle) => {
    const roots = await library.joined(rootsOf(b.docs.folders) ?? [], true) ?? library.roots;
    await backups.restore({ ...b, docs: { ...b.docs, folders: { roots } } }); if (roots !== library.roots) library.use(roots); startOver(b.photos?.length ? 60_000 : 200);
  };
  const sky = createSky({ fetch: (url, init) => (smoke ? Promise.reject(new Error('no network in the smoke test')) : net.fetch(url, init)) });
  const str = (v: unknown): string => { if (typeof v !== 'string' || v.length > 4000) throw new TypeError('text expected'); return v; };
  const shelf = () => new Json(library.snapshot());
  const own = (t: Track) => (finder.knows(t.id) ? finder.track(t) : Promise.resolve(t));

  const methods = {
    'store.load': () => { clearTimeout(again); return docs.load(); }, 'store.save': (_c: Caller, key: string, text: string) => docs.save(key, text), 'store.backups': () => backups.list(),
    'store.restore': (_c: Caller, id: string) => bring(backups.read(str(id))),
    'store.exportAll': async (_c: Caller, photos: unknown) => {
      const file = await ask.save({ title: '导出全部数据', defaultPath: path.join(app.getPath('documents'), `心流小屋备份 ${new Date().toLocaleDateString('sv-SE')}.json`), filters: [{ name: '心流小屋备份', extensions: ['json'] }] }); if (!file) return false;
      writeWhole(file, JSON.stringify({ ...bundle(docs.all(), app.getVersion()), ...(Array.isArray(photos) && photos.length && { photos }) })); return true;
    },
    'store.importAll': async () => {
      const [file] = await ask.open({ title: '导入备份', properties: ['openFile'], filters: [{ name: '心流小屋备份', extensions: ['json', 'gz'] }] }); if (!file) return false;
      const raw = await fs.promises.readFile(file), old = readV3Backup(raw);
      if (old) { const next = await absorb(old); backups.make('before-restore'); await docs.replace({ ...docs.all(), ...next }); startOver(); return {}; }
      const b = readBundle(raw); await bring(b); return { photos: b.photos };
    },

    'library.get': shelf, 'library.rescan': () => { library.scan(); return shelf(); },
    'library.addFolder': async () => { const paths = await ask.open({ title: '选择音乐文件夹', buttonLabel: '放上唱片架', properties: ['openDirectory', 'multiSelections'] }); if (!paths.length) return null; await library.add(paths); return shelf(); },
    'library.addDropped': async (_c: Caller, paths: string[]) => (await library.add(paths.map(str).filter((p) => path.isAbsolute(p))) ? shelf() : null),
    'library.songsIn': (_c: Caller, paths: string[]) => library.songsIn(paths.map(str)),
    'library.removeFolder': (_c: Caller, dir: string) => { library.remove(str(dir)); return shelf(); },
    'library.moveFolder': async (_c: Caller, dir: string) => { const [to] = await ask.open({ title: `「${path.basename(str(dir))}」搬到哪里了`, buttonLabel: '就是这里', properties: ['openDirectory'] }); return to && await library.move(dir, to) ? shelf() : null; },
    'library.reveal': (_c: Caller, id: string) => { const f = library.file(str(id)); if (f && !smoke) shell.showItemInFolder(f.path); },

    ...Object.fromEntries((['accounts', 'login', 'logout', 'search', 'playlist', 'mine', 'lyricCandidates'] as const).map((k) => [`music.${k}`, (_c: Caller, ...a: never[]) => (music.api[k] as (...x: never[]) => unknown)(...a)])),
    'music.album': (_c: Caller, id: string) => (finder.knows(id) ? finder.album(id) : music.api.album(id)),
    'music.lyrics': async (_c: Caller, t: Track) => music.api.lyrics(await own(t).catch(() => t)),
    'music.resolve': async (_c: Caller, t: Track, q: 'standard' | 'high' | 'lossless') => music.api.resolve(await own(t), q),

    'window.mini': (_c: Caller, open: boolean) => windows.showMini(open === true),
    'window.float': (_c: Caller, k: unknown, open: boolean) => { if (SMALLS.includes(k as Small)) windows.showFloat(k as Small, open === true); },
    'window.pin': (c: Caller, on: boolean) => { if (c.float) windows.pinFloat(c.float, on === true); },
    'window.place': (c: Caller, p: { x?: unknown; y?: unknown; width?: unknown; height?: unknown }) => { if (c.mini) windows.placeMini(p); else if (c.float) windows.placeFloat(c.float, p); },
    'window.through': (c: Caller, on: boolean) => { if (c.mini) windows.passMini(on === true); else if (c.float) windows.passFloat(c.float, on === true); },
    'window.fullscreen': (_c: Caller, on: boolean | null) => { const w = windows.main(); if (w && !smoke) w.setFullScreen(on ?? !w.isFullScreen()); },
    'window.minimize': (c: Caller) => { if (smoke || c.mini) return; if (c.float) { if (c.float === 'player') windows.float('player')?.minimize(); } else windows.main()?.minimize(); },
    'window.maximize': (c: Caller) => { const w = windows.main(); if (w && !smoke && !c.mini && !c.float) { if (w.isMaximized()) w.unmaximize(); else w.maximize(); } },
    'window.close': (c: Caller) => { if (c.mini) windows.showMini(false); else if (c.float) windows.showFloat(c.float, false); else if (!smoke) windows.main()?.close(); },
    'window.show': () => showMain(),
    'sky.now': (_c: Caller, p: { lat: number; lon: number }) => sky.now(p), 'sky.places': (_c: Caller, q: string) => sky.places(str(q)),
    'media.nowPlaying': (_c: Caller, n: NowPlaying | null) => { now = n && typeof n.title === 'string' ? n : null; tray?.update(now); restful(); },

    'app.openExternal': (_c: Caller, url: string) => { if (!smoke) openExternal(str(url)); },
    'app.autostart': (_c: Caller, on: boolean | null) => {
      if (!app.isPackaged || smoke || process.platform === 'linux') return false; // a development build would register bare Electron
      if (typeof on === 'boolean') app.setLoginItemSettings({ openAtLogin: on }); return app.getLoginItemSettings().openAtLogin;
    },
    'app.ready': (c: Caller) => { if (c.mini || c.float) return; sayer.up(); if (settled) return; settled = true; void updater.ready(); setTimeout(() => library.scan(), smoke ? 0 : 1500); if (state.get().miniOpen) windows.showMini(true); for (const k of SMALLS) if (state.get()[`${k}Open`]) windows.showFloat(k, true); },
    'app.showWritten': () => { if (!smoke) void shell.openPath(letterbox); }, 'app.showData': () => { if (!smoke) void shell.openPath(data); },
    'app.notify': (_c: Caller, title: string, body: string) => { if (smoke || !Notification.isSupported()) return; const n = new Notification({ title: str(title), body: str(body), silent: true }); n.on('click', () => showMain()); n.show(); }, // the page rings its own bell
    'update.state': () => updater.state(), 'update.check': () => updater.check(), 'update.install': () => updater.install(),
  } as unknown as Record<string, Method>;
  let settled = false;

  const trusted = (c: WebContents, frame: WebFrameMain | null): Caller | null => {
    const w = windows.all().find((x) => x.webContents === c);
    return w && frame && !frame.parent && (frame.origin === origin || frame.url.startsWith(`${origin}/`)) ? { contents: c, mini: w === windows.mini(), float: SMALLS.find((k) => w === windows.float(k)) } : null;
  };
  serveIpc({ trusted, methods, saveSync: docs.saveSync, log });

  // Quitting is never held up, or macOS would call off a logout. Every page saves synchronously while it closes (preload.ts),
  // and once the last window is gone the rest is written here.
  app.on('before-quit', () => { quitting = true; });
  app.on('will-quit', () => { docs.flushSync(); library.closeSync(); daily(); state.write(); updater.stop(); awake(false); keys.want(false); });
  if (smoke) app.on('quit', () => process.exit(Number(process.exitCode) || 0));

  windows.openMain().on('query-session-end', () => { page()?.send('cabin:leave'); docs.flushSync(); state.write(); }); // Windows is shutting down and will not wait
  const daily = () => copy(() => backups.daily());
  setTimeout(daily, smoke ? 0 : 8000); setInterval(daily, 3600e3).unref();
  if (smoke) await runSmoke({ windows, keys, daily, dir: data, settled: () => settled, leave: () => app.quit() });
}
