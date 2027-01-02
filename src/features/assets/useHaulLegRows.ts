import { useCallback } from 'react';
import { buildRouteSafetyRows, type RouteSafetyRow } from '@/engine/route/routeSafety';
import type { HaulLeg } from '@/engine/route/haulPlan';
import { useSharedJumpBasis } from '@/features/route/jumpBasis';
import { findLocalRoute } from '@/features/route/localRoute';
import { loadSystemActivity } from '@/features/route/routeSafetyData';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadSolarSystemsById } from '@/sde/solarSystems';

export type LegRows = { status: 'ready'; rows: RouteSafetyRow[] } | { status: 'none' };

const NO_ROWS: ReadonlyMap<number, LegRows> = new Map();

export function useHaulLegRows(legs: readonly HaulLeg[]): ReadonlyMap<number, LegRows> {
  const basis = useSharedJumpBasis();
  const load = useCallback(async () => {
    const [systems, activity] = await Promise.all([
      loadSolarSystemsById().catch(() => null),
      loadSystemActivity(),
    ]);
    const read = await Promise.all(
      legs.map(async (leg): Promise<[number, LegRows]> => {
        const from = leg.from?.systemId ?? null;
        const to = leg.to.systemId;
        if (from === null || to === null || !systems) return [leg.id, { status: 'none' }];
        const route = await findLocalRoute(from, to, basis.rules, basis.network);
        if (route.kind !== 'route') return [leg.id, { status: 'none' }];
        return [
          leg.id,
          {
            status: 'ready',
            rows: buildRouteSafetyRows(route.systems, {
              systems,
              regionNames: new Map(),
              kills: activity.kills,
              jumps: activity.jumps,
            }),
          },
        ];
      })
    );
    return new Map(read);
  }, [legs, basis]);
  const legsKey = legs.map((leg) => `${leg.id}:${leg.from?.systemId}:${leg.to.systemId}`).join(',');
  const rows = useKeptLoad(useKeyedLoad(`${basis.key}|${legsKey}`, load, !basis.hydrated));
  return rows.data ?? NO_ROWS;
}
