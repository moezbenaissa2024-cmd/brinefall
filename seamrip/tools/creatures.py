"""Sculpts Seamrip's characters. Usage: creatures.py ape arm buttons barm gibs   (then pack.py)"""
import numpy as np
import sys, math, random
from sdf import Model, hexc, vn, fbm, ridge
from numba import njit, prange
rnd = random.Random(11)

def stitches(m, pts, bone, mat='thread', w=.011, r=.0028, step=.021, across=(1, 0, 0)):
    """short dark thread bars laid across a seam line"""
    for a, b in zip(pts, pts[1:]):
        L = math.dist(a, b); n = max(1, round(L / step))
        for i in range(n):
            t = (i + .5) / n; p = [a[k] + (b[k] - a[k]) * t for k in range(3)]; s = .35 * (1 if i % 2 else -1)
            m.cap([p[k] - across[k] * w + (0, s * w, 0)[k] for k in range(3)], [p[k] + across[k] * w - (0, s * w, 0)[k] for k in range(3)], r, r, mat, bone, .002)

@njit(parallel=True, cache=True)
def fur_noise(P):
    """Short felted hair, measured from close: soft blotches, plus thousands of short dark strokes lying every way. Returns (hair, blotch, grain)."""
    n = P.shape[0]; O = np.zeros((n, 4), np.float32)
    for i in prange(n):
        x, y, z = P[i, 0], P[i, 1], P[i, 2]; wx = x + .0035 * vn(x * 110, y * 110, z * 110); wy = y + .0035 * vn(x * 110 + 9, y * 110, z * 110); wz = z + .0035 * vn(x * 110, y * 110 + 5, z * 110)
        a = max(0., 1 - abs(vn(wx * 265, wy * 265, wz * 265)) * 2.1); b = max(0., 1 - abs(vn(wx * 390 + 7, wy * 390, wz * 390)) * 1.9)
        ma = min(1., max(0., .45 + 1.5 * vn(x * 170 + 3, y * 170, z * 170))); mb = min(1., max(0., .5 + 1.4 * vn(x * 210, y * 210 + 8, z * 210)))
        O[i, 0] = a * a * ma + .75 * b * b * mb; O[i, 1] = fbm(x * 13, y * 13, z * 13, 3) + .55 * fbm(x * 48, y * 48, z * 48, 2); O[i, 3] = fbm(x * 190, y * 165, z * 190, 3); O[i, 2] = .6 * vn(x * 330, y * 330, z * 330) + .4 * vn(x * 560, y * 560, z * 560)
    return O

@njit(parallel=True, cache=True)
def fray_noise(P):
    """How a torn felt edge wanders, and how dirty it is along the way."""
    n = P.shape[0]; O = np.zeros((n, 2), np.float32)
    for i in prange(n):
        x, y, z = P[i, 0], P[i, 1], P[i, 2]; O[i, 0] = .6 * vn(x * 62, y * 62, z * 62) + .55 * vn(x * 150 + 4, y * 150, z * 150) + .35 * vn(x * 310, y * 310 + 2, z * 310); O[i, 1] = .75 * vn(x * 105 + 11, y * 105, z * 105) + .55 * vn(x * 240, y * 240, z * 240 + 6)
    return O

EAR = (.1560, .6560, -.012); EK = .86   # EK: how big an ear is next to the drawing its folds were measured on
# where everything sits on the face, measured off pictures. engine.js draws the same mouth and eyes when somebody talks, so keep the two in step
EYE = dict(x=.0545, y0=.6305, y1=.6675, w=.0345, px=.0532, py=.6410, r=.0188); MOUTH = dict(w=.0640, y=.5600, lip=.5390, tip=.5265)

def ape_paint(p, n, col, nm, ro, occ):
    """Fur, then the pale felt markings with their torn edges (belly, face, ears), then eyes, nostrils and a small smile, seen from the front."""
    x, y, z = p.T; ax = abs(x); ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1)); P = np.ascontiguousarray(p, dtype=np.float64)
    H, B, G, C = fur_noise(P * 1.15).T; F, D = fray_noise(P).T; lin = lambda h: np.array(hexc(h)); hair = 1.05 - .22 * H + .10 * B + .30 * C + .17 * G - .13 * ss(-.05, .3, -C)
    fur = np.clip(.60 * hair, .1, 1.); col[:, :3] = (fur * (.45 + .55 * occ))[:, None]; col[:, 3] = 1; ro[:, 0] = .96
    def put(k, c, tint=0., rough=None, flat=0.):
        k = np.clip(k, 0, 1)[:, None]; col[:, :3] = col[:, :3] * (1 - k) + np.asarray(c) * (.4 + .6 * occ[:, None]) * k; col[:, 3] = col[:, 3] * (1 - k[:, 0]) + tint * k[:, 0]
        if rough is not None: ro[:, 0] = ro[:, 0] * (1 - k[:, 0]) + rough * k[:, 0]
        if flat: nm[:] = nm * (1 - k * flat) + np.array([0, 0, 1.]) * k * flat
    def patch(d, on, c, rough=.5, band=.0185, dirt=.62, wander=.0036):
        e = d + F * wander; col[:, :3] *= (1 - on * (1 - ss(.0, .0065, abs(e - .002))) * .38)[:, None]            # the fur is pressed dark along the seam
        put(on * (1 - ss(-.0009, .0009, e)), lin(c) * (1 - rough * .44 * H + rough * .30 * B + rough * .34 * C + rough * .20 * G)[:, None])
        k = ss(-band, -.0055, e) * (1 - ss(-.0036, -.0014, e)); put(on * k * np.clip(.72 + .8 * D, .1, 1) * dirt, lin('#85817a'))   # a grubby band
        put(on * (1 - ss(.0002, .0015, abs(e + .0008) - .0003)) * .75, lin('#fbf7ef'))                               # and a pale fringe right at the edge
    # belly: a tall arch, rounder on top, squarer at the seat
    yc = .245; ry = np.where(y > yc, .176, .171); ex = np.where(y > yc, 2.05, 3.0); rx = .143; q = ((ax / rx) ** ex + (abs(y - yc) / ry) ** ex) ** (1 / ex)
    patch((q - 1) * .13, (z > .0) * (y < .468), '#e4ddd1', .42, .021, .9, .003)
    # face: a wide soft square round the eyes, nipped in at the cheeks, then a round muzzle that takes in the whole chin
    h = (y > .468) * (z > -.02); up = (((ax / .1260) ** 2.6 + (abs(y - .6590) / .0710) ** 2.6) ** (1 / 2.6) - 1) * .08 + .0095 * np.exp(-(x / .026) ** 2) * (y > .665); lo = (((ax / .1200) ** 2.3 + (abs(y - .5570) / .0715) ** 2.3) ** (1 / 2.3) - 1) * .075
    k = .017; m = np.clip(.5 + .5 * (lo - up) / k, 0, 1); d = lo * (1 - m) + up * m - k * m * (1 - m); patch(d, h, '#dedbd5', .20, .0165, .72, .0034)
    # ears: pale felt in front, a dirty hollow, a clean rolled rim. The backs stay fur
    X0, Y0, Z0 = EAR; u = (ax - X0) * .883 - (z - Z0) * .469; v = y - Y0; u = u / EK; v = v / EK; face_ = (ax > .1440) * (abs(v) < .1) * ss(.10, .32, np.sign(x) * n[:, 0] * .469 + n[:, 2] * .883)
    eq = np.hypot((u - .1 * v) / .0535, (v + .1 * u) / .0645); patch((eq - 1) * .058 * EK, face_, '#e6e1d7', .45, .013, 1., .0042)
    fold = np.exp(-((eq - .66 - .05 * F) / .10) ** 2) * ss(-.045, .02, v + u * .6); put(face_ * fold * np.clip(.45 + .9 * D, 0, 1) * .85, lin('#7d7062'))                      # the fold that runs round the top and the outside
    fold2 = np.exp(-((np.hypot((u + .004) / .021, (v - .012) / .034) - 1 - .10 * F) / .16) ** 2) * ss(-.02, .012, v); put(face_ * fold2 * np.clip(.35 + .9 * D, 0, 1) * .6, lin('#8b7d6d'))
    put(face_ * (1 - ss(.0045, .0095, np.hypot((u - .003) * 1.1, (v + .021) * .9) + F * .0016)) * .4, lin('#5a5148'))                                                                      # and the ear hole, close to the head
    # eyes: a grey white under a soft thin lid, and a big black pupil cut flat along the bottom lid
    f = h * (z > .05); aa = lambda d, w=.0007: 1 - ss(-w, w, d); E = EYE
    ex = ax - E['x']; hh = E['y1'] - E['y0']; low = E['y0'] - .0016 * np.clip(ex / E['w'], -1, 1); v = (y - low) / hh; eye = np.where(v > 0, ((abs(ex) / E['w']) ** 2.9 + abs(v) ** 2.9) ** (1 / 2.9) - 1, 9.) * .026; ed = np.maximum(eye, low - y)
    put(f * (1 - ss(-.002, .0075, np.where(v > -.2, ((abs(ex) / (E['w'] + .004)) ** 2.4 + abs(v / 1.12) ** 2.4) ** (1 / 2.4) - 1, 9.) * .026)) * .0, lin('#8f8880'))
    put(f * aa(ed, .0008), lin('#d9d5ce') * (1 - .30 * ss(.35, 1., v))[:, None], 0, .5, 1.); put(f * (1 - ss(.0006, .0017, abs(eye))) * ss(.35, .85, v) * (.35 + .4 * ss(-.4, .8, ex / E['w'])), lin('#4a423c'), 0, .6, 1.)
    put(f * aa(np.maximum(np.hypot(ax - E['px'], y - E['py']) - E['r'], low - y), .0007), lin('#000000'), 0, .5, 1.)
    s = np.sign(x) * E['px']; inn_ = 1 - ss(-.0005, .0009, ed); put(f * inn_ * aa(np.hypot(x - s + .0098, y - E['py'] - .0100) - .0034, .0009), lin('#ffffff'), 0, .25, 1.); put(f * inn_ * aa(np.hypot(x - s - .0088, y - E['py'] + .0020) - .0018, .0007), lin('#77736e'), 0, .3, 1.)   # one big shine up on the left, one small one down on the right, the same way round in both eyes
    put(f * aa(np.hypot((ax - .0225 - .12 * (y - .5810)) / .9, y - .5810) - .0048), lin('#080605'), 0, .9, 1.)
    # the smile: a black line, thick in the middle, running up to two thin corners, with a pale lower lip
    M = MOUTH; t = np.clip(ax / M['w'], 0, 1); top = M['lip'] + (M['y'] - M['lip']) * t ** 1.35; bot = M['tip'] + (M['y'] - M['tip']) * t; bot = np.minimum(bot, top - .0042 * (1 - t ** 6)); inn = np.maximum(np.maximum(y - top, bot - y), ax - M['w'])
    put(f * aa(np.maximum(inn - .0009, ax - M['w'] - .001), .0008) * (y < top), lin('#ffffff'), 0, .6, 1.); put(f * aa(inn, .0007), lin('#120607'), 0, .7, 1.)

PH = 1.34   # how much bigger the little one's head is, grown from the neck up
PUP = dict(px=.0505, py=.6180, w=.0430, h=.0375); PEAR = (.1520, .6440, -.012)   # his eyes, in head numbers before growing; the same numbers are in web/js/engine.js

HAT_BRIM = [(.1310 * math.cos(i / 20 * math.tau), .7050 + .008 * math.sin(i / 20 * math.tau), -.012 + .1310 * math.sin(i / 20 * math.tau)) for i in range(21)]; BRIM_R = .0305   # his Santa hat, in head numbers: a thick fluffy edge,
HAT = [(0, .720, -.012, .1420), (.003, .752, -.013, .1330), (.012, .790, -.014, .1090), (.038, .820, -.010, .0790), (.084, .829, .001, .0510), (.138, .812, .018, .0320), (.173, .780, .034, .0210), (.189, .748, .043, .0160)]; POM = (.195, .719, .048, .0265)   # a soft red cone that flops over to his left, and a ball on the end

def hat_d(x, y, z):
    """How far a point is from the fluffy white parts and from the red part of the hat."""
    p = np.stack([x, y, z], 1); w = np.hypot(np.hypot(x, z + .012) - .1310, y - .7050 - .008 * (z + .012) / .1310) - BRIM_R; bl = np.linalg.norm(p - np.array(POM[:3]), axis=1) - POM[3]; ball = bl < w; w = np.minimum(w, bl); r = np.full(len(p), 9.)
    for a, b in zip(HAT, HAT[1:]): A = np.array(a[:3]); d = np.array(b[:3]) - A; t = np.clip(((p - A) @ d) / (d @ d), 0, 1); r = np.minimum(r, np.linalg.norm(p - A - t[:, None] * d, axis=1) - (a[3] + (b[3] - a[3]) * t))
    return w, r, ball

