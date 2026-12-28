import type { UpgradeId } from '../contracts';

const VERSION = 1;
const KEY = 'trash-mountain.save';

export interface Checkpoint {
  time: number;
  x: number;
  z: number;
  yaw: number;
  swing: number;
  cargo: number;
  money: number;
  trash: number[];
  upgrades: Record<UpgradeId, number>;
  treasuresFound: number[];
  /** Cells in bloom. Missing in saves from before the bees. */
  flowers?: number[];
  /** Layers off the last heap (0 to 2), 3 spirit free, 4 bell rung. Missing before the spirit existed. */
  spirit?: number;
  /** A wave that was still running. `z` is how far down it got. */
  flood?: { dam: number; z: number; washed: number; money: number };
}

export interface GameStorage {
  load(): unknown;
  save(checkpoint: Checkpoint): void;
}

export function createStorage(target: Pick<Window, 'localStorage'> = window): GameStorage {
  return {
    load() {
      const json = target.localStorage.getItem(KEY);
      if (json === null) return null;

      try {
        const data = JSON.parse(json);
        return data?.version === VERSION ? data.checkpoint : null;
      } catch {
        return null;
      }
    },
    save(checkpoint) {
      target.localStorage.setItem(KEY, JSON.stringify({ version: VERSION, checkpoint }));
    },
  };
}
