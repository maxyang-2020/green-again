import * as THREE from 'three';
import { add, ear, egg, eye, ramp, sides, species, tube } from './sculpt';
import type { Critter, Joints } from './sculpt';

export type { Critter } from './sculpt';
export * from './taiwan';
const c = (hex: number) => new THREE.Color(hex);
const { sin, cos, max, min, abs, hypot, PI } = Math;
/** Everything faces -Z and stands on y = 0. */
const pairs = (f: (s: number, n: 'L' | 'R') => Joints): Joints => ({ ...f(-1, 'L'), ...f(1, 'R') });
const smile = (x: number, y: number, z: number, r: number) => [-1, 1].map((s) => add('head', new THREE.TorusGeometry(r, r * 0.18, 5, 8, PI * 0.8), 0x4a2a1c, [s * x, y, z], [0.25, s * -0.55, PI + 0.3]));

/* ---------- dog ---------- */
const FUR = c(0xf2a640), DEEP = c(0xdb8730), CREAM = c(0xfff0d6);
function kerchief(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 1, 12, 8), p = g.attributes.position, index = g.index!, n = p.count;
  for (let i = 0; i < n; i++) { const v = 0.5 - p.getY(i), w = 0.175 * Math.sqrt(1 - v * 0.97) * (1 - v * 0.55), x = -p.getX(i) * 2 * w; p.setXYZ(i, x, -v * 0.24, x * x * 3.4 - sin(v * PI) * 0.025); }
  g.computeVertexNormals();
  // Same cloth again for the back.
  const q = g.attributes.normal, all = new THREE.BufferGeometry(), ids = Array.from(index.array), back: number[] = []; for (let i = 0; i < ids.length; i += 3) back.push(ids[i] + n, ids[i + 2] + n, ids[i + 1] + n);
  all.setAttribute('position', new THREE.Float32BufferAttribute([...p.array, ...p.array], 3)); all.setAttribute('normal', new THREE.Float32BufferAttribute([...q.array, ...Array.from(q.array, (v) => -v)], 3)); all.setIndex([...ids, ...back]); return all;
}
export const createDog = species(() => ({
  cell: 0.036,
  joints: {
    hips: { at: [0, 0.68, 0.3] }, chest: { at: [0, 0.72, -0.1], parent: 'hips' }, neck: { at: [0, 0.86, -0.36], parent: 'chest' }, head: { at: [0, 1.08, -0.5], parent: 'neck' }, eyes: { at: [0, 1.165, -0.74], parent: 'head' }, tongue: { at: [0, 0.985, -0.86], parent: 'head' },
    tail: { at: [0, 0.84, 0.52], parent: 'hips' }, tip: { at: [0, 1.0, 0.61], parent: 'tail' },
    ...pairs((s, n) => ({ [`ear${n}`]: { at: [s * 0.15, 1.3, -0.46], parent: 'head' }, [`arm${n}`]: { at: [s * 0.15, 0.6, -0.3], parent: 'chest' }, [`paw${n}`]: { at: [s * 0.15, 0.3, -0.29], parent: `arm${n}` }, [`thigh${n}`]: { at: [s * 0.15, 0.62, 0.36], parent: 'hips' }, [`shin${n}`]: { at: [s * 0.165, 0.38, 0.3], parent: `thigh${n}` }, [`foot${n}`]: { at: [s * 0.165, 0.2, 0.47], parent: `shin${n}` } })),
  },
  blobs: [
    tube('hips', [0, 0.7, 0.32], [0, 0.71, 0.1], 0.225, 0.22), tube('chest', [0, 0.71, 0.05], [0, 0.7, -0.24], 0.225, 0.265), tube('neck', [0, 0.8, -0.3], [0, 1.02, -0.44], 0.215, 0.19),
    tube('head', [0, 1.13, -0.5], [0, 1.14, -0.54], 0.245, 0.235), tube('head', [-0.1, 1.05, -0.57], [0.1, 1.05, -0.57], 0.16), tube('head', [0, 1.045, -0.68], [0, 1.035, -0.85], 0.115, 0.08),
    tube('tail', [0, 0.84, 0.48], [0, 1.0, 0.61], 0.08, 0.105), tube('tip', [0, 1.0, 0.61], [0, 1.15, 0.58], 0.105, 0.115), tube('tip', [0, 1.15, 0.58], [0, 1.22, 0.46], 0.115, 0.105), tube('tip', [0, 1.22, 0.46], [0, 1.15, 0.33], 0.105, 0.075), tube('tip', [0, 1.15, 0.33], [0, 1.08, 0.33], 0.07, 0.035),
    ...sides((s, n) => [
      tube(`arm${n}`, [s * 0.13, 0.64, -0.29], [s * 0.15, 0.4, -0.28], 0.118, 0.076), tube(`paw${n}`, [s * 0.15, 0.36, -0.28], [s * 0.15, 0.08, -0.29], 0.072, 0.058), tube(`paw${n}`, [s * 0.15, 0.062, -0.3], [s * 0.15, 0.056, -0.38], 0.072, 0.066),
      tube(`thigh${n}`, [s * 0.13, 0.62, 0.36], [s * 0.165, 0.42, 0.31], 0.165, 0.1), tube(`shin${n}`, [s * 0.165, 0.38, 0.32], [s * 0.165, 0.22, 0.46], 0.083, 0.055), tube(`foot${n}`, [s * 0.165, 0.2, 0.46], [s * 0.165, 0.07, 0.42], 0.055, 0.057), tube(`foot${n}`, [s * 0.165, 0.06, 0.42], [s * 0.165, 0.056, 0.33], 0.07, 0.066),
    ]),
  ],
  extras: [
    ...sides((s, n) => [...eye(0.043, [s * 0.108, 1.165, -0.742], s), add(`ear${n}`, ear(0.115, 0.27, 0.06), 0xe8963a, [s * 0.145, 1.27, -0.47], [-0.08, -s * 0.3, -s * 0.24]), add(`ear${n}`, ear(0.07, 0.185, 0.03), 0xf6c0a4, [s * 0.157, 1.285, -0.508], [-0.08, -s * 0.3, -s * 0.24])]),
    add('head', egg(0.05, 1.15, 0.8, 0.8), 0x20130d, [0, 1.085, -0.905]), ...smile(0.04, 1.03, -0.888, 0.042), add('tongue', new THREE.CapsuleGeometry(0.03, 0.05, 4, 8).scale(1, 1, 0.4), 0xee7a8a, [0, 0.965, -0.875], [0.25, 0, 0]),
    add('neck', new THREE.TorusGeometry(0.216, 0.034, 8, 28).scale(1, 1, 1.45), 0xd8352a, [0, 0.862, -0.372], [PI / 2 - 0.55, 0, 0]), add('neck', kerchief(), 0xe0402f, [0, 0.785, -0.578], [0.12, 0, 0]),
  ],
  coat(x, y, z, n, bone, out) {
    let cream = ramp(-0.15, -0.65, n.y) * 0.95, deep = ramp(0.45, 1, n.y) * 0.5;
    if (bone === 'chest' || bone === 'neck') cream = max(cream, ramp(-0.35, -0.8, n.z) * ramp(1.0, 0.9, y));
    // Light muzzle and cheeks, pale spots above the eyes.
    if (bone === 'head') cream = max(cream, ramp(-0.68, -0.74, z) * ramp(1.13, 1.08, y), ramp(1.09, 1.02, y) * ramp(-0.42, -0.52, z), ramp(0.055, 0.03, hypot(abs(x) - 0.09, (y - 1.262) * 1.3)) * ramp(-0.55, -0.65, z) * 0.9);
    if (bone.startsWith('paw') || bone.startsWith('foot')) { cream = max(cream, ramp(0.24, 0.15, y)); deep = 0; }
    if (bone === 'tail' || bone === 'tip') cream = max(cream * 0.4, ramp(0.18, 0.09, hypot(y - 1.08, z - 0.45)), ramp(0.42, 0.36, z));
    out.copy(FUR).lerp(DEEP, deep).lerp(CREAM, cream);
  },
}));
/** `phase` drives the running legs. */
export function poseDog(d: Critter, name: 'stand' | 'sit' | 'run', time: number, phase = time * 13) {
  const b = d.bone; d.rest(name); d.blink(time); b.tongue.scale.setScalar(name === 'stand' ? 0.01 : 1);
  const wag = sin(time * (name === 'stand' ? 9 : 14)); b.tail.rotation.set(0, 0, wag * 0.28); b.tip.rotation.z = wag * 0.2;
  if (name === 'sit') {
    const breath = sin(time * 2.6) * 0.012;
    b.hips.position.set(0, 0.285, 0.26); b.hips.rotation.x = 0.82; b.chest.rotation.x = -0.08 + breath; b.neck.rotation.x = -0.36; b.head.rotation.set(-0.36, 0, sin(time * 0.9) * 0.13); b.tail.rotation.set(-0.35, 0, wag * 0.4);
    for (const [n, s] of [['L', -1], ['R', 1]] as const) { b[`arm${n}`].rotation.x = -0.74 - breath; b[`thigh${n}`].rotation.set(0.88, 0, s * 0.22); b[`shin${n}`].rotation.x = -1.5; b[`foot${n}`].rotation.x = 0.8; }
  } else if (name === 'run') {
    const g = sin(phase);
    b.hips.position.y += 0.05 + max(0, sin(phase + 0.7)) * 0.13; b.hips.rotation.x = g * 0.12; b.chest.rotation.x = -g * 0.2; b.neck.rotation.x = 0.2 + g * 0.1; b.head.rotation.x = -0.16; b.tail.rotation.x = 0.35 + g * 0.2; b.earL.rotation.x = b.earR.rotation.x = 0.35 + g * 0.2;
    gallop(d, phase, 0.85, 1.15);
  } else b.head.rotation.set(sin(time * 1.1) * 0.05, sin(time * 0.7) * 0.22, 0);
}
function gallop(d: Critter, phase: number, swing: number, fold: number) {
  for (const [n, lag] of [['L', 0], ['R', 0.55]] as const) {
    const f = phase + lag, h = f + 2.5, b = d.bone;
    b[`arm${n}`].rotation.x = sin(f) * swing; b[`paw${n}`].rotation.x = -max(0, cos(f + 0.4)) * fold; b[`thigh${n}`].rotation.x = sin(h) * swing * 0.94; b[`shin${n}`].rotation.x = -max(0, cos(h + 0.4)) * fold * 0.7; b[`foot${n}`].rotation.x = max(0, cos(h + 0.4)) * fold * 0.7;
  }
}

