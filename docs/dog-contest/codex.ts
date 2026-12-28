import * as THREE from 'three';

type Pose = 'stand' | 'sit' | 'run';
type Point = readonly [number, number, number];
type Joint = readonly [number, number];

const TAU = 2 * Math.PI;
const HEAD: Point = [0, 1.08, -0.526];
const TAIL: Point = [0, 0.765, 0.452];
const STEP = 0.033;
const clamp = (value: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, value));
function smooth(lo: number, hi: number, value: number) {
  const t = clamp((value - lo) / (hi - lo));
  return t * t * (3 - 2 * t);
}

function ell(x: number, y: number, z: number, a: number, b: number, c: number) {
  return (Math.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2) - 1) * Math.min(a, b, c);
}

function weld(a: number, b: number, radius: number) {
  const overlap = Math.max(0, radius - Math.abs(a - b)) / radius;
  return Math.min(a, b) - overlap * overlap * radius * 0.25;
}

function earProfile(y: number) {
  const t = clamp((y - 1.205) / 0.368);
  return {
    x: 0.160 + 0.085 * t,
    z: -0.479 + 0.059 * t,
    w: 0.119 * (1 - 0.89 * t),
    d: 0.077 * (1 - 0.87 * t),
  };
}

// The sculpture is a single isosurface from the feet through the cheeks and ears.
function sculpture(x: number, y: number, z: number) {
  const side = Math.abs(x);
  let distance = 1;

  if (y > 0.34 && y < 1.13) {
    distance = ell(x, y - 0.647, z + 0.032, 0.245, 0.238, 0.544);
    distance = weld(distance, ell(x, y - 0.682, z + 0.306, 0.28, 0.283, 0.265), 0.126);
    distance = weld(distance, ell(x, y - 0.628, z - 0.332, 0.251, 0.233, 0.238), 0.105);
    distance = weld(distance, ell(x, y - 0.84, z + 0.423 + (y - 0.84) * 0.31, 0.216, 0.276, 0.21), 0.122);
  }
  if (y > 0.77 && y < 1.435 && z < -0.21) {
    let face = ell(x, y - 1.086, z + 0.528, 0.267, 0.254, 0.251);
    face = weld(face, ell(side - 0.121, y - 1.011, z + 0.609, 0.14, 0.151, 0.148), 0.094);
    face = weld(face, ell(x, y - 0.986 - (z + 0.738) * 0.26, z + 0.74, 0.158, 0.111, 0.184), 0.084);
    face = weld(face, ell(x, y - 0.921, z + 0.745, 0.114, 0.067, 0.131), 0.062);
    distance = weld(distance, face, 0.077);
  }
  if (y > 1.178 && y < 1.61 && z < -0.29 && z > -0.64) {
    const e = earProfile(y);
    const sidewall = (Math.sqrt(((side - e.x) / e.w) ** 2 + ((z - e.z) / e.d) ** 2) - 1) * e.d;
    const ear = Math.max(sidewall, 1.186 - y, y - 1.575);
    distance = weld(distance, ear, 0.069);
  }
  if (y < 0.79) {
    if (z < -0.12) {
      distance = weld(distance, ell(side - 0.177, y - 0.472, z + 0.322 + (0.48 - y) * 0.11, 0.103, 0.289, 0.116), 0.108);
      distance = weld(distance, ell(side - 0.176, y - 0.232, z + 0.352 + (0.26 - y) * 0.20, 0.065, 0.188, 0.072), 0.058);
      distance = weld(distance, ell(side - 0.177, y - 0.074, z + 0.397, 0.077, 0.074, 0.106), 0.039);
    } else if (z > 0.055) {
      distance = weld(distance, ell(side - 0.174, y - 0.515, z - 0.307 - (y - 0.515) * 0.32, 0.129, 0.244, 0.174), 0.086);
      distance = weld(distance, ell(side - 0.178, y - 0.278, z - 0.327 + (y - 0.278) * 0.29, 0.072, 0.185, 0.098), 0.063);
      distance = weld(distance, ell(side - 0.187, y - 0.075, z - 0.344, 0.078, 0.075, 0.109), 0.038);
    }
  }
  return distance;
}

const EDGE_PAIRS = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];

