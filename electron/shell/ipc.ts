// The one door between the page and the machine. Values travel as JSON text: a library of forty thousand songs crosses in one piece.
import { ipcMain, type IpcMainEvent, type IpcMainInvokeEvent, type WebContents, type WebFrameMain } from 'electron';
import type { Small } from '../../src/float/shape.ts';

export interface Caller { contents: WebContents; mini: boolean; /** The player or the words, when one of these asks. */ float?: Small }
export type Method = (caller: Caller, ...args: never[]) => unknown;
export type Reply = { ok: true; value: string | undefined } | { ok: false; code: string; message: string };
/** Wraps a value that is JSON already. */
export class Json { text: string; constructor(text: string) { this.text = text; } }

export function serveIpc(o: { trusted(contents: WebContents, frame: WebFrameMain | null): Caller | null; methods: Record<string, Method>; saveSync(key: string, text: string): void; log(m: string): void }): void {
  const caller = (e: IpcMainEvent | IpcMainInvokeEvent) => { const c = o.trusted(e.sender, e.senderFrame); if (!c) o.log(`refused a message from ${e.senderFrame?.url ?? 'a closed frame'}`); return c; };
  const find = (name: unknown) => (typeof name === 'string' && Object.hasOwn(o.methods, name) ? o.methods[name] as (c: Caller, ...a: unknown[]) => unknown : null);
  const args = (text: unknown): unknown[] => { const v = JSON.parse(String(text)) as unknown; if (!Array.isArray(v)) throw new TypeError('arguments'); return v; };

  ipcMain.handle('cabin:call', async (e, name: unknown, text: unknown): Promise<Reply> => {
    const c = caller(e), fn = find(name); if (!c || !fn) return { ok: false, code: 'unknown', message: 'refused' };
    try { const v = await fn(c, ...args(text)); return { ok: true, value: v instanceof Json ? v.text : JSON.stringify(v) }; }
    catch (err) { const x = err as { code?: unknown; message?: unknown }; if (typeof x?.code !== 'string') o.log(`${String(name)}: ${(err as Error)?.stack ?? err}`); return { ok: false, code: typeof x?.code === 'string' ? x.code : 'unknown', message: String(x?.message ?? err) }; }
  });
  ipcMain.on('cabin:send', (e, name: unknown, text: unknown) => { const c = caller(e), fn = find(name); if (c && fn) try { void Promise.resolve(fn(c, ...args(text))).catch((err: Error) => o.log(`${String(name)}: ${err.message}`)); } catch (err) { o.log(`${String(name)}: ${(err as Error).message}`); } });
  // While a page is going away an answer would come too late, so the last saves are synchronous.
  ipcMain.on('cabin:save', (e, key: unknown, text: unknown) => { e.returnValue = false; if (!caller(e)) return; try { o.saveSync(String(key), String(text)); e.returnValue = true; } catch (err) { o.log(`save ${String(key)}: ${(err as Error).message}`); } });
}
