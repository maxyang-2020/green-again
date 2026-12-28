import * as THREE from 'three';
import { add, ear, egg, eye, ramp, sides, species, tube } from './sculpt';
import type { Critter, Joints } from './sculpt';

/** The three animals that use the wildlife ways: leopard cat, Formosan black bear and Formosan serow. All face -Z. */
const c = (hex: number) => new THREE.Color(hex);
const { sin, cos, max, abs, hypot, PI } = Math;
const legs = (f: (s: number, n: 'L' | 'R') => Joints): Joints => ({ ...f(-1, 'L'), ...f(1, 'R') });
const smile = (x: number, y: number, z: number, r: number, color = 0x4a2a1c) => [-1, 1].map((s) => add('head', new THREE.TorusGeometry(r, r * 0.18, 5, 8, PI * 0.8), color, [s * x, y, z], [0.25, s * -0.55, PI + 0.3]));

/* ---------- leopard cat ---------- */
const TAWNY = c(0xdba45c), TAWNY_DARK = c(0xb87f3f), SPOT = c(0x4a2d1a), WHITE = c(0xfff6e6);
export const createLeopardCat = species(() => ({
  cell: 0.026,
  joints: {
    hips: { at: [0, 0.5, 0.28] }, chest: { at: [0, 0.52, -0.08], parent: 'hips' }, neck: { at: [0, 0.6, -0.28], parent: 'chest' }, head: { at: [0, 0.73, -0.4], parent: 'neck' }, eyes: { at: [0, 0.81, -0.62], parent: 'head' }, tail: { at: [0, 0.57, 0.44], parent: 'hips' }, tip: { at: [0, 0.4, 0.7], parent: 'tail' },
    ...legs((s, n) => ({ [`arm${n}`]: { at: [s * 0.1, 0.46, -0.22], parent: 'chest' }, [`paw${n}`]: { at: [s * 0.115, 0.26, -0.22], parent: `arm${n}` }, [`thigh${n}`]: { at: [s * 0.1, 0.46, 0.3], parent: 'hips' }, [`shin${n}`]: { at: [s * 0.125, 0.29, 0.27], parent: `thigh${n}` }, [`foot${n}`]: { at: [s * 0.125, 0.16, 0.38], parent: `shin${n}` } })),
  },
  blobs: [
    tube('hips', [0, 0.51, 0.3], [0, 0.53, 0.06], 0.155, 0.152), tube('chest', [0, 0.53, 0.02], [0, 0.52, -0.2], 0.152, 0.17), tube('neck', [0, 0.59, -0.26], [0, 0.72, -0.38], 0.14, 0.14),
    tube('head', [0, 0.8, -0.43], [0, 0.79, -0.48], 0.195, 0.185), tube('head', [-0.075, 0.735, -0.53], [0.075, 0.735, -0.53], 0.108), tube('head', [-0.028, 0.72, -0.635], [0.028, 0.72, -0.635], 0.055),
    tube('tail', [0, 0.57, 0.42], [0, 0.4, 0.68], 0.064, 0.06), tube('tip', [0, 0.4, 0.7], [0, 0.37, 0.92], 0.06, 0.062), tube('tip', [0, 0.37, 0.92], [0, 0.47, 1.08], 0.062, 0.05),
    ...sides((s, n) => [
      tube(`arm${n}`, [s * 0.1, 0.47, -0.22], [s * 0.115, 0.3, -0.21], 0.085, 0.056), tube(`paw${n}`, [s * 0.115, 0.26, -0.21], [s * 0.115, 0.07, -0.22], 0.053, 0.046), tube(`paw${n}`, [s * 0.115, 0.052, -0.23], [s * 0.115, 0.048, -0.285], 0.056, 0.052),
      tube(`thigh${n}`, [s * 0.095, 0.47, 0.31], [s * 0.125, 0.31, 0.27], 0.12, 0.075), tube(`shin${n}`, [s * 0.125, 0.28, 0.28], [s * 0.125, 0.17, 0.37], 0.062, 0.046), tube(`foot${n}`, [s * 0.125, 0.15, 0.38], [s * 0.125, 0.06, 0.35], 0.045, 0.046), tube(`foot${n}`, [s * 0.125, 0.05, 0.345], [s * 0.125, 0.047, 0.275], 0.055, 0.051),
    ]),
  ],
  extras: [
    ...sides((s) => [
      ...eye(0.046, [s * 0.09, 0.815, -0.65], s, 0.45),
      // Round ears, dark behind with the white spot of the species.
      add('head', ear(0.088, 0.15, 0.036), 0x4a2d1a, [s * 0.118, 0.935, -0.42], [0, -s * 0.25, -s * 0.3]), add('head', ear(0.06, 0.105, 0.022), 0xf6c9b2, [s * 0.121, 0.945, -0.45], [0, -s * 0.25, -s * 0.3]), add('head', egg(0.026, 1, 1, 0.5), 0xfff6e6, [s * 0.139, 1.0, -0.383]),
      ...[-0.2, 0.05, 0.3].map((t) => add('head', new THREE.CylinderGeometry(0.0032, 0.002, 0.14, 4).rotateZ(PI / 2).translate(s * 0.07, 0, 0), 0xfffaf0, [s * 0.06, 0.715, -0.675], [0, s * 0.35, s * -t])),
    ]),
    add('head', egg(0.024, 1.25, 0.8, 0.8), 0xd8737a, [0, 0.752, -0.69]), ...smile(0.022, 0.718, -0.69, 0.024),
  ],
  coat(x, y, z, n, bone, out) {
    let white = ramp(-0.2, -0.7, n.y), dark = 0; const body = bone === 'hips' || bone === 'chest' || bone === 'neck' || bone.startsWith('thigh') || bone.startsWith('arm');
    if (body) {
      // Rows of long spots, each row shifted by half a step.
      const row = Math.round((y - 0.33) / 0.082), dz = ((z + (row & 1) * 0.058) / 0.116) % 1, at = abs((dz + 1.5) % 1 - 0.5) * 0.116;
      dark = ramp(0.036, 0.022, hypot(at * 0.78, y - 0.33 - row * 0.082)) * ramp(-0.55, -0.25, n.y);
      if (abs(x) < 0.03 && n.y > 0.6) dark = 1;
      if (bone === 'chest' || bone === 'neck') white = max(white, ramp(-0.4, -0.8, n.z));
    }
    if (bone === 'head') {
      // White lines beside the nose, dark lines up the forehead, pale cheeks.
      const front = ramp(-0.5, -0.56, z), up = ramp(0.8, 0.84, y); white = max(white, ramp(0.755, 0.72, y) * ramp(-0.42, -0.54, z), ramp(0.017, 0.009, abs(abs(x) - 0.04)) * front * ramp(0.77, 0.8, y));
      dark = max(ramp(0.016, 0.008, abs(abs(x) - 0.072)) * up * ramp(-0.3, -0.36, z), ramp(0.013, 0.006, abs(x)) * up * ramp(-0.3, -0.36, z), ramp(0.014, 0.007, abs(y - 0.775 + (abs(x) - 0.12) * 0.25)) * ramp(0.125, 0.14, abs(x)) * ramp(-0.36, -0.44, z)); if (dark > 0.5) white = 0;
    }
    if (bone === 'tail' || bone === 'tip') { dark = max(ramp(0.25, 0.6, sin(z * 52)) * ramp(-0.5, 0, n.y), ramp(1.03, 1.07, z)); white *= 0.6; }
    if (bone.startsWith('paw') || bone.startsWith('foot') || bone.startsWith('shin')) { dark = ramp(0.55, 0.85, sin(y * 68)) * ramp(0.1, 0.13, y) * 0.9; white = max(white * 0.4, ramp(0.09, 0.05, y) * 0.7); }
    out.copy(TAWNY).lerp(TAWNY_DARK, ramp(0.5, 1, n.y) * 0.5).lerp(WHITE, white).lerp(SPOT, dark);
  },
}));

