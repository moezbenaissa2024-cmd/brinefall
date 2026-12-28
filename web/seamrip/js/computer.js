// The office computer: a beige tube monitor, a chunky keyboard and a desk lamp. Every setting and every room lives in here.
import { THREE, V3, look, snd } from './engine.js';
import { canvasTex, FONT, MONO } from './dress.js';
const PI = Math.PI, std = (c, r = .6, m = 0, e = 0) => new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: e || .62 });
const ROWS = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL<', 'ZXCVBNM^v>'], PITCH = .052;
const LABEL = { '<': 'DEL', '^': 'UP', 'v': 'DOWN', '>': 'ENTER' };
export const PAGES = ['COLOUR', 'ROOM', 'NAME', 'SETTINGS', 'BUNDLE'];
function rounded(w, h, d, r) { const s = new THREE.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); const g = new THREE.ExtrudeGeometry(s, { depth: d - r, bevelEnabled: true, bevelSize: r * .5, bevelThickness: r * .5, bevelSegments: 3, curveSegments: 6 }); g.translate(0, 0, -(d - r) / 2); return g; }
export class Computer {
  constructor(zone, touch, G) {
    this.G = G; this.page = 0; this.room = ''; this.typing = ''; this.row = 0; const g = this.g = new THREE.Group(), [x, y, z] = zone.marks.pc; g.position.set(x, y + .003, z); g.rotation.y = zone.marks.pcr ?? PI / 2; zone.group.add(g);
    const plastic = std(0xbfb291, .55), dark = std(0x17171a, .4), add = (geo, m, p, r = [0, 0, 0]) => { const o = new THREE.Mesh(geo, m); o.position.set(...p); o.rotation.set(...r); g.add(o); return o; };
    // monitor
    const face = new THREE.Shape(); face.moveTo(-.36, -.29); face.lineTo(.36, -.29); face.lineTo(.36, .29); face.lineTo(-.36, .29); face.closePath(); const hole = new THREE.Path(); hole.moveTo(-.29, -.2); hole.lineTo(-.29, .235); hole.lineTo(.29, .235); hole.lineTo(.29, -.2); hole.closePath(); face.holes.push(hole); const fg = new THREE.ExtrudeGeometry(face, { depth: .05, bevelEnabled: true, bevelSize: .014, bevelThickness: .014, bevelSegments: 3 });
    add(fg, plastic, [0, .42, -.02]); add(rounded(.7, .56, .3, .05), plastic, [0, .42, -.18]); add(rounded(.5, .4, .16, .05), plastic, [0, .41, -.38]); add(rounded(.44, .34, .1, .03), plastic, [0, .055, -.17], [PI / 2, 0, 0]);
    for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(.012, .012, .02, 16), i ? plastic : std(0x30ff60, .3, 0, 1), [.2 + i * .045, .17, .05], [PI / 2, 0, 0]); for (let i = 0; i < 7; i++) add(new THREE.BoxGeometry(.004, .003, .24), dark, [-.12 + i * .04, .712, -.18]);
    this.cv = canvasTex(1024, 768); const sg = new THREE.PlaneGeometry(.6, .45, 24, 18), P = sg.attributes.position; for (let i = 0; i < P.count; i++) { const a = P.getX(i) / .3, b = P.getY(i) / .225; P.setZ(i, -.022 * (a * a + b * b) * .5); } this.screen = add(sg, new THREE.MeshBasicMaterial({ map: this.cv.t }), [0, .4375, .012]); touch.add(this.screen, .58, .435, (u, v) => this.tapScreen(u, v));
    // keyboard: 40 separate keycaps
    g.add(new THREE.Group()); const kb = this.kb = new THREE.Group(); kb.position.set(0, .02, .34); kb.rotation.x = -PI / 2 + .1; g.add(kb); const base = new THREE.Mesh(rounded(.58, .27, .035, .02), plastic); base.position.z = .002; kb.add(base); const cap = rounded(PITCH - .008, PITCH - .008, .026, .008);
    this.keys = new THREE.InstancedMesh(cap, new THREE.MeshBasicMaterial({ color: 0xc8c8c8 }), 40); this.press = new Float32Array(40); const c = new THREE.Color(); for (let i = 0; i < 40; i++) this.keys.setColorAt(i, c.set(/[<^v>]/.test(ROWS[i / 10 | 0][i % 10]) ? 0x8a3030 : i < 10 ? 0x9a927c : 0xd8cfb4)); kb.add(this.keys); this.setKeys();
    const L = canvasTex(1040, 416); L.x.textAlign = 'center'; L.x.textBaseline = 'middle'; for (let i = 0; i < 40; i++) { const ch = ROWS[i / 10 | 0][i % 10], w = LABEL[ch]; L.x.fillStyle = w ? '#fff0dc' : '#1c1a18'; L.x.font = `${w ? 38 : 72}px ${MONO}`; L.x.fillText(w || ch, 52 + i % 10 * 104, 52 + (i / 10 | 0) * 104); } L.up(); const lg = new THREE.Mesh(new THREE.PlaneGeometry(PITCH * 10, PITCH * 4), new THREE.MeshBasicMaterial({ map: L.t, transparent: true, depthWrite: false })); lg.position.z = .0425; kb.add(lg); touch.add(lg, PITCH * 10, PITCH * 4, (u, v) => { const i = Math.min(3, (1 - v) * 4 | 0) * 10 + Math.min(9, u * 10 | 0); this.press[i] = 1; this.key(ROWS[i / 10 | 0][i % 10]); });
    // lamp
    const [lx, , lz] = zone.marks.lampAt, l = new THREE.Group(); l.position.set(lx, y, lz); l.rotation.y = 1.1 + (zone.marks.pcr ? PI : 0); zone.group.add(l); const brass = std(0x857c6c, .3, .9), rod = (a, b) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(.011, .011, a.distanceTo(b), 10), brass); o.position.lerpVectors(a, b, .5); o.quaternion.setFromUnitVectors(V3(0, 1, 0), b.clone().sub(a).normalize()); l.add(o); }; const bs = new THREE.Mesh(new THREE.CylinderGeometry(.095, .11, .03, 30), brass); bs.position.y = .015; l.add(bs); rod(V3(0, .03, 0), V3(-.05, .3, 0)); rod(V3(-.05, .3, 0), V3(.1, .5, 0)); const sh = new THREE.Mesh(new THREE.ConeGeometry(.12, .15, 30, 1, true), Object.assign(std(0x343a42, .45, .2), { side: 2 })); sh.position.set(.14, .47, 0); sh.rotation.z = .5; l.add(sh); const bl = new THREE.Mesh(new THREE.SphereGeometry(.038, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe2a8 })); bl.position.set(.155, .445, 0); l.add(bl);
    for (const [s, p] of [[[.74, .8, .5], [0, .4, -.18]], [[.6, .05, .3], [0, .02, .34]]]) { const b = new THREE.BoxGeometry(...s); b.translate(...p); g.updateMatrixWorld(true); zone.extra.push(b.applyMatrix4(g.matrixWorld)); }
    this.dirty = true;
  }
  setKeys() { const o = new THREE.Object3D(); for (let i = 0; i < 40; i++) { o.position.set((i % 10 - 4.5) * PITCH, (1.5 - (i / 10 | 0)) * PITCH, .026 - this.press[i] * .009); o.updateMatrix(); this.keys.setMatrixAt(i, o.matrix); } this.keys.instanceMatrix.needsUpdate = true; }
  get pos() { return this.g.position; }
  tapScreen(u, v) { if (u < .3) { const i = Math.floor((1 - v - .24) / .115); if (i >= 0 && i < PAGES.length) this.go(i); } else if (v < .78) this.pick(Math.floor((1 - v - .24) / .1) + 1); snd.click(this.pos); }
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
    if (pg === 'COLOUR') return Object.keys(G.COLORS).slice(0, 10).map(c => ({ s: c, on: G.me.colorName === c, col: G.COLORS[c], f: () => G.setColor(c) }));
    if (pg === 'ROOM') return [{ s: 'JOIN A PUBLIC ROOM', on: G.net.online && G.net.pub, f: () => G.net.quick() }, { s: 'LEAVE ROOM, PLAY OFFLINE', on: !G.net.online, f: () => G.net.leave() }];
    if (pg === 'SETTINGS') return [tog('turn', 'TURNING', ['SNAP', 'SMOOTH']), tog('arms', 'ARM LENGTH', ['NORMAL', 'LONG', 'EXTRA LONG']), tog('vol', 'VOLUME', ['FULL', 'HALF', 'OFF']), tog('music', 'MUSIC', ['ON', 'OFF']), tog('gore', 'GORE', ['INSANE', 'SOME', 'NONE']), tog('look', 'LOOK', ['CINEMATIC', 'PLAIN'])];
    if (pg === 'BUNDLE') return [{ s: 'WEAR THE PURPLE MONSTER', on: !S.skin, f: () => G.setting('skin', 0) }, { s: 'WEAR BUTTONS', on: !!S.skin, f: () => G.setting('skin', 1) }, { s: 'PLAY THE FOREST MAP', f: () => G.pickMode('forest') }];
    return [];
  }
  draw() {
    const { x } = this.cv, G = this.G, pg = PAGES[this.page], W = 1024, H = 768; x.fillStyle = '#0b0d10'; x.fillRect(0, 0, W, H); const gr = x.createRadialGradient(W / 2, H / 2, 80, W / 2, H / 2, 640); gr.addColorStop(0, 'rgba(70,90,110,.22)'); gr.addColorStop(1, 'rgba(0,0,0,.35)'); x.fillStyle = gr; x.fillRect(0, 0, W, H); x.textBaseline = 'alphabetic'; x.textAlign = 'left';
    x.fillStyle = '#f1e6cc'; x.font = `900 92px ${FONT}`; x.fillText('SEAMRIP', 44, 112); x.font = `50px ${MONO}`; x.textAlign = 'right'; x.fillStyle = '#d48aff'; x.fillText(G.net.online ? ((G.net.pub ? 'PUBLIC ' : 'ROOM ') + G.net.code.toUpperCase()) : 'OFFLINE', W - 44, 74); x.fillStyle = '#f1e6cc'; x.fillText(`${G.count()}/20 PLAYERS`, W - 44, 120); x.fillStyle = '#5a5262'; x.fillRect(40, 142, W - 80, 4); x.fillRect(314, 160, 4, 500);
    x.textAlign = 'left'; PAGES.forEach((p, i) => { const y = 230 + i * 88; if (i === this.page) { x.fillStyle = '#d48aff'; x.fillRect(34, y - 50, 268, 66); x.fillStyle = '#0b0d10'; } else x.fillStyle = '#b8b0a0'; x.font = `60px ${MONO}`; x.fillText(p, 50, y); });
    const L = this.lines(), y0 = pg === 'NAME' || pg === 'ROOM' ? 420 : 222, step = L.length > 6 ? 45 : 77; if (pg === 'NAME' || pg === 'ROOM') { x.fillStyle = '#b8b0a0'; x.font = `46px ${MONO}`; x.fillText(pg === 'NAME' ? 'TYPE YOUR NAME, THEN ENTER' : 'TYPE A CODE, THEN ENTER', 350, 214); x.strokeStyle = '#d48aff'; x.lineWidth = 4; x.strokeRect(350, 240, 620, 96); x.fillStyle = '#fff'; x.font = `84px ${MONO}`; x.fillText(this.typing + '_', 370, 314); }
    if (pg === 'NAME') { x.font = `46px ${MONO}`; x.fillStyle = '#b8b0a0'; x.fillText('NOW: ' + G.me.name, 350, 400); }
    x.font = `${step < 60 ? 44 : 56}px ${MONO}`; L.forEach((l, i) => { const y = y0 + i * step; x.fillStyle = l.on ? '#4dff96' : '#f1e6cc'; if (l.col !== undefined) { x.fillStyle = '#' + l.col.toString(16).padStart(6, '0'); x.fillRect(350, y - 28, 36, 32); x.fillStyle = l.on ? '#4dff96' : '#f1e6cc'; } x.fillText(`${(i + 1) % 10} ${l.s}${l.on ? '  <HERE' : ''}`, l.col !== undefined ? 404 : 350, y); });
    if (pg === 'ROOM') { x.font = `44px ${MONO}`; x.fillStyle = '#d48aff'; x.fillText(G.net.status, 350, 610, 640); x.fillStyle = '#b8b0a0'; x.fillText('SAME CODE = SAME ROOM. TELL A FRIEND.', 350, 654, 640); }
    if (pg === 'BUNDLE') { x.font = `44px ${MONO}`; x.fillStyle = '#d48aff'; x.fillText('MONSTER BUNDLE. FREE FOR NOW', 350, 560, 640); x.fillStyle = '#b8b0a0'; x.fillText('ONLY FOR BE THE MONSTER', 350, 610, 640); }
    x.fillStyle = '#5a5262'; x.fillRect(40, 676, W - 80, 4); x.fillStyle = '#b8b0a0'; x.font = `46px ${MONO}`; x.fillText('UP DOWN: PAGE    1 2 3: PICK    ENTER: OK', 44, 728); x.fillStyle = 'rgba(0,0,0,.16)'; for (let y = 0; y < H; y += 5) x.fillRect(0, y, W, 2); this.cv.up();
  }
  tick(dt) { let k = false; for (let i = 0; i < 40; i++) if (this.press[i] > 0) { this.press[i] = Math.max(0, this.press[i] - dt * 6); k = true; } if (k) this.setKeys(); this.rt = (this.rt || 0) - dt; if (this.dirty || this.rt < 0) { this.rt = 1; this.dirty = false; this.draw(); } }
}
