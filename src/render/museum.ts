import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GameView, LevelData } from '../contracts';
import { onLang, t as label } from '../i18n';
import { heightAt } from '../levels';
import { mulberry } from '../levels/noise';
import { B, C, part, treasureGeo, V } from './finds';

const STONE = 0xb9b09c, PALE = 0xe9e0c8, WOOD = 0x8a5a36, IRON = 0x33403c;
const PLINTH = 0.62;

/** Flagstones between two timber edges. The texture repeats every 6 m. */
function paving() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!, rand = mulberry(12), rows = 6;
  g.fillStyle = '#6f665a'; g.fillRect(0, 0, S, S);
  for (let j = 0; j < rows; j++) {
    const h = S / rows, cuts = [0, 0.18 + rand() * 0.1, 0.42 + rand() * 0.1, 0.7 + rand() * 0.1, 1], shift = j % 2 ? 0.12 : 0;
    for (let i = 0; i < 4; i++) for (const wrap of [0, -1]) {
      const x = (cuts[i] + shift + wrap) * S, w = (cuts[i + 1] - cuts[i]) * S, tone = 178 + ((i * 7 + j * 13) % 5) * 8;
      g.fillStyle = `rgb(${tone}, ${tone - 10}, ${tone - 32})`; g.beginPath(); g.roundRect(x + 3, j * h + 3, w - 6, h - 6, 7); g.fill();
      g.strokeStyle = 'rgba(255,250,232,.35)'; g.lineWidth = 2; g.stroke();
    }
  }
  for (let i = 0; i < 5000; i++) { g.fillStyle = rand() > 0.5 ? 'rgba(255,250,235,.12)' : 'rgba(60,50,40,.12)'; g.fillRect(rand() * S, rand() * S, 1 + rand() * 3, 1 + rand() * 3); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 8;
  return tex;
}

function signTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 192;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1f5743'; g.fillRect(0, 0, 1024, 192);
  g.strokeStyle = '#e8c878'; g.lineWidth = 6; g.strokeRect(16, 16, 992, 160);
  g.fillStyle = '#fbf3df'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 96px "Songti TC","Noto Serif TC","Iowan Old Style",Georgia,serif'; g.fillText(label('museumSign'), 512, 102, 940);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return tex;
}

/** Open-air promenade where every find gets a plinth. Missing ones show as dark shapes. */
export class Museum {
  readonly group = new THREE.Group();
  private readonly pieces: { id: number; mesh: THREE.Mesh; y: number; shown: number; spin: number; found: boolean }[] = [];
  private readonly halo: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly bulbs = new THREE.MeshStandardMaterial({ color: 0xfff0c4, emissive: 0xffbe55, emissiveIntensity: 1.6 });
  private readonly missing = new THREE.MeshStandardMaterial({ color: 0x2c3a38, roughness: 1, transparent: true, opacity: 0.55 });
  private time = 0;

