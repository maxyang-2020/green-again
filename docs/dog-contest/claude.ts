import * as THREE from 'three';

/**
 * One continuous skin. The body is described by soft shapes that melt into each other, turned into a mesh once,
 * and then bent by bones, so there are no seams between belly, neck and legs.
 */

type V3 = [number, number, number];
interface Blob { a: V3; b: V3; ra: number; rb: number; bone: string; flat?: V3 }

/** Joints of the standing dog. It faces -Z. */
const JOINTS: Record<string, { at: V3; parent?: string }> = {
  hips: { at: [0, 0.68, 0.3] },
  chest: { at: [0, 0.72, -0.1], parent: 'hips' },
  neck: { at: [0, 0.86, -0.36], parent: 'chest' },
  head: { at: [0, 1.08, -0.5], parent: 'neck' },
  earL: { at: [-0.15, 1.3, -0.46], parent: 'head' }, earR: { at: [0.15, 1.3, -0.46], parent: 'head' },
  tail: { at: [0, 0.84, 0.52], parent: 'hips' }, tip: { at: [0, 1.0, 0.61], parent: 'tail' },
};
for (const [n, s] of [['L', -1], ['R', 1]] as const) Object.assign(JOINTS, {
  [`arm${n}`]: { at: [s * 0.15, 0.6, -0.3], parent: 'chest' }, [`paw${n}`]: { at: [s * 0.15, 0.3, -0.29], parent: `arm${n}` },
  [`thigh${n}`]: { at: [s * 0.15, 0.62, 0.36], parent: 'hips' }, [`shin${n}`]: { at: [s * 0.165, 0.38, 0.3], parent: `thigh${n}` }, [`foot${n}`]: { at: [s * 0.165, 0.2, 0.47], parent: `shin${n}` },
});

const both = (f: (s: number, n: string) => Blob[]) => [...f(-1, 'L'), ...f(1, 'R')];
const BLOBS: Blob[] = [
  { a: [0, 0.7, 0.32], b: [0, 0.71, 0.1], ra: 0.225, rb: 0.22, bone: 'hips' },
  { a: [0, 0.71, 0.05], b: [0, 0.7, -0.24], ra: 0.225, rb: 0.265, bone: 'chest' },
  { a: [0, 0.8, -0.3], b: [0, 1.02, -0.44], ra: 0.215, rb: 0.19, bone: 'neck' },
  // Skull, cheeks, muzzle.
  { a: [0, 1.13, -0.5], b: [0, 1.14, -0.54], ra: 0.245, rb: 0.235, bone: 'head' },
  { a: [-0.1, 1.05, -0.57], b: [0.1, 1.05, -0.57], ra: 0.16, rb: 0.16, bone: 'head' },
  { a: [0, 1.045, -0.68], b: [0, 1.035, -0.85], ra: 0.115, rb: 0.08, bone: 'head' },
  // Bushy tail, curled over the back.
  { a: [0, 0.84, 0.48], b: [0, 1.0, 0.61], ra: 0.08, rb: 0.105, bone: 'tail' },
  { a: [0, 1.0, 0.61], b: [0, 1.15, 0.58], ra: 0.105, rb: 0.115, bone: 'tip' },
  { a: [0, 1.15, 0.58], b: [0, 1.22, 0.46], ra: 0.115, rb: 0.105, bone: 'tip' },
  { a: [0, 1.22, 0.46], b: [0, 1.15, 0.33], ra: 0.105, rb: 0.075, bone: 'tip' },
  { a: [0, 1.15, 0.33], b: [0, 1.08, 0.33], ra: 0.07, rb: 0.035, bone: 'tip' },
  ...both((s, n) => [
    { a: [s * 0.13, 0.64, -0.29], b: [s * 0.15, 0.4, -0.28], ra: 0.125, rb: 0.082, bone: `arm${n}` },
    { a: [s * 0.15, 0.36, -0.28], b: [s * 0.15, 0.08, -0.29], ra: 0.078, rb: 0.062, bone: `paw${n}` },
    { a: [s * 0.15, 0.062, -0.3], b: [s * 0.15, 0.056, -0.38], ra: 0.075, rb: 0.068, bone: `paw${n}` },
    { a: [s * 0.13, 0.62, 0.36], b: [s * 0.165, 0.42, 0.31], ra: 0.17, rb: 0.105, bone: `thigh${n}` },
    { a: [s * 0.165, 0.38, 0.32], b: [s * 0.165, 0.22, 0.46], ra: 0.088, rb: 0.058, bone: `shin${n}` },
    { a: [s * 0.165, 0.2, 0.46], b: [s * 0.165, 0.07, 0.42], ra: 0.058, rb: 0.06, bone: `foot${n}` },
    { a: [s * 0.165, 0.06, 0.42], b: [s * 0.165, 0.056, 0.33], ra: 0.072, rb: 0.068, bone: `foot${n}` },
  ]),
];