/* ---------- Formosan sika deer ---------- */
const DEER = c(0xd08a4a), DEER_DARK = c(0xa9642f), HOOF = c(0x4a3426), SPOTS: [number, number][] = [];
for (let row = 0; row < 3; row++) for (let i = 0; i < 7; i++) SPOTS.push([1.16 - row * 0.085, -0.3 + i * 0.14 + (row % 2) * 0.07]);
export const createDeer = species(() => ({
  cell: 0.035,
  joints: {
    hips: { at: [0, 1.0, 0.36] }, chest: { at: [0, 1.0, -0.15], parent: 'hips' }, neck: { at: [0, 1.12, -0.42], parent: 'chest' }, head: { at: [0, 1.58, -0.7], parent: 'neck' }, eyes: { at: [0, 1.665, -0.8], parent: 'head' }, antlers: { at: [0, 1.74, -0.7], parent: 'head' }, tail: { at: [0, 1.08, 0.62], parent: 'hips' },
    ...pairs((s, n) => ({ [`ear${n}`]: { at: [s * 0.1, 1.72, -0.68], parent: 'head' }, [`arm${n}`]: { at: [s * 0.12, 0.88, -0.34], parent: 'chest' }, [`paw${n}`]: { at: [s * 0.13, 0.48, -0.33], parent: `arm${n}` }, [`thigh${n}`]: { at: [s * 0.13, 0.94, 0.44], parent: 'hips' }, [`shin${n}`]: { at: [s * 0.15, 0.62, 0.4], parent: `thigh${n}` }, [`foot${n}`]: { at: [s * 0.15, 0.41, 0.55], parent: `shin${n}` } })),
  },
  blobs: [
    tube('hips', [0, 1.0, 0.42], [0, 1.0, 0.1], 0.225, 0.21), tube('chest', [0, 1.0, 0.05], [0, 1.0, -0.28], 0.21, 0.235), tube('neck', [0, 1.1, -0.4], [0, 1.52, -0.66], 0.155, 0.105),
    tube('head', [0, 1.64, -0.71], [0, 1.62, -0.82], 0.142, 0.122), tube('head', [0, 1.59, -0.88], [0, 1.565, -1.03], 0.088, 0.066), tube('tail', [0, 1.08, 0.62], [0, 0.98, 0.72], 0.07, 0.045),
    ...sides((s, n) => [
      tube(`arm${n}`, [s * 0.11, 0.9, -0.32], [s * 0.13, 0.52, -0.33], 0.105, 0.052), tube(`paw${n}`, [s * 0.13, 0.48, -0.33], [s * 0.13, 0.1, -0.34], 0.048, 0.04), tube(`paw${n}`, [s * 0.13, 0.055, -0.345], [s * 0.13, 0.05, -0.385], 0.052, 0.046),
      tube(`thigh${n}`, [s * 0.11, 0.95, 0.43], [s * 0.15, 0.65, 0.39], 0.16, 0.08), tube(`shin${n}`, [s * 0.15, 0.62, 0.4], [s * 0.15, 0.43, 0.54], 0.066, 0.047), tube(`foot${n}`, [s * 0.15, 0.41, 0.55], [s * 0.15, 0.1, 0.5], 0.045, 0.04), tube(`foot${n}`, [s * 0.15, 0.055, 0.495], [s * 0.15, 0.05, 0.455], 0.052, 0.046),
    ]),
  ],
  extras: [
    ...sides((s, n) => [
      ...eye(0.036, [s * 0.112, 1.665, -0.832], s, 0.9),
      add(`ear${n}`, ear(0.075, 0.27, 0.035), 0xc07c42, [s * 0.1, 1.7, -0.68], [0.1, -s * 0.35, -s * 1.02]), add(`ear${n}`, ear(0.05, 0.2, 0.02), 0xffe3cc, [s * 0.118, 1.712, -0.703], [0.1, -s * 0.35, -s * 1.02]),
      ...([[0.06, 1.75, 0.02, 0.028, 0.34, -0.38], [0.155, 1.99, 0.035, 0.018, 0.24, 0.12], [0.1, 1.86, -0.03, 0.017, 0.16, -0.95]] as const).map(([x, y, z, r, h, tilt]) => add('antlers', new THREE.CapsuleGeometry(r, h, 3, 7).translate(0, h / 2, 0), 0x8a6444, [s * x, y, -0.7 + z], [0.1, 0, s * tilt])),
    ]),
    add('head', egg(0.042, 1.2, 0.8, 0.7), 0x2a1a14, [0, 1.59, -1.085]),
  ],
  coat(x, y, z, n, bone, out) {
    let cream = ramp(-0.2, -0.7, n.y), dark = ramp(0.55, 1, n.y) * 0.6;
    if (bone === 'hips' || bone === 'chest' || bone === 'thighL' || bone === 'thighR') { for (const [sy, sz] of SPOTS) cream = max(cream, ramp(0.042, 0.024, hypot(y - sy, z - sz))); cream = max(cream, ramp(0.55, 0.62, z) * ramp(0.75, 0.9, y)); }
    if (bone === 'neck') cream = max(cream, ramp(-0.35, -0.75, n.z) * 0.85);
    if (bone === 'head') cream = max(cream, ramp(-0.93, -1.0, z) * 0.9, ramp(1.6, 1.55, y));
    if (bone === 'tail') cream = ramp(0.2, 0.6, n.z) * 0.3 + 0.65;
    out.copy(DEER).lerp(DEER_DARK, dark).lerp(CREAM, cream);
    if (bone.startsWith('paw') || bone.startsWith('foot')) out.copy(DEER).lerp(CREAM, 0.12).lerp(HOOF, ramp(0.1, 0.07, y));
  },
}));
export function poseDeer(d: Critter, name: 'stand' | 'graze' | 'walk' | 'run', time: number, phase: number) {
  const b = d.bone; d.rest(name); d.blink(time); b.tail.rotation.x = max(0, sin(time * 1.7)) * sin(time * 16) * 0.35;
  const flick = (n: number) => max(0, sin(time * 0.9 + n) - 0.8) * 3; b.earL.rotation.z = flick(0) * 0.5; b.earR.rotation.z = -flick(2) * 0.5;
  if (name === 'graze') { b.neck.rotation.x = -1.72 + sin(time * 0.8) * 0.05; b.head.rotation.x = 0.5 + sin(time * 5) * 0.05; b.chest.rotation.x = -0.12; b.armL.rotation.x = 0.34; b.armR.rotation.x = -0.06; b.pawL.rotation.x = b.pawR.rotation.x = 0.0; }
  else if (name === 'walk') {
    b.hips.position.y += sin(phase * 2) * 0.012; b.neck.rotation.x = -0.12 + sin(phase * 2) * 0.05; b.head.rotation.x = 0.1;
    for (const [n, f, h] of [['L', 0, PI * 1.5], ['R', PI, PI * 0.5]] as const) {
      b[`arm${n}`].rotation.x = sin(phase + f) * 0.42; b[`paw${n}`].rotation.x = -max(0, cos(phase + f)) * 0.75;
      b[`thigh${n}`].rotation.x = sin(phase + h) * 0.36; b[`shin${n}`].rotation.x = -max(0, cos(phase + h)) * 0.4; b[`foot${n}`].rotation.x = max(0, cos(phase + h)) * 0.35;
    }
  } else if (name === 'run') { const g = sin(phase); b.hips.position.y += 0.08 + max(0, sin(phase + 0.7)) * 0.28; b.hips.rotation.x = g * 0.14; b.chest.rotation.x = -g * 0.16; b.neck.rotation.x = -0.2; b.head.rotation.x = 0.15; b.tail.rotation.x = 1.5; gallop(d, phase, 0.8, 1.2); }
  else { b.head.rotation.set(0.04, sin(time * 0.6) * 0.5, 0); b.neck.rotation.y = sin(time * 0.6) * 0.2; }
}