  constructor(level: LevelData) {
    const M = level.museum;
    this.halo = new THREE.Mesh(new THREE.RingGeometry(0.78, 0.92, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd257, transparent: true, depthWrite: false }));
    if (!M) return;
    const y = heightAt(M.x, M.z), w = M.halfX * 2, d = M.z1 - M.z0;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: paving(), roughness: 0.92 }));
    const uv = floor.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / 6, (uv.getY(i) * d) / 6);
    // The recycling apron overlaps one corner and lies on top.
    floor.position.set(M.x, y + 0.045, (M.z0 + M.z1) / 2); floor.receiveShadow = true;

    const solid: THREE.BufferGeometry[] = [], glow: THREE.BufferGeometry[] = [], rand = mulberry(9);
    const add = (...g: THREE.BufferGeometry[]) => solid.push(...g);
    // Retaining wall towards the valley, with planters on top.
    for (let i = 0; i < 24; i++) { const s = w / 24, x = M.x - M.halfX + (i + 0.5) * s; add(part(B(s - 0.04, 0.5 + rand() * 0.06, 0.5), i % 3 ? STONE : 0xa89f8b, x, y + 0.05, M.z1), part(B(s - 0.02, 0.1, 0.62), PALE, x, y + 0.36, M.z1)); }
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) add(part(B(0.5, 0.5, 0.92), i % 2 ? STONE : 0xa89f8b, M.x + s * M.halfX, y + 0.05, M.z1 - 0.8 - i * 0.95), part(B(0.62, 0.1, 0.95), PALE, M.x + s * M.halfX, y + 0.36, M.z1 - 0.8 - i * 0.95));
    for (let i = 0; i < 9; i++) {
      const x = M.x - M.halfX + 1.8 + (i * (w - 3.6)) / 8; if (i === 4) continue;
      add(part(B(1.5, 0.32, 0.5), WOOD, x, y + 0.56, M.z1));
      for (let k = 0; k < 9; k++) { const px = x - 0.62 + k * 0.155, h = rand() * 0.1; add(part(new THREE.IcosahedronGeometry(0.15, 1), k % 2 ? 0x5f9a3c : 0x4a8534, px, y + 0.78 + h, M.z1 + (rand() - 0.5) * 0.2)); if (k % 2) add(part(new THREE.IcosahedronGeometry(0.085, 1), [0xf2efe2, 0xf0ae2b, 0xe4694f, 0xf07ba6][(i + k) % 4], px, y + 0.93 + h, M.z1 + 0.04)); }
    }

    // Poles with strings of bulbs, standing in the gaps behind the plinths so they never cover a piece.
    const poles = Array.from({ length: 6 }, (_, i) => new THREE.Vector3(M.plinths[0].x - 0.95 + i * 5.7, y + 3.7, M.z0 + 5.75));
    poles.forEach((p, i) => {
      add(part(C(0.06, 3.5, 8), IRON, p.x, y + 1.75, p.z), part(C(0.16, 0.24, 8), IRON, p.x, y + 0.12, p.z), part(new THREE.IcosahedronGeometry(0.1, 1), 0xe8b63c, p.x, p.y + 0.05, p.z));
      const q = poles[i + 1]; if (!q) return;
      let from = p;
      for (let k = 1; k <= 12; k++) {
        const u = k / 12, to = p.clone().lerp(q, u); to.y -= Math.sin(u * Math.PI) * 0.75;
        const wire = new THREE.CylinderGeometry(0.014, 0.014, from.distanceTo(to), 4), mid = from.clone().add(to).multiplyScalar(0.5);
        add(part(wire, IRON).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())).translate(mid.x, mid.y, mid.z));
        if (k < 12) glow.push(new THREE.IcosahedronGeometry(0.085, 1).translate(to.x, to.y - 0.12, to.z));
        from = to;
      }
    });

    // Plinths with small brass plates.
    const byId = new Map(level.treasures.map((t) => [t.id, t]));
    for (const p of M.plinths) {
      add(part(B(1.36, 0.12, 1.16), 0xa89f8b, p.x, y + 0.1, p.z), part(B(1.16, PLINTH - 0.24, 0.98), PALE, p.x, y + PLINTH / 2, p.z, 0, 0, 0, 0xf6efdc), part(B(1.3, 0.1, 1.1), 0xf6efdc, p.x, y + PLINTH - 0.03, p.z), part(B(0.52, 0.16, 0.03), 0xd9a83c, p.x, y + 0.36, p.z + 0.5));
      const t = byId.get(p.id); if (!t) continue;
      const mesh = new THREE.Mesh(treasureGeo(t.kind), this.missing);
      mesh.position.set(p.x, y + PLINTH, p.z); mesh.rotation.y = -0.2; mesh.receiveShadow = true;
      this.pieces.push({ id: t.id, mesh, y: y + PLINTH, shown: 0, spin: -0.2, found: false }); this.group.add(mesh);
    }

    const signMat = new THREE.MeshStandardMaterial({ map: signTexture(), roughness: 0.7 });
    onLang(() => { signMat.map?.dispose(); signMat.map = signTexture(); });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.86), signMat);
    sign.position.set(M.x, y + 0.72, M.z1 + 0.42); sign.rotation.x = -0.35;
    add(part(B(4.8, 1.02, 0.1), WOOD, M.x, y + 0.7, M.z1 + 0.34, -0.35));
    const body = new THREE.Mesh(mergeGeometries(solid), V), lights = new THREE.Mesh(mergeGeometries(glow), this.bulbs);
    body.castShadow = body.receiveShadow = true;
    this.halo.position.y = y + 0.1;
    this.group.add(floor, body, lights, sign, this.halo);
  }

  reset() { for (const p of this.pieces) p.shown = 1; }

  update(view: Readonly<GameView>, dt: number) {
    this.time += dt;
    this.bulbs.emissiveIntensity = 1.5 + Math.sin(this.time * 2.1) * 0.25;
    this.halo.visible = view.exhibit !== null;
    for (const p of this.pieces) {
      const found = view.treasuresFound.includes(p.id), near = view.exhibit === p.id;
      if (found !== p.found) { p.found = found; p.mesh.material = found ? V : this.missing; p.mesh.castShadow = found; if (found && p.shown < 1) p.shown = 0; }
      p.shown = Math.min(1, p.shown + dt * 1.5);
      const lift = near && found ? 1 : 0, k = Math.min(1, dt * 5);
      p.mesh.position.y += (p.y + lift * 0.22 + (lift ? Math.sin(this.time * 2.4) * 0.05 : 0) - p.mesh.position.y) * k;
      // Swings from side to side while it is looked at, always showing its front.
      p.spin += ((lift ? Math.sin(this.time * 1.1) * 0.6 : -0.2) - p.spin) * k * 0.5;
      p.mesh.rotation.y = p.spin; p.mesh.scale.setScalar((0.2 + 0.8 * p.shown) * (1 + lift * 0.12));
      if (near) { this.halo.position.x = p.mesh.position.x; this.halo.position.z = p.mesh.position.z; this.halo.scale.setScalar(1.06 + Math.sin(this.time * 4) * 0.03); }
    }
  }
}
