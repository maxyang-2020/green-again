import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry, noise2 } from '../levels/noise';
import { NOISE_GLSL, patch } from './glsl';

/**
 * Garbage models. Vertex attributes: color (white parts take the instance colour)
 * and aMat = (roughness, wrinkle strength, dirt).
 */
type Mat = [number, number, number];
const PLASTIC: Mat = [0.34, 0.1, 0.35], BAG: Mat = [0.27, 1, 0.15], CARD: Mat = [0.92, 0.16, 0.5], METAL: Mat = [0.38, 0.06, 0.75], RUBBER: Mat = [0.88, 0.08, 0.6], WOOD: Mat = [0.9, 0.12, 0.55], CLOTH: Mat = [0.95, 0.4, 0.6], PAPER: Mat = [0.85, 0.5, 0.3];
const W = 0xffffff;
/** While true, makers build the far version with a fraction of the triangles. */
let far = false;
const seg = (n: number) => (far ? Math.max(5, Math.round(n * 0.42)) : n);

function piece(geo: THREE.BufferGeometry, hex: number, mat: Mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
  const n = g.attributes.position.count, c = new THREE.Color(hex), col = new Float32Array(n * 3), m = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c.toArray(col, i * 3); m.set(mat, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aMat', new THREE.BufferAttribute(m, 3));
  return g;
}
/** Moves vertices, then smooths normals across shared ones. */
function warp(geo: THREE.BufferGeometry, f: (v: THREE.Vector3) => void, smooth = true) {
  let g = geo; g.deleteAttribute('uv');
  if (smooth) { g.deleteAttribute('normal'); g = mergeVertices(g, 1e-3); }
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); f(v); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals();
  return g;
}
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cyl = (r: number, h: number, n = 14, r2 = r, open = false) => new THREE.CylinderGeometry(r2, r, h, seg(n), 1, open);

/** A tied bin bag: saggy belly, pleats gathering into the knot, two loose ears. */
function bag(seed: number, wide: number, tall: number, lean: number) {
  const body = warp(new THREE.SphereGeometry(0.5, far ? 8 : 18, far ? 5 : 11), (v) => {
    const t = v.y + 0.5, a = Math.atan2(v.z, v.x);
    const gather = Math.max(0, (t - 0.5) / 0.5);
    const pleat = Math.sin(a * 9 + seed) * 0.09 * gather + Math.sin(a * 5 + seed * 2.3) * 0.05 * (1 - gather * 0.4);
    const dent = (noise2(Math.cos(a) * 1.7 + seed * 5, Math.sin(a) * 1.7 + t * 2.6) - 0.5) * 0.4;
    const belly = 1 + 0.2 * Math.sin((1 - t) * 2.6) - gather ** 2 * 0.42;
    const k = belly * (1 + pleat + dent);
    v.x = v.x * k * wide + lean * t * t; v.z = v.z * k * wide;
    v.y = Math.max(-0.28, v.y + gather ** 3 * 0.12) * tall + 0.28 * tall;
  });
  const top = 0.88 * tall, x = lean;
  const ear = (s: number) => warp(new THREE.ConeGeometry(0.15, 0.3, 7, 2, true), (v) => { v.z *= 0.45; v.x += Math.sin(v.y * 14) * 0.02; });
  if (far) return piece(body, W, BAG);
  return mergeGeometries([piece(body, W, BAG), piece(new THREE.TorusGeometry(0.055, 0.03, 6, 9), W, BAG, x, top, 0, 1.4),
    piece(ear(1), W, BAG, x - 0.1, top + 0.12, 0, Math.PI, 0.4, -0.7), piece(ear(2), W, BAG, x + 0.1, top + 0.12, 0.02, Math.PI, -0.5, 0.75)]);
}

