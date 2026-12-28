"""Tileable surfaces for Seamrip: colour + normal. All procedural."""
import numpy as np, os
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'web', 'seamrip', 'assets'); N = 1024; rs = np.random.RandomState(9)
fx = np.fft.fftfreq(N)[:, None] * N; fy = np.fft.fftfreq(N)[None] * N
def noise(lo, hi, p=1.2, ax=1, ay=1):
    f = np.sqrt((fx * ay) ** 2 + (fy * ax) ** 2); a = np.where((f >= lo) & (f <= hi), 1 / np.maximum(f, 1) ** p, 0); n = np.real(np.fft.ifft2(np.fft.fft2(rs.randn(N, N)) * a)); return n / n.std()
Y, X = np.mgrid[0:N, 0:N] / N
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
H = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
mix = lambda a, b, t: a * (1 - t[..., None]) + b * t[..., None]
def save(n, col, h, st):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * st; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * st; l = np.sqrt(gx ** 2 + gy ** 2 + 1); q = lambda a: (np.clip(a, 0, 1) * 255).astype(np.uint8)
    Image.fromarray(q(col)).save(f'{OUT}/t_{n}_c.webp', quality=86); Image.fromarray(q(np.stack([-gx / l, gy / l, 1 / l], -1) * .5 + .5)).resize((512, 512), 3).save(f'{OUT}/t_{n}_n.webp', quality=88)
fine = noise(60, 400, .6); mid = noise(8, 120, 1.2); big = noise(1, 14, 1.6); drip = noise(2, 200, 1., ax=1, ay=14); grime = ss(.3, 1.9, big * .6 + drip * .6 + mid * .25) * .3
crack = ss(.018, .0, np.abs(noise(2, 40, 1.7)) * .5) * ss(.2, 1.2, noise(1, 6, 1.5)) * .25
def grid(nx, ny, w, off=0):
    j = np.floor(Y * ny).astype(int); fxx = (X * nx + (j % 2) * off) % 1; i = np.floor(X * nx + (j % 2) * off).astype(int) % nx; fyy = (Y * ny) % 1
    d = np.minimum(np.minimum(fxx, 1 - fxx) / nx, np.minimum(fyy, 1 - fyy) / ny); return ss(w * .4, w, d), rs.rand(4096)[(i + j * 61) % 4096]
# big grey floor tiles, scuffed and damp
g, r = grid(2, 2, .004); c = mix(H('#9c9ea0'), H('#adafb0'), np.clip(.5 + mid * .13 + (r - .5) * .45 + noise(150, 420, .2) * .06, 0, 1)); c = mix(c, H('#4a443c'), grime * .5); c = mix(c, H('#33312e'), ss(1.5, 2.4, noise(4, 60, 1.3)) * .12); c = mix(c, H('#26272a'), crack * .8); c = mix(H('#5c5e60'), c, g)
save('floor', c, g * .7 + mid * .02 + (r - .5) * .07 - crack * .3, 5)
# poured concrete with shutter lines and tie holes
g, r = grid(2, 2, .003); hole = np.zeros((N, N))
for a in (.12, .38, .62, .88):
    for b in (.12, .38, .62, .88): hole = np.maximum(hole, 1 - ss(.007, .011, np.hypot(X - a, Y - b)))
pit = ss(1.9, 2.4, noise(50, 260, .5)); c = mix(H('#85878a'), H('#9c9ea0'), np.clip(.5 + mid * .16 + big * .12 + (r - .5) * .3 + fine * .04, 0, 1)); c = mix(c, H('#3f3a34'), grime * .6); c *= (1 - 0.35 * hole - .12 * pit - .6 * crack)[..., None]; c *= (.72 + .28 * g)[..., None]
save('conc', c, g * .22 - hole * .6 - pit * .12 + mid * .03 - crack * .4 + fine * .012, 5)
# painted plaster, chipped, stained from above
chip = ss(2.7, 2.9, noise(5, 160, 1.35) + big * .35); c = mix(H('#c4c4c0'), H('#d2d2ce'), np.clip(.5 + big * .16 + mid * .08 + fine * .03, 0, 1)); c = mix(c, H('#7a6a4e'), grime * .45); c = mix(c, H('#8b8984'), chip)
save('wall', c, -chip * .3 + mid * .035 + noise(30, 200, .8) * .02, 4)
# dropped acoustic ceiling: white panels in a metal frame
g, r = grid(4, 4, .012); g2, _ = grid(4, 4, .02); sp = ss(1.5, 2.2, noise(90, 400, .1)) * g2; c = mix(H('#c6c8c8'), H('#d6d8d8'), np.clip(.5 + (r - .5) * .5 + mid * .06, 0, 1)); c *= (1 - .45 * sp)[..., None]; st = ss(.9, 1.7, noise(1, 12, 1.5)) * g2; c = mix(c, H('#a09880'), st * .12); c = mix(H('#6f7274'), c, g)
save('ceil', c, (1 - g2) * .5 - sp * .12, 5)
# glazed white brick
g, r = grid(6, 12, .0045, .5); c = mix(H('#a9aeac'), H('#d5d8d3'), np.clip(.5 + (r - .5) * .7 + mid * .06, 0, 1)); c = mix(c, H('#6b5a40'), grime * .55); c = mix(H('#4a4742'), c, g); save('brick', c, g + (r - .5) * .08, 5)
# paint over metal, tinted at runtime
ch = ss(2.4, 2.6, noise(8, 220, 1.2) + big * .3); c = mix(H('#b4b4b4'), H('#dedede'), np.clip(.5 + mid * .14, 0, 1)); c = mix(c, H('#6a5c50'), grime * .4); c = mix(c, mix(H('#3a1f12'), H('#7a4022'), np.clip(.5 + mid * .4, 0, 1)), ch); save('metal', c, -ch * .22 + fine * .012 + mid * .025, 5)
# old boards
pw = 6; pi = np.floor(X * pw).astype(int); fa = (X * pw) % 1; off = rs.rand(pw)[pi]; pj = np.floor((Y * 2 + off) % 2).astype(int); fb = (Y * 2 + off) % 1; rv = rs.rand(64)[pi * 3 + pj]; gs = ss(.0012, .005, np.minimum(np.minimum(fa, 1 - fa) / pw, np.minimum(fb, 1 - fb) / 2)); grain = noise(3, 340, .75, ax=14, ay=1); ring = np.sin(X * 90 + big * 2.2 + mid * .6 + rv * 40) * .5
c = mix(H('#3a2112'), H('#9a6233'), np.clip(.45 + grain * .16 + ring * .16 + (rv - .5) * .5, 0, 1)); c = mix(c, H('#1d120a'), grime * .4); c *= (.3 + .7 * gs)[..., None]; save('wood', c, gs * .5 + grain * .035 + ring * .02, 5)
# card table felt
fz = noise(120, 500, .05); wr = ss(.8, 2.1, noise(1, 18, 1.5)); c = mix(H('#0f4a24'), H('#1d7338'), np.clip(.5 + fz * .13 + mid * .06, 0, 1)); c = mix(c, H('#4d8a5a'), wr * .25); save('felt', c, fz * .02 + mid * .012, 4)
c = mix(H('#c3d0da'), H('#fafcfd'), np.clip(.62 + mid * .13 + noise(60, 400, .3) * .08, 0, 1)); save('snow', c, mid * .06 + noise(40, 400, .4) * .03, 5)
