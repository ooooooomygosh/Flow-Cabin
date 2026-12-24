// The weather behind the panes. The paintings know one sky for the day, one for the evening and one for the night, all of them clear. Clouds, rain and fog are laid over what is painted there,
// in its own colours: a sheet of clouds drifts through the sky, an overcast day takes the sun and most of the colour out of the land, and fog lies where scripts/assets/air.py has found the distance.
import type { Light, Plate, SceneId } from './types.ts';

type V = readonly [number, number, number];
/** An overcast sky above and at the horizon, a cloud where the light falls on it and where it does not, the tint of the land without sun, and fog. */
interface Tone { top: V; foot: V; lit: V; shade: V; cool: V; fog: V; /** How much colour goes out of the land, and how bright it stays. */ fades: number; stays: number }
const NIGHT: Tone = { top: [.066, .082, .130], foot: [.135, .147, .200], lit: [.155, .185, .270], shade: [.075, .095, .162], cool: [.86, .96, 1.2], fog: [.125, .142, .195], fades: .45, stays: .90 };
const DAY: Tone = { top: [.560, .625, .705], foot: [.775, .810, .850], lit: [.970, .975, .985], shade: [.700, .765, .855], cool: [.94, 1, 1.09], fog: [.775, .805, .840], fades: .42, stays: .87 };
const TONE: Record<Plate, Tone> = {
  day: DAY, grey: DAY, dusk: { top: [.225, .235, .325], foot: [.440, .415, .485], lit: [.830, .600, .600], shade: [.350, .300, .450], cool: [.88, .95, 1.18], fog: [.405, .390, .465], fades: .70, stays: .90 }, night: NIGHT, dim: NIGHT,
};
/** What the stage has smoothed out of the wishes, 0…1 each. */
export interface Sky { cloud: number; fog: number; rain: number; snow: number; wind: number; gold: number; storm: number; /** One of the clouds is passing before the sun. */ shade: number }
/** There is no window in front of these: the whole picture stands in the weather. */
export const OPEN: ReadonlySet<SceneId> = new Set(['roof', 'house']);
/** On a grey day somebody has put the lamps on. For that there is a painting already, that of the evening; the wall of the sheet has the setting sun on it, so there it is that of the night. A room that has a painting of the grey day itself (`grey` in its lights) shows that one, and there the lamp is off. */
export const LAMPS: Partial<Record<SceneId, Light>> = { plan: 'night' };

const step = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, blend = (a: V, b: V, k: number): V => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
/** For uTone: six colours, each with a number behind it. */
export function tones(from: Plate, to: Plate, mix: number, s: Sky, bolt: number, drift: number): number[] {
  const a = TONE[from], b = TONE[to], m = (k: 'top' | 'foot' | 'lit' | 'shade' | 'cool' | 'fog') => blend(a[k], b[k], mix), n = (k: 'fades' | 'stays') => a[k] + (b[k] - a[k]) * mix;
  // on a night with snow the clouds are not black: town and snow light them from below
  const dark = (from === 'night' || from === 'dim' ? 1 - mix : 0) + (to === 'night' || to === 'dim' ? mix : 0), glow = 1 + .62 * dark * step(.05, .5, s.snow), up = (v: V): V => [v[0] * glow * (1 + .12 * (glow - 1)), v[1] * glow, v[2] * glow];
  return [...up(m('top')), n('fades'), ...up(m('foot')), n('stays'), ...m('lit'), s.gold * (1 - step(.3, .7, s.cloud)), ...m('shade'), bolt, ...m('cool'), s.shade * ((from === 'day' ? 1 - mix : 0) + (to === 'day' ? mix : 0)), ...m('fog'), drift];
}
const PALE: Record<Plate, readonly [number, number, number, number]> = { day: [.105, .121, .143, .73], grey: [.105, .121, .143, .73], dusk: [.034, .038, .056, .78], night: [.004, .007, .014, .90], dim: [.004, .007, .014, .92] };
/** What the same weather does to everything on this side of the window: colour to add, and how much of the painting stays. */
export function wash(id: SceneId, from: Plate, to: Plate, mix: number, s: Sky, bolt: number): [number, number, number, number] {
  const open = OPEN.has(id), k = step(.55, .95, s.cloud), out: [number, number, number, number] = [0, 0, 0, 1];
  if (open) { const a = PALE[from], b = PALE[to]; for (let i = 0; i < 4; i++) { const w = a[i] + (b[i] - a[i]) * mix; out[i] = i < 3 ? w * k : 1 + (w - 1) * k; } const f = s.fog * .12; for (const i of [0, 1, 2] as const) out[i] += f * (TONE[from].fog[i] * (1 - mix) + TONE[to].fog[i] * mix); out[3] *= (1 - f) * (1 - .07 * s.rain); }
  const day = (from === 'day' ? 1 - mix : 0) + (to === 'day' ? mix : 0), g = s.gold * (1 - k) * day; if (!open) { const q = k * day * .7; for (const i of [0, 1, 2] as const) out[i] += PALE.day[i] * q; out[3] -= (1 - PALE.day[3]) * q; } // no lamp on: the sun on the wall at least grows pale
  const h = s.shade * day; out[0] += .030 * g; out[1] += .010 * g + .004 * h; out[2] += .012 * h; out[3] -= .02 * g + .15 * h;
  if (bolt > 0) { const q = bolt * (open ? 1 : .22); out[0] += .075 * q; out[1] += .090 * q; out[2] += .135 * q; out[3] += .35 * q; } return out;
}

