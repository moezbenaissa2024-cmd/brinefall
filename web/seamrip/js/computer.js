// The office computer: a grey terminal on its box, a chunky keyboard on two cables and a desk lamp. Every setting and every room lives in here.
import { THREE, V3, look, snd } from './engine.js';
import { canvasTex, FONT, MONO } from './dress.js';
const PI = Math.PI, std = (c, r = .6, m = 0, e = 0) => new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: e || .62 });
const ROWS = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL<', 'ZXCVBNM^v>'], PITCH = .052;
const LABEL = { '<': 'DEL', '^': 'UP', 'v': 'DOWN', '>': 'ENTER' };
export const PAGES = ['GAME', 'COLOUR', 'ROOM', 'NAME', 'VOICE', 'SETTINGS', 'BUNDLE'];
function rounded(w, h, d, r) { const s = new THREE.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); const g = new THREE.ExtrudeGeometry(s, { depth: d - r, bevelEnabled: true, bevelSize: r * .5, bevelThickness: r * .5, bevelSegments: 3, curveSegments: 6 }); g.translate(0, 0, -(d - r) / 2); return g; }
export class Computer {
  constructor(zone, touch, G) {
    this.G = G; this.page = 0; this.room = ''; this.typing = ''; this.row = 0; const g = this.g = new THREE.Group(), [x, y, z] = zone.marks.pc; g.position.set(x, y + .003, z); g.rotation.y = zone.marks.pcr ?? PI / 2; zone.group.add(g);
    const plastic = std(0x8d8478, .55), dark = std(0x17171a, .4), white = std(0xd8dcdc, .5), green = std(0x1c7a4a, .3, 0, .9), red = std(0xc23a30, .3, 0, .9), add = (geo, m, p, r = [0, 0, 0]) => { const o = new THREE.Mesh(geo, m); o.position.set(...p); o.rotation.set(...r); g.add(o); return o; };
    // the box it stands on: vents, two sockets, lights
    add(rounded(.8, .2, .46, .012), plastic, [0, .1, -.12]); for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(.016, .085, .006), dark, [-.27 + i * .045, .085, .117]); for (let i = 0; i < 2; i++) { add(new THREE.BoxGeometry(.022, .012, .006), green, [.13, .12 - i * .045, .117]); for (let k = 0; k < 2; k++) add(new THREE.BoxGeometry(.19, .003, .004), dark, [.26, .127 - i * .045 - k * .014, .115]); }
    // monitor: one flat slab with the glass set back in its frame
    const face = new THREE.Shape(); face.moveTo(-.4, -.285); face.lineTo(.4, -.285); face.lineTo(.4, .285); face.lineTo(-.4, .285); face.closePath(); const hole = new THREE.Path(); hole.moveTo(-.315, -.185); hole.lineTo(-.315, .225); hole.lineTo(.315, .225); hole.lineTo(.315, -.185); hole.closePath(); face.holes.push(hole); const Y = .488, fg = new THREE.ExtrudeGeometry(face, { depth: .05, bevelEnabled: true, bevelSize: .008, bevelThickness: .008, bevelSegments: 2 });
    add(fg, plastic, [0, Y, -.03]); add(rounded(.8, .57, .1, .02), plastic, [0, Y, -.085]); add(rounded(.56, .4, .14, .04), plastic, [0, Y, -.19]); add(new THREE.TorusGeometry(.11, .0045, 6, 24, 1.1), dark, [0, Y - .13, .03], [0, 0, -2.12]); add(new THREE.BoxGeometry(.05, .046, .008), red, [-.35, Y - .245, .031]); add(new THREE.BoxGeometry(.018, .013, .006), green, [.3, Y - .235, .031]); add(new THREE.BoxGeometry(.018, .013, .006), red, [.332, Y - .235, .031]);
    this.cv = canvasTex(1024, 672); const sg = new THREE.PlaneGeometry(.634, .414, 24, 18), P = sg.attributes.position; for (let i = 0; i < P.count; i++) { const a = P.getX(i) / .317, b = P.getY(i) / .207; P.setZ(i, -.016 * (a * a + b * b) * .5); } this.screen = add(sg, new THREE.MeshBasicMaterial({ map: this.cv.t }), [0, Y + .02, .008]); touch.add(this.screen, .634, .414, (u, v) => this.tapScreen(u, v));
    // keyboard: 40 separate keycaps in a grey case that sits down on the desk, on two cables
    const kb = this.kb = new THREE.Group(); kb.position.set(0, .032, .42); kb.rotation.x = -PI / 2 + .06; g.add(kb); const base = new THREE.Mesh(rounded(.6, .29, .06, .014), std(0x66655c, .55)); base.position.z = -.014; kb.add(base); const cap = rounded(PITCH - .008, PITCH - .008, .026, .008);
    for (const [a, b] of [[-.03, -.12], [.05, .16]]) { add(new THREE.CylinderGeometry(.02, .024, .03, 14), white, [a, .07, .125], [PI / 2, 0, 0]); add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(a, .07, .13), V3(a, .062, .19), V3((a + b) / 2 + (b > 0 ? .1 : -.06), .012, .225), V3(b, .014, .262), V3(b, .03, .29)]), 28, .009, 8), dark, [0, 0, 0]); }
    this.keys = new THREE.InstancedMesh(cap, new THREE.MeshBasicMaterial({ color: 0xc8c8c8 }), 40); this.press = new Float32Array(40); const c = new THREE.Color(); for (let i = 0; i < 40; i++) this.keys.setColorAt(i, c.set(/[<^v>]/.test(ROWS[i / 10 | 0][i % 10]) ? 0xa89a72 : 0xd6c9a4)); kb.add(this.keys); this.setKeys();
    const L = canvasTex(1040, 416); L.x.textAlign = 'center'; L.x.textBaseline = 'middle'; for (let i = 0; i < 40; i++) { const ch = ROWS[i / 10 | 0][i % 10], w = LABEL[ch]; L.x.fillStyle = w === 'ENTER' || w === 'DEL' ? '#7a1f18' : '#1c1a18'; L.x.font = `${w ? 38 : 72}px ${MONO}`; L.x.fillText(w || ch, 52 + i % 10 * 104, 52 + (i / 10 | 0) * 104); } L.up(); const lg = new THREE.Mesh(new THREE.PlaneGeometry(PITCH * 10, PITCH * 4), new THREE.MeshBasicMaterial({ map: L.t, transparent: true, depthWrite: false })); lg.position.z = .0425; kb.add(lg); touch.add(lg, PITCH * 10, PITCH * 4, (u, v) => { const i = Math.min(3, (1 - v) * 4 | 0) * 10 + Math.min(9, u * 10 | 0); this.press[i] = 1; this.key(ROWS[i / 10 | 0][i % 10]); });
    // lamp: a flat eight-sided foot, a wooden post, a black cone
    const [lx, , lz] = zone.marks.lampAt, l = new THREE.Group(); l.position.set(lx, y, lz); l.rotation.y = 1.9 + (zone.marks.pcr ? PI : 0); zone.group.add(l); const put = (geo, m, p, r = [0, 0, 0]) => { const o = new THREE.Mesh(geo, m); o.position.set(...p); o.rotation.set(...r); l.add(o); return o; };
    put(new THREE.CylinderGeometry(.15, .15, .022, 8), dark, [0, .012, 0], [0, PI / 8, 0]); put(new THREE.CylinderGeometry(.143, .148, .01, 8), std(0x8a8066, .5), [0, .028, 0], [0, PI / 8, 0]); put(new THREE.CylinderGeometry(.016, .016, .006, 14), new THREE.MeshBasicMaterial({ color: 0xffe9b8 }), [.08, .035, .03]); put(new THREE.BoxGeometry(.028, .4, .02), std(0x5c4a3c, .7), [-.01, .23, 0], [0, 0, .05]);
    const sh = put(new THREE.CylinderGeometry(.03, .125, .2, 30, 1, true), Object.assign(std(0x20242b, .45, .2)), [.01, .49, 0], [0, 0, .22]), inn = new THREE.Mesh(sh.geometry, new THREE.MeshBasicMaterial({ color: 0xc9ccd0, side: THREE.BackSide })); inn.scale.setScalar(.985); sh.add(inn); put(new THREE.CylinderGeometry(.03, .03, .03, 20), dark, [-.012, .597, 0], [0, 0, .22]);
    for (const [s, p] of [[[.8, .2, .46], [0, .1, -.12]], [[.8, .58, .18], [0, Y, -.05]], [[.6, .06, .3], [0, .03, .42]]]) { const b = new THREE.BoxGeometry(...s); b.translate(...p); g.updateMatrixWorld(true); zone.extra.push(b.applyMatrix4(g.matrixWorld)); }
    this.dirty = true;
  }
  setKeys() { const o = new THREE.Object3D(); for (let i = 0; i < 40; i++) { o.position.set((i % 10 - 4.5) * PITCH, (1.5 - (i / 10 | 0)) * PITCH, .026 - this.press[i] * .009); o.updateMatrix(); this.keys.setMatrixAt(i, o.matrix); } this.keys.instanceMatrix.needsUpdate = true; }
  get pos() { return this.g.position; }
  get step() { return this.lines().length > 6 ? 41 : 58; }
  get top() { return /NAME|ROOM/.test(PAGES[this.page]) ? 330 : 172; }
  tapScreen(u, v) { const Y = (1 - v) * 672; if (u < .36) { const i = Math.floor((Y - 128) / 58); if (i >= 0 && i < PAGES.length) this.go(i); } else if (Y < 600) this.pick(Math.floor((Y - this.top + 44) / this.step) + 1); snd.click(this.pos); }
  go(i) { this.page = (i + PAGES.length) % PAGES.length; this.typing = PAGES[this.page] === 'NAME' ? this.G.me.name : ''; this.dirty = true; }
  key(k) {
    snd.click(this.pos); this.dirty = true; const pg = PAGES[this.page];
    if (k === '^') return this.go(this.page - 1); if (k === 'v') return this.go(this.page + 1);
    const text = pg === 'NAME' || pg === 'ROOM'; if (k === '<') { this.typing = this.typing.slice(0, -1); return; }
    if (k === '>') return this.enter(); if (text && !(pg === 'ROOM' && !this.typing && /[123]/.test(k))) { if (this.typing.length < (pg === 'NAME' ? 12 : 6)) this.typing += k; return; }
    if (/\d/.test(k)) this.pick(+k || 10);
  }
  enter() { const pg = PAGES[this.page], G = this.G; if (pg === 'NAME' && this.typing) { G.setName(this.typing); snd.ok(this.pos); } if (pg === 'ROOM' && this.typing) { G.net.join(this.typing); snd.ok(this.pos); this.typing = ''; } this.dirty = true; }
  pick(n) { const L = this.lines()[n - 1]; if (L?.f) { L.f(); snd.ok(this.pos); this.dirty = true; } }
  lines() {
    const G = this.G, pg = PAGES[this.page], S = G.set, tog = (k, a, b) => ({ s: `${a}: ${b[+S[k]] ?? S[k]}`, f: () => G.setting(k, (S[k] + 1) % b.length) });
    const at = m => !!G.g?.i.includes(G.me.id) && m(G.g.m), menu = q => { G.showMenu(true, 'modes'); G.sub = q; G.drawMenu(); };
    if (pg === 'GAME') return [{ s: 'NORMAL', on: !G.g?.i.includes(G.me.id) }, { s: 'BE THE MONSTER', on: at(m => m === 'forest' || m === 'mall'), f: () => menu('M') }, { s: 'ROULETTE', on: at(m => /classic|loaded|potato|breaking/.test(m)), f: () => menu('R') }, { s: 'FIGHT', on: at(m => m === 'fight'), f: () => G.pickMode('fight') }];
    if (pg === 'VOICE') return [{ s: G.micText, f: () => G.mic() }, tog('vol', 'VOLUME', ['FULL', 'HALF', 'OFF'])];
    if (pg === 'COLOUR') return Object.keys(G.COLORS).slice(0, 10).map(c => ({ s: c, on: G.me.colorName === c, col: G.COLORS[c], f: () => G.setColor(c) }));
    if (pg === 'ROOM') return [{ s: 'JOIN A PUBLIC ROOM', on: G.net.online && G.net.pub, f: () => G.net.quick() }, { s: 'LEAVE ROOM, PLAY OFFLINE', on: !G.net.online, f: () => G.net.leave() }];
    if (pg === 'SETTINGS') return [tog('turn', 'TURNING', ['SNAP', 'SMOOTH']), tog('arms', 'ARM LENGTH', ['NORMAL', 'LONG', 'EXTRA LONG']), tog('music', 'MUSIC', ['ON', 'OFF']), tog('gore', 'GORE', ['INSANE', 'SOME', 'NONE']), tog('look', 'LOOK', ['CINEMATIC', 'PLAIN'])];
    if (pg === 'BUNDLE') return [{ s: 'WEAR THE PURPLE MONSTER', on: !S.skin, f: () => G.setting('skin', 0) }, { s: 'WEAR BUTTONS', on: !!S.skin, f: () => G.setting('skin', 1) }, { s: 'PLAY THE FOREST MAP', f: () => G.pickMode('forest') }];
    return [];
  }
  draw() { // plain terminal text, as an old office machine would show it
    const { x } = this.cv, G = this.G, pg = PAGES[this.page], W = 1024, H = 672, hi = '#f2f5f4', lo = '#9aa3a6', dim = '#6b7478', T = (s, X, Y, c = lo, z = 54, w) => { x.fillStyle = c; x.font = `${z}px ${MONO}`; x.fillText(s, X, Y, w); };
    x.fillStyle = '#10151a'; x.fillRect(0, 0, W, H); x.textBaseline = 'alphabetic'; x.textAlign = 'left'; T('SEAMRIP', 40, 66, lo); T(`${G.net.online ? G.net.code.toUpperCase() : 'OFFLINE'} ${G.count()}/20`, 470, 66, lo); x.fillStyle = dim; for (let i = 40; i < W - 40; i += 16) x.fillRect(i, 92, 9, 3);
    PAGES.forEach((p, i) => { const on = i === this.page; if (on) T('>', 30, 172 + i * 58, hi); T(p, 64, 172 + i * 58, on ? hi : lo); });
    const L = this.lines(), X = 390, st = this.step, y0 = this.top; if (pg === 'NAME' || pg === 'ROOM') { T(pg === 'NAME' ? 'TYPE YOUR NAME' : 'TYPE A CODE', X, 172, lo); T('> ' + this.typing + '_', X, 246, hi, 72); } if (pg === 'NAME') T('NOW  ' + G.me.name, X, 330, lo);
    L.forEach((l, i) => { const y = y0 + i * st, z = st < 50 ? 46 : 54; T(String((i + 1) % 10), X - 34, y, hi, z); let xx = X; if (l.col !== undefined) { x.fillStyle = '#' + l.col.toString(16).padStart(6, '0'); x.fillRect(X, y - 26, 30, 27); xx = X + 44; } T(l.s, xx, y, l.on ? hi : lo, z, 1000 - xx); if (l.on) T(')HERE(', 860, y, hi, z); });
    const note = { GAME: ['PRESS 2, 3 OR 4 AND', 'YOU LEAVE THE LOBBY AND', 'START THAT ONE'], ROOM: [G.net.status, 'PUB1 TO PUB6 ARE PUBLIC.', 'ANY OTHER CODE IS PRIVATE'], NAME: ['PRESS ENTER TO KEEP IT'], VOICE: ['OTHERS IN YOUR ROOM', 'CAN HEAR YOU'], BUNDLE: ['ONLY FOR BE THE MONSTER.', 'FREE FOR NOW'] }[pg] || []; if (pg === 'GAME') T('PLAYERS HERE  ' + G.count(), X, y0 + 4 * st, lo); note.forEach((n, i) => T(n, X, 516 + i * 42 - (note.length < 3 ? 0 : 20), dim, 44, 600));
    T('UP DOWN: PAGE', 40, 640, lo, 46); T('1 2 3: PICK', 560, 640, lo, 46); x.fillStyle = 'rgba(0,0,0,.18)'; for (let y = 0; y < H; y += 5) x.fillRect(0, y, W, 2); this.cv.up();
  }
  tick(dt) { let k = false; for (let i = 0; i < 40; i++) if (this.press[i] > 0) { this.press[i] = Math.max(0, this.press[i] - dt * 6); k = true; } if (k) this.setKeys(); this.rt = (this.rt || 0) - dt; if (this.dirty || this.rt < 0) { this.rt = 1; this.dirty = false; this.draw(); } }
}
