// A pulse for what a room draws by itself. The shell keeps a hidden page at full pace, for the music, so a timer that only looks whether
// anybody is there and returns would wake the machine twenty times a second all day. This one stands still with the window.
import { bridge } from '../bridge/index.ts';

/** Calls `f` every `ms` while the window can be seen, and at once when it comes back. Returns what ends it. */
export function every(ms: number, f: () => void): () => void {
  let timer: ReturnType<typeof setInterval> | undefined; const run = (on: boolean) => { clearInterval(timer); timer = on ? setInterval(f, ms) : undefined; };
  const off = bridge.window.onVisible((on) => { run(on); if (on) f(); }); run(!document.hidden); return () => { off(); run(false); };
}
