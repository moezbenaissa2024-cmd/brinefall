// How a three-fingered hand holds the revolver. One set of numbers, shared by your own hands and everybody else's.
// Hand space: wrist at the origin, fingers +Z, thumb +X, palm facing -Y. Gun space: barrel -Z, up +Y.
import { THREE, V3 } from './engine.js';
const Q = (x, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')), T = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(0, 1, 0), V3(1, 0, 0), V3(0, 0, -1))), TI = T.clone().invert();
export const HS = 1.34; // how big the hands are, the same number as in tools/creatures.py: the revolver grows with them so the fingers still close round it
export const GRIP = { at: V3(.0487, -.04, .102).multiplyScalar(HS), T, TI, size: 1.2 * HS, f1a: Q(.2), f1b: Q(1.35), f2a: Q(.55), f2b: Q(1.75), ta: Q(1.2, 0, .12), tb: Q(-1.0, 0, .25) };
const BODY = Q(0, -Math.PI / 2), BI = BODY.clone().invert(), q = new THREE.Quaternion(), one = new THREE.Quaternion(), FINGERS = ['f1a', 'f1b', 'f2a', 'f2b', 'ta', 'tb'];
// close the fingers round the grip. pull = how far the trigger is squeezed. body = the full ape model, whose right hand points sideways at rest
export function close(b, pull, body, k = 1) { for (const f of FINGERS) { const o = b[body ? f + 'R' : f]; if (!o) continue; q.copy(GRIP[f]); if (f === 'f1b') q.multiply(Q(.22 * pull)); if (body) q.premultiply(BODY).multiply(BI); body ? o.quaternion.copy(one).slerp(q, k) : o.quaternion.copy(q); } }
export function open(b) { for (const f of FINGERS) b[f + 'R']?.quaternion.identity(); }
// put the gun in a hand: wrist position, hand rotation, scale of the hand
export function place(G, wrist, hq, k) { G.quaternion.copy(hq).multiply(T); G.position.copy(GRIP.at).multiplyScalar(k).applyQuaternion(hq).add(wrist); G.scale.setScalar(GRIP.size * k); }
export const bodyHand = o => o.multiply(BODY);
