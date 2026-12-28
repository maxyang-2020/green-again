import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { GameView, UpgradeId } from '../contracts';
import { clamp, lerp, smooth } from '../levels/noise';
import { litterMaterial, pileGeometry } from './litter';

const YELLOW = 0xf6a81c, DARK = 0x2b2e33, STEEL = 0x8d949a;

function paint(hex: number, rough = 0.45, metal = 0.1) { return new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal }); }
const M = {
  body: paint(YELLOW, 0.36, 0.05), trim: paint(0xfff3dc, 0.5), dark: paint(DARK, 0.6, 0.2), steel: paint(STEEL, 0.35, 0.7),
  chrome: paint(0xe8edf0, 0.15, 0.95), rubber: paint(0x3a3c40, 0.85), green: paint(0x2f6b4a, 0.5),
  /** Bucket shell, cutting teeth: repainted by the bucket upgrade. */
  shell: paint(DARK, 0.6, 0.2), teeth: paint(STEEL, 0.35, 0.7), red: paint(0xd23a2c, 0.35, 0.1),
  glow: new THREE.MeshStandardMaterial({ color: 0x9fe4ff, emissive: 0x38b6ff, emissiveIntensity: 2.2 }),
  heat: new THREE.MeshStandardMaterial({ color: 0xffb27a, emissive: 0xff5a1c, emissiveIntensity: 2 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0x9fd3e0, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.42, clearcoat: 1 }),
  lamp: new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffe08a, emissiveIntensity: 1.6 }),
  beacon: new THREE.MeshStandardMaterial({ color: 0xff8a1e, emissive: 0xff7a10, emissiveIntensity: 1 }),
};

function mesh(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
  o.castShadow = m !== M.glass; o.receiveShadow = true;
  return o;
}
const box = (w: number, h: number, d: number, r = 0.08) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
const cyl = (r: number, h: number, n = 16, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n);

/** Extrudes a side profile given in (forward, up) and centres it on x = 0. */
function plate(points: [number, number][], width: number, bevel = 0.04) {
  const s = new THREE.Shape(points.map(([f, u]) => new THREE.Vector2(f, u)));
  const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 6 });
  // Shape x becomes -z (forward), shape y stays up, extrusion runs along x.
  return g.translate(0, 0, -(width / 2 - bevel)).rotateY(Math.PI / 2);
}

/** Paint jobs by total upgrade levels bought: worn, fresh, orange, red, gold. */
const LIVERY = [[0, 0xd6a044, 0.72, 0.02], [1, YELLOW, 0.36, 0.05], [7, 0xf57f1f, 0.3, 0.08], [15, 0xd8392b, 0.24, 0.12], [25, 0xffb314, 0.18, 0.35]];
const SHELL = [DARK, 0x4a525a, 0x76808a, 0xd8742a, 0xc93629, 0xe3aa2c];

const TRACK = { half: 1.45, r: 0.42, links: 34 };

/** Joint order: root > chassis (tilt) > cab (swing) > boom > stick > bucket. Local forward is -Z. */
export class Excavator {
  readonly root = new THREE.Group();
  /** World position of the bucket's cutting edge. */
  readonly tip = new THREE.Vector3();
  readonly hopperTop = new THREE.Object3D();
  readonly exhaust = new THREE.Object3D();
  /** Where the monkey sits, on the roof of the operator cabin. */
  readonly perch = new THREE.Object3D();
  private readonly cab = new THREE.Group();
  private readonly boom = new THREE.Group();
  private readonly stick = new THREE.Group();
  private readonly bucket = new THREE.Group();
  private readonly tipMark = new THREE.Object3D();
  private readonly links: THREE.InstancedMesh[] = [];
  private readonly wheels: THREE.Mesh[] = [];
  private readonly rams: { barrel: THREE.Mesh; rod: THREE.Mesh; a: THREE.Object3D; b: THREE.Object3D }[] = [];
  private readonly fill: THREE.Mesh;
  private readonly load: THREE.Mesh;
  private readonly boomMesh: THREE.Mesh[] = [];
  private readonly stickMesh: THREE.Mesh[] = [];
  private readonly run = [0, 0];
  private L1 = 3.5;
  private L2 = 2.7;
  private readonly pose = { f: 3.4, u: 1.9, curl: 0.4 };
  private bob = 0;
  /** Extra cab yaw that points the arm at an off-centre dig target. */
  private aim = 0;
  private bucketScale = 1;
  private level = -1;
  private look = '';
  private readonly hopper = new THREE.Group();
  private readonly extras: { id: UpgradeId; from: number; to: number; o: THREE.Object3D; s: number }[] = [];

