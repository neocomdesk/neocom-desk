import { useEffect, useState } from 'react';
import { summarizeRecentKills, type RecentKillsSummary } from '@/engine/route/recentKills';
import type { SecurityBand } from '@/engine/securityStatus';
import { mapWithConcurrencyLimit } from '@/lib/concurrency';
import {
  KILLS_HOUR_SECONDS,
  type SystemRecentKillsResult,
  type ZkillFailureReason,
} from '@/lib/zkillboard';
import { loadSolarSystemsById } from '@/sde/solarSystems';
import {
  recentKillsTtlMs,
  loadRecentKillsOf,
  loadSystemRecentKills,
  loadGroupCategory,
  loadTypeGroups,
  resolveKillLocations,
} from './routeKillsData';

export const ZKILL_CONCURRENCY = 3;

export type RouteKillsCell =
  | { status: 'loading' }
  | { status: 'unavailable'; reason?: ZkillFailureReason }
  | { status: 'ready'; summary: RecentKillsSummary; capped: boolean; pastSeconds: number };

export interface RouteKillsSystem {
  systemId: number;
  band: SecurityBand | null;
}

interface WalkRow {
  system: RouteKillsSystem;
  index: number;
}

interface WalkStep {
  regionId: number | null;
  rows: WalkRow[];
}

const LOADING: RouteKillsCell = { status: 'loading' };

export function useRouteKills(
  route: readonly RouteKillsSystem[] | null,
  pastSeconds: number = KILLS_HOUR_SECONDS
): (systemId: number) => RouteKillsCell {
  const [cells, setCells] = useState<{ key: string; bySystem: Map<number, RouteKillsCell> }>({
    key: '',
    bySystem: new Map(),
  });
  const [refresh, setRefresh] = useState(0);
  const hasRoute = route !== null;
  useEffect(() => {
    if (!hasRoute) return;
    const timer = setInterval(() => setRefresh((n) => n + 1), recentKillsTtlMs(pastSeconds));
    return () => clearInterval(timer);
  }, [hasRoute, pastSeconds]);

  const key = route
    ? JSON.stringify([pastSeconds, route.map((system) => [system.systemId, system.band])])
    : '';

  useEffect(() => {
    if (key === '') return;
    const [seconds, list] = JSON.parse(key) as [number, [number, SecurityBand | null][]];
    const systems = list.map(([systemId, band]): RouteKillsSystem => ({ systemId, band }));
    if (systems.length === 0) return;
    let cancelled = false;
    const set = (systemId: number, cell: RouteKillsCell) => {
      if (cancelled) return;
      setCells((previous) => {
        const bySystem = new Map(previous.key === key ? previous.bySystem : undefined);
        bySystem.set(systemId, cell);
        return { key, bySystem };
      });
    };

    const groups = loadTypeGroups();
    const categories = loadGroupCategory();
    const regions = loadSolarSystemsById();
    const fillRow = async (
      { system, index }: WalkRow,
      { kills, capped }: Extract<SystemRecentKillsResult, { ok: true }>
    ) => {
      const groupOf = await groups;
      const categoryOf = await categories;
      const locations = await resolveKillLocations(
        kills.flatMap((kill) => (kill.locationId === null ? [] : [kill.locationId]))
      );
      const pathNeighbours = new Set(
        [systems[index - 1], systems[index + 1]].flatMap((neighbour) =>
          neighbour ? [neighbour.systemId] : []
        )
      );
      set(system.systemId, {
        status: 'ready',
        capped,
        pastSeconds: seconds,
        summary: summarizeRecentKills(kills, {
          groupOf,
          categoryOf,
          band: system.band,
          locations,
          pathNeighbours,
          now: Date.now(),
        }),
      });
    };
    void (async () => {
      const regionOf = await regions;
      const steps: WalkStep[] = [];
      const byRegion = new Map<number, WalkStep>();
      systems.forEach((system, index) => {
        const row = { system, index };
        const regionId = regionOf?.get(system.systemId)?.regionId ?? null;
        const known = regionId === null ? undefined : byRegion.get(regionId);
        if (known) {
          known.rows.push(row);
          return;
        }
        const step = { regionId, rows: [row] };
        steps.push(step);
        if (regionId !== null) byRegion.set(regionId, step);
      });
      await mapWithConcurrencyLimit(steps, ZKILL_CONCURRENCY, async ({ regionId, rows }) => {
        if (cancelled) return;
        const ids = rows.map((row) => row.system.systemId);
        const results =
          regionId === null
            ? new Map([[ids[0], await loadSystemRecentKills(ids[0], Date.now(), seconds)]])
            : await loadRecentKillsOf(regionId, ids, Date.now(), seconds);
        for (const row of rows) {
          if (cancelled) return;
          const result = results.get(row.system.systemId);
          if (result?.ok) await fillRow(row, result);
          else set(row.system.systemId, { status: 'unavailable', reason: result?.reason });
        }
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [key, refresh]);

  return (systemId) => (cells.key === key ? cells.bySystem.get(systemId) : undefined) ?? LOADING;
}
