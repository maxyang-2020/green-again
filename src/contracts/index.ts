/**
 * Shared contract between the simulation (src/game, Codex) and the
 * presentation (src/render, src/levels, src/ui, Claude).
 *
 * Units: metres, seconds, radians. Y up, +X right (east), -Z north (uphill, away from camera).
 * Yaw matches three.js rotation.y: yaw 0 faces -Z, positive is counter-clockwise from above.
 * forward(yaw) = (-sin(yaw), -cos(yaw)) in (x, z).
 * Grid cell (i, j): index = j * cols + i, centre x = originX + (i + 0.5) * cell,
 * centre z = originZ + (j + 0.5) * cell.
 */

export const NO_ZONE = 255;

export interface ZoneDef {
  /** Index in LevelData.zones. Zone n + 1 unlocks when zone n reaches unlockAt. */
  id: number;
  name: string;
  subtitle: string;
  /** Progress (0..1) of this zone at which the next zone opens. */
  unlockAt: number;
  /** Progress (0..1) at which the zone counts as fully restored. Below 1 so nobody hunts crumbs. */
  restoredAt: number;
}

export interface StationDef { id: number; zone: number; x: number; z: number; radius: number; }
export interface ObstacleDef { x: number; z: number; r: number; }

/** Buried find. Revealed when trash depth at its cell drops below 0.15 m. */
export interface TreasureDef { id: number; x: number; z: number; kind: TreasureKind; value: number; }
export type TreasureKind = 'tv' | 'bike' | 'fridge' | 'robot' | 'guitar' | 'chest' | 'phone' | 'camera' | 'clock'
  | 'typewriter' | 'globe' | 'radio' | 'fossil' | 'ufo' | 'bell';

/** Open-air museum at the foot of the mountain. One plinth per treasure. */
export interface MuseumDef { x: number; z: number; halfX: number; z0: number; z1: number; plinths: { id: number; x: number; z: number }[]; }

export type HappeningKind = 'rain' | 'truck';
/** Something worth money lying on, or still falling towards, the ground. */
export interface Pickup {
  id: number;
  kind: 'bag' | 'gold';
  x: number; z: number;
  /** Where it was thrown from. Same as x, z when it falls from the sky. */
  fromX: number; fromZ: number;
  /** Seconds since it appeared. It lands at `fall` and is gone at `life`. */
  t: number; fall: number; life: number;
}
/** Garbage dams across the stream. Digging one out sends the water down the mountain. */
export interface StreamDef { bottom: number; top: number; xAt(z: number): number; halfAt(z: number): number; dams: { id: number; zone: number; z: number }[]; }
/** Two groves the animals want to walk between. */
export interface CorridorDef { zone: number; a: { x: number; z: number }; b: { x: number; z: number }; }
export type FriendId = 'otter' | 'monkey' | 'bees';
export type OtterMode = 'swim' | 'call' | 'surf';
export type MonkeyMode = 'ride' | 'run' | 'throw' | 'back';
export type DogMode = 'follow' | 'lead' | 'wait' | 'point' | 'cheer';

export interface LevelData {
  cols: number;
  rows: number;
  cell: number;
  originX: number;
  originZ: number;
  /** Clean ground height, without trash. */
  heightAt(x: number, z: number): number;
  /** Initial trash depth in metres per cell. */
  trash: Float32Array;
  /** Zone index per cell, NO_ZONE outside every zone. */
  zoneOf: Uint8Array;
  /** 1 where the tracks may go. */
  drivable: Uint8Array;
  zones: ZoneDef[];
  stations: StationDef[];
  obstacles: ObstacleDef[];
  treasures: TreasureDef[];
  museum?: MuseumDef;
  stream?: StreamDef;
  corridors?: CorridorDef[];
  spirit?: SpiritDef;
  spawn: { x: number; z: number; yaw: number };
}

