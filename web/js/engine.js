// Assets, materials, collision, navigation, audio, gore.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
export { THREE };
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

/* ---------- loading ---------- */
export const load = { done: 0, total: 1, cb: () => {} };
const texL = new THREE.TextureLoader();
export const maxAniso = { v: 4 };
function tex(n, srgb, wrap) {
  return new Promise((ok, no) => texL.load(`assets/${n}.webp`, t => {
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = maxAniso.v; load.done++; load.cb(); ok(t);
  }, undefined, () => no(new Error('missing texture ' + n))));
}
async function mesh(n) {
  const r = await fetch(`assets/${n}.json`); if (!r.ok) throw new Error('missing model ' + n);
  const j = await r.json(), s = atob(j.b64), u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  j.buf = u.buffer; delete j.b64; load.done++; load.cb(); return j;
}
const slicer = buf => { let o = 0; return (T, n) => { const b = n * T.BYTES_PER_ELEMENT, a = new T(buf.slice(o, o + b)); o += b; return a; }; };

/* ---------- shared look ---------- */
export const look = { pow: 1, tint: new THREE.Color(1, 1, 1), env: null };
export const worldMats = [];
const SCALE = { floor: .22, tile: .45, wall: .3, steel: .25, metal: .6, rust: .7 };
const T = {};
export async function loadTextures() {
  await Promise.all(['floor', 'tile', 'wall', 'steel', 'metal', 'rust'].map(async n => {
    const [c, m, r] = await Promise.all([tex(`t_${n}_c`, true, true), tex(`t_${n}_n`, false, true), tex(`t_${n}_r`, false, true)]);
    for (const t of [c, m, r]) t.repeat.setScalar(SCALE[n]); T[n] = { c, m, r };
  }));
}
export function makeEnv(renderer) {
  const s = new THREE.Scene(), p = new THREE.PMREMGenerator(renderer);
  s.background = new THREE.Color(0x0a1012);
  const b = (x, y, z, w, h, c, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(w, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) })); m.scale.y = h; m.position.set(x, y, z); s.add(m); };
  b(0, 6, 0, 1.2, .3, 0xffc27a, 16); b(5, 4, -4, 1, .4, 0xffa050, 12); b(-6, 1.5, 3, 1.4, 1, 0x4fd8ff, 9); b(4, 3, 6, .8, .4, 0xffe0b0, 9); b(-3, 5, -6, .7, .4, 0xffb060, 10); b(0, -7, 0, 5, .3, 0x1a2624, 1);
  look.env = p.fromScene(s, .03).texture;
}
const TINT = { teal: 0x1f7f7c, ochre: 0xcf8a2c, red: 0xa82a20, metal: 0xb9c0bb };
const EMI = { eAmber: 0xffa347, eCyan: 0x57dcff, eGreen: 0x5dff9c, eRed: 0xff3a22, eWhite: 0xffe9c4 };
function worldMat(n, lm) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMap: look.env, lightMap: lm, lightMapIntensity: 5 * Math.PI });
  const use = k => { const t = T[k]; m.map = t.c; m.normalMap = t.m; m.roughnessMap = t.r; };
  if (T[n]) use(n); else if (TINT[n]) use('metal');
  if (TINT[n]) { m.color.set(TINT[n]); m.metalness = .25; }
  if (n === 'steel') { m.metalness = .15; m.color.setScalar(2.1); }
  if (n === 'rust') m.metalness = .2;
  if (n === 'brass') { use('metal'); m.color.set(0xd9973f); m.metalness = .8; m.roughness = .8; }
  if (n === 'dark') { use('steel'); m.color.set(0x7d7f80); m.metalness = .5; }
  if (n === 'cloth') { m.color.set(0x7a3b26); m.roughness = .95; m.normalMap = T.wall.m; }
  if (n === 'coral') { m.color.set(0xd4566a); m.normalMap = T.rust.m; m.map = T.wall.c; m.roughness = .5; }
  if (n === 'kelp') { m.color.set(0x3f8a4a); m.side = THREE.DoubleSide; m.roughness = .35; }
  if (EMI[n]) { m.color.set(0x111111); m.emissive.set(EMI[n]); m.emissiveIntensity = { eCyan: .8, eGreen: .75, eRed: 1.3, eAmber: 1.5, eWhite: 1.5 }[n]; m.side = THREE.DoubleSide; m.userData.emi = m.emissiveIntensity; }
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      #ifdef USE_LIGHTMAP
      float lmL = dot(lightMapIrradiance, vec3(.3,.5,.2));
      radiance *= clamp(lmL * .55, 0., 1.6); iblIrradiance *= 0.;
      #endif`);
  };
  m.customProgramCacheKey = () => 'world';
  worldMats.push(m); return m;
}
export async function loadZone(n) {
  const [j, a, p] = await Promise.all([mesh(n), tex(n + '_lma', true), tex(n + '_lmp', true)]);
  for (const t of [a, p]) { t.channel = 1; t.anisotropy = 1; }
  const g = new THREE.Group(), rd = slicer(j.buf), mats = {}; let tot = 0; const col = [];
  for (const q of j.groups) {
    const P = rd(Uint16Array, q.nv * 3), N = rd(Int8Array, q.nv * 3), U = rd(Uint16Array, q.nv * 2), L = rd(Uint16Array, q.nv * 2), I = rd(Uint32Array, q.ni);
    const f = new Float32Array(q.nv * 3), u = new Float32Array(q.nv * 2);
    for (let i = 0; i < f.length; i++) f[i] = q.lo[i % 3] + P[i] / 65535 * q.e[i % 3];
    for (let i = 0; i < u.length; i++) u[i] = U[i] / 65535 * q.us + (q.uo ? q.uo[i % 2] : 0);
    const G = new THREE.BufferGeometry();
    G.setAttribute('position', new THREE.BufferAttribute(f, 3)); G.setAttribute('normal', new THREE.BufferAttribute(N, 3, true));
    G.setAttribute('uv', new THREE.BufferAttribute(u, 2)); G.setAttribute('uv1', new THREE.BufferAttribute(L, 2, true)); G.setIndex(new THREE.BufferAttribute(I, 1));
    const k = q.m + q.l; mats[k] ??= worldMat(q.m, q.l === 'a' ? a : p);
    const M = new THREE.Mesh(G, mats[k]); M.matrixAutoUpdate = false; g.add(M);
    if (q.m !== 'kelp') { col.push([f, I]); tot += I.length; }
  }
  // collision mesh = the visible surface, so hands touch exactly what you see
  const cp = new Float32Array(tot * 3); let o = 0;
  for (const [f, I] of col) for (let i = 0; i < I.length; i++) { cp[o++] = f[I[i] * 3]; cp[o++] = f[I[i] * 3 + 1]; cp[o++] = f[I[i] * 3 + 2]; }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(cp, 3));
  const z = { name: n, group: g, bvh: new MeshBVH(cg, { maxLeafSize: 8 }), lamps: j.lamps, marks: j.marks };
  buildNav(z); return z;
}

