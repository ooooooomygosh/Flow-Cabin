// One bundle, two jobs: the app, and the process that reads music files for it (started by library/runner.ts).
// Each is loaded only when it is the one that runs: the scanner has no windows, the app has no message port.
if (process.argv.includes('--cabin-scan')) void import('./library/worker.ts'); else void import('./shell/app.ts');
export {};
