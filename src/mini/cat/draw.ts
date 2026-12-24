// The cat on a small transparent canvas: one sheet of drawings at a time, bent a little in the shader so that it lives between them.
import { program, texture, grid, type GL, type Prog } from '../../stage/gl.ts';
import { ART } from '../../stage/art.ts';
import type { Frame } from './acts.ts';
import { BODY, KEYS, type Desk } from './typing.ts';

export interface Sheets { cell: number; ground: number; sets: Record<string, [frames: number, cols: number, rows: number]>; rigs: Record<string, Rig> }
/** Where things are in a cell, 0…1 from the top left. */
export interface Rig { neck: number; band: number; head: [number, number]; eyes: [number, number, number, number][]; ears: [number, number][]; tail: [number, number, number]; body: number; /** Where the hand holds it. */ nape?: [number, number]; /** Ears that hang and swing a little by themselves. */ hang?: number; /** Where the head ends towards the back, if that is as high as the head. */ side?: number;
  /** A picture that is put together from the cells of its sheet: which place belongs to which leg (left of `split`, below `leg`: height and slope), to the eyes (`face`), where the paws lie and how high they go. */ parts?: { split: number; leg: [number, number]; face: [number, number, number, number]; paws: [number, number, number, number]; rise: number } }
export interface Bend {
  /** Height against the ground, 1 is as drawn. */ tall: number; /** Off the ground, in cells. */ up: number; /** Swing around the nape, radians. */ swing: number;
  breath: number; turn: number; dx: number; dy: number; gazeX: number; gazeY: number; earL: number; earR: number; tail: number; sway: number;
}
export const STILL: Bend = { tall: 1, up: 0, swing: 0, breath: 0, turn: 0, dx: 0, dy: 0, gazeX: 0, gazeY: 0, earL: 0, earR: 0, tail: 0, sway: 0 };

