import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry } from '../levels/noise';
import { onLang, t as label } from '../i18n';
import { NOISE_GLSL, patch } from './glsl';
import { litterMaterial, pileGeometry } from './litter';

/** Where unloaded trash lands, relative to the station centre. */
export const INTAKE = { x: -2.95, y: 2.35, z: -0.6 };
const HOUSE = { x: -4.4, z: -0.6 };

const CREAM = 0xf1e6cd, GREEN = 0x2f6f55, DEEP = 0x1f4d3c, WOOD = 0x9a673c, STONE = 0xa39c8e, IRON = 0x3a4044, YELLOW = 0xf0ae2b;

type Kind = 'paint' | 'metal' | 'glow' | 'solar';
const M: Record<Kind, THREE.MeshStandardMaterial> = {
  paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.65 }),
  glow: new THREE.MeshStandardMaterial({ color: 0xffdf9a, emissive: 0xffb24a, emissiveIntensity: 1.5 }),
  solar: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.2 }),
};
// Rain streaks and splashed mud, so painted walls do not look like plastic.
patch(M.paint, 'station', {}, (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE_GLSL}varying vec3 vO;`)
    .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      float streak = vnoise(vec2((vO.x + vO.z) * 9.0, vO.y * 0.9)), blot = vnoise(vO.xz * 3.0 + vO.y * 2.0);
      diffuseColor.rgb *= 0.9 + 0.1 * streak + 0.06 * blot;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.13, 0.075), (1.0 - smoothstep(0.1, 0.75, vO.y + streak * 0.35)) * 0.45);`);
});

/** Collects parts by material, then merges each material into one mesh. */
class Kit {
  private readonly parts: Partial<Record<Kind, THREE.BufferGeometry[]>> = {};
  add(kind: Kind, geo: THREE.BufferGeometry, hex: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    return this.put(kind, geo, hex, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
  }
  put(kind: Kind, geo: THREE.BufferGeometry, hex: number, m: THREE.Matrix4) {
    const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, c = new THREE.Color(hex), col = new Float32Array(n * 3);
    g.deleteAttribute('uv'); g.applyMatrix4(m);
    for (let i = 0; i < n; i++) c.toArray(col, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    (this.parts[kind] ??= []).push(g);
    return this;
  }
  merged() { return (Object.keys(this.parts) as Kind[]).map((k) => [k, mergeGeometries(this.parts[k]!)] as const); }
}
const meshes = (list: ReturnType<Kit['merged']>) => list.map(([k, g]) => { const m = new THREE.Mesh(g, M[k]); m.castShadow = k !== 'glow'; m.receiveShadow = true; return m; });
const box = (w: number, h: number, d: number, r = 0.03) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
const cyl = (r: number, h: number, n = 16, top = r, open = false) => new THREE.CylinderGeometry(top, r, h, n, 1, open);

/** Three chasing arrows in the XY plane, facing +Z. */
function arrows(r: number, depth: number) {
  const list: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3, end = a + 1.35, w = r * 0.17, at = (ang: number, d: number) => [Math.cos(ang) * d, Math.sin(ang) * d] as const;
    const s = new THREE.Shape();
    s.absarc(0, 0, r + w, a, end, false);
    s.lineTo(...at(end, r + w * 2.3)); s.lineTo(...at(end + 0.5, r)); s.lineTo(...at(end, r - w * 2.3)); s.lineTo(...at(end, r - w));
    s.absarc(0, 0, r - w, end, a, true);
    list.push(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 }));
  }
  return mergeGeometries(list);
}

