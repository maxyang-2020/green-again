import { NO_ZONE } from '../contracts';
import type { GameEvent, GameView, LevelData } from '../contracts';
import type { Checkpoint } from '../storage';
import { bucketVolume, currency, driveSpeed, recyclingRate } from './tuning';

/** Otter and dams, monkey, bees, and the paths animals walk. Only the flowers and a running wave are saved; the rest follows from the trash that is left. */

const JOIN_DELAY = 6;
/** Zone that brings each friend. */
const HOME = { otter: 1, monkey: 2, bees: 3 } as const;
const DAM = { halfX: 2.8, halfZ: 1.6, gives: 0.35 };
const FLOOD = { speed: 11, reach: 2.6, rate: 2 };
const MONKEY = { rest: 4.5, share: 0.22, near: 4.5, far: 9, speed: 9, shinyEvery: 6, shiny: 0.12 };
const BEES = { cellsPerJar: 45, jar: 0.12, max: 4500 };
const CORRIDOR = { clear: 0.12, bonus: 0.8 };

interface Parts {
  level: LevelData;
  view: GameView;
  emit(event: GameEvent): void;
  cellAt(x: number, z: number): number;
  cellX(index: number): number;
  cellZ(index: number): number;
  random(): number;
  zoneAllows(index: number): boolean;
  take(index: number, amount: number, events: GameEvent[], limit?: number): number;
  /** Updates progress, then sends the events. */
  settle(events: GameEvent[]): void;
  save(): void;
}

