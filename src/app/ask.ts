// The row over the song asks what this stretch is for. Whoever wants to begin something finds the pen already on it.
import { dock } from './dock/body.ts';
import { nav, sit } from './nav.ts';

const line = () => document.querySelector<HTMLInputElement>('.desk-slip input');
/** Puts the pen there. false when it is not there: another room, or a session is running already. */
function askHere(rise: boolean): boolean {
  const el = line(); if (!el || el.closest('.stage')?.checkVisibility({ visibilityProperty: true }) === false) return false; el.focus({ preventScroll: true });
  if (rise) setTimeout(() => { const q = el.getBoundingClientRect(); if (q.width) dock.ring(.6, q.left + 20, q.top + q.height / 2); }, 420); // once the room has come up a ring runs through the glass from there
  return true;
}
/** From anywhere: to the place one sat in last, and the pen in its line as soon as it is there. While something runs one only comes to see it. */
export async function askFocus(): Promise<void> { nav.set({ idle: false }); if (askHere(false)) return; sit(); for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 60)); if (askHere(true)) return; } }
