// Sources and faders of the room. The store says how it should sound, `apply` makes it so.
import { audio, hold, letGo, output } from './context.ts';
import { Fader } from './fader.ts';
import { fromLevel, masterGain } from './levels.ts';
import { OPEN } from './recipes.ts';
import { buildNow, loops, oneShot, type Sample } from './render.ts';
import type { AmbienceState, EffectId, SoundId } from './index.ts';

const KEEP = 180_000;
/** Recordings are filed at about -28 LUFS. Seven decibels more at full level puts them where the built sounds are, so a missing file changes the rain, not its loudness. */
const REACH = 10 ** (7 / 20);
interface Channel { gain: Fader; samples: { s: Sample; open: number }[]; sources: AudioBufferSourceNode[]; level: number; loading: boolean; stop?: ReturnType<typeof setTimeout>; drop?: ReturnType<typeof setTimeout> }
const channels = new Map<SoundId, Channel>();
let bus: Fader | null = null, fx: GainNode | null = null, pane: BiquadFilterNode | null = null, open = 18_000;
/** These come from beyond the window and lose their brightness on the way in. */
const BEYOND: readonly SoundId[] = ['rain', 'storm', 'wind'];
const sounding = () => [...channels.values()].some((c) => c.sources.length > 0 || c.loading);

function desk(s: Pick<AmbienceState, 'master' | 'muted'>): AudioNode {
  if (!bus) { bus = new Fader(audio(), s.muted ? 0 : masterGain(s.master)); bus.node.connect(output()); }
  return bus.node;
}
function beyond(s: Pick<AmbienceState, 'master' | 'muted'>): AudioNode { if (!pane) { pane = new BiquadFilterNode(audio(), { type: 'lowpass', frequency: open, Q: .4 }); pane.connect(desk(s)); } return pane; }
/** Another window, or none. */
export function through(hz: number, seconds: number): void { if (hz === open) return; open = hz; if (!pane) return; const f = pane.frequency, t = audio().currentTime; f.cancelAndHoldAtTime(t); f.setTargetAtTime(hz, t, seconds / 3); }
function begin(c: Channel, from: { s: Sample; open: number }, fade: number): void {
  const ctx = audio(), src = new AudioBufferSourceNode(ctx, { buffer: from.s.buffer, loop: true }), g = new GainNode(ctx, { gain: 0 });
  g.gain.setValueAtTime(0, ctx.currentTime); g.gain.linearRampToValueAtTime(from.s.gain * from.open, ctx.currentTime + Math.min(fade, 1)); // layers arrive one after another: each eases in
  src.connect(g).connect(c.gain.node); src.start(0, Math.random() * from.s.buffer.duration); src.onended = () => g.disconnect(); c.sources.push(src);
}
function halt(c: Channel): void { for (const s of c.sources) { s.stop(); s.disconnect(); } c.sources = []; }

/** `fade`: seconds from what sounds now to what should sound. */
export function apply(s: AmbienceState, prev: AmbienceState | null, fade = .6): void {
  if (!prev || s.master !== prev.master || s.muted !== prev.muted) bus?.to(s.muted ? 0 : masterGain(s.master), 0.25);
  const silent = s.muted || s.master <= 0;
  const ids = new Set([...channels.keys(), ...(Object.keys(s.levels) as SoundId[])]);
  for (const id of ids) if (id in OPEN) level(s, id, silent ? 0 : s.levels[id] ?? 0, fade);
  if (sounding()) hold('room'); else letGo('room');
}
function level(s: AmbienceState, id: SoundId, v: number, fade: number): void {
  let c = channels.get(id); const want = fromLevel(v);
  if (!c) { if (!want) return; const g = new Fader(audio(), 0); g.node.connect(BEYOND.includes(id) ? beyond(s) : desk(s)); c = { gain: g, samples: [], sources: [], level: 0, loading: false }; channels.set(id, c); }
  if (c.level === want) return; c.level = want;
  clearTimeout(c.stop); clearTimeout(c.drop);
  const ch = c;
  if (want) {
    if (!ch.samples.length && !ch.loading) {
      ch.loading = true;
      void loops(id, (sample, recording) => { const part = { s: sample, open: recording ? REACH : 10 ** (OPEN[id] / 20) }; ch.samples.push(part); if (ch.level > 0) begin(ch, part, fade); }).catch(() => {}).finally(() => { ch.loading = false; if (!ch.level) rest(ch, id, fade); });
    } else if (!ch.sources.length && !ch.loading) for (const p of ch.samples) begin(ch, p, fade);
    ch.gain.to(want, fade);
  } else { ch.gain.to(0, fade); rest(ch, id, fade); }
}
/** Silent for a moment: stop the sources. Silent for a few minutes: give the memory back. */
function rest(c: Channel, id: SoundId, fade: number): void {
  c.stop = setTimeout(() => { if (c.level) return; halt(c); if (!sounding()) letGo('room'); }, fade * 1000 + 80);
  c.drop = setTimeout(() => { if (c.level || c.loading) return; c.gain.node.disconnect(); if (channels.get(id) === c) channels.delete(id); }, KEEP);
}

const shots = new Map<EffectId, Sample>(), asked = new Set<EffectId>(); let playing = 0;
/** Build the small sounds before they are needed, so a click answers at once. */
export function prepare(ids: readonly EffectId[]): void { for (const id of ids) if (!asked.has(id)) { asked.add(id); void oneShot(id).then((s) => shots.set(id, s), () => asked.delete(id)); } }
export function fire(id: EffectId, gain: number): void {
  if (!(gain > 0)) return;
  // A sound asked for before the first touch would come out later, all at once.
  if (!navigator.userActivation?.hasBeenActive && audio().state !== 'running') return;
  hold('effect');
  const ctx = audio(); if (!fx) { fx = new GainNode(ctx); fx.connect(output()); }
  let s = shots.get(id); if (!s) { s = { buffer: buildNow(id), gain: 1 }; if (!asked.has(id)) prepare([id]); }
  const steady = id === 'chime' || id === 'purr', src = new AudioBufferSourceNode(ctx, { buffer: s.buffer, playbackRate: steady ? 1 : 0.97 + Math.random() * 0.06 }), g = new GainNode(ctx, { gain: s.gain * gain * (steady ? 1 : 0.88 + Math.random() * 0.2) });
  src.connect(g).connect(fx); playing++;
  src.onended = () => { g.disconnect(); if (--playing === 0) letGo('effect'); };
  src.start();
}
/** Thunder is long, so it is made ahead. The first one of a storm may be missed: nobody waits for it. */
export function rumble(power: number, master: number): void {
  const s = shots.get('thunder'); if (!s) { prepare(['thunder']); return; } if (!(power > 0 && master > 0) || audio().state !== 'running') return; hold('effect');
  const ctx = audio(), src = new AudioBufferSourceNode(ctx, { buffer: s.buffer, playbackRate: .86 + .22 * power + Math.random() * .06 }), g = new GainNode(ctx, { gain: s.gain * power * .9 });
  src.connect(g).connect(beyond({ master, muted: false })); playing++; src.onended = () => { g.disconnect(); if (--playing === 0) letGo('effect'); }; src.start();
}
