// Small signs of life, none of them on a loop: breath, blinking, a head that follows the music, a pen that writes and rests. Pure numbers, no drawing.
export interface Pose { breath: number; turn: number; shift: [number, number]; lag: number; gust: number; half: number; full: number; hand: [number, number]; /** How far along the line the pen is, 0…1, and how many lines it has written. */ line: number; lines: number }
export interface Mood { /** What her hands do. */ writing: boolean; playing: boolean; beat: number; energy: number; /** Where the pointer is, −1…1; she only minds it after a greeting. */ look: [number, number]; attentive: boolean; /** Late at night she blinks slowly. */ sleepy: boolean }
const PI2 = Math.PI * 2, ease = (x: number) => x * x * (3 - 2 * x), clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));

/** How long each drawing of a blink stands: half, shut, half (ms). */
const QUICK = [45, 85, 70], SLOW = [105, 170, 175];

export function createLife(rnd: () => number = Math.random) {
  let t = rnd() * 40, blinkAt = 2 + rnd() * 3, blink = -1, twice = false, gustAt = 9 + rnd() * 8, gust = 0, gustT = -1;
  let nod = 0, turn = 0, v = 0, goal = 0, goalAt = 3, lag = 0, lv = 0, writes = true, writeAt = 5, stroke = 0, press = 0, line = 0, held = 0, lids = 0, sx = 0, sy = 0;
  const pose: Pose = { breath: 0, turn: 0, shift: [0, 0], lag: 0, gust: 0, half: 0, full: 0, hand: [0, 0], line: 0, lines: 0 };
  return {
    pose,
    /** Close the eyes and leave them so (true), or give them back. */
    hold(on: boolean) { held = on ? 1 : 0; },
    blinkNow() { if (blink < 0) blink = 0; },
    step(dt: number, m: Mood): Pose {
      t += dt;
      // breath: a little quicker in, a little slower out, never twice the same depth
      const rate = m.sleepy ? .165 : .188, ph = (t * rate) % 1, up = ph < .42 ? ease(ph / .42) : 1 - ease((ph - .42) / .58); pose.breath = up * (.86 + .14 * Math.sin(t * .13) + .06 * Math.sin(t * .37));
      // head: drifts to a new small angle now and then, and rocks a little with the beat
      if (t > goalAt) { goal = (rnd() - .5) * (m.writing ? .012 : .022); goalAt = t + 4 + rnd() * 7; }
      const want = goal + (m.attentive ? clamp(m.look[0], -1, 1) * -.012 : 0); nod += ((m.playing ? m.energy : 0) - nod) * Math.min(1, dt * .8);
      const target = want + (m.playing ? Math.sin(t * PI2 * .5) * .0055 * clamp(nod * 2.2) : 0); v += ((target - turn) * 7 - v * 4.6) * dt; turn += v * dt; pose.turn = turn;
      sx += ((m.attentive ? m.look[0] * 2.2 : 0) - sx) * Math.min(1, dt * 2.4); sy += ((m.attentive ? m.look[1] * 1.4 : 0) - sy) * Math.min(1, dt * 2.4); pose.shift = [sx, sy + (m.playing ? m.beat * .55 * clamp(nod * 2) : 0)];
      // hair comes after the head
      const pull = v * 520; lv += ((pull - lag) * 26 - lv * 6.4) * dt; lag += lv * dt; pose.lag = clamp(lag, -14, 14);
      if (t > gustAt && gustT < 0) gustT = 0; if (gustT >= 0) { gustT += dt / 3.4; gust = Math.sin(Math.min(1, gustT) * Math.PI) ** 2; if (gustT >= 1) { gustT = -1; gust = 0; gustAt = t + 13 + rnd() * 16; } } pose.gust = gust;
      // eyes: three drawings, one after the other and never two at once, as an animator exposes them; now and then twice
      blinkAt -= dt; if (blink < 0 && blinkAt <= 0) { blink = 0; twice = rnd() < .16; blinkAt = 2.2 + rnd() * 4.6 + (m.writing ? 1 : 0); }
      let lid = 0; if (blink >= 0) { blink += dt * 1000; const [a, b, c] = m.sleepy ? SLOW : QUICK; lid = blink < a ? 1 : blink < a + b ? 2 : blink < a + b + c ? 1 : 0; if (!lid) { blink = -1; if (twice) { twice = false; blinkAt = .09; } } }
      lids += Math.max(-dt * 5, Math.min(dt * 5, held - lids)); lid = Math.max(lid, lids > .6 ? 2 : lids > .15 ? 1 : 0); pose.half = lid === 1 ? 1 : 0; pose.full = lid === 2 ? 1 : 0;
      // pen: strokes in groups, a pause to think, back to the start of the line
      writeAt -= dt; if (writeAt <= 0) { writes = !writes; writeAt = writes ? 3 + rnd() * 6 : 1.4 + rnd() * 4.5; }
      press += ((m.writing && writes ? 1 : 0) - press) * Math.min(1, dt * 5); stroke += dt * (9.5 + 2.4 * Math.sin(t * .9)); { const was = line; line = (line + dt * press * .072) % 1; if (line < was) pose.lines++; } const back = line > .93 ? 1 - ease((line - .93) / .07) : line / .93; pose.line = line > .93 ? 1 : back;
      { const lift = line > .93 ? Math.sin((line - .93) / .07 * Math.PI) : 0; pose.hand = [press * (Math.sin(stroke) * 1.5 + Math.sin(stroke * .47 + 1) * 1) + (.5 - back) * 24, press * (Math.cos(stroke * 1.31) * 1.25 - Math.abs(Math.sin(stroke * .5)) * .6) + (1 - press) * -1.1 - lift * 5]; } // she sits opposite: her lines run from right to left for us
      return pose;
    },
  };
}
