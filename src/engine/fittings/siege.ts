import type { FittingItemState } from './types';

const SIEGE_MODULE_GROUP = 515;

export function inSiege(
  modules: readonly { typeId: number; state: FittingItemState }[],
  groupOf: (typeId: number) => number | undefined
): boolean {
  return modules.some(
    ({ typeId, state }) =>
      (state === 'active' || state === 'overload') && groupOf(typeId) === SIEGE_MODULE_GROUP
  );
}
