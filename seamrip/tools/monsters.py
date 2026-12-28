"""The sandbox's own monsters. They have no legs: a bust on two very long arms. Same bones as the purple one, plus wings for one of them."""
import sys, math, numpy as np
from scipy.spatial import cKDTree
from sdf import Model, hexc
from creatures import metals
def cracks(p, f, w, seed=1, sq=(1, 1, 1)):
    """0..1 along the edges of broken plates"""
    q = p * np.array(sq) * f; lo = np.floor(q.min(0)).astype(int) - 2; hi = np.ceil(q.max(0)).astype(int) + 2; r = np.random.default_rng(seed); g = np.stack(np.meshgrid(*[np.arange(a, b) for a, b in zip(lo, hi)], indexing='ij'), -1).reshape(-1, 3); g = g + r.random(g.shape)
    d, _ = cKDTree(g).query(q, k=2); return np.clip(1 - (d[:, 1] - d[:, 0]) / w, 0, 1)
def bones(m, sh=(.34, 1.56, 0), el=(.56, 1.06, -.03), wr=(.62, .5, .04), hd=(0, 1.7, 0), jw=(0, 1.86, .02)):
    B = m.bone; B('root', (0, 1.2, 0)); B('chest', (0, 1.32, 0), 'root'); B('head', hd, 'chest'); B('jaw', jw, 'head'); B('uarmL', sh, 'chest', True); B('larmL', el, 'uarmL', True); B('handL', wr, 'larmL', True)
def L(a, b, t): return tuple(a[k] + (b[k] - a[k]) * t for k in range(3))
def arm(m, mu, ml, r, sh=(.34, 1.56, 0), el=(.56, 1.06, -.03), wr=(.62, .5, .04), k=.03):
    """one smooth tapering limb. r = shoulder, middle, above the elbow, elbow, fattest part of the forearm, lower, wrist"""
    for (a, b, bone, mt, R) in ((sh, el, 'uarmL', mu, r[:4]), (el, wr, 'larmL', ml, r[3:])):
        n = 9; T = [i / n for i in range(n + 1)]; q = [float(np.interp(t, np.linspace(0, 1, len(R)), R)) for t in T]
        for _ in range(3): q = [q[0]] + [(q[i - 1] + 2 * q[i] + q[i + 1]) / 4 for i in range(1, n)] + [q[-1]]
        for i in range(n): m.cap(L(a, b, T[i]), L(a, b, T[i + 1]), q[i], q[i + 1], mt, bone, k if i == 0 else .003, True)
def claws(m, mat, tip, wr=(.62, .5, .04), r=.03, n=3, spread=.05, ln=.44, hook=.05):
    x, y, z = wr; m.ell((x, y - .05, z + .005), (r * 1.9, r * 1.7, r * 1.35), mat, 'handL', .025, mir=True)
    for i in range(n):
        o = (i - (n - 1) / 2) * spread; q = [(x + o * .7, y - .07, z), (x + o * 1.3, y - .07 - ln * .32, z + .035), (x + o * 1.25, y - .07 - ln * .64, z + .03), (x + o * .95, y - .07 - ln, z + .03 + hook)]
        m.chain(q[:3], [r, r * .86, r * .68], mat, 'handL', .012, True); m.cap(q[2], q[3], r * .66, .003, tip, 'handL', .006, True)
    q = [(x - .035, y - .04, z + .03), (x - .105, y - .13, z + .07), (x - .1, y - .23, z + .1)]; m.chain(q[:2], [r * .9, r * .7], mat, 'handL', .012, True); m.cap(q[1], q[2], r * .68, .003, tip, 'handL', .006, True)

def apehead(m, K, Y0, Z0, hide, pale, ears=(1, 1), brow=1):
    """the same head the players have, bigger. Returns the function that places things on it"""
    H = lambda x, y, z: (x * K, Y0 + (y - .475) * K, Z0 + z * K)
    def e(c, rr, mat, bone, k, **o): m.ell(H(*c), tuple(v * K for v in rr), mat, bone, k * K, **o)
    e((0, .62, -.012), (.14, .138, .13), hide, 'head', .03); e((0, .565, .0), (.126, .09, .112), hide, 'head', .05)
    for s, w in zip((1, -1), ears):
        if w: e((s * .156, .612, -.012), (.036, .054, .017), hide, 'head', .012, rot=(0, s * 24, -s * 5)); e((s * .163, .612, .002), (.022, .037, .012), pale, 'head', .004, rot=(0, s * 24, -s * 5))
    if brow: e((.046, .642, .074), (.066, .056, .046), pale, 'head', .02, mir=True)
    e((0, .562, .062), (.1, .055, .078), pale, 'head', .03); return H, e

def big(m, k, c):
    """grow everything that hangs on the head round the point c"""
    H = {m.bi['head'], m.bi['jaw']}
    for q in m.P:
        if q[12] not in H: continue
        for i in range(3): q[1 + i] = c[i] + (q[1 + i] - c[i]) * k
        if q[0] == 0:
            for i in range(3): q[4 + i] = c[i] + (q[4 + i] - c[i]) * k
        q[7] *= k; q[8] *= k; q[9] *= k
        if q[0] in (1, 3): q[13:16] = [v * k for v in q[13:16]]
    m.B = [(b[0], tuple(c[i] + (b[1][i] - c[i]) * k for i in range(3)), *b[2:]) if b[0] in ('head', 'jaw') else b for b in m.B]

