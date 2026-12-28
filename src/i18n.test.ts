import { describe, expect, it } from 'vitest';
import { upgradeDefs } from './game/tuning';
import { DICTIONARIES, effectText, findText, say, storyText, upgradeText, zoneText } from './i18n';
import { steer } from './input/touch';
import { createLevel } from './levels';

const CJK = /[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/;

describe('languages', () => {
  it('has no Chinese left in English, and no empty text', () => {
    const s = say('en');
    const all = [
      ...Object.values(DICTIONARIES.en), ...createLevel().zones.flatMap((z) => Object.values(zoneText(z.id, 'en'))),
      ...upgradeDefs.flatMap((u) => [...Object.values(upgradeText(u.id, 'en')), ...u.effects.map((_, n) => effectText(u.id, n, 'en'))]),
      ...createLevel().treasures.flatMap((t) => [findText(t.kind, 'en'), storyText(t.kind, 'en')]),
      s.cleared('1'), s.locked(1), s.upgraded('a', 1), s.found('a', '1'), s.opened('a'), s.buy('a', '1'), s.isMax('a'), s.ending(1, '1', 1), s.caught(1, 2, '3'), s.combo(2), s.washed('1', '2'), s.shiny('1'), s.honeyPaid('1'),
    ];
    for (const text of all) { expect(text).toBeTruthy(); expect(text).not.toMatch(CJK); }
  });
  it('keeps Chinese texts in step with the level and the tuning table', () => {
    for (const z of createLevel().zones) expect(zoneText(z.id, 'zh')).toEqual({ name: z.name, subtitle: z.subtitle });
    for (const u of upgradeDefs) expect(u.effects.map((_, n) => effectText(u.id, n, 'zh'))).toEqual(u.effects);
  });
});

describe('touch steering', () => {
  const settle = (x: number, y: number, yaw: number) => { for (let i = 0; i < 240; i++) yaw += steer(x, y, yaw).turn * 2.45 / 60; return yaw; };
  it('ends up driving the way the stick points, from any heading', () => {
    for (const [x, y] of [[0, -1], [1, 0], [-1, 0], [0.6, 0.7], [0, 1]]) for (const start of [-3, -1, 0.2, 2]) {
      const yaw = settle(x, y, start), l = Math.hypot(x, y);
      expect(-Math.sin(yaw)).toBeCloseTo(x / l, 1); expect(-Math.cos(yaw)).toBeCloseTo(y / l, 1);
      expect(steer(x, y, yaw).drive).toBeGreaterThan(0.85);
    }
  });
  it('ignores a resting thumb and only aims on a light push', () => {
    expect(steer(0.1, 0, 0)).toEqual({ drive: 0, turn: 0 });
    expect(steer(0.35, 0, 0).drive).toBe(0); expect(steer(0.35, 0, 0).turn).toBeLessThan(0);
  });
});