  constructor() {
    const under = new THREE.Group();
    this.root.add(under, this.cab);
    // Undercarriage.
    under.add(mesh(box(1.5, 0.35, 2.0), M.dark, 0, 0.62, 0), mesh(cyl(0.72, 0.22, 24), M.steel, 0, 0.86, 0));
    for (const side of [-1, 1]) {
      const x = side * 1.12;
      under.add(mesh(box(0.34, 0.46, 2.6, 0.2), M.dark, x, 0.46, 0), mesh(box(0.5, 0.06, 2.3), M.body, x, 0.97, 0));
      for (const z of [-TRACK.half, TRACK.half]) {
        const w = mesh(cyl(0.33, 0.4, 12), M.steel, x, 0.45, z, 0, 0, Math.PI / 2);
        w.add(mesh(cyl(0.13, 0.46, 8), M.body)); this.wheels.push(w); under.add(w);
      }
      for (let i = -2; i <= 2; i++) under.add(mesh(cyl(0.17, 0.42, 10), M.steel, x, 0.24, i * 0.5, 0, 0, Math.PI / 2));
      const link = new THREE.InstancedMesh(box(0.6, 0.09, 0.2, 0.03), M.rubber, TRACK.links);
      link.castShadow = link.receiveShadow = true; link.position.x = x; link.frustumCulled = false;
      this.links.push(link); under.add(link);
    }

    // Upper structure.
    const c = this.cab;
    c.position.y = 0.98;
    c.add(mesh(box(2.3, 0.22, 2.9, 0.1), M.dark, 0, 0.1, 0.25));
    c.add(mesh(box(1.05, 0.95, 1.5, 0.16), M.body, 0.62, 0.66, 0.35));
    c.add(mesh(box(1.07, 0.12, 1.2, 0.04), M.trim, 0.62, 0.55, 0.35));
    for (let i = 0; i < 5; i++) c.add(mesh(box(0.03, 0.05, 0.9, 0.01), M.dark, 1.16, 0.78 + i * 0.075, 0.35));
    c.add(mesh(box(2.35, 0.72, 0.55, 0.22), M.body, 0, 0.46, 1.62), mesh(box(1.7, 0.16, 0.05, 0.02), M.dark, 0, 0.5, 1.9));
    for (let i = 0; i < 6; i++) c.add(mesh(box(0.13, 0.17, 0.02, 0.005), i % 2 ? M.trim : M.body, -0.7 + i * 0.28, 0.5, 1.925, 0, 0, -0.5));
    // Exhaust.
    c.add(mesh(cyl(0.07, 0.6, 10), M.steel, 0.95, 1.4, 0.75), mesh(cyl(0.09, 0.14, 10), M.dark, 0.95, 1.74, 0.75, 0.3));
    this.exhaust.position.set(0.95, 1.9, 0.8); this.perch.position.set(-0.62, 1.78, -0.2); c.add(this.exhaust, this.perch);

    // Operator cabin, left side.
    const k = new THREE.Group(); k.position.set(-0.62, 0.2, -0.42); c.add(k);
    k.add(mesh(box(0.98, 0.5, 1.3, 0.1), M.body, 0, 0.28, 0), mesh(box(0.88, 0.95, 1.18, 0.1), M.glass, 0, 0.98, 0));
    k.add(mesh(box(1.06, 0.12, 1.4, 0.06), M.body, 0, 1.5, 0.02), mesh(box(0.7, 0.05, 0.8, 0.02), M.trim, 0, 1.58, 0.05));
    for (const [x, z] of [[-0.44, -0.58], [0.44, -0.58], [-0.44, 0.58], [0.44, 0.58]]) k.add(mesh(box(0.08, 1.0, 0.08, 0.02), M.dark, x, 0.98, z));
    k.add(mesh(box(0.5, 0.12, 0.45), M.dark, 0, 0.6, 0.15), mesh(box(0.5, 0.6, 0.12), M.dark, 0, 0.88, 0.38));
    // The driver.
    k.add(mesh(box(0.38, 0.42, 0.26, 0.12), M.green, 0, 0.88, 0.14), mesh(new THREE.SphereGeometry(0.16, 16, 12), paint(0xf0c39a, 0.7), 0, 1.2, 0.1));
    k.add(mesh(new THREE.SphereGeometry(0.19, 16, 8, 0, 6.3, 0, 1.6), M.trim, 0, 1.23, 0.1), mesh(cyl(0.21, 0.025, 16), M.trim, 0, 1.24, 0.06));
    for (const x of [-0.3, 0.3]) k.add(mesh(box(0.2, 0.12, 0.08, 0.03), M.lamp, x, 1.62, -0.66));
    k.add(mesh(cyl(0.09, 0.14, 12, 0.07), M.beacon, 0.3, 1.66, 0.45));

    // Trash hopper on the back.
    const h = this.hopper; h.position.set(0, 0.95, 1.5); c.add(h);
    const wall = (w: number, d: number, x: number, z: number, rx: number, rz: number) => h.add(mesh(box(w, 0.85, d, 0.03), M.green, x, 0.38, z, rx, 0, rz));
    wall(1.9, 0.08, 0, -0.42, -0.14, 0); wall(1.9, 0.08, 0, 0.62, 0.2, 0); wall(0.08, 1.1, -0.98, 0.1, 0, 0.16); wall(0.08, 1.1, 0.98, 0.1, 0, -0.16);
    h.add(mesh(box(1.95, 0.06, 1.1, 0.02), M.dark, 0, 0.16, 0.1));
    h.add(mesh(box(2.3, 0.08, 0.1, 0.03), M.trim, 0, 0.8, -0.5), mesh(box(2.3, 0.08, 0.1, 0.03), M.trim, 0, 0.8, 0.72), mesh(box(0.1, 0.08, 1.3, 0.03), M.trim, -1.09, 0.8, 0.1), mesh(box(0.1, 0.08, 1.3, 0.03), M.trim, 1.09, 0.8, 0.1));
    const heap = pileGeometry(), junk = litterMaterial();
    this.fill = mesh(heap, junk, 0, 0.1, 0.1); h.add(this.fill);
    this.hopperTop.position.set(0, 0.9, 0.1); h.add(this.hopperTop);

    // Arm.
    this.boom.position.set(0.12, 0.45, -0.75); c.add(this.boom);
    c.add(mesh(box(0.62, 0.6, 0.6, 0.08), M.dark, 0.12, 0.35, -0.72));
    const boomGeo = plate([[-0.2, -0.16], [0.9, 0.05], [1.9, 0.2], [2.75, 0.12], [3.62, -0.12], [3.62, 0.12], [2.8, 0.52], [1.8, 0.66], [1.2, 0.52], [0, 0.2]], 0.34);
    const bm = mesh(boomGeo, M.body), stripe = mesh(plate([[1.5, 0.3], [2.6, 0.26], [2.6, 0.36], [1.5, 0.42]], 0.37, 0.01), M.trim);
    this.boom.add(bm, stripe); this.boomMesh.push(bm, stripe);
    this.boom.add(this.stick);
    const sm = mesh(plate([[-0.55, 0.0], [-0.1, -0.17], [0.3, -0.18], [2.7, -0.1], [2.7, 0.1], [0.4, 0.25], [-0.5, 0.2]], 0.28), M.body);
    this.stick.add(sm, mesh(cyl(0.12, 0.42, 14), M.steel, 0, 0, 0, 0, 0, Math.PI / 2)); this.stickMesh.push(sm);
    this.stick.add(this.bucket);

    // Bucket: curved shell with teeth. At curl 0 the mouth faces back towards the cab.
    const shell: [number, number][] = [];
    const curve: [number, number][] = [[0.18, 0.12], [0.55, -0.05], [0.72, -0.42], [0.6, -0.8], [0.22, -1.0], [-0.28, -0.98]];
    const inner = curve.map(([f, u]) => [f * 0.88 - 0.03, u * 0.92] as [number, number]).reverse();
    shell.push(...curve, ...inner);
    this.bucket.add(mesh(plate(shell, 1.1, 0.015), M.shell));
    const cheek: [number, number][] = [[-0.18, 0.12], [0.18, 0.12], [0.55, -0.05], [0.72, -0.42], [0.6, -0.8], [0.22, -1.0], [-0.28, -0.98], [0.0, -0.4]];
    for (const x of [-0.54, 0.54]) { const p = mesh(plate(cheek, 0.06, 0.01), M.shell); p.position.x = x; this.bucket.add(p); }
    for (let i = 0; i < 5; i++) this.bucket.add(mesh(box(0.09, 0.07, 0.24, 0.02), M.teeth, -0.44 + i * 0.22, -0.99, 0.36));
    this.bucket.add(mesh(cyl(0.1, 0.5, 12), M.steel, 0, 0, 0, 0, 0, Math.PI / 2));
    this.load = mesh(heap, junk, 0, -0.62, -0.1); this.load.scale.setScalar(0.001); this.bucket.add(this.load);
    this.tipMark.position.set(0, -0.99, 0.4); this.bucket.add(this.tipMark);

    // Hydraulic rams.
    const anchor = (p: THREE.Object3D, x: number, y: number, z: number) => { const o = new THREE.Object3D(); o.position.set(x, y, z); p.add(o); return o; };
    const ram = (a: THREE.Object3D, b: THREE.Object3D, r: number) => {
      const barrel = mesh(cyl(r, 1, 12), M.dark), rod = mesh(cyl(r * 0.55, 1, 10), M.chrome);
      this.root.add(barrel, rod); this.rams.push({ barrel, rod, a, b });
    };
    for (const x of [-0.26, 0.26]) ram(anchor(c, 0.12 + x, 0.25, -1.05), anchor(this.boom, x, 0.3, -1.75), 0.085);
    ram(anchor(this.boom, 0, 0.72, -1.7), anchor(this.stick, 0, 0.16, 0.5), 0.08);
    ram(anchor(this.stick, 0, 0.3, -0.45), anchor(this.bucket, 0, 0.02, -0.4), 0.065);
    this.addExtras(under, c, h);
    this.setArm(0, 0);
  }

