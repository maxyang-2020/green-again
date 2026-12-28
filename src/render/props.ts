import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GameView } from '../contracts';
import { halfWidth, heightAt, zoneEdge } from '../levels';
import { mulberry } from '../levels/noise';
import { FIELD_GLSL, NOISE_GLSL, patch } from './glsl';
import { Station } from './station';
import { lumpy, tint } from './trash';
import type { Field } from './field';
import { part, C, B, V, treasureGeo } from './finds';

export class Props {
  readonly group = new THREE.Group();
  private readonly stations: Station[] = [];
  private readonly rings: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly fences: { group: THREE.Group; open: number }[] = [];
  private readonly finds: { group: THREE.Group; id: number; t: number; y: number }[] = [];
  private readonly marker: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private time = 0;

  constructor(field: Field) {
    const L = field.level, rand = mulberry(5);
    // Rocks pick up moss as the area recovers.
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x9b948a, roughness: 0.95, flatShading: true });
    patch(rockMat, 'rock', field.uniforms, (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz; vUp = normal.y;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FIELD_GLSL}${NOISE_GLSL}varying vec3 vW; varying float vUp;`)
        .replace('#include <color_fragment>', 'float g = fieldAt(vW.xz).g; float rk = fbm2(vW.xz * 2.2 + vW.y * 1.3), rl = vnoise(vec2(vW.y * 5.0, (vW.x + vW.z) * 0.9)); diffuseColor.rgb *= 0.62 + rk * 0.55 + rl * 0.2; diffuseColor.rgb *= 1.0 - 0.45 * smoothstep(0.1, 0.02, abs(vnoise(vW.xz * 1.3 + vW.y) - 0.5)); diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.72, 0.66, 0.6), mix(diffuseColor.rgb, vec3(0.2, 0.36, 0.1), smoothstep(0.35, 0.8, vUp) * 0.75), g);');
    });
    L.obstacles.slice(L.stations.length).forEach((o, i) => {
      const parts = [new THREE.IcosahedronGeometry(o.r, 1).scale(1, 0.85, 1)];
      for (let k = 0; k < 2; k++) { const a = rand() * 6.3; parts.push(new THREE.IcosahedronGeometry(o.r * (0.35 + rand() * 0.25), 1).translate(Math.cos(a) * o.r * 0.95, -o.r * 0.15, Math.sin(a) * o.r * 0.95)); }
      const m = new THREE.Mesh(lumpy(mergeGeometries(parts), 0.28, i), rockMat);
      m.position.set(o.x, heightAt(o.x, o.z) + o.r * 0.25, o.z);
      m.castShadow = m.receiveShadow = true;
      this.group.add(m);
    });

    for (const s of L.stations) {
      const g = new THREE.Group();
      g.position.set(s.x, heightAt(s.x, s.z), s.z);
      const station = new Station(s.radius);
      const ring = new THREE.Mesh(new THREE.RingGeometry(s.radius - 1.3, s.radius - 0.95, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffc23c, transparent: true, opacity: 0.8, depthWrite: false }));
      ring.position.y = 0.09; ring.renderOrder = 1;
      g.add(station.group, ring); this.stations.push(station);
      this.rings.push(ring);
      this.group.add(g);
    }

    // Hazard barriers along each locked border.
    for (let n = 1; n < L.zones.length; n++) {
      const g = new THREE.Group(), posts: THREE.BufferGeometry[] = [];
      const w = halfWidth(zoneEdge(n, 0)) - 1;
      let px = 0, py = 0, pz = 0;
      for (let x = -w; x <= w + 0.01; x += (2 * w) / Math.round(w / 1.6)) {
        const z = zoneEdge(n, x), y = heightAt(x, z);
        posts.push(part(C(0.07, 1.5, 8), 0xf0e6cf, x, y + 0.6, z), part(C(0.085, 0.3, 8), 0xe0542f, x, y + 1.05, z), part(C(0.22, 0.12, 8), 0x3a3d40, x, y, z));
        if (x > -w) {
          const len = Math.hypot(x - px, y - py, z - pz), dir = new THREE.Vector3(x - px, y - py, z - pz).normalize();
          for (const h of [0.55, 1.1]) for (let i = 0; i < 6; i++) {
            const t = (i + 0.5) / 6, b = tint(B(len / 6, 0.13, 0.025), i % 2 ? 0xf5a81c : 0x2b2e33);
            b.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir)).translate(px + (x - px) * t, py + (y - py) * t + h - Math.sin(t * Math.PI) * 0.12, pz + (z - pz) * t);
            posts.push(b);
          }
        }
        px = x; py = y; pz = z;
      }
      const m = new THREE.Mesh(mergeGeometries(posts), V); m.castShadow = true;
      g.add(m); this.group.add(g); this.fences.push({ group: g, open: 0 });
    }

    for (const t of L.treasures) {
      const g = new THREE.Group(), m = new THREE.Mesh(treasureGeo(t.kind), V);
      m.castShadow = true; g.add(m);
      const y = heightAt(t.x, t.z);
      g.position.set(t.x, y, t.z); g.visible = false;
      this.group.add(g); this.finds.push({ group: g, id: t.id, t: -1, y });
    }

    // Dig target marker.
    this.marker = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false, depthWrite: false }));
    this.marker.renderOrder = 5;
    this.group.add(this.marker);
  }

  found(id: number) { const f = this.finds.find((q) => q.id === id); if (f) { f.t = 0; f.group.visible = true; } }

  reset(view: Readonly<GameView>) {
    for (const f of this.finds) { f.t = -1; f.group.visible = false; }
    this.fences.forEach((f, i) => { f.open = view.zones[i + 1].unlocked ? 1 : 0; });
  }

  update(view: Readonly<GameView>, groundY: number, dt: number) {
    this.time += dt;
    this.stations.forEach((s, i) => s.update(view.unloading && view.nearStation === i, view.zones[i].unlocked, dt, this.time));
    const full = view.cargo >= view.capacity * 0.98;
    this.rings.forEach((r, i) => {
      r.visible = view.zones[i].unlocked;
      const near = view.nearStation === i;
      r.material.color.set(near ? 0x5fe08a : full ? 0xff8a3c : 0xffc23c);
      r.material.opacity = 0.55 + 0.4 * Math.sin(this.time * (full ? 6 : 2.4));
    });
    this.fences.forEach((f, i) => {
      f.open = Math.min(1, Math.max(0, f.open + (view.zones[i + 1].unlocked ? dt * 0.7 : -dt)));
      f.group.visible = f.open < 1; f.group.position.y = -f.open * f.open * 2.2;
    });
    for (const f of this.finds) if (f.t >= 0) {
      f.t += dt;
      const up = Math.min(1, f.t * 1.4), out = Math.max(0, f.t - 3.2);
      f.group.position.y = f.y + 0.4 + Math.sin(up * 1.57) * 2.1 + Math.sin(this.time * 3) * 0.1 + out * out * 8;
      f.group.rotation.y += dt * 2.4;
      f.group.scale.setScalar(Math.max(0.01, up * 1.25 * (1 - Math.min(1, out * 1.2))));
      if (out > 0.9) { f.t = -1; f.group.visible = false; }
    }
    const d = view.dig, m = this.marker;
    m.visible = view.phase === 'playing' && d.phase === 'idle' && d.block !== 'clean';
    m.position.set(d.x, groundY + 0.12, d.z);
    m.scale.setScalar(d.radius * (1 + Math.sin(this.time * 5) * 0.03));
    m.material.color.set(d.block === 'none' ? 0xffffff : 0xff6a3c);
    m.material.opacity = d.block === 'none' ? 0.75 : 0.5;
  }
}
