import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GameView, LevelData } from '../contracts';
import { heightAt } from '../levels';
import { clamp } from '../levels/noise';
import { createDog, poseDog } from './animals';
import { B, C, part, V } from './finds';
import { lumpy } from './trash';
import type { Field } from './field';

const GOLD = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55, flatShading: true });


/** Big for its kind, so it reads next to the machine. */
class Dog {
  private readonly body = createDog();
  readonly root = this.body.root;
  private readonly beam: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private step = 0; private y = 0; private bark = 0; private quiet = 0;

  constructor() {
    // Column of light on the exact spot of the find.
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.75, 7, 20, 1, true).translate(0, 3.5, 0), new THREE.MeshBasicMaterial({ color: 0xffd257, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    const g = this.beam.geometry, p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) c.fill(1 - p.getY(i) / 7, i * 3, i * 3 + 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); this.beam.material.vertexColors = true;
    this.root.scale.setScalar(1.5);
  }
  get light() { return this.beam; }
  speak() { this.bark = 1; }

  update(view: Readonly<GameView>, ground: number, dt: number, time: number) {
    const d = view.dog; this.root.visible = d.active; this.beam.visible = d.active && d.mode === 'point';
    if (!d.active) return;
    const moving = d.speed > 0.5, happy = d.mode === 'cheer';
    this.y += (ground - this.y) * Math.min(1, dt * 14 + (Math.abs(ground - this.y) > 4 ? 1 : 0));
    this.step += dt * (5 + d.speed * 1.5); this.bark = Math.max(0, this.bark - dt * 4); this.quiet = moving || happy ? 0 : this.quiet + dt;
    this.root.position.set(d.x, this.y + (happy ? Math.abs(Math.sin(time * 9)) * 0.5 : 0), d.z); this.root.rotation.set(0, d.yaw, 0);
    // Stands for a moment before it sits down.
    poseDog(this.body, moving ? 'run' : this.quiet > 0.25 ? 'sit' : 'stand', time, this.step);
    this.body.bone.head.rotation.x += Math.sin(this.bark * Math.PI) * 0.4; this.body.settle(dt);
  }
}

function truckBody() {
  const g = 0xe8a01c, deep = 0xb8740f, dark = 0x3a3024;
  return mergeGeometries([
    part(B(2.3, 1.9, 3.9), g, 0, 2.25, 0.95, 0, 0, 0, 0xffc540), part(B(2.36, 0.16, 4), deep, 0, 1.3, 0.95), part(B(2.36, 0.12, 4), deep, 0, 3.22, 0.95),
    ...[-1.1, -0.1, 0.9, 1.9, 2.8].flatMap((z) => [-1, 1].map((s) => part(B(0.1, 1.86, 0.14), deep, s * 1.18, 2.25, z))),
    part(B(2.1, 1.5, 1.6), g, 0, 1.75, -2.0, 0, 0, 0, 0xffc540), part(B(1.8, 0.65, 0.08), 0x9fd3e0, 0, 2.05, -2.81), part(B(0.08, 0.55, 0.9), 0x9fd3e0, 1.05, 2.05, -2.05), part(B(0.08, 0.55, 0.9), 0x9fd3e0, -1.05, 2.05, -2.05),
    part(B(2.2, 0.32, 0.2), deep, 0, 1.05, -2.85), part(B(2.1, 1.3, 0.7), deep, 0, 1.95, 3.15, 0.35), part(B(1.9, 0.3, 6), dark, 0, 0.95, 0.2),
    ...[-0.7, 0.7].flatMap((x) => [part(C(0.17, 0.08, 14), 0xfffbe6, x, 1.4, -2.84, 1.57), part(C(0.13, 0.22, 10), 0xff7a3c, x, 2.62, -1.9)]),
  ]);
}

/** Bags, the truck and the dog. */
export class Life {
  readonly group = new THREE.Group();
  private readonly dog = new Dog();
  private readonly truck = new THREE.Group();
  private readonly wheels: THREE.Mesh[] = [];
  private readonly bags: THREE.InstancedMesh; private readonly golds: THREE.InstancedMesh;
  private readonly rings: THREE.InstancedMesh; private readonly shades: THREE.InstancedMesh;
  private readonly o = new THREE.Object3D();
  private readonly level: LevelData;
  private time = 0;

