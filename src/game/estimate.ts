import {
  bucketVolume, cargoCapacity, digSeconds, driveSpeed, metalRate, recyclingRate,
  stockUpgrades, upgradeDefs,
} from './tuning';
import type { UpgradeId } from '../contracts';

export interface PlayEstimate {
  minutes: number;
  trips: number;
  scoops: number;
  firstUpgradeTrip: number;
  upgrades: Record<UpgradeId, number>;
}

/** Models active play with full unload trips, progressive buying, and smaller edge scoops. */
export function estimatePlay(
  zoneVolumes = [1900, 1800, 1600, 1450, 1250],
  stationDistances = [22, 25, 26, 24, 22],
): PlayEstimate {
  const upgrades = stockUpgrades();
  // Buying order favors the bucket, then alternates speed, reach and traverse upgrades.
  const shopping: UpgradeId[] = [
    'bucket', 'bucket', 'engine', 'arm', 'tracks', 'bucket', 'magnet', 'engine', 'arm',
    'bucket', 'tracks', 'magnet', 'arm', 'bucket', 'engine', 'tracks', 'magnet',
  ];
  let seconds = 0;
  let trips = 0;
  let scoops = 0;
  let money = 0;
  let firstUpgradeTrip = 0;
  for (const [zone, volume] of zoneVolumes.entries()) {
    let remaining = volume * 0.95;
    while (remaining > 0) {
      const load = Math.min(remaining, cargoCapacity[upgrades.bucket]);
      const usefulVolume = bucketVolume[upgrades.bucket] * 0.44;
      const count = Math.ceil(load / usefulVolume);
      const reposition = 1.95 - upgrades.arm * 0.12;
      const roundTrip = 2 * (stationDistances[zone] ?? 24) / (0.8 * driveSpeed[upgrades.engine]);
      seconds += count * (digSeconds[upgrades.arm] + reposition) + roundTrip + 2.5;
      money += load * (recyclingRate + metalRate[upgrades.magnet]);
      trips++;
      scoops += count;
      remaining -= load;
      while (shopping.length) {
        const id = shopping[0];
        const cost = upgradeDefs.find(upgrade => upgrade.id === id)!.costs[upgrades[id]];
        if (money < cost) break;
        money -= cost;
        upgrades[id]++;
        shopping.shift();
        firstUpgradeTrip ||= trips;
      }
    }
    seconds += 20;
  }
  return { minutes: seconds / 60, trips, scoops, firstUpgradeTrip, upgrades };
}
