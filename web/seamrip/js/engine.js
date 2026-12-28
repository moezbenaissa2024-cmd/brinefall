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
  return new Promise((ok, no) => texL.load(FILE(`assets/${n}.webp`), t => {
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = maxAniso.v; load.done++; load.cb(); ok(t);
  }, undefined, () => no(new Error('missing texture ' + n))));
}
async function mesh(n) {
  const r = await fetch(FILE(`assets/${n}.json`)); if (!r.ok) throw new Error('missing model ' + n);
  const j = await r.json(), s = atob(j.b64), u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  j.buf = u.buffer; delete j.b64; load.done++; load.cb(); return j;
}
const slicer = buf => { let o = 0; return (T, n) => { const b = n * T.BYTES_PER_ELEMENT, a = new T(buf.slice(o, o + b)); o += b; return a; }; };

/* ---------- shared look ---------- */
export const clock = { value: 0 };
export const look = { fire: { value: 1 }, pow: 1, tint: new THREE.Color(1, 1, 1), env: null };
export const worldMats = [];
const SCALE = { floor: .5, conc: .25, wall: .3, ceil: .42, brick: .55, metal: .6, wood: .42, felt: .6, snow: .5, dirt: .42, bark: .55 };
export const T = {};
export async function loadTextures() {
  await Promise.all(Object.keys(SCALE).map(async n => {
    const [c, m] = await Promise.all([tex(`t_${n}_c`, true, true), tex(`t_${n}_n`, false, true)]);
    for (const t of [c, m]) t.repeat.setScalar(SCALE[n]); T[n] = { c, m };
  }));
}
export function makeEnv(renderer) {
  const s = new THREE.Scene(), p = new THREE.PMREMGenerator(renderer);
  s.background = new THREE.Color(0x0a1012);
  const b = (x, y, z, w, h, c, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(w, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) })); m.scale.y = h; m.position.set(x, y, z); s.add(m); };
  b(0, 6, 0, 1.2, .3, 0xeaf6ff, 16); b(5, 4, -4, 1, .4, 0xff5038, 9); b(-6, 2, 3, 1.4, 1, 0x86c4ff, 9); b(4, 3, 6, .8, .4, 0xffe0b0, 9); b(-3, 5, -6, .7, .4, 0x60ffa0, 6); b(0, -7, 0, 5, .3, 0x1a2624, 1);
  look.env = p.fromScene(s, .03).texture;
}
// The world uses cheap baked light on plain Lambert materials, so a headset can hold its full frame rate.
const PAINT = { wains: 0x9aa4aa, red: 0xa8322c, green: 0x3f8060, beige: 0xcdbf9d, card: 0xb98a58, cloth: 0x8a8398, yarn: 0xb82a32, dark: 0x6a6c72 };
const EMI = { eWhite: 0xe4f4ff, eWarm: 0xffc070, eRed: 0xff2e55, eGreen: 0x2dffa0, eBlue: 0x70a8ff };
const BAKE = 5 * Math.PI;
// Age on every wall and floor: R stains, G cracks, B grit, A water running down. One small tiling texture made at start-up
const WORN = new Set(['yarn', 'conc', 'wall', 'wains', 'red', 'green', 'beige', 'brick', 'ceil', 'floor']); let wear;
function wearTex() {
  if (wear) return wear; const N = 512, d = new Uint8Array(N * N * 4), H = (x, y, s) => { const q = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return q - Math.floor(q); }, m = (a, n) => ((a % n) + n) % n;
  const vn = (x, y, n, s) => { const X = x * n, Y = y * n, i = Math.floor(X), j = Math.floor(Y); let f = X - i, g = Y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const h = (a, b) => H(m(a, n), m(b, n), s), a = h(i, j), b = h(i + 1, j), c = h(i, j + 1), e = h(i + 1, j + 1); return a + (b - a) * f + (c - a) * g + (a - b - c + e) * f * g; };
  const fb = (x, y, n, o, s) => { let v = 0, a = .5, t = 0; for (let k = 0; k < o; k++) { v += a * vn(x, y, n << k, s + k); t += a; a *= .5; } return v / t; }, C = 7, S = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, k = (y * N + x) * 4, st = fb(u, v, 4, 5, 1), wx = u + (fb(u, v, 6, 4, 11) - .5) * .13, wy = v + (fb(u, v, 6, 4, 23) - .5) * .13, X = wx * C, Y = wy * C, i = Math.floor(X), j = Math.floor(Y); let f1 = 9, f2 = 9;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const p = i + a, q = j + b, dx = p + H(m(p, C), m(q, C), 5) - X, dy = q + H(m(p, C), m(q, C), 6) - Y, r = Math.sqrt(dx * dx + dy * dy); if (r < f1) { f2 = f1; f1 = r; } else if (r < f2) f2 = r; }
    const wide = .012 + .03 * vn(u, v, 9, 31), crack = (1 - S(wide * .4, wide, f2 - f1)) * S(.54, .66, fb(u, v, 3, 3, 41)), col = vn(u, .5, 64, 51) * .6 + vn(u, .5, 160, 52) * .4, drip = S(.62, .8, col) * S(.3, .75, vn(u, v, 5, 53)) * (.6 + .4 * vn(u, v, 40, 54));
    d[k] = st * 255; d[k + 1] = crack * 255; d[k + 2] = (vn(u, v, 128, 61) * .55 + vn(u, v, 64, 62) * .45) * 255; d[k + 3] = drip * 255;
  }
  wear = new THREE.DataTexture(d, N, N); wear.wrapS = wear.wrapT = THREE.RepeatWrapping; wear.minFilter = THREE.LinearMipmapLinearFilter; wear.magFilter = THREE.LinearFilter; wear.generateMipmaps = true; wear.anisotropy = 4; wear.needsUpdate = true; return wear;
}
// swept and freshly painted: the chips, pits and streaks in the texture are blurred away, floor joints stay
const tidy = n => `vec3 tidy = vec3(1.); { vec3 t0 = max(texture2D(map, vMapUv).rgb, vec3(.02)), t1 = texture2D(map, vMapUv, 9.).rgb; tidy = mix(t0, t1, ${n === 'floor' || n === 'ceil' ? '.35' : n === 'conc' ? '.86' : '.94'}) / t0; }`;
const tiles = (col, more) => `{ vec3 nn = normalize(cross(dFdx(vW), dFdy(vW))); float up = step(abs(nn.y), .4), u = abs(nn.x) > abs(nn.z) ? vW.z : vW.x; // square wall tiles on the pillars and the lower walls
      ${more}
      vec2 g = vec2(u, vW.y) / .19, c = abs(fract(g) - .5), w = fwidth(g); float line = max(smoothstep(.47 - w.x, .47 + w.x, c.x), smoothstep(.47 - w.y, .47 + w.y, c.y)) * (1. - smoothstep(.25, .8, max(w.x, w.y))), id = fract(sin(dot(floor(g), vec2(12.99, 78.23))) * 43758.5), a = texture2D(uWear, vec2(u, vW.y) * .3).r;
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(${col}) * (.9 + .12 * id) * (.78 + .34 * a), vec3(.085, .088, .095), line * .85), up); }`;
// what the mall is made of. PLANK: long tan floor tiles laid like bricks. SNOW: trodden snow over them in torn patches, muddy at the edge. SHEET: white corrugated steel between rusty red posts
const PLANK = `{ vec2 P = q.yx / vec2(1.3, .62); P.x += .5 * mod(floor(P.y), 2.); vec2 c = abs(fract(P) - .5), w = fwidth(P); float ln = max(smoothstep(.489 - w.x, .489 + w.x, c.x), smoothstep(.478 - w.y, .478 + w.y, c.y)) * (1. - smoothstep(.3, .9, max(w.x, w.y))), id = fract(sin(dot(floor(P), vec2(12.99, 78.23))) * 43758.5);
      vec3 t = vec3(.335, .298, .248) * (.80 + .16 * id) * (.70 + .42 * b) * (.88 + .24 * f); t = mix(t, vec3(.12, .115, .105), ln * .85); diffuseColor.rgb = mix(diffuseColor.rgb, t, hall); }`;
