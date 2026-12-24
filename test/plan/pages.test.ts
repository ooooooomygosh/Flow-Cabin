import test from 'node:test';
import assert from 'node:assert/strict';
import { crowded } from '../../src/rooms/plan/pages.ts';

test('eight lines fit on the sheet', () => { assert.equal(crowded(Array(8).fill(52), []), false); assert.equal(crowded(Array(9).fill(52), []), true); });
test('what is put away still counts, so that nothing goes to and fro', () => { assert.equal(crowded(Array(7).fill(52), [undefined]), false); assert.equal(crowded(Array(7).fill(52), [undefined, undefined]), true); assert.equal(crowded(Array(7).fill(52), [82]), true); });
