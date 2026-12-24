// The two windows: the cabin, and the small one that stays on top.
import { app, BrowserWindow, dialog, powerMonitor, screen, shell, type Session, type WebContents } from 'electron';
import path from 'node:path';
import { fit, type Hang, type Limits, type Rect } from './bounds.ts';
import type { State } from './state.ts';
import { LARGEST, SMALLEST, UNDER, USUAL } from '../../src/mini/shape.ts';

const INK = '#171614', TEXT = '#ece4d4', STRIP = 46;
const MAIN: Limits = { width: 1360, height: 850, minWidth: 1000, minHeight: 660 };
const MINI: Limits = { width: USUAL.w, height: USUAL.h, minWidth: SMALLEST.w, minHeight: SMALLEST.h, maxWidth: LARGEST.w, maxHeight: LARGEST.h }, CORNER = { right: 64 + USUAL.card.x + USUAL.card.w - USUAL.w, bottom: -UNDER.card };
/** Paws stand on the floor of the screen, and then the place of the card lies below it. */
const HANG: Hang = { side: .5, top: .3, bottom: UNDER.paws };
const mac = process.platform === 'darwin';

export interface WindowOptions {
  session: Session; origin: string; state: State;
  /** Smoke test: windows are made and never shown. */
  hidden: boolean;
  closeToTray(): boolean; quitting(): boolean; quit(): void; miniChanged(): void; /** Whether anybody can see the animals now. */ miniSeen(seen: boolean): void; emit(to: WebContents, name: string, value: unknown): void; log(m: string): void;
}