export function createFriends({ level, view, emit, cellAt, cellX, cellZ, random, zoneAllows, take, settle, save }: Parts) {
  const { vehicle, otter, monkey, bees } = view;
  const { stream } = level;
  const joinIn = { otter: JOIN_DELAY, monkey: JOIN_DELAY, bees: JOIN_DELAY };
  const loadValue = () => view.capacity * recyclingRate;
  const toCar = (x: number, z: number) => Math.hypot(x - vehicle.x, z - vehicle.z);
  const pay = (share: number) => {
    const money = Math.max(2, Math.round(loadValue() * share));
    view.money = currency(view.money + money);
    return money;
  };

  let dirty = true;
  let squeakIn = 0;
  let washed = 0;
  let washedMoney = 0;
  let washRow = 0;
  let target = -1;
  let throws = 0;
  let bloom = new Set<number>();

  // Dams are ordinary trash that happens to lie across the stream.
  const damCells = (stream?.dams ?? []).map(dam => {
    const cells: number[] = [];
    for (let index = 0; index < level.trash.length; index++) {
      const z = cellZ(index);
      if (Math.abs(z - dam.z) < DAM.halfZ && Math.abs(cellX(index) - stream!.xAt(z)) < DAM.halfX && level.trash[index] > 0) cells.push(index);
    }
    return { cells, full: cells.reduce((sum, index) => sum + level.trash[index], 0) };
  });

  function checkDams(silent: boolean) {
    for (const [id, dam] of view.dams.entries()) {
      if (dam.open) continue;
      const { cells, full } = damCells[id];
      const left = full ? cells.reduce((sum, index) => sum + view.trash[index], 0) / full : 0;
      dam.strength = Math.max(0, (left - DAM.gives) / (1 - DAM.gives));
      if (dam.strength > 0) continue;
      dam.open = true;
      // A wave that is already running takes lower dams with it.
      if (silent || view.flood) continue;
      view.flood = { dam: id, x: dam.x, z: dam.z, t: 0 };
      washed = washedMoney = 0;
      washRow = Math.floor((dam.z - level.originZ) / level.cell);
      save();
      emit({ type: 'damBroken', dam: id, x: dam.x, z: dam.z });
    }
  }

  function updateFlood(dt: number) {
    const flood = view.flood;
    if (!flood || !stream) return;
    flood.t += dt;
    flood.z += FLOOD.speed * dt;
    flood.x = stream.xAt(flood.z);
    const events: GameEvent[] = [];
    const last = Math.min(level.rows - 1, Math.floor((flood.z - level.originZ) / level.cell));
    const before = washed;
    for (; washRow <= last; washRow++) {
      const z = level.originZ + (washRow + 0.5) * level.cell;
      const reach = stream.halfAt(z) + FLOOD.reach;
      for (let column = 0; column < level.cols; column++) {
        const index = washRow * level.cols + column;
        if (!view.trash[index] || Math.abs(cellX(index) - stream.xAt(z)) > reach || !zoneAllows(index)) continue;
        washed += take(index, Infinity, events);
      }
    }
    if (washed > before) {
      dirty = true;
      // Paid as it goes, so money and garbage always match in a save.
      const money = currency((washed - before) * FLOOD.rate);
      washedMoney = currency(washedMoney + money);
      view.money = currency(view.money + money);
      settle(events);
    }
    if (flood.z < stream.bottom) return;
    view.flood = null;
    save();
    emit({ type: 'floodEnd', volume: washed, money: washedMoney });
  }

  function joins(who: keyof typeof HOME, dt: number): boolean {
    if (view[who].active) return true;
    if (!view.zones[HOME[who]]?.restored || (joinIn[who] -= dt) > 0) return false;
    view[who].active = true;
    placeFriends();
    emit({ type: 'friendJoined', who });
    return true;
  }

  function updateOtter(dt: number) {
    if (!stream) return;
    if (view.flood) {
      otter.mode = 'surf';
      otter.x = view.flood.x;
      otter.z = view.flood.z - 1.6;
      otter.yaw = Math.PI;
      return;
    }
    const dam = view.dams.find((item, id) => !item.open && view.zones[stream.dams[id].zone]?.unlocked);
    const goal = dam ? dam.z + 1.4 : Math.max(stream.top + 4, Math.min(stream.bottom - 6, vehicle.z - 3));
    const dz = goal - otter.z;
    const arrived = Math.abs(dz) < 0.6;
    otter.mode = dam && arrived ? 'call' : 'swim';
    if (!arrived) {
      // Catches up quickly when it is far away and nobody is looking.
      const speed = Math.abs(dz) > 40 ? 30 : 4.5;
      const next = otter.z + Math.sign(dz) * Math.min(Math.abs(dz), speed * dt);
      const x = stream.xAt(next) + Math.sin(view.time * 1.3) * 0.5;
      otter.yaw = Math.atan2(otter.x - x, otter.z - next);
      otter.x = x;
      otter.z = next;
    } else if (dam) {
      // Up on the bank across from the machine, so it never sits where the arm works.
      const side = otter.x === stream.xAt(otter.z) ? Math.sign(otter.x - vehicle.x) || 1 : Math.sign(otter.x - stream.xAt(otter.z));
      const bank = stream.xAt(otter.z) + side * (stream.halfAt(otter.z) + 1.6);
      otter.x += Math.sign(bank - otter.x) * Math.min(Math.abs(bank - otter.x), dt * 3);
      otter.yaw = Math.atan2(otter.x - vehicle.x, otter.z - vehicle.z);
      squeakIn -= dt;
      if (squeakIn <= 0 && toCar(otter.x, otter.z) < 45) {
        squeakIn = 4.5;
        emit({ type: 'squeak', x: otter.x, z: otter.z });
      }
    }
  }

  /** Close, thin garbage first: exactly the crumbs a big bucket leaves behind. */
  function spotGarbage(): number {
    let best = -1;
    let score = Infinity;
    for (let tries = 0; tries < 60; tries++) {
      const angle = random() * Math.PI * 2;
      const distance = MONKEY.near + random() * (MONKEY.far - MONKEY.near);
      const index = cellAt(vehicle.x + Math.cos(angle) * distance, vehicle.z + Math.sin(angle) * distance);
      if (index < 0 || view.trash[index] <= 0 || !zoneAllows(index) || level.zoneOf[index] === NO_ZONE) continue;
      const rating = distance + view.trash[index] * 4;
      if (rating < score) { score = rating; best = index; }
    }
    return best;
  }

  function runTo(dt: number, x: number, z: number, speed: number): number {
    const dx = x - monkey.x;
    const dz = z - monkey.z;
    const distance = Math.hypot(dx, dz);
    if (distance > 0.01) {
      const travel = Math.min(distance, speed * dt);
      monkey.x += dx / distance * travel;
      monkey.z += dz / distance * travel;
      monkey.yaw = Math.atan2(-dx, -dz);
    }
    return distance;
  }

  function setMonkey(mode: GameView['monkey']['mode']) {
    monkey.mode = mode;
    monkey.t = 0;
  }

  function updateMonkey(dt: number) {
    monkey.t += dt;
    switch (monkey.mode) {
      case 'ride':
        monkey.x = vehicle.x;
        monkey.z = vehicle.z;
        monkey.yaw = vehicle.yaw + vehicle.swing;
        if (monkey.t < MONKEY.rest || view.cargo > view.capacity * 0.95 || view.unloading || view.exhibit !== null) return;
        target = spotGarbage();
        setMonkey(target >= 0 ? 'run' : 'ride');
        return;
      case 'run':
        if (runTo(dt, cellX(target), cellZ(target), MONKEY.speed) < 0.4) setMonkey('throw');
        else if (monkey.t > 4) setMonkey('back');
        return;
      case 'throw': {
        monkey.yaw = Math.atan2(monkey.x - vehicle.x, monkey.z - vehicle.z);
        if (monkey.t < 0.55) return;
        const free = view.capacity - view.cargo;
        let wanted = Math.min(bucketVolume[view.upgrades.bucket] * MONKEY.share, free);
        let amount = 0;
        const events: GameEvent[] = [];
        // Stays clear of the hopper's brim, because the last crumbs of a cell always come along.
        if (free > 1) for (const step of [0, 1, -1, level.cols, -level.cols]) {
          const index = target + step;
          if (wanted <= 0 || !(view.trash[index] > 0) || !zoneAllows(index)) continue;
          const got = take(index, wanted, events, free - amount);
          amount += got;
          wanted -= got;
        }
        if (amount > 0) {
          view.cargo = Math.min(view.capacity, view.cargo + amount);
          const money = ++throws % MONKEY.shinyEvery ? 0 : pay(MONKEY.shiny);
          emit({ type: 'throw', x: monkey.x, z: monkey.z, amount, money });
          dirty = true;
          settle(events);
        }
        setMonkey('back');
        return;
      }
      case 'back':
        if (runTo(dt, vehicle.x, vehicle.z, MONKEY.speed + driveSpeed[view.upgrades.engine] * 0.6) < 1.7) setMonkey('ride');
    }
  }

  function updateBees() {
    if (Math.abs(vehicle.speed) < 0.3 || bloom.size >= BEES.max) return;
    for (const side of [-1.1, 0, 1.1]) {
      const x = vehicle.x + Math.cos(vehicle.yaw) * side;
      const z = vehicle.z - Math.sin(vehicle.yaw) * side;
      const index = cellAt(x, z);
      if (index < 0 || bloom.has(index) || view.trash[index] > 0 || level.zoneOf[index] === NO_ZONE || !zoneAllows(index)) continue;
      if (stream && z > stream.top && Math.abs(x - stream.xAt(z)) < stream.halfAt(z) * 1.6) continue;
      if (level.stations.some(station => Math.hypot(x - station.x, z - station.z) < station.radius)) continue;
      if (level.museum && z > level.museum.z0 - 1) continue;
      bloom.add(index);
      view.flowers.push(index);
      if (bloom.size % BEES.cellsPerJar) continue;
      emit({ type: 'honey', x: vehicle.x, z: vehicle.z, money: pay(BEES.jar) });
    }
  }

  const corridors = (level.corridors ?? []).map(definition => {
    const start = cellAt(definition.a.x, definition.a.z);
    const end = cellAt(definition.b.x, definition.b.z);
    const wade = (index: number) => {
      if (!stream) return 0;
      const z = cellZ(index);
      // Shallow water is fine, the pond is not.
      return stream.halfAt(z) > 2.6 && Math.abs(cellX(index) - stream.xAt(z)) < stream.halfAt(z) + 0.5 ? 3 : 0;
    };
    const open = new Uint8Array(level.trash.length);
    const extra = new Float32Array(level.trash.length);
    for (let index = 0; index < level.trash.length; index++) {
      if (level.zoneOf[index] !== definition.zone) continue;
      const x = cellX(index);
      const z = cellZ(index);
      open[index] = Number(!level.obstacles.some(rock => Math.hypot(rock.x - x, rock.z - z) < rock.r + 0.5));
      extra[index] = wade(index);
    }
    return { start, end, open, extra, full: 0 };
  });
  const buried = (depth: number) => depth <= CORRIDOR.clear ? 0 : 0.4 + depth;

  /** Cheapest route across a zone, where digging costs and walking is nearly free. */
  function findPath(id: number): number[] {
    const { start, end, open, extra } = corridors[id];
    // Doubles on purpose: rounding to 32 bits would make settled cells look improvable again.
    const cost = new Float64Array(level.trash.length).fill(Infinity);
    const from = new Int32Array(level.trash.length).fill(-1);
    const heap: [number, number][] = [[0, start]];
    cost[start] = 0;
    while (heap.length) {
      const [value, cell] = heap[0];
      const tail = heap.pop()!;
      if (heap.length) {
        let hole = 0;
        for (;;) {
          let child = hole * 2 + 1;
          if (child >= heap.length) break;
          if (child + 1 < heap.length && heap[child + 1][0] < heap[child][0]) child++;
          if (heap[child][0] >= tail[0]) break;
          heap[hole] = heap[child];
          hole = child;
        }
        heap[hole] = tail;
      }
      if (cell === end) break;
      if (value > cost[cell]) continue;
      const column = cell % level.cols;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if ((!di && !dj) || column + di < 0 || column + di >= level.cols) continue;
        const next = cell + dj * level.cols + di;
        if (!open[next]) continue;
        // No squeezing between two corners.
        if (di && dj && (!open[cell + di] || !open[cell + dj * level.cols])) continue;
        const total = value + Math.hypot(di, dj) * (0.06 + extra[next] * 0.06 + buried(view.trash[next]));
        if (total >= cost[next]) continue;
        cost[next] = total;
        from[next] = cell;
        let hole = heap.push([total, next]) - 1;
        while (hole > 0) {
          const parent = (hole - 1) >> 1;
          if (heap[parent][0] <= total) break;
          [heap[hole], heap[parent]] = [heap[parent], heap[hole]];
          hole = parent;
        }
      }
    }
    if (from[end] < 0) return [];
    const path = [end];
    while (path[0] !== start) path.unshift(from[path[0]]);
    return path;
  }

  function checkCorridors(silent: boolean) {
    for (const [id, corridor] of view.corridors.entries()) {
      if (corridor.open || !view.zones[corridor.zone]?.unlocked) continue;
      const path = findPath(id);
      if (!path.length) continue;
      corridor.path = path.map(index => ({ x: cellX(index), z: cellZ(index), clear: buried(view.trash[index]) === 0 }));
      const left = path.reduce((sum, index) => sum + buried(view.trash[index]), 0);
      corridor.progress = Math.max(corridor.progress, 1 - left / corridors[id].full);
      if (left > 0) continue;
      corridor.open = true;
      corridor.progress = 1;
      if (silent) continue;
      const money = view.zones[corridor.zone].restored ? 0 : pay(CORRIDOR.bonus);
      save();
      emit({ type: 'corridorOpen', zone: corridor.zone, money, path: corridor.path });
    }
  }

  function placeFriends() {
    if (stream && !view.flood) {
      otter.z = Math.max(stream.top + 4, Math.min(stream.bottom - 6, vehicle.z - 2));
      otter.x = stream.xAt(otter.z);
    }
    if (monkey.mode === 'ride') {
      monkey.x = vehicle.x;
      monkey.z = vehicle.z;
    }
  }

  return {
    /** Call after trash was removed anywhere. */
    touch() { dirty = true; },
    /** The wave in progress, for the save. */
    running() {
      const { flood } = view;
      return flood ? { dam: flood.dam, z: flood.z, washed, money: washedMoney } : undefined;
    },
    reset(wave?: Checkpoint['flood']) {
      view.flood = null;
      for (const who of ['otter', 'monkey', 'bees'] as const) {
        joinIn[who] = JOIN_DELAY;
        view[who].active = Boolean(view.zones[HOME[who]]?.restored);
      }
      otter.mode = 'swim';
      setMonkey('ride');
      placeFriends();
      bloom = new Set(view.flowers);
      view.flowers = [...bloom];
      throws = 0;
      view.dams = (stream?.dams ?? []).map(dam => ({ id: dam.id, x: stream!.xAt(dam.z), z: dam.z, strength: 1, open: false }));
      checkDams(true);
      if (wave && stream) {
        view.flood = { dam: wave.dam, x: stream.xAt(wave.z), z: wave.z, t: 0 };
        washed = wave.washed;
        washedMoney = wave.money;
        washRow = Math.floor((wave.z - level.originZ) / level.cell);
      }
      view.corridors = (level.corridors ?? []).map(({ zone }) => ({ zone, open: false, progress: 0, path: [] }));
      for (const [id] of view.corridors.entries()) {
        // The full price is that of the untouched mountain, so progress survives a reload.
        const live = view.trash.slice();
        view.trash.set(level.trash);
        corridors[id].full = Math.max(0.01, findPath(id).reduce((sum, index) => sum + buried(level.trash[index]), 0));
        view.trash.set(live);
      }
      checkCorridors(true);
      dirty = false;
    },
    update(dt: number) {
      if (joins('otter', dt)) updateOtter(dt);
      if (joins('monkey', dt)) updateMonkey(dt);
      if (joins('bees', dt)) updateBees();
      updateFlood(dt);
      if (!dirty) return;
      dirty = false;
      checkDams(false);
      checkCorridors(false);
    },
  };
}