/* ---------- rabbit ---------- */
const HARE = c(0xc9a47e), HARE_DARK = c(0xa67f5b), WHITE = c(0xfff8ec);
export const createRabbit = species(() => ({
  cell: 0.027,
  joints: {
    hips: { at: [0, 0.22, 0.12] }, chest: { at: [0, 0.27, -0.06], parent: 'hips' }, head: { at: [0, 0.4, -0.2], parent: 'chest' }, eyes: { at: [0, 0.5, -0.33], parent: 'head' }, tail: { at: [0, 0.27, 0.29], parent: 'hips' },
    ...pairs((s, n) => ({ [`ear${n}`]: { at: [s * 0.06, 0.6, -0.22], parent: 'head' }, [`arm${n}`]: { at: [s * 0.08, 0.2, -0.17], parent: 'chest' }, [`thigh${n}`]: { at: [s * 0.13, 0.2, 0.14], parent: 'hips' }, [`foot${n}`]: { at: [s * 0.14, 0.05, 0.12], parent: `thigh${n}` } })),
  },
  blobs: [
    tube('hips', [0, 0.25, 0.13], [0, 0.26, 0.0], 0.195, 0.18), tube('chest', [0, 0.25, -0.03], [0, 0.29, -0.14], 0.165, 0.14), tube('head', [0, 0.48, -0.23], [0, 0.46, -0.3], 0.15, 0.13), tube('head', [-0.05, 0.42, -0.32], [0.05, 0.42, -0.32], 0.09), tube('head', [0, 0.425, -0.39], [0, 0.42, -0.41], 0.06, 0.052), tube('tail', [0, 0.27, 0.32], [0, 0.29, 0.34], 0.085),
    ...sides((s, n) => [tube(`thigh${n}`, [s * 0.12, 0.18, 0.16], [s * 0.14, 0.14, 0.05], 0.13, 0.09), tube(`foot${n}`, [s * 0.14, 0.045, 0.13], [s * 0.14, 0.045, -0.06], 0.045, 0.05), tube(`arm${n}`, [s * 0.075, 0.2, -0.17], [s * 0.075, 0.06, -0.2], 0.06, 0.044), tube(`arm${n}`, [s * 0.075, 0.045, -0.2], [s * 0.075, 0.042, -0.24], 0.046)]),
  ],
  extras: [
    ...sides((s, n) => [...eye(0.034, [s * 0.108, 0.5, -0.352], s, 0.75), add(`ear${n}`, ear(0.062, 0.36, 0.034).translate(0, -0.03, 0), 0xb98f69, [s * 0.062, 0.6, -0.22], [0.14, -s * 0.2, -s * 0.16]), add(`ear${n}`, ear(0.038, 0.28, 0.018), 0xf5b9ad, [s * 0.066, 0.6, -0.245], [0.14, -s * 0.2, -s * 0.16])]),
    add('head', egg(0.022, 1.25, 0.8, 0.8), 0xe58a8f, [0, 0.452, -0.455]),
  ],
  coat(_x, y, z, n, bone, out) {
    let white = ramp(0, -0.6, n.y); if (bone === 'tail') white = 1; if (bone === 'head') white = max(white, ramp(-0.36, -0.41, z) * ramp(0.47, 0.43, y)); if (bone === 'chest') white = max(white, ramp(-0.3, -0.8, n.z)); if (bone.startsWith('foot') || bone.startsWith('arm')) white = max(white, ramp(0.12, 0.06, y));
    out.copy(HARE).lerp(HARE_DARK, ramp(0.4, 1, n.y) * 0.55).lerp(WHITE, white);
  },
}));
/** `air` is 0 on the ground and 1 at the top of a hop. */
export function poseRabbit(d: Critter, name: 'sit' | 'hop', time: number, air: number) {
  const b = d.bone; d.rest(name); d.blink(time); const twitch = max(0, sin(time * 1.1) - 0.7) * 1.6;
  if (name === 'hop') { b.hips.rotation.x = air * 0.18; b.earL.rotation.x = b.earR.rotation.x = 0.25 + air * 0.5; for (const n of ['L', 'R']) { b[`thigh${n}`].rotation.x = -air * 0.55; b[`foot${n}`].rotation.x = -air * 0.6; b[`arm${n}`].rotation.x = air * 1.1; } }
  else { b.earL.rotation.z = twitch * 0.5; b.earR.rotation.x = twitch * 0.4; b.head.rotation.set(sin(time * 9) * 0.02, sin(time * 0.7) * 0.4, 0); b.chest.scale.setScalar(1 + sin(time * 5) * 0.012); }
}