def tatter():
    """TATTER: a cracked porcelain mask on a black rib cage, with torn paper wings."""
    m = Model('tatter'); m.mat('ink', '#030304', '#0f0f13', 5, .0016, 26, 9, .5); m.mat('paper', '#f0f2f4', '#ffffff', 5, .003, 26, 7, .75); m.mat('mask', '#eef0f2', '#ffffff', 5, .0012, 18, 6, .4); m.mat('rib', '#e6e9ec', '#ffffff', 5, .003, 26, 8, .5); m.mat('eye', '#7a8088', '#a6adb4', 0, 0, 1, 6, .3); m.mat('hole', '#000000', '#050506', 0, 0, 1, 5, .9)
    sh, el, wr = (.4, 1.56, .0), (.56, 1.1, -.03), (.72, .5, .06); bones(m, sh=sh, el=el, wr=wr, hd=(0, 1.62, .02), jw=(0, 1.72, .06)); m.bone('wingL', (.26, 1.62, -.1), 'chest', True)
    # hanging spine, ribs that open like broken fingers
    m.chain([(0, 1.62, -.05), (0, 1.4, -.03), (0, 1.16, -.04), (0, .98, -.03)], [.07, .062, .05, .036], 'ink', 'chest', .02); m.chain([(0, 1.0, -.03), (.012, .9, -.02), (0, .76, -.03)], [.04, .03, .004], 'ink', 'root', .01)
    for i in range(7): y = 1.2 - i * .055; m.box((.004 * (i % 2 * 2 - 1), y, .004), (.062 - i * .005, .019, .046), .008, 'rib' if i % 2 else 'ink', 'root' if y < 1.1 else 'chest', .003, rot=(0, 9 * (i % 3 - 1), 7 * (i % 2 * 2 - 1)))
    m.ell((0, 1.6, -.02), (.4, .09, .12), 'ink', 'chest', .05); m.ell((.3, 1.55, .02), (.17, .17, .13), 'ink', 'chest', .05, mir=True); m.ell((.32, 1.52, .115), (.075, .12, .05), 'paper', 'chest', .008, rot=(0, 20, 24), mir=True); m.chain([(.4, 1.62, .02), (.3, 1.5, .16), (.22, 1.38, .12)], [.034, .026, .006], 'ink', 'chest', .014, True)
    for i in range(6):
        y = 1.44 - i * .066; r = (.19, .22, .23, .21, .17, .12)[i]; m.chain([(.02, y + .02, -.09), (r * .75, y + .03, -.06), (r, y - .01, .035), (r * .76, y - .05, .125), (.05, y - .02, .16)], [.02, .03, .036, .034, .015], 'rib', 'chest', .004, True)
        m.cap((r * .72, y - .055, .13), (r * .5, y - .11, .15), .014, .002, 'rib', 'chest', .004, True)
    m.chain([(0, 1.48, .13), (0, 1.32, .15), (0, 1.14, .11)], [.044, .036, .014], 'ink', 'chest', .012)
    # arms: a big black shoulder, bare bone, then long splintered planks
    m.ell((.41, 1.54, 0), (.125, .15, .115), 'ink', 'uarmL', .04, mir=True); m.ell((.44, 1.5, .1), (.05, .085, .035), 'paper', 'uarmL', .006, rot=(0, 20, 16), mir=True); m.chain([(.42, 1.44, 0), (.47, 1.28, -.02), (.56, 1.1, -.03)], [.06, .038, .046], 'rib', 'uarmL', .01, True); m.chain([(.42, 1.4, .05), (.47, 1.25, .02), (.52, 1.16, 0)], [.034, .018, .004], 'ink', 'uarmL', .01, True)
    m.ell(el, (.085, .075, .075), 'ink', 'larmL', .02, mir=True); m.tor((.572, 1.05, -.025), .06, .018, 'ink', 'larmL', .008, rot=(0, 0, 16), mir=True)
    m.box((.64, .8, .012), (.078, .29, .05), .02, 'paper', 'larmL', .012, rot=(-8, 0, 15), mir=True); m.box((.61, .86, .055), (.045, .24, .022), .008, 'paper', 'larmL', .006, rot=(-8, 12, 12), mir=True); m.box((.7, .74, .03), (.034, .2, .03), .008, 'paper', 'larmL', .006, rot=(-8, -10, 19), mir=True)
    for a, b in (((.55, 1.0, .02), (.5, .88, .03)), ((.76, .72, .04), (.82, .58, .05)), ((.6, .7, .05), (.57, .54, .07)), ((.7, .95, .0), (.72, 1.08, .01)), ((.63, 1.05, .03), (.62, 1.16, .05))): m.cap(a, b, .026, .002, 'paper', 'larmL', .008, True)
    m.ell((.72, .52, .06), (.075, .066, .066), 'ink', 'handL', .02, mir=True); claws(m, 'ink', 'ink', (.725, .5, .06), .042, 3, .072, .45, .06)
    # wings: broad ragged sheets of short feathers, thick over the shoulder and running out to splinters
    A = [(.24, 1.66, -.1), (.52, 1.84, -.17), (.84, 1.86, -.22), (1.14, 1.72, -.25), (1.36, 1.5, -.27)]; m.chain(A, [.06, .06, .05, .034, .008], 'paper', 'wingL', .02, True); r = np.random.default_rng(4)
    for lay, (n, ln, w, dz) in enumerate(((17, .52, .064, .0), (15, .4, .07, .022), (13, .27, .068, .042))):
        for i in range(n):
            u = i / (n - 1); t = u * 3.999; j = int(t); p = L(A[j], A[j + 1], t - j); a = -.28 + 1.3 * u ** 1.4 + r.uniform(-.09, .09); l = ln * (.75 + .45 * math.sin(3.14 * min(1, .3 + .75 * u))) * r.uniform(.85, 1.18); dx, dy = math.sin(a), -math.cos(a); c = (p[0] + dx * l * .48, p[1] + dy * l * .48 + .03, p[2] + dz + r.uniform(-.008, .008))
            m.ell(c, (w * r.uniform(.85, 1.2), l * .55, .0125), 'paper', 'wingL', .01, rot=(r.uniform(-4, 4), r.uniform(-12, 12), math.degrees(a)), mir=True)
            for q in range(2 if lay < 2 else 1): f = (q - .5) * w; m.cap((c[0] + dx * l * .36 + f * dy, c[1] + dy * l * .36 - f * dx, c[2]), (c[0] + dx * l * r.uniform(.58, .74) + f * 1.5 * dy, c[1] + dy * l * r.uniform(.58, .72) - f * 1.5 * dx, c[2]), .021, .002, 'paper', 'wingL', .008, True)
    for i in range(9): u = i / 8; t = u * 3.6; j = int(t); p = L(A[j], A[j + 1], t - j); m.cap((p[0], p[1] + .02, p[2]), (p[0] + r.uniform(-.02, .09), p[1] + r.uniform(.08, .14), p[2] - .02), .028, .002, 'paper' if i % 3 else 'ink', 'wingL', .012, True)
    # head: a big flat-topped mask sunk between the shoulders, black behind it, black horns sweeping out of the temples
    m.chain([(0, 1.58, -.03), (0, 1.74, -.03)], [.12, .13], 'ink', 'head', .03); m.ell((0, 1.94, -.06), (.2, .25, .17), 'ink', 'head', .04)
    m.chain([(.12, 2.02, -.03), (.25, 2.16, -.03), (.36, 2.34, -.03), (.45, 2.58, -.02)], [.12, .1, .062, .003], 'ink', 'head', .04, True); m.chain([(.06, 2.14, -.02), (.11, 2.26, -.03), (.1, 2.38, -.02)], [.07, .045, .003], 'ink', 'head', .03, True); m.chain([(.18, 1.92, -.02), (.3, 1.84, -.02), (.36, 1.7, .02)], [.07, .045, .004], 'ink', 'head', .03, True)
    m.box((0, 1.985, .075), (.165, .155, .085), .06, 'mask', 'head', .02); m.ell((0, 1.84, .085), (.142, .16, .095), 'mask', 'head', .03); m.ell((.105, 1.86, .1), (.05, .06, .06), 'mask', 'head', .025, mir=True); m.ell((0, 1.92, .178), (.027, .075, .032), 'mask', 'head', .02); m.cap((-.11, 2.04, .13), (.11, 2.04, .13), .036, .036, 'mask', 'head', .025)
    m.ell((.075, 1.975, .185), (.052, .022, .036), 'hole', 'head', .006, rot=(0, 0, 11), mir=True, cut=True); m.ell((.072, 1.972, .155), (.04, .02, .02), 'eye', 'head', .003, mir=True); m.ell((.069, 1.972, .173), (.0095, .012, .005), 'hole', 'head', .001, mir=True)
    m.ell((0, 1.72, .085), (.1, .085, .09), 'mask', 'jaw', .015); m.chain([(-.1, 1.8, .15), (0, 1.775, .185), (.1, 1.8, .15)], [.011, .015, .011], 'hole', 'head', .004, cut=True)
    for i in range(9): x = -.08 + i * .02; m.box((x, 1.778 + x * x * 2.4, .168 - x * x * 3), (.0082, .017, .012), .004, 'mask', 'jaw' if i % 2 else 'head', .001)
    def paint(p, n, col, nm, ro, occ):
        w = (col[:, :3].mean(1) > .3); head = (p[:, 1] > 1.62) & (abs(p[:, 0]) < .26) & (p[:, 2] > 0); wing = (abs(p[:, 0]) > .2) & (p[:, 2] < -.05) & (p[:, 1] > .9)
        blot = np.sin(p[:, 0] * 13 + 2 * np.sin(p[:, 1] * 9)) * np.sin(p[:, 1] * 17 + 1.7 * np.sin(p[:, 0] * 11)) # scratches come in patches
        k = np.where(head, np.maximum(cracks(p, 12, .075, 3), cracks(p, 30, .07, 11) * np.clip(1.6 - abs(p[:, 1] - 1.76) * 12, 0, 1)), cracks(p, 9, .06, 5, (1, .5, 1))); s1 = np.maximum(cracks(p, 26, .13, 7, (1, .3, .6)) * np.clip(blot * 3 + .4, 0, 1), cracks(p, 48, .12, 13, (1, .3, .6)) * np.clip(-blot * 4 - .6, 0, 1)); k = np.maximum(k, np.where(head, s1 * .55, s1)); k = np.where(wing, np.maximum(s1, cracks(p, 7, .03, 9, (1.4, .5, .4)) * .8), k); k = np.maximum(k, np.clip((.34 - occ) * 6, 0, .9)); k = (k * w)[:, None]
        col[:, :3] = col[:, :3] * (1 - k) + .006 * k
    big(m, 1.27, (0, 1.66, .02)); m.paint = paint; return m, dict(voxel=.0068, tris=23000, tex=2048, tau=.012, ao=.8)