/* ---------- Formosan black bear ---------- */
const COAL = c(0x2c2829), COAL_LIGHT = c(0x4b4446), MUZZLE = c(0x8a6f58), VEE = c(0xfff0cf);
export const createBear = species(() => ({
  cell: 0.046,
  joints: {
    hips: { at: [0, 0.8, 0.42] }, chest: { at: [0, 0.84, -0.12], parent: 'hips' }, neck: { at: [0, 0.92, -0.5], parent: 'chest' }, head: { at: [0, 1.02, -0.72], parent: 'neck' }, eyes: { at: [0, 1.1, -1.05], parent: 'head' }, tail: { at: [0, 0.9, 0.78], parent: 'hips' },
    ...legs((s, n) => ({ [`arm${n}`]: { at: [s * 0.22, 0.74, -0.38], parent: 'chest' }, [`paw${n}`]: { at: [s * 0.23, 0.4, -0.38], parent: `arm${n}` }, [`thigh${n}`]: { at: [s * 0.2, 0.7, 0.45], parent: 'hips' }, [`shin${n}`]: { at: [s * 0.23, 0.42, 0.42], parent: `thigh${n}` }, [`foot${n}`]: { at: [s * 0.23, 0.22, 0.5], parent: `shin${n}` } })),
  },
  blobs: [
    tube('hips', [0, 0.81, 0.42], [0, 0.84, 0.12], 0.375, 0.375), tube('chest', [0, 0.85, 0], [0, 0.85, -0.34], 0.375, 0.365), tube('neck', [0, 0.92, -0.48], [0, 1.0, -0.66], 0.29, 0.27), tube('tail', [0, 0.92, 0.78], [0, 0.88, 0.84], 0.07),
    tube('head', [0, 1.07, -0.78], [0, 1.06, -0.84], 0.285, 0.27), tube('head', [-0.11, 0.98, -0.86], [0.11, 0.98, -0.86], 0.18), tube('head', [0, 0.97, -1.02], [0, 0.95, -1.14], 0.125, 0.1),
    ...sides((s, n) => [
      tube('head', [s * 0.215, 1.29, -0.74], [s * 0.225, 1.31, -0.73], 0.095), tube(`arm${n}`, [s * 0.2, 0.74, -0.38], [s * 0.23, 0.44, -0.38], 0.18, 0.135), tube(`paw${n}`, [s * 0.23, 0.38, -0.38], [s * 0.23, 0.13, -0.4], 0.13, 0.115), tube(`paw${n}`, [s * 0.23, 0.1, -0.42], [s * 0.23, 0.09, -0.52], 0.122, 0.105),
      tube(`thigh${n}`, [s * 0.18, 0.7, 0.45], [s * 0.23, 0.46, 0.42], 0.24, 0.155), tube(`shin${n}`, [s * 0.23, 0.41, 0.42], [s * 0.23, 0.26, 0.5], 0.14, 0.12), tube(`foot${n}`, [s * 0.23, 0.22, 0.5], [s * 0.23, 0.12, 0.47], 0.115, 0.112), tube(`foot${n}`, [s * 0.23, 0.1, 0.46], [s * 0.23, 0.09, 0.32], 0.12, 0.105),
    ]),
  ],
  extras: [
    ...sides((s, n) => [
      add('eyes', egg(0.056, 1, 1.1, 0.5), 0x9a7f68, [s * 0.128, 1.1, -1.045], [0, -s * 0.35, 0]), ...eye(0.045, [s * 0.128, 1.1, -1.062], s, 0.35), add('head', egg(0.055, 1, 1, 0.35), 0x7d6455, [s * 0.225, 1.305, -0.825], [0, -s * 0.2, 0]),
      ...[-1, 0, 1].map((k) => add(`paw${n}`, new THREE.ConeGeometry(0.014, 0.06, 5).rotateX(-PI / 2 - 0.35), 0xe9dcc4, [s * 0.23 + k * 0.05, 0.06, -0.635])),
    ]),
    add('head', egg(0.055, 1.25, 0.85, 0.75), 0x15100f, [0, 1.0, -1.235]), ...smile(0.04, 0.925, -1.215, 0.042, 0x1d1412),
  ],
  coat(x, y, z, n, bone, out) {
    out.copy(COAL).lerp(COAL_LIGHT, ramp(0.2, 1, n.y) * 0.55);
    if (bone === 'head') out.lerp(MUZZLE, ramp(-0.99, -1.07, z) * 0.9);
    // The V runs from the breastbone up to both shoulders. It shows when the bear sits up.
    if (bone === 'chest' || bone === 'neck' || bone.startsWith('arm')) { const along = -z + max(0, y - 0.56) * 0.5; out.lerp(VEE, ramp(0.075, 0.05, abs(along - 0.33 - abs(x) * 1.15)) * ramp(0.1, -0.1, n.y + n.z * 0.6) * ramp(0.3, 0.26, abs(x)) * (bone.startsWith('arm') ? ramp(0.44, 0.5, y) : 1)); }
  },
}));

