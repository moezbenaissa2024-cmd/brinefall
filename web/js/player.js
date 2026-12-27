// The local ape. VR: you move by pushing the world with your hands. Desktop/phone: a simple controller drives the same body.
import { THREE, V3, Rig, rand, clamp, damp, snd, ray, pushOut, moveSphere, probe, ears } from './engine.js';
const t1 = V3(), t2 = V3(), t3 = V3(), UP = V3(0, 1, 0), qa = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ');
const HR = .06, EYE = 1.16;
export class Player {
  constructor(scene, camera, renderer) {
    Object.assign(this, { camera, renderer, scene, name: 'APE', alive: true, hp: 100, noise: 0, lamp: true, pos: V3(), head: V3(), vel: V3(), yaw: 0, pitch: 0, keys: {}, joy: { x: 0, y: 0 }, mods: {}, isPlayer: true, ph: 0, punch: 0, ground: false, speed: 0 });
    this.rig = new THREE.Group(); scene.add(this.rig); this.rig.add(camera);
    this.light = new THREE.SpotLight(0xffe2b8, 34, 26, .5, .8, 1.35); this.light.position.z = .75; this.light.target.position.set(0, 0, -1); this.lh = new THREE.Group(); this.lh.add(this.light, this.light.target); scene.add(this.lh);
    this.hands = [0, 1].map(i => {
      const s = i ? 1 : -1, r = new Rig('arm'), g = new THREE.Group(); r.mesh.scale.set(s, 1, 1); r.u.uGlow.value = .45; g.add(r.root); scene.add(g);
      const c = renderer.xr.getController(i), gr = renderer.xr.getControllerGrip(i); this.rig.add(c, gr);
      const h = { s, r, g, c, gr, p: V3(), last: V3(), touch: false, was: false, hist: [], src: null, tip: V3(), push: 0, fist: 0, tv: V3() };
      c.addEventListener('connected', e => { h.src = e.data; h.s = e.data.handedness === 'left' ? -1 : 1; h.r.mesh.scale.x = h.s; h.fresh = true; }); c.addEventListener('disconnected', () => { h.src = null; }); return h;
    });
    this.gun = harpoon(); this.gun.visible = false; this.vh = [];
  }
  get left() { return this.hands.find(h => h.s < 0) || this.hands[0]; } get right() { return this.hands.find(h => h.s > 0) || this.hands[1]; }
  setColor(c) { this.color = new THREE.Color(c); this.tint(); }
  tint() { for (const h of this.hands) h.r.u.uTint.value.copy(this.infected ? new THREE.Color(0x5dff6a) : this.color); }
  infect(v) { this.infected = v; this.tint(); }
  get vr() { return this.renderer.xr.isPresenting; }
  place(p, yaw = 0) {
    this.vel.set(0, 0, 0); this.pos.copy(p); this.yaw = yaw; this.pitch = 0; this.kick = 0; this.vh.length = 0;
    if (this.vr) { this.rig.rotation.y = yaw; this.rig.updateMatrixWorld(true); this.camera.getWorldPosition(t1); this.rig.position.add(t2.set(p.x - t1.x, p.y + EYE - t1.y, p.z - t1.z)); for (const h of this.hands) h.fresh = true; }
    this.head.copy(p).y += EYE; this.syncFlat(0);
  }
  update(dt, z) {
    if (!z) return; const o = t3.copy(this.head).clone();
    if (!this.frozen) this.vr ? this.vrMove(dt, z) : this.flatMove(dt, z); else if (!this.vr) this.syncFlat(dt);
    this.speed = o.distanceTo(this.head) / Math.max(dt, .001); const loud = clamp(this.speed / 4.2, .06, 1.25); this.noise = loud > this.noise ? loud : damp(this.noise, loud, 2.5, dt);
    this.camera.getWorldPosition(ears.p); ears.r.set(1, 0, 0).applyQuaternion(this.camera.getWorldQuaternion(qa)); this.arms(dt, z);
  }
  /* ----- VR arm locomotion ----- */
  vrMove(dt, z) {
    const M = this.mods, src = this.renderer.xr.getSession(); let turn = 0, flyX = 0, flyY = 0;
    if (src) for (const s of src.inputSources) { const a = s.gamepad?.axes; if (!a || a.length < 4) continue; if (s.handedness === 'right') turn = a[2]; else { flyX = a[2]; flyY = a[3]; } }
    this.camera.getWorldPosition(t1);
    if (Math.abs(turn) > .7 && !this.turned) { this.turned = true; const a = -Math.sign(turn) * Math.PI / 6; this.rig.position.sub(t1).applyAxisAngle(UP, a).add(t1); this.rig.rotation.y += a; this.rig.updateMatrixWorld(true); for (const h of this.hands) h.fresh = true; } else if (Math.abs(turn) < .4) this.turned = false;
    this.rig.updateMatrixWorld(true); this.camera.getWorldPosition(this.head); const reach = M.arms ? 3.2 : 1.25, disp = V3(); let n = 0;
    for (const h of this.hands) {
      h.was = h.touch; h.touch = false; if (!h.src) continue; (h.gr.visible ? h.gr : h.c).getWorldPosition(h.tv); const T = t2.subVectors(h.tv, this.head); if (M.arms) T.multiplyScalar(2.6); if (T.length() > reach) T.setLength(reach); T.add(this.head); const tgt = h.tv.copy(T);
      if (h.fresh) { h.p.copy(tgt); pushOut(z, h.p, HR); h.fresh = false; continue; }
      if (M.noclip) { h.p.copy(tgt); continue; }
      const st = h.p.clone(), d = t1.subVectors(tgt, h.p).clone(); if (d.length() > 1.6) { h.fresh = true; continue; }
      const nr = V3(), hit = moveSphere(z, h.p, d, HR, nr);
      if (hit) { // grip: the hand stays where it landed unless it is dragged hard along the surface
        const slide = t1.subVectors(h.p, st); const tang = slide.length(); if (h.was || tang < .12) h.p.lerp(st, h.was ? .97 : 0); pushOut(z, h.p, HR);
        h.touch = true; disp.add(t1.subVectors(h.p, tgt)); n++; h.n = nr; if (!h.was) { const v = clamp(d.length() / dt / 3, .25, 1.3); snd.tap(h.p, v); h.src.gamepad?.hapticActuators?.[0]?.pulse?.(clamp(v * .5, .1, .8), 28); this.noise = Math.max(this.noise, v); }
      }
    }
    if (M.fly && (Math.abs(flyX) + Math.abs(flyY) > .15 || M.noclip)) { this.camera.getWorldQuaternion(qa); disp.set(flyX, 0, flyY).applyQuaternion(qa).multiplyScalar(dt * 7); this.vel.set(0, 0, 0); this.body(z, disp, M.noclip); this.vh.length = 0; return; }
    if (n) {
      disp.divideScalar(n); const got = this.body(z, disp); this.vh.push(got.divideScalar(dt)); if (this.vh.length > 6) this.vh.shift();
      t1.set(0, 0, 0); for (const v of this.vh) t1.add(v); t1.divideScalar(this.vh.length); this.vel.copy(t1); this.coast = 0;
    } else {
      if (this.vh.length) { const k = (M.speed ? 1.9 : 1.02) * (M.jump ? 1.5 : 1); if (this.vel.length() > .5) this.vel.multiplyScalar(k); this.vel.clampLength(0, (M.speed || M.jump) ? 15   : 6.8); this.vh.length = 0; }
      if (!M.fly) this.vel.y -= 9.8 * (M.grav ? .3 : 1) * dt; const want = t1.copy(this.vel).multiplyScalar(dt).clone(), got = this.body(z, want); if (want.lengthSq() > 1e-9) { const g = got.divideScalar(dt); if (Math.abs(g.y) < Math.abs(this.vel.y) * .6) this.vel.y = g.y; if (Math.hypot(g.x, g.z) < Math.hypot(this.vel.x, this.vel.z) * .7) { this.vel.x = g.x; this.vel.z = g.z; } if (this.ground) { const f = Math.exp(-2.2 * dt); this.vel.x *= f; this.vel.z *= f; } }
    }
    this.pos.set(this.head.x, Math.max(0, this.head.y - 1.0), this.head.z);
  }
  body(z, d, ghost) { // head + chest spheres
    const s = this.head.clone(); if (ghost) { this.head.add(d); this.rig.position.add(d); return d.clone(); }
    const n = Math.max(1, Math.ceil(d.length() / .1)); this.ground = false;
    for (let i = 0; i < n; i++) { this.head.addScaledVector(d, 1 / n); pushOut(z, this.head, .16); t2.copy(this.head).y -= .27; t1.copy(t2); const nr = V3(); if (pushOut(z, t2, .2, nr)) { this.head.add(t2.sub(t1)); if (nr.y > .5) this.ground = true; } }
    const g = this.head.clone().sub(s); this.rig.position.add(g); this.rig.updateMatrixWorld(true); return g;
  }
  /* ----- desktop + touch ----- */
  flatMove(dt, z) {
    const K = this.keys, M = this.mods; let x = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0) + this.joy.x, y = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0) - this.joy.y; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    const quiet = K.ShiftLeft || K.ControlLeft, sp = (quiet ? 1.6 : 5.2) * (M.speed ? 2 : 1) * (this.infected ? 1.08 : 1), s = Math.sin(this.yaw), c = Math.cos(this.yaw), wx = (x * c - y * s) * sp, wz = (-x * s - y * c) * sp;
    if (M.fly || M.noclip) { t1.set(x, 0, -y).applyEuler(eu.set(this.pitch, this.yaw, 0)).multiplyScalar(sp * 1.4); t1.y += ((K.Space ? 1 : 0) - (K.KeyC ? 1 : 0)) * 4; this.vel.lerp(t1, 1 - Math.exp(-8 * dt)); }
    else { const k = this.ground ? 9 : 2.4; this.vel.x = damp(this.vel.x, wx, k, dt); this.vel.z = damp(this.vel.z, wz, k, dt); this.vel.y -= 9.8 * (M.grav ? .3 : 1) * dt; if (K.Space && this.ground) { this.vel.y = M.jump ? 9.5 : 5; this.ground = false; snd.tap(this.pos, 1); } if (K.Space && this.wall && l > .2 && this.vel.y < 3.4) { this.vel.y = 3.4; this.climb = .2; } }
    const n = Math.max(1, Math.ceil(this.vel.length() * dt / .12)); this.wall = false; const wasG = this.ground; this.ground = false; const nr = V3();
    for (let i = 0; i < n; i++) { this.pos.addScaledVector(this.vel, dt / n); if (M.noclip) continue; for (const [h, r] of [[.24, .23], [.62, .23], [1.08, .19]]) { t1.copy(this.pos).y += h; t2.copy(t1); if (pushOut(z, t1, r, nr)) { this.pos.add(t1.sub(t2)); if (nr.y > .55 && h < .3) { if (this.vel.y < -3) snd.tap(this.pos, 1.3); this.ground = true; if (this.vel.y < 0) this.vel.y = 0; } else if (nr.y < -.5) this.vel.y = Math.min(0, this.vel.y); else { this.wall = true; const v = this.vel.x * nr.x + this.vel.z * nr.z; if (v < 0) { this.vel.x -= nr.x * v; this.vel.z -= nr.z * v; } } } } }
    if (!this.ground && wasG && this.vel.y <= 0 && !M.noclip && !M.fly) { t1.copy(this.pos).y += .3; if (ray(z, t1, t2.set(0, -1, 0), .42)) this.ground = true; }
    if (this.climb > 0) this.climb -= dt; this.syncFlat(dt);
  }
  syncFlat(dt) {
    if (this.vr) return; const run = this.ground ? clamp(Math.hypot(this.vel.x, this.vel.z) / 5, 0, 1.2) : 0; this.ph += dt * (3 + run * 7.5); this.bob = damp(this.bob || 0, run, 8, dt); const b = this.bob;
    this.head.copy(this.pos).y += EYE + Math.abs(Math.sin(this.ph)) * .05 * b; this.rig.position.copy(this.head); this.rig.rotation.set(0, 0, 0); this.camera.position.set(0, 0, 0); this.camera.rotation.set(this.pitch + (this.kick || 0), this.yaw, Math.sin(this.ph) * .009 * b, 'YXZ'); this.kick = damp(this.kick || 0, 0, 9, dt); this.rig.updateMatrixWorld(true);
    const beat = Math.floor(this.ph / Math.PI); if (b > .4 && beat !== this.beat) { this.beat = beat; snd.tap(this.pos, .8); }
  }
  arms(dt, z) {
    if ((this.lt = (this.lt || 0) - dt) < 0) { this.lt = .2; this.pc ??= [new THREE.Color(), new THREE.Color(), V3(0, 1, 0)]; probe(z, this.head, this.pc); }
    this.camera.getWorldQuaternion(qa); const q = qa.clone(), vr = this.vr; if (this.punch > 0) this.punch -= dt;
    for (const h of this.hands) {
      const R = h.s > 0; h.g.visible = this.alive && (!vr || !!h.src) && !this.hideArms; const u = h.r.u; if (this.pc) { u.uPA.value.lerp(this.pc[0], .1); u.uPC.value.lerp(this.pc[1], .1); u.uPD.value.copy(this.pc[2]); if (this.lamp) u.uPA.value.addScalar(.004); }
      const armed = R && this.gun.visible;
      if (vr) { h.c.getWorldQuaternion(qa); h.g.position.copy(h.p); const m = new THREE.Matrix4().makeBasis(t1.set(0, h.s, 0), t2.set(h.s, 0, 0), t3.set(0, 0, -1)); h.g.quaternion.copy(qa).multiply(new THREE.Quaternion().setFromRotationMatrix(m)); h.tip.set(0, 0, .1).applyQuaternion(h.g.quaternion).add(h.p); }
      else { const p = this.ph + (R ? 0 : 1.3), b = this.bob || 0, st = Math.sin(p), up = Math.max(0, Math.cos(p)); let x = h.s * (.25 + .04 * b), y = -.33 + up * .14 * b + Math.sin(performance.now() / 900 + h.s) * .006, zz = -.46 + st * .2 * b, rx = -.18 - st * .5 * b;
        if (this.climb > 0) { y = -.02 + Math.sin(p * 1.4) * .2; zz = -.42; rx = .9; } if (!this.ground && !(this.climb > 0)) { y += .1; x *= 1.25; }
        if (armed) { x = .2; y = -.2; zz = -.46 + (this.recoil || 0) * .12; rx = (this.recoil || 0) * .5; this.recoil = damp(this.recoil || 0, 0, 9, dt); } if (this.punch > 0 && R) { const k = Math.sin(this.punch / .28 * 3.14); x -= .15 * k; y += .2 * k; zz -= .42 * k; rx = .1; }
        (h.o ??= V3(x, y, zz)).lerp(t1.set(x, y, zz), 1 - Math.exp(-24 * dt)); h.rx = damp(h.rx || 0, rx, 18, dt); h.g.position.copy(h.o).applyQuaternion(q).add(this.head); h.g.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(eu.set(h.rx, Math.PI + h.s * .12, h.s * (armed ? .9 : .18), 'YXZ'))); h.p.copy(h.g.position); h.tip.copy(h.p); }
      h.r.b.f1.rotation.x = damp(h.r.b.f1.rotation.x, armed || (this.punch > 0 && R) ? 1.25 : h.touch ? -.18 : vr && h.src?.gamepad?.buttons[1]?.pressed ? 1.2 : .12, 14, dt);
      if (armed) { if (vr) h.c.getWorldQuaternion(this.gun.quaternion); else this.gun.quaternion.copy(q); this.gun.position.set(0, .035, -.09).applyQuaternion(this.gun.quaternion).add(h.p); if (!vr) { this.gun.rotateX(h.rx * .6); } }
    }
    const L = vr ? this.left : null; if (L?.src) { L.c.getWorldQuaternion(this.lh.quaternion); this.lh.position.copy(L.p); } else { this.lh.position.copy(this.head).add(t1.set(-.15, -.12, 0).applyQuaternion(q)); this.lh.quaternion.slerp(q, 1 - Math.exp(-16 * dt)); } this.light.intensity = this.lamp ? 34 * (this.flick ?? 1) : 0;
  }
  muzzle(p, d) { d.set(0, 0, -1).applyQuaternion(this.vr ? this.gun.quaternion : this.camera.getWorldQuaternion(qa)); p.set(0, .03, -.4).applyQuaternion(this.gun.quaternion).add(this.gun.position); if (!this.vr) { const h = ray(this.zone, this.head, d, 60); t1.copy(this.head).addScaledVector(d, h ? h.distance : 40); d.copy(t1).sub(p).normalize(); } }
}
export function harpoon() {
  const g = new THREE.Group(), L = (pts, m, y = 0) => { const o = new THREE.Mesh(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 20), m); o.rotation.x = -Math.PI / 2; o.position.y = y; g.add(o); return o; };
  const br = new THREE.MeshStandardMaterial({ color: 0xc98a35, metalness: .9, roughness: .3 }), dk = new THREE.MeshStandardMaterial({ color: 0x23282a, metalness: .6, roughness: .45 }), st = new THREE.MeshStandardMaterial({ color: 0xcfd6d6, metalness: 1, roughness: .22 }), gl = new THREE.MeshStandardMaterial({ color: 0x06282c, emissive: 0x45e0ff, emissiveIntensity: .8 });
  L([[0, -.14], [.028, -.14], [.034, -.12], [.034, .02], [.026, .04], [.026, .27], [.031, .28], [.031, .31], [.018, .315], [.018, .25]], br, .03); L([[0, -.12], [.017, -.11], [.019, -.02], [.017, .1], [0, .11]], gl, -.01); L([[.006, .2], [.006, .36], [.017, .37], [.004, .45], [0, .46]], st, .03);
  const grip = new THREE.Mesh(new THREE.CapsuleGeometry(.02, .085, 6, 12), dk); grip.position.set(0, -.045, .06); grip.rotation.x = .35; g.add(grip); const tr = new THREE.Mesh(new THREE.TorusGeometry(.024, .0045, 8, 18), br); tr.rotation.y = Math.PI / 2; tr.position.set(0, -.03, .015); g.add(tr); return g;
}