const VS = /* glsl */ `layout(location=0) in vec2 p; out vec2 v; uniform vec4 uSeen; void main(){ v = uSeen.xy + p*uSeen.zw; gl_Position = vec4(p.x*2.-1., 1.-p.y*2., 0., 1.); }`;
const FS = /* glsl */ `in vec2 v; out vec4 o; uniform sampler2D tA, tB; uniform vec4 uA, uB; uniform float uMix, uGround, uTall, uUp, uSwing, uBreath, uMid; uniform vec4 uHead, uMove, uEyeL, uEyeR; uniform vec2 uGaze, uNape; uniform vec4 uEars; uniform vec2 uFlick; uniform vec4 uTail; uniform float uSway, uSide; uniform vec2 uAside;
uniform vec4 uLeft, uRight, uFace, uKeys, uBody; uniform vec4 uPart, uLid, uPaws, uPress; uniform vec2 uBoard; // only for a sheet of parts
uniform vec4 uFitA, uFitB; // two drawings that follow each other: the first is stretched towards the outline of the second, which takes over half way
vec2 rot(vec2 q, float a){ float c = cos(a), s = sin(a); return vec2(q.x*c + q.y*s, -q.x*s + q.y*c); }
// The size of a texel is told, not guessed: at the edge of a cell guessing goes wrong and leaves hairlines.
vec4 cell(sampler2D t, vec4 c, vec2 q){ vec2 gx = dFdx(v)*c.zw*.66, gy = dFdy(v)*c.zw*.66; vec4 k = textureGrad(t, c.xy + clamp(q, .004, .996)*c.zw, gx, gy); vec2 e = step(vec2(.004), q)*step(q, vec2(.996)); return k*e.x*e.y; }
void main(){
  vec2 q = v; q.y += uUp; q = vec2(.5, uGround) + (q - vec2(.5 + uAside.x, uGround))/uAside.y;
  if (uSwing != 0.) q = uNape + rot(q - uNape, uSwing*(1. + .5*(q.y - .3)));
  q.y = uGround + (q.y - uGround)/uTall; q.x = .5 + (q.x - .5)*mix(1., uTall, .62);
  float h = clamp((uGround - q.y)/.75, 0., 1.2);
  q.x += uSway*h*h; // the whole of it leans, the paws stay
  float torso = smoothstep(uHead.w - .1, uHead.w + .06, q.y)*smoothstep(uGround, uGround - .14, q.y);
  q.y += uBreath*.0085*h; q.x = .5 + uMid + (q.x - .5 - uMid)*(1. - uBreath*.013*torso);
  float head = 1. - smoothstep(uHead.w - uHead.z, uHead.w + uHead.z, q.y);
  if (uSide > 0.) head *= 1. - smoothstep(uSide, uSide + .1, q.x);
  if (head > 0.) { vec2 k = q - uMove.xy*head; q = uHead.xy + rot(k - uHead.xy, uMove.z*head); }
  for (int i = 0; i < 2; i++) { vec2 e = i == 0 ? uEars.xy : uEars.zw; vec2 d = (q - e)/vec2(.085, .10); q.x += (i == 0 ? uFlick.x : -uFlick.y)*.03*exp(-dot(d, d)); q.y -= (i == 0 ? uFlick.x : uFlick.y)*.018*exp(-dot(d, d)); }
  { vec2 d = (q - uTail.xy)/uTail.z; q.y += uTail.w*.02*exp(-dot(d, d)*1.6); q.x += uTail.w*.012*exp(-dot(d, d)*1.6); }
  for (int i = 0; i < 2; i++) { vec4 e = i == 0 ? uEyeL : uEyeR; if (e.z <= 0.) continue; float d = length((q - e.xy)/e.zw); q -= uGaze*(1. - smoothstep(.42, .98, d)); }
  vec4 a = cell(tA, uA, q*uFitA.xy + uFitA.zw), b; q = q*uFitB.xy + uFitB.zw;
  if (uPart.w == 0.) b = cell(tB, uB, q);
  else {
    // While the keyboard comes or goes it is a picture of its own, and the paws hang over the bare ground. Otherwise a paw is drawn at six
    // heights: what lies between them is a small push, and so is a key that goes down.
    for (int i = 0; i < 2; i++) { vec2 e = i == 0 ? uPaws.xy : uPaws.zw; vec2 d = (q - e)/vec2(.075, .06); q.y += (i == 0 ? uPress.x : uPress.y)*exp(-dot(d, d)); }
    bool low = q.y > uPart.y - uPart.z*max(0., q.x - uPart.x), lid = q.x > uLid.x && q.x < uLid.z && q.y > uLid.y && q.y < uLid.w;
    b = cell(tB, low ? uBoard.x > 0. ? uBody : q.x < uPart.x ? uLeft : uRight : lid ? uFace : uB, q);
    if (uBoard.x > 0.) { vec4 k = cell(tB, uKeys, q + vec2(.4, -.9)*uBoard.x)*uBoard.y; b = k + b*(1. - k.a); }
  }
  o = mix(a, b, uMix);
}`;

