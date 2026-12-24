// The two things in the player that are drawn: a cover that has run like wet ink until only its colours are left, and a record that turns under the lamp.
import { program, refill, texture, type GL, type Prog } from '../stage/gl.ts';
import { calmHue, hexToLch, lchToHex } from '../lib/tint.ts';

const VS = 'const vec2 P[3] = vec2[3](vec2(-1., -1.), vec2(3., -1.), vec2(-1., 3.)); void main() { gl_Position = vec4(P[gl_VertexID], 0., 1.); }';
/** The picture a cover becomes before it runs: so many pixels a side. */
const DROPS = 20;

/** Reads a cover into a few drops of colour. The cabin has no green: leaves turn to olive. */
function drops(img: CanvasImageSource): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = DROPS; const g = c.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, DROPS, DROPS);
  const d = g.getImageData(0, 0, DROPS, DROPS), a = d.data; for (let i = 0; i < a.length; i += 4) {
    const hex = `#${[a[i], a[i + 1], a[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`, [L, C, h] = hexToLch(hex), n = calmHue(h), out = lchToHex(L, n === h ? C : C * .8, n); const v = parseInt(out.slice(1), 16); a[i] = v >> 16; a[i + 1] = (v >> 8) & 255; a[i + 2] = v & 255; a[i + 3] = 255;
  } g.putImageData(d, 0, 0); return c;
}

const FLUID = `out vec4 o; uniform sampler2D tNew, tOld; uniform float uMix, uT; uniform vec2 uRes;
const float N = ${DROPS}.;
/* Sixteen drops round each point, weighed softly: no square of the small picture can be seen. */
vec4 cub(float v) { vec4 n = vec4(1., 2., 3., 4.) - v, s = n * n * n; float x = s.x, y = s.y - 4. * s.x, z = s.z - 4. * s.y + 6. * s.x; return vec4(x, y, z, 6. - x - y - z) / 6.; }
vec3 soft(sampler2D t, vec2 uv) { uv = uv * N - .5; vec2 f = fract(uv); uv -= f; vec4 a = cub(f.x), b = cub(f.y), c = uv.xxyy + vec2(-.5, 1.5).xyxy, s = vec4(a.xz + a.yw, b.xz + b.yw), p = (c + vec4(a.yw, b.yw) / s) / N; float x = s.x / (s.x + s.y), y = s.z / (s.z + s.w); return mix(mix(texture(t, p.yw).rgb, texture(t, p.xw).rgb, x), mix(texture(t, p.yz).rgb, texture(t, p.xz).rgb, x), y); }
vec2 fold(vec2 p) { return abs(mod(p + 1., 2.) - 1.); }
vec3 look(sampler2D t, vec2 p) {
  float a = uT * .021, b = -uT * .013; vec2 w = vec2(sin(p.y * 2.1 + uT * .11), cos(p.x * 1.8 - uT * .09)) * .22, q = p + w;
  vec3 x = soft(t, fold(mat2(cos(a), sin(a), -sin(a), cos(a)) * q * .62 + .5)), y = soft(t, fold(mat2(cos(b), sin(b), -sin(b), cos(b)) * (q.yx * vec2(1., -1.)) * .40 + vec2(.42, .55)));
  return mix(x, y, smoothstep(-.55, .75, sin(p.x * 1.3 + p.y * 1.7 + uT * .05)));
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 p = (gl_FragCoord.xy / uRes - .5) * vec2(1., uRes.y / uRes.x) * 1.15; vec3 c = mix(look(tOld, p), look(tNew, p), uMix);
  float l = dot(c, vec3(.3, .59, .11)); c = max(vec3(0.), l + (c - l) * 1.32); vec3 e = pow(c, vec3(2.2)); float y = dot(e, vec3(.2126, .7152, .0722)) + 1e-4, cap = .135, to = cap * (1. - exp(-y / cap * 1.15)) + .006; // white words are written on it: however bright a cover is, this never gets brighter than they can bear
  c = pow(e * to / y, vec3(1. / 2.2)); float m = max(c.r, max(c.g, c.b)); if (m > 1.) c /= m; o = vec4(c + (hash(gl_FragCoord.xy) - .5) / 170., 1.);
}`;

