import test from 'node:test';
import assert from 'node:assert/strict';
import { BEAT, CHOICE, CHOICES, IDLE, MIN, begin, breakLength, clampMinutes, doneWords, elapsedMs, keepGoing, nextLook, offerNotes, parts, pause, read, rememberNote, rest, resume, revive, reviveChoices, shift, slipWords, stop, tick, watchClock, type Happened, type Prefs, type Run, type Step } from '../../src/focus/machine.ts';

const T0 = new Date(2026, 11, 23, 9, 0, 0).getTime();
const P: Prefs = { breakMin: 5, longMin: 15, every: 4, autoBreak: false };
const AUTO: Prefs = { ...P, autoBreak: true };
const H = 60 * MIN;

/** A clock that is only moved by hand, and a timer that looks at the state exactly when the machine asks for it. */
class Desk {
  now = T0; run: Run = IDLE; log: Happened[] = []; prefs: Prefs;
  constructor(prefs: Prefs = P) { this.prefs = prefs; }
  do(s: Step) { this.run = s.run; this.log.push(...s.happened); return this; }
  start(minutes: number | null = 25, note = '写第三章') { return this.do(begin(this.run, this.now, { minutes, note })); }
  /** Time passes with the app awake. */
  pass(ms: number) { const end = this.now + ms; for (let i = 0; i < 1e5; i++) { const n = nextLook(this.run, this.now, this.prefs); if (n == null || this.now + n > end) break; this.now += n; this.do(tick(this.run, this.now, this.prefs)); } this.now = end; return this; }
  /** Time passes and nothing runs: sleep, or the app is closed. */
  away(ms: number) { this.now += ms; return this.do(tick(this.run, this.now, this.prefs)); }
  get at() { return read(this.run, this.now); }
  of<K extends Happened['type']>(type: K) { return this.log.filter((h): h is Extract<Happened, { type: K }> => h.type === type); }
}

test('a fresh session reads its full length and the end reads zero', () => {
  const d = new Desk().start(25);
  assert.deepEqual(d.of('focus:start'), [{ type: 'focus:start', minutes: 25, note: '写第三章' }]);
  assert.equal(d.at.left, 1500);
  d.now += 300; assert.equal(d.at.left, 1500, 'the first second is not swallowed');
  d.now += 700; assert.equal(d.at.left, 1499); assert.equal(d.at.elapsed, 1);
  d.now = T0 + 25 * MIN; assert.deepEqual(d.at, { elapsed: 1500, left: 0, progress: 1 }); assert.ok(Object.is(d.at.left, 0));
  d.now += 1000; assert.equal(d.at.left, -1);
});

test('time comes from the clock however seldom the state is looked at', () => {
  const often = new Desk().start(50), seldom = new Desk().start(50);
  for (let i = 0; i < 1200; i++) often.away(1000);
  seldom.now += 1200_000;
  assert.deepEqual(often.at, seldom.at);
  assert.equal(seldom.at.elapsed, 1200);
});

test('rings once at the planned end; until somebody answers nothing more is counted', () => {
  const d = new Desk().start(25).pass(25 * MIN);
  assert.deepEqual(d.of('ring'), [{ type: 'ring', what: 'focus' }]);
  assert.equal(d.run.mode, 'focus');
  d.pass(7 * MIN + 12_000);
  assert.equal(d.of('ring').length, 1); assert.equal(d.at.left, -432); assert.equal(d.at.progress, 1);
  const on = new Desk(); on.run = d.run; on.now = d.now; on.do(keepGoing(on.run)).pass(MIN).do(stop(on.run, on.now)); assert.equal(on.of('focus:end')[0].seconds, 33 * 60 + 12, 'whoever says so goes on');
  d.do(stop(d.run, d.now));
  const [e] = d.of('focus:end'); assert.equal(e.seconds, 1500); assert.deepEqual(e.parts, [[T0, 1500]]); assert.equal(e.planned, 1500); assert.equal(e.finished, true); assert.equal(e.startedAt, T0); assert.equal(d.run.endedAt, T0 + 25 * MIN);
});
test('two hours later at the bell: the break begins now, the session ended then', () => {
  const d = new Desk().start(25).pass(2 * H + 25 * MIN); d.do(rest(d.run, d.now, P)); assert.equal(d.of('focus:end')[0].seconds, 1500); assert.equal(d.at.left, 300);
  const again = new Desk().start(25).pass(H).start(25); assert.equal(again.of('focus:end')[0].seconds, 1500); assert.equal(again.at.left, 1500);
});

