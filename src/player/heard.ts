// How long a track was really listened to: wall clock while it plays. Seeking does not add time and neither does a sleeping laptop.
export class Heard {
  readonly startedAt: number;
  private sum = 0;
  private at: number | null = null;
  private pos = 0;
  constructor(now: number) { this.startedAt = now; }
  /** Call on play, several times a second while playing, and once more on pause. */
  tick(now: number, position: number): void {
    if (this.at !== null) {
      const wall = Math.max(0, (now - this.at) / 1000);
      // After a long gap the clock proves nothing: timers may have been slowed down, or the machine slept. The song tells which.
      this.sum += wall <= 3 ? wall : Math.min(wall, Math.max(0, position - this.pos));
    }
    this.at = now; this.pos = position;
  }
  stop(now: number, position: number): void { this.tick(now, position); this.at = null; }
  get seconds(): number { return Math.round(this.sum * 10) / 10; }
}
