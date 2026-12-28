import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WILD } from '../contracts';
import type { TreasureDef, TreasureKind } from '../contracts';
import { portrait } from './animals/portrait';
import { tint } from './trash';

export const V = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, flatShading: true });
export const part = (g: THREE.BufferGeometry, hex: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, top = hex) =>
  tint(g, hex, top).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
export const B = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const C = (r: number, h: number, n = 12, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n);

/** Every find stands on y = 0 and faces +Z. */
export function treasureGeo(kind: TreasureKind): THREE.BufferGeometry {
  switch (kind) {
    case 'tv': return mergeGeometries([part(B(1.1, 0.85, 0.7), 0xa8572f, 0, 0.6), part(B(0.75, 0.6, 0.05), 0x86c7c4, -0.1, 0.62, 0.36), part(C(0.05, 0.06), 0xf3e2b8, 0.42, 0.8, 0.37, 1.57), part(C(0.02, 0.7, 5), 0xd8d8d8, -0.2, 1.3, 0, 0, 0, 0.5), part(C(0.02, 0.7, 5), 0xd8d8d8, 0.2, 1.3, 0, 0, 0, -0.5)]);
    case 'bike': return mergeGeometries([part(new THREE.TorusGeometry(0.42, 0.05, 6, 18), 0x2d2f33, -0.62, 0.45), part(new THREE.TorusGeometry(0.42, 0.05, 6, 18), 0x2d2f33, 0.62, 0.45), part(B(0.95, 0.07, 0.07), 0x2f9c95, 0, 0.85), part(B(0.75, 0.07, 0.07), 0x2f9c95, -0.25, 0.6, 0, 0, 0, 0.75), part(B(0.75, 0.07, 0.07), 0x2f9c95, 0.25, 0.62, 0, 0, 0, -0.75), part(B(0.07, 0.75, 0.07), 0x2f9c95, 0.55, 0.8, 0, 0, 0, 0.2), part(B(0.07, 0.06, 0.6), 0x2d2f33, 0.47, 1.17), part(B(0.3, 0.09, 0.2), 0x7b4a2d, -0.4, 1.0)]);
    case 'fridge': return mergeGeometries([part(B(0.95, 1.7, 0.8), 0xe9efe6, 0, 0.85), part(B(0.97, 0.03, 0.82), 0x8b9c98, 0, 1.2), part(B(0.05, 0.35, 0.06), 0x9aa7a8, 0.36, 1.42, 0.42), part(B(0.05, 0.5, 0.06), 0x9aa7a8, 0.36, 0.85, 0.42)]);
    case 'robot': return mergeGeometries([part(B(0.7, 0.75, 0.5), 0x7fb0c4, 0, 0.75), part(B(0.55, 0.45, 0.45), 0xd9e2e4, 0, 1.4), part(C(0.08, 0.05), 0xffd35c, -0.13, 1.44, 0.24, 1.57), part(C(0.08, 0.05), 0xffd35c, 0.13, 1.44, 0.24, 1.57), part(C(0.02, 0.3, 5), 0x555c62, 0, 1.75), part(new THREE.IcosahedronGeometry(0.07, 1), 0xe85c3f, 0, 1.92), part(B(0.16, 0.6, 0.2), 0x5c8799, -0.46, 0.8), part(B(0.16, 0.6, 0.2), 0x5c8799, 0.46, 0.8), part(B(0.2, 0.4, 0.3), 0x5c8799, -0.18, 0.2), part(B(0.2, 0.4, 0.3), 0x5c8799, 0.18, 0.2)]);
    case 'guitar': return mergeGeometries([part(C(0.36, 0.14, 16), 0xc9742e, 0, 0.42, 0, 1.57), part(C(0.28, 0.14, 16), 0xc9742e, 0, 0.86, 0, 1.57), part(C(0.1, 0.02, 12), 0x3a241a, 0, 0.74, 0.08, 1.57), part(B(0.1, 0.9, 0.06), 0x5a3a26, 0, 1.45, 0.04), part(B(0.17, 0.24, 0.05), 0x3a241a, 0, 1.98, 0.04)]);
    case 'phone': return mergeGeometries([part(B(0.62, 1.35, 0.26), 0x2c4a63, 0, 0.72, 0, -0.12), part(B(0.46, 0.4, 0.05), 0xb9dd7a, 0, 1.02, 0.11, -0.12), part(B(0.22, 0.09, 0.05), 0xe9efe6, 0, 0.73, 0.15, -0.12), ...Array.from({ length: 12 }, (_, i) => part(B(0.12, 0.075, 0.05), 0xe9efe6, -0.16 + (i % 3) * 0.16, 0.6 - Math.floor(i / 3) * 0.115, 0.165 + Math.floor(i / 3) * 0.013, -0.12)), part(C(0.05, 0.3, 8), 0x1f3447, 0.23, 1.52, -0.08)]);
    case 'camera': return mergeGeometries([part(B(1.15, 0.7, 0.42), 0x2f3236, 0, 0.42), part(B(1.17, 0.18, 0.44), 0xcfd4d3, 0, 0.7), part(B(0.36, 0.2, 0.36), 0xcfd4d3, 0, 0.86), part(C(0.29, 0.3, 20), 0x191b1e, 0, 0.4, 0.32, 1.57), part(C(0.2, 0.03, 20), 0x6fa9c9, 0, 0.4, 0.48, 1.57), part(C(0.08, 0.1, 10), 0xc94a35, 0.4, 0.83), part(C(0.1, 0.08, 10), 0x8b9597, -0.4, 0.82), part(B(0.2, 0.1, 0.03), 0xf3e2b8, 0.38, 0.7, 0.23)]);
    case 'clock': return mergeGeometries([part(B(0.8, 1.5, 0.36), 0x7a4a2a, 0, 0.85), part(new THREE.CylinderGeometry(0.4, 0.4, 0.36, 24, 1, false, 0, Math.PI), 0x8d5732, 0, 1.6, 0, 1.57, 1.57, 0), part(B(1, 0.14, 0.46), 0x5a3620, 0, 0.09), part(C(0.32, 0.04, 28), 0xfaf1d8, 0, 1.45, 0.19, 1.57), part(new THREE.TorusGeometry(0.33, 0.035, 8, 28), 0xe8b63c, 0, 1.45, 0.2), part(B(0.04, 0.2, 0.02), 0x23292c, 0.075, 1.4, 0.23, 0, 0, 1), part(B(0.03, 0.26, 0.02), 0x23292c, 0.1, 1.4, 0.23, 0, 0, 1.1), part(B(0.46, 0.6, 0.02), 0x3a241a, 0, 0.7, 0.185), part(C(0.015, 0.42, 6), 0xe8b63c, 0.05, 0.8, 0.21, 0, 0, 0.18), part(C(0.1, 0.03, 16), 0xffd86b, 0.09, 0.56, 0.21, 1.57)]);
    case 'typewriter': return mergeGeometries([part(B(1.2, 0.24, 1), 0x2d5a57, 0, 0.14), part(B(1.1, 0.42, 0.45), 0x35706b, 0, 0.42, -0.24), part(C(0.1, 1.35, 14), 0x23292c, 0, 0.72, -0.26, 0, 0, 1.57), part(C(0.15, 0.08, 14), 0xcfd4d3, 0.7, 0.72, -0.26, 0, 0, 1.57), part(C(0.15, 0.08, 14), 0xcfd4d3, -0.7, 0.72, -0.26, 0, 0, 1.57), part(B(0.78, 0.7, 0.02), 0xfaf4e4, 0, 1.08, -0.34, -0.18), ...[0, 1, 2, 3].map((i) => part(B(0.5 - (i % 2) * 0.12, 0.03, 0.02), 0x6b7376, -0.05, 1.28 - i * 0.12, -0.365 + i * 0.022, -0.18)), ...Array.from({ length: 21 }, (_, i) => part(C(0.055, 0.06, 10), 0xf3e9cf, -0.45 + (i % 7) * 0.15, 0.3, 0.06 + Math.floor(i / 7) * 0.16))]);
    case 'globe': return mergeGeometries([part(C(0.4, 0.1, 24, 0.3), 0x7a4a2a, 0, 0.05), part(C(0.05, 0.36, 10), 0xe8b63c, 0, 0.26), part(new THREE.TorusGeometry(0.62, 0.03, 8, 30, Math.PI), 0xe8b63c, 0, 0.98, 0, 0, 0, 1.97), part(new THREE.IcosahedronGeometry(0.55, 3), 0x4d9ac4, 0, 0.98, 0, 0, 0, 0, 0x6db4d6), ...([[0.1, 0.25, 0.42, 0.24], [-0.28, 0.05, 0.4, 0.2], [0.3, -0.12, 0.36, 0.22], [-0.05, -0.32, 0.36, 0.15], [-0.1, 0.45, 0.14, 0.18], [0.42, 0.2, -0.12, 0.2], [-0.42, -0.1, -0.12, 0.22]] as const).map(([x, y, z, r]) => part(new THREE.IcosahedronGeometry(r, 1).scale(1, 0.8, 1), 0x7fb04a, x, 0.98 + y, z)), part(new THREE.TorusGeometry(0.1, 0.018, 6, 18), 0xd23a2c, 0.12, 1.27, 0.55, -0.45)]);
    case 'radio': return mergeGeometries([part(B(1.35, 0.8, 0.45), 0xc9563a, 0, 0.44), part(B(1.37, 0.08, 0.47), 0xf3e2b8, 0, 0.82), part(C(0.26, 0.04, 24), 0xf3e2b8, -0.34, 0.42, 0.23, 1.57), part(C(0.21, 0.05, 24), 0x3a2f2a, -0.34, 0.42, 0.24, 1.57), part(B(0.52, 0.2, 0.03), 0xffe9ad, 0.32, 0.58, 0.23), part(B(0.02, 0.18, 0.03), 0xd23a2c, 0.4, 0.58, 0.245), ...[0.14, 0.34, 0.54].map((x) => part(C(0.065, 0.07, 12), 0xf3e2b8, x, 0.27, 0.25, 1.57)), part(C(0.016, 1, 6), 0xdfe5e6, 0.42, 1.24, -0.1, 0, 0, -0.35), part(new THREE.TorusGeometry(0.42, 0.035, 6, 16, Math.PI), 0x5a3620, -0.1, 0.84)]);
    case 'fossil': { const bone = 0xe6d8b8, dark = 0xb39a72; return mergeGeometries([part(B(1.5, 0.12, 0.9), 0x6e5a45, 0, 0.06), part(new THREE.IcosahedronGeometry(0.42, 1).scale(0.95, 0.9, 1), bone, -0.32, 0.95, 0, 0, 0, 0, 0xf4ead2), part(B(0.85, 0.36, 0.5), bone, 0.3, 0.92, 0, 0, 0, -0.08), part(B(0.95, 0.17, 0.44), dark, 0.2, 0.45, 0, 0, 0, -0.24), part(new THREE.IcosahedronGeometry(0.13, 1), 0x2a211a, -0.1, 1.08, 0.33), part(new THREE.IcosahedronGeometry(0.06, 1), 0x2a211a, 0.6, 1.0, 0.25), part(C(0.05, 0.5, 8), 0x4a4d50, -0.35, 0.35), ...Array.from({ length: 6 }, (_, i) => part(new THREE.ConeGeometry(0.05, 0.2, 5), 0xfffaf0, 0.02 + i * 0.13, 0.68, 0.21, Math.PI)), ...Array.from({ length: 5 }, (_, i) => part(new THREE.ConeGeometry(0.045, 0.16, 5), 0xfffaf0, 0.08 + i * 0.13, 0.52 - i * 0.03, 0.2)), ...[0, 1, 2].map((i) => part(new THREE.ConeGeometry(0.09, 0.26, 5), dark, -0.5 - i * 0.12, 1.32 - i * 0.16, 0, 0, 0, 0.5 + i * 0.4))]); }
    case 'ufo': return mergeGeometries([part(new THREE.SphereGeometry(0.85, 28, 12).scale(1, 0.24, 1), 0xaeb9c4, 0, 0.78, 0, 0, 0, 0.12, 0xe4ebef), part(new THREE.TorusGeometry(0.8, 0.06, 8, 30).rotateX(Math.PI / 2), 0x6f7d8c, 0, 0.78, 0, 0, 0, 0.12), part(new THREE.SphereGeometry(0.4, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0x7fe0c4, -0.02, 0.92, 0, 0, 0, 0.12, 0xc9fff0), part(new THREE.IcosahedronGeometry(0.15, 1), 0x7dbb4a, -0.04, 1.06), ...Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2, x = Math.cos(a) * 0.66; return part(new THREE.IcosahedronGeometry(0.065, 1), i % 2 ? 0xffd35c : 0xff7a5c, x, 0.68 + x * 0.12, Math.sin(a) * 0.66); }), ...[0, 1, 2].map((i) => { const a = (i / 3) * Math.PI * 2 + 0.5; return part(C(0.03, 0.62, 6), 0x6f7d8c, Math.cos(a) * 0.42, 0.33, Math.sin(a) * 0.42, Math.sin(a) * -0.25, 0, Math.cos(a) * 0.25); })]);
    case 'bell': return mergeGeometries([part(new THREE.LatheGeometry([[0, 1.32], [0.16, 1.3], [0.27, 1.16], [0.32, 0.8], [0.4, 0.58], [0.54, 0.44], [0.55, 0.38], [0.44, 0.4]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 28), 0xb4792a, 0, 0, 0, 0, 0, 0, 0xf0c65a), part(new THREE.TorusGeometry(0.415, 0.025, 6, 28).rotateX(Math.PI / 2), 0xffdf8c, 0, 0.58), part(new THREE.IcosahedronGeometry(0.11, 1), 0x4a3a22, 0, 0.36), part(B(0.13, 1.75, 0.16), 0x8d4b2f, -0.75, 0.87), part(B(0.13, 1.75, 0.16), 0x8d4b2f, 0.75, 0.87), part(B(1.95, 0.14, 0.24), 0xa4573a, 0, 1.72), part(C(0.04, 0.4, 8), 0x4a3a22, 0, 1.48)]);
    default: return mergeGeometries([part(B(1.1, 0.55, 0.7), 0x8a5a33, 0, 0.3), part(C(0.35, 1.1, 14), 0xa06a3c, 0, 0.58, 0, 0, 0, 1.57), part(B(0.09, 0.62, 0.74), 0xe8b63c, -0.4, 0.31), part(B(0.09, 0.62, 0.74), 0xe8b63c, 0.4, 0.31), part(B(0.2, 0.22, 0.06), 0xffd86b, 0, 0.55, 0.37)]);
  }
}

