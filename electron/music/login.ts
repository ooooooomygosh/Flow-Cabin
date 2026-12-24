// The official sign-in page in its own window. People type their details there; the app only waits for the cookies.
// Flow follows Simple Music's login-manager (GPL-3.0, Yyyangshenghao/simple-music); see NOTICE.txt.
import type { BrowserWindow, Session, WebContents } from 'electron';
import type { OnlineSource } from '../../src/shared/types.ts';
import { cookieHeader, signedIn } from './cookies.ts';
import type { Jar } from './cookies.ts';
import { SOURCE_NAME, fail } from './errors.ts';
import { isLoginUrl, ownsCookie } from './policy.ts';

/** Unchanged since version 3, so existing sign-ins carry over. */
export const PARTITION: Record<OnlineSource, string> = { netease: 'persist:simplemusic-netease-login', qq: 'persist:simplemusic-qqmusic-login' };
const PAGE: Record<OnlineSource, { url: string; title: string; width: number; height: number }> = {
  qq: { url: 'https://y.qq.com/n/ryqq/profile', title: '登录 QQ 音乐', width: 1120, height: 760 },
  netease: { url: 'https://music.163.com/#/login', title: '登录网易云音乐', width: 1000, height: 760 },
};
const HOME: Record<OnlineSource, string> = { qq: 'https://y.qq.com/', netease: 'https://music.163.com/' };

/** Every live cookie of the service, with the ones the music site itself receives taking precedence. */
export async function readCookies(source: OnlineSource, session: Session): Promise<string> {
  const jar: Jar = {}, now = Date.now() / 1000;
  for (const c of [...await session.cookies.get({}), ...await session.cookies.get({ url: HOME[source] })])
    if (c.value && ownsCookie(source, c.domain ?? '') && !(c.expirationDate && c.expirationDate <= now)) jar[c.name] = c.value;
  return cookieHeader(jar);
}

const guarded = new WeakSet<Session>();
function guard(session: Session) {
  if (guarded.has(session)) return;
  guarded.add(session);
  session.setPermissionRequestHandler((_c, _p, answer) => answer(false));
  session.on('will-download', (event) => event.preventDefault());
}

const open = new Map<OnlineSource, { window: BrowserWindow; result: Promise<string>; cancel: () => void }>();

/** Resolves with the cookies once signed in, or with '' when the window is closed first. */
export async function openLogin(source: OnlineSource, session: Session): Promise<string> {
  const busy = open.get(source);
  if (busy) { busy.window.focus(); return busy.result; }
  const { BrowserWindow: Window } = await import('electron');
  guard(session);
  const page = PAGE[source];
  // The mini window is small; the sign-in belongs to the main one.
  const parent = Window.getAllWindows().filter((w) => w.isVisible() && !w.getParentWindow()).sort((a, b) => b.getSize()[0] - a.getSize()[0])[0];
  const webPreferences = { partition: PARTITION[source], contextIsolation: true, nodeIntegration: false, sandbox: true };
  const window = new Window({
    width: page.width, height: page.height, minWidth: 760, minHeight: 560, show: false, title: page.title, parent, autoHideMenuBar: true,
    // A modal window on macOS is a sheet without a close button, and people must be able to change their mind.
    modal: !!parent && process.platform !== 'darwin',
    minimizable: false, maximizable: false, fullscreenable: false, backgroundColor: '#ffffff', webPreferences,
  });

  let finish!: (cookie: string) => void, give!: (error: Error) => void;
  const result = new Promise<string>((resolve, reject) => { finish = resolve; give = reject; });
  const check = async () => { const cookie = await readCookies(source, session).catch(() => ''); if (signedIn[source](cookie)) finish(cookie); };
  const timer = setInterval(() => void check(), 1000);

  // WeChat, QQ and Weibo sign-in may open a small window of their own; the same limits apply to it.
  const watch = (contents: WebContents) => {
    const stop = (event: { preventDefault(): void }, url: string) => { if (!isLoginUrl(source, url)) event.preventDefault(); };
    contents.on('will-navigate', (event) => stop(event, event.url));
    contents.on('will-redirect', (event) => { if (event.isMainFrame) stop(event, event.url); });
    contents.on('did-finish-load', () => void check());
    contents.setWindowOpenHandler(({ url }) => (isLoginUrl(source, url) || url === 'about:blank'
      ? { action: 'allow', overrideBrowserWindowOptions: { parent: window, width: 640, height: 620, autoHideMenuBar: true, fullscreenable: false, webPreferences } }
      : { action: 'deny' }));
    contents.on('did-create-window', (child) => watch(child.webContents));
  };
  watch(window.webContents);
  window.on('page-title-updated', (event) => event.preventDefault());
  const show = () => { if (!window.isDestroyed() && !window.isVisible()) window.show(); };
  window.once('ready-to-show', show);
  const late = setTimeout(show, 5000);
  let closing = false;
  window.once('close', () => { closing = true; });
  // Closing right after the last step still counts when the cookies are there.
  window.once('closed', () => void check().finally(() => finish('')));

  const done = result.finally(() => {
    clearInterval(timer);
    clearTimeout(late);
    open.delete(source);
    if (!window.isDestroyed()) window.destroy();
  });
  open.set(source, { window, result: done, cancel: () => finish('') });
  window.loadURL(page.url).catch((error: { code?: string }) => {
    // Closing the window and the page moving on by itself end the first load early too. The rest means no network.
    if (error.code !== 'ERR_ABORTED' && !closing && !window.isDestroyed()) give(fail.offline(SOURCE_NAME[source], error));
  });
  return done;
}

/** Signs out for real: closes a waiting window and empties the sign-in window's store. */
export async function clearLogin(source: OnlineSource, session: Session): Promise<void> {
  open.get(source)?.cancel();
  await session.clearStorageData({ storages: ['cookies', 'localstorage', 'indexdb', 'cachestorage'] });
}
