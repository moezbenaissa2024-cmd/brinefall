// Assets, materials, collision, navigation, audio, gore.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { snd, ears } from './sound.js';
export { THREE, snd, ears };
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
const SCALE = { floor: .22, tile: .45, wall: .3, steel: .25, metal: .6, rust: .7, wood: .42, felt: .6, snow: .5 };
export const T = {};
export async function loadTextures() {
  await Promise.all(['floor', 'tile', 'wall', 'steel', 'metal', 'rust', 'wood', 'felt', 'snow'].map(async n => {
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
  if (n === 'rust') m.metalness = .2; if (n === 'felt') m.envMapIntensity = .15; if (n === 'snow') { m.color.setScalar(.62); m.normalScale.setScalar(1.8); m.envMapIntensity = .3; } if (n === 'wood') m.normalScale.setScalar(.6);
  if (n === 'brass') { use('metal'); m.color.set(0xd9973f); m.metalness = .8; m.roughness = .8; }
  if (n === 'dark') { use('steel'); m.color.set(0x7d7f80); m.metalness = .5; }
  if (n === 'beige') { m.color.set(0x857a5e); m.roughness = .52; m.envMapIntensity = .6; }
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
  return { name: n, group: g, bvh: new MeshBVH(cg, { maxLeafSize: 8 }), solid: cp, extra: [], lamps: j.lamps, marks: j.marks };
}

export function finishZone(z) { // add the dressing's simple solids to the collision mesh, then work out where bots can walk
  const L = z.extra.map(g => { const q = g.index ? g.toNonIndexed() : g; return q.attributes.position.array; }), n = L.reduce((a, b) => a + b.length, z.solid.length), cp = new Float32Array(n); cp.set(z.solid); let o = z.solid.length; for (const l of L) { cp.set(l, o); o += l.length; }
  if (L.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(cp, 3)); z.bvh = new MeshBVH(g, { maxLeafSize: 8 }); } z.solid = z.extra = null; buildNav(z);
}

/* ---------- creatures ---------- */
export const sonT = { value: 0 }; // shared clock of the killer's sonar sight
export const probeUniforms = () => ({ uPA: { value: new THREE.Color(.1, .1, .1) }, uPC: { value: new THREE.Color(0, 0, 0) }, uPD: { value: V3(0, 1, 0) }, uTint: { value: new THREE.Color(1, 1, 1) }, uGlow: { value: 1 }, uXray: { value: 0 }, uSon: { value: 0 }, uTi: sonT, uRim: { value: 1 }, uBlood: { value: 0 }, uSoak: { value: V3(0, 9, 0) } });
export function charMat(d) {
  const m = new THREE.MeshStandardMaterial({ map: d.c, normalMap: d.n, roughnessMap: d.m, envMap: look.env, envMapIntensity: 1, metalness: 0 });
  const u = m.userData.u = probeUniforms();
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOb;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOb = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec3 uPA,uPC,uPD,uTint; uniform float uGlow,uSon,uTi,uXray,uRim,uBlood; uniform vec3 uSoak; varying vec3 vOb; vec3 mk; float bl;
      float bh(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5);}
      float bn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(bh(i),bh(i+vec3(1,0,0)),f.x),mix(bh(i+vec3(0,1,0)),bh(i+vec3(1,1,0)),f.x),f.y),mix(mix(bh(i+vec3(0,0,1)),bh(i+vec3(1,0,1)),f.x),mix(bh(i+vec3(0,1,1)),bh(i+1.),f.x),f.y),f.z);}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      mk = texture2D(roughnessMap, vRoughnessMapUv).rgb; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*uTint, mk.b);
      bl = 0.; if (uBlood > 0.) { float q = bn(vOb*vec3(19.,11.,19.))*.6 + bn(vOb*vec3(52.,24.,52.))*.4; float near = 1.-smoothstep(.0,.55,distance(vOb,uSoak)); bl = 1.-smoothstep(.5, .62, q + (1.-uBlood) - near*uBlood*.6); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.16,.004,.006)*(.6+q*.6), bl*.94); mk.r *= 1.-bl; }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, .16, bl);`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb*mk.r*uGlow*2.2;')
      .replace('#include <lights_fragment_maps>', `
      vec3 wN = inverseTransformDirection(normal, viewMatrix);
      irradiance += uPA*(.65+.35*wN.y) + uPC*pow(.5+.5*dot(wN,uPD),2.)*1.7;
      vec3 envR = getIBLRadiance(geometryViewDir, geometryNormal, material.roughness);
      float pl = dot(uPA+uPC, vec3(.35,.45,.2)); radiance += envR*clamp(pl*.8,0.,1.7);
      float gz = dot(geometryNormal,geometryViewDir); gz = 1.03-sqrt(gz*gz+.045); float fr = pow(max(0.,gz),3.); radiance += (uPA*.5+uPC*.6)*fr*uRim*.55; irradiance += (uPA*.9+uPC*.7)*max(0.,gz)*max(0.,gz)*mk.b*(1.-bl)*1.1;`)
      .replace('#include <opaque_fragment>', `outgoingLight = mix(outgoingLight, vec3(1.,.12,.08)*(.35+fr*1.6), uXray); if (uSon > 0.) { float e = pow(1.-saturate(dot(geometryNormal,geometryViewDir)),1.6), rg = smoothstep(.86,1.,sin(vOb.y*70.+vOb.x*9.-uTi*5.)), pg = pow(fract(uTi*.55-length(vViewPosition)*.12),6.); outgoingLight = mix(outgoingLight, mix(vec3(.004,.03,.2),vec3(.08,.45,1.5),e)+vec3(.02,.2,.55)*rg+vec3(.05,.35,.9)*pg*(.3+e), uSon); }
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
export function mirror(n, to) { // left arm from the right one
  const d = defs[n], g = d.geo.clone(), P = g.attributes.position, N = g.attributes.normal, I = g.index.array.slice(); for (let i = 0; i < P.count; i++) { P.setX(i, -P.getX(i)); N.setX(i, -N.getX(i)); } for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; }
  g.setIndex(new THREE.BufferAttribute(I, 1)); defs[to] = { ...d, name: to, geo: g, bones: d.bones.map(([a, p, q]) => [a, [-p[0], p[1], p[2]], q]) };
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

