// Apes (bots, remote players) and monsters: procedural animation + AI.
import { close, open } from './grip.js';
import { THREE, V3, Rig, rand, pick, clamp, damp, snd, los, ray, findPath, gridLos, randomSpot, pushOut, charMat } from './engine.js';
import { Rip } from './rip.js';
const UP = V3(0, 1, 0), t1 = V3(), t2 = V3(), t3 = V3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), eu = new THREE.Euler(), M4 = new THREE.Matrix4();
const ang = a => Math.atan2(Math.sin(a), Math.cos(a));
export const COLORS = { PLUM: 0x8c7183, CHERRY: 0xf01020, PINE: 0x14dc28, FROST: 0x12dcdc, SNOW: 0xf2f2f2, COAL: 0x3c3c44, GOLD: 0xffb820, GINGER: 0xf07020, MINT: 0x7fe0b8, ROSE: 0xff5aa8, NAVY: 0x1010e8, COCOA: 0x8a5030 };
class Walker { // shared path following
  constructor(z) { this.zone = z; this.pos = V3(); this.vel = V3(); this.yaw = 0; this.path = []; this.rp = rand(.4); this.stuck = 0; }
  goto(p, dt, speed, turn = 7) { if (!p) return;
    if ((this.rp -= dt) < 0) { this.rp = rand(.35, .6); this.path = gridLos(this.zone, this.pos, p) ? [p.clone()] : findPath(this.zone, this.pos, p); }
    while (this.path.length > 1 && Math.hypot(this.path[0].x - this.pos.x, this.path[0].z - this.pos.z) < .5) this.path.shift();
    const w = this.path[0]; let vx = 0, vz = 0; if (w) { const dx = w.x - this.pos.x, dz = w.z - this.pos.z, d = Math.hypot(dx, dz); if (d > .12) { vx = dx / d * speed; vz = dz / d * speed; } }
    this.vel.x = damp(this.vel.x, vx, this.acc || 7, dt); this.vel.z = damp(this.vel.z, vz, this.acc || 7, dt); this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    if (Math.hypot(vx, vz) > .2) this.face(Math.atan2(vx, vz), dt, turn); return Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
  }
  face(a, dt, k = 7) { this.yaw += ang(a - this.yaw) * (1 - Math.exp(-k * dt)); }
}

