// Chooses the render resolution from how long frames really take: down after a few bad seconds, up again after a good while.
const STEP = .82, LOWEST = 4, GOOD = 20, HELD = 60, LONGEST = 1200;

export interface Pace {
  /** Share of the full resolution, 1 … .45. */
  readonly k: number;
  /** The real time since the last frame and the time that was asked for, in ms. True when `k` changed. */
  frame(ms: number, want: number): boolean;
  /** The picture stood still or was just built: the first frames after that say nothing about the machine. */
  rest(): void;
  /** Back to full resolution, everything forgotten. */
  reset(): void;
}
export function createPace(): Pace {
  let level = 0, slow = 0, good = 0, skip = 40;
  // Good seconds needed before the next step up. A level that failed right after such a step has to wait three times as long.
  let need = GOOD, trying = false;
  const rest = () => { slow = good = 0; skip = 40; };
  const to = (n: number) => { level = n; rest(); return true; };
  return {
    get k() { return STEP ** level; },
    frame(ms, want) {
      if (ms > 1000) { rest(); return false; } // the machine was asleep
      if (skip > 0) { skip--; return false; }
      if (ms > want * 1.6) { slow++; if (slow > 8) good = 0; } else { slow = Math.max(0, slow - .25); if (!slow) good += ms / 1000; }
      if (trying && good >= HELD) { trying = false; need = GOOD; }
      if (slow > 45 && level < LOWEST) { if (trying) need = Math.min(LONGEST, need * 3); trying = false; return to(level + 1); }
      if (level > 0 && good >= need) { trying = true; return to(level - 1); }
      return false;
    },
    rest,
    reset() { need = GOOD; trying = false; to(0); },
  };
}
