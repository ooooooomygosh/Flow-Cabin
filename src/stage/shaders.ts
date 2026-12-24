import { BEYOND, SOAK, WASH } from './outside.ts';

// All drawing happens in picture pixels. uView: scale and offset from the picture to clip space.
const VIEW = /* glsl */ `uniform vec4 uView; vec4 place(vec2 p){ return vec4(p*uView.xy + uView.zw, 0., 1.); }`;
const NOISE = /* glsl */ `
vec3 dark(vec3 c){ float l = dot(c, vec3(.3, .59, .11)); return mix(vec3(l), c, .62)*vec3(.27, .33, .52)*(.72+.5*l); }
float h1(float n){ return fract(sin(n*91.3458)*47453.5453); }
float h2(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }`;

/** The light of open flames on whatever stands around them: place, reach, and how bright they are just now. */
const FIRE = /* glsl */ `uniform vec4 uFires[8]; uniform float uFireN; vec3 fires(vec2 p){ float g = 0.; for (int i = 0; i < 8; i++){ if (float(i) >= uFireN) break; vec2 d = (p - uFires[i].xy)/uFires[i].z; g += uFires[i].w*exp(-dot(d, d)*2.4); } return max(vec3(.2), 1. + g*vec3(1.1, 1., .84)); }`;

/** The same three for what lies in files of its own (puppet/shader.ts). */
export { VIEW as PLACE, NOISE as NIGHT, FIRE as FIRES };