function tyre() {
  const g = new THREE.LatheGeometry([[0.24, -0.1], [0.3, -0.14], [0.42, -0.14], [0.47, -0.1], [0.485, 0], [0.47, 0.1], [0.42, 0.14], [0.3, 0.14], [0.24, 0.1], [0.27, 0], [0.24, -0.1]].map(([x, y]) => new THREE.Vector2(x, y)), 22);
  if (far) return piece(new THREE.TorusGeometry(0.37, 0.12, 5, 10).rotateX(Math.PI / 2), 0x2a2b2e, RUBBER, 0, 0.14, 0);
  const lugs = Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * Math.PI * 2; return piece(box(0.05, 0.22, 0.055), 0x1d1e20, RUBBER, Math.cos(a) * 0.475, 0.14, Math.sin(a) * 0.475, 0, -a, 0); });
  return mergeGeometries([piece(g, 0x313236, RUBBER, 0, 0.14, 0), ...lugs]);
}

function carton(open: boolean) {
  const w = 0.82, h = 0.56, d = 0.62, t = 0.025, y = h / 2, K = 0xb98d5b, IN = 0x8a6540, parts: THREE.BufferGeometry[] = [];
  if (open) {
    parts.push(piece(box(w, t, d), IN, CARD, 0, t, 0), piece(box(w, h, t), K, CARD, 0, y, d / 2), piece(box(w, h, t), K, CARD, 0, y, -d / 2), piece(box(t, h, d), K, CARD, w / 2, y, 0), piece(box(t, h, d), K, CARD, -w / 2, y, 0));
    const flap = (fw: number, fd: number, x: number, z: number, rx: number, rz: number) => parts.push(piece(box(fw, t, fd), 0xc79e6b, CARD, x, h + 0.02, z, rx, 0, rz));
    flap(w, 0.28, 0, d / 2 + 0.11, 0.75, 0); flap(w, 0.28, 0, -d / 2 - 0.12, -0.45, 0); flap(0.3, d * 0.95, w / 2 + 0.13, 0, 0, -0.35); flap(0.3, d * 0.95, -w / 2 - 0.1, 0, 0, 0.95);
    parts.push(piece(box(0.3, 0.05, 0.24), 0xe7e2d5, PAPER, -0.12, 0.3, 0.05, 0.3, 0.5, 0.2), piece(box(0.22, 0.2, 0.2), 0x5b7f9a, PLASTIC, 0.2, 0.24, -0.08, 0.4, 0.3, 0.3));
  } else {
    parts.push(piece(warp(new THREE.BoxGeometry(w, h, d, far ? 1 : 3, far ? 1 : 2, far ? 1 : 3), (v) => { const n = noise2(v.x * 3 + 4, v.z * 3 + v.y * 2) - 0.5; v.y += v.y > 0 ? n * 0.14 - 0.05 : 0; v.x += n * 0.05; }, false), K, CARD, 0, y, 0));
    parts.push(piece(box(0.09, 0.012, d + 0.01), 0xdcc79a, PLASTIC, 0, h - 0.03, 0), piece(box(0.09, 0.24, 0.012), 0xdcc79a, PLASTIC, 0, h - 0.16, d / 2 + 0.004));
  }
  if (far) return mergeGeometries(parts);
  // Shipping label and the "this way up" bars.
  parts.push(piece(box(0.24, 0.17, 0.012), 0xf0ece0, PAPER, -0.22, 0.3, d / 2 + 0.014), piece(box(0.16, 0.02, 0.014), 0x3b3a38, PAPER, -0.22, 0.33, d / 2 + 0.016), piece(box(0.12, 0.02, 0.014), 0x3b3a38, PAPER, -0.24, 0.28, d / 2 + 0.016),
    piece(box(0.03, 0.13, 0.012), 0x6b4527, CARD, 0.24, 0.18, d / 2 + 0.014), piece(box(0.03, 0.13, 0.012), 0x6b4527, CARD, 0.3, 0.18, d / 2 + 0.014));
  return mergeGeometries(parts);
}

