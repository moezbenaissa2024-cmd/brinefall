// Things you press: in VR with a fingertip, on a screen with the pointer.
import { THREE, V3 } from './engine.js';
const m = new THREE.Matrix4(), p = V3(), rc = new THREE.Raycaster();
export class Touch {
  constructor() { this.list = []; }
  /** mesh is a plane facing its own +Z, w by h metres; fn(u, v, hand) gets 0..1 from the bottom left */
  add(mesh, w, h, fn, on = () => true) { const s = { mesh, w, h, fn, on, in: [0, 0] }; this.list.push(s); return s; }
  hands(pl) {
    for (const s of this.list) {
      if (!s.on()) { s.in[0] = s.in[1] = 0; continue; } m.copy(s.mesh.matrixWorld).invert();
      pl.hands.forEach((h, i) => { if (!h.src || pl.rip.o[h.s > 0 ? 'R' : 'L']) return; p.copy(h.tip).applyMatrix4(m); const side = Math.abs(p.x) < s.w / 2 && Math.abs(p.y) < s.h / 2; if (side && p.z < .008 && p.z > -.09) { if (s.in[i] === 1) { s.fn(p.x / s.w + .5, p.y / s.h + .5, h); pl.buzz(h.s > 0, .45, 18); } s.in[i] = 2; } else if (p.z > .016 && p.z < .3) s.in[i] = 1; else if (p.z < -.09) s.in[i] = 0; });
    }
  }
  click(o, d, far = 3.2) { rc.set(o, d); rc.far = far; let best = null; for (const s of this.list) { if (!s.on()) continue; const q = rc.intersectObject(s.mesh, false)[0]; if (q && (!best || q.distance < best.d)) { p.copy(q.point).applyMatrix4(m.copy(s.mesh.matrixWorld).invert()); if (Math.abs(p.x) < s.w / 2 && Math.abs(p.y) < s.h / 2) best = { s, d: q.distance, u: p.x / s.w + .5, v: p.y / s.h + .5 }; } } if (best) best.s.fn(best.u, best.v, null); return !!best; }
}
