// The window glass between the two rooms and the hall. Go through it, or throw a hand through it, and it breaks where you hit it:
// the crack runs out from that spot, every piece flies the way you were going, lands flat on the floor, and later a new pane is in the frame.
// Everybody's game breaks it by itself from the hands and heads it already sees, so nothing has to be sent.
import { THREE, V3, snd, rand } from './engine.js';
const FLOOR = .015, BACK = 16, p1 = V3(), p2 = V3();
const VS = `attribute vec3 aC; attribute vec4 aS; attribute vec3 aE; uniform float uT, uFloor; uniform vec2 uHit; uniform vec3 uDir; varying vec3 vE; varying float vF, vG, vR; varying vec2 vP;
  vec3 turn(vec3 p, vec3 a, float w) { return p * cos(w) + cross(a, p) * sin(w) + a * dot(a, p) * (1. - cos(w)); }
  void main() {
    vec3 q = position - aC, n = vec3(0., 0., 1.), P = position; vP = position.xy; vE = aE; vR = fract(aS.x * 7.3 + aS.z);
    if (uT >= 0.) {
      float d = distance(aC.xy, uHit), t = max(0., uT - d * .05 - aS.x * .05 - aS.w * (.7 + 2.6 * aS.y)), k = exp(-d * .85); // aS.w: a tooth that stays in the frame a while
      vec3 v = uDir * (.22 + .95 * k) * (.55 + .9 * aS.z) + vec3((aC.xy - uHit) * 1.9 * k, 0.) + (aS.xyz - .5) * vec3(1.5, 1.3, 1.7); v.y += .9 * k;
      float tl = (v.y + sqrt(v.y * v.y + 19.6 * max(.01, aC.y - uFloor))) / 9.8, a = min(t, tl), s = max(0., t - tl);
      vec3 ax = normalize(aS.zxy - .5 + vec3(.01)); float w = a * (4. + 13. * aS.x), fl = smoothstep(tl - .07, tl + .03, t), y = aS.y * 6.28;
      vec3 r = turn(q, ax, w), f = vec3(q.x * cos(y) - q.y * sin(y), .002 + aS.x * .006, q.x * sin(y) + q.y * cos(y));
      P = aC + v * a - vec3(0., 4.9 * a * a, 0.) + mix(r, f, fl); P.xz += v.xz * .16 * (1. - exp(-6. * s)); P.y = max(P.y, uFloor + .003); n = normalize(mix(turn(n, ax, w), vec3(0., 1., 0.), fl)); }
    vec4 m = modelViewMatrix * vec4(P, 1.); vec3 N = normalize(normalMatrix * n), E = normalize(-m.xyz); vF = 1. - abs(dot(N, E)); vG = pow(abs(dot(N, normalize(E + vec3(.25, .8, .35)))), 40.); gl_Position = projectionMatrix * m;
  }`, FS = `uniform float uT, uA; varying vec3 vE; varying float vF, vG, vR; varying vec2 vP;
  void main() {
    float e = min(min(vE.x, vE.y), vE.z), w = fwidth(e), br = step(0., uT), ln = br * (1. - smoothstep(w * .3, w * 1.25, e)), wide = br * smoothstep(.16, .0, e), s = vP.x * .55 + vP.y, st = (1. - br) * (smoothstep(.0, .06, sin(s * 2.3) - .82) * .5 + smoothstep(.0, .05, sin(s * 2.3 + .5) - .93) * .5);
    float glint = vG * br, crack = br * smoothstep(.12, .0, uT); vec3 c = mix(vec3(.66, .78, .80), vec3(.80, .93, .90), wide * .6); c = mix(c, vec3(1.), clamp(ln * .7 + glint + crack * .4, 0., 1.));
    gl_FragColor = vec4(c, uA * clamp(.085 + .03 * (1. - br) + .45 * vF * vF * vF + .15 * st + br * (.05 + .13 * vR) + wide * .08 + ln * (.10 + .30 * vR + .3 * crack) + .8 * glint, 0., .95));
  }`;