function drum() {
  if (far) return piece(cyl(0.34, 0.94, 18), W, METAL, 0, 0.33, 0, 0, 0, Math.PI / 2);
  const s = [[0, 0], [0.3, 0], [0.33, 0.02], [0.32, 0.05], [0.32, 0.29], [0.345, 0.31], [0.345, 0.34], [0.32, 0.36], [0.315, 0.62], [0.345, 0.64], [0.345, 0.67], [0.32, 0.69], [0.32, 0.92], [0.335, 0.95], [0.3, 0.955], [0.295, 0.92], [0, 0.92]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(s, 18).toNonIndexed(); g.computeVertexNormals();
  const body = warp(g, (v) => { if (v.x > 0.2 && v.y > 0.3 && v.y < 0.75) v.x -= 0.09 * Math.cos((v.y - 0.52) * 6); });
  return mergeGeometries([piece(body, W, METAL, 0.46, 0.33, 0, 0, 0, Math.PI / 2), piece(cyl(0.05, 0.03, 10), 0x2c2c2c, METAL, -0.47, 0.44, 0.1, 0, 0, Math.PI / 2), piece(cyl(0.323, 0.2, 18, 0.323, true), 0xe9dfc6, PAPER, 0.24, 0.33, 0, 0, 0, Math.PI / 2)]);
}

function bottle() {
  if (far) return piece(cyl(0.12, 0.6, 11, 0.09, true), 0xc4d6d2, PLASTIC, 0, 0.12, 0, 0, 0, Math.PI / 2);
  const s = [[0, 0], [0.1, 0], [0.13, 0.03], [0.13, 0.13], [0.118, 0.15], [0.13, 0.17], [0.13, 0.36], [0.118, 0.38], [0.13, 0.4], [0.12, 0.47], [0.05, 0.6], [0.045, 0.64]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = warp(new THREE.LatheGeometry(s, 11), (v) => { if (v.y > 0.16 && v.y < 0.42 && v.z > 0) v.z *= 0.62; });
  return mergeGeometries([piece(g, 0xb9d6d8, [0.12, 0.35, 0.1], 0.3, 0.12, 0, 0, 0, Math.PI / 2), piece(cyl(0.133, 0.15, 11, 0.133, true).scale(1, 1, 0.82), W, PLASTIC, 0.03, 0.12, -0.01, 0, 0, Math.PI / 2), piece(cyl(0.055, 0.06, 9), 0x2f6fb5, PLASTIC, -0.36, 0.12, 0, 0, 0, Math.PI / 2)]);
}
function can() {
  if (far) return piece(cyl(0.12, 0.42, 11), W, METAL, 0, 0.12, 0, 0, 0, Math.PI / 2);
  const s = [[0, 0.02], [0.1, 0], [0.13, 0.04], [0.13, 0.38], [0.105, 0.43], [0.1, 0.42], [0, 0.41]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = warp(new THREE.LatheGeometry(s, 12), (v) => { const k = Math.sin((v.y / 0.42) * Math.PI); v.x *= 1 - 0.3 * k * (v.z > 0 ? 1 : 0.4); v.z += 0.06 * k; });
  return mergeGeometries([piece(g, W, [0.24, 0.3, 0.2], 0.2, 0.12, 0, 0, 0, Math.PI / 2), piece(cyl(0.108, 0.02, 12), 0xd2d6d8, METAL, -0.225, 0.12, 0, 0, 0, Math.PI / 2), piece(cyl(0.125, 0.02, 12), 0xd2d6d8, METAL, 0.18, 0.12, 0, 0, 0, Math.PI / 2)]);
}
function pallet() {
  const P = [0x9a7a54, 0x8b6c49, 0xa88860, 0x7f6344];
  return mergeGeometries([...[-0.42, -0.21, 0, 0.21, 0.42].map((z, i) => piece(box(i === 3 ? 0.7 : 1.15, 0.035, 0.14), P[i % 4], WOOD, i === 3 ? -0.2 : 0, 0.17, z, 0, i === 1 ? 0.08 : 0, 0)), ...[-0.5, 0, 0.5].map((x, i) => piece(box(0.1, 0.12, 1.0), P[(i + 1) % 4], WOOD, x, 0.09, 0)), ...[-0.42, 0.42].map((z) => piece(box(1.15, 0.03, 0.12), P[2], WOOD, 0, 0.015, z))]);
}
function crate() {
  const w = 0.68, d = 0.48, h = 0.38, parts: THREE.BufferGeometry[] = [piece(box(w, 0.03, d), W, PLASTIC, 0, 0.03, 0)];
  for (const y of far ? [0.12, 0.34] : [0.05, 0.2, 0.36]) parts.push(...[-1, 1].flatMap((s) => [piece(box(w, y === 0.36 ? 0.07 : 0.045, 0.03), W, PLASTIC, 0, y, (s * d) / 2), piece(box(0.03, y === 0.36 ? 0.07 : 0.045, d), W, PLASTIC, (s * w) / 2, y, 0)]));
  if (!far) for (let i = 0; i <= 5; i++) parts.push(...[-1, 1].map((s) => piece(box(0.03, h, 0.025), W, PLASTIC, -w / 2 + (i * w) / 5, h / 2, (s * d) / 2)));
  if (!far) for (let i = 1; i < 4; i++) parts.push(...[-1, 1].map((s) => piece(box(0.025, h, 0.03), W, PLASTIC, (s * w) / 2, h / 2, -d / 2 + (i * d) / 4)));
  return mergeGeometries(parts);
}
function washer() {
  if (far) return mergeGeometries([piece(box(0.86, 0.94, 0.74), 0xe2e3dd, METAL, 0, 0.47, 0), piece(new THREE.CircleGeometry(0.27, 8), 0x39464d, PLASTIC, 0, 0.42, 0.38)]);
  return mergeGeometries([piece(box(0.86, 0.92, 0.74), 0xdedfd9, METAL, 0, 0.46, 0), piece(new THREE.TorusGeometry(0.26, 0.045, 8, 20), 0xb4bcc0, METAL, 0, 0.42, 0.38), piece(new THREE.SphereGeometry(0.24, 14, 6, 0, 6.3, 0, 1.1), 0x27343c, [0.08, 0, 0.1], 0, 0.42, 0.25, Math.PI / 2),
    piece(box(0.82, 0.13, 0.02), 0xc4c9c8, PLASTIC, 0, 0.83, 0.375), piece(cyl(0.045, 0.05, 12), 0x596468, PLASTIC, 0.28, 0.83, 0.4, Math.PI / 2), piece(box(0.22, 0.07, 0.02), 0x1f2a2d, PLASTIC, -0.22, 0.83, 0.39), piece(box(0.88, 0.03, 0.76), 0xf0f0ea, METAL, 0, 0.93, 0), piece(cyl(0.035, 0.5, 8), 0x6d7376, RUBBER, 0.25, 0.75, -0.42, 0.9)]);
}
/** The red plastic stool every street stall owns. */
function stool() {
  const legs = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => piece(box(0.09, 0.44, 0.09), W, PLASTIC, x * 0.2, 0.21, z * 0.2, z * -0.1, 0, x * 0.1));
  if (far) return mergeGeometries([...legs, piece(box(0.44, 0.09, 0.44), W, PLASTIC, 0, 0.43, 0)]);
  return mergeGeometries([...legs, piece(box(0.44, 0.045, 0.44), W, PLASTIC, 0, 0.45, 0), piece(box(0.4, 0.09, 0.4), W, PLASTIC, 0, 0.41, 0), piece(cyl(0.05, 0.004, 12), 0x3c1512, PLASTIC, 0, 0.475, 0), ...[-1, 1].flatMap((s) => [piece(box(0.38, 0.035, 0.03), W, PLASTIC, 0, 0.17, s * 0.215), piece(box(0.03, 0.035, 0.38), W, PLASTIC, s * 0.215, 0.17, 0)])]);
}
function monitor() {
  return mergeGeometries([piece(box(0.72, 0.58, 0.16), 0xb9b3a2, PLASTIC, 0, 0.32, 0.18), piece(warp(new THREE.BoxGeometry(0.62, 0.5, 0.38), (v) => { if (v.z < 0) { v.x *= 0.62; v.y *= 0.66; } }, false), 0xa39d8d, PLASTIC, 0, 0.33, -0.08), piece(warp(new THREE.PlaneGeometry(0.56, 0.42, 6, 5), (v) => { v.z = 0.03 * (1 - (v.x / 0.28) ** 2) * (1 - (v.y / 0.21) ** 2); }), 0x1c2a2c, [0.07, 0, 0.2], -0.03, 0.34, 0.262), piece(box(0.03, 0.03, 0.02), 0x7fae52, PLASTIC, 0.3, 0.09, 0.265), piece(box(0.4, 0.05, 0.3), 0x8f8a7c, PLASTIC, 0, 0.02, 0.02)]);
}
function bucket() {
  if (far) return piece(cyl(0.2, 0.42, 16, 0.25, true), W, PLASTIC, 0, 0.21, 0);
  return mergeGeometries([piece(cyl(0.2, 0.42, 16, 0.25, true), W, PLASTIC, 0, 0.21, 0), piece(cyl(0.195, 0.4, 16, 0.24, true).scale(-1, 1, 1), W, PLASTIC, 0, 0.21, 0), piece(new THREE.TorusGeometry(0.25, 0.018, 5, 18), W, PLASTIC, 0, 0.42, 0, Math.PI / 2), piece(cyl(0.21, 0.02, 16), 0xe9e4d4, PLASTIC, 0, 0.17, 0), piece(new THREE.TorusGeometry(0.26, 0.012, 4, 14, Math.PI), 0x8d9396, METAL, 0, 0.41, 0, 0.9), piece(cyl(0.232, 0.16, 16, 0.24, true), 0xf0ead8, PAPER, 0, 0.23, 0)]);
}
/** Flattened cardboard, buckled. */
function sheet() {
  return mergeGeometries([piece(warp(new THREE.BoxGeometry(1.15, 0.025, 0.8, far ? 3 : 8, 1, far ? 1 : 5), (v) => { v.y += Math.sin(v.x * 4.2) * 0.07 + (noise2(v.x * 3, v.z * 3) - 0.5) * 0.12 + (v.x > 0.3 ? (v.x - 0.3) * 0.5 : 0); }, false), 0xb48a5b, CARD, 0, 0.08, 0), piece(box(0.3, 0.02, 0.2), 0xe8e1cf, PAPER, -0.2, 0.09, 0.1, 0, 0.1, -0.15)]);
}
function mattress() {
  const g = warp(new THREE.BoxGeometry(1.7, 0.24, 1.0, far ? 3 : 12, far ? 1 : 2, far ? 1 : 7), (v) => { const q = Math.cos(v.x * 14) * Math.cos(v.z * 14); if (Math.abs(v.y) > 0.1) v.y += Math.sign(v.y) * q * 0.018; v.y += -(v.x * v.x) * 0.14 + 0.1; if (Math.abs(v.x) > 0.8) v.y *= 0.96; });
  return mergeGeometries([piece(g, 0xcdc6b4, CLOTH, 0, 0.12, 0), piece(warp(new THREE.CircleGeometry(0.22, 12), (v) => { v.x *= 1 + noise2(v.x * 9, v.y * 9) * 0.5; }), 0x9a7f57, CLOTH, 0.25, 0.375, 0.1, -Math.PI / 2)]);
}
function paperBall(seed: number) {
  return piece(warp(new THREE.IcosahedronGeometry(0.15, far ? 0 : 2), (v) => { v.multiplyScalar(0.72 + noise2(v.x * 19 + seed, v.y * 19 + v.z * 23) * 0.55); }, true).toNonIndexed(), 0xe6e1d3, PAPER, 0, 0.1, 0);
}
function wrapper() {
  return piece(warp(new THREE.PlaneGeometry(0.42, 0.3, far ? 1 : 5, far ? 1 : 4), (v) => { v.z = Math.sin(v.x * 13 + v.y * 6) * 0.03 + noise2(v.x * 9, v.y * 9) * 0.09; }), W, [0.2, 0.9, 0.1], 0, 0.02, 0, -Math.PI / 2);
}

const BAGS = [0x17191c, 0x1c1e22, 0x24272b, 0x15171a, 0xd9dad6, 0xe8e6de, 0x2b5c8c, 0x7fa3b8, 0xc98f9b, 0x2d6b4e];
const LOUD = [0xc23a2e, 0x2a62a5, 0xe0a526, 0x2f8a5b, 0xe4e0d4, 0xd4602c, 0x3a3d42];
export interface Litter { make: () => THREE.BufferGeometry; weight: number; colors: number[]; shadow: boolean; size: number; }
/** size is the usual scale on the heap; weights sum to 100. */
export const LITTER: Litter[] = [
  { make: () => bag(1.3, 1, 1, 0.05), weight: 17, colors: BAGS, shadow: true, size: 1.0 },
  { make: () => bag(4.1, 1.22, 0.74, 0.22), weight: 13, colors: BAGS, shadow: true, size: 1.0 },
  { make: () => carton(true), weight: 6, colors: [0xffffff], shadow: true, size: 0.95 },
  { make: () => carton(false), weight: 7, colors: [0xffffff, 0xf0e4d2, 0xe2d6c4], shadow: true, size: 0.9 },
  { make: sheet, weight: 7, colors: [0xffffff, 0xeadcc6], shadow: false, size: 0.95 },
  { make: tyre, weight: 4, colors: [0xffffff], shadow: true, size: 1.05 },
  { make: drum, weight: 3, colors: [0x2f6796, 0xa8402f, 0x4a6b52, 0xc08a2d], shadow: true, size: 1.05 },
  { make: bottle, weight: 11, colors: LOUD, shadow: false, size: 1.0 },
  { make: can, weight: 9, colors: LOUD, shadow: false, size: 0.95 },
  { make: pallet, weight: 3, colors: [0xffffff, 0xddd2c4], shadow: true, size: 1.05 },
  { make: crate, weight: 5, colors: [0x2a62a5, 0xc23a2e, 0x2f8a5b, 0xe0a526, 0x55595e], shadow: true, size: 0.95 },
  { make: washer, weight: 2, colors: [0xffffff], shadow: true, size: 1.0 },
  { make: stool, weight: 3, colors: [0xc7352b, 0xc7352b, 0x2a62a5, 0x3a8a68], shadow: true, size: 1.15 },
  { make: monitor, weight: 2, colors: [0xffffff], shadow: true, size: 1.0 },
  { make: bucket, weight: 3, colors: LOUD, shadow: true, size: 1.05 },
  { make: mattress, weight: 1, colors: [0xffffff, 0xd6dde2], shadow: true, size: 1.0 },
  { make: () => paperBall(3), weight: 2, colors: [0xffffff, 0xf2e6c4], shadow: false, size: 1.1 },
  { make: wrapper, weight: 2, colors: LOUD, shadow: false, size: 1.2 },
];
let cache: THREE.BufferGeometry[] | null = null;
export const litterGeometries = () => (cache ??= LITTER.map((l) => l.make()));
let farCache: THREE.BufferGeometry[] | null = null;
export function farLitterGeometries(): THREE.BufferGeometry[] {
  if (!farCache) { far = true; farCache = LITTER.map((l) => l.make()); far = false; }
  return farCache;
}
export function pickLitter(r: number): number {
  let t = r * 100;
  for (let i = 0; i < LITTER.length; i++) if ((t -= LITTER[i].weight) < 0) return i;
  return 0;
}
export const litterColor = (i: number, r: number, out = new THREE.Color()) => out.set(LITTER[i].colors[Math.floor(r * LITTER[i].colors.length)]);

/** One material for every model: gloss per part, crinkles, grime that collects low down. */
export function litterMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 1 });
  patch(mat, 'litter', {}, (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMat; varying vec3 vMat; varying vec3 vO;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat; vO = position;\n#ifdef USE_INSTANCING\nvO.xz += fract(instanceMatrix[3].xz) * 9.0;\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE_GLSL}varying vec3 vMat; varying vec3 vO;
        float crinkle(vec3 p) { float a = vnoise(p.xy * 7.0 + p.z * 5.0), b = vnoise(p.zy * 13.0 + p.x * 9.0); return abs(a - 0.5) + abs(b - 0.5) * 0.6; }`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float grime = vnoise(vO.xz * 4.0 + vO.y * 3.0) * 0.6 + vnoise(vO.xy * 11.0 + vO.z * 7.0) * 0.4;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.115, 0.075, 0.045), smoothstep(0.48, 0.8, grime) * vMat.z * 0.8);
        diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(-0.05, 0.4, vO.y));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(max(vMat.x, smoothstep(24.0, 70.0, length(vViewPosition)) * 0.75) + (grime - 0.5) * 0.35 * vMat.z, 0.05, 1.0);')
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        // Crinkles fade with distance, otherwise highlights turn into sparkle.
        float crisp = vMat.y * (1.0 - smoothstep(28.0, 62.0, length(vViewPosition)));
        if (crisp > 0.1) {
          float e = 0.012, c0 = crinkle(vO);
          vec3 g = vec3(crinkle(vO + vec3(e, 0, 0)), crinkle(vO + vec3(0, e, 0)), crinkle(vO + vec3(0, 0, e))) - c0;
          normal = normalize(normal - (viewMatrix * vec4(g, 0.0)).xyz * (0.075 / e) * crisp);
        }`);
  });
  return mat;
}

