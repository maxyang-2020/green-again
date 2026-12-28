import { NO_ZONE, type CorridorDef, type LevelData, type MuseumDef, type ObstacleDef, type SpiritDef, type StationDef, type TreasureDef, type TreasureKind, type ZoneDef } from '../contracts';
import { clamp, fbm, lerp, mulberry, noise2, smooth } from './noise';

export const COLS = 96;
export const ROWS = 168;
export const CELL = 1;
export const ORIGIN_X = -48;
export const ORIGIN_Z = -130;
export const VALLEY_Y = -9;
const TARGET_VOLUME = 8000;

export const ZONES: ZoneDef[] = [
  { id: 0, name: '山腳草原', subtitle: '一切從這裡開始', unlockAt: 0.75, restoredAt: 0.95 },
  { id: 1, name: '溪谷', subtitle: '讓溪水重新看得見底', unlockAt: 0.75, restoredAt: 0.95 },
  { id: 2, name: '松林坡', subtitle: '松樹等這一天很久了', unlockAt: 0.75, restoredAt: 0.95 },
  { id: 3, name: '高山花田', subtitle: '種子還活在垃圾底下', unlockAt: 0.75, restoredAt: 0.95 },
  { id: 4, name: '山頂', subtitle: '最後一鏟', unlockAt: 1, restoredAt: 0.95 },
];

/** Southern edge (z) of each zone, plus the northern end of the last one. */
const EDGES = [33, 5, -27, -61, -93, -121];

/** Wavy z of the line between zone n - 1 and zone n. */
export function zoneEdge(n: number, x: number): number {
  return EDGES[n] + Math.sin(x * 0.11 + n * 1.7) * 1.6 + (noise2(x * 0.09 + n * 31, 4.2) - 0.5) * 3;
}

/** Half width of the playable ridge at z. */
export function halfWidth(z: number): number {
  return lerp(23, 41, smooth(-125, 25, z)) + (noise2(z * 0.07, 88.3) - 0.5) * 5;
}

/** Centre line of the stream. */
export function streamX(z: number): number {
  return 13 + Math.sin(z * 0.055 + 0.6) * 8 + Math.sin(z * 0.13) * 2.5;
}
export const STREAM_TOP = -96;
export const STREAM_BOTTOM = 70;
export function streamHalf(z: number): number {
  const pond = Math.exp(-(((z + 11) / 7) ** 2)) * 4.2;
  return lerp(0.9, 2.3, smooth(STREAM_TOP, 30, z)) + pond;
}

const PROFILE: [number, number][] = [
  // Terraces (gentle) joined by ramps at the zone borders.
  [90, -9], [62, -8], [46, -2.2], [36, 0], [13, 1.8], [-3, 8.0], [-19, 9.6], [-35, 16.2], [-53, 18.4],
  [-69, 25.0], [-85, 27.0], [-100, 33.2], [-112, 35.6], [-119, 36.4], [-128, 33], [-150, 12], [-190, -9],
];

function profile(z: number): number {
  if (z >= PROFILE[0][0]) return PROFILE[0][1];
  for (let k = 1; k < PROFILE.length; k++) {
    const [z1, y1] = PROFILE[k];
    if (z >= z1) {
      const [z0, y0] = PROFILE[k - 1];
      const t = (z0 - z) / (z0 - z1);
      // Monotone-ish cubic blend keeps ramps smooth without overshoot.
      return lerp(y0, y1, lerp(t, t * t * (3 - 2 * t), 0.45));
    }
  }
  return VALLEY_Y;
}

export const STATIONS: StationDef[] = [
  { id: 0, zone: 0, x: -15, z: 27, radius: 6 },
  { id: 1, zone: 1, x: -17, z: -10, radius: 6 },
  { id: 2, zone: 2, x: -14, z: -43, radius: 6 },
  { id: 3, zone: 3, x: -13, z: -77, radius: 6 },
  { id: 4, zone: 4, x: -10, z: -106, radius: 6 },
];