def pup_paint(p, n, col, nm, ro, occ):
    """The little one: soft grey face and belly, two huge round shiny black eyes, a tiny nose and a tiny smile."""
    x, y, z = p.T; ax = abs(x); ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1)); P = np.ascontiguousarray(p, dtype=np.float64)
    H, B, G, C = fur_noise(P * .95).T; F, D = fray_noise(P * .8).T; lin = lambda h: np.array(hexc(h)); hair = 1.03 - .15 * H + .07 * B + .20 * C + .11 * G
    col[:, :3] = (np.clip(.60 * hair, .1, 1.) * (.5 + .5 * occ))[:, None]; col[:, 3] = 1; ro[:, 0] = .96
    def put(k, c, tint=0., rough=None, flat=0.):
        k = np.clip(k, 0, 1)[:, None]; col[:, :3] = col[:, :3] * (1 - k) + np.asarray(c) * (.5 + .5 * occ[:, None]) * k; col[:, 3] = col[:, 3] * (1 - k[:, 0]) + tint * k[:, 0]
        if rough is not None: ro[:, 0] = ro[:, 0] * (1 - k[:, 0]) + rough * k[:, 0]
        if flat: nm[:] = nm * (1 - k * flat) + np.array([0, 0, 1.]) * k * flat
    def patch(d, on, c, band=.013, dirt=.40, wander=.0020):
        e = d + F * wander; col[:, :3] *= (1 - on * (1 - ss(.0, .0065, abs(e - .002))) * .30)[:, None]
        put(on * (1 - ss(-.0009, .0009, e)), lin(c) * (1 - .10 * H + .08 * B + .10 * C + .06 * G)[:, None]); k = ss(-band, -.0055, e) * (1 - ss(-.0036, -.0014, e)); put(on * k * np.clip(.72 + .8 * D, .1, 1) * dirt, lin('#7f7b80')); put(on * (1 - ss(.0002, .0018, (abs(e + .0006) - .0002) / fw)) * .62, lin('#e9e6ea'))
    fw = np.clip(n[:, 2] * 1.5, .25, 1.)   # seen from the side the edge would smear, so it gets thinner there
    yc = .235; ry = np.where(y > yc, .150, .150); q = ((ax / .104) ** 2.5 + (abs(y - yc) / ry) ** 2.5) ** (1 / 2.5); patch((q - 1) * .10, (z > .0) * (y < .455), '#9f9ba0')
    x = x / PH; ax = ax / PH; z = z / PH; y = .475 + (y - .475) / PH; hd = p[:, 1] > .470; h = hd * (z > -.02)
    up = (((ax / .1260) ** 3.2 + (abs(y - .6400) / .0760) ** 3.2) ** (1 / 3.2) - 1) * .08; lo = (((ax / .1090) ** 2.2 + (abs(y - .5410) / .0600) ** 2.2) ** (1 / 2.2) - 1) * .07; k = .010; m = np.clip(.5 + .5 * (lo - up) / k, 0, 1); patch(lo * (1 - m) + up * m - k * m * (1 - m) + .8 * np.clip(.036 - z, 0, .08), h, '#9d9a9f')
    X0, Y0, Z0 = PEAR; u = ((ax - X0) * .883 - (z - Z0) * .469) / EK; v = (y - Y0) / EK; fc = hd * (ax > .1440) * (abs(v) < .1) * ss(.10, .32, np.sign(x) * n[:, 0] * .469 + n[:, 2] * .883); eq = np.hypot((u - .1 * v) / .0535, (v + .1 * u) / .0645); patch((eq - 1) * .058 * EK, fc, '#aaa5a9', .013, .6)
    put(fc * np.exp(-((eq - .60 - .05 * F) / .13) ** 2) * ss(-.045, .02, v + u * .6) * .5, lin('#7d747c'))
    f = h * (z > .05); aa = lambda d, w=.0007: 1 - ss(-w, w, d); E = PUP; ed = ((abs((ax - E['px']) / E['w']) ** 2.5 + abs((y - E['py']) / E['h']) ** 2.5) ** .4 - 1) * .039
    put(f * (1 - ss(.0005, .011, ed)) * .18, lin('#7d767f')); put(f * aa(ed), lin('#f0eef0') * (1 - .22 * ss(.35, 1., (y - E['py']) / E['h']))[:, None], 0, .5, 1.)     # a soft hollow, then the white. The black pupil is drawn live, so it can look at you
    put(f * aa(np.hypot((ax - .0180) / 1.1, (y - .5450)) - .0052), lin('#1c181c'), 0, .9, 1.); sm = .5160 + 5.5 * ax ** 2; put(f * aa(np.maximum(abs(y - sm) - .0021 * (1 - .75 * ax / .034), ax - .034), .0008), lin('#2a2229'), 0, .9, 1.)
    # the hat: red felt with soft creases and a dark fold where it meets the edge, and a creamy, tufty white edge and ball
    w, r, ball = hat_d(x, y, z); r = np.where(y > .706, r, 9.); on = hd * (np.minimum(w, r) < .0075) * (y > .672); wh = on * ss(.0022, -.0022, w - r); cr = np.sin(y * 150 + x * 60 + F * 3.) * .5 + .5
    put(on * 1., lin('#a3172a') * (.80 + .22 * B + .16 * C - .16 * H + .12 * cr)[:, None], 0, .9); put(on * (1 - wh) * (1 - ss(.0, .022, w)) * .55, lin('#4d0710'), 0, .9)
    put(wh, np.where(ball[:, None], lin('#b99a8c'), lin('#cdb5a0')) * (.93 + .20 * C - .16 * H + .14 * B + .06 * D)[:, None], 0, .96); put(wh * ss(.45, .95, H) * .22, lin('#8f7f66'), 0, .96); put(on * (1 - ss(.0, .0035, abs(w - r))) * .45, lin('#5a1a16'), 0, .96)

HS = 1.34   # how big the hands are; the same number is in web/js/grip.js

def big_hand(m, o):
    """Everything built through the returned helpers is grown by HS around the wrist o."""
    g = lambda p: tuple(o[i] + (p[i] - o[i]) * HS for i in range(3))
    def bone(n, p, *a): m.bone(n, g(p), *a)
    def ell(p, q, mat, b, k=.01, **kw): m.ell(g(p), tuple(v * HS for v in q), mat, b, k * HS, **kw)
    def chain(P, R, mat, b, k=.01, *a): m.chain([g(p) for p in P], [v * HS for v in R], mat, b, k * HS, *a)
    return bone, ell, chain

def ape():
    """The player: no legs, a round barrel of a body, a tall egg of a head with ears at eye level, long even arms like sleeves, and slim three-finger hands."""
    m = Model('ape'); m.paint = ape_paint
    m.mat('fur', '#dadada', '#e6e6e6', 7, .0001, 150, 170, .96, mask=1); m.mat('soft', '#dcdcdc', '#e6e6e6', 7, .00003, 150, 95, .92, mask=1)
    m.bone('root', (0, .2, 0)); m.bone('chest', (0, .33, 0), 'root'); m.bone('head', (0, .475, 0), 'chest'); m.bone('jaw', (0, .545, .03), 'head')
    m.bone('uarmL', (.142, .396, 0), 'chest', True); m.bone('larmL', (.445, .413, -.006), 'uarmL', True); m.bone('handL', (.75, .41, 0), 'larmL', True)
    hbone, hell, hchain = big_hand(m, (.75, .41, 0))
    for n, z in (('f1', .0175), ('f2', -.0175)): hbone(n + 'aL', (.817, .412, z), 'handL', True); hbone(n + 'bL', (.869, .413, z * 1.28), n + 'aL', True)
    hbone('taL', (.779, .405, .026), 'handL', True); hbone('tbL', (.798, .4, .054), 'taL', True)
    # measured from pictures: the body is exactly as tall as the head and only a touch wider, flat at the seat; the shoulders fall away right under the chin
    m.ell((0, .215, -.004), (.179, .135, .150), 'fur', 'root'); m.ell((0, .128, -.002), (.150, .078, .130), 'fur', 'root', .10); m.ell((0, .338, -.008), (.160, .116, .134), 'fur', 'chest', .06)
    m.ell((.078, .392, -.014), (.088, .066, .080), 'fur', 'chest', .05, rot=(0, 0, -22), mir=True); m.ell((0, .448, -.026), (.074, .058, .070), 'fur', 'chest', .04)
    # arms: one straight sleeve, running in evenly from the shoulder to the wrist. No swelling anywhere
    m.ell((.140, .394, -.004), (.072, .072, .070), 'fur', 'chest', .04, mir=True)
    m.chain([(.142, .396, 0), (.445, .413, -.006)], [.0740, .0640], 'fur', 'uarmL', .006, True)
    m.chain([(.445, .413, -.006), (.745, .41, 0)], [.0640, .0500], 'fur', 'larmL', .0015, True)
    # the hand is as wide as the sleeve it comes out of
    hell((.787, .41, .001), (.045, .027, .039), 'fur', 'handL', .012, mir=True); hell((.755, .4095, 0), (.034, .028, .034), 'fur', 'handL', .012, mir=True)
    for f, z, a in (('f1', .0185, .0062), ('f2', -.0185, -.0062)): hchain([(.805, .411, z), (.869, .413, z + a)], [.0192, .0157], 'fur', f + 'aL', .011, True); hchain([(.869, .413, z + a), (.898, .4115, z + a * 1.35), (.922, .4080, z + a * 1.6)], [.0155, .0136, .0104], 'fur', f + 'bL', .0015, True)
    hchain([(.777, .405, .018), (.789, .402, .038), (.798, .4, .054)], [.0190, .0165, .0145], 'fur', 'taL', .014, True); hchain([(.798, .4, .054), (.807, .3975, .072), (.814, .395, .085)], [.0148, .0130, .0100], 'fur', 'tbL', .0015, True)
    # head: as round as a ball, with a wide round chin; big cupped ears level with the eyes
    m.ell((0, .643, -.012), (.1500, .149, .150), 'fur', 'head', .012); m.ell((0, .590, .002), (.136, .100, .128), 'fur', 'head', .045); m.ell((0, .560, .034), (.118, .078, .101), 'soft', 'head', .035); m.ell((0, .518, .026), (.090, .035, .075), 'soft', 'jaw', .03)
    X0, Y0, Z0 = EAR; m.ell((X0, Y0, Z0), (.0615 * EK, .0735 * EK, .018), 'soft', 'head', .008, rot=(0, 28, -9), mir=True); m.ell((X0 + .012 * EK, Y0, Z0 + .0175), (.043 * EK, .056 * EK, .0105), 'soft', 'head', .008, rot=(0, 28, -9), mir=True, cut=True)
    return m, dict(edge=.068, voxel=.0036, tris=4200, tex=2048, tau=.014, wrist=(.745, .075), ao=.7)

def pup():
    """The little one who lives under the glass: the player's bones, a big round head, a small chubby body and short fat arms."""
    m = Model('pup'); m.paint = pup_paint; base, _ = ape(); m.mat('fur', '#dadada', '#e6e6e6', 7, .0001, 150, 170, .96, mask=1); m.mat('soft', '#dcdcdc', '#e6e6e6', 7, .00003, 150, 95, .92, mask=1)
    m.B = base.B; m.bi = base.bi; hbone, hell, hchain = big_hand(m, (.75, .41, 0)); g = lambda q: (q[0] * PH, .475 + (q[1] - .475) * PH, q[2] * PH)
    m.ell((0, .205, -.002), (.150, .130, .136), 'fur', 'root'); m.ell((0, .130, 0), (.130, .080, .118), 'fur', 'root', .08); m.ell((0, .325, -.004), (.136, .112, .120), 'fur', 'chest', .06); m.ell((.070, .386, -.010), (.084, .064, .076), 'fur', 'chest', .05, rot=(0, 0, -22), mir=True); m.ell((0, .448, -.022), (.078, .058, .072), 'fur', 'chest', .04)
    m.ell((.138, .392, -.004), (.076, .076, .074), 'fur', 'chest', .04, mir=True); m.chain([(.142, .394, 0), (.445, .413, -.006)], [.0790, .0720], 'fur', 'uarmL', .006, True); m.chain([(.445, .413, -.006), (.745, .41, 0)], [.0720, .0520], 'fur', 'larmL', .0015, True)
    hell((.787, .41, .001), (.045, .028, .039), 'fur', 'handL', .012, mir=True); hell((.755, .4095, 0), (.035, .030, .035), 'fur', 'handL', .012, mir=True)
    for f, z, a in (('f1', .0185, .0062), ('f2', -.0185, -.0062)): hchain([(.805, .411, z), (.869, .413, z + a)], [.0205, .0175], 'fur', f + 'aL', .011, True); hchain([(.869, .413, z + a), (.892, .4115, z + a * 1.35), (.908, .4080, z + a * 1.6)], [.0175, .0160, .0135], 'fur', f + 'bL', .0015, True)
    hchain([(.777, .405, .018), (.789, .402, .038), (.798, .4, .054)], [.0200, .0178, .0160], 'fur', 'taL', .014, True); hchain([(.798, .4, .054), (.805, .3975, .068), (.810, .395, .077)], [.0160, .0148, .0125], 'fur', 'tbL', .0015, True)
    hd = lambda c, r, *a, **k: m.ell(g(c), tuple(v * PH for v in r), *a, **k)
    hd((0, .643, -.012), (.1500, .146, .146), 'fur', 'head', .012); hd((0, .590, .002), (.138, .098, .128), 'fur', 'head', .045); hd((0, .558, .032), (.112, .072, .096), 'soft', 'head', .035); hd((0, .530, .066), (.056, .034, .064), 'soft', 'head', .035); hd((0, .518, .024), (.086, .035, .072), 'soft', 'jaw', .03)
    X0, Y0, Z0 = PEAR; hd((X0, Y0, Z0), (.0615 * EK, .0735 * EK, .019), 'soft', 'head', .008, rot=(0, 28, -9), mir=True); hd((X0 + .012 * EK, Y0, Z0 + .0175), (.043 * EK, .056 * EK, .0105), 'soft', 'head', .008, rot=(0, 28, -9), mir=True, cut=True)
    for a, b in zip(HAT_BRIM, HAT_BRIM[1:]): m.cap(g(a), g(b), BRIM_R * PH, BRIM_R * PH, 'soft', 'head', .002)
    m.chain([g(q[:3]) for q in HAT], [q[3] * PH for q in HAT], 'soft', 'head', .002); hd(POM[:3], (POM[3],) * 3, 'soft', 'head', .003)
    return m, dict(edge=.07, voxel=.0044, tris=3400, tex=1024, tau=.014, wrist=(.745, .075), ao=.6)

def arm_paint(p, n, col, nm, ro, occ):
    P = np.ascontiguousarray(p, dtype=np.float64); H, B, G, C = fur_noise(P * 1.15).T; col[:, :3] = (np.clip(.60 * (1.05 - .22 * H + .10 * B + .30 * C + .17 * G - .13 * np.clip((-.05 - C) / .25, 0, 1)), .1, 1.) * (.45 + .55 * occ))[:, None]; col[:, 3] = 1; ro[:, 0] = .96

