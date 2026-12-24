// Draws the glass over the finished picture: takes a copy of what lies behind it, with all smaller sizes, and bends that. The painting itself is not touched.
import type { Seen, Stage } from '../../stage/stage.ts';
import type { SceneId } from '../../stage/types.ts';
import { grid, program, texture, type GL, type Prog } from '../../stage/gl.ts';
import { dock, glass } from './body.ts';
import { BEAD, FOOT, ROUND, ROW } from './shape.ts';
import { GRAINS, MOST } from './snow.ts';
import { GLASS_FS, GLASS_VS } from './glsl.ts';
import { glow } from './glow.ts';
import { FIRE, GLOW, LAMP, LAMPS, OPEN_SKY, type Rgb } from './lights.ts';

interface Copy { tex: WebGLTexture; f: WebGLFramebuffer; w: number; h: number }
type Four = [number, number, number, number];
const mix = (a: number, b: number, t: number) => a + (b - a) * t, blend = (a: Rgb, b: Rgb, t: number) => a.map((v, i) => mix(v, b[i], t)) as Rgb, up = (v: number, n: number) => Math.ceil(v / n) * n;
/** The light of a room: lamp and window, each [x, y, strength, depth] with its colour. */
interface Lit { l0: Four; l1: Four; c0: Rgb; c1: Rgb; wet: number; mist: number }

export class Glass {
  private readonly st: Stage; private readonly gl: GL; private readonly body: Prog; private readonly one; private copies: Copy[] = []; private t = 0; private flick = 0; private wet = -1; private mist = 0;
  /** Snow that has settled on it, for every room on screen. */ private caps = new Map<SceneId, number>(); /** How thick it lay when it broke. */ private lay = 0;
  constructor(st: Stage) { const gl = st.chip; this.st = st; this.gl = gl; this.body = program(gl, GLASS_VS, GLASS_FS); this.one = grid(gl, 1, 1); }

