import { describe, expect, it } from 'vitest';
import type { DriveInput, GameEvent, GameView } from '../contracts';
import { createLevel } from '../levels';
import { mulberry } from '../levels/noise';
import type { Checkpoint } from '../storage';
import { createGame } from './index';

const idle: DriveInput = { drive: 0, turn: 0, swing: 0, dig: false, unload: false };

function start(saved?: Checkpoint) {
  const level = createLevel();
  let checkpoint = saved;
  const game = createGame(level, { load: () => checkpoint, save: c => { checkpoint = c; } }, mulberry(5));
  const events: GameEvent[] = [];
  game.on(event => events.push(event));
  game.dispatch({ type: saved ? 'continue' : 'newGame' });
  const run = (seconds: number, input: Partial<DriveInput> = {}) => {
    for (let i = 0; i < seconds * 30; i++) game.update(1 / 30, { ...idle, ...input });
  };
  const of = <T extends GameEvent['type']>(type: T) => events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
  const volume = () => game.view.trash.reduce((sum, depth) => sum + depth, 0);
  return { level, game, view: game.view, events, run, of, volume, saved: () => checkpoint! };
}
type Run = ReturnType<typeof start>;

/** Digs with the real controls around a spot until `done`, emptying the hopper on the way. */
function digAt({ game, view, run }: Run, x: number, z: number, done: () => boolean) {
  for (let i = 0; i < 400 && !done(); i++) {
    game.debug.teleport(x + Math.sin(i) * 2.2, z + 2.2 + (i % 3) * 0.6, 0);
    run(0.1);
    run(1.5, { dig: true });
    if (view.cargo > view.capacity * 0.8) { game.dispatch({ type: 'recover' }); run(1, { unload: true }); }
  }
  expect(done()).toBe(true);
}

describe('otter and dams', () => {
  it('sends one wave down the mountain that washes the banks and pays for it', () => {
    const s = start();
    s.game.debug.clearZone(0);
    s.game.debug.clearZone(1);
    s.run(9);
    expect(s.of('friendJoined').map(e => e.who)).toEqual(['otter']);
    s.run(25);
    expect(s.view.otter.mode).toBe('call');
    expect(s.of('damBroken')).toHaveLength(0);
    const dam = s.view.dams[0];
    s.game.debug.teleport(dam.x, dam.z + 6);
    s.run(6);
    expect(s.of('squeak').length).toBeGreaterThan(0);
    // Counted at the moment the dam gives way; whatever is dug afterwards sits in the hopper.
    let before = 0;
    s.game.on(e => { if (e.type === 'damBroken') before = s.volume() + s.view.cargo; });
    digAt(s, dam.x, dam.z, () => dam.open);
    s.run(12);
    const [end] = s.of('floodEnd');
    expect(s.of('damBroken')).toHaveLength(1);
    expect(end.volume).toBeGreaterThan(60);
    expect(before - s.volume() - s.view.cargo).toBeCloseTo(end.volume, 0);
    expect(end.money).toBeGreaterThan(100);
    expect(s.view.flood).toBeNull();
    expect(s.view.dams[1].open).toBe(false);
    // Progress is still the exact share that was removed.
    const { level, view } = s;
    const zone = (list: ArrayLike<number>) => Array.from(list).reduce((sum, depth, k) => sum + (level.zoneOf[k] === 2 ? depth : 0), 0);
    expect(view.zones[2].progress).toBeCloseTo(1 - zone(view.trash) / zone(level.trash), 4);
    // An open dam stays open after loading, without another wave.
    s.game.dispatch({ type: 'pause' });
    const again = start(s.saved());
    again.run(3);
    expect(again.view.dams.map(d => d.open)).toEqual([true, false]);
    expect(again.of('damBroken')).toHaveLength(0);
  });
});