function shards(W, H, hx, hy, g = new THREE.BufferGeometry()) { // a pane broken from the spot (hx, hy): long cracks run out from it, rings cross them, small bits near the hit, big blades far off
  const P = [], C = [], S = [], E = [], w = W / 2, h = H / 2; hx = Math.max(-w + .04, Math.min(w - .04, hx)); hy = Math.max(-h + .04, Math.min(h - .04, hy));
  const add = (T, hid) => { const all = T.flat(), c = [0, 1].map(k => all.reduce((s, v) => s + v[k], 0) / all.length), rim = Math.min(w - Math.abs(c[0]), h - Math.abs(c[1])) < .13 && Math.random() < .5 ? rand(.5, 1) : 0, s = [Math.random(), Math.random(), Math.random(), rim]; for (const t of T) t.forEach((v, k) => { P.push(v[0], v[1], 0); C.push(c[0], c[1], 0); S.push(...s); const e = [0, 0, 0]; e[k] = 1; if (hid) e[0] = 1; E.push(...e); }); };
  const A = [[-w, -h], [w, -h], [w, h], [-w, h]].map(q => Math.atan2(q[1] - hy, q[0] - hx)); for (let i = 0; i < 22; i++) { const a = (i + rand(-.35, .35)) / 22 * 6.2832 - 3.1416; if (!A.some(b => Math.abs(b - a) < .09)) A.push(a); } A.sort((a, b) => a - b); const R = [0, .05, .12, .21, .34, .52, .76, 1.08, 1.5, 2.05, 2.8, 3.8, 5.2], n = A.length;
  const edge = a => { const c = Math.cos(a), s = Math.sin(a); return Math.min(c > 1e-6 ? (w - hx) / c : c < -1e-6 ? (-w - hx) / c : 99, s > 1e-6 ? (h - hy) / s : s < -1e-6 ? (-h - hy) / s : 99); }, pt = A.map(a => { const m = edge(a); return R.map((r, j) => { const k = j ? r * rand(.86, 1.14) : 0, q = k > m * .93 ? m : k, d = q < m && j > 1 ? rand(-.05, .05) : 0; return [hx + Math.cos(a + d) * q, hy + Math.sin(a + d) * q, q >= m]; }); });
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (let i = 0; i < n; i++) for (let j = 0; j < R.length - 1; j++) { const a = pt[i][j], b = pt[i][j + 1], c = pt[(i + 1) % n][j + 1], d = pt[(i + 1) % n][j]; if (a[2] && d[2]) break; const ab = !a[2], cd = !d[2];
    if (!j || !cd) add([[a, b, c]]); else if (!ab) add([[c, d, a]]); else if (Math.max(far(a, b), far(b, c)) > .34) { const t = rand(.3, .7), m = [a[0] * (1 - t) / 2 + b[0] * t / 2 + d[0] * (1 - t) / 2 + c[0] * t / 2, a[1] * (1 - t) / 2 + b[1] * t / 2 + d[1] * (1 - t) / 2 + c[1] * t / 2]; for (const [p, q] of [[a, b], [b, c], [c, d], [d, a]]) if (far(p, q) > .002) add([[m, p, q]]); } else if (Math.random() < .5) add([[b, c, a], [d, a, c]], true); else { add([[a, b, c]]); add([[a, c, d]]); } }
  for (let i = 0; i < 150; i++) { const q = rand(6.2832), d = Math.pow(Math.random(), 1.6) * 1.3, x = hx + Math.cos(q) * d, y = hy + Math.sin(q) * d, r = rand(.006, .022); if (Math.abs(x) > w || Math.abs(y) > h) continue; add([[0, 2.2, 4].map(k => [x + Math.cos(q + k) * r, y + Math.sin(q + k) * r * 1.6])]); } // and a spray of splinters
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 4)); g.setAttribute('aE', new THREE.Float32BufferAttribute(E, 3)); return g;
}
export class Glass {
  constructor(G, zone) {
    this.G = G; this.zone = zone; this.last = new Map(); this.panes = [];
    for (const s of [-1, 1]) for (const [z, w] of [[.45, 2.35], [8.05, 1.3]]) {
      const W = w * 2, H = 1.76, y = .82 + H / 2, u = { uT: { value: -1 }, uA: { value: 1 }, uFloor: { value: FLOOR - y }, uHit: { value: new THREE.Vector2() }, uDir: { value: V3() } }, m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: 2 });
      const whole = new THREE.Mesh(new THREE.PlaneGeometry(W, H), m), n = whole.geometry.attributes.position.count; whole.geometry.setAttribute('aC', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); whole.geometry.setAttribute('aS', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 4)); whole.geometry.setAttribute('aE', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
      const bits = new THREE.Mesh(new THREE.BufferGeometry(), m), o = new THREE.Group(); bits.visible = false; bits.frustumCulled = false; whole.renderOrder = bits.renderOrder = 3; o.add(whole, bits); o.position.set(s * 11.2, y, z); o.rotation.y = Math.PI / 2; zone.group.add(o); this.panes.push({ o, u, whole, bits, x: s * 11.2, y, z, w, h: H / 2, t: -1 });
    }
  }
  smash(p, at, v) { // at: where it was hit, v: how fast and which way
    p.t = 0; p.u.uT.value = 0; p.u.uA.value = 1; p.u.uHit.value.set(p.z - at.z, at.y - p.y); const x = Math.sign(v.x || 1) * Math.min(5.5, Math.max(2.2, Math.abs(v.x))); p.u.uDir.value.set(-v.z * .4, v.y * .25, x); p.bits.geometry.dispose(); p.bits.geometry = shards(p.w * 2, p.h * 2, p.u.uHit.value.x, p.u.uHit.value.y); p.whole.visible = false; p.bits.visible = true; p2.set(p.x, at.y, at.z); snd.play('smash', p2, { v: 1, jit: .08, rev: .4, ref: 3 });
  }
  through(p, k, q, r, dt, far) { // did this point (a head, a hand, a chest) meet the glass since the last frame?
    const L = this.last.get(k); if (!L) { this.last.set(k, q.clone()); return false; } const a = L.x - p.x, b = q.x - p.x, inY = Math.abs(q.y - p.y) < p.h + r * .6, inZ = Math.abs(q.z - p.z) < p.w + r * .3; if (!inY || !inZ || Math.abs(a - b) > 2.2) return false;
    p1.subVectors(q, L).divideScalar(Math.max(dt, .004)); return (a * b < 0 && Math.abs(a - b) > 1e-4) || Math.abs(b) < r && (far || Math.abs(p1.x) > 1.4 && b * p1.x < 0);
  }
  tick(dt) {
    const G = this.G, me = G.me; if (me.zoneN !== 'lobby') { this.last.clear(); return; } const pts = [];
    for (const a of G.all()) { if (a.zoneN !== 'lobby' || a.hidden || a.ghost || (a !== me && !a.alive)) continue; const id = a.id || 'me'; if (Math.abs(Math.abs(a.head.x) - 11.2) > 2.4) { for (const s of 'HLRB') this.last.delete(id + s); continue; } pts.push([id + 'H', a.head, .15, true], [id + 'B', V3(a.head.x, a.head.y - .4, a.head.z), .16, true]); for (const s of ['L', 'R']) { const h = !(a.rip?.o[s]) && G.handOf(a, s); if (h && h !== a.head) pts.push([id + s, h, .06, false]); } }
    for (const p of this.panes) {
      if (p.t < 0) { for (const [k, q, r, body] of pts) if (this.through(p, k, q, r, dt, body)) { const v = p1.clone(); this.smash(p, q, v); if (k.startsWith(me.id || 'me')) { me.buzz(true, .9, 90); me.buzz(false, .9, 90); } break; } }
      else { p.t += dt; p.u.uT.value = p.t; if (p.t < BACK) p.u.uA.value = Math.min(1, (BACK - p.t) * .7); else if (p.bits.visible) { p.bits.visible = false; p.u.uA.value = 0; } else if (!pts.some(([, q]) => Math.abs(q.x - p.x) < 1.1 && Math.abs(q.z - p.z) < p.w + .5)) { p.whole.visible = true; p.u.uT.value = -1; p.fade = (p.fade || 0) + dt * 1.4; p.u.uA.value = Math.min(1, p.fade); if (p.fade >= 1) { p.t = -1; p.fade = 0; } } }
    }
    for (const [k, q] of pts) { const L = this.last.get(k); L ? L.copy(q) : this.last.set(k, q.clone()); }
  }
}