/* ---------- otter ---------- */
const OTTER = c(0x8a5735), OTTER_DARK = c(0x633a22), SAND = c(0xf2d9b4);
export const createOtter = species(() => ({
  cell: 0.034,
  joints: {
    hips: { at: [0, 0.22, 0.36] }, chest: { at: [0, 0.23, -0.05], parent: 'hips' }, neck: { at: [0, 0.27, -0.34], parent: 'chest' }, head: { at: [0, 0.36, -0.5], parent: 'neck' }, eyes: { at: [0, 0.46, -0.72], parent: 'head' }, tail: { at: [0, 0.18, 0.56], parent: 'hips' }, tip: { at: [0, 0.14, 0.88], parent: 'tail' },
    ...pairs((s, n) => ({ [`arm${n}`]: { at: [s * 0.15, 0.2, -0.24], parent: 'chest' }, [`foot${n}`]: { at: [s * 0.14, 0.14, 0.44], parent: 'hips' } })),
  },
  blobs: [
    tube('hips', [0, 0.22, 0.4], [0, 0.23, 0.1], 0.2, 0.205), tube('chest', [0, 0.23, 0.05], [0, 0.24, -0.24], 0.205, 0.185), tube('neck', [0, 0.27, -0.3], [0, 0.35, -0.48], 0.17, 0.165),
    tube('head', [0, 0.41, -0.56], [0, 0.4, -0.6], 0.2, 0.19), tube('head', [-0.075, 0.345, -0.7], [0.075, 0.345, -0.7], 0.098), tube('tail', [0, 0.19, 0.55], [0, 0.14, 0.88], 0.13, 0.085), tube('tip', [0, 0.14, 0.88], [0, 0.12, 1.2], 0.085, 0.03),
    ...sides((s, n) => [tube(`arm${n}`, [s * 0.14, 0.2, -0.24], [s * 0.2, 0.08, -0.34], 0.085, 0.055), tube(`arm${n}`, [s * 0.2, 0.06, -0.36], [s * 0.2, 0.055, -0.43], 0.055, 0.05), tube(`foot${n}`, [s * 0.13, 0.16, 0.42], [s * 0.2, 0.07, 0.4], 0.11, 0.06), tube(`foot${n}`, [s * 0.21, 0.055, 0.38], [s * 0.23, 0.05, 0.26], 0.055, 0.06), tube('head', [s * 0.17, 0.53, -0.53], [s * 0.18, 0.54, -0.52], 0.05)]),
  ],
  extras: [
    ...sides((s) => [...eye(0.037, [s * 0.112, 0.46, -0.738], s, 0.5), ...[-0.18, 0.05, 0.28].map((t) => add('head', new THREE.CylinderGeometry(0.0035, 0.002, 0.17, 4).rotateZ(PI / 2).translate(s * 0.085, 0, 0), 0xfff6e4, [s * 0.11, 0.345, -0.77], [0, s * 0.35, s * -t]))]),
    add('head', egg(0.045, 1.35, 0.85, 0.7), 0x20130d, [0, 0.405, -0.8]), add('head', new THREE.TorusGeometry(0.06, 0.007, 5, 12, PI * 0.62).rotateZ(PI * 1.19), 0x4a2a1c, [0, 0.375, -0.803], [0.3, 0, 0]),
  ],
  coat(_x, y, z, n, bone, out) {
    let sand = ramp(-0.1, -0.6, n.y); if (bone === 'neck' || bone === 'chest') sand = max(sand, ramp(0.05, -0.45, n.y)); if (bone === 'head') sand = max(sand, ramp(0.42, 0.37, y) * ramp(-0.45, -0.58, z)); if (bone.startsWith('t') || bone.startsWith('foot') || bone.startsWith('arm')) sand *= 0.25;
    out.copy(OTTER).lerp(OTTER_DARK, ramp(0.4, 1, n.y) * 0.5 + (bone.startsWith('foot') || bone.startsWith('arm') ? ramp(0.12, 0.06, y) * 0.5 : 0)).lerp(SAND, sand);
  },
}));
/** `call` is 1 right after a squeak. */
export function poseOtter(d: Critter, name: 'swim' | 'call' | 'surf', time: number, call: number) {
  const b = d.bone; d.rest(name); d.blink(time);
  if (name === 'swim') {
    const w = time * 7; b.chest.rotation.y = sin(w) * 0.1; b.tail.rotation.y = sin(w - 0.8) * 0.4; b.tip.rotation.y = sin(w - 1.6) * 0.5; b.neck.rotation.x = 0.25; b.head.rotation.x = -0.15;
    for (const [n, s] of [['L', 1], ['R', -1]] as const) { b[`arm${n}`].rotation.x = -0.9 + sin(w * s) * 0.5; b[`foot${n}`].rotation.x = -0.9 - sin(w * s) * 0.5; }
    return;
  }
  // Sits up on its hind legs, tail flat behind it.
  const up = name === 'surf' ? 1.05 + sin(time * 7) * 0.06 : 1.2 + sin(call * PI * 3) * 0.1;
  b.hips.position.set(0, 0.24, 0.22); b.hips.rotation.x = up; b.chest.rotation.x = 0.12; b.neck.rotation.x = -0.45; b.head.rotation.set(-up + 0.4 + call * 0.35, sin(time * 1.2) * (name === 'surf' ? 0.1 : 0.3), 0); b.tail.rotation.set(-up + 0.05, sin(time * 3) * 0.3, 0);
  for (const [n, s] of [['L', -1], ['R', 1]] as const) {
    b[`foot${n}`].rotation.x = -up;
    if (name === 'surf') b[`arm${n}`].rotation.set(0.1, 0, s * (1.15 + sin(time * 8 + s) * 0.25)); else b[`arm${n}`].rotation.set(0.35 + sin(call * PI * 4) * 0.5, 0, s * -0.35);
  }
}

