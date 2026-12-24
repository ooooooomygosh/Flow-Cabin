// Timers that keep their pace when the window is hidden.
type Ask = { id: number; ms: number; again: boolean } | { id: number };
const live = new Map<number, ReturnType<typeof setTimeout>>();
const port = self as unknown as { onmessage: (e: MessageEvent<Ask>) => void; postMessage(id: number): void };
port.onmessage = ({ data }) => {
  const old = live.get(data.id); if (old !== undefined) { clearTimeout(old); live.delete(data.id); }
  if (!('ms' in data)) return;
  const { id, ms, again } = data;
  live.set(id, again ? setInterval(() => port.postMessage(id), ms) : setTimeout(() => { live.delete(id); port.postMessage(id); }, ms));
};
export {};