/** The room behind everything. Mask: red = window glass, green = small lights that may twinkle, blue = reach of open flames. */
export const ROOM_VS = `layout(location=0) in vec2 g; uniform vec2 uSize; out vec2 uv; ${VIEW} void main(){ uv = g; gl_Position = place(g*uSize); }`;
export const ROOM_FS = /* glsl */ `in vec2 uv; out vec4 o; uniform sampler2D tA, tB, tMask, tOffA, tOffB, tZone, tSway; uniform float uMix, uTime, uRain, uTown, uLamps, uHouse, uDark, uRooms[12], uWind, uSwayN, uSpin, uRpm; uniform vec2 uSize; uniform vec4 uSwayA[6], uSwayB[6], uDisc; uniform sampler2D tAir; uniform float uOut, uPane, uSlant, uChart; ${NOISE} ${FIRE} ${WASH} ${BEYOND} ${SOAK}
// branches and curtains: each bends about the point it grows from, and not at all at the edge of its ellipse
vec2 bend(vec2 p, bool pane){ vec2 r = vec2(0.); for (int i = 0; i < 6; i++){ if (float(i) >= uSwayN) break; vec4 a = uSwayA[i], b = uSwayB[i]; if ((b.w < 0.) != pane) continue; b.w = abs(b.w); float e = 1.-smoothstep(.45, 1., length((p-a.xy)/a.zw)); if (e <= 0.) continue; float l = length(p-b.xy)/max(a.w*1.6, 1.), n = float(i)*2.7, t = uTime*b.w - l*.9 + n; float w = sin(t*1.13)*.6 + sin(t*.47+1.)*.5 + sin(t*2.9+p.y*.03)*.14*(1.+uWind*2.); r += vec2(w, -abs(w)*.18)*b.z*e*min(l, 1.4)*min(l, 1.)*(.75+uWind*.9); } return r; }
// What sways is cut out of the painting (scripts/assets/sway.py) and bends alone, before the panes (x) and behind them (y, as freely as z allows). Where it has moved away
// what stands behind it goes on, copied from beside it (lower half of the map). So whatever is built stands still
vec2 q0, q1, q2; float a0 = 0., a1 = 0.;
vec3 cut(vec2 k){ return texture(tSway, vec2(k.x, min(k.y*.5, .4997))).rgb; }
vec2 behind(vec2 k, bool pane){ ivec2 s = textureSize(tSway, 0)/ivec2(1, 2), i = clamp(ivec2(k*vec2(s)), ivec2(0), s-1); vec2 a = texelFetch(tSway, i, 0).rg; if (pane ? a.x > 0. || a.y <= 0. : a.x <= 0.) return k; return k + (texelFetch(tSway, i+ivec2(0, s.y), 0).rg*255.-128.)/uSize; }
float here(vec2 d){ return 1.-smoothstep(0., .5, length(d)); } // hardly moved: the painting as it is
void sway(){ vec2 d = bend(uv*uSize, false); float a = cut(uv).x; q0 = uv - d/uSize; a0 = cut(q0).x; if (a > 0.) a0 = max(a0, here(d));
  q1 = behind(uv, false); vec3 b = cut(q1); d = bend(q1*uSize, true)*b.z; q2 = behind(q1, true); q1 -= d/uSize; a1 = cut(q1).y; if (b.y > 0.) a1 = max(a1, here(d)); }
vec3 seen(sampler2D t){ vec3 c = texture(t, q2).rgb; if (a1 > 0.) c = mix(c, texture(t, q1).rgb, a1); return a0 > 0. ? mix(c, texture(t, q0).rgb, a0) : c; }
// nothing but glass here. A drop ends with its pane, and what stands beside the pane is not seen in it: else the bars would look nibbled
float clear(vec2 q){ return smoothstep(.75, .97, uChart > .5 ? texture(tAir, q).b : texture(tMask, q).r); }
// drops that sit on the pane and drops that run down it; returns a bend of the view and a little light
vec3 drops(vec2 p){ vec3 r = vec3(0); p.x -= p.y*uSlant*.5;
  for (int k = 0; k < 2; k++){ float s = k == 0 ? 11. : 19.; vec2 q = p/s, i = floor(q), f = fract(q)-.5; float n = h2(i + float(k)*17.); vec2 c = (vec2(h1(n*51.), h1(n*77.))-.5)*.55; float life = fract(uTime*.045*(.6+n) + n*9.), a = step(1.-uRain*.38, n)*smoothstep(0., .08, life)*(1.-smoothstep(.72, 1., life)), R = .09+.24*pow(h1(n*13.), 2.); vec2 d = (f-c)*vec2(1.+.3*(h1(n*5.)-.5), .86); float l = length(d)/R, m = a*smoothstep(1., .6, l); r += vec3(d*m*2.2, m*(smoothstep(.2, 1., d.y/R*(.6+l))*.34 - smoothstep(.1, -.9, d.y/R)*.17)); }
  // the ones that run stop now and then, gather and go on; the view stands on its head in them, dark above and bright at the lower rim
  for (int k = 0; k < 2; k++){ float w = k == 0 ? 46. : 71., col = floor(p.x/w), n = h1(col*3.7+2.+float(k)*31.); if (n > uRain*(k == 0 ? .8 : .95)) continue; float sp = 46.+90.*n, run = uTime*sp + sin(uTime*.9+n*30.)*sp*.7 + n*900., L = 900.+n*700., y = mod(run, L)-60.; float x = (col+.5)*w + sin(p.y*.035+n*40.)*7. + sin(p.y*.11+n*9.)*2.5, R = 4.2+3.4*h1(n*19.); vec2 d = vec2(p.x-x, p.y-y); vec2 e = d/vec2(R, R*1.35); e.x *= 1.+.35*smoothstep(0., -1., e.y); float l = length(e), head = smoothstep(1., .72, l), tail = smoothstep(R*.55, R*.2, abs(d.x))*step(d.y, 0.)*smoothstep(-190., 0., d.y); r += vec3(e*head*(1.-.5*l)*1.5 + vec2(d.x*tail*.10, 0.), head*(smoothstep(-.1, .95, e.y)*.42 - smoothstep(.1, -.95, e.y)*.20) + tail*.035); }
  return r; }
// what a house is painted with around one of its windows: the light colours near by without lamplight in them. The dark ones are trees, roofs and shutters
vec3 wall(vec2 q){ vec4 r = vec4(0.); for (int i = 0; i < 14; i++){ float a = float(i)*2.39996, l = 5.+1.1*float(i); vec3 k = texture(tB, q+vec2(cos(a), sin(a))*l/uSize).rgb; float w = (.0004+pow(1.-smoothstep(-.02, .14, k.r-k.b), 2.))*pow(dot(k, vec3(.3, .59, .11))+.02, 3.); r += vec4(k, 1.)*w; } return r.rgb/r.w; }
void main(){ vec2 p = uv*uSize; float wet = 0.; q0 = q1 = q2 = uv; if (uSwayN > .5) sway(); vec3 m = seen(tMask);
  if (uRain > .001 && uPane > .5 && m.r > .02){ float g = clear(uv)*(1.-a0); if (g > 0.){ vec3 d = drops(p)*g; vec2 k = d.xy*uRain*22./uSize*(.4+uRain*.6); k *= clear(uv-k*1.5); q0 -= k; q1 -= k; q2 -= k; wet = d.z*uRain; } }
  vec3 ca = seen(tA), cb = seen(tB), s = seen(tAir); float glass = uChart > .5 ? smoothstep(.2, .8, s.b) : m.r; vec3 c = mix(mix(ca, cb, uMix), mix(ca, cb, uOut), glass); float keep = 0., bare = 1.;
  if (uHouse > .5){ int z = int(texture(tZone, uv).r*255./20.+.5); float on = uRooms[z]; c = mix(mix(seen(tOffA), seen(tOffB), uMix), c, on); if (z > 0) bare = .3; }
  // windows across the valley: each keeps its own hours
  float id = texelFetch(tMask, ivec2(uv*vec2(textureSize(tMask, 0))), 0).g; // the number itself, never a blend of two
  if (id > .16){ float n = (id-.2)/.8, on = smoothstep(.0, .06, n - uTown), y = smoothstep(.02, .24, c.r-c.b); vec3 lit = c*(.95+.05*sin(uTime*(.6+n*2.)+n*40.)); if (on < 1. && uLamps > 0.){ vec3 w = wall(uv), dead = w*mix(vec3(1.), vec3(.56, .60, .70), smoothstep(.34, .52, c.r-c.b)); /* only the panes are darker than the wall, not the shine around them */ lit = mix(dead, lit, on); y = mix(smoothstep(.03, .13, c.r-c.b), y, on); } y *= glass; c = mix(c, lit, y*uLamps); keep = y*uLamps*on; }
  // the record: its gloss trembles as it turns, and what is not quite even in it comes round
  if (uDisc.z > 0.){ vec2 e = (p-uDisc.xy)/uDisc.zw; float r = length(e); if (r < 1. && r > .36){ float s = sin(uSpin), k = cos(uSpin); vec2 z = vec2(k*e.x+s*e.y, -s*e.x+k*e.y); float edge = smoothstep(1., .96, r)*smoothstep(.36, .40, r), b = z.x/r; c *= 1. + edge*uRpm*((vn(z*5.+3.)-.5)*.75 + b*.10); c += edge*uRpm*vec3(1., .92, .80)*(.055*pow(max(0., b), 26.) + .035*pow(max(0., -b), 40.)); } }
  c *= mix(fires(p), vec3(1.), m.r*.85); c = mix(c, dark(c), uDark*(1.-m.r));
  // the weather: over there it is laid on in the colours of the sky, here only its light arrives
  vec3 here = mix(c, washed(c, 1.), bare*(1.-lamp(c)*.8)); if (uPane < .5 && uRain > .01 && bare > .5) here = soaked(here, p, uRain); if (uWeather > .5 && glass > .01) c = beyond(c, p, s.r, s.g, keep); c = mix(here, c, glass); c += wet*uTone[1].rgb;
  o = vec4(c, 1.); }`;