describe('saving in the middle of things', () => {
  it('continues a wave where it was and pays the same in the end', () => {
    const play = (reload: boolean) => {
      let s = start();
      s.game.debug.clearZone(0);
      s.game.debug.clearZone(1);
      const dam = s.view.dams[0];
      digAt(s, dam.x, dam.z, () => dam.open);
      s.game.dispatch({ type: 'pause' });
      if (reload) s = start(s.saved()); else s.game.dispatch({ type: 'resume' });
      expect(s.view.flood).not.toBeNull();
      s.run(12);
      const [end] = s.of('floodEnd');
      return { volume: end.volume, money: end.money, purse: s.view.money, left: s.volume() + s.view.cargo };
    };
    const straight = play(false), reloaded = play(true);
    expect(reloaded.money).toBeCloseTo(straight.money, 1);
    expect(reloaded.volume).toBeCloseTo(straight.volume, 1);
    expect(reloaded.purse).toBeCloseTo(straight.purse, 1);
    expect(reloaded.left).toBeCloseTo(straight.left, 1);
  });

  it('has the corridor bonus in the save by the time it is announced', () => {
    const s = start();
    s.game.debug.clearZone(0);
    s.run(1);
    const corridor = s.view.corridors[0];
    let purse = 0, saved = -1;
    s.game.on(e => { if (e.type === 'corridorOpen') { purse = s.view.money; saved = s.saved().money; } });
    for (const p of corridor.path) s.view.trash[Math.floor(p.z - s.level.originZ) * s.level.cols + Math.floor(p.x - s.level.originX)] = 0;
    digAt(s, 0, -12, () => corridor.open);
    expect(purse).toBeGreaterThan(0);
    expect(saved).toBe(purse);
  });

  it('never throws away what does not fit in the hopper', () => {
    const s = start();
    for (const zone of [0, 1, 2]) s.game.debug.clearZone(zone);
    s.game.debug.teleport(2, -66);
    for (let left = 1.05; left < 1.6; left += 0.05) {
      (s.view as GameView).cargo = s.view.capacity - left;
      const before = s.volume(), cargo = s.view.cargo;
      s.run(14);
      expect(s.view.cargo - cargo).toBeCloseTo(before - s.volume(), 2);
      expect(s.view.cargo).toBeLessThanOrEqual(s.view.capacity);
    }
  });

  it('keeps the honey count over a reload', () => {
    const s = start();
    for (const zone of [0, 1, 2, 3]) s.game.debug.clearZone(zone);
    s.run(8);
    s.game.debug.teleport(-5, -30, 0);
    while (s.view.flowers.length < 30) s.run(0.1, { drive: 1 });
    s.game.dispatch({ type: 'pause' });
    const again = start(s.saved());
    again.game.debug.teleport(3, -30, 0);
    again.run(6, { drive: 1 });
    expect(again.view.flowers.length).toBeGreaterThanOrEqual(45);
    expect(again.of('honey').length).toBe(Math.floor(again.view.flowers.length / 45));
  });
});

describe('monkey', () => {
  it('fills the hopper with what it takes from the ground, and never overfills it', () => {
    const s = start();
    for (const zone of [0, 1, 2]) s.game.debug.clearZone(zone);
    s.run(8);
    expect(s.view.monkey.active).toBe(true);
    s.run(15);
    s.game.debug.teleport(2, -66);
    const before = s.volume(), cargo = s.view.cargo, thrown = s.of('throw').length;
    s.run(90);
    const throws = s.of('throw').slice(thrown);
    expect(throws.length).toBeGreaterThan(5);
    expect(throws.some(e => e.money > 0)).toBe(true);
    expect(s.view.cargo - cargo).toBeCloseTo(before - s.volume(), 1);
    s.run(400);
    expect(s.view.cargo).toBeLessThanOrEqual(s.view.capacity);
  });
});

describe('bees', () => {
  it('leave flowers where the machine drove, pay honey, and are saved', () => {
    const s = start();
    for (const zone of [0, 1, 2, 3]) s.game.debug.clearZone(zone);
    s.run(8);
    expect(s.view.bees.active).toBe(true);
    s.game.debug.teleport(-5, -30, 0);
    for (let i = 0; i < 6; i++) { s.run(6, { drive: 1 }); s.game.debug.teleport(-9 + i * 3, -30, 0); }
    expect(s.view.flowers.length).toBeGreaterThan(90);
    expect(new Set(s.view.flowers).size).toBe(s.view.flowers.length);
    expect(s.of('honey').length).toBeGreaterThan(0);
    s.game.dispatch({ type: 'pause' });
    expect(start(s.saved()).view.flowers).toEqual(s.view.flowers);
    // Saves from before the bees, and damaged lists, still load.
    const { flowers: _, ...old } = s.saved();
    expect(start(old as Checkpoint).view.phase).toBe('playing');
    expect(start({ ...old, flowers: [-4, 'x'] } as unknown as Checkpoint).view).toMatchObject({ phase: 'playing', flowers: [] });
  });
});

describe('animal corridors', () => {
  it('opens once a continuous way is dug along the suggested route, long before the zone is clean', () => {
    const s = start();
    s.game.debug.clearZone(0);
    s.run(1);
    const corridor = s.view.corridors[0];
    expect(corridor.path.length).toBeGreaterThan(40);
    expect(corridor.progress).toBeLessThan(0.05);
    for (let i = 0; i < 120 && !corridor.open; i++) {
      const next = corridor.path.find(p => !p.clear);
      if (next) digAt(s, next.x, next.z, () => corridor.open || corridor.path.every(p => p.clear || p.x !== next.x || p.z !== next.z));
    }
    const [open] = s.of('corridorOpen');
    expect(open.zone).toBe(1);
    expect(open.money).toBeGreaterThan(0);
    expect(s.view.zones[1].restored).toBe(false);
    for (let i = 1; i < open.path.length; i++) expect(Math.hypot(open.path[i].x - open.path[i - 1].x, open.path[i].z - open.path[i - 1].z)).toBeLessThan(1.5);
  });
});
