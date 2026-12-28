import * as THREE from 'three';
import { litterColor, litterGeometries, litterMaterial, pickLitter } from './litter';

interface Chunk { alive: boolean; p: THREE.Vector3; v: THREE.Vector3; q: THREE.Euler; w: THREE.Vector3; s: number; t: number; life: number; to: (() => THREE.Vector3) | null; from: THREE.Vector3; arc: number; floor: number; }

/** Flying garbage, dust puffs, petals and sparks. All pooled. */
export class Particles {
  readonly group = new THREE.Group();
  private readonly meshes: THREE.InstancedMesh[] = [];
  private readonly chunks: Chunk[][] = [];
  private readonly points: THREE.Points;
  private readonly N = 900;
  private readonly pos = new Float32Array(this.N * 3);
  private readonly vel = new Float32Array(this.N * 3);
  private readonly tint = new Float32Array(this.N * 4);
  private readonly shape = new Float32Array(this.N * 4); // size, life left, life total, kind
  private readonly grav = new Float32Array(this.N);
  private next = 0;
  readonly scale = { value: 1 };
  private readonly m = new THREE.Matrix4();
  private readonly quat = new THREE.Quaternion();
  private readonly sv = new THREE.Vector3();

  constructor() {
    const mat = litterMaterial();
    litterGeometries().forEach((g, shape) => {
      const mesh = new THREE.InstancedMesh(g, mat, 40);
      mesh.frustumCulled = false; mesh.castShadow = true;
      this.m.makeScale(0, 0, 0);
      const pool: Chunk[] = [];
      for (let i = 0; i < 40; i++) {
        mesh.setMatrixAt(i, this.m); mesh.setColorAt(i, litterColor(shape, Math.random()));
        pool.push({ alive: false, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Euler(), w: new THREE.Vector3(), s: 1, t: 0, life: 1, to: null, from: new THREE.Vector3(), arc: 1, floor: -99 });
      }
      this.meshes.push(mesh); this.chunks.push(pool); this.group.add(mesh);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aTint', new THREE.BufferAttribute(this.tint, 4));
    g.setAttribute('aShape', new THREE.BufferAttribute(this.shape, 4));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uScale: this.scale },
      vertexShader: /* glsl */ `attribute vec4 aTint, aShape; uniform float uScale; varying vec4 vC; varying float vK, vA;
        void main() { float a = clamp(aShape.y / max(aShape.z, 0.001), 0.0, 1.0); vK = aShape.w; vA = aShape.y * 4.0 + aTint.r * 9.0; vC = aTint;
          float grow = vK < 0.5 ? 1.0 + (1.0 - a) * 1.8 : 1.0; vC.a *= vK < 0.5 ? a * smoothstep(1.0, 0.85, a) : smoothstep(0.0, 0.25, a);
          vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aShape.y > 0.0 ? aShape.x * grow * uScale / -mv.z : 0.0; }`,
      fragmentShader: /* glsl */ `varying vec4 vC; varying float vK, vA;
        void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float a;
          if (vK < 0.5) { a = smoothstep(1.0, 0.1, length(p)); a *= a; }
          else if (vK < 1.5) { float c = cos(vA), s = sin(vA); p = mat2(c, s, -s, c) * p; p.x *= 1.0 + 1.2 * abs(sin(vA * 0.7)); a = step(length(p * vec2(1.0, 0.62) + vec2(0.0, 0.12 * p.x)), 0.6); }
          else { a = pow(max(0.0, 1.0 - length(p)), 2.0) * 2.0; }
          if (a * vC.a < 0.01) discard; gl_FragColor = vec4(vC.rgb * (vK > 1.5 ? 2.2 : 1.0), a * vC.a);
          #include <colorspace_fragment>
        }`,
    }));
    this.points.frustumCulled = false; this.points.renderOrder = 6;
    this.group.add(this.points);
  }

  private chunk(): { c: Chunk } | null {
    const k = pickLitter(Math.random());
    const pool = this.chunks[k], c = pool.find((q) => !q.alive);
    return c ? { c } : null;
  }

  /** Garbage thrown from a point towards a moving target along an arc. */
  stream(from: THREE.Vector3, to: () => THREE.Vector3, count: number, spread: number, seconds: number, arc: number, size = 0.8) {
    for (let i = 0; i < count; i++) {
      const got = this.chunk(); if (!got) return;
      const c = got.c;
      c.alive = true; c.t = -Math.random() * seconds * 0.6; c.life = seconds * (0.7 + Math.random() * 0.5); c.to = to; c.arc = arc * (0.7 + Math.random() * 0.6);
      c.from.set(from.x + (Math.random() - 0.5) * spread, from.y + Math.random() * 0.3, from.z + (Math.random() - 0.5) * spread);
      c.p.copy(c.from); c.s = size * (0.6 + Math.random() * 0.6); c.w.set(Math.random() * 9 - 4.5, Math.random() * 9 - 4.5, Math.random() * 9 - 4.5);
    }
  }

  /** Garbage knocked loose, falls back down. */
  burst(at: THREE.Vector3, count: number, power: number) {
    for (let i = 0; i < count; i++) {
      const got = this.chunk(); if (!got) return;
      const c = got.c, a = Math.random() * 6.28, r = Math.random() * power * 0.55;
      c.alive = true; c.t = 0; c.life = 1.1 + Math.random() * 0.4; c.to = null; c.floor = at.y - 0.4;
      c.p.copy(at); c.v.set(Math.cos(a) * r, power * (0.5 + Math.random() * 0.6), Math.sin(a) * r);
      c.s = 0.4 + Math.random() * 0.45; c.w.set(Math.random() * 12 - 6, Math.random() * 12 - 6, Math.random() * 12 - 6);
    }
  }

  /** kind 0 dust, 1 petal or leaf, 2 spark. */
  puff(x: number, y: number, z: number, o: { n: number; spread: number; up: number; out: number; size: number; life: number; color: THREE.Color; alpha: number; kind?: number; grav?: number }) {
    for (let i = 0; i < o.n; i++) {
      const k = this.next; this.next = (k + 1) % this.N;
      const a = Math.random() * 6.28, r = Math.random();
      this.pos.set([x + Math.cos(a) * r * o.spread, y + Math.random() * 0.4, z + Math.sin(a) * r * o.spread], k * 3);
      this.vel.set([Math.cos(a) * o.out * r, o.up * (0.5 + Math.random() * 0.7), Math.sin(a) * o.out * r], k * 3);
      const j = 0.88 + Math.random() * 0.24;
      this.tint.set([o.color.r * j, o.color.g * j, o.color.b * j, o.alpha], k * 4);
      const life = o.life * (0.6 + Math.random() * 0.7);
      this.shape.set([o.size * (0.6 + Math.random() * 0.8), life, life, o.kind ?? 0], k * 4);
      this.grav[k] = o.grav ?? 0;
    }
  }

  clear() {
    this.m.makeScale(0, 0, 0);
    this.meshes.forEach((mesh, k) => { this.chunks[k].forEach((c, i) => { c.alive = false; mesh.setMatrixAt(i, this.m); }); mesh.instanceMatrix.needsUpdate = true; });
    for (let k = 0; k < this.N; k++) this.shape[k * 4 + 1] = 0;
  }

  update(dt: number) {
    this.meshes.forEach((mesh, k) => {
      let touched = false;
      this.chunks[k].forEach((c, i) => {
        if (!c.alive) return;
        touched = true; c.t += dt;
        const t = c.t / c.life;
        if (t >= 1) { c.alive = false; this.m.makeScale(0, 0, 0); mesh.setMatrixAt(i, this.m); return; }
        let s = c.s;
        if (c.t < 0) s = 0;
        else {
          if (c.to) { c.p.lerpVectors(c.from, c.to(), t * t * (3 - 2 * t)); c.p.y += Math.sin(t * Math.PI) * c.arc; s *= t > 0.85 ? (1 - t) / 0.15 : Math.min(1, t * 8); }
          else { c.v.y -= 14 * dt; c.p.addScaledVector(c.v, dt); if (c.p.y < c.floor) { c.p.y = c.floor; c.v.set(0, 0, 0); c.w.set(0, 0, 0); } s *= t > 0.75 ? (1 - t) / 0.25 : 1; }
          c.q.x += c.w.x * dt; c.q.y += c.w.y * dt; c.q.z += c.w.z * dt;
        }
        this.m.compose(c.p, this.quat.setFromEuler(c.q), this.sv.setScalar(s));
        mesh.setMatrixAt(i, this.m);
      });
      if (touched) mesh.instanceMatrix.needsUpdate = true;
    });
    for (let k = 0; k < this.N; k++) {
      if (this.shape[k * 4 + 1] <= 0) continue;
      this.shape[k * 4 + 1] -= dt;
      const petal = this.shape[k * 4 + 3] === 1, drag = Math.exp(-dt * (petal ? 0.7 : 1.8));
      for (let a = 0; a < 3; a++) { this.pos[k * 3 + a] += this.vel[k * 3 + a] * dt; this.vel[k * 3 + a] *= drag; }
      this.vel[k * 3 + 1] -= this.grav[k] * dt;
      if (petal) this.pos[k * 3] += Math.sin(this.shape[k * 4 + 1] * 3 + k) * dt * 0.8;
    }
    for (const n of ['position', 'aTint', 'aShape']) this.points.geometry.attributes[n].needsUpdate = true;
  }
}
