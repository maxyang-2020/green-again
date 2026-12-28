import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CROSSERS } from '../contracts';
import type { GameView, LevelData } from '../contracts';
import { heightAt, waterY } from '../levels';
import { clamp, hash2, mulberry, smooth } from '../levels/noise';
import { createBear, createLeopardCat, createMonkey, createOtter, createSerow, poseBear, poseLeopardCat, poseMonkey, poseOtter, poseSerow } from './animals';
import type { Critter } from './animals';
import { B, beeGeo, C, part, V } from './finds';
import { flower } from './flora';
import { FLOW } from './water';
import type { Field } from './field';
import type { Particles } from './particles';

const FUR = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true });
const ball = (r: number, sx: number, sy: number, sz: number, x: number, y: number, z: number, hex: number, top = hex) => part(new THREE.IcosahedronGeometry(r, 2).scale(sx, sy, sz), hex, x, y, z, 0, 0, 0, top);
const mesh = (parts: THREE.BufferGeometry[], mat: THREE.Material = FUR) => { const m = new THREE.Mesh(mergeGeometries(parts), mat); m.castShadow = true; return m; };
const turn = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * Math.min(1, k);
const DARK = 0x1d1512, FOAM = new THREE.Color(0xf2fbff), SPRAY = new THREE.Color(0x9fdcec);

/** Swims, calls from the bank, and rides the wave on a plank. */
class Otter {
  readonly root = new THREE.Group();
  private readonly body = createOtter();
  private readonly log = mesh([part(B(0.8, 0.12, 2.1), 0xc08a52, 0, -0.07, 0), part(B(0.82, 0.03, 0.16), 0xd23a2c, 0, 0, -0.8)], V);
  private yaw = 0; private y = 0; private call = 0;
  constructor() { this.root.add(this.body.root, this.log); this.root.scale.setScalar(1.6); }
  squeak() { this.call = 1; }
  update(view: Readonly<GameView>, surface: number, dt: number, time: number) {
    const o = view.otter; this.root.visible = o.active; if (!o.active) return;
    // Sits on top of whatever still floats in the stream.
    const surf = o.mode === 'surf', y = Math.max(waterY(o.z) + (surf ? 1.15 : 0.02), surface);
    this.y += (y - this.y) * (Math.abs(y - this.y) > 5 ? 1 : Math.min(1, dt * 7)); this.yaw = turn(this.yaw, o.yaw, dt * 6);
    this.call = Math.max(0, this.call - dt * 1.4); this.log.visible = surf;
    // Half under water while it swims.
    this.body.root.position.y = o.mode === 'swim' ? -0.15 : 0;
    this.root.position.set(o.x, this.y + (o.mode === 'call' ? 0 : Math.sin(time * 2.6) * 0.06), o.z);
    this.root.rotation.set(surf ? 0.12 + Math.sin(time * 2.1) * 0.08 : 0, this.yaw, surf ? Math.sin(time * 6) * 0.14 : 0, 'YXZ');
    poseOtter(this.body, o.mode, time, this.call); this.body.settle(dt, 0.5);
  }
}

/** Rides on the cabin and fetches garbage. */
class Monkey {
  private readonly body = createMonkey();
  readonly root = this.body.root;
  private readonly held = mesh([ball(0.24, 1, 0.85, 1, 0, 1.6, -0.1, 0x3f86c0, 0x7fc0ea), part(C(0.07, 0.12, 6, 0.03), 0x7fc0ea, 0, 1.84, -0.1)], V);
  private yaw = 0; private on = 1; private readonly seat = new THREE.Vector3();
  constructor() { this.root.add(this.held); this.root.scale.setScalar(1.35); }
  update(view: Readonly<GameView>, perch: THREE.Object3D, ground: number, dt: number, time: number) {
    const m = view.monkey; this.root.visible = m.active; if (!m.active) return;
    const riding = m.mode === 'ride', running = m.mode === 'run' || m.mode === 'back';
    this.on += ((riding ? 1 : 0) - this.on) * Math.min(1, dt * 7);
    perch.getWorldPosition(this.seat);
    const hop = running ? Math.abs(Math.sin(time * 13)) * 0.22 : 0, arc = Math.sin(clamp(this.on, 0, 1) * Math.PI) * 1.1;
    this.root.position.set(m.x + (this.seat.x - m.x) * this.on, ground + (this.seat.y - ground) * this.on + hop + arc, m.z + (this.seat.z - m.z) * this.on);
    this.yaw = turn(this.yaw, m.yaw, dt * 12); this.root.rotation.y = this.yaw;
    poseMonkey(this.body, riding ? 'sit' : running ? 'run' : 'throw', time, m.t); this.body.settle(dt, 0.18);
    this.held.visible = m.mode === 'throw' && m.t < 0.48; this.held.position.y = -0.9 + smooth(0, 0.3, m.t) * 0.9;
  }
}