test('the ring comes at the exact second, not at the next heartbeat', () => {
  const d = new Desk().start(5); let rang = 0;
  while (!rang) { d.now += nextLook(d.run, d.now, P)!; const s = tick(d.run, d.now, P); if (s.happened.length) rang = d.now; d.do(s); }
  assert.equal(rang, T0 + 5 * MIN);
});

test('with autoBreak the break starts after half a minute of no choice, and that half minute is not work', () => {
  const d = new Desk(AUTO).start(25).pass(25 * MIN + CHOICE - 1);
  assert.equal(d.run.mode, 'focus');
  d.pass(1);
  assert.equal(d.run.mode, 'break'); assert.equal(d.at.left, 300);
  assert.equal(d.of('focus:end')[0].seconds, 1500); assert.deepEqual(d.of('focus:end')[0].parts, [[T0, 1500]]);
  assert.deepEqual(d.of('break:start'), [{ type: 'break:start', minutes: 5 }]);
});

test('choosing to go on keeps the break away', () => {
  const d = new Desk(AUTO).start(25).pass(25 * MIN + 10_000);
  d.do(keepGoing(d.run)).pass(20 * MIN);
  assert.equal(d.run.mode, 'focus'); assert.equal(d.at.left, -(20 * 60 + 10));
  d.do(rest(d.run, d.now, AUTO));
  assert.equal(d.of('focus:end')[0].seconds, 45 * 60 + 10); assert.equal(d.run.mode, 'break');
});

test('pauses are taken out of the time and out of the record', () => {
  const d = new Desk().start(25).pass(10 * MIN);
  d.do(pause(d.run, d.now)); const held = d.at;
  d.pass(2 * H); assert.deepEqual(d.at, held, 'nothing moves while paused'); assert.equal(d.of('ring').length, 0);
  d.do(pause(d.run, d.now)); assert.equal(d.run.pausedAt, T0 + 10 * MIN, 'pausing twice keeps the first moment');
  d.do(resume(d.run, d.now)).pass(15 * MIN);
  assert.equal(d.of('ring').length, 1); assert.equal(d.at.left, 0);
  d.do(stop(d.run, d.now));
  const [e] = d.of('focus:end'); assert.equal(e.seconds, 1500); assert.deepEqual(e.parts, [[T0, 600], [T0 + 10 * MIN + 2 * H, 900]]);
});

test('stopping while paused records only what was worked', () => {
  const d = new Desk().start(25).pass(8 * MIN); d.do(pause(d.run, d.now)).pass(40 * MIN).do(stop(d.run, d.now));
  const [e] = d.of('focus:end'); assert.equal(e.seconds, 480); assert.equal(e.finished, false); assert.deepEqual(e.parts, [[T0, 480]]); assert.equal(d.run.mode, 'idle'); assert.equal(d.run.round, 0);
});

test('coming back from a pause after the end does not start the break at once', () => {
  const d = new Desk(AUTO).start(25).pass(25 * MIN + 5000); d.do(pause(d.run, d.now)).pass(10 * MIN).do(resume(d.run, d.now)).pass(5 * MIN);
  assert.equal(d.run.mode, 'focus'); assert.equal(d.at.left, -305);
});

