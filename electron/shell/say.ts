// What the shell itself has to tell the person. Each sentence waits until the room is up, and none covers the one before.
export interface Saying { text: string; /** A method of the shell, run when the word beside the sentence is pressed. */ action?: { label: string; call: string } }

/** `first`: how long after the start the page may still be busy with its own sentence. */
export function createSayer(send: (s: Saying) => void, first = 4500, gap = 7000) {
  const line: Saying[] = [], said = new Set<string>(); let up = false, timer: NodeJS.Timeout | undefined;
  const next = (ms: number) => { timer ??= setTimeout(() => { timer = undefined; const s = up && line.shift(); if (s) { send(s); next(gap); } }, ms); timer.unref?.(); };
  return {
    /** With `once`, a kind of trouble is told a single time however often it happens. */
    say(s: Saying, once?: string): void { if (once) { if (said.has(once)) return; said.add(once); } line.push(s); if (up) next(0); },
    /** The page is there. After a reload it is there again. */
    up(): void { up = true; clearTimeout(timer); timer = undefined; next(first); },
    down(): void { up = false; },
  };
}
export type Sayer = ReturnType<typeof createSayer>;

const FULL = /^(ENOSPC|EDQUOT)$/, SHUT = /^(EACCES|EPERM|EROFS)$/;
/** Trouble with the disk, which goes away by itself or by the person's hand. Not a reason to give anything up. */
export const diskTrouble = (e: unknown): boolean => { const c = String((e as { code?: unknown } | null)?.code ?? ''); return FULL.test(c) || SHUT.test(c); };
export const backupTrouble = (e: unknown): string => (FULL.test(String((e as { code?: unknown } | null)?.code ?? '')) ? '磁盘满了，备份和改动都存不下来，先腾出一点空间' : '备份没有存成，备份文件夹写不进去');
