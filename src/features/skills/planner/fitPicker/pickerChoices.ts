import { fittingRequirementTypeIds } from '@/engine/fittings/skillGaps';
import type { Fitting } from '@/engine/fittings/types';

export const FIT_SOURCES = ['saved', 'inGame', 'community', 'corp', 'fleet'] as const;
export type FitSource = (typeof FIT_SOURCES)[number];

export interface PickerFit {
  key: string;
  source: FitSource;
  name: string;
  hull: string;
  from?: string;
  fitting: Fitting;
  savedId?: string;
}

export interface PickerItem {
  typeId: number;
  name: string;
  group: string;
  kind: 'ship' | 'module';
}

export interface Choice {
  key: string;
  name: string;
  sub: string;
  typeId: number;
  typeIds: readonly number[];
  hullId?: number;
  fit?: PickerFit;
}

export function fitChoice(fit: PickerFit): Choice {
  return {
    key: fit.key,
    name: fit.name,
    sub: fit.hull,
    typeId: fit.fitting.shipTypeId,
    typeIds: fittingRequirementTypeIds(fit.fitting),
    hullId: fit.fitting.shipTypeId,
    fit,
  };
}

export function itemChoice(item: PickerItem): Choice {
  return {
    key: `item-${item.typeId}`,
    name: item.name,
    sub: item.group,
    typeId: item.typeId,
    typeIds: [item.typeId],
    hullId: item.kind === 'ship' ? item.typeId : undefined,
  };
}

export function searchFits(
  fits: readonly PickerFit[],
  query: string,
  source: FitSource | null,
  typeName: (typeId: number) => string | undefined
): { fit: PickerFit; moduleHit?: string }[] {
  const needle = query.trim().toLowerCase();
  return fits.flatMap((fit) => {
    if (source && fit.source !== source) return [];
    if (!needle || `${fit.name} ${fit.hull}`.toLowerCase().includes(needle)) return [{ fit }];
    const moduleHit = fittingRequirementTypeIds(fit.fitting)
      .map(typeName)
      .find((name) => name?.toLowerCase().includes(needle));
    return moduleHit ? [{ fit, moduleHit }] : [];
  });
}