/** A painted figure on a soft grid. Map, upper half: sway and its delay. Lower half: breath, hand, reach of the ears or tail. */
export const DOLL_VS = /* glsl */ `layout(location=0) in vec2 g; out vec2 uv; out vec2 pic; ${VIEW}
uniform vec4 uBox, uEarA, uEarB, uNod; uniform vec2 uPivot, uHand, uEarR; uniform float uBreath, uTime, uSway, uGust; uniform sampler2D tMap;
float near(vec2 a, vec2 c, float r){ float d = 1.-min(1., length(a-c)/max(r, .01)); return d*d*(3.-2.*d); }
void main(){ uv = g; vec2 p = uBox.xy + g*uBox.zw; pic = p;
  vec2 m0 = g*vec2(1., .5); vec3 a = texture(tMap, vec2(m0.x, clamp(m0.y, .004, .496))).rgb, b = texture(tMap, vec2(m0.x, clamp(m0.y+.5, .504, .996))).rgb;
  float t = uTime - a.b*1.35; float wave = sin(t*.797)*.55 + sin(t*1.31+1.7)*.3 + sin(t*.43+.6)*.35; // 7.9 s, 4.8 s and 14.6 s never line up
  float k = a.g*a.g*.55 + a.g*.45; p += vec2(wave*uSway*(1.+uGust) + uGust*3.*sin(t*2.3+p.y*.02), -abs(wave)*uSway*.10)*k;
  p += vec2((p.x-uPivot.x)*.0045, -1.)*b.r*uBreath; p += uHand*b.g; p += uEarA.zw*near(pic, uEarA.xy, uEarR.x) + uEarB.zw*near(pic, uEarB.xy, uEarR.y); p.y -= uNod.w*near(pic, uNod.xy, uNod.z); gl_Position = place(p); }`;