  constructor(private readonly field: Field) {
    this.level = field.level;
    const sack = (neck: number) => mergeGeometries([part(lumpy(new THREE.IcosahedronGeometry(0.62, 2), 0.16, 3).scale(1, 0.85, 1), 0xd8d8d8, 0, 0.5, 0, 0, 0, 0, 0xffffff), part(C(0.14, 0.24, 7, 0.07), 0xffffff, 0, 1.08), part(new THREE.TorusGeometry(0.12, 0.045, 5, 10).rotateX(Math.PI / 2), neck, 0, 1.03), ...[-1, 1].map((s) => part(new THREE.ConeGeometry(0.12, 0.28, 4), 0xffffff, s * 0.13, 1.25, 0, 0, 0, s * 2.5))]);
    const pool = (geo: THREE.BufferGeometry, mat: THREE.Material, shadow: boolean) => { const m = new THREE.InstancedMesh(geo, mat, 40); m.count = 0; m.frustumCulled = false; m.castShadow = shadow; this.group.add(m); return m; };
    this.bags = pool(sack(0xf6c945), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, flatShading: true }), true);
    this.golds = pool(sack(0xd23a2c), GOLD, true);
    this.rings = pool(new THREE.RingGeometry(0.86, 1, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthTest: false, depthWrite: false }), false);
    this.shades = pool(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x10201a, transparent: true, opacity: 0.35, depthWrite: false }), false);
    this.rings.renderOrder = 5; this.shades.renderOrder = 4;
    const body = new THREE.Mesh(truckBody(), GOLD); body.castShadow = true; this.truck.add(body);
    const wheel = mergeGeometries([part(C(0.62, 0.45, 18), 0x2f3033, 0, 0, 0, 0, 0, 1.57), part(C(0.3, 0.47, 12), 0xffd35c, 0, 0, 0, 0, 0, 1.57), part(B(0.48, 0.14, 0.5), 0xe09a18)]);
    for (const z of [-1.9, 1, 2.35]) for (const x of [-1.02, 1.02]) { const m = new THREE.Mesh(wheel, V); m.position.set(x, 0.62, z); m.castShadow = true; this.wheels.push(m); this.truck.add(m); }
    this.group.add(this.dog.root, this.dog.light, this.truck);
  }

  setReflections(env: THREE.Texture) { GOLD.envMap = env; GOLD.envMapIntensity = 0.3; }
  bark() { this.dog.speak(); }
  ground(x: number, z: number) { return heightAt(x, z) + this.field.depthAt(x, z); }

  update(view: Readonly<GameView>, dt: number) {
    this.time += dt;
    const d = view.dog, t = view.truck;
    this.dog.update(view, this.ground(d.x, d.z), dt, this.time);
    if (this.dog.light.visible) {
      // The dog faces the find from about 1.6 m away.
      let best = 9, bx = d.x, bz = d.z;
      for (const q of this.level.treasures) { const away = Math.hypot(q.x - d.x, q.z - d.z); if (away < best && !view.treasuresFound.includes(q.id)) { best = away; bx = q.x; bz = q.z; } }
      this.dog.light.position.set(bx, heightAt(bx, bz), bz); this.dog.light.material.opacity = 0.42 + Math.sin(this.time * 3) * 0.12;
    }
    this.truck.visible = !!t;
    if (t) {
      const y = this.ground(t.x, t.z), f = 2.2, sx = -Math.sin(t.yaw), sz = -Math.cos(t.yaw);
      const pitch = Math.atan2(this.ground(t.x + sx * f, t.z + sz * f) - this.ground(t.x - sx * f, t.z - sz * f), f * 2);
      this.truck.position.set(t.x, y + 0.05 + Math.abs(Math.sin(this.time * 11)) * 0.07, t.z);
      this.truck.rotation.set(pitch, t.yaw, Math.sin(this.time * 7) * 0.025, 'YXZ');
      this.truck.scale.setScalar(clamp(Math.min(t.t, 1 - t.t) * 22, 0.01, 1));
      for (const w of this.wheels) w.rotation.x -= dt * 7;
    }

    let bags = 0, golds = 0, n = 0; const o = this.o, c = COLORS;
    for (const p of view.pickups) {
      if (n >= 40) break;
      const fall = Math.min(1, p.t / p.fall), left = p.life - p.t, gold = p.kind === 'gold', y = this.ground(p.x, p.z);
      const from = gold ? this.ground(p.fromX, p.fromZ) + 3.2 : y + 21, k = gold ? fall : fall * fall;
      const land = Math.max(0, p.t - p.fall), squash = land < 0.35 ? 1 - Math.sin((land / 0.35) * Math.PI) * 0.32 : 1;
      const fade = Math.min(1, left / 0.4), blink = left < 3 && Math.sin(left * 14) > 0.4 ? 0.82 : 1, big = fade * blink * 1.25;
      const x = p.fromX + (p.x - p.fromX) * fall, z = p.fromZ + (p.z - p.fromZ) * fall;
      o.position.set(x, from + (y - from) * k + (gold ? Math.sin(fall * Math.PI) * 2.6 : 0) + (land ? 0.25 + Math.sin(this.time * 3 + p.id) * 0.16 : 0), z);
      o.rotation.set((1 - fall) * 5, p.id * 1.7 + this.time * (land ? 0.9 : 0), (1 - fall) * 3); o.scale.set(big / squash, big * squash, big / squash); o.updateMatrix();
      const mesh = gold ? this.golds : this.bags, i = gold ? golds++ : bags++;
      mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, gold ? c[4] : c[p.id % 4]);
      const pulse = land ? 1.15 + Math.sin(this.time * 6 + p.id) * 0.07 : 2 - fall * 0.95;
      o.position.set(p.x, y + 0.14, p.z); o.rotation.set(0, 0, 0); o.scale.setScalar(pulse * fade); o.updateMatrix(); this.rings.setMatrixAt(n, o.matrix); this.rings.setColorAt(n, gold ? c[4] : c[5]);
      o.position.y = y + 0.1; o.scale.setScalar((0.25 + fall * 0.65) * fade); o.updateMatrix(); this.shades.setMatrixAt(n, o.matrix); n++;
    }
    for (const [mesh, count] of [[this.bags, bags], [this.golds, golds], [this.rings, n], [this.shades, n]] as const) { mesh.count = count; mesh.visible = count > 0; if (count) { mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; } }
  }
}
const COLORS = [0x35b6ff, 0xffffff, 0xff8a2b, 0x7dea4c, 0xffd34a, 0xffe58a].map((c, i) => new THREE.Color(c).multiplyScalar(i < 4 ? 1.9 : 1)); // Brighter than any real garbage.
