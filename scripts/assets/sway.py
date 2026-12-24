"""What bends in the wind and what stands still, cut out of the paintings themselves.

    python3 scripts/assets/sway.py [public/art] [only this style] [only this room]

The stage bends branches and curtains inside an ellipse (src/stage/alive.ts). In the paintings they stand in front of window frames,
railings and walls, and those must not bend with them. So for every room this writes sway/<style>-<room>.webp, and once more with -green
where something grows outside the window. It is one picture above another, both as large as the master.
Upper half. Red: what sways in the room or in the open. Green: what sways behind the panes. Blue: how freely it may do so there, nothing at
all along a frame, a roof or a pillar.
Lower half, for every point at the edge of a plant: how far away the point is that shows when the plant has moved, red to the side and green
down, 128 is none. So the frame, the rail or the wall goes on behind it.

sway.json says by hand what is what, in pixels of the master, taken from the pictures by eye: lines and spots on the plant and on what stands
behind it (`plant`, `still`), surfaces that are all plant or all still (`spare`, `areas`), where the plant ends (`never`: the rim of a vase), how
far from such a mark it can reach (`near`), how large a gap in it still goes along (`dense`), the box of a railing (`posts`) or
of the bar of a window (`bars`), and for what is outside the places with something built on them (`built`), the panes from edge to edge where
bars run straight (`panes`, as columns and rows) and how far from a frame a branch is free (`ramp`: wider than twice its way in a gale, or it is
drawn out into a smear there). From these marks
the machine learns the colours and finds the outline. Run it again whenever a room is painted anew, and look at it: --show <folder>.
"""
import json, os, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as N
from sklearn.ensemble import ExtraTreesClassifier

AT = sys.argv.index('--show') if '--show' in sys.argv else len(sys.argv)
SHOW, ARGS = sys.argv[AT + 1] if AT + 1 < len(sys.argv) else None, sys.argv[1:AT]
HERE = os.path.dirname(os.path.abspath(__file__))
ART = ARGS[0] if ARGS else os.path.join(HERE, '..', '..', 'public', 'art')
ONLY = ARGS[1:3]
W, H = 1672, 941
S = 2560 / W
OUT = {'house', 'roof', 'rest', 'brew', 'plan'}  # here the seasons change what sways


def lab(a):
    a = (a / 255) ** 2.2 @ np.array([[.4124, .2126, .0193], [.3576, .7152, .1192], [.1805, .0722, .9505]]); a = np.cbrt(a / np.array([.95, 1, 1.089]) + 1e-4)
    return np.stack([116 * a[..., 1] - 16, 500 * (a[..., 0] - a[..., 1]), 200 * (a[..., 1] - a[..., 2])], -1).astype(np.float32)


def marks(shape, box, lines, w):
    m = Image.new('L', shape[::-1]); d = ImageDraw.Draw(m); at = lambda p: ((p[0] - box[0]) * S, (p[1] - box[1]) * S)
    for s in lines or []:
        if isinstance(s[0], list): d.line([at(p) for p in s], fill=255, width=max(1, round(w * S)), joint='curve')
        else: (x, y), r = at(s), (s[2] if len(s) > 2 else w) * S; d.ellipse([x - r, y - r, x + r, y + r], fill=255)
    return np.asarray(m) > 0


def areas(shape, box, shapes):
    m = Image.new('L', shape[::-1]); d = ImageDraw.Draw(m)
    for s in shapes or []: d.polygon([((x - box[0]) * S, (y - box[1]) * S) for x, y in s], fill=255)
    return np.asarray(m) > 0


