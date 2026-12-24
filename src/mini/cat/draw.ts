// The cat on a small transparent canvas: one sheet of drawings at a time, bent a little in the shader so that it lives between them.
import { program, texture, grid, type GL, type Prog } from '../../stage/gl.ts';
import { ART } from '../../stage/art.ts';
import type { Frame } from './acts.ts';

export interface Sheets { cell: number; ground: number; sets: Record<string, [frames: number, cols: number, rows: number]>; rigs: Record<string, Rig> }
/** Where things are in a cell, 0…1 from the top left. */
export interface Rig { neck: number; band: number; head: [number, number]; eyes: [number, number, number, number][]; ears: [number, number][]; tail: [number, number, number]; body: number; /** Where the hand holds it. */ nape?: [number, number]; /** Ears that hang and swing a little by themselves. */ hang?: number }
export interface Bend {
  /** Height against the ground, 1 is as drawn. */ tall: number; /** Off the ground, in cells. */ up: number; /** Swing around the nape, radians. */ swing: number;
  breath: number; turn: number; dx: number; dy: number; gazeX: number; gazeY: number; earL: number; earR: number; tail: number; sway: number;
}
export const STILL: Bend = { tall: 1, up: 0, swing: 0, breath: 0, turn: 0, dx: 0, dy: 0, gazeX: 0, gazeY: 0, earL: 0, earR: 0, tail: 0, sway: 0 };

const VS = /* glsl */ `layout(location=0) in vec2 p; out vec2 v; uniform vec4 uSeen; void main(){ v = uSeen.xy + p*uSeen.zw; gl_Position = vec4(p.x*2.-1., 1.-p.y*2., 0., 1.); }`;
const FS = /* glsl */ `in vec2 v; out vec4 o; uniform sampler2D tA, tB; uniform vec4 uA, uB; uniform float uMix, uGround, uTall, uUp, uSwing, uBreath, uBody; uniform vec4 uHead, uMove, uEyeL, uEyeR; uniform vec2 uGaze, uNape; uniform vec4 uEars; uniform vec2 uFlick; uniform vec4 uTail; uniform float uSway;
vec2 rot(vec2 q, float a){ float c = cos(a), s = sin(a); return vec2(q.x*c + q.y*s, -q.x*s + q.y*c); }
// The size of a texel is told, not guessed: at the edge of a cell guessing goes wrong and leaves hairlines.
vec4 cell(sampler2D t, vec4 c, vec2 q){ vec2 gx = dFdx(v)*c.zw*.66, gy = dFdy(v)*c.zw*.66; vec4 k = textureGrad(t, c.xy + clamp(q, .004, .996)*c.zw, gx, gy); vec2 e = step(vec2(.004), q)*step(q, vec2(.996)); return k*e.x*e.y; }
void main(){
  vec2 q = v; q.y += uUp;
  if (uSwing != 0.) q = uNape + rot(q - uNape, uSwing*(1. + .5*(q.y - .3)));
  q.y = uGround + (q.y - uGround)/uTall; q.x = .5 + (q.x - .5)*mix(1., uTall, .62);
  float h = clamp((uGround - q.y)/.75, 0., 1.2);
  q.x += uSway*h*h; // the whole of it leans, the paws stay
  float torso = smoothstep(uHead.w - .1, uHead.w + .06, q.y)*smoothstep(uGround, uGround - .14, q.y);
  q.y += uBreath*.0085*h; q.x = .5 + uBody + (q.x - .5 - uBody)*(1. - uBreath*.013*torso);
  float head = 1. - smoothstep(uHead.w - uHead.z, uHead.w + uHead.z, q.y);
  if (head > 0.) { vec2 k = q - uMove.xy*head; q = uHead.xy + rot(k - uHead.xy, uMove.z*head); }
  for (int i = 0; i < 2; i++) { vec2 e = i == 0 ? uEars.xy : uEars.zw; vec2 d = (q - e)/vec2(.085, .10); q.x += (i == 0 ? uFlick.x : -uFlick.y)*.03*exp(-dot(d, d)); q.y -= (i == 0 ? uFlick.x : uFlick.y)*.018*exp(-dot(d, d)); }
  { vec2 d = (q - uTail.xy)/uTail.z; q.y += uTail.w*.02*exp(-dot(d, d)*1.6); q.x += uTail.w*.012*exp(-dot(d, d)*1.6); }
  for (int i = 0; i < 2; i++) { vec4 e = i == 0 ? uEyeL : uEyeR; if (e.z <= 0.) continue; float d = length((q - e.xy)/e.zw); q -= uGaze*(1. - smoothstep(.42, .98, d)); }
  o = mix(cell(tA, uA, q), cell(tB, uB, q), uMix);
}`;

