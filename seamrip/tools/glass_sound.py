"""Layers CC0 recordings of glass being struck (Kenney, Impact Sounds) into three window smashes. Usage: glass_sound.py <folder with the oggs> <out folder>"""
import sys, glob, os, subprocess, numpy as np
src, out = sys.argv[1:3]; SR = 44100; rng = np.random.default_rng(5)
def rd(f): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32)
G = {k: [rd(f) for f in sorted(glob.glob(os.path.join(src, f'impact_glass_{k}_*.ogg')))] for k in ('heavy', 'medium', 'light')}
def pitch(a, r): n = int(len(a) / r); return np.interp(np.arange(n) * r, np.arange(len(a)), a)
for i in range(3):
    o = np.zeros(int(SR * 2.3)); 
    def put(a, t, g):
        s = int(t * SR); e = min(len(o), s + len(a)); o[s:e] += a[:e - s] * g
    for k in range(3): put(pitch(G['heavy'][(i + k) % 5], (.72, .9, 1.15)[k]), k * .012, 1.)
    n = np.diff(rng.normal(0, 1, int(SR * .22)), prepend=0); put(n * np.exp(-np.arange(len(n)) / SR * 26) * .16, .002, 1.)     # the crack itself
    for k in range(16): put(pitch(G['medium'][rng.integers(5)], rng.uniform(1., 1.9)), rng.uniform(.01, .30), rng.uniform(.2, .5))
    for k in range(46): t = .22 + rng.gamma(2., .19); put(pitch(G['light'][rng.integers(5)] if rng.random() < .7 else G['medium'][rng.integers(5)], rng.uniform(1.2, 2.6)), t, .42 * np.exp(-t * 1.5) * rng.uniform(.4, 1.))   # pieces landing
    o = np.tanh(o / np.abs(o).max() * 1.8); o[-4000:] *= np.linspace(1, 0, 4000); o *= .92 / np.abs(o).max()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '80k', os.path.join(out, f'smash{i}.mp3')], input=o.astype(np.float32).tobytes(), check=True)