def krampus():
    """KRAMPUS, the old folk devil: red hide, bull horns tangled in fairy lights, and a mouth that hangs open to the chest."""
    m = Model('krampus'); m.mat('hide', '#3a0806', '#b8321a', 5, .0016, 16, 7, .6); m.mat('dark', '#1c0605', '#4a120c', 5, .002, 18, 7, .5); m.mat('horn', '#8a3a38', '#e09a96', 5, .0016, 22, 7, .45); m.mat('hole', '#010101', '#060303', 0, 0, 1, 5, .9); m.mat('tooth', '#8a6a48', '#ecd6b0', 5, .001, 30, 9, .35); m.mat('claw', '#050404', '#2a1210', 5, .001, 26, 9, .3); m.mat('wire', '#060807', '#141a16', 0, 0, 1, 9, .5); m.mat('glint', '#ffffff', '#ffffff', 0, 0, 1, 5, .1, emis=1); m.mat('lamp1', '#ffd24a', '#ffe27a', 0, 0, 1, 5, .1, emis=1); m.mat('lamp2', '#4a7dff', '#7aa2ff', 0, 0, 1, 5, .1, emis=1); m.mat('lamp3', '#ff3a2a', '#ff6a4a', 0, 0, 1, 5, .1, emis=1)
    sh, el, wr = (.35, 1.5, 0), (.5, .98, -.03), (.62, .46, .06); bones(m, sh, el, wr, (0, 1.6, 0), (0, 1.98, .04))
    # broad shoulders that run straight into the arms, a flat chest and a narrow waist that simply stops
    m.ell((0, 1.5, -.01), (.36, .145, .15), 'hide', 'chest', .07); m.ell((.14, 1.42, .06), (.16, .12, .095), 'hide', 'chest', .05, mir=True); m.chain([(0, 1.4, 0), (0, 1.27, 0), (0, 1.16, 0)], [.21, .165, .13], 'hide', 'chest', .07); m.ell((0, 1.3, .1), (.1, .12, .05), 'hide', 'chest', .04); m.cap((0, 1.14, 0), (0, 1.0, 0), .125, .11, 'hide', 'root', .03); m.tor((0, 1.09, 0), .118, .013, 'horn', 'root', .008); m.ell((0, .96, 0), (.1, .06, .095), 'hide', 'root', .02)
    m.ell((.35, 1.5, 0), (.135, .14, .13), 'hide', 'uarmL', .06, mir=True); arm(m, 'hide', 'hide', (.12, .12, .1, .078, .1, .085, .06), sh, el, wr, .05)
    x, y, z = wr; m.ell((x, y - .05, z), (.07, .09, .05), 'hide', 'handL', .03, mir=True) # two long fingers and a thumb, black at the tips
    for o, ln in ((-.026, .43), (.034, .39)): q = [(x + o, y - .07, z), (x + o * 1.5, y - .07 - ln * .4, z + .03), (x + o * 1.6, y - .07 - ln * .7, z + .035), (x + o * 1.3, y - .07 - ln, z + .07)]; m.chain(q[:3], [.044, .035, .025], 'hide', 'handL', .012, True); m.cap(q[2], q[3], .0245, .002, 'claw', 'handL', .004, True)
    q = [(x - .04, y - .04, z + .02), (x - .115, y - .14, z + .07), (x - .12, y - .25, z + .11)]; m.chain(q[:2], [.036, .027], 'hide', 'handL', .012, True); m.cap(q[1], q[2], .0265, .002, 'claw', 'handL', .004, True)
    # a wide skull, sockets like fists, and the jaw hanging in one long V
    m.chain([(0, 1.5, -.03), (0, 1.8, -.04)], [.13, .12], 'hide', 'head', .05); m.ell((0, 2.13, -.03), (.225, .2, .19), 'hide', 'head', .06); m.cap((-.13, 2.17, .02), (.13, 2.17, .02), .1, .1, 'hide', 'head', .06)
    m.ell((.098, 2.145, .165), (.085, .075, .09), 'hole', 'head', .016, rot=(0, 0, -16), mir=True, cut=True); m.ell((.098, 2.145, .105), (.076, .066, .035), 'hole', 'head', .003, mir=True); m.ell((.088, 2.115, .143), (.0135, .0135, .009), 'glint', 'head', .001, mir=True)
    m.chain([(-.17, 2.03, .09), (-.09, 2.045, .15), (0, 2.04, .168), (.09, 2.045, .15), (.17, 2.03, .09)], [.03, .034, .035, .034, .03], 'hide', 'head', .025) # the lip over the mouth
    m.chain([(.165, 2.01, .08), (.145, 1.93, .11), (.108, 1.82, .13), (.05, 1.71, .14), (0, 1.68, .14)], [.036, .036, .036, .038, .042], 'hide', 'jaw', .02, True); m.chain([(.14, 1.98, -.02), (.11, 1.83, .02), (.04, 1.7, .06)], [.09, .085, .07], 'hide', 'jaw', .03, True)
    m.ell((0, 1.89, .05), (.115, .15, .06), 'hole', 'jaw', .01); m.ell((0, 1.97, .06), (.12, .05, .06), 'hole', 'head', .01); m.ell((0, 1.89, .15), (.098, .13, .07), 'hole', 'jaw', .012, cut=True)
    for i in range(9): x = -.108 + i * .027; h = .034 + .022 * ((i * 7) % 3 == 0); m.cap((x, 2.012, .165 - x * x * 2.8), (x * .95, 2.012 - h - .016, .172 - x * x * 2.8), .0135, .0012, 'tooth', 'head', .002)
    for i in range(9): t = i / 8.; x = .118 * (1 - t) + .014 * t; y = 1.94 - .205 * t; h = .024 + .018 * (i % 2); m.cap((x, y, .13 + .022 * t), (x * .55, y + h, .155 + .014 * t), .013, .0012, 'tooth', 'jaw', .002, True); m.cap((x * .78, y - .01, .085), (x * .42, y + h * .6, .11), .01, .001, 'tooth', 'jaw', .002, True)
    # horns: long, straight out sideways, then curling up
    m.chain([(.17, 2.21, -.03), (.32, 2.19, -.04), (.45, 2.215, -.04), (.54, 2.29, -.03), (.56, 2.39, -.015), (.53, 2.49, .0)], [.056, .042, .034, .026, .016, .002], 'horn', 'head', .025, True); m.chain([(.2, 2.1, -.06), (.245, 1.98, -.05), (.23, 1.84, -.03)], [.03, .026, .005], 'horn', 'head', .02, True)
    pts = [(-.55, 2.37, .01), (-.36, 2.3, .06), (-.18, 2.38, .08), (.02, 2.345, .1), (.2, 2.37, .08), (.38, 2.29, .06), (.55, 2.38, .01)]; m.chain(pts, [.0052] * 7, 'wire', 'head', .001); m.chain([(p[0] * .97, p[1] + .045 * (1 if i % 2 else -1), p[2] - .08) for i, p in enumerate(pts)], [.005] * 7, 'wire', 'head', .001)
    for i, (x, y, z) in enumerate(((-.45, 2.33, .05), (-.27, 2.345, .085), (-.08, 2.365, .105), (.11, 2.36, .105), (.29, 2.33, .085), (.47, 2.34, .04))): m.ell((x, y, z), (.017, .023, .017), ('lamp2', 'lamp3', 'lamp1')[i % 3], 'head', .001)
    big(m, 1.12, (0, 1.6, 0)); return m, dict(voxel=.0068, tris=18000, tex=2048, tau=.02, ao=1.)