test('a pause that lasts half the day is settled where it began', () => {
  const d = new Desk().start(60).pass(30 * MIN); d.do(pause(d.run, d.now)).pass(7 * H);
  assert.equal(d.run.mode, 'idle'); assert.equal(d.of('focus:end')[0].seconds, 1800);
});

test('sleep in the middle of a session: the clock went on', () => {
  const d = new Desk().start(50).pass(10 * MIN).away(20 * MIN);
  assert.equal(d.run.mode, 'focus'); assert.equal(d.at.elapsed, 1800); d.pass(20 * MIN); assert.equal(d.of('ring').length, 1);
});

test('waking shortly after the end still rings; long after, it is closed at the planned end without a sound', () => {
  const near = new Desk().start(25).pass(10 * MIN).away(20 * MIN);
  assert.equal(near.of('ring').length, 1); assert.equal(near.at.left, -300); assert.equal(near.run.mode, 'focus');
  const far = new Desk().start(25).pass(10 * MIN).away(9 * H);
  assert.equal(far.of('ring').length, 0); assert.equal(far.run.mode, 'idle');
  const [e] = far.of('focus:end'); assert.equal(e.seconds, 1500); assert.equal(e.finished, true); assert.equal(far.run.endedAt, T0 + 25 * MIN);
});

test('over time already seen before the lid closed is kept, the night is not', () => {
  const d = new Desk().start(25).pass(26 * MIN); d.do(keepGoing(d.run)).pass(14 * MIN).away(8 * H);
  const sec = d.of('focus:end')[0].seconds; assert.ok(sec >= 40 * 60 - BEAT / 1000 && sec <= 40 * 60, String(sec));
});

test('restart: a running session goes on from the saved document', () => {
  const d = new Desk().start(25).pass(7 * MIN), doc = JSON.parse(JSON.stringify(d.run));
  const e = new Desk(); e.run = revive(doc); e.now = d.now + 3 * MIN; e.do(tick(e.run, e.now, P));
  assert.equal(e.at.left, 15 * 60); assert.equal(e.run.note, '写第三章'); assert.equal(e.of('focus:end').length, 0);
});

test('restart after the clock was set back keeps what was done', () => {
  const d = new Desk().start(50).pass(20 * MIN), e = new Desk(); e.run = revive(JSON.parse(JSON.stringify(d.run))); e.now = d.now - 3 * H; e.do(tick(e.run, e.now, P));
  assert.ok(Math.abs(e.at.elapsed - 1200) <= BEAT / 1000); assert.equal(e.run.mode, 'focus');
});

test('counting up has no end, and a long absence ends it where it was last seen', () => {
  const d = new Desk(AUTO).start(null).pass(70 * MIN);
  assert.deepEqual(d.of('focus:start')[0], { type: 'focus:start', minutes: null, note: '写第三章' });
  assert.equal(d.at.left, null); assert.equal(d.at.elapsed, 4200); assert.ok(Math.abs(d.at.progress - 1 / 6) < 1e-9); assert.equal(d.of('ring').length, 0);
  d.away(30 * MIN); assert.equal(d.run.mode, 'focus');
  d.away(5 * H); assert.equal(d.run.mode, 'idle'); assert.equal(d.of('focus:end')[0].seconds, 6000); assert.equal(d.of('focus:end')[0].planned, null); assert.equal(d.run.round, 1);
});

test('the break ends by itself with one ring', () => {
  const d = new Desk().start(25).pass(25 * MIN); d.do(rest(d.run, d.now, P)).pass(5 * MIN);
  assert.equal(d.run.mode, 'idle'); assert.equal(d.of('break:end').length, 1); assert.deepEqual(d.of('ring').map((r) => r.what), ['focus', 'break']);
  const s = new Desk().start(25).pass(25 * MIN); s.do(rest(s.run, s.now, P)).away(3 * H);
  assert.equal(s.run.mode, 'idle'); assert.deepEqual(s.of('ring').map((r) => r.what), ['focus'], 'no chime for a break that ended hours ago');
  assert.equal(d.of('break:end')[0].out, true, 'it ran out'); const e = new Desk().start(25).pass(25 * MIN); e.do(rest(e.run, e.now, P)).pass(MIN).do(stop(e.run, e.now)); assert.equal(e.of('break:end')[0].out, false, 'somebody ended it');
});