const DISC = `out vec4 o; uniform vec2 uRes; uniform float uK, uSpin, uMix; uniform vec2 uAt; uniform sampler2D tNew, tOld; uniform vec3 uGround;
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float noise(float x) { float i = floor(x), f = fract(x); return mix(hash(i), hash(i + 1.), f * f * (3. - 2. * f)); }
float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
const float R = 172., LABEL = 61., PI = 3.14159265;
void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uK, p = px - uAt; float r = length(p), a = atan(p.y, p.x), e = 1. / uK;
  /* The table under the lamp, which hangs on the upper left. */
  vec2 q = px / 400.; float lamp = exp(-dot(q - vec2(.12, .02), q - vec2(.12, .02)) * 1.1); vec3 c = uGround * (.72 + .75 * lamp) + vec3(1., .82, .58) * .035 * lamp; c += (grain(px * uK) - .5) * .012;
  c *= 1. - .62 * smoothstep(34., -6., length(p - vec2(7., 12.)) - R - 6.); /* its shadow */
  /* The platter: a bright rim with dots that stand still when it turns as it should. */
  float rim = smoothstep(e, -e, r - R - 8.); float metal = .30 + .34 * pow(.5 + .5 * cos(a - 3.95), 3.) + .16 * pow(.5 + .5 * cos(a - .7), 6.); vec3 steel = vec3(1., .92, .80) * metal; float dots = smoothstep(.42, .28, length(vec2((fract((a - uSpin) / (2. * PI) * 120.) - .5) * 2. * PI * (R + 5.) / 120. / 3.2, (r - R - 5.) / 3.))); steel *= 1. - .62 * dots; steel *= .82 + .18 * smoothstep(R + 8., R + 6., r);
  c = mix(c, steel, rim);
  /* The record. Its grooves throw the light into two narrow fans that stand still while it turns; the bands between the songs are smooth. */
  float disc = smoothstep(e, -e, r - R); if (disc > 0.) {
    float n = noise(r * 1.9) * .5 + noise(r * .47 + 9.) * .5, wob = noise(r * .9 + 40.) - .5, run = r + .35 * sin(a - uSpin); float gap = 0.; for (int i = 0; i < 5; i++) { float g = 78. + float(i) * 17.5 + hash(float(i) + 3.) * 7.; gap = max(gap, smoothstep(1.3, .3, abs(run - g))); }
    float edge = smoothstep(R - 7., R - 5., r), dead = smoothstep(LABEL + 12., LABEL + 9., r), groove = (1. - edge) * (1. - dead) * (1. - .8 * gap);
    float f1 = pow(abs(cos(a - 3.93 + wob * .10)), 22.), f2 = pow(abs(cos(a - 2.62 + wob * .16)), 60.), far = smoothstep(LABEL, R, r); vec3 v = vec3(.036, .033, .031) + vec3(.018) * n * groove;
    v += (vec3(1., .86, .66) * f1 * .30 + vec3(.72, .80, 1.) * f2 * .12) * (.42 + .75 * n) * groove * (.55 + .6 * far); v += vec3(1., .88, .70) * (.10 * pow(.5 + .5 * cos(a - 3.93), 4.)) * (edge + dead) ; v += vec3(1., .9, .75) * .34 * smoothstep(1.6, 0., abs(r - R + 1.4)) * pow(.5 + .5 * cos(a - 3.93), 2.);
    /* The label is the cover. */
    float s = sin(-uSpin), k = cos(uSpin); vec2 u = mat2(k, s, -s, k) * p / LABEL * .5 + .5; vec3 l = mix(texture(tOld, u).rgb, texture(tNew, u).rgb, uMix) * (.80 + .26 * pow(.5 + .5 * cos(a - 3.93), 2.)); l *= 1. - .34 * smoothstep(1.4, .2, abs(r - LABEL * .33)); v = mix(v, l, smoothstep(e, -e, r - LABEL));
    v *= 1. - .5 * smoothstep(2.4, 0., abs(r - LABEL - .6)); v = mix(v, vec3(.05), smoothstep(e, -e, r - 6.2)); v = mix(v, vec3(.86, .80, .70) * (.55 + .5 * pow(.5 + .5 * cos(a - 3.93), 2.)), smoothstep(e, -e, r - 4.2));
    c = mix(c, v, disc);
  }
  o = vec4(c, 1.);
}`;

const rgb = (hex: string): [number, number, number] => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const calm = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-reduced-motion: reduce)');

