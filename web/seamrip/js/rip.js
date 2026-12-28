// Pulling your own hands and head off. Every client draws this from one small state per ape: {L,R,H}: 0 on, 1 held, 2 thrown away; by: which hand has the head.
import { THREE, V3, rand, snd, charMat } from './engine.js';
const UP = V3(0, 1, 0), t1 = V3(), t2 = V3(), qa = new THREE.Quaternion(), PIECE = { L: 11, R: 12, H: 7 };
export const whole = () => ({ L: 0, R: 0, H: 0, by: 'R' });
export const holderOf = (o, k) => k === 'L' ? (o.R ? null : 'R') : k === 'R' ? (o.L ? null : 'L') : !o[o.by] ? o.by : !o.R ? 'R' : !o.L ? 'L' : null;
export function settle(o) { let c = false; for (const k of ['L', 'R', 'H']) if (o[k] === 1 && !holderOf(o, k)) { o[k] = 2; c = true; } return c; }
export const pack = o => [o.L, o.R, o.H, o.by === 'L' ? 1 : 0];
function stump(gore, uni, size) { const [g, d] = gore.pieces[4], m = new THREE.Mesh(g, charMat(d)), u = m.material.userData.u; for (const k of ['uPA', 'uPC', 'uPD']) u[k] = uni[k]; m.scale.setScalar(size); return m; }
export function stumpOn(rig, bone, at, dir, size, gore) { const m = stump(gore, rig.u, size); m.position.copy(at); m.quaternion.setFromUnitVectors(UP, dir); rig.b[bone].add(m); return m; }
// wet strands between the body and the part: they sag, thin out as they stretch, and snap past a metre
const NS = 9, SG = 12, SR = 5, wet = new THREE.MeshStandardMaterial({ color: 0x4a0407, roughness: .16, emissive: 0x1c0002 });
class Strands {
  constructor(scene) { const g = this.geo = new THREE.BufferGeometry(), I = []; this.pos = new THREE.BufferAttribute(new Float32Array(NS * (SG + 1) * SR * 3), 3); g.setAttribute('position', this.pos); for (let s = 0; s < NS; s++) for (let i = 0; i < SG; i++) for (let k = 0; k < SR; k++) { const o = s * (SG + 1) * SR, a = o + i * SR + k, b = o + i * SR + (k + 1) % SR; I.push(a, b, a + SR, b, b + SR, a + SR); } g.setIndex(I); this.m = new THREE.Mesh(g, wet); this.m.frustumCulled = false; scene.add(this.m); this.r = Array.from({ length: NS }, (_, i) => [i * 2.4, rand(.35, 1), rand(.6, 1.5), rand(.55, 1.05), rand(6.28)]); }
  draw(a, b, w, t) { const L = a.distanceTo(b), P = V3(), D = V3(), X = V3(), Y = V3(), Q = V3(); let any = false; for (let s = 0; s < NS; s++) { const [an, rr, sg, mx, ph] = this.r[s], live = L < mx; any ||= live; for (let i = 0; i <= SG; i++) { const u = i / SG, f = 4 * u * (1 - u), sp = w * rr * (1 - .55 * f); P.lerpVectors(a, b, u); P.x += Math.cos(an) * sp; P.z += Math.sin(an) * sp; P.y -= f * sg * Math.max(.05, .3 - L * .3) + Math.sin(t * 3 + ph) * .008 * f; P.x += Math.sin(t * 2.3 + ph) * .012 * f; const r = live ? (.0035 + .011 * Math.pow(Math.abs(2 * u - 1), 1.7)) * (1.25 - L * .6) * (.7 + rr * .5) : 0; D.subVectors(b, a).normalize(); X.set(D.z + .01, .02, -D.x).normalize(); Y.crossVectors(D, X); for (let k = 0; k < SR; k++) { const c = k / SR * 6.2832; Q.copy(P).addScaledVector(X, Math.cos(c) * r).addScaledVector(Y, Math.sin(c) * r); this.pos.setXYZ((s * (SG + 1) + i) * SR + k, Q.x, Q.y, Q.z); } } } this.pos.needsUpdate = true; this.geo.computeVertexNormals(); this.m.visible = any; return any; }
  end() { this.m.removeFromParent(); this.geo.dispose(); }
}
const gone = m => { if (m) { m.removeFromParent(); m.material.dispose(); } };
export class Rip {
  constructor(v, me) { this.v = v; this.me = me; this.o = whole(); this.st = {}; this.held = {}; this.rel = {}; this.str = {}; this.drip = 0; }
  reset() { this.o = whole(); for (const k of ['L', 'R', 'H']) { gone(this.st[k]); gone(this.held[k]); this.st[k] = this.held[k] = null; this.str[k]?.end(); this.str[k] = null; } if (!this.me) for (const b of ['handL', 'handR', 'head']) this.v.rig.b[b].scale.setScalar(1); }
  // where the part joins the body, in world space
  socket(k, o = V3()) { const v = this.v; if (this.me) { if (k === 'H') return o.copy(v.head).setY(v.head.y - .16); const h = k === 'L' ? v.left : v.right; return o.copy(h.wrist || h.p); } v.root.updateMatrixWorld(true); return k === 'H' ? v.rig.b.head.getWorldPosition(o) : v.rig.b['hand' + k].getWorldPosition(o); }
  set(k, s, gore, zone, vel) {
    const o = this.o, was = o[k]; if (was === s) return; o[k] = s; const p = this.socket(k), v = this.v;
    if (!was) { if (this.me) gore.spray(p, k === 'H' ? 90 : 55, 3.2, V3(-Math.sin(v.vr ? v.rig.rotation.y : v.yaw), k === 'H' ? -.5 : .3, -Math.cos(v.vr ? v.rig.rotation.y : v.yaw))); else gore.spray(p, k === 'H' ? 110 : 60, k === 'H' ? 4.4 : 3.4, V3(0, .6, 0)); gore.mist(p); gore.splash(zone, p, [V3(0, -1, 0), V3(rand(-.6, .6), -1, rand(-.6, .6)), V3(rand(-1, 1), -.6, rand(-1, 1)), V3(rand(-1, 1), -.3, rand(-1, 1))], 4, .6, k === 'H' ? 1.7 : 1.1); snd.gore(p, k === 'H' ? 1 : .7); if (k === 'H') snd.play('skull', p, { v: .9 }); snd.yelp(this.me ? null : p); }
    if (s === 2) { const m = this.held[k], q = m ? m.position.clone() : p; gore.toss(PIECE[k], v.color, zone, q, vel || V3(rand(-1, 1), 1.6, rand(-1, 1))); snd.whoosh(q, .3); }
    if (!s) { snd.splat(p, .8); snd.play('skull', p, { v: .35, rate: 1.4 }); gore.spray(p, 8, 1.2); }
  }
  tick(dt, gore, zone, show) {
    const o = this.o, v = this.v; for (const k of ['L', 'R', 'H']) {
      const off = !!o[k]; if (!this.me && v.rig) { const b = v.rig.b[k === 'H' ? 'head' : 'hand' + k]; if (off) b.scale.setScalar(.001); else if (b.scale.x < .5) b.scale.setScalar(1); }
      if (off && !this.st[k]) { if (!this.me) { const r = v.rig.rest, s = k === 'L' ? 1 : -1; this.st[k] = k === 'H' ? stumpOn(v.rig, 'chest', t1.copy(r.head).sub(r.chest), UP, 1, gore) : stumpOn(v.rig, 'larm' + k, t1.copy(r['hand' + k]).sub(r['larm' + k]).add(t2.set(-.012 * s, 0, 0)), V3(s, 0, 0), .52, gore); } else if (k !== 'H') { const h = k === 'L' ? v.left : v.right; this.st[k] = stumpOn(h.arms.ape[h.s], 'larm', V3(0, 0, .318), V3(0, 0, 1), .46, gore); } }
      if (!off && this.st[k]) { gone(this.st[k]); this.st[k] = null; }
      const has = o[k] === 1 && show; let m = this.held[k]; if (has && !m) { m = this.held[k] = gore.piece(PIECE[k], v.color, zone, this.socket(k)); if (k === 'H') { const s = stump(gore, m.material.userData.u, 1); s.position.y = -.12; s.rotation.x = Math.PI; m.add(s); } gore.scene.add(m); } if (!has && this.str[k]) { this.str[k].end(); this.str[k] = null; } if (!has && m) { m.traverse(c => c !== m && c.material.dispose()); gone(m); this.held[k] = null; m = null; }
      if (m) { const w = holderOf(o, k), up = k === 'H' ? .15 : .1; if (this.me && w) { const h = w === 'L' ? v.left : v.right; if (v.vr) { m.quaternion.copy(h.q); if (this.rel[k]) m.quaternion.multiply(this.rel[k]); m.position.set(0, up, -.03).applyQuaternion(qa.copy(h.q)).add(h.p); } else { m.quaternion.setFromAxisAngle(UP, v.yaw + (k === 'H' ? Math.sin(performance.now() / 700) * .25 : 0)); if (k !== 'H') m.quaternion.multiply(qa.setFromAxisAngle(t1.set(0, 0, 1), k === 'L' ? 1.57 : -1.57)); m.position.copy(h.p); m.position.y += up; } } else if (w) { v.rig.b['hand' + w].getWorldPosition(m.position); m.position.y += up + (k === 'H' ? .08 : .03); m.quaternion.setFromAxisAngle(UP, v.yaw); if (k !== 'H') m.quaternion.multiply(qa.setFromAxisAngle(t1.set(0, 0, 1), k === 'L' ? 1.57 : -1.57)); }
        const S = this.str[k] ??= new Strands(gore.scene), a = this.socket(k, V3()), b = V3(0, k === 'H' ? -.12 : 0, 0).applyQuaternion(m.quaternion).add(m.position); if (this.me && k === 'H') a.y -= .06; S.draw(a, b, k === 'H' ? .06 : .028, performance.now() / 1000); }
    }
    if (show && (o.L || o.R || o.H) && (this.drip -= dt) < 0) { this.drip = .11; for (const k of ['L', 'R', 'H']) if (o[k]) { if (!(this.me && k === 'H')) gore.spray(this.socket(k, t2), k === 'H' ? 3 : 1, k === 'H' ? 1.5 : .7, k === 'H' ? UP : undefined); if (this.held[k] && Math.random() < .5) gore.spray(t2.copy(this.held[k].position).setY(this.held[k].position.y - .14), 1, .3); } }
  }
}
