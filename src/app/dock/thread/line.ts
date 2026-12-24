// The song as a line inside the glass: two small canvases over its box, one for what stays (the line) and one for who travels on it.
// Nothing here goes through React. It draws when something has moved, at the pace the moment needs, and nothing at all while the player is away or hidden.
import { levels, player, position } from '../../../player/index.ts';
import type { Track } from '../../../shared/types.ts';
import { hourNow, lightAt, scene } from '../../../scene/state.ts';
import { theStage } from '../../../scene/look.ts';
import { flame } from '../../../stage/alive.ts';
import { isScene, nav } from '../../nav.ts';
import { glow } from '../glow.ts';
import { Cord, own } from './cord.ts';
import { handOf } from './hands.ts';
import { ease, hold, mix, type Hand, type Look } from './hand.ts';
import { SIZES } from './strip.ts';

/** Air of the canvases round the box: for steam above, for snow and the round of a bead at the sides. */
const SIDE = 14, OVER = 16, UNDER = 8;
export interface Line {
  /** A finger holds the traveller at this window x, `to` pixels off the line; null lets go, `keep` if the song goes there. Says which share of the song it is. */
  hold(x: number | null, to?: number, keep?: boolean): number;
  /** A finger is over the line here (window x), or nowhere. */
  finger(x: number | null): void;
  free(): void;
}
/** `say`: where the time belongs that is shown over the line, in pixels of the box, and which share of the song it tells. */
export function createLine(box: HTMLElement, still: HTMLCanvasElement, live: HTMLCanvasElement, say: (x: number, y: number, share: number) => void): Line {
  const gs = still.getContext('2d')!, gl = live.getContext('2d')!, cord = new Cord(), calm = matchMedia('(prefers-reduced-motion: reduce)');
  let W = 0, H = 0, CW = 0, CH = 0, d = 1, hand: Hand = handOf(nav.get().view), id = '', nums = own(''), at0 = { x: 0, y: 0 }, moving = 0;
  let u = -1, was = 0, speed = 0, go = 0, held: number | null = null, off = 0, gripped = 0, tip: number | null = null, tipX = 0, tipK = 0, lift = -1;
  /** How far the line is drawn, how much of the old one is still there, and who comes next. */
  let drawn = 0, fade = 0, next: { hand: Hand; id: string } | null = null, laid = false;
  /** A place just chosen counts until the sound has got there. How far the song has come in, how much is wrong with it, how long one has been waiting. */
  let heard = -1e9, place = 0, kept: { at: number; till: number } | null = null, ready = 1, ill = 0, waits = 0; // the player is asked for its place eight times a second
  /** Where the song began and ended on the line when it was drawn last. */
  let from0 = 0, to0 = 0;
  /** How much snow lies on the line. */ let white = scene.get().white ? 1 : 0;
  let raf = 0, timer: ReturnType<typeof setTimeout> | undefined, last = 0, awake = 0, dirty = true, t = 100 + Math.random() * 90, seen = '', alive = true;

  const look = {} as Look, wide = () => ease((W - 170) / 110), size1 = () => mix(SIZES[0], SIZES[1], wide()), base = () => { const k = wide(), y = H / 2 + hand.low * mix(1, .75, k); return k % 1 ? y : (Math.round(y * d) + (d === 1 ? .5 : 0)) / d; }, // a fine line wants whole pixels
    x0 = () => 1 + (hand.lead ?? 0) * size1(), x1 = () => W - 2 - hand.body[1] * .5;
  /** The place under the finger rises to meet it, a rail hardly. */
  const bow = () => 2.8 * (1 - .8 * hand.stuff.round), at = (x: number) => { const a = x0(); return base() + cord.at((x - a) / Math.max(1, x1() - a)) - (tipK > .01 ? bow() * tipK * Math.exp(-(((x - tipX) / 15) ** 2)) : 0); };
  look.edge = 1; look.at = at; look.tilt = (x) => Math.atan((at(x + 3) - at(x - 3)) / 6); look.near = (x) => (tipK > .01 ? tipK * Math.exp(-(((x - tipX) / 13) ** 2)) : 0);
  const song = (): Track | undefined => { const s = player.get(); return s.queue[s.index]; };
  const fetch_ = (h: Hand) => h.ready?.(d, () => { dirty = true; wake(); });
  /** The box has another size. The canvases grow by steps and are drawn at once, so that nothing blinks while the glass opens. */
  const size = () => {
    const w = box.clientWidth, h = box.clientHeight, D = Math.min(3, devicePixelRatio || 1); if (!w || !h) return; const cw = Math.ceil((w + SIDE * 2) / 160) * 160, ch = h + OVER + UNDER; W = w; H = h; moving = performance.now() + 700; dirty = true;
    if (cw !== CW || ch !== CH || D !== d) { CW = cw; CH = ch; if (D !== d) { d = D; fetch_(hand); } for (const c of [still, live]) { c.width = Math.round(CW * d); c.height = Math.round(CH * d); c.style.width = `${CW}px`; c.style.height = `${CH}px`; } } if (drawn >= 1 && !next) draw(0); wake();
  };
  /** Another song or another room: the old line goes, the new one is drawn from the left. */
  const anew = () => { const key = song()?.id ?? '', h = handOf(nav.get().view); if (laid && h === (next?.hand ?? hand) && key === (next?.id ?? id)) return; next = { hand: h, id: key }; fetch_(h); wake(); };
  const away = () => { const n = nav.get(); return document.hidden || n.idle && isScene(n.view) && !n.panel; };

  const plan = (ms: number) => { clearTimeout(timer); timer = undefined; if (raf || !alive) return; if (ms < 24) raf = requestAnimationFrame(frame); else if (ms < 6e4) timer = setTimeout(() => { raf ||= requestAnimationFrame(frame); }, ms - 10); };
  const wake = () => { awake = performance.now() + 700; heard = -1e9; plan(0); };
  const frame = (now: number) => {
    raf = 0; if (!alive) return; if (document.hidden || away() && now > awake) { last = 0; glow.k = 0; return; }
    const back = !last, dt = last ? Math.min(1.5, Math.max(.001, (now - last) / 1000)) : 1 / 60, quiet = calm.matches, s = player.get(), playing = s.playing && !s.loading; last = now; t += dt;
    if (next) { fade = laid ? Math.max(0, fade - dt / .2) : 0; if (fade <= 0 || quiet) { hand.anew?.(); ({ hand, id } = next); next = null; hand.anew?.(); nums = own(id); cord.rest(); cord.stuff = hand.stuff; drawn = quiet ? 1 : 0; fade = 1; laid = true; u = -1; go = playing ? 1 : 0; ready = 1; } dirty = true; }
    else if (drawn < 1) { drawn = Math.min(1, drawn + Math.min(dt, .1) / 1.05); dirty = true; }
    const lies = scene.get().white ? 1 : 0, air = theStage()?.wish; if (white !== lies) { const by = Math.min(dt, .1) / (air?.quick ? 3.2 : 12); white = back || quiet || !hand.winter || air?.fresh ? lies : lies ? Math.min(1, white + by) : Math.max(0, white - by); dirty = true; } // the pace of the stage; whoever comes in finds the season that is
    // where the song is
    const len = s.duration || song()?.duration || 0, there = len ? hold((heard < now - 120 || kept || held != null ? (heard = now, place = position()) : place) / len) : 0, a = x0(), L = Math.max(1, x1() - a); if (kept && (now > kept.till || Math.abs(there - kept.at) < .004)) kept = null; const want = held ?? kept?.at ?? there;
    if (u < 0 || quiet) u = want; else { const far = want - u; u = Math.abs(far) * L < .6 ? want : u + far * (1 - Math.exp(-dt * (held != null ? 34 : 8.5))); }
    const p = a + L * u, v = dt > .08 || now < moving || drawn < .1 ? 0 : (p - was) / dt; speed += (v - speed) * Math.min(1, dt * 18); if (Math.abs(speed) < 5) speed = 0; was = p;
    const far = len && s.buffered < len - 1 ? hold(s.buffered / len, u) : 1, bad = s.error ? 1 : 0; if (Math.abs(far - ready) > .002) { ready += (far - ready) * (1 - Math.exp(-dt * 5)); dirty = true; } else ready = far; if (ill !== bad) { ill += (bad - ill) * (1 - Math.exp(-dt * 7)); if (Math.abs(ill - bad) < .01) ill = bad; dirty = true; } waits = s.loading && !s.error && !quiet ? waits + dt : 0;
    const on = playing ? 1 : 0; go = quiet ? on : go + (on - go) * (1 - Math.exp(-dt * (playing ? 5 : 3.6))); if (Math.abs(go - on) < .006) go = on; const grip = held != null ? 1 : 0; gripped += (grip - gripped) * Math.min(1, dt * 14); if (Math.abs(gripped - grip) < .02) gripped = grip;
    const over = tip != null && held == null ? 1 : 0; if (tipK !== over) { tipK += (over - tipK) * (1 - Math.exp(-dt * 16)); if (Math.abs(tipK - over) < .01) tipK = over; dirty = true; } if (tip != null && Math.abs(tip - tipX) > .1) { tipX = tipK < .1 || quiet ? tip : tipX + (tip - tipX) * (1 - Math.exp(-dt * 26)); dirty = true; }
    if (!quiet) cord.step(dt, held != null ? { at: u, to: off * (1 - .9 * hand.stuff.round) } : null); if (!cord.still) dirty = true;
    if (now < moving || !(W > 0)) { const r = box.getBoundingClientRect(); at0 = { x: r.left, y: r.top }; } // only while the glass moves
    draw(dt);
    const quick = !!next || drawn < 1 || held != null || !cord.still || now < moving || tipK !== over || tip != null && Math.abs(tip - tipX) > .1 || Math.abs(want - u) * L > .3 || waits > 0 || ready !== far || ill !== bad || gripped !== grip, creep = playing && len && !held ? 1000 * len / L / d : Infinity;
    plan(quick ? 0 : go !== on ? 33 : Math.max(33, Math.min(quiet ? Infinity : hand.next(look), white !== lies ? 80 : Infinity, creep)));
  };
  const draw = (dt: number) => {
    if (!W) return; const s = player.get(), playing = s.playing && !s.loading, a = x0(), b = x1(), p = u < 0 || !id ? a - (id ? 0 : a) : a + (b - a) * u, sky = scene.get(), quiet = calm.matches, m = playing && !quiet && hand.hears ? levels() : null, light = lightAt(hourNow(sky.hour)), room = theStage();
    look.x0 = a; look.x1 = b; look.p = p; look.k = size1(); look.wide = wide(); look.t = t; look.dt = quiet ? 0 : dt; look.speed = quiet ? 0 : speed; look.go = go; look.beat = m?.beat ?? 0; look.loud = m?.rms ?? 0; look.held = gripped; look.own = nums; look.len = s.duration || song()?.duration || 0; look.id = id; look.d = d;
    look.light = light === 'night' && !sky.lamp ? 'dim' : light; look.snow = sky.snow; look.white = ease(white); look.wind = sky.wind; look.calm = quiet; look.flame = quiet || !hand.hears ? 0 : flame((room as unknown as { t?: number } | null)?.t ?? t, 1);
    if ((a !== from0 || b !== to0) && b > a) { if (to0 > from0 && u >= 0) hand.carry?.(from0 + (to0 - from0) * u, p, (b - a) / (to0 - from0)); from0 = a; to0 = b; }
    const key = `${Math.round(p * d)} ${look.light}`; if (key !== seen) { seen = key; dirty = true; } const from = (g: CanvasRenderingContext2D) => { g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, CW, CH); g.translate(SIDE, OVER); };
    if (dirty) { // the line, when it has changed: the traveller is a pixel further, somebody pulls at it, it is being drawn
      dirty = false; from(gs); gs.save(); gs.globalAlpha = fade; if (drawn < 1) { gs.beginPath(); gs.rect(-SIDE, -OVER, SIDE + (W + 10) * ease(drawn), CH); gs.clip(); } look.g = gs; hand.still(look); gs.restore();
      const thin = (x: number, soft: number, much: number) => { const f = gs.createLinearGradient(x, 0, x + soft, 0); f.addColorStop(0, 'rgba(0, 0, 0, 0)'); f.addColorStop(1, `rgba(0, 0, 0, ${much})`); gs.globalCompositeOperation = 'destination-out'; gs.fillStyle = f; gs.fillRect(x, -OVER, CW, CH); gs.globalCompositeOperation = 'source-over'; }; if (ready < .995) thin(a + (b - a) * ready, 14, .45); if (ill) thin(-SIDE, 1, .5 * ill); // what has not come in yet is fainter, whoever draws
    }
    from(gl); const here = fade * ease(drawn / .4); if (here > .01 && id && u >= 0) { gl.save(); gl.globalAlpha = here; look.g = gl; hand.live(look); gl.restore(); }
    if (waits > .25 && id && drawn >= 1) { const k = (waits / 1.8) % 1, x = p + (b - p) * ease(k), n = Math.min(26, (b - p) * .5), al = Math.sin(k * Math.PI) * hold(waits * 2 - .5), f = gl.createLinearGradient(x - n, 0, x + 4, 0); f.addColorStop(0, 'rgba(255, 244, 220, 0)'); f.addColorStop(.85, `rgba(255, 244, 220, ${.8 * al})`); f.addColorStop(1, 'rgba(255, 244, 220, 0)'); gl.strokeStyle = f; gl.lineWidth = 1.4; gl.beginPath(); for (let q = Math.max(p, x - n); q < Math.min(b, x + 4); q += 3) gl.lineTo(q, at(q)); gl.stroke(); } // one waits: a light runs ahead to look
    const w = id && u >= 0 && !away() ? hand.glow?.(look) : null; glow.k = w ? w.k * here * (light === 'day' ? .45 : 1) : 0; if (w) { glow.x = at0.x + p + (w.x ?? 0); glow.y = at0.y + at(p) + (w.y ?? 0); glow.rgb = w.rgb; }
    tell(dt);
  };
  /** The time stands over the line where the finger is, and over or beside whoever stands there. It gives way upwards, and never leaves the glass. */
  const tell = (dt: number) => {
    const x = held != null ? look.p : tip; if (x == null) { lift = -1; return; } const k = look.k, [l, r, tall] = hand.body, near = ease(1 - Math.max(look.p + l * k - x - 8, x - look.p - r * k - 8, 0) / 12), y = Math.max(0, base() - (held != null ? at(x) : base()) - (hand.path?.(look, x) ?? 0)) + mix(hand.air ?? 8, Math.max(8, tall * k + 1), near);
    lift = lift < 0 ? y : lift + (y - lift) * (1 - Math.exp(-dt * 24)); say(hold(hand.aside ? mix(x, look.p + hand.aside * k, near) : x, 10, W - 10), Math.max(8, base() - lift), share(x));
  };
  const share = (x: number) => hold((x - x0()) / Math.max(1, x1() - x0()));

  const subs = [nav.subscribe((s, p) => { if (s.view !== p.view) anew(); if (s.idle !== p.idle || s.panel !== p.panel || s.view !== p.view) wake(); }), player.subscribe((s, p) => { if (s.index !== p.index || s.queue !== p.queue) anew(); if (s.playing !== p.playing || s.loading !== p.loading || s.error !== p.error || s.duration !== p.duration || !s.playing && s.time !== p.time) wake(); }), scene.subscribe(() => { dirty = true; wake(); })];
  const vis = () => { if (!document.hidden) { last = 0; wake(); } }, see = new ResizeObserver(size), move = () => { moving = performance.now() + 700; wake(); }; see.observe(box); addEventListener('resize', move); document.addEventListener('visibilitychange', vis); size(); anew();
  return {
    hold(x, to = 0, keep) { if (x == null) { if (held != null && keep) kept = { at: held, till: performance.now() + 900 }; const k = held ?? u; held = null; wake(); return k; } held = share(x - box.getBoundingClientRect().left); off = Math.max(to, -7.5 - Math.min(0, hand.path?.(look, look.p) ?? 0)); wake(); return held; },
    finger(x) { tip = x == null ? null : hold(x - at0.x, 0, W); wake(); },
    free() { alive = false; cancelAnimationFrame(raf); clearTimeout(timer); for (const f of subs) f(); see.disconnect(); removeEventListener('resize', move); document.removeEventListener('visibilitychange', vis); glow.k = 0; },
  };
}
