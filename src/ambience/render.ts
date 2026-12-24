// Buffers for every sound: a recording from public/sounds when there is one, otherwise built in code.
import { seamless } from './dsp.ts';
import { RATE, build, layerCount, type Recipe } from './recipes.ts';
import type { Delivery, Order } from './render.worker.ts';

let worker: Worker | null = null, serial = 0, idle: ReturnType<typeof setTimeout> | undefined;
const jobs = new Map<number, { order: Order; done: (d: Delivery) => void }>();
function hire(): Worker | null {
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./render.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<Delivery>) => { const j = jobs.get(e.data.job); jobs.delete(e.data.job); j?.done(e.data); if (!jobs.size) { clearTimeout(idle); idle = setTimeout(() => { if (!jobs.size) { worker?.terminate(); worker = null; } }, 20_000); } };
    worker.onerror = () => { worker = null; for (const [n, j] of [...jobs]) { jobs.delete(n); j.done({ job: n }); } };
  } catch { worker = null; }
  return worker;
}
async function make(id: Recipe, layer: number): Promise<AudioBuffer> {
  const order: Order = { job: ++serial, id, layer, seed: Math.floor(Math.random() * 2 ** 31) }, w = hire();
  const got = w ? await new Promise<Delivery>((done) => { jobs.set(order.job, { order, done }); w.postMessage(order); }) : { job: 0 };
  return toBuffer(got.data ?? build(id, layer, order.seed), RATE); // without a worker the page does it itself
}
export function toBuffer(data: Float32Array<ArrayBuffer>[], rate: number): AudioBuffer {
  const b = new AudioBuffer({ length: data[0].length, numberOfChannels: data.length, sampleRate: rate }); data.forEach((c, i) => b.copyToChannel(c, i)); return b;
}
export const buildNow = (id: Recipe): AudioBuffer => toBuffer(build(id, 0, Math.floor(Math.random() * 2 ** 31)), RATE);

interface Entry { file: string; gain: number }
let index: Promise<Record<string, Entry>> | null = null;
/** public/sounds/index.json: { id: { file, gain } }. Missing or broken means no recordings. */
export function readIndex(value: unknown): Record<string, Entry> {
  const out: Record<string, Entry> = {}; if (!value || typeof value !== 'object') return out;
  for (const [k, v] of Object.entries(value)) { const e = v as Partial<Entry> | null; if (e && typeof e.file === 'string' && e.file && !e.file.includes('..')) out[k] = { file: e.file, gain: typeof e.gain === 'number' && e.gain >= 0 && e.gain <= 8 ? e.gain : 1 }; }
  return out;
}
const base = () => new URL('sounds/', document.baseURI);
const recordings = () => (index ??= fetch(new URL('index.json', base())).then(async (r) => readIndex(r.ok ? await r.json() : null)).catch(() => readIndex(null)));

export interface Sample { buffer: AudioBuffer; gain: number }
async function recorded(id: string, loop: boolean): Promise<Sample | null> {
  const e = (await recordings())[id]; if (!e) return null;
  try {
    const r = await fetch(new URL(e.file, base())); if (!r.ok) return null;
    const b = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(await r.arrayBuffer()); // two and a half minutes at the card's rate would be 58 MB
    if (b.duration < 0.05) return null;
    if (!loop) return { buffer: b, gain: e.gain };
    // Files end where the microphone was switched off. Folding the end over the start removes the seam.
    const ch = Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, i) => b.getChannelData(i)) as Float32Array<ArrayBuffer>[];
    return { buffer: toBuffer(seamless(ch, Math.min(5, b.duration / 4) * b.sampleRate), b.sampleRate), gain: e.gain };
  } catch { return null; }
}
/** The loops of a sound, in the order they become ready. `recording` tells the mixer not to apply the built-in level. */
export async function loops(id: Recipe, each: (s: Sample, recording: boolean) => void): Promise<void> {
  const r = await recorded(id, true); if (r) { each(r, true); return; }
  await Promise.all(Array.from({ length: layerCount(id) }, (_, i) => make(id, i).then((buffer) => each({ buffer, gain: 1 }, false))));
}
export async function oneShot(id: Recipe): Promise<Sample> { return (await recorded(id, false)) ?? { buffer: await make(id, 0), gain: 1 }; }
