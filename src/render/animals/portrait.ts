import type { Wild } from '../../contracts';
import { createBear, createLeopardCat, createMonkey, createOtter, createSerow, poseBear, poseLeopardCat, poseMonkey, poseOtter, poseSerow } from './index';
import type { Critter } from './index';

const at = (make: () => Critter, pose: (c: Critter) => void) => () => { const c = make(); pose(c); return c; };
/** How each animal sits for its picture in the nature notes. The bees are not sculpted, so their picture comes from elsewhere. */
export const portrait: Record<Exclude<Wild, 'bees'>, () => Critter> = {
  cat: at(createLeopardCat, (c) => poseLeopardCat(c, 'rest', 0.5, 0)), bear: at(createBear, (c) => poseBear(c, 'rest', 0.5, 0)), serow: at(createSerow, (c) => poseSerow(c, 'rest', 0.5, 0)),
  otter: at(createOtter, (c) => poseOtter(c, 'call', 0.5, 0)), monkey: at(createMonkey, (c) => poseMonkey(c, 'sit', 0.5)),
};