/** The promenade lies along the southern edge; the simulation grid ends at z = 38. */
export const MUSEUM: MuseumDef = {
  x: -7, z: 38.5, halfX: 14.8, z0: 33.8, z1: 43,
  plinths: Array.from({ length: 15 }, (_, id) => ({ id, x: -20.3 + id * 1.9, z: 40.7 - Math.cos((id - 7) * 0.2) * 0.5 })),
};

/** Ends lie on the edge of the ridge, one on each side. */
const CORRIDORS: CorridorDef[] = [[1, -15, -21], [2, -52, -38], [3, -70, -84]].map(([zone, za, zb]) => ({
  zone, a: { x: 2.5 - halfWidth(za), z: za }, b: { x: halfWidth(zb) - 2.5, z: zb },
}));

/** Far enough north that the machine never stands behind it. */
const SPIRIT: SpiritDef = { x: -2, z: -113, r: 3, bell: { x: 6, z: -107, r: 1.1 } };

const SPAWN = { x: -5, z: 27, yaw: 0 };

function rawHeight(x: number, z: number): number {
  let y = profile(z);
  const w = halfWidth(z);
  const over = Math.abs(x) - w;
  // Broad crown across the ridge, then flanks fall away to the valley.
  y -= (x / w) ** 2 * 0.8;
  if (over > 0) {
    const drop = Math.max(0, y - VALLEY_Y);
    const run = 16 + drop * 1.15;
    const crag = (fbm(x * 0.07, z * 0.07 + 40, 4) - 0.5) * 9 * smooth(2, 18, over);
    y = lerp(y, VALLEY_Y, smooth(0, run, over)) + crag * smooth(VALLEY_Y, VALLEY_Y + 12, y);
  }
  y += (fbm(x * 0.055 + 7, z * 0.055, 3) - 0.5) * 2.2 * smooth(48, 34, z);
  y += (noise2(x * 0.31, z * 0.31) - 0.5) * 0.16;
  // Stream bed.
  if (z > STREAM_TOP - 6) {
    const d = Math.abs(x - streamX(z)) / streamHalf(z);
    y -= (1 - smooth(0.4, 2.3, d)) * 0.7 * smooth(STREAM_TOP - 5, STREAM_TOP + 3, z);
  }
  return y;
}

const PADS = STATIONS.map((s) => ({ ...s, y: rawHeight(s.x, s.z) }));

export function heightAt(x: number, z: number): number {
  let y = rawHeight(x, z);
  if (z > 30) {
    // The museum terrace is level with the first station.
    const dx = Math.max(0, Math.abs(x - MUSEUM.x) - MUSEUM.halfX), dz = Math.max(0, MUSEUM.z0 - z, z - MUSEUM.z1);
    y = lerp(PADS[0].y, y, smooth(0, 3.5, Math.hypot(dx, dz)));
  }
  for (const p of PADS) {
    const dx = x - p.x, dz = z - p.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < 144) y = lerp(p.y, y, smooth(4.5, 12, Math.sqrt(d2)));
  }
  return y;
}

/** Water surface at the stream centre line. */
export function waterY(z: number): number {
  return rawHeight(streamX(z), z) + 0.42;
}

export function zoneIndexAt(x: number, z: number): number {
  if (z > EDGES[0] + 3 || z < EDGES[5]) return NO_ZONE;
  if (Math.abs(x) > halfWidth(z)) return NO_ZONE;
  for (let n = 1; n < 5; n++) if (z > zoneEdge(n, x)) return n - 1;
  return 4;
}

