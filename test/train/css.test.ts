import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const src = join(import.meta.dirname, '../../src'), sheets = readdirSync(src, { recursive: true }).map(String).filter((f) => f.endsWith('.css')).map((f) => ({ f, text: readFileSync(join(src, f), 'utf8') }));
test('the stub of the ticket has a width of its own', () => { const css = sheets.find((s) => s.f.endsWith('train.css'))!.text, w = /\.buy-stub\s*{[^}]*?width:\s*(\d+)px/.exec(css); assert.ok(w && +w[1] >= 60, 'width of .buy-stub'); });
test('no other sheet has registered a property the train uses', () => {
  const mine = sheets.find((s) => s.f.endsWith('train.css'))!; for (const { f, text } of sheets) if (f !== mine.f) for (const [, name] of text.matchAll(/@property\s+(--[\w-]+)/g)) assert.ok(!new RegExp(`${name}(?![\\w-])`).test(mine.text), `${name} of ${f}`);
});
