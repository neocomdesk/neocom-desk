import { windowStart, type KillRecord } from './killActivity';
import type { ThreatLevel } from './threatVerdict';

export const FOLD_ABOVE = 15;
export const ORGS_SHOWN = 4;
export const SIGHTINGS_SHOWN = 3;

export interface ReportPilot {
  name: string;
  threat: ThreatLevel | 'pending' | null;
  checked: boolean;
  pending: boolean;
  corporationId: number | null;
  corporationName: string | null;
  allianceId: number | null;
  allianceName: string | null;
  lastKillMs: number | null;
  kills: readonly KillRecord[];
  byDay: boolean;
}

export function isFolded(threat: ReportPilot['threat']): boolean {
  return threat === 'low' || threat === 'inactive';
}

const isDangerous = (pilot: ReportPilot) => pilot.threat === 'dangerous';

export interface DangerousFact {
  dangerous: number;
  total: number;
  checked: number;
  pending: boolean;
  lastKillMs: number | null;
  lastKillByDay: boolean;
  newNames: string[];
}

export function dangerousFact(
  pilots: readonly ReportPilot[],
  arrivals: ReadonlySet<string> | null
): DangerousFact {
  const dangerous = pilots.filter(isDangerous);
  let latest: ReportPilot | null = null;
  for (const pilot of dangerous.length > 0 ? dangerous : pilots) {
    if (pilot.lastKillMs !== null && pilot.lastKillMs > (latest?.lastKillMs ?? 0)) latest = pilot;
  }
  return {
    dangerous: dangerous.length,
    total: pilots.length,
    checked: pilots.filter((pilot) => pilot.checked).length,
    pending: pilots.some((pilot) => pilot.pending),
    lastKillMs: latest?.lastKillMs ?? null,
    lastKillByDay: latest?.byDay ?? false,
    newNames: dangerous.filter((pilot) => arrivals?.has(pilot.name)).map((pilot) => pilot.name),
  };
}

export function sharedOrgName(pilots: readonly ReportPilot[]): string | null {
  const [first] = pilots;
  if (first === undefined) return null;
  if (
    first.corporationId !== null &&
    pilots.every((pilot) => pilot.corporationId === first.corporationId)
  ) {
    return first.corporationName;
  }
  return first.allianceId !== null && pilots.every((pilot) => pilot.allianceId === first.allianceId)
    ? first.allianceName
    : null;
}

export interface LocalOrg {
  id: number;
  name: string | null;
  count: number;
  dangerous: number;
  unknown: number;
}

export function localOrgs(pilots: readonly ReportPilot[]): {
  orgs: LocalOrg[];
  others: { count: number; dangerous: number; unknown: number };
  corporations: number;
} {
  const byId = new Map<number, LocalOrg>();
  const unplaced = { count: 0, dangerous: 0, unknown: 0 };
  for (const pilot of pilots) {
    const dangerous = Number(isDangerous(pilot));
    const unknown = Number(!pilot.checked);
    if (pilot.corporationId === null) {
      unplaced.count += 1;
      unplaced.dangerous += dangerous;
      unplaced.unknown += unknown;
      continue;
    }
    const org = byId.get(pilot.corporationId) ?? {
      id: pilot.corporationId,
      name: pilot.corporationName,
      count: 0,
      dangerous: 0,
      unknown: 0,
    };
    org.count += 1;
    org.dangerous += dangerous;
    org.unknown += unknown;
    byId.set(org.id, org);
  }
  const sorted = [...byId.values()].sort(
    (a, b) => b.dangerous - a.dangerous || b.count - a.count || a.id - b.id
  );
  const others = sorted.slice(ORGS_SHOWN).reduce(
    (sum, org) => ({
      count: sum.count + org.count,
      dangerous: sum.dangerous + org.dangerous,
      unknown: sum.unknown + org.unknown,
    }),
    unplaced
  );
  return { orgs: sorted.slice(0, ORGS_SHOWN), others, corporations: byId.size };
}

export function leftNames(current: readonly string[], previous: readonly string[]): string[] {
  const here = new Set(current.map((name) => name.toLowerCase()));
  return previous.filter((name) => !here.has(name.toLowerCase()));
}

export interface Sighting {
  name: string;
  timeMs: number;
  byDay: boolean;
  killmailId?: number;
  hash?: string;
}

export function hullSightings(
  pilots: readonly ReportPilot[],
  shipTypeId: number,
  nowMs: number
): { sightings: Sighting[]; more: number } {
  const since = windowStart(nowMs);
  const all = pilots.flatMap((pilot): Sighting[] => {
    let latest: KillRecord | null = null;
    for (const kill of pilot.kills) {
      if (kill.ownShipTypeId !== shipTypeId || kill.timeMs < since) continue;
      if (latest === null || kill.timeMs > latest.timeMs) latest = kill;
    }
    if (latest === null) return [];
    const { timeMs, killmailId, hash } = latest;
    return [{ name: pilot.name, timeMs, byDay: pilot.byDay, killmailId, hash }];
  });
  all.sort((a, b) => b.timeMs - a.timeMs);
  return {
    sightings: all.slice(0, SIGHTINGS_SHOWN),
    more: Math.max(0, all.length - SIGHTINGS_SHOWN),
  };
}
