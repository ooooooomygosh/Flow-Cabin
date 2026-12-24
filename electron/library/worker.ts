// The scanner's own process: parsing ten thousand files must not hold up the window.
import { runScan, type ScanJob } from './scan.ts';

let current = 0;
process.parentPort.on('message', ({ data }: { data: ScanJob | { stop: true } }) => {
  if ('stop' in data) { current = 0; return; }
  const id = (current = data.job), post = (e: unknown) => { if (current === id) process.parentPort.postMessage(e); };
  runScan(data, post, () => current !== id).catch((e: Error) => post({ type: 'failed', job: id, message: e.message }));
});
