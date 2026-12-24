// Builds sounds away from the page, a layer at a time.
import { build, type Recipe } from './recipes.ts';

export interface Order { job: number; id: Recipe; layer: number; seed: number }
export interface Delivery { job: number; data?: [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] }
const port = self as unknown as { onmessage: (e: MessageEvent<Order>) => void; postMessage(d: Delivery, t?: Transferable[]): void };
port.onmessage = ({ data: o }) => {
  try { const s = build(o.id, o.layer, o.seed); port.postMessage({ job: o.job, data: s }, [s[0].buffer, s[1].buffer]); } catch { port.postMessage({ job: o.job }); }
};
