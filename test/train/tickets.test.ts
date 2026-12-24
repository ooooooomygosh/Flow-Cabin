import test from 'node:test';
import assert from 'node:assert/strict';
import { LINES } from '../../src/rooms/train/lines.ts';
import { journey } from '../../src/rooms/train/journey.ts';
import { keep, nextNo, reviveRide, reviveTickets, ticketFor, totalMinutes, wheels, type Ticket } from '../../src/rooms/train/tickets.ts';

const T = 1_800_000_000_000, l = LINES[0], end = (seconds: number, note = ' 写第三章 ') => ({ startedAt: T, seconds, endedAt: T + seconds * 1000, note, no: 7 });

test('arriving gives a ticket to the destination', () => {
  const t = ticketFor(journey(l, 3000), end(3000))!; assert.deepEqual(t, { no: 7, from: T, till: T + 3e6, line: 'cape', to: '湖心', min: 50, note: '写第三章', early: false });
  assert.equal(ticketFor(journey(l, 5400), end(5400))!.to, '灯塔');
});
test('getting off early gives one to the last station passed, or none before the first', () => {
  const j = journey(l, 5400), t = ticketFor(j, end(3100))!; assert.equal(t.to, '湖心'); assert.equal(t.early, true); assert.equal(t.min, 52);
  assert.equal(ticketFor(j, end(l.at[1] * 60 - 5)), null); assert.equal(ticketFor(j, end(l.at[1] * 60))!.to, l.stops[1]);
});
test('staying on and riding without an end', () => {
  const j = journey(l, 1500), far = end(l.at[4] * 60 + 10); assert.equal(ticketFor(j, { ...far, on: true })!.to, l.stops[4]); assert.equal(ticketFor(j, far)!.to, l.stops[3], 'only stood at the platform'); assert.equal(ticketFor(j, { ...end(1500 + 60), on: true })!.to, l.stops[3]);
  const free = ticketFor(journey(l, null), end(3000))!; assert.equal(free.to, '湖心'); assert.equal(free.early, false);
});
test('kept newest first, numbered on, a second copy replaces the first', () => {
  const a = ticketFor(journey(l, 1500), end(1500))!, b: Ticket = { ...a, from: T + 9e6, till: T + 1e7, no: 8 }; let all = keep(keep([], a), b); assert.deepEqual(all.map((t) => t.no), [8, 7]); assert.equal(nextNo(all), 9); assert.equal(nextNo([]), 1); all = keep(all, { ...b, note: 'x' }); assert.equal(all.length, 2); assert.equal(all[0].note, 'x'); assert.equal(totalMinutes(all), 50);
});
test('damaged saves never break a start', () => {
  const good = ticketFor(journey(l, 1500), end(1500))!; for (const d of [null, undefined, 5, 'x', {}, { length: 3 }]) assert.deepEqual(reviveTickets(d), []);
  assert.deepEqual(reviveTickets([null, 3, {}, { ...good, min: 'x' }, { ...good, line: 'nowhere' }, { ...good, to: '' }, good]), [good]); assert.deepEqual(reviveTickets([{ ...good, note: 4, no: NaN, till: 0 }])[0], { ...good, note: '', no: 1 });
  assert.equal(reviveRide(null), null); assert.equal(reviveRide('x'), null); assert.deepEqual(reviveRide({ line: 'cape', sound: 'loud' }), { line: 'cape', sound: null }); assert.deepEqual(reviveRide({ line: 'ridge', sound: .3 }), { line: 'ridge', sound: .3 });
});
test('the wheels come into a silent room and leave it as it was', () => {
  assert.deepEqual(wheels(.3, {}, 0), { mine: .3, set: .3 }); assert.deepEqual(wheels(0, { train: .3 }, .3), { mine: 0, set: 0 }); // up at the start, gone at the end
  assert.deepEqual(wheels(.3, { rain: .5 }, 0), { mine: null }); assert.deepEqual(wheels(.3, { train: .8 }, 0), { mine: null }); assert.deepEqual(wheels(0, { train: .8 }, null), { mine: null }); // something else is on
  assert.deepEqual(wheels(0, { train: .5 }, .3), { mine: null }); assert.deepEqual(wheels(.3, {}, .3), { mine: null }); // the listener has moved it, or switched it off
  assert.deepEqual(wheels(0, { train: .3, rain: .4 }, .3), { mine: 0, set: 0 }); assert.deepEqual(wheels(.3, { train: .3 }, .3), { mine: .3 }); // rain added later stays, the wheels still leave
});