export const DOLL_FS = /* glsl */ `in vec2 uv; in vec2 pic; out vec4 o; uniform sampler2D tA, tB, tHalfA, tHalfB, tShutA, tShutB, tMask, tBackA, tBackB; uniform float uMix, uHalf, uShut, uAlpha, uDark; uniform vec4 uFace; uniform vec2 uSize; ${NOISE} ${FIRE} ${WASH}
void main(){ vec4 c = mix(texture(tA, uv), texture(tB, uv), uMix);
  if (uHalf + uShut > .001){ vec2 f = (pic - uFace.xy)/uFace.zw; if (f.x > 0. && f.y > 0. && f.x < 1. && f.y < 1.){ vec4 h = mix(texture(tHalfA, f), texture(tHalfB, f), uMix)*uHalf, s = mix(texture(tShutA, f), texture(tShutB, f), uMix)*uShut; c = c*(1.-h.a) + h*c.a; c = c*(1.-s.a) + s*c.a; } }
  c.rgb *= fires(pic);
  // the lamp goes out: she darkens, the sky does not, nor what is left of it between her strands of hair
  if (uDark > 0. && c.a > .001){ vec2 q = pic/uSize; vec3 k = c.rgb/c.a, s = mix(texture(tBackA, q).rgb, texture(tBackB, q).rgb, uMix); float blue = s.b-s.r, sky = blue < .04 ? 0. : /* hair is brown: how blue a point is says how much sky is in it */ texture(tMask, q).r*smoothstep(.12, .75, (k.b-k.r)/blue)*(1.-smoothstep(.22, .40, length(k-s))); c.rgb = mix(c.rgb, dark(k)*c.a, uDark*(1.-sky)); }
  c.rgb = washed(c.rgb, c.a); o = c*uAlpha; }`;

