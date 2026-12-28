// The little ape. He waits under the glass, puts his hand on yours through it, kicks it off when you free him,
// and then rides on you: hanging from your hand or arm, on your head or shoulder, or hopping along behind you.
import { THREE, V3, rand, clamp, damp, ray, snd } from './engine.js';
import { Ape, APE, LOW } from './actors.js';
import { canvasTex, MONO } from './dress.js';
const PI = Math.PI, UP = V3(0, 1, 0), DOWN = V3(0, -1, 0), a1 = V3(), a2 = V3(), a3 = V3(), q1 = new THREE.Quaternion(), ang = a => Math.atan2(Math.sin(a), Math.cos(a));
export const PK = .4, WHERE = ['glass', 'armL', 'armR', 'handL', 'handR', 'floor', 'head', 'back'];
const S = APE * PK, REACH = .86; // REACH = how far over his feet his hand is when he hangs from it
const ACTS = ['wave', 'yes', 'no', 'hide', 'clap', 'itch', 'tilt', 'hop', 'sad', 'look', 'look'], LONG = { wave: 1.7, yes: 1.3, no: 1.4, hide: 2.3, clap: 1.5, itch: 1.5, tilt: 1.6, hop: 1.4, sad: 2.4, look: 1.8, joy: 1.6 };
export class Pet {
  constructor(G, zone, color) {
    this.G = G; this.a = new Ape(zone, '', color, 'pup'); this.a.root.traverse(o => o.frustumCulled = false); this.a.LOWK = PK; G.apes.add(this.a.root); this.a.root.visible = false; this.a.reach = { L: null, R: null }; this.L = V3(); this.R = V3();
    this.p = V3(); this.v = V3(); this.yaw = PI; this.act = null; this.at = 0; this.next = rand(1, 2.5); this.blink = rand(1, 4); this.mouth = this.wide = this.lid = this.droop = 0; this.off = V3(); this.sw = V3(); this.sv = V3(); this.lp = V3(); this.lv = V3(); this.tilt = 0; this.lean = 0; this.fy = 0; this.t = rand(9);
  }
  name(n) { if (n === this.nm) return; this.nm = n; const c = this.nc ??= canvasTex(256, 48), x = c.x; x.clearRect(0, 0, 256, 48); x.font = `30px ${MONO}`; x.textAlign = 'center'; x.lineWidth = 5; x.strokeStyle = 'rgba(0,0,0,.75)'; x.strokeText(n, 128, 34, 250); x.fillStyle = '#fff'; x.fillText(n, 128, 34, 250); c.up(); if (!this.tag) { this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: c.t, transparent: true, depthWrite: false })); this.tag.scale.set(.32, .06, 1); this.G.apes.add(this.tag); } }
  show(on) { this.a.root.visible = on; if (this.tag) this.tag.visible = on && this.where !== 'glass'; }
  gone() { this.a.root.removeFromParent(); this.tag?.removeFromParent(); }
  get centre() { return a3.set(0, .42 * S, 0).applyQuaternion(this.a.root.quaternion).add(this.a.root.position); }
  do(k, voice = .35) { this.act = k; this.at = 0; if (voice) this.say(voice); }
  say(v = .35, r = 1.85) { snd.play('ape', this.a.root.position, { v, rate: r, jit: .12, rev: .12 }); this.gab = .5; }
  // local place of a point in the world, in the ape's own units
  local(w, o) { return o.copy(w).sub(this.a.root.position).applyQuaternion(q1.copy(this.a.root.quaternion).invert()).divideScalar(S); }
  /** where: one of WHERE; P: what he stands on or hangs from; look: what he looks at; hand: a hand near him */
  tick(dt, { where, P, yaw, look, hand = null, vel = null, zone, kick = 0, pat = false, talk = 0 }) {
    const a = this.a, T = this.t += dt, root = a.root, hang = where === 'handL' || where === 'handR' || (where[0] === 'a' && this.hangs); a.zone = zone; a.zoneN = zone.name;
    if (where !== this.where) { this.where = where; if (root.visible && this.set) { this.off.copy(root.position); this.jump = 1; } this.act = null; this.next = rand(.8, 2); }
    // what he feels like doing
    if (this.act) { if ((this.at += dt) > LONG[this.act]) this.act = null; } else if ((this.next -= dt) < 0) { this.next = rand(1.2, 4); const k = ACTS[Math.random() * ACTS.length | 0]; if (!(hang && (k === 'hop' || k === 'hide' || k === 'clap'))) this.do(k, Math.random() < .4 ? .22 : 0); }
    if (talk > .12) this.heard = (this.heard || 0) + dt; else if (this.heard > .5) { this.heard = 0; this.do(Math.random() < .62 ? 'yes' : 'no', .3); } else this.heard = 0; // you said something: he answers
    const A = this.act, u = this.at, e = A ? Math.min(1, u * 6, (LONG[A] - u) * 6) : 0; let mouth = 0, wide = .55, lid = 0, droop = 0, nod = 0, turn = 0, roll = 0, L = null, R = null, up = 0;
    if (A === 'wave') { R = [-.36, .84, .16]; R[0] += Math.sin(u * 13) * .09; mouth = .55; wide = 1; roll = .12; } else if (A === 'yes') { nod = Math.sin(u * 13) * .3; mouth = .35; wide = .8; } else if (A === 'no') { turn = Math.sin(u * 11) * .55; wide = .3; droop = .25; }
    else if (A === 'hide') { const o = u > 1.5 ? .13 : 0; L = [.075 + o, .665, .275]; R = [-.075 - o, .665, .275]; nod = .12; wide = 1; mouth = u > 1.5 ? .9 : 0; } else if (A === 'clap') { const c = .035 + Math.abs(Math.sin(u * 14)) * .12; L = [c, .44, .3]; R = [-c, .44, .3]; mouth = .8; lid = .9; } else if (A === 'itch') { R = [-.245 + Math.sin(u * 26) * .02, .72, .07]; roll = -.25; lid = .35; }
    else if (A === 'tilt') { roll = Math.sin(u * 2) * .4; wide = 1; } else if (A === 'hop') { up = Math.abs(Math.sin(u * 9)) * .07; L = [.3, .82, .12]; R = [-.3, .82, .12]; mouth = 1; wide = 1; } else if (A === 'joy') { L = [.27, .84 + Math.sin(u * 16) * .05, .14]; R = [-.27, .84 - Math.sin(u * 16) * .05, .14]; mouth = 1; lid = .95; up = Math.abs(Math.sin(u * 9)) * .05; } else if (A === 'sad') { nod = .35; droop = 1; lid = .42; wide = .2; } else if (A === 'look') turn = Math.sin(u * 3.4) * .8;
    if (pat) { lid = .95; mouth = .25; roll = .22 * Math.sin(T * 3); nod = .1; } if (this.gab > 0) { this.gab -= dt; mouth = Math.max(mouth, .3 + .7 * Math.abs(Math.sin(this.gab * 19))); }
    // where his body goes
    const v = vel ? Math.hypot(vel.x, vel.z) : 0; a.vel.set(vel?.x || 0, 0, vel?.z || 0).multiplyScalar(1.5); a.seat = null; a.pos.copy(P); let ty = yaw;
    if (hand && where === 'glass') ty = Math.atan2(hand.x - P.x, hand.z - P.z); this.yaw += ang(ty - this.yaw) * (1 - Math.exp(-(hang ? 5 : 9) * dt)); a.yaw = this.yaw;
    if (hang) { const W = 34, D = 3.2, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw); a1.subVectors(P, this.lp).divideScalar(Math.max(dt, .004)); if (!this.set || a1.length() > 12) a1.copy(this.lv); a2.subVectors(a1, this.lv).divideScalar(Math.max(dt, .004)).clampLength(0, 60); this.lv.lerp(a1, .5); const ax = a2.x * cs - a2.z * sn, az = a2.x * sn + a2.z * cs; this.sv.x += (-W * this.sw.x + az * 2.4 - D * this.sv.x) * dt; this.sv.z += (-W * this.sw.z - ax * 2.4 - D * this.sv.z) * dt; this.sw.addScaledVector(this.sv, dt); this.sw.x = clamp(this.sw.x, -1.1, 1.1); this.sw.z = clamp(this.sw.z, -1.1, 1.1); } else { this.sw.multiplyScalar(Math.exp(-9 * dt)); this.sv.set(0, 0, 0); this.lv.set(0, 0, 0); } this.lp.copy(P);
    // under the glass: his palm flat against the inside, where yours is
    let press = 0; const bx = V3(); if (hand && where === 'glass' && !kick) { a1.subVectors(hand, P); const h = clamp(a1.y, .16, .42); a1.y = 0; a1.normalize(); bx.copy(a1).multiplyScalar(.085); a2.copy(P).addScaledVector(a1, .262).setY(P.y + h); press = 1; if (!this.pressed) { this.pressed = true; this.say(.3); this.act = null; } } else this.pressed = false;
    if (hang) { const r = ray(zone, a1.copy(P).setY(P.y + .02), DOWN, 1.2); this.ry = damp(this.ry ?? REACH, r ? clamp((P.y - r.point.y) / S - LOW - .02, .3, REACH) : REACH, 30, dt); } // near the floor he stands on it instead of hanging into it
    let lean = 0; if (kick) { // crouch back, throw himself round, bottom first, and land with both arms up
      const f = kick, k = f < .75 ? 0 : f < 1.05 ? (f - .75) / .3 : f < 1.2 ? 1 : 0, h = f > 1.05 && f < 1.5 ? Math.sin((f - 1.05) / .45 * PI) : 0; a1.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); bx.copy(a1).multiplyScalar(-.1 * k * (f < 1.05 ? 1 : .4) + .1 * h); lean = -1.25 * h + .3 * k; up += h * .09; wide = 1; lid = 0; droop = 0; mouth = f < .75 ? .4 : 1; if (f < .75) nod = Math.sin(f * 17) * .22; else if (h) { L = [.24, .3, -.34]; R = [-.24, .3, -.34]; } else if (f > 1.5) { L = [.3, .84, .16]; R = [-.3, .84, .16]; } }
    this.lean = damp(this.lean, lean, 22, dt); this.bx ??= V3(); this.bx.lerp(bx, 1 - Math.exp(-14 * dt));
    if (look) { a1.copy(look).sub(root.position); const d = Math.hypot(a1.x, a1.z), y = ang(Math.atan2(a1.x, a1.z) - this.yaw); const y1 = Math.abs(y) > 2.4 ? 0 : clamp(y, -1.5, 1.5); a.lookY = clamp(Math.sign(y1) * Math.max(Math.abs(y1) * .45, Math.abs(y1) - .62), -1.1, 1.1) + turn * e; nod = nod * e - clamp(Math.atan2(a1.y - .6 * S, Math.max(d, .1)), -.5, .7) * .5; /* the eyes go to you first, the head comes along half way */ } else { a.lookY = turn * e; nod *= e; }
    a.nodX = damp(a.nodX || 0, nod, 16, dt); a.rollZ = damp(a.rollZ || 0, roll * (pat ? 1 : e), 10, dt);
    if (press) { a1.copy(a2); this.local(a1, this.gp ??= V3()); if (this.gp.x > 0) L = this.gp.toArray(); else R = this.gp.toArray(); wide = 1; mouth = Math.max(mouth, .5); lid = .0; } const side = where === 'handL' || where === 'armL' ? 'L' : 'R', sx = side === 'L' ? .13 : -.13; if (hang) { const o = [sx, this.ry + .06 * (this.ry > .8), .03 + (REACH - this.ry) * .35]; if (side === 'L') { L = o; if (!R) R = [-.27, .2 + .03 * Math.sin(T * 2.3), .13]; } else { R = o; if (!L) L = [.27, .2 + .03 * Math.sin(T * 2.3), .13]; } if (hand && where[0] === 'h') { const o2 = this.local(hand, a1); if (o2.length() < 1.5) { const g = [o2.x, o2.y, o2.z]; side === 'L' ? R = g : L = g; } } }
    const sits = !hang && !kick && v < .15 && where !== 'head'; this.low = damp(this.low ?? 0, sits && !up ? 1 : 0, 9, dt); if (sits) { const o = [.30 + .012 * Math.sin(T * 1.1), .098, .13]; L ??= o; R ??= [-o[0], o[1], o[2]]; } // at rest he sits right down, a hand flat on each side
    a.reach.palm = press ? (this.pl ??= V3()).copy(this.gp).setY(0).normalize() : null; a.reach.L = L ? this.L.set(...L) : null; a.reach.R = R ? this.R.set(...R) : null; a.reach.f = press ? -.9 : hang ? -1 : sits ? 1 : 0; a.lv = 0; a.anim(dt);
    root.scale.setScalar(S); root.rotation.set(this.sw.x + this.lean, this.yaw, this.sw.z, 'YXZ');
    if (hang) root.position.copy(a1.set(-sx, -this.ry, -.03 - (REACH - this.ry) * .35).multiplyScalar(S).applyQuaternion(root.quaternion)).add(P); else { const hop = v > .15 ? Math.abs(Math.sin(a.ph)) * .035 : 0; root.position.copy(P).add(this.bx); root.position.y += (LOW - .125 * this.low) * S + up + hop; }
    if (this.jump) { if (this.jump === 1) { this.off.sub(root.position); this.jump = .999; } const k = this.jump = Math.max(0, this.jump - dt * 3.2), s = k * k * (3 - 2 * k); root.position.addScaledVector(this.off, s); root.position.y += Math.sin(k * PI) * .1; } this.set = true;
    if ((this.blink -= dt) < 0) { if (this.blink < -.11) this.blink = rand(1.6, 4.6); lid = 1; }
    this.mouth = damp(this.mouth, mouth, 18, dt); this.wide = damp(this.wide, wide, 9, dt); this.lid = damp(this.lid, lid, 26, dt); this.droop = damp(this.droop, droop, 9, dt); a.rig.u.uTalk.value.set(this.mouth, this.wide); a.rig.u.uMood.value.set(this.lid, this.droop);
    { // his eyes stay on the player, quicker than his head turns
      const g = a.rig.u.uLook.value, t = look || this.G.me.head; this.local(t, a2); a.rig.pose(a.rig.b.head, a1, q1); a2.sub(a1).applyQuaternion(q1.invert()); a2.y -= .194; a2.z -= .17;
      const z = Math.max(a2.z, .25), k = 1 - Math.exp(-20 * dt); g.x += (clamp(a2.x / z * .026, -.0165, .0165) - g.x) * k; g.y += (clamp(a2.y / z * .019, -.0085, .0080) - g.y) * k; }
    if (this.tag) this.tag.position.copy(root.position).y += hang ? REACH * S + .1 : .82 * S + .09;
  }
}
