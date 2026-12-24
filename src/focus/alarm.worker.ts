// A hidden page may run its timers only once a minute. A worker's timers are not held back, so the chime is on time.
export {};
let timer: ReturnType<typeof setTimeout> | undefined;
onmessage = (e: MessageEvent<number | null>) => { clearTimeout(timer); if (e.data != null) timer = setTimeout(() => postMessage(0), e.data); };
