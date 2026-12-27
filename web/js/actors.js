// Apes (bots, remote players) and monsters: procedural animation + AI.
import { THREE, V3, Rig, rand, pick, clamp, damp, snd, los, ray, findPath, gridLos, randomSpot, pushOut, charMat } from './engine.js';
import { Rip } from './rip.js';
const UP = V3(0, 1, 0), t1 = V3(), t2 = V3(), t3 = V3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), eu = new THREE.Euler(), M4 = new THREE.Matrix4();
const ang = a => Math.atan2(Math.sin(a), Math.cos(a));
export const COLORS = { RUST: 0xc4541d, KELP: 0x3f8f4f, INK: 0x3a4a8c, CORAL: 0xd8566f, BONE: 0xd8cdb2, SOOT: 0x3b3b40, GOLD: 0xd9a02e, TIDE: 0x2fa3b0, VIOLET: 0x7a4bb0, BLOOD: 0x9c1f22 };
class Walker { // shared path following
  constructor(z) { this.zone = z; this.pos = V3(); this.vel = V3(); this.yaw = 0; this.path = []; this.rp = rand(.4); this.stuck = 0; }
  goto(p, dt, speed, turn = 7) {
    if ((this.rp -= dt) < 0) { this.rp = rand(.35, .6); this.path = gridLos(this.zone, this.pos, p) ? [p.clone()] : findPath(this.zone, this.pos, p); }
    while (this.path.length > 1 && Math.hypot(this.path[0].x - this.pos.x, this.path[0].z - this.pos.z) < .5) this.path.shift();
    const w = this.path[0]; let vx = 0, vz = 0; if (w) { const dx = w.x - this.pos.x, dz = w.z - this.pos.z, d = Math.hypot(dx, dz); if (d > .12) { vx = dx / d * speed; vz = dz / d * speed; } }
    this.vel.x = damp(this.vel.x, vx, 7, dt); this.vel.z = damp(this.vel.z, vz, 7, dt); this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    if (Math.hypot(vx, vz) > .2) this.face(Math.atan2(vx, vz), dt, turn); return Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
  }
  face(a, dt, k = 7) { this.yaw += ang(a - this.yaw) * (1 - Math.exp(-k * dt)); }
}