function sculptMesh() {
  const x0 = -0.368, y0 = -0.017, z0 = -0.965;
  const nx = 24, ny = 52, nz = 50;
  const slice = nx * ny;
  const scalar = new Float32Array(slice * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    scalar[k * slice + j * nx + i] = sculpture(x0 + i * STEP, y0 + j * STEP, z0 + k * STEP);
  }
  const vertices: number[] = [];
  const indices: number[] = [];
  const vertex = new Int32Array(scalar.length).fill(-1);
  const offsets = [0, 1, nx, nx + 1, slice, slice + 1, slice + nx, slice + nx + 1];
  const values = new Float32Array(8);

  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const cell = k * slice + j * nx + i;
    let inside = 0;
    for (let n = 0; n < 8; n++) {
      values[n] = scalar[cell + offsets[n]];
      if (values[n] < 0) inside++;
    }
    if (inside === 0 || inside === 8) continue;

    let x = 0, y = 0, z = 0, hits = 0;
    for (let edge = 0; edge < EDGE_PAIRS.length; edge += 2) {
      const a = EDGE_PAIRS[edge], b = EDGE_PAIRS[edge + 1];
      if ((values[a] < 0) === (values[b] < 0)) continue;
      const t = values[a] / (values[a] - values[b]);
      x += (a & 1) + ((b & 1) - (a & 1)) * t;
      y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
      z += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
      hits++;
    }
    vertex[cell] = vertices.length / 3;
    vertices.push(x0 + (i + x / hits) * STEP, y0 + (j + y / hits) * STEP, z0 + (k + z / hits) * STEP);

    function quad(b: number, c: number, d: number) {
      const A = vertex[cell], B = vertex[cell - b], C = vertex[cell - c], D = vertex[cell - d];
      if (B < 0 || C < 0 || D < 0) return;
      if (values[0] < 0) indices.push(A, B, C, A, C, D);
      else indices.push(A, D, C, A, C, B);
    }
    if (j && k && ((values[0] < 0) !== (values[1] < 0))) quad(nx, nx + slice, slice);
    if (i && k && ((values[0] < 0) !== (values[2] < 0))) quad(slice, slice + 1, 1);
    if (i && j && ((values[0] < 0) !== (values[4] < 0))) quad(1, 1 + nx, nx);
  }

  const geo = new THREE.BufferGeometry();
  const position = new THREE.Float32BufferAttribute(vertices, 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', position);
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.75, -0.1), 1.45);

  const colors = new Float32Array(vertices.length);
  const amber = new THREE.Color(0xc47a33), gold = new THREE.Color(0xe8a343);
  const cream = new THREE.Color(0xffe7bd), inner = new THREE.Color(0xab654c);
  const color = new THREE.Color();
  for (let i = 0; i < vertices.length; i += 3) {
    const x = vertices[i], y = vertices[i + 1], z = vertices[i + 2], side = Math.abs(x);
    const belly = 1 - smooth(0.419, 0.61, y + side * 0.51);
    const socks = 1 - smooth(0.14, 0.25, y + z * 0.10);
    const bib = (1 - smooth(-0.47, -0.29, z)) * (1 - smooth(0.09, 0.215, side));
    const jaw = (1 - smooth(-0.54, -0.41, z)) *
      (1 - smooth(1.028, 1.095, y + (z + 0.65) * 0.39));
    const chin = smooth(0.59, 0.80, y) * (1 - smooth(-0.53, -0.37, z)) *
      (1 - smooth(0.09, 0.21, side)) * (1 - smooth(0.93, 1.06, y));
    const light = clamp(0.2 + 0.74 * smooth(0.23, 1.46, y) + 0.1 * Math.cos(z * 6 - x * 8));
    color.copy(amber).lerp(gold, light);
    color.lerp(cream, Math.max(belly * 0.74, socks * 0.90, bib * (1 - smooth(0.89, 1.01, y)) * 0.88, jaw, chin));
    if (y > 1.265) {
      const e = earProfile(y);
      const lobe = smooth(1.275, 1.35, y) * (1 - smooth(1.486, 1.545, y));
      const front = smooth(0.32, 0.61, (e.z - z) / e.d);
      const middle = 1 - smooth(0.58, 0.88, Math.abs(side - e.x) / e.w);
      color.lerp(inner, lobe * front * middle * 0.94);
    }
    colors.set([color.r, color.g, color.b], i);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function mesh(parent: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material) {
  const part = new THREE.Mesh(geometry, material);
  part.castShadow = true;
  parent.add(part);
  return part;
}

function oval(parent: THREE.Group, material: THREE.Material, p: Point, scale: Point, yaw = 0, tilt = 0) {
  const part = mesh(parent, new THREE.SphereGeometry(1, 12, 8), material);
  part.position.set(...p);
  part.scale.set(...scale);
  part.rotation.set(0, yaw, tilt, 'YXZ');
  return part;
}

function line(parent: THREE.Group, material: THREE.Material, points: Point[], radius: number) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  mesh(parent, new THREE.TubeGeometry(curve, 10, radius, 5), material);
}

