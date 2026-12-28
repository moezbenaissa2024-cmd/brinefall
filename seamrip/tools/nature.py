"""Two more tileable surfaces, for the forest: bare dirt with dead leaves, and old bark."""
import re, os
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'textures.py')).read(); exec(src[:src.index('# big grey floor tiles')].replace('RandomState(9)', 'RandomState(21)'), globals())
n1 = noise(3, 60, 1.3); n2 = noise(40, 400, .6); c = mix(H('#3b2f29'), H('#6b574a'), np.clip(.5 + n1 * .2 + n2 * .1, 0, 1)); h = n1 * .12 + n2 * .06
def flecks(k, L, W, cols, d):
    global c, h
    for _ in range(k):
        x, y, a = rs.rand() * N, rs.rand() * N, rs.rand() * 6.28; l, w = L * rs.uniform(.6, 1.3), W * rs.uniform(.6, 1.3); R = int(l + 2); yy, xx = np.mgrid[-R:R + 1, -R:R + 1]; u = xx * np.cos(a) + yy * np.sin(a); v = -xx * np.sin(a) + yy * np.cos(a) + .1 * u * u / l
        t = 1 - np.abs(u) / l; m = (np.abs(v) < w * np.sqrt(np.clip(t, 0, 1)) * (1.2 - .5 * u / l)) & (t > 0); iy, ix = (yy + int(y)) % N, (xx + int(x)) % N; k_ = H(cols[rs.randint(len(cols))]) * rs.uniform(.7, 1.15); vein = (np.abs(v) < .8)[m]
        c[iy[m], ix[m]] = k_ * np.where(vein, .7, 1.)[:, None] * (.85 + .3 * t[m])[:, None]; h[iy[m], ix[m]] = h[iy[m], ix[m]] * .4 + d
flecks(900, 9, 1.4, ['#3a2c22', '#241a14', '#564536'], .1); flecks(520, 22, 9, ['#5c3f2a', '#6e4a30', '#4a3426', '#3a2a20', '#7a5a3c'], .22); flecks(260, 5, 4, ['#7c746a', '#5a544e'], .3)
save('dirt', c, h, 5)
r1 = noise(2, 260, 1.05, ax=1, ay=9); r2 = noise(6, 300, .9, ax=1, ay=5); rid = np.abs(r1 + .4 * r2); g = ss(.0, .75, rid); cr = noise(20, 300, .8, ax=4, ay=1); pl = ss(1.1, 1.6, cr) * .35
c = mix(H('#1a1513'), H('#6e625a'), np.clip(g * .8 + r2 * .07 - pl, 0, 1)); c = mix(c, H('#8a8278'), ss(1.2, 2.2, noise(3, 40, 1.4)) * .35); save('bark', c, g * .55 - pl * .4 + noise(80, 400, .4) * .03, 6)
