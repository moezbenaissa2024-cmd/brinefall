// Rooms over WebRTC (PeerJS). One player hosts and runs the match; everyone else talks only to the host.
// Everyone lands in a public room by themselves when they start. Public rooms are PUB1 to PUB6; any other code is a private room.
const PRE = 'seamrip-v1-', PUB = 6, MAX = 20, wait = ms => new Promise(r => setTimeout(r, ms));
const lib = () => globalThis.Peer ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = FILE('vendor/peerjs.min.js'); s.onload = ok; s.onerror = () => no(new Error('network library missing')); document.head.append(s); });
export class Net {
  constructor(h) { this.h = h; this.role = 'solo'; this.code = ''; this.pub = false; this.links = new Map(); this.busy = false; this.status = 'OFFLINE'; this.n = 0; }
  get host() { return this.role !== 'client'; } get online() { return this.role !== 'solo'; } get size() { return this.role === 'host' ? this.links.size + 1 : this.role === 'client' ? this.count || 2 : 1; }
  pid(id) { return id === this.h.me() ? this.peer?.id || '' : this.links.get(id)?.c.peer || ''; }
  say(s) { this.status = s; this.h.status(s); }
  open(id) { return new Promise((ok, no) => { const p = new globalThis.Peer(id, { debug: 0, ...(globalThis.SEAMRIP_PEER || {}) }), t = setTimeout(() => { p.destroy(); no(new Error('timeout')); }, 9000); p.early = []; p.on('call', c => p.early?.push(c)); /* voices that ring before the game is listening */ p.once('open', () => { clearTimeout(t); ok(p); }); p.once('error', e => { clearTimeout(t); p.destroy(); no(e); }); }); }
  async run(f) { if (this.busy) return; this.busy = true; try { await lib(); await f(); } catch (e) { this.drop(); this.say(e.type === 'network' || e.message === 'timeout' || e.type === 'server-error' ? 'NO CONNECTION TO THE ROOM SERVER' : e.type === 'peer-unavailable' ? 'ROOM NOT FOUND' : e.message === 'full' ? 'ROOM IS FULL' : e.message === 'silent' ? 'THAT ROOM DID NOT ANSWER' : 'COULD NOT CONNECT'); } this.busy = false; }
  async free() { for (let i = 0; this.busy && i < 150; i++) await wait(200); }
  async quick(keep) { await this.free(); if (keep && this.online) return; return this.run(async () => { this.drop(); this.say('LOOKING FOR A ROOM'); for (let i = 0; i < PUB; i++) { try { await this.dial('pub' + (i + 1)); this.pub = true; this.h.status(); return; } catch (e) { if (!['peer-unavailable'].includes(e.type) && e.message !== 'full' && e.message !== 'silent') throw e; if (e.type !== 'peer-unavailable') continue; try { await this.serve('pub' + (i + 1)); this.pub = true; this.h.status(); return; } catch (x) { if (x.type === 'unavailable-id') { await wait(600); i--; if (++this.tries > 6) throw x; } else throw x; } } } throw new Error('full'); }); }
  // a code is whatever players agree on: the first ape in opens the room, everyone after joins it
  async join(c) { await this.free(); const pub = /^PUB[1-6]$/i.test(c), id = pub ? c.toLowerCase() : 'c-' + c; return this.run(async () => { this.drop(); this.say('LOOKING FOR ' + c); for (let i = 0; ; i++) { try { await this.dial(id); this.pub = pub; return; } catch (e) { if (e.type !== 'peer-unavailable') throw e; } try { await this.serve(id); this.pub = pub; return; } catch (e) { if (e.type !== 'unavailable-id' || i > 4) throw e; await wait(700); } } }); }
  leave() { const was = this.online; this.drop(); this.say('OFFLINE'); if (was) this.h.reset(); }
  drop() { this.tries = 0; const p = this.peer; this.peer = null; for (const [, l] of this.links) l.c.close(); this.links.clear(); this.up = null; this.role = 'solo'; this.code = ''; this.pub = false; p?.destroy(); }
  async serve(c) {
    const p = await this.open(PRE + c.toLowerCase()); this.peer = p; this.role = 'host'; this.code = c.replace(/^c-/, ''); this.say(/^pub/.test(c) ? 'PUBLIC. CODE ' + this.code.toUpperCase() : 'IN CODE ' + this.code); this.h.hosting();
    p.on('connection', k => { if (this.peer !== p) return k.close(); const id = 'p' + (++this.n); const L = { c: k, n: 0, t: performance.now(), at: performance.now() };
      k.on('open', () => { if (this.links.size >= MAX - 1) { k.send({ t: 'full' }); setTimeout(() => k.close(), 400); return; } this.links.set(id, L); k.send({ t: 'hi', id }); this.h.join(id); });
      k.on('data', d => { if (!this.links.has(id) || !d || typeof d !== 'object') return; const n = performance.now(); L.at = n; if (n - L.t > 1000) { L.t = n; L.n = 0; } if (++L.n > 160) return k.close(); this.h.msg(id, d); });
      const bye = () => { if (this.links.delete(id)) this.h.left(id); }; k.on('close', bye); k.on('error', bye); });
    p.on('disconnected', () => { if (this.peer === p) setTimeout(() => { if (this.peer === p && !p.destroyed) p.reconnect(); }, 2000); }); p.on('error', () => { });
  }
  async dial(c) {
    const p = await this.open(undefined); const k = p.connect(PRE + c.toLowerCase(), { reliable: true, serialization: 'json' });
    try { await new Promise((ok, no) => { const t = setTimeout(() => no(new Error('silent')), 9000); p.on('error', e => { clearTimeout(t); no(e); }); k.on('data', d => { if (d?.t === 'hi') { clearTimeout(t); this.id = String(d.id).slice(0, 6); ok(); } else if (d?.t === 'full') { clearTimeout(t); no(new Error('full')); } }); }); } catch (e) { p.destroy(); throw e; }
    this.peer = p; this.up = k; this.role = 'client'; this.code = c.replace(/^c-/, ''); this.at = performance.now(); this.say(/^pub/.test(c) ? 'PUBLIC. CODE ' + this.code.toUpperCase() : 'IN CODE ' + this.code); this.h.joined(this.id);
    k.on('data', d => { if (this.up !== k || !d || typeof d !== 'object') return; this.at = performance.now(); this.h.msg('p0', d); });
    const gone = () => { if (this.up !== k) return; const pub = this.pub; this.drop(); this.say('HOST LEFT. JOIN AGAIN TO REOPEN THE ROOM'); this.h.reset(); if (pub) setTimeout(() => this.quick(), 600 + Math.random() * 1800); }; k.on('close', gone); k.on('error', gone);
  }
  tick() { const n = performance.now(); if (this.role === 'host') for (const [, l] of this.links) if (n - l.at > 12000) l.c.close(); if (this.role === 'client' && n - this.at > 12000) this.up.close(); }
  all(d, fast) { for (const [, l] of this.links) if (l.c.open && (!fast || (l.c.dataChannel?.bufferedAmount || 0) < 40000)) l.c.send(d); }
  one(id, d) { const l = this.links.get(id); if (l?.c.open) l.c.send(d); }
  up_(d, fast) { if (this.up?.open && (!fast || (this.up.dataChannel?.bufferedAmount || 0) < 40000)) this.up.send(d); }
}