/* ---------- apes ---------- */
export const APE = 1.35;
export class Ape extends Walker {
  constructor(z, name, color) {
    super(z); this.rig = new Rig('ape', APE); this.root = this.rig.root; this.name = name; this.setColor(color); this.hp = 100; this.alive = true; this.ph = rand(6); this.head = V3(); this.look = 0; this.hL = V3(); this.hR = V3(); this.aim = null; this.punch = 0; this.think = 0; this.goal = null; this.off = rand(60); this.form = 'ape'; this.inn = true; this.rip = new Rip(this);
  }
  setColor(c) { this.color = new THREE.Color(c); this.rig.u.uTint.value.copy(this.color); }
  infect(v) { this.infected = v; if (v) { this.rig.u.uTint.value.set(0x5dff6a); this.rig.u.uGlow.value = 3; } else { this.rig.u.uTint.value.copy(this.color); this.rig.u.uGlow.value = 1; } }
  setForm(f) { if (f === this.form) return; this.form = f; if (this.mon) { this.mon.root.removeFromParent(); this.mon = null; } if (f === 'cracker') { this.mon = new Monster(this.zone, 'cracker', this.pos); this.root.parent?.add(this.mon.root); } }
  blood(v, p) { this.rig.u.uBlood.value = Math.min(1, v); if (p) this.rig.u.uSoak.value.set(...p); }
  wound(gore, cut) { // dead in the chair with the face still on: a hole through the forehead, or an open throat
    if (this.corpse) return; this.corpse = true; this.slump = .001; this.blood(.72, cut ? [0, .46, .08] : [0, .7, .0]); const L = this.hurtM = [], put = (g, m, x, y, z, sx, sy, sz, rx = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.x = rx; this.rig.b.head.add(o); L.push(o); return o; };
    if (this.rip.o.H) return; const [g, d] = gore.pieces[4], sm = () => { const m = charMat(d); for (const k of ['uPA', 'uPC', 'uPD']) m.userData.u[k] = this.rig.u[k]; return m; };
    if (cut) put(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshStandardMaterial({ color: 0x3a0205, roughness: .15, emissive: 0x160001 }), 0, .012, .062, .062, .011, .034); else { put(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshStandardMaterial({ color: 0x180103, roughness: .2 }), .006, .202, .101, .0125, .0135, .008); put(new THREE.TorusGeometry(1, .34, 8, 18), new THREE.MeshStandardMaterial({ color: 0x5a0508, roughness: .25 }), .006, .202, .103, .0135, .0145, .008); put(g, sm(), 0, .15, -.095, 1, .7, 1, -1.75); }
  }
  regrow() { this.rip.reset(); for (const o of this.hurtM || []) { o.removeFromParent(); o.material.dispose(); } this.hurtM = null; this.corpse = false; this.slump = 0; this.blood(0); }
  anim(dt) { // no legs: two long arms carry the body
    const r = this.rig, b = r.b, sp = Math.hypot(this.vel.x, this.vel.z), run = clamp(sp / 4.5, 0, 1), W = this.pose, sit = this.seat;
    if (this.mon) { const m = this.mon; m.zone = this.zone; m.pos.set(this.pos.x, 0, this.pos.z); m.vel.copy(this.vel); m.yaw = this.yaw; m.tgt = null; m.state = this.speedy ? 'chase' : 'roam'; m.hands = W && !W.free ? W : null; m.t += dt; m.anim(dt); this.root.visible = false; this.head.set(this.pos.x, 1.95, this.pos.z); return; }
    this.ph += dt * (1.5 + sp * 1.75); const s = Math.sin(this.ph), T = performance.now() / 1000 + this.off, br = Math.sin(T * 1.7);
    let y = this.pos.y, bob = run * (.05 + .1 * Math.abs(s)); if (W) { y = W.H.y - .845; bob = 0; } if (sit) { y = sit.y - .05; bob = 0; }
    this.root.position.set(this.pos.x, y, this.pos.z); this.root.rotation.y = this.yaw; b.root.position.y = b.root.userData.r.y + bob;
    const lean = W || sit ? 0 : run * .42, sl = this.slump ? (this.slump = Math.min(1, this.slump + dt * 1.6), this.slump * this.slump) : 0; b.root.rotation.set(lean + s * .07 * run - sl * .14, 0, Math.cos(this.ph) * .08 * run); b.chest.rotation.set(br * .02 * (1 - sl) + lean * .3 - sl * .16, sit && this.lookY && !sl ? this.lookY * .3 : 0, sl * .12);
    let hy = this.lookY || 0, hp = -lean * 1.2 + Math.sin(T * .7) * .05; if (W) { hy = clamp(ang(W.y - this.yaw), -1.3, 1.3); hp = -W.p; } this.hy = damp(this.hy || 0, hy, 12, dt); if (sl) b.head.rotation.set(sl * .02, this.hy * (1 - sl), sl * .5, 'YXZ'); else b.head.rotation.set(hp, this.hy, W ? 0 : Math.sin(T * .5) * .04, 'YXZ'); b.jaw.rotation.x = damp(b.jaw.rotation.x, sl ? .5 : this.yell > 0 ? .55 : .03 + .02 * br, 18, dt); if (this.yell > 0) this.yell -= dt;
    for (const [S, k] of [['L', 1], ['R', -1]]) {
      const p = this.ph + (k > 0 ? 0 : 1.25), st = Math.sin(p), lift = Math.max(0, Math.cos(p)) * run, h = S === 'L' ? this.hL : this.hR; let hq = null;
      t1.set(k * (.27 + .05 * run), .035 + lift * .24, .1 + st * .3 * run); let flat = 1; if (sit) { t1.set(k * .2 + Math.sin(T * .6 + k) * .015, .3, .36 + Math.sin(T * .43 + k) * .02); if (this.fear) { t1.set(k * .16, .48 + .01 * Math.sin(T * 23), .28); flat = -.5; } }
      if (this.aim && S === 'R' && (!W || W.free)) { t1.copy(this.aim).sub(this.root.position).applyAxisAngle(UP, -this.yaw).divideScalar(APE); t2.set(-.1, .43, .02); t1.sub(t2).normalize(); t3.copy(t1); hq = qb.setFromUnitVectors(t2.set(-1, 0, 0), t3); hq.multiply(qa.setFromAxisAngle(t2.set(1, 0, 0), 1.4)); t1.multiplyScalar(.44).add(t2.set(-.1, .43, .02)); }
      if (this.punch > 0 && S === 'R') t1.set(-.08, .44, .5 * Math.sin(this.punch / .3 * 3.14) + .1);
      const hold = this.rip.o, mine = o => hold[o] === 1; if ((S === 'R' && (mine('L') || (mine('H') && hold.by === 'R'))) || (S === 'L' && (mine('R') || (mine('H') && hold.by === 'L')))) { if (mine('H')) t1.set(k * .1, .62, .2); else t1.set(k * .17, .43, .33); flat = 1; hq = null; } if (sl) t1.set(k * (.2 + .13 * sl), .3 * (1 - sl) - .03 * sl, .36 * (1 - sl) + .03);
      if (W && !W.free && !sl) { t1.copy(W[S]).sub(this.root.position).applyAxisAngle(UP, -this.yaw).divideScalar(APE); if (W['q' + S]) hq = qb.setFromAxisAngle(UP, -this.yaw).multiply(W['q' + S]).multiply(qa.setFromAxisAngle(UP, k * -1.5708)); }
      h.lerp(t1, 1 - Math.exp(-(W && !W.free ? 40 : 22) * dt)); const q = r.ik('uarm' + S, 'larm' + S, 'hand' + S, h, t3.set(k * .9, .12, -.75));
      hq ??= qb.setFromEuler(eu.set((flat < 0 ? -1.1 : lift * .7) * 1, k * -1.35, 0, 'YXZ')); b['hand' + S].quaternion.copy(q).invert().multiply(hq);
    }
    if (this.punch > 0) this.punch -= dt; if (W) this.head.copy(W.H); else this.head.set(0, .63, .06).applyAxisAngle(t1.set(1, 0, 0), lean * .8).multiplyScalar(APE).applyAxisAngle(UP, this.yaw).add(this.root.position).setY(y + (.63 * APE) + bob * APE - lean * .1); r.light(dt, this.zone);
    if (run > .3 && this.pos.y < .3) { const c = Math.floor(this.ph / 3.1416); if (c !== this.sc) { this.sc = c; snd.tap(this.pos, .7); } }
  }
  chestPos(o = V3()) { return o.copy(this.head).setY(this.head.y - (this.mon ? .7 : .42)); }
}

