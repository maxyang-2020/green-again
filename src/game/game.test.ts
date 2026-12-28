import { describe, expect, it } from 'vitest';
import type { DriveInput, Game, GameEvent, LevelData } from '../contracts';
import { createStorage } from '../storage';
import type { Checkpoint, GameStorage } from '../storage';
import { estimatePlay } from './estimate';
import { createGame } from './index';
import { cargoCapacity, swingSpeed } from './tuning';

const idle: DriveInput = { drive: 0, turn: 0, swing: 0, dig: false, unload: false };

function level(): LevelData {
  const cols = 10;
  const rows = 14;
  const trash = new Float32Array(cols * rows);
  const zoneOf = new Uint8Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const index = j * cols + i;
      zoneOf[index] = j < 5 ? 1 : 0;
      if (j < 10) trash[index] = 1.4;
    }
  }
  return {
    cols, rows, cell: 1, originX: 0, originZ: 0, trash, zoneOf,
    drivable: new Uint8Array(trash.length).fill(1), heightAt: () => 2,
    zones: [
      { id: 0, name: '', subtitle: '', unlockAt: 0.75, restoredAt: 0.95 },
      { id: 1, name: '', subtitle: '', unlockAt: 1, restoredAt: 0.95 },
    ],
    stations: [
      { id: 5, zone: 0, x: 4.5, z: 12.5, radius: 2 },
      { id: 9, zone: 1, x: 4.5, z: 2.5, radius: 2 },
    ],
    spawn: { x: 4.5, z: 11.5, yaw: 0 }, obstacles: [], treasures: [],
  };
}

function step(game: Game, seconds: number, controls: Partial<DriveInput> = {}) {
  for (let time = 0; time < seconds; time += 0.01) {
    game.update(Math.min(0.01, seconds - time), { ...idle, ...controls });
  }
}

function start(data = level(), storage?: GameStorage) {
  const game = createGame(data, storage);
  const events: GameEvent[] = [];
  game.on(event => events.push(event));
  game.dispatch({ type: 'newGame' });
  return { game, events };
}

