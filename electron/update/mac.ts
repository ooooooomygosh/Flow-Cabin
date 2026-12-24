// Replacing the app on macOS. Squirrel.Mac wants an Apple Developer ID and this project signs with its own stable certificate,
// so the cabin does the same job itself, the way version 3 did: unpack, check who signed it, swap, open, and keep the old
// copy until the new one has shown its first picture.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { compareVersions, parseVersion } from './release.ts';

/** SHA-1 of the public signing certificate. Version 3 refuses anything else, and so do we. */
export const SIGNING_ROOT = 'df8fb879881e5465c5e323137be7aef259ebb787';

// Values arrive as arguments; nothing is put into the script's text.
export const INSTALL_SCRIPT = `#!/bin/sh
pid="$1"; app="$2"; staged="$3"; backup="$4"; opener="$5"; status="$6"; expected="$7"; plist="$8"
result() { printf '%s' "$1" > "$status"; }
i=0
while kill -0 "$pid" 2>/dev/null; do
  i=$((i + 1)); [ "$i" -gt 600 ] && { result wait-timeout; exit 1; }
  sleep 0.1
done
current=$("$plist" -extract CFBundleShortVersionString raw -o - "$app/Contents/Info.plist") || { result version-unavailable; exit 1; }
[ "$current" = "$expected" ] || { result disk-version-changed; exit 1; }
[ ! -e "$backup" ] || { result backup-exists; exit 1; }
mv "$app" "$backup" || { result backup-failed; exit 1; }
restore() {
  if ! rm -rf "$app" || [ -e "$app" ] || [ -L "$app" ]; then result rollback-failed; return 1; fi
  if mv "$backup" "$app"; then result rolled-back; else result rollback-failed; fi
}
if mv "$staged" "$app" 2>/dev/null || ditto "$staged" "$app" 2>/dev/null; then
  rm -rf "$staged"
else
  restore; "$opener" "$app"; exit 1
fi
result installed
if ! "$opener" "$app"; then restore; "$opener" "$app"; exit 1; fi
exit 0
`;

/** Ways the script ends with the old copy in its place. */
const FAILED = ['rolled-back', 'disk-version-changed', 'version-unavailable', 'backup-exists', 'backup-failed', 'spawn-failed', 'wait-timeout'];

export type Run = (file: string, args: string[]) => Promise<string>;
const runFile: Run = (file, args) => new Promise((ok, no) => execFile(file, args, { timeout: 180_000, maxBuffer: 1 << 20, encoding: 'utf8' }, (e, out, err) => (e ? no(e) : ok(out.trim() || err.trim()))));

