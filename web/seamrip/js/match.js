// The referee. Only the room's host runs this; everybody else sees its events and snapshots.
import { V3, rand, pick, snd, randomSpot, cellNear, cellPos, los, gridLos } from './engine.js';
import { Ape, Monster, COLORS } from './actors.js';
import { MODES, INDOOR } from './dress.js';
export const NAMES = ['MOPSY', 'PATCHES', 'FIZZ', 'NUGGET', 'TINSEL', 'BISCUIT', 'WOBBLE', 'PICKLE', 'SOCKS', 'TOFFEE', 'RAGGY', 'BUBBLES', 'CRUMB', 'NOODLE', 'WAFFLE'];
const RULES = { hunt: { bots: 5, time: 300 }, forest: { bots: 7, time: 240 }, mall: { bots: 7, time: 240 }, fight: { bots: 6, time: 600 }, classic: { bots: 0, need: 2 }, loaded: { bots: 0, need: 2 }, potato: { bots: 0, need: 2 }, breaking: { bots: 0, need: 3 } }; // the roulette table is for real players only
export const SEAT = .49, SIT = .968; // a hand's width off the back of the chair
export class Match {
  constructor(G, mode, id) { this.G = G; this.mode = mode; this.phase = 'wait'; this.wait = MODES[mode].zone === 'table' ? 5 : 10; this.t = G.net.online || this.wait === 5 ? this.wait : 3; this.ids = [id]; this.sub = ''; this.st = 0; this.turn = null; this.dark = 0; this.msg = ''; this.bots = []; this.votes = {}; this.aim = null; }
  get hunted() { return !!MODES[this.mode].mon; }
  get zone() { return this.G.zones[MODES[this.mode].zone]; }
  who(id) { return this.G.actor(id); }
  live() { return this.ids.filter(i => this.who(i)?.alive); }
  humans() { return this.ids.filter(i => !this.who(i)?.bot); }
  say(m) { this.msg = m; }
  join(id) { if (this.phase === 'wait' && !this.ids.includes(id) && this.ids.length < 20) this.ids.push(id); }
  get short() { return Math.max(0, (RULES[this.mode].need || 0) - this.ids.length); }
  part(id) { if (this.grabs) { this.free(id); this.drop(id); } this.ids = this.ids.filter(i => i !== id); delete this.votes[id]; if (!this.humans().length) return this.G.endMatch(); if (this.phase !== 'run') return; if (id === this.monId) this.finish('THE MONSTER WENT HOME. APES WIN'); else if (this.turn === id) { this.turn = null; this.mode === 'potato' ? this.deal() : this.next(); } }
  start() {
    const G = this.G, z = this.zone, R = RULES[this.mode], table = z.name === 'table'; this.phase = 'run'; this.t = R.time || 0;
    const names = [...NAMES].sort(() => Math.random() - .5), cols = Object.values(COLORS); while (this.ids.length < R.bots) { const id = 'b' + (++G.botN), a = new Ape(z, names.pop(), pick(cols)); a.id = id; a.bot = true; a.brain = { t: rand(3), brave: Math.random() }; G.addActor(a); this.bots.push(a); this.ids.push(id); }
    const humans = this.humans(); if (this.hunted) this.monId = pick(humans); if (this.mode === 'breaking') this.killer = pick(this.ids);
    const spots = {}, S = [...z.marks.spawn].sort(() => Math.random() - .5), seats = z.marks.seats; let k = 0;
    if (table) { const gap = 10 / this.ids.length; this.ids.sort(() => Math.random() - .5); this.ids.forEach((id, i) => { const n = gap >= 1 ? Math.floor(i * gap) : i < 10 ? i : 10 + Math.floor((i - 10) * 10 / (this.ids.length - 10)), q = seats[n]; /* ten chairs, then the ones between them */ spots[id] = [q[0] * SIT, SEAT, q[2] * SIT, Math.atan2(-q[0], -q[2]), 1]; }); this.order = [...this.ids].sort((a, b) => Math.atan2(spots[a][0], spots[a][2]) - Math.atan2(spots[b][0], spots[b][2])); }
    else this.ids.forEach(id => { const q = id === this.monId ? z.marks.mon[0] : S[k++ % S.length]; const c = cellPos(z, cellNear(z, q[0] + rand(-.8, .8), q[2] + rand(-.8, .8))); spots[id] = id === this.monId ? [q[0], .2, q[2], Math.PI, 0] : [c.x, c.y + .2, c.z, rand(6.28), 0]; });
    G.fire({ k: 'start', mode: this.mode, spots, mon: this.monId }); G.sendWho();
    if (this.mode === 'hunt') { const m = z.marks.mon[0]; this.mon = new Monster(z, 'buttons', cellPos(z, cellNear(z, m[0], m[2]))); this.peace = 10; this.say('HIDE. HE WAKES UP IN 10 SECONDS'); }
    if (this.mode === 'fight') { this.peace = 5; this.hp = {}; for (const i of this.ids) this.hp[i] = 100; this.grabs = {}; this.say('FISTS UP IN 5 SECONDS'); }
    if (this.hunted) { this.grabs = {}; this.peace = 8; this.say(`${this.who(this.monId)?.name} IS THE MONSTER. RUN`); }
    if (this.mode === 'breaking') for (const id of humans) G.tell(id, { k: 'role', killer: id === this.killer });
    if (table) { this.sub = 'intro'; this.st = 4; this.say({ classic: 'SIX CHAMBERS. ONE BULLET', loaded: 'EVERY CLICK ADDS A BULLET', potato: 'DO NOT BE HOLDING IT', breaking: 'ONE OF YOU IS THE KILLER' }[this.mode]); }
  }
  kill(id, by, how) { const a = this.who(id); if (!a?.alive || !this.ids.includes(id)) return; if (this.grabs) { this.free(id); this.drop(id); } this.G.fire({ k: 'kill', id, by, how }); }
  finish(msg) { if (this.phase === 'end') return; this.phase = 'end'; this.t = 7; this.dark = 0; this.sub = 'end'; this.turn = null; this.say(msg); this.G.fire({ k: 'end', msg }); }
  tick(dt) {
    if (this.phase === 'wait' && this.short) { this.t = this.wait; return; }
    if (this.phase === 'wait') { if ((this.t -= dt) <= 0) this.start(); return; }
    if (this.phase === 'end') { if ((this.t -= dt) <= 0) this.G.endMatch(); return; }
    if (this.zone.name === 'table') return this.table(dt);
    this.t -= dt; const L = this.live(), prey = L.filter(i => i !== this.monId); if (this.peace > 0 && (this.peace -= dt) <= 0) { this.say(''); this.G.fire({ k: 'wake' }); }
    for (const b of this.bots) if (b.alive) for (const id of L) { const o = this.who(id); if (o === b) continue; const x = b.pos.x - o.pos.x, z = b.pos.z - o.pos.z, d = Math.hypot(x, z); if (d < .92 && Math.abs(b.pos.y - o.pos.y) < 1.4 && (id !== this.monId)) { const k = (.92 - d) * Math.min(1, dt * 14) / (d || 1), s = V3(b.pos.x + (d ? x : 1) * k, b.pos.y, b.pos.z + z * k); if (gridLos(this.zone, b.pos, s)) b.pos.copy(s); } } // nobody stands inside anybody
    if (this.mode === 'fight') return this.brawl(L, dt);
    if (this.mon) { this.mon.ai(dt, { targets: L.map(i => this.who(i)), peace: this.peace > 0, alert: () => {}, onKill: (m, v) => this.kill(v.id, 'BUTTONS', 'claw') }); }
    const M = this.mon || this.who(this.monId); for (const at in this.grabs || {}) if (!M?.alive || !this.who(at)?.alive || M.head.distanceTo(this.who(at).head) > 5) this.free(at); for (const b of this.bots) if (b.alive) { if (this.grabs?.[b.id]) this.G.dangle(b, dt); else this.run(b, M, dt); }
    for (const id of prey) { const a = this.who(id), p = a.pos, inV = this.zone.marks.vents.some(([x0, y0, x1, y1]) => p.x > x0 && p.x < x1 && -p.z > y0 && -p.z < y1) && p.y < 1; a.ventT = inV ? (a.ventT || 0) + dt : Math.max(0, (a.ventT || 0) - dt * 2); if (a.ventT > 16 && !a.warned) { a.warned = 1; this.G.tell(id, { k: 'toast', s: 'HE CAN SMELL YOU IN THE VENT. GET OUT' }); } if (a.ventT < 5) a.warned = 0; if (a.ventT > 26 && this.mon) { a.ventT = 0; this.kill(id, 'BUTTONS', 'claw'); } }
    if (!prey.length) return this.finish(this.monId ? `${this.who(this.monId).name} TORE EVERYONE APART` : 'BUTTONS GOT EVERYBODY'); if (this.t <= 0) return this.finish(`${prey.length} MADE IT OUT ALIVE`);
    if (this.mode === 'hunt' && !this.humans().some(i => this.who(i).alive)) { this.doom = (this.doom || 0) + dt; if (this.doom > 6) this.finish(`YOU DIED. ${prey.length} STILL HIDING`); }
  }
  /* ---------- fists ---------- */
  // one ape holds another. Whoever is held gets loose after two seconds, and can still swing
  grab(id, at, h) {
    if (this.hunted) { const a = this.who(id), b = this.who(at); if (id !== this.monId || at === id || this.phase !== 'run' || this.peace > 0 || !a?.alive || !b?.alive || !this.ids.includes(at) || Object.keys(this.grabs).length || a.head.distanceTo(b.head) > 3.4) return; this.grabs[at] = { by: id, t: 1e9, h: h === 'L' ? 'L' : 'R' }; this.G.fire({ k: 'grab', id: at, by: id, on: 1, h: this.grabs[at].h }); return; }
    const a = this.who(id), b = this.who(at), n = performance.now(); if (this.mode !== 'fight' || this.phase !== 'run' || this.peace > 0 || id === at || !a?.alive || !b?.alive || !(at in this.hp) || !(id in this.hp) || this.grabs[at] || this.grabs[id] || Object.values(this.grabs).some(g => g.by === id || g.by === at) || a.head.distanceTo(b.head) > 2.1 || (this.safe ??= {})[at] > n || this.safe['x' + id] > n) return; this.grabs[at] = { by: id, t: 2 }; this.G.fire({ k: 'grab', id: at, by: id, on: 1 });
  }
  free(at) { const g = this.grabs?.[at]; if (!g) return; delete this.grabs[at]; const n = performance.now(); (this.safe ??= {})[at] = n + 2500; this.safe['x' + g.by] = n + 1500; this.G.fire({ k: 'grab', id: at, by: g.by, on: 0 }); }
  drop(id) { for (const at in this.grabs || {}) if (this.grabs[at].by === id) this.free(at); }
  brawl(L, dt) {
    for (const at in this.grabs) { const g = this.grabs[at], a = this.who(g.by), b = this.who(at); if ((g.t -= dt) <= 0 || !a?.alive || !b?.alive || a.head.distanceTo(b.head) > 2.6) { this.free(at); continue; } if (a.bot) { const s = b.pos.clone().sub(a.pos).setY(0); if (s.length() < .95) { s.normalize().multiplyScalar(-.98).add(b.pos).setY(a.pos.y); if (gridLos(this.zone, a.pos, s)) a.pos.lerp(s, 1 - Math.exp(-9 * dt)); } } if (b.bot) { const y = a === this.G.me ? a.gaze : a.yaw, s = V3(a.pos.x + Math.sin(y) * .95, b.pos.y, a.pos.z + Math.cos(y) * .95); b.vel.set(0, 0, 0); if (gridLos(this.zone, b.pos, s)) b.pos.lerp(s, 1 - Math.exp(-9 * dt)); b.face(Math.atan2(a.pos.x - b.pos.x, a.pos.z - b.pos.z), dt, 9); b.brain.foe = g.by; } }
    for (const b of this.bots) if (b.alive && !this.grabs[b.id]) { // bots walk up to whoever is closest and swing
      const B = b.brain; B.t -= dt; if (!this.who(B.foe)?.alive || B.t < 0) { B.t = rand(3, 6); B.foe = L.filter(i => i !== b.id).sort((x, y) => this.who(x).pos.distanceTo(b.pos) - this.who(y).pos.distanceTo(b.pos))[Math.random() < .75 ? 0 : 1] ?? null; } const f = this.who(B.foe); if (!f) continue;
      const d = Math.hypot(f.pos.x - b.pos.x, f.pos.z - b.pos.z); if (d > 1.7 || this.peace > 0) { b.goto(f.pos, dt, this.peace > 0 ? 1.2 : 3.4 + B.brave); continue; } b.vel.multiplyScalar(Math.exp(-8 * dt)); b.face(Math.atan2(f.pos.x - b.pos.x, f.pos.z - b.pos.z), dt, 10); if ((B.sw = (B.sw ?? .4) - dt) < 0) { B.sw = rand(.6, 1.2); if (Math.random() < .2 && !this.grabs[f.id]) { this.grab(b.id, f.id); B.sw = .5; continue; } b.punch = .3; if (Math.random() < .7 && Math.abs(f.pos.y - b.pos.y) < 1.3) this.punch(b.id, f.id); else snd.whoosh(b.head, .4); }
    }
    if (L.length <= 1) return this.finish(L.length ? `${this.who(L[0]).name} IS THE LAST APE STANDING` : 'NOBODY IS STANDING'); if (this.t <= 0) { const w = L.sort((a, b) => this.hp[b] - this.hp[a])[0]; return this.finish(`TIME. ${this.who(w).name} WINS ON HEALTH`); } if (!this.humans().some(i => this.who(i).alive) && (this.doom = (this.doom || 0) + dt) > 12) this.finish('YOU WERE BEATEN TO A PULP');
  }
  punch(id, at) {
    const a = this.who(id), b = this.who(at), n = performance.now(); if (this.mode !== 'fight' || this.phase !== 'run' || this.peace > 0 || id === at || !a?.alive || !b?.alive || !(at in this.hp) || !(id in this.hp) || a.head.distanceTo(b.head) > 2.9 || n - (a.lastHit || 0) < 260) return; a.lastHit = n;
    const was = this.hp[at], hp = this.hp[at] = Math.max(0, was - Math.round(a.bot ? this.grabs[at]?.by === id ? rand(8, 13) : rand(13, 24) : rand(16, 27))); this.G.fire({ k: 'hurt', id: at, by: id, hp }); if (b.bot) { b.brain.foe = id; b.brain.t = 5; if (!this.grabs[at]) b.vel.add(b.pos.clone().sub(a.pos).setY(0).normalize().multiplyScalar(5)); } if (!hp) this.kill(at, id, 'punch');
  }
  // an ape with nobody inside it: wanders, listens, and runs for its life
  run(b, M, dt) {
    const B = b.brain; if (!M) return; B.t -= dt; const d = Math.hypot(M.pos.x - b.pos.x, M.pos.z - b.pos.z), sees = d < 13 && los(this.zone, b.head, M.head || V3(M.pos.x, 1.6, M.pos.z)), scared = sees || (d < 4.5 && Math.abs(M.pos.y - b.pos.y) < 2.5); if (scared && !B.run) { B.run = 4; B.go = null; b.yell = .9; snd.ape(b.head); }
    if (B.run > 0) { B.run -= dt; if (!B.go || B.t < 0 || b.pos.distanceTo(B.go) < 1.2) { B.t = 1.4; let best = null, bs = -1e9; for (let i = 0; i < 9; i++) { const s = randomSpot(this.zone, b.pos, 4), q = Math.hypot(s.x - M.pos.x, s.z - M.pos.z) - b.pos.distanceTo(s) * .55; if (q > bs) { bs = q; best = s; } } B.go = best; } b.noise = .9; b.goto(B.go, dt, 4.3 + B.brave * .5); return; } B.run = 0;
    if (!B.go || b.pos.distanceTo(B.go) < 1) { if (B.t < 0) { B.go = randomSpot(this.zone, b.pos, 5); B.t = rand(4, 12); } b.vel.multiplyScalar(Math.exp(-6 * dt)); b.noise = .1; b.lookY = Math.sin(performance.now() / 900 + b.off) * .9; return; } b.lookY = 0; b.noise = .5; b.goto(B.go, dt, 2.3 + B.brave);
  }
  /* ---------- the table ---------- */
  next() { const L = this.live(); if (L.length <= 1) return this.finish(L.length ? `${this.who(L[0]).name} WALKS AWAY` : 'NOBODY WALKS AWAY'); let i = this.order.indexOf(this.last ?? this.order[this.order.length - 1]); for (let n = 0; n < this.order.length; n++) { i = (i + 1) % this.order.length; const id = this.order[i]; if (L.includes(id)) { this.turnTo(id); return; } } }
  turnTo(id) { this.turn = this.last = id; this.sub = 'aim'; this.st = 20; this.botT = rand(2, 4.5); this.say(''); this.G.fire({ k: 'turn', id }); }
  load() { this.n = 0; this.k = 1; this.bullet = Math.floor(Math.random() * 6); this.sub = 'spin'; this.st = 2.4; this.turn = null; this.say('THE CYLINDER SPINS'); this.G.fire({ k: 'spin' }); }
  deal() { const L = this.live(); if (L.length <= 1) return this.finish(L.length ? `${this.who(L[0]).name} WALKS AWAY` : 'NOBODY WALKS AWAY'); this.fuse = rand(9, 21); this.sub = 'hot'; this.pass(pick(L)); }
  pass(id, from) { this.turn = id; this.hold = .7; this.botT = rand(.8, 2.4); this.say(''); this.G.fire({ k: 'pass', id, from }); }
  lights(on) { this.dark = on ? 0 : 1; this.votes = {}; this.sub = on ? 'vote' : 'dark'; this.st = on ? 28 : 11; this.botT = rand(3, 7); this.say(on ? (this.gone || 'NOBODY DIED. ') + 'WHO DID IT? VOTE' : 'LIGHTS OUT'); this.gone = ''; this.G.fire({ k: 'dark', on: this.dark }); if (on) for (const b of this.bots) b.brain.v = rand(3, 20); }
  act(id, at) { // somebody pulled the trigger while pointing at `at`
    if (this.phase !== 'run' || !this.who(id)?.alive || !this.who(at)?.alive || !this.ids.includes(at)) return;
    if (this.sub === 'aim' && this.turn === id) return this.shoot(id, at);
    if (this.sub === 'hot' && this.turn === id && at !== id && this.hold <= 0) return this.pass(at, id);
    if (this.sub === 'dark' && id === this.killer && at !== id && this.st < 9.5) { this.G.fire({ k: 'shot', by: null, at, hit: true }); this.kill(at, '', 'gun'); this.gone = `${this.who(at).name} WAS SHOT. `; this.sub = 'found'; this.st = 1.8; return; }
    if (this.sub === 'vote' && at !== id) { this.votes[id] = at; if (this.live().every(i => this.votes[i])) this.st = Math.min(this.st, 1.5); }
  }
  shoot(id, at) {
    const LD = this.mode === 'loaded', hit = LD ? Math.random() < this.k / 6 : this.n++ === this.bullet, A = this.who(id).name, B = this.who(at).name; this.G.fire({ k: 'shot', by: id, at, hit }); if (hit) this.kill(at, id, 'gun'); this.say(id === at ? (hit ? `${A} SHOT THEMSELVES` : `CLICK. ${A} GOES AGAIN`) : hit ? `${A} SHOT ${B}` : 'CLICK'); if (LD && !hit) this.say(`CLICK. ${this.k = Math.min(6, this.k + 1)} BULLETS IN IT NOW`); this.sub = 'after'; this.st = hit ? 4.5 : 1.7; this.again = !hit && id === at ? id : null; this.reload = hit;
  }
  table(dt) {
    this.st -= dt; if (this.hold > 0) this.hold -= dt; const L = this.live(), T = this.turn && this.who(this.turn);
    if (this.mode === 'classic' || this.mode === 'loaded') {
      if ((this.sub === 'intro' || (this.sub === 'after' && this.reload)) && this.st < 0) { this.reload = false; if (L.length < 2) return this.next(); return this.load(); }
      if (this.sub === 'spin' && this.st < 0) return this.next();
      if (this.sub === 'after' && this.st < 0) return this.again && this.who(this.again)?.alive ? this.turnTo(this.again) : this.next();
      if (this.sub === 'aim') { if (T?.bot) { this.botT -= dt; T.target ??= Math.random() < .3 ? this.turn : pick(L.filter(i => i !== this.turn)); if (this.botT < 0) { const at = T.target; T.target = null; return this.shoot(this.turn, at); } } if (this.st < 0) this.shoot(this.turn, this.turn); }
    } else if (this.mode === 'potato') {
      if ((this.sub === 'intro' || this.sub === 'after') && this.st < 0) return this.deal();
      if (this.sub === 'hot') { this.fuse -= dt; if (this.fuse < 0) { this.say(`${T?.name} WAS HOLDING IT`); const id = this.turn; this.turn = null; this.sub = 'after'; this.st = 4.5; this.kill(id, '', 'potato'); return; } if (T?.bot && (this.botT -= dt) < 0 && this.hold <= 0) this.pass(pick(L.filter(i => i !== this.turn)), this.turn); }
    } else {
      const K = this.who(this.killer); if (!K?.alive && !['found', 'after'].includes(this.sub)) return this.finish(`IT WAS ${K?.name || 'THE ONE WHO LEFT'}. THE TABLE WINS`); if (K?.alive && L.length <= 2) return this.finish(`${K.name} WAS THE KILLER ALL ALONG`);
      if ((this.sub === 'intro' || this.sub === 'after') && this.st < 0) return this.lights(false); if (this.sub === 'found' && this.st < 0) return this.lights(true);
      if (this.sub === 'dark') { if (K.bot && this.st < 9 && (this.botT -= dt) < 0) return this.act(this.killer, pick(L.filter(i => i !== this.killer))); if (this.st < 0) return this.lights(true); }
      if (this.sub === 'vote') { for (const b of this.bots) if (b.alive && (b.brain.v -= dt) < 0 && !this.votes[b.id]) { const V = Object.values(this.votes); this.votes[b.id] = Math.random() < .4 && V.length && V[0] !== b.id ? V[V.length - 1] === b.id ? V[0] : V[V.length - 1] : pick(L.filter(i => i !== b.id && !(b.id !== this.killer && i !== this.killer && Math.random() < .25))) || pick(L.filter(i => i !== b.id)); }
        if (this.st < 0) { const c = {}; for (const i in this.votes) if (L.includes(i)) c[this.votes[i]] = (c[this.votes[i]] || 0) + 1; const R = Object.entries(c).filter(e => L.includes(e[0])).sort((a, b) => b[1] - a[1]); this.sub = 'after'; this.st = 4.5; if (!R.length || R[1]?.[1] === R[0][1]) { this.say('THE TABLE COULD NOT AGREE'); return; } const id = R[0][0]; this.say(`${this.who(id).name} ${id === this.killer ? 'WAS THE KILLER' : 'WAS INNOCENT. THE KILLER IS STILL HERE'}`); this.G.fire({ k: 'shot', by: null, at: id, hit: true }); this.kill(id, '', 'gun'); } }
    }
  }
  left() { return this.live().filter(i => i !== this.monId).length; }
  pub() { return { m: this.mode, n: this.phase === 'wait' ? this.short : 0, p: this.phase, t: Math.ceil(this.t), i: this.ids, s: this.sub, c: Math.max(0, Math.ceil(this.st)), u: this.turn, l: this.left(), d: this.dark, y: this.msg, mi: this.monId, v: this.sub === 'vote' ? this.votes : null, a: this.who(this.turn)?.target || null, mo: this.mon ? [+this.mon.pos.x.toFixed(2), +this.mon.pos.z.toFixed(2), +this.mon.yaw.toFixed(2), +this.mon.lift.toFixed(2), this.mon.state, +this.mon.att.toFixed(2), +this.mon.vel.length().toFixed(1)] : null }; }
}