/** A canvas with one picture on it that melts into the next one. It draws while something in it moves, and only as often as that needs. */
class Sheet {
  readonly canvas: HTMLCanvasElement; protected gl: GL; protected prog: Prog; private a: WebGLTexture; private b: WebGLTexture; private has = false; protected mix = 1; private raf = 0; private last = 0; private src: unknown; protected plays = false; private seen = true; private gone = false; private readonly gap: number;
  constructor(canvas: HTMLCanvasElement, fs: string, fps: number) {
    this.canvas = canvas; const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' }); if (!gl) throw new Error('no webgl2'); this.gl = gl; this.gap = 1000 / fps - 2; this.prog = program(gl, VS, fs); this.a = texture(gl); this.b = texture(gl); gl.bindVertexArray(gl.createVertexArray());
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault()); canvas.style.visibility = 'hidden'; // black until the first cover is there
  }
  protected ready(img: TexImageSource): TexImageSource { return img; }
  protected mip = false;
  /** Another cover. The first one is simply there. */
  show(img: TexImageSource & CanvasImageSource, key: unknown): void { if (key === this.src || this.gone) return; this.src = key; const t = this.a; this.a = this.b; this.b = t; this.gl.activeTexture(this.gl.TEXTURE0); refill(this.gl, t, this.ready(img), this.mip); this.mix = this.has ? 0 : 1; this.has = true; this.wake(); }
  set(plays: boolean, seen: boolean): void { this.plays = plays; this.seen = seen; this.wake(); }
  size(w: number, h: number): void { if (w < 1 || h < 1 || (this.canvas.width === w && this.canvas.height === h)) return; this.canvas.width = w; this.canvas.height = h; this.draw(); }
  wake(): void { if (!this.raf && this.seen && !this.gone) { this.last = 0; this.raf = requestAnimationFrame(this.tick); } }
  drop(): void { this.gone = true; cancelAnimationFrame(this.raf); this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  private tick = (now: number) => {
    this.raf = 0; if (!this.seen || this.gone) return; if (this.last && now - this.last < this.gap) { this.raf = requestAnimationFrame(this.tick); return; }
    const dt = this.last ? Math.min(.1, (now - this.last) / 1000) : 1 / 60; this.last = now; if (this.mix < 1) this.mix = Math.min(1, this.mix + dt / .8); const on = this.move(dt); this.draw(); if (on || this.mix < 1) this.raf = requestAnimationFrame(this.tick);
  };
  /** Moves on by so many seconds. Answers whether it goes on moving. */
  protected move(_dt: number): boolean { return false; }
  protected values(): void {}
  draw(): void { if (!this.has || this.gl.isContextLost()) return; const { gl, prog: p } = this, m = this.mix; gl.viewport(0, 0, this.canvas.width, this.canvas.height); p.use(); p.tex('tNew', 0, this.b); p.tex('tOld', 1, this.a); p.f('uMix', m * m * (3 - 2 * m)); p.f('uRes', this.canvas.width, this.canvas.height); this.values(); gl.drawArrays(gl.TRIANGLES, 0, 3); this.canvas.style.visibility = ''; }
}

export class Fluid extends Sheet {
  private t = Math.random() * 400; private v = 0;
  constructor(c: HTMLCanvasElement) { super(c, FLUID, 24); }
  protected override ready(img: TexImageSource): TexImageSource { return drops(img as CanvasImageSource); }
  protected override move(dt: number): boolean { const to = this.plays && !calm?.matches ? 1 : 0; this.v += (to - this.v) * Math.min(1, dt * 1.6); if (!to && this.v < .02) this.v = 0; this.t += dt * this.v; return this.v > 0; }
  protected override values(): void { this.prog.f('uT', this.t); }
}

/** One turn takes 1.8 seconds, as on a real one. */
const TURN = 2 * Math.PI / 1.8;
export class Record extends Sheet {
  protected override mip = true; private spin = 0; private v = 0; private ground: [number, number, number] = [.1, .09, .08]; private at: [number, number] = [0, 0]; private k = 1;
  constructor(c: HTMLCanvasElement) { super(c, DISC, 60); }
  lay(at: [number, number], k: number, ground: string): void { this.at = at; this.k = k; this.ground = rgb(ground); this.draw(); }
  protected override move(dt: number): boolean { const to = this.plays && !calm?.matches ? TURN : 0; this.v += (to - this.v) * Math.min(1, dt * (to ? 2.4 : 1.7)); if (!to && this.v < .03) this.v = 0; this.spin = (this.spin + this.v * dt) % (Math.PI * 2); return this.v > 0; }
  protected override values(): void { const p = this.prog; p.f('uAt', ...this.at); p.f('uK', this.k); p.f('uSpin', this.spin); p.f('uGround', ...this.ground); }
}
