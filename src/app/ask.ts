// The slip asks what this stretch is for. Whoever wants to begin something finds the pen already on it.
import { nav, sit } from './nav.ts';

const line = () => document.querySelector<HTMLInputElement>('.desk-slip input');
/** Puts the pen on the slip. false when it is not there: another room, or a session is running already. */
function askHere(rise: boolean): boolean {
  const el = line(); if (!el || el.closest('.stage')?.checkVisibility({ visibilityProperty: true }) === false) return false; el.focus({ preventScroll: true });
  if (rise && !matchMedia('(prefers-reduced-motion: reduce)').matches) el.closest('.desk-slip')!.animate([{ translate: '0 0' }, { translate: '0 -6px', offset: .45 }, { translate: '0 0' }], { duration: 320, delay: 420, easing: 'cubic-bezier(.3, .1, .3, 1)' }); // once the room has come up
  return true;
}
/** From anywhere: to the place one sat in last, and the pen on the slip as soon as it lies there. While something runs one only comes to see it. */
export async function askFocus(): Promise<void> { nav.set({ idle: false }); if (askHere(false)) return; sit(); for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 60)); if (askHere(true)) return; } }
