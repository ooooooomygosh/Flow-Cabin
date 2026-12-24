// The figure and what she writes. Both in picture pixels like everything else on the stage.
import { FIRES, NIGHT, PLACE } from '../shaders.ts';
import { WASH } from '../outside.ts';

export const PUPPET_VS = /* glsl */ `layout(location=0) in vec2 p; layout(location=1) in vec3 c; out vec3 k; out vec2 pic; ${PLACE} void main(){ k = c; pic = p; gl_Position = place(p); }`;
/** A part that moves by a fraction of a pixel must not go soft and sharp again, or the wool seems to crawl: so not the usual straight blend between four dots but a curve through sixteen (Catmull-Rom, in five looks). */
export const PUPPET_FS = /* glsl */ `in vec3 k; in vec2 pic; out vec4 o; uniform sampler2D tA, tB; uniform float uMix, uDark, uAlpha, uFine; uniform vec2 uSheet; ${NIGHT} ${FIRES} ${WASH}
vec4 look(sampler2D t, vec2 uv){ if (uFine < .5) return texture(t, uv, -.35);
  vec2 s = uv*uSheet, c = floor(s-.5)+.5, f = s-c, w0 = f*(-.5+f*(1.-.5*f)), w1 = 1.+f*f*(-2.5+1.5*f), w2 = f*(.5+f*(2.-1.5*f)), w3 = f*f*(-.5+.5*f), w12 = w1+w2, a = (c-1.)/uSheet, b = (c+w2/w12)/uSheet, d = (c+2.)/uSheet;
  vec4 m = textureLod(t, b, 0.), r = m*(w12.x*w12.y); float n = w12.x*w12.y; vec4 l = textureLod(t, vec2(b.x, a.y), 0.), q = textureLod(t, vec2(a.x, b.y), 0.), g = textureLod(t, vec2(d.x, b.y), 0.), h = textureLod(t, vec2(b.x, d.y), 0.);
  r += l*(w12.x*w0.y) + q*(w0.x*w12.y) + g*(w3.x*w12.y) + h*(w12.x*w3.y); n += w12.x*w0.y + w0.x*w12.y + w3.x*w12.y + w12.x*w3.y; r /= n; return clamp(r, min(m, min(min(l, q), min(g, h))), max(m, max(max(l, q), max(g, h)))); }
void main(){ vec4 c = look(tA, k.xy); if (uMix > 0.) c = mix(c, look(tB, k.xy), uMix); c.rgb = min(c.rgb, c.a); c.rgb *= fires(pic); if (uDark > 0.) c.rgb = mix(c.rgb, dark(c.rgb/max(c.a, .001))*c.a, uDark); c.rgb = washed(c.rgb, c.a); o = c*(k.z*uAlpha); }`;

/** Ink: a ribbon as wide as the nib, soft at its edges by exactly one pixel of the screen. */
export const INK_VS = /* glsl */ `layout(location=0) in vec4 p; out vec2 s; ${PLACE} void main(){ s = p.zw; gl_Position = place(p.xy); }`;
export const INK_FS = /* glsl */ `in vec2 s; out vec4 o; uniform vec4 uInk; uniform float uPix;
void main(){ float d = (1.-abs(s.x))*s.y; float a = clamp(d/uPix + .35, 0., 1.)*smoothstep(0., .12, s.y); o = vec4(uInk.rgb, 1.)*(uInk.a*a); }`;
