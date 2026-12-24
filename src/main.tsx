import { createRoot } from 'react-dom/client';
import { boot, flushAll } from './lib/persist.ts';
import { bridge } from './bridge/index.ts';
import { initSettings } from './settings/index.tsx';
import { initPlayer, lay } from './player/index.ts';
import { initAmbience } from './ambience/index.ts';
import { initLyrics } from './lyrics/index.tsx';
import { atHand, initLibrary } from './library/index.tsx';
import { initFocus } from './focus/index.tsx';
import { initPlan } from './plan/index.ts';
import { initDays } from './days/index.tsx';
import { initOutside } from './outside/index.tsx';
import { initMiniHost, MiniWindow } from './mini/index.tsx';
import { App } from './app/App.tsx';
import { initNav } from './app/nav.ts';
import './ui/tokens.css';
import './ui/ui.css';

const root = createRoot(document.getElementById('root')!);
if (bridge.window.isMini) {
  document.documentElement.classList.add('is-mini');
  root.render(<MiniWindow />);
} else {
  await boot();
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('mock')) await (await import('./dev/mock.ts')).install();
  initSettings(); initPlayer(); initAmbience(); initLyrics();
  await initLibrary(); const first = atHand(true); if (first) lay(first); // a record is always on the turntable: one press and it plays
  initFocus(); initPlan(); initDays(); initOutside(); initNav(); initMiniHost();
  addEventListener('pagehide', flushAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushAll(); });
  root.render(<App />);
  document.fonts.load('700 20px "Cabin Serif"', '心流小屋').finally(() => requestAnimationFrame(() => bridge.app.ready()));
}
if (import.meta.env.DEV) { // ?view=album&id=… opens a page directly; window.dev reaches every store from the console
  const q = new URLSearchParams(location.search), v = q.get('view'); const m = { nav: await import('./app/nav.ts'), player: await import('./player/index.ts'), library: await import('./library/index.tsx'), lyrics: await import('./lyrics/index.tsx'), focus: await import('./focus/index.tsx'), days: await import('./days/index.tsx'), scene: await import('./scene/state.ts'), ambience: await import('./ambience/index.ts'), settings: await import('./settings/index.tsx'), bus: await import('./lib/bus.ts') };
  (window as unknown as { dev: typeof m }).dev = m;
  if (v && v !== 'mini') m.nav.go(v as never, { id: q.get('id') ?? undefined, tab: q.get('tab') ?? undefined, q: q.get('q') ?? undefined });
  const sky = Object.fromEntries((['hour', 'rain', 'snow'] as const).flatMap((k) => (q.has(k) ? [[k, Number(q.get(k))]] : []))); m.scene.scene.set({ ...sky, ...(q.has('style') ? { style: q.get('style') as never } : {}), ...(q.get('lamp') === 'off' ? { lamp: false } : {}) }); // ?hour=11&style=soft&lamp=off
  if (q.get('panel')) m.nav.nav.set({ panel: q.get('panel') as never });
}