/* ---------- apes ---------- */
export const APE = 1.2, SIT = -.046, LOW = .075, TALL = (.639 + LOW) * APE; // SIT = where the seat of the body is, LOW = how far above the floor the arms carry the model's own zero, TALL = eye height then
export class Ape extends Walker {
  constructor(z, name, color, kind = 'ape') {
    super(z); this.rig = new Rig(kind, APE); this.root = this.rig.root; this.name = name; this.setColor(color); this.hp = 100; this.alive = true; this.ph = rand(6); this.head = V3(); this.look = 0; this.hL = V3(); this.hR = V3(); this.aim = null; this.punch = 0; this.think = 0; this.goal = null; this.off = rand(60); this.form = 'ape'; this.inn = true; this.rip = new Rip(this);
  }
  setColor(c) { this.color = new THREE.Color(c); this.rig.u.uTint.value.copy(this.color); }
  setForm(f) { if (f === this.form) return; this.form = f; if (this.mon) { this.mon.root.removeFromParent(); this.mon = null; } if (f !== 'ape') { this.mon = new Monster(this.zone, f, this.pos, 1); this.mon.root.traverse(o => o.frustumCulled = false); this.root.parent?.add(this.mon.root); } }
  blood(v, p) { this.rig.u.uBlood.value = Math.min(1, v); if (p) this.rig.u.uSoak.value.set(...p); }
  wound(gore, cut) { // dead in the chair with the face still on: a hole through the forehead, or an open throat
    if (this.corpse) return; this.corpse = true; this.slump = .001; this.blood(.72, cut ? [0, .46, .08] : [0, .7, .0]); const L = this.hurtM = [], put = (g, m, x, y, z, sx, sy, sz, rx = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.x = rx; this.rig.b.head.add(o); L.push(o); return o; };
    if (this.rip.o.H) return; const [g, d] = gore.pieces[4], sm = () => { const m = charMat(d); for (const k of ['uPA', 'uPC', 'uPD']) m.userData.u[k] = this.rig.u[k]; return m; };
    if (cut) put(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshStandardMaterial({ color: 0x3a0205, roughness: .15, emissive: 0x160001 }), 0, .012, .062, .062, .011, .034); else { put(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshStandardMaterial({ color: 0x180103, roughness: .2 }), .006, .196, .1295, .0125, .0135, .008); put(new THREE.TorusGeometry(1, .34, 8, 18), new THREE.MeshStandardMaterial({ color: 0x5a0508, roughness: .25 }), .006, .196, .1305, .0135, .0145, .008); put(g, sm(), 0, .17, -.155, 1, .7, 1, -1.75); }
  }
  regrow() { this.rip.reset(); for (const o of this.hurtM || []) { o.removeFromParent(); o.material.dispose(); } this.hurtM = null; this.corpse = false; this.slump = 0; this.blood(0); }
  // lv = how loud their voice is right now. The mouth follows every syllable; the eyes stay wide until they stop talking.
  speak(dt) {
    let v = this.alive && !this.corpse ? this.lv || 0 : 0; if (this.gab > 0) { this.gab -= dt; v = Math.max(v, .25 + .75 * Math.abs(Math.sin(this.gab * 13) * Math.sin(this.gab * 5.3 + 1))); }
    this.hush = v > .06 ? .45 : (this.hush || 0) - dt; const wide = this.corpse ? 0 : this.hush > 0 ? 1 : 0; this.mo = damp(this.mo || 0, Math.min(1, Math.sqrt(v) * 1.1) * (v > .03 ? 1 : 0), v > (this.mo || 0) ? 34 : 18, dt); this.wide = damp(this.wide || 0, wide, wide ? 16 : 7, dt); this.rig.u.uTalk.value.set(this.mo, this.wide);
  }
  anim(dt) { // no legs: two long arms carry the body
    const r = this.rig, b = r.b, sp = Math.hypot(this.vel.x, this.vel.z), run = clamp(sp / 4.5, 0, 1), W = this.pose, sit = this.seat;
    this.speak(dt); if (this.mode === 2 && this.alive) return this.rag(dt); if (this.mon) { const m = this.mon; m.say = this.mo; m.zone = this.zone; m.pos.set(this.pos.x, 0, this.pos.z); m.lift = Math.max(0, this.pos.y); m.vel.copy(this.vel); m.yaw = this.yaw; m.tgt = null; m.state = this.speedy ? 'chase' : 'roam'; m.hands = W && !W.free ? W : null; m.t += dt; m.anim(dt); this.root.visible = false; this.head.set(this.pos.x, this.pos.y + 1.95, this.pos.z); return; }
    this.ph += dt * (1.5 + sp * 1.75); const s = Math.sin(this.ph), T = performance.now() / 1000 + this.off, br = Math.sin(T * 1.7);
    let y = this.pos.y + LOW * APE, bob = 0; /* the body glides level: only the arms work */ if (W) { y = W.H.y - .639 * APE; bob = 0; } if (sit) { y = sit.y + .02 + SIT * APE; bob = 0; } else if (W && this.sitAt) y = clamp(y, this.sitAt.y + .02 + SIT * APE, this.sitAt.y + .16 + SIT * APE);
    const tuck = W ? clamp((-y - .05) / APE, 0, .15) : 0; /* low to the ground the belly tucks up instead of sinking in */ const fw = sit || this.sitAt ? .045 : 0; this.root.position.set(this.pos.x + Math.sin(this.yaw) * fw, y, this.pos.z + Math.cos(this.yaw) * fw); this.root.rotation.y = this.yaw; b.root.position.y = b.root.userData.r.y + bob + tuck; b.chest.position.y = b.chest.userData.r.y - tuck;
    const lean = W || sit ? 0 : run * .42, sl = this.slump ? (this.slump = Math.min(1, this.slump + dt * 1.6), this.slump * this.slump) : 0; b.root.rotation.set(lean - sl * .14, 0, 0); b.chest.rotation.set(lean * .3 - sl * .16, sit && this.lookY && !sl ? this.lookY * .3 : 0, sl * .12);
    let hy = this.lookY || 0, hp = -lean * 1.2 + Math.sin(T * .7) * .05; if (W) { hy = clamp(ang(W.y - this.yaw), -1.3, 1.3); hp = -W.p; } this.hy = damp(this.hy || 0, hy, 12, dt); if (sl) b.head.rotation.set(sl * .02, this.hy * (1 - sl), sl * .5, 'YXZ'); else b.head.rotation.set(hp + (this.nodX || 0), this.hy, W ? 0 : Math.sin(T * .5) * .04 + (this.rollZ || 0), 'YXZ'); b.jaw.rotation.x = damp(b.jaw.rotation.x, sl ? .5 : this.yell > 0 ? .55 : .02 * br + this.mo * .22, 26, dt); if (this.yell > 0) this.yell -= dt;
    for (const [S, k] of [['L', 1], ['R', -1]]) {
      const p = this.ph + (k > 0 ? 0 : 1.25), st = Math.sin(p), lift = Math.max(0, Math.cos(p)) * run, h = S === 'L' ? this.hL : this.hR; let hq = null;
      t1.set(k * (.36 + .04 * run), .043 - LOW + lift * .24, .1 + st * .3 * run); let flat = 1; if (sit) { t1.set(k * .2 + Math.sin(T * .6 + k) * .015, .3, .36 + Math.sin(T * .43 + k) * .02); if (this.fear) { t1.set(k * .16, .48 + .01 * Math.sin(T * 23), .28); flat = -.5; } }
      if (this.reach?.[S]) { t1.copy(this.reach[S]); flat = this.reach.f; const o = this.reach.palm; if (o) { t2.set(0, 1, 0).addScaledVector(o, -o.y).normalize(); t3.copy(o).negate(); hq = qb.setFromRotationMatrix(M4.makeBasis(V3().crossVectors(t3, t2), t3, t2)).multiply(qa.setFromAxisAngle(UP, k * -1.5708)); } } // palm flat against something, fingers up
      if (this.hung) { t1.set(k * (.4 + .06 * Math.sin(T * 9 + k)), .46 + .13 * Math.sin(T * 11 + k * 2), .16 + .1 * Math.sin(T * 13 + k)); flat = -.3; } // held up in the air, thrashing
      if (this.aim && S === 'R' && (!W || W.free)) { t1.copy(this.aim).sub(this.root.position).applyAxisAngle(UP, -this.yaw).divideScalar(APE); t2.set(-.1, .43, .02); t1.sub(t2).normalize(); t3.copy(t1); hq = qb.setFromUnitVectors(t2.set(-1, 0, 0), t3); hq.multiply(qa.setFromAxisAngle(t2.set(1, 0, 0), 1.4)); t1.multiplyScalar(.44).add(t2.set(-.1, .43, .02)); }
      if (this.hugs) t1.set(k * .13, .5 + Math.sin(T * 31 + k) * .008, .46); if (this.punch > 0 && S === 'R') t1.set(-.08, .44, .5 * Math.sin(this.punch / .3 * 3.14) + .1);
      const hold = this.rip.o, mine = o => hold[o] === 1; if ((S === 'R' && (mine('L') || (mine('H') && hold.by === 'R'))) || (S === 'L' && (mine('R') || (mine('H') && hold.by === 'L')))) { if (mine('H')) t1.set(k * .1, .62, .2); else t1.set(k * .17, .43, .33); flat = 1; hq = null; } if (sl) t1.set(k * (.2 + .13 * sl), .3 * (1 - sl) - .03 * sl, .36 * (1 - sl) + .03);
      if (W && !W.free && !sl) { t1.copy(W[S]).sub(this.root.position).applyAxisAngle(UP, -this.yaw).divideScalar(APE); if (W['q' + S]) hq = qb.setFromAxisAngle(UP, -this.yaw).multiply(W['q' + S]).multiply(qa.setFromAxisAngle(UP, k * -1.5708)); }
      h.lerp(t1, 1 - Math.exp(-(W && !W.free ? 40 : 22) * dt)); const q = r.ik('uarm' + S, 'larm' + S, 'hand' + S, h, this.sitAt && !sl ? t3.set(k * .3, -.8, -.35) : t3.set(k * (.42 - .2 * clamp((h.y - .12) / .3, 0, 1)), -.25 - .9 * clamp((h.y - .12) / .3, 0, 1), -.8 + .5 * clamp((h.y - .12) / .3, 0, 1))); /* at the table elbows hang down, out of the neighbours */
      hq ??= qb.setFromEuler(eu.set((flat < 0 ? -1.1 : lift * .7) * 1, k * -1.35, 0, 'YXZ')); b['hand' + S].quaternion.copy(q).invert().multiply(hq); r.untwist(S, 'x');
      if (S === 'R') { this.gk = damp(this.gk || 0, this.armed ? 1 : 0, 14, dt); if (this.gk > .004) close(b, 0, true, this.gk); else if (this.gk0) open(b); this.gk0 = this.gk > .004; }
    }
    if (this.punch > 0) this.punch -= dt; if (W) this.head.copy(W.H); else this.head.set(0, .63, .06).applyAxisAngle(t1.set(1, 0, 0), lean * .8).multiplyScalar(APE).applyAxisAngle(UP, this.yaw).add(this.root.position).setY(y + (.63 * APE) + bob * APE - lean * .1); r.light(dt, this.zone);
    if (run > .3 && this.pos.y < .3) { const c = Math.floor(this.ph / 3.1416); if (c !== this.sc) { this.sc = c; snd.tap(this.pos, .7); } }
  }
  // nobody home: the arms and the head swing and drag behind wherever the body is taken
  rag(dt) {
    const r = this.rig, b = r.b, G = this.root, l = this.lie = damp(this.lie ?? 0, this.held || !this.down ? 0 : 1, this.held ? 9 : 6, dt), h = Math.min(dt, .033), sp = this.vel, sw = Math.sin(performance.now() / 700 + this.off) * .06; b.root.position.copy(b.root.userData.r); b.chest.position.copy(b.chest.userData.r); b.root.rotation.set(0, 0, 0); b.chest.rotation.set(.12 * (1 - l), 0, sw * (1 - l));
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), f = clamp((sp.x * sy + sp.z * cy) * .13, -.7, .7), s = clamp((sp.x * cy - sp.z * sy) * .13, -.7, .7); this.sf = damp(this.sf || 0, f, 5, dt); this.ss = damp(this.ss || 0, s, 5, dt); G.rotation.set(-1.45 * l + this.sf * (1 - l), this.yaw, -this.ss * (1 - l), 'YXZ'); G.position.set(this.pos.x, this.pos.y + LOW * APE * (1 - l) + .2 * l, this.pos.z); G.updateMatrixWorld(true);
    b.head.rotation.set(.62 * (1 - l) - this.sf * .5 + .05 * l, 0, sw + this.ss * .5 + .42 * l * (this.off > 30 ? 1 : -1), 'YXZ'); b.jaw.rotation.x = .16; this.rig.u.uTalk.value.set(0, 0);
    for (const [S, k] of [['L', 1], ['R', -1]]) { const R = (this.rp2 ??= {})[S] ??= { p: V3(this.pos.x, this.pos.y + .3, this.pos.z), v: V3() }, sh = t2.copy(r.rest['uarm' + S]).applyMatrix4(G.matrixWorld), L = .6 * APE; R.v.y -= 11 * h; R.v.multiplyScalar(Math.exp(-1.6 * h)); const o = t3.copy(R.p); R.p.addScaledVector(R.v, h); const d = t1.subVectors(R.p, sh), n = d.length(); if (n > L) R.p.copy(sh).addScaledVector(d, L / n); if (n > 4) R.p.copy(sh).setY(sh.y - L); R.p.y = Math.max(R.p.y, this.pos.y + .07); if (l > .5) { const g = t1.set(k * .46, .3, .02).applyMatrix4(G.matrixWorld); R.p.x += (g.x - R.p.x) * Math.min(1, h * 3); R.p.z += (g.z - R.p.z) * Math.min(1, h * 3); } R.v.subVectors(R.p, o).divideScalar(h || .016).clampLength(0, 8);
      r.ik('uarm' + S, 'larm' + S, 'hand' + S, G.worldToLocal(t1.copy(R.p)), t3.set(k * .7, .1, -.5)); b['hand' + S].quaternion.identity(); r.untwist(S, 'x'); }
    this.head.set(0, .63, .06).applyMatrix4(G.matrixWorld); r.light(dt, this.zone);
  }
  chestPos(o = V3()) { return o.copy(this.head).setY(this.head.y - (this.mon ? .7 : .42)); }
}