def cyclops():
    """ONE-EYE: a mint green ape with raw meat where its eyes were, cuts down its chest, spikes through its arms and a huge mouth for a right hand."""
    m = Model('cyclops'); m.mat('hide', '#86d4b0', '#a8eccb', 7, .0012, 80, 22, .9); m.mat('pale', '#d8d2dc', '#fbf8fc', 7, .001, 80, 22, .92); m.mat('raw', '#3a0204', '#a01218', 4, .006, 22, 9, .16); m.mat('hole', '#030001', '#120203', 4, .002, 30, 9, .3); m.mat('eye', '#ff2010', '#ff5a3a', 0, 0, 1, 5, .1, emis=1); m.mat('tooth', '#c8b498', '#fffaf0', 5, .001, 30, 9, .3); m.mat('nail', '#c8bcae', '#fffaf2', 5, .001, 26, 9, .35)
    sh, el, wr = (.31, 1.5, 0), (.52, 1.0, -.03), (.64, .5, .05); bones(m, sh, el, wr, (0, 1.62, 0), (0, 1.87, .04))
    m.ell((0, 1.47, 0), (.3, .19, .17), 'hide', 'chest', .08); m.chain([(0, 1.4, 0), (0, 1.22, 0), (0, 1.06, 0)], [.21, .185, .15], 'hide', 'chest', .07); m.ell((0, 1.0, 0), (.13, .08, .12), 'hide', 'root', .04)
    m.ell((.075, 1.47, .11), (.125, .1, .07), 'pale', 'chest', .03, mir=True); m.chain([(0, 1.4, .1), (0, 1.25, .09), (0, 1.12, .07)], [.12, .11, .085], 'pale', 'chest', .03)
    for i, (y, x, w) in enumerate(((1.4, .07, .1), (1.34, -.06, .09), (1.27, .05, .1), (1.21, -.05, .08), (1.14, .03, .08), (1.5, -.1, .06))): m.chain([(x - w, y + .02, .15), (x, y, .24), (x + w, y + .012, .15)], [.004, .017, .004], 'raw', 'chest', .004, cut=True); m.chain([(x - w * .8, y + .016, .13), (x, y, .175), (x + w * .8, y + .01, .13)], [.004, .012, .004], 'raw', 'chest', .002)
    m.ell((.31, 1.5, 0), (.115, .125, .115), 'hide', 'uarmL', .06, mir=True); arm(m, 'hide', 'hide', (.105, .1, .085, .08, .115, .1, .07), sh, el, wr, .05); claws(m, 'hide', 'nail', wr, .052, 2, .08, .44, .03)
    for t, a in ((.16, .4), (.36, 2.7), (.58, .3), (.8, 2.9)): p = L(el, wr, t); d = (math.cos(a) * .26, .07, .08); m.ell((p[0] + d[0] * .4, p[1] + .01, p[2] + d[2] * .4), (.045, .034, .04), 'raw', 'larmL', .012, mir=True); m.cap((p[0] + d[0] * .3, p[1], p[2] + d[2] * .3), (p[0] + d[0], p[1] + d[1], p[2] + d[2]), .034, .0015, 'nail', 'larmL', .004, True)
    c = (-.68, .4, .14); m.ell(c, (.285, .31, .16), 'raw', 'handR', .03); m.ell((c[0], c[1], c[2] + .1), (.24, .265, .17), 'hole', 'handR', .01, cut=True); m.ell((c[0], c[1], c[2] - .02), (.235, .26, .05), 'hole', 'handR', .004)
    for ring, (n, R, r0, r1, ln, zz) in enumerate(((14, 1., .245, .15, .024, .11), (11, 1., .18, .1, .018, .05))):
        for i in range(n): a = i * 6.2832 / n + ring * .3; x, y = math.cos(a), math.sin(a); m.cap((c[0] + x * r0, c[1] + y * r0 * 1.14, c[2] + zz), (c[0] + x * r1, c[1] + y * r1 * 1.14, c[2] + zz + .035), ln, .001, 'tooth', 'handR', .003)
    K = 1.62; H, e = apehead(m, K, 1.72, .0, 'hide', 'pale'); m.chain([(0, 1.55, -.02), (0, 1.74, -.02)], [.13, .12], 'hide', 'head', .05)
    e((0, .665, .075), (.112, .062, .062), 'raw', 'head', .014); e((0, .72, .05), (.09, .04, .06), 'raw', 'head', .014); e((0, .65, .13), (.05, .024, .02), 'hole', 'head', .006, cut=True); e((0, .65, .112), (.028, .02, .016), 'eye', 'head', .002); e((0, .65, .128), (.006, .016, .004), 'hole', 'head', .001)
    for q in ([(.075, .64, .115), (.078, .61, .118)], [(-.06, .635, .122), (-.062, .61, .124)]): m.chain([H(*v) for v in q], [.011, .009, .002][:len(q)], 'raw', 'head', .006)
    e((.014, .598, .14), (.0055, .0075, .008), 'hole', 'head', .002, mir=True, cut=True); e((0, .548, .122), (.066, .05, .06), 'raw', 'head', .012); e((0, .548, .135), (.055, .046, .055), 'hole', 'head', .008, cut=True); e((0, .545, .08), (.056, .046, .03), 'hole', 'head', .004); e((0, .497, .062), (.086, .024, .072), 'pale', 'jaw', .02); e((0, .53, .1), (.047, .026, .05), 'hole', 'jaw', .006, cut=True)
    for i in range(7): x = -.039 + i * .013; z = .131 - x * x * 7; h = .036 if i in (1, 5) else .02; m.cap(H(x, .585, z), H(x, .585 - h, z + .003), .0068 * K, .001, 'tooth', 'head', .002); m.cap(H(x, .508, z - .004), H(x, .508 + (.018 if i % 2 else .026), z), .0066 * K, .001, 'tooth', 'jaw', .002)
    m.blood = [(0, 1.98, .2, .07), (-.68, .3, .2, .2)]
    return m, dict(voxel=.007, tris=18000, tex=2048, tau=.02, ao=1.)