/** `c`: what is painted there, `P`: where. `S`: how much of it is sky. `g`: in the sky how close to the horizon, in the land how far away, 0…1. `keep`: a lamp behind a window over there. */
export const BEYOND = /* glsl */ `uniform sampler2D tCloud; uniform vec4 uAir, uTone[6]; uniform float uWeather;
// what burns by itself does not turn grey with the day: warm and bright, once the sky is darker than it
float lamp(vec3 c){ return smoothstep(.16, .42, c.r-c.b)*smoothstep(.45, .75, c.r)*(1.-smoothstep(.34, .52, uTone[1].g)); }
vec3 beyond(vec3 c, vec2 P, float S, float g, float keep){ float cloud = uAir.x, fog = uAir.y, k = smoothstep(.55, .95, cloud), run = uTone[5].w, bolt = uTone[3].w; vec3 land = c, sky = c, mist = uTone[5].rgb*(1.-.22*uAir.z-.10*uAir.w);
  if (S > .004){ vec2 a = vec2(P.x/1500. + run, P.y/900.*(1.+.9*g)); vec2 n = textureLod(tCloud, a, 0.).rg; float q = textureLod(tCloud, a*vec2(2.3, 2.1)+vec2(.37+run*.7, .2), 0.).r, some = smoothstep(1.02-cloud*1.02, 1.24-cloud*.72, n.x*.84+q*.16);
    sky = mix(c, mix(uTone[3].rgb, uTone[2].rgb, .25+.75*n.y), some*.88*min(1., cloud*3.)); vec3 lid = mix(uTone[0].rgb, uTone[1].rgb, pow(g, 1.35))*(1.+(.20+.22*uAir.w)*(n.x*.6+q*.4-.5)*(1.2-g*.6)); sky = mix(sky, lid, k);
    sky *= mix(vec3(1.), vec3(.82, .84, .87), uAir.z)*mix(vec3(1.), vec3(.70, .735, .78), uAir.w); sky = mix(sky, mist*(1.+.10*(n.x-.5)), smoothstep(0., .8, fog*(.42+.75*g))*min(1., fog*1.3)); sky += bolt*vec3(.50, .56, .74)*(.25+.9*n.x*q); }
  if (S < .996){ keep = max(keep, lamp(c)); float l = dot(c, vec3(.3, .59, .11)), d = l > .45 ? .45+(l-.45)*(1.-.45*k) : l; land = mix(c, mix(mix(c*d/max(l, .01), d*uTone[4].rgb, uTone[0].w)*uTone[1].w, c, keep*.75), k); land *= (1.-.17*uTone[4].w)*mix(vec3(1.), vec3(1.07, 1.01, .90), uTone[2].w*.7)*(1.-.14*uAir.z-.16*uAir.w);
    float far = clamp(fog*(.30+.85*g), 0., 1.); if (fog > .01) far *= .86+.28*textureLod(tCloud, vec2(P.x/1100.+run*2.2, P.y/620.), 0.).r; land = mix(land, mist, (1.-pow(1.-min(far, 1.), 1.6))*(.955-.35*keep)); land = land*(1.+1.1*bolt)+bolt*vec3(.05, .06, .09); }
  return mix(land, sky, S); }`;
/** `a`: how much of the thing there is, colours are multiplied by it. */
export const WASH = /* glsl */ `uniform vec4 uWash, uPale; vec3 washed(vec3 c, float a){ if (uPale.w > 0.) c = mix(c, uPale.rgb*a, uPale.w*smoothstep(.05, .20, (c.b-c.r)/max(a, .02))); return c*uWash.w + uWash.rgb*a; }`;
/** On the roof the blue sky is painted into the edges of her hair. When there is none that day, it takes the colour of the one there is. */
export const pale = (id: SceneId, from: Plate, mix: number, s: Sky): [number, number, number, number] => (id === 'roof' && from === 'day' ? [.60, .64, .69, step(.55, .95, s.cloud) * .85 * (1 - mix)] : [0, 0, 0, 0]);
/** Rain on everything that stands outside: darker, a little of the sky in what is bright, and the small crowns of drops that burst on it. */
export const SOAK = /* glsl */ `vec3 soaked(vec3 c, vec2 p, float rain){ float l = dot(c, vec3(.3, .59, .11)), f = smoothstep(0., .5, rain); vec3 light = mix(uTone[1].rgb, uTone[0].rgb, .3);
  c = mix(c, mix(vec3(l), c, 1.18)*vec3(.74, .76, .80) + light*smoothstep(.30, .85, l)*(.10+.16*vn(vec2(p.x*.045, p.y*.02-uTime*.7))), f);
  for (int k = 0; k < 2; k++){ vec2 s = k == 0 ? vec2(23., 17.) : vec2(37., 26.), q = p/s + float(k)*7.3, i = floor(q); float n = h2(i), t = uTime*(1.5+n) + n*31., g = h2(i + floor(t)*1.618); t = fract(t); if (g > rain*.42) continue; vec2 d = (fract(q)-vec2(.3)-.4*vec2(h1(g*91.), h1(g*57.)))*s; float r = 1.2+5.*t; c += light*(1.-t)*(1.-t)*.55*smoothstep(1.5, .3, abs(length(d*vec2(1., 2.2))-r)); }
  return c; }`;
