import type { BuildPlanRecord } from '@/db';
import { sortRowsBy } from '@/components/ui/dataTableSort';
import type { DataTableSort } from '@/components/ui/DataTable';
import { createLocalSetting } from '@/lib/useLocalSetting';
import { useHydratedStore } from '@/lib/useHydratedStore';
import type { PlanIndexStats } from './BuildPlanList';

const SORT_KEYS = ['profit', 'iskPerHour', 'margin', 'cost', 'sells'] as const;
export type BuildPlanSortKey = (typeof SORT_KEYS)[number];

const SORT_FIELD: Record<
  BuildPlanSortKey,
  'profit' | 'iskPerHour' | 'marginPct' | 'buildCost' | 'buyCost'
> = {
  profit: 'profit',
  iskPerHour: 'iskPerHour',
  margin: 'marginPct',
  cost: 'buildCost',
  sells: 'buyCost',
};

const MANUAL = 'manual';
const DEFAULT_SORT = 'iskPerHour:desc';

export function parsePlanSort(raw: unknown): DataTableSort | null {
  if (typeof raw !== 'string') return null;
  const [columnId, direction] = raw.split(':');
  if (!SORT_KEYS.some((key) => key === columnId)) return null;
  if (direction !== 'asc' && direction !== 'desc') return null;
  return { columnId: columnId!, direction };
}

export function nextPlanSort(prev: DataTableSort | null, columnId: BuildPlanSortKey): string {
  if (prev?.columnId !== columnId) return `${columnId}:desc`;
  return prev.direction === 'desc' ? `${columnId}:asc` : MANUAL;
}

export const usePlanSortSetting = createLocalSetting<string>({
  key: 'industryPlanSort',
  defaultValue: DEFAULT_SORT,
  parse: (raw) => (raw === MANUAL || parsePlanSort(raw) ? (raw as string) : null),
});

function sortValue(stats: PlanIndexStats | undefined, key: string): number | undefined {
  if (!stats || stats.verdict === 'fixLocation') return undefined;
  return stats[SORT_FIELD[key as BuildPlanSortKey]] ?? undefined;
}

export function sortPlans(
  plans: readonly BuildPlanRecord[],
  sort: DataTableSort | null,
  statsByPlanId: ReadonlyMap<string, PlanIndexStats>
): readonly BuildPlanRecord[] {
  if (!sort) return plans;
  return sortRowsBy(
    plans,
    (plan) => sortValue(statsByPlanId.get(plan.id), sort.columnId),
    sort.direction
  );
}

export function useBuildPlanSort() {
  useHydratedStore(usePlanSortSetting);
  const stored = usePlanSortSetting((state) => state.value);
  const setStored = usePlanSortSetting((state) => state.setValue);
  const sort = parsePlanSort(stored);
  function cycleSort(columnId: BuildPlanSortKey) {
    void setStored(nextPlanSort(sort, columnId));
  }
  return { sort, cycleSort };
}
