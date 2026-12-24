import { utilityProcess, type UtilityProcess } from 'electron';
import type { Failed, Runner } from './index.ts';
import type { ScanEvent } from './scan.ts';

/** Scans in a helper process that lives as long as there is work, plus a minute. */
export function processRunner(log: (m: string) => void): Runner {
  let child: UtilityProcess | null = null, idle: NodeJS.Timeout | undefined, active: { job: number; on: (e: ScanEvent | Failed) => void } | null = null;
  const done = () => { active = null; clearTimeout(idle); idle = setTimeout(() => { child?.kill(); child = null; }, 60_000); idle.unref(); };
  function ensure(): UtilityProcess {
    if (child) return child;
    const c = (child = utilityProcess.fork(__filename, ['--cabin-scan'], { serviceName: '心流小屋 曲库', stdio: 'pipe' }));
    c.stderr?.on('data', (d: Buffer) => log(`scanner: ${d.toString().slice(0, 500)}`));
    c.on('message', (e: ScanEvent | Failed) => { const a = active; if (!a || e.job !== a.job) return; if (e.type === 'end' || e.type === 'failed') done(); a.on(e); });
    c.on('exit', (code) => { if (child === c) child = null; const a = active; if (a && !child) { active = null; a.on({ type: 'failed', job: a.job, message: `the scanner ended (${code})` }); } });
    return c;
  }
  return (job, on) => {
    clearTimeout(idle); active = { job: job.job, on }; ensure().postMessage(job);
    return { stop() { if (active?.job === job.job) { child?.postMessage({ stop: true }); done(); } } };
  };
}
