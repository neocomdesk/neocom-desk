import type { HaulingRate } from '@/engine/industry/hauling';
import { createSyncedSetting } from '@/lib/useSyncedSetting';
import { volumeForType, type BlueprintCatalog } from './blueprintCatalog';

export const HAULING_SETTING_KEY = 'sync.industryHauling';

export type HaulingSetting = Pick<HaulingRate, 'iskPerM3' | 'includeProduct'>;

export const NO_HAULING: HaulingSetting = { iskPerM3: 0, includeProduct: false };

export const useHaulingSetting = createSyncedSetting<HaulingSetting>({
  key: HAULING_SETTING_KEY,
  defaultValue: NO_HAULING,
  parse: (raw) => {
    if (typeof raw !== 'object' || raw === null) return null;
    const { iskPerM3, includeProduct } = raw as Partial<Record<keyof HaulingSetting, unknown>>;
    return typeof iskPerM3 === 'number' && Number.isFinite(iskPerM3) && iskPerM3 >= 0
      ? { iskPerM3, includeProduct: includeProduct === true }
      : null;
  },
});

export function haulingRateFor(
  setting: HaulingSetting | undefined,
  catalog: BlueprintCatalog
): HaulingRate | undefined {
  return setting && setting.iskPerM3 > 0
    ? { ...setting, volumeFor: (typeID) => volumeForType(catalog, typeID) }
    : undefined;
}