/** A domed pile of small pieces, about 1.7 x 0.5 x 1.0, for the hopper and the bucket. */
export function pileGeometry(): THREE.BufferGeometry {
  const rand = mulberry(66), kinds = [0, 1, 3, 7, 8, 10, 12, 14, 4, 16, 17], parts: THREE.BufferGeometry[] = [], c = new THREE.Color(), o = new THREE.Object3D();
  for (let i = 0; i < 46; i++) {
    const k = kinds[i % kinds.length], g = (i % 2 ? farLitterGeometries() : litterGeometries())[k].clone(), a = rand() * 6.28, r = Math.sqrt(rand());
    o.position.set(Math.cos(a) * r * 0.74, 0.34 * (1 - r * r) - 0.08, Math.sin(a) * r * 0.4);
    o.rotation.set(rand() * 1.4 - 0.7, rand() * 6.28, rand() * 1.4 - 0.7); o.scale.setScalar(0.3 + rand() * 0.16); o.updateMatrix(); g.applyMatrix4(o.matrix);
    litterColor(k, rand(), c); const q = g.attributes.color;
    for (let v = 0; v < q.count; v++) q.setXYZ(v, q.getX(v) * c.r, q.getY(v) * c.g, q.getZ(v) * c.b);
    parts.push(g);
  }
  parts.push(piece(new THREE.SphereGeometry(1, 14, 6, 0, 6.3, 0, 1.57).scale(0.84, 0.26, 0.48), 0x2c2622, CLOTH));
  return mergeGeometries(parts);
}
