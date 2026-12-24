"""Cuts the field recordings into seamless loops.   python3 scripts/assets/ambience.py <download folder>/amb public/sounds   (ffmpeg, numpy, scipy)
A loop is made by laying the last five seconds over the first five with an equal-power crossfade, so the end runs into the start."""
import json, os, re, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfiltfilt
src, out = sys.argv[1:3]; SR = 48000; X = 5.0; os.makedirs(out, exist_ok=True)
#        file            start  len  hp    lp     width agc  target LUFS
CUTS = dict(rain=('rain.flac', 14, 116, 60, 13500, 1.0, .5, -27), storm=('storm.flac', 44, 120, 50, 12000, .8, .4, -26), wind=('wind.flac', 10, 150, 45, 9000, .85, .55, -27),
    waves=('waves.flac', 100, 150, 40, 11500, 1.0, .25, -27), fire=('fire.flac', 5, 70, 70, 12500, 1.0, .5, -28), crickets=('crickets.flac', 4, 84, 700, 11000, .45, .6, -31),
    birds=('birds.mp3', 196, 130, 420, 11500, 1.0, .35, -30), cafe=('cafe.ogg', 300, 160, 70, 9500, 1.0, .5, -28), train=('train.flac', 150, 140, 35, 8500, .9, .5, -28))
def smooth(v, sec): return np.maximum(sosfiltfilt(butter(1, 1 / (2 * np.pi * sec), fs=SR, output='sos'), v), 0)
def lufs(p):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', p, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr; t = r[r.rfind('Summary:'):]
    return float(re.search(r'I:\s+(-?[\d.]+) LUFS', t)[1]), float(re.search(r'Peak:\s+(-?[\d.]+) dBFS', t)[1])
def write(p, x, *codec): subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', *codec, p], input=x.astype('<f4').tobytes(), check=True)
index = {}
for k, (f, a, n, hp, lp, width, agc, target) in CUTS.items():
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(a), '-t', str(n + X), '-i', os.path.join(src, f), '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)
    x = sosfiltfilt(butter(2, [hp, lp], 'bandpass', fs=SR, output='sos'), x, axis=0)
    m, s = x.mean(1), (x[:, 0] - x[:, 1]) / 2 * width; x = np.stack([m + s, m - s], 1)
    env = np.sqrt(smooth((x ** 2).mean(1), 1.5)) + 1e-6; x *= ((env / np.median(env)) ** -agc)[:, None]          # level out slow swells
    fast = np.sqrt(smooth((x ** 2).max(1), .004)) + 1e-9; lim = np.median(fast) * 6; x *= np.minimum(1, (lim / fast) ** .7)[:, None]   # soften sudden knocks
    c, L = int(X * SR), int(n * SR); t = np.linspace(0, np.pi / 2, c)[:, None]; y = x[:L].copy(); y[:c] = x[:c] * np.sin(t) + x[L:L + c] * np.cos(t)
    tmp = os.path.join(out, k + '.wav'); write(tmp, y, '-c:a', 'pcm_f32le'); i, _ = lufs(tmp); y *= 10 ** ((target - i) / 20); y = np.tanh(y / .7) * .7
    p = os.path.join(out, k + '.opus'); write(p, y, '-c:a', 'libopus', '-b:a', '88k'); os.remove(tmp); i, pk = lufs(p); seam = np.abs(y[0] - y[-1]).max()
    index[k] = dict(file=k + '.opus', gain=1, seconds=n); print(f'{k:9s} {n}s  {i} LUFS  peak {pk} dBFS  seam {seam:.4f}  {os.path.getsize(p)//1024} KB')
json.dump(index, open(os.path.join(out, 'index.json'), 'w'), indent=1)