const SNOWY = `diffuseColor.rgb *= 1. - .38 * (smoothstep(-.075, -.012, s_) - smoothstep(-.012, .004, s_)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.47, .50, .555) * (.80 + f * .28), smoothstep(-.006, .022, s_) * (.72 + .26 * b));`;
const SHEET = `float w = fract(u / .2), r = smoothstep(.0, .16, w) - smoothstep(.5, .66, w), post = 1. - smoothstep(.026, .032, abs(fract(u / 3.1 + .5) - .5)); vec3 sheet = vec3(.80, .83, .87) * (.58 + .42 * r) * (.86 + .2 * a) * (1. - .28 * smoothstep(.62, .8, texture2D(uWear, vec2(u * .8, vW.y * .07)).a)); sheet = mix(sheet, vec3(.17, .045, .04) * (.8 + .4 * f), post);`;
const PLASTER = `float pit = smoothstep(.565, .66, b * .55 + f * .45) * smoothstep(.36, .6, a); diffuseColor.rgb = diffuseColor.rgb * (.84 + .22 * a) * (.92 + .16 * f) * vec3(1., .985, .955) * (1. - .46 * pit);`;
function scrub(s, n) {
  const fl = n === 'floor', mb = n === 'yarn', tl = n === 'wains' || n === 'conc', wl = n === 'wall' || n === 'ceil'; if (fl || tl || wl || mb) { s.uniforms.uWear = { value: wearTex() }; s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;'); }
  const WP = `vec3 q = normalize(cross(dFdx(vW), dFdy(vW))); float u = abs(q.x) > abs(q.z) ? vW.z : vW.x; vec2 p = abs(q.y) > .7 ? vW.xz : vec2(u, vW.y); float a = texture2D(uWear, p * .16).r, b = texture2D(uWear, p * .61 + .3).r, f = texture2D(uWear, p * 2.1).b;`;
  s.fragmentShader = (fl || tl || wl || mb ? 'uniform sampler2D uWear; varying vec3 vW;\n' : '') + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n { ${tidy(n)} diffuseColor.rgb *= tidy; }
    ${fl ? `{ vec2 q = vW.xz; float r = length((q - vec2(0., -6.6)) * vec2(1., 1.1)), a = texture2D(uWear, q * .11 + .4).r, b = texture2D(uWear, q * .47).r, f = texture2D(uWear, q * 2.3).b, n = a * .55 + b * .33 + f * .07;
      float hall = step(abs(vW.x), 11.02) * step(vW.y, .05), under = step(6.6, abs(vW.x)); // the start room keeps its clean square tiles
      ${PLANK} float s_ = mix(-1., max(n - .475 - .05 * under, n + .30 * (1. - r / 4.2) - .5), hall); float cos_ = step(11.05, vW.x); s_ = mix(s_, n - .405, cos_); ${SNOWY}
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.36, .355, .345) * (.9 + .2 * b), vec3(.70, .715, .735) * (.84 + .22 * f) * (.86 + .18 * b), smoothstep(-.004, .016, s_)) * mix(1., .74, (1. - smoothstep(.0, .012, abs(s_ + .004))) * .7), cos_ * .92);
      float in_ = step(vW.x, -11.02), sm = smoothstep(.56, .68, texture2D(uWear, vec2(q.x * .5 + q.y * .3, q.y * 1.1 - q.x * .2)).r) * smoothstep(.42, .6, a), sn = smoothstep(.30, .46, a * .7 + b * .3); // a thin flat layer of snow, trodden to grey streaks; the joints of the tiles still show
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, vec3(.635, .63, .625) * (.92 + .13 * b), .62 * sn) * (1. - .2 * sm), in_); }` : ''}
    ${mb ? `{ ${WP} float v = 1. - smoothstep(0., .035, abs(texture2D(uWear, p * .5 + b * .06).r - .5)); diffuseColor.rgb *= (.78 + .4 * b) * mix(vec3(1.), vec3(.50, .42, .34), v * .7); }` : ''}
    ${wl ? `{ float desk_ = step(11.05, abs(vW.x)) * step(vW.y, 3.55); // the start room: mid grey plaster and a grey grid overhead
      ${n === 'ceil' ? 'diffuseColor.rgb *= mix(vec3(.60, .59, .575), vec3(.5, .497, .485) * mix(.80, .62, step(0., vW.x)), desk_);' : `${WP} float cr_ = texture2D(uWear, p * .33 + .2).g * smoothstep(.40, .62, b * .5 + a * .5); vec3 clean = diffuseColor.rgb * (.86 + .2 * a) * (.93 + .14 * f) * vec3(.63, .62, .60) * (1. - .34 * cr_); ${PLASTER} diffuseColor.rgb = mix(diffuseColor.rgb * vec3(.60, .59, .57), clean, desk_); }
      ${tiles('.25, .242, .225', 'up *= step(3.42, vW.y) * step(vW.y, 4.56) * step(abs(vW.x), 11.05) * step(vW.z, 12.65) * step(-19.05, vW.z);')} {`} }` : ''}
    ${tl ? (n === 'conc' ? `{ ${WP} ${PLASTER} float mk_ = smoothstep(.50, .62, b * .6 + f * .4) * smoothstep(.3, .7, texture2D(uWear, p * 1.7).r); diffuseColor.rgb *= vec3(.66, .625, .57) * (1. - .42 * mk_); diffuseColor.rgb *= mix(vec3(1.), vec3(.95, .97, .82), step(-10.99, vW.x) * step(vW.x, -10.45) * step(vW.y, .79) * step(abs(vW.z - .45), 2.6)); float hall = step(.7, q.y) * step(3.36, vW.y) * step(vW.y, 3.44) * step(vW.z, 12.62); if (hall > .5) { vec2 q = vW.xz; a = texture2D(uWear, q * .11 + .4).r; b = texture2D(uWear, q * .47).r; f = texture2D(uWear, q * 2.3).b; ${PLANK} float s_ = a * .55 + b * .33 + f * .07 - .55; ${SNOWY} } }` : '') + tiles(n === 'conc' ? '.235, .222, .20' : '.25, .242, .225', n === 'conc' ? `float st = step(abs(vW.x), 6.72) * step(vW.z, -11.6) + step(10.9, abs(vW.x)) + step(6.5, abs(vW.x)) * step(abs(vW.x), 14.4); up *= step(.27, vW.y) * step(vW.y, 1.2) * (1. - min(st, 1.));` : 'up *= 1. - step(10.9, abs(vW.x)) * step(-2.7, vW.z) * step(vW.z, 11.4) * step(vW.y, 3.4);') : ''}`);
}
function age(s, n, den) { // den: everything past the openings is filthy except the room with the giant tree
  const paint = ['wall', 'wains', 'red', 'green', 'beige'].includes(n), thing = ['red', 'green', 'beige'].includes(n), k = n === 'ceil' ? .5 : 1, F = x => x.toFixed(3); s.uniforms.uWear = { value: wearTex() };
  s.vertexShader = 'varying vec3 vW, vWn;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz; vWn = normal;');
  s.fragmentShader = 'uniform sampler2D uWear; varying vec3 vW, vWn; float gWet = 0.;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    ${den ? 'float tr = step(abs(vW.x), 10.62) * step(-50.62, vW.z) * step(vW.z, -29.38);' : ''} float dirt = ${den ? '(1. - tr) * .38' : '1.'}; ${tidy(n)} vec3 clean = diffuseColor.rgb * tidy;
    { vec3 an = abs(vWn); bool up = an.y > .6; vec2 q = up ? vW.xz : an.x > an.z ? vW.zy : vW.xy; vec4 a = texture2D(uWear, q * .145), b = texture2D(uWear, q.yx * .53 + .37), c = texture2D(uWear, q * .29 + .21), f = texture2D(uWear, q * 1.9);
      float big = smoothstep(.42, .74, a.r), grit = (f.b - .5) * .2 + (b.r - .5) * .34 + (f.r - .5) * .16, dr = up ? 0. : a.a * smoothstep(.35, .62, c.r);
      ${paint ? `float w0 = c.r * .55 + b.r * .33 + f.r * .12, pl = smoothstep(.6, .612, w0), rim = smoothstep(.585, .6, w0) - pl; if (!up) diffuseColor.rgb = mix(diffuseColor.rgb, ${thing ? 'vec3(.2, .1, .06)' : 'vec3(.3, .29, .275)'} * (.7 + f.b * .6), pl * .85) + rim * .06;` : ''}
      diffuseColor.rgb *= 1. + grit * ${F(k)}; diffuseColor.rgb *= mix(vec3(1.), up ? vec3(.6, .57, .53) : vec3(.68, .64, .57), big * ${F(.8 * k)}); diffuseColor.rgb *= mix(vec3(1.), vec3(.5, .43, .34), dr * .75);
      ${thing ? '' : `float cr = c.g * smoothstep(.5, .66, a.b * .3 + a.r * .7); diffuseColor.rgb *= 1. - cr * ${F(.7 * k)};`}
      if (up) { float sc = smoothstep(.6, .75, texture2D(uWear, vec2(q.x * .9 + q.y * .35, q.y * .06)).a); diffuseColor.rgb *= 1. + sc * .2; gWet = ${n === 'floor' || n === 'conc' ? '.25 + .75 * smoothstep(.44, .6, a.r * .8 + b.r * .2)' : '0.'} * step(0., vWn.y); diffuseColor.rgb *= 1. - .22 * gWet; } diffuseColor.rgb = mix(clean, diffuseColor.rgb, dirt); gWet *= dirt;
      ${den ? `{ float u = an.x > an.z ? vW.z : vW.x, a = texture2D(uWear, q * .16).r, b = texture2D(uWear, q * .61 + .3).r, f = texture2D(uWear, q * 2.1).b;
        ${n === 'wall' ? `vec3 k_ = diffuseColor.rgb; ${SHEET} ${PLASTER} diffuseColor.rgb = mix(diffuseColor.rgb, sheet, tr);` : n === 'ceil' ? `u = vW.x; ${SHEET} diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.44, .55, .62) * (.5 + .5 * r), tr);` : n === 'conc' ? `${PLASTER} diffuseColor.rgb *= mix(vec3(1.), vec3(.50, .52, .56), tr * step(vW.y, 6.8));` : n === 'floor' ? `float hall = 1., n = a * .55 + b * .33 + f * .12; ${PLANK} float s_ = max(n - .60, mix(-1., n - .36, tr)); ${SNOWY}` : ''} }` : ''} }${den && n === 'wains' ? tiles('.50, .51, .52', '') : ''}`)
    .replace('#include <opaque_fragment>', `{ vec3 V = normalize(vViewPosition); float fr = pow(1. - clamp(dot(normalize(vNormal), V), 0., 1.), 3.); // damp floors throw the room's light back at you
      #ifdef USE_LIGHTMAP
      outgoingLight += texture2D(lightMap, vLightMapUv).rgb * lightMapIntensity * gWet * (.03 + .34 * fr) * (.75 + .5 * texture2D(uWear, vW.xz * 1.3).b);
      #endif
    }
    #include <opaque_fragment>`);
}
// the sandbox warehouse: everything is painted from where it is, so no two sheets look alike
function yardy(s, n) {
  s.uniforms.uWear = { value: wearTex() }; s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;');
  const RIB = (w, c, d) => `float x_ = u / ${w}, far_ = smoothstep(.25, .8, fwidth(x_)), r_ = mix(.5 + .5 * cos(fract(x_) * 6.2832), .5, far_); col = vec3(${c}) * (${d} + (1. - ${d}) * r_);`;
  const RUST = `float dr_ = texture2D(uWear, vec2(u * .55, p.y * .09)).a, sm_ = 1. - smoothstep(.0, .035, abs(fract(p.y / 2.3 + .13) - .5) * 2.3); col *= (.72 + .5 * a) * (.9 + .2 * f); col = mix(col, vec3(.16, .075, .035), clamp(dr_ * .55 + sm_ * .5, 0., .75)); vec2 sc = vec2(fract(u / .4) - .5, fract(p.y / 1.15) - .5) * vec2(.4, 1.15); col = mix(col, vec3(.08, .05, .035), .8 * (1. - smoothstep(.011, .018, length(sc))));`;
  const K = {
    wall: `${RIB('.17', '.43, .345, .24', '.42')} ${RUST}`, red: `${RIB('.17', '.52, .078, .022', '.42')} ${RUST}`,
    ceil: `u = vW.z; ${RIB('.24', '.78, .82, .85', '.66')} col *= .86 + .28 * a; col = mix(col, vec3(.45, .43, .38), smoothstep(.55, .8, b) * .4);`,
    cloth: `float h_ = fract((p.x + p.y) / .46), w_ = fwidth((p.x + p.y) / .46); col = mix(vec3(.022, .02, .02), vec3(.66, .27, .012), smoothstep(.5 - w_, .5 + w_, h_)); col = mix(col, vec3(.2, .15, .1), smoothstep(.54, .68, b * .5 + f * .5) * .8);`,
    beige: `col = vec3(.62, .315, .022) * (.6 + .55 * a); col = mix(col, vec3(.07, .035, .015), smoothstep(.53, .6, b * .6 + f * .4) * .9);`,
    brick: `{ vec2 g = vec2(u / .27, p.y / .092); g.x += .5 * mod(floor(g.y), 2.); vec2 w = fwidth(g), c = abs(fract(g) - .5); float id = fract(sin(dot(floor(g), vec2(12.99, 78.23))) * 43758.5), id2 = fract(id * 57.3), ln = max(smoothstep(.462 - w.x, .462 + w.x, c.x), smoothstep(.41 - w.y, .41 + w.y, c.y)) * (1. - smoothstep(.35, 1., max(w.x, w.y))); col = mix(vec3(.40, .06, .022), vec3(.56, .125, .045), id) * (id2 > .86 ? .5 : 1.) * (.7 + .5 * f) * (.75 + .5 * a); col = mix(col, vec3(.085, .06, .05), ln * .9); }`,
    floor: `{ col = vec3(.60, .555, .465) * (.80 + .30 * a) * (.92 + .16 * f); float t_ = texture2D(uWear, p * .085 + .3).r; col = mix(col, vec3(.55, .37, .17), smoothstep(.50, .66, t_) * .6); col = mix(col, vec3(.74, .76, .78), smoothstep(.50, .66, b * .45 + a * .55) * .55); vec2 j_ = abs(fract(p / vec2(4.2, 3.6)) - .5) * vec2(4.2, 3.6); float wob = (b - .5) * .05, jl = 1. - smoothstep(.012, .03, min(abs(j_.x + wob), abs(j_.y + wob))); col = mix(col, vec3(.085, .07, .05), jl * smoothstep(.3, .5, f * .4 + b * .6) * .9); col *= 1. - .34 * texture2D(uWear, p * .13 + .2).g * smoothstep(.45, .6, a); }`,
    metal: up => `float l_ = 0.; if (up_) { vec2 g = p * 9.; float k_ = mod(floor(g.x) + floor(g.y), 2.); vec2 c = fract(g) - .5; c = k_ > .5 ? vec2(c.x + c.y, c.x - c.y) : vec2(c.x - c.y, c.x + c.y); l_ = (1. - smoothstep(.10, .2, abs(c.x))) * (1. - smoothstep(.42, .6, abs(c.y))) * (1. - smoothstep(.3, .9, fwidth(g.x) + fwidth(g.y))); } col = vec3(.12, .115, .11) * (.7 + .5 * a) * (1. + .9 * l_); col = mix(col, vec3(.14, .06, .03), smoothstep(.56, .7, b) * .6);`,
    dark: `col = vec3(.040, .031, .026) * (.7 + .7 * a); col = mix(col, vec3(.095, .042, .02), smoothstep(.56, .7, b) * .5);`,
    conc: `col = vec3(.40, .37, .32) * (.72 + .5 * a) * (.9 + .2 * f); col *= 1. - .4 * texture2D(uWear, p * .33).g;`, wains: `col *= .8;`, wood: `col = diffuseColor.rgb * vec3(1.5, 1.2, .9);` };
  const k = K[n]; if (!k) return; s.fragmentShader = 'uniform sampler2D uWear; varying vec3 vW;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    { vec3 q = normalize(cross(dFdx(vW), dFdy(vW))), col = diffuseColor.rgb; bool up_ = abs(q.y) > .7; float u = abs(q.x) > abs(q.z) ? vW.z : vW.x; vec2 p = up_ ? vW.xz : vec2(u, vW.y); float a = texture2D(uWear, p * .16).r, b = texture2D(uWear, p * .61 + .3).r, f = texture2D(uWear, p * 2.1).b; ${typeof k === 'function' ? k() : k} diffuseColor.rgb = col; }`);
}
function worldMat(n, lm, zone) {
  const old = WORN.has(n) && (zone === 'den' || zone === 'mill'), neat = WORN.has(n) && zone === 'lobby'; if (zone === 'den' && n === 'brick') n = 'wall'; // the safe lobby and the table stay clean
  if (EMI[n]) { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(EMI[n]).multiplyScalar(1.5) }); if (n === 'eRed' || n === 'eGreen') { m.toneMapped = false; m.color.set(n === 'eRed' ? 0xec1f49 : 0x22e08c); } m.userData.emi = m.color.clone(); worldMats.push(m); return m; }
  const t = T[n] || (n in PAINT ? T[n === 'cloth' || n === 'yarn' ? 'felt' : 'metal'] : T.conc), m = new THREE.MeshLambertMaterial({ map: t.c, normalMap: t.m, lightMap: lm, lightMapIntensity: BAKE });
  if (n in PAINT) m.color.set(PAINT[n]); if (n === 'cloth' || n === 'yarn') { m.color.multiplyScalar(3); } if (n === 'snow') m.color.setScalar(zone === 'lobby' ? .82 : 1.5); if (n === 'metal' && zone === 'lobby') m.color.set(.56, .545, .52); if (n === 'dark' && zone === 'lobby') m.color.multiplyScalar(.9); if (zone === 'lobby' && n === 'cloth') { m.map = T.metal.c; m.normalMap = T.metal.m; m.color.set(0xa3abb0); } if (zone === 'lobby' && n === 'yarn') { m.map = T.conc.c; m.normalMap = T.conc.m; m.color.set(0xffe9c4).multiplyScalar(1.25); }
  if (neat && n !== 'floor' && n !== 'ceil') m.normalScale.set(.2, .2);
  const yd = zone === 'yard'; if (yd) { m.color.setScalar(1); m.normalScale.set(.35, .35); }
  const pink = zone === 'lobby' || zone === 'den'; // the red lamps in here are pink ones
  m.onBeforeCompile = s => { s.uniforms.uFlat = flat; if (old) age(s, n, zone === 'den'); else if (neat) scrub(s, n); else if (yd) yardy(s, n); s.fragmentShader = 'uniform vec3 uFlat;\n' + s.fragmentShader; // let the baked light pick out the bumps too
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      ${pink ? 'irradiance.gb += max(irradiance.r - max(irradiance.g, irradiance.b), 0.) * vec2(.2, .4);' : ''} irradiance = irradiance * .62 + uFlat * 2.1; vec3 dN = normal - normalize(vNormal); irradiance *= clamp(1. + dot(dN, vec3(.55, .95, .25)) * .5, .6, 1.4);`);
  };
  if (zone === 'forest') { const snow = n === 'dirt'; if (snow) { m.map = T.snow.c; m.normalMap = T.snow.m; } const was = m.onBeforeCompile; m.onBeforeCompile = s => { was(s); s.uniforms.uFire = look.fire; s.vertexShader = 'varying vec3 vF;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvF = (modelMatrix * vec4(position, 1.)).xyz;'); // deep snow, bare earth showing through, and everything near the camp fire lit by it
    s.fragmentShader = 'varying vec3 vF; uniform float uFire;\n' + s.fragmentShader; if (snow) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { vec2 p = vF.xz; float q = texture2D(map, p * .021).g * .5 + texture2D(map, p * .061 + .4).g * .5, f = texture2D(map, p * .9).g; float b = .5 + .5 * sin(p.x * .37 + 1.7 * sin(p.y * .21)) * sin(p.y * .33 + 1.3 * sin(p.x * .27)); diffuseColor.rgb = mix(vec3(.46, .50, .58), vec3(.10, .12, .17), smoothstep(.52, .72, b + (f - .5) * .5 + (q - .5)) * smoothstep(5., 9., length(p))) * (.86 + .2 * f); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `{ vec3 l = vec3(0., .9, 0.) - vF; float d = length(l); vec3 N_ = normalize(cross(dFdx(vF), dFdy(vF))); float nl = clamp(dot(N_, l / d) * .75 + .25, 0., 1.); outgoingLight += diffuseColor.rgb * vec3(1., .62, .30) * uFire * nl * 2.3 / (1. + .22 * d * d); }\n#include <opaque_fragment>`); }; }
  const oak = zone === 'table' && n === 'wood'; if (oak) m.color.setRGB(2.5, 1.25, .75);
  m.customProgramCacheKey = () => old ? 'age' + zone + n : neat ? 'neat' + n : yd ? 'yard' + n : zone === 'forest' ? 'wood' + (n === 'dirt') : pink ? 'pink' : 'world'; worldMats.push(m); return m;
}
export function setPower(k) { look.pow = k; for (const m of worldMats) if (m.userData.emi) m.color.copy(m.userData.emi).multiplyScalar(k); else m.lightMapIntensity = BAKE * k; flat.value.copy(base).multiplyScalar(k); }
const base = new THREE.Color(.5, .5, .5); export function setFlat(r, g, b) { base.setRGB(r, g, b); flat.value.copy(base).multiplyScalar(look.pow); }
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
    const k = q.m + q.l; mats[k] ??= worldMat(q.m, q.l === 'a' ? a : p, n);
    // cut into 22 metre squares: whatever is behind you is not drawn
    const cells = new Map(); for (let i = 0; i < I.length; i += 3) { const c = Math.floor(f[I[i] * 3] / 22) + ',' + Math.floor(f[I[i] * 3 + 2] / 22); let a = cells.get(c); if (!a) cells.set(c, a = []); a.push(I[i], I[i + 1], I[i + 2]); }
    for (const a of cells.values()) {
      const S = new THREE.BufferGeometry(), box = new THREE.Box3(), v = V3(); for (const n of ['position', 'normal', 'uv', 'uv1']) S.setAttribute(n, G.attributes[n]);
      S.setIndex(new THREE.BufferAttribute(q.nv > 65535 ? new Uint32Array(a) : new Uint16Array(a), 1)); for (const i of a) box.expandByPoint(v.set(f[i * 3], f[i * 3 + 1], f[i * 3 + 2])); S.boundingBox = box; S.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const M = new THREE.Mesh(S, mats[k]); M.matrixAutoUpdate = false; g.add(M);
    }
    col.push([f, I]); tot += I.length;
  }
  // collision mesh = the visible surface, so hands touch exactly what you see
  const cp = new Float32Array(tot * 3); let o = 0;
  for (const [f, I] of col) for (let i = 0; i < I.length; i++) { cp[o++] = f[I[i] * 3]; cp[o++] = f[I[i] * 3 + 1]; cp[o++] = f[I[i] * 3 + 2]; }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(cp, 3));
  return { name: n, group: g, bvh: new MeshBVH(cg, { maxLeafSize: 8 }), solid: cp, extra: [], lamps: j.lamps, marks: j.marks };
}

