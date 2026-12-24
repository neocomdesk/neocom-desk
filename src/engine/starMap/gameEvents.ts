import { DAY_MS, HOUR_MS } from '../../../functions/src/timeConstants';

export interface EventDates {
  startsAt: number;
  endsAt: number;
}

export interface WinterEvent {
  announced: Readonly<Record<number, EventDates>>;
  usual: (startYear: number) => EventDates;
  npcCorporationId: number;
  npcTypeIds: ReadonlySet<number>;
}

const TRUE_POWER_ID = 1000162;

export const WINTER_NEXUS: WinterEvent = {
  announced: {
    2026: { startsAt: Date.UTC(2026, 11, 8, 11), endsAt: Date.UTC(2027, 0, 7, 11) },
  },
  usual: (startYear) => ({
    startsAt: Date.UTC(startYear, 11, 5, 11),
    endsAt: Date.UTC(startYear + 1, 0, 12, 11),
  }),
  npcCorporationId: TRUE_POWER_ID,
  npcTypeIds: new Set([
    56868, 56869, 56870, 56872, 56873, 56874, 56878, 56959, 57101, 57103, 90878, 90879, 90880,
  ]),
};

const JULY = 6;

function winterStartYear(now: number): number {
  const date = new Date(now);
  return date.getUTCMonth() < JULY ? date.getUTCFullYear() - 1 : date.getUTCFullYear();
}

export function isEventLive(event: WinterEvent, now: number): boolean {
  const startYear = winterStartYear(now);
  const { startsAt, endsAt } = event.announced[startYear] ?? event.usual(startYear);
  return now >= startsAt && now < endsAt;
}

export interface NpcKill {
  killmailId: number;
  systemId: number;
  time: number;
  attackerTypeIds: readonly number[];
}

export interface EventSighting {
  losses: number;
  lastAt: number;
}

export const EVENT_SIGHTING_WINDOW_MS = DAY_MS;

export function eventSightings(
  kills: readonly NpcKill[],
  event: WinterEvent,
  now: number
): Map<number, EventSighting> {
  const sightings = new Map<number, EventSighting>();
  const unique = new Map(kills.map((kill) => [kill.killmailId, kill]));
  for (const { systemId, time, attackerTypeIds } of unique.values()) {
    if (now - time > EVENT_SIGHTING_WINDOW_MS) continue;
    if (!attackerTypeIds.some((id) => event.npcTypeIds.has(id))) continue;
    const seen = sightings.get(systemId);
    sightings.set(systemId, {
      losses: (seen?.losses ?? 0) + 1,
      lastAt: Math.max(seen?.lastAt ?? 0, time),
    });
  }
  return sightings;
}

export const SIGHTING_FRESHNESS = ['fresh', 'recent', 'older'] as const;
export type SightingFreshness = (typeof SIGHTING_FRESHNESS)[number];

export function sightingFreshness(lastAt: number, now: number): SightingFreshness {
  const age = now - lastAt;
  if (age < 3 * HOUR_MS) return 'fresh';
  return age < 12 * HOUR_MS ? 'recent' : 'older';
}

export function latestSightingPerRegion(
  sightings: ReadonlyMap<number, EventSighting>,
  systems: readonly { id: number; regionId: number }[],
  now: number
): number[] {
  const latest = new Map<number, { id: number; lastAt: number }>();
  for (const { id, regionId } of systems) {
    const seen = sightings.get(id);
    if (!seen || sightingFreshness(seen.lastAt, now) === 'older') continue;
    if (seen.lastAt > (latest.get(regionId)?.lastAt ?? 0))
      latest.set(regionId, { id, lastAt: seen.lastAt });
  }
  return [...latest.values()].sort((a, b) => b.lastAt - a.lastAt).map(({ id }) => id);
}
