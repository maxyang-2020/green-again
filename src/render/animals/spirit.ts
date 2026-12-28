import * as THREE from 'three';
import { add, egg, ramp, sides, species, tube } from './sculpt';
import type { Critter, Extra, V3 } from './sculpt';

const { sin, cos, max, abs, hypot, PI } = Math;
const c = (hex: number) => new THREE.Color(hex);
const MOSS = c(0x6fa53a), LIME = c(0xa9cc55), STONE = c(0x8b8a76), FACE = c(0xf3ead2), BLUSH = c(0xf0b49a), BARK = 0x7a5637;

const limb = (bone: string, a: V3, b: V3, ra: number, rb: number, color = BARK): Extra => {
  const from = new THREE.Vector3(...a), way = new THREE.Vector3(...b).sub(from), l = way.length();
  return { bone, color, geo: new THREE.CylinderGeometry(rb, ra, l, 8).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize())).translate(...a) };
};
const leaf = (bone: string, at: V3, r: number, color: number) => add(bone, new THREE.IcosahedronGeometry(r, 1).scale(1.15, 0.8, 1), color, at);
/** Tips of the branches, where the blossoms open. */
export const TIPS: V3[] = [-1, 1].flatMap((s) => [[s * 0.62, 2.3, 0.02], [s * 0.36, 2.44, 0.06], [s * 0.78, 2.08, 0.0], [s * 0.48, 2.16, -0.06], [s * 0.24, 2.2, 0.08]] as V3[]);

/** The mountain spirit: a round mossy giant with branches for antlers. Faces -Z, stands on y = 0, about 2.4 high. */
export const createSpirit = species(() => ({
  cell: 0.045,
  joints: {
    body: { at: [0, 0.35, 0] }, chest: { at: [0, 0.85, 0], parent: 'body' }, head: { at: [0, 1.28, 0], parent: 'chest' }, eyes: { at: [0, 1.58, -0.36], parent: 'head' }, lids: { at: [0, 1.58, -0.36], parent: 'head' }, antlers: { at: [0, 1.84, 0], parent: 'head' },
    armL: { at: [-0.5, 1.02, 0], parent: 'chest' }, handL: { at: [-0.78, 0.66, -0.06], parent: 'armL' }, armR: { at: [0.5, 1.02, 0], parent: 'chest' }, handR: { at: [0.78, 0.66, -0.06], parent: 'armR' },
  },
  blobs: [
    tube('body', [0, 0.5, 0.02], [0, 0.62, 0.02], 0.56, 0.57), tube('body', [0, 0.45, -0.12], [0, 0.55, -0.14], 0.46), tube('chest', [0, 0.72, 0.02], [0, 1.0, 0], 0.55, 0.45),
    tube('head', [-0.09, 1.52, 0], [0.09, 1.52, 0], 0.39), tube('head', [0, 1.4, -0.06], [0, 1.4, 0.02], 0.36),
    ...sides((s, n) => [
      tube(`arm${n}`, [s * 0.44, 1.02, 0], [s * 0.72, 0.72, -0.04], 0.19, 0.16), tube(`hand${n}`, [s * 0.76, 0.66, -0.05], [s * 0.8, 0.36, -0.12], 0.155, 0.19), tube(`hand${n}`, [s * 0.72, 0.3, -0.22], [s * 0.7, 0.27, -0.26], 0.09),
      tube('body', [s * 0.3, 0.1, -0.26], [s * 0.32, 0.09, -0.46], 0.17, 0.15),
    ]),
  ],
  extras: [
    ...sides((s) => [
      add('eyes', egg(0.062, 0.92, 1.2, 0.5), 0x20130d, [s * 0.15, 1.565, -0.385], [0, -s * 0.36, 0]), add('eyes', egg(0.02), 0xffffff, [s * 0.15 + 0.02, 1.597, -0.42]),
      add('lids', new THREE.TorusGeometry(0.058, 0.011, 5, 12, PI), 0x4a3426, [s * 0.152, 1.555, -0.41], [0, -s * 0.36, 0]),
      limb('antlers', [s * 0.17, 1.82, 0], [s * 0.4, 2.02, 0.02], 0.055, 0.042), limb('antlers', [s * 0.4, 2.02, 0.02], [s * 0.62, 2.3, 0.02], 0.042, 0.02), limb('antlers', [s * 0.38, 2.0, 0.02], [s * 0.36, 2.44, 0.06], 0.036, 0.016), limb('antlers', [s * 0.5, 2.13, 0.02], [s * 0.78, 2.08, 0], 0.03, 0.014), limb('antlers', [s * 0.26, 1.9, 0], [s * 0.24, 2.2, 0.08], 0.03, 0.014), limb('antlers', [s * 0.37, 2.12, 0.03], [s * 0.48, 2.16, -0.06], 0.02, 0.012),
      leaf('chest', [s * 0.43, 1.2, 0.05], 0.13, 0x5f9a35), leaf('chest', [s * 0.54, 1.12, 0.12], 0.1, 0x86b844), leaf('head', [s * 0.3, 1.82, 0.12], 0.1, 0x86b844),
    ]),
    leaf('head', [0, 1.92, 0.05], 0.13, 0x5f9a35), leaf('head', [0.12, 1.9, 0.18], 0.1, 0x9cc94e), leaf('head', [-0.1, 1.9, -0.08], 0.085, 0x9cc94e),
    add('head', egg(0.035, 1.2, 0.8, 0.7), 0x7a5637, [0, 1.49, -0.445]), add('head', new THREE.TorusGeometry(0.06, 0.012, 5, 12, PI * 0.8), 0x4a3426, [0, 1.455, -0.425], [0.1, 0, PI + 0.31]),
  ],
  coat(x, y, z, n, bone, out) {
    // Stone below, moss on everything that sees the sky.
    out.copy(STONE).lerp(MOSS, ramp(-0.55, 0.15, n.y + sin(x * 9 + z * 7) * 0.12 + y * 0.12)).lerp(LIME, ramp(0.35, 0.95, n.y) * 0.8);
    if (bone === 'head') {
      const d = hypot(x / 0.31, (y - 1.53) / 0.245);
      out.lerp(FACE, ramp(1.04, 0.9, d) * ramp(-0.1, -0.2, z));
      out.lerp(BLUSH, ramp(0.075, 0.03, hypot(abs(x) - 0.225, (y - 1.485) * 1.2)) * ramp(-0.15, -0.25, z) * 0.8);
    } else if (bone === 'chest' || bone === 'body') out.lerp(LIME, ramp(0.42, 0.2, hypot(x, (y - 0.7) * 0.85)) * ramp(-0.2, -0.45, z) * 0.55);
  },
}));

