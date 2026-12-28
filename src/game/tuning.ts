import type { UpgradeDef, UpgradeId } from '../contracts';

export const bucketVolume = [2.6, 5.8, 11, 19, 30, 44];
export const bucketRadius = [1.15, 1.8, 2.35, 3.1, 3.9, 4.7];
export const cargoCapacity = [13, 31, 62, 108, 185, 285];
export const driveSpeed = [3.5, 4.5, 5.55, 6.65, 7.6, 8.5];
export const trashClearance = [0.9, 1.06, 1.22, 1.38, 1.56, 1.75];
export const climbSlowdown = [1.5, 1.2, 0.9, 0.6, 0.3, 0];
export const armReach = [3.5, 4.35, 5.35, 6.4, 7.6, 8.8];
export const digSeconds = [1.3, 1.13, 0.98, 0.85, 0.73, 0.64];
export const metalRate = [0, 0.5, 0.85, 1.2, 1.6, 2];
export const recyclingRate = 4;
export const turnSpeed = 2.45;
export const swingSpeed = 2.75;

export function scoopWeight(distance: number, radius: number): number {
  return Math.min(1, 2 * (1 - distance / radius));
}

export const upgradeDefs: UpgradeDef[] = [
  {
    id: 'bucket', maxLevel: 5, costs: [55, 235, 650, 1750, 4400],
    effects: bucketVolume.map((amount, level) =>
      `單鏟 ${amount}・載量 ${cargoCapacity[level]} m³`),
  },
  {
    id: 'engine', maxLevel: 5, costs: [90, 380, 1000, 2300, 4300],
    effects: driveSpeed.map(speed => `最高速 ${speed} m/s`),
  },
  {
    id: 'tracks', maxLevel: 5, costs: [85, 310, 800, 1800, 3400],
    effects: trashClearance.map((depth, level) =>
      `可壓過 ${depth} m・上坡保速 ${level * 20}%`),
  },
  {
    id: 'arm', maxLevel: 5, costs: [100, 420, 1100, 2500, 4600],
    effects: armReach.map((reach, level) => `臂長 ${reach} m・每鏟 ${digSeconds[level]} 秒`),
  },
  {
    id: 'magnet', maxLevel: 5, costs: [140, 410, 1000, 2200, 4000],
    effects: metalRate.map(rate => rate ? `金屬 +${rate} 元/m³` : '尚未裝磁鐵'),
  },
];

export const stockUpgrades = (): Record<UpgradeId, number> => ({
  bucket: 0, engine: 0, tracks: 0, arm: 0, magnet: 0,
});

export function currency(amount: number): number {
  return Math.round(amount * 100) / 100;
}
