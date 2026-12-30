import { sortRowsBy } from '@/components/ui/dataTableSort';
import type { SearchHit } from './assetBrowseModel';
import type { AssetSort } from './assetSortPreference';

type HitValue = (hit: SearchHit) => string | number | undefined;

export interface HitLookups {
  character: HitValue;
  location: HitValue;
  security: HitValue;
  jumps: HitValue;
  volume: HitValue;
}

export function sortSearchHits(
  hits: readonly SearchHit[],
  sort: AssetSort,
  lookups: HitLookups
): SearchHit[] {
  const figures: Record<AssetSort['columnId'], HitValue> = {
    ...lookups,
    name: (hit) => hit.gameName ?? hit.name,
    quantity: (hit) => hit.asset.quantity,
    value: (hit) => hit.value,
  };
  const byName = sortRowsBy(hits, figures.name, 'asc');
  return sortRowsBy(byName, figures[sort.columnId], sort.direction);
}