// a second map joined on at p: its walls stop the player, its lamps light them, and it draws whenever the first one does
export function joinZone(z, d, p) {
  const a = new Float32Array(d.solid.length); for (let i = 0; i < a.length; i += 3) { a[i] = d.solid[i] + p.x; a[i + 1] = d.solid[i + 1] + p.y; a[i + 2] = d.solid[i + 2] + p.z; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); z.extra.push(g, ...d.extra.map(e => e.clone().translate(p.x, p.y, p.z))); z.lamps = z.lamps.concat(d.lamps.map(([x, y, q, ...c]) => [x + p.x, y + p.y, q + p.z, ...c])); d.group.position.copy(p); z.group.add(d.group);
}
export function finishZone(z) { // add the dressing's simple solids to the collision mesh, then work out where bots can walk
  const L = z.extra.map(g => { const q = g.index ? g.toNonIndexed() : g; return q.attributes.position.array; }), n = L.reduce((a, b) => a + b.length, z.solid.length), cp = new Float32Array(n); cp.set(z.solid); let o = z.solid.length; for (const l of L) { cp.set(l, o); o += l.length; }
  if (L.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(cp, 3)); z.bvh = new MeshBVH(g, { maxLeafSize: 8 }); } z.solid = z.extra = null; buildNav(z);
}