/* ---------- Formosan serow ---------- */
const BROWN = c(0x7a5236), BROWN_DARK = c(0x523422), THROAT = c(0xf3c692), HOOF = c(0x2f221b);
export const createSerow = species(() => ({
  cell: 0.035,
  joints: {
    hips: { at: [0, 0.82, 0.34] }, chest: { at: [0, 0.83, -0.1], parent: 'hips' }, neck: { at: [0, 0.94, -0.36], parent: 'chest' }, head: { at: [0, 1.22, -0.56], parent: 'neck' }, eyes: { at: [0, 1.3, -0.68], parent: 'head' }, tail: { at: [0, 0.92, 0.6], parent: 'hips' },
    ...legs((s, n) => ({ [`ear${n}`]: { at: [s * 0.11, 1.34, -0.54], parent: 'head' }, [`arm${n}`]: { at: [s * 0.13, 0.7, -0.28], parent: 'chest' }, [`paw${n}`]: { at: [s * 0.14, 0.38, -0.28], parent: `arm${n}` }, [`thigh${n}`]: { at: [s * 0.13, 0.76, 0.38], parent: 'hips' }, [`shin${n}`]: { at: [s * 0.155, 0.5, 0.34], parent: `thigh${n}` }, [`foot${n}`]: { at: [s * 0.155, 0.33, 0.46], parent: `shin${n}` } })),
  },
  blobs: [
    tube('hips', [0, 0.82, 0.36], [0, 0.82, 0.1], 0.235, 0.232), tube('chest', [0, 0.82, 0.02], [0, 0.83, -0.24], 0.232, 0.25), tube('neck', [0, 0.92, -0.34], [0, 1.18, -0.52], 0.2, 0.15), tube('tail', [0, 0.92, 0.58], [0, 0.82, 0.66], 0.065, 0.045),
    tube('head', [0, 1.28, -0.58], [0, 1.265, -0.68], 0.155, 0.138), tube('head', [0, 1.225, -0.75], [0, 1.19, -0.89], 0.103, 0.082),
    ...sides((s, n) => [
      tube(`arm${n}`, [s * 0.12, 0.72, -0.27], [s * 0.14, 0.42, -0.28], 0.125, 0.07), tube(`paw${n}`, [s * 0.14, 0.38, -0.28], [s * 0.14, 0.1, -0.29], 0.063, 0.054), tube(`paw${n}`, [s * 0.14, 0.06, -0.295], [s * 0.14, 0.055, -0.34], 0.062, 0.056),
      tube(`thigh${n}`, [s * 0.12, 0.77, 0.37], [s * 0.155, 0.53, 0.33], 0.175, 0.095), tube(`shin${n}`, [s * 0.155, 0.5, 0.34], [s * 0.155, 0.35, 0.45], 0.079, 0.06), tube(`foot${n}`, [s * 0.155, 0.32, 0.46], [s * 0.155, 0.1, 0.42], 0.057, 0.053), tube(`foot${n}`, [s * 0.155, 0.06, 0.415], [s * 0.155, 0.055, 0.37], 0.062, 0.056),
    ]),
  ],
  extras: [
    ...sides((s, n) => [
      ...eye(0.04, [s * 0.118, 1.305, -0.712], s, 0.8), add(`ear${n}`, ear(0.07, 0.24, 0.034), 0x6a452d, [s * 0.115, 1.33, -0.54], [0.1, -s * 0.35, -s * 1.1]), add(`ear${n}`, ear(0.045, 0.175, 0.02), 0xf0cfae, [s * 0.13, 1.338, -0.562], [0.1, -s * 0.35, -s * 1.1]),
      // Short horns that lean back, on males and females alike.
      add('head', new THREE.CylinderGeometry(0.02, 0.036, 0.13, 9).translate(0, 0.065, 0), 0x3a2c25, [s * 0.058, 1.4, -0.585], [0.4, 0, -s * 0.12]), add('head', new THREE.ConeGeometry(0.02, 0.13, 9).translate(0, 0.065, 0), 0x55443a, [s * 0.0735, 1.518, -0.534], [0.75, 0, -s * 0.12]),
    ]),
    add('head', egg(0.045, 1.2, 0.8, 0.7), 0x1c1310, [0, 1.225, -0.958]), ...smile(0.03, 1.165, -0.952, 0.03),
  ],
  coat(_x, y, z, n, bone, out) {
    let pale = 0; if (bone === 'neck') pale = ramp(-0.3, -0.75, n.z) * ramp(0.95, 1.05, y); if (bone === 'head') pale = max(ramp(1.2, 1.15, y), ramp(-0.86, -0.92, z) * 0.45);
    out.copy(BROWN).lerp(BROWN_DARK, ramp(0.3, 1, n.y) * 0.55).lerp(THROAT, pale); if (bone.startsWith('paw') || bone.startsWith('foot') || bone.startsWith('shin')) out.lerp(THROAT, 0.18).lerp(HOOF, ramp(0.12, 0.09, y));
  },
}));

