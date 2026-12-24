// The painted stage: one scene of layered pictures that breathes, blinks, changes its light and carries the user's own things.
import { ART } from './art.ts';
import type { Box, Light, LoopArt, Plate, Quad, SceneArt, SceneId, Spot, StyleId } from './types.ts';
import { grid, program, refill, texture, unproject, type GL, type Prog } from './gl.ts';
import * as S from './shaders.ts';
import { createLife } from './life.ts';
import { ALIVE, STROKE, flame, hum, inLight, stroked } from './alive.ts';
import { FLASH, flash } from '../outside/thunder.ts';
import { createPuppet, hasLight, tools, type Puppet, type Tools } from './puppet/puppet.ts';
import { LAMPS, OPEN, pale, tones, wash, type Sky } from './outside.ts';
import type { RigArt } from './puppet/rig.ts';

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x)), ease = (x: number) => x * x * (3 - 2 * x);

type Pics = Map<string, WebGLTexture>; // "room", "body", "head", "head.half" …
interface Set { room: WebGLTexture; pics: Pics; bytes: number; /** Something painted into it has been taken out (`mend`). */ mended?: boolean }
/** One scene in one style, as far as it is loaded. */
interface Scene { id: SceneId; style: StyleId; art: SceneArt; base: string; mask: WebGLTexture; /** The mask of the season that is being drawn. */ pane: WebGLTexture; hold: WebGLTexture; zone: WebGLTexture; maps: Pics; /** What sways in it, cut out, on the way or there (in `maps`). */ cuts: Map<string, Promise<void>>; loops: Pics; sets: Map<string, Set | Promise<Set>>; from: Plate; to: Plate; /** How far everything has gone from the one light to the other. On a grey day the room stands at the second, with its lamps on or in a grey light of its own, and the world outside at the first. */ mix: number; out: number; turns: boolean; /** Painted under snow, and how far the season has changed to the other, 0…1. */ white: boolean; year: number; life: ReturnType<typeof createLife>; cat: ReturnType<typeof createLife>; /** Drawn as parts that move by themselves. */ her: Puppet | null; /** Painted with closed eyes: how far they are open now. */ open: number; used: number; /** Out of memory again: what still arrives for it goes too. */ gone: boolean }
const plain = () => 0;
export interface SpotPic { tex: WebGLTexture; w: number; h: number; alpha: number; want: number; spin: number; glow: (dark: number) => number }

/** Air above and below a painting in window pixels, and how many of its rows are drawn out to fill it. `right`: from the first to the second x it becomes the third number of rows. */
export interface Ends { up: number; low: number; upRows: number; lowRows: number; right?: readonly [from: number, to: number, rows: number] }
interface End { gap: number; deep: number; right?: [from: number, to: number, deep: number] }

export interface Wish {
  /** Only the near flakes, large and soft: small sharp ones would pass for stars. And a part of the picture they keep out of, for writing. */
  near?: boolean; free?: Box | null;
  light: Light; snow: number; rain: number; wind: number;
  /** The light outside, where it is another one: by day the lamps are on when it is grey. */
  sky?: Light; /** A sky so grey that no sun comes in. */ grey?: boolean; /** Chosen by hand: it need not take as long as real weather does. */ quick?: boolean; /** The house has only just been opened and hears what the weather is: there is nothing to change over from. */ fresh?: boolean; cloud: number; fog: number; /** A storm: the clouds are heavy and dark. */ thunder: number; /** The sun is low and nothing is before it, 0…1. */ gold: number;
  /** Snow lies: the white paintings. */ white: boolean;
  playing: boolean; beat: number; energy: number;
  writing: boolean; sleepy: boolean;
  /** 0 … 1: how many windows across the valley have gone dark. */
  late: number;
  steam: number; dust: number; fire: number;
  /** How full the jug is, 0…1. */
  fill: number;
  /** How fast the train goes, 0 standing … 1. */
  travel: number;
  /** Somebody is at work: she looks up less. The picture itself never moves. */
  busy?: boolean;
  /** Lamps switched off, 0…1, for scenes without a painting of it. */
  dark: number;
  /** Rooms of the house whose lights are on, 0…1. */
  rooms: Partial<Record<SceneId, number>>;
}
/** A thing that can be switched on: 0 at rest, 1 fully on. */
interface Toy { level: number; want: number; hop: number; over: number; hover: boolean }
/** A room on screen as something that lies over the picture sees it: how much of it is there while two change places, its light, and where a point of the painting is. */
export interface Seen { id: SceneId; share: number; from: Plate; to: Plate; /** How far the new light has come, 0…1. */ mix: number; at: (x: number, y: number) => [number, number]; /** How bright its flame `i` is just now, in shares of its swing. */ flame: (i: number) => number }
export class Stage {
  readonly wish: Wish = { light: 'night', snow: 0, rain: 0, wind: .2, cloud: 0, fog: 0, thunder: 0, gold: 0, white: false, playing: false, beat: 0, energy: 0, writing: true, sleepy: false, late: .1, steam: 1, dust: 1, fire: 1, fill: 0, travel: 1, dark: 0, rooms: {} }; private dark = 0;
  /** Way the train has gone, in picture pixels of the nearest strip. */ private way = Math.random() * 9000; private pace = 0; private level = 0; private rooms = new Map<SceneId, number>();
  readonly toys = new Map<string, Toy>();
  /** Turns of the record so far, in radians. */ spin = 0; private rpm = 0;
  readonly spots = new Map<string, SpotPic>();
  /** Part of the window the picture has to fill, in CSS pixels, and the part it is on its way to. */
  rect = { x: 0, y: 0, w: 1, h: 1 }; private goal = { x: 0, y: 0, w: 1, h: 1 };
  /** Picture → window has changed: x' = ox + x·k. */
  onView: (v: { k: number; ox: number; oy: number }) => void = () => {}; private told = '';
  private gl: GL; private cur: Scene | null = null; private old: Scene | null = null; /** The one `show` is waiting for: rooms fetched ahead meanwhile must not push it out. */ private due: Scene | null = null; private fade = 1; /** One has turned round on the way: the same change of rooms, backwards. */ private turned = false; private dir = 1; private cache: Scene[] = []; /** On their way: whoever wants the same scene meanwhile waits for the same pictures. */ private coming = new Map<string, Promise<Scene>>(); private t = Math.random() * 500; private W = 1; private H = 1;
  private room: Prog; private doll: Prog; private spot: Prog; private piece: Prog; private air: Prog; private cross: Prog; private edge: Prog; private one; private mesh; private kit: Tools | null = null; private none: WebGLTexture;
  private buf: { f: WebGLFramebuffer; t: WebGLTexture; w: number; h: number }[] = []; private flick = 0; private mind = { writing: true, busy: false, sleepy: false }; private burn8 = new Map<SceneId, number[]>(); private pass = { at: 0, next: 9, k: 0 }; private dead = false; private turnNo = 0;
  /** Something of the art arrived or the picture is changing: keep the frames coming. */
  onNews: () => void = () => {};
  /** The air above and below the painting of a room, in window pixels, and the rows that are drawn out to fill it (src/scene/area.ts). */
  ends: (id: SceneId) => Ends = () => ({ up: 0, low: 0, upRows: 0, lowRows: 0 });
  /** Evening at the upper edge, 0…1: the words of the strip stand there, and the rooms under them. */ dusk = 0; private band: { t: WebGLTexture; w: number; h: number }[] = []; private bare = false;
  /** Drawn last, over the finished picture and never on a photo of it: the glass of the player (src/app/dock/glass.ts). */
  last: ((dt: number) => void) | null = null;

