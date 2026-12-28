import * as THREE from 'three';

/**
 * Animals with one continuous skin. A body is a list of soft shapes that melt into each other. They become a mesh once,
 * bones bend it afterwards, so there are no seams between belly, neck and legs. Eyes, nose, ears and clothes are part of
 * the same mesh, which keeps an animal at one draw call.
 */

export type V3 = [number, number, number];
export interface Blob { a: V3; b: V3; ra: number; rb: number; bone: string }
export type Joints = Record<string, { at: V3; parent?: string }>;
export interface Extra { bone: string; geo: THREE.BufferGeometry; color: number }
export interface Shape {
  joints: Joints; blobs: Blob[]; extras: Extra[];
  /** Size of the sampling grid in metres. */
  cell: number;
  coat(x: number, y: number, z: number, n: THREE.Vector3, bone: string, out: THREE.Color): void;
}

const MELT = 34, FAR = 0.2;
const MATERIAL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });

export const tube = (bone: string, a: V3, b: V3, ra: number, rb = ra): Blob => ({ a, b, ra, rb, bone });
export const sides = <T>(f: (s: number, n: 'L' | 'R') => T[]): T[] => [...f(-1, 'L'), ...f(1, 'R')];
export const ramp = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** A detail in standing coordinates. */
export const add = (bone: string, geo: THREE.BufferGeometry, color: number, at: V3, turn: V3 = [0, 0, 0]): Extra =>
  ({ bone, color, geo: geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)).setPosition(...at)) });
export const egg = (r: number, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 12, 8).scale(sx, sy, sz);
/** Upright ear with a soft tip, `w` and `d` are half sizes. */
export const ear = (w: number, h: number, d: number) => new THREE.LatheGeometry([[0, 0], [1, 0], [0.93, 0.22], [0.74, 0.5], [0.5, 0.75], [0.26, 0.93], [0.1, 0.99], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y)), 14).scale(w, h, d);
/** Dark eye with a highlight. `eye` is the bone that blinks. */
export const eye = (r: number, at: V3, s: number, turn = 0.38): Extra[] => [
  add('eyes', egg(r, 0.9, 1.15, 0.6), 0x20130d, at, [0, -s * turn, 0]), add('eyes', egg(r * 0.31), 0xffffff, [at[0] + r * 0.32 - s * r * 0.1, at[1] + r * 0.5, at[2] - r * 0.58]),
];

function reach(o: Blob, x: number, y: number, z: number): number {
  const dx = o.b[0] - o.a[0], dy = o.b[1] - o.a[1], dz = o.b[2] - o.a[2], px = x - o.a[0], py = y - o.a[1], pz = z - o.a[2];
  const t = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz || 1)));
  const qx = px - dx * t, qy = py - dy * t, qz = pz - dz * t;
  return Math.sqrt(qx * qx + qy * qy + qz * qz) - (o.ra + (o.rb - o.ra) * t);
}