interface Sheet { tex: WebGLTexture; used: number; hit: Uint8Array; w: number; h: number }
const HIT = 48;
export class CatView {
  readonly gl: GL; private readonly p: Prog; private readonly one: ReturnType<typeof grid>; private readonly sheets = new Map<string, Sheet>(); private readonly asked = new Map<string, Promise<boolean>>(); private lost = false;
  /** What is being played: these are not put away. */ keep: ReadonlySet<string> = new Set();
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
    let a = this.asked.get(set); if (a) return a;
    a = (async () => {
      const r = await fetch(`${this.base}/${set}.webp`); if (!r.ok) return false; const [, cols, rows] = this.book.sets[set], cell = Math.min(this.book.cell, Math.ceil(this.canvas.width / 16) * 16), b = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none', ...(cell < this.book.cell && { resizeWidth: cell * cols, resizeHeight: cell * rows, resizeQuality: 'high' as const }) }); if (this.lost) { b.close(); return false; }
      const c = new OffscreenCanvas(cols * HIT, rows * HIT), g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(b, 0, 0, c.width, c.height); const px = g.getImageData(0, 0, c.width, c.height).data, hit = new Uint8Array(c.width * c.height); for (let i = 0; i < hit.length; i++) hit[i] = px[i * 4 + 3];
      this.sheets.set(set, { tex: texture(this.gl, b, false), used: performance.now(), hit, w: c.width, h: c.height }); b.close();
      for (const [old] of [...this.sheets].filter(([n]) => n !== set && !this.keep.has(n)).sort((x, y) => x[1].used - y[1].used).slice(0, Math.max(0, this.sheets.size - 5))) { this.gl.deleteTexture(this.sheets.get(old)!.tex); this.sheets.delete(old); }
      return true;
    })().catch(() => false).finally(() => this.asked.delete(set)); this.asked.set(set, a); return a;
  }
  private place([set, n]: Frame): [number, number, number, number] { const [, cols, rows] = this.book.sets[set]; return [n % cols / cols, Math.floor(n / cols) / rows, 1 / cols, 1 / rows]; }
  /** Is there fur at this place of a cell? */
  fur([set, n]: Frame, x: number, y: number): boolean {
    const s = this.sheets.get(set); if (!s || x < 0 || x >= 1 || y < 0 || y >= 1) return false; const [, cols] = this.book.sets[set]; return s.hit[(Math.floor(n / cols) * HIT + Math.floor(y * HIT)) * s.w + n % cols * HIT + Math.floor(x * HIT)] > 60;
  }
  /** `seen`: the part of the cell the canvas shows; above 0 lies room for a jump. */
  draw(a: Frame, b: Frame, mix: number, k: Bend, seen: [number, number, number, number]): void {
    const A = this.sheets.get(a[0]), B = this.sheets.get(b[0]) ?? A; if (!A || !B || this.lost) return; const now = performance.now(); A.used = B.used = now;
    const { gl, p } = this, r = this.book.rigs[b[0]], e = (i: number): [number, number, number, number] => r.eyes[i] ?? [0, 0, 0, 0]; gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); p.use();
    p.tex('tA', 0, A.tex); p.tex('tB', 1, B.tex); p.f('uA', ...this.place(A === B && !this.sheets.has(a[0]) ? b : a)); p.f('uB', ...this.place(this.sheets.has(b[0]) ? b : a)); p.f('uMix', mix); p.f('uSeen', ...seen); p.f('uGround', this.book.ground);
    p.f('uTall', k.tall); p.f('uUp', k.up); p.f('uSwing', k.swing); p.f('uBreath', k.breath); p.f('uBody', r.body); p.f('uHead', ...r.head, r.band, r.neck); p.f('uMove', k.dx, k.dy, k.turn, 0); p.f('uEyeL', ...e(0)); p.f('uEyeR', ...e(1)); const g = (r.eyes[0]?.[2] ?? 0) / .047; p.f('uGaze', k.gazeX * g, k.gazeY * g); p.f('uNape', ...(r.nape ?? [.5, .07])); p.f('uEars', ...r.ears[0], ...r.ears[1]); p.f('uFlick', k.earL, k.earR); p.f('uTail', ...r.tail, k.tail); p.f('uSway', k.sway); this.one.draw();
  }
  close(): void { for (const s of this.sheets.values()) this.gl.deleteTexture(s.tex); this.sheets.clear(); this.p.drop(); this.lost = true; this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