/** Something of the user's on a painted surface: a cover, a label, digits, writing. */
export const SPOT_VS = /* glsl */ `layout(location=0) in vec2 g; uniform vec4 uBox; out vec2 pic; ${VIEW} void main(){ pic = uBox.xy + g*uBox.zw; gl_Position = place(pic); }`;
export const SPOT_FS = /* glsl */ `in vec2 pic; out vec4 o; uniform mat3 uInv; uniform sampler2D tPic, tA, tB, tHold; uniform vec3 uBlank; uniform vec2 uSize; uniform float uMix, uShade, uAlpha, uSpin, uRound, uHeld, uSheen, uGlow, uDark, uFar; ${NOISE} ${WASH} ${BEYOND}
void main(){ vec3 h = uInv*vec3(pic, 1.); vec2 q = h.xy/h.z; vec2 e = fwidth(q)*.75; float a;
  if (uRound > .5){ vec2 d = (q-.5)*2.; float r = length(d); a = smoothstep(1., 1.-1.6*fwidth(r), r); float s = sin(uSpin), c = cos(uSpin); q = vec2(c*d.x+s*d.y, -s*d.x+c*d.y)*.5+.5; }
  else { vec2 k = smoothstep(vec2(0.)-e, e, q)*smoothstep(vec2(0.)-e, e, 1.-q); a = k.x*k.y; }
  if (a < .003) discard; vec4 c = texture(tPic, clamp(q, 0., 1.));
  vec3 under = mix(texture(tA, pic/uSize).rgb, texture(tB, pic/uSize).rgb, uMix), sh = clamp(under/uBlank, 0., 1.25); c.rgb *= mix(vec3(1.), sh, uShade); c.rgb += c.rgb*uGlow;
  c.rgb = mix(c.rgb, dark(c.rgb), uDark);
  // held in her hands. Red: what the fingers leave free, green: the shadow they cast, blue: a sheen on the paper
  if (uHeld > .5){ vec3 k = texture(tHold, pic/uSize).rgb; a *= k.r; c.rgb *= pow(vec3(k.g), vec3(.9, 1.02, 1.1)); c.rgb += (vec3(1., .94, .84) - c.rgb*.8)*k.b*uSheen; }
  if (uFar <= 0.) c.rgb = washed(c.rgb, c.a); else if (uWeather > .5 && c.a > .01) c.rgb = beyond(c.rgb/c.a, pic, 0., uFar, uGlow > 0. ? 1. : 0.)*c.a; o = c*a*uAlpha; }`;

