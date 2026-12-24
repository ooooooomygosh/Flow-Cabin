// The glass itself. Everything is in window pixels, y downwards. The finished picture behind it lies in tPic with all its smaller sizes (uReg: which part of the
// window that is), the whole window once more, small, in tEnv: the rim shows the room it lies in.
const COMMON = /* glsl */ `uniform vec2 uWin; uniform vec4 uReg; uniform sampler2D tPic; uniform float uDpr;
vec3 pic(vec2 p, float lod){ return textureLod(tPic, vec2((p.x-uReg.x)/uReg.z, 1.-(p.y-uReg.y)/uReg.w), lod).rgb; }
float lum(vec3 c){ return dot(c, vec3(.3, .59, .11)); }`;
export const GLASS_VS = /* glsl */ `layout(location=0) in vec2 g; uniform vec2 uWin; uniform vec4 uReg; out vec2 pos; void main(){ pos = uReg.xy + g*uReg.zw; gl_Position = vec4(pos.x/uWin.x*2.-1., 1.-pos.y/uWin.y*2., 0., 1.); }`;

export const GLASS_FS = /* glsl */ `in vec2 pos; out vec4 o; ${COMMON}
uniform sampler2D tEnv; uniform vec4 uA, uB, uBead, uHov, uPress, uWave, uL0, uL1, uGlow, uLine, uStill, uQuiet[4], uLumps[5], uFrom[5], uGrains[14]; uniform vec3 uC0, uC1, uGlowC; uniform float uTime, uR, uK, uUp, uBev, uPush, uSoft, uTone, uBeat, uCap, uWet, uMist, uDeep, uRim, uRing, uLumpN; uniform vec2 uHand;
float h1(float n){ return fract(sin(n*91.3458)*47453.5453); }
float h2(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
float rbox(vec2 p, vec2 c, vec2 h, float r){ r = min(r, min(h.x, h.y)); vec2 q = abs(p-c)-h+r, m = max(q, 0.); return pow(pow(m.x, 2.5)+pow(m.y, 2.5), .4) + min(max(q.x, q.y), 0.) - r; }
float body(vec2 p){ float a = rbox(p, uA.xy, uA.zw, uR); if (uB.z <= 0.) return a; float b = rbox(p, uB.xy, uB.zw, uR); if (uK < .01) return min(a, b); float h = max(uK-abs(a-b), 0.)/uK; return min(a, b)-h*h*uK*.25; }
vec2 slope(vec2 p){ const vec2 e = vec2(.7, 0.); vec2 n = vec2(body(p+e.xy)-body(p-e.xy), body(p+e.yx)-body(p-e.yx)); return n/max(length(n), 1e-4); }
float line(float x, float w){ x /= w; return exp(-x*x); }
/** Where something is written the glass lies still. */
float seek(vec2 p){ vec2 d = max(abs(p-vec2(clamp(uHand.x, uLine.x, uLine.y), uLine.z-19.))-vec2(17., 7.), 0.); return uLine.w*smoothstep(26., 13., abs(uHand.y-uLine.z))*exp(-dot(d, d)/260.); } // where the time stands while a place in the song is looked for
float quiet(vec2 p){ float s = 0.; for (int i = 0; i < 4; i++) if (uStill[i] > .01){ vec2 d = max(abs(p-uQuiet[i].xy)-uQuiet[i].zw, 0.); s = max(s, uStill[i]*exp(-dot(d, d)/420.)); } return s; }
/** One lamp on an edge that looks towards \`n\`: bright where it faces the lamp, and once more, weaker, where the light leaves the glass on the other side. */
float edge(vec2 n, vec2 p, vec4 l){ vec2 v = l.xy-p; float r = length(v), f = dot(n, v/max(r, 1.)); return l.z*(.42+.58*exp(-r/520.))*(pow(max(f, 0.), 1.7) + .34*pow(max(-f, 0.), 2.6)); }
float glint(vec3 N, vec2 p, vec4 l, float sharp){ vec3 L = normalize(vec3(l.xy-p, l.w)), H = normalize(L+vec3(0., 0., 1.)); return l.z*(.35+.65*exp(-length(l.xy-p)/480.))*pow(max(dot(N, H), 0.), sharp); }
/** Water on the glass: still beads, and a few that run. A bend of the view, and light. */
// a drop is a small lens of its own: the room upside down in it, so dark above, bright below, and one point of light from the lamp. None lies on the line of the song, where it would pass for a traveller, or on words
vec4 drop(vec2 d, float R, float a){ float l = length(d)/R, m = a*smoothstep(1., 1.-1.1/R, l); return m*vec4(-d*(1.5+1.6*l*l), .55*smoothstep(.15, .95, d.y/R)+1.5*line(length(d-vec2(-.30, -.38)*R), max(.55, R*.17)), .52*smoothstep(.1, .95, -d.y/R*.6+l*.55)); }
float dry(vec2 c){ return step(quiet(c), .25)*(1.-step(abs(c.y-uLine.z), 10.)*step(uLine.x-6., c.x)*step(c.x, uLine.y+6.)); }
vec4 water(vec2 p){ vec4 r = vec4(0.);
  for (int k = 0; k < 2; k++){ float s = k == 0 ? 13. : 31.; vec2 q = p/s, i = floor(q), f = fract(q)-.5; float n = h2(i+float(k)*17.+3.); if (n < 1.-uWet*(k == 0 ? .36 : .95)) continue; float life = fract(uTime*.022*(.5+n)+n*9.), R = (k == 0 ? 1.3 : 2.9)+(k == 0 ? 1.1 : 2.3)*h1(n*13.); vec2 c = (vec2(h1(n*51.), h1(n*77.))-.5)*(1.-2.2*R/s); r += drop((f-c)*s*vec2(1., .90), R*(.55+.45*smoothstep(0., .25, life)), dry((i+.5+c)*s)*smoothstep(0., .03, life)*(1.-smoothstep(.93, 1., life))); }
  float w = 74., col = floor(p.x/w), n = h1(col*3.7+2.), x0 = (col+.25+.5*h1(col*1.3))*w; if (n < uWet*.8){ float y = mod(uTime*(10.+20.*n)+n*400., 230.)-30., Y = p.y-(uA.y-uA.w), x = x0 + sin(Y*.07+n*40.)*3.; if (dry(vec2(x0, p.y)) > .5){ vec2 d = vec2(p.x-x, Y-y); r += drop(d*vec2(1., .80), 3.6, 1.); float tail = smoothstep(1.9, .5, abs(d.x))*step(d.y, -2.)*smoothstep(-46., 0., d.y); r += vec4(-d.x*tail, 0., tail*.07, tail*.05); } }
  return r; }
/** How high the snow lies, seen from the play button, and how it looks: \`h\` 0 at its foot … 1. */
float lies(float x){ return uCap*(4.6+7.4*vn(vec2(x*.030+9., 2.))+2.6*vn(vec2(x*.13+9., 7.))); }
vec3 snow(vec2 p, float h){ vec3 amb = textureLod(tEnv, vec2(p.x, uWin.y-p.y+60.)/uWin, 6.).rgb; float lay = smoothstep(0., .55, h+(vn(p*vec2(.10, .35))-.5)*.35); vec3 c = mix(vec3(.52, .57, .80), vec3(.90, .92, 1.), lay)*(.80+.28*uL1.z)*.94 + amb*.22 + uC0*edge(vec2(0., -1.), p, uL0)*.40 + uC0*edge(vec2(0., 1.), p, uL0)*(1.-lay)*.30; float dim = dot(amb, vec3(.3, .55, .15)); c *= mix(.70, 1., smoothstep(.03, .30, dim))*mix(vec3(1.), min(vec3(1.5), amb/max(dim, .02)), .16); return min(c+(h2(floor(p*2.))-.5)*.035, vec3(1.)); }
void main(){
  vec2 p = pos, n = slope(p); float d = body(p); vec3 raw = pic(p, 0.); if (uUp < .003 || (d > 44. && uLumpN < .5)){ o = vec4(raw, 1.); return; }
  // under it: a soft shadow away from the lamp, and in it the light the glass has gathered
  vec2 away = normalize(p-uL0.xy+vec2(0., .01)); float far = uL0.z/(uL0.z+uL1.z+.001); vec2 so = vec2(away.x*5.*far, 6.);
  float sd = body(p-so), sh = .46*smoothstep(26., -8., sd)*smoothstep(26., -8., sd) + .22*smoothstep(5., -2., body(p-vec2(0., 1.5))); vec3 under = raw*(1.-sh*uUp*uDeep);
  float back = pow(max(dot(n, away), 0.), 1.6); if (uB.z > 0.) back *= mix(1., smoothstep(0., 13., abs(rbox(p, uA.xy, uA.zw, uR)-rbox(p, uB.xy, uB.zw, uR))), smoothstep(-24., 0., uB.x-uB.z-uA.x-uA.z)); /* between two pieces it belongs to neither */ under += (raw*.9+.10)*uC0*uL0.z*uUp*(.20*line(d-5.5, 3.2)+.16*line(d-9., 7.))*back;
  vec3 c = under;
  if (d < 1.){
    // the body; where a word stands near the edge, it is calm from closer to the edge on
    float t = clamp(-d/uBev, 0., 1.), e = 1.-t, at = seek(p), word = quiet(p), core = max(smoothstep(.25, mix(1., .6, word), t), at*.94), still = mix(.30, 1., max(word, at))*core; vec2 off = -n*uPush*(e*e*e+.20*e)*(1.-.6*at);
    off += vec2((uA.x-p.x)*.010, (uA.y-p.y)*.07)*t;
    // the bead of the play button, and the one that goes with the hand
    vec2 bp = p-uBead.xy; float bl = length(bp), db = bl-uBead.z, bi = clamp(.5-db*uDpr, 0., 1.)*step(.5, uBead.z), be = 1.-clamp(-db/8., 0., 1.); vec2 bn = bp/max(bl, .01); off += bi*uBead.w*(-bn*15.*be*be*be-bp*.16);
    float dh = 9., hi = 0.; vec2 hn = vec2(0.); if (uHov.w > .01){ vec2 hh = vec2(uHov.z, 17.); dh = rbox(p, uHov.xy, hh, 17.); hn = (p-uHov.xy)/hh; hn /= max(length(hn), .01); hi = clamp(.5-dh*uDpr, 0., 1.)*uHov.w; float he = 1.-clamp(-dh/6., 0., 1.); off -= hi*hn*7.*he*he; }
    // where a finger presses it gives; let go, one flat ring runs outwards from there and bends what it passes
    float ring = 0., lit = 0.; if (abs(uPress.z) > .002){ vec2 v = p-uPress.xy; off += v*exp(-dot(v, v)/420.)*uPress.z*.42; }
    if (uPress.w < .5){ float T = uPress.w/.5, A = uRing*pow(1.-T, .8), R = 12.+250.*(1.-(1.-T)*(1.-T)), W = 9.+7.*T; vec2 v = p-uPress.xy; float r = length(v), q = (r-R)/W; ring = A*exp(-q*q); lit = A*exp(-(q-.35)*(q-.35)*2.6)-.8*A*exp(-(q+.75)*(q+.75)*2.2); off -= v/max(r, 1.)*q*ring*30.; }
    // another song: a wave goes through it
    float wv = uWave.z*line(p.x-uWave.x, 30.), ws = sin((p.x-uWave.x)*.17); off.x += wv*ws*11.; off.y += wv*cos((p.x-uWave.x)*.17)*3.;
    if (uBeat > .01) off += bn*uBeat*1.1*sin(bl*.34-uTime*13.)*exp(-bl/90.)*(1.-bi);
    vec4 wet = vec4(0.); if (uWet > .01){ wet = water(p)*uUp; off += wet.xy; }
    vec2 q = p + off*uUp; float lod = mix(.2, uSoft+3.*still, core)*uUp + log2(uDpr), s = exp2(lod)/uDpr*.85*uUp;
    c = pic(q, lod)*.32 + (pic(q+vec2(s, s*.5), lod)+pic(q+vec2(-s*.5, s), lod)+pic(q-vec2(s, s*.5), lod)+pic(q-vec2(-s*.5, s), lod))*.17; if (uUp < .4) c = mix(raw, c, uUp*2.5);
    // it takes as much light away as the words need, and no more: dark places stay as clear as they are
    float L = lum(pic(q, log2(16.*uDpr)))*.65 + lum(textureLod(tEnv, vec2(q.x, uWin.y-q.y)/uWin, 4.).rgb)*.35, tone = uTone*(1.-.06*still), g = min(1., tone/(L+.02)); vec3 deep = c*g*mix(vec3(1.), vec3(1.17, .88, .66), (1.-g)*1.15); deep *= min(1., tone*mix(1.35, 1.16, still)/(lum(deep)+.001)); c = mix(c, deep, mix(.25, .96, core)*uUp); // bright light turns to amber in it, not to grey
    c *= mix(vec3(1.), mix(vec3(1.01, .99, .955), vec3(1., .92, .80), e*e), uUp);
    // mist, wiped off where the hand has been, and never before the words
    if (uMist > .01){ float m = uMist*smoothstep(.28, .75, vn(p*.021+vec2(uTime*.02, 3.))*.7+vn(p*.07)*.3)*smoothstep(uA.x-uA.z+uA.z*.9, uA.x-uA.z, p.x)*(1.-.92*line(length(p-uHand), 46.))*(1.-.9*still); c = mix(c, vec3(lum(c))*.5+vec3(.30, .27, .24)*uTone*2.4, m*.55*uUp); }
    // who travels on the line has a light of its own: it lies in the body as a small warm spot and bends with the rest, and the lower rim catches a little of it
    if (uGlow.z > .01){ vec2 v = q-off*.4-uGlow.xy; float r2 = dot(v, v); c += uGlowC*uGlow.z*(.15*exp(-r2/340.)+.045*exp(-r2/3000.) + .20*line(d+1.4, 1.3)*exp(-v.x*v.x/900.)*max(0., n.y)); }
    // the room in the rim
    vec3 N = normalize(vec3(n*2.1*pow(e, 1.7), 1.)); vec2 rp = p+n*(46.+230.*e); vec3 R = textureLod(tEnv, vec2(rp.x, uWin.y-rp.y)/uWin, 2.2).rgb; c += R*(pow(e, 4.)*.42+.03*smoothstep(uA.y+4., uA.y-uA.w, p.y)*(1.-still))*uUp;
    float a0 = edge(n, p, uL0), a1 = edge(n, p, uL1), rim = line(d+.75, .62); c *= 1.-(.40*line(d+2.6, 1.5)+.16*line(d+7., 5.)*max(0., -n.y))*uUp*uRim;
    { float b = (p.y-uA.y+uA.w)/24.; if (b < 1.){ vec3 up = textureLod(tEnv, vec2(p.x+(p.x-uA.x)*.45, uWin.y-(uA.y-uA.w)+70.+b*uWin.y*.62)/uWin, 1.2).rgb; c += up*(.35+up)*(1.-b)*(1.-b)*smoothstep(0., .10, b)*.30*uUp*(1.-.8*still); } } // the upper bevel shows what stands above it, upside down and small: the window, the fire, the country going by
    c += (uC0*(glint(N, p, uL0, 90.)*.40)+uC1*(glint(N, p, uL1, 90.)*.30))*uUp*uRim*(1.-.7*still); c += (uC0*a0*1.25+uC1*a1*1.1+R*.16+.03)*rim*uUp*uRim;
    float in_side = pow(max(dot(n, away), 0.), 1.4)*far; c += uC0*uL0.z*in_side*(.13*line(d+5., 3.)+.07*smoothstep(-26., -4., d))*uUp; // and the light that has gone through it gathers on the far side
    // light on the beads
    { float r0 = edge(bn, p, uL0)+edge(bn, p, uL1)*.8, out_ = exp(-max(db, 0.)/4.5)*(1.-bi)*step(.5, uBead.z); c *= 1.-.26*out_*uUp*uBead.w; vec3 bN = normalize(vec3(bn*1.7*pow(be, 1.5), 1.)); c = mix(c, c*1.10+uC0*uL0.z*.030+uC1*uL1.z*.02+.012, bi*uUp*uBead.w); c += bi*uUp*uBead.w*(uC0*glint(bN, p, uL0, 34.)*.34+uC1*glint(bN, p, uL1, 34.)*.24); c += (uC0*r0+.07)*line(db+.7, .8)*.62*uUp*uBead.w*step(.5, uBead.z); }
    if (hi > .003){ c = mix(c, c*1.10+.030, hi*uUp); c += (.05+edge(hn, p, uL0)*.30+edge(hn, p, uL1)*.25)*line(dh+.7, .8)*uHov.w*uUp; }
    c += (uC0*uL0.z*.5+uC1*uL1.z+.10)*max(0., wv*ws)*.16*uUp; c = c*(1.-wet.w)+wet.z*(R*.55+uC0*uL0.z*.34+.12);
    if (ring > .002) c = c*(1.+.55*lit)+(uC0*uL0.z*.8+uC1*uL1.z*.6+.14)*max(0., lit)*.24*uUp;
    c = mix(under, c, clamp(.5-d*uDpr, 0., 1.));
  }
  // snow along the upper edge
  if (uCap > .01 && uLumpN < .5 && n.y < -.2 && uB.z <= 0.){ float hgt = lies(p.x-uBead.x)*smoothstep(.42, .86, -n.y), in_ = clamp((hgt-d)*uDpr*.8, 0., 1.)*clamp((d+1.6+1.8*vn(vec2(p.x*.12, 9.)))*uDpr*.8, 0., 1.)*step(.6, hgt); c = mix(c, snow(p, clamp(d/max(hgt, 1.), 0., 1.)), in_*uUp); }
  // and on its way down, in a few large pieces, always beside the glass and never over it
  if (uLumpN > .5 && d > -2.){ float gone = clamp((d+1.6)*uDpr, 0., 1.)*uUp;
    for (int i = 0; i < 5; i++){ vec4 l = uLumps[i]; if (float(i) >= uLumpN) break; vec2 v = p-l.xy; if (abs(v.x) > l.z+26. || abs(v.y) > l.z+26.) continue; float cs = cos(l.w), sn = sin(l.w); vec2 w = v; v = mat2(cs, -sn, sn, cs)*v; float x = abs(v.x)/l.z, k = uFrom[i].y, lump = smoothstep(1., 2.2, k), dome = pow(max(0., 1.-x*x), .42), side = l.z-abs(v.x)-vn(vec2(v.y*.22, float(i)*5.+sign(v.x)))*2.2*(1.-lump), hgt = lies(uFrom[i].x+v.x*mix(1., k*.5, lump))*k*mix(.30+.70*sqrt(clamp(side/8., 0., 1.)), dome, lump), foot = (2.4+1.6*vn(vec2(v.x*.16, float(i))))*mix(1., dome, lump)+lump*3.4*dome;
      float in_ = clamp((hgt+v.y)*uDpr*.8, 0., 1.)*clamp((foot-v.y)*uDpr*.8, 0., 1.)*clamp(side*uDpr*.8, 0., 1.)*step(x, 1.); if (in_ < .002) continue;
      vec3 s = snow(p, clamp(mix(-v.y/max(hgt, 1.), (foot-v.y)/max(hgt+foot, 1.), lump), 0., 1.)); vec2 m = w/vec2(l.z, max(hgt, 6.))+vec2(0., .35); float round_ = smoothstep(-.25, 1.15, dot(m, normalize(p-uL0.xy+vec2(0., 60.)))); c = mix(c, s*mix(vec3(1.), mix(vec3(.66, .72, .90), vec3(.50, .58, .92), smoothstep(.5, .1, uL1.z)), round_*lump*.85), in_*gone); } // round: away from the light it lies in its own blue shade
    for (int i = 0; i < 14; i++){ vec4 g = uGrains[i]; if (g.z > .05) c = mix(c, snow(p, .8), clamp((g.z-length(p-g.xy))*uDpr+.5, 0., 1.)*.9*gone); } }
  o = vec4(c, 1.); }`;
