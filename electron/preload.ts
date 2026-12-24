// Gives the page `window.cabin`, exactly the Bridge interface with what only the desktop has, and nothing else.
import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { Shell } from '../src/bridge/index.ts';
import type { Bridge, LibrarySnapshot, MediaCommand, Presses, RawLyrics, Track, UpdateState } from '../src/shared/types.ts';

type Answer = { ok: true; value: string | undefined } | { ok: false; code: string; message: string };
interface Raw {
  platform: Bridge['platform']; version: string; view: string;
  call(name: string, args: string): Promise<Answer>;
  send(name: string, args: string): void;
  save(key: string, text: string): Promise<Answer>;
  pathOf(file: File): string;
  listen(cb: (name: string, text: string) => void): void;
}

const flag = (name: string): string => process.argv.find((a) => a.startsWith(`--cabin-${name}=`))?.slice(name.length + 9) ?? '';
// Registered before any script of the page, so it runs before the page writes its last documents.
let leaving = false;
addEventListener('pagehide', () => { leaving = true; }, true);
addEventListener('pageshow', () => { leaving = false; }, true);
ipcRenderer.on('cabin:leave', () => { leaving = true; dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false })); });

const raw: Raw = {
  platform: ({ darwin: 'mac', win32: 'win' } as const)[process.platform as 'darwin'] ?? 'linux',
  version: flag('version'), view: flag('view'),
  call: (name, args) => ipcRenderer.invoke('cabin:call', name, args) as Promise<Answer>,
  send: (name, args) => ipcRenderer.send('cabin:send', name, args),
  save: async (key, text) => (leaving ? { ok: true, value: ipcRenderer.sendSync('cabin:save', key, text) as undefined } : ipcRenderer.invoke('cabin:call', 'store.save', JSON.stringify([key, text])) as Promise<Answer>),
  pathOf: (file) => webUtils.getPathForFile(file),
  listen: (cb) => { ipcRenderer.on('cabin:event', (_e, name: string, text: string) => cb(name, text)); },
};

/**
 * Runs in the page's own world. Two things cannot cross the bridge between the worlds: the code of an error, and large
 * snapshots at a sensible speed. So plain text crosses, and the objects are made here. Must not use anything from outside.
 */