def rot():
    """ROT: what is left of an ape after a long time. One white eye, one hole, grey skin on a face that slid, arms like paddles."""
    m = Model('rot'); m.mat('hide', '#3a100e', '#6e2620', 7, .0022, 70, 14, .92); m.mat('bare', '#6a4a4a', '#b89a9a', 3, .0025, 26, 8, .75); m.mat('raw', '#2a0203', '#7a1014', 4, .006, 24, 9, .2); m.mat('hole', '#010000', '#080102', 0, 0, 1, 5, .9); m.mat('bone', '#8a7a60', '#e4d8bc', 5, .0016, 26, 9, .45); m.mat('eye', '#ffffff', '#ffffff', 0, 0, 1, 5, .1, emis=1)
    sh, el, wr = (.33, 1.44, .02), (.6, 1.0, -.03), (.72, .46, .06); bones(m, sh, el, wr, (0, 1.55, .03), (0, 1.75, .1))
    m.ell((0, 1.4, -.02), (.31, .22, .2), 'hide', 'chest', .08); m.chain([(0, 1.3, 0), (0, 1.12, .0), (0, .98, 0)], [.22, .2, .13], 'hide', 'chest', .07); m.ell((0, .95, 0), (.12, .06, .11), 'hide', 'root', .04); m.ell((0, 1.28, .13), (.14, .2, .08), 'bare', 'chest', .02); m.ell((-.06, 1.2, .2), (.07, .08, .06), 'raw', 'chest', .012, cut=True); m.ell((-.06, 1.2, .145), (.065, .075, .035), 'raw', 'chest', .006)
    for i in range(3): m.chain([(-.12, 1.25 - i * .045, .15), (-.06, 1.24 - i * .045, .19), (.0, 1.245 - i * .045, .19)], [.011, .012, .009], 'bone', 'chest', .003)
    m.ell((.33, 1.45, .01), (.135, .14, .13), 'hide', 'uarmL', .06, mir=True); arm(m, 'hide', 'hide', (.12, .12, .11, .1, .125, .13, .1), sh, el, wr, .05); m.ell((.64, .8, .12), (.03, .1, .03), 'raw', 'larmL', .008, rot=(0, 0, 12), mir=True, cut=True)
    x, y, z = wr # a flat paddle of a hand that ends in points
    m.ell((x, y - .03, z), (.105, .1, .07), 'hide', 'handL', .04, mir=True)
    for o, ln in ((-.052, .4), (.045, .42)): m.chain([(x + o * .8, y - .06, z), (x + o * 1.15, y - .06 - ln * .5, z + .025), (x + o, y - .06 - ln, z + .05)], [.062, .05, .006], 'hide', 'handL', .02, True)
    m.chain([(x - .07, y - .02, z + .03), (x - .15, y - .11, z + .07), (x - .16, y - .22, z + .1)], [.048, .038, .006], 'hide', 'handL', .02, True)
    K = 1.72; H, e = apehead(m, K, 1.6, .06, 'hide', 'bare', (1, 1), 1); m.chain([(0, 1.42, -.04), (0, 1.66, .03)], [.14, .13], 'hide', 'head', .05); e((0, .57, .07), (.095, .06, .075), 'bare', 'head', .03)
    e((.05, .64, .118), (.034, .034, .036), 'hole', 'head', .005, cut=True); e((-.05, .64, .118), (.031, .031, .034), 'hole', 'head', .005, cut=True); e((.05, .64, .09), (.033, .033, .02), 'hole', 'head', .002); e((-.05, .64, .09), (.03, .03, .02), 'hole', 'head', .002); e((-.05, .64, .102), (.0215, .0215, .016), 'eye', 'head', .001)
    e((.09, .6, .1), (.03, .05, .03), 'raw', 'head', .012); e((.013, .585, .145), (.0065, .009, .009), 'hole', 'head', .003, mir=True, cut=True); m.chain([H(-.055, .545, .125), H(-.01, .532, .145), H(.05, .55, .13), H(.075, .575, .11)], [.009, .014, .014, .006], 'hole', 'head', .004, cut=True); e((0, .5, .055), (.078, .024, .066), 'bare', 'jaw', .02)
    for i in range(6): x = -.042 + i * .017; m.box(H(x, .537, .13 - x * x * 3), (.0062 * K, .009 * K, .006 * K), .004, 'bone', 'head' if i % 2 else 'jaw', .001)
    for a, b in (((-.03, .73, .06), (.01, .675, .118)), ((.05, .725, .055), (.075, .68, .1)), ((-.1, .66, .07), (-.08, .6, .11))): m.cap(H(*a), H(*b), .012, .005, 'raw', 'head', .004, cut=True)
    m.blood = [(.1, 1.8, .22, .1), (-.06, 1.15, .2, .13), (.66, .8, .12, .1)]
    return m, dict(voxel=.007, tris=16000, tex=2048, tau=.02, ao=1.)

