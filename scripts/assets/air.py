"""What the weather needs to know of the paintings, worked out from the paintings themselves.

    python3 scripts/assets/air.py [public/art] [only this style] [only this room]

For every room it finds the sky behind the panes and writes air/<style>-<room>.webp, once more with -green for the paintings
without snow. Red: this is sky. Green: in the sky how close to the horizon, in the land how far away, so that fog knows where to lie.
Blue: this is outside. mask.png says so too, but roughly; on a grey day the room has the light of the evening and the world outside that
of the day, and then every pane has to be cut out cleanly. How a point changes its colour from light to light tells on which side it is.
air/clouds.webp is a sheet of clouds that runs on in both directions. Red: how thick, evened out until a threshold is a share of the
sky. Green: the light that falls on them from above. air/index.json says what there is. Run it again whenever a room is painted anew.
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as N
from scipy.spatial import cKDTree

ART = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'art')
ONLY = sys.argv[2:4]
# Of these the maps were finished by hand. They are only made anew when style and room are both named, and then somebody has to look at them on a grey day.
MENDED = {('ink', 'days'), ('soft', 'days'), ('ink', 'house'), ('soft', 'house'), ('ink', 'shop'), ('soft', 'shop'), ('ink', 'plan'), ('soft', 'brew'), ('ink', 'desk'), ('soft', 'desk')}
SIZE = (1280, 720)
LUMA = np.array([.3, .59, .11], np.float32)
load = lambda p: np.asarray(Image.open(p).convert('RGB').resize(SIZE, Image.LANCZOS), np.float32) / 255


def picture(p):
    """The room by day. If it has been painted on a grey day too, that one is asked: in the sun snow on the roofs is as bright as the sky."""
    dull = p.replace('-day.', '-grey.'); return load(dull if os.path.exists(dull) else p)


def sky(im, win, tol=.05):
    """From the top down: every column remembers the colour of the sky above it and goes on as long as that changes calmly."""
    H, W, _ = im.shape
    g = N.gaussian_filter(im, (.6, .6, 0)); lum = g @ LUMA; rough = np.hypot(N.sobel(lum, 0), N.sobel(lum, 1)) / 8
    S = np.zeros((H, W), np.float32); M = np.zeros((W, 3), np.float32); C = np.zeros(W, np.float32); lost = np.zeros(W); began = None
    for y in range(H):
        w = win[y] > .6; row = g[y]; calm = w & (rough[y] < .022)
        if C.max() == 0:
            if calm.sum() < 8: continue
            L = row[calm] @ LUMA; M[:] = np.median(row[calm][L >= np.percentile(L, 40)], 0); C[:] = .001; began = y
        d = np.abs(row - M).max(1); alive = lost < 34; ok = calm & (d < tol) & alive
        M[ok] = .55 * M[ok] + .45 * row[ok]; C = np.maximum(C * .97, .001); C[ok] = 1
        c = N.gaussian_filter1d(C, 14, mode='nearest'); b = np.stack([N.gaussian_filter1d(M[:, i] * C, 14, mode='nearest') / c for i in range(3)], 1)
        M = np.where(ok[:, None], .8 * M + .2 * b, b)
        lost = np.where(ok, 0, np.where(w, lost + 1, lost + .25))
        S[y] = np.where(alive & (win[y] > .02), np.clip((tol * 2 - d) / tol, 0, 1), 0)
        if (~alive).all(): break
    # only what hangs together with the upper rows; bars and branches in between may be 12 px thick
    on = S > .5; lab, n = N.label(N.binary_dilation(on, iterations=8)); size = N.sum(on, lab, range(1, n + 1)) if n else []
    top = [i + 1 for i in range(n) if size[i] > .02 * on.sum() and np.nonzero(lab == i + 1)[0].min() <= (began or 0) + 90]
    return S * np.isin(lab, top)


def between(im, win, green=None):
    """The same between branches, where no column comes down to it. What is certainly sky gives a picture of the whole sky, smooth and without gaps, and what looks like it at its place is sky too.
    Snow looks like sky, so under snow the painting without it says where to begin."""
    H, W = win.shape; soft = lambda a, s: N.gaussian_filter(a, (s, s) + (0,) * (a.ndim - 2), mode='nearest'); g = soft(green if green is not None else im, .6); L = g @ LUMA; calm = (win > .8) & (np.hypot(N.sobel(L, 0), N.sobel(L, 1)) / 8 < .03)
    sure = (sky(green if green is not None else im, win) > .9) | (calm & (L > .55) & (g[..., 2] > g[..., 0] + .07) & (g[..., 2] > g[..., 1] + .02))
    lab, n = N.label(N.binary_dilation(sure, iterations=6)); sure &= np.bincount(lab.ravel(), sure.ravel(), minlength=n + 1)[lab] > 120

    def whole(img, m):
        few = lambda a: a[:H // 4 * 4, :W // 4 * 4].reshape(H // 4, 4, W // 4, 4, -1).mean((1, 3)); a = few(np.dstack([img * m[..., None], m]).astype(np.float32)); wide = soft(a, 15); a = soft(a, 3.5) + .02 * wide + 1e-7
        up = lambda v: np.asarray(Image.fromarray(v.astype(np.float32)).resize((W, H), Image.BILINEAR)); return np.dstack([up(a[..., i] / a[..., 3]) for i in range(3)]), up(wide[..., 3])
    for _ in range(16):
        more = sure | (calm & (np.abs(g - whole(g, sure)[0]).max(2) < .07) & N.binary_dilation(sure, iterations=9))
        if more.sum() <= sure.sum() * 1.0008: break
        sure = more
    if green is not None: h = soft(im, .6); sure &= np.abs(h - g).max(2) < .09; g = h
    if sure.sum() < 50: return np.zeros_like(win)
    all_, near = whole(g, sure); low = N.maximum_filter1d(np.where(sure.any(0), H - 1 - sure[::-1].argmax(0), -1), 81)[None]
    return np.clip((.17 - np.abs(g - all_).max(2)) / .09, 0, 1) * win * np.clip((low + 8 - np.arange(H)[:, None]) / 6, 0, 1) * (low >= 0) * (near > .004)


def depth(S, win, bars=False):
    """The line where the sky ends, smooth across bars and roofs. Above it 0 … 1 down to the line, below it 1 … 0 down to the sill.
    `bars`: beside them a strip of sky ends with its pane, long before the horizon, and tells nothing about it."""
    H, W = S.shape; on = S > .5; w = win > .5; ys = np.full(W, np.nan)
    for x in range(W):
        r = np.nonzero(on[:, x])[0]
        if len(r): ys[x] = r.max()
    if bars: ys[ys < N.maximum_filter1d(np.nan_to_num(ys), 121) - 34] = np.nan
    ok = ~np.isnan(ys); rows = np.nonzero(w.sum(1) > 3)[0]; low = rows.max() if len(rows) else H; high = rows.min() if len(rows) else 0
    ys = np.interp(np.arange(W), np.arange(W)[ok], ys[ok]) if ok.sum() > 3 else np.full(W, float(high))
    ys = N.gaussian_filter1d(N.median_filter(ys, 41, mode='nearest'), 16, mode='nearest')[None]; y = np.arange(H)[:, None]
    return np.where(y <= ys, np.clip(y / np.maximum(ys, 40), 0, 1), 1 - np.clip((y - ys) / np.maximum(low - ys, 60), 0, 1) ** .8)


LITTLE = [(508, 54, 592, 134), (326, 320, 520, 414), (642, 320, 706, 442), (824, 490, 906, 576)]  # the windows of the rooms one looks into from the yard
CHURCH = {'house': (1052, 205, 1280, 350), 'roof': (200, 340, 280, 425)}
HINTS = {'shop': (1205, 425, 1275, 565)}  # beside the lamp of the shop the rough mask has forgotten a pane


def near(m, level, by): return N.binary_dilation(m > level, iterations=by).astype(np.float32)


def panes(plates, win, hint=None, town=None):
    """Every point near the windows is asked which of the certain points it changes like, those inside or those outside."""
    H, W = win.shape; y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    soft = [N.gaussian_filter(p, (.7, .7, 0)) for p in plates]; hue = [(p[..., :1] - p[..., 2:]) / (p.sum(2, keepdims=True) + .08) for p in soft]  # by night both are dark, but one is brown and the other blue
    F = np.concatenate(soft + [hue[0] * .3, hue[1] * .5, hue[2] * .9, (x / W * .22)[..., None], (y / W * .22)[..., None]], 2)
    on = win > .5; grown = lambda m, n: N.binary_dilation(m, iterations=n); rng = np.random.default_rng(1)
    pick = lambda m, n: (lambda i: i[rng.permutation(len(i))[:n]])(np.argwhere(m)); blue = -hue[2][..., 0]
    a = pick(N.binary_erosion(on, iterations=5, border_value=1) & (blue > -.05), 16000); b = pick(~grown(on, 5) & grown(on, 110) & (blue < .11), 20000)  # the night is blue, and nothing in a room is
    if hint: x0, y0, x1, y1 = hint; here = np.zeros_like(on); here[y0:y1, x0:x1] = True; a = np.concatenate([a, pick(here & (blue > .12), 3000)]); on = on | here
    X = np.concatenate([F[a[:, 0], a[:, 1]], F[b[:, 0], b[:, 1]]]); Y = np.r_[np.ones(len(a)), np.zeros(len(b))]
    for _ in range(4):  # who stands on the wrong side of the rough mask has no say
        i = cKDTree(X).query(X, k=16)[1]; ok = np.abs(Y[i[:, 1:]].mean(1) - Y) < .5; X, Y = X[ok], Y[ok]
    ask = np.argwhere(grown(on, 60)); d, i = cKDTree(X).query(F[ask[:, 0], ask[:, 1]], k=9); w = 1 / (d + .01); q = np.zeros((H, W), np.float32); q[ask[:, 0], ask[:, 1]] = (Y[i] * w).sum(1) / w.sum(1); q = N.median_filter(q, 3)
    lab, n = N.label(q > .5); size = np.bincount(lab.ravel()); q[(lab > 0) & (size[lab] <= 60)] = 0
    lab, n = N.label(q < .5); size = np.bincount(lab.ravel()); q[(lab > 0) & (size[lab] < 3000)] = 1  # an island in a pane is a lit window over there, or the moon: whatever stands in the room is joined to it
    if town is not None: q = np.maximum(q, near(town, .16, 3) * (hue[0][..., 0] * plates[0].sum(2) < .17))  # by day no house over there is as brown as a chair
    # and the edge follows the painted one
    box = lambda v: N.uniform_filter(v, 9, mode='nearest'); g = plates[0] @ LUMA; mg, mq = box(g), box(q); s = (box(g * q) - mg * mq) / (box(g * g) - mg * mg + 4e-4)
    return np.clip(box(s) * g + box(mq - s * mg), 0, 1)


def closed(P, high=48, wide=176):
    """Houses that were taken for the frame. A bar runs on from edge to edge; what ends both upwards and sideways is no bar, and before these panes nothing stands."""
    return np.minimum(N.grey_closing(P, (high, 1), mode='nearest'), N.grey_closing(P, (1, wide), mode='nearest'))


def one(S, least=400):
    """A bright roof below the ridge is not a piece of the sky."""
    lab, _ = N.label(S > .08); size = np.bincount(lab.ravel()); return S * ((lab == 0) | (size[lab] >= least)) * (S > .08)


def noise(H, W, fy, fx, seed, octaves=6, gain=.52):
    r = np.random.default_rng(seed); out = np.zeros((H, W)); a = 1
    for o in range(octaves):
        ny, nx = fy * 2 ** o, fx * 2 ** o
        out += a * N.map_coordinates(r.random((ny, nx)), np.meshgrid(np.arange(H) * ny / H, np.arange(W) * nx / W, indexing='ij'), order=3, mode='grid-wrap'); a *= gain
    return out


def clouds(H=512, W=1024):
    wx = noise(H, W, 3, 3, 5, 5) - noise(H, W, 3, 3, 6, 5); wy = noise(H, W, 3, 3, 7, 5) - noise(H, W, 3, 3, 8, 5)
    y, x = np.meshgrid(np.arange(H), np.arange(W), indexing='ij'); bent = lambda f, k: N.map_coordinates(f, [y + wy * k * .55, x + wx * k], order=1, mode='grid-wrap')
    z = lambda f: (f - f.mean()) / f.std()
    d = z(bent(noise(H, W, 4, 3, 11, 3, .45), 46)) + .42 * z(1 - np.abs(bent(noise(H, W, 14, 10, 12, 5, .55), 30) * 2 / 2.1 - 1.05)) + .2 * z(bent(noise(H, W, 30, 22, 13, 4, .55), 20))
    thick = np.argsort(np.argsort(d.ravel())).reshape(H, W) / (H * W - 1.)
    near, wide = N.gaussian_filter(d, 3, mode='wrap'), N.gaussian_filter(d, 14, mode='wrap')
    light = .5 + .5 * np.tanh((z(near - np.roll(near, -9, 0)) * .6 + z(wide - np.roll(wide, -26, 0)) * .6) * .75)
    return Image.fromarray((np.dstack([thick, light, light * 0]) * 255).round().astype('uint8'))


def main():
    out = os.path.join(ART, 'air'); os.makedirs(out, exist_ok=True)
    if not os.path.exists(f'{out}/clouds.webp'): clouds().save(f'{out}/clouds.webp', quality=88, method=6)
    for style in sorted(os.listdir(ART)):
        for room in sorted(os.listdir(f'{ART}/{style}')) if os.path.isdir(f'{ART}/{style}') else []:
            home = f'{ART}/{style}/{room}'
            if not os.path.exists(f'{home}/scene.json') or room == 'train' or (ONLY and [style, room][:len(ONLY)] != ONLY): continue  # the land behind the train is in layers already
            if (style, room) in MENDED and len(ONLY) < 2: print(style, room, 'finished by hand, left as it is', flush=True); continue
            win = load(f'{home}/mask.png')[..., 0]; open_, green, kept = room in ('roof', 'house'), f'{home}/green/room-day.webp', None
            for tail, plate in (('', f'{home}/room-day.webp'), ('-green', green)):
                if not os.path.exists(plate): continue
                if tail and os.path.exists(f'{home}/green/mask.png'): win = load(f'{home}/green/mask.png')[..., 0]
                at = lambda l: next(p for p in (plate.replace('-day', f'-{l}'), f'{home}/room-{l}.webp') if os.path.exists(p)); day = picture(plate)
                P = near(win, .5, 14) if open_ else panes([day, load(at('dusk')), load(at('night'))], win, HINTS.get(room), load(f'{home}/mask.png')[..., 1])
                if room == 'listen': P = closed(P)
                if kept is None: kept = P
                elif not open_ and np.abs(P - kept).sum() > .06 * kept.sum(): P = kept  # the same window in every season
                # the kitchen looks into a courtyard, and beside the records it is never bright enough to tell a roof from the sky by its colour
                S = P * 0 if room == 'brew' else one(sky(day, P)) if room == 'listen' else between(day, P, load(green) if not tail and os.path.exists(green) else None)
                if not tail and os.path.exists(green) and room not in ('brew', 'roof', 'house'): S = S * near(between(load(green), P) if room != 'listen' else sky(picture(green), P), .3, 12)
                if open_: P = np.maximum(win, S)
                if room in CHURCH: x0, y0, x1, y1 = CHURCH[room]; hill = np.s_[y0:y1, x0:x1]; P[hill] = np.maximum(P[hill], N.binary_closing(np.pad(P, 12, mode='edge') > .5, iterations=10)[12:-12, 12:-12][hill])  # the church and a dark line in the hill belong to the hill
                D = depth(S, P, room == 'listen')
                if room == 'house' and os.path.exists(green):
                    a, b = load(green), load(f'{home}/room-day.webp'); differs = np.clip((N.gaussian_filter(np.abs(a - b).max(2), .7) - .05) / .07, 0, 1); blue = np.clip((day[..., 2] - day[..., 0] - .05) / .05, 0, 1) * np.clip((day @ LUMA - .42) / .08, 0, 1)
                    for x0, y0, x1, y1 in LITTLE: box = np.s_[y0:y1, x0:x1]; S[box] = blue[box]; P[box] = np.maximum(blue, differs)[box]; D[box] = .4  # what the seasons change behind the panes is outside
                if room == 'house': D[:235, :300] = np.where(S[:235, :300] > .5, D[:235, :300], .08)  # the tree stands before the house, not on the hill
                Image.fromarray((np.dstack([np.round(S * 31) / 31, np.round(D * 127) / 127, np.round(P * 31) / 31]) * 255).round().astype('uint8')).save(f'{out}/{style}-{room}{tail}.webp', lossless=True, method=6)
                print(style, room, tail or '-white', f'sky {S.mean():.3f}', flush=True)
    json.dump(sorted(f[:-5] for f in os.listdir(out) if f.endswith('.webp')), open(f'{out}/index.json', 'w'))


if __name__ == '__main__': main()