test('every fourth break is long, then the count starts again', () => {
  const d = new Desk(); const got: number[] = [];
  for (let i = 0; i < 5; i++) { d.start(25).pass(25 * MIN).do(rest(d.run, d.now, P)); got.push(d.run.length! / 60); d.pass(20 * MIN); }
  assert.deepEqual(got, [5, 5, 5, 15, 5]);
  assert.deepEqual(breakLength(9, { ...P, every: 0 }), { minutes: 5, long: false });
  assert.deepEqual(breakLength(3, P), { minutes: 5, long: false });
});

test('unfinished sessions do not count as rounds, and a long time off forgets the rounds', () => {
  const d = new Desk().start(25).pass(3 * MIN); d.do(stop(d.run, d.now)); assert.equal(d.run.round, 0);
  d.start(25).pass(25 * MIN).do(stop(d.run, d.now)); assert.equal(d.run.round, 1);
  d.now += 4 * H; d.start(25); assert.equal(d.run.round, 0);
});

test('starting over a running session hands the first one over', () => {
  const d = new Desk().start(25, '甲').pass(9 * MIN).start(45, ' 乙 ');
  assert.deepEqual(d.log.map((h) => h.type), ['focus:start', 'focus:end', 'focus:start']); assert.equal(d.of('focus:end')[0].seconds, 540); assert.equal(d.run.note, '乙'); assert.equal(d.at.left, 2700);
  const b = new Desk(); b.do(rest(b.run, b.now, P)).start(25); assert.deepEqual(b.log.map((h) => h.type), ['break:start', 'break:end', 'focus:start']);
});

test('minutes stay between five and four hours', () => {
  assert.deepEqual([0, 4.4, 25.4, 240, 999].map(clampMinutes), [5, 5, 25, 240, 240]);
  assert.equal(new Desk().start(240).at.left, 4 * 3600);
});

test('shift moves every moment of the session together', () => {
  const d = new Desk().start(25).pass(5 * MIN); d.do(pause(d.run, d.now)).pass(MIN).do(resume(d.run, d.now)).pass(MIN);
  const before = d.at, moved = shift(d.run, -2 * H); assert.deepEqual(read(moved, d.now - 2 * H), before);
  assert.deepEqual(parts(moved, d.now - 2 * H), parts(d.run, d.now).map(([a, s]) => [a - 2 * H, s]));
});

test('the watch sees a clock that was moved', () => {
  let w = watchClock(null, T0, 1000).watch;
  ({ watch: w } = watchClock(w, T0 + 60_000, 61_000));
  const back = watchClock(w, T0 + 61_000 - H, 62_000); assert.equal(back.moved, -H);
  const slept = watchClock(w, T0 + 60_000 + H, 61_500); assert.equal(slept.moved, 0, 'a jump forward counts as time');
  const undone = watchClock(slept.watch, T0 + 62_000, 63_000); assert.equal(undone.moved, 0, 'taking the same jump back is not a change');
  const jitter = watchClock(w, T0 + 60_900, 62_000); assert.equal(jitter.moved, 0);
});

test('a clock set back in the middle costs nothing', () => {
  const d = new Desk().start(25).pass(10 * MIN); d.run = shift(d.run, -H); d.now -= H; d.pass(15 * MIN);
  assert.equal(d.at.left, 0); assert.equal(d.of('ring').length, 1); d.do(stop(d.run, d.now)); assert.equal(d.of('focus:end')[0].seconds, 1500);
});

