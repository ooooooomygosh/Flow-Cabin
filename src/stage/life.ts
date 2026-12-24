// Small signs of life, none of them on a loop: breath, blinking, a breeze in the hair, a pen that writes and rests. Her head stays as it is painted. Pure numbers, no drawing.
export interface Pose { breath: number; gust: number; half: number; full: number; hand: [number, number]; /** How far along the line the pen is, 0…1, and how many lines it has written. */ line: number; lines: number }
export interface Mood { /** What her hands do. */ writing: boolean; /** Late at night she blinks slowly. */ sleepy: boolean }
const ease = (x: number) => x * x * (3 - 2 * x);

/** How long each drawing of a blink stands: half, shut, half (ms). */
const QUICK = [45, 85, 70], SLOW = [105, 170, 175];

export function createLife(rnd: () => number = Math.random) {
  let t = rnd() * 40, blinkAt = 2 + rnd() * 3, blink = -1, twice = false, second = false, gustAt = 3 + rnd() * 4, gust = 0, gustT = -1;
  let writes = true, writeAt = 5, stroke = 0, press = 0, line = 0;
  const pose: Pose = { breath: 0, gust: 0, half: 0, full: 0, hand: [0, 0], line: 0, lines: 0 };
  return {
    pose,
    step(dt: number, m: Mood): Pose {
      t += dt;
      // breath: a little quicker in, a little slower out, never twice the same depth
      const rate = m.sleepy ? .165 : .188, ph = (t * rate) % 1, up = ph < .42 ? ease(ph / .42) : 1 - ease((ph - .42) / .58); pose.breath = up * (.86 + .14 * Math.sin(t * .13) + .06 * Math.sin(t * .37));
      // a breeze comes and goes
      if (t > gustAt && gustT < 0) gustT = 0; if (gustT >= 0) { gustT += dt / 4.6; gust = Math.sin(Math.min(1, gustT) * Math.PI) ** 2; if (gustT >= 1) { gustT = -1; gust = 0; gustAt = t + 5 + rnd() * 9; } } pose.gust = gust;
      // eyes: three drawings, one after the other and never two at once, as an animator exposes them; now and then twice
      blinkAt -= dt; if (blink < 0 && blinkAt <= 0) { blink = 0; twice = !second && rnd() < .16; second = false; blinkAt = 2.2 + rnd() * 4.6 + (m.writing ? 1 : 0); }
      let lid = 0; if (blink >= 0) { blink += dt * 1000; const [a, b, c] = m.sleepy ? SLOW : QUICK; lid = blink < a ? 1 : blink < a + b ? 2 : blink < a + b + c ? 1 : 0; if (!lid) { blink = -1; if (twice) { twice = false; second = true; blinkAt = .09; } } }
      pose.half = lid === 1 ? 1 : 0; pose.full = lid === 2 ? 1 : 0;
      // pen: strokes in groups, a pause to think, back to the start of the line
      writeAt -= dt; if (writeAt <= 0) { writes = !writes; writeAt = writes ? 3 + rnd() * 6 : 1.4 + rnd() * 4.5; }
      press += ((m.writing && writes ? 1 : 0) - press) * Math.min(1, dt * 5); stroke += dt * (9.5 + 2.4 * Math.sin(t * .9)); { const was = line; line = (line + dt * press * .072) % 1; if (line < was) pose.lines++; } const back = line > .93 ? 1 - ease((line - .93) / .07) : line / .93; pose.line = line > .93 ? 1 : back;
      { const lift = line > .93 ? Math.sin((line - .93) / .07 * Math.PI) : 0; pose.hand = [press * (Math.sin(stroke) * 1.5 + Math.sin(stroke * .47 + 1) * 1) + (.5 - back) * 24, press * (Math.cos(stroke * 1.31) * 1.25 - Math.abs(Math.sin(stroke * .5)) * .6) + (1 - press) * -1.1 - lift * 5]; } // she sits opposite: her lines run from right to left for us
      return pose;
    },
  };
}
