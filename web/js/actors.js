// Apes (bots, remote players) and monsters: procedural animation + AI.
import { THREE, V3, Rig, rand, pick, clamp, damp, snd, los, ray, findPath, gridLos, randomSpot, pushOut } from './engine.js';
const UP = V3(0, 1, 0), t1 = V3(), t2 = V3(), t3 = V3(), qa = new THREE.Quaternion(), M4 = new THREE.Matrix4();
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
    super(z); this.rig = new Rig('ape', APE); this.root = this.rig.root; this.name = name; this.setColor(color); this.hp = 100; this.alive = true; this.ph = rand(6); this.head = V3(); this.look = 0; this.hL = V3(); this.hR = V3(); this.aim = null; this.punch = 0; this.think = 0; this.goal = null; this.jy = 0; this.vy = 0;
  }
  setColor(c) { this.color = new THREE.Color(c); this.rig.u.uTint.value.copy(this.color); }
  infect(v) { this.infected = v; if (v) { this.rig.u.uTint.value.set(0x5dff6a); this.rig.u.uGlow.value = 3; } else { this.rig.u.uTint.value.copy(this.color); this.rig.u.uGlow.value = 1; } }
  anim(dt) { // knuckle gallop: arms carry the body, legs tuck
    const r = this.rig, b = r.b, sp = Math.hypot(this.vel.x, this.vel.z), run = clamp(sp / 4.5, 0, 1), air = this.jy > .02;
    this.ph += dt * (1.5 + sp * 2.1); const s = Math.sin(this.ph), br = Math.sin(performance.now() / 600 + this.look);
    this.root.position.set(this.pos.x, this.pos.y + this.jy, this.pos.z); this.root.rotation.y = this.yaw;
    const bob = run * (.05 + .06 * Math.abs(Math.sin(this.ph))); b.root.position.y = .42 + bob; b.root.rotation.set(.1 + run * .5 + s * .1 * run, 0, s * .05 * run); b.chest.rotation.set(.05 + br * .015 + run * .12, 0, 0); b.head.rotation.set(-run * .55 - .08, this.lookY || 0, 0); b.jaw.rotation.x = this.yell > 0 ? .5 : .03 + .02 * br; if (this.yell > 0) this.yell -= dt;
    for (const [S, k] of [['L', 1], ['R', -1]]) {
      const p = this.ph + (k > 0 ? 0 : 1.15), st = Math.sin(p), lift = Math.max(0, Math.cos(p)) * run; const h = S === 'L' ? this.hL : this.hR;
      t1.set(k * (.3 + .05 * run), .06 + lift * .28 + (1 - run) * .0, .16 + st * .34 * run); if (air) t1.set(k * .45, .75, .15);
      if (this.aim && S === 'R') { t1.copy(this.aim).sub(this.root.position).applyAxisAngle(UP, -this.yaw).divideScalar(APE); t2.set(-.12, .68, .05); t1.sub(t2).normalize().multiplyScalar(.48).add(t2); }
      if (this.punch > 0 && S === 'R') t1.set(-.08, .74, .62 * Math.sin(this.punch / .3 * 3.14) + .1);
      if (this.hands) { t1.copy(this.hands[S]).sub(this.root.position).applyAxisAngle(UP, -this.yaw).divideScalar(APE); }
      h.lerp(t1, 1 - Math.exp(-22 * dt)); const q = r.ik('uarm' + S, 'larm' + S, 'hand' + S, h, t3.set(k * .8, .25, -.9));
      const pit = this.aim && S === 'R' ? 0 : .5; b['hand' + S].quaternion.copy(q).invert().multiply(qa.setFromEuler(new THREE.Euler(0, k * -1.35, 0)).multiply(new THREE.Quaternion().setFromAxisAngle(t3.set(0, 0, 1), k * -pit * .4)));
      b['leg' + S].rotation.set(-.15 - run * .75 + Math.sin(this.ph + (k > 0 ? .5 : 0)) * .45 * run + (air ? .5 : 0), 0, k * .05);
    }
    if (this.punch > 0) this.punch -= dt; this.head.set(0, .87, .08).multiplyScalar(APE).applyAxisAngle(UP, this.yaw).add(this.root.position); this.head.y += bob; this.rig.light(dt, this.zone);
    if (run > .3) { const c = Math.floor(this.ph / 3.1416); if (c !== this.sc) { this.sc = c; snd.tap(this.pos, .7); } }
  }
  chestPos(o = V3()) { return o.set(this.pos.x, this.pos.y + this.jy + .75, this.pos.z); }
}

