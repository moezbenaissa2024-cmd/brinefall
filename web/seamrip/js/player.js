// The local player. In VR you move only by pushing the world with your hands; desktop and phone drive the same body.
// The arm movement follows Another Axiom's published GorillaLocomotion (MIT, see CREDITS.md): a planted hand is a fixed point,
// your body moves to keep it there, and letting go throws you with the average speed of your last few pushes.
import { Rip } from './rip.js';
import { THREE, V3, Rig, look, rand, clamp, damp, snd, ray, pushOut, sweep, probe, ears } from './engine.js';
const t1 = V3(), t2 = V3(), t3 = V3(), UP = V3(0, 1, 0), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ'), M = new THREE.Matrix4();
const HAND = .05, HEAD = .15, STAND = .56, REACH = 1.35, SLIP1 = .001, SLIP2 = .03, VLIMIT = .3, VMAX = 6.5, JUMP = 1.35, HIST = .1;
export const APK = 1.06; // a player ape is this much bigger than the person playing it: longer arms, bigger hands, higher eyes
export const EYE = .92; // STAND: how low the head can get. Low enough that your arms always reach the floor, sitting or standing
import { GRIP, HS, close, place } from './grip.js';
const FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0));
export class Player {
  constructor(scene, camera, renderer) {
    Object.assign(this, { camera, renderer, scene, id: 'p0', name: 'APE', alive: true, inn: true, hp: 100, noise: 0, lamp: true, pos: V3(), head: V3(), vel: V3(), yaw: 0, pitch: 0, keys: {}, joy: { x: 0, y: 0 }, mods: {}, isPlayer: true, ph: 0, punch: 0, ground: false, speed: 0, k: 1, form: 'ape', smooth: false, armK: 1, turnSpeed: 2.6 });
    this.rig = new THREE.Group(); scene.add(this.rig); this.rig.add(camera);
    this.light = new THREE.SpotLight(0xfff0d8, 30, 24, .5, .75, 1.35); this.light.target.position.set(0, 0, -1); this.lh = new THREE.Group(); this.lh.add(this.light, this.light.target); scene.add(this.lh);
    this.hands = [0, 1].map(i => {
      const g = new THREE.Group(); scene.add(g); const c = renderer.xr.getController(i), gr = renderer.xr.getControllerGrip(i); this.rig.add(c, gr);
      const h = { s: i ? 1 : -1, g, c, gr, p: V3(), n: V3(0, 1, 0), touch: false, was: false, src: null, tip: V3(), q: new THREE.Quaternion(), flat: 0, curl: [0, 0, 0], fresh: true, arms: {} };
      for (const f of ['ape', 'buttons', 'violet']) this.armFor(h, f);
      c.addEventListener('connected', e => { if (e.data.hand || e.data.targetRayMode === 'gaze') return; h.src = e.data; h.s = e.data.handedness === 'left' ? -1 : 1; h.fresh = true; }); c.addEventListener('disconnected', () => { h.src = null; }); return h;
    });
    this.rip = new Rip(this, true); this.hist = []; this.lastHead = V3();
  }
  get left() { return this.hands.find(h => h.s < 0) || this.hands[0]; } get right() { return this.hands.find(h => h.s > 0) || this.hands[1]; }
  setColor(c) { this.color = new THREE.Color(c); this.tint(); }
  tint() { for (const h of this.hands) for (const s of [-1, 1]) h.arms.ape[s].u.uTint.value.copy(this.color); }
  blood(v) { this.soak = v; for (const h of this.hands) for (const f in h.arms) for (const s of [-1, 1]) { const u = h.arms[f][s].u; u.uBlood.value = v; u.uSoak.value.set(0, 0, .05); } }
  armFor(h, f) { if (h.arms[f]) return; h.arms[f] = {}; for (const s of [-1, 1]) { const r = new Rig((({ ape: 'arm', buttons: 'barm', violet: 'varm' })[f] || 'arm_' + f) + (s < 0 ? 'L' : '')); r.root.visible = false; r.root.traverse(o => o.frustumCulled = false); h.g.add(r.root); r.u.uGlow.value = .5; h.arms[f][s] = r; } }
  setForm(f) { this.form = f; for (const h of this.hands) this.armFor(h, f); this.k = f !== 'ape' ? 1.8 : APK; this.rig.scale.setScalar(this.vr ? this.k : 1); for (const h of this.hands) h.fresh = true; }
  get gaze() { return eu.setFromQuaternion(this.camera.getWorldQuaternion(qa)).y + Math.PI; }
  get vr() { return this.renderer.xr.isPresenting; }
  get eye() { return this.form !== 'ape' ? 1.95 : EYE; }
  place(p, yaw = 0) { if (this.safe !== p) this.safe = p.clone();
    this.vel.set(0, 0, 0); this.pos.copy(p); this.yaw = yaw; this.pitch = 0; this.kick = 0; this.hist.length = 0; this.rig.scale.setScalar(this.vr ? this.k : 1);
    if (this.vr) { this.rig.rotation.set(0, 0, 0); this.rig.updateMatrixWorld(true); const cy = eu.setFromQuaternion(this.camera.getWorldQuaternion(qa)).y; this.rig.rotation.y = yaw - cy; this.rig.updateMatrixWorld(true); this.camera.getWorldPosition(t1); const y = p.y + (this.seat ? this.seatY : STAND * this.k + .05); this.rig.position.add(t2.set(p.x - t1.x, y - t1.y, p.z - t1.z)); this.rig.updateMatrixWorld(true); this.camera.getWorldPosition(this.head); for (const h of this.hands) { h.fresh = true; h.was = h.touch = false; } }
    else { this.head.copy(p).y += this.eye; this.syncFlat(0); }
    this.lastHead.copy(this.head);
  }
  update(dt, z) {
    if (!z) return; const o = this.head.clone(), vr = this.vr;
    if (vr) { this.rig.updateMatrixWorld(true); this.trackHands(); }
    if (this.seat) vr ? this.vrSeat(dt, z) : this.syncFlat(dt); else if (!this.frozen) vr ? this.vrMove(dt, z) : this.flatMove(dt, z); else if (!vr) this.syncFlat(dt); else { this.camera.getWorldPosition(this.head); this.lastHead.copy(this.head); for (const h of this.hands) if (h.src) { if (h.fresh) { h.p.copy(this.head); h.fresh = false; } const e = V3(), nr = V3(); sweep(z, h.p, HAND, V3().subVectors(h.tgt, h.p), 1, e, nr); h.p.copy(e); } }
    if (this.head.y < -6) this.place(this.safe || V3(0, .1, 0), this.yaw); else if (this.ground && !this.seat && this.head.y > -1) (this.safe ??= V3()).copy(this.pos).y += .05; // fell out of the world: back to the last place you stood
    this.speed = o.distanceTo(this.head) / Math.max(dt, .001); const loud = clamp(this.speed / 4.2, .06, 1.25); this.noise = loud > this.noise ? loud : damp(this.noise, loud, 2.5, dt);
    this.camera.getWorldPosition(ears.p); this.camera.getWorldQuaternion(qa); ears.r.set(1, 0, 0).applyQuaternion(qa); ears.f.set(0, 0, -1).applyQuaternion(qa); snd.listen(); this.arms(dt, z);
  }
  /* ----- VR arm locomotion ----- */
  trackHands() { // controller position limited to arm's length from the head
    this.camera.getWorldPosition(this.cam ??= V3()); const long = this.mods.arms;
    for (const h of this.hands) { if (!h.src) continue; h.tgt ??= V3(); const g = h.gr.visible ? h.gr : h.c; g.getWorldPosition(h.tgt); h.c.getWorldQuaternion(h.q); h.tgt.add(t1.set(0, 0, -.035 * this.k).applyQuaternion(h.q)); this.limit(h, long); }
  }
  limit(h) { const T = t1.subVectors(h.tgt, this.cam), R = REACH * this.k * this.armK; T.multiplyScalar(this.armK); if (T.length() > R) T.setLength(R); h.tgt.copy(this.cam).add(T); }
  shift(d) { if (!this.cam) return; this.rig.position.add(d); this.cam.add(d); for (const h of this.hands) if (h.src) h.tgt.add(d); }
  stick(dt) {
    let turn = 0, x = 0, y = 0; for (const h of this.hands) { const a = h.src?.gamepad?.axes; if (!a || a.length < 4) continue; if (h.s > 0) turn = a[2]; else { x = a[2]; y = a[3]; } }
    let a = 0; if (this.smooth) { if (Math.abs(turn) > .2) a = -turn * dt * 2.6; } else if (Math.abs(turn) > .7) { if (!this.turned) { this.turned = true; a = -Math.sign(turn) * Math.PI / 6; } } else if (Math.abs(turn) < .4) this.turned = false;
    if (a) { this.rig.position.sub(this.cam).applyAxisAngle(UP, a).add(this.cam); this.rig.rotation.y += a; this.rig.updateMatrixWorld(true); this.vel.applyAxisAngle(UP, a); for (const v of this.hist) v.v.applyAxisAngle(UP, a); this.trackHands(); for (const h of this.hands) if (!h.was) h.p.copy(h.tgt); } return [x, y];
  }
  vrMove(dt, z) {
    const Md = this.mods, R = HAND * this.k, [sx, sy] = this.stick(dt), start = V3().copy(this.rig.position), end = V3(), nr = V3(), two = [], drop = V3(0, -2 * 9.8 * dt * dt, 0);
    for (const h of this.hands) { if (!h.src) { h.was = false; continue; } if (h.fresh || h.p.distanceTo(h.tgt) > 2.4 * this.k) { h.p.copy(this.cam); sweep(z, h.p, R, t1.subVectors(h.tgt, this.cam).clone(), 1, end, nr); h.p.copy(end); h.fresh = false; h.was = false; } }
    if (Md.noclip) { this.vel.set(0, 0, 0); this.shift(t1.set(sx, 0, sy).applyQuaternion(this.camera.getWorldQuaternion(qa)).multiplyScalar(dt * 7).clone()); this.head.copy(this.cam); this.lastHead.copy(this.head); for (const h of this.hands) if (h.src) { h.p.copy(h.tgt); h.was = h.touch = false; } this.pos.copy(this.head).y -= STAND; return; }
    // 1. where does each hand end up, and how far must the body move to keep planted hands still
    const mv = V3(); let n = 0;
    for (const h of this.hands) { h.hit = false; if (!h.src) continue; const d = V3().subVectors(h.tgt, h.p).add(drop); if (sweep(z, h.p, R, d, SLIP1, end, nr)) { h.hit = true; h.n.copy(nr); mv.add(t1.subVectors(h.was ? h.p : end, h.tgt)); } if (h.hit || h.was) n++; }
    if (n > 1) mv.multiplyScalar(.5); const any = this.hands.some(h => h.hit); if (any) mv.multiplyScalar(clamp(mv.length() / .0022, .3, 1)); // only the tremble of a resting arm is held back; every real push counts in full
    if (any) this.vel.set(0, 0, 0); else { if (!Md.fly) this.vel.y -= 9.8 * (Md.grav ? .3 : 1) * dt; else { this.vel.set(sx, 0, sy).applyQuaternion(this.camera.getWorldQuaternion(qa)).multiplyScalar(7); } mv.copy(this.vel).multiplyScalar(dt); }
    // 2. move the body there without the head or chest ever entering a wall (this also covers leaning with your real head)
    const from = this.lastHead.clone(), want = this.cam.clone().add(mv), got = this.solveBody(z, from, want); this.shift(t1.subVectors(got, this.cam).clone()); this.head.copy(got); this.lastHead.copy(got); this.rig.updateMatrixWorld(true);
    if (!any) { const g = t1.subVectors(got, this.cam0 ?? got); if (this.hitN) { const v = this.vel.dot(this.hitN); if (v < 0) { if (v < -3.2 && this.hitN.y > .5) snd.land(this.pos, clamp(-v / 7, .3, 1)); this.vel.addScaledVector(this.hitN, -v); } } if (this.ground) { const f = Math.exp(-2.2 * dt); this.vel.x *= f; this.vel.z *= f; } }
    // 3. settle the hands on whatever they are touching
    for (const h of this.hands) { if (!h.src) continue; const both = n > 1; if (sweep(z, h.p, R, V3().subVectors(h.tgt, h.p), both ? SLIP2 : SLIP1, end, nr)) { h.hit = true; h.n.copy(nr); if (z.bvh.closestPointToPoint(end, h.cp ??= {}, 0, R * 2)?.distance < R * .7) end.copy(h.p); } h.p.copy(end); }
    // 4. remember recent speed; a push that is still moving carries on after you let go
    this.hist.push({ v: V3().subVectors(this.rig.position, start).divideScalar(Math.max(dt, .001)), dt }); let T = 0; for (const e of this.hist) T += e.dt; while (this.hist.length > 2 && T - this.hist[0].dt >= HIST) T -= this.hist.shift().dt;
    const avg = V3(); for (const e of this.hist) avg.addScaledVector(e.v, e.dt / T); const cap = VMAX * (this.k > 1 ? 1.25 : 1) * (Md.speed || Md.jump ? 2.2 : 1), boost = JUMP * (Md.speed ? 1.5 : 1) * (Md.jump ? 1.35 : 1);
    if (any && avg.length() > VLIMIT) this.vel.copy(avg).multiplyScalar(boost).clampLength(0, cap);
    for (const h of this.hands) { if (!h.src) continue; const far = h.p.distanceTo(h.tgt);
      if (h.hit && far > 1 * this.k && !ray(z, this.head, t1.subVectors(h.tgt, this.head).normalize(), h.tgt.distanceTo(this.head) - R)) { const e = V3(); sweep(z, this.head, R, V3().subVectors(h.tgt, this.head), 1, e, V3()); h.p.copy(e); h.hit = false; }
      if (h.hit && !h.was) { const sp = clamp(avg.length() / 3.5 + .25, .3, 1.3); snd.tap(h.p, sp, this.surface(z, h)); h.src.gamepad?.hapticActuators?.[0]?.pulse?.(clamp(sp * .55, .15, .8), 26); this.noise = Math.max(this.noise, sp); }
      h.was = h.touch = h.hit; }
    this.pos.set(this.head.x, Math.max(z.floor ?? 0, this.head.y - STAND * this.k), this.head.z);
  }
  surface(z, h) { const o = z.marks.hole; return o && h.p.y < .45 && Math.hypot(h.p.x - o[0], h.p.z - o[2]) < 5.4 || z.name === 'table' && h.p.y < .3 && Math.hypot(h.p.x, h.p.z) > 4 ? 'snow' : h.n.y < .4 && z.name === 'mill' ? 'mtl' : 'tap'; }
  solveBody(z, from, to) { // head sphere plus two body spheres, swept in short steps
    const k = this.k, d = V3().subVectors(to, from), n = Math.min(60, Math.max(1, Math.ceil(d.length() / (.08 * k)))), p = from.clone(), nr = V3(); d.divideScalar(n); this.ground = false; this.hitN = null;
    for (let i = 0; i < n; i++) { p.add(d); for (const [y, r] of [[0, HEAD * k], [-.26 * k, .17 * k], [-(STAND - .17) * k, .17 * k]]) { t1.copy(p).y += y; t2.copy(t1); if (pushOut(z, t1, r, nr)) { p.add(t1.sub(t2)); (this.hitN ??= V3()).copy(nr); if (nr.y > .6 && y < -.3) this.ground = true; } } if (this.block) this.block(p); }
    pushOut(z, p, HEAD * k, nr); const q = t1.subVectors(p, from), l = q.length(); if (l > .002 && ray(z, from, q.divideScalar(l), l)) { p.copy(from); this.vel.multiplyScalar(.2); } return p;
  }
  vrSeat(dt, z) { // strapped into a chair: look and reach freely, but you cannot leave
    this.stick(dt); const s = t2.copy(this.seat); s.y += this.seatY; const o = V3().subVectors(this.cam, s), m = .42; if (o.length() > m) this.shift(o.clone().setLength(m).sub(o)); { const r = V3(this.seat.x, 0, this.seat.z).normalize(), back = V3().subVectors(this.cam, s).dot(r); if (back > .1) this.shift(r.multiplyScalar(.1 - back)); } /* the chair back stops you */ this.head.copy(this.cam); this.lastHead.copy(this.head); this.pos.copy(this.seat); const end = V3(), nr = V3();
    for (const h of this.hands) if (h.src) { if (h.fresh) { h.p.copy(this.head); h.fresh = false; } h.hit = sweep(z, h.p, HAND, V3().subVectors(h.tgt, h.p), 1, end, nr); if (h.hit) h.n.copy(nr); h.p.copy(end); if (h.p.distanceTo(h.tgt) > .5) h.fresh = true; h.touch = h.hit; }
    this.rig.updateMatrixWorld(true);
  }
  /* ----- desktop + touch ----- */
  flatMove(dt, z) {
    const K = this.keys, Md = this.mods; let x = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0) + this.joy.x, y = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0) - this.joy.y; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    const mon = this.form !== 'ape', quiet = K.ShiftLeft || K.ControlLeft, sp = (quiet ? 1.6 : mon ? 6 : 5.2) * (Md.speed ? 2 : 1) , s = Math.sin(this.yaw), c = Math.cos(this.yaw), wx = (x * c - y * s) * sp, wz = (-x * s - y * c) * sp;
    if (Md.fly || Md.noclip) { t1.set(x, 0, -y).applyEuler(eu.set(this.pitch, this.yaw, 0)).multiplyScalar(sp * 1.4); t1.y += ((K.Space ? 1 : 0) - (K.KeyC ? 1 : 0)) * 4; this.vel.lerp(t1, 1 - Math.exp(-8 * dt)); }
    else { const k = this.ground ? 9 : 2.4; this.vel.x = damp(this.vel.x, wx, k, dt); this.vel.z = damp(this.vel.z, wz, k, dt); this.vel.y -= 9.8 * (Md.grav ? .3 : 1) * dt; if (K.Space && this.ground) { this.vel.y = Md.jump ? 9.5 : 5; this.ground = false; snd.tap(this.pos, 1); } if (K.Space && this.wall && l > .2 && this.vel.y < 3.4) { this.vel.y = 3.4; this.climb = .2; } }
    const n = Math.max(1, Math.ceil(this.vel.length() * dt / .1)); this.wall = false; const wasG = this.ground; this.ground = false; const nr = V3(), S = mon ? [[.3, .29], [.9, .3], [1.5, .3], [1.95, .22]] : [[.24, .23], [.52, .22], [EYE - .04, .18]];
    for (let i = 0; i < n; i++) { this.pos.addScaledVector(this.vel, dt / n); if (Md.noclip) continue; for (const [h, r] of S) { t1.copy(this.pos).y += h; t2.copy(t1); if (pushOut(z, t1, r, nr)) { this.pos.add(t1.sub(t2)); if (nr.y > .55 && h < .35) { if (this.vel.y < -3) snd.land(this.pos, clamp(-this.vel.y / 8, .3, 1)); this.ground = true; if (this.vel.y < 0) this.vel.y = 0; } else if (nr.y < -.5) this.vel.y = Math.min(0, this.vel.y); else { this.wall = true; if (h < .35 && l > .2 && wasG && !this.up) this.stepUp(z, wx, wz, S); const v = this.vel.x * nr.x + this.vel.z * nr.z; if (v < 0) { this.vel.x -= nr.x * v; this.vel.z -= nr.z * v; } } } } if (this.block) { this.head.copy(this.pos).y += this.eye; t1.copy(this.head); this.block(this.head); this.pos.add(t2.subVectors(this.head, t1)); } }
    this.climb = Math.max(0, (this.climb || 0) - dt); const mvs = Math.hypot(this.vel.x, this.vel.z); this.ph += dt * (1.2 + mvs * 1.9); this.bob = damp(this.bob || 0, this.ground ? clamp(mvs / 5, 0, 1) : 0, 8, dt); this.syncFlat(dt);
  }
  stepUp(z, wx, wz, S) { // walk up stairs without having to jump
    const L = Math.hypot(wx, wz) || 1, o = V3().copy(this.pos); o.x += wx / L * .1; o.z += wz / L * .1; o.y += .32; for (const [h, r] of S) { t3.copy(o).y += h; if (pushOut(z, t3, r * .96)) return; } this.pos.copy(o); this.head.copy(o).y += this.eye; this.dip = (this.dip || 0) - .32; }
  syncFlat(dt) {
    const b = this.bob || 0, seat = this.seat; this.head.copy(this.pos).y += (seat ? this.seatY : this.eye) + (this.dip = damp(this.dip || 0, 0, 11, dt)) - (this.sink || 0); this.rig.position.copy(this.head); this.rig.rotation.set(0, 0, 0); this.rig.scale.setScalar(1); this.camera.position.set(0, 0, 0); this.camera.quaternion.setFromEuler(eu.set(this.pitch + (this.kick || 0), this.yaw, 0, 'YXZ')); this.kick = damp(this.kick || 0, 0, 9, dt); this.rig.updateMatrixWorld(true); this.lastHead.copy(this.head);
    const beat = Math.floor(this.ph / Math.PI); if (b > .4 && beat !== this.beat) { this.beat = beat; this.form !== 'ape' ? snd.step(this.pos, .5) : snd.tap(this.pos, .8); }
  }
  /* ----- both arms, shoulder to fingertip ----- */
  arms(dt, z) {
    if ((this.lt = (this.lt || 0) - dt) < 0) { this.lt = .2; this.pc ??= [new THREE.Color(), new THREE.Color(), V3(0, 1, 0)]; probe(z, this.head, this.pc); }
    this.camera.getWorldQuaternion(qa); const q = qa.clone(), vr = this.vr, K = this.k, A = K * 1, yaw = eu.setFromQuaternion(q).y; if (this.punch > 0) this.punch -= dt;
    const fwd = V3(-Math.sin(yaw), 0, -Math.cos(yaw)), side = V3(Math.cos(yaw), 0, -Math.sin(yaw));
    for (const h of this.hands) {
      const S = h.s, R = S > 0, rig = h.arms[this.form][S], armed = false, holdG = R && this.pistol, hq = qb; for (const f in h.arms) for (const s of [-1, 1]) h.arms[f][s].root.visible = h.arms[f][s] === rig; h.r = rig;
      h.g.visible = (this.alive || this.ghost) && (!vr || !!h.src) && !this.hideArms; if (!h.g.visible) continue; const u = rig.u; if (this.pc) { u.uPA.value.lerp(this.pc[0], .1); u.uPC.value.lerp(this.pc[1], .1); u.uPD.value.copy(this.pc[2]); if (this.lamp) u.uPA.value.addScalar(.004); }
      let grip = 0, trig = 0, thumb = 0;
      if (vr) { // fingers along the controller, back of the hand facing out, like holding a handle
        hq.copy(h.q).multiply(qc.setFromRotationMatrix(M.makeBasis(t1.set(0, 1, 0), t2.set(S, 0, 0), t3.set(0, 0, -1)))); if (S < 0) hq.copy(h.q).multiply(qc.setFromRotationMatrix(M.makeBasis(t1.set(0, -1, 0), t2.set(-1, 0, 0), t3.set(0, 0, -1))));
        const b = h.src?.gamepad?.buttons; trig = b?.[0]?.value || 0; grip = b?.[1]?.value || 0; thumb = b?.[3]?.touched || b?.[4]?.touched || b?.[5]?.touched ? 1 : grip; if (armed || holdG) { grip = 1; thumb = 1; }
      } else {
        const p = this.ph + (R ? 0 : 1.3), b = this.bob || 0, st = Math.sin(p), up = Math.max(0, Math.cos(p)); let x = S * (.158 + .03 * b), y = -.27 + up * .12 * b, zz = -.47 + st * .17 * b, rx = .62 - st * .4 * b;
        if (this.climb > 0) { y = .02 + Math.sin(p * 1.4) * .2; zz = -.4; rx = 1.1; } if (!this.ground && !(this.climb > 0) && !this.seat) { y += .08; x *= 1.25; } if (this.seat && !(holdG)) { y = -.3; zz = -.55; x = S * .135; rx = .55; }
        if (armed || holdG) { x = .16; y = -.15; zz = -.44 + (this.recoil || 0) * .1; rx = (this.recoil || 0) * .5; } if (R) this.recoil = damp(this.recoil || 0, 0, 9, dt); if (this.punch > 0 && R) { const k = Math.sin(this.punch / .28 * 3.14); x -= .12 * k; y += .16 * k; zz -= .32 * k; rx = .1; grip = this.form === 'ape' ? 1 : -.5; }
        if (this.reachOut > 0) { this.reachOut -= dt * .5; x = S * .14; y = -.08; zz = -.62; rx = .3; grip = -.4; } const O = this.rip.o; if (!armed && !holdG && ((R && (O.L === 1 || (O.H === 1 && O.by === 'R'))) || (!R && (O.R === 1 || (O.H === 1 && O.by === 'L'))))) { x = S * .17; y = -.29; zz = -.56; rx = .75; grip = .35; } if (this.held) { x = S * .12; y = -.05; zz = -.55; rx = .3; grip = .6; }
        (h.o ??= V3(x, y, zz)).lerp(t1.set(x, y, zz), 1 - Math.exp(-24 * dt)); h.rx = damp(h.rx || 0, rx, 18, dt); t1.copy(h.o).multiplyScalar(A).applyQuaternion(q); const end = V3(), nr = V3(); h.touch = this.mods.noclip ? (end.copy(this.head).add(t1), false) : sweep(z, this.head, HAND * K, t1.clone(), 1, end, nr); h.p.copy(end); h.n.copy(nr); hq.copy(q).multiply(qc.setFromEuler(eu.set(h.rx, S * .1, S * (armed || holdG ? 1.35 : -.12), 'YXZ'))).multiply(FLAT);
        if (holdG) hq.copy(q).multiply(qc.setFromEuler(eu.set(h.rx * .6, 0, 0))).multiply(GRIP.TI);
      }
      // near a surface the hand lies down on it, so fingers never poke through
      let near = h.touch ? 1 : 0; t3.set(0, 0, 1).applyQuaternion(hq); if (!near && !armed && !holdG && !this.mods.noclip) { const f = ray(z, h.p, t3, .34 * K); if (f) { near = clamp(1.25 - f.distance / (.34 * K), 0, 1); h.n.copy(f.face.normal); if (h.n.dot(t3) > 0) h.n.negate(); } }
      h.flat = damp(h.flat, armed || holdG ? 0 : near, h.touch ? 30 : 16, dt);
      if (h.flat > .02) { const N = t1.copy(h.n), F = t2.copy(t3).addScaledVector(N, -t3.dot(N)); if (F.lengthSq() < .02) F.set(0, 1, 0).applyQuaternion(hq).negate().addScaledVector(N, N.dot(t2.set(0, 1, 0).applyQuaternion(hq))); F.normalize(); const X = V3().crossVectors(N, F).normalize(); hq.slerp(qc.setFromRotationMatrix(M.makeBasis(X, N, F)), h.flat); }
      // the rig is posed around the shoulder in world axes; the palm centre sits on the hand sphere
      const palm = t2.set(0, -.004 * HS, .044 * HS).applyQuaternion(hq).multiplyScalar(A); const wrist = V3().copy(h.p).sub(palm).addScaledVector(h.n, h.flat * -.003 * K);
      const sh = V3().copy(this.head).addScaledVector(side, S * .17 * K).addScaledVector(fwd, -.03 * K); sh.y -= .19 * K; const d = V3().subVectors(wrist, sh), L = .655 * A; if (d.length() > L) sh.addScaledVector(d.clone().normalize(), d.length() - L); 
      rig.root.scale.setScalar(A); rig.root.position.copy(sh); rig.root.updateMatrixWorld(true); const tgt = V3().subVectors(wrist, sh).divideScalar(A); rig.b.uarm.position.set(0, 0, 0);
      const pole = V3().copy(side).multiplyScalar(S * .55).addScaledVector(fwd, -.55); pole.y -= .8; const q2 = rig.ik('uarm', 'larm', 'hand', tgt, pole); rig.b.hand.quaternion.copy(q2).invert().multiply(hq);
      // elbow stays out of walls too
      rig.root.updateMatrixWorld(true); rig.b.larm.getWorldPosition(t1); t2.copy(t1); if (!this.mods.noclip && pushOut(z, t1, .045 * K)) { pole.copy(t1).sub(sh).sub(tgt.clone().multiplyScalar(.5 * A)).normalize(); const q3 = rig.ik('uarm', 'larm', 'hand', tgt, pole); rig.b.hand.quaternion.copy(q3).invert().multiply(hq); }
      if (rig.rim) { rig.b.larm.getWorldPosition(t1); const far = (a, b) => { const l = t3.subVectors(b, a), k = clamp(V3().subVectors(this.cam ?? this.head, a).dot(l) / l.lengthSq(), 0, 1); return V3().copy(a).addScaledVector(l, k).distanceTo(this.cam ?? this.head) > .19 * K; }; rig.rim.visible = far(sh, t1) && far(t1, wrist); } // no outline on an arm that is right across your eyes
      rig.untwist('', 'z');
      const rest = h.touch ? -.06 : .13, C = h.curl; [[trig, rest], [grip, rest + .06], [thumb, .1]].forEach(([v, r0], i) => C[i] = damp(C[i], v < 0 ? v : r0 + v * (i === 2 ? .7 : 1.15) * (1 - h.flat), 20, dt)); if (this.form !== 'ape' && !h.touch) { C[0] -= dt * 1.2; }
      rig.b.hand.scale.setScalar(this.form === 'ape' && (this.rip.o[R ? 'R' : 'L'] || this.rip.ten?.k === (R ? 'R' : 'L')) ? .001 : 1); rig.b.f1a.rotation.x = C[0] * .8; rig.b.f1b.rotation.x = C[0] * 1.05; rig.b.f2a.rotation.x = C[1] * .8; rig.b.f2b.rotation.x = C[1] * 1.05; rig.b.f1a.rotation.y = rig.b.f1a.rotation.z = 0; rig.b.ta.rotation.set(C[2] * .45, -S * C[2] * .55, 0); rig.b.tb.rotation.set(C[2] * .5, -S * C[2] * .5, 0);
      h.hq = (h.hq || new THREE.Quaternion()).copy(hq); h.tip.set(S * .027 * HS, -.004 * HS, .198 * HS).multiplyScalar(A).applyQuaternion(hq).add(wrist); h.wrist = wrist;
      if (holdG) { const G = this.pistol, u = G.userData; u.pull = vr ? trig : Math.min(1, (this.recoil || 0) * 3); close(rig.b, u.pull); place(G, wrist, hq, A); }
    }
    const L = vr ? this.left : null; if (L?.src) { this.lh.quaternion.copy(L.q); this.lh.position.copy(L.p); } else { this.lh.position.copy(this.head).add(t1.set(0, .07, .12).applyQuaternion(q)); this.lh.quaternion.slerp(q, 1 - Math.exp(-16 * dt)); } this.light.intensity = this.lamp && this.alive && this.form === 'ape' ? 30 * (this.flick ?? 1) : 0;
  }
  muzzle(p, d, G = this.pistol) { d.set(0, 0, -1).applyQuaternion(this.vr ? G.quaternion : this.camera.getWorldQuaternion(qa)); p.set(0, .046, -.255).multiplyScalar(G.scale.x).applyQuaternion(G.quaternion).add(G.position); if (!this.vr) { const h = ray(this.zone, this.head, d, 60); t1.copy(this.head).addScaledVector(d, h ? h.distance : 40); d.copy(t1).sub(p).normalize(); } }
  buzz(R, v = .5, ms = 40) { (R ? this.right : this.left).src?.gamepad?.hapticActuators?.[0]?.pulse?.(v, ms); }
}
const lathe = (pts, m, seg = 28) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), seg), m);
const metal = (c, r = .3, m = .9) => new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: r, envMap: look.env, envMapIntensity: .9 });
const worn = (m, wood = 0) => { // years of handling: grime, rubbed patches and hairline scratches, or grain for the grip
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;float wh(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5);}float wn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(wh(i),wh(i+vec3(1,0,0)),f.x),mix(wh(i+vec3(0,1,0)),wh(i+vec3(1,1,0)),f.x),f.y),mix(mix(wh(i+vec3(0,0,1)),wh(i+vec3(1,0,1)),f.x),mix(wh(i+vec3(0,1,1)),wh(i+1.),f.x),f.y),f.z);}').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (wood ? 'float g=wn(vO*vec3(420.,60.,420.)+wn(vO*90.)*3.);diffuseColor.rgb*=.55+.95*g;roughnessFactor=mix(.42,.7,g);' : 'float g=wn(vO*70.)*.6+wn(vO*190.)*.4,sc=smoothstep(.88,.98,wn(vO*vec3(1500.,1500.,70.)+wn(vO*40.)*4.));float rub=smoothstep(.52,.72,g);diffuseColor.rgb*=mix(.84,1.08,wn(vO*46.)*.6+g*.4)+sc*.1;roughnessFactor=clamp(roughnessFactor+.1*(1.-rub)+.07*g-.05*sc,.12,1.);')); };
  m.customProgramCacheKey = () => 'worn' + wood; return m;
};
export function revolver() { // a heavy old magnum. Barrel along -Z, grip at the origin
  const g = new THREE.Group(), steel = worn(metal(0x596064, .27, 1)), dark = worn(metal(0x23262a, .36, .97)), brass = worn(metal(0xa87c36, .34, 1)), black = new THREE.MeshBasicMaterial({ color: 0x030303 }), wood = worn(new THREE.MeshStandardMaterial({ color: 0x2a1108, roughness: .4, metalness: 0, envMap: look.env, envMapIntensity: .35 }), 1);
  const put = (geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, to = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); to.add(o); return o; }, bar = (pts, m, y, seg) => { const o = lathe(pts, m, seg); o.position.y = y; o.rotation.x = -Math.PI / 2; g.add(o); return o; };
  const ex = (s, d, m, bv = .0018, n = 3) => { const G = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: bv, bevelThickness: bv, bevelSegments: n, curveSegments: 18 }); G.translate(0, 0, -d / 2); G.rotateY(-Math.PI / 2); return put(G, m); }, poly = p => { const s = new THREE.Shape(); p.forEach((q, i) => i ? q.length === 2 ? s.lineTo(...q) : q.length === 4 ? s.quadraticCurveTo(...q) : s.bezierCurveTo(...q) : s.moveTo(...q)); s.closePath(); return s; }, slot = (a, b, c, d) => { const w = new THREE.Path(), r = Math.min(b - a, d - c) / 2; w.absarc(a + r, c + r, r, Math.PI * 1.5, Math.PI * .5, true); w.absarc(b - r, c + r, r, Math.PI * .5, -Math.PI * .5, true); w.closePath(); return w; };
  // barrel with a crowned, really hollow muzzle; the heavy lug underneath; the ventilated rib on top
  bar([[.0058, .16], [.0058, .249], [.0072, .2525], [.0122, .2525], [.0138, .2495], [.0138, .1], [0, .1]], steel, .046, 36); bar([[0, .165], [.0058, .165]], black, .046, 20); const lug = ex(poly([[-.107, .013], [-.107, .042], [-.24, .042], [-.24, .03], [-.232, .016, -.222, .0145]]), .0125, steel, .0032, 4); lug.name = 'lug';
  bar([[0, .2335], [.0032, .2335], [.0042, .2325], [.0042, .1], [0, .1]], dark, .0215, 16); const rib = poly([[-.1, .057], [-.247, .057], [-.247, .067], [-.1, .067]]); for (let i = 0; i < 4; i++) rib.holes.push(slot(-.236 + i * .034, -.214 + i * .034, .0592, .0636)); ex(rib, .0052, steel, .0009);
  ex(poly([[-.2, .0675], [-.242, .0675], [-.242, .0755], [-.236, .0785]]), .0022, dark, .0005); put(new THREE.BoxGeometry(.0032, .0062, .0012), new THREE.MeshStandardMaterial({ color: 0xc8230f, roughness: .5, emissive: 0x6a0d04 }), 0, .0757, -.2365, .3); // front sight, red insert
  // frame, with the window the cylinder swings in, side plate, screws and latch
  const fr = poly([[.024, .05], [.013, .0685, -.006, .0685], [-.1, .0685], [-.107, .062], [-.107, .012], [-.1, .001, -.085, .001], [-.03, -.001], [-.006, -.007, .004, -.016], [.031, -.014], [.036, .02, .024, .05]]); { const w = new THREE.Path(); w.moveTo(-.022, .0105); w.lineTo(-.088, .0105); w.lineTo(-.088, .0625); w.lineTo(-.022, .0625); w.closePath(); fr.holes.push(w); } ex(fr, .0185, steel, .0026, 4);
  ex(poly([[.022, .044], [-.012, .05], [-.016, .008], [-.004, -.004], [.024, -.006]]), .0238, dark, .0004, 1); for (const [y, z] of [[.041, .012], [.0035, .0145], [.012, -.0105]]) for (const s of [-1, 1]) { put(new THREE.CylinderGeometry(.0029, .0029, .001, 16), steel, s * .0125, y, z, 0, 0, Math.PI / 2); put(new THREE.BoxGeometry(.0004, .0008, .005), black, s * .01305, y, z, .6 + y * 40); }
  { const l = put(new THREE.CapsuleGeometry(.0036, .008, 4, 12), dark, -.0135, .034, -.013, Math.PI / 2); l.scale.x = .8; for (let i = 0; i < 5; i++) put(new THREE.BoxGeometry(.0008, .0066, .0007), steel, -.0166, .034, -.018 + i * .0024); } // cylinder latch
  put(new THREE.BoxGeometry(.017, .0055, .012), dark, 0, .0735, -.004); put(new THREE.BoxGeometry(.0036, .0036, .0122), black, 0, .0752, -.004); // rear sight
  const cyl = new THREE.Group(); g.add(cyl); cyl.position.set(0, .036, -.055); const cs = new THREE.Shape(), N = 6, Rr = .0268; for (let i = 0; i <= 96; i++) { const a = i / 96 * 6.2832, f = Math.cos(a * N) > .62 ? .0052 * Math.sqrt((Math.cos(a * N) - .62) / .38) : 0, r = Rr - f; i ? cs.lineTo(Math.cos(a) * r, Math.sin(a) * r) : cs.moveTo(r - f * 0, 0); } for (let i = 0; i < N; i++) { const a = (i + .5) / N * 6.2832, h = new THREE.Path(); h.absarc(Math.cos(a) * .0166, Math.sin(a) * .0166, .0061, 0, 6.2832, true); cs.holes.push(h); }
  const cg = new THREE.ExtrudeGeometry(cs, { depth: .057, bevelEnabled: true, bevelSize: .0013, bevelThickness: .0013, bevelSegments: 3, curveSegments: 14 }); cg.translate(0, 0, -.0285); put(cg, steel, 0, 0, 0, 0, 0, 0, cyl); put(new THREE.CylinderGeometry(.0269, .0269, .0135, 48, 1, true), steel, 0, 0, .0225, Math.PI / 2, 0, 0, cyl);
  for (let i = 0; i < N; i++) { const a = (i + .5) / N * 6.2832, b = lathe([[0, 0], [.0058, 0], [.0067, .001], [.0067, .003], [.0036, .0033], [.0031, .0027], [0, .0029]], brass, 18); b.position.set(Math.cos(a) * .0166, Math.sin(a) * .0166, .0288); b.rotation.x = Math.PI / 2; cyl.add(b); const t = lathe([[.006, 0], [.005, .006], [.0022, .0095], [0, .0098]], brass, 14); t.position.set(Math.cos(a) * .0166, Math.sin(a) * .0166, -.02); t.rotation.x = -Math.PI / 2; cyl.add(t); const c = a + Math.PI / N; put(new THREE.BoxGeometry(.0032, .0012, .0062), black, Math.cos(a) * .0269, Math.sin(a) * .0269, .0215, 0, 0, a - Math.PI / 2, cyl); }
  // walnut grip, fat enough to fill the hand, with a brass medallion each side, a steel butt and a lanyard ring
  const gp = ex(poly([[.006, -.012], [.03, -.011], [.041, -.028, .046, -.062, .059, -.092], [.061, -.104, .048, -.109], [.036, -.111, .027, -.103], [.019, -.078, .014, -.045, .006, -.012]]), .011, wood, .0088, 7); gp.name = 'grip'; for (const s of [-1, 1]) { const o = lathe([[0, 0], [.0062, 0], [.0062, .0008], [.0048, .0016], [.0045, .0011], [0, .0017]], brass, 20); o.rotation.z = -s * Math.PI / 2; o.position.set(s * .0141, -.031, .0225); g.add(o); put(new THREE.CylinderGeometry(.0026, .0026, .001, 14), dark, s * .0144, -.088, .043, 0, 0, Math.PI / 2); } put(new THREE.TorusGeometry(.0062, .0013, 8, 18), dark, 0, -.123, .047, 0, 0, 0);
  const hm = ex(poly([[-.006, -.008], [.008, -.008], [.012, .01, .012, .017, .021, .021], [.0275, .0245], [.0265, .0285], [.004, .027, -.004, .016, -.006, -.008]]), .0062, dark, .0011); hm.position.set(0, .042, .016); for (let i = 0; i < 4; i++) put(new THREE.BoxGeometry(.0084, .0007, .0009), black, 0, .0272 - i * .0006, .0245 - i * .0022, .5, 0, 0, hm);
  // oval trigger guard with room for a gorilla's finger, and the trigger on its own pivot
  { const P = []; for (let i = 0; i < 28; i++) { const a = i / 28 * 6.2832; P.push(V3(0, -.0215 + Math.sin(a) * .0235, -.03 + Math.cos(a) * .0335)); } const o = put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P, true), 72, .0027, 10, true), steel); o.scale.x = 1.7; o.name = 'guard'; }
  const tr = new THREE.Group(); tr.position.set(0, .002, -.004); g.add(tr); { const o = put(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V3(0, 0, 0), V3(0, -.012, .004), V3(0, -.029, -.007)), 14, .0024, 9), dark, 0, 0, 0, 0, 0, 0, tr); o.scale.x = 1.9; }
  const flash = new THREE.Mesh(new THREE.IcosahedronGeometry(.05, 1), new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); flash.scale.set(1, 1, 2.4); flash.position.set(0, .046, -.32); flash.visible = false; flash.name = 'flash'; g.add(flash); Object.assign(g.userData, { cyl, H: hm, flash, tr, spin: 0, cock: 0 }); return g;
}
export function gunTick(G, dt) { const u = G.userData; u.f = Math.max(0, (u.f || 0) - dt * 14); u.flash.visible = u.f > .05; u.flash.scale.set(.5 + u.f * 2, .5 + u.f * 2, 1 + u.f * 5); u.spinV = damp(u.spinV || 0, 0, 1.7, dt); u.spin += u.spinV * dt; u.at = damp(u.at || 0, u.to || 0, 18, dt); u.cyl.rotation.z = u.spin + u.at; u.cock = damp(u.cock, u.cockTo || 0, 26, dt); u.H.rotation.x = u.cock * .75; u.tr.rotation.x = -(u.pull || 0) * .3; }
export function potato() { // a boiled potato somebody taped a fuse to
  const g = new THREE.Group(), geo = new THREE.SphereGeometry(1, 56, 40), p = geo.attributes.position, v = V3(), c = new Float32Array(p.count * 3), n = (x, y, z) => Math.sin(x * 3.1 + 1.3) * Math.sin(y * 2.7 + .4) * Math.sin(z * 3.3 + 2.1), eyes = [[.6, .5, .6], [-.7, .2, .65], [.2, -.6, .75], [-.3, .8, -.5], [.8, -.3, -.5], [-.6, -.6, -.45], [.1, .3, -.95], [.95, .1, .1]].map(e => V3(...e).normalize());
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); let d = 1 + .1 * n(v.x, v.y, v.z) + .035 * n(v.x * 3, v.y * 3, v.z * 3 + 1), k = 1; for (const e of eyes) { const q = Math.max(0, 1 - v.distanceTo(e) / .2); d -= .09 * q * q; k -= .6 * q; } const s = .5 + .5 * Math.sin(v.x * 23 + v.y * 31) * Math.sin(v.z * 29 + v.y * 11); k *= .72 + .28 * s; c[i * 3] = .125 * k; c[i * 3 + 1] = .056 * k; c[i * 3 + 2] = .017 * k; p.setXYZ(i, v.x * d * .062, v.y * d * .054, v.z * d * .085); }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); geo.computeVertexNormals(); const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, emissive: 0xff2a08, emissiveIntensity: 0 }); g.add(new THREE.Mesh(geo, skin));
  const tape = new THREE.Mesh(new THREE.TorusGeometry(.0585, .0075, 8, 40), new THREE.MeshStandardMaterial({ color: 0x43484a, roughness: .5, metalness: .2 })); tape.scale.set(1.02, .9, 1.7); g.add(tape);
  const crv = new THREE.CatmullRomCurve3([V3(0, .04, .0), V3(.004, .075, .006), V3(-.01, .098, .02), V3(.012, .118, .03)]), fuse = new THREE.Mesh(new THREE.TubeGeometry(crv, 20, .0042, 7), new THREE.MeshStandardMaterial({ color: 0x3a2f1a, roughness: .9 })); g.add(fuse); const L = new THREE.Mesh(new THREE.IcosahedronGeometry(.012, 1), new THREE.MeshBasicMaterial({ color: 0xffc060 })); L.position.set(.012, .13, .03); g.add(L); Object.assign(g.userData, { skin, L, tip: L.position, fl: 1 }); return g;
}
