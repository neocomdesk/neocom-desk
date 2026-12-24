import { describe, expect, it } from 'vitest';
import type { KillRow, LossRow } from '../../../functions/src/killIndexKeys';
import { pilotFights } from './pilotFights';

const loss = (id: number, minute: number, systemId = 1, attackers = 3): LossRow => [
  id,
  minute,
  systemId,
  587,
  attackers,
  [],
  9,
  0,
  0,
];
const kill = (id: number, minute: number, systemId = 1): KillRow => [
  id,
  minute,
  systemId,
  670,
  0,
  0,
  2,
  [],
];

describe('pilotFights', () => {
  it('groups a pilot’s kills and losses by system and quiet gap, newest first', () => {
    const fights = pilotFights([
      { losses: [loss(1, 100), loss(4, 500)], kills: [kill(2, 115), kill(3, 116, 7)] },
      { losses: [], kills: [kill(2, 115)] },
    ]);
    expect(fights).toEqual([
      { systemId: 1, at: 500 * 60_000, kills: 0, losses: 1, lostShips: [587] },
      { systemId: 7, at: 116 * 60_000, kills: 1, losses: 0, lostShips: [] },
      { systemId: 1, at: 100 * 60_000, kills: 1, losses: 1, lostShips: [587] },
    ]);
  });

  it('leaves out losses no player caused', () => {
    expect(pilotFights([{ losses: [loss(1, 5, 1, 0)], kills: [] }])).toEqual([]);
  });
});
