import { describe, expect, it } from 'vitest';
import { HOUR_MS } from '@/lib/age';
import {
  EVENT_SIGHTING_WINDOW_MS,
  eventSightings,
  isEventLive,
  latestSightingPerRegion,
  sightingFreshness,
  WINTER_NEXUS,
  type NpcKill,
} from './gameEvents';

const NOW = Date.UTC(2026, 11, 24, 1);
const FROSTWIGHT = 56868;
const OTHER_TRUE_POWER_SHIP = 23372;

const kill = (id: number, systemId: number, hoursAgo: number, typeId = FROSTWIGHT): NpcKill => ({
  killmailId: id,
  systemId,
  time: NOW - hoursAgo * HOUR_MS,
  attackerTypeIds: [typeId],
});

describe('isEventLive', () => {
  it('runs from downtime on 8 December to downtime on 7 January', () => {
    expect(isEventLive(WINTER_NEXUS, Date.UTC(2026, 11, 8, 10, 59))).toBe(false);
    expect(isEventLive(WINTER_NEXUS, Date.UTC(2026, 11, 8, 11))).toBe(true);
    expect(isEventLive(WINTER_NEXUS, Date.UTC(2027, 0, 7, 10, 59))).toBe(true);
    expect(isEventLive(WINTER_NEXUS, Date.UTC(2027, 0, 7, 11))).toBe(false);
  });

  it.each([2027, 2028, 2035])(
    'comes back on its own in December %i, on the usual dates, until that year is announced',
    (year) => {
      expect(isEventLive(WINTER_NEXUS, Date.UTC(year, 6, 1))).toBe(false);
      expect(isEventLive(WINTER_NEXUS, Date.UTC(year, 11, 5, 10, 59))).toBe(false);
      expect(isEventLive(WINTER_NEXUS, Date.UTC(year, 11, 5, 11))).toBe(true);
      expect(isEventLive(WINTER_NEXUS, Date.UTC(year + 1, 0, 1))).toBe(true);
      expect(isEventLive(WINTER_NEXUS, Date.UTC(year + 1, 0, 12, 10, 59))).toBe(true);
      expect(isEventLive(WINTER_NEXUS, Date.UTC(year + 1, 0, 12, 11))).toBe(false);
    }
  );
});

describe('eventSightings', () => {
  it('counts each system once per killmail and keeps the latest time', () => {
    const sightings = eventSightings(
      [kill(1, 30002768, 5), kill(2, 30002768, 1), kill(2, 30002768, 1), kill(3, 30002764, 20)],
      WINTER_NEXUS,
      NOW
    );
    expect(sightings).toEqual(
      new Map([
        [30002768, { losses: 2, lastAt: NOW - HOUR_MS }],
        [30002764, { losses: 1, lastAt: NOW - 20 * HOUR_MS }],
      ])
    );
  });

  it('ignores kills by the same corporation without an event ship, and kills past the window', () => {
    expect(
      eventSightings(
        [
          kill(1, 30002768, 1, OTHER_TRUE_POWER_SHIP),
          kill(2, 30002768, EVENT_SIGHTING_WINDOW_MS / HOUR_MS + 1),
        ],
        WINTER_NEXUS,
        NOW
      ).size
    ).toBe(0);
  });
});

describe('sightingFreshness', () => {
  it('steps at 3 and 12 hours', () => {
    const at = (hours: number) => sightingFreshness(NOW - hours * HOUR_MS, NOW);
    expect([at(0), at(2.9), at(3), at(11.9), at(12), at(23)]).toEqual([
      'fresh',
      'fresh',
      'recent',
      'recent',
      'older',
      'older',
    ]);
  });
});

describe('latestSightingPerRegion', () => {
  it('names the newest sighting of each region, newest first, leaving out older ones', () => {
    const systems = [
      { id: 1, regionId: 10 },
      { id: 2, regionId: 10 },
      { id: 3, regionId: 20 },
      { id: 4, regionId: 30 },
    ];
    const seen = (hours: number) => ({ losses: 1, lastAt: NOW - hours * HOUR_MS });
    const sightings = new Map([
      [1, seen(6)],
      [2, seen(4)],
      [3, seen(1)],
      [4, seen(13)],
    ]);
    expect(latestSightingPerRegion(sightings, systems, NOW)).toEqual([3, 2]);
  });
});
