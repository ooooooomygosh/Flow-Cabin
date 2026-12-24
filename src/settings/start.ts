// What the settings do once the app is up. Apart from the store so that the store stays free of the modules that read it.
import { isDesktop } from '../bridge/index.ts';
import { focus } from '../focus/index.tsx';
import { toast } from '../lib/bus.ts';
import { persist } from '../lib/persist.ts';
import { player } from '../player/index.ts';
import { revive, settings } from './store.ts';

/** The desktop shell reads the saved setting and holds the screen itself (electron/shell/power.ts). A browser page has to ask. */
export const canStayAwake = isDesktop || 'wakeLock' in navigator;
/** The browser drops the lock whenever the page is hidden, so it is asked for again each time it comes back. */
function stayAwake(): void {
  let lock: WakeLockSentinel | null = null, asking = false;
  const want = () => settings.get().keepAwake && (player.get().playing || focus.get().mode !== 'idle') && !document.hidden;
  const sync = async () => {
    if (asking) return;
    if (!want()) { const l = lock; lock = null; void l?.release().catch(() => {}); return; }
    if (lock && !lock.released) return;
    asking = true; try { lock = await navigator.wakeLock.request('screen'); } catch { lock = null; /* low battery or not allowed */ } asking = false; if (!want()) void sync();
  };
  settings.subscribe(() => void sync()); player.subscribe((s, p) => { if (s.playing !== p.playing) void sync(); }); focus.subscribe((s, p) => { if (s.mode !== p.mode) void sync(); }); document.addEventListener('visibilitychange', () => void sync());
}

/** Replaces the saved documents, starts the page over and says so afterwards, or says what `job` answers. The desktop shell reloads by itself; a browser page has to. */
const NOTE = 'cabin-note';
const note = (text?: string) => { try { if (text) sessionStorage.setItem(NOTE, text); else sessionStorage.removeItem(NOTE); } catch { /* private window */ } };
export async function startOver(text: string, job: () => Promise<boolean | string | void>): Promise<void> {
  note(text); let done: boolean | string | void = false;
  try { done = await job(); } catch (e) { note(); throw e; }
  if (typeof done === 'string') note(done); if (done === false) note(); else setTimeout(() => location.reload(), isDesktop ? 1500 : 0);
}

export function initSettings(): void {
  persist(settings, 'settings', (s) => s, revive);
  // The photos lie in the browser's own storage, and on a full disk it clears that away unless it was told not to. Firefox would ask the person out loud.
  if (!navigator.userAgent.includes('Firefox')) void navigator.storage?.persist?.().catch(() => {});
  if (!isDesktop && canStayAwake) stayAwake();
  try { const n = sessionStorage.getItem(NOTE); if (n) { note(); setTimeout(() => toast(n), 900); } } catch { /* private window */ }
}