/* ---------- creatures ---------- */
export const flat = { value: new THREE.Color(.62, .64, .67) }; // even light everywhere, so no corner is ever black
export const probeUniforms = () => ({ uGhost: { value: 0 }, uTime: clock, uPA: { value: new THREE.Color(.1, .1, .1) }, uPC: { value: new THREE.Color(0, 0, 0) }, uPD: { value: V3(0, 1, 0) }, uTint: { value: new THREE.Color(1, 1, 1) }, uLook: { value: new THREE.Vector2() }, uGlow: { value: 1 }, uMark: { value: 0 }, uBlood: { value: 0 }, uSoak: { value: V3(0, 9, 0) }, uTalk: { value: new THREE.Vector2() }, uMood: { value: new THREE.Vector2() } });
const CHAR_HEAD = `#include <common>
  uniform sampler2D uMk; uniform vec3 uPA,uPC,uPD,uTint,uSoak; uniform vec2 uTalk,uMood,uLook; uniform float uGlow,uMark,uBlood,uGhost,uTime; varying vec3 vOb; varying float vLy; vec3 mk; float bl;
  float bh(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5);}
  float bn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(bh(i),bh(i+vec3(1,0,0)),f.x),mix(bh(i+vec3(0,1,0)),bh(i+vec3(1,1,0)),f.x),f.y),mix(mix(bh(i+vec3(0,0,1)),bh(i+vec3(1,0,1)),f.x),mix(bh(i+vec3(0,1,1)),bh(i+1.),f.x),f.y),f.z);}`;
