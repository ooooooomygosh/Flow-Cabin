// What the shell itself remembers: window places and what has been done once. Not part of the user's documents.
import fs from 'node:fs';
import type { Rect } from './bounds.ts';
import type { V3Names } from '../v3/convert.ts';
import { writeWhole } from '../store/files.ts';

export interface ShellState {
  main?: Rect; maximized?: boolean; mini?: Rect; miniOpen?: boolean;
  /** The player and the words on the desktop (src/float). */
  player?: Rect; playerOpen?: boolean; words?: Rect; wordsOpen?: boolean;
  /** The version that ran last, to notice an upgrade. */
  version?: string;
  /** Version 3 was read: its files, its page storage, which gets three tries, and what was written there. */
  v3?: { files?: boolean; page?: boolean; text?: boolean; tries?: number };
  /** Now a document of its own, `v3-names`. */
  names?: Record<string, V3Names>;
}
export function createState(file: string) {
  let s: ShellState = {}, timer: NodeJS.Timeout | undefined;
  try { const v = JSON.parse(fs.readFileSync(file, 'utf8')) as unknown; if (v && typeof v === 'object') s = v as ShellState; } catch { /* first start */ }
  const write = () => { clearTimeout(timer); timer = undefined; try { writeWhole(file, JSON.stringify(s)); } catch { /* A lost window position is not worth a message. */ } };
  return { get: () => s, set(p: Partial<ShellState>) { s = { ...s, ...p }; timer ??= setTimeout(write, 500); }, flush() { if (timer) write(); }, write };
}
export type State = ReturnType<typeof createState>;
