// Sound: recorded samples (see CREDITS.md) played in 3D, with a few synthesised layers underneath.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rand = (a, b) => a + Math.random() * (b - a);
const SETS = { gun: 6, dry: 2, shell: 3, tap: 5, mtl: 5, snow: 5, land: 2, stomp: 3, whoosh: 3, punch: 3, rip: 3, skull: 2, squish: 4, die: 4, ape: 4, roar: 3, shriek: 2, moan: 3, scare: 2, servo: 2, hit: 2 };
const ONE = ['cock', 'spin', 'laugh', 'whisper', 'breath', 'ok', 'back', 'key', 'win', 'lose', 'door', 'scrape', 'chains', 'creak', 'bells', 'sleigh', 'amb', 'drone', 'xmas'];
export const ears = { p: V(), r: V(1, 0, 0), f: V(0, 0, -1) };
let AC, master, verb, noiseB; const buf = {}, last = {}; const t = V();
export const snd = {
  ready: false, volume: 1, musicOn: true,
  start() {
    if (AC) { AC.resume(); return; }
    AC = new (window.AudioContext || window.webkitAudioContext)(); this.ac = AC;
    const comp = AC.createDynamicsCompressor(); comp.threshold.value = -10; comp.ratio.value = 5; comp.attack.value = .002; comp.release.value = .16; master = AC.createGain(); this.out = AC.createGain(); this.out.gain.value = this.volume; this.bus = master; master.connect(comp).connect(this.out).connect(AC.destination);
    noiseB = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const d = noiseB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // stone-and-steel room response: early slaps, then a dark tail
    const L = AC.sampleRate * 2.4 | 0, ir = AC.createBuffer(2, L, AC.sampleRate); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); let lp = 0; for (let i = 0; i < L; i++) { const k = i / L; lp += ((Math.random() * 2 - 1) - lp) * (.75 - .6 * k); q[i] = lp * Math.pow(1 - k, 3.4); } for (const [ms, g] of [[11, .8], [19, .6], [31, .5], [47, .35]]) q[(ms + c * 2.3) * AC.sampleRate / 1000 | 0] += g; }
    verb = AC.createConvolver(); verb.buffer = ir; const vg = AC.createGain(); vg.gain.value = .5; verb.connect(vg).connect(master);
    this.chase = AC.createGain(); this.chase.gain.value = 0; this.chase.connect(master); this.bed = AC.createGain(); this.bed.gain.value = .32; this.bed.connect(master); this.music = AC.createGain(); this.music.gain.value = 0; this.music.connect(master);
    const names = [...ONE]; for (const k in SETS) for (let i = 0; i < SETS[k]; i++) names.push(k + i);
    this.loading = Promise.all(names.map(async n => { try { const r = await fetch(`audio/${n}.mp3`); buf[n] = await AC.decodeAudioData(await r.arrayBuffer()); } catch { /* one missing sound must not stop the game */ } })).then(() => { this.ready = true; const loop = (n, g, rate = 1) => { if (!buf[n]) return; const s = AC.createBufferSource(); s.buffer = buf[n]; s.loop = true; s.playbackRate.value = rate; s.connect(g); s.start(); }; loop('amb', this.bed); loop('drone', this.chase, 1.35); loop('drone', this.bed, .6); loop('xmas', this.music); });
    for (const f of [55, 58.4, 82.5]) { const o = AC.createOscillator(), lp = AC.createBiquadFilter(), q = AC.createGain(), l = AC.createOscillator(), lg = AC.createGain(); o.type = 'sawtooth'; o.frequency.value = f; lp.frequency.value = 380; q.gain.value = .07; l.type = 'square'; l.frequency.value = 5.2; lg.gain.value = .05; l.connect(lg).connect(q.gain); l.start(); o.connect(lp).connect(q).connect(this.chase); o.start(); }
  },
  setVolume(v) { this.volume = v; if (this.out) this.out.gain.setTargetAtTime(v, AC.currentTime, .05); },
  listen() { if (!AC) return; const l = AC.listener, n = AC.currentTime, { p, f } = ears; if (l.positionX) { for (const [k, v] of [['positionX', p.x], ['positionY', p.y], ['positionZ', p.z], ['forwardX', f.x], ['forwardY', f.y], ['forwardZ', f.z]]) l[k].setTargetAtTime(v, n, .015); } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, 0, 1, 0); } },
  // p null = inside your own head
  chain(p, v, rev, ref = 1.6) {
    if (p && this.shift) p = p.clone().add(this.shift);
    const g = AC.createGain(); g.gain.value = v; let e = g; if (p) { const d = p.distanceTo(ears.p); if (v / (1 + d * .4) < .006) return null; const lp = AC.createBiquadFilter(); lp.frequency.value = Math.max(700, 19000 / (1 + d * d * .012)); const pn = AC.createPanner(); pn.panningModel = d < 14 && v > .5 ? 'HRTF' : 'equalpower'; pn.distanceModel = 'inverse'; pn.refDistance = ref; pn.rolloffFactor = 1.15; if (pn.positionX) { pn.positionX.value = p.x; pn.positionY.value = p.y; pn.positionZ.value = p.z; } else pn.setPosition(p.x, p.y, p.z); g.connect(lp).connect(pn); e = pn; }
    e.connect(master); if (rev) { const r = AC.createGain(); r.gain.value = rev; e.connect(r).connect(verb); } return g;
  },
  play(n, p, { v = 1, rate = 1, jit = .06, rev = .35, ref, delay = 0 } = {}) {
    if (!AC) return false; if (SETS[n]) { let i = Math.floor(Math.random() * SETS[n]); if (i === last[n]) i = (i + 1) % SETS[n]; last[n] = i; n += i; } const b = buf[n]; if (!b) return false; const o = this.chain(p, v, rev, ref); if (!o) return true;
    const s = AC.createBufferSource(); s.buffer = b; s.playbackRate.value = rate * rand(1 - jit, 1 + jit); s.connect(o); s.start(AC.currentTime + delay); return true;
  },
  noise(p, { v = .4, t = .15, f = 800, f2 = f, q = 1, type = 'lowpass', a = .003, rev = .4 } = {}) { if (!AC) return; const o = this.chain(p, v, rev); if (!o) return; const n = AC.currentTime, s = AC.createBufferSource(), b = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = noiseB; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, n); b.frequency.exponentialRampToValueAtTime(Math.max(20, f2), n + t); g.gain.setValueAtTime(.0001, n); g.gain.exponentialRampToValueAtTime(1, n + a); g.gain.exponentialRampToValueAtTime(.0001, n + t); s.connect(b).connect(g).connect(o); s.start(n, Math.random()); s.stop(n + t + .05); },
  tone(p, { v = .3, t = .3, f = 200, f2 = f, type = 'sine', wob = 0, wf = 20, a = .005, rev = .4, lp = 4000, delay = 0 } = {}) { if (!AC) return; const o = this.chain(p, v, rev); if (!o) return; const n = AC.currentTime + delay, s = AC.createOscillator(), g = AC.createGain(), b = AC.createBiquadFilter(); b.frequency.value = lp; s.type = type; s.frequency.setValueAtTime(f, n); s.frequency.exponentialRampToValueAtTime(Math.max(15, f2), n + t); if (wob) { const l = AC.createOscillator(), lg = AC.createGain(); l.frequency.value = wf; lg.gain.value = wob; l.connect(lg).connect(s.frequency); l.start(n); l.stop(n + t); } g.gain.setValueAtTime(.0001, n); g.gain.exponentialRampToValueAtTime(1, n + a); g.gain.exponentialRampToValueAtTime(.0001, n + t); s.connect(b).connect(g).connect(o); s.start(n); s.stop(n + t + .05); },
  // --- what the game calls
  tap(p, k = 1, kind = 'tap') { this.play(kind, p, { v: Math.min(.9, .55 * k), rate: 1.05, jit: .1, rev: .25 }); },
  land(p, k = 1) { this.play('land', p, { v: .7 * k }); },
  step(p, w = 1) { this.play('stomp', p, { v: 1.5 * w, rate: 1.1 - w * .2, rev: .5, ref: 3 }); },
  stomp(p, w = 1) { const d = (this.shift ? p.clone().add(this.shift) : p).distanceTo(ears.p), f = Math.min(1, Math.max(0, (24 - d) / 10)); if (f > 0) this.play('stomp', p, { v: 2.3 * w * f, rate: .8, jit: .08, rev: .6, ref: 4.5 }); }, // heavy, about a room away
  skit(p) { this.play('mtl', p, { v: .35, rate: 1.9, rev: .2 }); },
  roar(p, k = 1, v = 1) { this.play('roar', p, { v: 1.3 * v, rate: Math.min(1.5, .75 + k * .3), rev: .7, ref: 4 }); },
  scream(p, v = 1) { this.play('shriek', p, { v: 1.2 * v, rev: .8, ref: 4 }); },
  moan(p, k = 1) { this.play('moan', p, { v: .9, rate: .7 + k * .25, rev: .8, ref: 2.5 }); },
  ape(p) { this.play('ape', p, { v: .8, jit: .14 }); },
  yelp(p) { this.play('die', p, { v: 1, jit: .1, rev: .5, ref: 2.5 }); },
  gore(p, k = 1) { this.play('rip', p, { v: 1.2 * k, ref: 2.5 }); this.play('squish', p, { v: .8 * k, delay: .12, ref: 2 }); },
  head(p) { this.play('skull', p, { v: 1.5, rev: .3, ref: 3 }); this.play('squish', p, { v: 1, delay: .1, rate: .8, ref: 2 }); this.play('squish', p, { v: .6, delay: .45, rate: 1.1, ref: 2 }); },
  splat(p, v = .4) { this.play('squish', p, { v, rate: 1.3, jit: .2 }); },
  hit(p) { this.play('punch', p, { v: 1, ref: 2 }); },
  gun(p) { this.play('gun', p, { v: 2.1, jit: .03, rev: .85, ref: 8 }); },
  dry(p) { this.play('dry', p, { v: 1.3, jit: .03, rev: .3, ref: 3 }); },
  spin(p) { this.play('spin', p, { v: .9, ref: 3 }); this.play('cock', p, { v: 1, delay: .95, ref: 3 }); },
  shot(p) { this.play('gun', p, { v: 1.3, rate: 1.16, jit: .04, rev: .6, ref: 6 }); },
  metal(p, v = .5) { this.play('hit', p, { v, jit: .15 }); },
  whoosh(p, v = .4) { this.play('whoosh', p, { v, jit: .15, rev: .1 }); },
  scare() { this.play('scare', null, { v: 2.6, jit: .02, rev: .4 }); this.play('roar', null, { v: 2, rate: .8, rev: .5 }); this.play('stomp', null, { v: 2.2, rate: .7 }); this.play('shriek', null, { v: 1.7, rate: 1.15, delay: .3, rev: .5 }); },
  click(p) { this.play('key', p, { v: .6, rev: .1 }) || this.tone(p, { v: .2, t: .05, f: 900, f2: 500, type: 'square' }); },
  ok(p) { this.play('ok', p, { v: .8, jit: 0 }); }, bad(p) { this.play('back', p, { v: .8, rate: .7, jit: 0 }); },
  power(p) { this.play('door', p, { v: .9, rate: .8, rev: .6 }); this.tone(p, { v: .35, t: 1.6, f: 50, f2: 300, type: 'sawtooth', lp: 600, a: .2 }); },
  heart() { this.tone(null, { v: .55, t: .14, f: 62, f2: 38, rev: 0 }); this.tone(null, { v: .38, t: .14, f: 56, f2: 34, rev: 0, delay: .17 }); },
  groan() { const p = V(rand(-18, 18), 3, rand(-18, 18)).add(ears.p); this.play(['creak', 'chains', 'scrape', 'moan', 'whisper'][Math.random() * 5 | 0], p, { v: 2.2, rate: rand(.55, .9), rev: 1, ref: 4 }); },
  drip() { const p = V(rand(-6, 6), 1, rand(-6, 6)).add(ears.p); this.tone(p, { v: .16, t: .09, f: rand(900, 1700), f2: 2300, rev: 1 }); },
  bells(p) { this.play('sleigh', p, { v: .8, ref: 3 }); }
};
