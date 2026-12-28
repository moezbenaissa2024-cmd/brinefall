// The place past the two openings: the monsters that live there, and whoever is sitting on top of the giant tree.
// It has its own coordinates. OFF is where it hangs in the lobby.
import { THREE, V3, snd, cellNear, cellPos, randomSpot } from './engine.js';
import { Ape, Monster, APE, SIT } from './actors.js';
import { present } from './dress.js';
export const OFF = V3(0, 3.4, -42);
const LIVE = ['nutcracker', 'stilts'], EDGE = 18.5, r2 = x => Math.round(x * 100) / 100;
export class Den {
  constructor(z, lobby) {
    this.z = z; this.lobby = lobby; this.mons = LIVE.map((k, i) => { const s = z.marks.mon[i], m = new Monster(z, k, cellPos(z, cellNear(z, s[0], s[2]))); m.root.traverse(o => o.frustumCulled = false); z.group.add(m.root); return m; }); this.prey = new Map(); this.hand = V3(); this.pole = V3(-.5, -.9, -.1); this.up = new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), Math.PI); this.dead = new Map();
    // one ape, up where the star would be, holding a present
    const T = z.marks.tree, y = T[1] + 4.86 * 1.75, a = this.top = new Ape(z, '', 0xd8141c); a.pos.set(T[0], y, T[2]); a.yaw = 0; a.seat = V3(T[0], y - SIT * APE, T[2]); a.root.scale.setScalar(2.25); z.group.add(a.root); const { g } = present([.3, .25, .27], 0xc4161e, 0xe6b341); a.root.add(g); this.gift = g; this.still = []; const L = lobby.marks; this.tops = [this.topper(L.tree, 1.2, 1.35, 0xe8a020), this.topper(L.tree2, .56, .62, 0xf07818), this.topper(L.tree3, .56, .62, 0xf07818)]; this.tops[2].a.yaw = Math.PI / 2;
  }
  // the main tree in the mall has one of its own
  topper(T, k, S, col) { const y = T[1] + 4.86 * k, a = new Ape(this.lobby, '', col); a.pos.set(T[0], y, T[2]); a.yaw = -Math.PI / 2; a.seat = V3(T[0], y - SIT * APE, T[2]); a.root.scale.setScalar(S); this.lobby.group.add(a.root); const { g } = present([.3, .25, .27], 0xc4161e, 0xe6b341); a.root.add(g); a.root.traverse(o => o.frustumCulled = false); return { a, g }; }
  hold(a, gift, k) { const r = a.rig, b = r.b, s = Math.sin(performance.now() / 1300 + k) * .012, h = this.hand.set(-.36, .6 + s, .16), q = r.ik('uarmR', 'larmR', 'handR', h, this.pole); b.handR.quaternion.copy(q).invert().multiply(this.up); b.head.rotation.set(.32, Math.sin(performance.now() / 2600 + k) * .3, 0); gift.position.set(-.45, .625 + s, .16); }
  // the two in the machines in the start room: one arm out, one hand up. They are big files, so they come once everything else is there
  display() { if (this.still.length) return; for (const [i, kind, sc] of [[0, 'krampus', .56], [1, 'tatter', .6]]) { const p = this.lobby.marks.statues?.[i]; if (!p) continue; const s = new Monster(this.lobby, kind, V3(...p), 1), y = p[1] - .97 * sc + .3; s.root.position.set(p[0], y, p[2]); s.root.rotation.y = Math.PI; s.root.scale.setScalar(sc); s.root.traverse(o => o.frustumCulled = false); const r = s.rig, H = r.rest; for (const [S, k] of [['L', 1], ['R', -1]]) { const up = (S === 'L') === !i; const h = up ? V3(k * .5, H.handL.y + 1.12, .32) : V3(k * .86, H.handL.y + .8, .3), q = r.ik('uarm' + S, 'larm' + S, 'hand' + S, h, V3(k * .5, -.9, -.2)); if (up) r.b['hand' + S].quaternion.copy(q).invert().multiply(this.up); } this.lobby.group.add(s.root); s.pos.y = p[1]; for (let j = 0; j < 30; j++) r.light(.2, this.lobby); this.still.push(s); } }
  inside(p) { return p.z < OFF.z + EDGE && p.y > 3; }
  // people = everyone standing in the lobby map. Only the room's host moves the monsters; the rest follow the numbers it sends
  tick(dt, me, people, host, kill) {
    const mall = me.zoneN === 'mall' && me.head.z < -13, near = me.zoneN === 'lobby' && me.head.z < -13 && me.head.y > 2.6, T = []; for (const a of people) { let q = this.prey.get(a.id); if (!q) this.prey.set(a.id, q = { id: a.id, pos: V3(), head: V3() }); q.alive = a.alive && !a.ghost && !(this.dead.get(a.id) > performance.now()); q.noise = a.noise; q.lamp = a.lamp; q.head.copy(a.head).sub(OFF); q.pos.set(q.head.x, Math.max(0, q.head.y - .95), q.head.z); if (q.alive && this.inside(a.head)) T.push(q); }
    this.far ??= (() => { this.z.group.updateMatrixWorld(true); return this.z.group.children.filter(o => o.isMesh && !o.isInstancedMesh && o !== this.gift).map(o => { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); return [o, o.geometry.boundingBox.max.z + (o.matrixAutoUpdate ? o.position.z : 0)]; }); })();
    const floor = !mall && me.head.y < 2.9, desk = floor && Math.abs(me.head.x) > 11.2; for (const [o, z] of this.far) o.visible = !desk && (!floor || z > 2); // from the ground floor the back of the halls cannot be seen, from the start room none of it
    snd.shift = OFF; try {
      for (const m of this.mons) {
        const ox = m.pos.x, oz = m.pos.z; if (host) { if (!T.length && !near) { m.root.visible = false; continue; } if (m.state === 'roam' && T.length && (m.itch = (m.itch ?? 6) - dt) < 0) { m.itch = 9 + Math.random() * 9; const q = T[Math.random() * T.length | 0].pos; let b = null, bd = 1e9; for (let i = 0; i < 60; i++) { const s = randomSpot(this.z), d = Math.abs(s.distanceTo(q) - 4); if (d < bd) { bd = d; b = s; } } m.goal = b; m.gt = 22; } // wandering, but it always drifts towards whoever came in
          { let d = 99; for (const q of T) d = Math.min(d, Math.hypot(q.pos.x - m.pos.x, q.pos.z - m.pos.z)); m.speedK = m.state === 'roam' && d > 12 ? 1.8 : 1; } // covers ground while nobody can see it
          m.ai(dt, { targets: T, peace: false, alert: () => { }, onKill: (_, v) => { this.dead.set(v.id, performance.now() + (m.k.crawl ? 7600 : 5000)); kill(v.id, m.kind); } }); if (m.tgt && !T.includes(m.tgt)) { m.tgt = null; if (m.state === 'chase') { m.state = 'roam'; m.goal = null; m.gn = -1; m.spring = 0; } } }
        else if (m.net) { const [x, zz, y, s, l, g, t] = m.net, k = 1 - Math.exp(-12 * dt); if (Math.hypot(x - m.pos.x, zz - m.pos.z) > 5) m.pos.set(x, 0, zz); m.pos.x += (x - m.pos.x) * k; m.pos.z += (zz - m.pos.z) * k; m.vel.set((m.pos.x - ox) / dt, 0, (m.pos.z - oz) / dt); m.yaw += Math.atan2(Math.sin(y - m.yaw), Math.cos(y - m.yaw)) * k; m.lift += (l - m.lift) * k; const st = ['roam', 'chase', 'search', 'feed'][s] || 'roam'; if (st === 'chase' && m.state !== 'chase') { m.eye.set(m.pos.x, m.k.h * m.size, m.pos.z); snd.scream(m.eye); } m.state = st; m.att = t; m.gear = ['wind', 'go', 'rest'][g]; m.t += dt; }
        m.root.visible = near && !(me.pinned && m.k.crawl) && Math.hypot(m.pos.x - me.head.x, m.pos.z - me.head.z + OFF.z) < 46; if (m.root.visible) m.anim(dt);
      }
    } finally { snd.shift = null; }
    const a = this.top; a.root.visible = near || mall; if (near || mall) { a.anim(dt); const r = a.rig, b = r.b, s = Math.sin(performance.now() / 1300) * .012, h = this.hand.set(-.36, .6 + s, .16); /* right arm out to the side, palm up, the present resting on it */ const q = r.ik('uarmR', 'larmR', 'handR', h, this.pole); b.handR.quaternion.copy(q).invert().multiply(this.up); b.head.rotation.set(.32, Math.sin(performance.now() / 2600) * .3, 0); this.gift.position.set(-.45, .625 + s, .16); }
    { const on = (me.zoneN === 'lobby' && !near) || mall; const desk = me.head.x < -7; for (const s of this.still) s.root.visible = on && desk; this.tops.forEach((t, i) => { t.a.root.visible = on && (!i || (i === 1 ? desk : me.head.x > 3)); if (t.a.root.visible) { t.a.anim(dt); this.hold(t.a, t.g, i * 2 + 2); } }); }
    let hot = false; if (near) for (const m of this.mons) if (m.state === 'chase' && Math.hypot(m.pos.x - me.head.x, m.pos.z - me.head.z + OFF.z) < 14 && this.inside(me.head)) hot = true; return hot;
  }
  pack() { return this.mons.map(m => [r2(m.pos.x), r2(m.pos.z), r2(m.yaw), ['roam', 'chase', 'search', 'feed'].indexOf(m.state), r2(m.lift), ['wind', 'go', 'rest'].indexOf(m.gear), r2(Math.max(0, m.att))]); }
  unpack(d) { if (Array.isArray(d)) d.slice(0, this.mons.length).forEach((v, i) => { if (Array.isArray(v) && v.length === 7 && v.every(Number.isFinite)) this.mons[i].net = v; }); }
}
