import type { DataTableSort } from '@/components/ui/dataTableTypes';
import { nextDataTableSort } from '@/components/ui/dataTableSort';
import { createLocalSetting } from '@/lib/useLocalSetting';

export const ASSET_SORT_SETTING_KEY = 'assetsItemSort';

const FIRST_DIRECTION = {
  name: 'asc',
  character: 'asc',
  location: 'asc',
  security: 'desc',
  jumps: 'asc',
  quantity: 'desc',
  volume: 'desc',
  value: 'desc',
  vs90d: 'desc',
} as const satisfies Record<string, DataTableSort['direction']>;

export type AssetSortColumn = keyof typeof FIRST_DIRECTION;

export interface AssetSort extends DataTableSort {
  columnId: AssetSortColumn;
}

export type AssetSortPick = AssetSort | 'auto';

export const DEFAULT_ASSET_SORT: AssetSortPick = 'auto';

const NEAREST_FIRST: AssetSort = { columnId: 'jumps', direction: 'asc' };
export const BY_NAME: AssetSort = { columnId: 'name', direction: 'asc' };

function isAssetSortColumn(raw: unknown): raw is AssetSortColumn {
  return typeof raw === 'string' && Object.hasOwn(FIRST_DIRECTION, raw);
}

function parseAssetSort(raw: unknown): AssetSortPick | null {
  if (raw === 'value' || raw === 'quantity') return { columnId: raw, direction: 'desc' };
  if (typeof raw !== 'object' || raw === null) return null;
  const { columnId, direction } = raw as Partial<DataTableSort>;
  if (!isAssetSortColumn(columnId)) return null;
  return direction === 'asc' || direction === 'desc' ? { columnId, direction } : null;
}

export function resolveAssetSort(
  pick: AssetSortPick,
  searching: boolean,
  hidden: readonly AssetSortColumn[] = []
): AssetSort {
  if (pick !== 'auto' && !hidden.includes(pick.columnId)) return pick;
  return searching ? NEAREST_FIRST : BY_NAME;
}

export function nextAssetSort(current: AssetSort, columnId: AssetSortColumn): AssetSort {
  const { direction } = nextDataTableSort(current, columnId, FIRST_DIRECTION[columnId]);
  return { columnId, direction };
}

export const useAssetSort = createLocalSetting<AssetSortPick>({
  key: ASSET_SORT_SETTING_KEY,
  defaultValue: DEFAULT_ASSET_SORT,
  parse: parseAssetSort,
  internal: true,
});