interface Sheet { tex: WebGLTexture; used: number; hit: Uint8Array; w: number; h: number }
const HIT = 48; type Box = [number, number, number, number];
export class CatView {
  readonly gl: GL; private readonly p: Prog; private readonly one: ReturnType<typeof grid>; private readonly sheets = new Map<string, Sheet>(); private readonly asked = new Map<string, Promise<boolean>>(); private lost = false;
  /** What is being played: these are not put away. */ keep: ReadonlySet<string> = new Set(); /** What has to be at hand within a frame. */ pins: ReadonlySet<string> = new Set();
  /** At the keyboard they take more room than anywhere else. Where there is little they move aside then, by a share of the cell, and get a little smaller. */ aside: [x: number, size: number] = [0, 1]; private room(f: Frame): [number, number] { return f[0] === 'type' || f[0] === 'flop' ? this.aside : [0, 1]; }
  /** The system took the graphics memory away. */ onLost: () => void = () => {};
  readonly canvas: HTMLCanvasElement; readonly book: Sheets; private readonly base: string;
  static async open(canvas: HTMLCanvasElement, who: string): Promise<CatView> { const base = `${ART}/pet/${who}`, book = await (await fetch(`${base}/pet.json`)).json() as Sheets; return new CatView(canvas, book, base); }
  private constructor(canvas: HTMLCanvasElement, book: Sheets, base: string) {
    this.canvas = canvas; this.book = book; this.base = base;
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' }); if (!gl) throw new Error('no webgl2');
    this.gl = gl; gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.disable(gl.BLEND); this.p = program(gl, VS, FS); this.one = grid(gl, 1, 1);
    canvas.addEventListener('webglcontextlost', () => { if (this.lost) return; this.lost = true; this.onLost(); });
  }
  get dog(): boolean { return this.base.includes('/dog-'); }
  get gone(): boolean { return this.lost; }
  has(set: string): boolean { return this.sheets.has(set); }
  /** Brings a sheet in, no larger than it is shown: at the middle size a sheet takes 3 to 11 MB. Five of them stay. */
  need(set: string): Promise<boolean> {
    if (this.sheets.has(set)) { this.sheets.get(set)!.used = performance.now(); return Promise.resolve(true); }
    return this.asked.get(set) ?? this.bring(set);
  }
  /** On a screen with finer or coarser points: every sheet comes again in the size it has there, and until then the old one will do. */
  fit(w: number, h: number): void { if (this.canvas.width === w && this.canvas.height === h) return; Object.assign(this.canvas, { width: w, height: h }); for (const set of this.sheets.keys()) void this.bring(set); }
  private bring(set: string): Promise<boolean> {
    const a = (async () => {
      const r = await fetch(`${this.base}/${set}.webp`); if (!r.ok) return false; const [, cols, rows] = this.book.sets[set], cell = Math.min(this.book.cell, Math.ceil(this.canvas.width / 16) * 16), b = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none', ...(cell < this.book.cell && { resizeWidth: cell * cols, resizeHeight: cell * rows, resizeQuality: 'high' as const }) }); if (this.lost) { b.close(); return false; }
      const c = new OffscreenCanvas(cols * HIT, rows * HIT), g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(b, 0, 0, c.width, c.height); const px = g.getImageData(0, 0, c.width, c.height).data, hit = new Uint8Array(c.width * c.height); for (let i = 0; i < hit.length; i++) hit[i] = px[i * 4 + 3];
      const was = this.sheets.get(set); if (was) this.gl.deleteTexture(was.tex); this.sheets.set(set, { tex: texture(this.gl, b, false), used: performance.now(), hit, w: c.width, h: c.height }); b.close();
      for (const [old] of [...this.sheets].filter(([n]) => n !== set && !this.keep.has(n) && !this.pins.has(n)).sort((x, y) => x[1].used - y[1].used).slice(0, Math.max(0, this.sheets.size - 5 - this.pins.size))) { this.gl.deleteTexture(this.sheets.get(old)!.tex); this.sheets.delete(old); }
      return true;
    })().catch(() => false).finally(() => this.asked.delete(set)); this.asked.set(set, a); return a;
  }
  private place([set, n]: Frame): [number, number, number, number] { const [, cols, rows] = this.book.sets[set]; return [n % cols / cols, Math.floor(n / cols) / rows, 1 / cols, 1 / rows]; }
  /** Is there fur at this place of a cell? */
  fur(f: Frame, x: number, y: number): boolean {
    const [set, n] = f, [by, size] = this.room(f); x = .5 + (x - .5 - by) / size; y = this.book.ground + (y - this.book.ground) / size; const s = this.sheets.get(set); if (!s || x < 0 || x >= 1 || y < 0 || y >= 1) return false; const [, cols] = this.book.sets[set]; return s.hit[(Math.floor(n / cols) * HIT + Math.floor(y * HIT)) * s.w + n % cols * HIT + Math.floor(x * HIT)] > 60;
  }
  /** The box a drawing fills in its cell, without the thin tips of ears and tails. */
  private readonly boxes = new Map<string, Box>(); private box([set, n]: Frame): Box {
    const id = `${set}${n}`, s = this.sheets.get(set), known = this.boxes.get(id); if (known || !s) return known ?? [0, 0, 1, 1]; const [, cols] = this.book.sets[set], X = new Uint8Array(HIT), Y = new Uint8Array(HIT), at = Math.floor(n / cols) * HIT * s.w + n % cols * HIT;
    for (let y = 0; y < HIT; y++) for (let x = 0; x < HIT; x++) if (s.hit[at + y * s.w + x] > 60) { X[x]++; Y[y]++; } const lo = (a: Uint8Array) => Math.max(0, a.findIndex((v) => v > 3)), hi = (a: Uint8Array) => { let i = HIT - 1; while (i > 0 && a[i] < 4) i--; return i + 1; }, b: Box = [lo(X) / HIT, lo(Y) / HIT, hi(X) / HIT, hi(Y) / HIT]; this.boxes.set(id, b); return b;
  }
  /** `seen`: the part of the cell the canvas shows; above 0 lies room for a jump. `desk`: what the parts of `b` do, if it has any. */
  draw(a: Frame, b: Frame, mix: number, k: Bend, seen: [number, number, number, number], desk?: Desk): void {
    const A = this.sheets.get(a[0]), B = this.sheets.get(b[0]) ?? A; if (!A || !B || this.lost) return; const now = performance.now(); A.used = B.used = now;
    const { gl, p } = this, jump = mix < 1 && a[0] !== b[0] && this.sheets.has(a[0]), r = this.book.rigs[jump && mix < .5 ? a[0] : b[0]], e = (i: number): [number, number, number, number] => r.eyes[i] ?? [0, 0, 0, 0]; gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); p.use();
    p.tex('tA', 0, A.tex); p.tex('tB', 1, B.tex); p.f('uA', ...this.place(A === B && !this.sheets.has(a[0]) ? b : a)); p.f('uB', ...this.place(this.sheets.has(b[0]) ? b : a)); p.f('uMix', jump ? +(mix >= .5) : mix); p.f('uSeen', ...seen); p.f('uGround', this.book.ground);
    p.f('uTall', k.tall); p.f('uUp', k.up); p.f('uSwing', k.swing); p.f('uBreath', k.breath); p.f('uMid', r.body); p.f('uHead', ...r.head, r.band, r.neck); p.f('uMove', k.dx, k.dy, k.turn, 0); p.f('uEyeL', ...e(0)); p.f('uEyeR', ...e(1)); const g = (r.eyes[0]?.[2] ?? 0) / .047; p.f('uGaze', k.gazeX * g, k.gazeY * g); p.f('uNape', ...(r.nape ?? [.5, .07])); p.f('uEars', ...r.ears[0], ...r.ears[1]); p.f('uFlick', k.earL, k.earR); p.f('uTail', ...r.tail, k.tail); p.f('uSway', k.sway); p.f('uSide', r.side ?? 0); { const v = this.room(a), w = this.room(b); p.f('uAside', v[0] + (w[0] - v[0]) * mix, v[1] + (w[1] - v[1]) * mix); }
    if (jump) { const f = this.box(a), t = this.box(desk && desk.board < 1 ? [b[0], BODY] : b), u = mix * mix * (3 - 2 * mix), m = f.map((v, i) => v + (t[i] - v) * u), fit = (c: Box) => { const x = (c[2] - c[0]) / (m[2] - m[0]), y = (c[3] - c[1]) / (m[3] - m[1]); return [x, y, c[0] - m[0] * x, c[1] - m[1] * y] as const; }; p.f('uFitA', ...fit(f)); p.f('uFitB', ...fit(t)); } else { p.f('uFitA', 1, 1, 0, 0); p.f('uFitB', 1, 1, 0, 0); }
    const w = desk && this.sheets.has(b[0]) ? this.book.rigs[b[0]].parts : undefined; p.f('uPart', ...(w ? [w.split, ...w.leg, 1] as const : [0, 0, 0, 0] as const)); if (w && desk) { const c = (n: number) => this.place([b[0], n]), away = 1 - desk.board;
      p.f('uB', ...c(desk.head)); p.f('uFace', ...c(desk.eyes)); p.f('uLeft', ...c(desk.left)); p.f('uRight', ...c(desk.right)); p.f('uBody', ...c(BODY)); p.f('uKeys', ...c(KEYS)); p.f('uLid', ...w.face);
      p.f('uPaws', w.paws[0], w.paws[1] - w.rise * (desk.left ? .5 : 0), w.paws[2], w.paws[3] - w.rise * (desk.right ? .5 : 0)); p.f('uPress', desk.rest[0] * w.rise - desk.key[0] * .0085, desk.rest[1] * w.rise - desk.key[1] * .0085, 0, 0); p.f('uBoard', away * away * .07, Math.min(1, desk.board * 1.6)); }
    this.one.draw();
  }
  close(): void { for (const s of this.sheets.values()) this.gl.deleteTexture(s.tex); this.sheets.clear(); this.p.drop(); this.lost = true; this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
