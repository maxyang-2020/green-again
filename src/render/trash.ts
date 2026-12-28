import * as THREE from 'three';
import { NO_ZONE } from '../contracts';
import { fbm, hash2, mulberry, smooth } from '../levels/noise';
import { FIELD_GLSL, NOISE_GLSL, patch } from './glsl';
import { bakeHeap, HEAP_TILE } from './heap';
import { LITTER, farLitterGeometries, litterColor, litterGeometries, litterMaterial, pickLitter } from './litter';
import type { Field } from './field';

/** Bakes a flat colour into a geometry so parts can be merged. */
export function tint(geo: THREE.BufferGeometry, hex: number, topHex = hex): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  const a = new THREE.Color(hex), b = new THREE.Color(topHex), c = new THREE.Color();
  const p = g.attributes.position, out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    c.copy(a).lerp(b, (p.getY(i) - min.y) / Math.max(0.001, max.y - min.y));
    c.toArray(out, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return g;
}

export function lumpy(geo: THREE.BufferGeometry, amount: number, seed = 0): THREE.BufferGeometry {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + (hash2(Math.round(x * 97 + seed * 13), Math.round(y * 89 + z * 71)) - 0.5) * amount;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

interface Prop { shape: number; x: number; z: number; ground: number; lift: number; scale: number; min: number; quat: THREE.Quaternion; m: THREE.Matrix4; shown: boolean; r: number; g: number; b: number; }
interface Batch { near: THREE.InstancedMesh; far: THREE.InstancedMesh; caster: THREE.InstancedMesh | null; props: Prop[]; }


export class Trash {
  readonly group = new THREE.Group();
  private readonly surface: THREE.Mesh;
  private readonly base: Float32Array;
  private readonly byCell: (Prop[] | undefined)[];
  private readonly batches: Batch[] = [];
  private readonly frustum = new THREE.Frustum();
  private readonly sphere = new THREE.Sphere();
  private readonly pv = new THREE.Matrix4();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor(private readonly field: Field, renderer: THREE.WebGLRenderer) {
    const L = field.level, { cols, rows, cell } = L, n = cols * rows;
    const rand = mulberry(77);
    this.base = new Float32Array(n);
    const pos = new Float32Array(n * 3), index: number[] = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      const x = L.originX + (i + 0.5 + (rand() - 0.5) * 0.55) * cell, z = L.originZ + (j + 0.5 + (rand() - 0.5) * 0.55) * cell;
      pos[k * 3] = x; pos[k * 3 + 2] = z;
      this.base[k] = L.heightAt(x, z);
      if (i < cols - 1 && j < rows - 1) {
        const a = k, b = k + 1, c = k + cols, d = c + 1;
        if (L.trash[a] + L.trash[b] + L.trash[c] + L.trash[d] > 0) {
          if ((i + j) & 1) index.push(a, c, b, b, c, d); else index.push(a, c, d, a, d, b);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setIndex(index);
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const heap = bakeHeap(renderer);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.8 });
    patch(mat, 'heap', { ...field.uniforms, uHeapColor: { value: heap.color }, uHeapRelief: { value: heap.relief } }, (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vNw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vNw = normal;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\n${FIELD_GLSL}${NOISE_GLSL}varying vec3 vW; varying vec3 vNw;
          uniform sampler2D uHeapColor, uHeapRelief; vec3 heapNormal; float heapGloss;
          vec2 heapUv(vec2 p) { return vec2(p.x, -p.y) / ${HEAP_TILE.toFixed(1)}; }`)
        .replace('#include <color_fragment>', /* glsl */ `
          vec3 nw = normalize(vNw), w = pow(abs(nw), vec3(5.0)); w /= w.x + w.y + w.z;
          vec2 ut = heapUv(vW.xz), ux = heapUv(vec2(vW.z, -vW.y) + 2.3), uz = heapUv(vec2(vW.x, -vW.y) + 4.1);
          vec4 rt = texture2D(uHeapRelief, ut), rx = texture2D(uHeapRelief, ux), rz = texture2D(uHeapRelief, uz);
          vec3 ct = texture2D(uHeapColor, ut).rgb, cx = texture2D(uHeapColor, ux).rgb, cz = texture2D(uHeapColor, uz).rgb;
          vec3 c = ct * ct * w.y + cx * cx * w.x + cz * cz * w.z;
          float relief = rt.b * w.y + rx.b * w.x + rz.b * w.z, depth = fieldAt(vW.xz).r * 3.5;
          // The rim breaks up into single pieces instead of ending in a cut line.
          float rim = 0.42 - depth + (vnoise(vW.xz * 1.7) - 0.5) * 0.3;
          if (depth < 0.02 || (rim > 0.0 && relief < rim * 1.15)) discard;
          float macro = fbm2(vW.xz * 0.16);
          c *= mix(0.72, 1.2, macro) * mix(0.8, 1.08, smoothstep(0.1, 1.8, depth));
          c = mix(c, c * vec3(1.05, 0.9, 0.72), smoothstep(0.45, 0.75, fbm2(vW.xz * 0.31 + 20.0)) * 0.7);
          // Weathered and darker than the loose pieces on top, so those stay readable.
          c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))) * vec3(1.08, 0.98, 0.84), 0.46) * 0.6;
          diffuseColor.rgb = c;
          vec2 bt = rt.rg * 2.0 - 1.0, bx = rx.rg * 2.0 - 1.0, bz = rz.rg * 2.0 - 1.0;
          heapNormal = normalize(nw + (vec3(bt.x, 0.0, bt.y) * w.y + vec3(0.0, -bx.y, bx.x) * w.x + vec3(bz.x, -bz.y, 0.0) * w.z) * 0.95);
          heapGloss = rt.a * w.y + rx.a * w.x + rz.a * w.z;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(1.05 - heapGloss * 0.6, 0.42, 1.0);')
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(heapNormal, 0.0)).xyz);');
    });
    this.surface = new THREE.Mesh(geo, mat);
    this.surface.castShadow = this.surface.receiveShadow = true;
    this.surface.frustumCulled = false;
    this.group.add(this.surface);

    // Loose props, one instanced mesh per zone and shape so hidden zones are culled.
    const shapes = litterGeometries();
    const propMat = litterMaterial();
    const planned: { shape: number; zone: number; x: number; z: number; depth: number; k: number }[] = [];
    for (let k = 0; k < n; k++) {
      const d = L.trash[k];
      if (d <= 0 || L.zoneOf[k] === NO_ZONE) continue;
      const x0 = L.originX + (k % cols) * cell, z0 = L.originZ + Math.floor(k / cols) * cell;
      const clump = fbm(x0 * 0.2, z0 * 0.2 + 60, 2);
      const count = (d < 0.35 ? 0.35 : 0.6) + clump * 0.6;
      for (let c = count; c > 0; c -= 1) if (rand() < c) planned.push({ shape: pickLitter(rand()), zone: L.zoneOf[k], x: x0 + rand(), z: z0 + rand(), depth: d, k });
    }
    this.byCell = new Array(n);
    const euler = new THREE.Euler();
    const color = new THREE.Color(), simple = farLitterGeometries();
    // Draws into the shadow map only.
    const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    shapes.forEach((shape, si) => {
      const list = planned.filter((p) => p.shape === si);
      const batch = (geo: THREE.BufferGeometry, mat: THREE.Material, cast: boolean) => {
        const mesh = new THREE.InstancedMesh(geo, mat, list.length);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3).setUsage(THREE.DynamicDrawUsage);
        mesh.castShadow = cast; mesh.receiveShadow = mat !== ghost; mesh.frustumCulled = false; mesh.count = 0;
        this.group.add(mesh);
        return mesh;
      };
      const casts = LITTER[si].shadow;
      const props = list.map((p) => {
        euler.set((rand() - 0.5) * 0.9, rand() * 6.28, (rand() - 0.5) * 0.9);
        litterColor(si, rand(), color);
        const prop: Prop = {
          shape: si, x: p.x, z: p.z, ground: L.heightAt(p.x, p.z), lift: -0.16 + rand() * 0.12, scale: LITTER[si].size * (0.78 + rand() * 0.45),
          min: Math.min(p.depth * 0.6, 0.08 + rand() * 0.4), quat: new THREE.Quaternion().setFromEuler(euler), m: new THREE.Matrix4(), shown: true, r: color.r, g: color.g, b: color.b,
        };
        (this.byCell[p.k] ??= []).push(prop);
        this.place(prop, p.depth);
        return prop;
      });
      this.batches.push({ near: batch(shape, propMat, false), far: batch(simple[si], propMat, casts), caster: casts ? batch(simple[si], ghost, true) : null, props });
    });
    for (let k = 0; k < n; k++) field.moved.push(k);
    this.update();
  }

  private place(p: Prop, depth: number) {
    const s = p.scale * Math.min(1, Math.max(0, (depth - p.min * 0.5) / (p.min * 0.5 + 0.01)));
    p.shown = s > 0.01;
    this.v.set(p.x, p.ground + depth + p.lift * p.scale, p.z);
    p.m.compose(this.v, p.quat, this.s.setScalar(s));
  }

  /** Fills the instance buffers with just the pieces the camera can see. Beyond `near` metres a piece uses its simple model. */
  cull(camera: THREE.PerspectiveCamera, carX: number, carZ: number, near: number) {
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const eye = camera.position;
    for (const b of this.batches) {
      let n = 0, f = 0;
      for (const p of b.props) {
        if (!p.shown) continue;
        const e = p.m.elements;
        // Generous radius: a piece just off screen can still drop a shadow into view.
        this.sphere.center.set(e[12], e[13], e[14]); this.sphere.radius = 2;
        if (!this.frustum.intersectsSphere(this.sphere)) continue;
        const dx = e[12] - eye.x, dy = e[13] - eye.y, dz = e[14] - eye.z, close = dx * dx + dy * dy + dz * dz < near * near;
        const mesh = close ? b.near : b.far, i = close ? n++ : f++, c = mesh.instanceColor!.array as Float32Array;
        mesh.instanceMatrix.array.set(e, i * 16);
        c[i * 3] = p.r; c[i * 3 + 1] = p.g; c[i * 3 + 2] = p.b;
        // The machine presses pieces under it down into the heap.
        const press = smooth(2.7, 1.5, Math.hypot(e[12] - carX, e[14] - carZ)) * 0.85;
        if (press > 0) mesh.instanceMatrix.array[i * 16 + 13] -= press;
        if (close && b.caster) { b.caster.instanceMatrix.array.set(e, i * 16); b.caster.instanceMatrix.array[i * 16 + 13] -= press; }
      }
      for (const [mesh, count] of [[b.near, n], [b.far, f], [b.caster, n]] as const) {
        if (!mesh) continue;
        mesh.count = count; mesh.visible = count > 0;
        if (!count) continue;
        for (const [attr, size] of [[mesh.instanceMatrix, 16], [mesh.instanceColor!, 3]] as const) { attr.clearUpdateRanges(); attr.addUpdateRange(0, count * size); attr.needsUpdate = true; }
      }
    }
  }

  update() {
    const { moved, shown } = this.field;
    if (!moved.length) return;
    const pos = this.surface.geometry.attributes.position as THREE.BufferAttribute;
    for (const k of moved) {
      const d = shown[k];
      pos.setY(k, this.base[k] + (d > 0.02 ? d : -0.1));
      const props = this.byCell[k];
      if (props) for (const p of props) this.place(p, d);
    }
    const { cols, rows } = this.field.level, nor = this.surface.geometry.attributes.normal as THREE.BufferAttribute;
    const h = (k: number) => this.base[k] + shown[k];
    for (const c of moved) for (const k of [c, c - 1, c + 1, c - cols, c + cols]) {
      if (k < 0 || k >= shown.length) continue;
      const i = k % cols, j = (k - i) / cols;
      const x = h(i ? k - 1 : k) - h(i < cols - 1 ? k + 1 : k), z = h(j ? k - cols : k) - h(j < rows - 1 ? k + cols : k), l = Math.hypot(x, 2, z);
      nor.setXYZ(k, x / l, 2 / l, z / l);
    }
    pos.needsUpdate = nor.needsUpdate = true;
  }
}
