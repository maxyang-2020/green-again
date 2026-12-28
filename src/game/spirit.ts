import type { GameEvent, GameView, LevelData, SpiritShot } from '../contracts';
import { currency, recyclingRate } from './tuning';

/**
 * The last heap of garbage stands up once every zone is restored. It throws, gets tired, and loses a piece of garbage per
 * scoop while it is tired. Under three layers sits the mountain spirit. Ringing the bell ends the game.
 * Being hit only holds the machine for a moment: no money or progress is ever lost.
 */
export const LAYERS = 3;
export const PIECES = 5;
/** Saved stage: 0 to 2 layers are gone, 3 the spirit is free, 4 the bell has been rung. */
export const RUNG = 4;

const WAKE = 4.2, HURT = 2.4, FREE = 7.5, TIRED = 7.5, BREATH = 1.5;
const NEAR = 20, ROOM = 3.4, LEASH = 30;
const BAG = { fall: 1.45, radius: 1.95 };
const TYRE = { wait: 1, speed: 9.5, range: 27, radius: 1.6 };
const HOLD = 1, SAFE = 2.2;
const PAY = { piece: 0.05, layer: 0.25 };
/** What each layer throws, in order. */
const VOLLEY: SpiritShot['kind'][][] = [
  ['bag', 'bag', 'bag', 'bag', 'bag'],
  ['tyre', 'bag', 'bag', 'tyre', 'bag', 'bag'],
  ['bag', 'tyre', 'bag', 'bag', 'tyre', 'bag', 'tyre'],
];
const GAP = [0.85, 0.75, 0.65];

interface Parts {
  level: LevelData;
  view: GameView;
  emit(event: GameEvent): void;
  random(): number;
  save(): void;
}