export type SpiritPose = 'heap' | 'rise' | 'throw' | 'tired' | 'hurt' | 'free' | 'calm';
/** `swing` runs from 1 to 0 after a throw, `side` is the throwing arm, `wave` greets the machine. */
export function poseSpirit(d: Critter, name: SpiritPose, time: number, t: number, swing: number, side: 'L' | 'R', wave: number) {
  const b = d.bone; d.rest(name);
  const breath = sin(time * 1.7) * 0.02, shut = name === 'tired' || name === 'heap' || (name === 'free' && t < 5) || (name === 'calm' && time % 5.3 < 0.16);
  b.eyes.scale.setScalar(shut ? 0.001 : 1); b.lids.scale.setScalar(shut ? 1 : 0.001);
  b.chest.scale.setScalar(1 + breath);
  if (name === 'rise') { const up = ramp(1.2, 2.6, t); b.armL.rotation.z = -1.9 * up; b.armR.rotation.z = 1.9 * up; b.head.rotation.x = 0.3 * up; b.chest.rotation.z = sin(t * 17) * 0.03 * up; }
  else if (name === 'throw') {
    const wind = swing > 0.6 ? 1 - (1 - swing) / 0.4 : 0;
    b.chest.rotation.x = -0.06; b.chest.rotation.y = sin(time * 1.4) * 0.12; b.armL.rotation.z = -0.35; b.armR.rotation.z = 0.35;
    b[`arm${side}`].rotation.x = 0.35 + swing * 1.9 - wind * 0.7; b[`hand${side}`].rotation.x = swing * 0.7; b.chest.rotation.x -= swing * 0.22;
  } else if (name === 'tired') {
    const pant = sin(time * 5.2); b.body.rotation.x = -0.12; b.chest.rotation.x = -0.36 + pant * 0.03; b.head.rotation.x = -0.2 + pant * 0.05; b.armL.rotation.set(0.3, 0, 0.12); b.armR.rotation.set(0.3, 0, -0.12);
  } else if (name === 'hurt') { const k = sin(Math.min(1, t / 0.5) * PI * 0.5) * ramp(2.4, 1.5, t); b.chest.rotation.x = 0.3 * k; b.head.rotation.set(0.25 * k, 0, sin(t * 16) * 0.12 * k); b.armL.rotation.z = -1.5 * k + sin(t * 15) * 0.3 * k; b.armR.rotation.z = 1.5 * k + sin(t * 15) * 0.3 * k; }
  else if (name === 'free') { const up = ramp(1.5, 4.2, t) * ramp(7.4, 6, t); b.armL.rotation.z = -1.25 * up; b.armR.rotation.z = 1.25 * up; b.head.rotation.x = 0.28 * up; }
  else if (name === 'calm') {
    b.chest.rotation.z = sin(time * 0.7) * 0.03; b.head.rotation.set(sin(time * 0.9) * 0.04, sin(time * 0.5) * 0.12, sin(time * 0.7) * 0.07);
    b.armR.rotation.z = wave * 1.75; b.handR.rotation.z = wave * (0.35 + sin(time * 7) * 0.35); b.armL.rotation.x = max(0, cos(time * 0.7)) * 0.08;
  } else b.head.rotation.x = -0.2;
}