/* ---------- monsters ---------- */
export const KINDS = {
  lantern: { title: 'THE LANTERN', walk: 1.7, run: 5.0, reach: 1.7, h: 1.75, sight: 17, legs: ['L', 'R'], stride: .75, voice: .8, w: 1.2, hint: 'Follows light. Kill your lamp.' },
  hush: { title: 'HUSH', walk: 1.3, run: 6.3, reach: 1.7, h: 2.25, sight: 0, hear: 15, legs: ['L', 'R'], stride: .95, voice: 1.7, w: .5, hint: 'Blind. Hears everything. Freeze.' },
  dredger: { title: 'DREDGER', walk: 1.5, run: 4.5, reach: 2.0, h: 1.6, sight: 15, legs: ['L', 'R'], stride: .65, voice: .55, w: 1.7, hint: 'Charges in a line. Sidestep.' },
  ribbon: { title: 'RIBBON', walk: 2.4, run: 5.6, reach: 1.3, h: .6, sight: 13, voice: 1.3, w: .3, hint: 'Low and fast. Climb.' },
  weeper: { title: 'WEEPER', walk: 1.4, run: 3.7, reach: 1.4, h: 1.6, sight: 20, voice: 2.2, w: 0, hint: 'Her scream wakes the rest.' },
  skitter: { title: 'SKITTER', walk: 2.2, run: 5.4, reach: 1.3, h: .7, sight: 12, legs: [0, 1, 2, 3], stride: .4, voice: 2, w: .1, hint: 'Hunts in pairs.' },
  cracker: { title: 'CRACKJAW', walk: 1.5, run: 5.5, reach: 1.9, h: 1.95, sight: 18, legs: ['L', 'R'], stride: .85, voice: .7, w: 1.3, hint: 'His spring runs down. Move when he winds.' }
};
export class Monster extends Walker {
  constructor(z, kind, p) {
    super(z); this.kind = kind; this.k = KINDS[kind]; this.rig = new Rig(kind); this.root = this.rig.root; this.pos.copy(p); this.state = 'roam'; this.goal = null; this.t = rand(9); this.lost = 0; this.cool = 1.5; this.att = 0; this.voiceT = rand(3, 9); this.jaw = 0; this.eye = V3(); this.speedK = 1; this.dash = 0;
    this.feet = []; const b = this.rig.rest;
    if (this.k.legs) for (const l of this.k.legs) for (const S of typeof l === 'number' ? ['L', 'R'] : ['']) { const n = typeof l === 'number' ? ['u' + l + S, 'l' + l + S, 'e' + l + S] : ['uleg' + l, 'lleg' + l, 'foot' + l]; const h = b[n[2]].clone(); this.feet.push({ n, home: h, w: this.toW(h, V3()), a: V3(), t: 1, g: typeof l === 'number' ? (l + (S === 'L')) % 2 : l === 'L' ? 0 : 1, s: Math.sign(h.x) }); }
    if (kind === 'ribbon') this.trail = Array.from({ length: 160 }, (_, i) => V3(p.x, .4, p.z - i * .05)); this.sway = rand(9);
  }
  toW(l, o) { return o.copy(l).applyAxisAngle(UP, this.yaw).add(t3.set(this.pos.x, 0, this.pos.z)); }
  toM(w, o) { return o.copy(w).sub(t3.set(this.pos.x, 0, this.pos.z)).applyAxisAngle(UP, -this.yaw); }
  face3(o = V3()) { const h = this.rig.rest.head || this.rig.rest.b0; return o.set(0, this.kind === 'ribbon' ? .5 : h.y, h.z + .35).applyAxisAngle(UP, this.yaw).add(this.pos); }
  ai(dt, G) { // G: {targets, onKill, alert, peace, frozen}
    this.t += dt; const k = this.k; this.cool -= dt; this.eye.set(this.pos.x, k.h, this.pos.z);
    if (this.att > 0) { this.att -= dt; this.vel.multiplyScalar(Math.exp(-6 * dt)); if (this.victim) this.face(Math.atan2(this.victim.pos.x - this.pos.x, this.victim.pos.z - this.pos.z), dt, 14); if (this.att < .45 && this.victim) { const v = this.victim; this.victim = null; if (v.alive && Math.hypot(v.pos.x - this.pos.x, v.pos.z - this.pos.z) < k.reach + .9 && Math.abs(v.head.y - k.h) < 1.9) { G.onKill(this, v); this.state = 'feed'; this.feed = 2.2; } } return; }
    if (this.state === 'feed') { this.vel.set(0, 0, 0); if ((this.feed -= dt) < 0) { this.state = 'roam'; this.goal = null; } return; }
    let best = null, bd = 1e9;
    if (!G.peace) for (const a of G.targets) {
      if (!a.alive || a.hidden) continue; const d = Math.hypot(a.pos.x - this.pos.x, a.pos.z - this.pos.z); let n = false;
      if (k.hear) n = d < k.hear * clamp((a.noise ?? .8), 0, 1.4) || d < 1.1;
      else { const rng = k.sight * (this.kind === 'lantern' ? (a.lamp ? 1.35 : .6) : 1) * (this.state === 'chase' ? 1.3 : 1); if (d < rng) { const f = Math.cos(ang(Math.atan2(a.pos.x - this.pos.x, a.pos.z - this.pos.z) - this.yaw)); if ((f > .2 || d < 3.2 || this.state === 'chase') && los(this.zone, this.eye, a.head)) n = true; } }
      if (n && d < bd) { bd = d; best = a; }
    }
    if (best) { if (this.state !== 'chase') { this.state = 'chase'; if (!G.quiet) { this.kind === 'weeper' || this.kind === 'hush' ? snd.scream(this.eye) : snd.roar(this.eye, k.voice); } G.alert(this, best); } this.tgt = best; this.last = best.pos.clone(); this.lost = 0; }
    else if (this.state === 'chase' && (this.lost += dt) > (k.hear ? 2.2 : 3.5)) { this.state = 'search'; this.sT = 6; this.goal = this.last; this.tgt = null; }
    let sp = k.walk, goal;
    if (this.state === 'chase') {
      sp = k.run; goal = this.tgt && this.lost < 1.2 ? this.tgt.pos : this.last;
      if (this.kind === 'dredger') { this.dash -= dt; if (this.dash < -4 && bd < 10 && bd > 3) { this.dash = 1.1; snd.roar(this.eye, .5, .7); } if (this.dash > 0) sp = 9; }
      if (this.kind === 'cracker') { this.spring = (this.spring ?? 7) - dt; if (this.spring < 0) { sp = 0; if (!this.wind) { this.wind = 1; snd.play('spin', this.eye, { v: 1.4, rate: .7, ref: 3 }); } if (this.spring < -1.7) { this.spring = 7; this.wind = 0; snd.play('servo', this.eye, { v: 1, ref: 3 }); } } }
      if (this.kind === 'ribbon') sp *= .75 + .5 * Math.max(0, Math.sin(this.t * 2.2)) + .1;
      if (best && bd < k.reach && this.cool < 0 && Math.abs(best.head.y - k.h) < 1.9) { this.att = .85; this.victim = best; this.cool = 1.6; snd.roar(this.eye, k.voice * 1.2, .8); }
    } else if (this.state === 'search') { sp = k.walk * 1.7; goal = this.goal; if ((this.sT -= dt) < 0) { this.state = 'roam'; this.goal = null; } else if (Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z) < 1) this.goal = randomSpot(this.zone); }
    else { if (!this.goal || Math.hypot(this.goal.x - this.pos.x, this.goal.z - this.pos.z) < 1 || (this.gt -= dt) < 0) { this.gt = 22; const near = Math.random() < .45 && G.targets.length ? pick(G.targets) : null; this.goal = near ? randomSpot(this.zone, near.pos, 0) : randomSpot(this.zone, this.pos, 8); if (near) for (let i = 0; i < 12; i++) { const s = randomSpot(this.zone); if (s.distanceTo(near.pos) < this.goal.distanceTo(near.pos) && s.distanceTo(near.pos) > 6) this.goal = s; } } goal = this.goal; }
    this.goto(goal, dt, sp * this.speedK, 5);
    if ((this.voiceT -= dt) < 0) { this.voiceT = rand(6, 14); this.kind === 'cracker' ? snd.play('servo', this.eye, { v: .8, ref: 3 }) : snd.moan(this.eye, k.voice); }
  }
  anim(dt) {
    const r = this.rig, b = r.b, k = this.k, sp = Math.hypot(this.vel.x, this.vel.z), T = this.t += 0; const run = clamp(sp / k.run, 0, 1), ch = this.state === 'chase', A = this.att > 0 ? Math.sin(clamp(1 - this.att / .85, 0, 1) * 3.14) : 0; this.sway += dt * (1 + run * 3);
    this.jaw = damp(this.jaw, A > 0 ? .75 : this.state === 'feed' ? .25 + .3 * Math.sin(T * 14) : ch ? .38 + .08 * Math.sin(T * 9) : .06 + .05 * Math.sin(T * 1.7), 9, dt); if (this.state === 'feed') this.t += dt;
    this.root.position.set(this.pos.x, -(this.sink || 0), this.pos.z); this.root.rotation.y = this.yaw; const w = Math.sin(T * 1.4), look = this.tgt ? clamp(ang(Math.atan2(this.tgt.pos.x - this.pos.x, this.tgt.pos.z - this.pos.z) - this.yaw), -.9, .9) : Math.sin(T * .6) * .45;
    if (this.kind === 'ribbon') return this.worm(dt, run, A);
    if (this.kind === 'weeper') {
      b.root.position.y = 2.0 + .12 * Math.sin(T * 1.3) - A * .3; b.root.rotation.set(run * .3 + A * .4, Math.sin(T * .4) * .3, Math.sin(T * .9) * .06); const pul = 1 + .05 * Math.sin(T * 2.6); b.root.scale.set(pul, 2 - pul, pul); b.head.position.y = b.head.userData.r.y - .2; b.head.rotation.set(-run * .2 + .1, look * .7, Math.sin(T * 5) * (ch ? .14 : .03)); b.jaw.rotation.x = this.jaw;
      for (let i = 0; i < 8; i++) for (let q = 0; q < 5; q++) { const o = b[`t${i}_${q}`], a = i / 8 * 6.283; o.rotation.set(-run * .16 + .13 * Math.sin(T * 1.9 - q * .8 + i) - A * .5 * Math.max(0, Math.sin(a)), 0, .12 * Math.cos(T * 1.6 - q * .7 + i * 1.7) + Math.cos(a) * A * .15); } r.light(dt, this.zone); return;
    }
    const legsMoving = this.feet.some(f => f.t < 1), lead = Math.min(.32, .5 / (sp + .6)); let low = 0;
    if (this.kind === 'skitter') { b.root.position.y = .62 + .04 * Math.sin(T * 7) * run + .02 * w - (ch ? .06 : 0) + A * .25; b.root.rotation.set(-A * .5, 0, Math.sin(T * 9) * .05 * run); b.head.rotation.set(-.1 + A * .3, look, 0); b.jaw.rotation.x = this.jaw; }
    else {
      const hun = { lantern: .16, hush: .12, dredger: .12, cracker: .03 }[this.kind]; const y = r.rest.root.y; b.root.position.y = y - .05 - run * .09 + .035 * Math.sin(this.sway * 4) * run; b.root.rotation.set(hun * .5 + run * .22, 0, Math.sin(this.sway * 2) * .05 * (.3 + run)); b.chest.rotation.set(hun + run * .2 + A * .3 + w * .02, Math.sin(this.sway * 2) * .16 * (.2 + run) + look * .25, 0);
      b.head.rotation.set(-hun * 1.2 - run * .35 - A * .15 + (this.kind === 'hush' && Math.sin(T * .9) > .86 ? Math.sin(T * 60) * .12 : 0), look * .7, this.kind === 'hush' ? Math.sin(T * .5) * .35 : 0); b.jaw.rotation.x = this.jaw;
      for (const [S, s] of [['L', 1], ['R', -1]]) {
        const h = r.rest['hand' + S], g = Math.sin(this.sway * 2 + (s > 0 ? 0 : 3.14)); t1.set(h.x, h.y - .02 + run * .12, h.z + g * .3 * (.25 + run)); if (ch) t1.set(h.x * (this.kind === 'hush' ? .55 : .8), k.h * (this.kind === 'hush' ? .66 : .56) + .1 * Math.sin(T * 5 + s), k.reach * .5 + g * .15); if (A) { t2.set(s * .22, k.h * .62, 1.25 * k.reach * .72); t1.lerp(t2, A); } if (this.hands) t1.copy(this.hands[S]).sub(this.root.position).applyAxisAngle(UP, -this.yaw); if (this.state === 'feed') t1.set(s * .16, .55 + .12 * Math.sin(T * 9 + s * 1.5), .75);
        (this['h' + S] ??= t1.clone()).lerp(t1, 1 - Math.exp(-10 * dt)); r.ik('uarm' + S, 'larm' + S, 'hand' + S, this['h' + S], ch ? t3.set(s * .55, -.7, -.45) : t3.set(s * .5, 0, -1)); if (b['claw' + S]) b['claw' + S].rotation.set(-.12 - .22 * Math.max(0, Math.sin(T * (ch ? 8 : 1.3))) - A * .3, 0, 0);
      }
      if (this.state === 'feed') { b.root.position.y -= .35; b.chest.rotation.x += .7; }
      if (b.lure1) { b.lure1.rotation.set(Math.sin(T * 1.8) * .12 - run * .25, 0, Math.sin(T * 1.3) * .14); b.lure2.rotation.set(Math.sin(T * 2.3) * .2, 0, Math.sin(T * 1.9) * .2); r.u.uGlow.value = 1 + .25 * Math.sin(T * 6) + (ch ? .5 : 0); }
    }
    for (const f of this.feet) { // planted feet that step when they fall behind
      this.toW(f.home, t1).addScaledVector(this.vel, lead * .9); t1.y = f.home.y; const d = Math.hypot(t1.x - f.w.x, t1.z - f.w.z), busy = this.feet.some(o => o !== f && o.g !== f.g && o.t < .8);
      if (f.t >= 1 && d > k.stride * (.35 + .5 * run) && (!busy || d > k.stride * 1.7)) { f.t = 0; f.a.copy(f.w); }
      if (f.t < 1) { f.t = Math.min(1, f.t + dt / clamp(.34 - run * .15, .12, .4)); const e = f.t * f.t * (3 - 2 * f.t); f.w.lerpVectors(f.a, t1, e); f.w.y = f.home.y + Math.sin(f.t * 3.14) * k.stride * (this.kind === 'skitter' ? .55 : .32); if (f.t >= 1) k.w > .2 ? snd.step(f.w, k.w * .6) : snd.skit(f.w); }
      if (d > 3) f.w.copy(t1); const q = r.ik(f.n[0], f.n[1], f.n[2], this.toM(f.w, t2), this.kind === 'skitter' ? t3.set(f.s * .4, 1, 0) : t3.set(f.s * .15, 0, 1)); b[f.n[2]].quaternion.copy(q).invert(); }
    r.light(dt, this.zone);
  }
  worm(dt, run, A) { // body follows the path the head carved
    const r = this.rig, b = r.b, T = this.sway; const side = Math.sin(T * 3.1) * .32 * (.3 + run), h = .33 + .1 * Math.sin(T * 1.2) + A * .75 + (this.state === 'chase' ? .18 : 0); t1.set(side, h, .25 + A * .5).applyAxisAngle(UP, this.yaw).add(this.pos);
    if (this.trail[0].distanceTo(t1) > .05) { const n = Math.min(12, Math.floor(this.trail[0].distanceTo(t1) / .05)); const o = this.trail[0].clone(); for (let i = 1; i <= n; i++) { const p = this.trail.pop(); p.lerpVectors(o, t1, i / n); this.trail.unshift(p); } }
    this.root.position.set(0, -(this.sink || 0), 0); this.root.rotation.y = 0; const pq = new THREE.Quaternion(); let prev = this.trail[0];
    for (let i = 0; i < 14; i++) { const p = this.trail[Math.min(159, Math.round((i + 1) * 7.2))], y = i > 2 ? .26 - i * .012 : p.y; t2.set(p.x, y, p.z); M4.lookAt(i ? prev : t1, t2, UP); qa.setFromRotationMatrix(M4); const o = b['b' + i]; if (!i) { o.position.copy(t1); o.quaternion.copy(qa); } else o.quaternion.copy(pq).invert().multiply(qa); pq.copy(qa); prev = t2.clone(); }
    r.pt -= 0; const sv = this.root.position.clone(); this.root.position.copy(this.pos); r.light(dt, this.zone); this.root.position.copy(sv); this.root.updateMatrixWorld();
  }
}