/** Where the mountain spirit sleeps, and where its bell stands. */
export interface SpiritDef { x: number; z: number; r: number; bell: { x: number; z: number; r: number } }
/** `stir` waits under the ground for the machine, `free` is the change from heap to spirit, `calm` lasts for good. */
export type SpiritMode = 'absent' | 'stir' | 'wake' | 'throw' | 'tired' | 'hurt' | 'free' | 'calm';
export interface SpiritShot {
  id: number; kind: 'bag' | 'tyre';
  /** A bag's landing spot, or where the tyre is now. */
  x: number; z: number;
  fromX: number; fromZ: number;
  t: number;
  /** Seconds until the bag lands or the tyre starts to roll. */
  fall: number;
  radius: number;
  /** Direction and length of a tyre's lane. */
  dx: number; dz: number; range: number;
}

export type UpgradeId = 'bucket' | 'engine' | 'tracks' | 'arm' | 'magnet';

export interface UpgradeDef {
  id: UpgradeId;
  maxLevel: number;
  /** costs[n] buys level n + 1. */
  costs: number[];
  /** Human readable effect at each level, index 0 = stock. Traditional Chinese. */
  effects: string[];
}

export type DigPhase = 'idle' | 'lower' | 'scoop' | 'lift';
/** Why the dig target is not usable. */
export type DigBlock = 'none' | 'full' | 'clean' | 'locked';

export interface GameView {
  phase: 'title' | 'playing' | 'paused' | 'finished';
  time: number;
  vehicle: {
    x: number; y: number; z: number;
    /** Track chassis yaw. */
    yaw: number;
    /** Slope alignment of the chassis, already smoothed. */
    pitch: number; roll: number;
    /** Signed forward speed, m/s. */
    speed: number;
    turnRate: number;
    /** Cab yaw relative to the chassis. */
    swing: number;
  };
  dig: {
    phase: DigPhase;
    /** 0..1 inside the current phase. */
    t: number;
    x: number; z: number;
    /** Distance from cab pivot to the target. */
    reach: number;
    radius: number;
    block: DigBlock;
  };
  cargo: number;
  capacity: number;
  money: number;
  /** Live trash depth. Same array for the whole session, mutated in place. */
  trash: Float32Array;
  zones: { progress: number; unlocked: boolean; restored: boolean }[];
  totalProgress: number;
  upgrades: Record<UpgradeId, number>;
  nearStation: number | null;
  unloading: boolean;
  treasuresFound: number[];
  /** Treasure id of the plinth the machine stands in front of. */
  exhibit: number | null;
  dog: { active: boolean; x: number; z: number; yaw: number; speed: number; mode: DogMode };
  happening: { kind: HappeningKind; t: number; caught: number; total: number } | null;
  pickups: Pickup[];
  truck: { x: number; z: number; yaw: number; /** 0..1 along its route. */ t: number } | null;
  /** `strength` runs from 1 (untouched) to 0 (gives way). */
  dams: { id: number; x: number; z: number; strength: number; open: boolean }[];
  /** `z` is the front of the wave, running downhill (+z). */
  flood: { dam: number; x: number; z: number; t: number } | null;
  otter: { active: boolean; x: number; z: number; yaw: number; mode: OtterMode };
  monkey: { active: boolean; x: number; z: number; yaw: number; mode: MonkeyMode; t: number };
  bees: { active: boolean };
  /** Cells the bees made bloom, oldest first. Only ever grows, except on reset. */
  flowers: number[];
  spirit: {
    mode: SpiritMode;
    /** Seconds in this mode. */
    t: number;
    x: number; z: number; yaw: number;
    /** Layers of garbage already gone, and pieces left on the current one. */
    layer: number; pieces: number;
    rung: boolean;
    /** Seconds the machine is still held after a hit. */
    held: number;
    shots: SpiritShot[];
  };
  /** `path` is the route that needs the least digging right now, from a to b. */
  corridors: { zone: number; open: boolean; progress: number; path: { x: number; z: number; clear: boolean }[] }[];
}