/** A plain painted piece: a thing on a shelf, a strip of land, a loop of fire, a level in a jug. */
export const PIECE_VS = /* glsl */ `layout(location=0) in vec2 g; uniform vec4 uBox; uniform vec2 uPivot, uMove; uniform float uTurn, uGrow; out vec2 uv; out vec2 pic; ${VIEW} void main(){ uv = g; vec2 d = (uBox.xy + g*uBox.zw - uPivot)*uGrow; float s = sin(uTurn), c = cos(uTurn); pic = uPivot + vec2(c*d.x-s*d.y, s*d.x+c*d.y) + uMove; gl_Position = place(pic); }`;
export const PIECE_FS = /* glsl */ `in vec2 uv; in vec2 pic; out vec4 o; uniform sampler2D tA, tB, tMask; uniform float uMix, uAlpha, uGlass, uBlur, uTime, uDark; uniform vec2 uSize, uScroll; uniform vec3 uGain, uSoft; uniform vec4 uLevel, uCellA, uCellB; uniform vec4 uLay; ${NOISE} ${FIRE} ${WASH} ${BEYOND}
vec4 at(vec2 q){ return mix(texture(tA, uCellA.xy + q*uCellA.zw), texture(tB, uCellB.xy + q*uCellB.zw), uMix); }
void main(){ vec2 q = uv; q.x = uScroll.x > 0. ? uv.x*uScroll.x + uScroll.y : uv.x; vec4 c;
  if (uBlur > 0.){ c = vec4(0.); for (int i = 0; i < 9; i++) c += at(q + vec2((float(i)-4.)*uBlur/4., 0.)); c /= 9.; } else c = at(q);
  // a calm surface: an ellipse seen from slightly above
  if (uLevel.w > 0.){ float x = (pic.x-uLevel.x)/uLevel.y, e = sqrt(max(0., 1.-x*x))*uLevel.w, y = uLevel.z + sin(uTime*1.7+x*3.)*.35; float body = smoothstep(-.8, .8, pic.y-(y-e)), top = body*smoothstep(.8, -.8, pic.y-(y+e)); c.rgb = mix(c.rgb, c.rgb*1.35+vec3(.10,.045,.015)*c.a, top*.8); float rim = 1.-smoothstep(.5, 1.7, abs(pic.y-(y+e))); c.rgb += rim*vec3(.22,.12,.05)*c.a*step(abs(x), 1.); c *= body; }
  if (uSoft.z > 0.){ vec2 e = smoothstep(vec2(0.), uSoft.xy, uv)*smoothstep(vec2(0.), uSoft.xy, 1.-uv); c = vec4(c.rgb, 1.)*e.x*e.y; }
  if (uGlass > 0.){ if (uWeather > .5 && c.a > .01) c.rgb = beyond(c.rgb/c.a, pic, uLay.x, uLay.x > .5 ? clamp((pic.y-uLay.z)/uLay.w, 0., 1.) : uLay.y, 0.)*c.a; c *= texture(tMask, pic/uSize).r; } else { if (uSoft.z <= 0.) c.rgb *= fires(pic); } if (uGlass <= 0. && uDark > 0.) c.rgb = mix(c.rgb, dark(c.rgb/max(c.a, .001))*c.a, uDark); if (uGlass <= 0. && uSoft.z <= 0.) c.rgb = washed(c.rgb, c.a);
  o = vec4(c.rgb*uGain, c.a)*uAlpha; }`;

