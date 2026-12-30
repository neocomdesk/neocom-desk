import type { FittingItemState } from './types';

const SIEGE_MODULE_GROUP = 515;

export function hasSiegeModule(
  modules: readonly { typeId: number }[],
  groupOf: (typeId: number) => number | undefined
): boolean {
  return modules.some(({ typeId }) => groupOf(typeId) === SIEGE_MODULE_GROUP);
}

export function inSiege(
  modules: readonly { typeId: number; state: FittingItemState }[],
  groupOf: (typeId: number) => number | undefined
): boolean {
  return modules.some(
    ({ typeId, state }) =>
      (state === 'active' || state === 'overload') && groupOf(typeId) === SIEGE_MODULE_GROUP
  );
}

export type SiegeKind = 'siege' | 'bastion' | 'triage' | 'industrialCore';

const SIEGE_KIND_BY_HULL_GROUP: Readonly<Record<number, SiegeKind>> = {
  883: 'industrialCore',
  900: 'bastion',
  941: 'industrialCore',
  1538: 'triage',
};

export function siegeKind(hullGroupId: number | undefined): SiegeKind {
  return SIEGE_KIND_BY_HULL_GROUP[hullGroupId ?? 0] ?? 'siege';
}
