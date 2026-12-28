import { expect, it } from 'vitest';
import { NO_ZONE } from '../contracts';
import type { DriveInput, GameView, LevelData, UpgradeId } from '../contracts';
import { createLevel } from '../levels';
import { mulberry } from '../levels/noise';
import { createGame } from './index';
import { armReach, bucketRadius, bucketVolume, scoopWeight, swingSpeed, trashClearance, turnSpeed } from './tuning';

const step = 1 / 20;
const idle: DriveInput = { drive: 0, turn: 0, swing: 0, dig: false, unload: false };
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const clamp = (value: number) => Math.max(-1, Math.min(1, value));
const heading = (dx: number, dz: number) => Math.atan2(-dx, -dz);
const shopping: readonly UpgradeId[] = [
  'bucket', 'bucket', 'engine', 'arm', 'tracks', 'bucket', 'magnet', 'engine', 'arm',
  'bucket', 'tracks', 'magnet', 'arm', 'bucket', 'engine', 'tracks', 'magnet',
];

interface Point { x: number; z: number }
interface Plan { route: Point[]; yaw?: number }

function createPlanner(level: LevelData, view: Readonly<GameView>) {
  const { cols, rows, originX, originZ, cell } = level;
  const count = cols * rows;
  const xAt = (index: number) => originX + (index % cols + 0.5) * cell;
  const zAt = (index: number) => originZ + (Math.floor(index / cols) + 0.5) * cell;
  const point = (index: number): Point => ({ x: xAt(index), z: zAt(index) });
  function indexAt(x: number, z: number) {
    const i = Math.floor((x - originX) / cell);
    const j = Math.floor((z - originZ) / cell);
    return i >= 0 && i < cols && j >= 0 && j < rows ? j * cols + i : -1;
  }
  const stationCells = new Int16Array(count).fill(-1);
  const points = Array.from({ length: count }, (_, index) => point(index));
  function avoidsRocks(from: Point, to: Point, margin: number) {
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const lengthSquared = dx * dx + dz * dz;
    return level.obstacles.every(rock => {
      const closest = lengthSquared ? Math.max(0, Math.min(1,
        ((rock.x - from.x) * dx + (rock.z - from.z) * dz) / lengthSquared,
      )) : 0;
      return Math.hypot(rock.x - from.x - closest * dx, rock.z - from.z - closest * dz) >= rock.r + margin;
    });
  }
  const safeFromRocks = Uint8Array.from(points, position => Number(avoidsRocks(position, position, 0.47)));
  const neighbors = points.map((position, index) => {
    const col = index % cols;
    const candidates = [
      col > 0 ? index - 1 : -1, col < cols - 1 ? index + 1 : -1, index - cols, index + cols,
    ];
    return candidates.filter(next => next >= 0 && next < count && safeFromRocks[next] &&
      avoidsRocks(position, points[next], 0.42));
  });
  for (const [index, location] of points.entries()) {
    stationCells[index] = level.stations.findIndex(station =>
      Math.hypot(station.x - location.x, station.z - location.z) < station.radius - 0.38,
    );
  }

  const offsetsIn = (meters: number) => {
    const tiles = Math.ceil(meters / cell);
    const offsets = [];
    for (let j = -tiles; j <= tiles; j++) {
      for (let i = -tiles; i <= tiles; i++) {
        const distance = Math.hypot(i, j) * cell;
        if (distance <= meters) offsets.push({ i, j, distance });
      }
    }
    return offsets.sort((a, b) => a.distance - b.distance);
  };
  const headings = armReach.map(reach => {
    const offsets = offsetsIn(reach - 0.26);
    return Array.from({ length: 16 }, (_, sector) => {
      const yaw = sector * Math.PI / 8;
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      return {
        yaw,
        offsets: offsets.filter(({ i, j, distance }) =>
          cell * (i * fx + j * fz) >= Math.max(0.65, distance * 0.67) + 0.20),
      };
    });
  });
  const footprints = bucketRadius.map(radius => offsetsIn(radius).map(offset => ({
    ...offset, weight: scoopWeight(offset.distance, radius),
  })));
  const previous = new Int32Array(count);
  const distance = new Int16Array(count);
  const queue = new Int32Array(count);
  const volumes = new Float32Array(count);

  const open = (index: number) =>
    level.zoneOf[index] === NO_ZONE || view.zones[level.zoneOf[index]].unlocked;
  const passable = (index: number) => index >= 0 && safeFromRocks[index] && level.drivable[index] &&
    open(index) && view.trash[index] <= trashClearance[view.upgrades.tracks];

  function lineClear(from: Point, to: Point) {
    if (!avoidsRocks(from, to, 0.42)) return false;
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    const samples = Math.ceil(length / (cell * 0.12));
    for (let index = 1; index <= samples; index++) {
      const margin = Math.min(0.13, index * 0.035);
      const x = from.x + (to.x - from.x) * index / samples;
      const z = from.z + (to.z - from.z) * index / samples;
      if (!passable(indexAt(x, z)) ||
        !passable(indexAt(x + margin, z)) || !passable(indexAt(x - margin, z)) ||
        !passable(indexAt(x, z + margin)) || !passable(indexAt(x, z - margin))) return false;
    }
    return true;
  }

  function targetAt(index: number, offsets: typeof headings[number][number]['offsets']) {
    const col = index % cols;
    const row = Math.floor(index / cols);
    for (const { i, j } of offsets) {
      if (col + i < 0 || col + i >= cols || row + j < 0 || row + j >= rows) continue;
      const target = index + j * cols + i;
      if (view.trash[target] > 0 && open(target)) return target;
    }
    return -1;
  }

  function yieldAt(index: number) {
    if (volumes[index] >= 0) return volumes[index];
    const col = index % cols;
    const row = Math.floor(index / cols);
    let volume = 0;
    for (const { i, j, weight } of footprints[view.upgrades.bucket]) {
      if (col + i < 0 || col + i >= cols || row + j < 0 || row + j >= rows) continue;
      const target = index + j * cols + i;
      if (open(target)) volume += view.trash[target] * weight * cell ** 2;
    }
    volumes[index] = volume;
    return volume;
  }

  /** The planner keeps more distance from rocks than the game asks for. Parked right against one, it starts again from cells the machine can drive to directly. */
  function plan(unload: boolean, workZone: number | undefined): Plan | null {
    const start = indexAt(view.vehicle.x, view.vehicle.z);
    const direct = start >= 0 && avoidsRocks(view.vehicle, points[start], 0.305);
    return (direct ? search(unload, workZone, []) : null) ?? search(unload, workZone, points.map((_, index) => index).filter(index =>
      Math.hypot(points[index].x - view.vehicle.x, points[index].z - view.vehicle.z) < 3 && passable(index) &&
      avoidsRocks(view.vehicle, points[index], 0.305)));
  }

  function search(unload: boolean, workZone: number | undefined, beside: number[]): Plan | null {
    const start = indexAt(view.vehicle.x, view.vehicle.z);
    if (start < 0) return null;
    previous.fill(-2);
    volumes.fill(-1);
    let tail = 0;
    if (!beside.length) {
      previous[start] = -1;
      distance[start] = 0;
      queue[tail++] = start;
    }
    for (const index of beside) {
      if (previous[index] !== -2) continue;
      previous[index] = -1;
      distance[index] = 2;
      queue[tail++] = index;
    }
    let best = -1;
    let bestYaw = 0;
    let score = -Infinity;
    const preferredYield = Math.min(bucketVolume[view.upgrades.bucket], view.capacity - view.cargo);
    for (let head = 0; head < tail; head++) {
      const index = queue[head];
      const depth = distance[index];
      const station = level.stations[stationCells[index]];
      if (unload && station && view.zones[station.zone].unlocked) {
        best = index;
        break;
      }
      if (!unload) {
        if (best >= 0 && depth > distance[best] + 7) break;
        for (const { yaw, offsets } of headings[view.upgrades.arm]) {
          const target = targetAt(index, offsets);
          if (target < 0 || (workZone !== undefined && level.zoneOf[target] !== workZone)) continue;
          const amount = Math.min(preferredYield, yieldAt(target));
          const rotation = Math.abs(wrap(yaw - view.vehicle.yaw));
          const rating = amount / Math.max(preferredYield, 0.01) - depth * 0.095 - rotation * 0.046;
          if (rating > score) {
            score = rating;
            best = index;
            bestYaw = yaw;
          }
        }
        if (score >= 0.93) break;
      }

      for (const next of neighbors[index]) {
        if (previous[next] !== -2 || !passable(next)) continue;
        previous[next] = index;
        distance[next] = depth + 1;
        queue[tail++] = next;
      }
    }
    if (best < 0) return null;

    const reverseRoute: Point[] = [];
    for (let index = best; index >= 0; index = previous[index]) reverseRoute.push(points[index]);
    const route = reverseRoute.reverse();
    return { route, yaw: unload ? undefined : bestYaw };
  }

  return { plan, indexAt, lineClear };
}