/** Material for anything alive: baked light probes, team colour, blood, and (shell = true) strands of fur drawn in stacked layers. */
export function charMat(d, u = probeUniforms(), shell = 0) {
  const m = new THREE.MeshLambertMaterial({ map: d.c, normalMap: shell ? null : d.n }), pup = d.name === 'pup', plush = pup || /^(ape|armL?$|gibs)/.test(d.name); m.userData.u = u; if (plush && m.normalMap) m.normalScale.set(.4, .4); if (plush) m.toneMapped = false; /* true, bright colours: the film look would wash them out */ // plush = the players, as opposed to monsters
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uMk: { value: d.m }, uLen: { value: shell }, uN: m.userData.n ??= { value: 8 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOb; varying float vLy; uniform float uLen, uN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOb = position; vLy = 0.;' + (shell ? 'vLy = (float(gl_InstanceID) + 1.) / uN; transformed += objectNormal * vLy * uLen; transformed.y -= vLy * vLy * uLen * .45;' : ''));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', CHAR_HEAD)
      .replace('#include <map_fragment>', `mk = texture2D(uMk, vMapUv).rgb;
      ${shell ? `if (mk.b < .6) discard; { vec3 q = vOb * 310., c = floor(q), f = fract(q) - .5; float h = bh(c) * .75 + .3; if (h < vLy || dot(f, f) > .42 * (1.05 - vLy)) discard; }` : ''}
      #include <map_fragment>
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uTint, mk.b); diffuseColor.rgb *= 1. + .22 * (1. - mk.b) * smoothstep(.4, .6, diffuseColor.g);
      ${pup ? `float lw = 0., em = 0., fa = max(fwidth(vOb.x) + fwidth(vOb.y), .0004) * .6; if (vOb.z > .05 && vOb.y > .49 && mk.b < .5) { // the little one: round eyes that squeeze shut in a happy arch, a small round mouth. Same numbers as PUP in tools/creatures.py
        vec2 q = vec2(vOb.x, vOb.y - .475) / 1.34; q.y += .475; fa /= 1.34; vec2 e = vec2(abs(q.x) - .0505, q.y - .6180), c = vec2(q.x - sign(q.x) * .0505, e.y) - uLook; float ed = (pow(pow(abs(e.x) / .0430, 2.5) + pow(abs(e.y) / .0375, 2.5), .4) - 1.) * .039, in_ = 1. - smoothstep(-fa, fa, ed), pd = (pow(pow(abs(c.x) / .0290, 2.3) + pow(abs(c.y) / .0312, 2.3), .4348) - 1.) * .030;
        float pu = in_ * (1. - smoothstep(-fa, fa, pd)); em = in_; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.0008), pu); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.3), in_ * (1. - smoothstep(-fa, fa, length(c + vec2(.0105, -.0125)) - .0082))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5), pu * (1. - smoothstep(-fa, fa, length(c - vec2(.0098, -.0108)) - .0034))); // the pupil goes where uLook says, with its two shines
        float l = mix(.0430, -.0080, uMood.x) + (.0170 - e.x * e.x * 11.) * uMood.x - e.x * .5 * uMood.y, sh = smoothstep(.02, .3, uMood.x); in_ = 1. - smoothstep(.0030, .0075, ed);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.298, .286, .304), sh * in_ * smoothstep(-fa, fa, e.y - l)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.298, .286, .304), in_ * smoothstep(.75, .95, uMood.x)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012), sh * smoothstep(.0395, .0345, abs(e.x)) * smoothstep(.0021 + fa, .0021 - fa, abs(e.y - l)));
        float o = uTalk.x, ms = smoothstep(.06, .2, o); vec2 g_ = vec2(q.x / (.017 + .004 * o), (q.y - .5150 + .004 * o) / (.004 + .0125 * o)); float me = length(g_) - 1.; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.298, .286, .304), ms * smoothstep(.040, .035, abs(q.x)) * smoothstep(.013, .009, abs(q.y - .5190))); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.05, .012, .016), vec3(.42, .10, .13), smoothstep(-.1, -.55, g_.y)), ms * smoothstep(.09, -.09, me)); }` : ''}
      ${plush && !pup ? `float lw = 0., em = 0., fa = max(fwidth(vOb.x) + fwidth(vOb.y), .0004) * .7; if (uTalk.x + uTalk.y > .01 && vOb.z > .05 && vOb.y > .465 && vOb.y < .71 && mk.b < .5) { // a talking face: the lids lift a little, the smile opens into a mouth. Same numbers as EYE and MOUTH in tools/creatures.py
        float ax = abs(vOb.x), e = uTalk.y, o = uTalk.x, y0 = .6305 + .0075 * o, yp = .6410 + .0030 * o + .005 * e, v = (vOb.y - y0) / (.6675 + .0030 * e - y0), k = smoothstep(.05, .5, e), ey = v > 0. ? (pow(pow(abs(ax - .0545) / .0345, 2.9) + pow(v, 2.9), .3448) - 1.) * .026 : 9., ed = max(ey, y0 - vOb.y); em = k * (1. - smoothstep(-fa, fa, ed)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.70, .665, .59), k * (1. - smoothstep(.030, .038, abs(ax - .0545))) * step(vOb.y, y0) * smoothstep(.6230, .6300, vOb.y)); // the lower lid comes up over the eye
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80,.77,.72) * (1. - .30 * smoothstep(.35, 1., v)), k * (1. - smoothstep(-fa, fa, ed))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.07,.055,.046), .55 * k * smoothstep(.35, .85, v) * (1. - smoothstep(.0006, .0012 + fa, abs(ey))));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.0006), k * (1. - smoothstep(-fa, fa, max(length(vec2(ax - .0532, vOb.y - yp)) - .0188, y0 - vOb.y)))); { vec2 g_ = vec2(vOb.x - sign(vOb.x) * .0532, vOb.y - yp); float in_ = k * (1. - smoothstep(-fa, fa, ed)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.2), in_ * (1. - smoothstep(-fa, fa, length(g_ + vec2(.0098, -.0100)) - .0034))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2), in_ * (1. - smoothstep(-fa, fa, length(g_ - vec2(.0088, -.0020)) - .0018))); }
        float t = clamp(ax / .0640, 0., 1.), tip = mix(.5265, .5000, o), top = .5390 + .0210 * pow(t, 1.35), bot = min(tip + (.5600 - tip) * t, top - .0042 * (1. - t * t * t * t)), m = smoothstep(.0, .1, o), a = min(min(top - vOb.y, vOb.y - bot), .0640 - ax), lip = (.0016 + .0022 * o) * (1. - .85 * t);
        lw = m * step(vOb.y, top) * smoothstep(-fa, fa, min(vOb.y - bot + lip, .0700 - ax)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.5), lw); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.021,.006,.007), vec3(.1,.034,.033), smoothstep(.2, 1., (top - vOb.y) / max(top - bot, .002)) * o), m * smoothstep(-fa, fa, a)); lw *= 1. - m * smoothstep(-fa, fa, a); }
      if (uMood.x > .01 && vOb.z > .05 && vOb.y > .605 && vOb.y < .700 && mk.b < .5) { // the upper lid comes down; droop lets the outer corners hang
        float ex = abs(vOb.x) - .0545, l = mix(.682, .6345, uMood.x) + (.0085 - ex * ex * 9.) * uMood.x - ex * .42 * uMood.y, in_ = smoothstep(.0415, .0385, abs(ex)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .685, .61), in_ * smoothstep(-.0006, .0006, vOb.y - l) * smoothstep(.695, .678, vOb.y)); if (uMood.x > .85) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .685, .61), in_ * smoothstep(.0006, -.0006, vOb.y - l) * smoothstep(.608, .621, vOb.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012), in_ * smoothstep(.0034, .0018, abs(vOb.y - l))); }` : ''}
      bl = 0.; if (uBlood > 0.) { float q = bn(vOb*vec3(27.,8.,27.))*.62 + bn(vOb*vec3(64.,20.,64.))*.38; float near = 1.-smoothstep(.0,.55,distance(vOb,uSoak)); bl = 1.-smoothstep(.545, .575, q + (1.-uBlood) - near*uBlood*.2); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.17,.001,.002)*(.6+q*.7), bl*.94); mk.r *= 1.-bl; }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb*mk.r*uGlow*2.2;')
      .replace('#include <lights_fragment_maps>', `vec3 wN = inverseTransformDirection(normal, viewMatrix), wV = inverseTransformDirection(geometryViewDir, viewMatrix);
      irradiance += uPA*(.65+.35*wN.y) + uPC*pow(.5+.5*dot(wN,uPD),2.)*1.7; ${plush ? 'irradiance *= mix(mix(vec3(.80, .77, .70), vec3(.62, .60, .60), mk.b), vec3(mix(1.16, 1.12 + .5 * smoothstep(.1, .95, wN.y), mk.b)), smoothstep(mix(-.55, -.95, mk.b), mix(-.04, .4, mk.b), wN.y)); irradiance *= mix(1.12, 1.32, mk.b); irradiance *= 1. + 1.05 * (1. - smoothstep(.2, .5, mk.b)) * smoothstep(.505, .575, vOb.y) * smoothstep(.145, .134, abs(vOb.x))' + (pup ? ' * .32' : '') + '; irradiance *= 1. + .45 * (1. - smoothstep(.2, .5, mk.b)) * step(.55, vOb.y) * smoothstep(.134, .145, abs(vOb.x)); /* the pale face shines white down to the jaw, the ears a little less */ /* light falls from above: bright crown, dark belly and chin */' : ''}
      float gz = 1. - clamp(dot(geometryNormal,geometryViewDir), 0., 1.); irradiance += (uPA*1.5+uPC*1.)*gz*gz*gz*${plush ? '0.' : '(mk.b*.5+.2)'}*(1.-bl);`)
      .replace('#include <opaque_fragment>', `float ro = mix(mk.g, .5, bl), gl = (1.-ro)*(1.-ro); vec3 hv = normalize(wV+uPD), rv = reflect(-wV,wN);
      ${plush ? 'gl *= 1. - (1. - mk.b) * (1. - bl) * max(smoothstep(.66, .56, mk.g), em); /* black pupils stay black */' : ''}
      outgoingLight += gl*(1.-.75*bl)*(uPC*pow(max(dot(wN,hv),0.),mix(110.,10.,ro))*1.1 + (uPA+uPC*.35)*(.25+.75*smoothstep(-.3,.9,rv.y))*(.05+.1*gz*gz));
      ${plush ? `{ vec3 gn = normalize(vNormal) * faceDirection, am = min((uPA + uPC * .45) * 1.25, vec3(1.)); vec3 fN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); float ev = min(1. - abs(dot(gn, normalize(geometryViewDir))), 1.25 - 1.15 * abs(dot(fN, normalize(geometryViewDir)))); ev = max(ev, 0.);
        outgoingLight = mix(outgoingLight, am, lw * .92 * (1. - bl)); outgoingLight = mix(outgoingLight, am * 1.05, pow(ev, 3.) * (.05 + .07 * mk.b) * smoothstep(-.75, .1, wN.y) * (1. - bl)); } // short hair catches the light all round the edge` : ''}
      ${plush ? 'outgoingLight = mix(outgoingLight, min(outgoingLight, mix(vec3(1.), vec3(' + (pup ? '.93, .92, .95' : '.60, .575, .53') + '), smoothstep(.36, .44, mk.g))), (1. - mk.b) * (1. - bl) * max(smoothstep(.66, .56, mk.g), em) * (1. - lw)); // the eyes stay grey when a torch turns the face white' : ''}
      if (uGhost > .5) { if (mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.) < 1.) discard; float gr = pow(1.-abs(dot(geometryNormal,geometryViewDir)),1.4), sc = .75+.25*sin(vOb.y*260.-uTime*6.); outgoingLight = (mix(vec3(.02,.16,.42), vec3(.25,1.,1.5), gr) + dot(diffuseColor.rgb,vec3(.33))*vec3(.0,.35,.6)*(1.-mk.b*.6))*sc; }
      if (uMark > 0.) outgoingLight = mix(outgoingLight, vec3(1.,.1,.07), uMark*(.25+gz*.75));
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'char' + (shell ? 'F' : '') + (pup ? 'U' : plush ? 'P' : ''); return m;
}
function rimMat(u, small) {
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide }); m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.); { vec3 q = -normalize(transformedNormal); float k = smoothstep(-.05, .45, dot(q.xy, vec2(.9, .43))), w = k * clamp(-mvPosition.z * .0048, .0035, .03)${small ? ' * .55' : ''}; mvPosition.xy += normalize(q.xy + vec2(.3, .1)) * w; mvPosition.z -= .012; } gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uPA, uPC; uniform float uGhost;').replace('#include <opaque_fragment>', 'if (uGhost > .5 || 1. / gl_FragCoord.w < .34) discard; outgoingLight = vec3(.97) * clamp(dot((uPA + uPC * .45) * 1.25, vec3(.5)), .5, 1.);\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => 'rim' + (small ? 'S' : ''); return m;
}
export const defs = {};
const TW = 9; // A forearm turns along its whole length, like a real one. These extra bones share the wrist's twist, so the wrist never pinches shut
function twistBones(j, P, B, W) {
  const id = Object.fromEntries(j.bones.map((b, i) => [b[0], i])), arms = []; for (const s of ['', 'L', 'R']) { const l = id['larm' + s], h = id['hand' + s]; if (l === undefined || h === undefined) continue; const a = V3(...j.bones[l][1]), d = V3(...j.bones[h][1]).sub(a), first = j.bones.length; for (let k = 1; k <= TW; k++) j.bones.push([`larm${s}_${k}`, j.bones[l][1].slice(), l]); arms.push([l, a, d, d.lengthSq(), first, h]); }
  const p = V3(); for (let i = 0; i < j.nv; i++) for (const [l, a, d, dd, first, h] of arms) {
    let w = 0; const m = new Map(); for (let k = 0; k < 4; k++) { const b = B[i * 4 + k], v = W[i * 4 + k]; if (!v) continue; if (b === l) w += v; else m.set(b, (m.get(b) || 0) + v); } if (!w) continue;
    const t = clamp(p.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).sub(a).dot(d) / dd, 0, 1) * TW, k = Math.min(TW - 1, Math.floor(t)), f = t - k, node = q => q ? first + q - 1 : l; for (const [q, v] of [[k, w * (1 - f)], [k + 1, w * f]]) if (v > 0) m.set(node(q), (m.get(node(q)) || 0) + v);
    const L = [...m].sort((x, y) => y[1] - x[1]).slice(0, 4), sum = L.reduce((s, x) => s + x[1], 0); let left = 255; for (let k = 3; k >= 0; k--) { const v = L[k] ? (k ? Math.round(L[k][1] / sum * 255) : left) : 0; B[i * 4 + k] = L[k] ? L[k][0] : 0; W[i * 4 + k] = v; left -= v; } }
}
export async function loadCreature(n) {
  const [j, c, nm, m] = await Promise.all([mesh(n), tex(n + '_c', true), tex(n + '_n'), tex(n + '_m')]);
  const rd = slicer(j.buf), P = rd(Uint16Array, j.nv * 3), N = rd(Int8Array, j.nv * 3), U = rd(Uint16Array, j.nv * 2), B = rd(Uint8Array, j.nv * 4), W = rd(Uint8Array, j.nv * 4), I = rd(Uint16Array, j.ni);
  const f = new Float32Array(j.nv * 3); for (let i = 0; i < f.length; i++) f[i] = j.lo[i % 3] + P[i] / 65535 * (j.hi[i % 3] - j.lo[i % 3]);
  if (n === 'ape' || n === 'pup' || n === 'arm' || n === 'varm') twistBones(j, f, B, W);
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
    s.updateMatrixWorld(true); s.bind(new THREE.Skeleton(L)); s.frustumCulled = false; this.root.add(s); if (/^(ape|pup|armL?)$/.test(name)) { const h = this.rim = new THREE.SkinnedMesh(d.geo, rimMat(this.u, name === 'pup')); h.bind(s.skeleton, s.bindMatrix); h.frustumCulled = false; h.raycast = () => {}; s.add(h); } this.root.scale.setScalar(scale); this.scale = scale; this.pt = rand(.3); this.pcol = [new THREE.Color(), new THREE.Color(), V3(0, 1, 0)];
  }
  untwist(s, axis) { // hand the wrist's roll out along the forearm. The angle is followed past half a turn instead of snapping round
    const b = this.b, q = b['hand' + s].quaternion; if (!b[`larm${s}_1`]) return; let a = 2 * Math.atan2(q[axis], q.w); const T = this.tw ??= {}, o = T[s] ?? 0; while (a - o > Math.PI) a -= 2 * Math.PI; while (a - o < -Math.PI) a += 2 * Math.PI; if (Math.abs(a) > 4.4) a -= Math.sign(a) * 2 * Math.PI; T[s] = a;
    if (this.rim) { // share the roll with the elbow and the shoulder too, so no part of the arm wrings like a wet towel
      const U = b['uarm' + s], M = b['larm' + s], h = b['hand' + s], v = _t.set(+(axis === 'x'), 0, +(axis === 'z')); _q1.setFromAxisAngle(v, a * .3); _q2.setFromAxisAngle(v, a * .6); U.quaternion.multiply(_q1); M.quaternion.premultiply(_q1.invert()).multiply(_q2); h.quaternion.premultiply(_q2.invert()); a *= .4; }
    const H = b['hand' + s], h = H.userData.r, st = this.rim ? H.position.length() / h.length() - 1 : 0; for (let k = 1; k <= TW; k++) { const w = b[`larm${s}_${k}`]; w.rotation[axis] = a * k / TW; w.scale[axis] = 1 + st; } // the whole forearm fits its length in one smooth piece
  }
  pose(b, p, q) { // model-space pose of a bone
    const ch = []; for (let o = b; o && o !== this.mesh; o = o.parent) ch.unshift(o);
    p.set(0, 0, 0); q.identity(); for (const o of ch) { p.add(_t.copy(o.position).applyQuaternion(q)); q.multiply(o.quaternion); }
  }
  ik(A, B, C, target, pole) { // two-bone IK in model space
    const r = this.rest, a = _a, pq = _pq, bA = this.b[A], bB = this.b[B];
    this.pose(bA.parent, a, pq); a.add(_t.copy(bA.position).applyQuaternion(pq));
    const d1 = _d1.subVectors(r[B], r[A]), d2 = _d2.subVectors(r[C], r[B]), L1 = d1.length(), L2 = d2.length(); let l1 = L1, l2 = L2;
    if (this.rim) { // a player's arm grows or shrinks a little to fit where the hand is, so it stays straight and the elbow never sticks out
      const T = target.distanceTo(a) * 1.012; l1 = L1 * clamp(T / (L1 + L2), .9, 1.08); l2 = clamp(T - l1, L2 * .66, L2 * 1.35); bB.position.copy(d1).multiplyScalar(l1 / L1); this.b[C].position.copy(d2).multiplyScalar(this.fit = l2 / L2); }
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
  const [A, C, D] = out; A.setRGB(.035 + flat.value.r * 1.5 / 3.1416 * 1.6, .04 + flat.value.g * 1.5 / 3.1416 * 1.6, .045 + flat.value.b * 1.5 / 3.1416 * 1.6); C.setRGB(0, 0, 0); D.set(0, .001, 0); if (!z) return;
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
  }
  if (z.soft) for (const c of z.soft) { const dx = p.x - c.x, dz = p.z - c.z, R = c.r + r, d2 = dx * dx + dz * dz; if (d2 >= R * R || p.y > c.y1 + r || p.y < c.y0 - r || !c.on()) continue; const d = Math.sqrt(d2) || 1e-4, side = R - d, top = c.y1 + r - p.y; hit = true; if (top < side) { p.y += top; nrm?.set(0, 1, 0); } else { p.x += dx / d * side; p.z += dz / d * side; nrm?.set(dx / d, 0, dz / d); } } // upright round things that come and go
  return hit;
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
  const R = { mill: 32, lobby: 8, table: 8, den: 30, forest: 34, yard: 18 }[z.name], W = Math.round(R * 2 / CS), G = new Uint8Array(W * W), p = V3(), dn = V3(0, -1, 0);
  const free = (x, y, zz, r) => { let f = true; p.set(x, y, zz); z.bvh.shapecast({ intersectsBounds: b => f && b.distanceToPoint(p) < r, intersectsTriangle: t => { t.closestPointToPoint(p, _cp); if (_cp.distanceToSquared(p) < r * r) { f = false; return true; } } }); return f; };
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const x = -R + (i + .5) * CS, y = -R + (j + .5) * CS; const h = ray(z, p.set(x, .9, y), dn, 1.2); const big = z.name === 'den'; if (h && h.point.y < .3 && free(x, .75, y, big ? .58 : .42) && free(x, 1.55, y, big ? .58 : .36) && (!big || free(x, 2.2, y, .38))) G[j * W + i] = 1; }
  // keep only the area reachable from the spawn
  z.nav = { R, W, G }; const s = z.marks.spawn[0], st = [cellNear(z, s[0], s[2])], K = new Uint8Array(W * W); K[st[0]] = 1;
  while (st.length) { const c = st.pop(); for (const d of [1, -1, W, -W]) if (G[c + d] && !K[c + d]) { K[c + d] = 1; st.push(c + d); } }
  if (z.name === 'den') for (let j = 0; j < W; j++) if (-R + (j + .5) * CS > 18.4) for (let i = 0; i < W; i++) K[j * W + i] = 0; // nothing that hunts may step up to the openings
  if (z.name === 'yard') for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) if (-R + (i + .5) * CS < -6.2) K[j * W + i] = 0; // whoever lives here stays on the fighting floor
  z.nav.G = K; z.nav.free = []; for (let i = 0; i < K.length; i++) if (K[i]) z.nav.free.push(i);
}
export function cellNear(z, x, y) { x -= z.nav.x || 0; y -= z.nav.z || 0; const { R, W, G } = z.nav, i = clamp(Math.floor((x + R) / CS), 1, W - 2), j = clamp(Math.floor((y + R) / CS), 1, W - 2); for (let r = 0; r < 12; r++) { let b = -1, bd = 1e9; for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) if (Math.max(Math.abs(a), Math.abs(c)) === r) { const q = i + a, w = j + c; if (q > 0 && w > 0 && q < W - 1 && w < W - 1 && G[w * W + q] && a * a + c * c < bd) { bd = a * a + c * c; b = w * W + q; } } if (b >= 0) return b; } return j * W + i; }
export const cellPos = (z, c, o = V3()) => { const { R, W, x = 0, y = 0, z: q = 0 } = z.nav; return o.set(x - R + (c % W + .5) * CS, y, q - R + (Math.floor(c / W) + .5) * CS); };
// the whole lobby map as somewhere to play: the same walls, and the big halls' walking map moved to where the halls hang
export function mall(L, D, p) { const f = D.nav.free, S = []; const m = { ...L, name: 'mall', nav: { ...D.nav, x: p.x, y: p.y, z: p.z } }; for (let i = 0; i < 400 && S.length < 26; i++) { const c = cellPos(m, pick(f)); if (S.every(s => Math.hypot(s[0] - c.x, s[2] - c.z) > 6)) S.push([c.x, c.y + .1, c.z]); } m.marks = { ...L.marks, spawn: S, mon: [[9, .1, -6.4]], vents: [] }; return m; }
export const randomSpot = (z, from, min = 0) => { for (let i = 0; i < 30; i++) { const p = cellPos(z, pick(z.nav.free)); if (!from || p.distanceTo(from) > min) return p; } return cellPos(z, pick(z.nav.free)); };
let gS, cF, stamp = 0, sV;
export function findPath(z, a, b) {
  const { W, G } = z.nav, s = cellNear(z, a.x, a.z), e = cellNear(z, b.x, b.z), N = W * W; if (!gS || gS.length < N) { gS = new Float32Array(N); cF = new Int32Array(N); sV = new Int32Array(N); }
  stamp++; const H = [], ex = e % W, ey = Math.floor(e / W), h = c => { const x = Math.abs(c % W - ex), y = Math.abs(Math.floor(c / W) - ey); return Math.max(x, y) + .414 * Math.min(x, y); };
  const push = (c, f) => { let i = H.length; H.push([f, c]); while (i) { const p = (i - 1) >> 1; if (H[p][0] <= f) break; H[i] = H[p]; i = p; } H[i] = [f, c]; };
  const pop = () => { const r = H[0], l = H.pop(); if (H.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[c][0] >= l[0]) break; H[i] = H[c]; i = c; } H[i] = l; } return r[1]; };
  gS[s] = 0; sV[s] = stamp; cF[s] = -1; push(s, h(s)); let n = 0, ok = false;
  while (H.length && n++ < 24000) { const c = pop(); if (c === e) { ok = true; break; } for (let k = 0; k < 8; k++) { const dx = [1, -1, 0, 0, 1, 1, -1, -1][k], dy = [0, 0, 1, -1, 1, -1, 1, -1][k], q = c + dx + dy * W; if (!G[q] || (k > 3 && (!G[c + dx] || !G[c + dy * W]))) continue; const g = gS[c] + (k > 3 ? 1.414 : 1); if (sV[q] !== stamp || g < gS[q]) { sV[q] = stamp; gS[q] = g; cF[q] = c; push(q, g + h(q)); } } }
  if (!ok) return []; const P = []; for (let c = e; c >= 0; c = cF[c]) P.push(cellPos(z, c)); P.reverse();
  const o = []; let i = 0; while (i < P.length - 1) { let j = Math.min(P.length - 1, i + 14); while (j > i + 1 && !gridLos(z, P[i], P[j])) j--; o.push(P[j]); i = j; } return o;
}
export function gridLos(z, a, b) { const { R, W, G, x: X = 0, z: Z = 0 } = z.nav, d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / .22); for (let i = 0; i <= n; i++) { const t = i / Math.max(1, n); if (!G[Math.floor((a.z - Z + (b.z - a.z) * t + R) / CS) * W + Math.floor((a.x - X + (b.x - a.x) * t + R) / CS)]) return false; } return true; }