export interface MacOptions { bundle: string; dir: string; version: string; pid?: number; run?: Run; start?: (args: string[]) => void; root?: string }
export function createMac(o: MacOptions) {
  const run = o.run ?? runFile, root = o.root ?? SIGNING_ROOT, receiptFile = path.join(o.dir, 'install-receipt.json'), statusFile = path.join(o.dir, 'install-status');
  const plist = (bundle: string, key: string) => run('/usr/bin/plutil', ['-extract', key, 'raw', '-o', '-', path.join(bundle, 'Contents', 'Info.plist')]);
  const start = o.start ?? ((args) => { const c = spawn('/bin/sh', args, { detached: true, stdio: 'ignore' }); c.on('error', () => fs.writeFileSync(statusFile, 'spawn-failed')); c.unref(); });
  /** Whole, and signed by us. Throws the sentence that says what is wrong. */
  async function genuine(app: string): Promise<void> {
    await run('/usr/bin/codesign', ['--verify', '--deep', '--strict', app]);
    const signer = /certificate root = H"([a-f0-9]{40})"/i.exec(await run('/usr/bin/codesign', ['--display', '--requirements', '-', app]))?.[1]?.toLowerCase();
    if (signer !== root) throw new Error('更新包的签名不是心流小屋的，已经停下，没有安装');
  }
  let handed = false;
  const installed = async () => { const v = await plist(o.bundle, 'CFBundleShortVersionString').catch(() => ''); return parseVersion(v) ? v : ''; };

  return {
    /** Empty when this copy can replace itself, otherwise the sentence that says why not. */
    blocked(): string {
      if (!o.bundle.endsWith('.app') || o.bundle.includes('/AppTranslocation/') || o.bundle.startsWith('/Volumes/')) return '先把心流小屋拖进「应用程序」，从那里打开，才能自己更新';
      try { fs.accessSync(path.dirname(o.bundle), fs.constants.W_OK); fs.accessSync(o.bundle, fs.constants.W_OK); return ''; } catch { return '没有权限替换「应用程序」里的小屋，要手动下载安装'; }
    },
    waiting: (): boolean => fs.existsSync(receiptFile),
    /** Unpacks the zip and makes sure it is this app, this version, signed by us. Returns the unpacked .app. */
    async stage(zip: string, version: string): Promise<string> {
      const dir = path.join(o.dir, `staged-${version}`); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
      try {
        await run('/usr/bin/ditto', ['-x', '-k', zip, dir]);
        const apps = fs.readdirSync(dir).filter((n) => n.endsWith('.app')); if (apps.length !== 1) throw new Error('更新包不完整');
        const app = path.join(dir, apps[0]);
        const [v, id, own, exe] = await Promise.all([plist(app, 'CFBundleShortVersionString'), plist(app, 'CFBundleIdentifier'), plist(o.bundle, 'CFBundleIdentifier'), plist(app, 'CFBundleExecutable')]);
        if (v !== version || !id || id !== own || !exe || /[\\/\x00-\x1f]|^\.\.?$/.test(exe)) throw new Error('更新包和这个应用对不上');
        const binary = path.join(app, 'Contents', 'MacOS', exe);
        if (!fs.lstatSync(binary).isFile() || !fs.realpathSync(binary).startsWith(fs.realpathSync(app) + path.sep)) throw new Error('更新包和这个应用对不上');
        fs.accessSync(binary, fs.constants.X_OK);
        await genuine(app); return app;
      } catch (e) { fs.rmSync(dir, { recursive: true, force: true }); throw e; }
    },
    /** Hands over to the script, which waits for this process to end. The caller quits. */
    async swap(app: string, version: string): Promise<boolean> {
      const now = await installed(), why = this.blocked(); if (why) throw new Error(why);
      // A copy the user installed by hand meanwhile always wins.
      if (!now || compareVersions(version, now) <= 0 || fs.existsSync(receiptFile)) return false;
      await genuine(app); // it may have lain there for days
      const script = path.join(o.dir, 'install.sh'), backup = path.join(path.dirname(o.bundle), `.${path.basename(o.bundle)}.previous-${crypto.randomBytes(12).toString('hex')}`);
      fs.writeFileSync(script, INSTALL_SCRIPT, { mode: 0o700 });
      fs.writeFileSync(receiptFile, JSON.stringify({ bundle: o.bundle, backup, version }), { mode: 0o600 }); fs.writeFileSync(statusFile, 'pending', { mode: 0o600 });
      start([script, String(o.pid ?? process.pid), o.bundle, app, backup, '/usr/bin/open', statusFile, now, '/usr/bin/plutil']);
      return (handed = true);
    },
    /**
     * Called once the page has drawn. Version 3 leaves the same receipt when it installs us. Whatever its status says: when the copy
     * in its place is this one, whole and signed, the update is over, one way or the other. Only a receipt that still guards the one
     * good copy is kept, since it blocks every later update.
     */
    async confirm(): Promise<{ done: boolean; warning?: string }> {
      const read = (file: string) => { try { return fs.readFileSync(file, 'utf8').trim(); } catch { return ''; } };
      if (!fs.existsSync(receiptFile)) return { done: false };
      let receipt: { bundle?: string; backup?: string; version?: string } = {}; try { receipt = JSON.parse(read(receiptFile)) as typeof receipt ?? {}; } catch { /* cut short */ }
      const status = read(statusFile), bundle = String(receipt.bundle ?? ''), backup = String(receipt.backup ?? ''), prefix = `.${path.basename(bundle)}.previous-`, name = path.basename(backup), wanted = parseVersion(receipt.version ?? '') ? receipt.version! : '';
      /** Exactly what swap() made. Nothing else is ever deleted. */
      const old = bundle.endsWith('.app') && path.dirname(backup) === path.dirname(bundle) && name.startsWith(prefix) && /^[a-f0-9]{24}$/.test(name.slice(prefix.length)) && fs.existsSync(backup) ? backup : '';
      if (handed && status === 'pending') return { done: false }; // the script is waiting for this very process
      const over = o.version === await installed() && await genuine(o.bundle).then(() => true, () => false);
      if (!over && old && !FAILED.includes(status)) return { done: false, warning: '上次更新还没有确认完成，旧版本的备份还留着' };
      if (over && old) await fs.promises.rm(old, { recursive: true, force: true });
      for (const f of [receiptFile, statusFile]) fs.rmSync(f, { force: true });
      for (const n of fs.readdirSync(o.dir)) if (/^staged-|\.zip(\.part)?$|^install\.sh$/.test(n)) await fs.promises.rm(path.join(o.dir, n), { recursive: true, force: true });
      if (wanted === o.version && over) return { done: true };
      return { done: false, ...((!wanted || compareVersions(o.version, wanted) < 0) && { warning: '上次更新没有装上，现在还是原来的版本' }) };
    },
  };
}