/** Walk of anything on four legs. `stride` is the swing of a leg in radians. */
function amble(d: Critter, phase: number, stride: number) {
  const b = d.bone; b.hips.position.y += sin(phase * 2) * 0.012;
  for (const [n, f, h] of [['L', 0, PI * 1.5], ['R', PI, PI * 0.5]] as const) {
    b[`arm${n}`].rotation.x = sin(phase + f) * stride; b[`paw${n}`].rotation.x = -max(0, cos(phase + f)) * stride * 1.6;
    b[`thigh${n}`].rotation.x = sin(phase + h) * stride * 0.9; b[`shin${n}`].rotation.x = -max(0, cos(phase + h)) * stride; b[`foot${n}`].rotation.x = max(0, cos(phase + h)) * stride * 0.85;
  }
}
type Pose = 'rest' | 'walk';
/** Sits like a cat while it waits. */
export function poseLeopardCat(d: Critter, name: Pose, time: number, phase: number) {
  const b = d.bone; d.rest(name); d.blink(time); const w = time * 2.1;
  if (name === 'walk') { amble(d, phase, 0.5); b.neck.rotation.x = -0.05; b.tail.rotation.set(0.15, sin(phase) * 0.25, 0); b.tip.rotation.set(0.3, sin(phase - 0.8) * 0.3, 0); return; }
  b.hips.position.set(0, 0.2, 0.2); b.hips.rotation.x = 0.85; b.chest.rotation.x = -0.05; b.neck.rotation.x = -0.35; b.head.rotation.set(-0.42, sin(time * 0.7) * 0.4, 0); b.tail.rotation.set(-0.35, sin(w) * 0.35, 0); b.tip.rotation.set(-0.1, sin(w - 0.9) * 0.6, 0);
  for (const [n, s] of [['L', -1], ['R', 1]] as const) { b[`arm${n}`].rotation.x = -0.8; b[`thigh${n}`].rotation.set(0.85, 0, s * 0.2); b[`shin${n}`].rotation.x = -1.5; b[`foot${n}`].rotation.x = 0.8; }
}
/** Sits upright on its bottom while it waits, so the V on its chest shows. */
export function poseBear(d: Critter, name: Pose, time: number, phase: number) {
  const b = d.bone; d.rest(name); d.blink(time);
  if (name === 'walk') { amble(d, phase, 0.38); b.hips.rotation.z = sin(phase) * 0.05; b.neck.rotation.x = -0.12; b.head.rotation.set(0.05, sin(phase) * 0.08, 0); return; }
  const up = 1.22 + sin(time * 1.6) * 0.015; b.hips.position.set(0, 0.42, 0.3); b.hips.rotation.x = up; b.neck.rotation.x = -0.45; b.head.rotation.set(-0.72, sin(time * 0.6) * 0.35, sin(time * 0.9) * 0.08);
  for (const [n, s] of [['L', -1], ['R', 1]] as const) { b[`arm${n}`].rotation.set(-0.62 + sin(time * 1.3 + s) * 0.08, 0, s * 0.28); b[`paw${n}`].rotation.x = 0.35; b[`thigh${n}`].rotation.set(0.18, 0, s * 0.32); b[`shin${n}`].rotation.x = 0.1; b[`foot${n}`].rotation.x = 0.1; }
}
export function poseSerow(d: Critter, name: Pose, time: number, phase: number) {
  const b = d.bone; d.rest(name); d.blink(time); b.tail.rotation.x = max(0, sin(time * 1.7)) * sin(time * 16) * 0.35;
  const flick = (n: number) => max(0, sin(time * 0.9 + n) - 0.8) * 3; b.earL.rotation.z = flick(0) * 0.5; b.earR.rotation.z = -flick(2) * 0.5;
  if (name === 'walk') { amble(d, phase, 0.42); b.neck.rotation.x = -0.08 + sin(phase * 2) * 0.05; b.head.rotation.x = 0.06; }
  else { b.head.rotation.set(0.04, sin(time * 0.6) * 0.5, 0); b.neck.rotation.y = sin(time * 0.6) * 0.2; }
}
