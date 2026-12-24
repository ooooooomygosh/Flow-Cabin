// Files that are complete or not there at all. Used for everything that must survive a power cut or a full disk.
import fs from 'node:fs';
import path from 'node:path';

export const codeOf = (e: unknown): string => String((e as NodeJS.ErrnoException | null)?.code ?? '');
/** Virus scanners and sync programs hold a file for a moment, mostly on Windows. */
const held = (e: unknown) => /^(EPERM|EACCES|EBUSY)$/.test(codeOf(e));
function patient<T>(work: () => T): T {
  for (let i = 0; ; i++) try { return work(); } catch (e) { if (i > 5 || !held(e)) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 15 * (i + 1)); }
}
export const rename = (from: string, to: string): void => patient(() => fs.renameSync(from, to));
/** The same where nobody has to wait for it, so it can be patient for about two seconds. */
export async function renameSoon(from: string, to: string): Promise<void> {
  for (let i = 0; ; i++) try { return await fs.promises.rename(from, to); } catch (e) { if (i > 11 || !held(e)) throw e; await new Promise((r) => setTimeout(r, 25 * (i + 1))); }
}
/** undefined when there is no such file. Any other trouble is thrown: the file may be fine a second later. */
export function readText(file: string): string | undefined { try { return patient(() => fs.readFileSync(file, 'utf8')); } catch (e) { if (codeOf(e) === 'ENOENT') return undefined; throw e; } }
export function discard(file: string): void { try { fs.rmSync(file, { force: true }); } catch { /* swept at the next start */ } }

/** Writes to a file of its own that still has to get its name. When that fails, nothing of it stays. */
export function writeBeside(tmp: string, data: string | Buffer): void {
  try { fs.mkdirSync(path.dirname(tmp), { recursive: true }); const h = fs.openSync(tmp, 'w'); try { fs.writeFileSync(h, data); fs.fsyncSync(h); } finally { fs.closeSync(h); } } catch (e) { discard(tmp); throw e; }
}
export function writeWhole(file: string, data: string | Buffer): void { const tmp = `${file}.tmp`; writeBeside(tmp, data); try { rename(tmp, file); } catch (e) { discard(tmp); throw e; } }
/** What an earlier run left half written. Only for the start, when nothing is on its way yet. */
export function sweep(dir: string): void { let names: string[] = []; try { names = fs.readdirSync(dir); } catch { /* not there yet */ } for (const n of names) if (n.endsWith('.tmp')) discard(path.join(dir, n)); }
