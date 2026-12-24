import { describe, expect, it } from 'vitest';
import {
  EVENT_SIGHTING_WINDOW_MS,
  eventSightings,
  isEventLive,
  sightingFreshness,
  WINTER_NEXUS,
  type NpcKill,
} from './gameEvents';

const NOW = Date.UTC(2026, 11, 24, 1);
const HOUR = 3_600_000;
const FROSTWIGHT = 56868;
const OTHER_TRUE_POWER_SHIP = 23372;

const kill = (id: number, systemId: number, hoursAgo: number, typeId = FROSTWIGHT): NpcKill => ({
  killmailId: id,
  systemId,
  time: NOW - hoursAgo * HOUR,
  attackerTypeIds: [typeId],
});

describe('isEventLive', () => {
  it('runs from downtime on 8 December to downtime on 7 January', () => {
    expect(isEventLive(WINTER_NEXUS, Date.UTC(2026, 11, 8, 10, 59))).toBe(false);
    expect(isEventLive(WINTER_NEXUS, Date.UTC(2026, 11, 8, 11))).toBe(true);
    expect(isEventLive(WINTER_NEXUS, Date.UTC(2027, 0, 7, 10, 59))).toBe(true);
    expect(isEventLive(WINTER_NEXUS, Date.UTC(2027, 0, 7, 11))).toBe(false);
  });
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
        [30002768, { losses: 2, lastAt: NOW - HOUR }],
        [30002764, { losses: 1, lastAt: NOW - 20 * HOUR }],
      ])
    );
  });

  it('ignores kills by the same corporation without an event ship, and kills past the window', () => {
    expect(
      eventSightings(
        [
          kill(1, 30002768, 1, OTHER_TRUE_POWER_SHIP),
          kill(2, 30002768, EVENT_SIGHTING_WINDOW_MS / HOUR + 1),
        ],
        WINTER_NEXUS,
        NOW
      ).size
    ).toBe(0);
  });
});

describe('sightingFreshness', () => {
  it('steps at 3 and 12 hours', () => {
    const at = (hours: number) => sightingFreshness(NOW - hours * HOUR, NOW);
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
