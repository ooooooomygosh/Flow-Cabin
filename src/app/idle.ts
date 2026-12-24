// The idle clock: after four still seconds the controls leave. It starts once the lights in the room are up, so nobody finds them gone
// before having seen them. On the very first start it also waits for a first sign of the hand.
const STILL = 4000;
/** Who has just pressed 开始 takes the hand off the mouse, and that is no wish to see the controls again: until then only a real way counts. */
export const calm = { until: 0, way: 90 };

export function createIdle(o: { first: boolean; busy: () => boolean; set: (idle: boolean) => void }) {
  let timer: ReturnType<typeof setTimeout> | undefined, lit = false, met = !o.first;
  const start = () => { clearTimeout(timer); if (lit && met) timer = setTimeout(() => { if (o.busy()) start(); else o.set(true); }, STILL); };
  return {
    /** Something happened. `hand`: the listener did it. */
    stir(hand: boolean): void { met ||= hand; o.set(false); start(); },
    light(): void { lit = true; start(); },
    stop(): void { clearTimeout(timer); },
  };
}
