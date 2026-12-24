// What the cat at the house front does with its time. A song is slow and a cat is not: it takes a few steps, stops, looks about, and goes on when the song has got ahead of it.
// While the music rests it sits. Pure numbers, tested in node.

/** Drawings in cat.webp: eight steps, six ways to stand, six of a sitting tail, half way down, looking up, content. */
export const WALK = 0, STAND = 8, SIT = 14, HALF = 20, UP = 21, SHUT = 22;
/** Pixels of one whole step of all four feet, how fast it strolls, and how far the song may get ahead or it may, all at size 1. */
export const STEP = 16, STROLL = 12, SLACK = 3.5;
interface Beat { pose: number; s: number }
const FLICK = [1, 2, 3, 4, 3, 2, 5, 0];

export class Walker {
  x = NaN; pose = STAND; /** −1: it runs back. */ way: 1 | -1 = 1; walking = false; private phase = 0; private list: Beat[] = []; private left = 0; private sits = false; private quiet = 6; private readonly rand: () => number;
  constructor(rand: () => number = Math.random) { this.rand = rand; }
  reset(): void { this.x = NaN; this.walking = false; this.list = []; this.left = 0; this.way = 1; this.quiet = 4 + this.rand() * 3; }
  /** The line has become longer or shorter, and the place of the song on it lies at `p` instead of `was`. It is carried along; `k`: on a shorter line the way to the song is shorter too. */
  carry(was: number, p: number, k: number): void { this.x = p - (was - this.x) * Math.min(1, k); }
  /** Seconds until there is another drawing to show. */
  get next(): number { return this.walking ? 0 : Math.max(0, this.list.length || this.left > 0 ? this.left : this.quiet); }
  /** One moment. `p` where the song is, `go`: the music plays, `pulled`: somebody carries the place along, `k` size. */
  step(dt: number, p: number, go: boolean, pulled: boolean, k = 1): void {
    if (Number.isNaN(this.x)) { this.x = p; this.sits = !go; this.pose = go ? STAND : SIT; return; }
    const far = p - this.x, slack = SLACK * k;
    if (pulled || Math.abs(far) > slack * 4) { // it runs with the finger, or after a place that was chosen: the feet no faster than feet can
      if (Math.abs(far) > .3) this.way = far < 0 ? -1 : 1; const d = pulled ? far : Math.sign(far) * Math.min(Math.abs(far), Math.max(90, Math.abs(far) * 9) * dt); this.x += d; this.up(); this.walking = Math.abs(d) > .02; this.phase += Math.min(Math.abs(d) / (STEP * k), dt * 2.8); this.pose = this.walking ? this.foot() : STAND; return;
    }
    if (this.walking || (go && far > slack)) { // a stroll
      if (this.sits) this.rise(); if (!this.walking && (this.list.length || this.left > 0)) { this.tell(dt); return; } /* it finishes what it is about */ if (!this.walking) { this.walking = true; this.phase = Math.round(this.phase * 2) / 2 + .02; } this.way = 1;
      this.x += STROLL * k * dt; this.phase += STROLL * dt / STEP; this.pose = this.foot(); if (this.x >= p + (go ? slack : 0)) { this.walking = false; this.pose = STAND; this.left = 0; this.quiet = 1.5 + this.rand() * 4; if (!go) this.settle(); } return;
    }
    this.way = 1; if (go && this.sits) this.rise(); if (!go && !this.sits) this.settle();
    if (this.list.length || this.left > 0) { this.tell(dt); return; } this.pose = this.sits ? SIT : STAND; this.quiet -= dt; if (this.quiet > 0) return;
    const r = this.rand(); this.quiet = (this.sits ? 7 : 3.5) + this.rand() * (this.sits ? 9 : 6); // now and then a sign of life
    if (this.sits) this.list = r < .55 ? FLICK.map((i) => ({ pose: SIT + i, s: i === 4 ? .34 : .11 })) : r < .85 ? [{ pose: UP, s: 2.2 + this.rand() * 2 }] : [{ pose: SHUT, s: 2.5 + this.rand() * 2 }];
    else { const i = 1 + Math.floor(r * 5); this.list = [{ pose: STAND + Math.min(5, i), s: i === 4 ? .9 : 1.6 + this.rand() * 1.4 }]; }
    this.left = 0; this.tell(0);
  }
  /** One of the eight, for a moment each. */
  private foot(): number { return WALK + (((Math.floor(this.phase * 8) % 8) + 8) % 8); }
  private up(): void { this.sits = false; this.list = []; this.left = 0; }
  private settle(): void { this.sits = true; this.list = [{ pose: STAND, s: .5 }, { pose: HALF, s: .16 }, { pose: SIT, s: .1 }]; this.left = 0; this.quiet = 3 + this.rand() * 4; }
  private rise(): void { this.sits = false; this.list = [{ pose: HALF, s: .16 }, { pose: STAND, s: .45 }]; this.left = 0; this.quiet = 2 + this.rand() * 3; }
  private tell(dt: number): void { if (this.left > 0) { this.left -= dt; if (this.left > 0) return; } const b = this.list.shift(); if (!b) { this.left = 0; return; } this.pose = b.pose; this.left = b.s; }
}