/* ---------- creatures ---------- */
export const probeUniforms = () => ({ uPA: { value: new THREE.Color(.1, .1, .1) }, uPC: { value: new THREE.Color(0, 0, 0) }, uPD: { value: V3(0, 1, 0) }, uTint: { value: new THREE.Color(1, 1, 1) }, uGlow: { value: 1 }, uXray: { value: 0 }, uRim: { value: 1 } });
export function charMat(d) {
  const m = new THREE.MeshStandardMaterial({ map: d.c, normalMap: d.n, roughnessMap: d.m, envMap: look.env, envMapIntensity: 1, metalness: 0 });
  const u = m.userData.u = probeUniforms();
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec3 uPA,uPC,uPD,uTint; uniform float uGlow,uXray,uRim; vec3 mk;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      mk = texture2D(roughnessMap, vRoughnessMapUv).rgb; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*uTint, mk.b);`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb*mk.r*uGlow*2.2;')
      .replace('#include <lights_fragment_maps>', `
      vec3 wN = inverseTransformDirection(normal, viewMatrix);
      irradiance += uPA*(.65+.35*wN.y) + uPC*pow(.5+.5*dot(wN,uPD),2.)*1.7;
      vec3 envR = getIBLRadiance(geometryViewDir, geometryNormal, material.roughness);
      float pl = dot(uPA+uPC, vec3(.35,.45,.2)); radiance += envR*clamp(pl*.8,0.,1.7);
      float fr = pow(1.-saturate(dot(geometryNormal,geometryViewDir)),3.); radiance += (uPA*.5+uPC*.6)*fr*uRim*.55;`)
      .replace('#include <opaque_fragment>', `outgoingLight = mix(outgoingLight, vec3(1.,.12,.08)*(.35+fr*1.6), uXray);
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'char'; return m;
}
export const defs = {};
export async function loadCreature(n) {
  const [j, c, nm, m] = await Promise.all([mesh(n), tex(n + '_c', true), tex(n + '_n'), tex(n + '_m')]);
  const rd = slicer(j.buf), P = rd(Uint16Array, j.nv * 3), N = rd(Int8Array, j.nv * 3), U = rd(Uint16Array, j.nv * 2), B = rd(Uint8Array, j.nv * 4), W = rd(Uint8Array, j.nv * 4), I = rd(Uint16Array, j.ni);
  const f = new Float32Array(j.nv * 3); for (let i = 0; i < f.length; i++) f[i] = j.lo[i % 3] + P[i] / 65535 * (j.hi[i % 3] - j.lo[i % 3]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(f, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(B, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1));
  g.computeBoundingSphere(); return defs[n] = { name: n, geo: g, c, n: nm, m, bones: j.bones };
}
export function subGeo(d, test, origin) { // rigid piece of a creature, picked by dominant bone or position
  const g = d.geo, I = g.index.array, B = g.attributes.skinIndex, P = g.attributes.position, map = new Map(), idx = [], src = [];
  for (let i = 0; i < I.length; i += 3) if ([0, 1, 2].every(k => test(d.bones[B.getX(I[i + k])][0], P.getX(I[i + k])))) for (let k = 0; k < 3; k++) { const v = I[i + k]; if (!map.has(v)) { map.set(v, src.length); src.push(v); } idx.push(map.get(v)); }
  const o = new THREE.BufferGeometry(), p = new Float32Array(src.length * 3), n = p.slice(), u = new Float32Array(src.length * 2);
  src.forEach((v, i) => { for (let k = 0; k < 3; k++) { p[i * 3 + k] = P.getComponent(v, k) - origin[k]; n[i * 3 + k] = g.attributes.normal.getComponent(v, k); } u[i * 2] = g.attributes.uv.getX(v); u[i * 2 + 1] = g.attributes.uv.getY(v); });
  o.setAttribute('position', new THREE.BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.BufferAttribute(n, 3)); o.setAttribute('uv', new THREE.BufferAttribute(u, 2)); o.setIndex(idx); return o;
}
export class Rig {
  constructor(name, scale = 1) {
    const d = this.def = defs[name]; this.root = new THREE.Group(); this.mat = charMat(d); this.u = this.mat.userData.u;
    const s = this.mesh = new THREE.SkinnedMesh(d.geo, this.mat); this.b = {}; this.rest = {}; const L = [];
    for (const [n, p, par] of d.bones) { const b = new THREE.Bone(); b.name = n; const q = par < 0 ? [0, 0, 0] : d.bones[par][1]; b.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); this.rest[n] = V3(...p); (par < 0 ? s : L[par]).add(b); L.push(b); this.b[n] = b; b.userData.r = b.position.clone(); }
    s.updateMatrixWorld(true); s.bind(new THREE.Skeleton(L)); s.frustumCulled = false; this.root.add(s); this.root.scale.setScalar(scale); this.scale = scale; this.pt = rand(.3); this.pcol = [new THREE.Color(), new THREE.Color(), V3(0, 1, 0)];
  }
  pose(b, p, q) { // model-space pose of a bone
    const ch = []; for (let o = b; o && o !== this.mesh; o = o.parent) ch.unshift(o);
    p.set(0, 0, 0); q.identity(); for (const o of ch) { p.add(_t.copy(o.position).applyQuaternion(q)); q.multiply(o.quaternion); }
  }
  ik(A, B, C, target, pole) { // two-bone IK in model space
    const r = this.rest, a = _a, pq = _pq, bA = this.b[A], bB = this.b[B];
    this.pose(bA.parent, a, pq); a.add(_t.copy(bA.position).applyQuaternion(pq));
    const d1 = _d1.subVectors(r[B], r[A]), d2 = _d2.subVectors(r[C], r[B]), l1 = d1.length(), l2 = d2.length();
    const D = _D.subVectors(target, a); const L = clamp(D.length(), Math.abs(l1 - l2) + .01, l1 + l2 - .004); D.normalize();
    const c = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), s = Math.sqrt(Math.max(0, 1 - c * c));
    const pl = _pl.copy(pole).addScaledVector(D, -pole.dot(D)).normalize(), e = _e.copy(D).multiplyScalar(c * l1).addScaledVector(pl, s * l1), end = _n.copy(D).multiplyScalar(L);
    const q1 = _q1.setFromUnitVectors(_t.copy(d1).normalize().applyQuaternion(pq), _s.copy(e).normalize()).multiply(pq);
    bA.quaternion.copy(pq).invert().multiply(q1);
    const q2 = _q2.setFromUnitVectors(_t.copy(d2).normalize().applyQuaternion(q1), _s.subVectors(end, e).normalize()).multiply(q1);
    bB.quaternion.copy(q1).invert().multiply(q2); return q2;
  }
  light(dt, zone) {
    if ((this.pt -= dt) < 0) { this.pt = .25; probe(zone, _t.copy(this.root.position).add(_s.set(0, 1, 0)), this.pcol); }
    const k = 1 - Math.exp(-6 * dt); this.u.uPA.value.lerp(this.pcol[0], k); this.u.uPC.value.lerp(this.pcol[1], k); this.u.uPD.value.lerp(this.pcol[2], k);
  }
}
const _t = V3(), _s = V3(), _a = V3(), _d1 = V3(), _d2 = V3(), _D = V3(), _pl = V3(), _e = V3(), _n = V3(), _pq = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
export function probe(z, p, out) {
  const [A, C, D] = out; A.setRGB(.035, .045, .05); C.setRGB(0, 0, 0); D.set(0, .001, 0); if (!z) return;
  const L = []; for (const l of z.lamps) { const dx = l[0] - p.x, dy = l[1] - p.y, dz = l[2] - p.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 < 200) L.push([(l[3] + l[4] + l[5]) / (d2 + 1.2), l, d2]); }
  L.sort((a, b) => b[0] - a[0]);
  for (const [, l, d2] of L.slice(0, 7)) {
    const d = Math.sqrt(d2), v = _s.set(l[0] - p.x, l[1] - p.y, l[2] - p.z).divideScalar(d);
    const vis = d < 1 || !ray(z, p, v, d - .45) ? 1 : .12, w = vis * .042 / (d2 + 1.2) * look.pow, m = l[3] + l[4] + l[5];
    C.r += l[3] * w; C.g += l[4] * w; C.b += l[5] * w; A.r += l[3] * w * .4; A.g += l[4] * w * .4; A.b += l[5] * w * .4; D.addScaledVector(v, m * w);
  } D.normalize();
}

