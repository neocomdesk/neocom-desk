import { describe, expect, it } from 'vitest';
import { findFights, mergeFights, type Fight, type FightKill } from './fights.js';
import { HOUR_MS, MINUTE_MS } from './timeConstants.js';

const START = Date.UTC(2026, 11, 22, 21, 0);
const [RED, BLUE] = [99000001, 99000002];
let nextId = 1;

function kill(minute: number, over: Partial<FightKill> = {}, value = 10): FightKill {
  const id = nextId++;
  return {
    killmailId: id,
    time: START + minute * MINUTE_MS,
    systemId: 30002813,
    value,
    victim: { characterId: 100 + id, allianceId: BLUE, shipTypeId: 587 },
    attackers: [
      { characterId: 1, allianceId: RED },
      { characterId: 2, allianceId: RED },
    ],
    ...over,
  };
}

const small = { kills: 3, pilots: 4 };

describe('findFights', () => {
  it('summarises linked kills in one system, anchored on the dearest kill', () => {
    const fights = findFights(
      [
        kill(0),
        kill(5, {}, 900),
        kill(8, { victim: { characterId: 9, allianceId: BLUE, shipTypeId: 670 } }),
      ],
      small
    );
    expect(fights).toEqual([
      {
        systemId: 30002813,
        at: START + 5 * MINUTE_MS,
        from: START,
        to: START + 8 * MINUTE_MS,
        ships: 2,
        pods: 1,
        isk: 920,
        pilots: 5,
        groups: [
          [BLUE, 1, 3],
          [RED, 1, 2],
        ],
      },
    ]);
  });

  it('splits on a quiet gap and on another system, and drops skirmishes', () => {
    const fights = findFights(
      [kill(0), kill(1), kill(2), kill(60), kill(61), kill(62, { systemId: 30000142 })],
      small
    );
    expect(fights.map((fight) => fight.from)).toEqual([START]);
  });

  it('ignores kills no player made', () => {
    expect(
      findFights([kill(0, { attackers: [{ corporationId: 1000125 }] })], { kills: 1, pilots: 1 })
    ).toEqual([]);
  });
});

describe('mergeFights', () => {
  const fight = (from: number, to = from, systemId = 30002813): Fight => ({
    systemId,
    at: from,
    from,
    to,
    ships: 5,
    pods: 0,
    isk: 1,
    pilots: 9,
    groups: [[99000001, 1, 9]],
  });
  const windowStart = START;

  it('keeps older fights, replaces those inside the window and forgets the expired', () => {
    const old = fight(START - 3 * HOUR_MS);
    const expired = fight(START - 8 * 24 * HOUR_MS);
    const before = fight(START + MINUTE_MS);
    const after = fight(START + MINUTE_MS, START + 5 * MINUTE_MS);
    expect(mergeFights([expired, old, before], [after], windowStart)).toEqual([after, old]);
  });

  it('carries a long fight on as one entry, run after run', () => {
    const old = fight(START - 10 * MINUTE_MS, START + 30 * MINUTE_MS);
    const later = mergeFights([old], [fight(START, START + 45 * MINUTE_MS)], windowStart);
    expect(later).toEqual([{ ...old, to: START + 45 * MINUTE_MS }]);
  });

  it('keeps a fight between other groups apart from an older one next to it', () => {
    const old = fight(START - 10 * MINUTE_MS, START);
    const other: Fight = { ...fight(START + MINUTE_MS), groups: [[99000009, 1, 9]] };
    expect(mergeFights([old], [other], windowStart)).toEqual([other, old]);
  });
});