  /** Bolt-on parts. Each shows from level `from` up to `to`. */
  private addExtras(under: THREE.Group, c: THREE.Group, h: THREE.Group) {
    const add = (id: UpgradeId, from: number, parent: THREE.Object3D, parts: THREE.Object3D[], to = 5) => {
      const o = new THREE.Group(); o.add(...parts); o.visible = false; parent.add(o); this.extras.push({ id, from, to, o, s: 0 });
    };
    const pair = (f: (s: number) => THREE.Object3D) => [f(-1), f(1)];

    // Engine: hood scoop, twin stacks, side turbo, then heat glow and a rear wing.
    add('engine', 1, c, [mesh(box(0.5, 0.2, 0.62, 0.07), M.dark, 0.62, 1.2, 0.2), mesh(box(0.4, 0.09, 0.03, 0.01), M.steel, 0.62, 1.22, -0.12)]);
    add('engine', 2, c, [mesh(cyl(0.085, 0.85, 12), M.chrome, 0.68, 1.5, 0.82), mesh(cyl(0.085, 0.85, 12), M.chrome, 0.95, 1.5, 0.82), mesh(cyl(0.105, 0.14, 12), M.dark, 0.68, 1.95, 0.84, 0.35), mesh(cyl(0.105, 0.14, 12), M.dark, 0.95, 1.95, 0.84, 0.35)]);
    add('engine', 3, c, [mesh(cyl(0.24, 0.2, 18), M.steel, 1.24, 0.62, 0.1, 0, 0, Math.PI / 2), mesh(cyl(0.15, 0.22, 14), M.dark, 1.26, 0.62, 0.1, 0, 0, Math.PI / 2), mesh(cyl(0.07, 0.75, 10), M.chrome, 1.24, 0.72, 0.5, Math.PI / 2)]);
    add('engine', 4, c, [mesh(cyl(0.07, 0.03, 12), M.heat, 0.68, 2.01, 0.86, 0.35), mesh(cyl(0.07, 0.03, 12), M.heat, 0.95, 2.01, 0.86, 0.35), mesh(box(0.03, 0.3, 0.9, 0.01), M.heat, 1.155, 0.92, 0.35)]);
    add('engine', 5, c, [mesh(new THREE.TorusGeometry(0.2, 0.035, 8, 20), M.heat, 1.35, 0.62, 0.1, 0, Math.PI / 2)]);

    // Tracks: fenders, side skirts, front plough plate, lit wheel hubs.
    add('tracks', 1, under, pair((s) => mesh(box(0.74, 0.07, 2.7, 0.03), M.dark, s * 1.16, 1.01, 0)));
    add('tracks', 2, under, pair((s) => mesh(box(0.07, 0.3, 2.0, 0.03), M.body, s * 1.52, 0.78, 0)));
    add('tracks', 3, under, [mesh(box(2.0, 0.4, 0.1, 0.04), M.steel, 0, 0.5, -1.62, -0.25), mesh(box(2.0, 0.08, 0.12, 0.02), M.body, 0, 0.72, -1.6, -0.25), ...pair((s) => mesh(box(0.14, 0.14, 0.75, 0.03), M.dark, s * 0.55, 0.55, -1.25))]);
    add('tracks', 4, under, pair((s) => mesh(box(0.08, 0.06, 2.0, 0.02), M.trim, s * 1.53, 0.84, 0)));
    add('tracks', 5, under, [-1, 1].flatMap((s) => [-TRACK.half, TRACK.half].map((z) => mesh(new THREE.TorusGeometry(0.2, 0.035, 8, 18), M.glow, s * 1.44, 0.45, z, 0, Math.PI / 2))));

    // Arm: collars, work lamps, side armour, chevrons, lit joints.
    add('arm', 1, this.boom, [mesh(box(0.46, 0.44, 0.24, 0.04), M.dark, 0, 0.36, -1.45), mesh(box(0.42, 0.4, 0.2, 0.04), M.dark, 0, 0.3, -2.5)]);
    add('arm', 2, this.boom, pair((s) => { const g = new THREE.Group(); g.add(mesh(box(0.2, 0.17, 0.14, 0.04), M.dark, s * 0.28, 0.7, -2.0), mesh(box(0.15, 0.12, 0.03, 0.01), M.lamp, s * 0.28, 0.69, -2.08)); return g; }));
    add('arm', 3, this.stick, pair((s) => mesh(box(0.06, 0.24, 1.5, 0.02), M.steel, s * 0.18, 0.02, -1.15)));
    add('arm', 4, this.stick, [-0.7, -1.1, -1.5].flatMap((z) => pair((s) => mesh(box(0.03, 0.2, 0.13, 0.01), M.trim, s * 0.22, 0.02, z, 0.5))));
    add('arm', 5, this.stick, pair((s) => mesh(new THREE.TorusGeometry(0.17, 0.035, 8, 20), M.glow, s * 0.24, 0, 0, 0, Math.PI / 2)));

    // Bucket: taller hopper boards with stakes, warning lights at the top.
    add('bucket', 2, h, [...pair((s) => mesh(box(0.06, 0.26, 1.24, 0.02), M.body, s * 1.1, 0.96, 0.1)), mesh(box(2.2, 0.26, 0.06, 0.02), M.body, 0, 0.96, 0.72)]);
    add('bucket', 4, h, [-1, 1].flatMap((s) => [-0.48, 0.7].map((z) => mesh(cyl(0.07, 0.62, 10), M.chrome, s * 1.12, 0.84, z))));
    add('bucket', 5, h, [-1, 1].flatMap((s) => [-0.48, 0.7].map((z) => mesh(new THREE.SphereGeometry(0.1, 12, 8), M.beacon, s * 1.12, 1.2, z))));

    // Magnet: a red horseshoe under the stick that gains a coil, then a pair of field rings.
    const shoe = new THREE.Group();
    shoe.add(mesh(new THREE.TorusGeometry(0.25, 0.09, 8, 16, Math.PI), M.red), ...pair((s) => mesh(cyl(0.09, 0.2, 10), M.red, s * 0.25, -0.1, 0)), ...pair((s) => mesh(cyl(0.092, 0.13, 10), M.trim, s * 0.25, -0.26, 0)));
    shoe.position.set(0, -0.43, -1.25); shoe.rotation.y = Math.PI / 2;
    add('magnet', 1, this.stick, [shoe, mesh(box(0.12, 0.2, 0.12, 0.02), M.dark, 0, -0.16, -1.25)]);
    add('magnet', 3, this.stick, [mesh(new THREE.TorusGeometry(0.13, 0.03, 8, 16), M.glow, 0, -0.25, -1.25, 0, Math.PI / 2)]);
    add('magnet', 4, c, [mesh(cyl(0.26, 0.16, 18), M.red, -0.62, 1.86, -0.3), mesh(cyl(0.27, 0.05, 18), M.trim, -0.62, 1.86, -0.3)]);
    add('magnet', 5, c, [mesh(new THREE.TorusGeometry(0.33, 0.035, 8, 24), M.glow, -0.62, 1.98, -0.3, Math.PI / 2)]);
  }

