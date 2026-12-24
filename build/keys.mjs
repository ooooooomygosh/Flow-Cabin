// Compiles the helper that counts key presses on a Mac (electron/native/keys.c), for both kinds of processor. Part of `npm run build`.
// Elsewhere there is nothing to do: on Windows PowerShell compiles keys.cs when it is needed. electron-builder signs it with the app.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..'), from = path.join(root, 'electron/native/keys.c'), to = path.join(root, 'dist-electron/native/keys');
/** Asked first, because without the tools /usr/bin/clang does not fail: it opens a window that offers to install them. */
const tools = () => { try { execFileSync('/usr/bin/xcode-select', ['-p'], { stdio: 'ignore' }); return true; } catch { return false; } };
const time = (file) => fs.statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? 0;

if (process.platform === 'darwin' && time(to) <= time(from)) {
  if (!tools()) console.log('no compiler here: the animals count keys with the slower script (electron/shell/keys.ts)');
  else {
    fs.mkdirSync(path.dirname(to), { recursive: true });
    // Beside it first and then in its place: a cabin that runs from this folder may be using the old one.
    execFileSync('/usr/bin/clang', ['-Os', '-Wall', '-Wextra', '-Werror', '-arch', 'arm64', '-arch', 'x86_64', '-mmacosx-version-min=13.0', '-framework', 'ApplicationServices', '-o', `${to}.new`, from], { stdio: 'inherit' });
    fs.renameSync(`${to}.new`, to);
  }
}