function reach(o: Blob, x: number, y: number, z: number): number {
  const f = o.flat, fx = f?.[0] ?? 1, fy = f?.[1] ?? 1, fz = f?.[2] ?? 1;
  const dx = (o.b[0] - o.a[0]) * fx, dy = (o.b[1] - o.a[1]) * fy, dz = (o.b[2] - o.a[2]) * fz, px = (x - o.a[0]) * fx, py = (y - o.a[1]) * fy, pz = (z - o.a[2]) * fz;
  const t = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)));
  return Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - (o.ra + (o.rb - o.ra) * t);
}
/** Left and right legs only melt into the body, never into each other. */
function skin(x: number, y: number, z: number): number {
  let sum = 0;
  for (const o of BLOBS) { const d = reach(o, x, y, z); if (d < 0.3) sum += Math.exp(-d * 34); }
  return sum ? -Math.log(sum) / 34 : 0.3;
}

const FUR = new THREE.Color(0xf2a640), DEEP = new THREE.Color(0xdb8730), CREAM = new THREE.Color(0xfff0d6);
const ramp = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

function coat(x: number, y: number, z: number, n: THREE.Vector3, bone: string, out: THREE.Color) {
  let cream = ramp(-0.15, -0.65, n.y) * 0.95, deep = ramp(0.45, 1, n.y) * 0.5;
  if (bone === 'chest' || bone === 'neck') cream = Math.max(cream, ramp(-0.35, -0.8, n.z) * ramp(1.0, 0.9, y));
  if (bone === 'head') {
    // Light muzzle and cheeks, darker crown, pale spots above the eyes.
    cream = Math.max(cream, ramp(-0.68, -0.74, z) * ramp(1.13, 1.08, y), ramp(1.09, 1.02, y) * ramp(-0.42, -0.52, z), ramp(0.055, 0.03, Math.hypot(Math.abs(x) - 0.09, (y - 1.262) * 1.3)) * ramp(-0.55, -0.65, z) * 0.9);
  }
  if (bone.startsWith('paw') || bone.startsWith('foot')) { cream = Math.max(cream, ramp(0.24, 0.15, y)); deep = 0; }
  if (bone === 'tail' || bone === 'tip') { const l = Math.hypot(y - 1.08, z - 0.45); cream = Math.max(cream * 0.4, ramp(0.18, 0.09, l), ramp(0.42, 0.36, z)); };
  return out.copy(FUR).lerp(DEEP, deep).lerp(CREAM, cream);
}

/** Surface nets: one vertex per crossed cell, pulled onto the surface. */
function buildSkin(names: string[]): THREE.BufferGeometry {
  const s = 0.036, o: V3 = [-0.42, -0.06, -1.02], n: V3 = [24, 46, 52].map((v) => v) as V3, sx = n[0] + 1, sy = n[1] + 1, field = new Float32Array(sx * sy * (n[2] + 1)), at = (i: number, j: number, k: number) => i + sx * (j + sy * k);
  for (let k = 0; k <= n[2]; k++) for (let j = 0; j <= n[1]; j++) for (let i = 0; i <= n[0]; i++) field[at(i, j, k)] = skin(o[0] + i * s, o[1] + j * s, o[2] + k * s);
  const slot = new Int32Array(field.length).fill(-1), pos: number[] = [], index: number[] = [];
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) {
    let x = 0, y = 0, z = 0, c = 0;
    const edge = (i0: number, j0: number, k0: number, i1: number, j1: number, k1: number) => { const a = field[at(i + i0, j + j0, k + k0)], b = field[at(i + i1, j + j1, k + k1)]; if (a < 0 === b < 0) return; const t = a / (a - b); x += i0 + (i1 - i0) * t; y += j0 + (j1 - j0) * t; z += k0 + (k1 - k0) * t; c++; };
    for (const p of [0, 1]) for (const q of [0, 1]) { edge(0, p, q, 1, p, q); edge(p, 0, q, p, 1, q); edge(p, q, 0, p, q, 1); }
    if (c) { slot[at(i, j, k)] = pos.length / 3; pos.push(o[0] + (i + x / c) * s, o[1] + (j + y / c) * s, o[2] + (k + z / c) * s); }
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => flip ? index.push(a, c, b, a, d, c) : index.push(a, b, c, a, c, d);
  for (let k = 1; k < n[2]; k++) for (let j = 1; j < n[1]; j++) for (let i = 1; i < n[0]; i++) {
    const v = field[at(i, j, k)] < 0;
    if (v !== field[at(i + 1, j, k)] < 0) quad(slot[at(i, j - 1, k - 1)], slot[at(i, j, k - 1)], slot[at(i, j, k)], slot[at(i, j - 1, k)], !v);
    if (v !== field[at(i, j + 1, k)] < 0) quad(slot[at(i - 1, j, k - 1)], slot[at(i - 1, j, k)], slot[at(i, j, k)], slot[at(i, j, k - 1)], !v);
    if (v !== field[at(i, j, k + 1)] < 0) quad(slot[at(i - 1, j - 1, k)], slot[at(i, j - 1, k)], slot[at(i, j, k)], slot[at(i - 1, j, k)], !v);
  }
  const count = pos.length / 3, normal = new Float32Array(count * 3), color = new Float32Array(count * 3), bones = new Uint16Array(count * 4), weights = new Float32Array(count * 4), nrm = new THREE.Vector3(), c = new THREE.Color();
  for (let v = 0; v < count; v++) {
    let x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2]; const e = 0.004;
    for (let r = 0; r < 2; r++) { const d = skin(x, y, z); nrm.set(skin(x + e, y, z) - d, skin(x, y + e, z) - d, skin(x, y, z + e) - d).normalize(); if (!r) { x -= nrm.x * d; y -= nrm.y * d; z -= nrm.z * d; } }
    pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z; nrm.toArray(normal, v * 3);
    const pull = new Map<string, number>(); for (const b of BLOBS) { const d = reach(b, x, y, z); pull.set(b.bone, Math.max(pull.get(b.bone) ?? 0, Math.exp(-Math.max(0, d) * 26))); }
    const top = [...pull].sort((a, b) => b[1] - a[1]).slice(0, 4), total = top.reduce((sum, t) => sum + t[1] ** 2, 0);
    top.forEach(([bone, w], i) => { bones[v * 4 + i] = names.indexOf(bone); weights[v * 4 + i] = w ** 2 / total; });
    coat(x, y, z, nrm, top[0][0], c).toArray(color, v * 3);
  }
  const g = new THREE.BufferGeometry(); g.setIndex(index); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(normal, 3)); g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4)); return g;
}