/* ---------- monkey ---------- */
const APE = c(0x9a6238), APE_DARK = c(0x74451f), FACE = c(0xf6cfa4);
export const createMonkey = species(() => ({
  cell: 0.031,
  joints: {
    hips: { at: [0, 0.42, 0] }, chest: { at: [0, 0.62, 0], parent: 'hips' }, head: { at: [0, 0.86, -0.01], parent: 'chest' }, eyes: { at: [0, 1.05, -0.22], parent: 'head' }, tail: { at: [0, 0.4, 0.14], parent: 'hips' }, tip: { at: [0, 0.4, 0.42], parent: 'tail' },
    ...pairs((s, n) => ({ [`arm${n}`]: { at: [s * 0.16, 0.76, 0], parent: 'chest' }, [`hand${n}`]: { at: [s * 0.21, 0.54, 0], parent: `arm${n}` }, [`thigh${n}`]: { at: [s * 0.1, 0.38, 0], parent: 'hips' }, [`shin${n}`]: { at: [s * 0.12, 0.21, -0.01], parent: `thigh${n}` } })),
  },
  blobs: [
    tube('hips', [0, 0.44, 0.01], [0, 0.54, 0], 0.165, 0.165), tube('chest', [0, 0.6, 0], [0, 0.74, 0], 0.16, 0.135), tube('head', [0, 1.05, -0.01], [0, 1.03, -0.04], 0.225, 0.215), tube('head', [-0.055, 0.95, -0.17], [0.055, 0.95, -0.17], 0.105),
    tube('tail', [0, 0.38, 0.13], [0, 0.33, 0.3], 0.048, 0.042), tube('tail', [0, 0.33, 0.3], [0, 0.41, 0.44], 0.042, 0.04), tube('tip', [0, 0.41, 0.44], [0, 0.6, 0.5], 0.04, 0.038), tube('tip', [0, 0.6, 0.5], [0, 0.72, 0.42], 0.038, 0.036), tube('tip', [0, 0.72, 0.42], [0, 0.68, 0.32], 0.036, 0.034),
    ...sides((s, n) => [tube(`arm${n}`, [s * 0.14, 0.77, 0], [s * 0.2, 0.56, 0], 0.07, 0.054), tube(`hand${n}`, [s * 0.205, 0.53, 0], [s * 0.215, 0.36, -0.02], 0.052, 0.045), tube(`hand${n}`, [s * 0.215, 0.32, -0.025], [s * 0.215, 0.29, -0.03], 0.06, 0.055), tube(`thigh${n}`, [s * 0.09, 0.38, 0], [s * 0.115, 0.23, -0.01], 0.09, 0.064), tube(`shin${n}`, [s * 0.12, 0.2, -0.005], [s * 0.12, 0.08, 0], 0.058, 0.05), tube(`shin${n}`, [s * 0.12, 0.05, -0.01], [s * 0.125, 0.045, -0.11], 0.052, 0.054)]),
  ],
  extras: [
    ...sides((s) => [...eye(0.038, [s * 0.078, 1.055, -0.243], s, 0.3), add('head', egg(0.095, 0.5, 1, 0.9), 0x8a5630, [s * 0.232, 1.04, 0]), add('head', egg(0.063, 0.45, 1, 0.9), 0xf6cfa4, [s * 0.265, 1.04, -0.015])]),
    ...[-1, 1].map((s) => add('head', egg(0.011), 0x5a3524, [s * 0.02, 0.99, -0.272])), add('head', new THREE.TorusGeometry(0.075, 0.008, 5, 14, PI * 0.62).rotateZ(PI * 1.19), 0x5a2f22, [0, 0.985, -0.274], [0.22, 0, 0]),
    // Cap with its peak forward.
    add('head', new THREE.SphereGeometry(0.236, 20, 8, 0, PI * 2, 0, PI * 0.42).scale(1, 0.95, 1), 0x2f78bd, [0, 1.065, -0.015], [-0.1, 0, 0]), add('head', new THREE.CylinderGeometry(0.15, 0.15, 0.018, 20).scale(1, 1, 0.95), 0x25619b, [0, 1.13, -0.215], [0.1, 0, 0]), add('head', egg(0.024), 0xffd34a, [0, 1.292, -0.035]),
  ],
  coat(x, y, z, n, bone, out) {
    let face = 0;
    if (bone === 'head') face = max(ramp(0.125, 0.1, hypot(abs(x) - 0.07, (y - 1.05) * 0.95)), ramp(0.17, 0.14, hypot(x, (y - 0.95) * 1.3))) * ramp(-0.08, -0.13, z);
    if (bone === 'chest' || bone === 'hips') face = ramp(-0.45, -0.75, n.z) * ramp(0.13, 0.1, abs(x)) * ramp(0.38, 0.44, y);
    if (bone.startsWith('hand')) face = ramp(0.38, 0.34, y); if (bone.startsWith('shin')) face = ramp(0.1, 0.07, y);
    out.copy(APE).lerp(APE_DARK, ramp(0.3, -0.7, n.y) * 0.45 + ramp(0.5, 1, n.z) * 0.2).lerp(FACE, face);
  },
}));
/** `t` is the time since a throw began. */
export function poseMonkey(d: Critter, name: 'sit' | 'run' | 'throw' | 'stand', time: number, t = 0) {
  const b = d.bone; d.rest(name); d.blink(time); b.tail.rotation.y = sin(time * 2.4) * 0.35; b.tip.rotation.y = sin(time * 2.4 - 0.8) * 0.4;
  if (name === 'sit') {
    const sway = sin(time * 2.2) * 0.06; b.hips.position.y = 0.16; b.chest.rotation.set(-0.08, 0, sway); b.head.rotation.set(0.06, sin(time * 0.8) * 0.6, sway); b.tail.rotation.x = 0.3;
    for (const [n, s] of [['L', -1], ['R', 1]] as const) { b[`thigh${n}`].rotation.set(1.75, 0, s * 0.32); b[`shin${n}`].rotation.x = -1.6; b[`arm${n}`].rotation.set(0.62 + sway, 0, s * 0.05); b[`hand${n}`].rotation.x = 0.35; }
  } else if (name === 'run') {
    const w = time * 13; b.hips.position.y += abs(sin(w)) * 0.05; b.hips.rotation.x = -0.6; b.head.rotation.x = 0.5; b.tail.rotation.x = 0.5;
    for (const [n, f] of [['L', 0], ['R', PI]] as const) { b[`arm${n}`].rotation.x = 0.6 + sin(w + f) * 1.05; b[`hand${n}`].rotation.x = 0.4; b[`thigh${n}`].rotation.x = 0.6 - sin(w + f) * 0.95; b[`shin${n}`].rotation.x = -max(0, cos(w + f)) * 1.1 - 0.2; }
  } else if (name === 'throw') {
    const lift = ramp(0, 0.3, t), fling = ramp(0.36, 0.55, t); b.hips.rotation.x = lift * 0.12 - fling * 0.35; b.head.rotation.x = lift * 0.2;
    for (const [n, s] of [['L', -1], ['R', 1]] as const) { b[`arm${n}`].rotation.set(lift * 2.95 - fling * 1.6, 0, s * -0.12); b[`hand${n}`].rotation.x = min(0.2, lift * 0.2); }
  } else b.head.rotation.y = sin(time * 0.9) * 0.4;
}
