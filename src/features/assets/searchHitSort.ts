import type { PlaceDetail } from '@/features/places';
import { sortRowsBy } from '@/components/ui/dataTableSort';
import type { SearchHit } from './assetBrowseModel';
import { vsMedianOf } from './assetVsMedian';
import type { AssetSort } from './assetSortPreference';

type HitValue = (hit: SearchHit) => string | number | undefined;

export function sortSearchHits(
  hits: readonly SearchHit[],
  sort: AssetSort,
  placeOf: (stationId: number) => Pick<PlaceDetail, 'security' | 'jumps'> | undefined,
  vs90dByType: ReadonlyMap<number, number> = new Map()
): SearchHit[] {
  const place = (hit: SearchHit) => (hit.stationId === null ? undefined : placeOf(hit.stationId));
  const figures: Record<AssetSort['columnId'], HitValue> = {
    character: (hit) => hit.ownerName,
    location: (hit) => hit.trail[0],
    security: (hit) => place(hit)?.security ?? undefined,
    jumps: (hit) => {
      const jumps = place(hit)?.jumps;
      return jumps?.kind === 'known' ? jumps.jumps : undefined;
    },
    volume: (hit) => hit.unitVolume,
    name: (hit) => hit.gameName ?? hit.name,
    quantity: (hit) => hit.asset.quantity,
    value: (hit) => hit.value,
    vs90d: (hit) => vsMedianOf(hit.asset, vs90dByType),
  };
  const byName = sortRowsBy(hits, figures.name, 'asc');
  return sortRowsBy(byName, figures[sort.columnId], sort.direction);
}
