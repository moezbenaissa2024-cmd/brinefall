"""Cuts the revolver shots out of four CC0 field recordings (see CREDITS.md). Usage: gun.py <folder with the WAVs>"""
import sys, os, glob, subprocess, numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly, butter, sosfilt
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'web', 'seamrip', 'audio'); R = 48000; n = 0
for tag, onsets in (('V_22P', (670, 5500)), ('V_27P', (800, 6210)), ('B_24P', (1300, 6730))):
    r, a = wavfile.read(glob.glob(sys.argv[1] + f'/*{tag}.wav')[0]); a = a.astype(float); a = resample_poly(a.mean(1), R, r); a /= abs(a).max()
    for o in onsets:
        w = a[int(R * (o / 1000 - .05)):int(R * (o / 1000 + .1))]; at = int(R * (o / 1000 - .05)) + np.argmax(abs(w) > .25 * abs(w).max()) - 60
        x = a[at:at + int(R * 1.5)].copy(); x /= abs(x).max(); t = np.arange(len(x)) / R
        low = sosfilt(butter(2, 190, 'low', fs=R, output='sos'), x); low /= abs(low).max() + 1e-9
        thump = np.sin(2 * np.pi * (46 * t + 2.6 * (1 - np.exp(-t * 24)))) * np.exp(-t * 11)
        y = np.tanh(x * 2.6) * .8 + low * np.exp(-t * 5) * .75 + thump * .6; y *= np.minimum(1, (t[-1] - t) / .3); y /= abs(y).max() * 1.02
        p = f'/tmp/g{n}.wav'; wavfile.write(p, R, (y * 32000).astype(np.int16)); subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', p, '-b:a', '112k', f'{OUT}/gun{n}.mp3'], check=True); os.remove(p); n += 1
print(n, 'shots')