type Crosser = 'cat' | 'bear' | 'serow';
/** Sizes from the leader to the smallest, the gap between two animals in metres, walking speed and steps per second. These animals live alone, so each party is a mother with her young. */
const PARTY: Record<Crosser, { make: () => Critter; pose: typeof poseBear; sizes: number[]; gap: number; speed: number; pace: number }> = {
  cat: { make: createLeopardCat, pose: poseLeopardCat, sizes: [1.9, 1.2, 1.1], gap: 1.9, speed: 3.4, pace: 9 },
  bear: { make: createBear, pose: poseBear, sizes: [1.45, 0.8, 0.72], gap: 2.5, speed: 3, pace: 5.6 },
  serow: { make: createSerow, pose: poseSerow, sizes: [1.4, 1.25, 0.8], gap: 2.1, speed: 3.6, pace: 7.5 },
};
/** The animals of one wildlife way. They wait beside it, and walk across once it is dug. */
class Party {
  readonly root = new THREE.Group();
  private readonly pack: { body: Critter; lag: number; side: number; yaw: number; size: number; t: number }[];
  private readonly kind: (typeof PARTY)[Crosser];
  private way: THREE.Vector3[] = []; private gone = 0; private length = 0;
  constructor(who: Crosser, private readonly home: { x: number; z: number }) {
    const rand = mulberry(66 + who.length), k = (this.kind = PARTY[who]);
    this.pack = k.sizes.map((size, i) => { const body = k.make(); this.root.add(body.root); return { body, lag: i * k.gap, side: i ? (rand() - 0.5) * 1.1 : 0, yaw: 0, size, t: rand() * 9 }; });
  }
  /** Position of the first animal while the party walks. */
  get leader(): THREE.Vector3 | null { return this.way.length ? this.at(this.gone, 0) : null; }
  go(path: { x: number; z: number }[]) {
    // Rounds off the corners of the grid.
    this.way = path.map((_, i) => { let x = 0, z = 0, n = 0; for (let k = Math.max(0, i - 2); k <= Math.min(path.length - 1, i + 2); k++) { x += path[k].x; z += path[k].z; n++; } return new THREE.Vector3(x / n, 0, z / n); });
    this.length = this.way.length - 1; this.gone = 0;
  }
  stop() { this.way = []; }
  private at(d: number, side: number) {
    const t = clamp(d, 0, this.length - 0.001), i = Math.floor(t), a = this.way[i], b = this.way[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, p = a.clone().lerp(b, t - i);
    p.x += (-(b.z - a.z) / l) * side; p.z += ((b.x - a.x) / l) * side; p.y = heightAt(p.x, p.z); return p;
  }
  /** `waiting` is true from the moment the zone opens until the way is clear. */
  update(waiting: boolean, view: Readonly<GameView>, field: Field, dt: number, time: number) {
    const k = this.kind;
    if (this.way.length && (this.gone += dt * k.speed) > this.length + k.gap * this.pack.length + 2) this.way = [];
    const walking = this.way.length > 0;
    this.root.visible = walking || waiting; if (!this.root.visible) return;
    this.pack.forEach((d, i) => {
      d.t += dt; const o = d.body.root;
      let step = false, size = d.size;
      if (walking) {
        const s = this.gone - d.lag, p = this.at(s, d.side), q = this.at(s + 1, d.side);
        step = s > 0 && s < this.length; size *= clamp(Math.min((s + 1.5) / 1.5, (this.length - s) / 1.5 + 0.3), 0, 1);
        o.position.copy(p); o.position.y += field.depthAt(p.x, p.z); if (step) d.yaw = turn(d.yaw, Math.atan2(p.x - q.x, p.z - q.z), dt * 6);
      } else {
        const x = this.home.x + (i ? Math.cos(i * 2.4) * 2.1 : 0), z = this.home.z + (i ? Math.sin(i * 2.4) * 1.7 : 0); o.position.set(x, heightAt(x, z) + field.depthAt(x, z), z);
        d.yaw = turn(d.yaw, Math.atan2(x - view.vehicle.x, z - view.vehicle.z) + Math.sin(time * 0.4 + i) * 0.3, dt * 1.5);
      }
      o.visible = size > 0.05; o.scale.setScalar(Math.max(0.01, size)); o.rotation.y = d.yaw;
      k.pose(d.body, step ? 'walk' : 'rest', time + i * 1.7, (d.t * k.pace) / Math.sqrt(d.size / k.sizes[0])); d.body.settle(dt, 0.4);
    });
  }
}

/** Footprint of the animal, on a white disc for the ground or alone for a sign. */
function pawTexture(who: Crosser, disc: boolean) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!;
  const spot = (x: number, y: number, rx: number, ry: number, a = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 7); g.fill(); };
  if (disc) { g.fillStyle = 'rgba(30,24,12,.75)'; spot(64, 64, 62, 62); g.fillStyle = '#fff'; spot(64, 64, 54, 54); g.fillStyle = 'rgba(38,30,16,.92)'; } else g.fillStyle = '#fff';
  if (who === 'serow') for (const [x, y] of [[44, 44], [84, 82]]) for (const s of [-1, 1]) spot(x + s * 10, y, 8, 21, s * 0.16);
  else if (who === 'cat') { spot(64, 78, 21, 17); for (const [x, y, a] of [[34, 58, -0.5], [52, 40, -0.15], [76, 40, 0.15], [94, 58, 0.5]]) spot(x, y, 8.5, 12, a); }
  // Bears leave five toes in a row, each with a claw.
  else { spot(64, 80, 30, 18); for (let i = -2; i <= 2; i++) { const x = 64 + i * 16, y = 49 + Math.abs(i) ** 2 * 2.6; spot(x, y, 7.2, 9, i * 0.15); spot(x + i * 2.4, y - 17, 2.6, 5.5, i * 0.2); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const NEEDS = new THREE.Color(0xffb52e), CLEAR = new THREE.Color(0xc9f7a0);

/** Everything the otter, the monkey, the bees and the animals on the wildlife ways show on screen. */
export class Friends {
  readonly group = new THREE.Group();
  private readonly otter = new Otter(); private readonly monkey = new Monkey(); private readonly parties: Party[];
  private readonly dams: { o: THREE.Group; fallen: number; beam: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> }[] = [];
  private readonly bees: THREE.InstancedMesh; private readonly blossoms: THREE.InstancedMesh[] = [];
  private readonly trail: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; private readonly prints: THREE.Texture[]; private readonly gates: THREE.Group[] = [];
  private readonly o = new THREE.Object3D(); private readonly level: LevelData;
  private time = 0; private spray = 0; private readonly drawn = { n: -1, x: 0, z: 0 }; private readonly swarm = new THREE.Vector3(); private wave = 0;

  constructor(private readonly field: Field, private readonly fx: Particles) {
    const L = (this.level = field.level), rand = mulberry(90);
    for (const dam of L.stream?.dams ?? []) {
      const cx = L.stream!.xAt(dam.z), half = L.stream!.halfAt(dam.z) * 1.75 + 0.8, y = waterY(dam.z), parts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 26; i++) { const len = half * (1.1 + rand() * 0.8), h = rand() * 1.15; parts.push(part(C(0.07 + rand() * 0.1, len, 6), rand() > 0.5 ? 0x7a5636 : 0x5d4129, (rand() - 0.5) * half * 0.9, h - 0.25, (rand() - 0.5) * (1.4 - h * 0.7), 0, (rand() - 0.5) * 0.5, Math.PI / 2 + (rand() - 0.5) * 0.45, 0xa67c52)); }
      parts.push(part(C(0.36, 0.95, 14), 0x2f73b5, -half * 0.45, 0.75, 0.35, 0.3, 0, 1.3), part(new THREE.TorusGeometry(0.42, 0.17, 8, 18), 0x26282b, half * 0.35, 0.95, 0.5, -0.5, 0.4), part(B(1.5, 0.12, 0.8), 0xc94a35, half * 0.1, 1.15, 0, 0.3, 0.3, 0.12), part(B(0.7, 0.75, 0.6), 0xe4e8e2, half * 0.72, 0.7, -0.1, 0.2, 0.5, 0.25));
      const o = new THREE.Group(); o.position.set(cx, y, dam.z); o.add(mesh(parts, V));
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 7, 24, 1, true).translate(0, 3.5, 0), new THREE.MeshBasicMaterial({ color: 0x59d0ff, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexColors: true }));
      const p = beam.geometry.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.fill(1 - p.getY(i) / 7, i * 3, i * 3 + 3);
      beam.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3)); o.add(beam);
      this.dams.push({ o, fallen: 0, beam }); this.group.add(o);
    }
    this.parties = (L.corridors ?? []).map((c) => new Party(CROSSERS[c.zone], c.a));
    this.prints = (L.corridors ?? []).map((c) => pawTexture(CROSSERS[c.zone], true));
    // Signs with the animal's footprint at both ends of every way.
    for (const c of L.corridors ?? []) {
      const g = new THREE.Group(), plate = new THREE.MeshStandardMaterial({ map: pawTexture(CROSSERS[c.zone], false), transparent: true, color: 0xfff3d6, roughness: 0.8 });
      for (const p of [c.a, c.b]) {
        const s = new THREE.Group(); s.position.set(p.x, heightAt(p.x, p.z), p.z - 1.6);
        const face = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), plate); face.position.set(0, 2.75, 0.09); face.rotation.x = -0.3;
        s.add(mesh([part(C(0.09, 2.9, 8), 0x7a5636, 0, 1.45), part(B(1.35, 1.35, 0.12), 0x2f6f55, 0, 2.75, 0.02, -0.3, 0, Math.PI / 4), part(B(1.5, 1.5, 0.08), 0xfbf3df, 0, 2.74, -0.03, -0.3, 0, Math.PI / 4)], V), face); g.add(s);
      }
      this.gates.push(g); this.group.add(g);
    }
    this.trail = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.prints[0], transparent: true, opacity: 0.9, depthTest: false, depthWrite: false }), 160);
    this.trail.frustumCulled = false; this.trail.renderOrder = 4; this.trail.count = 0;
    this.bees = new THREE.InstancedMesh(beeGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }), 14);
    this.bees.frustumCulled = false; this.bees.castShadow = true;
    for (const [petal, heart] of [[0xff8fb8, 0xffe08a], [0xffffff, 0xf2b632], [0xffd34f, 0xc7722c], [0xa98bf0, 0xffe08a]]) { const m = new THREE.InstancedMesh(flower(petal, heart), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), 1800); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; this.blossoms.push(m); this.group.add(m); }
    this.group.add(this.otter.root, this.monkey.root, ...this.parties.map((p) => p.root), this.trail, this.bees);
  }

  squeak() { this.otter.squeak(); }
  /** The animals of this zone walk along the way that was just cleared. */
  cross(zone: number, path: { x: number; z: number }[]) { this.crossing = this.parties[(this.level.corridors ?? []).findIndex((c) => c.zone === zone)]; this.crossing?.go(path); }
  private crossing?: Party;
  get leader() { return this.crossing?.leader ?? null; }
  reset(view: Readonly<GameView>) { this.parties.forEach((p) => p.stop()); this.drawn.n = -1; this.wave = 0; this.dams.forEach((d, i) => { d.fallen = view.dams[i]?.open ? 1 : 0; }); }

  update(view: Readonly<GameView>, perch: THREE.Object3D, dt: number) {
    this.time += dt; const t = this.time, car = view.vehicle, o = this.o;
    this.otter.update(view, heightAt(view.otter.x, view.otter.z) + this.field.depthAt(view.otter.x, view.otter.z), dt, t);
    this.monkey.update(view, perch, heightAt(view.monkey.x, view.monkey.z) + this.field.depthAt(view.monkey.x, view.monkey.z), dt, t);
    view.corridors.forEach((c, i) => this.parties[i].update(!c.open && view.zones[c.zone].unlocked, view, this.field, dt, t));

    this.dams.forEach((d, i) => {
      const dam = view.dams[i]; if (!dam) return;
      d.fallen = clamp(d.fallen + (dam.open ? dt * 1.6 : -dt), 0, 1); d.o.visible = d.fallen < 1;
      d.o.scale.set(1, 1 - d.fallen * 0.8, 1); d.o.position.y = Math.max(waterY(dam.z), heightAt(dam.x, dam.z) + this.field.depthAt(dam.x, dam.z) - 0.35) - (1 - dam.strength) * 0.2 - d.fallen * 1.2; d.o.rotation.x = d.fallen * 0.9;
      d.beam.visible = !dam.open && view.otter.active && view.zones[this.level.stream!.dams[i].zone].unlocked; d.beam.material.opacity = 0.4 + Math.sin(t * 3) * 0.12;
      if (i < 2) { const v = FLOW.uDams.value, shut = 1 - d.fallen; if (i) { v.z = dam.z; v.w = shut; } else { v.x = dam.z; v.y = shut; } }
    });
    const f = view.flood; this.wave += ((f ? 1 : 0) - this.wave) * Math.min(1, dt * (f ? 5 : 1.4)); FLOW.uFlood.value.y = this.wave;
    if (f) {
      FLOW.uFlood.value.x = f.z;
      if ((this.spray -= dt) < 0 && dt) {
        this.spray = 0.045; const y = waterY(f.z) + 0.8, half = this.level.stream!.halfAt(f.z);
        this.fx.puff(f.x, y, f.z, { n: 5, spread: half + 1.6, up: 3.2, out: 2.4, size: 1.3, life: 0.8, color: FOAM, alpha: 0.5, grav: 4 });
        this.fx.puff(f.x, y, f.z + 0.4, { n: 4, spread: half + 1, up: 5, out: 3, size: 0.28, life: 0.8, color: SPRAY, alpha: 1, kind: 1, grav: 9 });
        if (Math.random() < 0.5) this.fx.burst(new THREE.Vector3(f.x + (Math.random() - 0.5) * half * 3, y, f.z), 1, 4);
      }
    } else if (this.wave > 0.02) FLOW.uFlood.value.x += dt * 11;

    // The way across the zone the player is in.
    let n = 0;
    const here = this.level.zoneOf[clamp(Math.floor(car.z - this.level.originZ), 0, this.level.rows - 1) * this.level.cols + clamp(Math.floor(car.x - this.level.originX), 0, this.level.cols - 1)];
    view.corridors.forEach((c, i) => {
      this.gates[i].visible = view.zones[c.zone].unlocked;
      if (c.open || c.zone !== here || !c.path.length) return;
      this.trail.material.map = this.prints[i];
      for (let k = 2; k < c.path.length - 1 && n < 160; k += 2) {
        const p = c.path[k], q = c.path[k + 1], pulse = smooth(0.75, 1, Math.sin(k * 0.35 - t * 3.2));
        o.position.set(p.x, heightAt(p.x, p.z) + this.field.depthAt(p.x, p.z) + 0.16, p.z); o.rotation.set(0, Math.atan2(p.x - q.x, p.z - q.z), 0); o.scale.setScalar(((p.clear ? 0.8 : 1.15) + pulse * 0.35)); o.updateMatrix();
        this.trail.setMatrixAt(n, o.matrix); this.trail.setColorAt(n++, p.clear ? CLEAR : NEEDS);
      }
    });
    this.trail.count = n; this.trail.visible = n > 0 && view.phase !== 'title'; if (n) { this.trail.instanceMatrix.needsUpdate = true; this.trail.instanceColor!.needsUpdate = true; }

    this.bees.visible = view.bees.active;
    if (view.bees.active) {
      this.swarm.lerp(o.position.set(car.x + Math.sin(car.yaw) * 1.6, car.y + 2.7, car.z + Math.cos(car.yaw) * 1.6), this.swarm.distanceTo(o.position) > 25 ? 1 : Math.min(1, dt * 2.6));
      for (let i = 0; i < 14; i++) {
        const a = t * (1.3 + (i % 5) * 0.23) + i * 1.9, r = 1.1 + (i % 4) * 0.45, x = Math.cos(a) * r, z = Math.sin(a * 1.13) * r;
        o.position.set(this.swarm.x + x, this.swarm.y + Math.sin(a * 2.3 + i) * 0.6, this.swarm.z + z); o.rotation.set(0, -a, Math.sin(t * 40 + i) * 0.2); o.scale.setScalar(1.35); o.updateMatrix(); this.bees.setMatrixAt(i, o.matrix);
      }
      this.bees.instanceMatrix.needsUpdate = true;
    }

    // Only the flowers around the machine are placed. That list is redone after a few metres; in between, new ones are added at its end.
    const list = view.flowers, d = this.drawn, fresh = d.n < 0 || list.length < d.n;
    if (fresh || Math.hypot(car.x - d.x, car.z - d.z) > 6) {
      d.x = car.x; d.z = car.z; this.popping.length = 0;
      for (const m of this.blossoms) m.count = 0;
      for (const k of list) this.plant(k, 1, false);
      for (const m of this.blossoms) m.instanceMatrix.needsUpdate = true;
    } else for (let i = d.n; i < list.length; i++) this.plant(list[i], 0.01, true);
    d.n = list.length;
    for (let i = this.popping.length - 1; i >= 0; i--) {
      const p = this.popping[i], age = Math.min(1, (t - p.born) / 0.7);
      this.place(p.kind, p.slot, p.cell, p.s, smooth(0, 0.7, age) * (1 + 0.4 * Math.sin(age * Math.PI))); this.blossoms[p.kind].instanceMatrix.needsUpdate = true;
      if (age === 1) this.popping.splice(i, 1);
    }
    for (const m of this.blossoms) m.visible = m.count > 0;
  }
  private readonly popping: { cell: number; s: number; kind: number; slot: number; born: number }[] = [];

  /** Two blossoms per cell. */
  private plant(cell: number, grow: number, pop: boolean) {
    const L = this.level; if (Math.abs(L.originX + (cell % L.cols) + 0.5 - this.drawn.x) > 34 || Math.abs(L.originZ + Math.floor(cell / L.cols) + 0.5 - this.drawn.z) > 34) return;
    for (let s = 0; s < 2; s++) {
      const kind = Math.floor(hash2(cell + s * 531, 17) * 4), m = this.blossoms[kind], slot = m.count; if (slot >= 1800) continue;
      m.count++; this.place(kind, slot, cell, s, grow); if (pop) this.popping.push({ cell, s, kind, slot, born: this.time });
    }
  }
  private place(kind: number, slot: number, cell: number, s: number, grow: number) {
    const L = this.level, o = this.o, h = hash2(cell + s * 531, 17), x = L.originX + (cell % L.cols) + 0.5 + (hash2(cell, 5 + s) - 0.5) * 0.9, z = L.originZ + Math.floor(cell / L.cols) + 0.5 + (hash2(cell, 9 + s) - 0.5) * 0.9;
    o.position.set(x, heightAt(x, z) - 0.03, z); o.rotation.set(0, h * 40, 0); o.scale.setScalar(Math.max(0.01, grow * (1.25 + h * 0.6))); o.updateMatrix(); this.blossoms[kind].setMatrixAt(slot, o.matrix);
  }
}