describe('excavator simulation', () => {
  it('starts at the spawn and stops at deep trash while keeping the cab independent', () => {
    const game = createGame(level());
    expect(game.view).toMatchObject({ phase: 'title', vehicle: { x: 4.5, z: 11.5, y: 2 } });
    step(game, 1, { drive: 1 });
    expect(game.view.vehicle.z).toBe(11.5);
    game.dispatch({ type: 'newGame' });
    step(game, 1, { drive: 1, swing: 1 });
    expect(game.view.vehicle).toMatchObject({ yaw: 0, swing: expect.closeTo(swingSpeed) });
    expect(game.view.vehicle.z).toBeGreaterThanOrEqual(10);
    expect(game.view.vehicle.z).toBeLessThan(10.25);
  });

  it('uses the preview for the middle of the scoop and conserves loaded volume', () => {
    const data = level();
    const { game, events } = start(data);
    const { x, z } = game.view.dig;
    const before = game.view.trash.reduce((total, depth) => total + depth, 0);
    step(game, 0.68, { dig: true });
    expect(game.view.dig.phase).toBe('scoop');
    expect(events.some(event => event.type === 'dig')).toBe(false);
    step(game, 0.04, { dig: true });
    expect(events).toContainEqual(expect.objectContaining({ type: 'dig', x, z }));
    expect(game.view.dig.t).toBeCloseTo(0.53, 1);
    const after = game.view.trash.reduce((total, depth) => total + depth, 0);
    expect(game.view.cargo).toBeCloseTo(before - after, 8);
    expect(data.trash).not.toEqual(game.view.trash);
  });

  it('loads residue as cargo and exposes a treasure exactly once', () => {
    const data = level();
    data.trash.fill(0);
    data.trash[9 * data.cols + 4] = 0.14;
    // Keep the zone open after the first scoop by placing trash behind the vehicle.
    data.trash[13 * data.cols + 4] = 2;
    data.trash[4 * data.cols + 4] = 2;
    data.treasures.push({ id: 7, x: 4.5, z: 9.5, kind: 'chest', value: 100 });
    const { game, events } = start(data);
    step(game, 4, { dig: true });
    expect(game.view.cargo).toBeCloseTo(0.14);
    expect(game.view.money).toBe(100);
    expect(events.filter(event => event.type === 'treasure')).toHaveLength(1);
    expect(game.view.trash[9 * data.cols + 4]).toBe(0);
  });

  it('keeps cargo within capacity on repeated scoops and unloads without double payment', () => {
    const data = level();
    const { game, events } = start(data);
    game.debug.teleport(4.5, 7.5, Math.PI);
    step(game, 20, { dig: true });
    expect(game.view.cargo).toBeGreaterThan(0);
    game.debug.teleport(8.5, 7.5, Math.PI);
    step(game, 20, { dig: true });
    const cargo = game.view.cargo;
    expect(cargo).toBeGreaterThan(12.9);
    expect(cargo).toBeLessThanOrEqual(game.view.capacity);
    step(game, 1, { unload: true });
    expect(game.view.cargo).toBe(cargo);
    game.dispatch({ type: 'recover' });
    expect(game.view.nearStation).toBe(5);
    step(game, 1, { unload: true });
    expect(game.view.cargo).toBe(0);
    expect(game.view.money).toBeCloseTo(4 * cargo, 2);
    expect(events.filter(event => event.type === 'unload')).toHaveLength(1);
  });

  it('unlocks and restores zones in order, then resumes free driving', () => {
    const { game, events } = start();
    game.debug.teleport(4.5, 6.5, 0);
    step(game, 2, { dig: true });
    for (let i = 0; i < 5; i++) expect(game.view.trash[4 * 10 + i]).toBeCloseTo(1.4);
    expect(game.view.zones[1].unlocked).toBe(false);
    game.debug.clearZone(0);
    expect(game.view.zones[1].unlocked).toBe(true);
    game.debug.clearZone(1);
    expect(game.view.totalProgress).toBe(1);
    expect(game.view.phase).toBe('finished');
    expect(events.filter(event => ['zoneRestored', 'zoneUnlocked', 'finished'].includes(event.type))).toEqual([
      { type: 'zoneRestored', zone: 0 },
      { type: 'zoneUnlocked', zone: 1 },
      { type: 'zoneRestored', zone: 1 },
      { type: 'finished' },
    ]);
    game.dispatch({ type: 'resume' });
    step(game, 1, { drive: 1 });
    expect(game.view.phase).toBe('playing');
    expect(game.view.vehicle.z).toBeLessThan(6.5);
  });

  it('saves the settled scoop, purchases and vehicle position as one checkpoint', () => {
    let checkpoint: Checkpoint | undefined;
    const storage: GameStorage = {
      load: () => checkpoint,
      save: state => { checkpoint = state; },
    };
    const data = level();
    data.treasures.push({ id: 1, x: 4.5, z: 9.5, kind: 'bike', value: 120 });
    const { game } = start(data, storage);
    step(game, 1.4, { dig: true });
    expect(game.view.cargo).toBeGreaterThan(0);
    game.dispatch({ type: 'buy', id: 'bucket' });
    expect(game.view.upgrades.bucket).toBe(1);
    game.dispatch({ type: 'recover' });

    const reload = createGame(data, storage);
    expect(reload.hasSave).toBe(true);
    expect(reload.view.vehicle.z).toBe(data.spawn.z);
    reload.dispatch({ type: 'continue' });
    expect(reload.view).toMatchObject({
      phase: 'playing', cargo: game.view.cargo, money: 65, capacity: cargoCapacity[1],
      vehicle: { x: 4.5, z: 12.5 },
      treasuresFound: [1],
    });
    expect(reload.view.trash).toEqual(game.view.trash);
  });

  it('handles missing, malformed, outdated and unavailable storage', () => {
    const store = new Map<string, string>();
    const target = {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => { store.set(key, value); },
      } as Storage,
    };
    const storage = createStorage(target);
    expect(createGame(level(), storage).hasSave).toBe(false);
    start(level(), storage);
    const key = [...store.keys()][0];
    for (const bad of ['{', '{"version":0}', '{"version":1,"checkpoint":{"trash":[]}}']) {
      store.set(key, bad);
      expect(createGame(level(), storage).hasSave).toBe(false);
    }
    const blocked = createStorage({ get localStorage(): Storage { throw Error('blocked'); } });
    const { game, events } = start(level(), blocked);
    expect(game.view.phase).toBe('playing');
    expect(events).toContainEqual({ type: 'saveError' });
  });

  it('estimates a first purchase within two trips and a 35–45 minute campaign', () => {
    const plan = estimatePlay();
    expect(plan.firstUpgradeTrip).toBe(2);
    expect(plan.minutes).toBeGreaterThanOrEqual(35);
    expect(plan.minutes).toBeLessThanOrEqual(45);
  });
});
