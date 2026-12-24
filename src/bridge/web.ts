// The cabin in a plain browser: same shape as the desktop bridge, built from what a page is allowed to do.
import type { Bridge } from '../shared/types.ts';
import { toast } from '../lib/bus.ts';
import { nowUrl, readNow, readTowns, townUrl } from '../shared/sky.ts';
import { USUAL } from '../mini/shape.ts';
import { PLAYER, SMALLS, WORDS, type Small } from '../float/shape.ts';
import { problem, searchLyrics } from './lrclib.ts';
import { watchDrops, webLibrary } from './web-library.ts';
import { webStore } from './web-store.ts';

const VERSION = '4.0.0';
async function json(url: string): Promise<unknown> { const res = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(10_000) }); if (!res.ok) throw new Error(String(res.status)); return res.json(); }
export function createWebBridge(): Bridge {
  const view = new URLSearchParams(location.search).get('view'), isMini = view === 'mini', self = SMALLS.find((k) => k === view), off = () => () => {};
  let small: Window | null = null; const floats: Partial<Record<Small, Window | null>> = {}; let from = [0, 0];
  if (!isMini && !self) watchDrops();
  const listen = (target: EventTarget, type: string, fn: () => void) => { target.addEventListener(type, fn); return () => target.removeEventListener(type, fn); };
  return {
    platform: 'web', version: VERSION,
    store: webStore,
    library: { get: webLibrary.get, addFolder: webLibrary.addFolder, addDropped: webLibrary.addDropped, removeFolder: webLibrary.removeFolder, rescan: webLibrary.rescan, onChange: webLibrary.onChange, reveal() { toast('浏览器里打不开文件夹，桌面版可以'); } },
    music: {
      sources: [], accounts: async () => [], login: async (source) => ({ source, signedIn: false }), logout: async (source) => ({ source, signedIn: false }),
      search: async () => ({ albums: [], tracks: [], more: false }), mine: async () => ({ albums: [], playlists: [] }),
      album: async (id) => { const a = (await webLibrary.get()).albums.find((x) => x.id === id); if (!a) throw problem('gone', '这张专辑已经不在了'); return a; },
      playlist: async () => { throw problem('gone', '这张歌单已经不在了'); },
      resolve: async (t) => { if (t.url) return { url: t.url }; if (t.source !== 'local') throw problem('unsupported', '在线音乐要在桌面版里听'); return { url: await webLibrary.url(t) }; },
      lyrics: webLibrary.lyrics,
      lyricCandidates: (t, q) => searchLyrics(t, q),
    },
    window: {
      isMini,
      mini(open) {
        if (isMini) { if (!open) window.close(); return; }
        if (!open) { small?.close(); small = null; return; }
        if (small && !small.closed) { small.focus(); return; }
        const u = new URL(location.href); u.search = '?view=mini'; small = window.open(u, 'cabin-mini', `popup,width=${USUAL.w},height=${USUAL.h}`); if (!small) toast('浏览器拦住了小窗，允许弹出窗口就好');
      },
      self, pin() {},
      float(which, open) {
        if (self === which) { if (!open) window.close(); return; } const there = floats[which]; if (!open) { there?.close(); floats[which] = null; return; } if (there && !there.closed) { there.focus(); return; }
        const u = new URL(location.href), { width, height } = which === 'player' ? PLAYER : WORDS; u.search = `?view=${which}`; if (!(floats[which] = window.open(u, `cabin-${which}`, `popup,width=${width},height=${height}`))) toast('浏览器拦住了小窗，允许弹出窗口就好');
      },
      place(p) { if (p.grab) from = [screenX, screenY]; if (p.dx != null && p.dy != null) window.moveTo(from[0] + p.dx, from[1] + p.dy); if (p.width || p.height) window.resizeTo((p.width ?? innerWidth) + outerWidth - innerWidth, (p.height ?? innerHeight) + outerHeight - innerHeight); if (p.x != null && p.y != null) window.moveTo(p.x, p.y); },
      through() {}, onPointer: (cb) => { const f = (e: PointerEvent) => cb({ x: e.clientX, y: e.clientY }), gone = () => cb({ x: -9999, y: -9999 }); addEventListener('pointermove', f); document.documentElement.addEventListener('pointerleave', gone); return () => { removeEventListener('pointermove', f); document.documentElement.removeEventListener('pointerleave', gone); }; },
      /** A page hears only its own keys. Shift and its like, and a key that is held down, do not count: so it is on the Mac. */
      onKeys(cb) { const key = (e: KeyboardEvent) => { if (!e.repeat && !/^(Shift|Control|Alt|Meta|CapsLock|Fn)$/.test(e.key)) cb({ keys: 1, clicks: 0 }); }, click = (e: PointerEvent) => { if (!e.button) cb({ keys: 0, clicks: 1 }); }; addEventListener('keydown', key, true); addEventListener('pointerdown', click, true); return () => { removeEventListener('keydown', key, true); removeEventListener('pointerdown', click, true); }; },
      fullscreen(on) { const now = !!document.fullscreenElement, want = on ?? !now; if (want === now) return; if (want) document.documentElement.requestFullscreen?.().catch(() => {}); else void document.exitFullscreen().catch(() => {}); },
      minimize() {}, maximize() { this.fullscreen(); }, close() { window.close(); },
      /** The small window can outlive the page that opened it; then the room opens afresh. */
      show() { if (!isMini && !self) { window.focus(); return; } const home = window.opener as Window | null; if (home && !home.closed) home.focus(); else window.open(location.pathname, '_blank'); },
      onVisible: (cb) => listen(document, 'visibilitychange', () => cb(!document.hidden)),
      onFullscreen: (cb) => listen(document, 'fullscreenchange', () => cb(!!document.fullscreenElement)),
    },
    sky: {
      now: (p) => json(nowUrl(p.lat, p.lon)).then(readNow, () => null),
      places: (q) => json(townUrl(q)).then(readTowns, () => null),
    },
    media: { onCommand: off, nowPlaying(n) { document.title = n?.playing ? `${n.title} · ${n.artist}` : '心流小屋'; } },
    app: {
      openExternal(u) { if (/^https?:/.test(u)) window.open(u, '_blank', 'noopener'); }, autostart: async () => false,
      update: { state: async () => ({ status: 'current', version: VERSION }), check: async () => ({ status: 'current', version: VERSION }), install: async () => { location.reload(); }, onState: off },
      ready() {}, notify(title, body) { toast(body ? `${title}，${body}` : title); },
    },
  };
}