def mimic():
    """THE MIMIC: it looks like one more present under the tree."""
    m = Model('mimic'); m.mat('wrap', '#6a0c12', '#c4202a', 5, .0016, 16, 6, .45); m.mat('band', '#8a6410', '#f0c040', 5, .0014, 30, 9, .3); m.mat('gum', '#3a0306', '#a01a24', 4, .007, 22, 8, .14); m.mat('hole', '#030001', '#120204', 0, 0, 1, 5, .7); m.mat('tooth', '#a8906a', '#fbf2d8', 5, .001, 30, 9, .28); m.mat('tongue', '#7a1420', '#e04858', 4, .004, 34, 9, .14); m.mat('eye', '#ffd000', '#fff080', 0, 0, 1, 5, .1, emis=1); m.mat('skin', '#1a1216', '#5a3a44', 3, .005, 18, 7, .5); m.mat('nail', '#0a0606', '#3a2428', 5, .001, 26, 9, .35)
    sh, el, wr = (.36, 1.42, -.02), (.6, 1.04, -.06), (.66, .5, .05); bones(m, sh, el, wr, (0, 1.72, -.24), (0, 1.66, -.2))
    slab = lambda c, h, mat, bone, r=.03: m.box(c, h, r, mat, bone, .008)
    slab((0, 1.36, 0), (.3, .27, .25), 'wrap', 'chest'); slab((0, 1.36, 0), (.05, .278, .258), 'band', 'chest', .012); m.ell((0, 1.62, .0), (.25, .14, .2), 'hole', 'chest', .012, cut=True); m.ell((0, 1.5, 0), (.22, .05, .17), 'gum', 'chest', .01)
    slab((0, 1.86, .02), (.325, .075, .275), 'wrap', 'head', .03); slab((0, 1.86, .02), (.055, .084, .284), 'band', 'head', .012); m.ell((0, 1.775, .02), (.25, .055, .2), 'gum', 'head', .01, cut=True); m.ell((0, 1.81, .02), (.22, .03, .17), 'gum', 'head', .006)
    for s in (-1, 1): m.ell((s * .1, 1.985, .02), (.1, .055, .05), 'band', 'head', .012, rot=(0, 0, s * 24)); m.ell((s * .1, 1.985, .02), (.055, .024, .07), 'band', 'head', .006, rot=(0, 0, s * 24), cut=True); m.chain([(s * .03, 1.95, .06), (s * .1, 1.945, .17), (s * .13, 1.95, .27)], [.022, .02, .012], 'band', 'head', .008)
    m.ell((0, 1.965, .02), (.042, .04, .045), 'band', 'head', .01)
    for i in range(11): # rows of teeth round three sides of the lid and the box
        x = -.265 + i * .053; h = .1 + .05 * ((i * 5) % 3 == 0); m.cap((x, 1.795, .235), (x * .97, 1.795 - h, .245), .021, .0015, 'tooth', 'head', .004); m.cap((x + .024, 1.6, .205), (x + .02, 1.6 + h * .8, .222), .019, .0015, 'tooth', 'chest', .004)
    for i in range(6): z = -.13 + i * .062; m.cap((.268, 1.795, z), (.27, 1.69, z), .02, .0015, 'tooth', 'head', .004, True); m.cap((.255, 1.6, z + .03), (.262, 1.68, z + .03), .018, .0015, 'tooth', 'chest', .004, True)
    m.chain([(0, 1.56, -.05), (.02, 1.63, .12), (-.02, 1.6, .28), (.03, 1.45, .37), (.0, 1.28, .38), (.06, 1.14, .42)], [.075, .078, .07, .06, .045, .012], 'tongue', 'jaw', .02); m.ell((.1, 1.7, .14), (.045, .045, .045), 'eye', 'jaw', .003, mir=True); m.ell((.1, 1.7, .182), (.012, .03, .008), 'hole', 'jaw', .001, mir=True); m.chain([(.05, 1.58, -.02), (.1, 1.68, .1)], [.03, .026], 'gum', 'jaw', .012, True)
    m.chain([(0, 1.1, 0), (.05, .98, .02), (-.02, .86, .0)], [.12, .05, .006], 'gum', 'root', .03); m.ell((.32, 1.42, -.02), (.085, .1, .09), 'gum', 'uarmL', .02, mir=True); arm(m, 'skin', 'skin', (.07, .068, .055, .055, .066, .056, .045), sh, el, wr, .03); claws(m, 'skin', 'nail', wr, .034, 3, .06, .48, .06)
    m.blood = [(0, 1.62, .24, .16), (.66, .15, .1, .15), (-.66, .15, .1, .15)]
    return m, dict(voxel=.0068, tris=17000, tex=2048, tau=.008, ao=1.)