  /** Something for the paint and metal to reflect. */
  setReflections(env: THREE.Texture) {
    for (const [m, k] of [[M.body, 0.1], [M.steel, 0.22], [M.chrome, 0.3], [M.shell, 0.08], [M.teeth, 0.2], [M.red, 0.1], [M.rubber, 0.08]] as const) { m.envMap = env; m.envMapIntensity = k; }
  }

  private setLook(up: GameView['upgrades']) {
    const key = Object.values(up).join();
    if (key === this.look) return;
    this.look = key;
    const total = Object.values(up).reduce((a, b) => a + b, 0), paintJob = LIVERY.filter((l) => total >= l[0]).pop()!;
    M.body.color.set(paintJob[1]); M.body.roughness = paintJob[2]; M.body.metalness = paintJob[3];
    M.shell.color.set(SHELL[up.bucket]); M.teeth.color.set(up.bucket >= 4 ? 0xffe08a : STEEL);
    M.rubber.color.set(0x3a3c40).lerp(P_COLOR.set(0x9aa4ab), up.tracks / 5); M.rubber.metalness = up.tracks * 0.12; M.rubber.roughness = 0.85 - up.tracks * 0.08;
    for (const l of this.links) l.scale.x = 1 + up.tracks * 0.07;
    this.hopper.scale.set(1 + up.bucket * 0.025, 1 + up.bucket * 0.08, 1 + up.bucket * 0.05);
  }

