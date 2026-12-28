import { expect, test } from 'vitest';
import { createLevel } from './index';

test('every zone is reachable, has trash and gentle slopes', () => {
  const L = createLevel();
  const vol = [0, 0, 0, 0, 0], area = [0, 0, 0, 0, 0];
  let maxSlope = 0;
  L.trash.forEach((d, k) => {
    const z = L.zoneOf[k];
    if (z === 255) { expect(d).toBe(0); return; }
    vol[z] += d; area[z]++;
    if (!L.drivable[k]) return;
    const x = L.originX + (k % L.cols) + 0.5, zz = L.originZ + Math.floor(k / L.cols) + 0.5;
    maxSlope = Math.max(maxSlope, Math.abs(L.heightAt(x, zz + 1) - L.heightAt(x, zz - 1)) / 2);
  });
  console.log('volume', vol.map(Math.round), 'area', area, 'maxSlope', maxSlope.toFixed(2), 'treasures', L.treasures.length, 'rocks', L.obstacles.length);
  expect(vol.every((v) => v > 500)).toBe(true);
  expect(maxSlope).toBeLessThan(0.95);
  expect(L.treasures.length).toBe(15);

  // Flood fill over drivable, obstacle-free cells reaches every station.
  const ok = (k: number) => {
    const x = L.originX + (k % L.cols) + 0.5, z = L.originZ + Math.floor(k / L.cols) + 0.5;
    return L.drivable[k] && !L.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 1.7);
  };
  const at = (x: number, z: number) => Math.floor(z - L.originZ) * L.cols + Math.floor(x - L.originX);
  const seen = new Set([at(L.spawn.x, L.spawn.z)]);
  const queue = [...seen];
  while (queue.length) {
    const k = queue.pop()!;
    for (const m of [k - 1, k + 1, k - L.cols, k + L.cols]) if (m >= 0 && m < L.trash.length && !seen.has(m) && ok(m)) { seen.add(m); queue.push(m); }
  }
  for (const s of L.stations) expect(seen.has(at(s.x + 1, s.z))).toBe(true);
});