/** The painted markings follow the sculpted cheeks so no eye sockets protrude. */
function muzzleSurface(x: number, y: number) {
  let front = -0.98, back = -0.51;
  for (let i = 0; i < 13; i++) {
    const z = (front + back) * 0.5;
    if (sculpture(x, y, z) > 0) front = z;
    else back = z;
  }
  return (front + back) * 0.5;
}

function marking(head: THREE.Group, material: THREE.Material, x: number, y: number,
  w: number, h: number, slant: number, offset: number) {
  const positions: number[] = [x - HEAD[0], y - HEAD[1], muzzleSurface(x, y) - HEAD[2] - offset];
  const faces: number[] = [];
  const segments = 24, rings = 3;
  for (let r = 1; r <= rings; r++) for (let i = 0; i < segments; i++) {
    const a = TAU * i / segments;
    const u = Math.cos(a) * r / rings, v = Math.sin(a) * r / rings;
    const px = x + u * w;
    const py = y + v * h * (1 - 0.12 * Math.abs(u)) + u * slant;
    positions.push(px - HEAD[0], py - HEAD[1], muzzleSurface(px, py) - HEAD[2] - offset);
    const A = 1 + (r - 1) * segments + i;
    const B = 1 + (r - 1) * segments + (i + 1) % segments;
    if (r === 1) faces.push(0, B, A);
    else faces.push(A - segments, B, A, A - segments, B - segments, B);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  mesh(head, geo, material).castShadow = false;
}

function face(head: THREE.Group) {
  const charcoal = new THREE.MeshStandardMaterial({ color: 0x604129, roughness: 0.86 });
  const eyes = new THREE.MeshStandardMaterial({ color: 0x251813, roughness: 0.53 });
  const nose = new THREE.MeshStandardMaterial({ color: 0x36241f, roughness: 0.43 });
  const glint = new THREE.MeshBasicMaterial({ color: 0xffeed8 });
  const honey = new THREE.MeshStandardMaterial({ color: 0xf2b85e, roughness: 0.91 });
  const tongue = new THREE.MeshStandardMaterial({ color: 0xe78380, roughness: 0.72 });

  for (const side of [-1, 1]) {
    const x = side * 0.152, y = 1.126;
    marking(head, charcoal, x, y, 0.068, 0.044, -side * 0.013, 0.009);
    marking(head, eyes, x, y, 0.058, 0.036, -side * 0.012, 0.012);
    marking(head, glint, x - 0.012, y + 0.013, 0.013, 0.009, 0, 0.015);
    marking(head, honey, side * 0.130, 1.207, 0.052, 0.013, side * 0.011, 0.008);
    const smile: Point[] = [
      [0, 0.967, 0], [side * 0.042, 0.942, 0],
      [side * 0.083, 0.939, 0], [side * 0.121, 0.955, 0], [side * 0.145, 0.976, 0],
    ];
    line(head, charcoal, smile.map(([px, py]) =>
      [px - HEAD[0], py - HEAD[1], muzzleSurface(px, py) - HEAD[2] - 0.006]), 0.007);
  }
  const tip = oval(head, nose, [0, -0.087, -0.387], [0.071, 0.034, 0.035]);
  tip.rotation.x = -0.16;
  oval(head, nose, [0, -0.105, -0.398], [0.041, 0.024, 0.024]);
  return oval(head, tongue, [0.023, -0.153, -0.354], [0.031, 0.030, 0.021]);
}

function kerchief(parent: THREE.Group) {
  const red = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.88 });
  const light = new THREE.Color(0xdd3d32), dark = new THREE.Color(0x9d221d);
  const color = new THREE.Color();
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  function add(x: number, y: number, z: number, value: number) {
    positions.push(x, y, z);
    color.copy(dark).lerp(light, clamp(value));
    colors.push(color.r, color.g, color.b);
  }

  const ring = 40;
  for (let i = 0; i <= ring; i++) {
    const a = (i / ring) * TAU;
    const x = Math.cos(a) * 0.231, front = Math.sin(a);
    for (let j = 0; j < 3; j++) {
      add(x * (1 + 0.035 * Math.sin(a * 5 + j)), 0.854 + front * 0.115 + j * 0.026,
        -0.468 + front * 0.204 - j * 0.016, j === 0 ? 0.53 : 0.87 + 0.1 * Math.cos(a * 3));
    }
    if (i < ring) for (let j = 0; j < 2; j++) {
      const a = i * 3 + j;
      indices.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
    }
  }

  const start = positions.length / 3;
  const across = 12, rows = 12;
  const scarf = (u: number, t: number): Point => {
    const w = 0.210 * (1 - 0.95 * t) ** 0.96;
    return [
      0.028 + u * w + t * 0.048,
      0.840 - 0.272 * t - 0.047 * u * u * (1 - t),
      -0.718 + 0.068 * u * u * (1 - t) + Math.sin(u * 9.2 + t * 4.5) * Math.sin(Math.PI * t) * 0.012 + 0.052 * t,
    ];
  };
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= across; i++) {
    const u = 2 * i / across - 1, t = j / rows;
    add(...scarf(u, t), 0.86 + 0.12 * Math.sin(u * 8.5 + t * 4.5) - 0.15 * Math.abs(u));
    if (j < rows && i < across) {
      const a = start + j * (across + 1) + i, b = a + across + 1;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  mesh(parent, geo, red);

  const edging = new THREE.MeshStandardMaterial({ color: 0xf59c72, roughness: 0.91 });
  const stitch = (side: number) => Array.from({ length: 8 }, (_, i): Point => {
    const [x, y, z] = scarf(side * 0.82, 0.14 + i * 0.104);
    return [x, y, z - 0.0055];
  });
  [-1, 1].forEach(side => line(parent, edging, stitch(side), 0.0035));
  const knot = new THREE.MeshStandardMaterial({ color: 0xba2929, roughness: 0.89 });
  oval(parent, knot, [0.229, 0.856, -0.465], [0.056, 0.043, 0.054], 0.35, 0.25);
  oval(parent, knot, [0.267, 0.815, -0.419], [0.070, 0.025, 0.033], -0.63, -0.76);
}

function brush(parent: THREE.Group, material: THREE.Material) {
  const curve = new THREE.CatmullRomCurve3([
    [0, 0, 0], [0.009, 0.091, 0.127], [0.046, 0.237, 0.186],
    [0.132, 0.386, 0.133], [0.190, 0.404, 0.006], [0.163, 0.336, -0.089],
  ].map(p => new THREE.Vector3(...p)));
  const segments = 26, sides = 12, frames = curve.computeFrenetFrames(segments);
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const gold = new THREE.Color(0xd78e3b), cream = new THREE.Color(0xffe5b3), shadow = new THREE.Color(0xb67032);
  const color = new THREE.Color();
  const p = new THREE.Vector3();
  for (let j = 0; j <= segments; j++) {
    const t = j / segments, center = curve.getPointAt(t);
    const radius = (0.083 + 0.034 * Math.sin(Math.PI * t)) * (1 - 0.96 * smooth(0.69, 1, t));
    for (let i = 0; i < sides; i++) {
      const a = i / sides * TAU;
      p.copy(center).addScaledVector(frames.normals[j], Math.cos(a) * radius)
        .addScaledVector(frames.binormals[j], Math.sin(a) * radius * 0.89);
      pos.push(p.x, p.y, p.z);
      color.copy(gold).lerp(shadow, (1 - smooth(0.03, 0.40, p.y)) * 0.38)
        .lerp(cream, smooth(0.68, 0.95, t + Math.sin(a) * 0.07) * 0.95);
      col.push(color.r, color.g, color.b);
      if (j < segments) {
        const A = j * sides + i, B = j * sides + (i + 1) % sides;
        idx.push(A, B, A + sides, B, B + sides, A + sides);
      }
    }
  }
  const tip = pos.length / 3;
  const end = curve.getPointAt(1);
  pos.push(end.x, end.y, end.z);
  col.push(cream.r, cream.g, cream.b);
  for (let i = 0; i < sides; i++) idx.push(segments * sides + i, segments * sides + (i + 1) % sides, tip);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  mesh(parent, geo, material);
}

const FORE: readonly [Joint, Joint, Joint] = [[0.645, -0.325], [0.342, -0.304], [0.087, -0.385]];
const HIND: readonly [Joint, Joint, Joint] = [[0.642, 0.388], [0.342, 0.277], [0.089, 0.380]];

function knee(hip: Joint, foot: Joint, upper: number, lower: number, bend: number): Joint {
  const y = foot[0] - hip[0], z = foot[1] - hip[1], distance = Math.hypot(y, z);
  const d = clamp(distance, 0.08, upper + lower - 0.001);
  const along = (upper ** 2 - lower ** 2 + d ** 2) / (2 * d);
  const side = Math.sqrt(Math.max(0, upper ** 2 - along ** 2)) * bend;
  return [hip[0] + (y * along - z * side) / distance, hip[1] + (z * along + y * side) / distance];
}

function segment(a: Joint, b: Joint, A: Joint, B: Joint) {
  const angle = Math.atan2(B[1] - A[1], B[0] - A[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]);
  const c = Math.cos(angle), s = Math.sin(angle);
  return { c, s, dy: A[0] - a[0] * c + a[1] * s, dz: A[1] - a[0] * s - a[1] * c };
}

function stride(t: number, front: boolean): Joint {
  const phase = t - Math.floor(t), contact = 0.47;
  const swing = Math.max(0, (phase - contact) / (1 - contact));
  const stepLength = front ? 0.35 : 0.33;
  const forward = phase < contact
    ? -stepLength + 2 * stepLength * (phase / contact)
    : stepLength * (1 - 2 * smooth(0, 1, swing));
  return [Math.sin(swing * Math.PI) * (front ? 0.23 : 0.27), forward];
}

export function createDog(): { root: THREE.Group; pose(name: Pose, time: number): void } {
  const root = new THREE.Group();
  root.name = '阿黃';
  const head = new THREE.Group(), tail = new THREE.Group(), scarf = new THREE.Group();
  const fur = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.89 });
  const body = mesh(root, sculptMesh(), fur);
  root.add(head, tail, scarf);
  const tongue = face(head);
  kerchief(scarf);
  brush(tail, fur);

  const geo = body.geometry, position = geo.getAttribute('position') as THREE.BufferAttribute;
  const rest = position.array.slice();
  const weights = new Float32Array(position.count * 5);
  for (let i = 0; i < position.count; i++) {
    const x = rest[i * 3], y = rest[i * 3 + 1], z = rest[i * 3 + 2];
    const front = z < 0.003, side = x < 0 ? 0 : 1;
    const k = 5 * i;
    const legRegion = front ? 1 - smooth(-0.24, -0.11, z) : smooth(0.10, 0.22, z);
    weights[k] = (front ? 0 : 2) + side;
    weights[k + 1] = (1 - smooth(front ? 0.44 : 0.45, front ? 0.67 : 0.71, y)) *
      smooth(0.035, 0.118, Math.abs(x)) * legRegion;
    weights[k + 2] = 1 - smooth(0.218, 0.414, y);
    weights[k + 3] = smooth(0.075, 0.146, y);
    weights[k + 4] = smooth(-0.34, 0.49, z);
  }

  const point = new THREE.Vector3();
  let previousName: Pose | undefined, previousTime = NaN;

  function pose(name: Pose, time: number) {
    if (name === previousName && time === previousTime) return;
    previousName = name;
    previousTime = time;
    const sit = name === 'sit', run = name === 'run';
    const t = time * 2.4;
    const lift = run ? 0.025 + 0.033 * (1 - Math.cos(TAU * (t - 0.19))) : 0;
    const pitch = run ? Math.sin(TAU * (t + 0.04)) * 0.135 : 0;
    const spread = run ? Math.sin(TAU * t) * 0.027 : 0;
    function torso(z: number): Joint {
      const hip = smooth(-0.34, 0.49, z);
      return [sit ? 0.026 - 0.355 * hip : lift + z * pitch, sit ? -0.025 - 0.12 * hip : spread * (0.5 - hip)];
    }
    const headShift = torso(HEAD[2]);
    head.position.set(HEAD[0], HEAD[1] + headShift[0], HEAD[2] + headShift[1]);
    head.rotation.set(
      sit ? -0.075 + Math.sin(time * 2.1) * 0.027 : run ? -pitch * 0.63 : 0,
      sit ? Math.sin(time * 1.9) * 0.09 : 0,
      sit ? 0.11 + Math.sin(time * 2.4) * 0.027 : run ? Math.sin(TAU * t) * 0.031 : 0,
    );
    tongue.visible = sit || run;
    const tailShift = torso(TAIL[2]);
    tail.position.set(TAIL[0], TAIL[1] + tailShift[0], TAIL[2] + tailShift[1]);
    tail.rotation.set(sit ? -0.29 : -pitch * 0.5,
      Math.sin(run ? TAU * (t + 0.16) : time * (sit ? 11.3 : 5)) * (sit ? 0.59 : 0.18),
      sit ? -0.20 + Math.sin(time * 11.3 + 0.6) * 0.23 : 0.04);
    const clothShift = torso(-0.46);
    scarf.position.set(0, clothShift[0], clothShift[1]);
    scarf.rotation.set(run ? pitch * 0.15 : 0, 0, 0);

    const legs = Array.from({ length: 4 }, (_, i) => {
      const front = i < 2;
      const [a, b, c] = front ? FORE : HIND;
      const bodyShift = torso(a[1]);
      const A: Joint = [a[0] + bodyShift[0], a[1] + bodyShift[1]];
      let B = b, C = c;
      if (sit) {
        B = front ? [0.345, -0.358] : [0.217, 0.015];
        C = front ? [0.087, -0.430] : [0.089, 0.221];
      } else if (run) {
        const [raise, step] = stride(t + [0.09, 0.24, 0.64, 0.49][i], front);
        C = [c[0] + raise, c[1] + step];
        B = knee(A, C, front ? 0.319 : 0.34, front ? 0.281 : 0.29, front ? -1 : 1);
      }
      return { high: segment(a, b, A, B), low: segment(b, c, B, C), footY: C[0] - c[0], footZ: C[1] - c[1] };
    });

    for (let i = 0; i < position.count; i++) {
      const x = rest[3 * i], y = rest[3 * i + 1], z = rest[3 * i + 2];
      const k = i * 5, leg = legs[weights[k]], legW = weights[k + 1], lowW = weights[k + 2], shinW = weights[k + 3];
      const hip = weights[k + 4];
      const dy = sit ? 0.026 - 0.355 * hip : lift + z * pitch;
      const dz = sit ? -0.025 - 0.12 * hip : spread * (0.5 - hip);
      const high = leg.high, low = leg.low;
      const hy = high.c * y - high.s * z + high.dy, hz = high.s * y + high.c * z + high.dz;
      const ly = low.c * y - low.s * z + low.dy, lz = low.s * y + low.c * z + low.dz;
      const ankleY = (y + leg.footY) * (1 - shinW) + ly * shinW;
      const ankleZ = (z + leg.footZ) * (1 - shinW) + lz * shinW;
      const legY = hy * (1 - lowW) + ankleY * lowW, legZ = hz * (1 - lowW) + ankleZ * lowW;
      let px = x, py = (y + dy) * (1 - legW) + legY * legW, pz = (z + dz) * (1 - legW) + legZ * legW;
      if (y > 0.79) {
        const w = smooth(0.831, 1.047, y - (z + 0.51) * 0.23);
        point.set(x - HEAD[0], y - HEAD[1], z - HEAD[2]).applyQuaternion(head.quaternion).add(head.position);
        px += (point.x - px) * w;
        py += (point.y - py) * w;
        pz += (point.z - pz) * w;
      }
      position.setXYZ(i, px, Math.max(0, py), pz);
    }
    position.needsUpdate = true;
    geo.computeVertexNormals();
  }

  pose('stand', 0);
  return { root, pose };
}
