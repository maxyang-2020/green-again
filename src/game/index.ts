import { NO_ZONE } from '../contracts';
import type {
  DigBlock, DriveInput, Game, GameCommand, GameEvent, GameView, HappeningKind, LevelData, StationDef,
} from '../contracts';
import type { Checkpoint, GameStorage } from '../storage';
import { createFriends } from './friends';
import { createLife } from './life';
import { createSpirit, RUNG } from './spirit';
import {
  armReach, bucketRadius, bucketVolume, cargoCapacity, climbSlowdown, currency, digSeconds,
  driveSpeed, metalRate, recyclingRate, scoopWeight, stockUpgrades, swingSpeed, trashClearance,
  turnSpeed, upgradeDefs,
} from './tuning';

const RESIDUE = 0.05;
const MIN_LOAD = 1e-5;
const UNLOAD_SECONDS = 0.45;
const SAVE_INTERVAL = 10;
const DIG = { lower: 0.32, scoop: 0.44, lift: 0.24 };

type Target = Omit<GameView['dig'], 'phase' | 't'>;
type Bounds = { i0: number; j0: number; i1: number; j1: number };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

function readCheckpoint(raw: unknown, level: LevelData): Checkpoint | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const save = raw as Partial<Checkpoint>;
  const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
  if (![save.time, save.x, save.z, save.yaw, save.swing, save.cargo, save.money].every(finite)) return null;
  if (save.time! < 0 || save.cargo! < 0 || save.money! < 0) return null;

  const upgrades = save.upgrades;
  if (!upgrades || !upgradeDefs.every(({ id, maxLevel }) =>
    Number.isInteger(upgrades[id]) && upgrades[id] >= 0 && upgrades[id] <= maxLevel,
  )) return null;
  if (save.cargo! > cargoCapacity[upgrades.bucket] + MIN_LOAD) return null;

  if (!Array.isArray(save.trash) || save.trash.length !== level.trash.length ||
    !save.trash.every((depth, cell) => finite(depth) && depth >= 0 && depth <= level.trash[cell])) return null;

  const treasureIds = new Set(level.treasures.map(treasure => treasure.id));
  if (!Array.isArray(save.treasuresFound) ||
    new Set(save.treasuresFound).size !== save.treasuresFound.length ||
    !save.treasuresFound.every(id => treasureIds.has(id))) return null;
  // Only decoration, so a bad list is dropped instead of refusing the save.
  if (save.flowers !== undefined && !(Array.isArray(save.flowers) && save.flowers.every(cell =>
    Number.isInteger(cell) && cell >= 0 && cell < level.trash.length))) save.flowers = [];
  if (save.spirit !== undefined && !(Number.isInteger(save.spirit) && save.spirit >= 0 && save.spirit <= RUNG)) save.spirit = 0;
  const { flood } = save as { flood?: Checkpoint['flood'] };
  if (flood !== undefined && !(flood && [flood.z, flood.washed, flood.money].every(Number.isFinite) && level.stream?.dams[flood.dam] &&
    flood.washed >= 0 && flood.money >= 0 && flood.z >= level.stream.dams[flood.dam].z)) return { ...save, flood: undefined } as unknown as Checkpoint;
  return save as Checkpoint;
}

type DebugGame = Game & {
  debug: { teleport(x: number, z: number, yaw?: number): void; clearZone(zone: number): void; happen(kind: HappeningKind): boolean };
};