def arm():
    """First-person right arm. Wrist at the origin, fingers +Z, thumb +X, palm -Y. The left one is mirrored at load. Same sleeve and same slim hand as the body everybody else sees."""
    m = Model('arm'); m.paint = arm_paint
    m.mat('fur', '#dadada', '#e6e6e6', 7, .0001, 170, 180, .96, mask=1)
    B = m.bone; B('uarm', (0, 0, -.66)); B('larm', (0, 0, -.33), 'uarm'); B('hand', (0, 0, 0), 'larm')
    B, hell, hchain = big_hand(m, (0, 0, 0))
    B('f1a', (.021, .003, .083), 'hand'); B('f1b', (.0265, .004, .144), 'f1a'); B('f2a', (-.021, .003, .081), 'hand'); B('f2b', (-.0265, .004, .14), 'f2a'); B('ta', (.032, -.006, .032), 'hand'); B('tb', (.065, -.012, .055), 'ta')
    m.chain([(0, 0, -.74), (0, 0, -.33)], [.0740, .0640], 'fur', 'uarm', .006)
    m.chain([(0, 0, -.33), (0, 0, -.008)], [.0640, .0500], 'fur', 'larm', .0015)
    hell((0, 0, .046), (.0445, .03, .05), 'fur', 'hand', .012); hell((0, 0, .008), (.035, .029, .036), 'fur', 'hand', .012)
    for s, b, k in ((1, 'f1', 1.), (-1, 'f2', .97)):
        x = lambda v: s * v; z = lambda v: .07 + (v - .07) * k
        hchain([(x(.0195), .002, .07), (x(.0265), .004, z(.144))], [.0207, .0170], 'fur', b + 'a', .012); hchain([(x(.0265), .004, z(.144)), (x(.0285), .002, z(.176)), (x(.030), -.0015, z(.204))], [.0168, .0147, .0112], 'fur', b + 'b', .0015)
    hchain([(.022, -.006, .03), (.046, -.0095, .044), (.065, -.012, .055)], [.0205, .0178, .0157], 'fur', 'ta', .016); hchain([(.065, -.012, .055), (.085, -.015, .065), (.101, -.018, .0745)], [.0160, .0141, .0108], 'fur', 'tb', .0015)
    return m, dict(edge=.08, voxel=.0028, tris=2800, tex=1024, tau=.01, ao=.4)

def metals(m):
    m.mat('steel', '#2c3032', '#8d9496', 5, .0016, 26, 10, .32); m.mat('rust', '#3a1a0c', '#8a4a22', 3, .003, 24, 9, .75); m.mat('wood', '#5a3a1e', '#b98a52', 4, .003, 24, 9, .6); m.mat('needle', '#7d8486', '#dfe6e8', 5, .0004, 60, 20, .14)
    m.mat('yarn', '#4a0608', '#b0181c', 4, .0045, 60, 20, .85); m.mat('fur', '#4b4650', '#857d8e', 7, .004, 34, 20, .96); m.mat('stuff', '#8f8270', '#e6dcc6', 5, .012, 16, 10, .95); m.mat('gold', '#6b4814', '#cf9a40', 5, .0012, 30, 10, .3)