function building() {
  const k = new Kit(), rand = mulberry(31);
  k.add('paint', box(4.3, 0.24, 4.1, 0.08), STONE, 0, 0.12, 0.1);

  // Hall: gabled along X, so one roof slope faces the player.
  const cx = -0.6, W = 2.5, D = 3.0, H = 1.95, RIDGE = 2.95, a = Math.atan2(RIDGE - H, D / 2), x0 = cx - W / 2, x1 = cx + W / 2;
  const gable = new THREE.Shape([[-D / 2, 0.2], [D / 2, 0.2], [D / 2, H], [0, RIDGE], [-D / 2, H]].map(([x, y]) => new THREE.Vector2(x, y)));
  k.add('paint', new THREE.ExtrudeGeometry(gable, { depth: W, bevelEnabled: false }), CREAM, x1, 0, 0, 0, -Math.PI / 2);
  // Timber frame and board cladding on the lower wall.
  for (const x of [x0, x1]) for (const z of [-D / 2, D / 2]) k.add('paint', box(0.16, H - 0.26, 0.16), WOOD, x, H / 2 + 0.06, z);
  for (const s of [-1, 1]) {
    k.add('paint', box(W, 0.13, 0.12), WOOD, cx, H - 0.02, (s * D) / 2);
    for (let i = 0; i < 12; i++) k.add('paint', box(W / 12 - 0.02, 0.78, 0.07, 0.02), i % 2 ? GREEN : 0x2a654d, x0 + ((i + 0.5) * W) / 12, 0.62, s * (D / 2 + 0.02));
    k.add('paint', box(W + 0.05, 0.07, 0.13), CREAM, cx, 1.04, s * (D / 2 + 0.03));
  }
  for (let i = 0; i < 14; i++) k.add('paint', box(0.07, 0.78, D / 14 - 0.02, 0.02), i % 2 ? GREEN : 0x2a654d, x0 - 0.02, 0.62, -D / 2 + ((i + 0.5) * D) / 14);

  // Front: lit windows with frames and flower boxes.
  for (const x of [cx - 0.68, cx + 0.62]) {
    k.add('glow', box(0.66, 0.5, 0.03, 0.01), 0xffffff, x, 1.46, D / 2 + 0.02);
    for (const [w, h, dx, dy] of [[0.8, 0.07, 0, 0.27], [0.8, 0.07, 0, -0.27], [0.07, 0.56, 0.36, 0], [0.07, 0.56, -0.36, 0], [0.045, 0.5, 0, 0]]) k.add('paint', box(w, h, 0.09, 0.015), WOOD, x + dx, 1.46 + dy, D / 2 + 0.05);
    k.add('paint', box(0.78, 0.16, 0.2, 0.03), WOOD, x, 1.13, D / 2 + 0.14);
    for (let i = 0; i < 9; i++) {
      const px = x - 0.32 + i * 0.08, py = 1.25 + rand() * 0.05;
      k.add('paint', new THREE.IcosahedronGeometry(0.075, 1), i % 2 ? 0x5f9a3c : 0x4a8534, px, py, D / 2 + 0.15);
      if (i % 2) k.add('paint', new THREE.IcosahedronGeometry(0.05, 1), [0xf2efe2, 0xf0ae2b, 0xe4694f][i % 3], px, py + 0.08, D / 2 + 0.2);
    }
  }

  // Standing-seam roof. `slope` places a part by distance down from the ridge.
  const len = (D / 2 + 0.34) / Math.cos(a), RW = W + 0.5;
  const slope = (kind: Kind, side: 1 | -1, geo: THREE.BufferGeometry, hex: number, x: number, down: number, lift: number) =>
    k.put(kind, geo, hex, new THREE.Matrix4().makeTranslation(cx + x, RIDGE + 0.04, 0).multiply(new THREE.Matrix4().makeRotationX(side * a)).multiply(new THREE.Matrix4().makeTranslation(0, lift, side * down)));
  for (const side of [1, -1] as const) {
    slope('paint', side, box(RW, 0.1, len, 0.03), GREEN, 0, len / 2, 0.05);
    for (let i = 0; i <= 10; i++) slope('paint', side, box(0.045, 0.07, len - 0.02, 0.015), 0x3a8265, -RW / 2 + 0.03 + (i * (RW - 0.06)) / 10, len / 2, 0.13);
    slope('paint', side, box(RW + 0.06, 0.16, 0.09, 0.03), CREAM, 0, len, 0.04);
    for (const e of [-1, 1]) slope('paint', side, box(0.09, 0.18, len + 0.04, 0.03), CREAM, e * (RW / 2 + 0.02), len / 2, 0.06);
  }
  k.add('paint', box(RW + 0.1, 0.13, 0.3, 0.05), DEEP, cx, RIDGE + 0.17, 0);
  // Solar array on the sunny side.
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    const x = -0.82 + i * 0.82, d = 0.52 + j * 0.74;
    slope('metal', 1, box(0.78, 0.05, 0.7, 0.015), 0xc9d0d2, x, d, 0.21);
    for (let u = 0; u < 4; u++) for (let v = 0; v < 3; v++) slope('solar', 1, new THREE.BoxGeometry(0.17, 0.02, 0.205), (u + v) % 2 ? 0x1c3f6e : 0x23497d, x - 0.273 + u * 0.182, d - 0.215 + v * 0.215, 0.24);
  }
  // Roof ventilator, back slope.
  k.add('metal', cyl(0.24, 0.5, 18), 0xaab2b4, cx - 0.7, RIDGE + 0.05, -0.62).add('metal', cyl(0.34, 0.1, 18, 0.26), 0x8b9597, cx - 0.7, RIDGE + 0.32, -0.62);

  // Intake: a steel funnel on legs, fed from above, with a chute into the hall.
  const hx = INTAKE.x - HOUSE.x, funnel = cyl(0.62, 0.85, 4, 1.08, true).rotateY(Math.PI / 4), inner = cyl(0.57, 0.85, 4, 1.03, true).rotateY(Math.PI / 4).scale(-1, 1, 1);
  // Mirroring flips the winding, so the inside faces inwards; its normals follow.
  inner.computeVertexNormals();
  k.add('paint', funnel, YELLOW, hx, 1.6, 0).add('paint', inner, 0x4a4036, hx, 1.6, 0);
  k.add('metal', box(0.86, 0.6, 0.86, 0.04), IRON, hx, 0.92, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add('metal', box(0.11, 1.65, 0.11, 0.02), IRON, hx + sx * 0.52, 0.95, sz * 0.52);
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) {
    const t = -0.7 + i * 0.2, hex = i % 2 ? 0x2b2e31 : YELLOW;
    k.add('paint', box(0.201, 0.14, 0.12, 0.008), hex, hx + t, 2.05, s * 0.76).add('paint', box(0.12, 0.14, 0.201, 0.008), hex, hx + s * 0.76, 2.05, t);
  }
  k.add('glow', box(0.1, 0.1, 0.05, 0.02), 0xffffff, hx + 0.46, 1.05, 0.3).add('glow', box(0.05, 0.1, 0.1, 0.02), 0xffffff, hx + 0.46, 1.05, -0.3);

  // Sorting bins along the front, one colour per material.
  [0x2f73b5, 0xe0a526, 0x3f9450, 0xc94a35].forEach((hex, i) => {
    const x = -1.62 + i * 0.6, z = 1.98, lid = new THREE.Color(hex).multiplyScalar(0.72).getHex();
    k.add('paint', cyl(0.29, 0.66, 4, 0.36).rotateY(Math.PI / 4), hex, x, 0.62, z).add('paint', box(0.56, 0.08, 0.56, 0.03), lid, x, 0.99, z, 0.08);
    k.add('paint', box(0.3, 0.05, 0.06, 0.02), lid, x, 1.02, z + 0.29).add('paint', new THREE.CircleGeometry(0.12, 16), CREAM, x, 0.68, z + 0.245, -0.07);
    for (const s of [-1, 1]) k.add('paint', cyl(0.07, 0.05, 10), 0x26292b, x + s * 0.2, 0.3, z - 0.22, 0, 0, Math.PI / 2);
  });

  // Pressed bales, layered like real compacted card and plastic, held by straps.
  const bale = (x: number, y: number, z: number, ry: number, colors: number[]) => {
    const place = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z), at = (dx: number, dy: number) => place.clone().multiply(new THREE.Matrix4().makeRotationY((rand() - 0.5) * 0.06).setPosition(dx, dy, 0));
    for (let i = 0; i < 9; i++) k.put('paint', box(0.74 + rand() * 0.07, 0.066, 0.54 + rand() * 0.07, 0.012), colors[Math.floor(rand() * colors.length)], at((rand() - 0.5) * 0.03, 0.035 + i * 0.06));
    for (const s of [-0.2, 0.2]) k.put('paint', box(0.035, 0.575, 0.64, 0.01), 0x23292c, place.clone().multiply(new THREE.Matrix4().makeTranslation(s, 0.285, 0)));
  };
  const card = [0xb98d5b, 0xa97c4b, 0xc79e6b, 0x94683d], mix = [0x5b8fb0, 0xdfe3dc, 0x74a883, 0xc9d6d8, 0xd08a7a];
  bale(1.25, 0.24, 1.5, 0.1, card); bale(1.3, 0.24, -1.45, -0.12, mix); bale(1.22, 0.82, -1.42, 0.14, card);

  // Sign post and lamp.
  k.add('metal', cyl(0.07, 3.3, 12), IRON, -2.0, 1.8, 1.72);
  return k.merged();
}

