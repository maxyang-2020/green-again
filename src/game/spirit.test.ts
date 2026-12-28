import { describe, expect, it } from 'vitest';
import type { DriveInput, GameEvent } from '../contracts';
import { createLevel } from '../levels';
import { mulberry } from '../levels/noise';
import type { Checkpoint, GameStorage } from '../storage';
import { createGame } from './index';
import { LAYERS, PIECES, RUNG } from './spirit';

const idle: DriveInput = { drive: 0, turn: 0, swing: 0, dig: false, unload: false };
const memory = (saved: { now: Checkpoint | null } = { now: null }): GameStorage & { saved: typeof saved } => ({
  saved, load: () => saved.now && JSON.parse(JSON.stringify(saved.now)), save: checkpoint => { saved.now = checkpoint; },
});

function start(storage = memory()) {
  const level = createLevel();
  const game = createGame(level, storage, mulberry(5));
  const events: GameEvent[] = [];
  game.on(event => events.push(event));
  const run = (seconds: number, input: Partial<DriveInput> = {}, until = () => false) => {
    for (let t = 0; t < seconds && !until(); t += 1 / 30) game.update(1 / 30, { ...idle, ...input });
  };
  const count = (type: GameEvent['type']) => events.filter(event => event.type === type).length;
  return { level, game, view: game.view, events, run, count, storage };
}
function clean(world: ReturnType<typeof start>) {
  world.game.dispatch({ type: 'newGame' });
  for (let zone = 0; zone < 5; zone++) world.game.debug.clearZone(zone);
}
/** Stands south of the spirit, looking at it. */
const face = ({ level, game }: ReturnType<typeof start>) => game.debug.teleport(level.spirit!.x, level.spirit!.z + level.spirit!.r + 4, 0);
function free(world: ReturnType<typeof start>) {
  face(world);
  world.run(300, { dig: true }, () => world.view.spirit.mode === 'calm');
}

describe('mountain spirit', () => {
  it('wakes up at the summit instead of ending the game', () => {
    const world = start();
    clean(world);
    expect(world.view.phase).toBe('playing');
    expect(world.count('spiritStir')).toBe(1);
    world.run(5);
    expect(world.view.spirit.mode).toBe('stir');
    // Right on top of it the machine has to back off first.
    world.game.debug.teleport(world.level.spirit!.x, world.level.spirit!.z, 0);
    world.run(3);
    expect(world.view.spirit.mode).toBe('stir');
    face(world);
    world.run(1);
    expect(world.count('spiritWake')).toBe(1);
  });

  it('can be won by the slowest machine, and never takes money or progress', () => {
    const world = start();
    clean(world);
    const { view } = world;
    let money = view.money;
    let dropped = false;
    world.game.on(() => { dropped ||= view.money < money || view.totalProgress < 1; money = view.money; });
    free(world);
    expect(view.spirit.mode).toBe('calm');
    expect(world.count('spiritHit')).toBe(LAYERS * PIECES);
    expect(world.count('spiritLayer')).toBe(LAYERS);
    expect(world.count('spiritFree')).toBe(1);
    expect(dropped).toBe(false);
    expect(view.time).toBeLessThan(240);
  });

  it('holds a machine that stands still, and lets it go again', () => {
    const world = start();
    clean(world);
    world.game.debug.teleport(world.level.spirit!.x, world.level.spirit!.z + 13, 0);
    world.run(30, {}, () => world.view.spirit.held > 0);
    expect(world.events.some(event => event.type === 'spiritLand' && event.hit)).toBe(true);
    const z = world.view.vehicle.z;
    world.run(0.5, { drive: 1 });
    expect(world.view.vehicle.z).toBe(z);
    world.run(1.2, { drive: 1 });
    expect(world.view.vehicle.z).toBeLessThan(z);
  });

  it('is solid, and nobody gets behind it', () => {
    const world = start();
    clean(world);
    face(world);
    world.run(8);
    world.run(6, { drive: 1 });
    const { x, z } = world.level.spirit!;
    expect(Math.hypot(world.view.vehicle.x - x, world.view.vehicle.z - z)).toBeGreaterThanOrEqual(world.level.spirit!.r + 1.4);
  });

  it('ends the game with the bell, once', () => {
    const world = start();
    clean(world);
    free(world);
    const { bell } = world.level.spirit!;
    world.game.debug.teleport(bell.x, bell.z + 4, 0);
    world.run(4, { dig: true }, () => world.view.phase === 'finished');
    expect(world.view.phase).toBe('finished');
    world.game.dispatch({ type: 'resume' });
    world.run(4, { dig: true });
    expect(world.view.phase).toBe('playing');
    expect(world.count('finished')).toBe(1);
    expect(world.count('bell')).toBeGreaterThan(1);
    expect(world.storage.saved.now!.spirit).toBe(RUNG);
  });

  it('keeps the layers that are gone, and old saves meet the spirit too', () => {
    const world = start();
    clean(world);
    face(world);
    world.run(120, { dig: true }, () => world.view.spirit.layer === 1);
    const again = start(memory({ now: world.storage.saved.now }));
    again.game.dispatch({ type: 'continue' });
    expect(again.view.spirit).toMatchObject({ mode: 'stir', layer: 1, pieces: PIECES });

    const { spirit: _, ...old } = world.storage.saved.now!;
    const older = start(memory({ now: old as Checkpoint }));
    older.game.dispatch({ type: 'continue' });
    expect(older.view.spirit).toMatchObject({ mode: 'stir', layer: 0 });
    const done = start(memory({ now: { ...old, spirit: RUNG } as Checkpoint }));
    done.game.dispatch({ type: 'continue' });
    done.run(2);
    expect(done.view.phase).toBe('playing');
    expect(done.view.spirit).toMatchObject({ mode: 'calm', rung: true });
  });
});