export function createLevel(): LevelData {
  const n = COLS * ROWS;
  const trash = new Float32Array(n);
  const zoneOf = new Uint8Array(n).fill(NO_ZONE);
  const drivable = new Uint8Array(n);
  const rand = mulberry(20261223);

  const obstacles: ObstacleDef[] = [];
  // The recycling machine itself, at the back of each pad.
  for (const s of STATIONS) obstacles.push({ x: s.x - 4.4, z: s.z - 0.6, r: 2.3 });
  let guard = 0;
  while (obstacles.length < STATIONS.length + 24 && guard++ < 4000) {
    const z = lerp(EDGES[5] + 5, 28, rand());
    const x = (rand() * 2 - 1) * (halfWidth(z) - 3);
    const r = 0.9 + rand() * 1.1;
    if (Math.abs(x - streamX(z)) < streamHalf(z) + r + 2.5) continue;
    if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 9) continue;
    if (STATIONS.some((s) => Math.hypot(x - s.x, z - s.z) < 12)) continue;
    if (obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + r + 7)) continue;
    // Keep the ramps between zones open.
    if (EDGES.slice(1, 5).some((e) => Math.abs(z - e) < 6)) continue;
    obstacles.push({ x, z, r });
  }

  let volume = 0;
  for (let j = 0; j < ROWS; j++) {
    for (let i = 0; i < COLS; i++) {
      const k = j * COLS + i;
      const x = ORIGIN_X + (i + 0.5) * CELL, z = ORIGIN_Z + (j + 0.5) * CELL;
      const zone = zoneIndexAt(x, z);
      zoneOf[k] = zone;
      if (Math.abs(x - MUSEUM.x) < MUSEUM.halfX - 1.6 && z > EDGES[0] - 1 && z < 37) drivable[k] = 1;
      if (zone === NO_ZONE) continue;
      const inset = halfWidth(z) - Math.abs(x);
      if (inset > 1.2 && z < EDGES[0] + 1 && z > EDGES[5] + 1.5) drivable[k] = 1;

      const mound = fbm(x * 0.085 + 3, z * 0.085 + 50, 3);
      const lump = fbm(x * 0.28, z * 0.28 + 9, 2);
      let d = smooth(0.33, 0.78, mound) * 3.1 + (lump - 0.42) * 0.75 + 0.12;
      d *= smooth(1.2, 5, inset) * smooth(EDGES[5] + 1, EDGES[5] + 6, z) * smooth(EDGES[0] + 1, EDGES[0] - 5, z);
      const sd = Math.abs(x - streamX(z)) / streamHalf(z);
      d *= lerp(0.35, 1, smooth(0.7, 1.7, sd));
      for (const s of STATIONS) d *= smooth(6, 9.5, Math.hypot(x - s.x, z - s.z));
      d *= smooth(4, 9, Math.hypot(x - SPAWN.x, z - SPAWN.z));
      for (const o of obstacles) d *= smooth(o.r * 0.8, o.r + 1.4, Math.hypot(x - o.x, z - o.z));
      if (d < 0.14) d = 0;
      trash[k] = d;
      volume += d;
    }
  }
  const scale = TARGET_VOLUME / volume;
  for (let k = 0; k < n; k++) trash[k] = Math.min(3.4, trash[k] * scale);

  const kinds: TreasureKind[] = ['tv', 'bike', 'fridge', 'robot', 'guitar', 'chest', 'phone', 'camera', 'clock', 'typewriter', 'globe', 'radio', 'fossil', 'ufo', 'bell'];
  const treasures: TreasureDef[] = [];
  for (let zone = 0; zone < 5; zone++) {
    let placed = 0, tries = 0;
    while (placed < 3 && tries++ < 3000) {
      const k = Math.floor(rand() * n);
      if (zoneOf[k] !== zone || !drivable[k] || trash[k] < 0.8) continue;
      const x = ORIGIN_X + (k % COLS + 0.5) * CELL, z = ORIGIN_Z + (Math.floor(k / COLS) + 0.5) * CELL;
      if (treasures.some((t) => Math.hypot(t.x - x, t.z - z) < 11)) continue;
      const kind = kinds[(zone * 3 + placed) % kinds.length];
      treasures.push({ id: treasures.length, x, z, kind, value: Math.round((60 + 90 * zone) * (0.8 + rand() * 0.5) / 5) * 5 });
      placed++;
    }
  }

  return {
    cols: COLS, rows: ROWS, cell: CELL, originX: ORIGIN_X, originZ: ORIGIN_Z,
    heightAt, trash, zoneOf, drivable, zones: ZONES, stations: STATIONS, obstacles, treasures, museum: MUSEUM, corridors: CORRIDORS, spirit: SPIRIT,
    stream: { top: STREAM_TOP, bottom: EDGES[0] + 2, xAt: streamX, halfAt: streamHalf, dams: [{ id: 0, zone: 2, z: -56 }, { id: 1, zone: 3, z: -74 }] },
    spawn: SPAWN,
  };
}

export { clamp };