/* ---------- collision ---------- */
const _ray = new THREE.Ray(), _box = new THREE.Box3(), _cp = V3(), _pd = V3();
export function ray(z, o, d, far = 50) { _ray.origin.copy(o); _ray.direction.copy(d); const h = z.bvh.raycastFirst(_ray, THREE.DoubleSide, 0, far); return h && h.distance <= far ? h : null; }
export function los(z, a, b) { const d = _pd.subVectors(b, a), l = d.length(); return l < .1 || !ray(z, a, d.divideScalar(l), l - .1); }
export function pushOut(z, p, r, nrm) { // resolve a sphere against the world, returns true on contact
  let hit = false;
  for (let it = 0; it < 4; it++) {
    let best = r * r; const bp = _e; let f = false;
    z.bvh.shapecast({ intersectsBounds: b => b.distanceToPoint(p) < r, intersectsTriangle: t => { t.closestPointToPoint(p, _cp); const d = _cp.distanceToSquared(p); if (d < best) { best = d; bp.copy(_cp); f = true; } } });
    if (!f) break; hit = true; const d = Math.sqrt(best); if (d < 1e-6) break;
    _t.subVectors(p, bp).divideScalar(d); p.addScaledVector(_t, r - d + 1e-4); if (nrm) nrm.copy(_t);
  } return hit;
}
export function moveSphere(z, p, d, r, nrm) { // swept in small steps so fast swings never tunnel
  const l = d.length(), n = Math.min(40, Math.max(1, Math.ceil(l / (r * .7)))); let hit = false; _D.copy(d).divideScalar(n); const s = V3().copy(_D);
  for (let i = 0; i < n; i++) { const x = p.x, y = p.y, zz = p.z; p.add(s); if (pushOut(z, p, r, nrm)) { hit = true; if (_pl.set(x, y, zz).distanceToSquared(p) > r * r * 4) p.set(x, y, zz); } }
  return hit;
}

