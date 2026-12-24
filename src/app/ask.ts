// The slip on the desk asks what this stretch is for. Whoever is sent there finds the pen already on it, and no second way to start opens beside it.
const line = () => document.querySelector<HTMLInputElement>('.desk-slip input');
/** Puts the pen on the slip. false when it is not there: another room, or a session is running already. */
export function askHere(rise = false): boolean {
  const el = line(); if (!el || el.closest('.stage')?.checkVisibility({ visibilityProperty: true }) === false) return false; el.focus({ preventScroll: true });
  if (rise && !matchMedia('(prefers-reduced-motion: reduce)').matches) el.closest('.desk-slip')!.animate([{ translate: '0 0' }, { translate: '0 -6px', offset: .45 }, { translate: '0 0' }], { duration: 320, delay: 420, easing: 'cubic-bezier(.3, .1, .3, 1)' }); // once the room has come up
  return true;
}
/** Waits until the desk has come up, then asks. */
export async function askFocus(): Promise<void> { for (let i = 0; i < 60; i++) { if (askHere(true)) return; await new Promise((r) => setTimeout(r, 60)); } }