it('restores all five real zones, frees the spirit and rings the bell on a single keyboard playthrough', () => {
  const level = createLevel();
  const game = createGame(level, undefined, mulberry(3));
  const view = game.view;
  const { plan, indexAt, lineClear } = createPlanner(level, view);
  const reached = new Set<number>();
  const stations = new Set<number>();
  const restored: number[] = [];
  const unlocked: number[] = [];
  let dug = 0;
  let trips = 0;
  let firstPurchase = 0;
  let purchase = 0;
  let hasFinished = false;
  let lastDigTime = 0;
  let noRouteSince = -1;
  let destination: Point | undefined;

  game.on(event => {
    if (event.type === 'dig') {
      dug++;
      lastDigTime = view.time;
    }
    if (event.type === 'bump') bumps++;
    if (event.type === 'unload') {
      trips++;
      stations.add(event.station);
    }
    if (event.type === 'zoneUnlocked') unlocked.push(event.zone);
    if (event.type === 'zoneRestored') restored.push(event.zone);
    if (event.type === 'finished') hasFinished = true;
  });
  game.dispatch({ type: 'newGame' });

  let route: Plan | null = null;
  let waypointStart = 0;
  let wantsUnload = false;
  let waypointTriggeredDig = false;
  let aimFailures = 0;
  let bumps = 0;
  for (let tick = 0; tick < (50 * 60) / step && !hasFinished && view.spirit.mode === 'absent'; tick++) {
    if (view.time - lastDigTime > 120) break;
    const vehicle = view.vehicle;
    const zone = level.zoneOf[indexAt(vehicle.x, vehicle.z)];
    if (zone !== NO_ZONE && zone !== undefined) reached.add(zone);
    const next = shopping[purchase];
    if (next) {
      const cost = game.upgrades.find(upgrade => upgrade.id === next)!.costs[view.upgrades[next]];
      if (view.money >= cost && view.dig.phase === 'idle') {
        game.dispatch({ type: 'buy', id: next });
        if (purchase++ === 0) firstPurchase = trips;
      }
    }

    // Wait for the current shovel cycle or dump animation to settle.
    if (view.dig.phase !== 'idle' || view.unloading) {
      game.update(step, idle);
      continue;
    }
    if (waypointTriggeredDig) {
      route = null;
      waypointTriggeredDig = false;
    }
    const shouldUnload = view.capacity - view.cargo < 0.12;
    if (shouldUnload && !wantsUnload) {
      route = null;
      destination = undefined;
      wantsUnload = true;
    }
    if (wantsUnload && view.nearStation !== null) {
      game.update(step, { ...idle, unload: true });
      wantsUnload = false;
      route = null;
      destination = undefined;
      continue;
    }
    if (!route) {
      const workZone = view.zones.findIndex(state => state.unlocked && !state.restored);
      route = plan(wantsUnload, workZone >= 0 ? workZone : undefined) ?? plan(wantsUnload, undefined);
      waypointStart = view.time;
      if (!route && !wantsUnload && view.cargo > 0) {
        route = plan(true, undefined);
        wantsUnload = true;
      }
      if (!route) {
        if (noRouteSince < 0) noRouteSince = view.time;
        if (view.time - noRouteSince > 1) break;
        game.update(step, idle);
        continue;
      }
      noRouteSince = -1;
    }
    if (!destination) {
      while (route.route.length > 1 && lineClear(vehicle, route.route[1])) route.route.shift();
      destination = route.route.shift();
      waypointStart = view.time;
    }
    if (destination) {
      const dx = destination.x - vehicle.x;
      const dz = destination.z - vehicle.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 0.095) {
        destination = undefined;
        game.update(step, idle);
      } else if (view.time - waypointStart > 16) {
        destination = undefined;
        route = null;
      } else {
        const error = wrap(heading(dx, dz) - vehicle.yaw);
        const turn = clamp(error / (step * turnSpeed));
        const drive = Math.abs(error) < 0.012 ? Math.min(1, distance * 2.4) : 0;
        game.update(step, { ...idle, turn, drive });
      }
    } else if (route.yaw !== undefined) {
      const error = wrap(route.yaw - vehicle.yaw - vehicle.swing);
      if (Math.abs(error) > 0.025) {
        game.update(step, { ...idle, swing: clamp(error / (step * swingSpeed)) });
      } else if (view.dig.block === 'none') {
        game.update(step, { ...idle, dig: true });
        waypointTriggeredDig = true;
      } else {
        aimFailures++;
        route = null;
      }
    } else {
      route = null;
      game.update(step, idle);
    }
  }

  // The last heap: stay in front of it, back off while it throws, dig while it is tired, then ring the bell.
  const mountain = Number((view.time / 60).toFixed(2));
  const spirit = level.spirit!;
  let held = 0;
  game.on(event => { if (event.type === 'spiritLand' && event.hit) held++; });
  for (let tick = 0; tick < 300 / step && !hasFinished; tick++) {
    const { vehicle } = view;
    const goal = view.spirit.mode === 'calm' ? spirit.bell : spirit;
    const reach = goal.r + (view.spirit.mode === 'throw' ? 7 + 3 * Math.sin(view.time) : 2.4);
    const dx = goal.x - vehicle.x;
    const dz = goal.z - vehicle.z;
    const distance = Math.hypot(dx, dz);
    const error = wrap(heading(dx, dz) - vehicle.yaw);
    const rocky = level.obstacles.find(rock => Math.hypot(rock.x - vehicle.x, rock.z - vehicle.z) < rock.r + 1.5);
    const swerve = rocky && distance > reach + 1 ? 0.9 * Math.sign(wrap(heading(rocky.x - vehicle.x, rocky.z - vehicle.z) - vehicle.yaw) || 1) : 0;
    game.update(step, {
      ...idle, turn: clamp((error - swerve) * 3), swing: clamp(-vehicle.swing * 3),
      drive: Math.abs(error - swerve) < 0.8 ? clamp(distance - reach) : 0, dig: view.spirit.mode !== 'throw' && distance < goal.r + 3.4,
    });
  }

  const result = {
    mountain, spirit: { ...view.spirit, shots: 0 }, held,
    minutes: Number((view.time / 60).toFixed(2)),
    dug, trips, firstPurchase, reached: [...reached], stations: [...stations], restored,
    progress: view.zones.map(zone => Number(zone.progress.toFixed(3))), upgrades: view.upgrades,
    lastDigTime, aimFailures, bumps, vehicle: view.vehicle, cargo: view.cargo, money: view.money,
  };
  console.info('Mountain playthrough', result);
  expect(view.phase, JSON.stringify(result)).toBe('finished');
  expect(unlocked).toEqual([1, 2, 3, 4]);
  expect(restored).toEqual([0, 1, 2, 3, 4]);
  expect([...reached].sort()).toEqual([0, 1, 2, 3, 4]);
  expect([...stations].sort()).toEqual(level.stations.map(station => station.id).sort());
  expect(firstPurchase).toBeGreaterThan(0);
  expect(firstPurchase).toBeLessThanOrEqual(2);
  expect(view.totalProgress).toBe(1);
  expect(result.minutes).toBeGreaterThanOrEqual(35);
  expect(result.minutes).toBeLessThanOrEqual(45);
}, 60_000);