  private setArm(arm: number, bucket: number) {
    const key = arm * 10 + bucket;
    if (key === this.level) return;
    this.level = key;
    this.L1 = 3.5 + arm * 0.3; this.L2 = 2.7 + arm * 0.24;
    for (const m of this.boomMesh) m.scale.z = this.L1 / 3.5;
    for (const m of this.stickMesh) m.scale.z = this.L2 / 2.7;
    this.stick.position.set(0, 0, -this.L1); this.bucket.position.set(0, 0, -this.L2);
    this.bucketScale = 1 + bucket * 0.12;
    this.bucket.scale.setScalar(this.bucketScale);
  }

  /** `groundY` is the visible surface height at the dig target. */
  update(view: Readonly<GameView>, groundY: number, dt: number) {
    const v = view.vehicle, d = view.dig;
    this.setArm(view.upgrades.arm, view.upgrades.bucket);
    this.setLook(view.upgrades);
    // New parts pop into place.
    for (const e of this.extras) {
      const on = view.upgrades[e.id] >= e.from && view.upgrades[e.id] <= e.to;
      e.s = clamp(e.s + (on ? dt * 2.6 : -dt * 6)); e.o.visible = e.s > 0;
      if (e.o.visible) e.o.scale.setScalar(Math.max(0.01, smooth(0, 1, e.s) * (1 + 0.3 * Math.sin(e.s * Math.PI))));
    }
    this.bob += dt * (18 + Math.abs(v.speed) * 4);
    this.root.position.set(v.x, v.y, v.z);
    this.root.rotation.set(0, 0, 0);
    this.root.rotation.order = 'YXZ';
    this.root.rotation.set(v.pitch, v.yaw, v.roll);
    let off = 0;
    if (d.phase !== 'idle') { off = Math.atan2(-(d.x - v.x), -(d.z - v.z)) - v.yaw - v.swing; off = Math.atan2(Math.sin(off), Math.cos(off)); }
    this.aim += (off - this.aim) * (1 - Math.exp(-dt * (d.phase === 'idle' ? 6 : 16)));
    this.cab.rotation.y = v.swing + this.aim;
    this.cab.position.y = 0.98 + Math.sin(this.bob) * 0.006;
    this.root.updateMatrixWorld(true);

    // Bucket wrist target in cab space: f forward from the cab pivot, u up.
    const local = TARGET.set(d.x, groundY, d.z);
    this.cab.worldToLocal(local);
    const reach = clamp(Math.hypot(local.x, local.z), 2.6, this.L1 + this.L2 + 0.4), gy = local.y, bs = this.bucketScale;
    let f = 3.5, u = 1.7, curl = 0.9, fast = 9, loadTo = 0;
    const t = d.t;
    if (d.phase === 'lower') { const e = smooth(0, 1, t); f = lerp(3.5, reach + 0.25, e); u = lerp(1.9, gy + 0.98 * bs, e * e); curl = lerp(0.7, -0.55, smooth(0, 0.8, t)); fast = 24; }
    else if (d.phase === 'scoop') { const e = smooth(0, 1, t); f = lerp(reach + 0.25, Math.max(2.3, reach - 1.25), e); u = gy + 0.98 * bs - Math.sin(e * Math.PI) * 0.55 * bs; curl = lerp(-0.55, 1.35, smooth(0.15, 1, t)); fast = 30; loadTo = smooth(0.35, 0.9, t); }
    else if (d.phase === 'lift') { const e = smooth(0, 0.65, t); f = lerp(Math.max(2.3, reach - 1.25), 2.1, e); u = lerp(gy + 0.98 * bs, 4.6, e); curl = lerp(1.35, 2.5, smooth(0.45, 0.8, t)); fast = 24; loadTo = 1 - smooth(0.5, 0.72, t); }
    else { u += Math.sin(this.bob * 0.09) * 0.03; }
    const ease = 1 - Math.exp(-dt * fast);
    this.pose.f += (f - this.pose.f) * ease; this.pose.u += (u - this.pose.u) * ease; this.pose.curl += (curl - this.pose.curl) * ease;

    // Two-bone IK in the boom plane.
    const bf = this.pose.f - 0.75, bu = this.pose.u - 0.45;
    const dist = clamp(Math.hypot(bf, bu), Math.abs(this.L1 - this.L2) + 0.15, this.L1 + this.L2 - 0.03);
    const base = Math.atan2(bu, bf);
    const a1 = Math.acos(clamp((this.L1 ** 2 + dist ** 2 - this.L2 ** 2) / (2 * this.L1 * dist), -1, 1));
    const a2 = Math.acos(clamp((this.L1 ** 2 + this.L2 ** 2 - dist ** 2) / (2 * this.L1 * this.L2), -1, 1));
    this.boom.rotation.x = base + a1;
    this.stick.rotation.x = a2 - Math.PI;
    // Bucket angle is given relative to the horizon.
    this.bucket.rotation.x = -this.pose.curl - (this.boom.rotation.x + this.stick.rotation.x);

    this.load.scale.setScalar(Math.max(0.001, loadTo * 0.62));
    const full = clamp(view.cargo / Math.max(1, view.capacity));
    this.fill.scale.set(1.08, 0.5 + full * 0.75, 1.04);
    this.fill.position.y = 0.16 + full * 0.42;
    this.fill.visible = full > 0.01;

    // Tracks.
    for (let s = 0; s < 2; s++) {
      const side = s ? 1 : -1;
      this.run[s] += (v.speed + v.turnRate * 1.12 * side) * dt;
      this.wheels[s * 2].rotation.x = this.wheels[s * 2 + 1].rotation.x = -this.run[s] / 0.4;
      const straight = TRACK.half * 2, arc = Math.PI * TRACK.r, loop = (straight + arc) * 2;
      for (let i = 0; i < TRACK.links; i++) {
        let q = ((i / TRACK.links) * loop + this.run[s]) % loop; if (q < 0) q += loop;
        let y: number, z: number, rot: number;
        // Bottom runs backwards while the machine moves forward.
        if (q < straight) { z = -TRACK.half + q; y = 0.05; rot = 0; }
        else if (q < straight + arc) { const a = (q - straight) / TRACK.r; z = TRACK.half + Math.sin(a) * TRACK.r; y = 0.05 + TRACK.r - Math.cos(a) * TRACK.r; rot = -a; }
        else if (q < straight * 2 + arc) { z = TRACK.half - (q - straight - arc); y = 0.05 + TRACK.r * 2; rot = Math.PI; }
        else { const a = (q - straight * 2 - arc) / TRACK.r; z = -TRACK.half - Math.sin(a) * TRACK.r; y = 0.05 + TRACK.r + Math.cos(a) * TRACK.r; rot = Math.PI - a; }
        this.links[s].setMatrixAt(i, LINK.makeRotationX(rot).setPosition(0, y, z));
      }
      this.links[s].instanceMatrix.needsUpdate = true;
    }
    M.beacon.emissiveIntensity = 0.6 + 2.6 * Math.max(0, Math.sin(this.bob * 0.32)) ** 4;

    this.root.updateMatrixWorld(true);
    for (const r of this.rams) {
      const a = this.root.worldToLocal(r.a.getWorldPosition(P1)), b = this.root.worldToLocal(r.b.getWorldPosition(P2));
      const len = a.distanceTo(b), dir = P3.copy(b).sub(a).normalize();
      for (const [m, l, from] of [[r.barrel, len * 0.58, 0], [r.rod, len * 0.55, len * 0.45]] as const) {
        m.scale.y = l; m.position.copy(a).addScaledVector(dir, from + l / 2); m.quaternion.setFromUnitVectors(UP, dir);
      }
    }
    this.tipMark.getWorldPosition(this.tip);
  }
}
const P_COLOR = new THREE.Color();
const TARGET = new THREE.Vector3(), P1 = new THREE.Vector3(), P2 = new THREE.Vector3(), P3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), LINK = new THREE.Matrix4();