/* sweep a hand or head sphere; on contact stop there, then let `slip` of the leftover travel slide along the surface.
   Behaves like IterativeCollisionSphereCast in Another Axiom's GorillaLocomotion (MIT, see CREDITS.md). */
export function sweep(z, from, r, mv, slip, out, nrm) {
  const l = mv.length(), n = Math.min(48, Math.max(1, Math.ceil(l / (r * .5)))), s = V3().copy(mv).divideScalar(n); out.copy(from);
  for (let i = 0; i < n; i++) { const p0 = _sw.copy(out); out.add(s); if (pushOut(z, out, r, nrm)) { if (out.distanceTo(p0) > r * 1.5) out.copy(p0); const rest = V3().copy(from).add(mv).sub(out); rest.addScaledVector(nrm, -rest.dot(nrm)).multiplyScalar(slip); if (rest.lengthSq() > 1e-8) { const n2 = V3(); const k = Math.min(24, Math.ceil(rest.length() / (r * .5))); rest.divideScalar(k); for (let q = 0; q < k; q++) { out.add(rest); pushOut(z, out, r, n2); } } return true; } }
  return false;
}
const _sw = V3();

/* ---------- navigation ---------- */
const CS = .5;
function buildNav(z) {
  const R = { facility: 38, arena: 25, hub: 30, table: 8 }[z.name], W = Math.round(R * 2 / CS), G = new Uint8Array(W * W), p = V3(), dn = V3(0, -1, 0);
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

/* ---------- gore ---------- */
function splatTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d');
  for (let q = 0; q < 4; q++) {
    x.save(); x.beginPath(); x.rect(q % 2 * 512, (q >> 1) * 512, 512, 512); x.clip(); x.translate(q % 2 * 512 + 256, (q >> 1) * 512 + 256);
    const blob = (a, b, r, n = 14) => { x.beginPath(); const o = []; for (let i = 0; i < n; i++) o.push(r * rand(.72, 1.2)); for (let i = 0; i <= n; i++) { const t0 = i / n * 6.283, t1 = (i + 1) / n * 6.283, r0 = o[i % n], r1 = o[(i + 1) % n], X = a + Math.cos(t0) * r0, Y = b + Math.sin(t0) * r0, X1 = a + Math.cos(t1) * r1, Y1 = b + Math.sin(t1) * r1; i ? x.quadraticCurveTo(X, Y, (X + X1) / 2, (Y + Y1) / 2) : x.moveTo((X + X1) / 2, (Y + Y1) / 2); } x.fill(); };
    x.fillStyle = 'rgba(128,5,8,.96)'; blob(0, 0, rand(75, 110)); for (let i = 0; i < 26; i++) { const a = rand(6.283), d = rand(60, 235), r = rand(3, 26) * (1 - d / 300); x.save(); x.rotate(a); x.fillStyle = 'rgba(134,6,9,.96)'; blob(d, 0, Math.max(2, r), 8); if (i % 2) { x.beginPath(); x.moveTo(40, -r * .7); x.quadraticCurveTo(d * .6, 0, d, 0); x.quadraticCurveTo(d * .6, 2, 40, r * .7); x.fill(); } x.restore(); }
    x.fillStyle = 'rgba(70,1,3,.5)'; blob(6, 8, 58); x.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export class Gore {
  constructor(scene) {
    this.scene = scene; this.level = 1; this.N = 420; this.D = 260; this.di = 0; this.pi = 0;
    this.drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 5), new THREE.MeshStandardMaterial({ color: 0x5a0206, roughness: .12, envMap: look.env, envMapIntensity: .8, emissive: 0x240003 }), this.N); this.drops.frustumCulled = false; this.p = Array.from({ length: this.N }, () => ({ p: V3(), v: V3(), l: 0, s: 0 }));
    const g = new THREE.PlaneGeometry(1, 1); this.uvo = new THREE.InstancedBufferAttribute(new Float32Array(this.D * 2), 2); g.setAttribute('uvo', this.uvo);
    const m = new THREE.MeshStandardMaterial({ map: splatTexture(), transparent: true, depthWrite: false, roughness: .55, envMap: look.env, envMapIntensity: .04, emissive: 0x2a0002, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uvo;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = uv*.5+uvo;'); };
    this.dec = new THREE.InstancedMesh(g, m, this.D); this.dec.frustumCulled = false; this.dec.renderOrder = 1; this.dd = Array.from({ length: this.D }, () => ({ s: 0, t: 0 }));
    const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < this.N; i++) this.drops.setMatrixAt(i, z); for (let i = 0; i < this.D; i++) this.dec.setMatrixAt(i, z); scene.add(this.drops, this.dec); this.gibs = []; this.pieces = [];
    const pt = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); for (let i = 0; i < 26; i++) { const a = rand(6.28), d = rand(34), r = rand(10, 30), X = 64 + Math.cos(a) * d, Y = 64 + Math.sin(a) * d, g = x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, 'rgba(120,6,8,.22)'); g.addColorStop(1, 'rgba(90,2,4,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    this.fog = Array.from({ length: 14 }, () => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: pt, transparent: true, depthWrite: false, color: 0xaa8888 })); m.visible = false; scene.add(m); return { s: m, t: 0, l: 1, v: V3() }; });
  }
  init() { // 0 chunk 1 ribs 2 gut 3 meat 4 neck stump 5 skull shell 6 eye | 7 head 8 left arm 9 right arm 10 lower torso
    const g = defs.gibs, a = defs.ape; for (let k = 0; k < 7; k++) this.pieces.push([subGeo(g, (b, x) => Math.abs(x - k * .6) < .3, [k * .6, 0, 0]), g, [1.3, 1.3, 1.3, 1.3, 1.35, 1.35, 1.35][k], k === 6 ? .035 : .07]);
    this.pieces.push([subGeo(a, b => b === 'head' || b === 'jaw', [0, .605, 0]), a, 1.35, .15], [subGeo(a, b => /larmL|handL/.test(b), [.5, .385, 0]), a, 1.35, .06], [subGeo(a, b => /larmR|handR/.test(b), [-.5, .385, 0]), a, 1.35, .06], [subGeo(a, b => b === 'root', [0, .2, 0]), a, 1.35, .14], [subGeo(a, b => b === 'handL', [.68, .385, 0]), a, 1.35, .06], [subGeo(a, b => b === 'handR', [-.68, .385, 0]), a, 1.35, .06]);
  }
  piece(k, col, z, p, s = 1) { const [g, d, sc, r] = this.pieces[k], m = new THREE.Mesh(g, charMat(d)); m.scale.setScalar(sc * s); m.position.copy(p); const u = m.material.userData.u; if (col) u.uTint.value.copy(col); if (k > 6) { u.uBlood.value = .55; } const pr = [new THREE.Color(), new THREE.Color(), V3(0, 1, 0)]; probe(z, p, pr); u.uPA.value.copy(pr[0]); u.uPC.value.copy(pr[1]); u.uPD.value.copy(pr[2]); m.userData.r = r; return m; }
  toss(k, col, z, p, v, s = 1) { const m = this.piece(k, col, z, p, s); this.scene.add(m); this.gibs.push({ m, r: m.userData.r * s, v, w: V3(rand(-9, 9), rand(-9, 9), rand(-9, 9)), t: 0, d: .1 }); while (this.gibs.length > 70) this.drop(0); }
  splash(z, p, dirs, far = 3.4, a = 1.4, b = 2.4) { for (const d of dirs) { const h = ray(z, p, d.normalize(), far); if (h) { const n = h.face.normal.clone(); if (n.dot(d) > 0) n.negate(); this.decal(h.point, n, rand(a, b)); } } }
  headshot(z, p, col, dir) { // out through the back: the face stays on
    if (!this.level) return; const D = dir.clone().normalize(); this.spray(p, 100, 6, D); this.spray(p, 80, 5, D.clone().negate().multiplyScalar(.6)); this.spray(p, 70, 5, V3(0, 1, 0));
    for (const [k, n] of [[5, 4], [3, 9], [2, 2], [0, 3]]) for (let i = 0; i < n * (this.level > 1 ? 2 : 1); i++) this.toss(k, col, z, V3(rand(-.08, .08), rand(-.05, .1), rand(-.08, .08)).add(p), V3(rand(-1, 1), rand(.2, 1.6), rand(-1, 1)).multiplyScalar(rand(1, 2.6)).addScaledVector(D, rand(.8, 4.5)), k === 0 ? .6 : rand(.6, 1));
    const f = []; for (let i = 0; i < 9; i++) f.push(D.clone().add(V3(rand(-.45, .45), rand(-.6, .35), rand(-.45, .45)))); this.splash(z, p, [...f, V3(0, -1, 0), V3(.4, -1, .2), V3(-.3, -1, -.3), ...[.5, .9, 1.4, 2].flatMap(q => [-.4, .1, .5].map(w => D.clone().multiplyScalar(-q).add(V3(D.z * w, -.55, -D.x * w))))], 5, .7, 2.4); this.mist(p, D); snd.head(p);
  }
  mist(p, d = V3()) { for (let i = 0; i < 5; i++) { const m = this.fog.find(f => f.t <= 0); if (!m) return; m.t = m.l = rand(.5, 1.1); m.v.copy(d).multiplyScalar(rand(.5, 2.4)).add(V3(rand(-.5, .5), rand(0, .8), rand(-.5, .5))); m.s.position.copy(p); m.s.visible = true; m.s.material.rotation = rand(6); } }
  spray(p, n = 20, sp = 4, dir) { n = Math.round(n * this.level); for (let i = 0; i < n; i++) { const d = this.p[this.pi = (this.pi + 1) % this.N]; d.p.copy(p); d.v.set(rand(-1, 1), rand(-.2, 1.2), rand(-1, 1)).normalize().multiplyScalar(rand(.3, 1) * sp); if (dir) d.v.addScaledVector(dir, sp * rand(.4, 1)); d.l = 2.5; d.s = rand(.01, .042); } }
  decal(p, n, s = .5) { const B = 90, i = s > .65 ? this.bi = ((this.bi ?? 0) + 1) % B : B + (this.di = (this.di + 1) % (this.D - B)), q = pick([0, 1, 2, 3]); this.uvo.setXY(i, q % 2 * .5, (q >> 1) * .5); this.uvo.needsUpdate = true; const o = new THREE.Object3D(); o.position.copy(p).addScaledVector(n, .012 + (i % 9) * .0012); o.lookAt(_t.copy(o.position).add(n)); o.rotateZ(rand(6.28)); o.updateMatrix(); this.dd[i] = { s, t: 0, m: o.matrix.clone() }; }
  burst(z, p, col, big = 1, how = '') { // a full body coming apart
    if (!this.level) return; this.spray(p, 90 * big, 6); this.mist(p); const all = big >= 1 ? [...(how === 'headless' ? [] : [7]), ...(how === 'rip' ? [8] : [8, 9]), 10, 0, 0, 1, 1, 2, 2, 3, 3, 3, 6] : [0, 3, 3], list = this.level > 1 ? [...all, 0, 1, 2, 3, 2, 1, 0, 3, 5] : all;
    for (const k of list) this.toss(k, col, z, V3(rand(-.15, .15), rand(-.2, .2), rand(-.15, .15)).add(p), V3(rand(-1, 1), rand(.4, 1.5), rand(-1, 1)).multiplyScalar(rand(1.5, 4.2)), k < 4 ? rand(.8, 1.35) : 1);
    this.splash(z, p, [V3(0, -1, 0), V3(1, -.1, 0), V3(-1, 0, .2), V3(0, .1, 1), V3(.3, 0, -1), V3(.6, -.8, .5), V3(-.5, -.8, -.6), V3(.2, 1, .1)]); snd.gore(p);
  }
  drop(i) { const g = this.gibs[i]; this.scene.remove(g.m); g.m.material.dispose(); this.gibs.splice(i, 1); }
  clear() { while (this.gibs.length) this.drop(0); for (const d of this.dd) d.s = 0; for (const p of this.p) p.l = 0; for (const f of this.fog) { f.t = 0; f.s.visible = false; } this.dirty = true; }
  update(dt, z) {
    const o = _o, dn = V3(); for (const f of this.fog) if (f.t > 0) { f.t -= dt; f.v.multiplyScalar(Math.exp(-3 * dt)); f.s.position.addScaledVector(f.v, dt); const k = f.t / f.l; f.s.scale.setScalar(.35 + (1 - k) * 1.1); f.s.material.opacity = k * .75; if (f.t <= 0) f.s.visible = false; }
    for (let i = 0; i < this.N; i++) { const d = this.p[i]; if (d.l <= 0) { if (d.l > -1) { this.drops.setMatrixAt(i, o.makeScale(0, 0, 0)); d.l = -1; } continue; } d.l -= dt; d.v.y -= 9.8 * dt; const sp = d.v.length(); dn.copy(d.v).divideScalar(sp || 1); if (i % 2 === (this.f & 1) || sp > 5) { const h = ray(z, d.p, dn, sp * dt * 2 + .02); if (h) { const n = h.face.normal; if (n.dot(dn) > 0) n.negate(); if (Math.random() < .45) this.decal(h.point, n, rand(.18, .6)); d.l = 0; continue; } } d.p.addScaledVector(d.v, dt); _q1.setFromUnitVectors(_t.set(0, 0, 1), dn); o.compose(d.p, _q1, _s.set(d.s, d.s, d.s * (1 + sp * .35))); this.drops.setMatrixAt(i, o); }
    this.f = (this.f | 0) + 1; this.drops.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.D; i++) { const d = this.dd[i]; if (!d.m) continue; if (d.t < 1 || this.dirty) { d.t = Math.min(1, d.t + dt * 2.2); const k = d.s * (.35 + .65 * Math.sqrt(d.t)); o.copy(d.m).scale(_s.set(k, k, k)); this.dec.setMatrixAt(i, o); this.dec.instanceMatrix.needsUpdate = true; } } this.dirty = false;
    for (let i = this.gibs.length - 1; i >= 0; i--) { const g = this.gibs[i]; g.t += dt; if (g.t > 45) { this.drop(i); continue; } if (g.sl) continue; g.v.y -= 9.8 * dt; const n = V3(); if (moveSphere(z, g.m.position, dn.copy(g.v).multiplyScalar(dt), g.r, n)) { const vn = g.v.dot(n); if (vn < 0) { if (vn < -1.2) { snd.splat(g.m.position, .35); this.decal(_t.copy(g.m.position).addScaledVector(n, -g.r).clone(), n, rand(.25, .55)); } g.v.addScaledVector(n, -vn * 1.28); } g.v.multiplyScalar(1 - 3.5 * dt); g.w.multiplyScalar(1 - 4 * dt); if (g.v.lengthSq() < .06 && g.t > 1) g.sl = 1; } g.m.rotation.x += g.w.x * dt; g.m.rotation.y += g.w.y * dt; g.m.rotation.z += g.w.z * dt; if ((g.d -= dt) < 0 && g.t < 1.2) { g.d = .05; this.spray(g.m.position, 1, .6); } }
  }
}
const _o = new THREE.Matrix4();