  /** For it: the chip, the window in CSS pixels, the rooms on screen, and what moves the light in them. */
  get chip(): GL { return this.gl; }
  get size(): [number, number] { return [this.W, this.H]; }
  get seen(): Seen[] {
    const e = ease(this.fade), of = (s: Scene, share: number): Seen => { const v = this.view(s), f = this.burn8.get(s.id); return { id: s.id, share, from: s.from, to: s.to, mix: ease(s.mix), at: (x, y) => [v.ox + x * v.k, v.oy + y * v.k], flame: (i) => (f?.[i * 4 + 3] ?? 0) / (ALIVE[s.id].flames?.[i]?.amp || 1) }; };
    return !this.cur ? [] : this.old ? [of(this.cur, e), of(this.old, 1 - e)] : [of(this.cur, 1)];
  }
  /** `dark`: lamps out, `turn`: how fast the record goes, both 0…1; `lamp`: where in the painting one runs past the train just now. */
  get stir(): { dark: number; turn: number; lamp: number | null } { return { dark: this.dark, turn: this.rpm, lamp: this.pass.k > 0 ? this.pass.at : null }; }

  readonly canvas: HTMLCanvasElement;
  constructor(canvas: HTMLCanvasElement) { this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer: false }); if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl; gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.room = program(gl, S.ROOM_VS, S.ROOM_FS); this.doll = program(gl, S.DOLL_VS, S.DOLL_FS); this.spot = program(gl, S.SPOT_VS, S.SPOT_FS); this.piece = program(gl, S.PIECE_VS, S.PIECE_FS); this.air = program(gl, S.AIR_VS, S.AIR_FS); this.cross = program(gl, S.FADE_VS, S.FADE_FS); this.edge = program(gl, S.ENDS_VS, S.ENDS_FS);
    this.one = grid(gl, 1, 1); this.mesh = grid(gl, 72, 72); this.none = texture(gl);
  }
  get scene(): SceneId | null { return this.cur?.id ?? null; }
  get art(): SceneArt | null { return this.cur?.art ?? null; }
  get style(): StyleId | null { return this.cur?.style ?? null; }
  /** The folder its pictures lie in. */ get base(): string { return this.cur?.base ?? ''; }
  /** She is drawn from parts just now: her hand really writes what appears on the page, and that wants every frame there is. */
  get lively(): boolean { return !!this.cur?.her; }
  /** The picture is on its way to something else and wants every frame. */
  get moving(): boolean { return this.fade < 1 || this.sliding || (!!this.cur && (this.cur.turns || this.cur.year > 0)) || !!this.bolt; }

  private air0: Sky | null = null; private drift = Math.random(); private bolt: { t: number; power: number } | null = null; private shine = 0; private clouds: WebGLTexture | null = null; private charts: Promise<ReadonlySet<string>> | null = null;
  /** Lightning, `power` 0…1. */
  strike(power = 1): void { this.bolt = { t: 0, power }; this.onNews(); }
  private get sliding(): boolean { const a = this.rect, b = this.goal; return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.w - b.w) + Math.abs(a.h - b.h) > .5; }
  /** The picture has to fill this part of the window from now on. It gets there gently, or at once. */
  frameIn(r: { x: number; y: number; w: number; h: number }, now = false): void { this.goal = { ...r }; if (now || this.rect.w <= 1) { this.rect = { ...r }; this.tell(); } this.onNews(); }
  private tell(): void { if (!this.cur) return; const { k, ox, oy } = this.view(), t = `${k.toFixed(5)} ${ox.toFixed(2)} ${oy.toFixed(2)} ${this.cur.id}`; if (t !== this.told) { this.told = t; this.onView({ k, ox, oy }); } }
  /** The picture as it is now, cut to the shape of the painting. */
  snap(width = 960): HTMLCanvasElement { const { last } = this; this.last = null; this.bare = true; this.frame(0); this.last = last; this.bare = false; const r = this.part(), d = this.canvas.width / this.W, ar = 16 / 10, w = Math.min(r.w, r.h * ar), h = w / ar, c = document.createElement('canvas'); c.width = width; c.height = Math.round(width / ar); const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(this.canvas, (r.x + (r.w - w) / 2) * d, (r.y + (r.h - h) / 2) * d, w * d, h * d, 0, 0, c.width, c.height); this.frame(0); return c; } // the window never shows the picture that was taken

  // ── loading ────────────────────────────────────────────────────────────
  private async pic(url: string, mip = false): Promise<{ tex: WebGLTexture; w: number; h: number }> {
    const r = await fetch(url); if (!r.ok) throw new Error(`${url} ${r.status}`); const b = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' }), gl = this.gl;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); const tex = texture(gl, b, mip), o = { tex, w: b.width, h: b.height }; b.close(); return o;
  }
  /** All of them or none: when one is missing, the others do not stay behind on the graphics chip. */
  private async all(urls: string[]): Promise<{ tex: WebGLTexture; w: number; h: number }[]> {
    const jobs = urls.map((u) => this.pic(u)); try { return await Promise.all(jobs); } catch (e) { for (const j of jobs) j.then((p) => this.gl.deleteTexture(p.tex), () => {}); throw e; }
  }
  private open(style: StyleId, id: SceneId): Promise<Scene> {
    const had = this.cache.find((s) => s.id === id && s.style === style); if (had) { had.used = performance.now(); return Promise.resolve(had); }
    const key = `${style} ${id}`; let job = this.coming.get(key); if (!job) this.coming.set(key, (job = this.bring(style, id).finally(() => this.coming.delete(key)))); return job;
  }
  private async bring(style: StyleId, id: SceneId): Promise<Scene> {
    this.sheet(); const base = `${ART}/${style}/${id}`, art = await (await fetch(`${base}/scene.json`)).json() as SceneArt;
    const loops = Object.entries(art.loops ?? {}), held = Object.values(art.spots).some((x) => x.on === 'held'), files = ['mask.png', ...(held ? ['hold.png'] : []), ...(art.zones ? ['zones.png'] : []), ...art.layers.map((l) => `${l.id}-map.png`), ...loops.map(([, l]) => l.file)], [got, rig] = await Promise.all([this.all(files.map((f) => `${base}/${f}`)), art.rig ? fetch(`${base}/rig.json`).then((x) => x.json() as Promise<RigArt>) : null]), pic = (f: string) => got[files.indexOf(f)].tex, zone = art.zones ? pic('zones.png') : this.none;
    if (art.zones) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, zone); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); }
    const s: Scene = { id, style, art, base, mask: pic('mask.png'), pane: pic('mask.png'), hold: held ? pic('hold.png') : this.none, zone, loops: new Map(loops.map(([n, l]) => [n, pic(l.file)])), maps: new Map(art.layers.map((l) => [l.id, pic(`${l.id}-map.png`)])), cuts: new Map(), sets: new Map(), from: 'night', to: 'night', mix: 1, out: 1, turns: false, white: this.wish.white, year: 0, life: createLife(), cat: createLife(), her: rig && createPuppet(this.gl, (this.kit ??= tools(this.gl)), rig, 1 + Math.floor(Math.random() * 2)), open: 0, used: performance.now(), gone: false };
    this.cache.push(s); return s;
  }
  private near(s: Scene, l: Plate): Plate { if (s.art.lights.includes(l)) return l; return l === 'dim' ? this.near(s, 'night') : s.art.lights.includes('dusk') ? 'dusk' : s.art.lights[0]; }
  /** The clouds that drift over all of them, and what there is a chart of the sky for (scripts/assets/air.py). */
  private sheet(): Promise<ReadonlySet<string>> { return (this.charts ??= (async () => { try { const list = new globalThis.Set(await (await fetch(`${ART}/air/index.json`)).json() as string[]); if (list.has('clouds')) { const c = await this.pic(`${ART}/air/clouds.webp`, true), gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, c.tex); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.REPEAT); this.clouds = c.tex; this.onNews(); } return list; } catch (e) { console.warn('air', e); return new globalThis.Set<string>(); } })()); }
  /** Where it has a painting without snow, the season is part of the name. */
  private name(s: Scene, l: Plate, white = s.white): string { return white || !s.art.green ? l : `${l} green`; }
  /** What sways in it (scripts/assets/sway.py). Where something grows outside, that is another one in every season. */
  private cut(s: Scene, white: boolean): string | null { const y = ALIVE[s.id].sway; return y ? (white || !s.art.green || !(OPEN.has(s.id) || y.some((x) => x.out)) ? 'sway' : 'sway-green') : null; }
  private async cutting(s: Scene, white: boolean): Promise<void> {
    const n = this.cut(s, white); if (!n) return; let job = s.cuts.get(n);
    if (!job) s.cuts.set(n, (job = this.pic(`${ART}/sway/${s.style}-${s.id}${n.slice(4)}.webp`).then((p) => { if (s.gone) this.gl.deleteTexture(p.tex); else s.maps.set(n, p.tex); }, (e) => console.warn('sway', e)))); return job; // without it everything stands still
  }
  private lit(s: Scene, l: Plate, white = s.white): Set | Promise<Set> {
    const key = this.name(s, l, white), green = key !== l, had = s.sets.get(key); if (had) return had;
    const job = (async () => {
      const A = s.art, names = [...A.layers.flatMap((x) => (x.face ? [x.id, `${x.id}.half`, `${x.id}.full`] : [x.id])), ...(A.zones ? ['off'] : []), ...(A.fill ? ['fill'] : []), ...Object.keys(A.toys ?? {}).map((n) => `toy.${n}`), ...(A.view?.layers ?? []).map((v) => `view.${v.id}`), ...(s.her && hasLight(s.her.art, l) ? ['rig'] : [])], chart = `${s.style}-${s.id}`, charts = await this.sheet(), air = [green ? `${chart}-green` : `${chart}-${l}` /* where the hills were painted differently in that light */, chart].find((n) => charts.has(n)) ?? null, bare = (n: string) => green && A.green!.some((x) => x === n || x === `${n}.webp`); if (air) names.push('air'); if (green && A.green!.includes('mask.png')) names.push('mask');
      const cut = this.cutting(s, !green), [room, ...rest] = await this.all(['room', ...names].map((n) => (n === 'air' ? `${ART}/air/${air}.webp` : n === 'mask' ? `${s.base}/green/mask.png` : `${s.base}/${bare(`${n}-${l}`) ? 'green/' : ''}${n}-${l}.webp`))); await cut;
      const set: Set = { room: room.tex, pics: new Map(names.map((n, i) => [n, rest[i].tex])), bytes: [room, ...rest].reduce((a, p) => a + p.w * p.h * 4, 0) }; const gl = this.gl; for (const [n, t] of set.pics) if (n.startsWith('view.')) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); } else if (n === 'rig') { gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); } s.sets.set(key, set); if (s.gone) this.forget(s, key); else this.onNews(); return set;
    })(); s.sets.set(key, job); job.catch(() => setTimeout(() => s.sets.delete(key), 3000)); return job; // a picture that is missing is not asked for again with every frame
  }
  private forget(s: Scene, l: string): void { const set = s.sets.get(l); if (!set || set instanceof Promise) return; this.gl.deleteTexture(set.room); for (const t of set.pics.values()) this.gl.deleteTexture(t); s.sets.delete(l); }
  private drop(s: Scene): void { s.gone = true; for (const l of [...s.sets.keys()]) this.forget(s, l); for (const t of s.maps.values()) this.gl.deleteTexture(t); this.gl.deleteTexture(s.mask); for (const t of s.loops.values()) this.gl.deleteTexture(t); if (s.zone !== this.none) this.gl.deleteTexture(s.zone); if (s.hold !== this.none) this.gl.deleteTexture(s.hold); s.her?.drop(); this.cache = this.cache.filter((x) => x !== s); }
  /** What is wanted inside and what outside. */
  private wants(s: Scene): [inside: Plate, outside: Plate] { const w = this.wish, sky = this.near(s, w.sky ?? w.light); if (sky === 'day' && w.grey && s.art.lights.includes('grey')) return ['grey', sky]; return OPEN.has(s.id) || sky !== 'day' || w.light === 'day' ? [this.near(s, OPEN.has(s.id) ? w.sky ?? w.light : w.light), sky] : [this.near(s, LAMPS[s.id] ?? w.light), sky]; }
  /** At once, as it has to be when it comes on screen. */
  private async set(s: Scene): Promise<void> { const [a, b] = this.wants(s); let white: boolean; do { white = this.wish.white; await Promise.all([this.lit(s, a, white), this.lit(s, b, white)]); } while (s.art.green && white !== this.wish.white); /* the first weather may come in while they load */ if (s === this.cur || s === this.old) return; s.white = white; s.year = 0; s.from = b; s.to = a; s.mix = 1; s.out = a === b ? 1 : 0; s.turns = false; this.sweep(s); }
  /** Only the lights and the season that are being shown stay. */
  private sweep(s: Scene): void { const keep = [s.from, s.to].flatMap((l) => (s.year > 0 ? [this.name(s, l), this.name(s, l, !s.white)] : [this.name(s, l)])); if (s.sets.size > 2) for (const k of [...s.sets.keys()]) if (!keep.includes(k)) this.forget(s, k); }
  /** A new light is fetched first and then comes up slowly, inside and outside each by itself; so does the season. */
  private change(s: Scene, dt: number): void {
    const [inn, sky] = this.wants(s), at = (l: Plate) => (l === s.to ? 1 : l === s.from ? 0 : -1), ready = (l: Plate, white = s.white) => !(this.lit(s, l, white) instanceof Promise); let a = at(inn), b = at(sky);
    // whoever comes in finds the season that is; who is there already sees it change
    if (this.wish.fresh && (s.year > 0 || s.white !== this.wish.white) && (s.white === this.wish.white || !s.art.green || (ready(s.from, !s.white) && ready(s.to, !s.white)))) { s.white = this.wish.white; s.year = 0; this.sweep(s); }
    if (s.year > 0) { s.year += dt / (this.wish.quick ? 3.2 : 12); if (s.year < 1) return; s.white = !s.white; s.year = 0; this.sweep(s); }
    if (s.from === s.to && (inn !== s.to || sky !== s.to)) { const x = s.to; if (inn === x) { if (ready(sky)) { s.from = sky; s.mix = s.out = 1; } } else if (ready(inn)) { s.to = inn; s.mix = s.out = 0; } a = at(inn); b = at(sky); }
    if (s.from === s.to) a = b = 1; else if (a < 0 || b < 0) a = b = a >= 0 ? a : b >= 0 ? b : 1; // a third light is wanted: first both come to rest at one of these two
    const step = dt / (s.from === 'dim' || s.to === 'dim' ? .55 : 3.2); s.mix += clamp(a - s.mix, -step, step); s.out += clamp(b - s.out, -step, step); s.turns = s.mix !== a || s.out !== b; if (s.turns) return;
    if (s.from !== s.to && s.mix === s.out) { if (s.mix) s.from = s.to; else s.to = s.from; s.mix = s.out = 1; this.sweep(s); }
    if (s === this.cur && !this.old && s.white !== this.wish.white) { if (!s.art.green) s.white = this.wish.white; else if (ready(s.from, !s.white) && ready(s.to, !s.white)) s.year = 1e-6; }
  }
  /** Two scenes stay in memory, older ones go. */
  private tidy(): void { const keep = [this.cur, this.old, this.due]; const rest = this.cache.filter((s) => !keep.includes(s)).sort((a, b) => b.used - a.used); for (const s of rest.slice(1)) this.drop(s); }

  /** Go to a scene. Resolves once it is on screen; a later call wins. */
  async show(id: SceneId, style: StyleId, instant = false): Promise<boolean> {
    const no = ++this.turnNo; this.due = null; if (this.cur?.id === id && this.cur.style === style) return true;
    const s = await this.open(style, id); if (no !== this.turnNo || this.dead) return false; this.due = s; await this.set(s); if (no !== this.turnNo || this.dead) return false;
    for (const end = performance.now() + 1200; !instant && this.old && this.old !== s && performance.now() < end;) { await new Promise((r) => setTimeout(r, 16)); if (no !== this.turnNo || this.dead) return false; } // on to a third room: first one arrives in the second
    this.due = null; if (this.cur === s) return true; s.used = performance.now();
    if (this.old === s && !instant) { this.old = this.cur; this.cur = s; this.fade = 1 - this.fade; this.turned = !this.turned; this.tell(); this.onNews(); return true; }
    const order = ['house', 'desk', 'plan', 'shop', 'listen', 'rest', 'brew', 'days', 'roof', 'train']; this.dir = this.cur && order.indexOf(id) < order.indexOf(this.cur.id) ? -1 : 1;
    this.old = instant || !this.cur ? null : this.cur; this.cur = s; this.fade = this.old ? 0 : 1; this.turned = false; if (!this.old) this.blank(); this.door = this.way2(); this.tell(); this.tidy(); this.onNews(); return true;
  }
  private door: { q: [number, number, number, number]; into: number } | null = null;
  /** Between the house and one of its rooms: where that room is on the screen, a little enlarged to the shape of the window. */
  private way2(): { q: [number, number, number, number]; into: number } | null {
    const a = this.old, b = this.cur; if (!a || !b || (a.id !== 'house') === (b.id !== 'house')) return null; const h = a.id === 'house' ? a : b, p = h.art.things[a.id === 'house' ? b.id : a.id]; if (!p) return null;
    const v = this.view(h), xs = p.map((c) => v.ox + c[0] * v.k), ys = p.map((c) => v.oy + c[1] * v.k), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, z = clamp(Math.max((Math.max(...xs) - Math.min(...xs)) / this.W, (Math.max(...ys) - Math.min(...ys)) / this.H), .12, .6), x = clamp(cx / this.W - z / 2, 0, 1 - z), y = clamp(1 - cy / this.H - z / 2, 0, 1 - z);
    return { q: [x, y, z, z], into: a.id === 'house' ? 1 : -1 };
  }
  /** Fetch a scene quietly so that going there takes no time. */
  async warm(id: SceneId, style: StyleId): Promise<void> { try { const s = await this.open(style, id); await this.set(s); this.tidy(); } catch { /* it will be loaded when it is needed */ } }

  // ── things of the user ─────────────────────────────────────────────────
  /** Paints over a piece of the room that is on screen, in pixels of its file: what moves there by itself must not be in the painting as well. False until this light has come. */
  mend(l: Plate, src: TexImageSource, x: number, y: number): boolean {
    const gl = this.gl; let all = false; for (const [n, set] of this.cur?.sets ?? []) { if (n !== l && n !== `${l} green`) continue; if (set instanceof Promise) return false; all = true; if (set.mended) continue; gl.bindTexture(gl.TEXTURE_2D, set.room); gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, src); set.mended = true; } return all;
  }
  /** `quiet`: a picture that changes all the time, which must not keep the whole stage at full pace. */
  put(name: string, src: TexImageSource | null, o: { /** How much brighter than it is painted, by how dark the room is. */ glow?: (dark: number) => number; quiet?: boolean } = {}): void {
    const gl = this.gl, had = this.spots.get(name); if (!src) { if (had) had.want = 0; return; } gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const w = (src as HTMLCanvasElement).width || 1, h = (src as HTMLCanvasElement).height || 1;
    if (had && had.w === w && had.h === h) refill(gl, had.tex, src, true); else { if (had) gl.deleteTexture(had.tex); this.spots.set(name, { tex: texture(gl, src, true), w, h, alpha: had?.alpha ?? 0, want: 1, spin: had?.spin ?? 0, glow: plain }); }
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); const s = this.spots.get(name)!; s.want = 1; s.glow = o.glow ?? plain; if (!o.quiet) this.onNews();
  }

  // ── small dealings with her and the cat ───────────────────────────────
  /** Switch a small thing on or off; `level` is how much of it, 0…1. */
  toy(name: string, level: number, hop = false): void { const t = this.toys.get(name) ?? { level: 0, want: 0, hop: 0, over: 0, hover: false }; t.want = level; if (hop) t.hop = 1; this.toys.set(name, t); this.onNews(); }
  /** The pointer is over this thing (or over none): it lifts a little. */
  over(name: string | null): void { for (const [n, t] of this.toys) t.hover = n === name; if (name && !this.toys.has(name) && this.cur?.art.toys?.[name]) this.toys.set(name, { level: 0, want: 0, hop: 0, over: 0, hover: true }); }
  strokeCat(): void { this.petted = STROKE; } private petted = 0;

  // ── where things are ──────────────────────────────────────────────────
  /** The part of the window the painting itself lies in. */
  part(s = this.cur, r = this.rect): { x: number; y: number; w: number; h: number } { const e = s && this.ends(s.id); return e && e.up + e.low ? { x: r.x, y: r.y + e.up, w: r.w, h: r.h - e.up - e.low } : r; }
  private view(s = this.cur): { sx: number; sy: number; k: number; ox: number; oy: number } {
    const [w, h] = s?.art.size ?? [1672, 941], r = this.part(s), k = Math.max(r.w / w, r.h / h) * 1.012, [fx, fy] = s?.art.focus ?? [.5, .5];
    const ox = clamp(r.x + r.w / 2 - fx * w * k, r.x + r.w - w * k, r.x), oy = clamp(r.y + r.h / 2 - fy * h * k, r.y + r.h - h * k, r.y);
    return { k, ox, oy, sx: 2 * k / this.W, sy: -2 * k / this.H };
  }
  /** The two ends of the window that the picture does not reach: how much of its own rows is drawn out over how much of the window (0: it does reach). `x`: the middle of a line down the window. */
  private rim(v: { k: number; ox: number; oy: number }, s = this.cur): { up: End; low: End } {
    const none: End = { gap: 0, deep: 0 }; if (!s) return { up: none, low: none }; const e = this.ends(s.id), end = (air: number, rows: number, w?: Ends['right']): End => (air > .3 ? { gap: air + RAW * v.k, deep: air + rows * v.k, right: w && [v.ox + w[0] * v.k, v.ox + w[1] * v.k, air + w[2] * v.k] } : none);
    return { up: end(v.oy, e.upRows, e.right), low: end(this.H - v.oy - s.art.size[1] * v.k, e.lowRows) };
  }
  /** Window point (CSS pixels) → picture point, and back. */
  toPicture(x: number, y: number): [number, number] { const v = this.view(), e = this.rim(v); y = drawn(e.up, x, y); y = this.H - drawn(e.low, x, this.H - y); return [(x - v.ox) / v.k, (y - v.oy) / v.k]; }
  toWindow(x: number, y: number): [number, number] { const v = this.view(); return [v.ox + x * v.k, v.oy + y * v.k]; }
  get scale(): number { return this.view().k; }
  pick(x: number, y: number): string | null { const a = this.cur?.art; if (!a || this.fade < .5) return null; const [px, py] = this.toPicture(x, y); for (const n in a.things) if (inside(a.things[n], px, py)) return n; return null; }

  resize(w: number, h: number, dpr: number): void { this.W = w; this.H = h; const cw = Math.max(1, Math.round(w * dpr)), ch = Math.max(1, Math.round(h * dpr)); if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; } if (!this.cur) this.wipe(); }

  // ── drawing ───────────────────────────────────────────────────────────
  frame(dt: number): void {
    const s = this.cur, gl = this.gl; if (!s || gl.isContextLost()) return; this.t += dt; const w = this.wish;
    if (this.sliding) { const a = this.rect, b = this.goal, k = 1 - Math.exp(-dt * 5.5); a.x += (b.x - a.x) * k; a.y += (b.y - a.y) * k; a.w += (b.w - a.w) * k; a.h += (b.h - a.h) * k; if (!this.sliding) this.rect = { ...b }; } this.tell();
    { const on = s.art.lights.includes('dim') || !!s.art.zones ? 0 : w.dark; this.dark += clamp(on - this.dark, -dt * 2.4, dt * 2.4); }
    this.rpm += ((w.playing ? 1 : 0) - this.rpm) * Math.min(1, dt * (w.playing ? 1.6 : 1.1)); this.spin = (this.spin + dt * this.rpm * 3.49) % (Math.PI * 200); // 33⅓ turns a minute
    this.petted = Math.max(0, this.petted - dt);
    this.flick += ((Math.sin(this.t * 7.3) * .4 + Math.sin(this.t * 11.9 + 2) * .3 + Math.sin(this.t * 3.1) * .5) * .035 * w.fire - this.flick) * Math.min(1, dt * 14);
    this.lights(dt);
    this.pace += (w.travel - this.pace) * Math.min(1, dt * .45); this.way += this.pace * dt; this.level += (w.fill - this.level) * Math.min(1, dt * 1.5);
    for (const t of this.toys.values()) { t.level += (t.want - t.level) * Math.min(1, dt * 3.4); t.hop = Math.max(0, t.hop - dt * 1.7); t.over += ((t.hover ? 1 : 0) - t.over) * Math.min(1, dt * 9); }
    if (s.art.zones) for (const z of s.art.zones) { const a = this.rooms.get(z) ?? 0; this.rooms.set(z, a + ((w.rooms[z] ?? 0) - a) * Math.min(1, dt * 5)); }
    for (const p of this.spots.values()) p.alpha += clamp(p.want - p.alpha, -dt * 3.2, dt * 3.2);
    this.change(s, dt); this.blow(dt);
    if (this.old) { this.fade = Math.min(1, this.fade + dt / (this.door ? 1.05 : .85) * (this.due ? 2 : 1)); if (this.fade >= 1) { this.old = null; this.tidy(); this.blank(); } }
    if (this.old) { const a = this.lay(this.old, 0, dt), b = this.lay(s, 1, dt); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); this.wipe(); gl.disable(gl.BLEND); const p = this.cross; p.use(); p.tex('tFrom', 0, this.turned ? b : a); p.tex('tTo', 1, this.turned ? a : b); p.f('uK', this.turned ? 1 - this.fade : this.fade); p.f('uDir', this.dir); p.f('uIn', this.door?.into ?? 0); p.f('uDoor', ...(this.door?.q ?? [0, 0, 1, 1] as [number, number, number, number])); this.one.draw(); gl.enable(gl.BLEND); if (this.dusk > .003) this.end(1, { gap: 0, deep: 0 }, this.dusk); }
    else if (s.year > 0) { this.lay(s, 0, dt, true); if (this.dusk > .003) this.end(1, { gap: 0, deep: 0 }, this.dusk); if (s.year + dt >= 1) this.spent = true; }
    else { if (this.spent) { this.spent = false; this.blank(); } this.paint(s, -1, dt); }
    this.last?.(dt);
  }
  /** A room in one of the buffers, or on the canvas, also while its season is changing. */
  private lay(s: Scene, i: number, dt: number, out = false): WebGLTexture {
    this.paint(s, i, dt); if (!(s.year > 0)) return this.buf[i].t; this.paint(s, 2, 0, !s.white); const gl = this.gl; if (out) gl.bindFramebuffer(gl.FRAMEBUFFER, null); else this.target(3 + i); gl.viewport(0, 0, this.canvas.width, this.canvas.height); this.wipe();
    gl.disable(gl.BLEND); const p = (this.melt ??= program(gl, S.FADE_VS, S.MELT_FS)); p.use(); p.tex('tFrom', 0, this.buf[i].t); p.tex('tTo', 1, this.buf[2].t); p.f('uK', Math.min(1, s.year)); this.one.draw(); gl.enable(gl.BLEND); return this.buf[out ? i : 3 + i].t;
  }
  /** One end of what has just been drawn, once more: drawn out over the air, and above with the evening on it. */
  private end(side: 1 | -1, e: End, dusk: number): void {
    if (this.bare) return; const gl = this.gl, H = this.canvas.height, d = H / this.H, high = 72, w = this.canvas.width, h = Math.min(H, Math.ceil(Math.max(e.deep, e.right?.[2] ?? 0, dusk > 0 ? 46 + high * 2.24 : 0) * d) + 1), b = (this.band[side > 0 ? 0 : 1] ??= { t: texture(gl), w: 0, h: 0 });
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, b.t); if (b.w !== w || b.h !== h) { b.w = w; b.h = h; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, w, h, 0, gl.RGB, gl.UNSIGNED_BYTE, null); } gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, side > 0 ? H - h : 0, w, h);
    gl.disable(gl.BLEND); const p = this.edge; p.use(); p.tex('tBand', 0, b.t); p.f('uSide', side); p.f('uWin', this.H); p.f('uBand', h / d); p.f('uGap', e.gap); p.f('uDeep', e.deep); p.f('uRight', ...(e.right ? [e.right[0] / this.W, e.right[1] / this.W, e.right[2]] : [2, 3, 0]) as [number, number, number]); p.f('uDusk', dusk); p.f('uHigh', high); p.f('uTime', this.t); this.one.draw(); gl.enable(gl.BLEND);
  }
  /** Ink wherever the painting does not reach. */
  private wipe(): void { const gl = this.gl; gl.clearColor(...INK, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
  /** How bright every open flame is just now, and the lamps the train runs past. */
  private lights(dt: number): void {
    const p = this.pass; p.next -= dt * this.pace; if (p.next <= 0 && p.k <= 0) { p.k = 1; p.at = 1500; p.next = 11 + Math.random() * 22; } if (p.k > 0) { p.at -= dt * 1500 * Math.max(.3, this.pace); if (p.at < -300) p.k = 0; }
    for (const s of [this.cur, this.old]) { if (!s) continue; const a = ALIVE[s.id], out: number[] = [], f = a.flames ?? [], day = inLight(s.from) * (1 - s.mix) + inLight(s.to) * s.mix;
      f.forEach((x, i) => { const j = x.with ?? i, y = f[j], v = flame(this.t - (x.with === undefined ? 0 : .06), j * 11 + 1, y.pace ?? 1); out.push(x.at[0] + Math.sin(this.t * 6.3 + i) * x.r * .012, x.at[1] + Math.sin(this.t * 4.1 + i * 2) * x.r * .012, x.r, v * x.amp * day * this.wish.fire * (s.id === 'house' && i === 0 ? (this.rooms.get('rest') ?? 1) : y.lamp ? 1 - this.dark : 1)); });
      if (a.passing && p.k > 0 && s.to !== 'day') out.push(p.at, 420, 240, .55 * Math.sin(Math.min(1, Math.max(0, (1500 - p.at) / 1800)) * Math.PI)); this.burn8.set(s.id, out); }
  }
  /** The two pictures of a change of rooms, as large as the window each, are only there while it lasts. */
  private blank(): void { for (const b of this.buf) if (b) { this.gl.deleteFramebuffer(b.f); this.gl.deleteTexture(b.t); } this.buf = []; }
  private target(i: number): void {
    const gl = this.gl, w = this.canvas.width, h = this.canvas.height; let b = this.buf[i]; if (!b) { const f = gl.createFramebuffer()!, t = texture(gl); b = this.buf[i] = { f, t, w: 0, h: 0 }; }
    if (b.w !== w || b.h !== h) { b.w = w; b.h = h; gl.bindTexture(gl.TEXTURE_2D, b.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, b.t, 0); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, b.f);
  }
  private melt: Prog | null = null; private spent = false;
  /** The weather comes slowly even when it is wished for at once, and drifts on. */
  private blow(dt: number): void {
    const w = this.wish, a = (this.air0 ??= { cloud: w.cloud, fog: w.fog, rain: w.rain, snow: w.snow, wind: w.wind, gold: w.gold, storm: w.thunder, shade: 0 }), k = Math.min(1, dt * 1.6); for (const n of ['cloud', 'fog', 'rain', 'snow', 'wind', 'gold'] as const) a[n] += (w[n] - a[n]) * k; a.storm += (w.thunder - a.storm) * k; { const v = ease(clamp((hum(this.t / 31, 5) - .45) * 4)) * clamp(a.cloud * 5 - .5) * clamp((.75 - a.cloud) * 6), r = this.cur?.art.lights.includes('grey') ? dt * .15 : 1; a.shade += clamp(v - a.shade, -r, r); } /* where the sun goes for good, it does not look in once more before */
    this.drift = (this.drift + dt * (.0011 + .0075 * a.wind)) % 100; if (this.bolt) { this.bolt.t += dt; this.shine = flash(this.bolt.t, this.bolt.power); if (this.bolt.t > FLASH) { this.bolt = null; this.shine = 0; } }
  }
  private paint(s: Scene, into: number, dt: number, white = s.white): void {
    if (into >= 0) this.target(into); const A = s.sets.get(this.name(s, s.from, white)), B = s.sets.get(this.name(s, s.to, white)); if (!B || B instanceof Promise) return; const a = !A || A instanceof Promise ? B : A, mix = a === B ? 0 : ease(s.mix), out = a === B ? 0 : ease(s.out), gl = this.gl, w = this.wish, [pw, ph] = s.art.size;
    s.pane = B.pics.get('mask') ?? s.mask; const sky = this.air0 ?? CALM, open = OPEN.has(s.id), shine = this.shine * (open ? .55 : 1) /* half the picture is sky there */ * (1 - .5 * ((s.from === 'day' ? 1 - out : 0) + (s.to === 'day' ? out : 0))), tone = tones(s.from, s.to, out, sky, shine, this.drift + (s.art.view ? this.way * 6e-6 : 0)), light = wash(s.id, s.from, s.to, mix, sky, shine), any = this.clouds && (sky.cloud + sky.fog + sky.rain + sky.gold + shine > .01) ? 1 : 0;
    if (into < 0) gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    const v = this.view(s), fires = this.burn8.get(s.id) ?? [], live = ALIVE[s.id], see = (p: Prog) => { p.use(); p.f('uFireN', fires.length / 4); p.v4('uFires', fires); p.f('uView', v.sx, v.sy, v.ox * 2 / this.W - 1, 1 - v.oy * 2 / this.H); p.f('uSize', pw, ph); p.f('uTime', this.t); p.f('uDark', this.dark); p.f('uWash', ...light); p.f('uPale', 0, 0, 0, 0); };
    const weather = (p: Prog) => { p.f('uWeather', any); if (any) { p.tex('tCloud', 9, this.clouds); p.f('uAir', sky.cloud, sky.fog, sky.rain, sky.storm); p.v4('uTone', tone); } };
    this.wipe();
    // the room and what is outside
    gl.disable(gl.BLEND); see(this.room); this.room.tex('tA', 0, a.room); this.room.tex('tB', 1, B.room); this.room.tex('tMask', 2, s.pane); this.room.f('uMix', mix); this.room.f('uOut', out); weather(this.room); this.room.v4('uTone', tone); { const { pics } = out < .5 ? a : B; /* whose hills are outside */ this.room.tex('tAir', 8, pics.get('air') ?? this.none); this.room.f('uChart', pics.has('air') ? 1 : 0); } this.room.f('uPane', open ? 0 : 1); this.room.f('uSlant', sky.wind * .22 + (s.art.view ? this.pace * .9 : 0)); this.room.f('uRain', sky.rain); this.room.f('uTown', w.late); this.room.f('uLamps', (s.from === 'day' ? 0 : 1 - out) + (s.to === 'day' ? 0 : out));
    { const y = live.sway ?? [], d = live.disc, swing = s.art.view ? Math.min(1, this.pace) : 1; /* in a carriage things swing because it goes */ this.room.f('uWind', sky.wind); const cut = s.maps.get(this.cut(s, white) ?? ''); this.room.tex('tSway', 6, cut ?? this.none); this.room.f('uSwayN', cut ? y.length : 0); this.room.v4('uSwayA', y.flatMap((x) => [...x.at, ...x.r])); this.room.v4('uSwayB', y.flatMap((x) => [...x.from, x.far * swing, x.out ? -x.pace : x.pace])); this.room.f('uDisc', ...(d ? [...d.at, ...d.r] as Box : [0, 0, 0, 0] as Box)); this.room.f('uSpin', this.spin); this.room.f('uRpm', this.rpm); }
    this.room.f('uHouse', s.art.zones ? 1 : 0); if (s.art.zones) { this.room.tex('tOffA', 3, a.pics.get('off')!); this.room.tex('tOffB', 4, B.pics.get('off')!); this.room.tex('tZone', 5, s.zone); this.room.f('uRooms', ...Array.from({ length: 12 }, (_, i) => (i ? this.rooms.get(s.art.zones![i]) ?? 0 : 1))) /* zones[0] is the house itself, always lit */; } this.one.draw(); gl.enable(gl.BLEND);
    if (s.art.view) this.land(s, (p) => { see(p); weather(p); }, a, B, out);
    for (const n in s.art.loops) this.burn(s, see, n, s.art.loops[n], mix);
    if (s.art.fill && this.level > .003) { const f = s.art.fill, y = f.bottom + (f.top - f.bottom) * this.level; this.put1(s, see, 'fill', f.box, a, B, mix, { level: [(f.left + f.right) / 2, (f.right - f.left) / 2, y, 5.2] }); }
    for (const n in s.art.toys) this.thing(s, see, n, a, B, mix);
    if (sky.snow > .01) this.float(s, see, 0, Math.round((60 + 460 * sky.snow) * (s.art.sky ? .55 : 1)), s.art.sky ?? [0, 0, pw, ph], [.93, .95, 1], .55 + .45 * sky.snow);
    if (sky.rain > .01) this.float(s, see, 1, Math.round((60 + 420 * sky.rain) * (s.art.sky ? .55 : 1)), s.art.sky ?? [0, 0, pw, ph], [.75, .84, 1], .4 + .6 * sky.rain);
    const her = s.her;
    const spot = (on: 'room' | 'held', only?: string) => { for (const n in s.art.spots) { if (only ? n !== only : her && n === 'page' /* it lies under her hand and comes with her */) continue; const d = s.art.spots[n], p = this.spots.get(`${s.id}.${n}`) ?? this.spots.get(n); if ((d.on ?? 'room') !== on || !p || (d.out ? this.dark : p.alpha) <= .003) continue; const far = s.art.view && n === 'platform' ? .12 : 0; this.sticker(s, far ? (q) => { see(q); weather(q); } : see, d, p, a, B, mix, n === 'label', far); } };
    spot('room');
    // figures
    const pose = s.life.step(into === 0 ? dt * .5 : dt, { writing: w.writing && s.id === 'desk', sleepy: w.sleepy }), cat = s.cat.step(dt * .82, { writing: false, sleepy: true });
    s.open += ((w.playing ? 0 : 1 /* nothing to listen to */) - s.open) * Math.min(1, dt * 5);
    if (her) { const m = this.mind; m.writing = w.writing; m.busy = !!w.busy; m.sleepy = w.sleepy; her.step(into === 0 ? dt * .5 : dt, m); }
    let shown = !her; const figure = () => { if (shown) return; shown = true; const tb = B.pics.get('rig') ?? a.pics.get('rig'), ta = a.pics.get('rig') ?? tb; if (!ta || !tb) return; const pix = this.W / this.canvas.width / v.k; her!.draw('under', see, ta, tb, mix, pix); spot('room', 'page'); her!.draw('ink', see, ta, tb, mix, pix); her!.draw('figure', see, ta, tb, mix, pix); };
    for (const l of s.art.layers) {
      const isCat = l.id === 'cat', p = isCat ? cat : pose; if (isCat) figure(); // the cat lies in front of her
      see(this.doll); this.doll.f('uPale', ...pale(s.id, s.to === 'day' ? 'day' : s.from, s.to === 'day' ? 0 : mix, sky)); const q = this.doll, pic = (t: Set, n: string) => t.pics.get(n) ?? this.none;
      q.tex('tMap', 6, s.maps.get(l.id)!); q.tex('tMask', 7, s.pane); q.tex('tBackA', 9, a.room); q.tex('tBackB', 10, B.room); q.tex('tA', 0, pic(a, l.id)); q.tex('tB', 1, pic(B, l.id)); q.f('uMix', mix); q.f('uBox', ...l.box); q.f('uPivot', ...l.pivot); q.f('uAlpha', 1);
      q.f('uBreath', p.breath * (isCat ? 3.2 : 4)); q.f('uSway', isCat ? 0 : 7.5); q.f('uGust', isCat ? 0 : p.gust); q.f('uHand', isCat ? 0 : p.hand[0], isCat ? 0 : p.hand[1]);
      const c = isCat ? live.cat : undefined, by = c && this.petted > 0 ? stroked(STROKE - this.petted) : null; [0, 1].forEach((i) => { const e = c?.ears[i] ?? [0, 0, 0, 0], x = e[0] - e[2], y = e[1] - e[3], f = (by?.ears[i] ?? 0) * (i ? -.2 : .2); q.f(i ? 'uEarB' : 'uEarA', e[0], e[1], -y * f, x * f); }); q.f('uEarR', ...((c?.ears ?? []).map((e) => Math.hypot(e[0] - e[2], e[1] - e[3]) * 1.25).concat(0, 0).slice(0, 2) as [number, number])); q.f('uNod', ...(c?.head ?? [0, 0, 0]), by && c ? by.head * c.head[2] * .05 : 0);
      if (l.face) { q.f('uFace', ...l.face.box); const o = `${l.id}.`; q.tex('tHalfA', 2, pic(a, o + 'half')); q.tex('tHalfB', 3, pic(B, o + 'half')); q.tex('tShutA', 4, pic(a, o + 'full')); q.tex('tShutB', 5, pic(B, o + 'full')); let half = p.half, shut = p.full; if (s.art.closed) { const e = p.full ? 0 : p.half ? Math.min(.5, s.open) : s.open; shut = e > .72 ? 1 : 0; half = e > .2 && !shut ? 1 : 0; } q.f('uHalf', half); q.f('uShut', shut); } else { q.f('uHalf', 0); q.f('uShut', 0); }
      this.mesh.draw(); if (l.id === 'body') spot('held'); // hands that hold something are still in body-map.png, and hold.png lies on them to the pixel
    }
    figure();
    for (const [x, y, z] of s.art.steam ?? []) if (w.steam > 0) { this.float(s, see, 2, 9, [x, y, z, z], s.to === 'day' ? [1, .99, .97] : [.86, .84, .9], w.steam * (s.to === 'day' ? .7 : 1) * (1 - .6 * this.dark)); }
    for (const [x, y, z] of live.smoke ?? []) this.float(s, see, 2, 7, [x, y, z, z], s.to === 'day' ? [.93, .95, .99] : [.52, .57, .74], s.id === 'house' ? 1.6 : 2.2);
    if (s.art.fire && w.fire > 0) this.float(s, see, 4, 26, s.art.fire, [1, .6, .3], w.fire);
    if (s.art.dust && w.dust > 0) this.float(s, see, 3, 42, s.art.dust, s.to === 'day' || s.to === 'grey' ? [1, .93, .78] : [1, .82, .58], w.dust * (s.to === 'dim' || s.to === 'grey' ? .25 : s.to === 'day' ? .8 : .6));
    const e = this.rim(v, s), dusk = into < 0 ? this.dusk : 0; if (e.up.gap || dusk > .003) this.end(1, e.up, dusk); if (e.low.gap) this.end(-1, e.low, 0);
  }
  /** One painted piece as it is, or moved. */
  private put1(s: Scene, see: (p: Prog) => void, name: string, box: Box, a: Set, B: Set, mix: number, o: { level?: [number, number, number, number]; move?: [number, number]; turn?: number; grow?: number; pivot?: [number, number]; gain?: [number, number, number]; scroll?: [number, number]; lay?: Box; glass?: boolean; blur?: number } = {}): void {
    see(this.piece); const p = this.piece; p.tex('tA', 0, a.pics.get(name) ?? this.none); p.tex('tB', 1, B.pics.get(name) ?? this.none); p.tex('tMask', 2, s.pane); p.f('uMix', mix); p.f('uBox', ...box); p.f('uPivot', ...(o.pivot ?? [0, 0])); p.f('uMove', ...(o.move ?? [0, 0])); p.f('uTurn', o.turn ?? 0); p.f('uGrow', o.grow ?? 1); p.f('uAlpha', 1); p.f('uGlass', o.glass ? 1 : 0); p.f('uBlur', o.blur ?? 0); p.f('uScroll', ...(o.scroll ?? [0, 0])); p.f('uLay', ...(o.lay ?? [0, 0, 0, 1])); p.f('uGain', ...(o.gain ?? [1, 1, 1])); p.f('uSoft', 0, 0, 0); p.f('uLevel', ...(o.level ?? [0, 0, 0, 0])); p.f('uCellA', 0, 0, 1, 1); p.f('uCellB', 0, 0, 1, 1); this.one.draw();
  }
  /** The country outside the train, far strips slowly, near ones fast. */
  private land(s: Scene, see: (p: Prog) => void, a: Set, B: Set, mix: number): void { for (const l of s.art.view!.layers) this.put1(s, see, `view.${l.id}`, l.box, a, B, mix, { glass: true, lay: [l.id === 'sky' ? 1 : 0, FAR[l.id] ?? .2, l.box[1], l.box[3] * .62], scroll: [l.box[2] / l.tile, (this.way * l.speed) / l.tile], blur: this.pace * l.speed * .016 / l.tile }); }
  /** A drawn fire: a sheet of frames that runs on and on, one frame melting into the next. */
  private burn(s: Scene, see: (p: Prog) => void, name: string, l: LoopArt, mix: number): void {
    const t = (this.t * l.fps) % l.frames, i = Math.floor(t), cell = (n: number): [number, number, number, number] => [(n % l.cols) / l.cols, Math.floor(n / l.cols) / l.rows, 1 / l.cols, 1 / l.rows]; see(this.piece); const p = this.piece, g = l.gain[s.from] ?? [1, 1, 1], h = l.gain[s.to] ?? [1, 1, 1], tex = s.loops.get(name)!;
    p.tex('tA', 0, tex); p.tex('tB', 1, tex); p.tex('tMask', 2, s.pane); p.f('uMix', t - i); p.f('uBox', ...l.box); p.f('uPivot', 0, 0); p.f('uMove', 0, 0); p.f('uTurn', 0); p.f('uGrow', 1); p.f('uAlpha', 1); p.f('uGlass', 0); p.f('uBlur', 0); p.f('uScroll', 0, 0); p.f('uGain', ...([0, 1, 2].map((k) => (g[k] * (1 - mix) + h[k] * mix) * (1 + this.flick * .5)) as [number, number, number])); p.f('uSoft', .16, .18, 1); p.f('uLevel', 0, 0, 0, 0); p.f('uCellA', ...cell(i)); p.f('uCellB', ...cell((i + 1) % l.frames)); this.one.draw();
  }
  /** A thing on the shelf. Switched on it comes forward and lives in its own way. */
  private thing(s: Scene, see: (p: Prog) => void, name: string, a: Set, B: Set, mix: number): void {
    const d = s.art.toys![name], t = this.toys.get(name), on = t?.level ?? 0, hop = t ? Math.sin((1 - t.hop) * Math.PI) * t.hop : 0, T = this.t, [bx, by, bw, bh] = d.box; let turn = 0, x = 0, y = -hop * 9 - (t?.over ?? 0) * 1.6;
    if (name === 'shell') turn = Math.sin(T * .9) * .035 * on; else if (name === 'engine') { x = Math.sin(T * 6.1) * .55 * on; y += Math.abs(Math.sin(T * 6.1)) * -.5 * on; } else if (name === 'bird') turn = (Math.max(0, Math.sin(T * 1.3)) ** 6 * -.13 + Math.max(0, Math.sin(T * .77 + 1)) ** 10 * .09) * on; else if (name === 'lantern') turn = Math.sin(T * .8) * .02 * on;
    const lift = 1 + on * .035 + (t?.over ?? 0) * .012, glow = 1 + on * (name === 'lantern' ? .16 + this.flick : .09) + (t?.over ?? 0) * .05; this.put1(s, see, `toy.${name}`, d.box, a, B, mix, { pivot: d.pivot, turn, move: [x, y + on * 1.5], grow: lift, gain: [glow, glow, glow * (1 - on * .02)] });
    if (on > .05 && this.wish.steam > 0) { if (name === 'pot') this.float(s, see, 2, 8, [bx + bw * .3, by + bh * .1, bh * .42, bh * .42], [.95, .9, .86], on * 1.1); if (name === 'engine') this.float(s, see, 2, 7, [bx + bw * .62, by + bh * .02, bh * .34, bh * .34], [.9, .88, .9], on); }
  }
  private float(s: Scene, see: (p: Prog) => void, kind: number, n: number, area: Box, tint: [number, number, number], power: number): void { see(this.air); const p = this.air; p.f('uKind', kind); p.f('uArea', ...area); p.f('uTint', ...tint); p.f('uPower', power); p.f('uNear', kind === 0 && this.wish.near ? 1 : 0); p.f('uFree', ...(this.wish.free ?? [0, 0, 0, 0] as Box)); p.f('uWind', this.wish.wind * 2 + .15 * Math.sin(this.t * .13)); p.tex('tMask', 0, s.pane); this.one.draw(n); }
  private sticker(s: Scene, see: (p: Prog) => void, d: Spot, p: SpotPic, a: Set, B: Set, mix: number, turns: boolean, far = 0): void {
    const q = d.quad, xs = q.map((c) => c[0]), ys = q.map((c) => c[1]), x = Math.min(...xs) - 1, y = Math.min(...ys) - 1; see(this.spot); const u = this.spot;
    u.f('uBox', x, y, Math.max(...xs) + 1 - x, Math.max(...ys) + 1 - y); u.m3('uInv', unproject(q)); u.tex('tPic', 0, p.tex); const held = d.on === 'held'; u.tex('tA', 1, held ? a.pics.get('body')! : a.room); u.tex('tB', 2, held ? B.pics.get('body')! : B.room); u.tex('tHold', 3, s.hold); u.f('uFar', far);
    u.f('uBlank', ...(d.blank ?? [1, 1, 1])); u.f('uShade', held ? 0 : d.shade ?? 1); u.f('uMix', mix); u.f('uAlpha', d.out ? 1 - (1 - this.dark) ** 2 : ease(p.alpha)); if (d.out) u.f('uDark', 0); /* ahead of the dark: the flame goes first */ u.f('uSpin', turns ? this.spin : 0); u.f('uRound', d.round ? 1 : 0); u.f('uHeld', held ? 1 : 0); if (held) u.f('uSheen', ((s.from === 'dim' ? .05 : .2) * (1 - mix) + (s.to === 'dim' ? .05 : .2) * mix) * (1 - .8 * this.dark)); u.f('uGlow', p.glow(this.dark)); this.one.draw();
  }
  dispose(): void { this.dead = true; for (const s of [...this.cache]) this.drop(s); for (const p of this.spots.values()) this.gl.deleteTexture(p.tex); this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
/** The same sum as in ENDS_FS: which point of the picture shows at `y` pixels from an end of the window. */
function drawn(e: End, x: number, y: number): number { if (!e.gap) return y; const r = e.right, k = r ? ease(clamp((x - r[0]) / (r[1] - r[0]))) : 0, deep = e.deep + (r ? (r[2] - e.deep) * k : 0); return y < deep ? y + e.gap * ((deep - y) / deep) ** clamp(.6 * deep / e.gap, 1, 2) : y; }
/** How far away the strips behind the train are. */ const FAR: Record<string, number> = { sky: 1, far: .85, mid: .45, near: .06 };
const CALM: Sky = { cloud: 0, fog: 0, rain: 0, snow: 0, wind: 0, gold: 0, storm: 0, shade: 0 };
/** The outermost rows of the painted files are not clean. */ const RAW = 5;
/** --ink of the app. */ const INK = [0x17 / 255, 0x16 / 255, 0x14 / 255] as const;
export function inside(q: Quad, x: number, y: number): boolean { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const [xi, yi] = q[i], [xj, yj] = q[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; }