/* ---------- gore ---------- */
// nine real-looking splats: torn pools, thrown streaks and showers of fine droplets, all hard edged like the stuff itself
function splatTexture() {
  const Q = 640, c = document.createElement('canvas'); c.width = c.height = Q * 3; const x = c.getContext('2d');
  const dot = (a, b, rx, ry, w) => { x.beginPath(); x.ellipse(a, b, rx, ry, w, 0, 6.2832); x.fill(); };
  const tail = (a, b, w, L, r) => { const X = a + Math.cos(w) * L, Y = b + Math.sin(w) * L, nx = -Math.sin(w), ny = Math.cos(w), k = rand(-.25, .25) * L; x.beginPath(); x.moveTo(a + nx * r, b + ny * r); x.quadraticCurveTo(a + (X - a) * .45 + nx * (k + r * .22), b + (Y - b) * .45 + ny * (k + r * .22), X, Y); x.quadraticCurveTo(a + (X - a) * .45 + nx * (k - r * .22), b + (Y - b) * .45 + ny * (k - r * .22), a - nx * r, b - ny * r); x.fill(); const e = r * rand(.18, .5); dot(X, Y, e * rand(1.1, 1.9), e, w); if (Math.random() < .6) dot(X + Math.cos(w) * e * rand(3, 7), Y + Math.sin(w) * e * rand(3, 7), e * .8, e * .45, w); };
  for (let q = 0; q < 9; q++) {
    x.save(); x.beginPath(); x.rect(q % 3 * Q + 3, (q / 3 | 0) * Q + 3, Q - 6, Q - 6); x.clip(); x.translate((q % 3 + .5) * Q, ((q / 3 | 0) + .5) * Q); const kind = q < 4 ? 0 : q < 7 ? 1 : 2, R = Q / 2;
    for (const [col, k] of [['rgba(128,5,10,.97)', 1]]) { x.fillStyle = col;
      if (kind === 0) { let a = 0, b = 0; const ax = rand(6.28); for (let i = 0; i < 46; i++) { const r = rand(10, 44) * (1 - i / 80); dot(a, b, r * rand(.8, 1.5), r, rand(6.28)); const w = Math.random() < .5 ? ax + rand(-.7, .7) : rand(6.28); a = a * .84 + Math.cos(w) * rand(10, 40); b = b * .84 + Math.sin(w) * rand(10, 40); } for (let i = 0; i < 34; i++) { const w = rand(6.28), d = rand(20, 62); tail(Math.cos(w) * d, Math.sin(w) * d, w + rand(-.3, .3), rand(20, 150) * rand(.4, 1), rand(3, 13)); } }
      if (kind === 1) { for (let i = 0; i < 30; i++) dot(-R * .55 + rand(-34, 60), rand(-30, 30) * rand(.3, 1), rand(8, 34), rand(5, 18), rand(-.4, .4)); for (let i = 0; i < 40; i++) tail(-R * .55 + rand(-20, 90), rand(-26, 26), rand(-.42, .42) * rand(.3, 1), rand(60, 420), rand(2, 10)); }
      const n = kind === 2 ? 210 : 130; for (let i = 0; i < n; i++) { const w = kind === 1 ? rand(-.5, .5) : rand(6.28), d = (kind === 2 ? Math.sqrt(Math.random()) * .93 : .16 + .8 * Math.random()) * R * (kind === 1 ? 1.7 : 1), r = Math.max(.9, (Math.random() ** 4) * (kind === 2 ? 19 : 13)), ox = kind === 1 ? -R * .7 : 0, X = ox + Math.cos(w) * d, Y = Math.sin(w) * d; if (Math.abs(X) > R - 20 || Math.abs(Y) > R - 20) continue; dot(X, Y, r * rand(1, 2.3), r, w); if (r > 6 && Math.random() < .6) tail(X, Y, w, r * rand(2, 5), r * .5); }
    }
    x.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 26; i++) { const a = rand(-R, R) * .7, b = rand(-R, R) * .7, r = rand(16, 90), g = x.createRadialGradient(a, b, 0, a, b, r), d = i % 3; g.addColorStop(0, d ? 'rgba(62,1,4,.4)' : 'rgba(165,10,14,.45)'); g.addColorStop(1, 'rgba(60,0,3,0)'); x.fillStyle = g; x.fillRect(a - r, b - r, r * 2, r * 2); } x.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// blood in the air: torn sheets, strings and beads, never balls
function strandTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const x = c.getContext('2d'); x.fillStyle = x.strokeStyle = '#fff'; x.lineCap = 'round';
  for (let q = 0; q < 4; q++) { x.save(); x.beginPath(); x.rect(q * 128 + 2, 0, 124, 512); x.clip(); x.translate(q * 128 + 64, 0);
    if (q === 3) { x.beginPath(); x.moveTo(0, 40); x.bezierCurveTo(16, 210, 34, 330, 24, 400); x.bezierCurveTo(14, 470, -18, 470, -26, 400); x.bezierCurveTo(-32, 330, -10, 210, 0, 40); x.fill(); }
    else for (let s = 0; s < 3 + q * 2; s++) { let a = rand(-22, 22), y = rand(16, 90); const v = rand(-.12, .12); let w = rand(2, 7), g = rand(6.28); while (y < 500) { const r = w * (.45 + .75 * Math.abs(Math.sin(y * .021 + g)) + .5 * Math.max(0, Math.sin(y * .009 + g * 2))); if (Math.sin(y * .013 + g * 3) > -.72) { x.beginPath(); x.ellipse(Math.max(-54, Math.min(54, a)), y, r, r * 1.6, 0, 0, 6.283); x.fill(); } a += v * 4 + rand(-.9, .9); y += 4; if (y > 420) w *= .93; } }
    for (let i = 0; i < 12; i++) { x.beginPath(); x.ellipse(rand(-50, 50), rand(20, 490), rand(1.5, 5), rand(3, 12), 0, 0, 6.283); x.fill(); } x.restore(); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
export class Gore {
  constructor(scene) {
    this.scene = scene; this.level = 1; this.N = 620; this.D = 260; this.di = 0; this.pi = 0;
    const dg = new THREE.PlaneGeometry(1, 1); this.kind = new THREE.InstancedBufferAttribute(new Float32Array(this.N), 1); dg.setAttribute('kind', this.kind);
    this.drops = new THREE.InstancedMesh(dg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { t: { value: strandTexture() } }, vertexShader: `attribute float kind; varying vec2 q; varying float sh; void main() { vec3 c = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz, d = (modelMatrix * instanceMatrix * vec4(0., 0., 1., 0.)).xyz; float w = length((instanceMatrix * vec4(1., 0., 0., 0.)).xyz); vec3 e = cameraPosition - c; float far = smoothstep(.12, .75, length(e));
      vec3 s = cross(d, e); s = normalize(s + vec3(1e-5)); vec3 p = c + d * position.y * mix(.3, 1., far) + s * w * position.x * mix(.12, 1., far); q = vec2((uv.x + kind) * .25, 1. - uv.y); sh = .75 + .5 * (uv.x - .5) + .25 * s.y; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: `uniform sampler2D t; varying vec2 q; varying float sh; void main() { float a = texture2D(t, q).a; if (a < .5) discard; gl_FragColor = vec4(vec3(.105, .0022, .004) * sh * (.65 + .7 * smoothstep(.5, 1., a)), 1.);
      #include <colorspace_fragment>
      }` }), this.N); this.drops.frustumCulled = false; this.p = Array.from({ length: this.N }, () => ({ p: V3(), v: V3(), l: 0, s: 0 }));
    const g = new THREE.PlaneGeometry(1, 1); this.uvo = new THREE.InstancedBufferAttribute(new Float32Array(this.D * 2), 2); g.setAttribute('uvo', this.uvo);
    const m = new THREE.MeshStandardMaterial({ map: splatTexture(), transparent: true, depthWrite: false, roughness: .55, envMap: look.env, envMapIntensity: .04, emissive: 0x2a0002, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uvo;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = uv / 3. + uvo;'); };
    this.dec = new THREE.InstancedMesh(g, m, this.D); this.dec.frustumCulled = false; this.dec.renderOrder = 1; this.dd = Array.from({ length: this.D }, () => ({ s: 0, t: 0 }));
    const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < this.N; i++) this.drops.setMatrixAt(i, z); for (let i = 0; i < this.D; i++) this.dec.setMatrixAt(i, z); scene.add(this.drops, this.dec); this.gibs = []; this.pieces = [];
    const pt = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); for (let i = 0; i < 26; i++) { const a = rand(6.28), d = rand(34), r = rand(10, 30), X = 64 + Math.cos(a) * d, Y = 64 + Math.sin(a) * d, g = x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, 'rgba(120,6,8,.22)'); g.addColorStop(1, 'rgba(90,2,4,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    this.fog = Array.from({ length: 14 }, () => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: pt, transparent: true, depthWrite: false, color: 0xaa8888 })); m.visible = false; scene.add(m); return { s: m, t: 0, l: 1, v: V3() }; });
  }
  init() { // 0 chunk 1 ribs 2 gut 3 meat 4 neck stump 5 skull shell 6 eye | 7 head 8 left arm 9 right arm 10 lower torso
    const g = defs.gibs, a = defs.ape; for (let k = 0; k < 7; k++) this.pieces.push([subGeo(g, (b, x) => Math.abs(x - k * .6) < .3, [k * .6, 0, 0]), g, [1.3, 1.3, 1.3, 1.3, 1.35, 1.35, 1.35][k], k === 6 ? .035 : .07]);
const at = (n, d = 0) => { const p = a.bones.find(b => b[0] === n)[1]; return [p[0] + Math.sign(p[0]) * d, p[1], p[2]]; }, K = 1.2; /* K = APE in actors.js */ this.pieces.push([subGeo(a, b => b === 'head' || b === 'jaw', [0, .605, 0]), a, K, .15], [subGeo(a, b => /larmL|handL|f[12][ab]L|t[ab]L/.test(b), at('larmL', .2)), a, K, .06], [subGeo(a, b => /larmR|handR|f[12][ab]R|t[ab]R/.test(b), at('larmR', .2)), a, K, .06], [subGeo(a, b => b === 'root', [0, .2, 0]), a, K, .14], [subGeo(a, b => /^(hand|f[12][ab]|t[ab])L/.test(b), at('handL', .06)), a, K, .05], [subGeo(a, b => /^(hand|f[12][ab]|t[ab])R/.test(b), at('handR', .06)), a, K, .05]);
  }
  piece(k, col, z, p, s = 1) { const [g, d, sc, r] = this.pieces[k], m = new THREE.Mesh(g, charMat(d)); m.scale.setScalar(sc * s); m.position.copy(p); const u = m.material.userData.u; if (col) u.uTint.value.copy(col); if (k > 6) { u.uBlood.value = .78; } const pr = [new THREE.Color(), new THREE.Color(), V3(0, 1, 0)]; probe(z, p, pr); u.uPA.value.copy(pr[0]); u.uPC.value.copy(pr[1]); u.uPD.value.copy(pr[2]); m.userData.r = r; return m; }
  toss(k, col, z, p, v, s = 1) { if (k < 7) { this.spray(p, 14, 3.4, _t.copy(v).normalize().clone()); return; } /* blood in place of meat, bone and gut */ const m = this.piece(k, col, z, p, s); this.scene.add(m); this.gibs.push({ m, r: m.userData.r * s, v, w: V3(rand(-9, 9), rand(-9, 9), rand(-9, 9)), t: 0, d: .1 }); while (this.gibs.length > 70) this.drop(0); }
  splash(z, p, dirs, far = 3.4, a = 1.4, b = 2.4) { for (const d of dirs) { const h = ray(z, p, d.normalize(), far); if (h) { const n = h.face.normal.clone(); if (n.dot(d) > 0) n.negate(); this.decal(h.point, n, rand(a, b)); } } }
  headshot(z, p, col, dir) { // out through the back: the face stays on
    if (!this.level) return; const D = dir.clone().normalize(); this.pool(z, p, .9); this.spray(p, 100, 6, D); this.spray(p, 80, 5, D.clone().negate().multiplyScalar(.6)); this.spray(p, 70, 5, V3(0, 1, 0));
    for (const [k, n] of [[5, 4], [3, 9], [2, 2], [0, 3]]) for (let i = 0; i < n * (this.level > 1 ? 2 : 1); i++) this.toss(k, col, z, V3(rand(-.08, .08), rand(-.05, .1), rand(-.08, .08)).add(p), V3(rand(-1, 1), rand(.2, 1.6), rand(-1, 1)).multiplyScalar(rand(1, 2.6)).addScaledVector(D, rand(.8, 4.5)), k === 0 ? .6 : rand(.6, 1));
    const f = []; for (let i = 0; i < 9; i++) f.push(D.clone().add(V3(rand(-.45, .45), rand(-.6, .35), rand(-.45, .45)))); this.splash(z, p, [...f, V3(0, -1, 0), V3(.4, -1, .2), V3(-.3, -1, -.3), ...[.5, .9, 1.4, 2].flatMap(q => [-.4, .1, .5].map(w => D.clone().multiplyScalar(-q).add(V3(D.z * w, -.55, -D.x * w))))], 5, .7, 2.4); this.mist(p, D); snd.head(p);
  }
  mist(p, d = V3()) { for (let i = 0; i < 5; i++) { const m = this.fog.find(f => f.t <= 0); if (!m) return; m.t = m.l = rand(.5, 1.1); m.v.copy(d).multiplyScalar(rand(.5, 2.4)).add(V3(rand(-.5, .5), rand(0, .8), rand(-.5, .5))); m.s.position.copy(p); m.s.visible = true; m.s.material.rotation = rand(6); } }
  spray(p, n = 20, sp = 4, dir) { n = Math.round(n * this.level); for (let i = 0; i < n; i++) { const d = this.p[this.pi = (this.pi + 1) % this.N]; d.p.copy(p); d.v.set(rand(-1, 1), rand(-.2, 1.2), rand(-1, 1)).normalize().multiplyScalar(rand(.3, 1) * sp); if (dir) d.v.addScaledVector(dir, sp * rand(.4, 1)); d.l = 2.5; const str = i % 4 === 0; this.kind.setX(this.pi, str ? i / 4 % 3 | 0 : 3); d.k = str; d.s = str ? rand(.05, .13) : rand(.006, .02); } this.kind.needsUpdate = true; }
  decal(p, n, s = .5, dir, wet) { const B = 90, i = s > .65 ? this.bi = ((this.bi ?? 0) + 1) % B : B + (this.di = (this.di + 1) % (this.D - B)), slant = dir ? 1 - Math.abs(dir.dot(n)) : 0, thrown = slant > .35 && s > .3, q = thrown ? pick([4, 5, 6]) : wet ? pick([0, 1, 2, 3]) : s < .4 ? pick([7, 8, 0, 2]) : pick([0, 1, 2, 3, 7]); this.uvo.setXY(i, q % 3 / 3, (2 - (q / 3 | 0)) / 3); this.uvo.needsUpdate = true; const o = new THREE.Object3D(); o.position.copy(p).addScaledVector(n, .012 + (i % 9) * .0012); o.lookAt(_t.copy(o.position).add(n)); if (thrown) { _s.copy(dir).applyQuaternion(_q1.copy(o.quaternion).invert()); o.rotateZ(Math.atan2(_s.y, _s.x) + rand(-.2, .2)); s *= 1.35; } else o.rotateZ(rand(6.28)); o.updateMatrix(); this.dd[i] = { s, t: 0, m: o.matrix.clone() }; return i; }
  pool(z, p, k = 1) { // a dark puddle that keeps spreading over the floor under a bad wound
    if (!this.level) return; for (let i = 0; i < 4; i++) { const w = rand(6.28), d = i ? rand(.25, .6) * k : 0, h = ray(z, V3(p.x + Math.cos(w) * d, p.y, p.z + Math.sin(w) * d), V3(0, -1, 0), 3.5); if (!h || (h.face && Math.abs(h.face.normal.y) < .7)) continue; const j = this.decal(h.point, V3(0, 1, 0), (i ? rand(1.3, 2) : 2.7) * k, null, true); this.dd[j].r = rand(.16, .3); } }
  pulp(z, p, k = 1) { // blood only, thrown out low and all round by a heavy blow; nothing else comes out
    if (!this.level) return; for (let i = 0; i < 3 * k; i++) { const w = rand(6.28); this.spray(p, 9, 2.6, V3(Math.cos(w), .25, Math.sin(w))); } this.spray(p, 12 * k, 2.2); const D = [V3(rand(-.3, .3), -1, rand(-.3, .3))]; for (let i = 0; i < 2 * k; i++) { const w = rand(6.28); D.push(V3(Math.cos(w), rand(-.5, .12), Math.sin(w))); } this.splash(z, p, D, 3.2, .6, 1.5); }
  burst(z, p, col, big = 1, how = '') { // a full body coming apart
    if (!this.level) return; this.pool(z, p, big); this.spray(p, 90 * big, 6); this.mist(p); const all = big >= 1 ? [...(how === 'headless' ? [] : [7]), ...(how === 'rip' ? [8] : [8, 9]), 10, 0, 0, 1, 1, 2, 2, 3, 3, 3, 6] : [0, 3, 3], list = this.level > 1 ? [...all, 0, 1, 2, 3, 2, 1, 0, 3, 5] : all;
    for (const k of list) this.toss(k, col, z, V3(rand(-.15, .15), rand(-.2, .2), rand(-.15, .15)).add(p), V3(rand(-1, 1), rand(.4, 1.5), rand(-1, 1)).multiplyScalar(rand(1.5, 4.2)), k < 4 ? rand(.8, 1.35) : 1);
    this.splash(z, p, [V3(0, -1, 0), V3(1, -.1, 0), V3(-1, 0, .2), V3(0, .1, 1), V3(.3, 0, -1), V3(.6, -.8, .5), V3(-.5, -.8, -.6), V3(.2, 1, .1)]); snd.gore(p);
  }
  drop(i) { const g = this.gibs[i]; this.scene.remove(g.m); g.m.traverse(o => o.material?.dispose()); this.gibs.splice(i, 1); }
  clear() { while (this.gibs.length) this.drop(0); for (const d of this.dd) d.s = 0; for (const p of this.p) p.l = 0; for (const f of this.fog) { f.t = 0; f.s.visible = false; } this.dirty = true; }
  update(dt, z) {
    const o = _o, dn = V3(); for (const f of this.fog) if (f.t > 0) { f.t -= dt; f.v.multiplyScalar(Math.exp(-3 * dt)); f.s.position.addScaledVector(f.v, dt); const k = f.t / f.l; f.s.scale.setScalar(.35 + (1 - k) * 1.1); f.s.material.opacity = k * .75; if (f.t <= 0) f.s.visible = false; }
    for (let i = 0; i < this.N; i++) { const d = this.p[i]; if (d.l <= 0) { if (d.l > -1) { this.drops.setMatrixAt(i, o.makeScale(0, 0, 0)); d.l = -1; } continue; } d.l -= dt; d.v.y -= 9.8 * dt; const sp = d.v.length(); dn.copy(d.v).divideScalar(sp || 1); if (i % 2 === (this.f & 1) || sp > 5) { const h = ray(z, d.p, dn, sp * dt * 2 + .02); if (h) { const n = h.face.normal; if (n.dot(dn) > 0) n.negate(); if (d.k || Math.random() < .3) this.decal(h.point, n, d.k ? rand(.35, .8) : rand(.14, .4), dn); d.l = 0; continue; } } d.p.addScaledVector(d.v, dt); _q1.setFromUnitVectors(_t.set(0, 0, 1), dn); o.compose(d.p, _q1, _s.set(d.s, d.s, d.k ? d.s * (1.3 + sp * .55) : d.s * (1.6 + sp * .8))); this.drops.setMatrixAt(i, o); }
    this.f = (this.f | 0) + 1; this.drops.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.D; i++) { const d = this.dd[i]; if (!d.m) continue; if (d.t < 1 || this.dirty) { d.t = Math.min(1, d.t + dt * (d.r || 2.2)); const k = d.s * (.35 + .65 * Math.sqrt(d.t)); o.copy(d.m).scale(_s.set(k, k, k)); this.dec.setMatrixAt(i, o); this.dec.instanceMatrix.needsUpdate = true; } } this.dirty = false;
    for (let i = this.gibs.length - 1; i >= 0; i--) { const g = this.gibs[i]; g.t += dt; if (g.t > 45) { this.drop(i); continue; } if (g.sl) continue; g.v.y -= 9.8 * dt; const n = V3(); if (moveSphere(z, g.m.position, dn.copy(g.v).multiplyScalar(dt), g.r, n)) { const vn = g.v.dot(n); if (vn < 0) { if (vn < -1.2) { snd.splat(g.m.position, .35); this.decal(_t.copy(g.m.position).addScaledVector(n, -g.r).clone(), n, rand(.25, .55)); } g.v.addScaledVector(n, -vn * 1.28); } g.v.multiplyScalar(1 - 3.5 * dt); g.w.multiplyScalar(1 - 4 * dt); if (g.v.lengthSq() < .06 && g.t > 1) g.sl = 1; } g.m.rotation.x += g.w.x * dt; g.m.rotation.y += g.w.y * dt; g.m.rotation.z += g.w.z * dt; if ((g.d -= dt) < 0 && g.t < 1.2) { g.d = .05; this.spray(g.m.position, 1, .6); } }
  }
}
const _o = new THREE.Matrix4();