/* ---------- monsters ---------- */
export const KINDS = {
  lantern: { title: 'THE LANTERN', walk: 1.7, run: 5.0, reach: 1.7, h: 1.75, sight: 17, legs: ['L', 'R'], stride: .75, voice: .8, w: 1.2, hint: 'Follows light. Kill your lamp.' },
  hush: { title: 'HUSH', walk: 1.3, run: 6.3, reach: 1.7, h: 2.25, sight: 0, hear: 15, legs: ['L', 'R'], stride: .95, voice: 1.7, w: .5, hint: 'Blind. Hears everything. Freeze.' },
  dredger: { title: 'DREDGER', walk: 1.5, run: 4.5, reach: 2.0, h: 1.6, sight: 15, legs: ['L', 'R'], stride: .65, voice: .55, w: 1.7, hint: 'Charges in a line. Sidestep.' },
  ribbon: { title: 'RIBBON', walk: 2.4, run: 5.6, reach: 1.3, h: .6, sight: 13, voice: 1.3, w: .3, hint: 'Low and fast. Climb.' },
  weeper: { title: 'WEEPER', walk: 1.4, run: 3.7, reach: 1.4, h: 1.6, sight: 20, voice: 2.2, w: 0, hint: 'Her scream wakes the rest.' },
  skitter: { title: 'SKITTER', walk: 2.2, run: 5.4, reach: 1.3, h: .7, sight: 12, legs: [0, 1, 2, 3], stride: .4, voice: 2, w: .1, hint: 'Hunts in pairs.' }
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
      if (this.kind === 'ribbon') sp *= .75 + .5 * Math.max(0, Math.sin(this.t * 2.2)) + .1;
      if (best && bd < k.reach && this.cool < 0 && Math.abs(best.head.y - k.h) < 1.9) { this.att = .85; this.victim = best; this.cool = 1.6; snd.roar(this.eye, k.voice * 1.2, .8); }
    } else if (this.state === 'search') { sp = k.walk * 1.7; goal = this.goal; if ((this.sT -= dt) < 0) { this.state = 'roam'; this.goal = null; } else if (Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z) < 1) this.goal = randomSpot(this.zone); }
    else { if (!this.goal || Math.hypot(this.goal.x - this.pos.x, this.goal.z - this.pos.z) < 1 || (this.gt -= dt) < 0) { this.gt = 22; const near = Math.random() < .45 && G.targets.length ? pick(G.targets) : null; this.goal = near ? randomSpot(this.zone, near.pos, 0) : randomSpot(this.zone, this.pos, 8); if (near) for (let i = 0; i < 12; i++) { const s = randomSpot(this.zone); if (s.distanceTo(near.pos) < this.goal.distanceTo(near.pos) && s.distanceTo(near.pos) > 6) this.goal = s; } } goal = this.goal; }
    this.goto(goal, dt, sp * this.speedK, 5);
    if ((this.voiceT -= dt) < 0) { this.voiceT = rand(6, 14); snd.tone(this.eye, { v: .5, t: rand(.6, 1.4), f: 110 * k.voice, f2: 60 * k.voice, type: 'sawtooth', wob: 14, wf: 18, a: .15, rev: .9, lp: 700 }); }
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
      const hun = { lantern: .16, hush: .12, dredger: .12 }[this.kind]; const y = r.rest.root.y; b.root.position.y = y - .05 - run * .09 + .035 * Math.sin(this.sway * 4) * run; b.root.rotation.set(hun * .5 + run * .22, 0, Math.sin(this.sway * 2) * .05 * (.3 + run)); b.chest.rotation.set(hun + run * .2 + A * .3 + w * .02, Math.sin(this.sway * 2) * .16 * (.2 + run) + look * .25, 0);
      b.head.rotation.set(-hun * 1.2 - run * .35 - A * .15 + (this.kind === 'hush' && Math.sin(T * .9) > .86 ? Math.sin(T * 60) * .12 : 0), look * .7, this.kind === 'hush' ? Math.sin(T * .5) * .35 : 0); b.jaw.rotation.x = this.jaw;
      for (const [S, s] of [['L', 1], ['R', -1]]) {
        const h = r.rest['hand' + S], g = Math.sin(this.sway * 2 + (s > 0 ? 0 : 3.14)); t1.set(h.x, h.y - .02 + run * .12, h.z + g * .3 * (.25 + run)); if (ch) t1.set(h.x * (this.kind === 'hush' ? .55 : .8), k.h * (this.kind === 'hush' ? .66 : .56) + .1 * Math.sin(T * 5 + s), k.reach * .5 + g * .15); if (A) { t2.set(s * .22, k.h * .62, 1.25 * k.reach * .72); t1.lerp(t2, A); } if (this.state === 'feed') t1.set(s * .16, .55 + .12 * Math.sin(T * 9 + s * 1.5), .75);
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
