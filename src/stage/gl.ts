// The little WebGL2 the stage needs: programs with cached uniforms, textures, one grid.
export type GL = WebGL2RenderingContext;
export interface Prog { use(): void; f(n: string, ...v: number[]): void; i(n: string, v: number): void; m3(n: string, v: number[]): void; v4(n: string, v: number[]): void; tex(n: string, unit: number, t: WebGLTexture | null): void; drop(): void }

export function program(gl: GL, vs: string, fs: string): Prog {
  const p = gl.createProgram()!, sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([k, src]) => { const s = gl.createShader(k as number)!; gl.shaderSource(s, `#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n${src}`); gl.compileShader(s); gl.attachShader(p, s); return s; });
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(sh.map((s) => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p));
  for (const s of sh) gl.deleteShader(s);
  const at = new Map<string, WebGLUniformLocation | null>(), loc = (n: string) => { let l = at.get(n); if (l === undefined) at.set(n, (l = gl.getUniformLocation(p, n))); return l; };
  return {
    use: () => gl.useProgram(p), drop: () => gl.deleteProgram(p),
    f(n, ...v) { const l = loc(n); if (!l) return; if (v.length > 4) gl.uniform1fv(l, v); else if (v.length === 1) gl.uniform1f(l, v[0]); else if (v.length === 2) gl.uniform2f(l, v[0], v[1]); else if (v.length === 3) gl.uniform3f(l, v[0], v[1], v[2]); else gl.uniform4f(l, v[0], v[1], v[2], v[3]); },
    i(n, v) { gl.uniform1i(loc(n), v); }, m3(n, v) { gl.uniformMatrix3fv(loc(n), false, v); }, v4(n, v) { const l = loc(n); if (l && v.length) gl.uniform4fv(l, v); },
    tex(n, unit, t) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc(n), unit); },
  };
}

export function texture(gl: GL, src?: TexImageSource | null, mip = false): WebGLTexture {
  const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  if (src) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); if (mip) gl.generateMipmap(gl.TEXTURE_2D); }
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  return t;
}
export function refill(gl: GL, t: WebGLTexture, src: TexImageSource, mip = false): void { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); if (mip) gl.generateMipmap(gl.TEXTURE_2D); }

/** A square of n × m cells, corners in 0…1. */
export function grid(gl: GL, n: number, m: number): { draw(count?: number): void } {
  const v = new Float32Array((n + 1) * (m + 1) * 2), ix = new Uint16Array(n * m * 6); let k = 0;
  for (let y = 0; y <= m; y++) for (let x = 0; x <= n; x++) { v[k++] = x / n; v[k++] = y / m; } k = 0;
  for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) { const a = y * (n + 1) + x, b = a + n + 1; ix.set([a, a + 1, b, b, a + 1, b + 1], k); k += 6; }
  const vao = gl.createVertexArray()!; gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); gl.bindVertexArray(null);
  return { draw(count) { gl.bindVertexArray(vao); if (count === undefined) gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_SHORT, 0); else if (count > 0) gl.drawElementsInstanced(gl.TRIANGLES, ix.length, gl.UNSIGNED_SHORT, 0, count); } };
}

/** The matrix that takes picture points to 0…1 inside a four-cornered surface (column order). */
export function unproject(q: [number, number][]): number[] {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q, dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3, det = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / det, h = (dx1 * dy3 - dx3 * dy1) / det;
  const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, c = x0, d = y1 - y0 + g * y1, e = y3 - y0 + h * y3, f = y0; // unit square → quad
  const A = e - f * h, B = c * h - b, C = b * f - c * e, D = f * g - d, E = a - c * g, F = c * d - a * f, G = d * h - e * g, H = b * g - a * h, I = a * e - b * d;
  return [A, D, G, B, E, H, C, F, I];
}
