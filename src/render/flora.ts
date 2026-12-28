import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NO_ZONE } from '../contracts';
import { fbm, mulberry, smooth } from '../levels/noise';
import { halfWidth, heightAt, streamHalf, streamX, STREAM_TOP, VALLEY_Y } from '../levels';
import { FIELD_GLSL, patch } from './glsl';
import { lumpy, tint } from './trash';
import type { Field } from './field';

/** GROW: 'sprout' pops out of the ground with regrowth, 'recolour' is always there and turns green. */
function growPatch(mat: THREE.Material, field: Field, mode: 'sprout' | 'recolour', sway: number, dodge: [number, number]) {
  return patch(mat, `grow-${mode}-${sway}-${dodge}-${mat.type}-${mat.side}`, field.uniforms, (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${FIELD_GLSL}attribute float aPhase; varying float vGrow;`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        vec3 root = instanceMatrix[3].xyz;
        float g = fieldAt(root.xz).g;
        vGrow = smoothstep(0.1 + aPhase * 0.4, 0.5 + aPhase * 0.4, g);
        ${mode === 'sprout' ? /* glsl */ `
          float grow = smoothstep(0.15 + aPhase * 0.5, 0.5 + aPhase * 0.5, g);
          grow *= 1.0 + 0.35 * sin(grow * 3.1416);
          vec2 away = root.xz - uCar.xz; away.y *= away.y > 0.0 ? 0.6 : 1.0;
          grow *= smoothstep(${dodge[0].toFixed(2)}, ${dodge[1].toFixed(2)}, length(away));
          transformed *= grow;` : 'transformed *= mix(0.86, 1.0, vGrow);'}
        float bend = position.y * position.y * ${sway.toFixed(3)};
        transformed.x += sin(uTime * 1.7 + root.x * 0.35 + root.z * 0.2 + aPhase * 3.0) * bend;
        transformed.z += cos(uTime * 1.3 + root.x * 0.2 + aPhase * 5.0) * bend * 0.6;`);
    // Thin blades are lit like the ground they stand on, whichever side faces the camera.
    if (mat.side === THREE.DoubleSide) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
    if (mode === 'recolour') s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGrow;')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float grey = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
        diffuseColor.rgb = mix(vec3(0.62, 0.5, 0.4) * (grey * 0.8 + 0.05), diffuseColor.rgb, vGrow);`);
  });
}

function blob(r: number, y: number, x: number, z: number, low: number, high: number, seed: number, squash = 0.86) {
  const g = lumpy(new THREE.IcosahedronGeometry(r, 1), 0.22, seed).scale(1, squash, 1);
  return tint(g.translate(x, y, z), low, high);
}
const trunk = (r: number, h: number, hex: number) => tint(new THREE.CylinderGeometry(r * 0.6, r, h, 6).translate(0, h / 2, 0), hex);

function roundTree(low: number, high: number, bark = 0x6d5139) {
  return mergeGeometries([trunk(0.2, 1.7, bark), blob(1.15, 2.5, 0, 0, low, high, 1), blob(0.8, 2.1, 0.85, 0.25, low, high, 2), blob(0.75, 2.2, -0.75, -0.3, low, high, 3), blob(0.7, 3.25, 0.2, -0.1, low, high, 4)]);
}
/** Forest filler: same silhouette from afar at a third of the triangles. */
function farTree(low: number, high: number) {
  return mergeGeometries([tint(new THREE.CylinderGeometry(0.12, 0.2, 1.7, 4, 1, true).translate(0, 0.85, 0), 0x6d5139), blob(1.35, 2.45, 0, 0, low, high, 1, 0.95), tint(lumpy(new THREE.IcosahedronGeometry(0.95, 0), 0.2, 2).translate(0.85, 2.1, 0.3), low, high)]);
}
function farPine(low: number, high: number) {
  return mergeGeometries([[1.3, 1.9, 1.3], [0.95, 1.7, 2.3], [0.55, 1.5, 3.4]].map(([r, h, y]) => tint(new THREE.ConeGeometry(r, h, 7, 1, true).translate(0, y, 0), low, high)));
}
function pine(low: number, high: number) {
  const tiers = [[1.25, 1.5, 1.2], [1.0, 1.4, 2.05], [0.74, 1.25, 2.85], [0.46, 1.05, 3.6]].map(([r, h, y], i) =>
    tint(lumpy(new THREE.ConeGeometry(r, h, 9), 0.1, i).translate(0, y, 0), low, high));
  return mergeGeometries([trunk(0.18, 1.1, 0x5b4331), ...tiers]);
}
function bush(low: number, high: number) {
  return mergeGeometries([blob(0.5, 0.32, 0, 0, low, high, 5), blob(0.36, 0.26, 0.45, 0.1, low, high, 6), blob(0.34, 0.24, -0.35, 0.25, low, high, 7)]);
}
export function flower(petal: number, heart: number) {
  const parts = [tint(new THREE.CylinderGeometry(0.014, 0.02, 0.42, 3).translate(0, 0.21, 0), 0x4c7f33)];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    parts.push(tint(new THREE.CircleGeometry(0.095, 4).rotateX(-Math.PI / 2 + 0.35).translate(0, 0, 0.09).rotateY(a).translate(0, 0.43, 0), petal));
  }
  parts.push(tint(new THREE.TetrahedronGeometry(0.065, 0).translate(0, 0.45, 0), heart));
  return mergeGeometries(parts);
}
function tuft() {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const a = i * 2.4, h = 0.3 + (i % 3) * 0.1, lean = 0.13 + (i % 2) * 0.07;
    const g = new THREE.BufferGeometry();
    const c = Math.cos(a), s = Math.sin(a), w = 0.042;
    const bx = c * 0.09, bz = s * 0.09;
    g.setAttribute('position', new THREE.Float32BufferAttribute([bx - s * w, 0, bz + c * w, bx + s * w, 0, bz - c * w, bx + c * lean, h, bz + s * lean], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(6), 2));
    parts.push(tint(g, 0x5a9238, 0xb9dc62));
  }
  return mergeGeometries(parts);
}

interface Spot { x: number; z: number; s: number; }

export class Flora {
  readonly group = new THREE.Group();
  private readonly grass: THREE.InstancedMesh[] = [];

  constructor(field: Field) {
    const L = field.level, rand = mulberry(4242);
    const M = L.museum;
    const built = (x: number, z: number, pad: number) =>
      (M && Math.abs(x - M.x) < M.halfX + pad && z > M.z0 - 0.4 - pad && z < M.z1 + 0.4 + (pad > 0.5 ? 14 : pad)) ||
      L.stations.some((s) => Math.hypot(x - s.x, z - s.z) < 5.5 + pad) ||
      // Nothing tall between the camera and the station hall.
      (pad > 0.5 && L.stations.some((s) => Math.abs(x - s.x + 4.6) < 4.2 && z > s.z - 3 && z < s.z + 8.5)) || L.obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + pad)
      || (z > STREAM_TOP - 2 && [-3, 0, 3].some((d) => Math.abs(x - streamX(z + d)) < streamHalf(z + d) * 1.7 + pad * 0.6));
    const S = L.spirit;
    const blocked = (x: number, z: number, pad: number) => built(x, z, pad) || (!!S && pad > 0.3 && (Math.hypot(x - S.x, z - S.z) < S.r + 2 + pad || Math.hypot(x - S.bell.x, z - S.bell.z) < 2.4 + pad || (pad > 0.5 && ((Math.abs(x - S.x) < 7 && z > S.z && z < S.z + 13) || (Math.abs(x - S.bell.x) < 3 && z > S.bell.z && z < S.bell.z + 6)))));
    const zoneAt = (x: number, z: number) => {
      const i = Math.floor(x - L.originX), j = Math.floor(z - L.originZ);
      return i < 0 || j < 0 || i >= L.cols || j >= L.rows ? NO_ZONE : L.zoneOf[j * L.cols + i];
    };

    const plant = (geo: THREE.BufferGeometry, spots: Spot[], mode: 'sprout' | 'recolour', sway: number, dodge: [number, number], shadow: boolean, tones: number[], tile = 34) => {
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: shadow, side: shadow ? THREE.FrontSide : THREE.DoubleSide });
      growPatch(mat, field, mode, sway, dodge);
      const depth = shadow ? growPatch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), field, 'sprout', sway, dodge) : null;
      const depthStill = shadow && mode === 'recolour' ? growPatch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), field, 'recolour', sway, dodge) : depth;
      const tiles = new Map<string, Spot[]>();
      for (const p of spots) {
        const key = `${Math.floor(p.x / tile)},${Math.floor(p.z / tile)}`;
        (tiles.get(key) ?? tiles.set(key, []).get(key)!).push(p);
      }
      const o = new THREE.Object3D(), c = new THREE.Color();
      for (const list of tiles.values()) {
        const g = geo.clone();
        g.setAttribute('aPhase', new THREE.InstancedBufferAttribute(Float32Array.from(list, () => rand()), 1));
        const mesh = new THREE.InstancedMesh(g, mat, list.length);
        list.forEach((p, i) => {
          o.position.set(p.x, heightAt(p.x, p.z) - 0.04, p.z);
          o.rotation.set(0, rand() * 6.28, 0);
          o.scale.set(p.s, p.s * (0.88 + rand() * 0.24), p.s);
          o.updateMatrix();
          mesh.setMatrixAt(i, o.matrix);
          mesh.setColorAt(i, c.set(tones[Math.floor(rand() * tones.length)]));
        });
        mesh.computeBoundingSphere();
        mesh.castShadow = shadow;
        mesh.receiveShadow = true;
        if (depthStill) mesh.customDepthMaterial = depthStill;
        this.group.add(mesh);
        if (!shadow) this.grass.push(mesh);
      }
    };

    // Grass everywhere, thicker on the ridge.
    const grass: Spot[] = [];
    for (let z = -128; z < 44; z += 0.42) {
      const w = halfWidth(z) + 9;
      for (let x = -w; x < w; x += 0.42) {
        const px = x + (rand() - 0.5) * 0.5, pz = z + (rand() - 0.5) * 0.5;
        const inside = Math.abs(px) < w - 9;
        if (rand() > (inside ? 0.74 : 0.3) || blocked(px, pz, 0.1)) continue;
        const thick = fbm(px * 0.16, pz * 0.16, 2);
        if (thick < 0.3) continue;
        grass.push({ x: px, z: pz, s: 0.75 + thick * 1.05 });
      }
    }
    plant(tuft(), grass, 'sprout', 0.35, [0.9, 1.9], false, [0xffffff, 0xf2ffd8, 0xe0f2c8, 0xfff4c4], 24);

    // Flowers in drifts, palette per zone; the alpine meadow is the showpiece.
    const palettes: [number, number][][] = [
      [[0xffffff, 0xf2b632], [0xf6c945, 0xb8762a]],
      [[0x8fb8f0, 0xf7e9a0], [0xffffff, 0xf2b632]],
      [[0xe9dff5, 0xf2c14e], [0xf08a5d, 0x7a3b20]],
      [[0xf07ba6, 0xffe08a], [0x9b7be0, 0xffe08a], [0xffd34f, 0xc7722c], [0xf4f0ff, 0xf2b632]],
      [[0x7f9df2, 0xffffff], [0xffffff, 0xf2b632]],
    ];
    const beds = palettes.map((p) => p.map(() => [] as Spot[]));
    for (let i = 0; i < 90000; i++) {
      const z = -124 + rand() * 158, x = (rand() * 2 - 1) * (halfWidth(z) + 3), zone = zoneAt(x, z);
      if (zone === NO_ZONE) continue;
      const kinds = palettes[zone], kind = Math.floor(rand() * kinds.length);
      const drift = fbm(x * 0.13 + kind * 40, z * 0.13 + zone * 9, 2);
      if (drift < (zone === 3 ? 0.42 : 0.62) || rand() > (zone === 3 ? 0.55 : 0.3) || blocked(x, z, 0.3)) continue;
      beds[zone][kind].push({ x, z, s: (zone === 3 ? 1.15 : 1) * (0.8 + rand() * 0.6) });
    }
    beds.forEach((kinds, zone) => kinds.forEach((spots, k) => plant(flower(...palettes[zone][k]), spots, 'sprout', 0.25, [1.0, 2.0], false, [0xffffff, 0xf4f0e6])));

    // Trees on the ridge: sparse, so the player can always see the machine.
    const species = [
      [roundTree(0x3f7a34, 0x9ac653), roundTree(0x4d8a3a, 0xb6d25e)],
      [roundTree(0x3a7a4a, 0x8cc77a), roundTree(0x55923c, 0xc3d86a)],
      [pine(0x1f5a44, 0x5c9c62), pine(0x2b6a4c, 0x7bb06c)],
      [roundTree(0xc94f7c, 0xff9dbb, 0x5b4038), pine(0x2d6b55, 0x7fb48a)],
      [pine(0x28604f, 0x8fc0a0), pine(0x28604f, 0x7fae92)],
    ];
    const counts = [78, 60, 95, 48, 20];
    const taken: Spot[] = [];
    species.forEach((pair, zone) => {
      const lists: Spot[][] = [[], []];
      let made = 0;
      for (let t = 0; t < 6000 && made < counts[zone]; t++) {
        const z = -122 + rand() * 166, x = (rand() * 2 - 1) * (halfWidth(z) + 1);
        // The strip in front of the first zone belongs to it.
        if ((z > 32 ? 0 : zoneAt(x, z)) !== zone || blocked(x, z, 1.6)) continue;
        const edge = Math.abs(x) / halfWidth(z);
        if (rand() > 0.25 + edge * 0.75) continue;
        if (taken.some((q) => Math.hypot(q.x - x, q.z - z) < (zone === 2 ? 3 : 4.2))) continue;
        const spot = { x, z, s: (zone === 4 ? 0.65 : 0.85) + rand() * 0.4 };
        taken.push(spot); lists[rand() < 0.6 ? 0 : 1].push(spot); made++;
      }
      pair.forEach((g, i) => plant(g, lists[i], 'sprout', 0.006, [2.6, 4.6], true, [0xffffff, 0xfff6e0, 0xeaf6e4]));
    });
    const bushes: Spot[] = [];
    for (let i = 0; i < 1500 && bushes.length < 330; i++) {
      const z = -122 + rand() * 155, x = (rand() * 2 - 1) * (halfWidth(z) + 2);
      if (blocked(x, z, 0.7) || fbm(x * 0.1, z * 0.1 + 5, 2) < 0.45) continue;
      bushes.push({ x, z, s: 0.7 + rand() * 0.7 });
    }
    plant(bush(0x3d7436, 0x93bd52), bushes, 'sprout', 0.02, [1.8, 3], true, [0xffffff, 0xf3ffe0, 0xffeec4]);

    // Flank and valley forest: grey while the mountain is sick, green when its zone recovers.
    const forest: Spot[][] = [[], []];
    for (let i = 0; i < 26000 && forest[0].length + forest[1].length < 2300; i++) {
      const z = -190 + rand() * 262, x = (rand() * 2 - 1) * 135;
      const over = Math.abs(x) - halfWidth(z);
      if (z < 40 && z > -128 && over < 5) continue;
      if (z >= 40 && Math.abs(x) < 46 && z < 72) continue;
      const y = heightAt(x, z);
      if (y < VALLEY_Y + 1.7) continue;
      const slope = Math.hypot(heightAt(x + 1, z) - y, heightAt(x, z + 1) - y);
      if (slope > 1.0 || fbm(x * 0.05, z * 0.05 + 3, 3) < 0.4 - smooth(5, 30, over) * 0.06) continue;
      forest[rand() < smooth(-8, 14, y) * 0.85 + 0.1 ? 1 : 0].push({ x, z, s: 1 + rand() * 0.75 });
    }
    plant(farTree(0x35702f, 0x8dbb4e), forest[0], 'recolour', 0.004, [0, 0.1], true, [0xffffff, 0xf0f8d8, 0xffefc8], 40);
    plant(farPine(0x1d5640, 0x5a9a62), forest[1], 'recolour', 0.004, [0, 0.1], true, [0xffffff, 0xe6f6e6, 0xf6f2d8], 40);
  }

  setQuality(q: 'low' | 'high') {
    for (const m of this.grass) {
      m.userData.full ??= m.count;
      m.count = q === 'low' ? Math.ceil(m.userData.full * 0.4) : m.userData.full;
    }
  }
}
