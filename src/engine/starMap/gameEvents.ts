import { DAY_MS, HOUR_MS } from '../../../functions/src/timeConstants';
import { COUNT_STEPS } from './countScale';

export interface GameEvent {
  startsAt: number;
  endsAt: number;
  npcCorporationId: number;
  npcTypeIds: ReadonlySet<number>;
}

const TRUE_POWER_ID = 1000162;

export const WINTER_NEXUS: GameEvent = {
  startsAt: Date.UTC(2026, 11, 8, 11),
  endsAt: Date.UTC(2027, 0, 7, 11),
  npcCorporationId: TRUE_POWER_ID,
  npcTypeIds: new Set([
    56868, 56869, 56870, 56872, 56873, 56874, 56878, 56959, 57101, 57103, 90878, 90879, 90880,
  ]),
};

export function isEventLive(event: GameEvent, now: number): boolean {
  return now >= event.startsAt && now < event.endsAt;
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
  event: GameEvent,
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

export const SIGHTING_COLORS: Record<SightingFreshness, string> = {
  fresh: '#e6e9ef',
  recent: COUNT_STEPS[2],
  older: COUNT_STEPS[1],
};

export function sightingFreshness(lastAt: number, now: number): SightingFreshness {
  const age = now - lastAt;
  if (age < 3 * HOUR_MS) return 'fresh';
  return age < 12 * HOUR_MS ? 'recent' : 'older';
}
