// What a person wrote in version 3: diary, letters, notes, tasks, tags. Version 4 has no page for most of it, so it is gathered in
// one text anybody can read. Pure: takes what was read, returns documents.
import { dayOf } from '../../src/days/model.ts';
import type { V3Data } from './convert.ts';

/** Pieces of text with the moment they belong to, 0 when there is none, under the heading they stand below. */
export type Written = Record<string, [at: number, text: string][]>;
/** One text per day. */
export type Diary = Record<string, string>;
export const HEADINGS = ['日记', '信', '随手记', '还没做完的事', '做完的事', '唱片上的标签和笔记'];

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? v as Obj : {});
const list = (v: unknown): Obj[] => (Array.isArray(v) ? v.map(obj) : []);
/** Lines stay as they were typed. */
const prose = (v: unknown): string => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '').trim() : '');
const line = (v: unknown): string => prose(v).replace(/\s+/g, ' ');
const time = (v: unknown): number => (Number.isFinite(Number(v)) && Number(v) > 1e12 ? Number(v) : 0);
const words = (v: unknown): string => (Array.isArray(v) ? v.map(line).filter(Boolean).join('、') : '');
const two = (n: number) => String(n).padStart(2, '0');
const when = (t: number) => { const d = new Date(t); return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日 ${two(d.getHours())}:${two(d.getMinutes())}`; };
const block = (...lines: string[]) => lines.filter(Boolean).join('\n');

/** The diary entries that were not deleted, oldest first. */
const entries = (data: V3Data) => list(data.journal).filter((e) => !e.deletedAt && !e.purgedAt).map((e) => ({ at: time(e.createdAt), body: prose(e.body), tags: words(e.tags) })).filter((e) => e.body).sort((a, b) => a.at - b.at);

export function writtenV3(data: V3Data, have: Written = {}): Written {
  const out: Written = {}, put = (heading: string, at: number, text: string) => { if (text) (out[heading] ??= []).push([at, text]); };
  for (const e of entries(data)) put('日记', e.at, block(e.at ? when(e.at) : '', e.body, e.tags && `标签：${e.tags}`));
  for (const l of list(data.letters)) {
    if (l.trashed || l.purgedAt) continue; const body = (Array.isArray(l.lines) ? l.lines : [l.lines]).map(prose).join('\n').trim(), at = time(l.at);
    if (body) put('信', at, block(`${at ? `${when(at)} ` : ''}${l.direction === 'out' ? '写给小屋的' : '小屋写来的'}`, line(l.subject), body));
  }
  for (const d of list(data.desk)) {
    put('随手记', 0, prose(d.notes));
    for (const t of list(d.tasks)) { const text = line(t.text); if (text) put(t.done ? '做完的事' : '还没做完的事', time(t.doneAt) || time(t.createdAt), block(`· ${text}`, ...list(t.subtasks).map((s) => { const x = line(s.text); return x && `  · ${x}${s.done && !t.done ? '（做完了）' : ''}`; }))); }
  }
  for (const i of list(data.items)) {
    const tags = words(i.tags), note = prose(i.notes); if (!line(i.title) || (!tags && !note)) continue;
    put('唱片上的标签和笔记', Date.parse(line(i.addedAt)) || 0, block(`《${line(i.title)}》${line(i.artist)}`, tags && `标签：${tags}`, note));
  }
  // The same text may come a second time: from the old folder, and from a backup file that is imported.
  const all: Written = {};
  for (const h of new Set([...HEADINGS, ...Object.keys(have)])) { const m = new Map([...(Array.isArray(have[h]) ? have[h] : []), ...(out[h] ?? [])].map((e) => [e[1], e] as const)); if (m.size) all[h] = [...m.values()].sort((a, b) => a[0] - b[0]); }
  return all;
}
/** Reads the saved document without trusting it: it may have come in with a backup. */
export const asText = (w: Written): string => `${Object.entries(w).map(([h, l]) => [h, (Array.isArray(l) ? l : []).filter((e) => typeof e?.[1] === 'string')] as const).filter(([, l]) => l.length).map(([h, l]) => `${h}\n${'—'.repeat(20)}\n\n${l.map(([, t]) => t).join(h.endsWith('的事') ? '\n' : '\n\n')}`).join('\n\n\n')}\n`;

/** Every entry goes to its day. Several on one day stand below each other, and none twice. */
export function diaryV3(data: V3Data, have: Diary = {}): Diary {
  const out: Diary = { ...have };
  for (const e of entries(data)) if (e.at) { const day = dayOf(e.at), was = out[day]; if (!was) out[day] = e.body; else if (!`\n\n${was}\n\n`.includes(`\n\n${e.body}\n\n`)) out[day] = `${was}\n\n${e.body}`; }
  return out;
}
