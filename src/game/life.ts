import { NO_ZONE } from '../contracts';
import type { GameEvent, GameView, HappeningKind, LevelData, Pickup, TreasureDef } from '../contracts';
import { currency, recyclingRate } from './tuning';

/** Everything that happens by itself: the dog, garbage rain and the golden truck. Nothing here is saved. */

/** Seconds the dog may sit beside a find before random events start again. */
const POINT_PATIENCE = 40;
const JOIN_DELAY = 6;
const SCENT_RANGE = 75;
const FIRST_HAPPENING = 100;
const RAIN = { drops: 24, every: 0.6, fall: 1.4, life: 13.5, value: 0.022, spread: 11 };
const TRUCK = { speed: 5.2, bags: 14, fall: 0.8, life: 15, value: 0.06, spread: 7 };
const PERFECT = 0.3;
const COMBO_SECONDS = 5;

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

interface Parts {
  level: LevelData;
  view: GameView;
  emit(event: GameEvent): void;
  canDrive(x: number, z: number): boolean;
  cellAt(x: number, z: number): number;
  cellX(index: number): number;
  cellZ(index: number): number;
  random(): number;
  /** True while nothing else should happen. */
  quiet(): boolean;
}

export function createLife({ level, view, emit, canDrive, cellAt, cellX, cellZ, random, quiet }: Parts) {
  const { dog, vehicle } = view;
  let joinIn = JOIN_DELAY;
  let scent: TreasureDef | undefined;
  let cooldown = 0;
  let modeTime = 0;
  let barkIn = 0;
  let running = false;

  let nextHappening = FIRST_HAPPENING;
  let lastKind: HappeningKind | undefined;
  let dropIn = 0;
  let dropsLeft = 0;
  let earned = 0;
  let combo = 0;
  let comboLeft = 0;
  let nextId = 0;
  let route = { from: 0, to: 0, z: 0 };

  const loadValue = () => view.capacity * recyclingRate;
  const toCar = (x: number, z: number) => Math.hypot(x - vehicle.x, z - vehicle.z);

  /** Cells the machine can drive to right now, nearest first. */
  function reachable(range: number): number[] {
    const start = cellAt(vehicle.x, vehicle.z);
    if (start < 0) return [];
    const seen = new Set([start]);
    const cells = [start];
    for (let head = 0; head < cells.length; head++) {
      const cell = cells[head];
      const column = cell % level.cols;
      for (const next of [
        column > 0 ? cell - 1 : -1, column < level.cols - 1 ? cell + 1 : -1, cell - level.cols, cell + level.cols,
      ]) {
        if (next < 0 || next >= level.trash.length || seen.has(next)) continue;
        seen.add(next);
        const x = cellX(next);
        const z = cellZ(next);
        if (toCar(x, z) <= range && canDrive(x, z)) cells.push(next);
      }
    }
    return cells;
  }

  function setMode(mode: GameView['dog']['mode']) {
    dog.mode = mode;
    modeTime = 0;
    barkIn = 0.25;
  }

  function sniff(): TreasureDef | undefined {
    let nearest: TreasureDef | undefined;
    let distance = SCENT_RANGE;
    for (const treasure of level.treasures) {
      if (view.treasuresFound.includes(treasure.id)) continue;
      const zone = level.zoneOf[cellAt(treasure.x, treasure.z)];
      if (zone !== NO_ZONE && !view.zones[zone]?.unlocked) continue;
      const away = toCar(treasure.x, treasure.z);
      if (away < distance) { nearest = treasure; distance = away; }
    }
    return nearest;
  }

  /** Moves the dog towards a point and returns the distance that was left. */
  function run(dt: number, x: number, z: number, speed: number): number {
    const dx = x - dog.x;
    const dz = z - dog.z;
    const distance = Math.hypot(dx, dz);
    dog.speed += (speed - dog.speed) * Math.min(1, dt * 8);
    if (distance > 0.05 && speed > 0) {
      const travel = Math.min(distance, dog.speed * dt);
      dog.x += dx / distance * travel;
      dog.z += dz / distance * travel;
      dog.yaw = wrap(dog.yaw + wrap(Math.atan2(-dx, -dz) - dog.yaw) * Math.min(1, dt * 9));
    }
    for (const rock of level.obstacles) avoid(rock.x, rock.z, rock.r + 0.6);
    avoid(vehicle.x, vehicle.z, 2.3);
    return distance;
  }

  function avoid(x: number, z: number, radius: number) {
    const dx = dog.x - x;
    const dz = dog.z - z;
    const distance = Math.hypot(dx, dz);
    if (distance >= radius) return;
    // Slide around instead of getting stuck head-on.
    const angle = Math.atan2(dz, dx) + 0.06;
    dog.x = x + Math.cos(angle) * radius;
    dog.z = z + Math.sin(angle) * radius;
  }

  function face(dt: number, x: number, z: number) {
    dog.speed = 0;
    dog.yaw = wrap(dog.yaw + wrap(Math.atan2(dog.x - x, dog.z - z) - dog.yaw) * Math.min(1, dt * 7));
  }

  function bark(dt: number, every: number) {
    barkIn -= dt;
    if (barkIn > 0) return;
    barkIn = every;
    emit({ type: 'bark', x: dog.x, z: dog.z });
  }

  function updateDog(dt: number) {
    if (!dog.active) {
      if (!view.zones[0].restored || (joinIn -= dt) > 0) return;
      dog.active = true;
      dog.x = vehicle.x + 4;
      dog.z = vehicle.z + 15;
      cooldown = 7;
      setMode('follow');
      emit({ type: 'dogJoined' });
    }
    modeTime += dt;
    if (scent && view.treasuresFound.includes(scent.id)) {
      scent = undefined;
      setMode('cheer');
    }
    switch (dog.mode) {
      case 'follow': {
        const side = vehicle.yaw + 2.45;
        const x = vehicle.x - Math.sin(side) * 3.6;
        const z = vehicle.z - Math.cos(side) * 3.6;
        const distance = Math.hypot(x - dog.x, z - dog.z);
        if (distance > 2.2) running = true;
        if (distance < 0.5) running = false;
        if (running) run(dt, x, z, Math.min(11, 1.6 + distance * 1.7));
        else {
          run(dt, dog.x, dog.z, 0);
          face(dt, vehicle.x, vehicle.z);
        }
        cooldown -= dt;
        if (cooldown > 0 || view.happening) break;
        cooldown = 3;
        scent = sniff();
        if (scent) setMode('lead');
        break;
      }
      case 'lead': {
        const away = toCar(dog.x, dog.z);
        // Sits just beside the spot, so the scoop has room.
        if (run(dt, scent!.x + 1.5, scent!.z + 0.6, 6.5) < 0.8) setMode('point');
        else if (away > 11) setMode('wait');
        break;
      }
      case 'wait':
        face(dt, vehicle.x, vehicle.z);
        bark(dt, 2.6);
        if (toCar(dog.x, dog.z) < 7.5) setMode('lead');
        else if (modeTime > 22) giveUp();
        break;
      case 'point':
        face(dt, scent!.x, scent!.z);
        bark(dt, 3.4);
        avoid(vehicle.x, vehicle.z, 2.3);
        if (toCar(dog.x, dog.z) > 40) giveUp();
        break;
      case 'cheer':
        face(dt, vehicle.x, vehicle.z);
        bark(dt, 0.7);
        if (modeTime > 2.2) {
          cooldown = 14;
          setMode('follow');
        }
        break;
    }
  }

  function giveUp() {
    scent = undefined;
    cooldown = 25;
    setMode('follow');
  }

  function start(kind: HappeningKind): boolean {
    if (view.happening || quiet()) return false;
    if (reachable(RAIN.spread).length < 25) return false;
    if (kind === 'truck') {
      const zoneAt = (z: number) => level.zoneOf[cellAt(vehicle.x, z)];
      const z = [vehicle.z - 6, vehicle.z - 4, vehicle.z + 5, vehicle.z + 7].find(line => {
        const zone = zoneAt(line);
        return zone !== undefined && zone !== NO_ZONE && view.zones[zone].unlocked;
      });
      if (z === undefined) return false;
      const row = Math.floor((z - level.originZ) / level.cell) * level.cols;
      const columns = Array.from({ length: level.cols }, (_, column) => row + column)
        .filter(index => level.drivable[index]);
      if (columns.length < 12) return false;
      const ends = [cellX(columns[0]), cellX(columns.at(-1)!)];
      if (random() < 0.5) ends.reverse();
      route = { from: ends[0], to: ends[1], z };
      view.truck = { x: ends[0], z, yaw: ends[1] > ends[0] ? -Math.PI / 2 : Math.PI / 2, t: 0 };
    }
    lastKind = kind;
    dropsLeft = kind === 'rain' ? RAIN.drops : TRUCK.bags;
    dropIn = 1.6;
    earned = combo = comboLeft = 0;
    view.happening = { kind, t: 0, caught: 0, total: 0 };
    emit({ type: 'happeningStart', kind });
    return true;
  }

  /** Only ever aims at ground the machine can reach, so every bag is a fair chance. */
  function drop(kind: Pickup['kind'], fromX: number, fromZ: number) {
    const rule = kind === 'gold' ? TRUCK : RAIN;
    const cells = reachable(kind === 'gold' ? 20 : RAIN.spread).filter(cell => {
      const x = cellX(cell);
      const z = cellZ(cell);
      return toCar(x, z) > 2.8 && view.pickups.every(other => Math.hypot(other.x - x, other.z - z) > 1.6);
    });
    if (!cells.length) return;
    const from = (cell: number) => Math.hypot(cellX(cell) - fromX, cellZ(cell) - fromZ);
    let pool = cells;
    if (kind === 'gold') {
      pool = cells.filter(cell => from(cell) < rule.spread);
      if (!pool.length) pool = [cells.reduce((best, cell) => from(cell) < from(best) ? cell : best)];
    }
    const pick = () => pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
    // Turning is slow, so of three candidates the one that takes the least steering wins.
    const effort = (index: number) => toCar(cellX(index), cellZ(index)) + 3 * Math.abs(
      wrap(Math.atan2(vehicle.x - cellX(index), vehicle.z - cellZ(index)) - vehicle.yaw));
    const cell = [pick(), pick(), pick()].reduce((best, index) => effort(index) < effort(best) ? index : best);
    const x = cellX(cell);
    const z = cellZ(cell);
    view.pickups.push({
      id: nextId++, kind, x, z, fromX: kind === 'gold' ? fromX : x, fromZ: kind === 'gold' ? fromZ : z,
      t: 0, fall: rule.fall, life: rule.life,
    });
    view.happening!.total++;
  }

  function updateHappening(dt: number) {
    const now = view.happening;
    if (!now) {
      nextHappening -= dt;
      // Never interrupts the dog while it shows the way, or a visit to the museum. A find that is left lying does not hold things up forever.
      const guiding = dog.active && dog.mode !== 'follow' && !(dog.mode === 'point' && modeTime > POINT_PATIENCE);
      if (nextHappening > 0 || view.exhibit !== null || guiding) return;
      const kind = lastKind === 'rain' ? 'truck' : 'rain';
      if (!start(kind)) nextHappening = 15;
      return;
    }
    now.t += dt;
    dropIn -= dt;
    const truck = view.truck;
    if (truck) {
      const length = Math.abs(route.to - route.from);
      // Slows down to show off while it passes the player, and that is where most bags fall.
      const passing = Math.abs(truck.x - vehicle.x) < 8;
      truck.t = Math.min(1, truck.t + TRUCK.speed * (passing ? 0.5 : 1.25) * dt / length);
      truck.x = route.from + (route.to - route.from) * truck.t;
      let lane = route.z;
      for (const other of [...level.obstacles, { x: vehicle.x, z: vehicle.z, r: 2.2 }]) {
        const near = Math.abs(other.x - truck.x) - other.r - 3;
        const room = other.r + 2 - Math.abs(route.z - other.z);
        if (near < 0 && room > 0) lane += (route.z < other.z ? -1 : 1) * room;
      }
      const shift = (lane - truck.z) * Math.min(1, dt * 2.5);
      truck.z += shift;
      const direction = Math.sign(route.to - route.from);
      truck.yaw = Math.atan2(-direction * TRUCK.speed, -shift / dt);
      if (dropsLeft && dropIn <= 0) {
        dropsLeft--;
        dropIn = passing ? 0.65 : 1.1;
        drop('gold', truck.x, truck.z);
      }
      if (truck.t >= 1) {
        view.truck = null;
        dropsLeft = 0;
      }
    } else if (dropsLeft && dropIn <= 0) {
      dropsLeft--;
      dropIn = RAIN.every;
      drop('bag', 0, 0);
    }

    comboLeft -= dt;
    if (comboLeft <= 0) combo = 0;
    const grab = 1.9 + view.upgrades.magnet * 0.3;
    view.pickups = view.pickups.filter(pickup => {
      pickup.t += dt;
      if (pickup.t >= pickup.life) return false;
      if (pickup.t < pickup.fall || toCar(pickup.x, pickup.z) > grab) return true;
      const rule = pickup.kind === 'gold' ? TRUCK : RAIN;
      const money = Math.max(2, Math.round(loadValue() * rule.value * (1 + Math.min(10, combo) * 0.1)));
      combo++;
      comboLeft = COMBO_SECONDS;
      earned += money;
      now.caught++;
      view.money = currency(view.money + money);
      emit({ type: 'catch', x: pickup.x, z: pickup.z, money, combo });
      return false;
    });
    if (dropsLeft || view.truck || view.pickups.length) return;
    const bonus = now.total > 0 && now.caught === now.total ? Math.round(loadValue() * PERFECT) : 0;
    view.money = currency(view.money + bonus);
    view.happening = null;
    nextHappening = 150 + random() * 90;
    emit({ type: 'happeningEnd', kind: now.kind, caught: now.caught, total: now.total, money: earned, bonus });
  }

  function updateExhibit() {
    view.exhibit = null;
    if (!level.museum || vehicle.z < level.museum.z0) return;
    let distance = 5.4;
    for (const plinth of level.museum.plinths) {
      const away = toCar(plinth.x, plinth.z);
      if (away < distance) { distance = away; view.exhibit = plinth.id; }
    }
  }

  return {
    start,
    reset() {
      joinIn = JOIN_DELAY;
      scent = undefined;
      cooldown = 9;
      dog.active = view.zones[0].restored;
      dog.x = vehicle.x + 2.4;
      dog.z = vehicle.z + 2.6;
      dog.yaw = vehicle.yaw;
      dog.speed = 0;
      setMode('follow');
      view.happening = null;
      view.truck = null;
      view.pickups = [];
      nextHappening = FIRST_HAPPENING;
      updateExhibit();
    },
    update(dt: number) {
      updateDog(dt);
      updateHappening(dt);
      updateExhibit();
    },
  };
}
