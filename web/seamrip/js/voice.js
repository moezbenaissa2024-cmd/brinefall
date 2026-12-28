// Talking: every person in a room is joined to every other by a PeerJS call. The voice comes out of their mouth in 3D, and how loud it is moves the face.
import * as THREE from 'three';
import { snd } from './sound.js';
const p = new THREE.Vector3(), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), meter = AC => { const a = AC.createAnalyser(); a.fftSize = 512; a.smoothingTimeConstant = 0; a.buf = new Float32Array(512); return a; };
const loud = a => { a.getFloatTimeDomainData(a.buf); let s = 0; for (const v of a.buf) s += v * v; return clamp((Math.sqrt(s / 512) - .008) * 9, 0, 1); };
export class Voice {
  constructor(changed) { this.changed = changed; this.on = false; this.state = 'OFF'; this.calls = new Map(); this.level = 0; this.pids = new Map(); }
  say(s) { this.state = s; this.changed?.(s); }
  // what we send: silence until the mic is on, so a call never has to be made twice
  line() { const AC = snd.ac; if (!AC) return null; return this.send ??= AC.createMediaStreamDestination(); }
  async start() {
    if (this.on || this.state === 'ASKING') return this.on; if (!navigator.mediaDevices?.getUserMedia) { this.say('NOT ON THIS DEVICE'); return false; }
    snd.start(); this.say('ASKING'); try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); this.mic = s; const AC = snd.ac; this.src = AC.createMediaStreamSource(s); this.own = meter(AC); this.src.connect(this.own); this.src.connect(this.line()); this.on = true;
      s.getAudioTracks()[0].onended = () => this.stop(); this.say('ON'); return true;
    } catch (e) { this.say(e.name === 'NotAllowedError' ? 'BLOCKED' : 'NO MIC FOUND'); return false; }
  }
  stop() { this.src?.disconnect(); for (const t of this.mic?.getTracks() || []) { t.onended = null; t.stop(); } this.mic = this.src = this.own = null; this.on = false; this.level = 0; this.say('OFF'); }
  // people = Map(player id -> PeerJS id). Of each pair, the one whose id sorts first makes the call.
  room(peer, people) {
    if (peer !== this.peer) { this.hangUp(); this.peer = peer; this.wait = peer?.early || []; if (peer) { peer.early = null; peer.on('call', c => { if (this.peer !== peer) c.close(); else this.wait.push(c); this.pick(); }); } }
    this.pids = people || new Map(); if (!peer) return; const live = new Set(this.pids.values()); for (const [k, c] of this.calls) if (!live.has(k) || (!c.src && performance.now() - c.t > 8000)) this.end(k, c); // gone, or rang out: try again
    this.pick();
    if (this.line()) for (const k of live) if (!this.calls.has(k) && peer.id < k) { const c = peer.call(k, this.send.stream); if (c) this.take(c); }
  }
  // answer only people the host says are in the room; anyone else waits a little for the list to catch up
  pick() { if (!this.line()) return; const live = new Set(this.pids.values()), n = performance.now(); this.wait = (this.wait || []).filter(c => { if (live.has(c.peer)) { this.take(c, true); return false; } c.since ??= n; if (n - c.since > 5000) { c.close(); return false; } return true; }); }
  take(c, answer) {
    const k = c.peer; if (this.calls.has(k)) this.end(k, this.calls.get(k)); const L = { c, t: performance.now() }; this.calls.set(k, L);
    c.on('stream', s => { if (L.src || this.calls.get(k) !== L) return; const AC = snd.ac; L.el = new Audio(); L.el.muted = true; L.el.srcObject = s; L.el.play?.().catch(() => { }); /* the browser only decodes a call that some element is playing */ L.src = AC.createMediaStreamSource(s); L.m = meter(AC); L.g = AC.createGain(); L.g.gain.value = 0; L.pn = AC.createPanner(); Object.assign(L.pn, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: 2, rolloffFactor: 1.1 }); L.src.connect(L.m); L.src.connect(L.g).connect(L.pn).connect(snd.bus); });
    const bye = () => this.end(k, L); c.on('close', bye); c.on('error', bye); if (answer) c.answer(this.send.stream);
  }
  end(k, L) { if (this.calls.get(k) === L) this.calls.delete(k); if (L.dead) return; L.dead = true; L.src?.disconnect(); L.g?.disconnect(); L.pn?.disconnect(); if (L.el) L.el.srcObject = null; L.c.close(); }
  hangUp() { for (const [k, L] of [...this.calls]) this.end(k, L); for (const c of this.wait || []) c.close(); this.wait = []; this.peer = null; this.pids = new Map(); }
  // hear(id) gives the head to speak from, or null when you may not hear them
  tick(hear, set) {
    if (this.on) this.level = loud(this.own); const AC = snd.ac; if (!AC) return; const n = AC.currentTime;
    for (const [id, k] of this.pids) { const L = this.calls.get(k); if (!L?.m) continue; const h = hear(id); L.g.gain.setTargetAtTime(h ? 1.6 : 0, n, .04); if (h) { p.copy(h); const P = L.pn; if (P.positionX) { P.positionX.setTargetAtTime(p.x, n, .03); P.positionY.setTargetAtTime(p.y, n, .03); P.positionZ.setTargetAtTime(p.z, n, .03); } else P.setPosition(p.x, p.y, p.z); } set(id, h ? loud(L.m) : 0); }
  }
}
