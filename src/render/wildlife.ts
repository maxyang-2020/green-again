import * as THREE from 'three';
import type { GameView } from '../contracts';
import { halfWidth, heightAt, zoneEdge } from '../levels';
import { mulberry } from '../levels/noise';
import { createDeer, createRabbit, poseDeer, poseRabbit } from './animals';
import type { Critter } from './animals';
import { tint } from './trash';

const MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true });
const WING = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
const E = (r: number, sx: number, sy: number, sz: number, x: number, y: number, z: number, low: number, high = low) =>
  tint(new THREE.IcosahedronGeometry(r, 2).scale(sx, sy, sz).translate(x, y, z), low, high);

interface Walker { body: Critter; root: THREE.Group; graze: boolean; zone: number; x: number; z: number; tx: number; tz: number; yaw: number; wait: number; t: number; size: number; hop: boolean; }

/** Animals move back in once a zone is restored. */
export class Wildlife {
  readonly group = new THREE.Group();
  private readonly walkers: Walker[] = [];
  private readonly birds: { root: THREE.Group; l: THREE.Mesh; r: THREE.Mesh; a: number; rad: number; h: number; v: number; zone: number }[] = [];
  private readonly flies: { root: THREE.Group; l: THREE.Mesh; r: THREE.Mesh; x: number; z: number; zone: number; p: number }[] = [];
  private time = 0;

