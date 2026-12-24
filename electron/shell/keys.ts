// The animals type along when somebody types anywhere on the computer. A small helper beside this process says how many keys and
// left clicks there were since it last spoke, and that is all anybody here ever learns: not which key, not in which program.
// It needs no permission and nothing is kept. Where no helper works, the animals simply do not type.
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Presses } from '../../src/shared/types.ts';

/** Milliseconds between two looks at the counters, by how long nothing has been pressed. The same numbers stand in native/keys.c and keys.cs. */
export const pace = (calm: number, quick = 14): number => (calm < 10_000 ? quick : 60);
/** How long to wait before a helper that has died is started again, by how often that has happened. null: never again. */
export const again = (deaths: number): number | null => (deaths < 5 ? 1000 * 2 ** deaths : null);

/** Reads what a helper says, which arrives cut anywhere: "ready" once it counts, then "k 3" for keys and "c 1" for clicks. */
export function createReader(on: { ready(): void; presses(p: Presses): void }): (text: string) => void {
  let rest = '';
  return (text) => {
    const lines = (rest + text).split('\n'), p: Presses = { keys: 0, clicks: 0 }; rest = lines.pop()!.slice(-80);
    for (const l of lines) {
      const line = l.replace(/[^ -~]/g, ''), m = /^([kc]) (\d{1,3})$/.exec(line); // Windows ends its lines with one character more
      if (m) p[m[1] === 'k' ? 'keys' : 'clicks'] += Number(m[2]); else if (line === 'ready') on.ready();
    }
    if (p.keys || p.clicks) on.presses(p);
  };
}

/** The first press goes out at once, so that the paw falls without delay. What follows within `gap` goes together. */
export function createBatch(send: (p: Presses) => void, gap = 16) {
  let keys = 0, clicks = 0, timer: NodeJS.Timeout | undefined;
  const flush = () => { timer = undefined; if (!keys && !clicks) return; const p = { keys, clicks }; keys = clicks = 0; timer = setTimeout(flush, gap); send(p); };
  return { add(p: Presses): void { keys += p.keys; clicks += p.clicks; if (!timer) flush(); }, drop(): void { clearTimeout(timer); timer = undefined; keys = clicks = 0; } };
}

export interface Helper { name: string; file: string; args: string[]; /** It ends when this closes. PowerShell would wait for it to close before it begins. */ stdin: 'pipe' | 'ignore' }

/** For a Mac on which the compiled one is missing or may not run: the same loop in the system's own scripting, which costs about ten times as much. */
const SCRIPT = `ObjC.import('Foundation'); ObjC.import('ApplicationServices');
ObjC.bindFunction('getppid', ['int', []]); ObjC.bindFunction('usleep', ['int', ['uint32']]);
const out = $.NSFileHandle.fileHandleWithStandardOutput, say = (s) => out.writeData($(s + '\\n').dataUsingEncoding(4)), count = (t) => $.CGEventSourceCounterForEventType(0, t), since = (n) => (n > 0 && n < 200 ? n : 0);
const pace = ${pace.toString()}, parent = $.getppid(); let k = count(10), c = count(1), last = Date.now(); say('ready');
for (let n = 1; n % 32 || $.getppid() === parent; n++) {
  $.usleep(pace(Date.now() - last, 20) * 1000); const a = count(10), b = count(1); if (a === k && b === c) continue;
  if (since(a - k)) say('k ' + (a - k)); if (since(b - c)) say('c ' + (b - c)); k = a; c = b; last = Date.now();
}`;

/**
 * A program that came with a download and that nobody has let in would make macOS ask the person, for the sake of a paw. The script asks nobody.
 * Whoever lets the app in lets in every program inside it: the mark of the download stays on each of them and gets this bit.
 */
const fresh = (file: string) => new Promise<boolean>((ok) => { execFile('/usr/bin/xattr', ['-p', 'com.apple.quarantine', file], { timeout: 3000 }, (e, mark) => ok(!e && !(parseInt(mark, 16) & 0x40))); });

/** What can count on this computer, the best first. `native` holds the compiled helper, or its source on Windows. */
export async function helpers(o: { platform: NodeJS.Platform; native: string; parent: number; fresh?: (file: string) => Promise<boolean> }): Promise<Helper[]> {
  const has = (file: string) => fs.existsSync(file) && file, quote = (s: string) => `'${s.replace(/['‘’‚‛]/g, '$&$&')}'`;
  if (o.platform === 'darwin') {
    const file = has(path.join(o.native, 'keys')), script: Helper = { name: 'script', file: '/usr/bin/osascript', args: ['-l', 'JavaScript', '-e', SCRIPT], stdin: 'ignore' };
    return file && !(await (o.fresh ?? fresh)(file)) ? [{ name: 'native', file, args: [], stdin: 'pipe' }, script] : [script];
  }
  const source = o.platform === 'win32' && has(path.join(o.native, 'keys.cs')); if (!source) return [];
  const shell = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  return [{ name: 'powershell', file: shell, stdin: 'ignore', args: ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', `$ErrorActionPreference = 'Stop'; Add-Type -ReferencedAssemblies System.Windows.Forms -TypeDefinition ([IO.File]::ReadAllText(${quote(source)})); [CabinKeys]::Run(${o.parent})`] }];
}

export interface KeysOptions { helpers(): Promise<Helper[]>; send(p: Presses): void; log(m: string): void; again?: typeof again; /** Until this many milliseconds a helper has to say that it is ready. */ patience?: number }

/** Keeps one helper running for as long as it is wanted. */
export function createKeys(o: KeysOptions) {
  let wanted = false, child: ChildProcess | undefined, list: Helper[] | undefined, counting = '', deaths = 0, timer: NodeJS.Timeout | undefined;
  const batch = createBatch(o.send);

  function stop(): void {
    const c = child; child = undefined; counting = ''; clearTimeout(timer); batch.drop();
    if (c) { c.stdin?.end(); c.kill(); }
  }
  async function start(): Promise<void> {
    try { list ??= await o.helpers(); } catch (e) { o.log(`keys: ${(e as Error).message}`); list = []; }
    const h = list[0]; if (!h || !wanted || child) return;
    const c = (child = spawn(h.file, h.args, { stdio: [h.stdin, 'pipe', 'ignore'], windowsHide: true })), t = Date.now(), mine = () => child === c;
    /** One that never got ready does not work here, and the next one gets its turn. One that did is started again after a while. */
    const gone = (why: string) => {
      if (!mine()) return; const worked = !!counting, wait = worked ? (o.again ?? again)(deaths = Date.now() - t > 60_000 ? 0 : deaths + 1) : 0; stop();
      o.log(`keys: ${h.name} ${why}`); if (!worked) list = list!.slice(1); else if (wait === null) list = [];
      if (list!.length) timer = setTimeout(() => void start(), wait ?? 0);
    };
    const read = createReader({ ready() { counting = h.name; clearTimeout(timer); }, presses: batch.add });
    c.stdin?.on('error', () => { /* it has gone, which is heard below */ });
    c.stdout!.setEncoding('latin1').on('data', (s: string) => { if (mine()) read(s); });
    c.on('error', (e) => gone(e.message)); c.on('exit', (code, signal) => gone(`ended (${signal ?? code})`));
    timer = setTimeout(() => gone('never got ready'), o.patience ?? 20_000);
  }
  return {
    want(on: boolean): void { if (on === wanted) return; wanted = on; if (on) void start(); else stop(); },
    /** The name of the helper that counts now, or nothing. */
    counting: () => counting,
  };
}
export type Keys = ReturnType<typeof createKeys>;
