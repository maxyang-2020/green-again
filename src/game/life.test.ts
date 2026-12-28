import { describe, expect, it } from 'vitest';
import type { DriveInput, GameEvent, HappeningKind } from '../contracts';
import { createLevel } from '../levels';
import { mulberry } from '../levels/noise';
import type { Checkpoint } from '../storage';
import { createGame } from './index';
import { cargoCapacity, recyclingRate, trashClearance } from './tuning';

const idle: DriveInput = { drive: 0, turn: 0, swing: 0, dig: false, unload: false };

function start(seed = 1) {
  const level = createLevel();
  const game = createGame(level, undefined, mulberry(seed));
  const events: GameEvent[] = [];
  game.on(event => events.push(event));
  game.dispatch({ type: 'newGame' });
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < seconds * 30; i++) { game.update(1 / 30, idle); each?.(); }
  };
  const of = <T extends GameEvent['type']>(type: T) => events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
  return { level, game, view: game.view, events, run, of };
}

describe('dog', () => {
  it('joins after the first zone, leads to a buried find and waits for the player', () => {
    const { level, game, view, run, of } = start();
    run(20);
    expect(view.dog.active).toBe(false);
    game.debug.clearZone(0);
    run(8);
    expect(of('dogJoined')).toHaveLength(1);
    run(20);
    expect(view.dog.mode).toBe('wait');
    expect(of('bark').length).toBeGreaterThan(1);
    // Follow it like a player would.
    for (let i = 0; i < 40 && view.dog.mode !== 'point'; i++) {
      game.debug.teleport(view.dog.x, view.dog.z + 3);
      run(1);
    }
    expect(view.dog.mode).toBe('point');
    const nearest = Math.min(...level.treasures.filter(t => !view.treasuresFound.includes(t.id))
      .map(t => Math.hypot(t.x - view.dog.x, t.z - view.dog.z)));
    expect(nearest).toBeLessThan(2.6);
    // Leaving the find alone does not stop random events forever.
    run(330);
    expect(of('happeningStart').length).toBeGreaterThan(0);
  });

  it('is already there when an old save has the first zone restored', () => {
    const { level, game } = start();
    let saved: Checkpoint | undefined;
    const storage = { load: () => saved, save: (c: Checkpoint) => { saved = c; } };
    const first = createGame(level, storage);
    first.dispatch({ type: 'newGame' });
    first.debug.clearZone(0);
    first.dispatch({ type: 'pause' });
    const second = createGame(level, storage);
    second.dispatch({ type: 'continue' });
    expect(second.view.dog.active).toBe(true);
    expect(game.view.dog.active).toBe(false);
  });
});

describe('happenings', () => {
  it.each<HappeningKind>(['rain', 'truck'])('%s only drops bags where the machine can go and pays a perfect run', kind => {
    const { level, game, view, run, of } = start(4);
    game.debug.teleport(-3, 22);
    const before = view.trash.slice();
    expect(game.debug.happen(kind)).toBe(true);
    const seen = new Set<number>();
    run(70, () => {
      for (const bag of view.pickups) {
        const cell = Math.floor(bag.z - level.originZ) * level.cols + Math.floor(bag.x - level.originX);
        expect(level.drivable[cell]).toBe(1);
        expect(view.trash[cell]).toBeLessThanOrEqual(trashClearance[0]);
        seen.add(bag.id);
        if (bag.t > bag.fall) game.debug.teleport(bag.x, bag.z);
      }
    });
    const [end] = of('happeningEnd');
    expect(end.total).toBe(seen.size);
    expect(end.total).toBeGreaterThan(8);
    expect(end.caught).toBe(end.total);
    expect(end.bonus).toBeGreaterThan(0);
    // One perfect event is worth no more than about two loads.
    expect(end.money + end.bonus).toBeLessThan(2 * cargoCapacity[0] * recyclingRate);
    expect(view.trash).toEqual(before);
    expect(view.happening).toBeNull();
    expect(view.truck).toBeNull();
  });

  it('starts by itself, alternates, and costs nothing when ignored', () => {
    const { view, run, of } = start(2);
    run(420);
    expect(of('happeningStart').map(e => e.kind).slice(0, 2)).toEqual(['rain', 'truck']);
    expect(view.money).toBeGreaterThanOrEqual(0);
    expect(of('happeningEnd').every(e => e.bonus === 0)).toBe(true);
  });
});

describe('museum', () => {
  it('has a different find on every plinth and can be reached at the start', () => {
    const { level, game, view, run } = start();
    expect(new Set(level.treasures.map(t => t.kind)).size).toBe(level.treasures.length);
    expect(level.museum!.plinths.map(p => p.id)).toEqual(level.treasures.map(t => t.id));
    game.debug.teleport(-6, 30, Math.PI);
    for (let i = 0; i < 90; i++) game.update(1 / 30, { ...idle, drive: 1 });
    expect(view.exhibit).not.toBeNull();
    for (const plinth of level.museum!.plinths) {
      game.debug.teleport(plinth.x, 36.5);
      run(0.1);
      expect(view.exhibit).toBe(plinth.id);
    }
  });
});