  /** Copies a part of the window. Edges fall on whole pixels, so the copy at its full size is the picture itself. */
  private copy(n: number, x: number, y: number, w: number, h: number, share = 1): Four {
    const gl = this.gl, can = this.st.canvas, d = can.width / this.st.size[0], H = can.height, X = Math.max(0, Math.round(x * d)), Y = Math.max(0, Math.round(y * d)), pw = Math.min(can.width - X, Math.round(w * d)), ph = Math.min(H - Y, Math.round(h * d)), tw = Math.max(1, Math.round(pw * share)), th = Math.max(1, Math.round(ph * share));
    let c = this.copies[n]; if (!c) { const t = texture(gl, null, true); c = this.copies[n] = { tex: t, f: gl.createFramebuffer()!, w: 0, h: 0 }; }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, c.tex); if (c.w !== tw || c.h !== th) { c.w = tw; c.h = th; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, c.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c.tex, 0); }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, c.f); gl.blitFramebuffer(X, H - Y - ph, X + pw, H - Y, 0, 0, tw, th, gl.COLOR_BUFFER_BIT, share < 1 ? gl.LINEAR : gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.generateMipmap(gl.TEXTURE_2D);
    return [X / d, Y / d, pw / d, ph / d];
  }

  /** The light of one room as it is now: day, dusk, night and the lamp melt into each other as the pictures do. */
  private light(s: Seen): Lit {
    const { wish: w, spin, stir } = this.st, at = LAMPS[s.id], fire = at.lamp.warm ?? 0, A = GLOW[s.from], B = GLOW[s.to], free = OPEN_SKY.has(s.id), H = this.st.size[1];
    const { dim } = GLOW, out = stir.dark, alight = mix(fire ? .9 : mix(A.lamp, B.lamp, s.mix), dim.lamp, out), sky = mix(mix(A.window, B.window, s.mix), dim.window, out), hue = blend(blend(A.sky, B.sky, s.mix), dim.sky, out), l0 = s.at(...at.lamp.at), l1 = s.at(...at.window);
    l0[0] += (Math.sin(this.t * 1.7) + Math.sin(this.t * 2.9 + 1)) * 70 * fire; // fire never stands still
    const turn = s.id === 'listen' || s.id === 'desk' ? stir.turn * Math.max(0, Math.cos(spin)) ** 12 * .30 : 0; // the record throws the light of the lamp about once every turn
    const runs = s.id === 'train' && stir.lamp != null && s.to !== 'day', shine = runs ? 2 * Math.sin(Math.min(1, Math.max(0, (1500 - stir.lamp!) / 1800)) * Math.PI) : 0; if (runs) { l1[0] = s.at(stir.lamp!, 0)[0]; l1[1] = H - 250; }
    return { l0: [...l0, Math.max(0, alight * (1 + this.flick * .55 + turn)), 250], l1: [...l1, sky + shine, 330], c0: blend(LAMP, FIRE, fire), c1: runs ? blend(hue, LAMP, Math.min(1, shine)) : hue, wet: w.rain * (free ? 1 : .55), mist: s.id === 'brew' ? w.steam * .8 : 0 };
  }

  draw(dt: number): void {
    dock.step(dt); const st = this.st, gl = this.gl, [W, H] = st.size, d = st.canvas.width / W, g = glass, w = st.wish, rooms = st.seen; if (!rooms.length) return; this.t += dt;
    const under = g.up > .003, named = g.tab[2] > .004; if (!under && !named) return; gl.disable(gl.BLEND); this.copy(0, 0, 0, W, H, .25 / Math.max(1, d / 1.5));
    // While two rooms change places, light and weather go over from one to the other with the pictures.
    const [now, old] = rooms, { flame } = LAMPS[now.id].lamp; this.flick += ((flame == null ? 0 : now.flame(flame)) - this.flick) * Math.min(1, dt * 16); let L = this.light(now); if (old) { const O = this.light(old), k = old.share, four = (a: Four, b: Four) => a.map((v, i) => mix(v, b[i], k)) as Four; L = { l0: four(L.l0, O.l0), l1: four(L.l1, O.l1), c0: blend(L.c0, O.c0, k), c1: blend(L.c1, O.c1, k), wet: mix(L.wet, O.wet, k), mist: mix(L.mist, O.mist, k) }; }
    const set = (p: Prog, n: number, r: Four) => {
      p.use(); p.f('uWin', W, H); p.f('uReg', ...r); p.f('uDpr', d); p.tex('tPic', 0, this.copies[n].tex); p.tex('tEnv', 1, this.copies[0].tex); p.f('uL0', ...L.l0); p.f('uL1', ...L.l1); p.f('uC0', ...L.c0); p.f('uC1', ...L.c1); p.f('uTime', this.t);
      p.f('uB', 0, 0, 0, 0); p.f('uK', 0); p.f('uBead', 0, 0, 0, 0); p.f('uHov', 0, 0, 0, 0); p.f('uPress', 0, 0, 0, 9); p.f('uRing', 0); p.f('uWave', 0, 1, 0, 0); p.f('uBeat', 0); p.f('uCap', 0); p.f('uLumpN', 0); p.f('uWet', 0); p.f('uMist', 0); p.f('uHand', -999, -999); p.f('uGlow', 0, 0, 0, 0); p.f('uStill', 0, 0, 0, 0); };
    const p = this.body;
    if (under) {
      // Under the open sky snow and rain fall on the glass itself, inside a wet evening leaves a few drops on it, and in the kitchen it mists over.
      if (this.wet < 0) { this.wet = L.wet; this.mist = L.mist; } this.wet += (L.wet - this.wet) * Math.min(1, old ? 1 : dt / 4); this.mist += (L.mist - this.mist) * Math.min(1, old ? 1 : dt / 6);
      for (const id of this.caps.keys()) if (!rooms.some((r) => r.id === id)) this.caps.delete(id); let cap = 0; const shut = g.open < .05, falls = w.rain < .15 ? Math.min(1, Math.min(.3, w.snow * 1.8) + w.snow * 1.25) * .8 : 0;
      for (const { id, share } of rooms) { let c = this.caps.get(id), to = OPEN_SKY.has(id) ? falls : 0; c ??= shut ? to : 0; if (to > c && !shut) to = c; if (g.snow) c = 0; else c += (to - c) * Math.min(1, dt / (to < c ? 5 : 26)); this.caps.set(id, c); cap += c * share; if (id === now.id) dock.snow(c > .12); }
      const x0 = g.a[0], x1 = g.b ? g.b[1] : g.a[1], air = g.snow ? 160 : 64, high = g.h + FOOT + 44, rw = up(x1 - x0 + air * 2, 64), rh = up(high, 16); set(p, 2, this.copy(2, (x0 + x1 - rw) / 2, H - rh, rw, rh));
      p.f('uA', (g.a[0] + g.a[1]) / 2, H - FOOT - g.h / 2, (g.a[1] - g.a[0]) / 2, g.h / 2); if (g.b) p.f('uB', (g.b[0] + g.b[1]) / 2, H - FOOT - g.h / 2, (g.b[1] - g.b[0]) / 2, g.h / 2); p.f('uK', g.neck); p.f('uR', ROUND); p.f('uUp', g.up); p.f('uBev', 14); p.f('uPush', 34); p.f('uSoft', 1 + 2 * (rooms.find((r) => r.id === 'house')?.share ?? 0) /* the steps end against blue snow right under it: a hard edge across the middle */); p.f('uTone', .26); p.f('uDeep', 1); p.f('uRim', 1);
      p.v4('uQuiet', g.quiet); p.f('uStill', ...g.still); p.f('uBead', g.cx, H - ROW, BEAD * (.96 + .04 * g.bead), g.bead); p.f('uHov', ...g.hover); p.f('uPress', ...g.press); p.f('uRing', g.ring); p.f('uWave', g.a[0] + (g.a[1] - g.a[0]) * g.wave[0], g.wave[1], g.wave[2], 0); p.f('uBeat', w.beat * Math.min(1, w.energy * 1.4));
      p.f('uLine', ...g.line, g.open > .5 ? (g.open - .5) * 2 : 0); if (!g.snow) this.lay = cap; p.f('uCap', g.snow ? this.lay : cap); p.f('uWet', this.wet); p.f('uMist', this.mist); p.f('uHand', ...g.hand); p.f('uGlow', glow.x, glow.y, glow.k, 0); p.f('uGlowC', ...glow.rgb); if (g.snow) this.falling(p, H - FOOT - g.h); this.one.draw();
    }
    if (named) { const [x, hw, on] = g.tab; set(p, 3, this.copy(3, x - 90, 0, 180, 56)); p.f('uA', x, 24, hw, 14); p.f('uR', 11); p.f('uUp', on * .9); p.f('uBev', 8); p.f('uPush', 12); p.f('uSoft', 1.2); p.f('uTone', .36); p.f('uDeep', .35); p.f('uRim', .36); this.one.draw(); }
    gl.enable(gl.BLEND);
  }
  /** Lumps and powder, with the upper edge of the glass at `top`. */
  private falling(p: Prog, top: number): void {
    const { lumps, grains } = glass.snow!, x = glass.cx; p.f('uLumpN', lumps.length); p.v4('uLumps', Array.from({ length: MOST }, (_, i) => lumps[i]).flatMap((l) => (l ? [x + l.x, top + l.y, l.half, l.turn] : [0, 0, 0, 0]))); p.v4('uFrom', Array.from({ length: MOST }, (_, i) => lumps[i]).flatMap((l) => (l ? [l.from, l.was / l.half, 0, 0] : [0, 1, 0, 0]))); p.v4('uGrains', Array.from({ length: GRAINS }, (_, i) => grains[i]).flatMap((s) => [x + s.x, top + s.y, s.wait > 0 ? 0 : s.r, 0]));
  }
}