export function createDog(): { root: THREE.Group; pose(name: 'stand' | 'sit' | 'run', time: number): void } {
  const root = new THREE.Group(), names = Object.keys(JOINTS), bone: Record<string, THREE.Bone> = {};
  for (const name of names) {
    const { at, parent } = JOINTS[name], b = (bone[name] = new THREE.Bone()), p = parent ? JOINTS[parent].at : [0, 0, 0];
    b.position.set(at[0] - p[0], at[1] - p[1], at[2] - p[2]); (parent ? bone[parent] : root).add(b);
  }
  root.updateMatrixWorld(true);
  const fur = new THREE.SkinnedMesh(buildSkin(names), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }));
  fur.castShadow = fur.receiveShadow = true; fur.frustumCulled = false; root.add(fur); fur.bind(new THREE.Skeleton(names.map((n) => bone[n])), new THREE.Matrix4());

  // Things that sit on the skin, given in standing coordinates.
  const on = (name: string, g: THREE.BufferGeometry, color: number, at: V3, roughness = 0.5, turn: V3 = [0, 0, 0]) => {
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness })), j = JOINTS[name].at; m.position.set(at[0] - j[0], at[1] - j[1], at[2] - j[2]); m.rotation.set(...turn); m.castShadow = true; bone[name].add(m); return m;
  };
  const ball = (r: number, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 18, 12).scale(sx, sy, sz);
  const lids: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    lids.push(on('head', ball(0.043, 0.9, 1.15, 0.6), 0x20130d, [s * 0.108, 1.165, -0.742], 0.18, [0, -s * 0.38, 0]));
    const glint = on('head', ball(0.013), 0xffffff, [s * 0.108 + 0.014, 1.186, -0.768], 0.3); (glint.material as THREE.MeshStandardMaterial).emissive.set(0xffffff); lids.push(glint);
  }
  on('head', ball(0.05, 1.15, 0.8, 0.8), 0x20130d, [0, 1.085, -0.905], 0.25);
  // Upright ears with a soft tip and a paler inside.
  const ear = (w: number, h: number, d: number) => new THREE.LatheGeometry([[0, 0], [1, 0], [0.93, 0.22], [0.74, 0.5], [0.5, 0.75], [0.26, 0.93], [0.1, 0.99], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y)), 20).scale(w, h, d);
  for (const [n, s] of [['L', -1], ['R', 1]] as const) {
    on(`ear${n}`, ear(0.115, 0.27, 0.06), 0xe8963a, [s * 0.145, 1.27, -0.47], 0.88, [-0.08, -s * 0.3, -s * 0.24]);
    on(`ear${n}`, ear(0.07, 0.185, 0.03), 0xf6c0a4, [s * 0.157, 1.285, -0.508], 0.9, [-0.08, -s * 0.3, -s * 0.24]);
  }
  // Smile: two short curves that meet under the nose.
  for (const s of [-1, 1]) on('head', new THREE.TorusGeometry(0.042, 0.0075, 6, 12, Math.PI * 0.8), 0x4a2a1c, [s * 0.04, 1.03, -0.9 + 0.012], 0.8, [0.25, s * -0.55, Math.PI + 0.3]);
  const tongue = on('head', new THREE.CapsuleGeometry(0.03, 0.05, 4, 10).scale(1, 1, 0.4), 0xee7a8a, [0, 0.965, -0.875], 0.5, [0.25, 0, 0]);
  // Kerchief: a soft ring with a rounded triangle hanging in front.
  on('neck', new THREE.TorusGeometry(0.218, 0.036, 10, 32).scale(1, 1, 1.35), 0xd8352a, [0, 0.862, -0.372], 0.75, [Math.PI / 2 - 0.55, 0, 0]);
  const flap = new THREE.PlaneGeometry(1, 1, 14, 10), p = flap.attributes.position;
  for (let i = 0; i < p.count; i++) { const v = 0.5 - p.getY(i), w = 0.175 * Math.sqrt(1 - v * 0.97) * (1 - v * 0.55), x = p.getX(i) * 2 * w; p.setXYZ(i, x, -v * 0.24, x * x * 3.4 - Math.sin(v * Math.PI) * 0.025); }
  flap.rotateY(Math.PI); for (let i = 0; i < p.count; i++) p.setZ(i, -p.getZ(i)); flap.computeVertexNormals();
  const cloth = on('neck', flap, 0xe0402f, [0, 0.785, -0.578], 0.75, [0.12, 0, 0]); (cloth.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;

  const rest = Object.fromEntries(names.map((n) => [n, bone[n].position.clone()]));
  function pose(name: 'stand' | 'sit' | 'run', time: number) {
    for (const n of names) { bone[n].rotation.set(0, 0, 0); bone[n].position.copy(rest[n]); }
    const blink = time % 3.7 < 0.13 ? 0.12 : 1; for (const l of lids) l.scale.y = blink;
    tongue.visible = name !== 'stand';
    const wag = Math.sin(time * (name === 'stand' ? 7 : 13));
    bone.tail.rotation.set(0, 0, wag * 0.28); bone.tip.rotation.z = wag * 0.2;
    if (name === 'sit') {
      const breath = Math.sin(time * 2.6) * 0.012;
      // Rump on the ground, back upright, front legs straight below the chest.
      bone.hips.position.set(0, 0.285, 0.26); bone.hips.rotation.x = 0.82; bone.chest.rotation.x = -0.08 + breath; bone.neck.rotation.x = -0.36; bone.head.rotation.set(-0.36, 0, Math.sin(time * 0.9) * 0.13);
      bone.tail.rotation.set(-0.35, 0, wag * 0.4);
      for (const n of ['L', 'R']) {
        const s = n === 'L' ? -1 : 1;
        bone[`arm${n}`].rotation.x = -0.74 - breath; bone[`paw${n}`].rotation.x = 0;
        bone[`thigh${n}`].rotation.set(0.88, 0, s * 0.22); bone[`shin${n}`].rotation.x = -1.5; bone[`foot${n}`].rotation.x = 0.8;
      }
    } else if (name === 'run') {
      const w = time * 13, gather = Math.sin(w);
      bone.hips.position.y += 0.05 + Math.max(0, Math.sin(w + 0.7)) * 0.13; bone.hips.rotation.x = gather * 0.12; bone.chest.rotation.x = -gather * 0.2; bone.neck.rotation.x = 0.2 + gather * 0.1; bone.head.rotation.x = -0.16; bone.tail.rotation.x = 0.35 + gather * 0.2;
      bone.earL.rotation.x = bone.earR.rotation.x = 0.35 + gather * 0.2;
      for (const [n, lag] of [['L', 0], ['R', 0.55]] as const) {
        const f = w + lag, h = w + 2.5 + lag;
        bone[`arm${n}`].rotation.x = Math.sin(f) * 0.85; bone[`paw${n}`].rotation.x = -Math.max(0, Math.cos(f + 0.4)) * 1.15;
        bone[`thigh${n}`].rotation.x = Math.sin(h) * 0.8; bone[`shin${n}`].rotation.x = -Math.max(0, Math.cos(h + 0.4)) * 0.8; bone[`foot${n}`].rotation.x = Math.max(0, Math.cos(h + 0.4)) * 0.8;
      }
    } else { bone.head.rotation.set(Math.sin(time * 1.1) * 0.05, Math.sin(time * 0.7) * 0.22, 0); bone.chest.rotation.x = Math.sin(time * 2.2) * 0.008; }
  }
  pose('stand', 0);
  return { root, pose };
}