def cut(e, plates):
    """The plant in its box, as large as the paintings are. All lights and, where it is the same plant, both seasons are asked at once."""
    b = e['box']; px = [round(v * S) for v in b]; F = []
    for p in plates: a = lab(np.asarray(Image.open(p).convert('RGB').crop(px), np.float32)); F += [N.gaussian_filter(a, (k, k, 0)) for k in (.6, 1.3)]
    F = np.concatenate(F, -1); sh = F.shape[:2]; built = areas(sh, b, e.get('areas')); P = marks(sh, b, e.get('plant'), 1.2) | areas(sh, b, e.get('spare')); Q = (marks(sh, b, e['still'], 2.2) | built) & ~P
    X = F.reshape(-1, F.shape[-1]); r = np.random.default_rng(1); some = lambda m: (lambda i: i if len(i) < 12000 else r.choice(i, 12000, False))(np.flatnonzero(m)); p, q = some(P), some(Q)
    t = ExtraTreesClassifier(160, min_samples_leaf=3, class_weight='balanced', n_jobs=1, random_state=0).fit(np.vstack([X[p], X[q]]), np.r_[np.ones(len(p)), np.zeros(len(q))])
    m = N.gaussian_filter(t.predict_proba(X)[:, 1].reshape(sh).astype(np.float32), .9) > .5
    if 'near' in e: m &= N.distance_transform_edt(~P) < e['near'] * S
    m = (N.binary_closing(m, iterations=2) | P) & ~built & ~areas(sh, b, e.get('never')); part, n = N.label(N.binary_dilation(m, iterations=2)); keep = np.zeros(n + 1, bool); keep[np.unique(part[P])] = True; keep[0] = False; m &= keep[part]  # what hangs together with a mark
    hole, _ = N.label(~m); m |= np.bincount(hole.ravel())[hole] < e.get('dense', 80)  # what one sees through so small a gap goes along
    if 'dense' in e: wide = N.distance_transform_edt(~m) > 5.5; m |= (N.distance_transform_edt(~wide) > 5.5) & ~built & ~areas(sh, b, e.get('never'))  # and through a narrow one
    # the outline is part of the plant, and beyond it there is a point and a half to fade in
    soft = np.clip(1 - (N.distance_transform_edt(~m) / S - 1.5) / 1.2, 0, 1) * ~areas(sh, b, e.get('never')) * ~built
    return px, soft.astype(np.float32)


def small(a): return np.asarray(Image.fromarray(a.astype(np.float32), 'F').resize((W, H), Image.BOX))


