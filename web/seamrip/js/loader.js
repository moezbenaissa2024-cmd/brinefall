// The loading screen: an ape's head printed in thin wavy rows of tiny letters, turning in front of a wall of dim green code.
const WORD = 'SEAMRIP', { min, max, abs, sin, cos, sqrt, hypot, PI } = Math;
export class TextApe {
  constructor(cv) { this.cv = cv; this.g = cv.getContext('2d', { alpha: false }); this.p = 0; this.shown = 0; this.last = 0; this.on = true; }
  size() { // everything is measured against one square, as wide as the screen's short side
    const W = this.W = this.cv.width, H = this.H = this.cv.height; this.S = min(W, H * .92) * .4; this.cx = W / 2; this.cy = min(H * .47, H / 2); if (H < W) this.cy = H * .43; const r = this.r = this.S / 27.5; this.cw = r * .37;
    const c = this.bg = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = '#010302'; g.fillRect(0, 0, W, H); g.font = `700 ${r * .72}px "Courier New",Consolas,monospace`; for (let y = 0; y < H + r; y += r * .8) for (let x = 0; x < W; x += r * .62) this.code(g, x, y, Math.random() ** 2.4 * .62 + .13);
    const v = g.createRadialGradient(this.cx, this.cy, this.S * .92, this.cx, this.cy, this.S * 1.38); v.addColorStop(0, '#000'); v.addColorStop(1, 'rgba(0,0,0,0)'); this.v = v; g.fillStyle = v; g.fillRect(0, 0, W, H);
  }
  code(g, x, y, a) { g.fillStyle = `rgba(74,176,100,${a})`; g.fillText('01<>/\\|=+*:;[]{}'[Math.random() * 16 | 0], x, y); }
  draw(now) {
    if (now - this.last < 60) return; this.last = now; if (this.W !== this.cv.width || this.H !== this.cv.height) this.size(); const { g, S, cx, cy, r, cw } = this, t = now / 1000; this.shown += (this.p - this.shown) * .1;
    g.drawImage(this.bg, 0, 0); g.font = `700 ${r * .72}px "Courier New",Consolas,monospace`; for (let i = 0; i < 70; i++) { const x = (Math.random() * this.W / (r * .62) | 0) * r * .62, y = (Math.random() * this.H / (r * .8) | 0) * r * .8; if (hypot(x - cx, y - cy) > S * 1.25) this.code(g, x, y, .8); }
    const a = sin(t * .7) * .5, ca = cos(a), sa = sin(a), bins = Array.from({ length: 12 }, () => []), rows = 45, cols = Math.ceil(2.3 * S / cw); g.font = `700 ${r * .61}px "Courier New",Consolas,monospace`;
    for (let j = 0; j < rows; j++) { if (j / rows > this.shown * 1.03) break; const y = .81 - j / (rows - 1) * 1.62;
      for (let i = 0; i < cols; i++) { const x = (i / cols - .5) * 2.3; let z = -9, n = 0, p = 0;
        const put = (X, Y, Z, A, B, C, q) => { const wx = X * ca + Z * sa, wz = Z * ca - X * sa, w = sqrt(A * A * ca * ca + C * C * sa * sa), u = (x - wx) / w, v = (y - Y) / B, k = u * u + v * v; if (k < 1) { const d = sqrt(1 - k), D = wz + d * sqrt(C * C * ca * ca + A * A * sa * sa); if (D > z) { z = D; n = d; p = q; } } };
        put(0, .11, 0, .69, .70, .62, 0); put(0, -.24, .0, .76, .54, .58, 0); put(0, -.4, .04, .62, .41, .58, 0); put(-.74, .03, -.02, .27, .35, .16, 2); put(.74, .03, -.02, .27, .35, .16, 2); if (z < -8) continue;
        // turn the point back into the head's own space to see whether it lies on the pale face
        const hx = x * ca - z * sa, hz = x * sa + z * ca; let pale = p === 2 ? (abs(hx) > .72 && hz > -.06 ? 1 : 0) : 0; if (p === 0 && hz > .05) { const top = .2 - .05 * max(0, 1 - abs(hx) / .16), wide = y > -.25 ? .55 : .55 - (-.25 - y) * .22; if (y < top && y > -.72 && abs(hx) < wide - max(0, y - top + .09) * .9) pale = 1; }
        bins[pale * 6 + min(5, (n * .7 + .3 * n * n) * 6 | 0)].push(i, j); } }
    bins.forEach((L, k) => { const f = k > 5, b = .5 + (k % 6) * .1; g.fillStyle = f ? `rgba(226,230,222,${b})` : `rgba(140,106,158,${b})`; for (let q = 0; q < L.length; q += 2) { const i = L[q], j = L[q + 1]; g.fillText(WORD[(i + j * 3) % 7], cx - S * 1.15 + i * cw, cy - S * .81 + j * S * 1.62 / (rows - 1) + sin(i * cw / S * 9 + j * .22 + t * 1.6) * r * .16 + r * .3); } });
  }
  loop() { const f = n => { if (!this.on) return; this.draw(n); requestAnimationFrame(f); }; requestAnimationFrame(f); }
  stop() { this.on = false; this.cv.classList.add('off'); setTimeout(() => this.cv.remove(), 1200); }
}
const cv = document.getElementById('ascii'), fit = () => { const k = min(2, devicePixelRatio || 1); cv.width = innerWidth * k; cv.height = innerHeight * k; };
fit(); addEventListener('resize', fit); export const textApe = new TextApe(cv); textApe.loop();