/* ---------- monsters ---------- */
export const KINDS = { buttons: { title: 'BUTTONS', walk: 1.6, run: 5.1, reach: 1.9, h: 1.95, sight: 17, legs: ['L', 'R'], stride: .85, voice: .7, w: 1.3, face: 1.99 },
  violet: { title: 'THE MONSTER', walk: 1.6, run: 5.1, reach: 1.9, h: 1.95, sight: 17, stride: .85, voice: 1.1, w: .1, face: 1.95, float: 1 }, // a player wears this one: no legs, it goes on its hands
  nutcracker: { title: 'THE NUTCRACKER', walk: 1.5, run: 4.5, reach: 1.9, h: 1.98, sight: 17, legs: ['L', 'R'], stride: .8, voice: .85, w: 1.4, face: 1.93, stiff: 1, size: 1.25 },
  stilts: { title: 'STILTS', walk: 1.9, run: 7.4, reach: 1.9, h: 1.05, sight: 22, legs: ['L', 'R'], stride: 1.25, voice: 1.35, w: 1.7, face: 2.1, sprint: 1, crawl: 1, size: 1.32 },
  // only in the sandbox: somebody is always inside these
  tatter: { title: 'TATTER', walk: 1.6, run: 5.1, reach: 1.9, h: 1.95, sight: 17, stride: .85, voice: 1.3, w: .1, face: 1.98, float: 1 },
  krampus: { title: 'KRAMPUS', walk: 1.6, run: 5.1, reach: 1.9, h: 1.95, sight: 17, stride: .85, voice: 0.7, w: .1, face: 2.1, float: 1 },
  cyclops: { title: 'ONE-EYE', walk: 1.6, run: 5.1, reach: 1.9, h: 1.95, sight: 17, stride: .85, voice: 0.9, w: .1, face: 1.95, float: 1 },
  rot: { title: 'ROT', walk: 1.6, run: 5.1, reach: 1.9, h: 1.95, sight: 17, stride: .85, voice: 0.8, w: .1, face: 1.86, float: 1 },
  mimic: { title: 'MIMIC', walk: 1.6, run: 5.1, reach: 1.9, h: 1.95, sight: 17, stride: .85, voice: 1.2, w: .1, face: 1.8, float: 1 },
  stone: { title: 'STONE', walk: 1.6, run: 5.1, reach: 1.9, h: 1.95, sight: 17, stride: .85, voice: 0.55, w: .1, face: 1.9, float: 1 },
  kaiju: { title: 'KAIJU', walk: 1.6, run: 5.1, reach: 1.9, h: 1.95, sight: 17, stride: .85, voice: 0.5, w: .1, face: 2.05, float: 1 } };