/** Concrete apron with slab joints, tyre wear and painted markings. */
function padTexture() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!, rand = mulberry(8), u = S / 11;
  g.fillStyle = '#aaa294'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) { g.fillStyle = rand() > 0.5 ? 'rgba(255,250,235,.10)' : 'rgba(60,50,40,.10)'; const r = 1 + rand() * 2.4; g.fillRect(rand() * S, rand() * S, r, r); }
  for (let i = 0; i < 34; i++) {
    const x = rand() * S, y = rand() * S, r = 30 + rand() * 110, q = g.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, `rgba(70,54,38,${0.07 + rand() * 0.12})`); q.addColorStop(1, 'rgba(70,54,38,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Slabs.
  for (let i = 1; i < 5; i++) for (const [o, col] of [[0, 'rgba(62,54,46,.6)'], [3, 'rgba(255,248,230,.28)']] as const) {
    g.fillStyle = col; const p = (i * S) / 5 + o; g.fillRect(p, 0, 3, S); g.fillRect(0, p, S, 3);
  }
  // Tyre marks.
  g.strokeStyle = 'rgba(48,40,34,.16)'; g.lineWidth = 0.42 * u; g.setLineDash([9, 7]);
  for (const o of [-1.05, 1.05]) { g.beginPath(); g.moveTo(S, (5.9 + o) * u); g.bezierCurveTo(8 * u, (5.7 + o) * u, 7 * u, (5.4 + o) * u, 4.2 * u, (5.2 + o) * u); g.stroke(); }
  g.setLineDash([]);
  // Bay corners and a large recycling mark.
  g.strokeStyle = g.fillStyle = 'rgba(250,244,226,.86)'; g.lineWidth = 0.13 * u; g.lineCap = 'square';
  const [l, r, t, b] = [4.35 * u, 9.0 * u, 2.9 * u, 8.1 * u], q = 0.8 * u;
  for (const [x, y, sx, sy] of [[l, t, 1, 1], [r, t, -1, 1], [l, b, 1, -1], [r, b, -1, -1]]) { g.beginPath(); g.moveTo(x + sx * q, y); g.lineTo(x, y); g.lineTo(x, y + sy * q); g.stroke(); }
  g.save(); g.translate(6.7 * u, 5.2 * u);
  for (let i = 0; i < 3; i++) {
    g.save(); g.rotate((i * Math.PI * 2) / 3); g.lineWidth = 0.34 * u; g.lineCap = 'butt'; const R = 0.95 * u, e = 1.35;
    g.beginPath(); g.arc(0, 0, R, 0, e); g.stroke();
    g.beginPath(); for (const [ang, d] of [[e - 0.02, R - 0.42 * u], [e + 0.52, R], [e - 0.02, R + 0.42 * u]]) g.lineTo(Math.cos(ang) * d, Math.sin(ang) * d); g.fill(); g.restore();
  }
  g.restore();
  g.font = `700 ${0.62 * u}px "PingFang TC","Noto Sans TC",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label('pad'), 6.7 * u, 7.45 * u);
  // Worn paint.
  g.fillStyle = 'rgba(164,156,142,.55)'; for (let i = 0; i < 1500; i++) g.fillRect(rand() * S, rand() * S, 2 + rand() * 7, 1 + rand() * 2);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return tex;
}

let shared: { house: ReturnType<Kit['merged']>; sign: ReturnType<Kit['merged']>; arrows: ReturnType<Kit['merged']>; pad: THREE.Material; kerb: ReturnType<Kit['merged']>; pile: THREE.BufferGeometry; litter: THREE.Material } | null = null;
onLang(() => { const m = shared?.pad as THREE.MeshStandardMaterial | undefined; if (m) { m.map?.dispose(); m.map = padTexture(); } });
function assets(radius: number) {
  if (shared) return shared;
  const R = radius - 0.6, sign = new Kit(), arrow = new Kit(), kerb = new Kit();
  sign.add('paint', cyl(0.72, 0.1, 36), CREAM, 0, 0, 0, Math.PI / 2).add('paint', cyl(0.64, 0.12, 36), GREEN, 0, 0, 0, Math.PI / 2);
  arrow.add('paint', arrows(0.36, 0.05), 0xfaf4e4, 0, 0, 0.05);
  // Kerb stones around the apron.
  for (let i = 0; i < 44; i++) { const a = (i / 44) * Math.PI * 2; kerb.add('paint', box(0.3, 0.22, (R * Math.PI * 2) / 44 - 0.035, 0.05), i % 2 ? 0xb8b0a0 : 0xa8a091, Math.cos(a) * R, 0, Math.sin(a) * R, 0, -a); }
  return (shared = {
    house: building(), sign: sign.merged(), arrows: arrow.merged(), kerb: kerb.merged(),
    pad: new THREE.MeshStandardMaterial({ map: padTexture(), roughness: 0.92 }), pile: pileGeometry(), litter: litterMaterial(),
  });
}

/** Recycling station: apron, sorting hall, intake funnel and a sign that turns while it works. */
export class Station {
  readonly group = new THREE.Group();
  private readonly turn = new THREE.Group();
  private readonly pile: THREE.Mesh;
  private speed = 0;
  private fill = 0.35;

  constructor(radius: number) {
    const A = assets(radius), R = radius - 0.6;
    const pad = new THREE.Mesh(new THREE.CircleGeometry(R, 64).rotateX(-Math.PI / 2), A.pad);
    // The texture spans 11 m; keep it centred whatever the radius.
    const uv = pad.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + ((uv.getX(i) - 0.5) * 2 * R) / 11, 0.5 + ((uv.getY(i) - 0.5) * 2 * R) / 11);
    pad.position.y = 0.06; pad.receiveShadow = true;
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(R, R + 0.3, 0.5, 48, 1, true), A.pad); skirt.position.y = -0.2;

    const house = new THREE.Group(); house.position.set(HOUSE.x, 0, HOUSE.z); house.add(...meshes(A.house));
    this.pile = new THREE.Mesh(A.pile, A.litter); this.pile.position.set(INTAKE.x - HOUSE.x, 1.6, 0); this.pile.receiveShadow = true;
    const sign = new THREE.Group(); sign.position.set(-2.0, 3.5, 1.78); sign.rotation.x = -0.5;
    this.turn.add(...meshes(A.arrows)); sign.add(...meshes(A.sign), this.turn);
    house.add(this.pile, sign);
    this.group.add(pad, skirt, ...meshes(A.kerb), house);
  }

  update(active: boolean, open: boolean, dt: number, time: number) {
    this.speed += ((active ? 7 : open ? 0.35 : 0) - this.speed) * Math.min(1, dt * 4);
    this.turn.rotation.z += this.speed * dt;
    // The funnel fills while unloading, then the hall swallows it.
    this.fill += ((active ? 1 : 0.3) - this.fill) * Math.min(1, dt * (active ? 2.2 : 0.7));
    const shake = active ? Math.sin(time * 47) * 0.02 : 0;
    this.pile.position.y = 1.48 + this.fill * 0.42 + shake;
    this.pile.scale.set(0.62 + this.fill * 0.2, 0.7 + this.fill * 0.5, 1.05 + this.fill * 0.35);
  }
}

export function setStationReflections(env: THREE.Texture) {
  M.metal.envMap = env; M.metal.envMapIntensity = 0.25; M.solar.envMap = env; M.solar.envMapIntensity = 0.3;
}