export type GameEvent =
  /** Fired at the scoop moment. Cell bounds are inclusive. */
  | { type: 'dig'; x: number; z: number; amount: number; i0: number; j0: number; i1: number; j1: number }
  | { type: 'digFail'; reason: DigBlock }
  | { type: 'magnet'; x: number; z: number; money: number }
  | { type: 'unload'; station: number; amount: number; money: number }
  | { type: 'upgrade'; id: UpgradeId; level: number }
  | { type: 'zoneUnlocked'; zone: number }
  | { type: 'zoneRestored'; zone: number }
  | { type: 'treasure'; treasure: TreasureDef }
  | { type: 'dogJoined' }
  | { type: 'friendJoined'; who: FriendId }
  | { type: 'squeak'; x: number; z: number }
  | { type: 'damBroken'; dam: number; x: number; z: number }
  | { type: 'floodEnd'; volume: number; money: number }
  /** The monkey throws garbage from (x, z) into the hopper. `money` is above 0 when it is something shiny. */
  | { type: 'throw'; x: number; z: number; amount: number; money: number }
  | { type: 'honey'; x: number; z: number; money: number }
  /** `money` is 0 when the whole zone was already restored. */
  | { type: 'corridorOpen'; zone: number; money: number; path: { x: number; z: number }[] }
  | { type: 'bark'; x: number; z: number }
  | { type: 'happeningStart'; kind: HappeningKind }
  /** `bonus` is paid when nothing was missed. */
  | { type: 'happeningEnd'; kind: HappeningKind; caught: number; total: number; money: number; bonus: number }
  | { type: 'catch'; x: number; z: number; money: number; combo: number }
  | { type: 'bump' }
  | { type: 'spiritStir' }
  | { type: 'spiritWake' }
  | { type: 'spiritThrow'; kind: SpiritShot['kind']; x: number; z: number }
  | { type: 'spiritLand'; x: number; z: number; hit: boolean }
  | { type: 'spiritTired' }
  /** One piece comes off. `piece` is its number in `layer`. */
  | { type: 'spiritHit'; x: number; z: number; layer: number; piece: number; money: number }
  | { type: 'spiritLayer'; layer: number; money: number }
  | { type: 'spiritFree' }
  /** `first` starts the ending. */
  | { type: 'bell'; first: boolean }
  | { type: 'finished' }
  /** Whole world state replaced (new game or load). Rebuild everything derived from trash. */
  | { type: 'reset' }
  | { type: 'saveError' };

export type GameCommand =
  | { type: 'newGame' }
  | { type: 'continue' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'toTitle' }
  | { type: 'buy'; id: UpgradeId }
  /** Tow back to the nearest unlocked station. Free. */
  | { type: 'recover' };

/** Continuous input sampled every frame by src/input. */
export interface DriveInput {
  /** -1..1, W/S or up/down. */
  drive: number;
  /** -1..1, positive = left. A/D or left/right. */
  turn: number;
  /** -1..1, positive = left. Q/E. */
  swing: number;
  /** Space, held repeats. */
  dig: boolean;
  /** F, held. */
  unload: boolean;
}

export interface Game {
  readonly view: Readonly<GameView>;
  readonly upgrades: readonly UpgradeDef[];
  readonly hasSave: boolean;
  update(dt: number, input: DriveInput): void;
  dispatch(command: GameCommand): void;
  on(listener: (event: GameEvent) => void): () => void;
}

/** Implemented in src/render/index.ts as createStage(canvas, level). */
export interface Stage {
  render(view: Readonly<GameView>, dt: number): void;
  onEvent(event: GameEvent): void;
  resize(): void;
  setQuality(quality: 'low' | 'high'): void;
  /** One picture (data URL) per treasure, in level order. */
  /** One picture for every treasure, then one for every animal in `WILD`. */
  portraits(): string[];
  /** Picture of the dirty mountain, taken behind the title. */
  before(): string | null;
  /** Cuts the flight after the bell short. */
  skip(): void;
  /** Projects a world point to CSS pixels, for floating labels. */
  project(x: number, y: number, z: number): { x: number; y: number; visible: boolean };
}

/** Implemented in src/ui/index.ts as createUI(root, level, game, stage). */
export interface UI {
  update(view: Readonly<GameView>, dt: number): void;
  onEvent(event: GameEvent): void;
}

/** Animals with a page in the nature notes, in the order the player meets them. */
export const WILD = ['otter', 'cat', 'monkey', 'bear', 'bees', 'serow'] as const;
export type Wild = (typeof WILD)[number];
/** Who uses the wildlife way across each zone. */
export const CROSSERS: Record<number, 'cat' | 'bear' | 'serow'> = { 1: 'cat', 2: 'bear', 3: 'serow' };