export function createSpirit({ level, view, emit, random, save }: Parts) {
  const def = level.spirit;
  const { spirit, vehicle } = view;
  let shotIn = 0;
  let thrown = 0;
  let safe = 0;
  let nextId = 0;

  const away = () => Math.hypot(vehicle.x - spirit.x, vehicle.z - spirit.z);
  const solid = () => spirit.mode !== 'absent' && spirit.mode !== 'stir';
  function setMode(mode: GameView['spirit']['mode']) {
    spirit.mode = mode;
    spirit.t = 0;
  }
  function pay(share: number) {
    const money = Math.max(2, Math.round(view.capacity * recyclingRate * share));
    view.money = currency(view.money + money);
    return money;
  }

  /** Nobody gets behind the spirit, where it would hide the machine from the camera. */
  function inside(x: number, z: number, room: number) {
    return Math.hypot(x - spirit.x, z - spirit.z) < def!.r + room || (z < spirit.z + 1 && Math.abs(x - spirit.x) < def!.r + 2.6);
  }

  function fire() {
    const kind = VOLLEY[spirit.layer][thrown];
    // Every other bag lands where the machine is heading, so standing still and driving straight are both a risk.
    const lead = thrown % 2 ? vehicle.speed * BAG.fall * 0.8 : 0;
    const x = vehicle.x - Math.sin(vehicle.yaw) * lead + (random() - 0.5) * 2;
    const z = vehicle.z - Math.cos(vehicle.yaw) * lead + (random() - 0.5) * 2;
    const angle = Math.atan2(x - spirit.x, z - spirit.z);
    const edge = def!.r + 0.6;
    const fromX = spirit.x + Math.sin(angle) * edge;
    const fromZ = spirit.z + Math.cos(angle) * edge;
    spirit.shots.push({
      id: nextId++, kind, fromX, fromZ, t: 0,
      x: kind === 'bag' ? x : fromX, z: kind === 'bag' ? z : fromZ,
      fall: kind === 'bag' ? BAG.fall : TYRE.wait, radius: kind === 'bag' ? BAG.radius : TYRE.radius,
      dx: Math.sin(angle), dz: Math.cos(angle), range: TYRE.range,
    });
    thrown++;
    emit({ type: 'spiritThrow', kind, x: fromX, z: fromZ });
  }

  function strike(shot: SpiritShot): boolean {
    if (safe > 0 || Math.hypot(vehicle.x - shot.x, vehicle.z - shot.z) > shot.radius) return false;
    spirit.held = HOLD;
    safe = HOLD + SAFE;
    return true;
  }

  function moveShots(dt: number) {
    spirit.shots = spirit.shots.filter(shot => {
      shot.t += dt;
      if (shot.kind === 'bag') {
        if (shot.t < shot.fall) return true;
        emit({ type: 'spiritLand', x: shot.x, z: shot.z, hit: strike(shot) });
        return false;
      }
      const rolled = (shot.t - shot.fall) * TYRE.speed;
      if (rolled < 0) return true;
      shot.x = shot.fromX + shot.dx * rolled;
      shot.z = shot.fromZ + shot.dz * rolled;
      const hit = strike(shot);
      if (!hit && rolled < TYRE.range) return true;
      emit({ type: 'spiritLand', x: shot.x, z: shot.z, hit });
      return false;
    });
  }

  function peel(x: number, z: number) {
    spirit.pieces--;
    emit({ type: 'spiritHit', x, z, layer: spirit.layer, piece: spirit.pieces, money: pay(PAY.piece) });
    if (spirit.pieces > 0) return;
    spirit.layer++;
    spirit.shots = [];
    const money = pay(PAY.layer);
    if (spirit.layer < LAYERS) {
      spirit.pieces = PIECES;
      setMode('hurt');
    } else setMode('free');
    save();
    emit({ type: 'spiritLayer', layer: spirit.layer, money });
    if (spirit.layer === LAYERS) emit({ type: 'spiritFree' });
  }

  function ring() {
    const first = !spirit.rung;
    spirit.rung = true;
    if (first) {
      view.phase = 'finished';
      save();
    }
    emit({ type: 'bell', first });
    if (first) emit({ type: 'finished' });
  }

  return {
    /** False when this level has no spirit, so the game ends right away. */
    begin(events: GameEvent[]): boolean {
      if (!def) return false;
      setMode('stir');
      events.push({ type: 'spiritStir' });
      return true;
    },
    stage: () => spirit.rung ? RUNG : spirit.layer,
    blocks(x: number, z: number) {
      if (!def || !solid()) return false;
      return inside(x, z, 1.5) || (spirit.layer === LAYERS && Math.hypot(x - def.bell.x, z - def.bell.z) < def.bell.r + 1.3);
    },
    /** Only the show itself keeps other surprises away. */
    busy: () => spirit.mode !== 'absent' && !(spirit.mode === 'calm' && spirit.rung),
    /** Where the bucket goes when the spirit or the bell is in front of the machine. */
    target(fx: number, fz: number, reach: number): { x: number; z: number; reach: number; radius: number; block: 'none' } | null {
      if (!def) return null;
      const goal = spirit.mode === 'tired' ? { x: spirit.x, z: spirit.z, r: def.r } : spirit.mode === 'calm' ? def.bell : null;
      if (!goal) return null;
      const dx = goal.x - vehicle.x;
      const dz = goal.z - vehicle.z;
      const centre = Math.hypot(dx, dz) || 1;
      const distance = centre - goal.r;
      if (distance > reach + 0.8 || (dx * fx + dz * fz) / centre < 0.62) return null;
      return { x: vehicle.x + dx / centre * distance, z: vehicle.z + dz / centre * distance, reach: distance, radius: 1.1, block: 'none' };
    },
    /** True when the scoop landed on the spirit or the bell. A scoop that started in time still counts. */
    scoop(x: number, z: number): boolean {
      if (!def) return false;
      if (spirit.mode === 'calm' && Math.hypot(x - def.bell.x, z - def.bell.z) < def.bell.r + 0.3) {
        ring();
        return true;
      }
      if (!solid() || Math.hypot(x - spirit.x, z - spirit.z) > def.r + 0.3) return false;
      if (spirit.mode === 'tired' || spirit.mode === 'throw') peel(x, z);
      return true;
    },
    reset(stage: number, cleared: boolean) {
      spirit.shots = [];
      spirit.held = safe = 0;
      spirit.layer = Math.min(LAYERS, stage);
      spirit.pieces = spirit.layer < LAYERS ? PIECES : 0;
      spirit.rung = stage >= RUNG;
      if (def) Object.assign(spirit, { x: def.x, z: def.z, yaw: Math.PI });
      setMode(!def || !cleared ? 'absent' : spirit.layer < LAYERS ? 'stir' : 'calm');
    },
    update(dt: number) {
      if (!def || spirit.mode === 'absent') return;
      spirit.t += dt;
      spirit.held = Math.max(0, spirit.held - dt);
      safe = Math.max(0, safe - dt);
      const facing = spirit.mode === 'free' || (spirit.mode === 'calm' && away() > 26) ? Math.PI : Math.atan2(spirit.x - vehicle.x, spirit.z - vehicle.z);
      if (spirit.mode !== 'tired') {
        const turn = Math.atan2(Math.sin(facing - spirit.yaw), Math.cos(facing - spirit.yaw));
        spirit.yaw += turn * Math.min(1, dt * 2.6);
      }
      moveShots(dt);
      switch (spirit.mode) {
        case 'stir':
          if (away() < NEAR && !inside(vehicle.x, vehicle.z, ROOM) && !view.happening) {
            setMode('wake');
            emit({ type: 'spiritWake' });
          }
          break;
        case 'wake':
          if (spirit.t > WAKE) { setMode('throw'); thrown = 0; shotIn = 0.4; }
          break;
        case 'hurt':
          if (spirit.t > HURT) { setMode('throw'); thrown = 0; shotIn = 0.4; }
          break;
        case 'throw':
          // Waits when the machine drives off to unload or shop.
          if (away() > LEASH) break;
          shotIn -= dt;
          if (shotIn > 0) break;
          if (thrown < VOLLEY[spirit.layer].length) {
            fire();
            shotIn = thrown < VOLLEY[spirit.layer].length ? GAP[spirit.layer] : BREATH;
          } else if (!spirit.shots.length) {
            setMode('tired');
            emit({ type: 'spiritTired' });
          }
          break;
        case 'tired':
          if (spirit.t > TIRED) { setMode('throw'); thrown = 0; shotIn = 0.7; }
          break;
        case 'free':
          if (spirit.t > FREE) setMode('calm');
          break;
      }
    },
  };
}