export function createWindows(o: WindowOptions) {
  let main: BrowserWindow | null = null, mini: BrowserWindow | null = null, locked = false, wantMini = false, drawn = false, miniDrawn = false; const tells = new Set<() => void>();
  const areas = (): Rect[] => { const first = screen.getPrimaryDisplay(); return [first, ...screen.getAllDisplays().filter((d) => d.id !== first.id)].map((d) => d.workArea); };

  function build(view: 'main' | 'mini', more: Electron.BrowserWindowConstructorOptions): BrowserWindow {
    const w = new BrowserWindow({
      show: false, backgroundColor: INK, title: '心流小屋', ...more,
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'), session: o.session, contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, webviewTag: false,
        // Music and timers run in the page, so a hidden window must keep its pace.
        backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required', spellcheck: false, v8CacheOptions: 'bypassHeatCheck',
        additionalArguments: [`--cabin-version=${app.getVersion()}`, `--cabin-view=${view}`],
      },
    });
    const c = w.webContents;
    c.setWindowOpenHandler(({ url }) => { if (!o.hidden && /^https:\/\//.test(url)) openExternal(url); return { action: 'deny' }; }); // the smoke test asks for one, and nobody wants a browser opening then
    const stay = (e: { preventDefault(): void; url: string }) => { if (!e.url.startsWith(`${o.origin}/`)) e.preventDefault(); };
    c.on('will-navigate', stay); c.on('will-frame-navigate', (e) => { if (!e.isMainFrame) e.preventDefault(); }); c.on('will-redirect', stay); c.on('will-attach-webview', (e) => e.preventDefault());
    // macOS sends show and hide when other windows cover this one completely, so this also saves drawing behind them.
    let seen = true; const tell = () => { if (w.isDestroyed()) return; o.emit(c, 'visible', (seen = w.isVisible() && !w.isMinimized() && !locked)); if (view === 'mini') o.miniSeen(seen); };
    for (const e of ['show', 'hide', 'minimize', 'restore'] as const) w.on(e as 'show', () => setImmediate(tell));
    tells.add(tell); w.on('closed', () => tells.delete(tell));
    // A page that starts over while nobody looks believes it can be seen.
    c.on('did-finish-load', () => { void c.setVisualZoomLevelLimits(1, 1).catch(() => {}); c.setZoomFactor(1); if (!seen) tell(); });
    w.on('enter-full-screen', () => o.emit(c, 'fullscreen', true)); w.on('leave-full-screen', () => o.emit(c, 'fullscreen', false));
    if (o.hidden) c.setAudioMuted(true);
    void w.loadURL(`${o.origin}/index.html${view === 'mini' ? '?view=mini' : ''}`).catch((e: Error) => o.log(`page: ${e.message}`));
    return w;
  }

  function openMain(): BrowserWindow {
    if (main && !main.isDestroyed()) return main;
    const saved = o.state.get(), at = fit(saved.main, areas(), MAIN);
    const w = (main = build('main', {
      ...at, minWidth: Math.min(MAIN.minWidth, at.width), minHeight: Math.min(MAIN.minHeight, at.height),
      // The traffic lights are 14 px high and sit in the middle of the page's top strip.
      ...(mac ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 18, y: (STRIP - 14) / 2 } } : { titleBarStyle: 'hidden', titleBarOverlay: { color: INK, symbolColor: TEXT, height: STRIP } }),
    }));
    if (saved.maximized && !o.hidden) w.maximize();
    // Shown once it has something to show. Should the page never get that far, a dark window is still better than none.
    drawn = false; const first = () => { clearTimeout(late); if (drawn || w.isDestroyed()) return; drawn = true; if (!o.hidden) w.show(); }, late = setTimeout(first, 8000);
    w.once('ready-to-show', first);
    const keep = () => { if (!w.isDestroyed() && !w.isFullScreen() && !w.isMinimized()) o.state.set({ maximized: w.isMaximized(), ...(!w.isMaximized() && { main: w.getBounds() }) }); };
    w.on('resize', keep); w.on('move', keep);
    w.on('close', (e) => {
      if (o.quitting()) return;
      e.preventDefault();
      if (!mac && !o.closeToTray()) { o.quit(); return; }
      // Hiding a full-screen window leaves a black space behind on macOS.
      if (w.isFullScreen()) { w.once('leave-full-screen', () => w.hide()); w.setFullScreen(false); } else w.hide();
    });
    w.on('closed', () => { if (main === w) main = null; });
    let crashes: number[] = [];
    w.webContents.on('render-process-gone', (_e, d) => {
      if (d.reason === 'clean-exit' || o.quitting()) return;
      o.log(`page gone: ${d.reason} ${d.exitCode}`); crashes = [...crashes.filter((t) => Date.now() - t < 60_000), Date.now()];
      if (crashes.length <= 3 || o.hidden) { w.webContents.reload(); return; }
      crashes = []; void dialog.showMessageBox(w, { type: 'warning', message: '小屋的画面一直打不开', detail: '你的歌单和记录都在。重新载入再试一次，还不行就重启电脑。', buttons: ['重新载入', '退出'], defaultId: 0, cancelId: 0 }).then((r) => { if (r.response) o.quit(); else w.webContents.reload(); });
    });
    return w;
  }

  /** The animals look after the pointer wherever it goes, and the page has to know when it is over them while presses still pass through. */
  function follow(w: BrowserWindow): void {
    let timer: NodeJS.Timeout | undefined, x = NaN, y = NaN;
    const look = () => { if (w.isDestroyed()) return; const p = screen.getCursorScreenPoint(), b = w.getBounds(), nx = p.x - b.x, ny = p.y - b.y; if (nx !== x || ny !== y) o.emit(w.webContents, 'pointer', { x: (x = nx), y: (y = ny) }); const far = Math.max(-nx, nx - b.width, -ny, ny - b.height); timer = setTimeout(look, far > 420 ? 110 : 33); };
    const start = () => { clearTimeout(timer); x = y = NaN; look(); }, stop = () => clearTimeout(timer); w.on('show', start); w.on('hide', stop); w.on('closed', stop);
  }
  const num = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1e5;
  /** Moves the small window, or gives it another size around the middle of its lower edge. A good part of it always stays on a screen. */
  function placeMini(p: { x?: unknown; y?: unknown; width?: unknown; height?: unknown }): void {
    const w = mini; if (!w || w.isDestroyed() || !p || typeof p !== 'object') return; const b = w.getBounds();
    if (num(p.width) && num(p.height)) { const width = Math.round(Math.min(MINI.maxWidth!, Math.max(MINI.minWidth, p.width))), height = Math.round(Math.min(MINI.maxHeight!, Math.max(MINI.minHeight, p.height))); if (width !== b.width || height !== b.height) w.setBounds(fit({ x: Math.round(b.x + (b.width - width) / 2), y: b.y + b.height - height, width, height }, areas(), MINI, CORNER, HANG)); return; }
    if (!num(p.x) || !num(p.y)) return; const mid = { x: Math.round(p.x + b.width / 2), y: Math.round(p.y + b.height / 2) }, { bounds: a, workArea: r } = screen.getDisplayNearestPoint(mid);
    w.setBounds({ x: Math.round(Math.min(r.x + r.width - b.width * (1 - HANG.side), Math.max(r.x - b.width * HANG.side, p.x))), y: Math.round(Math.min(a.y + a.height - 60, Math.max(a.y - b.height * HANG.top, p.y))), width: b.width, height: b.height });
  }
  /** Presses go through where there is nothing. On Linux the pointer cannot be asked for everywhere, so there the window stays solid. */
  const passMini = (on: boolean): void => { if (mini && !mini.isDestroyed() && process.platform !== 'linux') mini.setIgnoreMouseEvents(on); };

  function openMini(): BrowserWindow {
    if (mini && !mini.isDestroyed()) return mini;
    const w = (mini = build('mini', {
      ...fit(o.state.get().mini, areas(), MINI, CORNER, HANG), transparent: true, backgroundColor: '#00000000', hasShadow: false,
      // On macOS a panel may float over other apps' full-screen spaces without taking the focus from them.
      frame: false, ...(mac && { type: 'panel' }), resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, title: '心流小屋 · 桌宠',
    }));
    w.setAlwaysOnTop(true, 'floating');
    // Without the last option macOS would turn the whole app into one without a Dock icon.
    w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
    miniDrawn = false; w.once('ready-to-show', () => { miniDrawn = true; if (wantMini && !o.hidden) w.showInactive(); });
    const keep = () => { if (!w.isDestroyed()) o.state.set({ mini: w.getBounds() }); };
    w.on('resize', keep); w.on('move', keep); follow(w);
    // Kept in memory while closed, so it opens at once the next time.
    w.on('close', (e) => { if (!o.quitting()) { e.preventDefault(); showMini(false); } });
    w.on('closed', () => { if (mini === w) { mini = null; o.miniSeen(false); } });
    w.webContents.on('render-process-gone', () => { if (o.quitting() || w.isDestroyed()) return; w.destroy(); wantMini = false; o.miniChanged(); });
    return w;
  }

  function showMain(): void {
    const w = openMain(); if (o.hidden || !drawn) return;
    if (w.isMinimized()) w.restore();
    w.show(); w.focus(); if (mac) app.focus({ steal: true });
  }
  function showMini(open: boolean): void {
    wantMini = open; o.state.set({ miniOpen: open });
    if (!open) mini?.hide(); else { const w = openMini(); if (!o.hidden && miniDrawn) w.showInactive(); }
    o.miniChanged();
  }

  // Monitors were unplugged or rearranged: bring back what ended up outside.
  let settle: NodeJS.Timeout | undefined;
  const recheck = () => { clearTimeout(settle); settle = setTimeout(() => {
    for (const [w, l, corner, hang] of [[main, MAIN], [mini, MINI, CORNER, HANG]] as const) {
      if (!w || w.isDestroyed() || w.isFullScreen() || w.isMaximized()) continue;
      const now = w.getBounds(), next = fit(now, areas(), l, corner, hang);
      if (next.x !== now.x || next.y !== now.y || next.width !== now.width || next.height !== now.height) w.setBounds(next);
    }
  }, 800); };
  screen.on('display-removed', recheck); screen.on('display-added', recheck); screen.on('display-metrics-changed', recheck);
  const lock = (v: boolean) => { locked = v; for (const tell of tells) tell(); };
  powerMonitor.on('lock-screen', () => lock(true)); powerMonitor.on('unlock-screen', () => lock(false));

  return {
    openMain, showMain, showMini, placeMini, passMini,
    main: () => (main && !main.isDestroyed() ? main : null), mini: () => (mini && !mini.isDestroyed() ? mini : null),
    miniOpen: () => wantMini,
    all: () => [main, mini].filter((w): w is BrowserWindow => !!w && !w.isDestroyed()),
  };
}
export type Windows = ReturnType<typeof createWindows>;

export function openExternal(url: string): void {
  try { const u = new URL(url); if (u.protocol === 'https:' && !u.username && !u.password) void shell.openExternal(u.href); } catch { /* not an address */ }
}