def buttons():
    """BUTTONS: the shop's walking mascot. A sewing machine's idea of an ape, two and a quarter metres tall."""
    m = Model('buttons'); metals(m)
    m.mat('face', '#a3947c', '#e2d6bd', 7, .0026, 60, 9, .85); m.mat('hole', '#120303', '#2c0a0a', 4, .003, 30, 9, .3); m.mat('btn', '#050506', '#15141a', 0, 0, 1, 6, .08); m.mat('eye', '#ff2a14', '#ff8a4a', 0, 0, 1, 5, .1, emis=1); m.mat('tape', '#b98f1c', '#f0cf4c', 5, .001, 40, 22, .5); m.mat('thread', '#0f0b0a', '#241a18', 0, 0, 1, 30, .8); m.mat('cush', '#7a0f12', '#c62a2a', 7, .002, 50, 14, .8)
    B = m.bone; B('root', (0, 1.0, 0)); B('chest', (0, 1.26, 0), 'root'); B('head', (0, 1.68, .02), 'chest'); B('jaw', (0, 1.79, 0), 'head')
    B('uarmL', (.31, 1.56, 0), 'chest', True); B('larmL', (.48, 1.18, -.02), 'uarmL', True); B('handL', (.53, .78, .12), 'larmL', True); B('ulegL', (.14, .98, 0), 'root', True); B('llegL', (.17, .55, .05), 'ulegL', True); B('footL', (.17, .12, -.02), 'llegL', True)
    # spine: a stack of thread spools
    for i in range(6):
        y = 1.02 + i * .108; b = 'root' if i < 2 else 'chest'; m.cap((0, y - .03, -.04), (0, y + .03, -.04), .062, .062, 'yarn', b, .004); m.tor((0, y - .046, -.04), .052, .021, 'wood', b, .003); m.tor((0, y + .046, -.04), .052, .021, 'wood', b, .003)
    # rib hoops with dirty stuffing bulging between them
    m.ell((.03, 1.4, .0), (.14, .17, .1), 'stuff', 'chest', .02); m.ell((-.08, 1.27, .03), (.09, .1, .08), 'stuff', 'chest', .04); m.ell((.09, 1.52, .04), (.08, .07, .07), 'stuff', 'chest', .03)
    for i, r in enumerate((.17, .205, .225, .225, .2)): m.tor((0, 1.2 + i * .088, .005), r, .0145, 'steel', 'chest', .003, rot=(7 * (-1) ** i, 0, 4 * (-1) ** (i // 2)))
    m.cap((0, 1.16, .2), (0, 1.58, .2), .017, .02, 'steel', 'chest', .004); m.chain([(.06, 1.2, .2), (-.07, 1.3, .22), (.05, 1.4, .235), (-.06, 1.5, .215)], [.006] * 4, 'yarn', 'chest', .002)
    m.chain([(-.3, 1.6, 0), (-.12, 1.64, .05), (0, 1.66, 0), (.12, 1.64, .05), (.3, 1.6, 0)], [.036, .03, .04, .03, .036], 'steel', 'chest', .01)
    m.ell((.31, 1.58, 0), (.085, .08, .085), 'fur', 'chest', .02, mir=True); m.ell((-.31, 1.67, 0), (.075, .055, .075), 'cush', 'chest', .006)
    for i in range(6): a = i * 1.05; e = (-.31 + .1 * math.cos(a), 1.755 + .02 * (i % 3), .1 * math.sin(a)); m.cap((-.31 + .03 * math.cos(a), 1.68, .03 * math.sin(a)), e, .0035, .0035, 'needle', 'chest', .001); m.ell(e, .0115, ('yarn', 'gold', 'face')[i % 3], 'chest', .001)
    m.ell((0, 1.02, 0), (.17, .1, .13), 'steel', 'root', .02); m.ell((0, 1.05, .07), (.12, .08, .08), 'fur', 'root', .02)
    # tape measure scarf
    m.tor((0, 1.665, .01), .115, .024, 'tape', 'chest', .005, rot=(14, 0, 0)); m.chain([(.06, 1.64, .12), (.09, 1.5, .235), (.07, 1.32, .25), (.1, 1.16, .24)], [.02, .017, .017, .015], 'tape', 'chest', .004)
    # sprung arms with torn sleeves, needles for fingers
    m.chain([(.33, 1.54, 0), (.48, 1.18, -.02)], [.021, .02], 'steel', 'uarmL', .005, True)
    for k in range(9): t = k / 8; m.tor((.335 + .13 * t, 1.51 - .3 * t, -.017 * t), .046, .0088, 'steel', 'uarmL', .002, rot=(0, 0, -23 + 8 * (k % 2)), mir=True)
    m.cap((.43, 1.18, -.02), (.53, 1.18, -.02), .044, .044, 'wood', 'larmL', .004, True); m.cap((.45, 1.18, -.02), (.51, 1.18, -.02), .054, .054, 'yarn', 'larmL', .003, True)
    for d in (-.024, .024): m.cap((.48 + d, 1.18, -.02), (.53 + d * .8, .82, .105), .0125, .0125, 'steel', 'larmL', .003, True)
    m.chain([(.492, 1.08, .012), (.51, .97, .052), (.52, .89, .08)], [.07, .086, .07], 'fur', 'larmL', .014, True); m.ell((.58, .99, .1), (.05, .085, .055), 'stuff', 'larmL', .01, mir=True, cut=True)
    m.ell((.535, .765, .125), (.055, .06, .035), 'steel', 'handL', .012, rot=(-18, 0, 0), mir=True); m.tor((.532, .81, .11), .034, .016, 'gold', 'handL', .003, rot=(-18, 0, 0), mir=True)
    for off, d in ((-.043, -.3), (-.014, -.08), (.016, .12), (.045, .34)):
        p = (.535 + off, .725, .14); q = (p[0] + d * .1, .625, .18); r = (q[0] + d * .08, .53, .25); t = (r[0] + d * .03, .42, .4); m.chain([p, q], [.0135, .012], 'steel', 'handL', .003, True); m.ell(q, .0175, 'gold', 'handL', .002, mir=True); m.chain([q, r, t], [.0115, .0085, .0016], 'needle', 'handL', .003, True)
    # stacked-disc legs on flat iron feet
    for k in range(5): t = k / 4; x, y, z = .145 + .022 * t, .92 - .29 * t, .008 + .035 * t; m.cap((x, y - .018, z), (x, y + .018, z), .063 - .008 * t, .063 - .008 * t, 'steel' if k % 2 else 'wood', 'ulegL', .004, True)
    m.cap((.143, .98, 0), (.17, .55, .05), .026, .024, 'steel', 'ulegL', .004, True); m.cap((.12, .55, .05), (.22, .55, .05), .045, .045, 'gold', 'llegL', .004, True)
    for k in range(5): t = k / 4; y, z = .47 - .29 * t, .04 - .055 * t; m.cap((.17, y - .016, z), (.17, y + .016, z), .056, .056, 'yarn' if k == 2 else 'steel' if k % 2 else 'wood', 'llegL', .004, True)
    m.cap((.17, .55, .05), (.17, .1, -.02), .022, .022, 'steel', 'llegL', .004, True); m.ell((.175, .05, .06), (.075, .045, .15), 'rust', 'footL', .02, mir=True); m.ell((.175, .075, -.01), (.05, .05, .05), 'steel', 'footL', .01, mir=True)
    # head: a mascot head too big for the body, torn open down one side
    m.cap((0, 1.62, -.02), (0, 1.8, -.02), .034, .034, 'steel', 'head', .004)
    m.ell((0, 1.98, -.03), (.235, .225, .215), 'fur', 'head', .03); m.ell((.235, 1.98, -.04), (.045, .08, .065), 'fur', 'head', .02, rot=(0, 10, -8), mir=True); m.ell((.258, 1.98, -.012), (.02, .054, .04), 'face', 'head', .006, rot=(0, 20, -8), mir=True)
    m.ell((.075, 2.02, .125), (.105, .095, .07), 'face', 'head', .02, mir=True); m.ell((0, 1.91, .13), (.15, .085, .095), 'face', 'head', .02)
    m.ell((0, 1.855, .15), (.155, .062, .15), 'hole', 'head', .015, cut=True)                     # the mouth
    m.ell((0, 1.795, .055), (.158, .055, .155), 'face', 'jaw', .015); m.ell((0, 1.84, .08), (.128, .045, .125), 'hole', 'jaw', .01, cut=True)
    for i in range(13):
        a = -1.3 + i * .2167; x, z = math.sin(a) * .132, .05 + math.cos(a) * .135; L = .055 + .028 * ((i * 5) % 3); m.cap((x, 1.905, z), (x * .95, 1.905 - L, z + .006), .0085, .0012, 'needle', 'head', .002)
        L = .05 + .026 * ((i * 7) % 3); m.cap((x * .96, 1.815, .045 + (z - .05) * .96), (x * .98, 1.815 + L, z), .0085, .0012, 'needle', 'jaw', .002)
    m.ell((-.115, 2.045, .16), (.105, .1, .1), 'hole', 'head', .02, cut=True); m.ell((-.1, 2.03, .07), (.085, .085, .08), 'steel', 'head', .008); m.tor((-.098, 2.035, .135), .046, .012, 'gold', 'head', .003, rot=(90, 0, 0)); m.ell((-.098, 2.035, .128), (.033, .033, .022), 'eye', 'head', .002)
    for a in range(5): m.ell((-.108 + .082 * math.cos(a * 1.1 + .4), 2.04 + .078 * math.sin(a * 1.1 + .4), .1), .026, 'stuff', 'head', .012)
    m.cap((.088, 2.035, .183), (.09, 2.035, .2), .055, .055, 'btn', 'head', .004); m.tor((.09, 2.035, .235), .045, .0095, 'btn', 'head', .004, rot=(90, 0, 0))
    for dx, dy in ((-.015, -.015), (.015, -.015), (-.015, .015), (.015, .015)): m.ell((.09 + dx, 2.035 + dy, .256), (.0075, .0075, .02), 'hole', 'head', .001, cut=True)
    m.chain([(.075, 2.02, .252), (.105, 2.05, .252)], [.0045, .0045], 'yarn', 'head', .001); m.chain([(.105, 2.02, .252), (.075, 2.05, .252)], [.0045, .0045], 'yarn', 'head', .001)
    cheek = [(.145, 1.865, .16), (.175, 1.9, .125), (.195, 1.945, .085)]
    for s in (-1, 1): c = [(p[0] * s, p[1], p[2]) for p in cheek]; m.chain(c, [.006] * 3, 'hole', 'head', .003); stitches(m, c, 'head', w=.02, r=.004, step=.026, across=(.45 * s, .75, .2))
    seam = [(.02, 1.98 + .226 * math.cos(a), -.03 + .216 * math.sin(a)) for a in (.7, .35, 0, -.4, -.8, -1.2)]; stitches(m, seam, 'head', w=.024, r=.0045, step=.032); m.cap((.13, 2.17, -.05), (.21, 2.33, -.1), .006, .005, 'needle', 'head', .002); m.ell((.21, 2.33, -.1), .016, 'gold', 'head', .002)
    m.blood = [(0, 1.8, .2, .17), (.0, 1.5, .22, .16), (.53, .55, .25, .2), (-.53, .55, .25, .2)]
    return m, dict(voxel=.0062, tris=16000, tex=2048, tau=.013, ao=1.)

def nutcracker():
    """THE NUTCRACKER: a wooden soldier two and a half metres tall with a jaw built for heads."""
    m = Model('nutcracker'); metals(m)
    m.mat('coat', '#5e0709', '#b5161b', 5, .0016, 26, 9, .5); m.mat('skin', '#a97a55', '#e3b98f', 5, .0014, 22, 8, .42); m.mat('blk', '#060607', '#1b1b20', 5, .001, 26, 10, .3); m.mat('hole', '#120303', '#2c0a0a', 4, .003, 30, 9, .3)
    m.mat('eyew', '#cfc8b4', '#f6f1e2', 0, 0, 1, 6, .2); m.mat('eye', '#ff2a14', '#ff7a3a', 0, 0, 1, 5, .1, emis=1); m.mat('beard', '#a9a49a', '#f2eee4', 7, .006, 46, 16, .95); m.mat('tooth', '#b9a77e', '#f0e3bf', 5, .0012, 30, 10, .35); m.mat('pant', '#1a2440', '#33457a', 5, .0014, 26, 9, .6)
    B = m.bone; B('root', (0, 1.02, 0)); B('chest', (0, 1.24, 0), 'root'); B('head', (0, 1.74, 0), 'chest'); B('jaw', (0, 1.9, .02), 'head')
    B('uarmL', (.33, 1.62, 0), 'chest', True); B('larmL', (.45, 1.24, 0), 'uarmL', True); B('handL', (.48, .84, .08), 'larmL', True); B('ulegL', (.13, 1.0, 0), 'root', True); B('llegL', (.145, .55, .03), 'ulegL', True); B('footL', (.15, .12, -.01), 'llegL', True)
    # barrel coat with a flared skirt, belt, crossed straps and gold frogging
    m.chain([(0, 1.2, 0), (0, 1.4, 0), (0, 1.6, 0)], [.2, .225, .215], 'coat', 'chest', .03); m.cap((0, 1.0, 0), (0, 1.14, 0), .225, .2, 'coat', 'root', .03); m.tor((0, .93, 0), .2, .034, 'coat', 'root', .02); m.tor((0, .905, 0), .222, .014, 'gold', 'root', .004)
    m.tor((0, 1.14, 0), .196, .026, 'blk', 'root', .004); m.ell((0, 1.14, .222), (.05, .042, .014), 'gold', 'root', .004); m.ell((0, 1.14, .232), (.028, .022, .012), 'blk', 'root', .002, cut=True)
    for s in (-1, 1): m.chain([(s * .17, 1.64, .12), (s * .05, 1.42, .228), (-s * .12, 1.2, .185)], [.016] * 3, 'beard', 'chest', .004)
    for y in (1.24, 1.34, 1.44, 1.54):
        for s in (-1, 1): m.ell((s * .075, y, .215), (.021, .021, .014), 'gold', 'chest', .002)
        m.chain([(-.075, y, .218), (0, y - .012, .234), (.075, y, .218)], [.006] * 3, 'gold', 'chest', .002)
    m.tor((0, 1.69, 0), .1, .034, 'gold', 'chest', .006)
    # epaulettes with fringe, peg arms, wooden mitts with three carved fingers
    m.ell((.31, 1.67, 0), (.12, .034, .105), 'gold', 'chest', .006, mir=True)
    for k in range(9): a = -1.9 + k * .475; m.cap((.32 + .1 * math.cos(a), 1.66, .095 * math.sin(a)), (.33 + .118 * math.cos(a), 1.575, .112 * math.sin(a)), .013, .009, 'gold', 'chest', .002, True)
    m.chain([(.33, 1.6, 0), (.4, 1.4, 0), (.45, 1.26, 0)], [.086, .078, .066], 'coat', 'uarmL', .02, True); m.ell((.45, 1.24, 0), (.052, .052, .052), 'wood', 'larmL', .004, mir=True); m.chain([(.452, 1.2, .004), (.468, 1.04, .036), (.476, .95, .055)], [.066, .074, .082], 'coat', 'larmL', .02, True); m.tor((.477, .935, .06), .066, .02, 'gold', 'larmL', .004, rot=(-12, 0, -4), mir=True)
    m.ell((.485, .82, .085), (.05, .085, .062), 'skin', 'handL', .02, mir=True)
    for z, dx in ((-.0, .0), (.055, .006)): m.chain([(.492 + dx, .77, .06 + z), (.498 + dx, .68, .085 + z), (.49 + dx, .6, .13 + z)], [.028, .025, .014], 'skin', 'handL', .008, True)
    m.chain([(.45, .82, .12), (.425, .75, .16), (.43, .68, .185)], [.026, .022, .012], 'skin', 'handL', .008, True); m.ell((.49, .59, .14), (.016, .03, .03), 'hole', 'handL', .006, mir=True)
    # striped trousers, tall black boots
    m.chain([(.13, 1.0, 0), (.14, .76, .012), (.145, .58, .03)], [.1, .088, .07], 'pant', 'ulegL', .02, True); m.chain([(.232, .98, .0), (.226, .76, .012), (.214, .6, .03)], [.011] * 3, 'gold', 'ulegL', .003, True)
    m.ell((.145, .55, .03), (.06, .06, .06), 'wood', 'llegL', .004, mir=True); m.chain([(.146, .47, .025), (.15, .3, .005), (.15, .12, -.01)], [.088, .078, .072], 'blk', 'llegL', .02, True); m.tor((.146, .49, .026), .078, .017, 'gold', 'llegL', .004, mir=True); m.ell((.155, .07, .055), (.082, .066, .165), 'blk', 'footL', .03, mir=True); m.ell((.155, .018, .055), (.09, .018, .175), 'wood', 'footL', .006, mir=True)
    # block head: painted cheeks, wild round eyes, moustache, and the mouth
    m.cap((0, 1.68, 0), (0, 1.8, 0), .07, .07, 'skin', 'head', .01); m.chain([(0, 1.88, 0), (0, 2.06, 0)], [.178, .178], 'skin', 'head', .03); m.ell((0, 2.03, .13), (.13, .05, .07), 'skin', 'head', .03)
    m.ell((0, 1.86, .15), (.128, .072, .15), 'hole', 'head', .008, cut=True); m.ell((0, 1.972, .2), (.032, .046, .06), 'skin', 'head', .014)
    m.ell((.077, 2.0, .145), (.05, .052, .036), 'hole', 'head', .006, mir=True, cut=True); m.ell((.077, 2.0, .132), (.044, .046, .036), 'eyew', 'head', .002, mir=True); m.ell((.073, 1.998, .163), (.013, .013, .009), 'eye', 'head', .001, mir=True)
    m.chain([(.03, 2.06, .178), (.08, 2.085, .172), (.135, 2.065, .135)], [.015, .019, .01], 'blk', 'head', .006, True); m.chain([(.012, 1.935, .205), (.07, 1.925, .195), (.125, 1.95, .16), (.165, 1.985, .125)], [.02, .022, .015, .007], 'blk', 'head', .008, True)
    for k in range(9): x = -.1 + k * .025; m.ell((x, 1.905 - .012 * (k % 2), .165 + .02 * math.cos(x * 14)), (.0118, .03 + .008 * (k % 3), .013), 'tooth', 'head', .002)
    # the lever jaw, bearded, with its own row of teeth
    m.cap((-.075, 1.795, .1), (.075, 1.795, .1), .046, .046, 'skin', 'jaw', .02); m.cap((-.08, 1.8, .03), (.08, 1.8, .03), .04, .04, 'skin', 'jaw', .02)
    for k in range(8): x = -.088 + k * .025; m.ell((x, 1.838 + .01 * (k % 2), .13 + .018 * math.cos(x * 14)), (.0112, .028, .012), 'tooth', 'jaw', .002)
    m.chain([(0, 1.78, .135), (0, 1.68, .165), (0, 1.55, .19)], [.07, .062, .026], 'beard', 'jaw', .02); m.chain([(.07, 1.785, .11), (.075, 1.7, .14), (.05, 1.6, .17)], [.046, .044, .02], 'beard', 'jaw', .02, True)
    m.ell((.165, 1.93, -.03), (.055, .15, .13), 'beard', 'head', .02, mir=True); m.ell((0, 1.92, -.14), (.17, .16, .075), 'beard', 'head', .02)
    # tall bearskin with a gold plate, chin strap, plume
    m.tor((0, 2.12, 0), .175, .026, 'gold', 'head', .006); m.chain([(0, 2.18, 0), (0, 2.36, -.005), (0, 2.5, -.01)], [.186, .196, .17], 'blk', 'head', .03); m.ell((0, 2.12, .16), (.15, .014, .1), 'blk', 'head', .01); m.ell((0, 2.31, .185), (.06, .072, .02), 'gold', 'head', .006); m.ell((0, 2.31, .206), (.026, .034, .012), 'coat', 'head', .003)
    m.chain([(.14, 2.42, .08), (.17, 2.55, .06), (.16, 2.68, .02)], [.022, .036, .012], 'coat', 'head', .01)
    for a, L in ((.5, .3), (2.2, .22), (4.4, .26)): m.chain([(.18 * math.cos(a), 2.1, .16 * math.sin(a)), (.186 * math.cos(a + .15), 2.1 - L * .5, .165 * math.sin(a + .15)), (.182 * math.cos(a), 2.1 - L, .16 * math.sin(a))], [.003, .0045, .0015], 'hole', 'head', .003, cut=True)
    m.blood = [(0, 1.82, .2, .17), (0, 1.6, .22, .14), (.49, .66, .1, .17), (-.49, .66, .1, .17), (.1, 1.3, .2, .12)]
    return m, dict(voxel=.0066, tris=14000, tex=2048, tau=.012, ao=1.)

def stilts():
    """STILTS: pale steel bones round one huge raw red lump, legs of stacked rings, flat heavy feet. It goes on all fours."""
    m = Model('stilts'); metals(m); K = 1.18; H = lambda x, y, z: (x * K, 1.79 + (y - .475) * K, .03 + z * K) # it wears the same head as the players
    def paint(p, n, col, nm, ro, occ):
        q = np.stack([p[:, 0] / K, (p[:, 1] - 1.79) / K + .475, (p[:, 2] - .03) / K], 1); ax = abs(q[:, 0]); e = np.hypot(ax - .05, q[:, 1] - .636); W = np.where((q[:, 1] > .462) & (e > .036) & (q[:, 2] < .16))[0]
        c, a, o = col[W], nm[W], ro[W]; ape_paint(q[W], n[W], c, a, o, occ[W]); w = q[W]; x = abs(w[:, 0]) - .05 - .006 * np.sin(w[:, 1] * 95 + np.sign(w[:, 0])); soft = lambda d, t: np.clip(1 - d / t, 0, 1)
        g = np.maximum(soft(np.hypot(x, w[:, 1] - .632) - .036, .012), (w[:, 1] < .64) * (w[:, 1] > .487 + .02 * (w[:, 0] > 0)) * soft(abs(x) - .009, .006)) * (w[:, 2] > .02); g = np.maximum(g, soft(np.hypot(w[:, 0] / 1.5, w[:, 1] - .512) - .014, .016) * (w[:, 2] > .05) * .9)[:, None]
        mth = (soft(np.hypot(w[:, 0] / .052, (w[:, 1] - .527 - .25 * abs(w[:, 0])) / .0205) - .93, .07) * (w[:, 2] > .05))[:, None]
        c[:, :3] = c[:, :3] * (1 - g) + np.array(hexc('#5a0607')) * g; o[:, 0] = o[:, 0] * (1 - g[:, 0]) + .16 * g[:, 0]; c[:, :3] = c[:, :3] * (1 - mth) + .004 * mth; col[W], nm[W], ro[W] = c, a, o
    m.paint = paint; m.mat('hide', '#6f6d69', '#c9c6bf', 7, .0014, 80, 70, .95)
    m.mat('bone', '#8b8a84', '#eceae2', 5, .0012, 30, 9, .42); m.mat('hole', '#060303', '#1a0606', 4, .002, 30, 9, .4); m.mat('meat', '#4a0507', '#b5201e', 4, .007, 30, 10, .14); m.mat('core', '#4a0405', '#a8120f', 4, .009, 22, 9, .12, emis=1)
    m.mat('flesh', '#a8443f', '#f0dcd2', 4, .004, 26, 7, .3); m.mat('gap', '#0c0c0e', '#232326', 5, .001, 30, 9, .5); m.mat('lip', '#070506', '#160a0b', 0, 0, 1, 9, .25); m.mat('eye', '#ff1408', '#ff3a1c', 0, 0, 1, 5, .1, emis=1)
    B = m.bone; B('root', (0, 1.0, 0)); B('chest', (0, 1.16, 0), 'root'); B('neck', (0, 1.68, -.02), 'chest'); B('head', (0, 1.8, .01), 'neck'); B('jaw', H(0, .52, .05), 'head')
    B('uarmL', (.3, 1.62, 0), 'chest', True); B('larmL', (.42, 1.22, -.03), 'uarmL', True); B('handL', (.5, .78, .03), 'larmL', True); B('ulegL', (.13, .97, 0), 'root', True); B('llegL', (.2, .54, .07), 'ulegL', True); B('footL', (.21, .13, 0), 'llegL', True)
    def lerp(a, b, t): return tuple(a[k] + (b[k] - a[k]) * t for k in range(3))
    def rings(a, b, n, R, r, bone, swell=0.):  # a sleeve of fat separate rings with black gaps between them
        d = [b[k] - a[k] for k in range(3)]; L = math.hypot(*d); rz = -math.degrees(math.asin(d[0] / L)); rx = math.degrees(math.atan2(d[2], d[1])); rx = rx - 180 if rx > 90 else rx + 180 if rx < -90 else rx
        m.cap(a, b, R * .82, R * .82, 'gap', bone, .002, True)
        for i in range(n):
            t = (i + .5) / n; w = R * (1 + swell * math.sin(t * 3.14)); m.tor(lerp(a, b, t), w * .72, r, 'bone', bone, .002, rot=(rx + 5 * (i % 2 * 2 - 1), 0, -rz), mir=True)
    # pelvis: a bolted block on a square spine
    for y in (.965, 1.0, 1.035): m.cap((-.075, y, 0), (.075, y, 0), .034, .034, 'steel', 'root', .006)
    for x in (-.05, 0, .05): m.cap((x, .96, .037), (x, 1.04, .037), .007, .007, 'gap', 'root', .003, cut=True)
    m.ell((.13, .97, 0), (.05, .05, .05), 'gap', 'ulegL', .004, mir=True); m.cap((0, 1.03, -.01), (0, 1.14, -.02), .034, .03, 'steel', 'root', .004); m.cap((0, 1.12, -.02), (0, 1.3, -.05), .026, .026, 'bone', 'chest', .004); m.cap((0, 1.28, -.09), (0, 1.66, -.1), .026, .026, 'bone', 'chest', .006)
    for i in range(8): y = 1.3 + i * .048; m.ell((0, y, -.115), (.03, .016, .034), 'bone', 'chest', .004)
    # the big red thing: pale torn sack, wide open at the front, raw and wet inside
    m.ell((0, 1.47, .01), (.135, .175, .115), 'flesh', 'chest', .02); m.ell((0, 1.48, .085), (.098, .128, .07), 'core', 'chest', .012); m.ell((.035, 1.52, .13), (.045, .052, .032), 'meat', 'chest', .014); m.ell((-.03, 1.43, .13), (.05, .05, .034), 'core', 'chest', .014); m.ell((-.045, 1.54, .115), (.034, .04, .03), 'meat', 'chest', .012)
    for a in ([(.0, 1.6, .1), (.06, 1.56, .14), (.03, 1.47, .165), (.06, 1.39, .12)], [(-.08, 1.55, .1), (-.02, 1.5, .16), (-.06, 1.4, .13), (-.02, 1.33, .09)], [(.09, 1.48, .1), (.02, 1.41, .15), (-.03, 1.36, .12)]): m.chain(a, [.012, .015, .014, .009][:len(a)], 'meat', 'chest', .006)
    for x, y, L in ((-.05, 1.33, .1), (.03, 1.32, .15), (.075, 1.36, .07)): m.chain([(x, y, .07), (x * .9, y - L * .5, .08), (x * .95, y - L, .06)], [.011, .007, .0025], 'meat', 'chest', .006)
    # ribs: five hoops a side that curl back before they meet
    for i in range(5):
        y = 1.62 - i * .078; r = (.17, .205, .215, .2, .165)[i]; pts = [(max(.012, r * math.sin(a)), y - .05 * (a / 2.6) + (.028 if a > 2.6 else 0), -.0 - r * .8 * math.cos(a)) for a in (.1, .6, 1.1, 1.6, 2.05, 2.45, 2.62)]
        m.chain(pts, [.0165, .0185, .0185, .018, .0175, .0165, .013], 'bone', 'chest', .006, True)
    m.chain([(.0, 1.66, -.06), (.09, 1.675, .03), (.1, 1.665, .09), (.03, 1.655, .12)], [.017] * 4, 'bone', 'chest', .006, True)
    # shoulder bars with a clamp at the end
    m.cap((0, 1.63, -.03), (.29, 1.63, 0), .024, .022, 'bone', 'chest', .004, True); m.tor((.235, 1.63, -.004), .032, .012, 'steel', 'chest', .002, rot=(0, 0, 90), mir=True); m.tor((.27, 1.63, 0), .042, .013, 'bone', 'chest', .002, rot=(0, 0, 90), mir=True)
    # upper arm: a shaft of torn white meat; forearm: two bowed rods with more of it
    m.ell((.3, 1.62, 0), (.043, .043, .043), 'steel', 'uarmL', .006, mir=True); m.cap((.3, 1.62, 0), (.42, 1.22, -.03), .02, .02, 'bone', 'uarmL', .004, True)
    m.chain([(.318, 1.56, -.004), (.345, 1.47, -.012), (.375, 1.37, -.018), (.398, 1.29, -.025)], [.043, .06, .057, .04], 'flesh', 'uarmL', .012, True); m.chain([(.325, 1.52, .035), (.352, 1.43, .044), (.378, 1.33, .028)], [.018, .03, .016], 'meat', 'uarmL', .01, True); m.tor((.327, 1.535, -.005), .05, .009, 'steel', 'uarmL', .002, rot=(0, 0, 17), mir=True); m.tor((.396, 1.3, -.025), .044, .009, 'steel', 'uarmL', .002, rot=(0, 0, 17), mir=True)
    m.cap((.375, 1.215, -.03), (.465, 1.225, -.03), .034, .034, 'steel', 'larmL', .004, True); m.chain([(.42, 1.19, -.07), (.425, 1.13, -.1)], [.02, .006], 'bone', 'larmL', .006, True)
    for sx, sz in ((-.036, 0), (.036, 0), (0, .034)): m.chain([(.42, 1.2, -.03), (.44 + sx, 1.1, -.015 + sz), (.462 + sx * 1.1, .97, .005 + sz), (.485 + sx * .5, .85, .022 + sz * .4), (.496, .8, .03)], [.014, .0125, .0125, .0125, .014], 'bone', 'larmL', .004, True)
    m.chain([(.432, 1.14, -.018), (.45, 1.04, -.004), (.468, .95, .01)], [.022, .034, .02], 'flesh', 'larmL', .01, True); m.chain([(.44, 1.1, .012), (.455, 1.0, .026), (.466, .94, .026)], [.01, .018, .008], 'meat', 'larmL', .008, True); m.tor((.496, .81, .028), .031, .012, 'bone', 'larmL', .002, rot=(-6, 0, 10), mir=True)
    # hand: a knuckle block and three long jointed claws, one set apart
    m.ell((.505, .755, .034), (.036, .042, .034), 'bone', 'handL', .01, mir=True)
    for dx, dz, sp in ((.018, .022, 1.), (.02, -.022, -1.), (-.03, .008, 0)):
        p = (.505 + dx, .735, .034 + dz); q = (p[0] + (.012 if dx > 0 else -.05), .655, p[2] + .03 * sp + .008); r = (q[0] + (.012 if dx > 0 else -.012), .57, q[2] + .012 * sp + .01); t = (r[0] - (.012 if dx > 0 else -.02), .5, r[2] + .012)
        m.cap(p, q, .0145, .0125, 'bone', 'handL', .003, True); m.ell(q, (.0185,) * 3, 'steel', 'handL', .003, mir=True); m.cap(q, r, .0128, .011, 'bone', 'handL', .003, True); m.ell(r, (.0155,) * 3, 'steel', 'handL', .003, mir=True); m.cap(r, t, .0115, .0035, 'bone', 'handL', .003, True)
    # legs: fat banded thighs, stacked-ring shins, a square cuff, big flat feet
    rings((.138, .92, .01), (.193, .6, .062), 6, .088, .0235, 'ulegL', .16); m.cap((.15, .54, .07), (.25, .54, .07), .043, .043, 'steel', 'llegL', .004, True); m.ell((.2, .55, .115), (.034, .042, .02), 'bone', 'llegL', .006, mir=True)
    rings((.202, .49, .062), (.209, .22, .012), 7, .07, .0185, 'llegL', .05); m.cap((.209, .215, .01), (.21, .15, 0), .05, .056, 'bone', 'llegL', .004, True); m.tor((.209, .205, .008), .05, .01, 'steel', 'llegL', .002, mir=True)
    # a machine's foot: an ankle drum, overlapping plates across the top, two blunt hinged toes and a heel block
    m.cap((.165, .115, 0), (.255, .115, 0), .042, .042, 'steel', 'footL', .003, True)
    m.cap((.175, .046, -.07), (.245, .046, -.07), .043, .043, 'bone', 'footL', .003, True); m.cap((.165, .022, -.02), (.255, .022, -.02), .02, .02, 'gap', 'footL', .002, True)
    for t in range(6): z = -.035 + t * .032; h = .066 - t * .0062; w = .036 + t * .0062; m.cap((.21 - w, h, z), (.21 + w, h, z), h * .62, h * .62, 'bone', 'footL', .012, True); m.cap((.21 - w, .02, z), (.21 + w, .02, z), .02, .02, 'bone', 'footL', .006, True)
    m.cap((.13, .04, .152), (.29, .04, .152), .029, .029, 'gap', 'footL', .002, True)
    for x, a, L in ((.142, -.016, .27), (.21, 0, .3), (.278, .016, .275)): # three jointed toes
        m.cap((x, .036, .175), (x + a * .5, .036, .222), .03, .029, 'bone', 'footL', .002, True); m.ell((x + a * .6, .035, .238), (.02, .02, .02), 'gap', 'footL', .001, mir=True); m.cap((x + a * .7, .033, .252), (x + a, .029, L), .027, .022, 'bone', 'footL', .002, True)
    for x in (.18, .24): m.cap((x, .2, .035), (x, .09, .1), .0095, .0095, 'steel', 'footL', .002, True)
    # neck: a short thick stub
    m.chain([(0, 1.64, -.04), (0, 1.73, -.02), (0, 1.83, .005)], [.04, .036, .04], 'bone', 'neck', .008); m.tor((0, 1.715, -.022), .038, .011, 'steel', 'neck', .003, rot=(12, 0, 0)); m.chain([(.045, 1.66, .01), (.058, 1.74, .03), (.05, 1.82, .05)], [.01, .009, .01], 'meat', 'neck', .004, True)
    # head: exactly an ape's head, with rods through its burning eyes
    def e(c, rr, mat, bone, k, **o): m.ell(H(*c), tuple(v * K for v in rr), mat, bone, k * K, **o)
    e((0, .62, -.012), (.14, .138, .13), 'hide', 'head', .03); e((0, .565, .0), (.126, .09, .112), 'hide', 'head', .05)
    e((.153, .612, -.012), (.033, .05, .017), 'hide', 'head', .012, rot=(0, 24, -5), mir=True); e((.159, .612, .008), (.018, .032, .009), 'hide', 'head', .006, rot=(0, 24, -5), mir=True, cut=True)
    e((.046, .642, .074), (.066, .056, .046), 'hide', 'head', .03, mir=True); e((0, .552, .062), (.1, .07, .078), 'hide', 'head', .035); e((0, .528, .06), (.084, .052, .07), 'hide', 'jaw', .03)
    e((.05, .636, .112), (.034, .03, .02), 'eye', 'head', .001, mir=True)
    # a bent steel-white rod each side: out of the back of the skull, round past the ear, and straight into the eye
    m.chain([H(.05, .637, .1), H(.056, .64, .142), H(.125, .672, .112), H(.2, .716, .02), H(.226, .738, -.05), H(.212, .74, -.085), H(.115, .705, -.075)], [.0145, .0155, .016, .016, .0165, .0165, .017], 'bone', 'head', .003, True)
    m.tor(H(.136, .712, -.077), .021, .009, 'steel', 'head', .002, rot=(0, 0, 75), mir=True); m.chain([H(.058, .64, .134), H(.09, .656, .126)], [.0175, .0172], 'meat', 'head', .002, True)
    m.blood = [(0, 1.72, .02, .09), (.0, 1.47, .1, .17), (.34, 1.45, 0, .13), (-.36, 1.4, 0, .14), (.45, 1.02, 0, .1), (-.45, 1.05, 0, .11), (.5, .56, .05, .1), (-.5, .56, .05, .1)]
    return m, dict(voxel=.0062, tris=17000, tex=2048, tau=.02, ao=1.)

def hush():
    """HUSH: pale, starved and far too tall, with a mouth where the face should be. It hears you before it sees you."""
    m = Model('hush'); metals(m)
    m.mat('flesh', '#6f665e', '#c9beb1', 7, .003, 40, 9, .5); m.mat('dark', '#1c1414', '#4a3936', 7, .003, 30, 10, .55); m.mat('hole', '#120203', '#3a080a', 4, .004, 30, 9, .18); m.mat('gum', '#4a0a0e', '#a82c30', 4, .004, 40, 10, .16); m.mat('tooth', '#a08a5c', '#e6d6a8', 5, .001, 30, 10, .3)
    B = m.bone; B('root', (0, 1.18, 0)); B('chest', (0, 1.42, -.01), 'root'); B('head', (0, 2.02, .1), 'chest'); B('jaw', (0, 2.12, .1), 'head')
    B('uarmL', (.24, 1.86, 0), 'chest', True); B('larmL', (.36, 1.3, -.05), 'uarmL', True); B('handL', (.38, .66, .1), 'larmL', True); B('ulegL', (.11, 1.16, 0), 'root', True); B('llegL', (.14, .64, .08), 'ulegL', True); B('footL', (.14, .12, -.03), 'llegL', True)
    # a sack of skin over bones: hollow belly, every rib showing, a ridge of spine
    m.ell((0, 1.17, 0), (.135, .095, .09), 'flesh', 'root', .05); m.chain([(0, 1.2, 0), (0, 1.36, -.015), (0, 1.5, -.01)], [.095, .068, .1], 'flesh', 'root', .05); m.ell((0, 1.68, -.01), (.185, .23, .125), 'flesh', 'chest', .06); m.ell((.2, 1.86, -.01), (.085, .07, .075), 'flesh', 'chest', .05, mir=True)
    for i in range(7):
        y = 1.53 + i * .05; w = .15 + .035 * math.sin((i + 1) / 7 * 2.7); m.chain([(.02, y - .03, .118), (w * .6, y - .012, .108), (w * .97, y + .012, .045), (w, y + .035, -.05)], [.009, .0125, .0125, .009], 'flesh', 'chest', .012, True)
    m.ell((0, 1.4, .085), (.075, .1, .035), 'dark', 'root', .04, cut=True)
    for i in range(14): y = 1.2 + i * .058; m.ell((0, y, -.1 - .035 * math.sin(i / 13 * 3)), (.019, .017, .03), 'flesh', 'root' if i < 4 else 'chest', .012)
    m.chain([(.03, 1.9, .07), (.12, 1.91, .07), (.23, 1.89, .02)], [.014, .015, .02], 'flesh', 'chest', .015, True)
    m.chain([(-.11, 1.75, .125), (-.03, 1.6, .15), (.06, 1.47, .13), (.09, 1.33, .1)], [.011, .02, .018, .008], 'hole', 'chest', .006, cut=True); 
    for k in range(6): t = k / 5; c = (-.09 + .18 * t, 1.72 - .37 * t, .135 + .02 * math.sin(t * 3.1)); m.cap((c[0] - .03, c[1] - .012, c[2]), (c[0] + .03, c[1] + .012, c[2]), .005, .005, 'steel', 'chest', .001)
    # long neck craning forward
    m.chain([(0, 1.88, -.01), (0, 1.98, .03), (0, 2.07, .08), (0, 2.15, .1)], [.078, .056, .05, .055], 'flesh', 'chest', .03); [m.chain([(s * .05, 1.89, .06), (s * .03, 2.0, .085), (s * .022, 2.08, .125)], [.014, .011, .009], 'flesh', 'chest', .012) for s in (-1, 1)]
    # arms to the shins, joints like knots, hooked fingers
    m.chain([(.24, 1.86, 0), (.3, 1.6, -.02), (.36, 1.32, -.05)], [.05, .038, .036], 'flesh', 'uarmL', .03, True); m.ell((.36, 1.3, -.055), (.044, .05, .05), 'flesh', 'larmL', .02, mir=True); m.chain([(.36, 1.3, -.05), (.372, 1.08, .01), (.38, .7, .09)], [.037, .044, .026], 'flesh', 'larmL', .02, True)
    m.chain([(.385, 1.2, -.02), (.4, 1.0, .03), (.392, .76, .085)], [.006, .009, .006], 'dark', 'larmL', .008, True); m.ell((.382, .62, .11), (.028, .06, .045), 'flesh', 'handL', .02, mir=True)
    for z, dz in ((-.032, -.03), (.0, .0), (.032, .03)):
        a = (.385, .57, .115 + z); b = (.4, .43, .14 + z + dz); c = (.392, .29, .19 + z + dz * 1.6); d = (.37, .19, .26 + z + dz * 1.8); m.chain([a, b, c], [.017, .0135, .0125], 'flesh', 'handL', .008, True); m.ell(b, .018, 'flesh', 'handL', .006, mir=True); m.chain([c, d], [.0125, .0015], 'dark', 'handL', .004, True)
    m.chain([(.36, .62, .14), (.33, .53, .19), (.335, .43, .23)], [.016, .013, .002], 'flesh', 'handL', .008, True)
    # wasted legs, big bare feet
    m.chain([(.11, 1.16, 0), (.13, .9, .045), (.14, .66, .08)], [.075, .055, .043], 'flesh', 'ulegL', .04, True); m.ell((.14, .64, .095), (.044, .055, .045), 'flesh', 'llegL', .02, mir=True); m.chain([(.14, .62, .075), (.143, .42, .02), (.14, .14, -.03)], [.042, .045, .028], 'flesh', 'llegL', .02, True)
    m.ell((.14, .055, .04), (.045, .035, .1), 'flesh', 'footL', .03, mir=True); [m.chain([(.14 + dx * .7, .04, .1), (.14 + dx, .028, .17), (.14 + dx * 1.2, .01, .215)], [.018, .015, .003], 'flesh', 'footL', .008, True) for dx in (-.032, 0, .032)]
    # the head: smooth skin where eyes should be, split by a mouth that runs up to the brow
    m.ell((0, 2.31, .1), (.105, .155, .13), 'flesh', 'head', .04); m.ell((0, 2.2, .15), (.085, .1, .085), 'flesh', 'head', .04)
    m.ell((.052, 2.36, .205), (.03, .024, .02), 'dark', 'head', .02, mir=True, cut=True); m.ell((0, 2.235, .235), (.05, .135, .1), 'hole', 'head', .012, cut=True)
    for i in range(18):
        a = i / 18 * 6.283 + .15
        if math.cos(a) < -.55: continue
        x, y = .055 * math.sin(a), 2.245 + .135 * math.cos(a); m.cap((x, y, .2), (x * .25, 2.245 + (y - 2.245) * .55, .235), .0105, .0012, 'tooth', 'head', .003); m.ell((x * 1.05, y, .195), (.014, .014, .012), 'gum', 'head', .006)
    m.chain([(.062, 2.14, .12), (.052, 2.08, .19), (0, 2.06, .222)], [.028, .026, .028], 'flesh', 'jaw', .02, True); m.ell((0, 2.105, .165), (.04, .024, .06), 'gum', 'jaw', .01)
    for i in range(9): a = -1. + i * .25; x, z = .05 * math.sin(a), .16 + .062 * math.cos(a); m.cap((x, 2.085, z), (x * .9, 2.145 + .012 * (i % 3), z), .0095, .001, 'tooth', 'jaw', .003)
    for k in range(9): a = k * .7; m.chain([(.05 * math.cos(a), 2.45, .08 + .05 * math.sin(a)), (.115 * math.cos(a), 2.36, .08 + .13 * math.sin(a)), (.125 * math.cos(a + .2), 2.18 - .03 * (k % 3), .06 + .12 * math.sin(a + .2))], [.007, .006, .002], 'dark', 'head', .006) if math.sin(a) < .55 else None
    m.blood = [(0, 1.72, .02, .09), (.0, 1.47, .1, .17), (.34, 1.45, 0, .13), (-.36, 1.4, 0, .14), (.45, 1.02, 0, .1), (-.45, 1.05, 0, .11), (.5, .56, .05, .1), (-.5, .56, .05, .1)]
    return m, dict(voxel=.0062, tris=14000, tex=2048, tau=.02, ao=1.)

def grub():
    """GRUB: half of somebody, bolted to four long iron legs that never stop moving."""
    m = Model('grub'); metals(m)
    m.mat('flesh', '#5f4a40', '#bd9c86', 7, .004, 34, 9, .45); m.mat('hole', '#120203', '#3a080a', 4, .004, 30, 9, .18); m.mat('meat', '#3d0507', '#a32423', 4, .007, 34, 10, .15); m.mat('tooth', '#a08a5c', '#e6d6a8', 5, .001, 30, 10, .3); m.mat('eye', '#d8d4a0', '#fffbd0', 0, 0, 1, 5, .1, emis=1); m.mat('iron', '#17181a', '#4a4d50', 5, .0022, 30, 10, .42)
    B = m.bone; B('root', (0, .86, -.12)); B('chest', (0, 1.02, .02), 'root'); B('head', (0, 1.4, .24), 'chest'); B('jaw', (0, 1.42, .28), 'head'); B('uarmL', (.24, 1.28, .12), 'chest', True); B('larmL', (.42, .98, .16), 'uarmL', True); B('handL', (.4, .62, .4), 'larmL', True)
    for l, (hx, hz, kx, kz, fx, fz) in ((1, (.15, .02, .5, .3, .72, .55)), (2, (.15, -.24, .52, -.52, .74, -.82))): B(f'u{l}L', (hx, .86, hz), 'root', True); B(f'l{l}L', (kx, 1.22, kz), f'u{l}L', True); B(f'e{l}L', (fx, .05, fz), f'l{l}L', True)
    # iron cradle the torso is screwed into
    m.ell((0, .84, -.12), (.17, .085, .23), 'iron', 'root', .03); m.tor((0, .92, -.06), .165, .028, 'rust', 'root', .008, rot=(14, 0, 0)); [m.cap((.165 * math.cos(a), .9, -.06 + .165 * math.sin(a)), (.165 * math.cos(a), .965, -.06 + .165 * math.sin(a)), .013, .013, 'steel', 'root', .002) for a in (0, .9, 1.8, 2.7, 3.6, 4.5, 5.4)]
    m.ell((0, .8, -.34), (.1, .1, .12), 'rust', 'root', .03); m.chain([(0, .78, -.4), (.03, .7, -.5), (-.02, .58, -.53)], [.05, .04, .012], 'meat', 'root', .02)
    # bloated torso bent forward
    m.ell((0, 1.05, .0), (.195, .17, .16), 'flesh', 'chest', .05); m.ell((0, 1.23, .08), (.225, .17, .155), 'flesh', 'chest', .06); m.ell((.2, 1.29, .1), (.1, .09, .1), 'flesh', 'chest', .05, mir=True); m.ell((0, 1.32, -.02), (.16, .09, .12), 'flesh', 'chest', .05)
    for i in range(8): t = i / 7; m.ell((0, .98 + .4 * t, -.15 + .1 * t * t + .02), (.026, .024, .036), 'flesh', 'chest', .014)
    m.ell((.03, 1.06, .16), (.085, .1, .06), 'hole', 'chest', .012, cut=True); [m.chain([(-.03 + k * .03, 1.12, .12), (-.02 + k * .028, 1.03, .155), (-.03 + k * .034, .95, .15)], [.02, .024, .014], 'meat', 'chest', .012) for k in range(4)]
    for k in range(5): m.cap((-.07 + k * .045, 1.17 + .006 * (k % 2), .185), (-.065 + k * .043, 1.12, .2), .0052, .0052, 'steel', 'chest', .001)
    # iron legs: pistons above, blades below
    for l, (hx, hz, kx, kz, fx, fz) in ((1, (.15, .02, .5, .3, .72, .55)), (2, (.15, -.24, .52, -.52, .74, -.82))):
        h, k, f = (hx, .86, hz), (kx, 1.22, kz), (fx, .05, fz); lerp = lambda a, b, t: tuple(a[q] + (b[q] - a[q]) * t for q in range(3)); m.ell(h, .058, 'iron', f'u{l}L', .01, mir=True); m.chain([h, lerp(h, k, .5), k], [.034, .026, .03], 'iron', f'u{l}L', .01, True); m.cap(tuple(v + d for v, d in zip(h, (.0, .06, 0))), tuple(v + d for v, d in zip(lerp(h, k, .85), (0, .045, 0))), .014, .011, 'steel', f'u{l}L', .004, True)
        for q in range(5): m.ell(lerp(h, k, .2 + q * .13), .037, 'rust', f'u{l}L', .003, mir=True)
        m.ell(k, .05, 'steel', f'l{l}L', .006, mir=True); m.chain([k, lerp(k, f, .35), lerp(k, f, .72)], [.032, .036, .02], 'iron', f'l{l}L', .012, True); m.chain([lerp(k, f, .7), lerp(k, f, .88)], [.021, .013], 'iron', f'l{l}L', .006, True); m.chain([lerp(k, f, .88), (fx, .0, fz)], [.014, .003], 'needle', f'e{l}L', .004, True)
    # its own two arms still reach
    m.chain([(.24, 1.28, .12), (.34, 1.13, .14), (.42, .99, .16)], [.072, .058, .05], 'flesh', 'uarmL', .03, True); m.chain([(.42, .98, .16), (.42, .82, .27), (.4, .64, .39)], [.05, .054, .033], 'flesh', 'larmL', .02, True); m.ell((.398, .6, .42), (.04, .05, .042), 'flesh', 'handL', .02, mir=True)
    for q in (-.03, .0, .03): m.chain([(.398 + q, .565, .44), (.395 + q * 1.5, .49, .5), (.385 + q * 1.7, .43, .59)], [.0185, .015, .012], 'flesh', 'handL', .008, True); m.cap((.385 + q * 1.7, .43, .59), (.38 + q * 1.7, .4, .64), .011, .0015, 'hole', 'handL', .004, True)
    # head: bald, lipless, screaming, lamps screwed in for eyes
    m.chain([(0, 1.34, .12), (0, 1.4, .22)], [.085, .078], 'flesh', 'head', .03); m.ell((0, 1.53, .27), (.125, .135, .14), 'flesh', 'head', .03); m.ell((0, 1.445, .345), (.09, .06, .075), 'flesh', 'head', .03); m.ell((0, 1.565, .375), (.105, .024, .036), 'flesh', 'head', .02)
    m.ell((0, 1.415, .375), (.077, .062, .1), 'hole', 'head', .01, cut=True)
    for s in (-1, 1): m.ell((s * .052, 1.525, .385), (.037, .035, .04), 'hole', 'head', .01, cut=True); m.tor((s * .052, 1.525, .385), .031, .009, 'steel', 'head', .003, rot=(90, 0, 0)); m.ell((s * .052, 1.525, .375), (.024, .024, .014), 'eye', 'head', .002)
    m.ell((.012, 1.485, .425), (.008, .016, .02), 'hole', 'head', .004, mir=True, cut=True)
    for i in range(12): a = -1.15 + i * .209; x, z = .074 * math.sin(a), .335 + .085 * math.cos(a); m.cap((x, 1.468, z), (x, 1.468 - .034 - .012 * (i % 3), z + .003), .0095, .0025, 'tooth', 'head', .003)
    m.chain([(.09, 1.43, .24), (.08, 1.345, .31), (.045, 1.32, .39), (0, 1.315, .415)], [.03, .027, .027, .03], 'flesh', 'jaw', .02, True)
    for i in range(10): a = -1.05 + i * .2333; x, z = .066 * math.sin(a), .325 + .08 * math.cos(a); m.cap((x, 1.33, z), (x, 1.33 + .038 + .012 * (i % 3), z), .0095, .0025, 'tooth', 'jaw', .003)
    m.chain([(-.08, 1.62, .32), (-.02, 1.665, .27), (.05, 1.66, .22), (.09, 1.6, .17)], [.009, .013, .012, .006], 'hole', 'head', .005, cut=True); [m.cap((-.075 + k * .04, 1.65 - abs(k - 1.6) * .012, .33 - k * .035), (-.05 + k * .04, 1.675 - abs(k - 1.6) * .014, .285 - k * .035), .005, .005, 'steel', 'head', .001) for k in range(4)]
    m.blood = [(0, 1.72, .02, .09), (.0, 1.47, .1, .17), (.34, 1.45, 0, .13), (-.36, 1.4, 0, .14), (.45, 1.02, 0, .1), (-.45, 1.05, 0, .11), (.5, .56, .05, .1), (-.5, .56, .05, .1)]
    return m, dict(voxel=.0064, tris=16000, tex=2048, tau=.014, ao=1.)

def brute():
    """BRUTE: a burnt ape the size of a doorway. No face left, only the hole somebody made."""
    m = Model('brute'); metals(m)
    m.mat('hide', '#120e0d', '#4c3f3a', 7, .007, 26, 9, .72); m.mat('crack', '#ff3a10', '#ff9a30', 4, .004, 30, 10, .4, emis=1); m.mat('hole', '#120203', '#3a080a', 4, .004, 30, 9, .16); m.mat('meat', '#3d0507', '#a32423', 4, .009, 30, 10, .16); m.mat('tooth', '#8c7750', '#dccb9c', 5, .0014, 26, 10, .32); m.mat('nail', '#0c0b0b', '#35302c', 5, .001, 30, 10, .3)
    B = m.bone; B('root', (0, .92, -.02)); B('chest', (0, 1.16, 0), 'root'); B('head', (0, 1.78, .18), 'chest'); B('jaw', (0, 1.78, .24), 'head'); B('uarmL', (.42, 1.68, .02), 'chest', True); B('larmL', (.62, 1.14, .0), 'uarmL', True); B('handL', (.62, .54, .16), 'larmL', True); B('ulegL', (.2, .9, 0), 'root', True); B('llegL', (.24, .5, .08), 'ulegL', True); B('footL', (.24, .12, -.02), 'llegL', True)
    m.ell((0, .96, .0), (.26, .2, .2), 'hide', 'root', .08); m.ell((0, 1.22, .04), (.31, .27, .24), 'hide', 'chest', .1); m.ell((0, 1.56, .0), (.39, .27, .26), 'hide', 'chest', .1); m.ell((0, 1.76, -.1), (.26, .17, .2), 'hide', 'chest', .08); m.ell((.37, 1.7, .0), (.18, .16, .17), 'hide', 'chest', .07, mir=True); m.ell((.15, 1.55, .2), (.15, .11, .08), 'hide', 'chest', .05, mir=True)
    # split down the front: ribs and embers
    m.ell((.02, 1.3, .26), (.085, .24, .09), 'hole', 'chest', .02, cut=True); m.ell((.02, 1.3, .2), (.06, .2, .05), 'meat', 'chest', .02)
    for k in range(5):
        for s in (-1, 1): y = 1.13 + k * .085; m.chain([(.02 + s * .105, y + .02, .25), (.02 + s * .07, y + .004, .29), (.02 + s * .02, y - .012, .285)], [.017, .014, .004], 'tooth', 'chest', .006)
    for pts in ([(.06, 1.52, .245), (.14, 1.62, .25), (.24, 1.64, .2), (.32, 1.72, .13)], [(-.04, 1.5, .25), (-.13, 1.55, .262), (-.2, 1.47, .235), (-.3, 1.5, .175)], [(.08, 1.12, .262), (.17, 1.08, .24), (.24, 1.14, .195)], [(-.03, 1.1, .272), (-.12, 1.04, .235), (-.2, .96, .16)]): m.chain(pts, [.007, .011, .01, .004], 'crack', 'chest', .004)
    for i in range(9): t = i / 8; m.cap((0, 1.1 + .72 * t, -.2 - .1 * math.sin(t * 3)), (0, 1.13 + .74 * t, -.29 - .13 * math.sin(t * 3)), .034, .006, 'nail', 'root' if i < 1 else 'chest', .02)
    # arms like tree trunks that hang to the floor
    m.chain([(.42, 1.68, .02), (.53, 1.42, .0), (.62, 1.16, .0)], [.155, .14, .115], 'hide', 'uarmL', .05, True); m.chain([(.62, 1.14, 0), (.645, .92, .05), (.62, .6, .15)], [.115, .15, .095], 'hide', 'larmL', .05, True); m.chain([(.66, 1.4, .1), (.65, 1.25, .115), (.7, 1.1, .1), (.73, .94, .15)], [.005, .01, .01, .004], 'crack', 'larmL', .004, True); m.ell((.62, .46, .19), (.095, .11, .1), 'hide', 'handL', .04, mir=True)
    for z, dz in ((-.06, -.02), (.01, .0), (.08, .02)): m.chain([(.635, .39, .19 + z), (.65, .27, .23 + z + dz), (.61, .17, .29 + z + dz)], [.043, .038, .032], 'hide', 'handL', .015, True); m.chain([(.61, .17, .29 + z + dz), (.565, .1, .35 + z + dz)], [.026, .003], 'nail', 'handL', .008, True)
    m.chain([(.55, .46, .26), (.5, .36, .31), (.49, .27, .36)], [.038, .032, .01], 'hide', 'handL', .015, True)
    m.chain([(.2, .9, 0), (.23, .7, .05), (.24, .52, .08)], [.155, .135, .105], 'hide', 'ulegL', .05, True); m.chain([(.24, .5, .08), (.245, .32, .03), (.24, .14, -.02)], [.102, .1, .078], 'hide', 'llegL', .04, True); m.ell((.245, .06, .07), (.095, .06, .165), 'hide', 'footL', .04, mir=True); [m.cap((.245 + d, .045, .2), (.245 + d * 1.2, .015, .275), .028, .004, 'nail', 'footL', .01, True) for d in (-.055, 0, .055)]
    # the head: low, neckless, caved in
    m.ell((0, 1.92, .2), (.165, .175, .175), 'hide', 'head', .05); m.ell((0, 1.99, .3), (.145, .04, .06), 'hide', 'head', .03); m.ell((.155, 1.94, .17), (.035, .06, .045), 'hide', 'head', .02, mir=True)
    m.ell((0, 1.88, .37), (.105, .115, .12), 'hole', 'head', .02, cut=True); m.ell((0, 1.9, .29), (.075, .08, .05), 'meat', 'head', .02); m.ell((.05, 1.95, .315), (.013, .013, .013), 'crack', 'head', .002); m.ell((-.042, 1.935, .32), (.008, .008, .008), 'crack', 'head', .002)
    for i in range(15): a = -2.1 + i * .3; x, y = .105 * math.sin(a), 1.885 + .11 * math.cos(a); m.cap((x, y, .335), (x * .5, 1.885 + (y - 1.885) * .5, .36 + .012 * (i % 3)), .0155, .002, 'tooth', 'head', .005)
    m.chain([(.12, 1.8, .24), (.1, 1.73, .33), (0, 1.71, .385)], [.055, .05, .05], 'hide', 'jaw', .03, True)
    for i in range(9): a = -1. + i * .25; x, z = .095 * math.sin(a), .27 + .115 * math.cos(a); m.cap((x, 1.755, z), (x * .9, 1.83 + .02 * (i % 3), z), .0155, .002, 'tooth', 'jaw', .005)
    for p, q in (((.1, 2.05, .16), (.16, 2.16, .1)), ((-.08, 2.07, .14), (-.1, 2.19, .06)), ((.02, 2.09, .1), (.03, 2.2, .03))): m.cap(p, q, .012, .012, 'rust', 'head', .003); m.ell(q, (.024, .012, .024), 'steel', 'head', .003)
    m.blood = [(0, 1.72, .02, .09), (.0, 1.47, .1, .17), (.34, 1.45, 0, .13), (-.36, 1.4, 0, .14), (.45, 1.02, 0, .1), (-.45, 1.05, 0, .11), (.5, .56, .05, .1), (-.5, .56, .05, .1)]
    return m, dict(voxel=.0078, tris=15000, tex=2048, tau=.025, ao=1.)

def barm():
    """First-person right arm of BUTTONS. Same bones as arm()."""
    m = Model('barm'); metals(m); B = m.bone; B('uarm', (0, 0, -.66)); B('larm', (0, 0, -.33), 'uarm'); B('hand', (0, 0, 0), 'larm')
    B('f1a', (.024, .002, .055), 'hand'); B('f1b', (.031, 0, .112), 'f1a'); B('f2a', (-.026, .002, .053), 'hand'); B('f2b', (-.035, 0, .108), 'f2a'); B('ta', (.034, -.006, .014), 'hand'); B('tb', (.075, -.012, .05), 'ta')
    m.cap((0, 0, -.74), (0, 0, -.36), .016, .015, 'steel', 'uarm', .004)
    for i in range(10): m.tor((0, 0, -.71 + i * .036), .034, .0062, 'steel', 'uarm', .001, rot=(90 + 8 * (i % 2 * 2 - 1), 0, 0))
    m.cap((-.05, 0, -.33), (.05, 0, -.33), .034, .034, 'wood', 'larm', .003); m.cap((-.032, 0, -.33), (.032, 0, -.33), .041, .041, 'yarn', 'larm', .003)
    for x in (-.018, .018): m.cap((x, 0, -.32), (x * .8, 0, -.01), .009, .009, 'steel', 'larm', .002)
    m.chain([(0, .002, -.25), (0, .004, -.16), (0, .002, -.08)], [.05, .06, .046], 'fur', 'larm', .008); m.ell((.04, .045, -.15), (.03, .03, .055), 'stuff', 'larm', .008, cut=True); m.ell((-.045, .02, -.21), (.028, .03, .04), 'stuff', 'larm', .008, cut=True)
    m.tor((0, .002, -.055), .036, .011, 'gold', 'larm', .002, rot=(90, 0, 0)); m.ell((0, 0, .03), (.044, .017, .038), 'steel', 'hand', .01)
    def f(n, p, q, r, t): m.ell(p, .0155, 'gold', n + 'a', .002); m.chain([p, q], [.0098, .009], 'steel', n + 'a', .003); m.ell(q, .0125, 'gold', n + 'b', .002); m.chain([q, r, t], [.0088, .0065, .0009], 'needle', n + 'b', .003)
    f('f1', (.024, .002, .058), (.031, .004, .112), (.037, -.004, .17), (.037, -.034, .235)); f('f2', (-.026, .002, .056), (-.035, .004, .108), (-.042, -.004, .165), (-.042, -.034, .228)); f('t', (.036, -.006, .016), (.075, -.012, .05), (.1, -.022, .09), (.102, -.05, .13))
    m.blood = [(0, 0, .18, .09), (0, .04, -.03, .07)]
    return m, dict(voxel=.0024, tris=6000, tex=1024, tau=.004, ao=.3)

def gibs():
    m=Model('gibs')
    m.mat('meat','#3d0507','#a32423',4,.009,34,10,.14);m.mat('bone','#a8936c','#efe4c8',5,.002,30,10,.4);m.mat('gut','#7c2f38','#cf7f7e',5,.003,26,8,.1);m.mat('fur','#606060','#d0d0d0',2,.012,22,9,.8,mask=1)
    # four chunks side by side; split at load by x
    m.bone('g0',(0,0,0));m.bone('g1',(.6,0,0));m.bone('g2',(1.2,0,0));m.bone('g3',(1.8,0,0));m.bone('g4',(2.4,0,0));m.bone('g5',(3.0,0,0));m.bone('g6',(3.6,0,0));m.mat('eyew','#c9b9a4','#f4ece0',5,.0005,30,10,.08);m.mat('irisg','#b86a14','#e8a040',0,0,1,20,.08);m.mat('pupg','#050404','#080606',0,0,1,5,.05);m.mat('face','#a89c88','#efe6d2',5,.001,60,12,.7)
    m.ell((0,0,0),(.1,.075,.085),'meat','g0');m.cap((-.09,.02,0),(.13,.05,.02),.018,.022,'bone','g0',.01);m.ell((.14,.05,.02),(.03,.032,.03),'bone','g0',.01);m.ell((-.03,-.03,.03),(.09,.06,.06),'fur','g0',.02)
    for i in range(5):m.chain([(.6-.08+i*.04,.08,-.04),(.6-.09+i*.045,.02,.06),(.6-.08+i*.04,-.07,.05)],[.011,.013,.009],'bone','g1',.01)
    m.ell((.6,0,-.02),(.11,.09,.05),'meat','g1',.02);m.cap((.5,.03,-.06),(.7,.03,-.06),.022,.022,'bone','g1',.015)
    pts=[(1.2+math.sin(i*1.05)*.075,math.cos(i*1.7)*.035,math.cos(i*1.05)*.075) for i in range(11)];m.chain(pts,[.028]*11,'gut','g2',.006)
    m.ell((1.8,0,0),(.07,.05,.06),'meat','g3');m.ell((1.83,.02,.02),(.04,.04,.03),'gut','g3',.02);m.ell((1.76,-.01,.02),(.035,.03,.04),'fur','g3',.015)
    # g4 the wound left behind, opening upward
    m.mat('blood','#5c0206','#8a060c',3,.0016,30,9,.62);m.ell((2.4,-.012,0),(.075,.03,.07),'fur','g4',.012);m.ell((2.4,.004,0),(.069,.03,.064),'blood','g4',.01)  # only blood: smooth and wet, no meat, no bone
    for i,(a,l) in enumerate(((.3,.05),(1.5,.03),(2.6,.06),(3.7,.035),(4.6,.055),(5.6,.03))):m.chain([(2.4+math.sin(a)*.05,.01,math.cos(a)*.046),(2.4+math.sin(a)*.077,-.012,math.cos(a)*.072),(2.4+math.sin(a)*.079,-.012-l,math.cos(a)*.074)],[.014,.011,.007],'blood','g4',.012)
    # g5 skull shell with face fur still on
    m.ell((3.0,0,0),(.1,.095,.045),'fur','g5');m.ell((3.0,0,-.035),(.082,.078,.045),'meat','g5',.006,cut=True);m.ell((3.0,.0,-.006),(.088,.083,.032),'bone','g5',.004) if 0 else None;m.ell((3.02,-.03,.03),(.05,.04,.03),'face','g5',.01)
    for i in range(7):a=i*.9;m.cap((3.0+math.cos(a)*.088,math.sin(a)*.083,-.008),(3.0+math.cos(a)*.1,math.sin(a)*.096,-.03),.013,.004,'bone','g5',.006)
    # g6 eyeball on its nerve, and brain
    m.ell((3.62,.03,.03),.026,'eyew','g6',.002);m.ell((3.62,.03,.0515),(.0125,.0125,.0052),'irisg','g6',.001);m.ell((3.62,.03,.0555),(.006,.006,.003),'pupg','g6',.0006);m.chain([(3.62,.03,.005),(3.6,.0,-.03),(3.56,-.02,-.05)],[.007,.005,.003],'meat','g6',.004)
    return m,dict(voxel=.004,tris=6500,tex=1024,tau=.001,ao=.5)

def violet_mats(m):
    metals(m); m.mat('vfur', '#3f2470', '#8f63d6', 7, .0014, 105, 95, .95); m.mat('pale', '#8f86ab', '#d9d0f0', 7, .0009, 90, 80, .92); m.mat('chrome', '#5a5a6c', '#d6d6ea', 5, .0008, 26, 10, .22); m.mat('gap', '#07060c', '#17141f', 4, .001, 30, 9, .4); m.mat('glint', '#e8e0ff', '#ffffff', 0, 0, 1, 5, .1, emis=1); m.mat('joint', '#4a3530', '#8a6a5c', 4, .002, 30, 9, .4)

def violet():
    """The bundle's monster: a purple ape's head and bust on a post, arms of coiled wire, long jointed steel claws. No legs."""
    m = Model('violet'); violet_mats(m); K = 1.62; Y0 = 1.70; H = lambda x, y, z: (x * K, Y0 + (y - .475) * K, z * K)
    def paint(p, n, col, nm, ro, occ):
        q = np.stack([p[:, 0] / K, (p[:, 1] - Y0) / K + .475, p[:, 2] / K], 1); W = np.where((q[:, 1] > .47) & (q[:, 2] > -.02) & ((q[:, 1] > .575) | (q[:, 2] < -1)))[0]; c, a, o = col[W], nm[W], ro[W]; ape_paint(q[W], n[W], c, a, o, occ[W]); w = q[W]
        k = np.clip((c[:, 0] - col[W][:, 0]) * 6, 0, 1)[:, None]; c[:, :3] = c[:, :3] * (1 - k) + c[:, :3] * np.array([.62, .55, .95]) * k; ax = abs(w[:, 0])
        ln = np.zeros(len(w))
        for d in (.0, .013, .026): ln = np.maximum(ln, np.clip(1 - abs(w[:, 1] - (.597 - d) - .12 * (ax - .07)) / .0022, 0, 1) * (ax > .05) * (ax < .1) * (w[:, 2] > .03) * (w[:, 0] < 0))
        c[:, :3] *= (1 - .85 * ln)[:, None]; col[W], nm[W], ro[W] = c, a, o
    m.paint = paint; B = m.bone; B('root', (0, 1.2, 0)); B('chest', (0, 1.32, 0), 'root'); B('head', (0, 1.68, 0), 'chest'); B('jaw', H(0, .53, .0), 'head')
    B('uarmL', (.33, 1.55, 0), 'chest', True); B('larmL', (.5, 1.06, -.02), 'uarmL', True); B('handL', (.6, .5, .03), 'larmL', True)
    # the post it stops at
    m.cap((0, .98, 0), (0, 1.24, 0), .026, .026, 'chrome', 'root', .003); m.cap((0, 1.09, 0), (0, 1.15, 0), .052, .052, 'joint', 'root', .004); m.tor((0, 1.02, 0), .024, .012, 'chrome', 'root', .002)
    # bust: thick shell of purple fur, pale plate, torn along the bottom
    for y, w, r in ((1.55, .15, .125), (1.42, .165, .155), (1.27, .15, .15), (1.17, .14, .14)): m.cap((-w, y, 0), (w, y, 0), r, r, 'vfur', 'chest', .05)
    for y, w, r in ((1.53, .125, .088), (1.42, .135, .098), (1.3, .13, .098), (1.18, .125, .095)): m.cap((-w, y, .078), (w, y, .078), r, r, 'pale', 'chest', .03)
    m.ell((0, 1.05, 0), (.6, .135, .6), 'gap', 'chest', .006, cut=True) # cut off flat, a little ragged
    for i in range(12): a = i * .5236; m.ell((.25 * math.sin(a), 1.185, .15 * math.cos(a)), (.03, .022 + .016 * (i % 3), .03), 'gap', 'chest', .006, cut=True)
    m.cap((-.12, 1.205, 0), (.12, 1.205, 0), .03, .03, 'chrome', 'chest', .004)
    for a in range(5): x = -.17 + a * .085; m.chain([(x, 1.66 - abs(x) * .3, .1), (x * 1.02, 1.655 - abs(x) * .3, .13)], [.007, .007], 'gap', 'chest', .002)
    # shoulders, then the wire coils
    m.ell((.33, 1.555, 0), (.075, .085, .085), 'vfur', 'chest', .012, mir=True); m.cap((.27, 1.55, 0), (.4, 1.53, 0), .036, .036, 'chrome', 'uarmL', .004, True)
    m.chain([(.35, 1.53, 0), (.5, 1.06, -.02)], [.02, .019], 'chrome', 'uarmL', .004, True)
    for k in range(7): t = (k + .6) / 7; w = .078 - .014 * t; m.tor((.35 + .15 * t, 1.53 - .47 * t, -.02 * t), w, .0085, 'chrome', 'uarmL', .002, rot=(0, 0, -18 + 13 * (k % 2 * 2 - 1)), mir=True)
    for s in (-1, 1): m.chain([(.35 + .07 * s, 1.5, .0), (.425 + .072 * s, 1.3, -.01), (.5 + .05 * s, 1.1, -.02)], [.0065] * 3, 'chrome', 'uarmL', .002, True)
    m.ell((.5, 1.06, -.02), (.05, .05, .05), 'joint', 'larmL', .004, mir=True); m.cap((.45, 1.06, -.02), (.55, 1.06, -.02), .034, .034, 'chrome', 'larmL', .003, True)
    # forearm: bare rods, then a heavy sleeve of fur with a torn mouth
    for d in (-.026, .026): m.cap((.5 + d, 1.06, -.02), (.595 + d * .7, .52, .028), .0125, .0125, 'chrome', 'larmL', .003, True)
    m.chain([(.527, .93, -.01), (.55, .81, .0), (.575, .66, .015), (.587, .585, .022)], [.088, .092, .08, .066], 'vfur', 'larmL', .02, True)
    m.ell((.515, 1.0, -.014), (.07, .075, .066), 'gap', 'larmL', .006, rot=(0, 0, 14), mir=True, cut=True); m.ell((.575, 1.0, .02), (.04, .1, .06), 'gap', 'larmL', .006, mir=True, cut=True)
    m.ell((.6, .505, .03), (.04, .04, .04), 'joint', 'handL', .004, mir=True)
    # claws: a wrist block, two long ones in five joints each and a hooked thumb
    m.ell((.603, .455, .034), (.045, .04, .034), 'chrome', 'handL', .008, mir=True)
    for dx, sp in ((.022, 1.), (-.022, -1.)):
        P = [(.603 + dx, .44, .036), (.603 + dx * 1.7, .35, .046), (.603 + dx * 1.5, .265, .04), (.603 + dx * 1.7, .18, .05), (.603 + dx * 1.35, .1, .046), (.603 + dx * .9, .02, .06)]
        for i, (p, q) in enumerate(zip(P, P[1:])):
            r = .0185 - i * .0022; m.cap(p, tuple(p[k] + (q[k] - p[k]) * .86 for k in range(3)), r, r * .8 if i < 4 else .002, 'chrome', 'handL', .002, True); m.ell(p, (r * 1.12,) * 3, 'joint', 'handL', .002, mir=True)
    for q in ([(.566, .46, .03), (.528, .4, .045), (.522, .33, .062)], [(.64, .455, .03), (.676, .405, .042), (.68, .34, .056)]): m.chain(q, [.0135, .0115, .002], 'chrome', 'handL', .003, True); m.ell(q[1], (.0145,) * 3, 'joint', 'handL', .002, mir=True)
    # neck
    m.cap((0, 1.6, -.01), (0, 1.8, -.01), .05, .05, 'chrome', 'head', .003); [m.tor((0, 1.64 + i * .035, -.01), .058, .012, 'chrome', 'head', .002) for i in range(4)]
    # head: the players' own head shape with the mouth torn out of it
    def e(c, rr, mat, bone, k, **o): m.ell(H(*c), tuple(v * K for v in rr), mat, bone, k * K, **o)
    e((0, .62, -.012), (.14, .138, .13), 'vfur', 'head', .03); e((0, .575, -.01), (.126, .075, .108), 'vfur', 'head', .05)
    e((.153, .612, -.012), (.033, .05, .017), 'vfur', 'head', .012, rot=(0, 24, -5), mir=True); e((.159, .612, .008), (.018, .032, .009), 'pale', 'head', .006, rot=(0, 24, -5), mir=True, cut=True)
    e((.046, .642, .074), (.066, .056, .046), 'vfur', 'head', .03, mir=True); e((0, .588, .062), (.098, .042, .076), 'pale', 'head', .03)
    e((0, .545, .05), (.092, .036, .1), 'gap', 'head', .006, cut=True); e((0, .545, .03), (.085, .03, .07), 'gap', 'head', .004)
    e((0, .505, .034), (.094, .03, .086), 'pale', 'jaw', .012); e((0, .53, .04), (.076, .022, .078), 'gap', 'jaw', .006, cut=True)
    e((.05, .636, .1), (.0335, .0305, .035), 'gap', 'head', .004, mir=True, cut=True); e((.05, .636, .083), (.033, .03, .026), 'gap', 'head', .002, mir=True); e((.047, .639, .108), (.0062, .0062, .005), 'glint', 'head', .001, mir=True)
    for i in range(11):
        a = -1.25 + i * .25; x, z = math.sin(a) * .08, .036 + math.cos(a) * .084; L = .021 + .013 * (i in (2, 8)); w = .0092
        m.cap(H(x, .572, z), H(x * .99, .572 - L, z + .001), w * K, .0052 * K if L < .03 else .001, 'chrome', 'head', .002); m.cap(H(x * .95, .513, z * .97), H(x * .96, .513 + .02 + .006 * (i % 2), z * .97), w * K * .95, .005 * K, 'chrome', 'jaw', .002)
    m.blood = [(0, 1.78, .17, .1), (.6, .15, .04, .18), (-.6, .15, .04, .18)]
    return m, dict(voxel=.0062, tris=15000, tex=2048, tau=.014, ao=1.)

def varm():
    """First-person right arm of the purple monster. Same bones as arm()."""
    m = Model('varm'); violet_mats(m); B = m.bone; B('uarm', (0, 0, -.66)); B('larm', (0, 0, -.33), 'uarm'); B('hand', (0, 0, 0), 'larm')
    B('f1a', (.024, .002, .055), 'hand'); B('f1b', (.031, 0, .112), 'f1a'); B('f2a', (-.026, .002, .053), 'hand'); B('f2b', (-.035, 0, .108), 'f2a'); B('ta', (.034, -.006, .014), 'hand'); B('tb', (.075, -.012, .05), 'ta')
    m.cap((0, 0, -.74), (0, 0, -.36), .013, .013, 'chrome', 'uarm', .004)
    for i in range(7): m.tor((0, 0, -.71 + i * .052), .046, .0055, 'chrome', 'uarm', .001, rot=(90 + 14 * (i % 2 * 2 - 1), 0, 0))
    m.ell((0, 0, -.33), (.034, .034, .034), 'joint', 'larm', .003); m.cap((-.04, 0, -.33), (.04, 0, -.33), .022, .022, 'chrome', 'larm', .003)
    for x in (-.017, .017): m.cap((x, 0, -.32), (x * .8, 0, -.01), .0085, .0085, 'chrome', 'larm', .002)
    m.chain([(0, .002, -.25), (0, .004, -.17), (0, .002, -.07)], [.056, .058, .044], 'vfur', 'larm', .012)
    m.ell((0, 0, -.3), (.044, .044, .05), 'gap', 'larm', .005, cut=True); m.ell((.03, .03, -.29), (.03, .03, .06), 'gap', 'larm', .005, cut=True)
    m.ell((0, 0, -.012), (.029, .026, .026), 'joint', 'hand', .003); m.ell((0, 0, .03), (.04, .02, .036), 'chrome', 'hand', .008)
    def f(n, P, w):
        c = [n + 'a', n + 'b', n + 'b', n + 'b']
        for i, (p, q) in enumerate(zip(P, P[1:])): r = w * (1 - .13 * i); m.cap(p, tuple(p[k] + (q[k] - p[k]) * .86 for k in range(3)), r, r * .8 if i < len(P) - 2 else .0009, 'chrome', c[min(i, 3)], .002); m.ell(p, (r * 1.13,) * 3, 'joint', c[min(i, 3)], .001)
    f('f1', [(.024, .002, .058), (.031, .004, .112), (.036, 0, .162), (.038, -.012, .206), (.036, -.034, .245)], .0125); f('f2', [(-.026, .002, .056), (-.035, .004, .108), (-.04, 0, .158), (-.042, -.012, .202), (-.04, -.034, .24)], .0125); f('t', [(.036, -.006, .016), (.075, -.012, .05), (.094, -.02, .086), (.098, -.04, .118)], .0115)
    m.blood = [(0, 0, .19, .08)]
    return m, dict(voxel=.0024, tris=6000, tex=1024, tau=.004, ao=.3)

if __name__ == '__main__':
    for n in sys.argv[1:]: m, o = globals()[n](); m.build(**o)