/* ---------- navigation ---------- */
const CS = .5;
function buildNav(z) {
  const R = z.name === 'facility' ? 38 : z.name === 'arena' ? 25 : 23, W = Math.round(R * 2 / CS), G = new Uint8Array(W * W), p = V3(), dn = V3(0, -1, 0);
  const free = (x, y, zz, r) => { let f = true; p.set(x, y, zz); z.bvh.shapecast({ intersectsBounds: b => f && b.distanceToPoint(p) < r, intersectsTriangle: t => { t.closestPointToPoint(p, _cp); if (_cp.distanceToSquared(p) < r * r) { f = false; return true; } } }); return f; };
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const x = -R + (i + .5) * CS, y = -R + (j + .5) * CS; const h = ray(z, p.set(x, .9, y), dn, 1.2); if (h && h.point.y < .3 && free(x, .75, y, .42) && free(x, 1.55, y, .36)) G[j * W + i] = 1; }
  // keep only the area reachable from the spawn
  z.nav = { R, W, G }; const s = z.marks.spawn[0], st = [cellNear(z, s[0], s[2])], K = new Uint8Array(W * W); K[st[0]] = 1;
  while (st.length) { const c = st.pop(); for (const d of [1, -1, W, -W]) if (G[c + d] && !K[c + d]) { K[c + d] = 1; st.push(c + d); } }
  z.nav.G = K; z.nav.free = []; for (let i = 0; i < K.length; i++) if (K[i]) z.nav.free.push(i);
}
export function cellNear(z, x, y) { const { R, W, G } = z.nav, i = clamp(Math.floor((x + R) / CS), 1, W - 2), j = clamp(Math.floor((y + R) / CS), 1, W - 2); for (let r = 0; r < 12; r++) { let b = -1, bd = 1e9; for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) if (Math.max(Math.abs(a), Math.abs(c)) === r) { const q = i + a, w = j + c; if (q > 0 && w > 0 && q < W - 1 && w < W - 1 && G[w * W + q] && a * a + c * c < bd) { bd = a * a + c * c; b = w * W + q; } } if (b >= 0) return b; } return j * W + i; }
export const cellPos = (z, c, o = V3()) => { const { R, W } = z.nav; return o.set(-R + (c % W + .5) * CS, 0, -R + (Math.floor(c / W) + .5) * CS); };
export const randomSpot = (z, from, min = 0) => { for (let i = 0; i < 30; i++) { const p = cellPos(z, pick(z.nav.free)); if (!from || p.distanceTo(from) > min) return p; } return cellPos(z, pick(z.nav.free)); };
let gS, cF, stamp = 0, sV;
export function findPath(z, a, b) {
  const { W, G } = z.nav, s = cellNear(z, a.x, a.z), e = cellNear(z, b.x, b.z), N = W * W; if (!gS || gS.length < N) { gS = new Float32Array(N); cF = new Int32Array(N); sV = new Int32Array(N); }
  stamp++; const H = [], ex = e % W, ey = Math.floor(e / W), h = c => { const x = Math.abs(c % W - ex), y = Math.abs(Math.floor(c / W) - ey); return Math.max(x, y) + .414 * Math.min(x, y); };
  const push = (c, f) => { let i = H.length; H.push([f, c]); while (i) { const p = (i - 1) >> 1; if (H[p][0] <= f) break; H[i] = H[p]; i = p; } H[i] = [f, c]; };
  const pop = () => { const r = H[0], l = H.pop(); if (H.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[c][0] >= l[0]) break; H[i] = H[c]; i = c; } H[i] = l; } return r[1]; };
  gS[s] = 0; sV[s] = stamp; cF[s] = -1; push(s, h(s)); let n = 0, ok = false;
  while (H.length && n++ < 9000) { const c = pop(); if (c === e) { ok = true; break; } for (let k = 0; k < 8; k++) { const dx = [1, -1, 0, 0, 1, 1, -1, -1][k], dy = [0, 0, 1, -1, 1, -1, 1, -1][k], q = c + dx + dy * W; if (!G[q] || (k > 3 && (!G[c + dx] || !G[c + dy * W]))) continue; const g = gS[c] + (k > 3 ? 1.414 : 1); if (sV[q] !== stamp || g < gS[q]) { sV[q] = stamp; gS[q] = g; cF[q] = c; push(q, g + h(q)); } } }
  if (!ok) return []; const P = []; for (let c = e; c >= 0; c = cF[c]) P.push(cellPos(z, c)); P.reverse();
  const o = []; let i = 0; while (i < P.length - 1) { let j = Math.min(P.length - 1, i + 14); while (j > i + 1 && !gridLos(z, P[i], P[j])) j--; o.push(P[j]); i = j; } return o;
}
export function gridLos(z, a, b) { const { R, W, G } = z.nav, d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / .22); for (let i = 0; i <= n; i++) { const t = i / Math.max(1, n); if (!G[Math.floor((a.z + (b.z - a.z) * t + R) / CS) * W + Math.floor((a.x + (b.x - a.x) * t + R) / CS)]) return false; } return true; }