def stone():
    """STONE: polished dark metal. A smooth round head with a black horn growing out of one eye, the other eye an empty hole, and black cables wound round the neck and shoulders."""
    m = Model('stone'); m.mat('rock', '#4c4e52', '#9a9da2', 1, .0012, 9, 5, .22); m.mat('slab', '#6a5647', '#c0a488', 1, .0012, 8, 5, .2); m.mat('cable', '#070706', '#26241e', 1, .0012, 7, 5, .14); m.mat('hole', '#040302', '#1a100a', 0, 0, 1, 5, .6)
    sh, el, wr = (.32, 1.44, 0), (.5, .98, -.03), (.6, .48, .04); bones(m, sh, el, wr, (0, 1.56, 0), (0, 1.74, .03))
    m.ell((0, 1.4, 0), (.25, .2, .18), 'slab', 'chest', .07); m.chain([(0, 1.36, .01), (0, 1.16, .01), (0, 1.02, 0)], [.215, .185, .13], 'slab', 'chest', .06); m.ell((0, .98, 0), (.11, .07, .1), 'slab', 'root', .04)
    m.ell((.09, 1.33, .185), (.05, .045, .014), 'slab', 'chest', .02); m.chain([(-.012, 1.46, .19), (-.012, 1.28, .22), (-.02, 1.16, .196)], [.005, .007, .005], 'hole', 'chest', .006, cut=True); m.chain([(.06, 1.33, .212), (.09, 1.36, .206), (.125, 1.34, .194), (.125, 1.29, .194), (.08, 1.27, .21), (.05, 1.29, .214), (.045, 1.2, .205), (.08, 1.155, .19)], [.006] * 8, 'hole', 'chest', .005, cut=True)
    m.ell((.31, 1.45, 0), (.135, .14, .135), 'rock', 'uarmL', .06, mir=True); arm(m, 'rock', 'rock', (.15, .15, .122, .1, .134, .115, .072), sh, el, wr, .05); claws(m, 'rock', 'rock', wr, .054, 3, .085, .27, .02)
    m.chain([(0, 1.5, 0), (0, 1.68, .01)], [.12, .12], 'rock', 'head', .05); m.ell((0, 1.9, .0), (.235, .255, .23), 'rock', 'head', .05); m.ell((0, 1.84, .15), (.12, .085, .09), 'slab', 'head', .05); m.ell((0, 1.74, .1), (.1, .06, .1), 'rock', 'jaw', .05)
    for x in (-.038, .038): m.ell((x, 1.868, .235), (.013, .011, .02), 'hole', 'head', .004, cut=True)
    m.chain([(.02, 1.905, .232), (.09, 1.88, .222), (.118, 1.82, .2), (.105, 1.755, .185), (.07, 1.72, .165)], [.005, .008, .009, .008, .005], 'hole', 'head', .004, cut=True)
    m.ell((-.1, 1.955, .17), (.05, .066, .06), 'hole', 'head', .02, cut=True); m.ell((-.1, 1.955, .13), (.046, .06, .03), 'hole', 'head', .006); m.ell((.095, 1.94, .175), (.052, .044, .06), 'hole', 'head', .02, cut=True); m.ell((.095, 1.94, .14), (.048, .04, .03), 'hole', 'head', .006)
    m.cap((-.135, 1.915, .165), (-.07, 1.995, .18), .007, .005, 'slab', 'head', .003); m.cap((-.118, 1.91, .17), (-.095, 2.0, .175), .006, .005, 'slab', 'head', .003)
    m.chain([(.095, 1.94, .15), (.1, 1.95, .235), (.1, 2.04, .262), (.085, 2.12, .225), (.06, 2.165, .16)], [.042, .042, .038, .034, .03], 'cable', 'head', .03)
    n = 13; R = [(.205 * np.sin(t), 1.6 + .028 * np.cos(t * 2 + .6), .175 * np.cos(t) + .012) for t in np.linspace(0, 6.283, n)]; m.chain(R, [.058] * n, 'cable', 'chest', .035)
    for q in (1, -1): m.chain([(q * .17, 1.6, .08), (q * .32, 1.58, .1), (q * .43, 1.46, .07), (q * .42, 1.31, .1), (q * .31, 1.21, .16), (q * .19, 1.185, .19)], [.05, .05, .047, .046, .044, .034], 'cable', 'chest', .035)
    def paint(p, n, col, nm, ro, occ): # soot in the creases, bright scratches, dried blood on the forearms
        u = np.sin(p[:, 0] * 9 + 2.3 * np.sin(p[:, 1] * 7 + p[:, 2] * 6)) * np.sin(p[:, 1] * 11 + 1.9 * np.sin(p[:, 0] * 8)); k = (np.clip((u - .35) * 2.4, 0, 1) * .5)[:, None]; col[:, :3] *= 1 - k
        g = (np.clip((np.sin(p[:, 0] * 31 + 4 * np.sin(p[:, 1] * 23)) * np.sin(p[:, 1] * 37 + 3 * np.sin(p[:, 0] * 19 + p[:, 2] * 11)) - .7) * 5, 0, 1) * .16)[:, None]; col[:, :3] = col[:, :3] * (1 - g) + np.array([.66, .6, .5]) * g
        b = (np.clip((np.sin(p[:, 1] * 13 + 2 * np.sin(p[:, 0] * 17)) - .1) * 2, 0, 1) * np.clip((.86 - p[:, 1]) * 5, 0, 1) * (p[:, 1] > .5) * .8)[:, None]; col[:, :3] = col[:, :3] * (1 - b) + np.array([.09, .006, .006]) * b
    m.paint = paint; return m, dict(voxel=.0066, tris=17000, tex=2048, tau=.018, ao=1.)