test('broken documents come back as idle', () => {
  for (const bad of [null, 7, 'x', {}, { mode: 'focus' }, { mode: 'focus', startedAt: NaN, length: 1500 }, { mode: 'focus', startedAt: T0, length: -3 }, { mode: 'break', startedAt: T0, length: null }, { mode: 'nap', startedAt: T0 }]) assert.equal(revive(bad).mode, 'idle');
  const r = revive({ mode: 'focus', startedAt: T0, length: null, cuts: ['x', [T0 + 5, T0 + 9]], held: 4, round: 2 }); assert.equal(r.mode, 'focus'); assert.deepEqual(r.cuts, [[T0 + 5, T0 + 9]]); assert.equal(r.round, 2); assert.equal(elapsedMs(r, T0 + 1004), 1000);
  assert.equal(revive({ mode: 'focus', startedAt: 9e15, length: 1500 }).mode, 'idle', 'no date reaches there'); for (const seenAt of [8e15, 1e300, 5, undefined]) { const s = revive({ mode: 'focus', startedAt: T0, length: 1500, seenAt }); assert.equal(s.seenAt, T0); assert.ok(Math.abs(tick(s, T0 + MIN, P).run.startedAt - T0) < H, 'a wrong last look does not carry the session off'); }
});

test('nothing asks to be looked at while idle, and never sooner than needed', () => {
  assert.equal(nextLook(IDLE, T0, P), null);
  const d = new Desk().start(25); assert.equal(nextLook(d.run, d.now, P), BEAT); d.now += 25 * MIN - 700; assert.equal(nextLook(d.run, d.now, P), 700);
});

test('notes are offered newest first and narrowed by typing', () => {
  let r: string[] = []; for (const n of ['论文', '背单词', '写第三章', '论文', '  ']) r = rememberNote(r, n);
  assert.deepEqual(r, ['论文', '写第三章', '背单词']); assert.deepEqual(offerNotes(r, ''), r); assert.deepEqual(offerNotes(r, '写'), ['写第三章']); assert.deepEqual(offerNotes(r, '论文'), []);
  for (let i = 0; i < 30; i++) r = rememberNote(r, `n${i}`); assert.equal(r.length, 12); assert.equal(offerNotes(r, '').length, 4);
});

test('the end says what was done, and a long note leaves the time in sight', () => {
  assert.equal(doneWords('写第三章', 1500), '「写第三章」做了 25 分钟'); assert.equal(doneWords('  ', 1500), '25 分钟到了'); assert.equal(doneWords('', 4500), '1 小时 15 分到了');
  assert.equal(doneWords('准备周五的汇报：第二版方案和上次会议里没说清楚的三个问题', 3000), '「准备周五的汇报：第二版方案和上…」做了 50 分钟'); assert.equal(doneWords('高数习题 7.2 到 7.4', 1500), '「高数习题 7.2 到 7.4」做了 25 分钟');
});

test('on the slip the thing and the time stand side by side', () => {
  assert.equal(slipWords('写论文第三章', 1500), '写论文第三章，25 分钟'); assert.equal(slipWords(' ', 720), '做了 12 分钟'); assert.equal(slipWords('准备周五的汇报：第二版方案和上次会议里没说清楚的问题', 3000), '准备周五的汇报：第二版方案和上次会…，50 分钟');
});

test('preferences are checked one by one', () => {
  assert.deepEqual(reviveChoices(undefined), CHOICES);
  const c = reviveChoices({ focusMin: 9999, breakMin: 'x', longMin: 20.4, every: 0, rests: true, countUp: 1, chime: .35, recent: ['a', 4, ' ', 'b'] });
  assert.deepEqual(c, { focusMin: 240, breakMin: 5, longMin: 20, every: 0, autoBreak: true, countUp: false, chime: .35, recent: ['a', 'b'] });
  assert.equal(reviveChoices({ autoBreak: true }).autoBreak, false, 'nobody had asked for it in the older versions');
});