/* ---------- audio: everything is synthesised ---------- */
let AC, master, noiseB, verb, listener = { p: V3(), r: V3(1, 0, 0) }; export const ears = listener;
export const snd = {
  start() {
    if (AC) { AC.resume(); return; }
    AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createDynamicsCompressor(); const g = AC.createGain(); g.gain.value = .8; master.connect(g).connect(AC.destination); this.vol = g.gain;
    noiseB = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const d = noiseB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = AC.createBuffer(2, AC.sampleRate * 2.6, AC.sampleRate); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / q.length, 3.2); }
    verb = AC.createConvolver(); verb.buffer = ir; const vg = AC.createGain(); vg.gain.value = .5; verb.connect(vg).connect(master);
    // station drone
    for (const [f, a] of [[38, .16], [57.3, .07], [76.4, .035]]) { const o = AC.createOscillator(), q = AC.createGain(), l = AC.createOscillator(), lg = AC.createGain(); o.type = 'sawtooth'; o.frequency.value = f; q.gain.value = a * .5; l.frequency.value = .05 + f * .001; lg.gain.value = a * .3; l.connect(lg).connect(q.gain); const lp = AC.createBiquadFilter(); lp.frequency.value = 150; o.connect(lp).connect(q).connect(master); o.start(); l.start(); }
    const w = AC.createBufferSource(); w.buffer = noiseB; w.loop = true; const wf = AC.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 220; wf.Q.value = .6; const wg = AC.createGain(); wg.gain.value = .035; w.connect(wf).connect(wg).connect(master); w.start();
    // chase layer
    this.chase = AC.createGain(); this.chase.gain.value = 0; this.chase.connect(master);
    for (const f of [55, 58.4, 82.5, 116.7]) { const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const lp = AC.createBiquadFilter(); lp.frequency.value = 420; const q = AC.createGain(); q.gain.value = .09; const t = AC.createOscillator(), tg = AC.createGain(); t.type = 'square'; t.frequency.value = 5.2; tg.gain.value = .05; t.connect(tg).connect(q.gain); t.start(); o.connect(lp).connect(q).connect(this.chase); o.start(); }
  },
  out(p, vol, rev = .5) { const g = AC.createGain(); let v = vol; if (p) { const d = p.distanceTo(listener.p); v = vol / (1 + d * d * .045); if (v < .004) return null; const pn = AC.createStereoPanner(); pn.pan.value = clamp(_t.subVectors(p, listener.p).normalize().dot(listener.r), -.85, .85); g.connect(pn); pn.connect(master); if (rev) { const r = AC.createGain(); r.gain.value = rev; pn.connect(r).connect(verb); } } else { g.connect(master); if (rev) { const r = AC.createGain(); r.gain.value = rev; g.connect(r).connect(verb); } } g.gain.value = v; return g; },
  noise(p, { v = .4, t = .15, f = 800, f2 = f, q = 1, type = 'lowpass', a = .003, rev = .4 } = {}) { if (!AC) return; const o = this.out(p, v, rev); if (!o) return; const n = AC.currentTime, s = AC.createBufferSource(); s.buffer = noiseB; const b = AC.createBiquadFilter(), g = AC.createGain(); b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, n); b.frequency.exponentialRampToValueAtTime(Math.max(20, f2), n + t); g.gain.setValueAtTime(.0001, n); g.gain.exponentialRampToValueAtTime(1, n + a); g.gain.exponentialRampToValueAtTime(.0001, n + t); s.connect(b).connect(g).connect(o); s.start(n, Math.random()); s.stop(n + t + .05); },
  tone(p, { v = .3, t = .3, f = 200, f2 = f, type = 'sine', wob = 0, wf = 20, a = .005, rev = .4, lp = 4000, delay = 0 } = {}) { if (!AC) return; const o = this.out(p, v, rev); if (!o) return; const n = AC.currentTime + delay, s = AC.createOscillator(), g = AC.createGain(), b = AC.createBiquadFilter(); b.frequency.value = lp; s.type = type; s.frequency.setValueAtTime(f, n); s.frequency.exponentialRampToValueAtTime(Math.max(15, f2), n + t); if (wob) { const l = AC.createOscillator(), lg = AC.createGain(); l.frequency.value = wf; lg.gain.value = wob; l.connect(lg).connect(s.frequency); l.start(n); l.stop(n + t); } g.gain.setValueAtTime(.0001, n); g.gain.exponentialRampToValueAtTime(1, n + a); g.gain.exponentialRampToValueAtTime(.0001, n + t); s.connect(b).connect(g).connect(o); s.start(n); s.stop(n + t + .05); },
  tap(p, k = 1) { this.noise(p, { v: .35 * k, t: .09, f: rand(500, 900), f2: 160 }); this.tone(p, { v: .2 * k, t: .08, f: rand(120, 160), f2: 60 }); },
  step(p, w = 1) { this.noise(p, { v: .7 * w, t: .22, f: 240, f2: 60, rev: .7 }); this.tone(p, { v: .8 * w, t: .25, f: 70, f2: 32, rev: .6 }); },
  skit(p) { this.noise(p, { v: .3, t: .04, f: 3200, type: 'bandpass', q: 4 }); },
  roar(p, k = 1, v = 1) { this.tone(p, { v: .8 * v, t: 1.5, f: 150 * k, f2: 48 * k, type: 'sawtooth', wob: 38 * k, wf: 31, a: .06, rev: .9, lp: 1500 }); this.tone(p, { v: .5 * v, t: 1.3, f: 217 * k, f2: 62 * k, type: 'square', wob: 60 * k, wf: 47, a: .05, rev: .8, lp: 1100 }); this.noise(p, { v: .7 * v, t: 1.4, f: 1500 * k, f2: 260, a: .07, rev: .9 }); },
  scream(p, v = 1) { this.tone(p, { v: .4 * v, t: 1.1, f: 1250, f2: 620, type: 'sawtooth', wob: 170, wf: 27, a: .02, rev: 1, lp: 5200 }); this.tone(p, { v: .3 * v, t: 1.0, f: 1720, f2: 900, type: 'sawtooth', wob: 240, wf: 39, a: .02, rev: 1, lp: 5200 }); this.noise(p, { v: .4 * v, t: .9, f: 3400, f2: 1200, type: 'bandpass', q: 1.2, rev: .9 }); },
  ape(p) { const f = rand(230, 330); for (let i = 0; i < 4; i++) this.tone(p, { v: .3, t: .13, f: f * (1 + i * .12), f2: f * .7, type: 'sawtooth', lp: 1400, wob: 30, wf: 60, delay: i * .15 }); },
  yelp(p) { this.tone(p, { v: .6, t: .55, f: 720, f2: 240, type: 'sawtooth', lp: 2600, wob: 90, wf: 35 }); },
  gore(p) { this.noise(p, { v: 1, t: .35, f: 900, f2: 120, q: 3 }); this.noise(p, { v: .7, t: .5, f: 320, f2: 90, q: 6 }); this.noise(p, { v: .5, t: .06, f: 3500, type: 'highpass' }); this.tone(p, { v: .6, t: .3, f: 95, f2: 30 }); },
  hit(p) { this.noise(p, { v: .8, t: .1, f: 1300, f2: 200 }); this.tone(p, { v: .5, t: .12, f: 130, f2: 45 }); },
  shot(p) { this.noise(p, { v: .9, t: .28, f: 5200, f2: 300, rev: .9 }); this.tone(p, { v: .7, t: .16, f: 420, f2: 60, type: 'square', lp: 1800 }); },
  click(p) { this.tone(p, { v: .25, t: .05, f: 900, f2: 500, type: 'square', rev: .15 }); this.noise(p, { v: .2, t: .03, f: 2500, rev: .1 }); },
  ok(p) { [440, 660, 880].forEach((f, i) => this.tone(p, { v: .2, t: .28, f, type: 'triangle', delay: i * .09 })); },
  bad(p) { [220, 165].forEach((f, i) => this.tone(p, { v: .25, t: .3, f, type: 'square', lp: 900, delay: i * .16 })); },
  power(p) { this.tone(p, { v: .5, t: 1.6, f: 50, f2: 420, type: 'sawtooth', lp: 900, a: .2 }); this.noise(p, { v: .4, t: .4, f: 6000, type: 'highpass' }); },
  heart() { this.tone(null, { v: .5, t: .14, f: 62, f2: 38, rev: 0 }); this.tone(null, { v: .35, t: .14, f: 56, f2: 34, rev: 0, delay: .17 }); },
  groan() { const p = V3(rand(-20, 20), 3, rand(-20, 20)).add(listener.p); this.tone(p, { v: 1.6, t: rand(1.8, 3.4), f: rand(60, 130), f2: rand(35, 70), type: 'sawtooth', wob: 9, wf: 6, a: .5, rev: 1, lp: 420 }); },
  drip() { const p = V3(rand(-6, 6), 1, rand(-6, 6)).add(listener.p); this.tone(p, { v: .16, t: .09, f: rand(900, 1700), f2: 2300, rev: 1 }); }
};