/** Everything that floats. No state: each piece knows its own way from its number and the time. */
export const AIR_VS = /* glsl */ `layout(location=0) in vec2 g; ${VIEW} ${NOISE} uniform float uTime, uKind, uWind, uPower, uNear; uniform vec4 uArea, uFree; uniform vec2 uSize; out vec2 q; out vec4 k; out vec2 pic;
void main(){ float i = float(gl_InstanceID), a = h1(i+.5), b = h1(i*1.7+3.1), c = h1(i*2.3+7.7), d = h1(i*3.1+1.9); vec2 p; vec2 half_ = vec2(1.); float al = 1., soft = .5; q = g*2.-1.; vec2 w = uArea.zw;
  if (uKind < .5){ float z = uNear > .5 ? (b < .62 ? 1. : 2.) : b < .55 ? 0. : b < .88 ? 1. : 2., sp = mix(22., 74., z*.5)*(.8+.5*c), r = z < .5 ? .9+c*.5 : z < 1.5 ? 1.6+c*.8 : 3.+c*2.6; float y = mod(d*w.y*1.1 + uTime*sp, w.y*1.1)-w.y*.05; float x = mod(a*w.x*1.2 + uTime*uWind*sp*.55 + sin(uTime*(.35+c*.5)+i)*(6.+z*9.), w.x*1.2)-w.x*.1; p = uArea.xy + vec2(x, y); half_ = vec2(r*1.6); al = z < .5 ? .5 : z < 1.5 ? .72 : .5; soft = z > 1.5 || uNear > .5 ? 1. : .55; if (uFree.z > 0.){ vec2 e_ = max(uFree.xy - p, p - uFree.xy - uFree.zw); al *= smoothstep(0., 26., max(e_.x, e_.y)); } }
  else if (uKind < 1.5){ float z = c, sp = mix(620., 1150., z), L = mix(13., 34., z); float y = mod(d*w.y*1.3 + uTime*sp, w.y*1.3)-w.y*.15; p = uArea.xy + vec2(mod(a*w.x*1.2 + y*uWind*.16, w.x*1.2)-w.x*.1, y); half_ = vec2(.55+z*.45, L); q.x *= 1.; al = .10+.20*z; soft = 1.; vec2 o_ = (g*2.-1.)*half_; o_.x += o_.y*uWind*-.16*-1.; pic = p + o_; k = vec4(al*uPower, soft, uKind, z); gl_Position = place(pic); return; }
  else if (uKind < 2.5){ float life = fract(uTime*(.10+.05*c)+a), s = uArea.z; p = uArea.xy + vec2((b-.5)*s*.5 + sin(uTime*.7+life*5.+i*2.)*s*.28*life + uWind*life*s*.5, -life*s*2.5); half_ = vec2(s*(.20+life*.52), s*(.30+life*.62)); al = smoothstep(0., .18, life)*(1.-smoothstep(.35, 1., life))*.20; soft = 1.; }
  else if (uKind < 3.5){ p = uArea.xy + vec2(mod(a*w.x + sin(uTime*.11+i)*22. + uTime*(2.+b*4.), w.x), mod(c*w.y + sin(uTime*.17+i*2.)*18. - uTime*(1.+d*2.5), w.y)); half_ = vec2(.9+b*1.9); vec2 e = (p-uArea.xy)/w; al = (.10+.35*pow(.5+.5*sin(uTime*(.3+c*.6)+i*4.), 3.))*smoothstep(0., .2, e.x)*smoothstep(1., .75, e.x)*smoothstep(0., .2, e.y)*smoothstep(1., .75, e.y); soft = 1.; }
  else { float life = fract(uTime*(.16+.2*c)+a); p = uArea.xy + vec2(w.x*(.2+.6*b) + sin(uTime*2.+i*3.+life*7.)*w.x*.06*(.4+life), w.y*(1.-life*1.25)); half_ = vec2(1.2+c*1.5)*(1.-life*.6); al = step(.35, d)*smoothstep(0., .06, life)*(1.-smoothstep(.5, 1., life)); soft = .8; }
  pic = p + (g*2.-1.)*half_; k = vec4(al*uPower, soft, uKind, b); gl_Position = place(pic); }`;
export const AIR_FS = /* glsl */ `in vec2 q; in vec4 k; in vec2 pic; out vec4 o; uniform sampler2D tMask; uniform vec2 uSize; uniform vec3 uTint; uniform float uTime; ${NOISE}
void main(){ float r = length(q), a; if (k.z > .5 && k.z < 1.5) a = (1.-abs(q.x))*(1.-smoothstep(.2, 1., abs(q.y))); else a = 1.-smoothstep(1.-k.y, 1., r);
  if (k.z > 1.5 && k.z < 2.5) a *= a*(.55+.9*vn(q*1.6+vec2(k.w*30., uTime*.35)));
  a *= k.x; if (k.z < 1.5) a *= texture(tMask, pic/uSize).r; if (a < .002) discard;
  vec3 c = k.z > 3.5 ? mix(vec3(1., .42, .12), vec3(1., .82, .42), k.w) : uTint; bool add = k.z > 2.5; o = vec4(c*a, add ? a*.15 : a); }`;

/** From one scene to the next. Between rooms the new one comes up out of the dark of the old one, brighter parts first.
 *  From the house the way leads into the room itself: uDoor is that room on the screen, uIn > 0 going in, < 0 coming out. */