  constructor(blocked: (x: number, z: number) => boolean) {
    this.blocked = blocked;
    const rand = mulberry(31);
    const plan: [number, boolean, number][] = [[0, true, 4], [0, false, 2], [1, false, 3], [1, true, 2], [2, false, 4], [3, true, 5], [3, false, 2], [4, false, 1]];
    for (const [zone, hop, n] of plan) for (let i = 0; i < n; i++) {
      const body = hop ? createRabbit() : createDeer(), root = body.root;
      // Only the first one of a group carries antlers.
      if (!hop && i) body.bone.antlers.scale.setScalar(0.001);
      const w: Walker = { body, root, graze: rand() > 0.4, zone, x: 0, z: 0, tx: 0, tz: 0, yaw: rand() * 6, wait: rand() * 4, t: rand() * 9, size: 0, hop };
      this.pick(w); w.x = w.tx; w.z = w.tz; root.visible = false;
      this.walkers.push(w); this.group.add(root);
    }
    const wing = (len: number, w: number, a: number, b: number) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -w, 0, 0, w, len, 0, w * 0.4, 0, 0, -w, len, 0, w * 0.4, len * 0.55, 0, -w], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2)); g.computeVertexNormals(); g.rotateZ(1e-4); return tint(g, a, b); };
    for (let i = 0; i < 16; i++) {
      const root = new THREE.Group(), body = new THREE.Mesh(E(0.15, 0.7, 0.7, 2.1, 0, 0, 0, 0xffffff, 0x51677a), MAT);
      const r = new THREE.Mesh(wing(0.85, 0.2, 0x4b6072, 0x8ea6b6), WING), l = new THREE.Mesh(r.geometry, WING); l.scale.x = -1;
      root.add(body, l, r); root.visible = false; this.group.add(root);
      this.birds.push({ root, l, r, a: rand() * 6.3, rad: 12 + rand() * 16, h: 8 + rand() * 7, v: 0.16 + rand() * 0.14, zone: i % 5 });
    }
    const tones = [0xffffff, 0xffd24a, 0x7fb2ff, 0xff9ac0];
    for (let i = 0; i < 40; i++) {
      const root = new THREE.Group(), r = new THREE.Mesh(wing(0.2, 0.13, tones[i % 4], tones[i % 4]), WING), l = new THREE.Mesh(r.geometry, WING); l.scale.x = -1;
      const zone = [0, 1, 2, 3, 3, 4, 0, 3][i % 8]; root.add(l, r); root.visible = false; this.group.add(root);
      const z = this.zoneZ(zone, rand()), x = (rand() * 2 - 1) * (halfWidth(z) - 6);
      this.flies.push({ root, l, r, x, z, zone, p: rand() * 100 });
    }
  }
  private readonly blocked: (x: number, z: number) => boolean;

  private zoneZ(zone: number, r: number) { return (zone < 4 ? zoneEdge(zone + 1, 0) : -118) + 3 + r * (zoneEdge(zone, 0) - (zone < 4 ? zoneEdge(zone + 1, 0) : -118) - 6); }

  private pick(w: Walker) {
    for (let i = 0; i < 12; i++) {
      w.tz = this.zoneZ(w.zone, Math.random()); w.tx = (Math.random() * 2 - 1) * (halfWidth(w.tz) - 4);
      if (!this.blocked(w.tx, w.tz)) return;
    }
  }

  /** Birds that would fly right through the picture are left out. */
  clearView(eye: THREE.Vector3) { for (const b of this.birds) if (b.root.position.distanceTo(eye) < 13) b.root.visible = false; }

  update(view: Readonly<GameView>, dt: number) {
    this.time += dt;
    const car = view.vehicle;
    for (const w of this.walkers) {
      w.size = Math.min(1, Math.max(0, w.size + (view.zones[w.zone].restored ? dt * 0.35 : -dt)));
      w.root.visible = w.size > 0.3;
      if (!w.root.visible) continue;
      const cx = w.x - car.x, cz = w.z - car.z, near = Math.hypot(cx, cz);
      const scared = near < 7;
      if (scared && w.wait > 0) { w.wait = 0; w.tx = w.x + (cx / near) * 9; w.tz = Math.min(28, Math.max(-116, w.z + (cz / near) * 9)); const h = halfWidth(w.tz) - 3; w.tx = Math.min(h, Math.max(-h, w.tx)); }
      let moving = false;
      if (w.wait > 0) w.wait -= dt;
      else {
        const dx = w.tx - w.x, dz = w.tz - w.z, d = Math.hypot(dx, dz);
        if (d < 0.4) { w.wait = 2 + Math.random() * 6; w.graze = Math.random() > 0.4; this.pick(w); }
        else {
          moving = true;
          const want = Math.atan2(-dx, -dz); let turn = want - w.yaw; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); w.yaw += turn * Math.min(1, dt * 4);
          const sp = (scared ? 6 : w.hop ? 1.7 : 1.3) * dt; w.x += (dx / d) * sp; w.z += (dz / d) * sp;
        }
      }
      w.t += dt * (moving ? (scared ? 14 : 7) : 1.5);
      const hop = w.hop && moving ? Math.abs(Math.sin(w.t * 0.8)) * 0.35 : 0;
      w.root.position.set(w.x, heightAt(w.x, w.z) + hop, w.z);
      w.root.rotation.set(0, w.yaw, 0);
      w.root.scale.setScalar(w.size * (w.hop ? 1.3 : 1.05));
if (w.hop) poseRabbit(w.body, moving ? 'hop' : 'sit', this.time + w.zone * 1.3 + w.size, hop / 0.35);
      else poseDeer(w.body, moving ? (scared ? 'run' : 'walk') : w.graze && near > 14 ? 'graze' : 'stand', this.time + w.zone * 2.1 + w.x * 0.01, w.t);
      w.body.settle(dt, 0.4);
    }
    for (const b of this.birds) {
      b.root.visible = view.zones[b.zone].restored;
      if (!b.root.visible) continue;
      b.a += b.v * dt * 1.6;
      const zc = this.zoneZ(b.zone, 0.5), x = Math.cos(b.a) * b.rad, z = zc + Math.sin(b.a) * b.rad * 0.6;
      b.root.position.set(x, heightAt(0, zc) + b.h + Math.sin(b.a * 3) * 0.8, z);
      b.root.rotation.set(0, Math.atan2(Math.sin(b.a), -Math.cos(b.a) * 0.6), 0.25);
      const glide = Math.sin(this.time * 0.6 + b.rad) > 0.3 ? 0.12 : Math.sin(this.time * 9 + b.rad) * 0.6;
      b.r.rotation.z = glide; b.l.rotation.z = -glide;
    }
    for (const f of this.flies) {
      f.root.visible = view.zones[f.zone].progress > 0.55;
      if (!f.root.visible) continue;
      const t = this.time * 0.5 + f.p, x = f.x + Math.sin(t) * 2.4 + Math.sin(t * 2.7) * 0.7, z = f.z + Math.cos(t * 0.8) * 2.4;
      f.root.position.set(x, heightAt(x, z) + 0.9 + Math.sin(t * 3.1) * 0.35, z);
      f.root.rotation.y = -t * 1.3;
      const w = 0.3 + Math.abs(Math.sin(this.time * 13 + f.p)) * 1.0; f.r.rotation.z = w; f.l.rotation.z = -w;
    }
  }
}