def kaiju():
    """KAIJU: a harbour monster shrunk to fit indoors. A heavy round head, eyes sunk in dark wet sockets, small sharp teeth."""
    m = Model('kaiju'); m.mat('scale', '#123c1a', '#286e34', 3, .0022, 34, 9, .75); m.mat('dark', '#1c0604', '#4a140e', 4, .004, 20, 8, .3); m.mat('eye', '#5a1408', '#a83a18', 0, 0, 1, 5, .1); m.mat('hole', '#0a0201', '#2a0805', 4, .003, 24, 8, .25); m.mat('tooth', '#a89868', '#f4e8c4', 5, .001, 30, 9, .3); m.mat('claw', '#0a0a0a', '#3a3630', 5, .001, 26, 9, .3)
    sh, el, wr = (.36, 1.46, 0), (.56, .98, -.04), (.66, .48, .05); bones(m, sh, el, wr, (0, 1.6, .02), (0, 1.86, .06))
    m.ell((0, 1.42, -.03), (.32, .22, .21), 'scale', 'chest', .08); m.chain([(0, 1.34, .0), (0, 1.14, .0), (0, .98, 0)], [.23, .2, .14], 'scale', 'chest', .07); m.ell((0, .95, 0), (.12, .07, .11), 'scale', 'root', .04)
    m.ell((.36, 1.47, 0), (.14, .145, .135), 'scale', 'uarmL', .06, mir=True); arm(m, 'scale', 'scale', (.12, .115, .095, .085, .115, .1, .07), sh, el, wr, .05); claws(m, 'scale', 'claw', wr, .046, 3, .074, .45, .05)
    m.chain([(0, 1.46, -.05), (0, 1.66, -.02), (0, 1.86, .02)], [.18, .155, .15], 'scale', 'head', .06); m.ell((0, 2.03, .0), (.19, .2, .21), 'scale', 'head', .06); m.chain([(0, 1.99, .12), (0, 1.95, .27), (0, 1.925, .34)], [.14, .1, .072], 'scale', 'head', .05); m.ell((0, 1.99, .355), (.055, .038, .045), 'scale', 'head', .025); m.ell((.024, 2.0, .392), (.0115, .009, .014), 'hole', 'head', .004, mir=True, cut=True)
    m.ell((.135, 2.05, .165), (.06, .056, .06), 'dark', 'head', .02, mir=True, cut=True); m.ell((.115, 2.05, .145), (.05, .046, .045), 'dark', 'head', .006, mir=True); m.ell((.15, 2.05, .172), (.016, .016, .014), 'eye', 'head', .001, mir=True); m.chain([(.06, 2.13, .17), (.14, 2.13, .14), (.19, 2.08, .08)], [.028, .034, .024], 'scale', 'head', .02, True)
    m.chain([(0, 1.82, .08), (0, 1.8, .22), (0, 1.81, .32)], [.12, .088, .058], 'scale', 'jaw', .03); m.chain([(0, 1.88, .12), (0, 1.865, .37)], [.088, .05], 'hole', 'jaw', .006, cut=True); m.chain([(0, 1.885, .08), (0, 1.87, .33)], [.08, .042], 'hole', 'head', .006, cut=True); m.ell((0, 1.85, .12), (.075, .05, .1), 'dark', 'jaw', .006)
    for i in range(7): z = .15 + i * .035; x = .108 - i * .0085; m.cap((x, 1.898, z), (x * .97, 1.86 - .012 * (i % 2), z + .006), .0115, .001, 'tooth', 'head', .002, True); m.cap((x * .88, 1.835, z + .016), (x * .88, 1.872, z + .02), .0105, .001, 'tooth', 'jaw', .002, True)
    for i, (y, z, s) in enumerate(((2.2, -.1, .07), (2.06, -.19, .09), (1.86, -.17, .12), (1.64, -.21, .15), (1.42, -.23, .15), (1.22, -.19, .11))): m.cap((0, y, z), (0, y + s * .45, z - s), .034, .002, 'scale', 'head' if y > 1.8 else 'chest', .02)
    def paint(p, n, col, nm, ro, occ): # old blood dried into the scales in patches
        q = np.sin(p[:, 0] * 5 + 2.1 * np.sin(p[:, 1] * 6 + p[:, 2] * 4)) * np.sin(p[:, 1] * 6.5 + 2.6 * np.sin(p[:, 2] * 5 + p[:, 0] * 7)) + .12 * np.sin(p[:, 0] * 41 + 3 * np.sin(p[:, 1] * 23)) + .1 * np.sin(p[:, 1] * 67 + p[:, 2] * 51); k = (np.clip((q - .52) * 6, 0, 1) * (col[:, 1] > col[:, 0] * 1.2) * .8)[:, None]; col[:, :3] = col[:, :3] * (1 - k) + np.array([.03, .008, .005]) * k
    big(m, 1.24, (0, 1.72, 0)); m.paint = paint; return m, dict(voxel=.007, tris=17000, tex=2048, tau=.018, ao=1.)

# ---- first person arms: what you see when you are one of them. Same bones as arm()
LOOK = dict(tatter=('paper', 'ink', 'ink', .05, .03), krampus=('hide', 'hide', 'claw', .058, .032), cyclops=('hide', 'hide', 'nail', .078, .042), rot=('hide', 'hide', 'nail', .09, .046), mimic=('skin', 'skin', 'nail', .05, .033), stone=('rock', 'rock', 'rock', .074, .038), kaiju=('scale', 'scale', 'claw', .064, .034), nutcracker=('coat', 'skin', 'skin', .064, .032), stilts=('bone', 'bone', 'bone', .03, .021))
def fp(n):
    import creatures
    a = (globals().get(n) or getattr(creatures, n))()[0]; m = Model('arm_' + n); m.M = a.M; m.mi = a.mi; sl, hd, tip, w, f = LOOK[n]; B = m.bone; B('uarm', (0, 0, -.66)); B('larm', (0, 0, -.33), 'uarm'); B('hand', (0, 0, 0), 'larm')
    B('f1a', (.03, .002, .055), 'hand'); B('f1b', (.038, 0, .115), 'f1a'); B('f2a', (-.03, .002, .053), 'hand'); B('f2b', (-.038, 0, .112), 'f2a'); B('ta', (.045, -.006, .014), 'hand'); B('tb', (.09, -.012, .05), 'ta')
    m.chain([(0, 0, -.76), (0, 0, -.55), (0, 0, -.33)], [w, w * 1.05, w * .85], sl, 'uarm', .02); m.chain([(0, 0, -.33), (0, .003, -.2), (0, .002, -.05)], [w * .85, w * 1.12, w * .72], sl, 'larm', .02)
    if n == 'tatter': m.ell((0, 0, -.33), (.045,) * 3, 'ink', 'larm', .01); [m.cap((s * .03, 0, z), (s * .085, .01, z - .1), .014, .002, 'paper', 'larm', .006) for s in (-1, 1) for z in (-.08, -.2, -.45)]
    if n == 'stone': [m.ell((s * .035, .02, z), (.06, .055, .07), 'slab', 'larm' if z > -.33 else 'uarm', .008, rot=(z * 90, s * 30, 20)) for s in (-1, 1) for z in (-.12, -.25, -.5)]; m.ell((0, .06, -.2), (.03, .012, .07), 'moss', 'larm', .01)
    if n == 'cyclops': [(m.ell((s * .06, .02, z), (.03, .025, .03), 'raw', 'larm', .01), m.cap((s * .05, .02, z), (s * .15, .05, z + .03), .02, .0012, 'nail', 'larm', .004)) for s, z in ((1, -.12), (-1, -.17), (1, -.27))]
    if n == 'nutcracker': m.tor((0, 0, -.05), .05, .016, 'gold', 'larm', .004, rot=(90, 0, 0))
    if n == 'stilts': [m.tor((0, 0, -.72 + i * .055), .03, .01, 'steel' if i % 4 == 3 else 'bone', 'uarm' if i < 7 else 'larm', .002, rot=(90, 0, 0)) for i in range(12)]
    m.ell((0, 0, .02), (f * 1.75, f * .95, f * 1.5), hd, 'hand', .02)
    def finger(b, P, w):
        for i, (p, q) in enumerate(zip(P, P[1:])): m.cap(p, q, w * (1 - .12 * i), w * (.88 - .12 * i) if i < len(P) - 2 else .0015, hd if i < len(P) - 2 else tip, b + ('a' if i == 0 else 'b'), .008)
    for s, b in ((1, 'f1'), (-1, 'f2')): finger(b, [(s * .03, .002, .05), (s * .038, .004, .115), (s * .043, 0, .175), (s * .04, -.03, .25)], f * .72)
    finger('t', [(.045, -.006, .012), (.09, -.012, .05), (.11, -.02, .09), (.11, -.045, .13)], f * .66)
    m.blood = [(0, 0, .19, .08)]; return m, dict(voxel=.0028, tris=5000, tex=1024, tau=.004, ao=.4)

if __name__ == '__main__':
    for n in sys.argv[1:]: m, o = fp(n[4:]) if n.startswith('arm_') else globals()[n](); m.build(**o)