def behind(plant, still, plates, deep=13, half=4, far=46, posts=None, bars=None):
    """What stands behind the plant, put together from pieces of what one sees beside it (Criminisi): for every point how far away the one is that takes
    its place. A piece fits when it goes on what is there already in every light, so the same distances hold for all of them. Lines first, then surfaces. No plant moves by more than `deep`.
    `posts`, `bars`: a box where everything goes straight up and down, or straight to the sides."""
    dx, dy = np.zeros((H, W), np.int16), np.zeros((H, W), np.int16); hole = (plant > 0) & ~still; hole &= N.distance_transform_edt(hole) < deep
    if not hole.any(): return dx, dy
    A = np.concatenate([lab(np.asarray(Image.open(p).convert('RGB').resize((W, H), Image.LANCZOS), np.float32)) for p in plates], -1) / np.sqrt(len(plates)); part, n = N.label(N.binary_dilation(hole, iterations=8))
    for box in N.find_objects(part):
        m = half + far + 1; y0, y1, x0, x1 = max(0, box[0].start - m), min(H, box[0].stop + m), max(0, box[1].start - m), min(W, box[1].stop + m); cut_ = np.s_[y0:y1, x0:x1]; pad = lambda a, v=0: np.pad(a, [(m, m), (m, m)] + [(0, 0)] * (a.ndim - 2), constant_values=v)
        a, todo, know = pad(A[cut_]).astype(np.float32), pad(hole[cut_], False), pad(still[cut_], False); src = N.binary_erosion(know, np.ones((2 * half + 1,) * 2)); ox, oy = np.zeros(todo.shape, int), np.zeros(todo.shape, int)
        edge = np.abs(np.gradient(a, axis=0)).sum(-1) + np.abs(np.gradient(a, axis=1)).sum(-1); edge *= N.binary_erosion(know); trust = know.astype(np.float32); rank = np.zeros(todo.shape, np.float32)
        def look(ya, yb, xa, xb):
            box_ = np.s_[ya - half:yb + half, xa - half:xb + half]; t = N.uniform_filter(trust[box_], 2 * half + 1)[half:-half, half:-half]; e = N.maximum_filter(edge[box_] * know[box_], 5)[half:-half, half:-half]
            near = N.binary_dilation(know[ya - 1:yb + 1, xa - 1:xb + 1])[1:-1, 1:-1]; rank[ya:yb, xa:xb] = np.where(todo[ya:yb, xa:xb] & near, t * (4 + np.minimum(e, 60)), 0)
        look(m, todo.shape[0] - m, m, todo.shape[1] - m); yy, xx = np.mgrid[-far:far + 1, -far:far + 1]; long = np.hypot(yy, xx) * .35 + np.minimum(np.abs(yy), np.abs(xx)) * 1.5  # rails, posts and frames stand upright: rather along them
        while True:
            y, x = divmod(int(rank.argmax()), rank.shape[1]); r = rank[y, x]
            if r <= 0: break
            here = np.s_[y - half:y + half + 1, x - half:x + half + 1]; ok = know[here]; cost = np.zeros(yy.shape, np.float32)
            for j, i in zip(*np.nonzero(ok)): d = a[y - half + j - far:y - half + j + far + 1, x - half + i - far:x - half + i + far + 1] - a[y - half + j, x - half + i]; cost += np.minimum((d * d).sum(-1), 900)
            cost = cost / ok.sum() + long; px, py = x - m + x0, y - m + y0
            within = lambda b: b and b[0] <= px < b[2] and b[1] <= py < b[3]
            if within(posts): cost += np.abs(xx) * 8
            for v in {(int(p), int(q)) for p, q in zip(oy[here][ok], ox[here][ok]) if p or q}:  # rather go on with the piece beside it than begin a new one
                if max(abs(v[0]), abs(v[1])) <= far: cost[v[0] + far, v[1] + far] *= .6
            cost[~src[y - far:y + far + 1, x - far:x + far + 1]] = 1e9
            if within(bars): cost[yy != 0] = 1e9
            k, l = divmod(int(cost.argmin()), cost.shape[1]); k -= far; l -= far; new = todo[here] & ~ok
            if cost.min() >= 1e9: todo[y, x] = False; rank[y, x] = 0; continue
            new &= src[y - half + k:y + half + 1 + k, x - half + l:x + half + 1 + l] | know[y - half + k:y + half + 1 + k, x - half + l:x + half + 1 + l]
            a[here][new] = a[y - half + k:y + half + 1 + k, x - half + l:x + half + 1 + l][new]; edge[here][new] = edge[y - half + k:y + half + 1 + k, x - half + l:x + half + 1 + l][new]; oy[here][new] = k; ox[here][new] = l; trust[here][new] = trust[here][ok].mean() * .9; know[here] |= new; todo[here] &= ~new
            look(max(m, y - 2 * half - 1), min(todo.shape[0] - m, y + 2 * half + 2), max(m, x - 2 * half - 1), min(todo.shape[1] - m, x + 2 * half + 2))
        c = np.s_[m:-m, m:-m]; w = hole[cut_] & (part[cut_] > 0); dx[cut_] = np.where(w & (ox[c] != 0), ox[c], dx[cut_]); dy[cut_] = np.where(w & (oy[c] != 0), oy[c], dy[cut_])
    left = hole & (dx == 0) & (dy == 0); i, j = N.distance_transform_edt(~still, return_distances=False, return_indices=True); yy, xx = np.mgrid[:H, :W]; near = np.maximum(np.abs(j - xx), np.abs(i - yy)) < 100  # nothing beside it is whole: the nearest point
    return np.where(left & near, j - xx, dx), np.where(left & near, i - yy, dy)