/* ---------- gore ---------- */
function splatTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d');
  for (let q = 0; q < 4; q++) {
    x.save(); x.beginPath(); x.rect(q % 2 * 512, (q >> 1) * 512, 512, 512); x.clip(); x.translate(q % 2 * 512 + 256, (q >> 1) * 512 + 256);
    const blob = (a, b, r, n = 14) => { x.beginPath(); const o = []; for (let i = 0; i < n; i++) o.push(r * rand(.72, 1.2)); for (let i = 0; i <= n; i++) { const t0 = i / n * 6.283, t1 = (i + 1) / n * 6.283, r0 = o[i % n], r1 = o[(i + 1) % n], X = a + Math.cos(t0) * r0, Y = b + Math.sin(t0) * r0, X1 = a + Math.cos(t1) * r1, Y1 = b + Math.sin(t1) * r1; i ? x.quadraticCurveTo(X, Y, (X + X1) / 2, (Y + Y1) / 2) : x.moveTo((X + X1) / 2, (Y + Y1) / 2); } x.fill(); };
    x.fillStyle = 'rgba(74,2,4,.95)'; blob(0, 0, rand(75, 110)); for (let i = 0; i < 26; i++) { const a = rand(6.283), d = rand(60, 235), r = rand(3, 26) * (1 - d / 300); x.save(); x.rotate(a); x.fillStyle = 'rgba(80,3,5,.95)'; blob(d, 0, Math.max(2, r), 8); if (i % 2) { x.beginPath(); x.moveTo(40, -r * .7); x.quadraticCurveTo(d * .6, 0, d, 0); x.quadraticCurveTo(d * .6, 2, 40, r * .7); x.fill(); } x.restore(); }
    x.fillStyle = 'rgba(38,0,2,.55)'; blob(6, 8, 58); x.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export class Gore {
  constructor(scene) {
    this.scene = scene; this.level = 1; this.N = 260; this.D = 220; this.di = 0; this.pi = 0;
    this.drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 5), new THREE.MeshStandardMaterial({ color: 0x5a0206, roughness: .12, envMap: look.env, envMapIntensity: .8, emissive: 0x240003 }), this.N); this.drops.frustumCulled = false; this.p = Array.from({ length: this.N }, () => ({ p: V3(), v: V3(), l: 0, s: 0 }));
    const g = new THREE.PlaneGeometry(1, 1); this.uvo = new THREE.InstancedBufferAttribute(new Float32Array(this.D * 2), 2); g.setAttribute('uvo', this.uvo);
    const m = new THREE.MeshStandardMaterial({ map: splatTexture(), transparent: true, depthWrite: false, roughness: .1, envMap: look.env, envMapIntensity: .55, emissive: 0x160002, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uvo;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = uv*.5+uvo;'); };
    this.dec = new THREE.InstancedMesh(g, m, this.D); this.dec.frustumCulled = false; this.dec.renderOrder = 1; this.dd = Array.from({ length: this.D }, () => ({ s: 0, t: 0 }));
    const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < this.N; i++) this.drops.setMatrixAt(i, z); for (let i = 0; i < this.D; i++) this.dec.setMatrixAt(i, z); scene.add(this.drops, this.dec); this.gibs = []; this.pieces = [];
  }
  init() {
    const g = defs.gibs, a = defs.ape; for (let k = 0; k < 4; k++) this.pieces.push([subGeo(g, (b, x) => Math.abs(x - k * .6) < .3, [k * .6, 0, 0]), g, 1.3, .09]);
    this.pieces.push([subGeo(a, b => b === 'head' || b === 'jaw', [0, .86, .04]), a, 1.35, .15]); this.pieces.push([subGeo(a, b => /larmL|handL/.test(b), [.58, .56, 0]), a, 1.35, .07]); this.pieces.push([subGeo(a, b => /larmR|handR/.test(b), [-.58, .56, 0]), a, 1.35, .07]); this.pieces.push([subGeo(a, b => b === 'legL', [.13, .2, .07]), a, 1.35, .09]);
  }
  spray(p, n = 20, sp = 4, dir) { n = Math.round(n * this.level); for (let i = 0; i < n; i++) { const d = this.p[this.pi = (this.pi + 1) % this.N]; d.p.copy(p); d.v.set(rand(-1, 1), rand(-.2, 1.2), rand(-1, 1)).normalize().multiplyScalar(rand(.3, 1) * sp); if (dir) d.v.addScaledVector(dir, sp * rand(.4, 1)); d.l = 2.5; d.s = rand(.012, .042); } }
  decal(p, n, s = .5) { const i = this.di = (this.di + 1) % this.D, q = pick([0, 1, 2, 3]); this.uvo.setXY(i, q % 2 * .5, (q >> 1) * .5); this.uvo.needsUpdate = true; const o = new THREE.Object3D(); o.position.copy(p).addScaledVector(n, .012 + (i % 9) * .0012); o.lookAt(_t.copy(o.position).add(n)); o.rotateZ(rand(6.28)); o.updateMatrix(); this.dd[i] = { s, t: 0, m: o.matrix.clone() }; }
  burst(z, p, col, big = 1) { // a full body coming apart
    if (!this.level) return; this.spray(p, 70 * big, 6); const all = big >= 1 ? [4, 5, 6, 7, 7, 0, 0, 1, 1, 2, 2, 3, 3, 3] : [0, 3, 3];
    const list = this.level > 1 ? [...all, 0, 1, 2, 3, 2, 1, 0, 3] : all;
    for (const k of list) { const [g, d, s, r] = this.pieces[k]; const m = new THREE.Mesh(g, charMat(d)); m.scale.setScalar(s * (k < 4 ? rand(.8, 1.35) : 1)); m.position.copy(p).add(V3(rand(-.15, .15), rand(-.2, .2), rand(-.15, .15))); if (col) m.material.userData.u.uTint.value.copy(col); const pr = [new THREE.Color(), new THREE.Color(), V3(0, 1, 0)]; probe(z, p, pr); m.material.userData.u.uPA.value.copy(pr[0]); m.material.userData.u.uPC.value.copy(pr[1]); m.material.userData.u.uPD.value.copy(pr[2]); this.scene.add(m); this.gibs.push({ m, r: r * 1.0, v: V3(rand(-1, 1), rand(.4, 1.5), rand(-1, 1)).multiplyScalar(rand(1.5, 4.2)), w: V3(rand(-9, 9), rand(-9, 9), rand(-9, 9)), t: 0, d: .1 }); }
    while (this.gibs.length > 64) this.drop(0);
    for (const d of [V3(0, -1, 0), V3(1, -.1, 0), V3(-1, 0, .2), V3(0, .1, 1), V3(.3, 0, -1)]) { const h = ray(z, p, d.normalize(), 3.2); if (h) { const n = h.face.normal.clone(); if (n.dot(d) > 0) n.negate(); this.decal(h.point, n, rand(1.5, 2.5)); } }
    snd.gore(p);
  }
  drop(i) { const g = this.gibs[i]; this.scene.remove(g.m); g.m.material.dispose(); this.gibs.splice(i, 1); }
  clear() { while (this.gibs.length) this.drop(0); for (const d of this.dd) d.s = 0; for (const p of this.p) p.l = 0; this.dirty = true; }
  update(dt, z) {
    const o = _o, dn = V3();
    for (let i = 0; i < this.N; i++) { const d = this.p[i]; if (d.l <= 0) { if (d.l > -1) { this.drops.setMatrixAt(i, o.makeScale(0, 0, 0)); d.l = -1; } continue; } d.l -= dt; d.v.y -= 9.8 * dt; const sp = d.v.length(); dn.copy(d.v).divideScalar(sp || 1); if (i % 2 === (this.f & 1) || sp > 5) { const h = ray(z, d.p, dn, sp * dt * 2 + .02); if (h) { const n = h.face.normal; if (n.dot(dn) > 0) n.negate(); if (Math.random() < .45) this.decal(h.point, n, rand(.18, .6)); d.l = 0; continue; } } d.p.addScaledVector(d.v, dt); _q1.setFromUnitVectors(_t.set(0, 0, 1), dn); o.compose(d.p, _q1, _s.set(d.s, d.s, d.s * (1 + sp * .35))); this.drops.setMatrixAt(i, o); }
    this.f = (this.f | 0) + 1; this.drops.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.D; i++) { const d = this.dd[i]; if (!d.m) continue; if (d.t < 1 || this.dirty) { d.t = Math.min(1, d.t + dt * 2.2); const k = d.s * (.35 + .65 * Math.sqrt(d.t)); o.copy(d.m).scale(_s.set(k, k, k)); this.dec.setMatrixAt(i, o); this.dec.instanceMatrix.needsUpdate = true; } } this.dirty = false;
    for (let i = this.gibs.length - 1; i >= 0; i--) { const g = this.gibs[i]; g.t += dt; if (g.t > 45) { this.drop(i); continue; } if (g.sl) continue; g.v.y -= 9.8 * dt; const n = V3(); if (moveSphere(z, g.m.position, dn.copy(g.v).multiplyScalar(dt), g.r, n)) { const vn = g.v.dot(n); if (vn < 0) { if (vn < -1.2) { snd.noise(g.m.position, { v: .25, t: .1, f: 500, f2: 120, q: 3 }); this.decal(_t.copy(g.m.position).addScaledVector(n, -g.r).clone(), n, rand(.25, .55)); } g.v.addScaledVector(n, -vn * 1.28); } g.v.multiplyScalar(1 - 3.5 * dt); g.w.multiplyScalar(1 - 4 * dt); if (g.v.lengthSq() < .06 && g.t > 1) g.sl = 1; } g.m.rotation.x += g.w.x * dt; g.m.rotation.y += g.w.y * dt; g.m.rotation.z += g.w.z * dt; if ((g.d -= dt) < 0 && g.t < 1.2) { g.d = .05; this.spray(g.m.position, 1, .6); } }
  }
}
const _o = new THREE.Matrix4();
