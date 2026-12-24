// Keyboard inside the window, media keys from the shell, and the idle clock.
import { useEffect } from 'react';
import { bridge } from '../bridge/index.ts';
import { current, next, pause, play, player, position, prev, seek, setVolume, toggle, toggleMute } from '../player/index.ts';
import { toggleHeart } from '../library/index.tsx';
import { on } from '../lib/bus.ts';
import { isFirstStart } from '../lib/persist.ts';
import { createIdle } from './idle.ts';
import { takePhoto } from '../album/index.tsx';
import { toFind } from '../rooms/shop/door.ts';
import { askHere } from './ask.ts';
import { SCENES, back, go, home, isScene, nav, togglePanel } from './nav.ts';

const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

export function useCommands(): void {
  useEffect(() => {
    let tabbed = false; const point = () => { tabbed = false; }; // a clicked button keeps the focus, but only one reached by Tab keeps the space bar
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Tab') tabbed = true;
      if (e.defaultPrevented || e.isComposing) return;
      if (e.key === 'Escape') { if (typing(e.target)) { (e.target as HTMLElement).blur(); return; } const s = nav.get(); if (s.panel) nav.set({ panel: null }); else if (isScene(s.view)) home(); else back(); return; }
      if (typing(e.target)) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'f') { e.preventDefault(); toFind(); return; }
      if (mod && e.key === ',') { e.preventDefault(); go('settings'); return; }
      if (mod && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); if (e.key === 'ArrowRight') next(); else prev(); return; }
      if (mod || e.altKey) return;
      const s = player.get();
      if (/^[1-9]$/.test(e.key)) { e.preventDefault(); go(SCENES[+e.key - 1]); return; }
      if (e.repeat && !e.key.startsWith('Arrow')) return; // a key that is held does its work once
      switch (e.key.length === 1 ? e.key.toLowerCase() : e.key) {
        case ' ': if (e.target instanceof HTMLButtonElement && (tabbed || e.target.closest('.dialog,.menu'))) return; toggle(); break;
        case 'ArrowRight': seek(position() + 5); break; case 'ArrowLeft': seek(position() - 5); break;
        case 'ArrowUp': setVolume(Math.min(1, s.volume + .05)); break; case 'ArrowDown': setVolume(Math.max(0, s.volume - .05)); break;
        case 'm': toggleMute(); break; case 'l': if (nav.get().view === 'listen') back(); else go('listen'); break; case 'f': bridge.window.fullscreen(); break; case 't': if (nav.get().panel === 'focus' || !askHere()) togglePanel('focus'); break; case 'q': togglePanel('queue'); break;
        case 'c': if (!isScene(nav.get().view)) return; void takePhoto(); break; case '0': case 'h': home(); break;
        default: return;
      }
      e.preventDefault();
    };
    addEventListener('keydown', key); addEventListener('pointerdown', point, true);
    const off = bridge.media.onCommand((c) => { if (c === 'toggle') toggle(); else if (c === 'play') play(); else if (c === 'pause') pause(); else if (c === 'next') next(); else if (c === 'prev') prev(); else if (c === 'focus') nav.set({ panel: 'focus' }); else if (c === 'heart') { const t = current(); if (t) toggleHeart(t); } });
    return () => { removeEventListener('keydown', key); removeEventListener('pointerdown', point, true); off(); };
  }, []);
}

/** After four still seconds in a scene view the controls leave. */
export function useIdle(): void {
  useEffect(() => {
    const clock = createIdle({ first: isFirstStart(), busy: () => !!document.querySelector('.menu,.dialog,.sl.drag,.strip:hover,.dock:hover,.card:hover,.pins :is(input,textarea):focus,.pins :focus-visible,[data-hold]:hover'), set: (idle) => nav.set({ idle }) });
    let x = -1, y = -1;
    const wake = (e: Event) => {
      if (e instanceof PointerEvent && e.type === 'pointermove') { const d = Math.abs(e.clientX - x) + Math.abs(e.clientY - y), first = x < 0; if (first || d >= 3) { x = e.clientX; y = e.clientY; } if (first || d < 3) return; } // the first one may only be the window opening under a resting pointer
      clock.stir(true);
    };
    const kinds = ['pointermove', 'pointerdown', 'keydown', 'wheel'] as const; for (const k of kinds) addEventListener(k, wake, { passive: true }); clock.stir(false);
    const offs = [on('room:lit', clock.light), nav.subscribe((s, p) => { if (s.view !== p.view || s.panel !== p.panel) clock.stir(false); })];
    return () => { clock.stop(); for (const f of offs) f(); for (const k of kinds) removeEventListener(k, wake); };
  }, []);
}