function install(raw: Raw): void {
  const subs = new Map<string, Set<(v: never) => void>>(), last = new Map<string, unknown>();
  const open = (a: Answer): unknown => { if (!a.ok) throw Object.assign(new Error(a.message), { code: a.code }); return a.value === undefined ? undefined : JSON.parse(a.value); };
  const call = async <T>(name: string, ...args: unknown[]): Promise<T> => open(await raw.call(name, JSON.stringify(args))) as T;
  const send = (name: string, ...args: unknown[]): void => raw.send(name, JSON.stringify(args));
  const fire = (name: string, v: unknown) => { for (const cb of [...(subs.get(name) ?? [])]) cb(v as never); };
  const on = <T>(name: string) => (cb: (v: T) => void): (() => void) => { let s = subs.get(name); if (!s) subs.set(name, (s = new Set())); s.add(cb); return () => { s.delete(cb); }; };
  /** For states: somebody who asks late still hears when the window is hidden or full screen already. */
  const state = (name: string, usual: boolean) => (cb: (v: boolean) => void): (() => void) => { const off = on<boolean>(name)(cb); if (last.has(name) && last.get(name) !== usual) queueMicrotask(() => cb(last.get(name) as boolean)); return off; };

  // Its pace must not drop while the window is hidden (windows.ts), and for that Chromium calls it visible at all times. The shell
  // knows better, and everything that asks the document gets its answer.
  let seen = true;
  Object.defineProperties(document, { hidden: { get: () => !seen, configurable: true }, visibilityState: { get: () => (seen ? 'visible' : 'hidden'), configurable: true } });

  let shelf: LibrarySnapshot | null = null;
  /** Songs are sent once; the albums get theirs here, as the same objects. */
  const whole = (s: LibrarySnapshot): LibrarySnapshot => { const by = new Map<string, Track[]>(); for (const t of s.tracks) if (t.albumId) { const l = by.get(t.albumId); if (l) l.push(t); else by.set(t.albumId, [t]); } for (const a of s.albums) a.tracks = by.get(a.id) ?? []; return (shelf = s); };
  const lib = async (name: string, ...args: unknown[]) => whole(await call<LibrarySnapshot>(name, ...args));
  const paths = (files: File[]) => Array.from(files, (f) => raw.pathOf(f)).filter(Boolean);
  const maybe = async (name: string, ...args: unknown[]) => { const s = await call<LibrarySnapshot | null>(name, ...args); return s && whole(s); };

  raw.listen((name, text) => {
    const v = JSON.parse(text) as unknown;
    if (name === 'library') { fire(name, whole(v as LibrarySnapshot)); return; }
    if (name === 'scan') { if (shelf) { const { progress: _, ...rest } = shelf; fire('library', (shelf = { ...rest, ...(v as Partial<LibrarySnapshot>) } as LibrarySnapshot)); } return; }
    if (name === 'say') { const { text: line, action } = v as { text: string; action?: { label: string; call: string } }; dispatchEvent(new CustomEvent('cabin:say', { detail: { text: line, ...(action && { action: { label: action.label, run: () => send(action.call) } }) } })); return; } // src/bridge/index.ts
    if (name === 'visible' && seen !== v) { seen = v as boolean; document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); }
    last.set(name, v); fire(name, v);
  });

  const bridge: Shell = {
    platform: raw.platform, version: raw.version,
    store: {
      load: () => call('store.load'), save: async (key, value) => { open(await raw.save(key, JSON.stringify(value ?? null))); },
      backups: () => call('store.backups'), restore: (id) => call('store.restore', id), exportAll: (photos) => call('store.exportAll', photos), importAll: () => call('store.importAll'),
    },
    library: {
      get: () => lib('library.get'), addFolder: () => maybe('library.addFolder'), addDropped: (files) => maybe('library.addDropped', paths(files)), songsIn: (files) => call('library.songsIn', paths(files)),
      removeFolder: (path) => lib('library.removeFolder', path), rescan: () => lib('library.rescan'), onChange: on<LibrarySnapshot>('library'), reveal: (id) => send('library.reveal', id),
      ...{ moveFolder: (path: string) => maybe('library.moveFolder', path) },
    },
    music: {
      sources: ['qq', 'netease'],
      accounts: () => call('music.accounts'), login: (s) => call('music.login', s), logout: (s) => call('music.logout', s), search: (s, kind, query, page) => call('music.search', s, kind, query, page),
      album: (id) => call('music.album', id), playlist: (id) => call('music.playlist', id), mine: (s) => call('music.mine', s), resolve: (t, q) => call('music.resolve', t, q),
      lyrics: (t) => call<RawLyrics | null>('music.lyrics', t), lyricCandidates: (t, query) => call('music.lyricCandidates', t, query),
    },
    window: {
      mini: (open) => send('window.mini', open), isMini: raw.view === 'mini', self: raw.view === 'player' || raw.view === 'words' ? raw.view : undefined, float: (which, open) => send('window.float', which, open), pin: (v) => send('window.pin', v), place: (p) => send('window.place', p), through: (v) => send('window.through', v), onPointer: on<{ x: number; y: number }>('pointer'), onKeys: on<Presses>('keys'), fullscreen: (v) => send('window.fullscreen', v ?? null), minimize: () => send('window.minimize'), maximize: () => send('window.maximize'),
      close: () => send('window.close'), show: () => send('window.show'), onVisible: state('visible', true), onFullscreen: state('fullscreen', false),
    },
    sky: { now: (p) => call('sky.now', p), places: (q) => call('sky.places', q) },
    media: { onCommand: on<MediaCommand>('command'), nowPlaying: (n) => send('media.nowPlaying', n) },
    app: {
      openExternal: (url) => send('app.openExternal', url), autostart: (v) => call('app.autostart', v ?? null),
      update: { state: () => call('update.state'), check: () => call('update.check'), install: () => call('update.install'), onState: on<UpdateState>('update') },
      ready: () => send('app.ready'), notify: (title, body) => send('app.notify', title, body),
    },
    showData: () => send('app.showData'),
  };
  Object.defineProperty(window, 'cabin', { value: bridge, enumerable: true });
}
contextBridge.executeInMainWorld({ func: install, args: [raw] });
