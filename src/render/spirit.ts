import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GameView, LevelData, SpiritDef } from '../contracts';
import { heightAt } from '../levels';
import { clamp, lerp, mulberry, smooth } from '../levels/noise';
import { createBear, createDeer, createLeopardCat, createRabbit, createSerow, poseBear, poseDeer, poseLeopardCat, poseSerow } from './animals';
import type { Critter } from './animals';
import { createSpirit, poseSpirit, TIPS } from './animals/spirit';
import type { SpiritPose } from './animals/spirit';
import { B, C, part, V } from './finds';
import { flower } from './flora';
import { NOISE_GLSL, patch } from './glsl';
import { litterColor, litterGeometries, litterMaterial, farLitterGeometries } from './litter';
import type { Particles } from './particles';

const SIZE = 4, DEEP = 7.6;
const PETAL = new THREE.Color(0xffa6c4), GOLD = new THREE.Color(0xffd257), LEAF = new THREE.Color(0xb5dc62), EARTH = new THREE.Color(0x8c7355), SPARK = new THREE.Color(0xfff2b8);
const LAYERS = 3, PIECES = 5;

/** The last heap, the spirit inside it, its bell, and the animals that come to listen. */
export class Spirit {
  readonly group = new THREE.Group();
  private readonly def: SpiritDef | undefined;
  private body: Critter | null = null;
  private readonly root = new THREE.Group();
  private readonly armour: THREE.Mesh[] = [];
  private readonly sleeves: THREE.Mesh[] = []; private readonly embers: THREE.Mesh[] = [];
  private readonly fur = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true, side: THREE.DoubleSide }); private readonly leaves: THREE.Mesh[] = [];
  private readonly glow = { value: 0 }; private readonly sick = { value: 1 };
  private readonly rubbish = litterMaterial(); private readonly weak = litterMaterial();
  private readonly bell = new THREE.Group(); private readonly clapper = new THREE.Group();
  private readonly blossoms: THREE.InstancedMesh; private readonly bags: THREE.InstancedMesh; private readonly tyres: THREE.InstancedMesh; private readonly discs: THREE.InstancedMesh; private readonly rings: THREE.InstancedMesh; private readonly lanes: THREE.InstancedMesh;
  private readonly guests: { c: Critter; pose: (c: Critter, time: number, lag: number) => void; x: number; z: number; yaw: number; size: number; lag: number }[] = [];
  private readonly o = new THREE.Object3D(); private readonly p = new THREE.Vector3();
  private time = 0; private swing = 0; private side: 'L' | 'R' = 'L'; private toll = 0; private wave = 0; private dust = 0; private bloom = 0; private rise = 0;

  constructor(level: LevelData, private readonly fx: Particles) {
    this.def = level.spirit;
    const pool = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number, shadow = false) => { const m = new THREE.InstancedMesh(geo, mat, n); m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = shadow; this.group.add(m); return m; };
    const flat = (hex: number, opacity: number) => new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity, depthWrite: false, depthTest: false });
    this.bags = pool(litterGeometries()[0], this.rubbish, 16, true); this.tyres = pool(litterGeometries()[5], this.rubbish, 8, true);
    this.rings = pool(new THREE.RingGeometry(0.88, 1, 40).rotateX(-Math.PI / 2), flat(0xff4a2e, 0.95), 24); this.discs = pool(new THREE.CircleGeometry(1, 36).rotateX(-Math.PI / 2), flat(0xff3a1e, 0.3), 24); this.lanes = pool(new THREE.PlaneGeometry(1, 1, 1, 1).rotateX(-Math.PI / 2), flat(0xff3a1e, 0.34), 80);
    for (const m of [this.discs, this.lanes]) m.renderOrder = 4; this.rings.renderOrder = 5;
    const petals = flower(0xffc3d8, 0xffe28a);
    this.blossoms = new THREE.InstancedMesh(petals, V, 90); this.blossoms.castShadow = true; this.blossoms.frustumCulled = false;
    this.group.add(this.root, this.bell);
    this.group.visible = false;
    if (this.def) this.buildBell(this.def);
  }

  private buildBell(def: SpiritDef) {
    const stone = 0xa9a48f, wood = 0xa8412c, dark = 0x7b2c1f;
    const frame = new THREE.Mesh(mergeGeometries([
      part(C(1.75, 0.3, 20, 1.6), stone, 0, 0.1, 0, 0, 0, 0, 0xc4bfa8), part(C(1.35, 0.26, 20, 1.25), stone, 0, 0.34, 0, 0, 0, 0, 0xcfcab3),
      ...[-1, 1].flatMap((s) => [part(C(0.16, 3.5, 12, 0.13), wood, s * 1.02, 2.1, 0, 0, 0, s * 0.05), part(C(0.23, 0.3, 12, 0.2), 0x4c4a44, s * 1.11, 0.55, 0)]),
      part(B(2.5, 0.2, 0.22), dark, 0, 3.25, 0), part(B(3.3, 0.22, 0.42), wood, 0, 3.82, 0), part(B(3.6, 0.12, 0.6), 0x3f4b46, 0, 3.98, 0, 0, 0, 0, 0x5b6b62),
      ...[-1, 1].map((s) => part(B(0.5, 0.12, 0.6), 0x3f4b46, s * 1.95, 4.05, 0, 0, 0, s * 0.3, 0x5b6b62)),
    ]), V);
    // Hangs from y = 3.15 and swings around that point.
    const metal = new THREE.Mesh(mergeGeometries([
      part(new THREE.LatheGeometry([[0.5, 0.06], [0.62, 0], [0.64, 0.08], [0.55, 0.24], [0.49, 0.6], [0.46, 1], [0.38, 1.22], [0.2, 1.34], [0, 1.36]].map(([x, y]) => new THREE.Vector2(x, y)), 32), 0xb4792a, 0, -1.66, 0, 0, 0, 0, 0xf2cc66),
      ...[0.27, 0.62, 1.02].map((y, i) => part(new THREE.TorusGeometry([0.545, 0.495, 0.465][i], 0.022, 6, 32).rotateX(Math.PI / 2), 0xffdf8c, 0, y - 1.66)), part(C(0.045, 0.36, 8), 0x4a3a22, 0, -0.16), part(new THREE.IcosahedronGeometry(0.13, 1), 0x4a3a22, 0, -1.66),
    ]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.35 }));
    this.clapper.position.y = 3.15; this.clapper.add(metal);
    for (const m of [frame, metal]) m.castShadow = m.receiveShadow = true;
    this.bell.add(frame, this.clapper); this.bell.position.set(def.bell.x, heightAt(def.bell.x, def.bell.z), def.bell.z);
  }

  /** The body and its garbage are only made when the summit is clean. */
  private wake() {
    const body = (this.body = createSpirit()), skin = body.root.children.find((o): o is THREE.SkinnedMesh => (o as THREE.SkinnedMesh).isSkinnedMesh)!;
    skin.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.2, 0), 2.6);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });
    patch(mat, 'spirit', { uSick: this.sick, uGlow: this.glow }, (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;');
      // Moss in patches, but only on green parts, so the face stays clean.
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE_GLSL}uniform float uSick, uGlow; varying vec3 vO;`)
        .replace('#include <color_fragment>', '#include <color_fragment>\nfloat moss = smoothstep(0.02, 0.2, diffuseColor.g - max(diffuseColor.r, diffuseColor.b)), spots = fbm2(vO.xy * 7.0 + vO.z * 6.0), fine = vnoise(vO.xy * 46.0 + vO.zx * 31.0);\ndiffuseColor.rgb *= mix(1.0, (0.55 + spots * 0.75) * (0.8 + fine * 0.38), moss);\ndiffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.4)) * vec3(0.55, 0.42, 0.3), uSick * 0.85);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.86, 0.45) * uGlow;');
    });
    this.fur.onBeforeCompile = mat.onBeforeCompile; this.fur.customProgramCacheKey = mat.customProgramCacheKey;
    skin.material = mat;
    this.weak.emissive.set(0xff8a2b);

    // Garbage is laid on the skin itself, so it follows every curve and moves with the bones.
    const n = new THREE.Vector3(), q = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), color = new THREE.Color(), o = new THREE.Object3D(), rand = mulberry(77);
    const P = skin.geometry.attributes.position, N = skin.geometry.attributes.normal, bones = skin.geometry.attributes.skinIndex, weights = skin.geometry.attributes.skinWeight, names = Object.keys(body.bone);
    // Points of the soft skin by the bone that moves them most. Eyes, branches and other details come last and follow one bone only.
    const spots: Record<string, number[]> = {}; let soft = P.count; while (soft && weights.getX(soft - 1) === 1) soft--;
    for (let i = 0; i < soft; i++) (spots[names[bones.getX(i)]] ??= []).push(i);
    const spot = (bone: string, y0: number, y1: number, sector = -1) => {
      const list = spots[bone];
      for (let k = 0; k < 60; k++) {
        const i = list[Math.floor(rand() * list.length)], a = (Math.atan2(P.getX(i), P.getZ(i)) / (Math.PI * 2) + 1) % 1;
        if (P.getY(i) < y0 || P.getY(i) > y1 || (sector >= 0 && Math.floor(a * PIECES) !== sector)) continue;
        q.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); return true;
      }
      return false;
    };
    const lay = (bone: string, count: number, y0: number, y1: number, sector: number, big: number, into = this.armour) => {
      const parts: THREE.BufferGeometry[] = [], at = body.bone[bone].getWorldPosition(new THREE.Vector3());
      const kinds = [0, 1, 0, 3, 5, 1, 10, 6, 0, 2, 12, 14, 9, 1, 7, 8];
      for (let i = 0; i < count; i++) {
        const k = kinds[Math.floor(rand() * kinds.length)]; if (!spot(bone, y0, y1, sector)) continue;
        const g = (i % 3 ? farLitterGeometries() : litterGeometries())[k].clone(), s = (big * (0.75 + rand() * 0.45)) / SIZE;
        o.position.copy(q).addScaledVector(n, -0.02).sub(at); o.quaternion.setFromUnitVectors(up, n); o.rotateY(rand() * 6.28); o.rotateX((rand() - 0.5) * 0.7); o.scale.setScalar(s); o.updateMatrix(); g.applyMatrix4(o.matrix);
        litterColor(k, rand(), color); const t = g.attributes.color; for (let v = 0; v < t.count; v++) t.setXYZ(v, t.getX(v) * color.r, t.getY(v) * color.g, t.getZ(v) * color.b);
        parts.push(g);
      }
      const m = new THREE.Mesh(mergeGeometries(parts), this.rubbish); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; body.bone[bone].add(m); into.push(m);
    };
    body.root.updateMatrixWorld(true);
    // From the feet up: each layer is a belt of five pieces.
    for (let i = 0; i < PIECES; i++) lay('body', 20, 0.08, 0.8, i, 1.15);
    for (let i = 0; i < PIECES; i++) lay('chest', 17, 0.6, 1.3, i, 1.1);
    for (let i = 0; i < PIECES; i++) lay('head', 22, 1.2, 1.95, i, 0.85);
    // Sleeves, which fall off together with the second layer.
    for (const n of ['L', 'R']) { lay(`arm${n}`, 9, 0, 2, -1, 0.62, this.sleeves); lay(`hand${n}`, 13, 0, 2, -1, 0.66, this.sleeves); }
    // A coat of leaves, longest on the back. The face, the belly and the soles stay bare.
    const blade = new THREE.ConeGeometry(0.036, 0.15, 4).scale(1, 1, 0.35).translate(0, 0.055, 0), tones = [0x4f8a2c, 0x6da637, 0x8fbe48, 0xb4d564, 0x3f7a30].map((h) => new THREE.Color(h));
    const coat = (bone: string, count: number, y0: number, y1: number) => {
      const parts: THREE.BufferGeometry[] = [], at = body.bone[bone].getWorldPosition(new THREE.Vector3());
      for (let i = 0; i < count; i++) {
        if (!spot(bone, y0, y1)) continue;
        if (bone === 'head' && q.z < -0.12 && Math.hypot(q.x / 0.35, (q.y - 1.53) / 0.29) < 1.08) continue; if ((bone === 'body' || bone === 'chest') && q.z < -0.25 && Math.hypot(q.x, (q.y - 0.7) * 0.8) < 0.3) continue;
        n.y -= 0.95; n.normalize();
        const g = blade.clone().toNonIndexed(); o.position.copy(q).addScaledVector(n, -0.01).sub(at); o.quaternion.setFromUnitVectors(up, n); o.rotateY(rand() * 6); o.scale.setScalar(0.75 + rand() * 0.6); o.updateMatrix(); g.applyMatrix4(o.matrix);
        color.copy(tones[Math.floor(rand() * tones.length)]); const count3 = g.attributes.position.count; g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count3 * 3 }, (_, k) => [color.r, color.g, color.b][k % 3]), 3)); parts.push(g);
      }
      const m = new THREE.Mesh(mergeGeometries(parts), this.fur); m.receiveShadow = true; body.bone[bone].add(m); this.leaves.push(m);
    };
    coat('body', 170, 0.2, 0.85); coat('chest', 190, 0.6, 1.3); coat('head', 200, 1.2, 1.95);
    for (const n of ['L', 'R']) { coat(`arm${n}`, 70, 0, 2); coat(`hand${n}`, 70, 0.26, 2); }
    // Two hot eyes look out of the heap.
    const ember = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.25, 0.3) }), lid = new THREE.SphereGeometry(0.075, 14, 10, 0, Math.PI * 2, 1.05, Math.PI - 1.05).scale(1.25, 1, 0.5);
    for (const side of [-1, 1]) { const m = new THREE.Mesh(lid, ember); m.position.set(side * 0.19, 0.3, -0.7); m.rotation.set(0, -side * 0.3, side * 0.42); body.bone.head.add(m); this.embers.push(m); }

    const r = mulberry(12); let slot = 0;
    for (let i = 0; i < 90; i++) {
      const t = TIPS[i % TIPS.length], a = r() * 6.28, d = r() * 0.15, h = body.bone.antlers.position.y + 1.28;
      o.position.set(t[0] + Math.cos(a) * d, t[1] - h + (r() - 0.6) * 0.2, t[2] + Math.sin(a) * d); o.rotation.set((r() - 0.5) * 2.2, r() * 6, (r() - 0.5) * 2.2); o.scale.setScalar(0.3 + r() * 0.16); o.updateMatrix(); this.blossoms.setMatrixAt(slot++, o.matrix);
    }
    body.bone.antlers.add(this.blossoms);
    this.root.add(body.root); this.root.scale.setScalar(SIZE);

    // Listeners in a half circle, clear of the spirit, the bell and the way between them.
    const { x, z } = this.def!;
    const deer = (c: Critter, time: number, lag: number) => poseDeer(c, Math.sin(time * 0.21 + lag * 4) > 0.75 ? 'graze' : 'stand', time + lag * 4, 0);
    const rabbit = (c: Critter, time: number, lag: number) => { c.rest('sit'); c.blink(time + lag); c.bone.head.rotation.y = Math.sin(time * 0.9 + lag * 6) * 0.3; };
    const D = { make: createDeer, pose: deer }, R = { make: createRabbit, pose: rabbit }, still = (pose: typeof poseBear) => (c: Critter, time: number, lag: number) => pose(c, 'rest', time + lag * 4, 0);
    const B = { make: createBear, pose: still(poseBear) }, C = { make: createLeopardCat, pose: still(poseLeopardCat) }, S = { make: createSerow, pose: still(poseSerow) };
    ([[-6.4, -1.6, D, 1.15], [-9.4, -0.6, S, 1.25], [-7.4, 1.2, D, 0.7], [-4.6, 1.8, R, 1.7], [-5.6, 2.6, C, 1.6], [12.6, 3, B, 1.4], [14.6, 4.6, B, 0.75], [4.4, 3.4, R, 1.6], [5.4, 2.6, R, 1.4], [11.4, 8.6, C, 1.5]] as const).forEach(([dx, dz, kind, size], i) => {
      const c = kind.make(), gx = x + dx, gz = z + dz;
      c.root.position.set(gx, heightAt(gx, gz), gz); if (kind === D && i) c.bone.antlers.scale.setScalar(0.001); this.group.add(c.root); this.guests.push({ c, pose: kind.pose, x: gx, z: gz, yaw: Math.atan2(gx - x - 4, gz - z - 3), size, lag: i * 0.35 });
    });
  }

  reset() { this.toll = this.swing = 0; this.bloom = this.rise = -1; }
  threw() { this.swing = 1; this.side = this.side === 'L' ? 'R' : 'L'; }
  ring() { this.toll = 1; }
  /** Middle of the body, for the camera. */
  centre(out: THREE.Vector3) { const d = this.def!; return out.set(d.x, heightAt(d.x, d.z) + 3.6, d.z); }
  get bellTop() { return this.bell.position; }

  peel(layer: number, piece: number) {
    const m = this.armour[layer * PIECES + piece]; if (!m) return;
    m.geometry.computeBoundingSphere(); this.p.copy(m.geometry.boundingSphere!.center); m.localToWorld(this.p);
    this.fx.burst(this.p, 26, 7); this.fx.puff(this.p.x, this.p.y, this.p.z, { n: 14, spread: 1.2, up: 2.4, out: 3, size: 1.5, life: 1, color: EARTH, alpha: 0.4 });
  }

  update(view: Readonly<GameView>, dt: number) {
    const s = view.spirit, def = this.def; this.group.visible = !!def && s.mode !== 'absent';
    if (!def || !this.group.visible) return;
    if (!this.body) this.wake();
    this.time += dt; const time = this.time, body = this.body!, ground = heightAt(s.x, s.z), tame = s.mode === 'calm', loose = tame || s.mode === 'free';
    const up = s.mode === 'stir' ? 0 : s.mode === 'wake' ? smooth(0.2, 2.2, s.t) : 1;
    this.rise = up; const rumble = s.mode === 'stir' ? smooth(0.55, 1, Math.sin(time * 1.3)) : s.mode === 'wake' ? smooth(3, 1.6, s.t) : 0;
    this.root.position.set(s.x + Math.sin(time * 43) * 0.07 * rumble, ground - DEEP * (1 - up) + Math.sin(time * 37) * 0.05 * rumble - 0.1, s.z); this.root.rotation.y = s.yaw;
    if (rumble > 0.3 && (this.dust -= dt) < 0) { this.dust = 0.09; const a = Math.random() * 6.28; this.fx.puff(s.x + Math.cos(a) * 2.6, ground + 0.3, s.z + Math.sin(a) * 2.6, { n: 2, spread: 0.6, up: 1.8, out: 1.2, size: 1.8, life: 1.3, color: EARTH, alpha: 0.32 }); }

    this.swing = Math.max(0, this.swing - dt * 1.9);
    const near = Math.hypot(view.vehicle.x - s.x, view.vehicle.z - s.z) < 15; this.wave += ((tame && near && time % 9 < 3.4 ? 1 : 0) - this.wave) * Math.min(1, dt * 4);
    const pose: SpiritPose = s.mode === 'stir' ? 'heap' : s.mode === 'wake' ? 'rise' : s.mode === 'absent' ? 'heap' : s.mode;
    poseSpirit(body, pose, time, s.t, this.swing, this.side, this.wave); body.settle(dt, 0.45);

    // Pieces go from high numbers to low ones. The next one glows while the spirit rests.
    const beat = 0.5 + 0.5 * Math.sin(time * 7);
    this.armour.forEach((m, i) => { const layer = Math.floor(i / PIECES), piece = i % PIECES; m.visible = !loose && (layer > s.layer || (layer === s.layer && piece < s.pieces)); m.material = s.mode === 'tired' && layer === s.layer ? this.weak : this.rubbish; });
    for (const m of this.sleeves) m.visible = !loose && s.layer < 2;
    const lit = s.mode === 'tired' || s.mode === 'stir' ? 0.15 : 1; for (const m of this.embers) { m.visible = !loose; m.scale.y += (lit - m.scale.y) * Math.min(1, dt * 6); }
    this.weak.emissiveIntensity = 0.12 + beat * 0.3;
    const clean = s.mode === 'free' ? smooth(1.2, 4.2, s.t) : tame ? 1 : 0; this.sick.value = 1 - clean;
    this.glow.value = s.mode === 'free' ? smooth(0, 1.6, s.t) * smooth(4.6, 2.2, s.t) * 0.24 : 0;
    const open = s.mode === 'free' ? smooth(3, 6, s.t) : tame ? 1 : 0; this.bloom = this.bloom < 0 ? open : this.bloom + (open - this.bloom) * Math.min(1, dt * 3);
    for (const m of this.leaves) { m.visible = clean > 0.05; }
    this.blossoms.visible = this.bloom > 0.01; this.blossoms.scale.setScalar(Math.max(0.01, 0.8 + 0.2 * this.bloom)); this.blossoms.count = Math.round(90 * this.bloom);
    if (loose && open > 0.3 && (this.dust -= dt) < 0) { this.dust = 0.22; this.fx.puff(s.x + (Math.random() - 0.5) * 6, ground + 8.6, s.z + (Math.random() - 0.5) * 2, { n: 1, spread: 0.8, up: 0.2, out: 1, size: 0.3, life: 5, color: Math.random() < 0.75 ? PETAL : LEAF, alpha: 1, kind: 1, grav: 0.45 }); }

    // The bell rises out of the ground as soon as the spirit is free.
    const stand = s.mode === 'free' ? smooth(3.6, 6.2, s.t) : tame ? 1 : 0, y = heightAt(def.bell.x, def.bell.z);
    this.bell.visible = stand > 0; this.bell.position.y = y - 5 * (1 - stand); this.toll = Math.max(0, this.toll - dt * 0.16);
    this.clapper.rotation.x = Math.sin((1 - this.toll) * 62) * 0.42 * this.toll * this.toll;
    if (tame && !s.rung && Math.random() < dt * 5) this.fx.puff(def.bell.x, y + 2.4, def.bell.z, { n: 1, spread: 1.1, up: 1, out: 0.4, size: 0.42, life: 1.4, color: GOLD, alpha: 1, kind: 2 });

    for (const g of this.guests) {
      const k = tame ? clamp(g.size, 0, 2) * (s.t > 0 ? smooth(g.lag, g.lag + 0.8, s.rung && view.phase === 'playing' && s.t < 1 ? 9 : s.t) : 0) : 0;
      g.c.root.visible = k > 0.02; if (!g.c.root.visible) continue;
      g.c.root.scale.setScalar(k); g.c.root.rotation.y = g.yaw + Math.sin(time * 0.3 + g.lag * 5) * 0.12;
      g.pose(g.c, time, g.lag);
      g.c.settle(dt, 0.6);
    }
    this.shots(view);
  }

  private shots(view: Readonly<GameView>) {
    const o = this.o; let bags = 0, tyres = 0, discs = 0, lanes = 0;
    const put = (m: THREE.InstancedMesh, i: number) => { o.updateMatrix(); m.setMatrixAt(i, o.matrix); };
    for (const q of view.spirit.shots) {
      const k = Math.min(1, q.t / q.fall);
      if (q.kind === 'bag') {
        const y = heightAt(q.x, q.z), from = heightAt(q.fromX, q.fromZ) + 6;
        o.position.set(lerp(q.fromX, q.x, k), lerp(from, y, k) + Math.sin(k * Math.PI) * 5, lerp(q.fromZ, q.z, k)); o.rotation.set(k * 7, q.id, k * 4); o.scale.setScalar(1.7); if (bags < 16) put(this.bags, bags++);
        if (discs < 24) { o.position.set(q.x, y + 0.16, q.z); o.rotation.set(0, 0, 0); o.scale.setScalar(q.radius); put(this.rings, discs); o.scale.setScalar(q.radius * k); put(this.discs, discs++); }
      } else {
        const roll = Math.max(0, q.t - q.fall) * 9.5, yaw = Math.atan2(q.dx, q.dz), y = heightAt(q.x, q.z);
        o.position.set(q.x, y + 0.85 + Math.abs(Math.sin(roll * 0.7)) * 0.25, q.z); o.rotation.set(0, yaw, Math.PI / 2, 'YXZ'); o.rotateY(-roll * 1.1); o.rotation.order = 'XYZ'; o.scale.setScalar(2.3 * smooth(0, 0.4, q.t)); if (tyres < 8) put(this.tyres, tyres++);
        // Arrow marks along the lane, one after the other.
        for (let d = 1.5; d < q.range && lanes < 80; d += 2) {
          if (d < roll) continue; const x = q.fromX + q.dx * d, z = q.fromZ + q.dz * d, on = smooth(0, 0.6, q.t * 1.4 - d / q.range);
          o.position.set(x, heightAt(x, z) + 0.14, z); o.rotation.set(0, yaw, 0); o.scale.set(q.radius * 1.7, 1, 1.5 * on + 0.01); put(this.lanes, lanes++);
        }
      }
    }
    for (const [m, n] of [[this.bags, bags], [this.tyres, tyres], [this.rings, discs], [this.discs, discs], [this.lanes, lanes]] as const) { m.count = n; m.visible = n > 0; if (n) m.instanceMatrix.needsUpdate = true; }
  }

  land(x: number, z: number, hit: boolean) {
    const y = heightAt(x, z); this.fx.burst(this.p.set(x, y + 0.4, z), hit ? 22 : 10, hit ? 6 : 4);
    this.fx.puff(x, y + 0.2, z, { n: 12, spread: 1, up: 1.4, out: 3, size: 1.5, life: 0.9, color: EARTH, alpha: 0.4 });
  }
  burst(kind: 'layer' | 'free' | 'bell') {
    const d = this.def!, at = kind === 'bell' ? d.bell : d, y = heightAt(at.x, at.z);
    if (kind === 'layer') { this.fx.burst(this.p.set(at.x, y + 4, at.z), 60, 10); this.fx.puff(at.x, y + 3.5, at.z, { n: 40, spread: 2.4, up: 3, out: 5, size: 2.2, life: 1.4, color: EARTH, alpha: 0.45 }); }
    else if (kind === 'free') { for (const c of [LEAF, PETAL, SPARK]) this.fx.puff(at.x, y + 4, at.z, { n: 45, spread: 2.6, up: 5.5, out: 5.5, size: 0.36, life: 4.5, color: c, alpha: 1, kind: c === SPARK ? 2 : 1, grav: 1 }); }
    else this.fx.puff(at.x, y + 2.3, at.z, { n: 46, spread: 0.7, up: 2.4, out: 6, size: 0.5, life: 2.2, color: SPARK, alpha: 1, kind: 2, grav: 0.2 });
  }
}
