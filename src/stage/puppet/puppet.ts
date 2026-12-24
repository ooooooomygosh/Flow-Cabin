// The figure on the graphics chip: the sheet with her parts for every light, one array of corners that is filled anew with every frame, and the ink on her page.
import { program, type GL, type Prog } from '../gl.ts';
import type { Plate } from '../types.ts';
import { ROOM } from './write.ts';
import { SIZE, createRig, type RigArt } from './rig.ts';
import { HAND, createMotion, still, type Mood, type Pose } from './motion.ts';
import { INK_FS, INK_VS, PUPPET_FS, PUPPET_VS } from './shader.ts';

/** Dots of the sheet on one pixel of the picture. When the screen is much coarser than that, the smaller copies of the sheet serve better. */ const FINE = 1672 / 920;
/** The programs, once for a stage. */
export interface Tools { part: Prog; ink: Prog }
export const tools = (gl: GL): Tools => ({ part: program(gl, PUPPET_VS, PUPPET_FS), ink: program(gl, INK_VS, INK_FS) });

export interface Puppet {
  art: RigArt; motion: ReturnType<typeof createMotion>; pose: Pose;
  /** Moves her on. */
  step(dt: number, mood: Mood): void;
  /** `under`: the page; then the ink; then she herself. */
  draw(what: 'under' | 'ink' | 'figure', see: (p: Prog) => void, a: WebGLTexture, b: WebGLTexture, mix: number, pix: number): void;
  drop(): void;
}
export function createPuppet(gl: GL, t: Tools, art: RigArt, row: number, rnd: () => number = Math.random): Puppet {
  const rig = createRig(art), motion = createMotion(rnd, row, art.hand ?? HAND), pose = still(), F = Float32Array.BYTES_PER_ELEMENT;
  const vao = gl.createVertexArray()!, vb = gl.createBuffer()!, ib = gl.createBuffer()!, inkAo = gl.createVertexArray()!, inkB = gl.createBuffer()!;
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, rig.v.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, SIZE * F, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, SIZE * F, 2 * F); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, rig.index, gl.STATIC_DRAW);
  gl.bindVertexArray(inkAo); gl.bindBuffer(gl.ARRAY_BUFFER, inkB); gl.bufferData(gl.ARRAY_BUFFER, motion.ink.v.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 4 * F, 0); gl.bindVertexArray(null);
  let news = true;
  return {
    art, motion, pose,
    step(dt, mood) { if (dt <= 0 && !news) return; Object.assign(pose, motion.step(dt, mood)); rig.step(pose, dt); news = true; },
    draw(what, see, a, b, mix, pix) {
      if (what === 'ink') {
        const { v, lines } = motion.ink; see(t.ink); t.ink.f('uPix', pix); gl.bindVertexArray(inkAo); gl.bindBuffer(gl.ARRAY_BUFFER, inkB);
        lines.forEach((l, i) => { // each with what is left of its ink
          if (l.fresh < l.n) { const at = (i * ROOM + l.fresh) * 8; gl.bufferSubData(gl.ARRAY_BUFFER, at * F, v, at, (l.n - l.fresh) * 8); l.fresh = l.n; }
          if (l.n > 1 && l.left > .004) { t.ink.f('uInk', .196, .157, .141, .80 * l.left); gl.drawArrays(gl.TRIANGLE_STRIP, i * ROOM * 2, l.n * 2); }
        }); return;
      }
      if (news) { gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, rig.v); news = false; }
      const r = what === 'under' ? rig.under : rig.figure, p = t.part; see(p); p.tex('tA', 0, a); p.tex('tB', 1, b); p.f('uMix', a === b ? 0 : mix); p.f('uAlpha', 1); p.f('uSheet', ...art.sheet); p.f('uFine', pix * FINE < 1.3 ? 1 : 0); gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, r[1], gl.UNSIGNED_SHORT, r[0] * 2);
    },
    drop() { gl.deleteVertexArray(vao); gl.deleteVertexArray(inkAo); for (const x of [vb, ib, inkB]) gl.deleteBuffer(x); },
  };
}
/** Whether she has parts for this light. */
export const hasLight = (art: RigArt | undefined, l: Plate): boolean => !!art?.lights.includes(l);