/** Surface nets: one vertex per crossed cell, pulled onto the surface. */
function build({ joints, blobs, extras, cell: s, coat }: Shape): THREE.BufferGeometry {
  const names = Object.keys(joints), lo: V3 = [9, 9, 9], hi: V3 = [-9, -9, -9];
  for (const o of blobs) for (const i of [0, 1, 2]) { lo[i] = Math.min(lo[i], o.a[i] - o.ra, o.b[i] - o.rb); hi[i] = Math.max(hi[i], o.a[i] + o.ra, o.b[i] + o.rb); }
  const o = lo.map((v) => v - 0.09) as V3, n = [0, 1, 2].map((i) => Math.ceil((hi[i] + 0.09 - o[i]) / s)), sx = n[0] + 1, sy = n[1] + 1, field = new Float32Array(sx * sy * (n[2] + 1)), at = (i: number, j: number, k: number) => i + sx * (j + sy * k);
  // Every shape only touches the grid around itself.
  for (const b of blobs) {
    const r = Math.max(b.ra, b.rb) + 0.13, from = [0, 1, 2].map((i) => Math.max(0, Math.floor((Math.min(b.a[i], b.b[i]) - r - o[i]) / s))), to = [0, 1, 2].map((i) => Math.min(n[i], Math.ceil((Math.max(b.a[i], b.b[i]) + r - o[i]) / s)));
    for (let k = from[2]; k <= to[2]; k++) for (let j = from[1]; j <= to[1]; j++) for (let i = from[0]; i <= to[0]; i++) { const d = reach(b, o[0] + i * s, o[1] + j * s, o[2] + k * s); if (d < FAR) field[at(i, j, k)] += Math.exp(-d * MELT); }
  }
  for (let i = 0; i < field.length; i++) field[i] = field[i] ? -Math.log(field[i]) / MELT : FAR;
  const slot = new Int32Array(field.length).fill(-1), pos: number[] = [], index: number[] = [], c8 = new Float32Array(8);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) {
    let inside = 0; for (let q = 0; q < 8; q++) { c8[q] = field[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (c8[q] < 0) inside++; }
    if (!inside || inside === 8) continue;
    let x = 0, y = 0, z = 0, c = 0;
    for (let q = 0; q < 8; q++) for (const bit of [1, 2, 4]) { if (q & bit || c8[q] < 0 === c8[q | bit] < 0) continue; const t = c8[q] / (c8[q] - c8[q | bit]); x += (q & 1) + (bit === 1 ? t : 0); y += ((q >> 1) & 1) + (bit === 2 ? t : 0); z += (q >> 2) + (bit === 4 ? t : 0); c++; }
    slot[at(i, j, k)] = pos.length / 3; pos.push(o[0] + (i + x / c) * s, o[1] + (j + y / c) * s, o[2] + (k + z / c) * s);
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => flip ? index.push(a, c, b, a, d, c) : index.push(a, b, c, a, c, d);
  for (let k = 1; k < n[2]; k++) for (let j = 1; j < n[1]; j++) for (let i = 1; i < n[0]; i++) {
    const v = field[at(i, j, k)] < 0;
    if (v !== field[at(i + 1, j, k)] < 0) quad(slot[at(i, j - 1, k - 1)], slot[at(i, j, k - 1)], slot[at(i, j, k)], slot[at(i, j - 1, k)], !v);
    if (v !== field[at(i, j + 1, k)] < 0) quad(slot[at(i - 1, j, k - 1)], slot[at(i - 1, j, k)], slot[at(i, j, k)], slot[at(i, j, k - 1)], !v);
    if (v !== field[at(i, j, k + 1)] < 0) quad(slot[at(i - 1, j - 1, k)], slot[at(i, j - 1, k)], slot[at(i, j, k)], slot[at(i - 1, j, k)], !v);
  }

  const normal: number[] = [], color: number[] = [], bones: number[] = [], weights: number[] = [], nrm = new THREE.Vector3(), tint = new THREE.Color(), skinned = pos.length / 3;
  for (let v = 0; v < skinned; v++) {
    let x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    const near = blobs.filter((b) => reach(b, x, y, z) < FAR), e = 0.004;
    const skin = (px: number, py: number, pz: number) => { let sum = 0; for (const b of near) sum += Math.exp(-reach(b, px, py, pz) * MELT); return -Math.log(sum) / MELT; };
    for (let r = 0; r < 2; r++) { const d = skin(x, y, z); nrm.set(skin(x + e, y, z) - d, skin(x, y + e, z) - d, skin(x, y, z + e) - d).normalize(); if (!r) { x -= nrm.x * d; y -= nrm.y * d; z -= nrm.z * d; } }
    pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z; normal.push(nrm.x, nrm.y, nrm.z);
    const pull = new Map<string, number>(); for (const b of near) pull.set(b.bone, Math.max(pull.get(b.bone) ?? 0, Math.exp(-Math.max(0, reach(b, x, y, z)) * 26)));
    const top = [...pull].sort((a, b) => b[1] - a[1]).slice(0, 4), total = top.reduce((sum, t) => sum + t[1] ** 2, 0);
    for (let i = 0; i < 4; i++) { bones.push(top[i] ? names.indexOf(top[i][0]) : 0); weights.push(top[i] ? top[i][1] ** 2 / total : 0); }
    coat(x, y, z, nrm, top[0][0], tint); color.push(tint.r, tint.g, tint.b);
  }
  for (const x of extras) {
    const base = pos.length / 3, p = x.geo.attributes.position, q = x.geo.attributes.normal, id = names.indexOf(x.bone); tint.set(x.color);
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); normal.push(q.getX(i), q.getY(i), q.getZ(i)); color.push(tint.r, tint.g, tint.b); bones.push(id, 0, 0, 0); weights.push(1, 0, 0, 0); }
    for (let i = 0; i < (x.geo.index?.count ?? p.count); i++) index.push(base + (x.geo.index?.getX(i) ?? i));
  }
  const g = new THREE.BufferGeometry(); g.setIndex(index); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bones, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4)); return g;
}