/** A bee that faces -Z. */
export function beeGeo(): THREE.BufferGeometry {
  const wing = (s: number) => part(new THREE.CircleGeometry(0.13, 8).scale(1, 0.6, 1).rotateX(-1.2), 0xf4fbff, s * 0.12, 0.13, 0.02, 0, 0, s * 0.5);
  return mergeGeometries([part(new THREE.IcosahedronGeometry(0.11, 2).scale(0.85, 0.85, 1.25), 0xffc21f, 0, 0, 0), part(new THREE.TorusGeometry(0.095, 0.022, 5, 10), 0x2a1f12, 0, 0, 0.03), part(new THREE.TorusGeometry(0.08, 0.02, 5, 10), 0x2a1f12, 0, 0, 0.09), part(new THREE.IcosahedronGeometry(0.065, 2).scale(1, 1, 1), 0x2a1f12, 0, 0, -0.14), wing(-1), wing(1)]);
}

/** Pictures for the collection, drawn once by a small renderer of its own. */
export function portraits(treasures: readonly TreasureDef[], size = 168): string[] {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size, false); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 0.1, 50), sun = new THREE.DirectionalLight(0xfff0d8, 3.4), box = new THREE.Box3(), ball = new THREE.Sphere();
  sun.position.set(2, 4, 5); scene.add(sun, new THREE.HemisphereLight(0xdcefff, 0xa58d6a, 1.9));
  // Shares nothing with the main renderer, so its copies can be thrown away afterwards.
  const material = V.clone();
  const out = treasures.map((t) => {
    const mesh = new THREE.Mesh(treasureGeo(t.kind), material);
    scene.add(mesh); mesh.rotation.y = -0.45; mesh.updateMatrixWorld(); box.setFromObject(mesh).getBoundingSphere(ball);
    camera.position.set(ball.center.x, ball.center.y + ball.radius * 1.6, ball.center.z + ball.radius * 4.6); camera.lookAt(ball.center);
    renderer.render(scene, camera); scene.remove(mesh); mesh.geometry.dispose();
    return renderer.domElement.toDataURL();
  });
  for (const who of WILD) {
    const o = who === 'bees' ? new THREE.Mesh(beeGeo(), material) : portrait[who]().root;
    scene.add(o); o.rotation.y = Math.PI - 0.5; o.updateMatrixWorld(true); box.setFromObject(o, true).getBoundingSphere(ball);
    camera.position.set(ball.center.x, ball.center.y + ball.radius * 0.7, ball.center.z + ball.radius * 3.7); camera.lookAt(ball.center);
    renderer.render(scene, camera); scene.remove(o); out.push(renderer.domElement.toDataURL());
  }
  material.dispose(); renderer.dispose(); renderer.forceContextLoss();
  return out;
}