export const FORMS = Object.keys(KINDS); // the order goes over the network
// the purple light that hangs round it
let aura; const haze = () => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 6, 64, 64, 64); g.addColorStop(0, 'rgba(150,90,255,.42)'); g.addColorStop(.45, 'rgba(110,50,220,.16)'); g.addColorStop(1, 'rgba(80,20,180,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }); };
export class Monster extends Walker {
  constructor(z, kind, p, size) {
    super(z); this.kind = kind; this.k = KINDS[kind]; this.size = size || this.k.size || 1; if (size && this.k.crawl) this.rear = true; this.rig = new Rig(kind, this.size); this.root = this.rig.root; this.pos.copy(p); this.state = 'roam'; this.goal = null; this.t = rand(9); this.lost = 0; this.cool = 1.5; this.att = 0; this.voiceT = rand(3, 9); this.jaw = 0; this.eye = V3(); this.speedK = 1; this.dash = 0;
    this.feet = []; const b = this.rig.rest;
    if (this.k.legs) for (const l of this.k.legs) for (const S of typeof l === 'number' ? ['L', 'R'] : ['']) { const n = typeof l === 'number' ? ['u' + l + S, 'l' + l + S, 'e' + l + S] : ['uleg' + l, 'lleg' + l, 'foot' + l]; const h = b[n[2]].clone(); this.feet.push({ n, home: h, w: this.toW(h, V3()), a: V3(), t: 1, g: typeof l === 'number' ? (l + (S === 'L')) % 2 : l === 'L' ? 0 : 1, s: Math.sign(h.x) }); }
    this.lift = 0; this.sway = rand(9);
    if (kind === 'violet') { const o = new THREE.Sprite(aura ??= haze()); o.scale.setScalar(3); o.position.set(0, 1.5, -.1); this.root.add(o); }
  }
  toW(l, o) { return o.copy(l).multiplyScalar(this.size).applyAxisAngle(UP, this.yaw).add(t3.set(this.pos.x, 0, this.pos.z)); }
  toM(w, o) { return o.copy(w).sub(t3.set(this.pos.x, 0, this.pos.z)).applyAxisAngle(UP, -this.yaw).divideScalar(this.size); }
  face3(o = V3()) { const h = this.rig.rest.head || this.rig.rest.b0; return o.set(0, h.y, h.z + .35).multiplyScalar(this.size).applyAxisAngle(UP, this.yaw).add(this.pos); }
  // someone sitting on a gallery out of reach: jump up there, swing, and drop back down
  up(dt) {
    const v = this.tgt; if (!v) return false; const high = v.pos.y > 2 && Math.hypot(v.pos.x - this.pos.x, v.pos.z - this.pos.z) < 8; this.wait = high ? (this.wait || 0) + dt : 0; if (this.wait < 3.5) return false;
    this.wait = 0; const d = t1.subVectors(this.pos, v.pos).setY(0).normalize(); this.leap = { t: 0, a: this.pos.clone(), y0: this.lift, b: v.pos.clone().addScaledVector(d, 1.1), y1: v.pos.y, v, go: 1 }; snd.roar(this.eye, 1.1); return true;
  }
  leaping(dt, G) {
    const l = this.leap; l.t += dt; const k = Math.min(1, l.t / .75), e = k * k * (3 - 2 * k); this.pos.x = l.a.x + (l.b.x - l.a.x) * e; this.pos.z = l.a.z + (l.b.z - l.a.z) * e; this.lift = l.y0 + (l.y1 - l.y0) * e + Math.sin(k * 3.14) * 1.1; this.vel.set(0, 0, 0); if (l.go) this.face(Math.atan2(l.v.pos.x - this.pos.x, l.v.pos.z - this.pos.z), dt, 12);
    if (k < 1) return; if (!l.land) { l.land = 1; snd.step(this.pos, 1.4); } if (!l.go) { this.lift = 0; this.leap = null; return; }
    if (l.t > 1.25 && !l.hit) { l.hit = 1; this.att = .6; if (l.v.alive && l.v.pos.distanceTo(t2.set(this.pos.x, this.lift, this.pos.z)) < 2.3) { G.onKill(this, l.v); } }
    if (l.hit) this.att -= dt; if (l.t > 2.6) { this.att = 0; const c = randomSpot(this.zone, this.pos, 0); let b = c; for (let i = 0; i < 40; i++) { const s = randomSpot(this.zone); if (s.distanceTo(t2.set(this.pos.x, 0, this.pos.z)) < b.distanceTo(t2)) b = s; } this.leap = { t: 0, a: this.pos.clone(), y0: this.lift, b, y1: 0, v: l.v }; this.state = 'roam'; this.goal = null; }
  }
  ai(dt, G) { // G: {targets, onKill, alert, peace, frozen}
    this.t += dt; const k = this.k; this.cool -= dt; this.eye.set(this.pos.x, k.h * this.size + this.lift, this.pos.z); if (this.leap) return this.leaping(dt, G); if (k.crawl && (this.att > 0 || this.state === 'feed')) { this.hp = 0; this.lift = damp(this.lift, 0, 12, dt); if (this.pin) { const f = 1 - Math.exp(-9 * dt), x = this.pin.x - Math.sin(this.yaw) * .92, z = this.pin.z - Math.cos(this.yaw) * .92; this.pos.x += (x - this.pos.x) * f; this.pos.z += (z - this.pos.z) * f; t1.set(this.pos.x, .75, this.pos.z); if (pushOut(this.zone, t1, .4)) { this.pos.x = t1.x; this.pos.z = t1.z; } } }
    if (this.att > 0) { this.att -= dt; this.vel.multiplyScalar(Math.exp(-6 * dt)); if (this.victim) this.face(Math.atan2(this.victim.pos.x - this.pos.x, this.victim.pos.z - this.pos.z), dt, 14); if (this.att < .45 && this.victim) { const v = this.victim; this.victim = null; if (v.alive && Math.hypot(v.pos.x - this.pos.x, v.pos.z - this.pos.z) < k.reach * this.size + .9 && Math.abs(v.head.y - k.h * this.size) < 2) { G.onKill(this, v); this.state = 'feed'; this.feed = k.crawl ? 4.3 : 2.2; this.pin = k.crawl ? v.pos.clone() : null; } } return; }
    if (this.state === 'feed') { this.vel.set(0, 0, 0); if ((this.feed -= dt) < 0) { this.state = 'roam'; this.goal = null; this.pin = null; } return; }
    let best = null, bd = 1e9;
    if (!G.peace) for (const a of G.targets) {
      if (!a.alive || a.hidden) continue; const d = Math.hypot(a.pos.x - this.pos.x, a.pos.z - this.pos.z); let n = false;
      if (k.hear) n = d < k.hear * clamp((a.noise ?? .8), 0, 1.4) || d < 1.1;
      else { const rng = k.sight * (a.lamp === false ? .7 : 1) * (this.state === 'chase' ? 1.3 : 1); if (d < rng) { const f = Math.cos(ang(Math.atan2(a.pos.x - this.pos.x, a.pos.z - this.pos.z) - this.yaw)); if ((f > .2 || d < 3.2 || this.state === 'chase') && los(this.zone, this.eye, a.head)) n = true; } }
      if (n && d < bd) { bd = d; best = a; }
    }
    if (best) { if (this.state !== 'chase') { this.state = 'chase'; if (!G.quiet) { snd.scream(this.eye); snd.play('laugh', this.eye, { v: 1.2, rate: .7, ref: 3 }); } G.alert(this, best); } this.tgt = best; this.last = best.pos.clone(); this.lost = 0; }
    else if (this.state === 'chase' && (this.lost += dt) > (k.hear ? 2.2 : 3.5)) { this.state = 'search'; this.gn = -1; this.spring = k.sprint ? 0 : 7; this.wind = 0; this.sT = 6; this.goal = this.last; this.tgt = null; }
    let sp = k.walk, goal;
    if (this.state === 'chase') {
      sp = k.run; goal = this.tgt && this.lost < 1.2 ? this.tgt.pos : this.last;
      if (this.zone.name !== 'den' && this.up(dt)) return;
      if (k.sprint) { // screams on the spot, sprints flat out for a few seconds, then has to get its breath back
        this.spring = (this.spring ?? 0) - dt; if (this.spring < 0) { this.gear = ['wind', 'go', 'rest'][this.gn = ((this.gn ?? -1) + 1) % 3]; this.spring = [.95, 4.2, 3.2][this.gn]; if (this.gn === 0) snd.scream(this.eye, 1.3); if (this.gn === 2) snd.play('breath', this.eye, { v: 1.2, rate: .7, ref: 3 }); }
        sp = this.gear === 'wind' ? 0 : this.gear === 'rest' ? 1.5 : k.run;
      } else { this.spring = (this.spring ?? 7) - dt; if (this.spring < 0) { sp = 0; if (!this.wind) { this.wind = 1; snd.play('spin', this.eye, { v: 1.4, rate: .7, ref: 3 }); } if (this.spring < -1.7) { this.spring = 7; this.wind = 0; snd.play('servo', this.eye, { v: 1, ref: 3 }); } } }
      if (best && bd < k.reach * this.size && this.cool < 0 && Math.abs(best.head.y - k.h * this.size) < 2) { this.att = .85; this.victim = best; this.cool = 1.6; snd.roar(this.eye, k.voice * 1.2, .8); }
    } else if (this.state === 'search') { sp = k.walk * 1.7; goal = this.goal; if ((this.sT -= dt) < 0) { this.state = 'roam'; this.goal = null; } else if (Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z) < 1) this.goal = randomSpot(this.zone); }
    else { if (!this.goal || Math.hypot(this.goal.x - this.pos.x, this.goal.z - this.pos.z) < 1 || (this.gt -= dt) < 0) { this.gt = 22; const near = Math.random() < .45 && G.targets.length ? pick(G.targets) : null; this.goal = near ? randomSpot(this.zone, near.pos, 0) : randomSpot(this.zone, this.pos, 8); if (near) for (let i = 0; i < 12; i++) { const s = randomSpot(this.zone); if (s.distanceTo(near.pos) < this.goal.distanceTo(near.pos) && s.distanceTo(near.pos) > 6) this.goal = s; } } goal = this.goal; }
    if (k.crawl) { // it moves in jumps: gathers itself, leaps, comes down on all fours
      this.acc = 15; const ch = this.state === 'chase', G0 = .32; if (sp > 0 || (this.hp || 0) % 1 > G0) this.hp = ((this.hp || 0) + dt / (ch ? .74 : 1.3)) % 1; else this.hp = 0; const air = this.hp > G0, q = (this.hp - G0) / (1 - G0); this.lift = air ? (ch ? .85 : .6) * 4 * q * (1 - q) : 0; sp *= air ? 1.4 : .16; }
    this.goto(goal, dt, sp * this.speedK, 5); if (!this.lift || k.crawl) for (const y of [1.1, 1.8]) { t1.set(this.pos.x, y, this.pos.z); if (pushOut(this.zone, t1, .4)) { this.pos.x = t1.x; this.pos.z = t1.z; } 
      if (k.crawl) for (const f of [.84, -.52]) { const x = Math.sin(this.yaw) * f, z = Math.cos(this.yaw) * f; t1.set(this.pos.x + x, .75, this.pos.z + z); if (pushOut(this.zone, t1, .36)) { this.pos.x = t1.x - x; this.pos.z = t1.z - z; } } } // shoulders, and a crawler's head and hips, stay out of walls
    if ((this.voiceT -= dt) < 0) { this.voiceT = rand(6, 14); Math.random() < .5 ? snd.play('servo', this.eye, { v: .9, ref: 3 }) : snd.moan(this.eye, k.voice); }
  }
  // on all fours: it crouches, springs, tucks in the air and lands with everything it weighs. On top of someone it pounds them with both fists
  crawl(dt) {
    const r = this.rig, b = r.b, T = this.t, R = this.zone, L = this.lift, vl = (L - (this.ol ?? L)) / Math.max(dt, .001); this.ol = L; this.vl = damp(this.vl || 0, clamp(vl, -5, 5), 20, dt);
    const feed = this.state === 'feed', A = this.att > 0 ? Math.sin(clamp(1 - this.att / .85, 0, 1) * 3.14) : 0, wind = this.state === 'chase' && this.gear === 'wind', air = clamp(L / .3, 0, 1), rise = clamp(this.vl / 2.5, -1, 1) * air;
    if (L > .22) this.up1 = true; if (this.up1 && L < .1) { this.up1 = false; this.sq = 1; const p = this.toW(t1.set(0, .1, 0), V3()); snd.stomp(p, 1.35); snd.play('mtl', p, { v: 1.1, rate: .6, rev: .5, ref: 3.5 }); } this.sq = damp(this.sq || 0, 0, 7, dt); const sq = this.sq;
    this.fd = feed ? (this.fd || 0) + dt : 0; if (feed) this.t += dt; const on = this.fd > .55, pf = on ? (this.fd - .55) / .36 : 0, ps = Math.floor(pf) % 2 ? 1 : -1, pu = pf % 1; if (feed && on && Math.floor(pf + .22) !== this.pn) { this.pn = Math.floor(pf + .22); if (this.fd < 3.9) { this.hitN = (this.hitN || 0) + 1; const p = this.toW(t1.set(0, .15, .8), V3()); snd.stomp(p, 1.2); snd.play('punch', p, { v: 1.4, rate: .8, ref: 3 }); snd.play('squish', p, { v: 1, ref: 2.5 }); if (this.onHit) this.onHit(p, this.fd); } }
    this.jaw = damp(this.jaw, A > 0 || wind || feed ? .5 : this.state === 'chase' ? .3 : .05, 9, dt); const look = feed ? 0 : this.tgt ? clamp(ang(Math.atan2(this.tgt.pos.x - this.pos.x, this.tgt.pos.z - this.pos.z) - this.yaw), -.9, .9) : Math.sin(T * .6) * .5;
    this.root.position.set(this.pos.x, L, this.pos.z); this.root.rotation.y = this.yaw; const fs = this.fs = damp(this.fs || 0, feed ? 1 : 0, 9, dt), up = Math.max(A, wind ? .55 : 0), tilt = 1.2 - up * .55 - rise * .3 - fs * .38, slam = on ? Math.max(0, Math.cos(pu * 6.283)) * .1 : 0, breathe = Math.sin(T * 1.6);
    b.root.position.set(0, .56 + .02 * breathe + up * .1 - sq * .17 + fs * .08 - slam * .5, -.42 + A * .2); b.root.rotation.set(tilt + slam, on ? ps * .16 * Math.cos(pu * 6.283) : 0, 0); b.chest.rotation.set(.05 * breathe + sq * .12, 0, Math.sin(T * .9) * .05);
    b.neck.rotation.set(-.35 * (tilt / 1.2) - sq * .1 + fs * .35, look * .25, look * -.35); b.head.rotation.set(-.72 * (tilt / 1.2) + fs * .55, look * .35, Math.sin(T * .5) * .2 - look * .25 + (Math.sin(T * .83) > .9 ? Math.sin(T * 55) * .12 : 0)); b.jaw.rotation.x = this.jaw;
    for (const [S, s] of [['L', 1], ['R', -1]]) for (const hand of [false, true]) {
      const id = (hand ? 'h' : 'f') + S, e = hand ? t1.set(s * (.44 + .06 * sq), .15 + air * (.05 + .22 * Math.max(0, rise)), .5 + air * (rise > 0 ? .3 * rise : .2)) : t1.set(s * (.4 + .05 * sq), .135 + air * .06, -.38 + air * (rise > 0 ? -.42 * rise : .16 * -rise));
      if (hand && A) e.lerp(t2.set(s * .2, 1.15, 1.35), A); if (hand && feed) { const mine = ps === s; if (!on) e.set(s * .2, .2, .8); else { const h = mine ? .5 + .5 * Math.cos(pu * 6.283) : 0; e.set(s * (.13 + .2 * (1 - h) * (mine ? 1 : .6)), mine ? .12 + 1.1 * (1 - h) : .85, mine ? .82 - .3 * (1 - h) : .45); } }
      const H = this.limb ??= {}, c = H[id] ??= e.clone(); c.lerp(e, 1 - Math.exp(-(feed ? 34 : 22) * dt)); // pull a limb in rather than through a wall
      t2.set(0, .5, hand ? .2 : -.35); this.toW(t2, t2).y += L; this.toW(t1.set(c.x, .5, c.z + (hand ? .2 : 0)), t1).y += L; t3.subVectors(t1, t2).setY(0); const D = t3.length(); t3.divideScalar(D || 1); const w = ray(R, t2, t3, D + .16), q3 = this.lq ??= V3(); q3.copy(c); if (w && w.distance < D + .16) { const f = Math.max(.15, (w.distance - .16) / D), z0 = hand ? .2 : -.35; q3.x *= f; q3.z = z0 + (c.z - z0) * f; }
      if (hand) { const q = r.ik('uarm' + S, 'larm' + S, 'hand' + S, q3, t3.set(s * .8, .55, -.35)); b['hand' + S].quaternion.copy(q).invert().multiply(qb.setFromEuler(eu.set(feed ? -.2 : -1.35 * (1 - A) * (1 - air * .4) - .9 * A, 0, s * .15, 'YXZ'))); }
      else { const q = r.ik('uleg' + S, 'lleg' + S, 'foot' + S, q3, t3.set(s * .75, .7, .45)); b['foot' + S].quaternion.copy(q).invert().multiply(qb.setFromEuler(eu.set(air * (rise > 0 ? .9 * rise : -.2), s * .35, 0, 'YXZ'))); }
    }
    r.light(dt, this.zone);
  }
  anim(dt) {
    if (this.k.crawl && !this.rear) return this.crawl(dt);
    const r = this.rig, b = r.b, k = this.k, kh = this.rear ? k.face : k.h, sp = Math.hypot(this.vel.x, this.vel.z), T = this.t += 0; const run = clamp(sp / k.run, 0, 1), ch = this.state === 'chase', A = this.att > 0 ? Math.sin(clamp(1 - this.att / .85, 0, 1) * 3.14) : 0; this.sway += dt * (1 + run * 3);
    this.jaw = damp(this.jaw, A > 0 ? .75 : this.state === 'feed' ? .25 + .3 * Math.sin(T * 14) : ch ? .38 + .08 * Math.sin(T * 9) : .06 + .05 * Math.sin(T * 1.7), 9, dt); if (this.state === 'feed') this.t += dt;
    this.root.position.set(this.pos.x, this.lift, this.pos.z); this.root.rotation.y = this.yaw; const w = Math.sin(T * 1.4), look = this.tgt ? clamp(ang(Math.atan2(this.tgt.pos.x - this.pos.x, this.tgt.pos.z - this.pos.z) - this.yaw), -.9, .9) : Math.sin(T * .6) * .45;
    const legsMoving = this.feet.some(f => f.t < 1), lead = Math.min(.32, .5 / (sp + .6)); let low = 0;
    {
      const hun = .06; const y = r.rest.root.y; b.root.position.y = y - .05 - (this.drop || 0) - run * .09 + .035 * Math.sin(this.sway * 4) * run; b.root.rotation.set(hun * .5 + run * .22, 0, Math.sin(this.sway * 2) * .05 * (.3 + run)); b.chest.rotation.set(hun + run * .2 + A * .3 + w * .02, Math.sin(this.sway * 2) * .16 * (.2 + run) + look * .25, 0);
      b.head.rotation.set(-hun * 1.2 - run * .35 - A * .15 + 0, look * .7, Math.sin(T * .5) * .16 + (Math.sin(T * .83) > .9 ? Math.sin(T * 55) * .1 : 0)); b.jaw.rotation.x = this.jaw + (this.say || 0) * .5;
      for (const [S, s] of [['L', 1], ['R', -1]]) {
        const h = r.rest['hand' + S], g = Math.sin(this.sway * 2 + (s > 0 ? 0 : 3.14)); t1.set(h.x, h.y - .02 + run * .12, h.z + g * .3 * (.25 + run)); if (k.stiff && !ch) t1.set(h.x, h.y + Math.max(0, g) * .25, h.z + g * .55 * Math.min(1, sp)); if (ch && k.sprint && this.gear === 'go') t1.set(h.x * .8, kh * .62 + g * .22, .1 + g * .75); else if (ch) t1.set(h.x * .7, kh * .6 + .1 * Math.sin(T * 5 + s), k.reach * .5 + g * .15); if (A) { t2.set(s * .22, kh * .62, 1.25 * k.reach * .72); t1.lerp(t2, A); } if (k.float && !A) t1.set(s * (.5 + .06 * run), .3 + Math.max(0, Math.cos(this.sway * 2 + (s > 0 ? 0 : 3.14))) * .3 * run, .22 + g * .5 * run); if (this.hands) t1.copy(this.hands[S]).sub(this.root.position).applyAxisAngle(UP, -this.yaw); if (this.state === 'feed') t1.set(s * .16, .55 + .12 * Math.sin(T * 9 + s * 1.5), .75);
        { const H = this['h' + S] ??= t1.clone(); H.lerp(t1, 1 - Math.exp(-10 * dt)); // arms fold instead of going through a wall
          t2.set(0, kh * .72, 0); this.toW(t2, t2).y += this.lift; this.toW(H, t1).y += this.lift; t3.subVectors(t1, t2); const L = t3.length(); t3.divideScalar(L); const w = ray(this.zone, t2, t3, L + .3), gp = k.float ? .1 : .3; if (w && w.distance < L + gp) { this.toM(t1.copy(t2).addScaledVector(t3, Math.max(.12, w.distance - gp)), H); H.y -= this.lift; } } r.ik('uarm' + S, 'larm' + S, 'hand' + S, this['h' + S], k.float ? t3.set(s * .8, .1, -.6) : ch ? t3.set(s * .55, -.7, -.45) : t3.set(s * .5, 0, -1)); if (k.float) { const a = Math.acos(clamp((this['h' + S].y - .05) / .46, -.2, 1)); b['hand' + S].quaternion.copy(this.hq ??= new THREE.Quaternion()).identity(); r.pose(b['hand' + S].parent, t1, qa); b['hand' + S].quaternion.copy(qa).invert().multiply(qb.setFromEuler(eu.set(-a, s * .12, 0, 'YXZ'))); } // the claws lie along the floor, never through it
        if (b['claw' + S]) b['claw' + S].rotation.set(-.12 - .22 * Math.max(0, Math.sin(T * (ch ? 8 : 1.3))) - A * .3, 0, 0);
      }
      if (k.float) { let e = 1; for (const S of ['L', 'R']) { r.pose(b['hand' + S], t1, qa); e = Math.min(e, t1.y - this['h' + S].y); } this.drop = clamp((this.drop || 0) + clamp(e, -.4, .4) * Math.min(1, dt * 8), 0, .75); } // arms too short for the floor: the body comes down to them
      if (this.state === 'feed') { b.root.position.y -= .35; b.chest.rotation.x += .7; }
      if (b.lure1) { b.lure1.rotation.set(Math.sin(T * 1.8) * .12 - run * .25, 0, Math.sin(T * 1.3) * .14); b.lure2.rotation.set(Math.sin(T * 2.3) * .2, 0, Math.sin(T * 1.9) * .2); r.u.uGlow.value = 1 + .25 * Math.sin(T * 6) + (ch ? .5 : 0); }
    }
    for (const f of this.feet) { // planted feet that step when they fall behind
      this.toW(f.home, t1).addScaledVector(this.vel, lead * .9); t1.y = f.home.y * this.size; const d = Math.hypot(t1.x - f.w.x, t1.z - f.w.z), busy = this.feet.some(o => o !== f && o.g !== f.g && o.t < .8);
      if (f.t >= 1 && d > k.stride * (.35 + .5 * run) && (!busy || d > k.stride * 1.7)) { f.t = 0; f.a.copy(f.w); }
      if (f.t < 1) { f.t = Math.min(1, f.t + dt / clamp(.34 - run * .15, .12, .4)); const e = f.t * f.t * (3 - 2 * f.t); f.w.lerpVectors(f.a, t1, e); f.w.y = f.home.y * this.size + Math.sin(f.t * 3.14) * k.stride * (.32); if (f.t >= 1) k.w > .2 ? snd.step(f.w, k.w * .6) : snd.skit(f.w); }
      if (d > 3) f.w.copy(t1); const q = r.ik(f.n[0], f.n[1], f.n[2], this.toM(f.w, t2), t3.set(f.s * .15, 0, 1)); b[f.n[2]].quaternion.copy(q).invert(); }
    if (b.wingL) { this.fl = damp(this.fl || 0, clamp(this.lift * .9 + run, 0, 1), 5, dt); const q = Math.sin(T * (2 + 7 * this.fl)) * (.07 + .4 * this.fl) + .1 * this.fl; b.wingL.rotation.set(0, -.12 * this.fl, q); b.wingR.rotation.set(0, .12 * this.fl, -q); }
    r.light(dt, this.zone);
  }
}