/** One animal. Pose it by turning `bone`, starting from `rest()` every frame. */
export class Critter {
  readonly root = new THREE.Group();
  readonly bone: Record<string, THREE.Bone> = {};
  private readonly list: THREE.Bone[] = [];
  private readonly home: THREE.Vector3[] = [];
  private readonly was: { p: THREE.Vector3; q: THREE.Quaternion }[] = [];
  private now = ''; private fade = 1;

  constructor(shape: Shape, geometry: THREE.BufferGeometry) {
    for (const [name, { at, parent }] of Object.entries(shape.joints)) {
      const b = (this.bone[name] = new THREE.Bone()), p = parent ? shape.joints[parent].at : [0, 0, 0];
      b.position.set(at[0] - p[0], at[1] - p[1], at[2] - p[2]); (parent ? this.bone[parent] : this.root).add(b);
      this.list.push(b); this.home.push(b.position.clone()); this.was.push({ p: b.position.clone(), q: new THREE.Quaternion() });
    }
    this.root.updateMatrixWorld(true);
    const skin = new THREE.SkinnedMesh(geometry, MATERIAL); skin.castShadow = skin.receiveShadow = true; this.root.add(skin); skin.bind(new THREE.Skeleton(this.list), new THREE.Matrix4());
    // Roomy enough for every pose, so nothing has to be measured again.
    skin.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0), 1.9);
  }
  /** Back to the standing pose. A different `name` starts a short blend from whatever the animal was doing. */
  rest(name: string) {
    if (name !== this.now) { this.list.forEach((b, i) => { this.was[i].p.copy(b.position); this.was[i].q.copy(b.quaternion); }); this.fade = this.now ? 0 : 1; this.now = name; }
    this.list.forEach((b, i) => { b.position.copy(this.home[i]); b.rotation.set(0, 0, 0); });
  }
  /** Call after posing. */
  settle(dt: number, seconds = 0.28) {
    if (this.fade >= 1) return; this.fade = Math.min(1, this.fade + dt / seconds); const k = 1 - ramp(0, 1, this.fade);
    this.list.forEach((b, i) => { b.position.lerp(this.was[i].p, k); b.quaternion.slerp(this.was[i].q, k); });
  }
  blink(time: number) { this.bone.eyes.scale.y = time % 3.7 < 0.13 ? 0.12 : 1; }
}

/** The skin is made once per kind and shared. */
export function species(make: () => Shape): () => Critter {
  let ready: { shape: Shape; geometry: THREE.BufferGeometry } | undefined;
  return () => { if (!ready) { const shape = make(); ready = { shape, geometry: build(shape) }; } return new Critter(ready.shape, ready.geometry); };
}
