import { describe, expect, it } from 'vitest';
import type { RecentKill } from './recentKills';
import { countTopKills } from './topKills';

const HOUR = 3_600_000;
const NOW = 100 * HOUR;

function kill(killmailId: number, over: Partial<RecentKill> = {}): RecentKill {
  return { killmailId, time: NOW - 1, locationId: null, attackers: [], ...over };
}

describe('countTopKills', () => {
  it('counts each ship, corporation and location once per kill, most kills first', () => {
    const gang = [
      { characterId: 1, corporationId: 10, shipTypeId: 603 },
      { characterId: 2, corporationId: 10, shipTypeId: 603 },
    ];
    const solo = [{ characterId: 3, corporationId: 20, shipTypeId: 587 }];
    expect(
      countTopKills(
        [
          kill(1, { attackers: solo, locationId: 5 }),
          kill(2, { attackers: gang, locationId: 6 }),
          kill(3, { attackers: gang, locationId: 6 }),
        ],
        NOW,
        HOUR
      )
    ).toEqual({
      ships: [
        { id: 603, kills: 2 },
        { id: 587, kills: 1 },
      ],
      corporations: [
        { id: 10, kills: 2 },
        { id: 20, kills: 1 },
      ],
      locations: [
        { id: 6, kills: 2 },
        { id: 5, kills: 1 },
      ],
    });
  });

  it('leaves out NPC attackers and kills older than the window', () => {
    const npc = { corporationId: 1000125, shipTypeId: 3 };
    const player = { characterId: 1, corporationId: 10, shipTypeId: 603 };
    expect(
      countTopKills(
        [kill(1, { attackers: [npc] }), kill(2, { attackers: [player], time: NOW - HOUR })],
        NOW,
        HOUR
      )
    ).toEqual({ ships: [], corporations: [], locations: [] });
  });
});
