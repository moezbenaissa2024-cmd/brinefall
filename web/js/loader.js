// The loading screen: an ape in a diving collar, drawn out of text. Every character is one ray marched into a small 3D model.
const RAMP = ' .:-=+*csoxe#%B8@', len = Math.hypot, mn = Math.min, mx = Math.max;
const sm = (a, b, k) => { const h = mx(k - Math.abs(a - b), 0) / k; return mn(a, b) - h * h * k * .25; };
const el = (x, y, z, a, b, c) => { const k = len(x / a, y / b, z / c), q = len(x / a / a, y / b / b, z / c / c) || 1e-6; return k * (k - 1) / q; };
let blink = 0, jaw = 0, mat = 0;
function map(x, y, z) { // head about 1 unit tall, looking along +z
  const X = Math.abs(x); let d = el(x, y - .16, z + .05, .5, .56, .52); d = sm(d, el(x, y - .1, z - .3, .4, .2, .2), .16); d = sm(d, el(x, y + .24, z - .3, .33, .24, .3), .14); d = mx(d, -el(X - .17, y - .08, z - .52, .13, .11, .12)); d = sm(d, el(x, y + .5 + jaw * .1, z - .17, .29, .15, .27), .1); d = mx(d, -el(x, y + .37 + jaw * .06, z - .55, .24, .025 + jaw * .1, .3)); d = mx(d, -el(X - .07, y + .13, z - .58, .035, .03, .08)); d = sm(d, el(X - .5, y - .12, z + .02, .1, .16, .07), .05);
  let m = 0; const e = el(X - .17, y - .07, z - .44, .085, .085 * (1 - blink * .9), .08); if (e < d) { d = e; m = 1; }
  const f = len(len(x, z + .02) - .56, y + .74) - .1; if (f < d) { d = f; m = 2; } const c = len(x, y + .74, z - .6) - .13; if (c < d) { d = c; m = 3; } const s = el(x, y + 1.18, z + .12, .98, .42, .55); if (s < d) { d = s; m = 0; } mat = m; return d;
}
export class AsciiApe {
  constructor(cv, small) { this.cv = cv; this.x = cv.getContext('2d', { alpha: false }); this.p = 0; this.show = 0; this.label = 'WAKING THE STATION'; this.small = small; this.last = 0; this.seed = new Float32Array(9000).map(() => Math.random()); }
  draw(now) {
    if (now - this.last < 62) return false; this.last = now; const { cv, x: g, small } = this, W = cv.width, H = cv.height, t = now / 1000, fs = small ? 13 : Math.max(9, Math.min(17, H / 58)), cw = fs * .62, ch = fs * 1.02, C = Math.min(150, Math.floor(W / cw)), N = Math.floor(H / ch), S = N * ch * .5 / 1.32, ox = small || W < H ? W / 2 : W * .66, oy = H * .47; this.show += (this.p - this.show) * .12;
    g.fillStyle = '#020606'; g.fillRect(0, 0, W, H); g.font = `${fs}px "Share Tech Mono",ui-monospace,Menlo,Consolas,monospace`; g.textBaseline = 'top'; const ya = Math.sin(t * .55) * .62, ca = Math.cos(ya), sa = Math.sin(ya), pi = Math.sin(t * .37) * .12, cp = Math.cos(pi), sp = Math.sin(pi); blink = Math.sin(t * 1.3) > .985 ? 1 : 0; jaw = Math.max(0, Math.sin(t * .9)) ** 6 * 1.3; const rows = [[], [], [], []];
    const R = (x, y, z) => { const z1 = z * cp + y * sp, y1 = y * cp - z * sp; return map(x * ca - z1 * sa, y1, x * sa + z1 * ca); };
    const X0 = Math.floor((ox - S * 1.15) / cw), X1 = Math.ceil((ox + S * 1.15) / cw);
    for (let j = 0; j < N; j++) for (let i = mx(0, X0); i < mn(Math.ceil(W / cw), X1); i++) {
      const k = (i * 131 + j * 977) % 9000, sd = this.seed[k], px = (i * cw + cw / 2 - ox) / S, py = -(j * ch + ch / 2 - oy) / S - .12; if (sd > this.show * 1.08) { if (sd > .93 && (sd * 991 + t * 3 | 0) % 7 === 0) rows[0].push(i, j, '01/\\|<>'[(sd * 7919 + t * 9 | 0) % 7], .25); continue; }
      let z = 1.35, hit = 0; for (let q = 0; q < 26; q++) { const d = R(px, py, z); if (d < .012) { hit = 1; break; } z -= d * .92; if (z < -1) break; } if (!hit) continue; const m = mat, e = .02, d0 = R(px, py, z), nx = R(px + e, py, z) - d0, ny = R(px, py + e, z) - d0, nz = R(px, py, z + e) - d0, l = len(nx, ny, nz) || 1; let b = mx(0, (nx * -.45 + ny * .55 + nz * .7) / l) * .85 + mx(0, (nx * .9 + ny * -.1) / l) * .3 + .05; if (m === 1) b = 1; if (m === 3) b = .8 + .2 * Math.sin(t * 3); const furr = this.seed[(k * 7) % 9000]; b *= m === 0 ? .8 + furr * .3 : 1; rows[m].push(i, j, RAMP[mn(RAMP.length - 1, mx(1, b * RAMP.length | 0))], mn(1, .3 + b * .9));
    }
    const col = [[205, 226, 206], [255, 178, 70], [214, 150, 66], [255, 232, 178]]; rows.forEach((r, m) => { const [a, b, c] = col[m], bk = [[], [], [], []]; for (let i = 0; i < r.length; i += 4) bk[mn(3, r[i + 3] * 4 | 0)].push(i); bk.forEach((L, q) => { g.fillStyle = `rgba(${a},${b},${c},${(q + 1) / 4})`; for (const i of L) g.fillText(r[i + 2], r[i] * cw, r[i + 1] * ch); }); });
    if (small) { g.textAlign = 'center'; g.fillStyle = '#ffb246'; g.font = '700 34px "Share Tech Mono",monospace'; g.fillText(this.label, W / 2, H - 92); const n = 20, f = Math.round(this.p * n); g.fillStyle = '#cde2ce'; g.font = '24px "Share Tech Mono",monospace'; g.fillText('[' + '#'.repeat(f) + '.'.repeat(n - f) + ']', W / 2, H - 44); g.textAlign = 'left'; } return true;
  }
}
const cv = document.getElementById('ascii'); export const ape = cv && new AsciiApe(cv); let on = true;
if (cv) { const fit = () => { const k = Math.min(1.5, devicePixelRatio || 1); cv.width = innerWidth * k; cv.height = innerHeight * k; }; addEventListener('resize', fit); fit(); const go = n => { if (!on) return; ape.draw(n); requestAnimationFrame(go); }; requestAnimationFrame(go); }
export const stopApe = () => { on = false; cv?.classList.add('off'); setTimeout(() => cv?.remove(), 1400); };
