// A short local log for troubles that nobody sees. Never sent anywhere.
import fs from 'node:fs';
import path from 'node:path';

export function createLog(file: string, echo = false): (m: string) => void {
  return (m) => {
    const line = `${new Date().toISOString()} ${m.replace(/([?&](?:vkey|token|key|sig|guid|uin)=)[^&\s]+/gi, '$1…')}\n`; if (echo) process.stderr.write(line);
    try { fs.mkdirSync(path.dirname(file), { recursive: true }); if ((fs.statSync(file, { throwIfNoEntry: false })?.size ?? 0) > 512 * 1024) fs.renameSync(file, `${file}.old`); fs.appendFileSync(file, line); } catch { /* a log must never be the trouble */ }
  };
}