/** `random` drives the surprises only, so tests can pass a seeded one. */
export function createGame(level: LevelData, storage?: GameStorage, random: () => number = Math.random): DebugGame {
  const cellArea = level.cell ** 2;
  const cellAt = (x: number, z: number) => {
    const i = Math.floor((x - level.originX) / level.cell);
    const j = Math.floor((z - level.originZ) / level.cell);
    return i >= 0 && i < level.cols && j >= 0 && j < level.rows ? j * level.cols + i : -1;
  };
  const cellX = (index: number) => level.originX + (index % level.cols + 0.5) * level.cell;
  const cellZ = (index: number) => level.originZ + (Math.floor(index / level.cols) + 0.5) * level.cell;

  const zoneCells = level.zones.map(() => [] as number[]);
  const initial = level.zones.map(() => 0);
  for (let index = 0; index < level.trash.length; index++) {
    const zone = level.zoneOf[index];
    if (zone === NO_ZONE) continue;
    zoneCells[zone].push(index);
    initial[zone] += level.trash[index] * cellArea;
  }
  const initialTotal = initial.reduce((total, amount) => total + amount, 0);
  const remaining = initial.slice();
  const treasures = level.treasures.map(treasure => ({
    treasure, index: cellAt(treasure.x, treasure.z),
  })).filter(entry => entry.index >= 0);

  const listeners = new Set<(event: GameEvent) => void>();
  const emit = (event: GameEvent) => listeners.forEach(listener => listener(event));
  let saved: Checkpoint | null = null;
  let storageError = false;
  try {
    saved = readCheckpoint(storage?.load(), level);
  } catch {
    storageError = true;
  }

  const view: GameView = {
    phase: 'title', time: 0,
    vehicle: { ...level.spawn, y: 0, pitch: 0, roll: 0, speed: 0, turnRate: 0, swing: 0 },
    dig: { phase: 'idle', t: 0, x: 0, z: 0, reach: 0, radius: 0, block: 'clean' },
    cargo: 0, capacity: cargoCapacity[0], money: 0, trash: level.trash.slice(),
    zones: level.zones.map(() => ({ progress: 0, unlocked: false, restored: false })),
    totalProgress: 0, upgrades: stockUpgrades(), nearStation: null, unloading: false, treasuresFound: [],
    exhibit: null, dog: { active: false, x: 0, z: 0, yaw: 0, speed: 0, mode: 'follow' }, happening: null, pickups: [], truck: null,
    dams: [], flood: null, otter: { active: false, x: 0, z: 0, yaw: 0, mode: 'swim' },
    monkey: { active: false, x: 0, z: 0, yaw: 0, mode: 'ride', t: 0 }, bees: { active: false }, flowers: [], corridors: [],
    spirit: { mode: 'absent', t: 0, x: 0, z: 0, yaw: 0, layer: 0, pieces: 0, rung: false, held: 0, shots: [] },
  };

  const vehicle = view.vehicle;
  const dig = view.dig;
  const found = new Set<number>();
  const roundBuffer = new ArrayBuffer(4);
  const roundDepth = new Float32Array(roundBuffer);
  const roundBits = new Uint32Array(roundBuffer);
  let nextSave = SAVE_INTERVAL;
  let actionTime = 0;
  let actionDuration = 0;
  let unloadTime = 0;
  let digHeld = false;
  let bumped = false;
  let cleared = false;

  function save() {
    nextSave = view.time + SAVE_INTERVAL;
    if (!storage) return;
    const { time, cargo, money } = view;
    const { x, z, yaw, swing } = vehicle;
    const checkpoint: Checkpoint = {
      time, cargo, money, x, z, yaw, swing, trash: Array.from(view.trash),
      upgrades: { ...view.upgrades }, treasuresFound: [...view.treasuresFound], flowers: [...view.flowers],
      flood: friends.running(), spirit: spirit.stage(),
    };
    try {
      storage.save(checkpoint);
      saved = checkpoint;
      storageError = false;
    } catch {
      if (!storageError) emit({ type: 'saveError' });
      storageError = true;
    }
  }

  function zoneAllows(index: number) {
    const zone = level.zoneOf[index];
    return zone === NO_ZONE || view.zones[zone].unlocked;
  }

  function stationAt(x: number, z: number, anywhere = false): StationDef | undefined {
    let nearest: StationDef | undefined;
    let distance = Infinity;
    for (const station of level.stations) {
      if (!view.zones[station.zone]?.unlocked) continue;
      const delta = Math.hypot(x - station.x, z - station.z);
      if (delta < distance && (anywhere || delta <= station.radius)) {
        nearest = station;
        distance = delta;
      }
    }
    return nearest;
  }

  function revealTreasure(index: number, events: GameEvent[]) {
    for (const { treasure, index: buried } of treasures) {
      if (buried !== index || view.trash[index] >= 0.15 || found.has(treasure.id)) continue;
      found.add(treasure.id);
      view.treasuresFound.push(treasure.id);
      view.money = currency(view.money + treasure.value);
      events.push({ type: 'treasure', treasure });
    }
  }

  function refreshProgress(events?: GameEvent[]) {
    for (const [zone, definition] of level.zones.entries()) {
      const state = view.zones[zone];
      const previous = view.zones[zone - 1];
      const unlocked = !previous ||
        (previous.unlocked && previous.progress >= level.zones[zone - 1].unlockAt);
      if (unlocked && !state.unlocked) {
        state.unlocked = true;
        if (zone !== 0) events?.push({ type: 'zoneUnlocked', zone });
      }
      state.progress = initial[zone] === 0 ? 1 : clamp(1 - remaining[zone] / initial[zone], 0, 1);
      if (!state.unlocked || state.restored || state.progress < definition.restoredAt) continue;
      state.restored = true;
      state.progress = 1;
      remaining[zone] = 0;
      for (const index of zoneCells[zone]) view.trash[index] = 0;
      if (events) {
        for (const entry of treasures) {
          if (level.zoneOf[entry.index] === zone) revealTreasure(entry.index, events);
        }
        events.push({ type: 'zoneRestored', zone });
      }
    }
    view.totalProgress = initialTotal ? clamp(
      1 - remaining.reduce((total, amount) => total + amount, 0) / initialTotal, 0, 1,
    ) : 1;
    if (!cleared && view.zones.every(zone => zone.restored)) {
      cleared = true;
      if (events && !spirit.begin(events)) {
        view.phase = 'finished';
        events.push({ type: 'finished' });
      }
    }
  }

  function canDrive(x: number, z: number) {
    const index = cellAt(x, z);
    return index >= 0 && level.drivable[index] !== 0 && zoneAllows(index) &&
      view.trash[index] <= trashClearance[view.upgrades.tracks] && !spirit.blocks(x, z) &&
      !level.obstacles.some(obstacle => Math.hypot(x - obstacle.x, z - obstacle.z) < obstacle.r + 0.3);
  }

  function ground(x: number, z: number) {
    return level.heightAt(x, z) + Math.min(0.35, (view.trash[cellAt(x, z)] ?? 0) * 0.3);
  }

  function groundPose(blend: number) {
    const fx = -Math.sin(vehicle.yaw);
    const fz = -Math.cos(vehicle.yaw);
    const { x, z } = vehicle;
    const height = ground(x, z);
    const pitch = Math.atan2(ground(x + fx, z + fz) - ground(x - fx, z - fz), 2);
    const roll = Math.atan2(ground(x - fz, z + fx) - ground(x + fz, z - fx), 2);
    vehicle.y = height;
    vehicle.pitch += (pitch - vehicle.pitch) * blend;
    vehicle.roll += (roll - vehicle.roll) * blend;
    view.nearStation = stationAt(x, z)?.id ?? null;
  }

  function move(dt: number, input: DriveInput) {
    vehicle.turnRate = clamp(input.turn, -1, 1) * turnSpeed;
    vehicle.yaw = wrap(vehicle.yaw + vehicle.turnRate * dt);
    vehicle.swing = wrap(vehicle.swing + clamp(input.swing, -1, 1) * swingSpeed * dt);
    const fx = -Math.sin(vehicle.yaw);
    const fz = -Math.cos(vehicle.yaw);
    const { x, z } = vehicle;
    const direction = Math.sign(input.drive);
    const rise = ground(x + fx * direction, z + fz * direction) - ground(x, z);
    const slopeFactor = 1 / (1 + Math.max(0, rise) * climbSlowdown[view.upgrades.tracks]);
    const targetSpeed = clamp(input.drive, -1, 1) * driveSpeed[view.upgrades.engine] * slopeFactor *
      (direction < 0 ? 0.65 : 1);
    const speed = vehicle.speed + (targetSpeed - vehicle.speed) * (1 - Math.exp(-9 * dt));
    const dx = fx * speed * dt;
    const dz = fz * speed * dt;
    let hit = false;
    if (Math.hypot(dx, dz) > 0.00001) {
      if (canDrive(x + dx, z + dz)) {
        vehicle.x += dx;
        vehicle.z += dz;
      } else {
        hit = true;
        if (dx && canDrive(x + dx, z)) vehicle.x += dx;
        if (dz && canDrive(vehicle.x, z + dz)) vehicle.z += dz;
      }
    }
    const moved = (vehicle.x - x) * fx + (vehicle.z - z) * fz;
    vehicle.speed = hit ? moved / dt : speed;
    if (hit && !bumped && input.drive) emit({ type: 'bump' });
    bumped = hit;
  }

  /** Removes about `amount` from one cell and returns what was really removed. Leftover crumbs come along if `limit` has room for them. */
  function take(index: number, amount: number, events: GameEvent[], limit = Infinity): number {
    const volume = view.trash[index] * cellArea;
    let depth = Math.max(0, (volume - amount) / cellArea);
    if (depth < RESIDUE) depth = volume <= Math.min(limit, amount + RESIDUE * cellArea) ? 0 : RESIDUE;
    roundDepth[0] = depth;
    if (roundDepth[0] < depth) roundBits[0]++;
    depth = roundDepth[0];
    const delta = (view.trash[index] - depth) * cellArea;
    if (delta <= 0) return 0;
    view.trash[index] = depth;
    const zone = level.zoneOf[index];
    if (zone !== NO_ZONE) remaining[zone] -= delta;
    revealTreasure(index, events);
    return delta;
  }

  const life = createLife({ level, view, emit, canDrive, cellAt, cellX, cellZ, random, quiet: () => spirit.busy() });
  const spirit = createSpirit({ level, view, emit, random, save });
  const friends = createFriends({
    level, view, emit, cellAt, cellX, cellZ, random, zoneAllows, take, save,
    settle(events) {
      refreshProgress(events);
      events.forEach(emit);
    },
  });

  function boundsAt(x: number, z: number, radius: number): Bounds {
    return {
      i0: Math.max(0, Math.floor((x - radius - level.originX) / level.cell)),
      j0: Math.max(0, Math.floor((z - radius - level.originZ) / level.cell)),
      i1: Math.min(level.cols - 1, Math.floor((x + radius - level.originX) / level.cell)),
      j1: Math.min(level.rows - 1, Math.floor((z + radius - level.originZ) / level.cell)),
    };
  }

  function selectTarget(): Target {
    const { x, z, yaw, swing } = vehicle;
    const fx = -Math.sin(yaw + swing);
    const fz = -Math.cos(yaw + swing);
    const reach = armReach[view.upgrades.arm];
    const radius = bucketRadius[view.upgrades.bucket];
    const special = spirit.target(fx, fz, reach);
    if (special) return special;
    const full = view.capacity - view.cargo < MIN_LOAD;
    const fallback: Target = { x: x + fx * reach, z: z + fz * reach, reach, radius, block: 'clean' };
    const { i0, i1, j0, j1 } = boundsAt(x, z, reach);
    let openDistance = Infinity;
    let lockedDistance = Infinity;
    let open: Target | undefined;
    let locked: Target | undefined;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const index = j * level.cols + i;
        if (view.trash[index] <= 0) continue;
        const cx = cellX(index);
        const cz = cellZ(index);
        const dx = cx - x;
        const dz = cz - z;
        const distance = Math.hypot(dx, dz);
        const forward = dx * fx + dz * fz;
        if (distance > reach || forward < Math.max(0.65, distance * 0.67)) continue;

        if (zoneAllows(index)) {
          if (distance >= openDistance) continue;
          openDistance = distance;
          open = { x: cx, z: cz, reach: distance, radius, block: 'none' };
        } else if (distance < lockedDistance) {
          lockedDistance = distance;
          locked = { x: cx, z: cz, reach: distance, radius, block: 'locked' };
        }
      }
    }
    const target = open ?? locked ?? fallback;
    if (full) target.block = 'full';
    return target;
  }

  function scoop() {
    if (spirit.scoop(dig.x, dig.z)) return;
    const events: GameEvent[] = [];
    const bounds = boundsAt(dig.x, dig.z, dig.radius);
    const cells: { index: number; volume: number; weighted: number }[] = [];
    let weightedVolume = 0;
    for (let j = bounds.j0; j <= bounds.j1; j++) {
      for (let i = bounds.i0; i <= bounds.i1; i++) {
        const index = j * level.cols + i;
        if (!view.trash[index] || !zoneAllows(index)) continue;
        const distance = Math.hypot(dig.x - cellX(index), dig.z - cellZ(index));
        if (distance >= dig.radius) continue;
        const volume = view.trash[index] * cellArea;
        const weight = scoopWeight(distance, dig.radius);
        const weighted = volume * weight;
        cells.push({ index, volume, weighted });
        weightedVolume += weighted;
      }
    }

    const free = view.capacity - view.cargo;
    const budget = Math.min(bucketVolume[view.upgrades.bucket], free, weightedVolume);
    let removed = 0;
    for (const { index, volume, weighted } of cells) {
      const amount = Math.min(budget * weighted / weightedVolume, free - removed);
      let depth = Math.max(0, (volume - amount) / cellArea);
      if (depth < RESIDUE) depth = volume <= free - removed ? 0 : RESIDUE;

      // Round towards remaining trash so Float32 arithmetic cannot overfill the hopper.
      roundDepth[0] = depth;
      if (roundDepth[0] < depth) roundBits[0]++;
      depth = Math.min(view.trash[index], roundDepth[0]);
      const delta = (view.trash[index] - depth) * cellArea;
      if (delta <= 0) continue;
      view.trash[index] = depth;
      removed += delta;
      const zone = level.zoneOf[index];
      if (zone !== NO_ZONE) remaining[zone] -= delta;
      revealTreasure(index, events);
    }
    if (!removed) {
      emit({ type: 'digFail', reason: free < RESIDUE * cellArea ? 'full' : 'clean' });
      return;
    }
    view.cargo += removed;
    events.unshift({ type: 'dig', x: dig.x, z: dig.z, amount: removed, ...bounds });
    const bonus = currency(removed * metalRate[view.upgrades.magnet]);
    if (bonus) {
      view.money = currency(view.money + bonus);
      events.push({ type: 'magnet', x: dig.x, z: dig.z, money: bonus });
    }
    friends.touch();
    refreshProgress(events);
    save();
    events.forEach(emit);
  }

  function animateDig(dt: number, wantsDig: boolean) {
    if (dig.phase === 'idle') {
      Object.assign(dig, selectTarget());
      if (!wantsDig || view.unloading) return;
      if (dig.block !== 'none') {
        if (!digHeld) emit({ type: 'digFail', reason: dig.block });
        return;
      }
      actionTime = 0;
      actionDuration = digSeconds[view.upgrades.arm];
      dig.phase = 'lower';
      dig.t = 0;
    }

    const before = actionTime / actionDuration;
    actionTime += dt;
    const progress = actionTime / actionDuration;
    const scoopMoment = DIG.lower + DIG.scoop / 2;
    if (progress < DIG.lower) {
      dig.phase = 'lower';
      dig.t = progress / DIG.lower;
    } else if (progress < DIG.lower + DIG.scoop) {
      dig.phase = 'scoop';
      dig.t = (progress - DIG.lower) / DIG.scoop;
    } else if (progress < 1) {
      dig.phase = 'lift';
      dig.t = (progress - DIG.lower - DIG.scoop) / DIG.lift;
    } else {
      dig.phase = 'idle';
      dig.t = 0;
      Object.assign(dig, selectTarget());
    }
    if (before < scoopMoment && progress >= scoopMoment) scoop();
  }

  function halt() {
    dig.phase = 'idle';
    dig.t = 0;
    digHeld = false;
    bumped = false;
    unloadTime = 0;
    view.unloading = false;
    vehicle.speed = 0;
    vehicle.turnRate = 0;
  }

  function place(x: number, z: number, yaw: number, swing = 0) {
    halt();
    Object.assign(vehicle, { x, z, yaw: wrap(yaw), swing: wrap(swing) });
    groundPose(1);
    Object.assign(dig, selectTarget());
  }

  function reset(checkpoint: Checkpoint | null, phase: GameView['phase']) {
    view.trash.set(checkpoint?.trash ?? level.trash);
    view.phase = phase;
    view.time = checkpoint?.time ?? 0;
    view.cargo = checkpoint?.cargo ?? 0;
    view.money = checkpoint?.money ?? 0;
    Object.assign(view.upgrades, stockUpgrades(), checkpoint?.upgrades);
    view.capacity = cargoCapacity[view.upgrades.bucket];
    found.clear();
    for (const id of checkpoint?.treasuresFound ?? []) found.add(id);
    view.treasuresFound = [...found];
    cleared = false;
    for (const [zone, indices] of zoneCells.entries()) {
      Object.assign(view.zones[zone], { progress: 0, unlocked: false, restored: false });
      remaining[zone] = indices.reduce((volume, index) => volume + view.trash[index] * cellArea, 0);
    }
    refreshProgress();
    spirit.reset(checkpoint?.spirit ?? 0, cleared);
    nextSave = view.time + SAVE_INTERVAL;
    const position = checkpoint && canDrive(checkpoint.x, checkpoint.z) ? checkpoint : level.spawn;
    place(position.x, position.z, position.yaw, checkpoint?.swing);
    view.flowers = [...checkpoint?.flowers ?? []];
    life.reset();
    friends.reset(checkpoint?.flood);
    emit({ type: 'reset' });
  }

  function tick(dt: number, input: DriveInput) {
    view.time += dt;
    unloadTime = Math.max(0, unloadTime - dt);
    view.unloading = unloadTime > 0;
    if (dig.phase === 'idle' && !view.unloading && !view.spirit.held) {
      move(dt, input);
    } else {
      vehicle.speed = 0;
      vehicle.turnRate = 0;
    }
    groundPose(1 - Math.exp(-10 * dt));
    if (input.unload && !view.unloading && dig.phase === 'idle' &&
      view.cargo >= MIN_LOAD && view.nearStation !== null) {
      const amount = view.cargo;
      const money = currency(amount * recyclingRate);
      view.cargo = 0;
      view.money = currency(view.money + money);
      view.unloading = true;
      unloadTime = UNLOAD_SECONDS;
      vehicle.speed = 0;
      vehicle.turnRate = 0;
      save();
      emit({ type: 'unload', station: view.nearStation, amount, money });
    }
    life.update(dt);
    animateDig(dt, input.dig);
    friends.update(dt);
    spirit.update(dt);
    digHeld = input.dig;
    if (view.time >= nextSave) save();
  }

  reset(null, 'title');

  function dispatch(command: GameCommand) {
    switch (command.type) {
      case 'newGame':
        reset(null, 'playing');
        save();
        break;
      case 'continue':
        if (view.phase === 'title' && saved) reset(saved, 'playing');
        break;
      case 'pause':
        if (view.phase === 'playing') {
          view.phase = 'paused';
          save();
        }
        break;
      case 'resume':
        if (view.phase === 'paused' || view.phase === 'finished') view.phase = 'playing';
        break;
      case 'toTitle':
        if (view.phase !== 'title') {
          save();
          reset(null, 'title');
        }
        break;
      case 'buy': {
        if (view.phase === 'title') return;
        const { id } = command;
        const current = view.upgrades[id];
        const cost = upgradeDefs.find(upgrade => upgrade.id === id)?.costs[current];
        if (cost === undefined || view.money < cost) return;
        view.money = currency(view.money - cost);
        view.upgrades[id]++;
        view.capacity = cargoCapacity[view.upgrades.bucket];
        if (dig.phase === 'idle') Object.assign(dig, selectTarget());
        save();
        emit({ type: 'upgrade', id, level: view.upgrades[id] });
        break;
      }
      case 'recover': {
        if (view.phase === 'title') return;
        const station = stationAt(vehicle.x, vehicle.z, true) ?? level.spawn;
        place(station.x, station.z, level.spawn.yaw);
        save();
        break;
      }
    }
  }

  return {
    view,
    upgrades: upgradeDefs,
    get hasSave() { return saved !== null; },
    dispatch,
    on(listener) {
      listeners.add(listener);
      if (storageError) listener({ type: 'saveError' });
      return () => listeners.delete(listener);
    },
    update(dt, input) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      let remainingTime = Math.min(dt, 0.25);
      while (remainingTime > 0 && view.phase === 'playing') {
        const step = Math.min(remainingTime, 1 / 60, level.cell / (2 * driveSpeed.at(-1)!));
        tick(step, input);
        remainingTime -= step;
      }
    },
    debug: {
      happen: life.start,
      teleport(x: number, z: number, yaw = vehicle.yaw) {
        if ([x, z, yaw].every(Number.isFinite) && cellAt(x, z) !== -1) place(x, z, yaw);
      },
      clearZone(zone: number) {
        if (!view.zones[zone] || view.zones[zone].restored) return;
        for (const index of zoneCells[zone]) view.trash[index] = 0;
        remaining[zone] = 0;
        friends.touch();
        const events: GameEvent[] = [];
        refreshProgress(events);
        if (!view.zones[zone].restored) events.push({ type: 'reset' });
        Object.assign(dig, selectTarget());
        events.forEach(emit);
      },
    },
  };
}