def room_(job):
    style, room = job; out, ALL = f'{ART}/sway', json.load(open(os.path.join(HERE, 'sway.json'))); home, done = f'{ART}/{style}/{room}', {}
    at = lambda l, g: next(p for p in ([f'{home}/green/room-{l}.webp'] if g else []) + [f'{home}/room-{l}.webp'] if os.path.exists(p)); lights = lambda years: [at(l, g) for g in years for l in ('day', 'dusk', 'night')]
    for tail in (['', '-green'] if room in OUT else ['']):
        g = tail == '-green'; both = [g] if room in OUT else [False, True] if os.path.exists(f'{home}/green') else [False]
        front, back, free, leaves = np.zeros((1440, 2560), np.float32), np.zeros((H, W), np.float32), np.zeros((H, W), np.float32), False
        air = next((p for p in (f'{ART}/air/{style}-{room}{tail}.webp', f'{ART}/air/{style}-{room}.webp') if os.path.exists(p)), None)
        glass = np.asarray(Image.open(air).convert('RGB').resize((W, H), Image.BILINEAR))[..., 2] > 127 if air and room != 'house' else np.ones((H, W), bool)
        for i, e in enumerate(ALL):
            if e['room'] != room or e.get('style', style) != style or e.get('season') == ('white' if g else 'green'): continue
            if e.get('back'):
                m = Image.new('L', (W, H)); d = ImageDraw.Draw(m)
                for s in e.get('built', []): d.polygon([tuple(p) for p in s], fill=255)
                ok = glass & (np.asarray(m) == 0)
                if 'panes' in e:  # a leaf before a bar frays the found edge, and a bevel as bright as the sky is taken for glass: then the bar would go with the branch
                    line = [np.array([any(a <= v < b for a, b in e['panes'][n]) for v in range(k)]) for n, k in (('y', H), ('x', W))]; ok = np.outer(*line) & (np.asarray(m) == 0) & ~N.binary_dilation((front.max() > 0) & (small(front) > .004), iterations=4) & ~N.binary_dilation(N.binary_opening(~glass, iterations=3), iterations=2)
                k = np.clip(N.distance_transform_edt(np.pad(ok, 1, mode='edge'))[1:-1, 1:-1] / e.get('ramp', 14), 0, 1); free = k * k * (3 - 2 * k); back = np.maximum(back, ok)
            if 'still' in e:
                if i not in done: done[i] = cut(e, lights([g] if 'season' in e else [False, True] if os.path.exists(f'{home}/green') else [False]))
                (x0, y0, x1, y1), m = done[i]; y1 = min(y1, 1440); m = m[:y1 - y0]; full = np.zeros_like(front) if e.get('back') else front; full[y0:y1, x0:x1] = np.maximum(full[y0:y1, x0:x1], m)
                if e.get('back'): back = small(full) * (small(full) > .004) * glass; leaves = True
        front = small(front) * (small(front) > .004); fx, fy = behind(front, front <= 0, lights(both), **{k: e[k] for e in ALL if e['room'] == room for k in ('posts', 'bars') if k in e}); bx, by = behind(back, (back <= 0) & glass, lights(both)[::2], 9, 3, 24) if leaves else (0, 0); here = front > 0  # foliage before the sky: less will do
        up = np.dstack([front * 255, back * 255, free * 255]); low = np.dstack([np.where(here, fx, bx) + 128, np.where(here, fy, by) + 128, here * 0]); f = f'{out}/{style}-{room}{tail}.webp'
        Image.fromarray(np.vstack([up, low]).round().clip(0, 255).astype(np.uint8)).save(f, lossless=True, method=6); print(style, room, tail or '-', f'{(front > .5).mean():.3f} {(back > .5).mean():.3f}', os.path.getsize(f) // 1024, 'KB', flush=True)
        if SHOW: a = np.asarray(Image.open(at('day', g)).convert('RGB').resize((W, H), Image.LANCZOS), np.float32) * .55; a[..., 0] += front * 110; a[..., 1] += back * free * 90; Image.fromarray(a.clip(0, 255).astype(np.uint8)).save(f'{SHOW}/{style}-{room}{tail}.jpg', quality=88)


def main():
    os.makedirs(f'{ART}/sway', exist_ok=True); rooms = dict.fromkeys(e['room'] for e in json.load(open(os.path.join(HERE, 'sway.json'))))
    with Pool(4) as p: p.map(room_, [(s, r) for r in rooms for s in ('ink', 'soft') if [s, r][:len(ONLY)] == ONLY], 1)


if __name__ == '__main__': main()