export const FADE_VS = `layout(location=0) in vec2 g; out vec2 uv; void main(){ uv = g; gl_Position = vec4(g*2.-1., 0., 1.); }`;
export const FADE_FS = /* glsl */ `in vec2 uv; out vec4 o; uniform sampler2D tFrom, tTo; uniform float uK, uDir, uIn; uniform vec4 uDoor;
void main(){ float e = uK*uK*(3.-2.*uK);
  if (abs(uIn) > .5){ float t = uIn > 0. ? e : 1.-e; float z = pow(uDoor.z, t), k = (1.-z)/(1.-uDoor.z); vec2 h = uDoor.xy*k + uv*mix(vec2(1.), uDoor.zw, k), r = (h-uDoor.xy)/uDoor.zw; vec2 q = clamp(r, 0., 1.); vec3 H = uIn > 0. ? texture(tFrom, h).rgb : texture(tTo, h).rgb, R = uIn > 0. ? texture(tTo, q).rgb : texture(tFrom, q).rgb;
    vec2 s = smoothstep(vec2(-.06), vec2(.03), r)*smoothstep(vec2(-.06), vec2(.03), 1.-r); float a = s.x*s.y*smoothstep(.30, .82, t); o = vec4(mix(H*(1.-.35*t), R, a), 1.); return; }
  vec2 a = (uv-.5)*(1.-.035*e)+.5 + vec2(uDir*.018*e, 0.), b = (uv-.5)*(1.-.035*(1.-e))+.5 - vec2(uDir*.018*(1.-e), 0.); vec3 A = texture(tFrom, a).rgb, B = texture(tTo, b).rgb; float l = dot(B, vec3(.3,.59,.11)), k = smoothstep(0., 1., clamp(e*1.45 - (1.-l)*.45, 0., 1.)); o = vec4(mix(A, B, k), 1.); }`;

/** The same room in another season: slowly, here a little earlier and there a little later. */
export const MELT_FS = /* glsl */ `in vec2 uv; out vec4 o; uniform sampler2D tFrom, tTo; uniform float uK; ${NOISE} void main(){ float n = vn(uv*vec2(7., 4.))*.7 + vn(uv*vec2(23., 13.))*.3, k = smoothstep(0., 1., clamp(uK*1.6 - n*.6, 0., 1.)); o = vec4(mix(texture(tFrom, uv).rgb, texture(tTo, uv).rgb, k), 1.); }`;

/** The upper and the lower end of the window (uSide 1 and -1), seen from the edge inwards. Where the painting ends before the window does, its last rows are drawn out to the edge, a little more with
 *  every row and without a seam (uGap: how far, uDeep: from where on, and to the right of uRight from elsewhere). And above evening falls while the names stand there: what is dark stays as it is, what is bright calms down, every point by
 *  itself, so that nothing shows around the letters. */
export const ENDS_VS = `layout(location=0) in vec2 g; uniform float uWin, uBand, uSide; out vec2 p; void main(){ p = vec2(g.x, g.y*uBand); gl_Position = vec4(g.x*2.-1., uSide*(1.-p.y/uWin*2.), 0., 1.); }`;
export const ENDS_FS = /* glsl */ `in vec2 p; out vec4 o; uniform sampler2D tBand; uniform float uBand, uSide, uGap, uDeep, uDusk, uHigh, uTime; uniform vec3 uRight;
float h2(vec2 q){ q = fract(q*vec2(123.34, 456.21)); q += dot(q, q + 45.32); return fract(q.x*q.y); }
void main(){ float deep = mix(uDeep, uRight.z, smoothstep(uRight.x, uRight.y, p.x)), s = max(0., deep-p.y)/max(deep, 1.), y = p.y + (s > 0. ? uGap*pow(s, clamp(.6*deep/uGap, 1., 2.)) : 0.); vec3 c = texture(tBand, vec2(p.x, .5+uSide*(.5-y/uBand))).rgb;
  if (uDusk > 0.){ float a = uDusk*max(0., exp(-pow(max(0., p.y-46.)/uHigh, 1.7)) - .02)/.98, l = dot(c, vec3(.3, .59, .11)); c = mix(vec3(l), c, 1.+.28*a)*pow(.96/(1.+pow(l/.75, 1.3)), a) + (h2(gl_FragCoord.xy*.37+fract(uTime)) - .5)*a/200.; }
  o = vec4(c, 1.); }`;
