// SANDBOX: a warehouse where nothing is at stake. Wear any monster, put monkeys and bodies on the floor, take them apart, bring them back.
import { THREE, V3, Rig, rand, pick, clamp, snd, ray, pushOut, gridLos, cellNear, cellPos, defs } from './engine.js';
import { Ape, COLORS, KINDS, TALL } from './actors.js';
import { Match, NAMES } from './match.js';
import { canvasTex, MONO } from './dress.js';
const DOWN = V3(0, -1, 0), v = V3(), w = V3(), FAR = { pos: V3(0, 0, 999), head: V3(0, 0, 999) }, MOST = 8;
export const GATE = -7, YARD = ['tatter', 'krampus', 'cyclops', 'rot', 'mimic', 'stone', 'kaiju'], ROSTER = ['tatter', 'krampus', 'cyclops', 'rot', 'mimic', 'stone', 'kaiju', 'nutcracker', 'stilts', 'violet', 'buttons'], ARMS = ROSTER.filter(k => k !== 'violet' && k !== 'buttons');
export const BODIES = ['MONKEY', 'STANDING BODY', 'RAGDOLL'];
/* ---------- the referee, on the host only. It never ends, and anybody can walk in ---------- */
export class Sand {
  constructor(G) { this.G = G; this.ids = []; this.bots = []; this.grabs = {}; this.torn = {}; this.kills = {}; this.dead = {}; }
  get zone() { return this.G.zones.yard; }
  who(id) { return this.G.actor(id); }
  spot() { const q = pick(this.zone.marks.spawn); return [q[0] + rand(-.5, .5), q[1], q[2] + rand(-.5, .5)]; }
  join(id) { if (!this.ids.includes(id)) this.ids.push(id); delete this.dead[id]; this.G.fire({ k: 'sand', id, p: this.spot(), yaw: this.zone.marks.yaw, dead: this.bots.filter(b => !b.alive).map(b => b.id) }); }
  part(id) { if (!this.ids.includes(id)) return; this.free(id); this.drop(id); this.ids = this.ids.filter(i => i !== id); delete this.dead[id]; delete this.kills[id]; if (!this.ids.length) this.clear(); }
  humans() { return this.ids.map(i => this.who(i)).filter(a => a?.alive && a.zoneN === 'yard'); }
  /* ----- bodies ----- */
  spawn(kind, id) {
    const G = this.G, z = this.zone, me = this.who(id); if (!(kind in BODIES) || me?.zoneN !== 'yard') return; if (this.bots.length >= MOST) this.remove(this.bots.find(b => !b.alive) || this.bots[0]);
    const taken = p => this.bots.some(b => b.pos.distanceTo(p) < 1.1), y = me === G.me ? me.gaze : me.yaw; let p = null; if (me.head.x > GATE + 1) for (const [d, a] of [[2, 0], [2.2, .7], [2.2, -.7], [3, .3], [3, -.3]]) { const c = cellPos(z, cellNear(z, me.head.x + Math.sin(y + a) * d, me.head.z + Math.cos(y + a) * d)); if (!taken(c)) { p = c; break; } } if (!p) { const F = [...z.marks.fight].sort(() => Math.random() - .5); for (const f of F) { const c = cellPos(z, cellNear(z, f[0], f[2])); if (!taken(c)) { p = c; break; } } p ??= cellPos(z, cellNear(z, F[0][0], F[0][2])); }
    const b = new Ape(z, pick(NAMES), pick(Object.values(COLORS))); b.id = 'b' + (++G.botN); b.bot = true; b.mode = kind; b.brain = { t: rand(1), brave: Math.random() }; b.pos.copy(p); b.pos.y = kind === 2 ? .9 : 0; b.yaw = Math.atan2(me.head.x - p.x, me.head.z - p.z); b.zoneN = 'yard'; G.addActor(b); this.bots.push(b); G.sendWho(); snd.play('land', V3(p.x, .2, p.z), { v: 1 });
  }
  remove(b) { this.free(b.id); this.bots = this.bots.filter(o => o !== b); delete this.torn[b.id]; this.G.dropActor(b.id); }
  clear() { for (const b of [...this.bots]) this.remove(b); this.G.sendWho(); }
  back() { const L = this.bots.filter(b => !b.alive || this.torn[b.id]); if (!L.length) return; for (const b of L) { delete this.torn[b.id]; b.pos.y = b.mode === 2 ? .7 : 0; b.vel.set(0, 0, 0); b.vy = 0; b.brain = { t: 0, brave: Math.random() }; } this.G.fire({ k: 'back', ids: L.map(b => b.id) }); }
  ask(id, d) { const n = performance.now(); if (n - ((this.at ??= {})[id] || 0) < 250 || !this.ids.includes(id)) return; this.at[id] = n; if (d.a === 'spawn') this.spawn(d.m | 0, id); if (d.a === 'back') this.back(); if (d.a === 'clear') this.clear(); }
  /* ----- hands ----- */
  may(a, b) { return a && b && a !== b && a.alive && b.alive && a.zoneN === 'yard' && b.zoneN === 'yard' && a.form !== 'ape' && b.form === 'ape' && a.head.x > GATE && b.head.x > GATE; } // nobody dies on the safe side
  grab(id, at, h) { const a = this.who(id), b = this.who(at); if (this.grabs[at] || Object.values(this.grabs).some(g => g.by === id) || !a?.alive || !b?.alive || a.head.distanceTo(b.head) > 3.8 || !(this.may(a, b) || (b.bot && b.mode === 2 && a.zoneN === 'yard'))) return; h = h === 'L' ? 'L' : 'R'; this.grabs[at] = { by: id, h }; this.G.fire({ k: 'grab', id: at, by: id, on: 1, h }); }
  free(at) { const g = this.grabs[at]; if (!g) return; delete this.grabs[at]; this.G.fire({ k: 'grab', id: at, by: g.by, on: 0 }); }
  drop(id) { for (const at in this.grabs) if (this.grabs[at].by === id) this.free(at); }
  kill(id, by, how) { const a = this.who(id); if (!a?.alive || a.zoneN !== 'yard') return; this.free(id); this.drop(id); this.G.fire({ k: 'kill', id, by, how }); if (!a.bot) this.dead[id] = how === 'head' ? 3.6 : 3.4; }
  score(id) { this.kills[id] = (this.kills[id] || 0) + 1; }
  tick(dt) {
    for (const id in this.dead) if ((this.dead[id] -= dt) <= 0) { delete this.dead[id]; delete this.torn[id]; this.G.fire({ k: 'back', ids: [id], p: this.spot(), yaw: this.zone.marks.yaw }); }
    for (const at in this.grabs) { const a = this.who(this.grabs[at].by), b = this.who(at); if (!a?.alive || !b?.alive || a.zoneN !== 'yard' || b.zoneN !== 'yard' || a.head.distanceTo(b.head) > 5 || (a.form === 'ape' && b.mode !== 2)) this.free(at); }
    const mon = this.humans().filter(a => a.form !== 'ape' && a.head.x > GATE), all = [...this.humans(), ...this.bots.filter(b => b.alive)];
    for (const b of this.bots) {
      if (!b.alive) continue; const g = this.grabs[b.id]; b.held = !!g; if (b.mode === 2) { this.rag(b, g, dt); continue; } if (g) { b.vy = 0; this.G.dangle(b, dt); continue; }
      const r = ray(this.zone, v.copy(b.pos).setY(b.pos.y + .5), DOWN, 9), y = r ? r.point.y : 0; if (b.pos.y > y + .02) { b.vy = (b.vy || 0) - 9.8 * dt; b.pos.y = Math.max(y, b.pos.y + b.vy * dt); } else { b.pos.y = y; b.vy = 0; }
      for (const o of all) { if (o === b) continue; const x = b.pos.x - o.head.x, q = b.pos.z - o.head.z, d = Math.hypot(x, q); if (d < .8 && Math.abs(b.pos.y + TALL - o.head.y) < 1.2) { const k = (.8 - d) * Math.min(1, dt * 14) / (d || 1); w.set(b.pos.x + (d ? x : 1) * k, b.pos.y, b.pos.z + q * k); if (gridLos(this.zone, b.pos, w)) b.pos.copy(w); } }
      if (b.mode === 1) { b.vel.set(0, 0, 0); b.lookY = Math.sin(performance.now() / 1400 + b.off) * .5; continue; }
      let M = FAR, d = 1e9; for (const m of mon) { const q = m.head.distanceTo(b.head); if (q < d) { d = q; M = m; } } Match.prototype.run.call(this, b, M, dt);
    }
  }
  // a limp body: it goes where the hand that has it goes, and falls and slides when it is let go
  rag(b, g, dt) {
    const z = this.zone, a = g && this.who(g.by), P = b.pos, floor = y => { const r = ray(z, v.set(P.x, y + .4, P.z), DOWN, 9); return r ? r.point.y : 0; };
    if (a) { const h = this.G.handOf(a, g.h); w.subVectors(h, a.head).setY(0); if (w.lengthSq() > .01) w.normalize(); w.multiplyScalar(.12).add(h); w.y -= .74; w.y = Math.max(w.y, floor(P.y)); v.set(w.x, w.y + .7, w.z).sub(a.head); const l = v.length(), hit = ray(z, a.head, v.clone().divideScalar(l || 1), l); if (hit) { const k = Math.max(0, hit.distance - .25) / l; w.x = a.head.x + v.x * k; w.z = a.head.z + v.z * k; } const n = P.clone().lerp(w, 1 - Math.exp(-16 * dt)); b.vel.lerp(v.subVectors(n, P).divideScalar(Math.max(dt, .004)), .3).clampLength(0, 9); P.copy(n); b.face(Math.atan2(a.head.x - P.x, a.head.z - P.z), dt, 6); b.down = false; return; }
    b.vel.y -= 9.8 * dt; P.addScaledVector(b.vel, Math.min(dt, .03)); v.set(P.x, P.y + .45, P.z); const x = v.x, q = v.z; if (pushOut(z, v, .34)) { P.x = v.x; P.z = v.z; if (Math.abs(v.x - x) + Math.abs(v.z - q) > .004) { b.vel.x *= .5; b.vel.z *= .5; } }
    const y = floor(P.y); if (P.y <= y + .01) { if (b.vel.y < -2.5) snd.play('land', P, { v: 1.2 }); P.y = y; b.vel.y = 0; const f = Math.exp(-7 * dt); b.vel.x *= f; b.vel.z *= f; b.down = true; } else if (P.y > y + .25) b.down = false; if (P.y < -4) P.set(3, 1, 1.6);
  }
  pub() { return { k: Object.entries(this.kills).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([i, n]) => [this.who(i)?.name || 'APE', n]) }; }
}
/* ---------- the black screens on the brick wall ---------- */
const halves = new Map();
// a white dotted picture of one of them, like newsprint
function portrait(R, k) {
  if (halves.has(k)) return halves.get(k); const N = 96, S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, .1, 20), rt = new THREE.WebGLRenderTarget(N, N), r = new Rig(k, 1), u = r.u; u.uPA.value.set(.5, .5, .5); u.uPC.value.set(2.6, 2.6, 2.6); u.uPD.value.set(.55, .55, .63); S.add(r.root); r.root.rotation.y = .32; const h = (r.rest.head || r.rest.b0).y - (k === 'ape' ? .06 : 0), tall = k === 'tatter' ? 1.5 : k === 'krampus' ? 1.45 : k === 'mimic' ? 1.5 : k === 'ape' ? .56 : 1.25; if (r.b.uarmL) { r.b.uarmL.rotation.z = .1; r.b.uarmR.rotation.z = -.1; } cam.position.set(0, h + .08, tall * 2.9); cam.lookAt(0, h + .02, 0); r.root.updateMatrixWorld(true);
  const px = new Uint8Array(N * N * 4), was = R.getRenderTarget(), xr = R.xr.enabled, tm = R.toneMapping, cc = new THREE.Color(), ca = R.getClearAlpha(); R.getClearColor(cc); R.xr.enabled = false; R.toneMapping = THREE.NoToneMapping; R.setClearColor(0x000000, 0); R.setRenderTarget(rt); R.clear(); R.render(S, cam); R.readRenderTargetPixels(rt, 0, 0, N, N, px); R.setRenderTarget(was); R.xr.enabled = xr; R.toneMapping = tm; R.setClearColor(cc, ca); rt.dispose();
  const c = document.createElement('canvas'); c.width = c.height = 384; const x = c.getContext('2d'), s = 384 / N * 2; x.fillStyle = '#1b1c1f'; x.fillRect(0, 0, 384, 384); x.fillStyle = '#eceef0'; let lo = 1, hi = 0; const L = (i, j) => { const o = ((N - 1 - j) * N + i) * 4; return px[o + 3] < 40 ? -1 : Math.sqrt((px[o] * .5 + px[o + 1] * .4 + px[o + 2] * .25) / 255); }; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const l = L(i, j); if (l >= 0) { lo = Math.min(lo, l); hi = Math.max(hi, l); } }
  for (let j = 0; j < N / 2; j++) for (let i = 0; i < N / 2; i++) { const l = (L(i * 2, j * 2) + L(i * 2 + 1, j * 2) + L(i * 2, j * 2 + 1) + L(i * 2 + 1, j * 2 + 1)) / 4; if (l < -.4) continue; const q = clamp((l - lo) / Math.max(.05, hi - lo), 0, 1); x.beginPath(); x.arc(i * s + s / 2 + (j % 2 ? s / 2 : 0), j * s + s / 2, s * (.1 + .5 * q), 0, 7); x.fill(); }
  halves.set(k, c); return c;
}
export class Boards {
  constructor(G, z) {
    this.G = G; const M = z.marks, on = () => G.me.zoneN === 'yard', put = ([x, y, zz, ww, hh, a], px, fn) => { const c = canvasTex(px, Math.round(px * hh / ww)), m = new THREE.Mesh(new THREE.PlaneGeometry(ww, hh), new THREE.MeshBasicMaterial({ map: c.t, fog: false, toneMapped: false })); m.position.set(x, y, zz); m.rotation.y = a * Math.PI / 180; z.group.add(m); if (fn) G.touch.add(m, ww, hh, (u, q) => { const n = performance.now(); if (n < (this.next || 0)) return; this.next = n + 450; snd.click(G.me.head); fn(u, 1 - q); }, on); return c; };
    this.R = put(M.roster, 2048, (u, q) => { const k = [...ROSTER, 'ape'][Math.floor(q * 2) * 6 + Math.min(5, Math.floor(u * 6))]; if (k) G.wearMonster(k); });
    this.A = put(M.desk[1], 1024, (u, q) => [() => G.sand('spawn', 0), () => G.sand('spawn', 1), () => G.sand('spawn', 2), () => G.sand('back')][(q > .5 ? 2 : 0) + (u > .5 ? 1 : 0)]());
    this.B = put(M.desk[0], 768, u => u > .5 ? G.sand('clear') : G.wearMonster('ape')); this.K = put(M.best, 640); this.buttons(this.A, [['MONKEY'], ['STANDING', 'BODY'], ['RAGDOLL'], ['BRING', 'THEM BACK']], 2); this.buttons(this.B, [['BE A', 'MONKEY'], ['CLEAR']], 2); this.draw(); this.score([]);
  }
  buttons(c, L, n) { const { x } = c, W = c.c.width, H = c.c.height, r = Math.ceil(L.length / n), w = W / n, h = H / r; x.fillStyle = '#060708'; x.fillRect(0, 0, W, H); x.textAlign = 'center'; x.textBaseline = 'middle'; L.forEach((s, i) => { const X = i % n * w, Y = Math.floor(i / n) * h; x.fillStyle = '#17191c'; x.fillRect(X + 14, Y + 14, w - 28, h - 28); x.strokeStyle = '#6a6e74'; x.lineWidth = 4; x.strokeRect(X + 14, Y + 14, w - 28, h - 28); x.fillStyle = '#f2f3f5'; x.font = `${Math.min(92, w / 4.6)}px ${MONO}`; s.forEach((t, k) => x.fillText(t, X + w / 2, Y + h / 2 + (k - (s.length - 1) / 2) * Math.min(80, w / 5), w - 50)); }); c.up(); }
  draw() {
    const G = this.G, { x, c } = this.R, W = c.width, H = c.height, w = W / 6, h = H / 2, f = G.me.form; x.fillStyle = '#060708'; x.fillRect(0, 0, W, H); x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    [...ROSTER, 'ape'].forEach((k, i) => { const X = i % 6 * w, Y = Math.floor(i / 6) * h, on = f === k; x.fillStyle = '#101114'; x.fillRect(X + 10, Y + 10, w - 20, h - 20); x.strokeStyle = on ? '#f2f3f5' : '#3a3d42'; x.lineWidth = on ? 6 : 3; x.strokeRect(X + 10, Y + 10, w - 20, h - 20); try { x.drawImage(portrait(G.three.renderer, k), X + 22, Y + 22, w - 44, h - 128, ); } catch (e) { console.warn(k, e); } x.fillStyle = '#f2f3f5'; x.font = `46px ${MONO}`; x.fillText(k === 'ape' ? 'MONKEY' : KINDS[k].title.replace('THE ', ''), X + w / 2, Y + h - 68, w - 40); x.strokeStyle = on ? '#3dff7a' : '#d8dade'; x.lineWidth = 3; x.beginPath(); x.roundRect(X + w / 2 - 62, Y + h - 56, 124, 38, 12); x.stroke(); x.fillStyle = on ? '#3dff7a' : '#f2f3f5'; x.font = `36px ${MONO}`; x.fillText(on ? 'ON' : 'USE', X + w / 2, Y + h - 26); }); this.R.up();
  }
  score(L) { const k = JSON.stringify(L); if (k === this.sk) return; this.sk = k; const { x, c } = this.K, W = c.width, H = c.height; x.fillStyle = '#060708'; x.fillRect(0, 0, W, H); x.textBaseline = 'alphabetic'; x.fillStyle = '#f2f3f5'; x.textAlign = 'center'; x.font = `96px ${MONO}`; x.fillText('MOST KILLS', W / 2, 96); if (!L.length) { x.fillStyle = '#9a9da3'; x.font = `60px ${MONO}`; x.fillText('NOBODY YET', W / 2, 170); } x.strokeStyle = '#3a3d42'; x.lineWidth = 3; for (let i = 0; i < 9; i++) { const y = 206 + i * 66; if (y > H - 20) break; x.beginPath(); x.moveTo(36, y); x.lineTo(W - 36, y); x.stroke(); const q = L[i]; if (q) { x.fillStyle = '#f2f3f5'; x.font = `58px ${MONO}`; x.textAlign = 'left'; x.fillText(String(q[0]).slice(0, 12), 44, y - 14, W - 200); x.textAlign = 'right'; x.fillText(String(q[1] | 0), W - 44, y - 14); } } this.K.up(); }
}
